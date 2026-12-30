import { afterEach, describe, expect, it, vi } from 'vitest';
import { story, advanceTalk } from '../story/storyStore';

const FORBIDDEN = ['方向感', '失向', '风是从哪边', '风不说了'];

function drainTalk(max = 300) {
  const out = [];
  let g = 0;
  while (story.talkId && g++ < max) {
    out.push({ id: story.scriptId, speaker: story.speaker, text: story.text || '', portrait: story.portrait });
    if (story.choices) break;
    advanceTalk();
  }
  return out;
}

async function cleanAll() {
  const ss = await import('../story/storyStore');
  const ch1 = await import('../story/chapter1');
  const reg = await import('../maps/registry');
  const rel = await import('../story/relics');
  const sim = await import('../stores/combatStore');
  const { resetSkillProgressionRuntime } = await import('../skills/skillProgression');
  const { ch6Flow } = await import('../story/chapter1');
  const { cutscene, finishCutscene } = await import('../story/cutsceneStore');
  const { forceStopFlightOverlay } = await import('../story/escortFlightOverlayStore');

  forceStopFlightOverlay();
  if (cutscene.active) finishCutscene();
  ss.closeTalkForce();
  ss.resetStory();
  ch6Flow.gateEnterPending = false;
  ch6Flow.wellDescendBusy = false;
  ch1.resetChapterForTests();
  rel.resetRelics();
  sim.resetCombat();
  sim.world.paused = false;
  sim.world.lock = false;
  const { vehicle } = await import('../vehicles/runtime');
  vehicle.inCar = false;
  resetSkillProgressionRuntime();
  reg.setMapId('banshan');
}

afterEach(cleanAll);

describe('核心运行时回归（zzfixCoreRuntime）：script.js 合并桶去重与剧本自检', () => {
  it('checkScript 零错误', async () => {
    const { checkScript } = await import('../story/script');
    expect(checkScript()).toEqual([]);
  });

  it('playMergedBucket 多题共用时「那就走吧。雾不会等人。」只播一次且不重复其他句 id', async () => {
    await cleanAll();
    const { playScript } = await import('../story/script');
    const { story, choose, advanceTalk } = await import('../story/storyStore');
    playScript('song-wan-more');
    expect(story.choices.length).toBeLessThanOrEqual(3);
    const merged = story.choices.find((c) => Array.isArray(c.choiceIds) && c.choiceIds.length >= 2);
    expect(merged).toBeTruthy();
    expect(choose(merged.id)).toBe(true);

    const ids = [];
    const texts = [];
    let guard = 0;
    while (story.talkId && !story.choices && guard++ < 120) {
      ids.push(story.scriptId);
      texts.push(story.text);
      advanceTalk();
    }
    expect(guard).toBeLessThan(120);
    expect(story.talkId).toBe('');
    expect(texts.filter((t) => t.includes('那就走吧。雾不会等人。'))).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length); // 合并桶内原句 id 零重复
  });
});

