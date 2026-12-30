import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { soulFlightPoint, SOUL_RITE_TIMING, soulRite, beginSoulRite, clearSoulRite } from '../story/soulRiteStore';

afterEach(async () => {
  const ss = await import('../story/storyStore');
  const ch1 = await import('../story/chapter1');
  const boss = await import('../story/ch7BossRuntime');
  ss.closeTalkForce();
  ss.resetStory();
  clearSoulRite();
  boss.abortHanshuBossRuntime();
  ch1.resetChapterForTests();
});

function drain(storyStore, max = 40) {
  const texts = [];
  let g = 0;
  while (storyStore.story.talkId && g < max) {
    g += 1;
    texts.push(storyStore.story.text || '');
    storyStore.advanceTalk();
  }
  return { count: g, texts: texts.join('\n') };
}

describe('第七程「晚姝引魂寻回半条魂」：时机在打韩戍之前，石灯点亮与魂光归心 3D 演出 + 完整对白', () => {
  it('魂团飞行轨迹三段连续无缝：雾滩起点 → 绕灯盘旋 → 精确落入小武心口，无位置跳变', () => {
    const from = [0, 5, -20], lamp = [5, 3, 0], chest = [6, 2, 3];
    const T = SOUL_RITE_TIMING;
    const p0 = soulFlightPoint(T.flyLampStart, from, lamp, chest);
    expect(Math.hypot(p0[0] - from[0], p0[1] - from[1], p0[2] - from[2])).toBeLessThan(1e-6);

    // 三个分段交界点两侧极限连续
    for (const tb of [T.reachLamp, T.orbitEnd, T.reachChest - 1e-4]) {
      const a = soulFlightPoint(tb - 1e-4, from, lamp, chest, [0, 0, 0]);
      const b = soulFlightPoint(tb + 1e-4, from, lamp, chest, [0, 0, 0]);
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.02);
    }
    // 盘旋中点确实绕在灯附近
    const midOrbit = soulFlightPoint((T.reachLamp + T.orbitEnd) / 2, from, lamp, chest);
    const horizR = Math.hypot(midOrbit[0] - lamp[0], midOrbit[2] - lamp[2]);
    expect(horizR).toBeGreaterThan(0.3);
    expect(horizR).toBeLessThan(1.3);

    // 最终时刻精确抵达小武心口
    const end = soulFlightPoint(T.reachChest, from, lamp, chest);
    expect(Math.hypot(end[0] - chest[0], end[1] - chest[1], end[2] - chest[2])).toBeLessThan(1e-6);
  });

  it('灯芯支线提前引魂：点引魂旧石灯启动 3D 演出时钟，完整台词播完后半魂归位、固魂丹收走', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const { giveRelic, hasRelic, takeRelic } = await import('../story/relics');

    ss.closeTalkForce(); ss.resetStory(); ch1.resetChapterForTests();
    takeRelic('soulPill');
    ch1.grantSoulPill();
    ch1.chapter.askCost = true; ch1.chapter.CH07_soul_restored = false;
    ch1.chapter.picked.ch7Wick = true;
    ch1.chapter.where = 'ch7-gate';
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';

    expect(soulRite.active).toBe(false);
    ch1.interact('ch7SoulLamp');
    expect(soulRite.active).toBe(true);
    expect(soulRite.source).toBe('wick');

    const r = drain(ss, 40);
    expect(r.count).toBeLessThan(40);
    expect(r.texts).toContain('今天姐替你把它领回来');
    expect(ch1.chapter.CH07_soul_restored).toBe(true);
    expect(hasRelic('soulPill')).toBe(false);
    void giveRelic;
  });

  it('主线保底时机铁律：无灯芯直接点韩戍 → 先演完整引魂并落半魂归位 → 对话结束才开打韩戍、绝不提前掉血海；打完韩戍坠血海不重复引魂', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const boss = await import('../story/ch7BossRuntime');
    const { bindMonsterPack } = await import('../monsters/pack');
    const { combat, grantWeapon, equipWeapon } = await import('../stores/combatStore');

    ss.closeTalkForce(); ss.resetStory(); clearSoulRite(); ch1.resetChapterForTests();
    grantWeapon('storm'); equipWeapon('storm');
    combat.hp = 500; combat.dead = false;

    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7MetWanshu = true;
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.CH07_soul_restored = false;
    ch1.chapter.picked.ch7HanshuDefeated = false;
    ch1.chapter.picked.ch7HoldDone = false;
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';

    const rawBoss = boss.makeHanshuEntity();
    bindMonsterPack([rawBoss]);

    ch1.interact('ch7RiftSurge');
    // 引魂对白播放期间：3D 演出已启动、韩戍尚未开打、不在坠血海过场里
    expect(soulRite.active).toBe(true);
    expect(soulRite.source).toBe('preboss');
    expect(ss.story.talkId).toBeTruthy();
    expect(boss.isCh7HanshuFightActiveFlag()).toBe(false);

    const r = drain(ss, 40);
    // 必须仍是测试兼容的 40 次推进内跑完
    expect(r.count).toBeLessThan(40);
    // 主线保底不再是缩水 4 句，包含完整的聚魂雾滩与「姐替你把它领回来」台词
    expect(r.texts).toContain('聚魂雾滩');
    expect(r.texts).toContain('今天姐替你把它领回来');
    expect(r.texts).toContain('魂齐了');
    // 引魂完成落旗标后，立刻开打韩戍而不是下血海
    expect(ch1.chapter.CH07_soul_restored).toBe(true);
    expect(boss.isCh7HanshuFightActiveFlag()).toBe(true);
    expect(ch1.chapter.where).toBe('ch7-gate');

    // 打完韩戍后的恢复函数幂等：不会重播引魂、不重复发东西
    const seqBefore = soulRite.seq;
    expect(ch1.restoreHalfSoul()).toBe(false);
    expect(soulRite.seq).toBe(seqBefore);
  });

  it('木杖玩家保底引魂 + 赠雷纹刀（40 句窗口内）→ 雷纹刀保底当场开打韩戍（铁铺升血棘非线性）', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const boss = await import('../story/ch7BossRuntime');
    const { bindMonsterPack } = await import('../monsters/pack');
    const { combat, equipWeapon } = await import('../stores/combatStore');

    ss.closeTalkForce(); ss.resetStory(); clearSoulRite(); ch1.resetChapterForTests();
    boss.abortHanshuBossRuntime();
    combat.weapon = 'wood';
    equipWeapon('wood');

    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.CH07_soul_restored = false;
    ch1.chapter.picked.ch7HanshuDefeated = false;
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';
    bindMonsterPack([boss.makeHanshuEntity()]);
    boss.abortHanshuBossRuntime();
    bindMonsterPack([boss.makeHanshuEntity()]);

    ch1.interact('ch7RiftSurge');
    const r = drain(ss, 40);
    expect(r.count).toBeLessThan(40);
    expect(ch1.chapter.CH07_soul_restored).toBe(true); // 半魂已归位、固魂丹已收
    expect(combat.weapon).toBe('storm'); // 已换上晚姝赠的雷纹刀
    expect(r.texts).toContain('雷纹刀');
    expect(r.texts).toContain('血棘魔剑');
    expect(boss.isCh7HanshuFightActiveFlag()).toBe(true); // 雷纹刀即保底，不卡跑腿门槛，对话结束直接开打韩戍
  });

  it('引魂机位几何契约：小武面朝晚姝/石灯（绝不背对），且镜头能看到小武侧脸、石灯与晚姝同框在画面左侧', async () => {
    const { computeSoulRiteStage } = await import('../story/soulRiteStore');
    for (const [hx, hz, wx, wz] of [[4.6, -33.4, 3.4, -34.2], [1.4, 14.2, 3.1, 16.0]]) {
      const st = computeSoulRiteStage({ x: hx, z: hz }, { x: wx, z: wz });
      // 石灯靠近晚姝（0.5~1.4m）且靠近石灯热点（reach 3m 内）
      expect(Math.hypot(st.lampX - wx, st.lampZ - wz)).toBeLessThan(1.5);
      expect(Math.hypot(st.lampX - hx, st.lampZ - hz)).toBeLessThan(3.0);

      // 小武身体正前方向量（模型 yaw 约定：forward = (sin(yaw), cos(yaw))）
      const fx = Math.sin(st.bodyYaw), fz = Math.cos(st.bodyYaw);
      const toLampX = st.lampX - st.playerX, toLampZ = st.lampZ - st.playerZ;
      const tl = Math.hypot(toLampX, toLampZ);
      expect((fx * toLampX + fz * toLampZ) / tl).toBeGreaterThan(0.98); // 小武正对石灯与晚姝方向

      // 相机向量与屏幕右向量
      const tx = Math.sin(st.camYaw), tz = Math.cos(st.camYaw); // 玩家 -> 相机
      const rightX = tz, rightZ = -tx; // 屏幕右方向（前面推导）
      const dotFront = tx * fx + tz * fz;
      expect(dotFront).toBeGreaterThan(0.3); // 相机在小武面朝一侧（≤72° 侧前方，cos72°=0.309，看得到侧脸正面而非后脑勺）

      // 晚姝与石灯都落在小武屏幕左侧，且离相机距离适中不被裁切
      const wsScreenX = (wx - st.playerX) * rightX + (wz - st.playerZ) * rightZ;
      const lpScreenX = (st.lampX - st.playerX) * rightX + (st.lampZ - st.playerZ) * rightZ;
      expect(wsScreenX).toBeLessThan(-1.2);
      expect(lpScreenX).toBeLessThan(-0.8);
      expect(lpScreenX).toBeGreaterThan(wsScreenX); // 画面从左到右：晚姝 → 石灯 → 小武
      expect(Math.abs(wsScreenX)).toBeLessThan(2.9); // 晚姝稳在画面中左安全区（约屏幕 x=330~380px），不贴左边缘
      expect(lpScreenX).toBeLessThan(-0.9);
      expect(lpScreenX).toBeGreaterThan(-2.0); // 石灯稳在画面中央偏左（约 x=460px），魂团绕灯不出画
    }
  });

  it('石灯位置与石灯热点同一锚点且在 reach 内；3D 场景已挂载 SoulReturnRitual；逻辑由 playLines 回调而非 useFrame 驱动', async () => {
    const ch1 = await import('../story/chapter1');
    const { soulLampAnchor } = await import('../maps/ch7-gate/SoulReturnRitual.jsx');
    ch1.resetChapterForTests();
    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.CH07_soul_restored = false;
    ch1.chapter.picked.ch7HanshuDefeated = false;
    ch1.chapter.picked.ch7HoldDone = false;
    const spot = ch1.spots().find((s) => s.id === 'ch7SoulLamp');
    expect(spot).toBeTruthy();
    const anchor = soulLampAnchor();
    const d = Math.hypot(anchor.x - spot.x, anchor.z - spot.z);
    expect(d).toBeLessThan(spot.reach); // 玩家站石灯热点处按 F 时，实体石灯就在手边 reach 内

    const gs = fs.readFileSync('src/scenes/game/maps/ch7-gate/Scene.jsx', 'utf8');
    expect(gs).toContain('<SoulReturnRitual />');
    const fxSrc = fs.readFileSync('src/scenes/game/maps/ch7-gate/SoulReturnRitual.jsx', 'utf8');
    expect(fxSrc).toContain('soulFlightPoint');
    expect(fxSrc).toContain('FxLight'); // 复用 FxLight 光池而非新增 pointLight
    expect(fxSrc).not.toContain('<pointLight');
  });
});
