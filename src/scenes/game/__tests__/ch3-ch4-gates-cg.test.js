import { afterEach, describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { gateInside } from '../maps/MapGate';

function resetAllTalk(storyStore) {
  const { closeTalkForce, resetStory } = storyStore;
  closeTalkForce();
  resetStory();
}

afterEach(async () => {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  const cs = await import('../story/cutsceneStore');
  if (cs.cutscene.active) cs.finishCutscene();
});

describe('不见村双出口与黄山步道接入第四章', () => {
  it('路网拓扑：不见村上行只有村外和黄山步道两个口（另有回程松间石阶），黄山步道接乱石坡再接请山台各图', () => {
    const bujianTos = LINKS.bujian.leave.map((g) => g.to).sort();
    expect(bujianTos).toEqual(['bujian-edge', 'huangshan', 'songjie']);
    expect(LINKS.bujian.leave.some((g) => g.to === 'ch4-luanshi')).toBe(false);
    expect(LINKS['bujian-edge'].leave.map((g) => g.to)).toEqual(['bujian']);

    expect(LINKS.huangshan.leave.map((g) => g.to).sort()).toEqual(['bujian', 'ch4-luanshi']);
    expect(LINKS['ch4-luanshi'].leave.map((g) => g.to).sort()).toEqual(['ch4-tingfeng', 'huangshan']);
    expect(LINKS['ch4-tingfeng'].leave.map((g) => g.to).sort()).toEqual(['ch4-luanshi', 'ch4-qingshan', 'ch5-nightroad']); // 听风台侧台另开下山口去第五程夜路（askDown 后放行）

    // 两块北口石碑不叠在一起，且触发盒互不相交
    const gEdge = LINKS.bujian.leave.find((g) => g.to === 'bujian-edge');
    const gTrail = LINKS.bujian.leave.find((g) => g.to === 'huangshan');
    expect(Math.hypot(gEdge.x - gTrail.x, gEdge.z - gTrail.z)).toBeGreaterThan(3.5);
    for (let x = -8; x <= 8; x += 0.25) {
      for (let z = -36; z <= -24; z += 0.25) {
        const a = gateInside(gEdge.kind, gEdge.x, gEdge.z, gEdge.halfW, gEdge.halfD, x, z);
        const b = gateInside(gTrail.kind, gTrail.x, gTrail.z, gTrail.halfW, gTrail.halfD, x, z);
        expect(a && b, `触发盒重叠于 ${x},${z}`).toBe(false);
      }
    }
  });

  it('所有新旧落点安全：不卡碰撞、不压任何 leave 触发盒', async () => {
    for (const id of ['bujian', 'bujian-edge', 'huangshan', 'ch4-luanshi']) {
      const mod = await import(`../maps/${id}/map.js`);
      const map = mod.default;
      const links = LINKS[id];
      for (const [place, land] of Object.entries(links.land)) {
        expect(Math.abs(land.x), `${id}.${place} x`).toBeLessThan(map.HALF - 5);
        expect(Math.abs(land.z), `${id}.${place} z`).toBeLessThan(map.HALF - 5);
        const r = map.resolvePlayerObstacles(land.x, land.z);
        expect(Math.hypot(r.x - land.x, r.z - land.z), `${id}.${place} 卡碰撞`).toBeLessThan(0.15);
        for (const g of links.leave) {
          expect(gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, land.x, land.z), `${id}.${place} 压在去 ${g.to} 的牌子上`).toBe(false);
        }
      }
    }
  });

  it('仙使未现身时双口物理封死：多车道向北硬走全部被竹栏挡住，够不到触发盒；点热点有提示不切图', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const obs = await import('../maps/bujian/obstacles');
    resetAllTalk(ss);
    ch1.chapter.started = true;
    ch1.chapter.where = 'bujian';
    ch1.chapter.beat = 'hearth';
    ch1.chapter.seals = 0;
    await reg.loadMap('bujian');

    expect(ch1.canEnterEdge()).toBe(false);
    expect(ch1.canLeaveVillage()).toBe(false);

    // 覆盖两条净车道所有可站车道横坐标，模拟玩家按 W 往北走
    for (const laneX of [-3.0, -2.7, -2.4, -2.1, -1.7, -1.15, 1.25, 1.6, 2.0, 2.25, 2.6, 3.0, 3.25]) {
      let x = laneX;
      let z = -24.5;
      let everTriggered = false;
      for (let step = 0; step < 120; step++) {
        const r = obs.resolvePlayerObstacles(x, z - 0.08);
        x = r.x;
        z = r.z;
        for (const g of LINKS.bujian.leave) {
          if (gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, x, z)) everTriggered = true;
        }
      }
      expect(everTriggered, `车道 x=${laneX} 在封锁期进入了触发盒（停在 z=${z.toFixed(2)}）`).toBe(false);
      expect(z, `车道 x=${laneX} 必须真的向北推进并停在栏前`).toBeLessThan(-27.5);
      expect(z, `车道 x=${laneX} 越过封栏`).toBeGreaterThan(-29.0);
    }

    await ch1.leaveVillage();
    expect(reg.getMapId()).toBe('bujian');
    ss.closeTalkForce();
    await ch1.enterEdge();
    expect(reg.getMapId()).toBe('bujian');
    while (ss.story.talkId) ss.advanceTalk();
    expect(ss.currentLine()).toBeNull();
  });

  it('拆符阶段只开村外口、不开黄山步道口；仙使主线处理完后才开放黄山步道并完整串联第四章', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const obs = await import('../maps/bujian/obstacles');
    resetAllTalk(ss);
    ch1.chapter.started = true;
    ch1.chapter.where = 'bujian';
    ch1.chapter.beat = 'rite';
    ch1.chapter.seals = 0;
    ch1.chapter.climbed = false;
    ch1.chapter.huTrailSeen = false;
    await reg.loadMap('bujian');

    expect(ch1.canEnterEdge()).toBe(true);
    expect(ch1.canLeaveVillage()).toBe(false);

    // 按真实物理推挤模拟走路，返回第一个撞上的 leave（还原 Player 每帧碰撞与 MapGate 触发）
    const simulateLane = (startX, startZ) => {
      let x = startX, z = startZ;
      for (let i = 0; i < 200; i++) {
        const r = obs.resolvePlayerObstacles(x, z - 0.06);
        x = r.x; z = r.z;
        for (const g of LINKS.bujian.leave) {
          if (gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, x, z)) return { to: g.to, x, z };
        }
        if (z < -33) return { to: 'escaped-untriggered', x, z };
      }
      return { to: 'blocked', x, z };
    };
    // 拆符期：左车道去村外各偏移均命中 bujian-edge；右车道任何横向偏移都进不去黄山步道
    for (let lx = -3.05; lx <= -1.09; lx += 0.2) {
      expect(simulateLane(lx, -25).to, `拆符期左车道可站中心 ${lx.toFixed(2)} 走向`).toBe('bujian-edge');
    }
    for (let rx = 1.19; rx <= 3.31; rx += 0.2) {
      expect(simulateLane(rx, -25).to, `拆符期右车道可站中心 ${rx.toFixed(2)} 不应放行`).toBe('blocked');
    }

    await ch1.enterEdge();
    expect(reg.getMapId()).toBe('bujian-edge');
    // 村外北端是封死的塌方不是出口，不能旁跳去第四章
    const eobs = await import('../maps/bujian-edge/obstacles');
    let ez = -34;
    for (let i = 0; i < 100; i++) ez = eobs.resolvePlayerObstacles(0, ez - 0.08).z;
    expect(ez).toBeGreaterThan(-38.2);
    await ch1.leaveEdgeNorth();
    expect(reg.getMapId()).toBe('bujian-edge');
    while (ss.story.talkId) ss.advanceTalk();
    await ch1.returnFromEdge();
    expect(reg.getMapId()).toBe('bujian');

    // 拆完 3 符但仙使主线还没演完（beat 仍是 rite）时依然不能上山
    ch1.chapter.seals = 3;
    ch1.chapter.beat = 'rite';
    ss.closeTalkForce();
    expect(ch1.envoyStoryDone()).toBe(false);
    await ch1.leaveVillage();
    expect(reg.getMapId()).toBe('bujian');

    // 演完 envoy-7..30 后 beat=envoy 且 seals=3：放行 → 黄山步道 → 乱石坡 → 回程闭环
    ch1.chapter.beat = 'envoy';
    ss.closeTalkForce();
    expect(ch1.envoyStoryDone()).toBe(true);
    // 仙使了结后：右车道各偏移真实模拟走路都只进 huangshan 触发盒，绝不串去 bujian-edge
    for (let rx = 1.2; rx <= 3.3; rx += 0.2) {
      let x = rx, z = -25, hitTo = null;
      for (let i = 0; i < 200 && !hitTo; i++) {
        const r = obs.resolvePlayerObstacles(x, z - 0.06);
        x = r.x; z = r.z;
        for (const g of LINKS.bujian.leave) {
          if (gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, x, z)) hitTo = g.to;
        }
      }
      expect(hitTo, `仙使了结后右车道 ${rx} 走向`).toBe('huangshan');
    }
    await ch1.leaveVillage();
    expect(reg.getMapId()).toBe('huangshan');
    expect(ch1.chapter.where).toBe('huangshan');
    expect(ss.currentLine()?.text || '').toContain('不见村');
    while (ss.story.talkId) ss.advanceTalk();

    // 再进出一次不再重复播首次引入
    await ch1.returnVillage();
    expect(reg.getMapId()).toBe('bujian');
    await ch1.leaveVillage();
    expect(reg.getMapId()).toBe('huangshan');
    expect(ss.story.talkId).toBe('');

    await ch1.leaveHuangshan();
    expect(reg.getMapId()).toBe('ch4-luanshi');
    expect(ch1.chapter.climbed).toBe(true);
    expect(ss.currentLine()?.text || '').toContain('不见村');
    while (ss.story.talkId) ss.advanceTalk();
    await ch1.returnFromLuanshi();
    expect(reg.getMapId()).toBe('huangshan');
  });

  it('剧情文本、技能特效与锚点全部通过 checkScript，新增技能 id 在 StoryFx 中都有画法', async () => {
    const { checkScript, scriptChainIds } = await import('../story/script');
    const { STORY_FX } = await import('../fx/storyFxCatalog');
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../fx/StoryFx.jsx', import.meta.url), 'utf8');
    expect(checkScript()).toEqual([]);
    const newIds = ['sword-qi-slash', 'golden-tethers', 'seal-shatter', 'sword-ward', 'heavenly-stamp', 'wulai-charge', 'wulai-cleave', 'mountain-pulse', 'mountain-answer'];
    for (const id of newIds) {
      expect(STORY_FX[id], `缺目录 ${id}`).toBeTruthy();
      expect(src).toContain(`'${id}'`);
    }
    const { storyAnchor } = await import('../maps/anchors');
    expect(storyAnchor('bujian-edge', 'sealGate')).toBeTruthy();
    expect(storyAnchor('ch4-qingshan', 'ask')).toBeTruthy();
    expect(scriptChainIds('xie-after-12').length).toBe(8);
  });
});

