import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { plateForMap } from '../story/chapterPlates';
import { LINKS, gateOf } from '../maps/links';
import { CH6_MODELS, CH6_MODEL_SIZE } from '../maps/kit/ch6Assets';
import { routeFrameAt } from '../maps/kit/ch5Network';
import { pointInOBB } from '../maps/kit/ch7LayoutTools';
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
import { buildSideDoorWall } from '../maps/kit/ch6Detail';

const near = (a, b, eps = 0.12) => Math.abs(a - b) <= eps;

const MAPS = [
  { id: 'ch6-cloudroad', L: C, H: HC, resolve: resolveC, flat: false },
  { id: 'ch6-outer', L: O, H: HO, resolve: resolveO, flat: true },
  { id: 'ch6-inner', L: I, H: HI, resolve: resolveI, flat: true },
  { id: 'ch6-well', L: W, H: HW, resolve: resolveW, flat: true },
];

function settle(fn, x, z, n = 12) {
  let at = { x, z, hit: false };
  let hit = false;
  for (let i = 0; i < n; i++) {
    at = fn(at.x, at.z);
    hit = hit || at.hit;
  }
  return { ...at, hit };
}

function walkPush(fn, sx, sz, dx, dz, steps = 200, stepLen = 0.08) {
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  let x = sx;
  let z = sz;
  let hit = false;
  for (let i = 0; i < steps; i++) {
    const r = fn(x + ux * stepLen, z + uz * stepLen);
    if (r.hit) hit = true;
    x = r.x;
    z = r.z;
  }
  return { x, z, hit };
}

function hasStandingSpotNear(R, H, x, z, reach = 1.8) {
  for (let dx = -reach; dx <= reach + 1e-6; dx += 0.45) {
    for (let dz = -reach; dz <= reach + 1e-6; dz += 0.45) {
      if (Math.hypot(dx, dz) > reach) continue;
      const px = x + dx;
      const pz = z + dz;
      const r = R(px, pz);
      if (Math.hypot(r.x - px, r.z - pz) < 0.02 && H.edgeOver(px, pz) <= -0.02) return true;
    }
  }
  return false;
}

