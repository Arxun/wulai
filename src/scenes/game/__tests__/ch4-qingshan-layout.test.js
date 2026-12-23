import { describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { VENDOR } from '../maps/kit/MarketKit';
import { nearestRoutePoint, routeFrameAt } from '../maps/kit/ch5Network';
import * as L from '../maps/ch4-qingshan/layout';
import * as H from '../maps/ch4-qingshan/heightfield';
import { resolvePlayerObstacles } from '../maps/ch4-qingshan/obstacles';

const near = (a, b, eps = 0.2) => Math.abs(a - b) <= eps;

describe('第四章 · 请山台（石台大坪 + 三条石路 + 两院）', () => {
  it('三条石路都走得通，台面不撞东西、不滑出可走区', () => {
    for (const [name, route] of Object.entries(L.ROUTES)) {
      for (let t = 0; t <= 1.0001; t += 0.04) {
        const f = routeFrameAt(route, t);
        const res = resolvePlayerObstacles(f.x, f.z);
        expect(res.hit, `路 ${name} t=${t.toFixed(2)} 撞到东西`).toBe(false);
        expect(H.edgeOver(f.x, f.z), `路 ${name} t=${t.toFixed(2)} 出界`).toBeLessThan(0.05);
        const h = H.terrainHeight(f.x, f.z);
        expect(h, `路 ${name} t=${t.toFixed(2)} 高度异常`).toBeGreaterThan(L.BASE - 0.3);
        expect(h).toBeLessThan(L.PAD_Y + 0.3);
      }
    }
  });

  it('建筑、石灯、树石、远景都在台地上，素材 id 都在册；门朝最近的路，没路朝南', () => {
    for (const [i, b] of L.BUILDINGS.entries()) {
      expect(VENDOR[b.id], `缺素材 ${b.id}`).toBeTruthy();
      expect(H.edgeOver(b.x, b.z), `建筑${i} 落在台外`).toBeLessThan(-0.08);
      expect(near(H.terrainHeight(b.x, b.z), L.BASE), `建筑${i} 高度不对`).toBe(true);
      if (b.fixedYaw) {
        expect(b.yaw, '石阙朝南/沿中轴').toBe(0);
      } else {
        const p = nearestRoutePoint(L.ROUTE_LIST, b.x, b.z);
        if (p.dist <= 28) {
          const want = Math.atan2(p.x - b.x, p.z - b.z);
          const diff = Math.atan2(Math.sin(b.yaw - want), Math.cos(b.yaw - want));
          expect(Math.abs(diff), `建筑${i}:${b.id} 大门没有朝最近的路`).toBeLessThan(1e-3);
        } else {
          expect(b.yaw, `建筑${i}:${b.id} 没路应朝南`).toBe(0);
        }
      }
    }
    for (const [i, p] of L.PROPS.entries()) {
      expect(VENDOR[p.id], `缺素材 ${p.id}`).toBeTruthy();
      expect(H.edgeOver(p.x, p.z), `道具${i}:${p.id} 落在台外`).toBeLessThan(-0.05);
      expect(near(H.terrainHeight(p.x, p.z), L.BASE, 0.25), `道具${i}:${p.id} 高度不对`).toBe(true);
    }
    for (const s of L.SCENERY) expect(VENDOR[s.id], `缺远景素材 ${s.id}`).toBeTruthy();
  });

  it('入口落点、回头石碑和出生点都在台面上', () => {
    const links = LINKS['ch4-qingshan'];
    const land = links.land.south;
    const gate = links.leave[0];
    for (const [name, p] of [['land', land], ['gate', gate], ['spawn', { x: L.SPAWN[0], z: L.SPAWN[1] }]]) {
      expect(H.edgeOver(p.x, p.z), `${name} 不在台面`).toBeLessThan(-0.25);
      expect(Number.isFinite(H.terrainHeight(p.x, p.z)), `${name}`).toBe(true);
    }
    expect(Math.hypot(gate.x - land.x, gate.z - land.z)).toBeGreaterThan(4);
    expect(Math.abs(land.x - gate.x) < 1.25 && Math.abs(land.z - gate.z) < 1.1).toBe(false);
  });
});