describe('第三、四章 PPT 式 CG 过场系统', () => {
  it('CG 分镜表字段完整；凡绑定 lineIds 的场次，字幕句序列与原剧本链完全一致（一句不漏、顺序一致）', async () => {
    const { CUTSCENES, cutsceneReady, cutsceneReadiness } = await import('../story/cutscenes');
    const { scriptChainIds } = await import('../story/script');
    expect(Object.keys(CUTSCENES).length).toBe(14);
    for (const def of Object.values(CUTSCENES)) {
      expect(def.slots.length, def.id).toBeGreaterThan(0);
      for (const s of def.slots) {
        expect(s.file.startsWith('ch')).toBe(true);
        expect(['zoomIn', 'zoomOut', 'panLeft', 'panRight']).toContain(s.motion);
      }
      if (def.slots.every((s) => s.lineIds)) {
        const covered = def.slots.flatMap((s) => s.lineIds);
        expect(covered, `${def.id} 字幕未完整覆盖原链`).toEqual(scriptChainIds(def.startId));
      }
      // 缺图保护：空清单必未就绪；当前用户给的 9 张 JPG 已落盘，全部槽位在清单里即启用
      expect(cutsceneReady(def.id, [])).toBe(false);
      expect(cutsceneReady(def.id, def.slots.map((s) => s.file))).toBe(true);
      expect(cutsceneReady(def.id)).toBe(true);
    }
    expect(Object.keys(CUTSCENES).sort()).toEqual([
      'ch10-cg-e1-qingwu-taken', 'ch10-cg-e2-cut-thread', 'ch10-cg-e2-luchen-thunder',
      'ch10-cg-e3-gate-breach', 'ch10-cg-e3-wanning-sword', 'ch10-cg-e4-dinner-call',
      'ch10-cg-e4-hands-home', 'ch10-cg-e4-sisters-lamp',
      'ch3-xie-flashback', 'ch4-first-outside', 'ch4-memory-taken',
      'ch5-daozhi-flight', 'ch5-daozhi-rescue', 'ch6-gate-riddle',
    ]);
    // 磁盘文件与启用槽位严格一致：无未引用的废弃图片残留
    const { existsSync, readdirSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { PRESENT_CG_FILES } = await import('../story/cgManifest');
    const expectedFiles = Object.values(CUTSCENES).flatMap((d) => d.slots.map((s) => s.file)).sort();
    expect([...PRESENT_CG_FILES].sort()).toEqual(expectedFiles);
    for (const f of PRESENT_CG_FILES) expect(existsSync(join(process.cwd(), 'public/cg', f)), f).toBe(true);
    const walkDisk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkDisk(join(dir, e.name)) : [join(dir, e.name)]));
    const diskFiles = walkDisk(join(process.cwd(), 'public/cg')).map((f) => f.replace(`${process.cwd()}/public/cg/`, '')).sort();
    expect(diskFiles).toEqual(expectedFiles);
  });

  it('无 DOM 环境自动回退普通 playScript；3D 优先场次（如群山回应）直接放 3D 技能特效不走 CG', async () => {
    const ss = await import('../story/storyStore');
    const { playScript, playScriptWithCg } = await import('../story/script');
    const cs = await import('../story/cutsceneStore');
    const { clearStoryFx, storyFxList } = await import('../fx/storyFxStore');
    ss.resetStory();
    const ok = playScriptWithCg('ch4-cost', 'ch4-memory-taken');
    expect(ok).toBe(false); // 单测无 DOM → 走原剧本回退，文案一句不少
    expect(cs.cutscene.active).toBe(false);
    expect(ss.currentLine()?.text).toContain('小武没有觉得疼');
    while (ss.story.talkId) ss.advanceTalk();

    await (await import('../maps/registry.js')).loadMap('ch4-qingshan');
    clearStoryFx();
    playScript('ch4-allow');
    expect(storyFxList().some((i) => i.id === 'mountain-answer')).toBe(true); // 3D 群山回应天光特效直接放
    expect(cs.cutscene.active).toBe(false);
    while (ss.story.talkId) ss.advanceTalk();
    clearStoryFx();
  });

  it('CG 播放器：同图翻多句再切下一张、播放期锁死移动与对话输入、跳过也触发 onDone 且释放锁', async () => {
    const cs = await import('../story/cutsceneStore');
    const ss = await import('../story/storyStore');
    ss.resetStory();
    if (cs.cutscene.active) cs.finishCutscene();

    let doneCount = 0;
    const ok = cs.startCutscene({
      id: 'test-cg',
      title: '测试过场',
      force: true,
      slides: [
        { src: '/cg/a.jpg', file: 'a.jpg', motion: 'zoomIn', lines: [{ name: '', text: '甲1', portrait: '', marks: null }, { name: '晚宁', text: '甲2', portrait: '/p.jpg', marks: null }] },
        { src: '/cg/b.jpg', file: 'b.jpg', motion: 'panLeft', lines: [{ name: '', text: '乙1', portrait: '', marks: null }] },
      ],
      onDone: () => { doneCount += 1; },
    });
    expect(ok).toBe(true);
    expect(cs.cutscene.active).toBe(true);
    expect(ss.story.talkId).toBe('__cutscene__');

    // 原对话 advanceTalk / choose / closeTalk 全部被拦截
    ss.advanceTalk();
    ss.closeTalk();
    expect(cs.cutscene.lineIndex).toBe(0);
    expect(ss.story.talkId).toBe('__cutscene__');

    cs.advanceCutscene();
    let v = cs.cutsceneView();
    expect(v.slideIndex).toBe(0);
    expect(v.lineIndex).toBe(1);
    expect(v.line.text).toBe('甲2');

    cs.advanceCutscene();
    v = cs.cutsceneView();
    expect(v.slideIndex).toBe(1);
    expect(v.lineIndex).toBe(0);
    expect(v.line.text).toBe('乙1');

    cs.advanceCutscene(); // 最后一张最后一句 → 结束
    expect(cs.cutscene.active).toBe(false);
    expect(doneCount).toBe(1);
    expect(ss.story.talkId).toBe('');
    ss.playLines([{ id: 'n1', name: '', text: '普通台词继续', portrait: '' }], null);
    expect(ss.currentLine()?.text).toBe('普通台词继续');
    ss.closeTalkForce();

    // 再测跳过：也执行一次 onDone 并释放锁
    cs.startCutscene({
      id: 'test-cg-2',
      force: true,
      slides: [{ src: '/cg/c.jpg', file: 'c.jpg', lines: [{ name: '', text: '只看一半', portrait: '', marks: null }] }],
      onDone: () => { doneCount += 1; },
    });
    cs.skipCutscene();
    cs.skipCutscene(); // 幂等：不会二次回调
    expect(doneCount).toBe(2);
    expect(ss.story.talkId).toBe('');
  });
});