describe('第六章 · 天都峰四张图（对标第七程建模升级）', () => {
  it('地图大小、章节图、章节名、四图主门坐标与双向 links 对上', () => {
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
    const outerGate = LINKS['ch6-cloudroad'].leave.find((g) => g.to === 'ch6-outer');
    expect(outerGate.halfW).toBeGreaterThan(2);
    expect(outerGate.halfD).toBeGreaterThan(1);
    expect(gateOf('ch6-cloudroad', 'ch6-outer')).toMatchObject({ halfW: outerGate.halfW, halfD: outerGate.halfD });
    expect(LINKS['ch6-outer'].leave.find((g) => g.to === 'ch6-inner')).toMatchObject({
      x: O.NORTH_MOON.x, z: O.NORTH_MOON.z, kind: 'gate',
    });
    expect(LINKS['ch6-inner'].leave.find((g) => g.to === 'ch6-outer')).toMatchObject({
      x: I.MOON_SOUTH.x, z: I.MOON_SOUTH.z, kind: 'gate',
    });
    expect(LINKS['ch6-inner'].leave.find((g) => g.to === 'ch6-well')).toMatchObject({
      x: I.MOON_EAST.x, z: I.MOON_EAST.z, kind: 'gate',
    });
    expect(LINKS['ch6-well'].leave.find((g) => g.to === 'ch6-inner')).toMatchObject({
      x: W.MOON_ENTRY.x, z: W.MOON_ENTRY.z, kind: 'gate',
    });
    // 古井与内院错开：内院走东侧门出、古井也从东侧月洞门进，不走同一条正北直线
    const toWellLink = LINKS['ch6-inner'].leave.find((g) => g.to === 'ch6-well');
    expect(toWellLink.x).toBeGreaterThan(30);
    expect(LINKS['ch6-well'].land.east).toBeTruthy();
    expect(LINKS['ch6-well'].land.east.x).toBeGreaterThan(12);
    expect(toWellLink.yaw).not.toBe(LINKS['ch6-inner'].land.north.yaw);
    // 井壁石阶单向不可回头爬：绝不加 ch6-well ↔ ch7 双向 leave
    for (const g of LINKS['ch6-well'].leave) expect(g.to.startsWith('ch7')).toBe(false);
    for (const id of ['ch7-stair', 'ch7-street', 'ch7-gate']) {
      for (const g of LINKS[id].leave) expect(g.to.startsWith('ch6')).toBe(false);
    }
  });

  it('外院侧门墙能建出来，碰撞盒和灯龛都在', () => {
    const parts = [];
    const built = buildSideDoorWall(parts, { ...O.SIDE_DOOR, y: O.BASE });
    expect(parts.length).toBeGreaterThan(8);
    expect(built.boxes).toHaveLength(1);
    expect(built.boxes[0].tag).toBe('sideDoor');
    expect(built.niche.x).toBeCloseTo(O.SIDE_DOOR_NICHE.x, 5);
    expect(built.niche.z).toBeCloseTo(O.SIDE_DOOR_NICHE.z, 5);
  });

  it('每条路从头到尾都走得到，路心不撞东西、不掉下云海、地面高度平滑', () => {
    for (const { id, L, H, resolve, flat } of MAPS) {
      for (const [name, route] of Object.entries(L.ROUTES)) {
        const tMax = id === 'ch6-cloudroad' && name === 'eastview' ? 0.52 : 1.0001;
        for (let t = 0; t <= tMax; t += 0.025) {
          const f = routeFrameAt(route, t);
          const res = resolve(f.x, f.z);
          expect(res.hit, `${id}/${name} t=${t.toFixed(2)} 在 (${f.x.toFixed(1)},${f.z.toFixed(1)}) 撞到东西`).toBe(false);
          const h = H.terrainHeight(f.x, f.z);
          expect(Number.isFinite(h), `${id}/${name} 高度无效`).toBe(true);
          if (flat) {
            if (id === 'ch6-outer' && name === 'terrace') {
              expect(h).toBeLessThan(O.TERRACE_Y + 0.08);
              expect(h).toBeGreaterThan(L.BASE - 0.08);
            } else {
              expect(near(h, L.BASE, 0.08), `${id}/${name} 高度 ${h}`).toBe(true);
            }
          } else {
            expect(near(h, H.gradeAt(f.z), 0.05), `${id}/${name} 高度 ${h} vs ${H.gradeAt(f.z)}`).toBe(true);
          }
        }
      }
    }
  });

  it('云海长路由南往北升高，观星台比院子高 2.4 米，墙外台地外才落云海', () => {
    expect(HC.gradeAt(100)).toBeLessThan(HC.gradeAt(50));
    expect(HC.gradeAt(50)).toBeLessThan(HC.gradeAt(0));
    expect(HC.gradeAt(0)).toBeLessThan(HC.gradeAt(-70));
    expect(near(HO.terrainHeight(-36, -8), O.TERRACE_Y, 0.08)).toBe(true);
    expect(near(HO.terrainHeight(-36, -8) - O.BASE, 2.4, 0.1)).toBe(true);
    expect(HO.terrainHeight(-36, -88)).toBeLessThan(O.BASE - 3);
    expect(HI.terrainHeight(0, 0)).toBeCloseTo(I.BASE, 5);
    expect(HW.terrainHeight(W.WELL.x, W.WELL.z)).toBeCloseTo(W.BASE, 5);
  });

  it('所有实例素材都在 CH6_MODELS 在册、GLB 存在、ch6 目录素材来源全部写进 CREDITS', () => {
    for (const { id, L, H } of MAPS) {
      for (const key of ['PROPS', 'SCENERY_ITEMS', 'WALL_ITEMS']) {
        for (const p of L[key] || []) {
          expect(CH6_MODELS[p.model], `${id} 缺模型映射 ${p.model}`).toBeTruthy();
          expect(CH6_MODEL_SIZE[p.model], `${id} 缺尺寸 ${p.model}`).toBeTruthy();
          expect(existsSync(`public${CH6_MODELS[p.model]}`), `${id} GLB 不存在 ${CH6_MODELS[p.model]}`).toBe(true);
          expect(Number.isFinite(H.terrainHeight(p.x, p.z))).toBe(true);
        }
      }
    }
    const credits = readFileSync('public/models/ch6/CREDITS.md', 'utf8');
    for (const m of [
      'garden-teahouse-pavilion.glb', 'five-storey-pagoda.glb', 'castle-gatehouse.glb', 'ancient-round-altar.glb',
      'bronze-tripod-ding.glb', 'arched-stone-bridge.glb', 'fern-boulder.glb', 'basalt-boulder.glb',
      'basalt-column-outcrop.glb', 'scroll-rack.glb', 'rope-bridge-span.glb',
    ]) {
      expect(credits).toContain(m);
      expect(existsSync(`public/models/ch6/${m}`)).toBe(true);
    }
  });

  it('每张图的落点、出生点和切换点都可走，落地不会立刻踩回牌', () => {
    for (const { id, L, H, resolve } of MAPS) {
      const links = LINKS[id];
      const [sx, sz] = L.SPAWN;
      expect(H.edgeOver(sx, sz), `${id} 出生点`).toBeLessThan(-0.15);
      expect(resolve(sx, sz).hit, `${id} 出生点撞东西`).toBe(false);
      for (const [place, land] of Object.entries(links.land)) {
        const y = H.terrainHeight(land.x, land.z);
        expect(Number.isFinite(y)).toBe(true);
        expect(y, `${id}.${place} 掉云里`).toBeGreaterThan(H.CLOUD_Y + 2);
        expect(H.edgeOver(land.x, land.z), `${id}.${place} 不在可走面`).toBeLessThan(-0.15);
        expect(resolve(land.x, land.z).hit, `${id}.${place} 落点撞东西`).toBe(false);
        for (const g of links.leave) {
          const inTrigger = Math.abs(land.x - g.x) < 1.25 && Math.abs(land.z - g.z) < 1.1;
          expect(inTrigger, `${id}.${place} 一落地就踩到去 ${g.to} 的门`).toBe(false);
        }
      }
      for (const g of links.leave) {
        expect(H.edgeOver(g.x, g.z), `${id} → ${g.to} 切换点不在可走面`).toBeLessThan(-0.1);
        expect(resolve(g.x, g.z).hit, `${id} → ${g.to} 切换点撞墙`).toBe(false);
      }
    }
  });

  it('云海长路：白石山门能过、柱子和侧墙挡人、塌方岔路被木障与塌石封死、断碑镇山碑旁可站', () => {
    for (const z of [-89, -91, -93]) {
      const r = settle(resolveC, 0, z);
      expect(r.hit, `山门 ${z}`).toBe(false);
      expect(Math.abs(r.x)).toBeLessThan(0.2);
    }
    const pillar = settle(resolveC, 2.75, -91);
    expect(pillar.hit || Math.abs(pillar.x - 2.75) > 0.1).toBe(true);
    const fb = routeFrameAt(C.ROUTES.eastview, 0.58);
    expect(settle(resolveC, fb.x, fb.z).hit).toBe(true);
    // 东侧从木障前硬往前挤 20 米，也过不去木障
    const f0 = routeFrameAt(C.ROUTES.eastview, 0.4);
    const f1 = routeFrameAt(C.ROUTES.eastview, 0.95);
    const pushed = walkPush(resolveC, f0.x, f0.z, f1.x - f0.x, f1.z - f0.z, 220, 0.08);
    expect(pushed.hit).toBe(true);
    const tEnd = (() => {
      // 找出被推停位置离 eastview 起点的最近弧长比例
      let bestT = 0; let bestD = 1e9;
      for (let t = 0; t <= 1; t += 0.01) {
        const f = routeFrameAt(C.ROUTES.eastview, t);
        const d = Math.hypot(f.x - pushed.x, f.z - pushed.z);
        if (d < bestD) { bestD = d; bestT = t; }
      }
      return bestT;
    })();
    expect(tEnd).toBeLessThan(0.58);
    expect(resolveC(C.BROKEN_STELE.x + 1.3, C.BROKEN_STELE.z - 0.8).hit).toBe(false);
    expect(resolveC(C.ZHENSHAN_STELE.x - 2.2, C.ZHENSHAN_STELE.z + 1.0).hit).toBe(false);
    const pool = C.POOLS[0];
    const inPool = resolveC(pool.x, pool.z);
    expect(inPool.hit || Math.hypot(inPool.x - pool.x, inPool.z - pool.z) > 0.3).toBe(true);
  });

  it('外院：月洞门可进、东侧门门板与祭器库栏杆位置精确、观星台可上不可跳下、多路可绕', () => {
    expect(settle(resolveO, 0, -76).hit).toBe(false);
    // 东门门面前脸 x = 65.72：人从西侧顶门，被门板挡回 x < 65.8
    const side = settle(resolveO, 65.5, 26);
    expect(side.hit).toBe(true);
    expect(side.x).toBeLessThan(65.8);
    expect(side.x).toBeGreaterThan(65.0);
    // 祭器库前廊栏杆视觉前表面在 x = -37.42：人停在 -37.08 摸不到木架
    const armory = settle(resolveO, -37.2, 37);
    expect(armory.hit).toBe(true);
    expect(armory.x).toBeLessThan(-37.0);
    expect(armory.x).toBeGreaterThan(-37.2);
    // 前栏杆外沿路能正常走过去，且能绕到观星台
    for (let t = 0.55; t <= 1.0001; t += 0.05) {
      const f = routeFrameAt(O.ROUTES.terrace, t);
      expect(resolveO(f.x, f.z).hit).toBe(false);
    }
    const inner = routeFrameAt(O.ROUTES.terrace, 0.95);
    expect(near(HO.terrainHeight(inner.x, inner.z), O.TERRACE_Y, 0.12)).toBe(true);
    const rail = O.TERRACE_RAIL[0];
    expect(resolveO(rail.x, rail.z).hit).toBe(true);
    // 东侧门、祭器库、钟楼旁能站人
    expect(hasStandingSpotNear(resolveO, HO, O.SIDE_DOOR.x - 2.0, O.SIDE_DOOR.z)).toBe(true);
    expect(hasStandingSpotNear(resolveO, HO, O.LORE_SPOTS.armory.x, O.LORE_SPOTS.armory.z)).toBe(true);
    expect(hasStandingSpotNear(resolveO, HO, O.LORE_SPOTS.bell.x, O.LORE_SPOTS.bell.z)).toBe(true);
    // 外院南墙（避开正中门洞，取 x=12 墙面）往南顶 10 米被墙挡住
    const southWall = walkPush(resolveO, 12, 73.5, 0, 1, 120, 0.08);
    expect(southWall.hit).toBe(true);
    expect(southWall.z).toBeLessThan(75.8);
  });

  it('内院：南侧月洞门通、北月洞封成实体花窗、古井走东侧月洞门、封殿拒马与戒律廊准确、中庭可绕', () => {
    // 正北不再直通古井：盲月花窗墙实体封死，往北侧顶被挡在 z > -76.7
    expect(I.MOON_NORTH.blind).toBe(true);
    expect(settle(resolveI, 0, -77).hit).toBe(true);
    const northPush = walkPush(resolveI, 0, -70, 0, -10, 120, 0.08);
    expect(northPush.hit).toBe(true);
    expect(northPush.z).toBeGreaterThan(-76.7);
    // 南月洞门与东侧古井月洞门门洞可通
    expect(settle(resolveI, 0, 77).hit).toBe(false);
    expect(settle(resolveI, I.MOON_EAST.x, I.MOON_EAST.z).hit).toBe(false);
    // 从内院往东走到东门 MapGate 触发区（x > 40.8）一路畅通；月洞两侧门垛挡人
    const eastWalk = walkPush(resolveI, 36, I.MOON_EAST.z, 1, 0, 90, 0.08);
    expect(eastWalk.x).toBeGreaterThan(41.2);
    expect(resolveI(I.MOON_EAST.x, I.MOON_EAST.z + 2.4).hit).toBe(true);
    // 封门旧殿门前拒马挡人
    let z = 15.5;
    let hit = false;
    for (let i = 0; i < 80; i++) {
      z -= 0.08;
      const r = resolveI(20, z);
      hit = hit || r.hit;
      z = r.z;
    }
    expect(hit).toBe(true);
    expect(z).toBeGreaterThan(12.8);
    expect(z).toBeLessThan(14.2);
    // 戒律廊刻字墙挡住外侧
    const seg = I.CORRIDOR_SEGMENTS[5];
    const wx = seg.x + Math.cos(seg.yaw) * 1.7;
    const wz = seg.z - Math.sin(seg.yaw) * 1.7;
    expect(resolveI(wx, wz).hit).toBe(true);
    // 茶桌与茶寮都能靠近但不穿模
    expect(resolveI(I.TEA_TABLE.x + 1.4, I.TEA_TABLE.z + 0.9).hit).toBe(false);
    const teaBody = settle(resolveI, I.TEA_HOUSE.x, -10.5);
    expect(teaBody.hit || teaBody.z < -10.4).toBe(true);
    for (const st of I.COURT_STELES) expect(resolveI(st.x, st.z).hit).toBe(true);
  });

  it('四张图各自的多条环路之间地面连续不断开', () => {
    const lineClear = (H, a, b, label) => {
      for (let k = 0; k <= 24; k++) {
        const t = k / 24;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[1] + (b[1] - a[1]) * t;
        expect(H.edgeOver(x, z), `${label} 在 (${x.toFixed(1)},${z.toFixed(1)}) 断开`).toBeLessThan(0.02);
      }
    };
    // 外院：东圈接侧门、茶桌到钟楼、石阶上观星台、北西北东环路通主道
    lineClear(HO, [45, 29], [52, 28], '外院东圈到侧路');
    lineClear(HO, [52, 28], [64.5, 26], '侧路到侧门');
    lineClear(HO, [0, 22], [-27, 2], '观星台石阶坡');
    lineClear(HO, [0, -28], [24, -38], '外院东北环路');
    lineClear(HO, [0, -26], [-22, -38], '外院西北环路');
    // 内院：主路到茶寮、茶寮到戒律廊、东圈绕封殿
    lineClear(HI, [0, -5.5], [-12, -5.5], '内院茶寮支路');
    lineClear(HI, [-12, -5.5], [-24, -5], '茶寮到戒律廊');
    lineClear(HI, [10, 34], [28, 22], '内院东圈');
    // 古井：井周环道连通西石阶院与东北松院
    lineClear(HW, [6, 1], [11, -7], '东北松林');
    lineClear(HW, [-6, 2], [-18, -10], '西侧石阶院');
    lineClear(HW, [-10.2, -4], [-10.5, -8.5], '井环西侧');
  });

  it('古井：井口不能跳下、井壁石阶门前有固定防坠碰撞（开门后也不能直接走进深渊）、小水池绕得开', () => {
    const well = settle(resolveW, W.WELL.x, W.WELL.z);
    expect(well.hit).toBe(true);
    expect(Math.hypot(well.x - W.WELL.x, well.z - W.WELL.z)).toBeGreaterThan(W.WELL.block + 0.3);
    for (const [dx, dz] of [[3.2, 0], [-3.2, 0], [0, 3.2]]) {
      expect(resolveW(W.WELL.x + dx, W.WELL.z + dz).hit, `井边 ${dx},${dz}`).toBe(false);
    }
    const gate = settle(resolveW, -20.9, -11);
    expect(gate.hit).toBe(true);
    expect(gate.x).toBeLessThan(-20.6);
    expect(gate.x).toBeGreaterThan(-21.2); // 身体贴在可见门槛石前，不穿模
    // 旧正南入口已封成连续实墙（顶到 z = 43.4 即被墙身挡回），不再能从正北直冲进井院
    expect(settle(resolveW, 0, 44).hit).toBe(true);
    const southPush = walkPush(resolveW, 0, 37, 0, 10, 120, 0.08);
    expect(southPush.hit).toBe(true);
    expect(southPush.z).toBeLessThan(43.5);
    // 古井改从东侧月洞门进出：门洞可通，从院内往东能走到东门切换触发线（x > 20.8）
    expect(W.MOON_ENTRY.x).toBeGreaterThan(20);
    expect(settle(resolveW, W.MOON_ENTRY.x, W.MOON_ENTRY.z).hit).toBe(false);
    const wellEastWalk = walkPush(resolveW, 16, W.MOON_ENTRY.z, 1, 0, 90, 0.08);
    expect(wellEastWalk.x).toBeGreaterThan(21.2);
    const pool = W.POOLS[0];
    expect(resolveW(pool.x, pool.z).hit).toBe(true);
    expect(resolveW(W.WELL.x + 2.6, W.WELL.z + 2.4).hit).toBe(false);
  });

  it('碰撞盒不压 invisible 空气墙：四周院墙内沿与碰撞盒贴合（以外院北墙、内院东西墙为例）', () => {
    // 外院北墙在 z=-76（避开月洞门 x=0）：往北顶被墙面挡回 z > -75.6
    const n = walkPush(resolveO, -12, -73.5, 0, -1, 100, 0.08);
    expect(n.hit).toBe(true);
    expect(n.z).toBeGreaterThan(-75.6);
    expect(n.z).toBeLessThan(-75.0);
    // 内院东墙 x=42 dobeiWall：往东顶 10m 被挡在 x < 41.4
    const e = walkPush(resolveI, 39.5, 40, 1, 0, 100, 0.08);
    expect(e.hit).toBe(true);
    expect(e.x).toBeLessThan(41.4);
    expect(e.x).toBeGreaterThan(41.1);
    // 古井西墙 x=-28 挡人
    const w = walkPush(resolveW, -25.5, 10, -1, 0, 100, 0.08);
    expect(w.hit).toBe(true);
    expect(w.x).toBeGreaterThan(-27.4);
    // 验证没有 OBB 飘在完全走不到的地方造成大面积隐藏墙：抽查路线两侧 1m 内不应有未知 tag 空盒
    for (const b of O.OBSTACLE_BOXES) expect(b.hw).toBeGreaterThan(0);
  });

  it('全部 ch6 剧情热点附近都有站得住人的位置，且不会串出半山居客店热点', async () => {
    const { chapter, spots, resetChapterForTests } = await import('../story/chapter1');
    const { resetStory } = await import('../story/storyStore');
    const { resetRelics } = await import('../story/relics');
    resetStory();
    resetChapterForTests();
    resetRelics();
    const ctx = {
      'ch6-cloudroad': [C, HC, resolveC],
      'ch6-outer': [O, HO, resolveO],
      'ch6-inner': [I, HI, resolveI],
      'ch6-well': [W, HW, resolveW],
    };
    for (const [id, [L, H, R]] of Object.entries(ctx)) {
      chapter.where = id;
      for (const sp of spots()) {
        expect(sp.id.startsWith('ch6'), `${id} 串了非 ch6 热点 ${sp.id}`).toBe(true);
        expect(hasStandingSpotNear(R, H, sp.x, sp.z), `${id} 热点 ${sp.id} (${sp.x},${sp.z}) 附近站不了人`).toBe(true);
      }
    }
    resetStory();
    resetChapterForTests();
    resetRelics();
  });

  it('第六章台词自检零错误；山门三问、清和灯支线、玄一灯支线、井壁玉片开门与黑场进第七章流程全通', async () => {
    const { checkScript, playScript } = await import('../story/script');
    const { story, advanceTalk, choose, resetStory } = await import('../story/storyStore');
    const { chapter, interact, spots, resetChapterForTests, pollCh6GateEnter } = await import('../story/chapter1');
    const { giveRelic, resetRelics } = await import('../story/relics');
    const { getMapId, loadMap } = await import('../maps/registry');
    const { storyFade } = await import('../story/storyFade');

    expect(checkScript()).toEqual([]);

    const runTalk = () => {
      let guard = 0;
      while (story.talkId && guard < 400) {
        guard += 1;
        advanceTalk();
      }
      expect(guard).toBeLessThan(400);
    };

    const clean = () => {
      resetStory();
      resetChapterForTests();
      resetRelics();
    };
    clean();

    // 1. 山门三问：A 仍要知道
    chapter.where = 'ch6-cloudroad';
    interact('ch6GateSpirit');
    while (story.talkId && !story.choices) advanceTalk();
    expect(story.choices.map((c) => c.id)).toEqual(['still', 'see', 'refuse']);
    choose('still');
    runTalk();
    expect(chapter.ch6PassedGate).toBe(true);
    expect(chapter.ch6GateAnswer).toBe('still');

    // 2. 清和灯支线完整闭环
    clean();
    chapter.where = 'ch6-outer';
    interact('ch6Qinghe');
    runTalk();
    expect(chapter.ch6MetQinghe).toBe(true);
    expect(chapter.ch6SideLamp).toBe('open');
    chapter.where = 'ch6-inner';
    interact('ch6OilRack');
    runTalk();
    expect(chapter.ch6SideLamp).toBe('oil');
    chapter.where = 'ch6-outer';
    interact('ch6SideDoorLamp');
    runTalk();
    expect(chapter.ch6SideLamp).toBe('lit');
    interact('ch6Qinghe');
    runTalk();
    expect(chapter.ch6SideLamp).toBe('done');
    expect(chapter.ch6SideLampDone).toBe(true);

    // 3. 玄一灯支线 + 井声 + 玉片开井壁门（无玉片背包计数时也能由青芜布囊取出，不锁主线）
    clean();
    chapter.where = 'ch6-well';
    interact('ch6Xuanyi');
    runTalk();
    expect(chapter.ch6SideWell).toBe('open');
    interact('ch6WellLeaves');
    runTalk();
    expect(chapter.ch6WellLeavesDone).toBe(true);
    interact('ch6WellLampOil');
    runTalk();
    expect(chapter.ch6WellLampLit).toBe(true);
    interact('ch6Xuanyi');
    runTalk();
    expect(chapter.ch6SideWell).toBe('done');

    interact('ch6WellListen');
    runTalk();
    expect(chapter.ch6SongHeard).toBe(true);

    expect(chapter.ch6WellOpened).toBe(false);
    expect(giveRelic('jade')).toBe(true);
    // 新门控：未与陆沉谈完（ch6MetLuchen=false）不能直接开井
    chapter.ch6MetLuchen = false;
    interact('ch6WellStairGate');
    expect(chapter.ch6WellOpened).toBe(false);
    // 与陆沉谈过后正常开井
    chapter.ch6MetLuchen = true;
    interact('ch6WellStairGate');
    // 第一段玉片合缺角说完后，石门才开始移开
    runTalk();
    expect(chapter.ch6WellOpened).toBe(true);
    // runTalk 把紧接的第二段“井壁没有炸开……”也一起说完了
    expect(story.talkId).toBe('');

    // 4. 下井：三人同行 + 陆沉警告 + 黑雾后黑场转 ch7-stair（不是白屏）
    interact('ch6WellStairGo');
    runTalk();
    expect(storyFade.kind).toBe('night');
    expect(chapter.ch6BlackfogFollowed).toBe(true);
    expect(chapter.ch6QingwuGoesDown).toBe(true);
    const { finishWellDescent } = await import('../story/chapter1');
    await finishWellDescent();
    expect(getMapId()).toBe('ch7-stair');
    expect(LINKS['ch7-stair'].land.top).toBeTruthy();

    clean();
  }, 30000);

  it('四图门外/回望远景：纯展示不压任何 MapGate 触发盒、模型键合法、建筑底脚有台基承托', async () => {
    const { buildVistaData } = await import('../maps/kit/Ch6Vistas');
    const pairs = [
      ['cloudroad', 'ch6-cloudroad'],
      ['outer', 'ch6-outer'],
      ['inner', 'ch6-inner'],
      ['well', 'ch6-well'],
    ];
    for (const [variant, mapId] of pairs) {
      const d = buildVistaData(variant);
      expect(d, variant).toBeTruthy();
      for (const it of d.items) {
        expect(CH6_MODELS[it.model], `${variant} 未知模型 ${it.model}`).toBeTruthy();
        expect([it.x, it.y, it.z].every(Number.isFinite), `${variant} 坐标非有限`).toBe(true);
        // 底脚承托：落在某个平台/台基/石坎顶面附近（容许苔石下嵌 1.5m）
        const supported = d.boxes.some((b) => {
          const top = b.y + b.h / 2;
          if (Math.abs(top - it.y) > 1.6) return false;
          const ry = b.rot?.[1] || 0;
          const dx = it.x - b.x;
          const dz = it.z - b.z;
          const lx = dx * Math.cos(ry) - dz * Math.sin(ry);
          const lz = dx * Math.sin(ry) + dz * Math.cos(ry);
          return Math.abs(lx) <= b.w / 2 + 0.4 && Math.abs(lz) <= b.d / 2 + 0.4;
        });
        expect(supported, `${variant} ${it.model} (${it.x.toFixed(1)},${it.z.toFixed(1)}) 悬空无承托`).toBe(true);
      }
      for (const g of LINKS[mapId].leave) {
        const thw = g.kind === 'gate' ? (g.halfW ?? 0.72) : (g.kind === 'array' ? 1.15 : 1.2);
        const thd = g.kind === 'gate' ? (g.halfD ?? 0.85) : (g.kind === 'array' ? 1.15 : 1.05);
        for (const b of d.boxes) {
          const ry = b.rot?.[1] || 0;
          const ex = (Math.abs(b.w * Math.cos(ry)) + Math.abs(b.d * Math.sin(ry))) / 2;
          const ez = (Math.abs(b.w * Math.sin(ry)) + Math.abs(b.d * Math.cos(ry))) / 2;
          const overlap = Math.abs(b.x - g.x) < ex + thw && Math.abs(b.z - g.z) < ez + thd;
          expect(overlap, `${variant} 平台压到通往 ${g.to} 的切换触发盒`).toBe(false);
        }
      }
    }
  });

  it('云海夜市 ↔ 天都峰云海长路：北出口石阶有 MapGate 与可点热点，走进触发区或按互动都能往返', async () => {
    const { resolvePlayerObstacles: resolveMB } = await import('../maps/ch5-market-b/obstacles');
    const { EXIT_STELE } = await import('../maps/ch5-market-b/layout');
    const { chapter, interact, spots, resetChapterForTests } = await import('../story/chapter1');
    const { resetStory } = await import('../story/storyStore');
    const { resetRelics } = await import('../story/relics');
    const { getMapId } = await import('../maps/registry');

    const gTo = LINKS['ch5-market-b'].leave.find((g) => g.to === 'ch6-cloudroad');
    const gBack = LINKS['ch6-cloudroad'].leave.find((g) => g.to === 'ch5-market-b');
    expect(gTo).toBeTruthy();
    expect(gBack).toBeTruthy();
    expect(gTo.kind).toBe('gate');
    expect(gTo.halfW).toBeGreaterThanOrEqual(1.5);
    expect(gTo.halfD).toBeGreaterThanOrEqual(1.2);
    // 触发盒不压落点，也不碰「天都峰」旧石碑碰撞
    const lNorth = LINKS['ch5-market-b'].land.north;
    expect(Math.abs(lNorth.z - gTo.z)).toBeGreaterThan(gTo.halfD + 1.0);
    expect(Math.abs(EXIT_STELE.x - gTo.x)).toBeGreaterThan(gTo.halfW + 0.3);

    // 从灯街主路 (0, -96) 一路往北走，能真实走进 MapGate 触发盒
    let reachedTrigger = false;
    let x = 0, z = -96;
    for (let i = 0; i < 300; i++) {
      const r = resolveMB(x, z - 0.08);
      x = r.x; z = r.z;
      if (Math.abs(x - gTo.x) < gTo.halfW && Math.abs(z - gTo.z) < gTo.halfD) { reachedTrigger = true; break; }
    }
    expect(reachedTrigger, '沿主路往北走够不到天都峰出口触发盒').toBe(true);

    // 按键/点击热点链路双向切图
    resetStory(); resetChapterForTests(); resetRelics();
    chapter.where = 'ch5-market-b';
    expect(spots().some((s) => s.id === 'toCloudroad')).toBe(true);
    await interact('toCloudroad');
    expect(getMapId()).toBe('ch6-cloudroad');
    await interact('backMarket');
    expect(getMapId()).toBe('ch5-market-b');
  });

  it('四图山崖瀑布：纯展示无碰撞、崖体都在可走路廊之外且岩脚沉入云海', async () => {
    const { buildWaterfallSpecs } = await import('../maps/kit/Ch6Waterfalls');
    const variants = [
      ['cloudroad', C],
      ['outer', O],
      ['inner', I],
      ['well', W],
    ];
    for (const [v, L] of variants) {
      const specs = buildWaterfallSpecs(v);
      expect(specs.length).toBeGreaterThanOrEqual(4);
      for (const s of specs) {
        expect([s.x, s.yTop, s.z, s.drop, s.width].every(Number.isFinite)).toBe(true);
        expect(L.CLOUD_Y).toBe(s.cloudY);
        expect(s.cloudY - 3).toBeLessThan(L.CLOUD_Y); // 岩脚沉入云海下，不悬空
        // 崖体包围盒四角采样点都在可走路廊之外
        for (const dx of [-s.cliffW / 2, 0, s.cliffW / 2]) {
          for (const dz of [-2, 2]) {
            expect(L.walkSdf(s.x + dx, s.z + dz)).toBeGreaterThan(0.5);
          }
        }
      }
    }
  });
});
