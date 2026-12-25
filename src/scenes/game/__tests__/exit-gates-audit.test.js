import { describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { MAPS } from '../maps/registry';
import { gateInside } from '../maps/MapGate';

/**
 * 全图出入口契约（防「绕开出入口不触发」「门洞太窄走进去卡住/不触发」「落地弹回」）：
 * - 直接测试生产用的 MapGate.gateInside 判定函数；
 * - 测试 Player 同源的地图描述符 resolvePlayerObstacles 与 mapHalf-5 钳制。
 */

function laneEntersTrigger(R, HALF, g, sx, sz, ox, oz, steps = 200) {
  let x = sx, z = sz;
  for (let i = 0; i < steps; i++) {
    const r = R(x + ox * 0.08, z + oz * 0.08);
    x = Math.max(-(HALF - 5), Math.min(HALF - 5, r.x));
    z = Math.max(-(HALF - 5), Math.min(HALF - 5, r.z));
    if (gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, x, z)) return { entered: true, x, z, out: (x - g.x) * ox + (z - g.z) * oz };
    const out = (x - g.x) * ox + (z - g.z) * oz;
    if (out > 8) break;
  }
  return { entered: false, x, z, out: (x - g.x) * ox + (z - g.z) * oz };
}

const clampLane = (a, b, step) => {
  const out = [];
  for (let v = a; v <= b + 1e-6; v += step) out.push(Number(v.toFixed(4)));
  return out;
};