describe('第四章祈请法阵 20 秒快节奏', () => {
  it('理想站台 15 秒内充满；正常走位躲震（80% 时间站台心、符圈减速照常生效）20 秒内搞定且不弹对话暂停法阵', async () => {
    const { startRite, stopRite, tickRite, rite } = await import('../story/askRite');
    const { ASK } = await import('../maps/ch4-qingshan/layout');
    const { world, combat } = await import('../stores/combatStore');
    const ss = await import('../story/storyStore');
    ss.closeTalkForce();
    world.paused = false;
    combat.dead = false;
    combat.hp = 999;
    combat.maxHp = 999;
    combat.hurt = 0;

    // 1) 理想站位（把玩家放台心、不吃外圈干扰地测纯速率：拿掉符圈阻挡与震击命中）
    let finishedAt = -1;
    let elapsed = 0;
    startRite(() => { finishedAt = elapsed; }, () => {});
    for (let i = 0; i < 500 && rite.on; i++) {
      world.x = ASK.x; world.z = ASK.z;
      rite.seals = [];
      rite.quake = null;
      tickRite(0.1);
      elapsed += 0.1;
    }
    expect(finishedAt, '理想站台应完成祈请').toBeGreaterThan(10);
    expect(finishedAt, '理想站台充满不应超过 15 秒').toBeLessThanOrEqual(15);

    // 2) 模拟带阶段喊话 hook（与 chapter1 行为一致：设 callout 而不弹剧本），符圈减速保留、玩家每 4s 被震退到圈边 1.5s 再回中心
    stopRite();
    ss.closeTalkForce();
    let doneTime = -1;
    let t = 0;
    const phasesSeen = [];
    startRite(() => { doneTime = t; }, (phase) => {
      phasesSeen.push(phase);
      rite.callout = { name: '小武', text: '再' + phase, age: 0 };
    });
    while (rite.on && t < 30) {
      // 每 4.5s 模拟被震退到距台心 4.2m（出 3.2m 圈）持续 1.2s，其余时间站回台心
      const cycle = t % 4.5;
      if (cycle < 1.2) {
        world.x = ASK.x + 4.4; world.z = ASK.z;
      } else {
        world.x = ASK.x; world.z = ASK.z;
      }
      // 不硬吃地震扣血（代表玩家躲开预警圈），保留符圈 muffled 减速
      if (rite.quake && rite.quake.warn <= 0) rite.quake = null;
      tickRite(0.1);
      t += 0.1;
    }
    expect(doneTime, '带容错走位的整场祈请必须在 20 秒内完成').toBeLessThanOrEqual(20);
    expect(phasesSeen).toEqual(expect.arrayContaining([2, 3, 78]));
    // 法阵期间没有被阶段剧本对话打断（story.talkId 未弹阶段剧本，共鸣持续跑到 100%）
    expect(ss.story.talkId).toBe('');
    stopRite();
    world.x = 0; world.z = 0;
  });
});

