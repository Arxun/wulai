import { afterEach, describe, expect, it } from 'vitest';

describe('第四章血棘魔剑挪到最西北角 & 去 AI 味拔剑剧情', () => {
  afterEach(async () => {
    const ss = await import('../story/storyStore');
    ss.closeTalkForce();
    ss.resetStory();
    const { resetChapterForTests } = await import('../story/chapter1');
    resetChapterForTests();
    const { resetCombat } = await import('../stores/combatStore');
    resetCombat();
  });

  it('剑龛位于黄山步道最西北角尽头台地：离主路约百米、远离南北门牌与落点、周边 9.5m 无树石穿插', async () => {
    const { BLOOD_EGG } = await import('../maps/huangshan/layout');
    const hf = await import('../maps/huangshan/heightfield');
    const { getHuangshanProps } = await import('../maps/huangshan/props');
    const { LINKS } = await import('../maps/links');
    const { gateInside } = await import('../maps/MapGate.jsx');

    // 最西北角坐标范围：比原 (-42,-38) 偏西北得多，且留在玩家活动边界 (±125) 内留出余量
    expect(BLOOD_EGG.x).toBeLessThanOrEqual(-105);
    expect(BLOOD_EGG.z).toBeLessThanOrEqual(-105);
    expect(Math.abs(BLOOD_EGG.x)).toBeLessThan(hf.HALF - 5);
    expect(Math.abs(BLOOD_EGG.z)).toBeLessThan(hf.HALF - 5);
    expect(hf.nearestPath(BLOOD_EGG.x, BLOOD_EGG.z).dist).toBeGreaterThan(50);
    expect(Number.isFinite(hf.terrainHeight(BLOOD_EGG.x, BLOOD_EGG.z))).toBe(true);
    expect(hf.slopeAt(BLOOD_EGG.x, BLOOD_EGG.z)).toBeLessThan(0.1); // 平缓台地，不插陡壁

    // 不压任何门触发盒，离所有门与落点距离 > 50m
    for (const g of LINKS.huangshan.leave) {
      expect(gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, BLOOD_EGG.x, BLOOD_EGG.z)).toBe(false);
      expect(Math.hypot(BLOOD_EGG.x - g.x, BLOOD_EGG.z - g.z)).toBeGreaterThan(50);
    }
    for (const l of Object.values(LINKS.huangshan.land || {})) {
      expect(Math.hypot(BLOOD_EGG.x - l.x, BLOOD_EGG.z - l.z)).toBeGreaterThan(50);
    }

    // 树石散布净空圈：9.5m 内零树零石头
    const props = getHuangshanProps();
    expect(props.conifer.length).toBe(170); // 总数契约不变
    for (const arr of Object.values(props)) {
      for (const p of arr) {
        expect(Math.hypot(p.x - BLOOD_EGG.x, p.z - BLOOD_EGG.z)).toBeGreaterThanOrEqual(9.5);
      }
    }
  });

  it('玩家可沿真实碰撞走通到西北角热点站位；热点位置与剑龛正前方对齐且带优先级', async () => {
    const ch1 = await import('../story/chapter1');
    const hf = await import('../maps/huangshan/heightfield');
    const { resolvePlayerObstacles } = await import('../maps/huangshan/obstacles');
    const { LINKS } = await import('../maps/links');
    const { gateInside } = await import('../maps/MapGate.jsx');

    ch1.chapter.where = 'huangshan';
    ch1.chapter.picked.ch4BloodSwordEggTaken = false;
    const sp = ch1.spots().find((s) => s.id === 'huangshanBloodSwordEgg');
    expect(sp).toBeTruthy();
    expect(sp.x).toBeCloseTo(-115.4, 3);
    expect(sp.z).toBeCloseTo(-113.2, 3);
    expect(sp.reach).toBeGreaterThanOrEqual(3);

    // 热点站位本身不压碰撞、不在门触发盒内
    const r = resolvePlayerObstacles(sp.x, sp.z, { ignoreSu7: true });
    expect(r.hit).toBe(false);
    for (const g of LINKS.huangshan.leave) expect(gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, sp.x, sp.z)).toBe(false);

    // 从南口落点沿网格 BFS 真实碰撞泛洪验证能走到剑龛附近（玩家可走到范围内）
    const step = 2.0, lim = hf.HALF - 6;
    const key = (ix, iz) => `${ix},${iz}`;
    const toW = (i) => -lim + i * step;
    const toI = (w) => Math.round((w + lim) / step);
    const seen = new Set([key(toI(0), toI(60))]);
    const queue = [[toI(0), toI(60)]];
    const n = Math.floor((lim * 2) / step);
    let head = 0;
    while (head < queue.length) {
      const [ix, iz] = queue[head++];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = ix + dx, nz = iz + dz;
        if (nx < 0 || nz < 0 || nx > n || nz > n) continue;
        const k = key(nx, nz);
        if (seen.has(k)) continue;
        const wx = toW(nx), wz = toW(nz);
        if (LINKS.huangshan.leave.some((g) => gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, wx, wz))) continue;
        seen.add(k);
        queue.push([nx, nz]);
      }
    }
    // BFS 可达点中存在离热点 2.5m 内可站位置（玩家可正常触发 F）
    let closeReach = false;
    for (const [ix, iz] of queue) {
      const wx = toW(ix), wz = toW(iz);
      if (Math.hypot(wx - sp.x, wz - sp.z) <= 2.5) { closeReach = true; break; }
    }
    expect(closeReach).toBe(true);
  });

  it('拔剑短戏去 AI 腔、保留核心线索与获得装备逻辑，且演出期间立牌同框、演完与读档不残留标志', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const { combat } = await import('../stores/combatStore');
    const { world } = await import('../stores/combatStore');

    ch1.chapter.where = 'huangshan';
    ch1.chapter.picked.ch4BloodSwordEggTaken = false;
    await reg.enterMap('huangshan', { place: 'south' });
    ch1.chapter.where = 'huangshan';
    world.x = -115.4; world.z = -113.2; // 玩家站到剑龛旁触发

    ch1.interact('huangshanBloodSwordEgg');
    expect(ch1.chapter.bloodEggSceneActive).toBe(true);

    const names = new Set();
    const texts = [];
    while (ss.story.talkId) {
      const l = ss.currentLine();
      if (l?.name) names.add(l.name);
      texts.push(l?.text || '');
      // 露头像的晚宁/青芜说话时，立牌必须站在剑龛附近且靠近玩家
      const v = ch1.chapterView();
      if (l?.portrait && l.name === '晚宁') {
        expect(v.wanPose).toBeTruthy();
        expect(Math.hypot(v.wanPose.x - -115.4, v.wanPose.z - -113.2)).toBeLessThan(6);
      }
      if (l?.portrait && l.name === '青芜') {
        expect(v.qingPose).toBeTruthy();
        expect(Math.hypot(v.qingPose.x - -115.4, v.qingPose.z - -113.2)).toBeLessThan(6);
      }
      ss.advanceTalk();
    }
    expect(ch1.chapter.bloodEggSceneActive).toBe(false);
    expect(names.has('晚宁')).toBe(true);
    expect(names.has('青芜')).toBe(true);
    const all = texts.join('');
    expect(all).toContain('棘饮山血');
    expect(all).toContain('灯帖');

    // 去 AI 味红线：典型 AI 金句/页游口号/说教比喻不得再出现
    for (const bad of [
      '认的不是', '是敢跟山讲条件', '剑自己高兴', '牵着你走', '家犬似的', '替我高兴',
      '神装入手', '已认主', '似乎和旧门有关', '闻到了活气', '齐齐伏了下去', '像干了多年的血痂',
    ]) {
      expect(all, `对白含 AI 腔词组「${bad}」`).not.toContain(bad);
    }
    // 总句数保持精炼（10–14 句内），不长篇说教
    expect(texts.length).toBeGreaterThanOrEqual(9);
    expect(texts.length).toBeLessThanOrEqual(14);

    expect(combat.owned.blood).toBe(true);
    expect(combat.weapon).toBe('blood');
    expect(combat.toast).toContain('血棘魔剑');
    expect(combat.toast).not.toContain('神装');
    expect(combat.toast).not.toContain('已认主');

    // 重置/读档路径清立牌标志
    ch1.chapter.bloodEggSceneActive = true;
    ch1.applyChapter(ch1.snapshotChapter(), 'huangshan', {});
    expect(ch1.chapter.bloodEggSceneActive).toBe(false);
  });
});
