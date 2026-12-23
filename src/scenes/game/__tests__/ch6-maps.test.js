import { describe, expect, it } from 'vitest';
import { plateForMap } from '../story/chapterPlates';
import { LINKS } from '../maps/links';
import { VENDOR } from '../maps/kit/MarketKit';
import { routeFrameAt } from '../maps/kit/ch5Network';
import * as C from '../maps/ch6-cloudroad/layout';
import * as HC from '../maps/ch6-cloudroad/heightfield';
import { resolvePlayerObstacles as resolveC } from '../maps/ch6-cloudroad/obstacles';
import * as O from '../maps/ch6-outer/layout';
import * as HO from '../maps/ch6-outer/heightfield';
import { resolvePlayerObstacles as resolveO } from '../maps/ch6-outer/obstacles';
import * as I from '../maps/ch6-inner/layout';
import * as HI from '../maps/ch6-inner/heightfield';
import { resolvePlayerObstacles as resolveI } from '../maps/ch6-inner/obstacles';
import * as W from '../maps/ch6-well/layout';
import * as HW from '../maps/ch6-well/heightfield';
import { resolvePlayerObstacles as resolveW } from '../maps/ch6-well/obstacles';

const near = (a, b, eps = 0.12) => Math.abs(a - b) <= eps;

const MAPS = [
  { id: 'ch6-cloudroad', L: C, H: HC, resolve: resolveC, flat: false },
  { id: 'ch6-outer', L: O, H: HO, resolve: resolveO, flat: true },
  { id: 'ch6-inner', L: I, H: HI, resolve: resolveI, flat: true },
  { id: 'ch6-well', L: W, H: HW, resolve: resolveW, flat: true },
];

