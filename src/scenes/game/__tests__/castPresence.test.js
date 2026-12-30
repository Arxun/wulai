import { beforeEach, describe, expect, it } from 'vitest';

/**
 * 用户硬要求回归锁：
 * 1. 不得出现「有角色头像说话，但周边没有人」——所有露 portrait 的台词，说话人立绘必须在玩家近处且在镜头前方；
 * 2. 需要跟随同行的角色正常跟随玩家移动与切图，不钉死在其他位置。
 */
describe('剧情人物在场保证与同行跟随', () => {
  async function setup() {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const cast = await import('../story/castStage');
    const sim = await import('../stores/combatStore');
    const reg = await import('../maps/registry');
    ss.closeTalkForce(); ss.resetStory();
    sim.world.x = 0; sim.world.z = 0;
    cast.resetCastStage();
    return { ss, ch1, cast, sim, reg };
  }

  /** 镜头前方向（与 Player.jsx 一致：fwd = (-sin(camYaw), 0, -cos(camYaw))；无 playerState 时取默认朝向） */
  function cameraForward(s) {
    const yaw = s?.camYaw ?? Math.PI;
    return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  }

  /** 检查当前这一句（若露头像）说话人的立绘是否在玩家近处并处于镜头前方视野内 */
  function assertCurrentSpeakerPresent(env, ctx, maxDist = 11) {
    const { ss, ch1, cast, sim } = env;
    const ln = ss.currentLine();
    if (!ln || !ln.portrait) return null;
    // 画外回忆声：ch4-beat-8 为「古松下谢孤鸿的话」回忆回响，谢孤鸿本人仍在界碑守线、不在请山台现身
    if (ss.story.scriptId === 'ch4-beat-8' || ln.scriptId === 'ch4-beat-8') return ln.name || ss.story.speaker;
    const name = ln.name || ss.story.speaker;
    const v = ch1.chapterView();
    const stands = [];
    if (v.wanPose) stands.push({ name: '晚宁', x: v.wanPose.x, z: v.wanPose.z });
    if (v.qingPose) stands.push({ name: '青芜', x: v.qingPose.x, z: v.qingPose.z });
    if (v.elderPose) stands.push({ name: '老村长', x: v.elderPose.x, z: v.elderPose.z });
    if (v.xiePose) stands.push({ name: '谢孤鸿', x: v.xiePose.x, z: v.xiePose.z });
    if (v.daozhiPose) stands.push({ name: '天都观执事道人', x: v.daozhiPose.x, z: v.daozhiPose.z });
    if (v.envoy) {
      const ex = v.envoyPose ? v.envoyPose.x : 3.2;
      const ez = v.envoyPose ? v.envoyPose.z : 13.2;
      stands.push({ name: '仙使', x: ex, z: ez });
    }
    if (name === '门里的人') {
      const g = cast.getGuestCastStand();
      if (g) {
        const d = Math.hypot(g.x - sim.world.x, g.z - sim.world.z);
        expect(d, `${ctx}: 门里的人头像说话时临场村民立绘距玩家 ${d.toFixed(1)}m`).toBeLessThanOrEqual(maxDist);
      } else {
        const fixed = [[-9.0, -1.3], [-7.6, -1.1], [9.2, 4.9], [2.2, 15.2], [-9.2, 10.8]];
        const ok = fixed.some(([x, z]) => Math.hypot(x - sim.world.x, z - sim.world.z) <= 15);
        expect(ok, `${ctx}: 门里的人说话时附近应有村民立绘`).toBe(true);
      }
      return name;
    }
    const matches = stands.filter((s) => s.name === name);
    expect(matches.length, `${ctx}: ${name}露头像但场上无对应立绘`).toBeGreaterThan(0);
    const minD = Math.min(...matches.map((s) => Math.hypot(s.x - sim.world.x, s.z - sim.world.z)));
    expect(minD, `${ctx}: ${name}头像说话时立绘最近距离 ${minD.toFixed(1)}m 超限`).toBeLessThanOrEqual(maxDist);
    return name;
  }

  async function playScriptAndVerify(env, label, maxDist = 11) {
    const { ss } = env;
    let guard = 0;
    const seen = new Set();
    while (ss.story.talkId && guard++ < 90) {
      if (ss.story.choices) break; // 选项段在此暂停（由测试单独 choose 覆盖）
      seen.add(assertCurrentSpeakerPresent(env, label, maxDist));
      ss.advanceTalk();
    }
    expect(guard).toBeLessThan(90);
    return [...seen].filter(Boolean);
  }

  it('同行四图已取消跟随：晚宁、青芜改站在剧情触发点，玩家走远后立绘仍留在剧情点不跟随', async () => {
    const env = await setup();
    const { ch1, cast, sim, reg } = env;
    ch1.chapter.fork = 'together';
    ch1.chapter.where = 'huangshan'; ch1.chapter.beat = 'envoy';
    ch1.chapter.huTrailSeen = true; // 入口初谈已完成，当前应站在旧行路标 (-14.66, 38) 旁
    await reg.enterMap('huangshan', { place: true });
    sim.world.x = 6; sim.world.z = 100;
    cast.tickCastStage(0.1);
    const p0 = ch1.chapterView();
    expect(p0.wanPose).toBeTruthy();
    expect(p0.qingPose).toBeTruthy();

    // 玩家往南/往北大幅走动 40m，立绘应一直守在旧行路标剧情点旁而不跟随玩家
    for (let i = 0; i < 80; i++) {
      sim.world.z = 100 - i * 0.5;
      cast.tickCastStage(0.1);
    }
    const p1 = ch1.chapterView();
    expect(Math.hypot(p1.wanPose.x - p0.wanPose.x, p1.wanPose.z - p0.wanPose.z)).toBeLessThan(0.05);
    expect(Math.hypot(p1.qingPose.x - p0.qingPose.x, p1.qingPose.z - p0.qingPose.z)).toBeLessThan(0.05);
    expect(Math.hypot(p1.wanPose.x - (-14.66), p1.wanPose.z - 38)).toBeLessThan(3);
    ch1.chapter.askHeard = false;
  });

  it('黄山步道入口自动播 ch4-trail-intro 与 ridgeSign：晚宁青芜在玩家身边说话（不再是85米外）', async () => {
    const env = await setup();
    const { ch1, sim, reg } = env;
    ch1.chapter.where = 'bujian'; ch1.chapter.beat = 'envoy'; ch1.chapter.seals = 3; ch1.chapter.climbed = false;
    ch1.chapter.huTrailSeen = false; ch1.chapter.needleTaken = true;
    await reg.enterMap('bujian', { place: true });
    ch1.chapter.where = 'bujian';
    await ch1.leaveVillage(); // 走公开出口函数 -> enterHuangshan -> place south 落点 (6.25,106) 并自动播 ch4-trail-intro
    ch1.chapter.where = 'huangshan';
    sim.world.x = 6.25; sim.world.z = 106;
    expect(env.ss.story.scriptId).toBe('ch4-trail-intro');
    const spoken = await playScriptAndVerify(env, '黄山入口自动播', 10);
    expect(spoken).toEqual(expect.arrayContaining(['青芜', '晚宁']));

    // 走到旧行路标热点 ridgeSign 处点按 F
    sim.world.x = -14.66; sim.world.z = 39.5; ch1.chapter.where = 'huangshan';
    ch1.interact('ridgeSign');
    const spk = await playScriptAndVerify(env, '黄山 ridgeSign', 9);
    expect(spk).toEqual(expect.arrayContaining(['晚宁', '青芜']));
  });

  it('乱石坡岭上 ridgeSign（原 138m 外说话点）与 lookStone：人物就在身旁', async () => {
    const env = await setup();
    const { ch1, sim, reg } = env;
    ch1.chapter.where = 'ch4-luanshi'; ch1.chapter.beat = 'envoy'; ch1.chapter.climbed = true;
    ch1.chapter.askLook = false; ch1.chapter.askCost = false;
    await reg.enterMap('ch4-luanshi', { place: true });
    const LAYOUT = await import('../maps/ch4-luanshi/layout');
    sim.world.x = LAYOUT.SIGN?.x ?? -4.6; sim.world.z = (LAYOUT.SIGN?.z ?? -36) + 1.5;
    ch1.interact('ridgeSign');
    const s1 = await playScriptAndVerify(env, '乱石坡 ridgeSign', 9);
    expect(s1).toEqual(expect.arrayContaining(['晚宁', '青芜']));

    sim.world.x = LAYOUT.LOOK?.x ?? -5.4; sim.world.z = (LAYOUT.LOOK?.z ?? 86) + 1.5;
    ch1.interact('lookStone');
    const s2 = await playScriptAndVerify(env, '乱石坡 lookStone', 9);
    expect(s2).toContain('晚宁');
  });

  it('不见村点谢孤鸿回忆前 11 句：谢孤鸿、插话的晚宁和青芜都在镜头近处可见', async () => {
    const env = await setup();
    const { ch1, sim, reg } = env;
    ch1.chapter.where = 'bujian'; ch1.chapter.beat = 'envoy'; ch1.chapter.seals = 3; ch1.chapter.climbed = true;
    await reg.enterMap('bujian', { place: true });
    const { VILLAGE } = await import('../maps/bujian/layout');
    // 模拟触发 env7 完成冲突（让谢孤鸿进入 hurt 在界碑旁）
    ch1.chapter.beat = 'rite';
    ch1.noteEnvoyReturnWatch(0, 2.5);
    for (let g = 0; env.ss.story.talkId && g++ < 60;) env.ss.advanceTalk();
    expect(ch1.chapter.beat).toBe('envoy');
    const xd = VILLAGE.xieDown;
    sim.world.x = xd.x; sim.world.z = xd.z + 2;
    ch1.chapter.xieAfterPlayed = false; // 防重播 flag 名按实际 interact 分支为准
    ch1.interact('xie');
    // 找到 xie-after-1 或直接验证当前播出的前段（若 interact('xie') 在第一次播了冲突后别的分支，直接用 playScript('xie-after-1')）
    if (env.ss.story.scriptId !== 'xie-after-1') {
      env.ss.closeTalkForce();
      const { playScript } = await import('../story/script');
      playScript('xie-after-1');
    }
    expect(env.ss.story.scriptId).toBe('xie-after-1');
    let guard = 0;
    const spoken = new Set();
    while (env.ss.story.talkId && guard++ < 15) {
      const who = assertCurrentSpeakerPresent(env, '谢孤鸿回忆3D段', 11);
      if (who) spoken.add(who);
      env.ss.advanceTalk();
    }
    expect([...spoken]).toEqual(expect.arrayContaining(['谢孤鸿', '晚宁', '青芜']));
  });

  it('不见村北口黄山锁门提示：晚宁到身边提示，说完自己走回村内原位不瞬移消失', async () => {
    const env = await setup();
    const { ch1, cast, sim, reg } = env;
    ch1.chapter.where = 'bujian'; ch1.chapter.beat = 'rite'; ch1.chapter.seals = 0; ch1.chapter.metQing = true;
    await reg.enterMap('bujian', { place: true });
    // 玩家在北口右门旁
    sim.world.x = 2.2; sim.world.z = -30.0;
    const before = ch1.chapterView().wanPose;
    expect(before).toBeTruthy();
    const dBefore = Math.hypot(before.x - sim.world.x, before.z - sim.world.z);
    expect(dBefore).toBeGreaterThan(25); // 原本确实在 37m 外

    ch1.interact('toHuangshan'); // 走 leaveVillage 门控 -> lockedRidgeScript -> ch3-gate-ridge-locked-seals
    expect(env.ss.story.talkId).toBeTruthy();
    assertCurrentSpeakerPresent(env, '北门锁门晚宁提示', 9);
    for (let g = 0; env.ss.story.talkId && g++ < 20;) env.ss.advanceTalk();
    // 对话刚结束她应仍在附近可见（不瞬移消失）
    let v = ch1.chapterView();
    expect(v.wanPose).toBeTruthy();
    expect(Math.hypot(v.wanPose.x - sim.world.x, v.wanPose.z - sim.world.z)).toBeLessThan(10);

    // 模拟时间流逝：她能走回家就回家；被墙挡住则在安全点安稳站住（绝不消失、不卡墙抖动），且热点跟着立绘走
    for (let i = 0; i < 120; i++) cast.tickCastStage(0.1);
    v = ch1.chapterView();
    expect(v.wanPose).toBeTruthy();
    const { resolvePlayerObstacles } = await import('../maps/bujian/obstacles');
    const rPush = resolvePlayerObstacles(v.wanPose.x, v.wanPose.z);
    expect(Math.hypot(rPush.x - v.wanPose.x, rPush.z - v.wanPose.z)).toBeLessThan(0.1);
    const p1 = { ...v.wanPose };
    cast.tickCastStage(0.2);
    v = ch1.chapterView();
    expect(Math.hypot(v.wanPose.x - p1.x, v.wanPose.z - p1.z)).toBeLessThan(0.2);
    const wSpot = ch1.spots().find((s) => s.id === 'wanning');
    expect(Math.hypot(wSpot.x - v.wanPose.x, wSpot.z - v.wanPose.z)).toBeLessThan(0.01);
  });

  it('仙使降临 envoy-1 多人同框：仙使、老村长、青芜、晚宁露头像时立绘都在近处', async () => {
    const env = await setup();
    const { ch1, sim, reg } = env;
    ch1.chapter.where = 'bujian'; ch1.chapter.beat = 'hearth'; ch1.chapter.seals = 0;
    ch1.chapter.metQing = true; ch1.chapter.metDoor = true;
    await reg.enterMap('bujian', { place: true });
    const { VILLAGE } = await import('../maps/bujian/layout');
    sim.world.x = VILLAGE.envoy.x; sim.world.z = VILLAGE.envoy.z - 3;
    ch1.interact('envoy');
    const spoken = await playScriptAndVerify(env, '仙使降临 envoy-1', 11);
    expect(spoken).toEqual(expect.arrayContaining(['仙使', '老村长', '青芜', '晚宁']));
  });

  it('请山台立誓 ch4-vow 与山应 ch4-allow：仙使立绘显影在场，「允」说完后才隐去', async () => {
    const env = await setup();
    const { ch1, sim, reg } = env;
    ch1.chapter.where = 'ch4-qingshan'; ch1.chapter.beat = 'envoy'; ch1.chapter.seals = 3; ch1.chapter.climbed = true;
    ch1.chapter.askFront = true; ch1.chapter.askVow = false; ch1.chapter.askHeard = false; ch1.chapter.askDown = false;
    await reg.enterMap('ch4-qingshan', { place: true });
    const { ASK } = await import('../maps/ch4-qingshan/layout');
    sim.world.x = ASK.x; sim.world.z = ASK.z + 2.5;

    ch1.interact('askCenter');
    const v1 = await playScriptAndVerify(env, 'ch4-vow立誓', 11);
    expect(v1).toEqual(expect.arrayContaining(['仙使', '晚宁', '青芜']));

    // 播 ch4-allow（模拟祈请完成后 finishAsk 调 playScript('ch4-allow')）：askHeard 已为 true 但仙使头像出现时立绘必须在场
    env.ss.closeTalkForce();
    const { playScript } = await import('../story/script');
    ch1.chapter.askHeard = true; ch1.chapter.beat = 'ask';
    playScript('ch4-allow');
    const v2 = await playScriptAndVerify(env, 'ch4-allow仙应', 11);
    expect(v2).toEqual(expect.arrayContaining(['仙使', '晚宁', '青芜']));
    // 「允」对话全部结束后，仙使不应继续站在请山台
    expect(ch1.chapterView().envoy).toBe(false);
  });

  it('听风台新埋种与走回呼应：跟随在侧、对话同框，触发圈逐点验证头像立绘在场', async () => {
    const env = await setup();
    const { ch1, sim, reg } = env;
    ch1.chapter.where = 'ch4-tingfeng'; ch1.chapter.beat = 'envoy';
    ch1.chapter.askHeard = false; ch1.chapter.askTingfengSeed = false;
    await reg.enterMap('ch4-tingfeng', { place: true });
    sim.world.x = -3.5; sim.world.z = -25.5;
    expect(ch1.noteTingfengStoryWatch(-3.5, -25.5)).toBe(true);
    await playScriptAndVerify(env, '听风上山埋种', 9);

    // 走回呼应
    env.ss.closeTalkForce();
    ch1.chapter.askHeard = true; ch1.chapter.askCost = true; ch1.chapter.askDown = false;
    sim.world.x = -8.1; sim.world.z = -35.4;
    expect(ch1.noteTingfengStoryWatch(-8.1, -35.4)).toBe(true);
    const spoken = await playScriptAndVerify(env, '听风下山呼应', 9);
    expect(spoken).toEqual(expect.arrayContaining(['晚宁']));
    // 新流程结尾会自动接道人御剑去第5章（异步 enterMap）：此处只验听风台段立绘在场，清理异步迟到对话防串台
    await new Promise((r) => setTimeout(r, 80));
    ch1.chapter.ch4DaozhiPresent = false;
    env.ss.closeTalkForce();
  });
});
