import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { STORY_POINT_BEATS, allStoryPointCoords, storyPointForRole } from '../story/storyPointCast';

/**
 * 用户最新拍板回归锁：
 * - 取消人物跟随；立绘放在当前要触发剧情的剧情点；
 * - 同图绝不出现重复角色立绘；
 * - 剧情先完成一个，再推进到下一个剧情，立绘放到下一个剧情点。
 */
describe('剧情点站位（取消跟随、按完成顺序推进、同图不重复）', () => {
  async function setup() {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const cast = await import('../story/castStage');
    const sim = await import('../stores/combatStore');
    const reg = await import('../maps/registry');
    ss.closeTalkForce();
    ss.resetStory();
    cast.resetCastStage();
    ch1.resetStory?.();
    return { ss, ch1, cast, sim, reg };
  }

  async function freshChapterOn(mapId, patch = {}) {
    const env = await setup();
    const { ch1, cast, sim, reg } = env;
    Object.assign(ch1.chapter, {
      where: mapId, beat: 'envoy', fork: 'together',
      huTrailSeen: true, climbed: true, askFront: false, askHeard: false, askDown: false,
      askLook: false, askStone: false, askStele: false, askDeck: false, askTingfengSeed: false, askCost: false,
    }, patch);
    await reg.enterMap(mapId, { place: true });
    sim.world.x = 0; sim.world.z = mapId === 'huangshan' ? 100 : 0;
    cast.tickCastStage(0.1);
    return { ...env, chapter: ch1.chapter };
  }

  function finishCurrentDialogue(env, cast) {
    let g = 0;
    while (env.ss.story.talkId && g++ < 120) {
      if (env.ss.story.choices) {
        env.ss.choose(env.ss.story.choices[0].id);
        continue;
      }
      env.ss.advanceTalk();
    }
    env.ch1.chapterView(); // 触发 ensureStage 收尾与 heard 标记
    cast.tickCastStage(0.1);
  }

  it('四张第四程图 + 门前山道同行段：玩家大幅移动 50m，立绘纹丝不动守在剧情点（零跟随）', async () => {
    for (const mapId of ['huangshan', 'ch4-luanshi', 'ch4-tingfeng', 'ch4-qingshan']) {
      const env = await freshChapterOn(mapId, {
        huTrailSeen: mapId === 'huangshan' ? false : true,
        climbed: mapId === 'ch4-luanshi' ? false : true,
      });
      const v0 = env.ch1.chapterView();
      if (mapId === 'yudao') continue;
      for (let k = 0; k < 60; k++) {
        env.sim.world.x = k * 0.8;
        env.sim.world.z = 80 - k * 1.2;
        env.cast.tickCastStage(0.1);
        const v = env.ch1.chapterView();
        if (v0.wanPose) expect(Math.hypot(v.wanPose.x - v0.wanPose.x, v.wanPose.z - v0.wanPose.z)).toBeLessThan(0.05);
        if (v0.qingPose) expect(Math.hypot(v.qingPose.x - v0.qingPose.x, v.qingPose.z - v0.qingPose.z)).toBeLessThan(0.05);
      }
    }

    // yudao 同行晚宁段：玩家从 z=30 走到 z=-10，晚宁不跟走
    const ey = await freshChapterOn('yudao', { beat: 'road', fork: 'together', roadMoss: false, cleared: false });
    const y0 = ey.ch1.chapterView().wanPose;
    expect(y0).toBeTruthy();
    for (let z = 30; z >= -10; z -= 1) {
      ey.sim.world.x = 0; ey.sim.world.z = z;
      ey.cast.tickCastStage(0.1);
    }
    const y1 = ey.ch1.chapterView().wanPose;
    expect(Math.hypot(y1.x - y0.x, y1.z - y0.z)).toBeLessThan(0.05);
  });

  it('全部剧情点站位坐标落硬地可站（resolvePlayerObstacles 挤压 < 0.25m），且同 beat 内两人站位不重叠', async () => {
    const maps = {
      huangshan: await import('../maps/huangshan/obstacles').catch(() => null),
      'ch4-luanshi': await import('../maps/ch4-luanshi/obstacles').catch(() => null),
      'ch4-tingfeng': await import('../maps/ch4-tingfeng/obstacles').catch(() => null),
      'ch4-qingshan': await import('../maps/ch4-qingshan/obstacles').catch(() => null),
      yudao: await import('../maps/yudao/obstacles').catch(() => null),
    };
    for (const [mapId, mod] of Object.entries(maps)) {
      const resolve = mod?.resolvePlayerObstacles;
      if (!resolve) continue;
      const pts = allStoryPointCoords(mapId);
      const byBeat = {};
      for (const p of pts) {
        const r = resolve(p.x, p.z);
        expect(Math.hypot(r.x - p.x, r.z - p.z), `${p.beatId} ${p.role} 站位被障碍挤压`).toBeLessThan(0.25);
        byBeat[p.beatId] = byBeat[p.beatId] || [];
        byBeat[p.beatId].push(p);
      }
      for (const [bid, arr] of Object.entries(byBeat)) {
        if (arr.length === 2) {
          expect(Math.hypot(arr[0].x - arr[1].x, arr[0].z - arr[1].z), `${bid} 双人重叠`).toBeGreaterThan(1.5);
        }
      }
    }
  });

  it('黄山按顺序推进：旧行路标剧情未听完时人守在旧行路标旁；听完后立绘撤掉不残留，触发时同框说话', async () => {
    const env = await freshChapterOn('huangshan', { huTrailSeen: true });
    const v1 = env.ch1.chapterView();
    expect(v1.wanPose && v1.qingPose).toBeTruthy();
    // 在旧行路标 (-14.66, 38) 旁（3m 内）
    expect(Math.hypot(v1.wanPose.x - (-14.66), v1.wanPose.z - 38)).toBeLessThan(3);

    // 玩家走到该剧情点，通过原热点 ridgeSign 触发剧情
    env.sim.world.x = v1.wanPose.x; env.sim.world.z = v1.wanPose.z + 1.2;
    env.ch1.interact('ridgeSign');
    expect(env.ss.story.scriptId).toBe('ridge-sign-1');
    // 台词开口阶段：晚宁/青芜立绘在玩家近处可见（人物在场铁律）
    let sawWan = false, sawQing = false;
    for (let g = 0; env.ss.story.talkId && g < 30; g++) {
      const line = env.ss.currentLine();
      if (line?.name === '晚宁' && line.portrait) {
        sawWan = true;
        const v = env.ch1.chapterView();
        expect(v.wanPose).toBeTruthy();
        expect(Math.hypot(v.wanPose.x - env.sim.world.x, v.wanPose.z - env.sim.world.z)).toBeLessThan(10);
      }
      if (line?.name === '青芜' && line.portrait) {
        sawQing = true;
        const v = env.ch1.chapterView();
        expect(v.qingPose).toBeTruthy();
        expect(Math.hypot(v.qingPose.x - env.sim.world.x, v.qingPose.z - env.sim.world.z)).toBeLessThan(10);
      }
      env.ss.advanceTalk();
      env.ch1.chapterView();
    }
    expect(sawWan && sawQing).toBe(true);
    finishCurrentDialogue(env, env.cast);

    // 黄山主剧情点全部完成后：路上不再站桩，无残留立绘
    const vAfter = env.ch1.chapterView();
    expect(vAfter.wanPose).toBeNull();
    expect(vAfter.qingPose).toBeNull();
  });

  it('乱石坡严格「先完成一个再推进下一个」：LOOK 未完成时绝不去后面的 SIGN；完成 LOOK 后立绘才挪到 SIGN', async () => {
    const env = await freshChapterOn('ch4-luanshi', { climbed: true, askLook: false });
    const v0 = env.ch1.chapterView();
    // 当前应在回望石 LOOK (-5.4, 86) 旁（因为 order 里 arrive 已 climbed，look 是下一个）
    expect(Math.hypot(v0.wanPose.x - (-5.4), v0.wanPose.z - 86)).toBeLessThan(3);
    expect(Math.hypot(v0.qingPose.x - (-5.4), v0.qingPose.z - 86)).toBeLessThan(3.5);

    // 玩家直接跑去北边岭上 SIGN (-4.6, -36) 点 ridgeSign —— 即使玩家自己跑去后面，立绘也不乱飞跟随
    env.sim.world.x = -4.6; env.sim.world.z = -35;
    env.cast.tickCastStage(0.1);
    const vFar = env.ch1.chapterView();
    expect(Math.hypot(vFar.wanPose.x - (-5.4), vFar.wanPose.z - 86)).toBeLessThan(3);

    // 回到 LOOK 触发并完成 ch4-look
    env.sim.world.x = v0.wanPose.x; env.sim.world.z = v0.wanPose.z + 1.2;
    env.ch1.interact('lookStone');
    expect(env.ss.story.scriptId).toBe('ch4-look');
    finishCurrentDialogue(env, env.cast);
    expect(env.chapter.askLook).toBe(true);

    // LOOK 完成后：立绘推进到下一个未完成剧情点（岭上旧行路标 SIGN (-4.6, -36)，前提 ridge-sign-1 还没听过）
    const v1 = env.ch1.chapterView();
    expect(v1.wanPose && v1.qingPose).toBeTruthy();
    expect(Math.hypot(v1.wanPose.x - (-4.6), v1.wanPose.z - (-36))).toBeLessThan(3);
    expect(v1.wanPose.key).not.toBe(v0.wanPose.key);
  });

  it('听风台链条：种子戏 → 崖边断石（仅晚宁）→ 听风台（仅晚宁）→ 下山呼应；青芜在其无台词点不乱站不重复', async () => {
    const env = await freshChapterOn('ch4-tingfeng', { askTingfengSeed: false, askStele: false, askStone: false, askDeck: false });
    let v = env.ch1.chapterView();
    expect(v.wanPose && v.qingPose).toBeTruthy();
    expect(Math.hypot(v.wanPose.x - (-11.6), v.wanPose.z - (-38))).toBeLessThan(8); // 在种子戏触发圈内旁

    // 完成种子戏（触发即置 askTingfengSeed）
    env.sim.world.x = -4; env.sim.world.z = -26;
    expect(env.ch1.noteTingfengStoryWatch(-4, -26)).toBe(true);
    finishCurrentDialogue(env, env.cast);

    // 下一个轮到晚宁的 ch4-stone（晚宁有台词、青芜无台词 → 晚宁在断石旁，青芜本图已无更多剧情点则隐去）
    v = env.ch1.chapterView();
    expect(v.wanPose).toBeTruthy();
    expect(Math.hypot(v.wanPose.x - (-14.8), v.wanPose.z - (-35.6))).toBeLessThan(2.5);
    expect(v.qingPose).toBeNull();

    // 先点断碑 askStele 再去断石完成 ch4-stone
    env.ch1.interact('brokenAsk');
    finishCurrentDialogue(env, env.cast);
    env.ch1.interact('askStone');
    finishCurrentDialogue(env, env.cast);
    expect(env.chapter.askStone).toBe(true);
    v = env.ch1.chapterView();
    expect(v.wanPose).toBeTruthy();
    expect(Math.hypot(v.wanPose.x - (-11.6), v.wanPose.z - (-38))).toBeLessThan(2.5); // 推进到听风台 DECK

    // 完成听风台 ch4-deck
    env.ch1.interact('windDeck');
    finishCurrentDialogue(env, env.cast);
    expect(env.chapter.askDeck).toBe(true);
    // 上山段完成且尚未 askHeard：晚宁在听风台不再站桩
    expect(env.ch1.chapterView().wanPose).toBeNull();

    // 请山回来后（askHeard=true, askDown=false）：晚宁出现在下山呼应触发点 (-9.5, -34) 圈内旁
    env.chapter.askHeard = true;
    v = env.ch1.chapterView();
    expect(v.wanPose).toBeTruthy();
    expect(Math.hypot(v.wanPose.x - (-9.5), v.wanPose.z - (-34))).toBeLessThan(2.0);
    // 玩家走近触发圈即自动播 ch4-down，播完自动接道人御剑接引离开听风台前往第5章夜路（不在听风台残留点站位）
    expect(env.ch1.noteTingfengStoryWatch(v.wanPose.x, v.wanPose.z)).toBe(true);
    finishCurrentDialogue(env, env.cast);
    expect(env.chapter.askDown).toBe(true);
    expect(env.chapter.picked['heard:ch4-down']).toBe(true);
    expect(env.chapter.where).toBe('ch5-nightroad');
    // 新流程结尾会自动接道人御剑去第5章（异步 enterMap）：此处只验听风台点站位收尾，清理异步迟到对话防串台
    await new Promise((r) => setTimeout(r, 80));
    env.chapter.ch4DaozhiPresent = false;
    env.ss.closeTalkForce();
  });

  it('请山台顺序：请山台前 → 台心立誓/祈请 → 南口引路（descend，南门触发盒外）→ 隐去', async () => {
    const env = await freshChapterOn('ch4-qingshan', { askFront: false, askHeard: false, askDown: false });
    let v = env.ch1.chapterView();
    expect(Math.hypot(v.wanPose.x - (-1.6), v.wanPose.z - (-12))).toBeLessThan(2.5);
    expect(Math.hypot(v.qingPose.x - (-1.6), v.qingPose.z - (-12))).toBeLessThan(2.5);

    // 完成请山台前 ch4-front
    env.ch1.interact('askFront');
    finishCurrentDialogue(env, env.cast);
    expect(env.chapter.askFront).toBe(true);
    v = env.ch1.chapterView();
    expect(Math.hypot(v.wanPose.x - (-2.1), v.wanPose.z - (-28))).toBeLessThan(5); // 挪到台心 ASK 旁

    // 祈请完成后进入南口引路（保留 key='descend' 契约）
    env.chapter.askHeard = true; env.chapter.askDown = false;
    v = env.ch1.chapterView();
    expect(v.wanPose.key).toBe('descend');
    expect(Math.abs(v.wanPose.x) < 1.2 && Math.abs(v.wanPose.z - 103) < 1.05).toBe(false); // 不在南门触发盒内
    expect(v.qingPose.key).toBe('descend');
    // 青芜晚宁互不重叠
    expect(Math.hypot(v.wanPose.x - v.qingPose.x, v.wanPose.z - v.qingPose.z)).toBeGreaterThan(1.5);

    env.chapter.askDown = true;
    expect(env.ch1.chapterView().wanPose).toBeNull();
    expect(env.ch1.chapterView().qingPose).toBeNull();
  });

  it('静态防重复锁：四张图场景源码只通过 <Ch4Cast> 画立绘，废弃 HuangshanStory.jsx 未被任何地方引用', () => {
    const mapsDir = join(process.cwd(), 'src/scenes/game/maps');
    const scenes = [
      ['huangshan/GameTerrain.jsx', '<Ch4Cast'],
      ['ch4-luanshi/Scene.jsx', '<Ch4Cast'],
      ['ch4-tingfeng/Scene.jsx', '<Ch4Cast'],
      ['ch4-qingshan/Scene.jsx', '<Ch4Cast'],
    ];
    for (const [rel, expectedTag] of scenes) {
      const src = readFileSync(join(mapsDir, rel), 'utf-8');
      expect(src).toContain(expectedTag);
      expect(src).not.toContain('wanning-stand');
      expect(src).not.toContain('qingwu-stand');
    }
    // 全 src 扫一遍 HuangshanStory 无 import 引用（防止废弃组件挂上跟 Ch4Cast 双重立绘）
    const srcDir = join(process.cwd(), 'src');
    const stack = [srcDir];
    while (stack.length) {
      const dir = stack.pop();
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, ent.name);
        if (ent.isDirectory()) stack.push(full);
        else if (/\.(jsx?|tsx?)$/.test(ent.name) && !ent.name.startsWith('HuangshanStory') && !full.includes('__tests__')) {
          const txt = readFileSync(full, 'utf-8');
          expect(txt.includes('HuangshanStory'), `${full} 不应引用废弃 HuangshanStory`).toBe(false);
        }
      }
    }
  });

  it('纯函数契约：storyPointForRole 同一角色永远只返回一个坐标；全完成后返回 null', () => {
    const ch = {
      where: 'ch4-tingfeng', askTingfengSeed: false, askStone: false, askDeck: false, askHeard: false, askDown: false, picked: {},
    };
    const w1 = storyPointForRole('wanning', 'ch4-tingfeng', ch);
    expect(w1?.beatId).toBe('ch4-tingfeng:seed');
    ch.askTingfengSeed = true;
    const w2 = storyPointForRole('wanning', 'ch4-tingfeng', ch);
    expect(w2?.beatId).toBe('ch4-tingfeng:stone');
    // 青芜没有 stone 台词：跳过 stone 直接查她自己剩下的未完成点（本例下一个是下山若有台词才显示）
    const q = storyPointForRole('qingwu', 'ch4-tingfeng', ch);
    expect(q).toBeNull(); // stone/deck/down 均无青芜头像台词，青芜本图剧情已走完
    expect(Object.keys(STORY_POINT_BEATS)).toHaveLength(5);
  });
});
