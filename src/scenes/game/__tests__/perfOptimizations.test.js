import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { routeSdf, polySdf, makeRoute } from '../maps/kit/ch5Network';
import { acquireStageEffect, releaseStageEffectToPool, clearAllEteruRuntime, getStagePoolIdleCount } from '../skills/eteru/eteruSkillRuntime';
import { mapSupplyChestsForMap, MAP_SUPPLY_CHESTS } from '../maps/kit/supplyBoostData';
import { worldExtraNpcHotspots, WORLD_EXTRA_NPCS } from '../maps/worldExtraNpcData';

/**
 * 性能优化行为与不变量回归锁（2026-12-30）：
 * - SDF 包围盒剪枝必须与暴力参考实现逐位严格相等（绝不因剪枝改碰撞/地形）；
 * - Eteru 术法池复用不重复建实例、超上限才 dispose、清场必须连空闲池一起 dispose（防显存泄漏与跨场景驻留）；
 * - 热点/宝箱预索引返回浅拷贝，外部修改返回数组不污染全局缓存。
 */

function refRouteSdf(route, x, z) {
  const P = route.points, n = P.length;
  let best = 1e9;
  for (let i = 0; i < n - 1; i++) {
    const a = P[i], b = P[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len2 = dx * dx + dz * dz || 1;
    const len = Math.sqrt(len2), tx = dx / len, tz = dz / len;
    const px = x - a[0], pz = z - a[1];
    const raw = (px * dx + pz * dz) / len2;
    if (i === 0 && raw < 0) {
      const d = Math.max(-(px * tx + pz * tz), Math.abs(-px * tz + pz * tx) - a[2]);
      if (d < best) best = d;
    } else if (i === n - 2 && raw > 1) {
      const qx = x - b[0], qz = z - b[1];
      const d = Math.max(qx * tx + qz * tz, Math.abs(-qx * tz + qz * tx) - b[2]);
      if (d < best) best = d;
    } else {
      const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const d = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t)) - (a[2] + (b[2] - a[2]) * t);
      if (d < best) best = d;
    }
  }
  return best;
}

function refPolySdf(poly, x, z) {
  let inside = false, best = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)) inside = !inside;
    const dx = xj - xi, dz = zj - zi, len2 = dx * dx + dz * dz || 1;
    let t = ((x - xi) * dx + (z - zi) * dz) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - (xi + dx * t), z - (zi + dz * t));
    if (d < best) best = d;
  }
  return inside ? -best : best;
}

afterEach(() => {
  clearAllEteruRuntime();
});

describe('性能优化回归锁', () => {
  it('routeSdf / polySdf AABB 剪枝与暴力参考实现 5 万随机点严格全等（=== 0 误差）', () => {
    const r = makeRoute([[0, 0, 4], [12, 3, 5], [25, -5, 3.5], [40, 20, 6], [70, 35, 4], [95, 12, 5]], 1.5);
    const poly = Array.from({ length: 80 }, (_, i) => [Math.cos((i / 80) * Math.PI * 2) * 32, Math.sin((i / 80) * Math.PI * 2) * 22]);
    for (let i = 0; i < 50000; i++) {
      const x = (Math.sin(i * 12.9898) * 90000) % 300;
      const z = (Math.cos(i * 7.233) * 50000) % 300;
      expect(routeSdf(r, x, z)).toBe(refRouteSdf(r, x, z));
      expect(polySdf(poly, x, z)).toBe(refPolySdf(poly, x, z));
    }
  });

  it('Eteru stagePool：归还后复用同一实例不重复建，超空闲上限才 dispose，clearAllEteruRuntime 连空闲池一起 dispose 清空', () => {
    const stageId = 277;
    let built = 0;
    const allCreated = [];
    const factory = () => {
      built += 1;
      const fx = {
        group: { visible: true },
        disposed: false,
        update() {},
        dispose() { this.disposed = true; },
      };
      allCreated.push(fx);
      return fx;
    };
    clearAllEteruRuntime();

    const a = acquireStageEffect(stageId, factory);
    const b = acquireStageEffect(stageId, factory);
    expect(built).toBe(2);
    expect(a).not.toBe(b);

    // 归还 a，再取应拿到刚归还的 a（工厂不再新建）
    releaseStageEffectToPool(stageId, a);
    expect(getStagePoolIdleCount(stageId)).toBe(1);
    const a2 = acquireStageEffect(stageId, factory);
    expect(a2).toBe(a);
    expect(built).toBe(2);
    expect(a.group.visible).toBe(false);

    // 桶空闲上限 2：依次归还 a、b，再归还第 3 个新实例触发超上限 dispose
    releaseStageEffectToPool(stageId, a);
    releaseStageEffectToPool(stageId, b);
    expect(getStagePoolIdleCount(stageId)).toBe(2);
    const c = factory(); // 临时独立第 3 个
    releaseStageEffectToPool(stageId, c);
    expect(getStagePoolIdleCount(stageId)).toBe(2); // 池不膨胀
    expect(c.disposed).toBe(true); // 超上限已立即释放

    // 清场：池内所有空闲实例必须全部 dispose，池清空（防显存跨场景驻留）
    clearAllEteruRuntime();
    expect(getStagePoolIdleCount(stageId)).toBe(0);
    for (const fx of allCreated) expect(fx.disposed).toBe(true);
  });

  it('mapSupplyChestsForMap / worldExtraNpcHotspots 预索引结果正确且返回浅拷贝防污染', () => {
    const id = 'ch5-market-a';
    const chests = mapSupplyChestsForMap(id);
    const refChests = MAP_SUPPLY_CHESTS.filter((c) => c.mapId === id);
    expect(chests).toEqual(refChests);
    if (chests.length > 0) {
      chests.pop();
      expect(mapSupplyChestsForMap(id)).toHaveLength(refChests.length); // 修改返回数组不影响缓存
    }

    const hot = worldExtraNpcHotspots('ch6-cloudroad');
    const refHot = WORLD_EXTRA_NPCS.filter((n) => n.mapId === 'ch6-cloudroad').map((n) => ({ id: n.spotId, label: n.label, x: n.x, z: n.z, reach: n.reach, priority: n.priority }));
    expect(hot).toEqual(refHot);
    hot.length = 0;
    expect(worldExtraNpcHotspots('ch6-cloudroad')).toHaveLength(refHot.length);
  });
});