describe('全图出入口契约（跨章节防绕过、防卡门、防落点弹回）', () => {
  it('所有非第八章地图的 land 落点：在玩家边界内、不卡碰撞、不落在任何 leave 触发盒里', async () => {
    const nonCh8 = Object.keys(MAPS).filter((id) => !id.startsWith('ch8'));
    for (const id of nonCh8) {
      const links = LINKS[id];
      if (!links) continue;
      const mod = await MAPS[id].load();
      const map = mod.default || mod;
      const R = map.resolvePlayerObstacles;
      const HALF = map.HALF;
      for (const [place, land] of Object.entries(links.land || {})) {
        expect(Math.abs(land.x), `${id}.${place} 超出 X 钳制`).toBeLessThan(HALF - 5);
        expect(Math.abs(land.z), `${id}.${place} 超出 Z 钳制`).toBeLessThan(HALF - 5);
        expect(Number.isFinite(map.terrainHeight(land.x, land.z)), `${id}.${place} 地形非有限`).toBe(true);
        const r = R(land.x, land.z);
        expect(Math.hypot(r.x - land.x, r.z - land.z), `${id}.${place} 落点卡碰撞`).toBeLessThan(0.15);
        for (const g of links.leave || []) {
          // 第八章封印门不在此列；非 ch8 同图普通门触发不应与落点重叠（避免一落地又被切走）
          expect(
            gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, land.x, land.z),
            `${id}.${place}(${land.x},${land.z}) 落在去 ${g.to} 的触发盒内`,
          ).toBe(false);
        }
      }
    }
  });

  it('各章节真实通行门洞：门洞可通车道的每一条都走进生产 MapGate 触发盒（不漏触发）', async () => {
    const cases = [
      { mapId: 'ch5-market-b', to: 'ch6-cloudroad', ox: 0, oz: -1, sx: 0, sz: -103, lanes: clampLane(-1.8, 1.8, 0.3), lateral: 'x' },
      { mapId: 'ch6-cloudroad', to: 'ch5-market-b', ox: 0, oz: 1, sx: 0, sz: 101, lanes: clampLane(-2.8, 2.8, 0.35), lateral: 'x' },
      { mapId: 'ch6-cloudroad', to: 'ch6-outer', ox: 0, oz: -1, sx: 0, sz: -84, lanes: [...clampLane(-1.8, 1.8, 0.3), ...clampLane(-4.6, -3.7, 0.3), ...clampLane(3.7, 4.6, 0.3)], lateral: 'x' },
      { mapId: 'ch6-outer', to: 'ch6-cloudroad', ox: 0, oz: 1, sx: 0, sz: 69, lanes: [...clampLane(-1.8, 1.8, 0.3), ...clampLane(-4.6, -3.7, 0.3), ...clampLane(3.7, 4.6, 0.3)], lateral: 'x' },
      { mapId: 'ch6-outer', to: 'ch6-inner', ox: 0, oz: -1, sx: 0, sz: -70, lanes: clampLane(-1.1, 1.1, 0.25), lateral: 'x' },
      { mapId: 'ch6-inner', to: 'ch6-outer', ox: 0, oz: 1, sx: 0, sz: 70.5, lanes: clampLane(-1.1, 1.1, 0.25), lateral: 'x' },
      { mapId: 'ch6-inner', to: 'ch6-well', ox: 1, oz: 0, sx: 36, sz: -18, lanes: clampLane(-1.1, 1.1, 0.25), lateral: 'z' },
      { mapId: 'ch6-well', to: 'ch6-inner', ox: 1, oz: 0, sx: 16, sz: 16, lanes: clampLane(-1.1, 1.1, 0.25), lateral: 'z' },
      { mapId: 'ch7-stair', to: 'ch7-street', ox: 0, oz: -1, sx: 0, sz: -36, lanes: clampLane(-2.3, 2.3, 0.3), lateral: 'x' },
      { mapId: 'ch7-street', to: 'ch7-gate', ox: 0, oz: -1, sx: 0.5, sz: -68, lanes: clampLane(-1.5, 1.6, 0.3), lateral: 'x' },
      { mapId: 'bujian', to: 'songjie', ox: 0, oz: 1, sx: 0, sz: 26, lanes: clampLane(-2.2, 2.8, 0.4), lateral: 'x' },
    ];

    for (const c of cases) {
      const mod = await MAPS[c.mapId].load();
      const map = mod.default || mod;
      const R = map.resolvePlayerObstacles;
      const g = LINKS[c.mapId].leave.find((l) => l.to === c.to);
      expect(g, `${c.mapId}→${c.to} 缺 leave`).toBeTruthy();
      for (const lane of c.lanes) {
        const sx = c.lateral === 'x' ? c.sx + lane : c.sx;
        const sz = c.lateral === 'x' ? c.sz : c.sz + lane;
        const rs = R(sx, sz);
        if (Math.hypot(rs.x - sx, rs.z - sz) > 0.05) continue; // 车道起点本身被柱子挡住的不算可通车
        const res = laneEntersTrigger(R, map.HALF, g, sx, sz, c.ox, c.oz);
        expect(res.entered, `${c.mapId}→${c.to} 车道 lateral=${lane} 走出 ${res.out.toFixed(2)}m 仍未触发`).toBe(true);
      }
    }
  });

  it('各章节直通门洞不能从两侧或外圈绕出触发盒（内侧可站人出发、越门线 2m 未触发为绕过）', async () => {
    const cases = [
      { mapId: 'ch5-market-b', to: 'ch6-cloudroad', ox: 0, oz: -1 },
      { mapId: 'ch6-cloudroad', to: 'ch5-market-b', ox: 0, oz: 1 },
      { mapId: 'ch6-cloudroad', to: 'ch6-outer', ox: 0, oz: -1 },
      { mapId: 'ch6-outer', to: 'ch6-cloudroad', ox: 0, oz: 1 },
      { mapId: 'ch6-outer', to: 'ch6-inner', ox: 0, oz: -1 },
      { mapId: 'ch6-inner', to: 'ch6-outer', ox: 0, oz: 1 },
      { mapId: 'ch6-inner', to: 'ch6-well', ox: 1, oz: 0 },
      { mapId: 'ch6-well', to: 'ch6-inner', ox: 1, oz: 0 },
      { mapId: 'ch7-stair', to: 'ch7-street', ox: 0, oz: -1 },
      { mapId: 'ch7-street', to: 'ch7-gate', ox: 0, oz: -1 },
      { mapId: 'bujian', to: 'songjie', ox: 0, oz: 1 },
      { mapId: 'songjie', to: 'bujian', ox: 0, oz: -1 },
    ];
    for (const c of cases) {
      const mod = await MAPS[c.mapId].load();
      const map = mod.default || mod;
      const R = map.resolvePlayerObstacles;
      const HALF = map.HALF;
      const g = LINKS[c.mapId].leave.find((l) => l.to === c.to);
      const px = -c.oz, pz = c.ox;
      const escapes = [];
      for (let off = -12; off <= 12.001; off += 0.5) {
        let x = g.x + px * off - c.ox * 4.5;
        let z = g.z + pz * off - c.oz * 4.5;
        const rs = R(x, z);
        if (Math.hypot(rs.x - x, rs.z - z) > 0.03 || Math.abs(rs.x) > HALF - 5 || Math.abs(rs.z) > HALF - 5) continue;
        let entered = false, maxOut = -99;
        for (let i = 0; i < 180; i++) {
          const r = R(x + c.ox * 0.08, z + c.oz * 0.08);
          x = Math.max(-(HALF - 5), Math.min(HALF - 5, r.x));
          z = Math.max(-(HALF - 5), Math.min(HALF - 5, r.z));
          if (gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, x, z)) { entered = true; break; }
          const out = (x - g.x) * c.ox + (z - g.z) * c.oz;
          if (out > maxOut) maxOut = out;
          if (out > 6) break;
        }
        if (!entered && maxOut > 2.0) escapes.push(off);
      }
      expect(escapes, `${c.mapId}→${c.to} 存在绕过触发盒的侧缝车道`).toEqual([]);
    }
  });

  it('gateInside 范围参数在所有 kind 上生效，且缺省默认值与原版一致', () => {
    expect(gateInside('gate', 0, 0, undefined, undefined, 1.5, 0)).toBe(false); // 默认 gate 0.72 半宽
    expect(gateInside('gate', 0, 0, 2.5, undefined, 1.5, 0)).toBe(true); // 显式 halfW 覆盖
    expect(gateInside('stele', 0, 0, undefined, undefined, 1.5, 0)).toBe(false); // 默认 stele 1.2
    expect(gateInside('stele', 0, 0, 2.0, undefined, 1.5, 0)).toBe(true);
    expect(gateInside('array', 0, 0, undefined, undefined, 1.0, 0)).toBe(true);
  });
});