describe('第六章：玉片开井门控、玄一/清和状态与回访、下井单向提醒与单线顺序', () => {
  it('无玉片不开井只给明确提示；有玉片且问过陆沉后正常贴合开门', async () => {
    await cleanAll();
    const { chapter, interact } = await import('../story/chapter1');
    const { combat } = await import('../stores/combatStore');
    const { giveRelic } = await import('../story/relics');
    const { story } = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    await reg.loadMap('ch6-well');
    reg.setMapId('ch6-well');

    chapter.where = 'ch6-well';
    chapter.ch6MetLuchen = true;
    chapter.ch6WellOpened = false;
    interact('ch6WellStairGate');
    expect(chapter.ch6WellOpened).toBe(false);
    expect(story.talkId).toBe(''); // 无玉片不播贴合链
    expect(combat.toast).toContain('山纹玉片');
    for (const w of FORBIDDEN) expect(combat.toast).not.toContain(w);

    giveRelic('jade');
    interact('ch6WellStairGate');
    await drainTalk();
    expect(chapter.ch6WellOpened).toBe(true);
    expect(story.talkId).toBe('');
  });

  it('玄一 ch6SideWell 完成后播 ch6-xuanyi-daily-1；清和先取灯油不被初谈冲回 open，done 后 label 复原且播专属回访', async () => {
    await cleanAll();
    const { chapter, interact, spots } = await import('../story/chapter1');

    // 玄一完成后日常句
    chapter.where = 'ch6-well';
    chapter.ch6SideWell = 'done';
    interact('ch6Xuanyi');
    const xuanyiLines = await drainTalk();
    expect(xuanyiLines[0].id).toBe('ch6-xuanyi-daily-1');

    // 未先见清和就去取灯油：ch6SideLamp '' -> 'oil' 并记 picked
    chapter.where = 'ch6-inner';
    chapter.ch6SideLamp = '';
    chapter.ch6SideLampDone = false;
    chapter.ch6MetQinghe = false;
    interact('ch6OilRack');
    await drainTalk();
    expect(chapter.ch6SideLamp).toBe('oil');
    expect(chapter.picked.ch6OilTaken).toBe(true);

    // 之后初谈清和：保留 'oil' 进度不冲回 'open'
    chapter.where = 'ch6-outer';
    interact('ch6Qinghe');
    await drainTalk();
    expect(chapter.ch6MetQinghe).toBe(true);
    expect(chapter.ch6SideLamp).toBe('oil');

    // 点灯 -> 复命 -> done 后 label 改回「小道童清和」且回访专属灯后话
    chapter.where = 'ch6-outer';
    interact('ch6SideDoorLamp');
    await drainTalk();
    expect(chapter.ch6SideLamp).toBe('lit');
    interact('ch6Qinghe');
    await drainTalk();
    expect(chapter.ch6SideLamp).toBe('done');
    expect(chapter.ch6SideLampDone).toBe(true);

    const qhSpot = spots().find((s) => s.id === 'ch6Qinghe');
    expect(qhSpot.label).toBe('小道童清和');
    interact('ch6Qinghe');
    const after = await drainTalk();
    expect(after.map((l) => l.text).join('')).toContain('这几晚都亮着');
    expect(after.some((l) => l.speaker === '清和')).toBe(true);
  });

  it('下井前未了支线只弹纯 toast 提醒；下井单线不重复黑雾句；落地只播一次认石匾链', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    const { chapter, startWellDescent, finishWellDescent } = ch1;
    const { combat } = await import('../stores/combatStore');
    const { storyFade } = await import('../story/storyFade');
    const { story } = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    await reg.loadMap('ch6-well');
    reg.setMapId('ch6-well');

    chapter.where = 'ch6-well';
    chapter.ch6WellOpened = true;
    chapter.ch6MetLuchen = true;
    chapter.ch6SideWell = 'open';
    chapter.ch6SideLamp = 'oil';
    chapter.ch6SideLampDone = false;

    startWellDescent();
    expect(combat.toast).toContain('下井去来城后暂时回不来');
    const descAll = [];
    let guard = 0;
    while (story.talkId && guard++ < 300) {
      descAll.push({ id: story.scriptId, text: story.text });
      advanceTalk();
    }
    const allText = descAll.map((l) => l.text).join('\n');
    const allIds = descAll.map((l) => l.id);
    expect(chapter.ch6QingwuGoesDown).toBe(true);
    expect(chapter.ch6BlackfogFollowed).toBe(true);
    expect(storyFade.kind).toBe('night');
    expect(allText).toContain('来城');
    expect(allText).toContain('门隙');
    expect(allText).toContain('下面不是洞，是城');
    expect(allIds.filter((id) => id === 'ch6-well-final-1')).toHaveLength(1);
    expect(allIds.indexOf('ch6-well-descend-1')).toBeLessThan(allIds.indexOf('ch6-well-luchen-warn-1'));
    expect(allIds.indexOf('ch6-well-luchen-warn-1')).toBeLessThan(allIds.indexOf('ch6-well-final-1'));
    expect(allIds.indexOf('ch6-well-final-1')).toBeLessThan(allIds.indexOf('ch6-well-to-city-1'));

    await finishWellDescent();
    expect(reg.getMapId()).toBe('ch7-stair');
    expect(chapter.ch7Entered).toBe(true);
    const arrive = await drainTalk();
    const arrText = arrive.map((l) => l.text).join('\n');
    expect(arrText).toContain('来城');
    expect(arrText).toContain('石匾');
    expect(arrive[0].id).toBe('ch6-well-arrive-city-1');
    for (const w of FORBIDDEN) expect(arrText).not.toContain(w);
  });
});

