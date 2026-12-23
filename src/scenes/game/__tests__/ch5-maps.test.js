import { describe, expect, it } from 'vitest';
import { plateForMap } from '../story/chapterPlates';
import { LINKS } from '../maps/links';
import { VENDOR } from '../maps/kit/MarketKit';
import { nearestRoutePoint, routeFrameAt, routeSdf, shapeSdf } from '../maps/kit/ch5Network';
import * as A from '../maps/ch5-market-a/layout';
import * as HA from '../maps/ch5-market-a/heightfield';
import { resolvePlayerObstacles as resolveA } from '../maps/ch5-market-a/obstacles';
import * as B from '../maps/ch5-market-b/layout';
import * as HB from '../maps/ch5-market-b/heightfield';
import { resolvePlayerObstacles as resolveB } from '../maps/ch5-market-b/obstacles';
import * as N from '../maps/ch5-nightroad/layout';
import * as HN from '../maps/ch5-nightroad/heightfield';
import { resolvePlayerObstacles as resolveN } from '../maps/ch5-nightroad/obstacles';

const near = (a, b, eps = 0.08) => Math.abs(a - b) <= eps;

const MAPS = [
  { id: 'ch5-market-a', L: A, H: HA, resolve: resolveA },
  { id: 'ch5-market-b', L: B, H: HB, resolve: resolveB },
  { id: 'ch5-nightroad', L: N, H: HN, resolve: resolveN },
];

/** 一张图的某点离可走区（路 + 土院 + 木台）多远。 */
function walkSdf(L, H, x, z) {
  let best = H.edgeOver(x, z);
  for (const r of Object.values(L.ROUTES)) best = Math.min(best, routeSdf(r, x, z));
  for (const p of L.PADS || []) best = Math.min(best, shapeSdf(p, x, z));
  for (const p of L.PLAZAS || []) best = Math.min(best, shapeSdf(p, x, z));
  return best;
}