describe('第三、四章剧情端到端连贯性模拟（只走公开交互接口，不手改中途 beat）', () => {
  it('从松间石阶进不见村一路自然推进到请山台山应归途代价，再全程走回不见村不卡门不丢对白', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const { giveRelic, hasRelic } = await import('../story/relics');
    const { checkScript } = await import('../story/script');
    const { plateForMap } = await import('../story/chapterPlates');
    const { ASK } = await import('../maps/ch4-qingshan/layout');
    const { rite, tickRite } = await import('../story/askRite');
    const { world, combat } = await import('../stores/combatStore');

    ss.resetStory();
    ss.closeTalkForce();
    const { chapter } = ch1;
    const drain = async () => {
      for (let k = 0; k < 40; k++) {
        while (ss.story.talkId && !ss.story.choices) ss.advanceTalk();
        if (ss.story.choices) throw new Error(`模拟遇到未预期的选项卡点：${ss.story.scriptId} ${ss.story.text}`);
        await new Promise((r) => setTimeout(r, 8));
        if (!ss.story.talkId) {
          await new Promise((r) => setTimeout(r, 25));
          if (!ss.story.talkId) return;
        }
      }
      throw new Error('对话链没有在预期内结束（存在循环或无穷回调）');
    };

    // —— 第二章末正常条件进第三章 ——
    expect(checkScript()).toEqual([]);
    chapter.cleared = true;
    chapter.woke = true;
    giveRelic('creed');
    chapter.where = 'songjie';
    chapter.beat = 'song';
    await reg.loadMap('songjie');
    await ch1.leaveSong();
    expect(reg.getMapId()).toBe('bujian');
    expect(chapter.beat).toBe('village');
    await drain();
    expect(chapter.beat).toBe('hearth');
    // 村初探索期两个上行口都不开
    expect(ch1.canEnterEdge()).toBe(false);
    expect(ch1.canLeaveVillage()).toBe(false);

    // 找青芜与老村长问话 → 村口来人出现
    ch1.interact('qingwu');
    await drain();
    ch1.interact('threshold');
    await drain();
    expect(chapter.metQing).toBe(true);
    expect(chapter.metDoor).toBe(true);
    expect(ch1.spots().some((s) => s.id === 'envoy')).toBe(true);

    // 触发仙使 → 看完链 beat=rite、三符任务开启
    ch1.interact('envoy');
    await drain();
    expect(chapter.beat).toBe('rite');
    expect(chapter.seals).toBe(0);
    expect(ch1.canEnterEdge()).toBe(true);
    expect(ch1.canLeaveVillage()).toBe(false);

    // 去村外按顺序拆三仙符，第三枚拆完自动回不见村并播仙使挡印链
    await ch1.enterEdge();
    expect(reg.getMapId()).toBe('bujian-edge');
    await ch1.breakSeal('seal-gate');
    await drain();
    await ch1.breakSeal('seal-road');
    await drain();
    const p3 = ch1.breakSeal('seal-slope');
    await drain(); // 点完 seal-3 提示，留在村外不自动传回
    await p3;
    expect(reg.getMapId()).toBe('bujian-edge');
    expect(ss.story.talkId).toBe('');
    await ch1.returnFromEdge(); // 玩家自己走回不见村
    expect(reg.getMapId()).toBe('bujian');
    expect(ch1.noteEnvoyReturnWatch(-2, -20)).toBe(false); // 离得远不触发
    expect(ch1.chapterView().xiePose?.key).toBe('ready'); // 谢孤鸿在界碑旁候着可见
    expect(ch1.noteEnvoyReturnWatch(0, 2.5)).toBe(true); // 走近到看清两人的距离触发
    await drain(); // 播完 envoy-7 全链
    expect(chapter.beat).toBe('envoy');
    expect(chapter.seals).toBe(3);
    expect(ch1.envoyStoryDone()).toBe(true);
    expect(ch1.canLeaveVillage()).toBe(true);
    expect(hasRelic('jade')).toBe(true); // 正史山纹玉片在
    expect(ch1.chapterView().envoy, '白岑退入雾中后立绘不应继续站在村口').toBe(false);
    expect(ch1.chapterView().xiePose?.key).toBe('hurt');

    // 找受伤谢孤鸿说话：两段链（3D 前半 + 后半回忆）必须无缝播完 19 句且不卡
    ch1.interact('xie');
    await drain();
    expect(ss.story.talkId).toBe('');

    // 补领缝针并走黄山步道口离开不见村
    if (!hasRelic('needle')) {
      ch1.interact('needlePickup');
      await drain();
    }
    await ch1.leaveVillage();
    expect(reg.getMapId()).toBe('huangshan');
    expect(plateForMap('huangshan')?.id).toBe('ch4');
    await drain();
    expect(hasRelic('needle')).toBe(true); // 上山前必带缝针补齐

    // 黄山步道上的两个景点可交互，随后北口进乱石坡
    ch1.interact('ridgeCarve');
    await drain();
    ch1.interact('ridgeSign');
    await drain();
    await ch1.leaveHuangshan();
    expect(reg.getMapId()).toBe('ch4-luanshi');
    await drain(); // ch4-arrive 链完整播完

    ch1.interact('lookStone');
    await drain();
    await ch1.leaveLuanshi();
    expect(reg.getMapId()).toBe('ch4-tingfeng');
    ch1.interact('windDeck');
    await drain();
    ch1.interact('brokenAsk');
    await drain();
    await ch1.leaveTingfeng();
    expect(reg.getMapId()).toBe('ch4-qingshan');

    // 请山台前 → 台心立誓（悟武来、开祈请共鸣）
    ch1.lookPeak();
    const frontTexts = [];
    while (ss.story.talkId) { frontTexts.push(ss.currentLine()?.text || ''); ss.advanceTalk(); }
    await drain();
    const frontAll = frontTexts.join('');
    expect(frontAll).toContain('我愿意'); // 她主动愿意为村民牺牲
    expect(frontAll).toContain('先问过我答不答应'); // 被晚宁拦下
    expect(frontAll).toContain('把这个念头收回去'); // 被小武拦下
    expect(frontAll).toContain('我不想选'); // 保留核心钩子但含义变成抗拒绝路
    expect(frontAll).toContain('两条死路');
    expect(frontAll).not.toContain('为什么你们都要我选'); // 不再有显得自私的质问
    expect(chapter.askFront).toBe(true);
    ch1.interact('askCenter');
    await drain();
    expect(chapter.wulaiAwake).toBe(true);
    expect(rite.on).toBe(true);

    // 祈请法阵：按游戏真实逻辑（对话开着才暂停；现在阶段不弹窗所以不间断）推进，验证 ≤ 20 秒完成
    resetCombatSafe();
    world.paused = false;
    let activeSeconds = 0;
    for (let i = 0; i < 600 && rite.on; i++) {
      if (!ss.story.talkId) {
        tickRite(0.05);
        activeSeconds += 0.05;
      }
      if (combat.dead) ch1.noteAskFight();
      combat.hp = Math.max(combat.hp, 80);
      world.x = ASK.x;
      world.z = ASK.z;
      if (ss.story.talkId) break; // 法阵中途一旦弹对话就是非预期打断
    }
    expect(rite.on, '祈请在模拟内未完成').toBe(false);
    expect(activeSeconds, `祈请净耗时 ${activeSeconds.toFixed(2)}s 必须 ≤20s`).toBeLessThanOrEqual(20);
    expect(chapter.askHeard).toBe(true);

    // 后续「允 → 抵押 → 周伯出村 → 青芜问 → 远空仙魔」整串回调跑完：应留在请山台不自动传送
    for (let guard = 0; guard < 40; guard++) {
      await drain();
      if (!rite.on && !ss.story.talkId && chapter.askCost && reg.getMapId() === 'ch4-qingshan') break;
      await new Promise((r) => setTimeout(r, 30));
    }
    expect(reg.getMapId()).toBe('ch4-qingshan');
    expect(chapter.askCost).toBe(true);
    expect(chapter.askHeard).toBe(true);
    expect(chapter.askDown).toBe(false);

    // 玩家自己从请山台南口走回听风台北口（走真实 MapGate onEnter 函数 returnTingfeng）
    await ch1.returnTingfeng();
    expect(reg.getMapId()).toBe('ch4-tingfeng');
    expect(chapter.where).toBe('ch4-tingfeng');
    expect(chapter.askDown).toBe(false);
    // 沿引路光点真实碰撞步行到 DECK，途中由接近触发自动播放 ch4-down
    const { ASK_DOWN_GUIDE_LIGHTS } = await import('../maps/ch4-tingfeng/layout');
    const { resolvePlayerObstacles } = await import('../maps/ch4-tingfeng/obstacles');
    let px = 0, pz = -88, autoFired = false;
    outer: for (const [tx, tz] of ASK_DOWN_GUIDE_LIGHTS) {
      for (let step = 0; step < 300; step++) {
        if (ch1.noteTingfengStoryWatch(px, pz)) { autoFired = true; break outer; }
        const dx = tx - px, dz = tz - pz, d = Math.hypot(dx, dz);
        if (d < 0.3) break;
        const st = Math.min(0.35, d);
        const r = resolvePlayerObstacles(px + (dx / d) * st, pz + (dz / d) * st);
        px = r.x; pz = r.z;
      }
    }
    expect(autoFired).toBe(true);
    expect(ss.story.scriptId).toBe('ch4-down');
    await drain();
    // 新流程：听风台下山剧情完毕自动触发道人御剑接引至第5章夜路，无需玩家走到门牌
    for (let g = 0; g < 80 && (ss.story.talkId || reg.getMapId() !== 'ch5-nightroad'); g++) {
      while (ss.story.talkId && !ss.story.choices) ss.advanceTalk();
      await new Promise((r) => setTimeout(r, 15));
    }
    await drain();
    expect(chapter.askDown).toBe(true);
    expect(hasRelic('mark')).toBe(true);
    expect(reg.getMapId()).toBe('ch5-nightroad');
    expect(chapter.CH05_escort_met).toBe(true);
    expect(hasRelic('soulPill')).toBe(true);

    // —— 从第5章夜路走回听风台再回不见村：验证往返门与第四章回程不被卡死 ——
    await ch1.leaveNightroadToTingfeng();
    expect(reg.getMapId()).toBe('ch4-tingfeng');
    await ch1.returnLuanshi();
    expect(reg.getMapId()).toBe('ch4-luanshi');
    await ch1.returnFromLuanshi();
    expect(reg.getMapId()).toBe('huangshan');
    await ch1.returnVillage();
    expect(reg.getMapId()).toBe('bujian');
    expect(ch1.envoyStoryDone()).toBe(true);
    expect(ch1.canLeaveVillage()).toBe(true);
    // 回村后点谢孤鸿依然有回应（不会因为 beat 变成 ask 而无响应）
    ch1.interact('xie');
    expect(ss.story.talkId).not.toBe('');
    await drain();
    // 还能再次走上黄山步道
    await ch1.leaveVillage();
    expect(reg.getMapId()).toBe('huangshan');

    function resetCombatSafe() {
      combat.dead = false;
      combat.hp = combat.maxHp || 200;
      combat.hurt = 0;
    }
  }, 120000);
});