describe('老周推辞重接与完成不蒸发、不见村 ask 立牌热点同步与支线提示/回访', () => {
  it('老周 zhouPass 不再永锁盐油热点且可重新委托；zhouDone 后立牌热点保留并播平安结送别', async () => {
    await cleanAll();
    const { chapter, interact, spots } = await import('../story/chapter1');
    chapter.where = 'yudao';
    chapter.beat = 'road';
    chapter.zhouMet = true;
    chapter.zhouPass = true;

    const sp = spots();
    expect(sp.some((s) => s.id === 'zhou')).toBe(true);
    expect(sp.some((s) => s.id === 'zhouSalt')).toBe(true);
    expect(sp.some((s) => s.id === 'zhouOil')).toBe(true);

    interact('zhou');
    expect(chapter.zhouPass).toBe(false);
    await drainTalk();

    chapter.zhouDone = true;
    expect(spots().some((s) => s.id === 'zhou')).toBe(true);
    interact('zhou');
    const lines = await drainTalk();
    const txt = lines.map((l) => l.text).join('\n');
    expect(txt).toContain('平安结');
    expect(txt).toContain('红绳');
    expect(txt).toContain('晚宁');
    expect(txt).not.toMatch(/第[一二三四五六七八九十0-9]+[章程]/);
    for (const w of FORBIDDEN) expect(txt).not.toContain(w);

    // 源码确认 yudao Scene 的 ZhouStand 不再因 zhouDone 返回 null
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/scenes/game/maps/yudao/Scene.jsx', 'utf8');
    expect(src).not.toMatch(/chapter\.zhouDone[\s\S]{0,40}return null/);
  });

  it('beat=ask 时村民立牌与热点同步（阿桑/小满/周伯/村妇热点齐，晚宁青芜立牌显隐一致）', async () => {
    await cleanAll();
    const { chapter, spots, chapterView } = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    await reg.loadMap('bujian');
    reg.setMapId('bujian');
    chapter.where = 'bujian';
    chapter.beat = 'ask';
    chapter.seals = 3;
    chapter.metQing = true;
    chapter.metDoor = true;

    const ids = spots().map((s) => s.id);
    for (const id of ['asang', 'xiaoman', 'threshold', 'yard', 'shaichang', 'citang', 'well', 'alley', 'yardWoman']) {
      expect(ids).toContain(id);
    }
    const v = chapterView();
    expect(v.wanPose).toBeTruthy();
    expect(v.qingPose).toBeTruthy();
  });

  it('门牌/针线/纸鸢 label 简洁提示、原出物顺序不变、每次拾取有计数 toast 与「别的物件」提醒、周伯完成回访不回落 door-again', async () => {
    await cleanAll();
    const { chapter, interact, spots } = await import('../story/chapter1');
    const { combat } = await import('../stores/combatStore');
    chapter.where = 'bujian';
    chapter.beat = 'hearth';
    chapter.metDoor = true;
    chapter.sideDoors = 'open';
    chapter.sideShoes = 'open';
    chapter.sideKite = 'open';

    const labelOf = (id) => spots().find((s) => s.id === id)?.label;
    expect(labelOf('yard')).toContain('（找门牌/竹篾）');
    expect(labelOf('shaichang')).toContain('（找门牌/纸）');
    expect(labelOf('well')).toContain('（找针线）');

    // 原顺序不变：yard 第一次先给竹篾，第二次给门牌；shaichang 第一次门牌，第二次纸
    interact('yard');
    expect(chapter.picked.kiteBamboo).toBe(true);
    expect(chapter.picked.plateMan).toBeFalsy();
    expect(combat.toast).toContain('竹篾');
    expect(combat.toast).toContain('此处似还有别的物件');
    await drainTalk();

    interact('yard');
    expect(chapter.picked.plateMan).toBe(true);
    expect(combat.toast).toContain('门牌');
    await drainTalk();
    expect(labelOf('yard')).not.toContain('找门牌');

    interact('well');
    expect(chapter.picked.spool).toBe(true);
    expect(combat.toast).toContain('线轴');
    expect(combat.toast).toContain('还差落针');
    await drainTalk();
    interact('alley');
    expect(chapter.picked.sewingNeedle).toBe(true);
    expect(combat.toast).toContain('2/2');
    await drainTalk();
    expect(labelOf('well')).not.toContain('找针线');

    chapter.sideDoors = 'done';
    chapter.sideShoes = 'done';
    chapter.sideKite = 'done';
    interact('threshold');
    const zb = await drainTalk();
    const zbText = zb.map((l) => l.text).join('\n');
    expect(zbText).not.toContain('茶还热着');
    expect(zbText).toContain('门牌');
    // 完成答谢不再额外发驱雾散
    expect(zb.some((l) => l.id === 'door-plates-done-0')).toBe(false);
  });

  it('未手动捡针离村：同步切图不阻塞且发针，用非阻塞 toast 交代青芜托付；lookEarring 不报不见', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    const { hasRelic, resetRelics } = await import('../story/relics');
    const reg = await import('../maps/registry');
    await reg.loadMap('bujian');
    reg.setMapId('bujian');

    ch1.chapter.where = 'bujian';
    ch1.chapter.beat = 'envoy';
    ch1.chapter.seals = 3;
    ch1.chapter.needleTaken = false;
    resetRelics();
    await ch1.leaveVillage();
    expect(reg.getMapId()).toBe('huangshan');
    expect(ch1.chapter.needleTaken).toBe(true);
    expect(hasRelic('needle')).toBe(true);
    const { combat } = await import('../stores/combatStore');
    expect(combat.toast).toContain('银针');
    expect(combat.toast).toContain('收着');

    await drainTalk(); // 先播完首次进黄山自动弹出的 ch4-trail-intro，再测客店回看耳环
    ch1.chapter.where = 'banshan';
    ch1.chapter.beat = 'pack';
    ch1.chapter.earring = true;
    ch1.interact('earring');
    const ear = await drainTalk();
    expect(ear[0].id).toBe('inn-earring-again');
    expect(ear.map((l) => l.text).join('')).not.toContain('不见了');
  });
});