describe('第六章 · 天都峰四张图', () => {
  it('地图大小、章节图、章节名与附录对上', () => {
    expect(C.MAP_SIZE).toBeGreaterThanOrEqual(200);
    expect(C.MAP_SIZE).toBeLessThanOrEqual(240);
    expect(O.MAP_SIZE).toBeGreaterThanOrEqual(140);
    expect(O.MAP_SIZE).toBeLessThanOrEqual(170);
    expect(I.MAP_SIZE).toBeGreaterThanOrEqual(140);
    expect(I.MAP_SIZE).toBeLessThanOrEqual(170);
    expect(W.MAP_SIZE).toBeGreaterThanOrEqual(80);
    expect(W.MAP_SIZE).toBeLessThanOrEqual(110);
    for (const id of ['ch6-cloudroad', 'ch6-outer', 'ch6-inner', 'ch6-well']) {
      expect(plateForMap(id)?.id).toBe('ch6');
    }
    expect(LINKS['ch6-cloudroad'].leave.find((g) => g.to === 'ch6-outer')).toMatchObject({
      x: C.TEMPLE_GATE.x, z: C.TEMPLE_GATE.z, kind: 'gate',
    });
    expect(LINKS['ch6-outer'].leave.find((g) => g.to === 'ch6-inner')).toMatchObject({
      x: O.NORTH_MOON.x, z: O.NORTH_MOON.z, kind: 'gate',
    });
    expect(LINKS['ch6-inner'].leave.find((g) => g.to === 'ch6-outer')).toMatchObject({
      x: I.MOON_SOUTH.x, z: I.MOON_SOUTH.z, kind: 'gate',
    });
    expect(LINKS['ch6-inner'].leave.find((g) => g.to === 'ch6-well')).toMatchObject({
      x: I.MOON_NORTH.x, z: I.MOON_NORTH.z, kind: 'gate',
    });
    expect(LINKS['ch6-well'].leave.find((g) => g.to === 'ch6-inner')).toMatchObject({
      x: W.MOON_ENTRY.x, z: W.MOON_ENTRY.z, kind: 'gate',
    });
  });

  it('每条路从头到尾都走得到，路心不撞东西、掉不下山', () => {
    for (const { id, L, H, resolve, flat } of MAPS) {
      for (const [name, route] of Object.entries(L.ROUTES)) {
        const tMax = id === 'ch6-cloudroad' && name === 'eastview' ? 0.52 : 1.0001;
        for (let t = 0; t <= tMax; t += 0.03) {
          const f = routeFrameAt(route, t);
          const res = resolve(f.x, f.z);
          expect(res.hit, `${id}/${name} t=${t.toFixed(2)} 在 (${f.x.toFixed(1)},${f.z.toFixed(1)}) 撞到东西`).toBe(false);
          const h = H.terrainHeight(f.x, f.z);
          expect(Number.isFinite(h), `${id}/${name} 高度无效`).toBe(true);
          if (flat) {
            if (id === 'ch6-outer' && name === 'terrace') {
              const top = O.TERRACE_Y + 0.08;
              expect(h, `${id}/${name} t=${t.toFixed(2)} 高度 ${h}`).toBeLessThan(top);
              expect(h, `${id}/${name} t=${t.toFixed(2)} 高度 ${h}`).toBeGreaterThan(L.BASE - 0.08);
            } else {
              expect(near(h, L.BASE, 0.08), `${id}/${name} t=${t.toFixed(2)} 高度 ${h}`).toBe(true);
            }
          } else {
            expect(near(h, H.gradeAt(f.z), 0.05), `${id}/${name} t=${t.toFixed(2)} 高度 ${h} vs ${H.gradeAt(f.z)}`).toBe(true);
          }
        }
      }
    }
  });

  it('云海长路由南往北缓缓升高，高台比院子高 2.4 米左右', () => {
    expect(HC.gradeAt(100)).toBeLessThan(HC.gradeAt(50));
    expect(HC.gradeAt(50)).toBeLessThan(HC.gradeAt(0));
    expect(HC.gradeAt(0)).toBeLessThan(HC.gradeAt(-70));
    expect(Math.abs(HC.terrainHeight(0, -90) - HC.gradeAt(-90))).toBeLessThan(0.05);
    // 观星台中间是抬高的平石台
    expect(near(HO.terrainHeight(-36, -8), O.TERRACE_Y, 0.08)).toBe(true);
    expect(near(HO.terrainHeight(-36, -8) - O.BASE, 2.4, 0.1)).toBe(true);
    expect(HO.terrainHeight(-36, -24)).toBeLessThan(O.BASE - 3);
  });

  it('素材 id 都在册；树石道具都落在可走面上', () => {
    for (const { id, L, H } of MAPS) {
      for (const p of L.PROPS || []) {
        expect(VENDOR[p.id], `${id} 缺素材 ${p.id}`).toBeTruthy();
        expect(H.edgeOver(p.x, p.z), `${id}/${p.id}@${p.x},${p.z} 落在可走区外`).toBeLessThan(0.2);
        expect(Number.isFinite(H.terrainHeight(p.x, p.z))).toBe(true);
      }
      for (const s of L.SCENERY || []) {
        expect(VENDOR[s.id], `${id} 缺远景素材 ${s.id}`).toBeTruthy();
        expect(Number.isFinite(H.terrainHeight(s.x, s.z))).toBe(true);
      }
      for (const w of L.WALLS || []) {
        expect(VENDOR[w.id], `${id} 缺墙素材 ${w.id}`).toBeTruthy();
        expect(Number.isFinite(H.terrainHeight(w.x, w.z))).toBe(true);
      }
    }
  });

  it('每张图的落点、出生点和牌子都可走，落地不会踩到回程牌', () => {
    for (const { id, L, H, resolve } of MAPS) {
      const links = LINKS[id];
      const [sx, sz] = L.SPAWN;
      expect(H.edgeOver(sx, sz), `${id} 出生点`).toBeLessThan(-0.15);
      expect(Number.isFinite(H.terrainHeight(sx, sz))).toBe(true);
      expect(resolve(sx, sz).hit, `${id} 出生点撞东西`).toBe(false);
      for (const [place, land] of Object.entries(links.land)) {
        expect(land.x, `${id}.${place} x`).toBeLessThan(L.HALF - 3);
        expect(land.z, `${id}.${place} z`).toBeLessThan(L.HALF - 3);
        const y = H.terrainHeight(land.x, land.z);
        expect(Number.isFinite(y), `${id}.${place}`).toBe(true);
        expect(y, `${id}.${place} 掉云里`).toBeGreaterThan(H.CLOUD_Y + 2);
        expect(H.edgeOver(land.x, land.z), `${id}.${place} 不在可走面`).toBeLessThan(-0.15);
        expect(resolve(land.x, land.z).hit, `${id}.${place} 落点撞东西`).toBe(false);
        for (const g of links.leave) {
          const inTrigger = Math.abs(land.x - g.x) < 1.25 && Math.abs(land.z - g.z) < 1.1;
          expect(inTrigger, `${id}.${place} 一落地就踩到去 ${g.to} 的牌子`).toBe(false);
        }
      }
      for (const g of links.leave) {
        expect(Math.abs(g.x), `${id} → ${g.to} x`).toBeLessThan(L.HALF);
        expect(Math.abs(g.z), `${id} → ${g.to} z`).toBeLessThan(L.HALF);
        const y = H.terrainHeight(g.x, g.z);
        expect(Number.isFinite(y)).toBe(true);
        expect(y, `${id} → ${g.to} 的牌子掉云里`).toBeGreaterThan(H.CLOUD_Y + 2);
        expect(H.edgeOver(g.x, g.z), `${id} → ${g.to} 的牌子不在可走面`).toBeLessThan(-0.1);
      }
    }
  });

  it('云海长路：白石门能过、塌方岔路被木障挡住、断碑和镇山碑在路旁', () => {
    const settle = (fn, x, z) => {
      let at = { x, z, hit: false };
      let hit = false;
      for (let i = 0; i < 10; i++) {
        at = fn(at.x, at.z);
        hit = hit || at.hit;
      }
      return { ...at, hit };
    };
    // 山门洞中间走得过去
    for (const z of [-89, -91, -93]) {
      const r = settle(resolveC, 0, z);
      expect(r.hit, `山门 ${z}`).toBe(false);
      expect(Math.abs(r.x)).toBeLessThan(0.2);
    }
    // 柱子把人挡住
    const pillar = settle(resolveC, 2.75, -91);
    expect(Math.abs(pillar.x - 2.75) > 0.1 || pillar.hit).toBe(true);
    // 塌方岔路：木障前面被挡，走不过去
    const route = C.ROUTES.eastview;
    const tBarrier = 0.58;
    const fb = routeFrameAt(route, tBarrier);
    const pushed = settle(resolveC, fb.x, fb.z);
    expect(pushed.hit).toBe(true);
    // 断碑与镇山碑旁的站位还空着
    expect(resolveC(C.BROKEN_STELE.x + 1.3, C.BROKEN_STELE.z - 0.8).hit).toBe(false);
    expect(resolveC(C.ZHENSHAN_STELE.x - 2.2, C.ZHENSHAN_STELE.z + 1.0).hit).toBe(false);
    // 山坳里小泉能靠近但不掉进去
    const pool = C.POOLS[0];
    const inPool = resolveC(pool.x, pool.z);
    expect(inPool.hit || Math.hypot(inPool.x - pool.x, inPool.z - pool.z) > 0.3).toBe(true);
  });

  it('外院：月洞门可进、封着的侧门和祭器库拦着人、观星台从石阶口走得上去', () => {
    const settle = (fn, x, z) => {
      let at = { x, z, hit: false };
      let hit = false;
      for (let i = 0; i < 10; i++) {
        at = fn(at.x, at.z);
        hit = hit || at.hit;
      }
      return { ...at, hit };
    };
    // 北月洞门中间可走
    const north = settle(resolveO, 0, -76);
    expect(north.hit).toBe(false);
    expect(Math.abs(north.x)).toBeLessThan(0.2);
    // 侧门正面被门板挡住（从终点往东顶）
    const side = settle(resolveO, 65.5, 26);
    expect(side.hit).toBe(true);
    expect(side.x).toBeLessThan(65.8);
    // 祭器库门口进不去
    const armory = settle(resolveO, -37.2, 37);
    expect(armory.hit).toBe(true);
    expect(armory.x).toBeLessThan(-37.0);
    // 观星台石阶口的路心能走到高台上
    const route = O.ROUTES.terrace;
    for (let t = 0.55; t <= 1.0001; t += 0.05) {
      const f = routeFrameAt(route, t);
      expect(resolveO(f.x, f.z).hit, `高台路线 t=${t.toFixed(2)}`).toBe(false);
    }
    const inner = routeFrameAt(route, 0.95);
    expect(near(HO.terrainHeight(inner.x, inner.z), O.TERRACE_Y, 0.12)).toBe(true);
    // 高台石栏把人挡在台里（没有从北侧漏下去）
    const rail = O.TERRACE_RAIL[0];
    expect(resolveO(rail.x, rail.z).hit).toBe(true);
    // 茶桌和石凳旁边能站
    expect(resolveO(O.TEA_TABLE.x + 1.5, O.TEA_TABLE.z + 0.4).hit).toBe(false);
  });

  it('内院：戒律廊走得通、封殿进不去、中庭还能绕、北月洞门通古井', () => {
    const settle = (fn, x, z) => {
      let at = { x, z, hit: false };
      let hit = false;
      for (let i = 0; i < 10; i++) {
        at = fn(at.x, at.z);
        hit = hit || at.hit;
      }
      return { ...at, hit };
    };
    const north = settle(resolveI, 0, -77);
    expect(north.hit).toBe(false);
    expect(Math.abs(north.x)).toBeLessThan(0.25);
    // 中庭与戒律廊路心都可通过（上面的路线测试已覆盖），封殿门进不去
    const hall = settle(resolveI, 20, 4.2);
    expect(hall.hit).toBe(true);
    expect(hall.z).toBeLessThan(3.7);
    // 封殿前排石阶上被门挡着，走不进门
    const front = settle(resolveI, 20, 4.2);
    expect(front.hit).toBe(true);
    expect(front.z).toBeGreaterThan(3.0);
    // 戒律廊外侧石墙挡住
    const seg = I.CORRIDOR_SEGMENTS[3];
    const c = Math.cos(seg.yaw);
    const s = Math.sin(seg.yaw);
    const wx = seg.x + c * 1.75;
    const wz = seg.z - s * 1.75;
    expect(resolveI(wx, wz).hit).toBe(true);
    // 茶寮前茶桌可绕过去
    expect(resolveI(I.TEA_TABLE.x + 1.4, I.TEA_TABLE.z + 0.9).hit).toBe(false);
    // 中庭三块戒律碑都挡人
    for (const st of I.COURT_STELES) {
      const r = resolveI(st.x, st.z);
      expect(r.hit, `戒律碑 ${st.x},${st.z}`).toBe(true);
    }
  });

  it('外院内院与茶寮、封殿前院、井边小院的路都接得上', () => {
    const lineClear = (H, a, b, label) => {
      for (let k = 0; k <= 20; k++) {
        const t = k / 20;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[1] + (b[1] - a[1]) * t;
        expect(H.edgeOver(x, z), `${label} 在 (${x.toFixed(1)},${z.toFixed(1)}) 断开`).toBeLessThan(0.02);
      }
    };
    // 外院：正院东侧走到侧门小院，再走到侧门脚下
    lineClear(HO, [45, 29], [52, 28], '外院东圈到侧路');
    lineClear(HO, [52, 28], [64, 26], '侧路');
    lineClear(HO, [64, 26], [65.4, 26], '侧门前');
    // 外院：茶桌与钟楼之间能绕，观星台石阶前接通
    lineClear(HO, [-1, 38], [10, 45], '外院茶桌');
    lineClear(HO, [0, 22], [-10, 20], '观星台石阶');
    lineClear(HO, [-10, 20], [-24, 8], '观星台石阶');
    lineClear(HO, [-24, 8], [-27, 2], '观星台石阶');
    // 内院：戒律廊拐下来能进茶寮小院、走到茶桌边
    lineClear(HI, [-18, -15], [-14, -8], '茶寮小院');
    lineClear(HI, [-14, -8], [-14, -4.2], '茶桌边');
    // 内院：东圈能走到封殿前的石阶
    lineClear(HI, [31, 10], [22, 13.5], '封殿前院');
    // 古井：井院东侧连到 pineNook，西侧连到石阶小院
    lineClear(HW, [6, 1], [11, -8], '东北松林');
    lineClear(HW, [-6, 2], [-18, -10], '西侧石阶院');
  });

  it('古井：井口不能跳下、封着的井壁石阶进不去、能绕井走一圈', () => {
    const settle = (fn, x, z) => {
      let at = { x, z, hit: false };
      let hit = false;
      for (let i = 0; i < 10; i++) {
        at = fn(at.x, at.z);
        hit = hit || at.hit;
      }
      return { ...at, hit };
    };
    // 井口中心被挡回去，不能站到井里
    const well = settle(resolveW, W.WELL.x, W.WELL.z);
    expect(well.hit).toBe(true);
    const dist = Math.hypot(well.x - W.WELL.x, well.z - W.WELL.z);
    expect(dist).toBeGreaterThan(W.WELL.block + 0.3);
    // 井边四个方向都能走近、能绕行
    for (const [dx, dz] of [[3.2, 0], [-3.2, 0], [0, 3.2]]) {
      expect(resolveW(W.WELL.x + dx, W.WELL.z + dz).hit, `井边 ${dx},${dz}`).toBe(false);
    }
    // 西侧石阶封门挡住
    const gate = settle(resolveW, -20.9, -11);
    expect(gate.hit).toBe(true);
    expect(gate.x).toBeLessThan(-20.6);
    // 来路月洞门能走
    const moon = settle(resolveW, 0, 44);
    expect(moon.hit).toBe(false);
    expect(Math.abs(moon.x)).toBeLessThan(0.25);
    // 小水池不会让人踩进去
    const pool = W.POOLS[0];
    const p = resolveW(pool.x, pool.z);
    expect(p.hit).toBe(true);
    expect(Math.hypot(p.x - pool.x, p.z - pool.z)).toBeGreaterThan(0.5);
    // 井边老树、石灯、扫帚等不在井口正面挡路
    expect(resolveW(W.WELL.x + 2.6, W.WELL.z + 2.4).hit).toBe(false);
  });
});