describe('剧情试玩直达入口 startStoryEntry', () => {
  it('四个档位分别落在正确地图、正确剧情状态并播放对应开场，后续能继续自然推进', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const { plateForMap } = await import('../story/chapterPlates');
    const { giveRelic } = await import('../story/relics');

    // 1) bujian 完整开场 → village-1 → drain 后 hearth
    ss.resetStory(); ss.closeTalkForce();
    await ch1.startStoryEntry('bujian');
    expect(reg.getMapId()).toBe('bujian');
    expect(ch1.chapter.beat).toBe('village');
    expect(ss.currentLine()?.text || '').not.toBe('');
    expect(ch1.canEnterEdge()).toBe(false);
    expect(ch1.canLeaveVillage()).toBe(false);
    for (let g = 0; ss.story.talkId && g++ < 60;) ss.advanceTalk();
    expect(ch1.chapter.beat).toBe('hearth');

    // 2) bujian-seal 直接仙使降临链 → 播完到 rite
    ss.resetStory(); ss.closeTalkForce();
    await ch1.startStoryEntry('bujian-seal');
    expect(reg.getMapId()).toBe('bujian');
    expect(ss.story.scriptId).toBe('envoy-1');
    for (let g = 0; ss.story.talkId && g++ < 60;) ss.advanceTalk();
    expect(ch1.chapter.beat).toBe('rite');
    expect(ch1.canEnterEdge()).toBe(true);
    expect(ch1.canLeaveVillage()).toBe(false);

    // 3) bujian-return 落北口，三符已拆但靠近触发未播；走近能触发
    ss.resetStory(); ss.closeTalkForce();
    await ch1.startStoryEntry('bujian-return');
    expect(reg.getMapId()).toBe('bujian');
    expect(ch1.chapter.seals).toBe(3);
    expect(ch1.chapter.beat).toBe('rite');
    expect(ss.story.talkId).toBe('');
    expect(ch1.canLeaveVillage()).toBe(false); // 未看冲突前黄山仍锁
    expect(ch1.noteEnvoyReturnWatch(0, 2.5)).toBe(true);
    for (let g = 0; ss.story.talkId && g++ < 60;) ss.advanceTalk();
    expect(ch1.canLeaveVillage()).toBe(true);

    // 4) ch4-front 直接播青芜新「我不想选」链，plate 是第四程
    ss.resetStory(); ss.closeTalkForce();
    giveRelic('creed');
    await ch1.startStoryEntry('ch4-front');
    expect(reg.getMapId()).toBe('ch4-qingshan');
    expect(ch1.chapter.askFront).toBe(true);
    expect(plateForMap('huangshan')?.id).toBe('ch4');
    for (let g = 0; ss.story.talkId && g++ < 40;) ss.advanceTalk();
    expect(ch1.chapter.askFront).toBe(true);
    ss.closeTalkForce();
  });
});