describe('第五章 · 云海夜市三张图', () => {
  it('每张图的每条路都从头走得到尾，路心不撞东西、不掉云里', () => {
    for (const { id, L, H, resolve } of MAPS) {
      for (const [name, r] of Object.entries(L.ROUTES)) {
        for (let t = 0; t <= 1.0001; t += 0.04) {
          const f = routeFrameAt(r, t);
          const res = resolve(f.x, f.z);
          expect(res.hit, `${id}/${name} t=${t.toFixed(2)} 撞到东西`).toBe(false);
          expect(near(H.terrainHeight(f.x, f.z), L.BASE, 0.15), `${id}/${name} t=${t.toFixed(2)} 掉出栈面`).toBe(true);
        }
      }
      expect(L.BASE, id).toBe(H.BASE);
      expect(L.CLOUD_Y, id).toBe(H.CLOUD_Y);
    }
  });

  it('街坊土院的边都压在围街中心线上，沿街走不会从院边漏进云里', () => {
    for (const { id, L, H } of MAPS) {
      for (const pad of L.PADS || []) {
        if (!pad.poly) continue;
        for (let i = 0; i < pad.poly.length; i++) {
          const a = pad.poly[i];
          const b = pad.poly[(i + 1) % pad.poly.length];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const steps = Math.max(1, Math.ceil(len / 3));
          for (let k = 0; k <= steps; k++) {
            const x = a[0] + ((b[0] - a[0]) * k) / steps;
            const z = a[1] + ((b[1] - a[1]) * k) / steps;
            expect(walkSdf(L, H, x, z), `${id}/${pad.id} 的院边露在街外`).toBeLessThan(0.25);
          }
        }
      }
    }
  });

  it('摊位、木牌、房子、树石、灯架都落在可走面上，Polyfork 素材 id 都在册', () => {
    for (const { id, L, H } of MAPS) {
      const check = (label, x, z, eps = 0.1) => {
        expect(H.edgeOver(x, z), `${id}/${label} 落在栈外`).toBeLessThan(0.15);
        expect(near(H.terrainHeight(x, z), L.BASE, eps), `${id}/${label} 高度不对`).toBe(true);
      };
      (L.STALL_PLANS || []).forEach((p, i) => {
        const pos = L.stallPlace(p);
        check(`stall${i}`, pos.x, pos.z);
      });
      (L.BOARD_PLANS || []).forEach((p, i) => {
        const pos = L.boardPlace(p);
        check(`board${i}`, pos.x, pos.z);
      });
      (L.BUILDINGS || []).forEach((b, i) => {
        check(`building${i}:${b.id}`, b.x, b.z);
        expect(VENDOR[b.id], `缺素材 ${b.id}`).toBeTruthy();
      });
      (L.PROPS || []).forEach((p, i) => {
        check(`prop${i}:${p.id}`, p.x, p.z);
        expect(VENDOR[p.id], `缺素材 ${p.id}`).toBeTruthy();
      });
      (L.ARCHES || []).forEach((a, i) => check(`arch${i}`, a.x, a.z));
      (L.SCATTER_PROPS || []).forEach((p, i) => check(`scatter${i}`, p.x, p.z));
      if (L.VIEW_STALL) check('viewStall', L.VIEW_STALL.x, L.VIEW_STALL.z);
      if (L.SCENERY) L.SCENERY.forEach((s) => expect(VENDOR[s.id], `缺远景素材 ${s.id}`).toBeTruthy());
    }
  });

  it('房子大门尽量朝最近的路，没路就朝南', () => {
    for (const { id, L } of MAPS) {
      for (const b of L.BUILDINGS) {
        if (b.fixedYaw) { expect(b.yaw, `${id}:${b.id}`).toBe(0); continue; }
        const p = nearestRoutePoint(Object.values(L.ROUTES), b.x, b.z);
        if (p.dist <= 26) {
          const want = Math.atan2(p.x - b.x, p.z - b.z);
          const diff = Math.atan2(Math.sin(b.yaw - want), Math.cos(b.yaw - want));
          expect(Math.abs(diff), `${id}:${b.id} 门没朝最近的路`).toBeLessThan(1e-3);
        } else {
          expect(b.yaw, `${id}:${b.id} 没路应朝南`).toBe(0);
        }
      }
    }
  });

  it('落点、出生点和路牌都可走，落地不压着回头路牌', () => {
    for (const { id, L, H } of MAPS) {
      const links = LINKS[id];
      const [sx, sz] = L.SPAWN;
      expect(H.edgeOver(sx, sz), `${id} 出生点`).toBeLessThan(-0.1);
      expect(near(H.terrainHeight(sx, sz), L.BASE, 0.1)).toBe(true);
      for (const [place, land] of Object.entries(links.land)) {
        const y = H.terrainHeight(land.x, land.z);
        expect(Number.isFinite(y), `${id}.${place}`).toBe(true);
        expect(y, `${id}.${place} 掉云里`).toBeGreaterThan(H.CLOUD_Y + 1);
        expect(H.edgeOver(land.x, land.z), `${id}.${place} 不在可走面`).toBeLessThan(-0.1);
        for (const g of links.leave) {
          const inTrigger = Math.abs(land.x - g.x) < 1.25 && Math.abs(land.z - g.z) < 1.1;
          expect(inTrigger, `${id}.${place} 一落地就踩到去 ${g.to} 的牌子`).toBe(false);
        }
      }
      for (const g of links.leave) {
        const y = H.terrainHeight(g.x, g.z);
        expect(Number.isFinite(y), `${id} → ${g.to}`).toBe(true);
        expect(y, `${id} → ${g.to} 的牌子掉云里`).toBeGreaterThan(H.CLOUD_Y + 1);
        expect(H.edgeOver(g.x, g.z), `${id} → ${g.to} 的牌子不在可走面`).toBeLessThan(-0.1);
      }
    }
  });

  it('第五章三张图共用第五程的载入图', () => {
    for (const id of ['ch5-nightroad', 'ch5-market-a', 'ch5-market-b']) {
      expect(plateForMap(id)?.id).toBe('ch5');
    }
  });
});