describe('道人台词与跳过整场、谢孤鸿回旋斩延后 xieGone、葬门魔剑封顶与剑冢/血剑文案', () => {
  it('道人落地自报守拙道号，余药口径符合不可沿路乱服，保留全部锁定关键词', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    ch1.chapter.where = 'ch4-tingfeng';
    ch1.chapter.askDown = true;
    ch1.chapter.CH05_escort_met = false;
    await ch1.leaveTingfengToNightroad();
    const lines = await drainTalk();
    const all = lines.map((l) => l.text).join('\n');
    for (const kw of ['守拙', '御', '灯市', '定局仙印', '坐实不可更易', '封关', '固魂丹', '只固不补']) {
      expect(all).toContain(kw);
    }
    expect(all).not.toContain('药劲散了再含');
    expect(all).not.toContain('下山');
    for (const w of FORBIDDEN) expect(all).not.toContain(w);
  });

  it('跳过整场：首句仍是「姑奶奶…」且不丢固魂丹/只固不补/封关/道号核心信息，发药与 onDone 各只一次', async () => {
    await cleanAll();
    const { startDaozhiEscortSequence } = await import('../story/daozhiEscortSequence');
    const { buildEscortAllLines } = await import('../story/escortMontageCore');
    const { finishFlightOverlay } = await import('../story/escortFlightOverlayStore');
    const { cutscene } = await import('../story/cutsceneStore');
    const { story, advanceTalk } = await import('../story/storyStore');
    const grant = vi.fn();
    const done = vi.fn();

    startDaozhiEscortSequence({
      forceReady: true,
      mode: 'montage',
      lines: buildEscortAllLines(),
      mapPromise: new Promise(() => {}), // 故意不 resolve：跳过也不被地图 Promise 卡住
      grantPill: grant,
      onDone: done,
    });
    finishFlightOverlay({ action: 'skipAll' });
    expect(cutscene.active).toBe(false);
    expect(story.talkId).toBeTruthy();
    expect(story.text).toContain('姑奶奶');

    const texts = [];
    let g = 0;
    while (story.talkId && g++ < 60) {
      texts.push(story.text);
      advanceTalk();
    }
    expect(done).toHaveBeenCalledTimes(1); // 跳过精简全段播完 onDone 正常回调且只一次
    expect(grant).toHaveBeenCalledTimes(1);
    const all = texts.join('\n');
    for (const kw of ['守拙', '固魂丹', '只固不补', '封关', '定局仙印', '坐实不可更易', '灯市', '不可沿路乱服']) expect(all).toContain(kw);
    expect(all).not.toContain('药劲散了再含');
    expect(all).not.toContain('再含一粒');
  });

  it('谢孤鸿：有口诀未学回旋斩时 xieGone 恒为 false（模型显形、读档归一也不隐），学完回旋斩后才 xieGone=true', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    const { chapter, noteSong, applyChapter, snapshotChapter, spots } = ch1;
    const { giveRelic, hasRelic, resetRelics } = await import('../story/relics');
    const { tickSkillProgression, resetSkillProgressionRuntime } = await import('../skills/skillProgression');
    const { story, advanceTalk, closeTalkForce } = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    await reg.loadMap('songjie');
    reg.setMapId('songjie');

    resetRelics();
    chapter.where = 'songjie';
    chapter.beat = 'song';
    chapter.woke = true;
    chapter.songGuestMet = true;
    chapter.songFog = true; // 避免 noteSong 走近浓雾自动旁白干扰后续点击测试
    chapter.xieGone = false;
    giveRelic('creed');

    noteSong([], 0.016);
    expect(chapter.xieGone).toBe(false);
    expect(spots().some((s) => s.id === 'xie')).toBe(true); // 谢孤鸿热点与模型均显形

    // 老档归一：即便旧档存了 xieGone=true，只要没学回旋斩也保持显形补课
    const raw = { ...snapshotChapter(), xieGone: true };
    applyChapter(raw, 'songjie', { creed: 1 });
    expect(chapter.xieGone).toBe(false);
    const raw2 = { ...snapshotChapter() };
    delete raw2.xieGone;
    applyChapter(raw2, 'songjie', { creed: 1 });
    expect(chapter.xieGone).toBe(false);

    // 点击谢孤鸿给旋身引导短句（不置 xieGone），播完走 skillProgression 安静触发
    ch1.interact('xie');
    const hint = await drainTalk();
    expect(hint.map((l) => l.text).join('')).toContain('旋身');
    expect(chapter.xieGone).toBe(false);

    // 非 songjie 地图不触发原地教学
    resetSkillProgressionRuntime();
    for (let i = 0; i < 30; i++) tickSkillProgression(0.2, { chapter, mapId: 'huangshan', monsters: [] });
    expect(story.talkId).toBe('');
    expect(chapter.picked.xieWhirlSceneDone).toBeFalsy();

    // songjie 安静 2.2s 触发教学，剧情未说完前仍未学会且未隐去
    resetSkillProgressionRuntime();
    for (let i = 0; i < 30 && !story.talkId; i++) tickSkillProgression(0.2, { chapter, mapId: 'songjie', monsters: [] });
    expect(story.talkId).toBeTruthy();
    expect(chapter.xieGone).toBe(false);
    expect(hasRelic('skillWhirl')).toBe(false);
    while (story.talkId) advanceTalk();
    expect(hasRelic('skillWhirl')).toBe(true);
    expect(chapter.picked.xieWhirlGranted).toBe(true);
    expect(chapter.xieGone).toBe(true); // 教完回旋斩后才隐去

    // 隐去后再搭话回到 song-xie-gone
    closeTalkForce();
    ch1.interact('xie');
    expect(story.text).toContain('古松下只剩酒气');
  });

  it('葬门魔剑铁铺封顶：nextWeaponTierForUpgrade 返回 null、upgrade 返回 false 且不降级，血棘仍封顶', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    const { grantWeapon, equipWeapon, combat } = await import('../stores/combatStore');
    grantWeapon('zangmen');
    equipWeapon('zangmen');
    expect(ch1.nextWeaponTierForUpgrade('zangmen')).toBeNull();
    expect(ch1.upgradeCh7WeaponFree()).toBe(false);
    expect(combat.weapon).toBe('zangmen');
    expect(combat.toast).toBe('葬门魔剑非凡铁可锻，无须再升');
  });

  it('剑冢：晚宁/青芜不在场不开口，只小武与碑上残魂铭文/旁白对话，补「葬门非葬、封门」来历且照常拔剑装备', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    const { chapter, getZangmenTombCast } = ch1;
    const { combat } = await import('../stores/combatStore');
    const { BLOOD_GATES, bloodGateFlag } = await import('../maps/ch8-stele-maze/bloodGates');
    const { story } = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    reg.setMapId('ch8-stele-maze');
    chapter.where = 'ch8-stele-maze';
    const zg = BLOOD_GATES.find((b) => b.kind === 'zangmen');
    chapter.picked[bloodGateFlag(zg.id)] = true;

    ch1.interact('mazeZangmenTomb');
    expect(story.talkId).toBeTruthy();
    const speakers = [];
    const texts = [];
    let g = 0;
    while (story.talkId && g++ < 60) {
      expect(getZangmenTombCast()).toBeNull(); // 不挂晚宁/青芜立牌
      speakers.push(story.speaker);
      texts.push(story.text);
      advanceTalk();
    }
    expect(speakers).not.toContain('晚宁');
    expect(speakers).not.toContain('青芜');
    expect(speakers.every((s) => s === '旁白' || s === '小武')).toBe(true);
    const all = texts.join('\n');
    expect(all).toContain('葬门非葬');
    expect(all).toContain('凶剑为栓');
    expect(all).toContain('山应印记');
    expect(all).toContain('剑在，门闭');
    expect(all).not.toMatch(/第[一二三四五六七八九十0-9]+[章程]/);
    for (const w of FORBIDDEN) expect(all).not.toContain(w);
    expect(chapter.picked.mazeZangmenTaken).toBe(true);
    expect(combat.owned.zangmen).toBe(true);
    expect(combat.weapon).toBe('zangmen');
  });

  it('血棘魔剑彩蛋：仍为 blood（与第八章 CH08_got_blood_sword 同一把），补守灯人旧结同脉/姐妹旧物呼应且保留棘饮山血', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    const { combat } = await import('../stores/combatStore');
    const reg = await import('../maps/registry');
    await reg.loadMap('huangshan');
    reg.setMapId('huangshan');
    ch1.chapter.where = 'huangshan';
    ch1.chapter.beat = 'envoy';
    ch1.interact('huangshanBloodSwordEgg');
    const lines = await drainTalk();
    const all = lines.map((l) => l.text).join('');
    expect(all).toContain('棘饮山血');
    expect(all).toContain('同出一脉');
    expect(all).toContain('姐妹家里早年的旧物');
    expect(lines.some((l) => l.speaker === '晚宁')).toBe(true);
    expect(lines.some((l) => l.speaker === '青芜')).toBe(true);
    expect(combat.weapon).toBe('blood');
  });
});