describe('第四章听风台：上山埋种 → 下山走回同处呼应', () => {
  it('听风台观景台台缘地形连续无 14m 断崖环，两座桥端与台面高度不受损', async () => {
    const hf = await import('../maps/ch4-tingfeng/heightfield');
    // 18.4m 原断崖环位置：groundHeight 在圆周相邻 0.05m 内不得有突变（桥体边缘跳过 groundHeight 无跳变本就连续）
    let maxJump = 0;
    for (let deg = 0; deg < 360; deg += 1) {
      const a = (deg * Math.PI) / 180;
      const h1 = hf.groundHeight(hf.DECK.x + Math.cos(a) * 18.35, hf.DECK.z + Math.sin(a) * 18.35);
      const h2 = hf.groundHeight(hf.DECK.x + Math.cos(a) * 18.45, hf.DECK.z + Math.sin(a) * 18.45);
      maxJump = Math.max(maxJump, Math.abs(h2 - h1));
    }
    // 原断崖环跳变达 14.12m；圈内局部会擦过山脊自带 riseCliff 岩脚台阶（~1.5m），故以 2.5m 断言断崖消失
    expect(maxJump).toBeLessThan(2.5);
    // 台面中心仍是原高度 21.64，两座沟桥端点高度仍与台面和主脊一致
    expect(hf.terrainHeight(hf.DECK.x, hf.DECK.z)).toBeCloseTo(21.644, 2);
    expect(hf.terrainHeight(-10.4, -32.8)).toBeGreaterThan(21.0);
  });

  it('上山路过听风台：南北落点不误触，走近观景台触发一次 ch4-tingfeng-seed，埋伸手试风/记风记路/代价伏笔', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    ss.resetStory();
    ss.closeTalkForce();
    ch1.resetChapterForTest?.();
    const c = ch1.chapter;
    c.started = true; c.cleared = true; c.climbed = true; c.where = 'ch4-tingfeng'; c.beat = 'envoy';
    c.askHeard = false; c.askCost = false; c.askDown = false; c.askTingfengSeed = false; c.askVow = false;
    await reg.enterMap('ch4-tingfeng', { place: 'south' });
    expect(ch1.noteTingfengStoryWatch(0, 88)).toBe(false); // 南口落点不触发
    expect(ch1.noteTingfengStoryWatch(0, -88)).toBe(false); // 北口落点不触发
    // 上山主路进圈点
    expect(ch1.noteTingfengStoryWatch(-3.5, -25.5)).toBe(true);
    expect(ss.story.scriptId).toBe('ch4-tingfeng-seed');
    expect(c.askTingfengSeed).toBe(true);
    const texts = [];
    for (let g = 0; ss.story.talkId && g++ < 40; g++) { texts.push(ss.currentLine()?.text || ''); ss.advanceTalk(); }
    const all = texts.join('\n');
    expect(all).toContain('伸出袖口'); // 伸手试风动作（呼应下山「没有再伸手」）
    expect(all).toContain('太阳会被云挡住，风不会'); // 下山逐字呼应句
    expect(all).toContain('山只记人'); // 断碑代价预示
    expect(all).toContain('你记风，我记路'); // 晚宁情感线约定
    expect(all).toContain('跟着我');
    expect(ss.story.talkId).toBe('');
    // 对话播完后再次站在圈里也不重播
    expect(ch1.noteTingfengStoryWatch(-11.6, -38)).toBe(false);
    ss.closeTalkForce();
  });

  it('下山呼应版 ch4-down 对没做风口支线（sideWind=false）的玩家也完整播放前两句与所有呼应句，立绘引路且不压门', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const { ASK_DOWN_GUIDE_LIGHTS } = await import('../maps/ch4-tingfeng/layout');
    const { QINGSHAN_DESCEND_LIGHTS } = await import('../maps/ch4-qingshan/layout');
    const { resolvePlayerObstacles } = await import('../maps/ch4-tingfeng/obstacles');
    const { gateInside } = await import('../maps/MapGate.jsx').catch(() => import('../maps/gateInside.js')).catch(() => ({}));

    // 1) 请山台引路点：全部碰撞可站，且不在南口 backTingfeng (0,103) stele 触发盒内（默认半宽1.2、半深1.05）
    for (const [x, z] of QINGSHAN_DESCEND_LIGHTS) {
      expect(Math.abs(x - 0) < 1.2 && Math.abs(z - 103) < 1.05).toBe(false);
    }
    // 晚宁青芜引路立绘也在触发盒外
    const c = ch1.chapter;
    c.where = 'ch4-qingshan'; c.askHeard = true; c.askDown = false;
    const qv = ch1.chapterView();
    expect(qv.wanPose.key).toBe('descend');
    expect(Math.abs(qv.wanPose.x) < 1.2 && Math.abs(qv.wanPose.z - 103) < 1.05).toBe(false);

    // 2) 听风台 14 颗引路点自身全部零碰撞挤压
    for (const [x, z] of ASK_DOWN_GUIDE_LIGHTS) {
      const r = resolvePlayerObstacles(x, z);
      expect(Math.hypot(r.x - x, r.z - z)).toBeLessThan(0.05);
    }

    // 3) 未做风口支线 sideWind=false，回到听风台走近自动触发
    ss.resetStory();
    ss.closeTalkForce();
    reg.setMapId('ch4-tingfeng');
    c.where = 'ch4-tingfeng'; c.askHeard = true; c.askCost = true; c.askDown = false; c.sideWind = false; c.beat = 'ask';
    expect(ch1.noteTingfengStoryWatch(0, -88)).toBe(false); // 远距离不触发
    expect(ch1.noteTingfengStoryWatch(-9.5, -34)).toBe(true); // 走进无遮挡观景台触发圈
    expect(ss.story.scriptId).toBe('ch4-down');
    const texts = [];
    // 只采 ch4-down 本段台词：播完会自动接道人引子（ch4-daozhi-arrive），此处 closeTalkForce 截断防异步切图串场
    for (let g = 0; ss.story.talkId && (ss.story.scriptId || '').startsWith('ch4-down') && g++ < 40; g++) {
      texts.push(ss.currentLine()?.text || '');
      ss.advanceTalk();
    }
    ss.closeTalkForce();
    const all = texts.join('\n');
    expect(texts[0]).toContain('没有再伸手');
    expect(texts[1]).toContain('以前……我在这里能听见风从哪边来'); // 解开 sideWind 限制，第二句必播
    expect(all).toContain('太阳会被云挡住，风不会');
    expect(all).toContain('那就跟着我');
    expect(all).toContain('风还照吹，路也还在前头');
    expect(all).toContain('往天都峰的路还在云更深处');
    expect(c.askDown).toBe(true);
    expect(c.beat).toBe('ask');
    ss.closeTalkForce();
  });
});

