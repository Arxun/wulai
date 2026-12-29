import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';

const memStorage = () => {
  const box = new Map();
  return {
    getItem: (k) => (box.has(k) ? box.get(k) : null),
    setItem: (k, v) => box.set(k, String(v)),
    removeItem: (k) => box.delete(k),
  };
};

async function drainTalk(maxSteps = 300) {
  const ss = await import('../story/storyStore');
  const cs = await import('../story/cutsceneStore');
  for (let i = 0; i < maxSteps && (ss.story.talkId || cs.cutscene.active); i++) {
    if (cs.cutscene.active) cs.advanceCutscene();
    else if (ss.story.choices) ss.choose(ss.story.choices[ss.story.choices.length - 1].id);
    else ss.advanceTalk();
    await new Promise((r) => setTimeout(r, 3));
  }
  expect(ss.story.talkId).toBe('');
  expect(cs.cutscene.active).toBe(false);
}

describe('剧情演出期存读档保护与请山链自愈（未发布版本干净阻断，不留跨档闭包）', () => {
  afterEach(async () => {
    const ss = await import('../story/storyStore');
    const { forceStopFlightOverlay } = await import('../story/escortFlightOverlayStore');
    const { abortCutscene } = await import('../story/cutsceneStore');
    ss.closeTalkForce();
    ss.resetStory();
    forceStopFlightOverlay();
    abortCutscene();
    const { getPlayerState } = await import('../stores/gameSession');
    getPlayerState(() => null);
  });

  it('isStoryPresentationBusy 覆盖对话、CG 图卡与道人飞行覆盖层三种演出态', async () => {
    const { isStoryPresentationBusy } = await import('../story/storyBusy');
    const { playLines, closeTalkForce } = await import('../story/storyStore');
    const { startCutscene, abortCutscene } = await import('../story/cutsceneStore');
    const { startFlightOverlay, forceStopFlightOverlay } = await import('../story/escortFlightOverlayStore');

    closeTalkForce();
    forceStopFlightOverlay();
    abortCutscene();
    expect(isStoryPresentationBusy()).toBe(false);

    playLines([{ id: 't', text: '测试对话' }]);
    expect(isStoryPresentationBusy()).toBe(true);
    closeTalkForce();
    expect(isStoryPresentationBusy()).toBe(false);

    // 注意 node 环境 startCutscene 过滤无 src 分镜，用带 src 槽位测试
    expect(startCutscene({ id: 'test-cg', slides: [{ src: '/x.jpg', lines: [{ text: '图卡' }] }] })).toBe(true);
    expect(isStoryPresentationBusy()).toBe(true);
    abortCutscene();
    expect(isStoryPresentationBusy()).toBe(false);

    startFlightOverlay('video');
    expect(isStoryPresentationBusy()).toBe(true);
    forceStopFlightOverlay();
    expect(isStoryPresentationBusy()).toBe(false);
  });

  it('对话、CG、飞行覆盖层期间 saveToSlot / loadSlot 一律拒绝并给出原因，演出结束后恢复正常', async () => {
    const { getPlayerState } = await import('../stores/gameSession');
    const { saveToSlot, loadSlot } = await import('../stores/saveStore');
    const { playLines, closeTalkForce, story } = await import('../story/storyStore');
    const { startCutscene, skipCutscene } = await import('../story/cutsceneStore');
    const { startFlightOverlay, finishFlightOverlay } = await import('../story/escortFlightOverlayStore');
    const ch1 = await import('../story/chapter1');

    getPlayerState(() => ({
      pos: new THREE.Vector3(1, 0, 2), vel: new THREE.Vector3(), knock: new THREE.Vector3(),
      yaw: 0, camYaw: 0, camPitch: 0.3, camDist: 6,
    }));
    ch1.chapter.where = 'bujian';
    ch1.chapter.askCost = false;
    const storage = memStorage();

    // 对话中：不能存也不能读
    playLines([{ id: 'a', text: '第一句' }, { id: 'b', text: '第二句' }]);
    const sBusy = saveToSlot(0, storage);
    expect(sBusy.ok).toBe(false);
    expect(sBusy.reason).toContain('剧情对话或过场');
    expect((await loadSlot(0, storage)).ok).toBe(false);

    // CG 中：不能存
    closeTalkForce();
    startCutscene({ id: 'test-cg-2', slides: [{ src: '/x.jpg', lines: [{ text: '图卡' }] }] });
    expect(saveToSlot(0, storage).ok).toBe(false);
    expect(story.talkId).toBe('__cutscene__');
    skipCutscene();

    // 飞行覆盖层中：不能存也不能读
    startFlightOverlay('video');
    expect(saveToSlot(0, storage).ok).toBe(false);
    expect((await loadSlot(0, storage)).ok).toBe(false);
    finishFlightOverlay({ action: 'skipAll' });

    // 演出结束后恢复可存可读
    expect(isCleanForTest(story)).toBe(true);
    expect(saveToSlot(0, storage).ok).toBe(true);
    expect((await loadSlot(0, storage)).ok).toBe(true);
  });

  it('直接调用 applySave 兜底清场：旧对话 after 闭包与 CG onDone 闭包都不会在新档执行，输入锁完全释放', async () => {
    const { getPlayerState } = await import('../stores/gameSession');
    const { saveToSlot, applySave, readBook } = await import('../stores/saveStore');
    const { playScript } = await import('../story/script');
    const { playLines, advanceTalk, story } = await import('../story/storyStore');
    const { startCutscene } = await import('../story/cutsceneStore');
    const ch1 = await import('../story/chapter1');

    getPlayerState(() => ({
      pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), knock: new THREE.Vector3(),
      yaw: 0, camYaw: 0, camPitch: 0.3, camDist: 6,
    }));
    const storage = memStorage();
    ch1.chapter.where = 'bujian';
    ch1.chapter.askCost = false;
    expect(saveToSlot(0, storage).ok).toBe(true);
    const savedSlot = JSON.parse(JSON.stringify(readBook(storage).slots[0]));

    // 制造一个带 after 的对话 + 一个在播的 CG（旧档上下文）
    ch1.chapter.ch5DaozhiPresent = true;
    let oldAfter = 0;
    let oldCgDone = 0;
    playScript('ch4-allow', () => { oldAfter += 1; ch1.chapter.askCost = true; });
    // 先关掉 playScript 开的对话再单独开 CG 验证两者独立清场？这里故意让 playLines 覆盖进 after 栈来测 closeTalkForce 清理
    playLines([{ id: 'x', text: '残留对白' }], () => { oldAfter += 10; });
    expect(story.talkId).toBe('x');

    await applySave(savedSlot);
    expect(story.talkId).toBe('');
    expect(ch1.chapter.ch5DaozhiPresent).toBe(false);
    expect(ch1.chapter.askCost).toBe(false);

    // 再单独测 CG onDone 不被执行
    startCutscene({ id: 'stale-cg', slides: [{ src: '/x.jpg', lines: [{ text: '旧 CG' }] }], onDone: () => { oldCgDone += 1; } });
    await applySave(savedSlot);
    expect(story.talkId).toBe('');
    expect(oldAfter).toBe(0);
    expect(oldCgDone).toBe(0);

    // 输入锁已释放：新档内可正常推进一段新对话
    let newTalkDone = 0;
    playLines([{ id: 'n1', text: '新档对话' }], () => { newTalkDone += 1; });
    advanceTalk();
    expect(newTalkDone).toBe(1);
    expect(ch1.chapter.askCost).toBe(false);
  });

  it('leaveTingfengToNightroad 回退分支：已有对话占用时不残留 ch5DaozhiPresent，且读档/重置时该标志必被清零', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const { hasRelic, resetRelics } = await import('../story/relics');

    ss.resetStory();
    ss.closeTalkForce();
    resetRelics();
    Object.assign(ch1.chapter, {
      where: 'ch4-tingfeng', askHeard: true, askCost: true, askDown: true,
      CH05_escort_met: false, CH05_soul_pill_taken: false, ch5DaozhiPresent: false,
    });
    await reg.loadMap('ch4-tingfeng');

    // 占用对话
    ss.playLines([{ id: 'busy', text: '正在进行的其它对话' }]);
    await ch1.leaveTingfengToNightroad();
    expect(reg.getMapId()).toBe('ch5-nightroad');
    expect(hasRelic('soulPill')).toBe(true); // 药仍幂等发到手
    expect(ch1.chapter.ch5DaozhiPresent).toBe(false); // 立牌标志绝不残留
    ss.closeTalkForce();
    expect(ch1.chapter.ch5DaozhiPresent).toBe(false);

    // 再验证 applyChapter 也会显式把遗留的 true 归零
    ch1.chapter.ch5DaozhiPresent = true;
    ch1.applyChapter(ch1.snapshotChapter(), 'bujian', {});
    expect(ch1.chapter.ch5DaozhiPresent).toBe(false);
  });

  it('请山链自愈：askHeard=true 且 askCost=false 时在请山台自动补播代价与村民出村链，只播一次且后续点台前不再播旧引导', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const { rite } = await import('../story/askRite');

    ss.resetStory();
    ss.closeTalkForce();
    Object.assign(ch1.chapter, {
      where: 'ch4-qingshan', askHeard: true, askCost: false, askDown: false, askFront: true, askVow: true,
    });
    await reg.loadMap('ch4-qingshan');
    expect(rite.on).toBe(false);

    // 首次触发：自动补播，askCost 立即落旗
    expect(ch1.noteAskAftercareWatch()).toBe(true);
    expect(ch1.chapter.askCost).toBe(true);
    // 在播期间重复 tick 不会重入
    expect(ch1.noteAskAftercareWatch()).toBe(false);
    await drainTalk(200);

    // 补播完整链落听完成，留在请山台、提示下山
    expect(ch1.chapter.where).toBe('ch4-qingshan');
    expect(ch1.chapter.askDown).toBe(false);
    expect(ch1.noteAskAftercareWatch()).toBe(false); // 已完成不再重播

    // 请山完成后点「请山台前」/ lookPeak 播 ch4-peak-after 新短句，不再是「再决定要不要站上台心」
    ch1.lookPeak();
    expect(ss.story.scriptId || ss.story.text).toBeTruthy();
    const texts = [];
    while (ss.story.talkId) { texts.push(ss.story.text); ss.advanceTalk(); }
    expect(texts.join('')).toContain('掌心山印');
    expect(texts.join('')).not.toContain('再决定要不要站上台心');
  });

  it('A1 文案：ch6-road-fork-2 改写为半魂缺口与雾岔难辨（后 8 句不动），岔口首看/复看分流正确', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const raw6 = JSON.parse((await import('node:fs')).readFileSync('src/scenes/game/story/lines/ch6.json', 'utf8'));

    const byId = Object.fromEntries(raw6.lines.map((l) => [l.id, l]));
    expect(byId['ch6-road-fork-2'].text).toContain('缺了半条魂');
    expect(byId['ch6-road-fork-3'].text).toBe('前面往左。');
    expect(byId['ch6-road-fork-10'].text).toBe('那就往上走。跟紧。');
    expect(byId['ch6-road-fork-again']).toBeTruthy();

    ss.resetStory();
    ss.closeTalkForce();
    ch1.chapter.where = 'ch6-cloudroad';
    ch1.chapter.ch6SawRoad = false;
    await reg.loadMap('ch6-cloudroad');
    expect(ch1.spots().find((s) => s.id === 'ch6RoadFork')?.label).toBe('云雾山路岔口');

    // 首看点开完整链（首句 set ch6SawRoad=true 在开播即生效）
    ch1.interact('ch6RoadFork');
    const firstTexts = [];
    while (ss.story.talkId) { firstTexts.push(ss.story.text); ss.advanceTalk(); }
    expect(firstTexts.length).toBe(10);
    expect(firstTexts.join('')).not.toContain('风是从哪边');
    expect(ch1.chapter.ch6SawRoad).toBe(true);

    // 再看只播短回访一句
    ch1.interact('ch6RoadFork');
    expect(ss.story.text).toBe(byId['ch6-road-fork-again'].text);
    ss.advanceTalk();
    expect(ss.story.talkId).toBe('');
  });
});

function isCleanForTest(story) {
  return !story.talkId;
}