describe('三风口回响、热饭 usedRice 区分、旧客凉饭重开与三札/更簿/芸娘跨组接口', () => {
  it('markWind 首次集齐三风口：原风口链播完后接 3~4 句回响并赠 1 包驱雾散，防重标记不重复送', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    const { chapter, interact } = ch1;
    const { relicCount, resetRelics } = await import('../story/relics');
    resetRelics();
    chapter.where = 'ch4-luanshi';
    chapter.askCost = false;
    interact('wind1');
    await drainTalk();
    expect(chapter.picked.windAllBonus).toBeFalsy();

    chapter.where = 'ch4-tingfeng';
    interact('wind2');
    await drainTalk();
    expect(relicCount('mistPack')).toBe(0);

    interact('wind3');
    const lines = await drainTalk();
    const all = lines.map((l) => l.text).join('\n');
    expect(chapter.sideWind).toBe(true);
    expect(chapter.picked.windAllBonus).toBe(true);
    expect(relicCount('mistPack')).toBe(1);
    expect(lines[0].id).toBe('ch4-wind3'); // 原风口句先播，不被回响顶掉
    expect(all).toContain('三面的风口都站过一遍');
    for (const w of FORBIDDEN) expect(all).not.toContain(w);

    // 回访已看风口不再重复赠驱雾散
    interact('wind3');
    await drainTalk();
    expect(relicCount('mistPack')).toBe(1);
  });

  it('热饭旗标区分：woke=true 但无热饭/凉饭送出时不播「把这碗饭放下了」；热饭送出后 usedRice 记录并可播回访', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    const { chapter, interact } = ch1;
    const { giveRelic, resetRelics } = await import('../story/relics');
    chapter.where = 'ch7-street';
    chapter.ch7SistersTalked = true;
    chapter.woke = true;
    chapter.ch7RiceSentOff = false;
    chapter.picked.guestWokeWithRice = false; // 无饭暖手醒来
    resetRelics();

    interact('ch7RiceTable');
    const noRice = await drainTalk();
    expect(noRice.map((l) => l.text).join('')).not.toContain('把这碗饭放下了');
    expect(chapter.picked.usedRice).toBeFalsy();

    // 仍带着凉饭去食肆灶口热饭送旧客 -> 写 usedRice + ch7RiceSentOff
    giveRelic('rice');
    interact('ch7RiceTable');
    await drainTalk();
    expect(chapter.picked.usedRice).toBe(true);
    expect(chapter.ch7RiceSentOff).toBe(true);

    interact('ch7RiceTable');
    const again = await drainTalk();
    expect(again[0].id).toBe('ch7-rice-already');

    // ch7FoodRest 首次歇脚内联段无「她走进后厨」晚姝现场走位
    chapter.ch7FoodRested = false;
    chapter.picked.ch7LaozaoWanshuNote = true; // 跳过老灶二访链直接验首次歇脚
    interact('ch7FoodRest');
    const rest = await drainTalk();
    expect(chapter.ch7FoodRested).toBe(true);
    expect(rest.map((l) => l.text).join('')).not.toContain('她走进后厨');
  });

  it('旧客凉饭绕行后回访：woke===false 再点旧客重开带 wake/pass 选项的 song-guest-choice；无饭唤醒不生成旧碗热点', async () => {
    await cleanAll();
    const ch1 = await import('../story/chapter1');
    const { chapter, interact, spots } = ch1;
    const { giveRelic, resetRelics } = await import('../story/relics');
    const { story, choose } = await import('../story/storyStore');
    chapter.where = 'songjie';
    chapter.beat = 'song';
    chapter.fork = 'alone';
    resetRelics();
    giveRelic('rice');

    // 第一次：完整开场链到菜单后选绕行 pass（原 story.test 逻辑不受影响）
    interact('guest');
    let g = 0;
    while (story.talkId && !story.choices && g++ < 80) {
      const { advanceTalk } = await import('../story/storyStore');
      advanceTalk();
    }
    expect(story.choices.map((c) => c.id)).toEqual(['wake', 'pass']);
    choose('pass');
    await drainTalk();
    expect(chapter.woke).toBe(false);
    expect(chapter.picked.guestWokeWithRice).toBeFalsy(); // pass 不算喂饭唤醒

    // 回访：重开 song-guest-choice 菜单，可再次 choose('wake') 用掉凉饭唤醒
    interact('guest');
    expect(story.scriptId).toBe('song-guest-choice');
    expect(story.choices.map((c) => c.id)).toEqual(['wake', 'pass']);
    choose('wake');
    const wakeLines = await drainTalk();
    expect(chapter.woke).toBe(true);
    expect(chapter.picked.guestWokeWithRice).toBe(true);
    expect(spots().some((s) => s.id === 'riceBowl')).toBe(true); // 凉饭碗留在石阶
    void wakeLines;

    // 无饭暖手唤醒：guestWokeWithRice=false，不生成「旧碗」热点
    await cleanAll();
    const ch1b = await import('../story/chapter1');
    ch1b.chapter.where = 'songjie';
    ch1b.chapter.woke = true;
    ch1b.chapter.picked.guestWokeWithRice = false;
    expect(ch1b.spots().some((s) => s.id === 'riceBowl')).toBe(false);
    ch1b.interact('riceBowl');
    const { combat } = await import('../stores/combatStore');
    expect(combat.toast).toContain('没有留下旧碗');
  });

  it('石六消散后更簿播纯旁白 after-shiliu（石六不开口），三札齐后找晚宁播 after 链一次（接口链均已落盘）', async () => {
    await cleanAll();
    const { chapter, interact } = await import('../story/chapter1');
    const { scriptChainIds } = await import('../story/script');
    expect(scriptChainIds('ch7-watchbook-after-shiliu').length).toBeGreaterThan(0);
    expect(scriptChainIds('ch7-wanshu-notes-after').length).toBeGreaterThan(0);

    chapter.where = 'ch7-street';
    chapter.ch7SistersTalked = true;
    chapter.ch7ShiliuOpen = true;
    chapter.ch7ShiliuLamp = true;
    chapter.ch7ShiliuLast = true;
    chapter.picked.ch7WatchWanshuNote = true; // 石六生前已读过夹层纸页，散去后重翻

    interact('ch7WatchLamp');
    const wl = await drainTalk();
    expect(wl.every((l) => l.speaker !== '石六')).toBe(true);
    expect(wl[0].id).toBe('ch7-watchbook-after-shiliu');
    expect(chapter.picked.ch7WatchAfterShiliuDone).toBe(true);
    for (const w of FORBIDDEN) expect(wl.map((l) => l.text).join('')).not.toContain(w);

    // 三札齐 -> 点晚宁（ch7Wanning）触发 ch7-wanshu-notes-after 一次
    chapter.where = 'ch7-gate';
    chapter.picked.ch7LaozaoWanshuNote = true;
    chapter.picked.ch7WanshuWatchYears = true;
    interact('ch7Wanning');
    const nw = await drainTalk();
    expect(nw[0].id).toBe('ch7-wanshu-notes-after');
    expect(chapter.picked.ch7NotesEchoDone).toBe(true);
    const joined = nw.map((l) => l.text).join('\n');
    expect(joined).toContain('留灯即可');
    for (const w of FORBIDDEN) expect(joined).not.toContain(w);

    interact('ch7Wanning');
    expect(await drainTalk()).toHaveLength(0); // 只触发一次，之后回到短提示不重复播长链
  });

  it('芸娘根生接口：托付回调置 genshengPromise；ch6-fix-gensheng 有链则播并置 done，无链不吞标记', async () => {
    await cleanAll();
    const { chapter, interact } = await import('../story/chapter1');
    const { scriptChainIds } = await import('../story/script');
    chapter.where = 'ch5-nightroad';

    interact('lampMother');
    expect(chapter.picked.genshengPromise).toBeFalsy(); // 对话未结束不提前置
    await drainTalk();
    expect(chapter.picked.genshengPromise).toBe(true);

    chapter.where = 'ch6-inner';
    chapter.ch6MetRegistryDeacon = true;
    interact('ch6RegistryDeacon');
    const lines = await drainTalk();
    const hasChain = scriptChainIds('ch6-fix-gensheng').length > 0;
    if (hasChain) {
      expect(lines[0].id).toBe('ch6-fix-gensheng');
      expect(chapter.picked.genshengDone).toBe(true);
    } else {
      // P2 链未落盘时回落普通核档执事台词，且绝不吞掉后续可触发标记
      expect(lines[0].id).not.toBe('ch6-fix-gensheng');
      expect(chapter.picked.genshengDone).toBeFalsy();
      expect(chapter.picked.genshengPromise).toBe(true);
    }
  });
});