describe('听风台剧情试玩直达档位', () => {
  it('tingfeng-seed 落在圈外沿可自然走进触发；tingfeng-return 落在北口铺引路光点且走近自动触发呼应', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const { resolvePlayerObstacles } = await import('../maps/ch4-tingfeng/obstacles');

    ss.resetStory(); ss.closeTalkForce();
    await ch1.startStoryEntry('tingfeng-seed');
    expect(reg.getMapId()).toBe('ch4-tingfeng');
    expect(ch1.chapter.where).toBe('ch4-tingfeng');
    expect(ch1.chapter.askTingfengSeed).toBe(false);
    // 落点本身不触发，往 DECK 方向走几步进入圈内触发
    expect(ch1.noteTingfengStoryWatch(-2, -23)).toBe(false);
    expect(ch1.noteTingfengStoryWatch(-4, -26)).toBe(true);
    expect(ss.story.scriptId).toBe('ch4-tingfeng-seed');
    ss.closeTalkForce();

    ss.resetStory(); ss.closeTalkForce();
    await ch1.startStoryEntry('tingfeng-return');
    expect(reg.getMapId()).toBe('ch4-tingfeng');
    expect(ch1.chapter.askHeard).toBe(true);
    expect(ch1.chapter.askDown).toBe(false);
    const vp = (await import('../stores/gameSession')).peekPlayerState()?.pos;
    void vp; // node 环境无 Player，立绘由 castStage 跟随后置于可站位
    expect(ch1.chapterView().wanPose).toBeTruthy(); // 晚宁已在场跟随（非死坐标）
    // 沿光点真实步行模拟直到触发
    const { ASK_DOWN_GUIDE_LIGHTS } = await import('../maps/ch4-tingfeng/layout');
    let px = 0, pz = -88, fired = false;
    outer: for (const [tx, tz] of ASK_DOWN_GUIDE_LIGHTS) {
      for (let k = 0; k < 300; k++) {
        if (ch1.noteTingfengStoryWatch(px, pz)) { fired = true; break outer; }
        const dx = tx - px, dz = tz - pz, d = Math.hypot(dx, dz);
        if (d < 0.3) break;
        const r = resolvePlayerObstacles(px + (dx / d) * 0.35, pz + (dz / d) * 0.35);
        px = r.x; pz = r.z;
      }
    }
    expect(fired).toBe(true);
    expect(ss.story.scriptId).toBe('ch4-down');
    for (let g = 0; ss.story.talkId && (ss.story.scriptId || '').startsWith('ch4-down') && g++ < 40;) ss.advanceTalk();
    expect(ch1.chapter.askDown).toBe(true);
    ss.closeTalkForce();
  });
});
