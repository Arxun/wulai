import { describe, expect, it } from 'vitest';

describe('第5~10章路边补给箱开箱拦截修复与 Boss 架势难叠契约', () => {
  it('interact 里 openMapSupplyChest 位于所有章节地图分流 return 之前（源码顺序硬锁）', () => {
    const fs = require('node:fs');
    const src = fs.readFileSync('src/scenes/game/story/chapter1.js', 'utf8');
    const iFn = src.indexOf('export function interact(id) {');
    const iSupply = src.indexOf('if (openMapSupplyChest(id)) return;', iFn);
    expect(iSupply).toBeGreaterThan(iFn);
    for (const barrier of [
      'if (CH8_MAP_IDS.has(getMapId()))',
      'if (CH10_MAP_IDS.has(getMapId())',
      'if (CH9_MAP_IDS.has(getMapId())',
      'if (CH5_SPOT_IDS.has(id))',
    ]) {
      const idx = src.indexOf(barrier, iFn);
      expect(idx, barrier).toBeGreaterThan(iSupply);
    }
  });

  it('在第 5/6/7/8/9 章各图上下文中按 F 走 interact() 都能直接开箱入包并一次性防刷（不再被章节分流吞掉）', async () => {
    const c1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const { mapSupplyChestsForMap } = await import('../maps/kit/supplyBoostData');
    const { combat } = await import('../stores/combatStore');
    const ss = await import('../story/storyStore');

    const origMapId = reg.getMapId();
    const savedPicked = { ...(c1.chapter.picked || {}) };
    const savedPots = { ...combat.pots };
    const savedPermPots = { ...(combat.permanentPots || {}) };
    const savedToast = combat.toast;

    try {
      for (const mapId of ['ch5-market-a', 'ch6-inner', 'ch7-gate', 'ch8-fall', 'ch9-pine']) {
        ss.closeTalkForce();
        reg.setMapId(mapId);
        const chest = mapSupplyChestsForMap(mapId).find((c) => !c.loot?.perm) || mapSupplyChestsForMap(mapId)[0];
        expect(chest, mapId).toBeTruthy();
        expect(c1.chapter.picked[chest.flag]).toBeFalsy();

        // 模拟玩家按 F 走统一 interact 入口
        c1.interact(chest.id);
        expect(c1.chapter.picked[chest.flag], `${mapId} 的 ${chest.id} 必须被真实开启写入防刷旗标`).toBe(true);

        // 快照第一次开箱后丹药数，再开一次不应重复发
        const potsAfter1 = JSON.stringify(combat.pots);
        c1.interact(chest.id);
        expect(JSON.stringify(combat.pots)).toBe(potsAfter1);

        delete c1.chapter.picked[chest.flag];
      }
    } finally {
      reg.setMapId(origMapId);
      c1.chapter.picked = savedPicked;
      combat.pots = savedPots;
      combat.permanentPots = savedPermPots;
      combat.toast = savedToast;
      ss.closeTalkForce();
    }
  });

  it('Boss 架势大幅加难：上限 260 且不被旧缓存 m.postureMax=100 锁死；两套普攻/一套爆发连段均不破防；停手 2.2s 后快速回退', async () => {
    const { POSTURE_SPEC, applyPostureOnHit, tickPostureOnMonster, postureMaxFor } = await import('../monsters/postureRules');
    expect(POSTURE_SPEC.bossMax).toBe(260);

    // 模拟老对象上残留旧 postureMax = 100 也不能让 Boss 退化回旧上限
    const boss = { bossAi: 'ch7Boss', postureMax: 100, posture: 0, hp: 5000, hpMax: 5000 };
    expect(postureMaxFor(boss, { boss: true })).toBe(260);
    expect(boss.postureMax).toBe(260);

    // 打两套四段普攻（2×29=58），离破防很远
    for (let combo = 0; combo < 2; combo++) {
      for (const mv of ['stab', 'cleave', 'slash', 'spin']) applyPostureOnHit(boss, { boss: true }, mv);
    }
    expect(boss.posture).toBe(58);
    expect(boss.postureBrokenT || 0).toBe(0);

    // 再追加一套爆发循环（崩击20 + 四连普攻29 + 下砸11 = 60），总 118 也远未到 260
    applyPostureOnHit(boss, { boss: true }, 'skill');
    for (const mv of ['stab', 'cleave', 'slash', 'spin', 'plunge']) applyPostureOnHit(boss, { boss: true }, mv);
    expect(boss.posture).toBe(118);
    expect(boss.postureBrokenT || 0).toBe(0);

    // 停手超过 2.2s 后架势开始回退，蹭刀后拉开距离不能白攒
    tickPostureOnMonster(boss, 2.5);
    expect(boss.posture).toBeLessThan(118);

    // 只有持续高频压制打满 260 才破防
    let guard = 0;
    while ((boss.postureBrokenT || 0) <= 0 && guard < 40) {
      applyPostureOnHit(boss, { boss: true }, 'skill');
      guard++;
    }
    expect(boss.postureBrokenT).toBeGreaterThan(2);
    expect(guard).toBeGreaterThan(4); // 光按崩击也得连中好几下才破
  });
});
