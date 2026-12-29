import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { VENDOR, vendorRelativeModels } from '../maps/kit/MarketKit';
import { publicUrl } from '../../../lib/publicUrl';
import { LINKS } from '../maps/links';
import { gateInside } from '../maps/MapGate';
import { routeFrameAt } from '../maps/kit/ch5Network';
import { CH5_STORY_SPOTS, moonGateBoxes } from '../maps/ch5UpgradeData';
import { getCh5NpcStands, CH5_PORTRAIT_ASSETS } from '../maps/ch5NpcData';
import {
  cellRectFor,
} from '../maps/kit/TextAtlasBatch';
import {
  buildCourtyardStones, buildSuiDressing, buildNamelessDressing, buildDreamLampDressing,
  buildFoodDressing, buildPaperDressing, buildPalaceLanternPosts,
  buildWanTagDetail, buildSouthPassClosure,
} from '../maps/kit/ch5StoryDressing';

import * as A from '../maps/ch5-market-a/layout';
import * as HA from '../maps/ch5-market-a/heightfield';
import { resolvePlayerObstacles as rA } from '../maps/ch5-market-a/obstacles';
import * as B from '../maps/ch5-market-b/layout';
import * as HB from '../maps/ch5-market-b/heightfield';
import { resolvePlayerObstacles as rB } from '../maps/ch5-market-b/obstacles';
import * as N from '../maps/ch5-nightroad/layout';
import * as HN from '../maps/ch5-nightroad/heightfield';
import { resolvePlayerObstacles as rN } from '../maps/ch5-nightroad/obstacles';

const MAPS = [
  { id: 'ch5-nightroad', L: N, H: HN, resolve: rN },
  { id: 'ch5-market-a', L: A, H: HA, resolve: rA },
  { id: 'ch5-market-b', L: B, H: HB, resolve: rB },
];

const NEW_MODELS = [
  ['paperUmbrella', 'paper-umbrella.glb', [1.0, 0.87, 1.0]],
  ['soupCauldron', 'soup-cauldron.glb', [1.33, 1.672, 1.292]],
  ['hempSack', 'hemp-sack.glb', [0.704, 0.911, 0.516]],
  ['marketCrate', 'market-crate.glb', [0.9, 0.605, 0.66]],
  ['standingBrazier', 'standing-brazier.glb', [0.673, 1.59, 0.672]],
  ['stoneMoonGate', 'stone-moon-gate.glb', [3.0, 3.115, 0.5]],
  ['paperScroll', 'paper-scroll.glb', [0.567, 0.115, 0.712]],
  ['scrollRack', 'scroll-rack.glb', [1.5, 1.8, 0.5]],
];

function parseGlb(filePath) {
  const buf = readFileSync(filePath);
  expect(buf.length).toBeGreaterThan(20);
  expect(buf.toString('ascii', 0, 4)).toBe('glTF');
  expect(buf.readUInt32LE(4)).toBe(2);
  expect(buf.readUInt32LE(8)).toBe(buf.length);
  const jlen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jlen));
  return json;
}

function assertCleanGeometry(geo, label) {
  expect(geo, `${label} 没有返回 BufferGeometry`).toBeTruthy();
  const pos = geo.getAttribute('position');
  expect(pos && pos.count > 0, `${label} 顶点为空`).toBe(true);
  for (let i = 0; i < pos.array.length; i++) {
    if (!Number.isFinite(pos.array[i])) {
      throw new Error(`${label} 顶点含 NaN/Infinity（下标 ${i}）`);
    }
  }
  expect(geo.getAttribute('color'), `${label} 缺顶点色`).toBeTruthy();
  geo.dispose();
}

describe('第五章建模升级 · 素材在册、合批、碰撞 1:1 与剧情锚点', () => {
  it('8 个新增 GLB 已登记进 VENDOR、文件有效且带顶点色、CREDITS 与三维尺寸表齐全', () => {
    const credits = readFileSync('public/models/ch5/CREDITS.md', 'utf8');
    expect(credits).toContain('CC BY 4.0');
    expect(credits).toContain('polyfork-catalog');
    for (const [key, fname, dims] of NEW_MODELS) {
      expect(VENDOR[key], `VENDOR 缺 ${key}`).toBeTruthy();
      const fp = `public/models/ch5/${fname}`;
      expect(existsSync(fp), `缺文件 ${fp}`).toBe(true);
      expect(credits).toContain(`\`${fname}\``);
      const j = parseGlb(fp);
      let hasColor = false;
      for (const m of j.meshes || []) {
        for (const p of m.primitives || []) if (p.attributes && p.attributes.COLOR_0 !== undefined) hasColor = true;
      }
      expect(hasColor, `${fname} 缺 COLOR_0 顶点色`).toBe(true);
      for (const d of dims) expect(d).toBeGreaterThan(0.1);
    }
  });

  it('所有新落地道具都不与旧摊位/建筑/旧道具/落点重叠，也不互相重叠', () => {
    const newIds = new Set(NEW_MODELS.map((n) => n[0]));
    function obbLocal(px, pz, b) {
      const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
      const dx = px - b.x, dz = pz - b.z;
      return { x: c * dx + s * dz, z: -s * dx + c * dz };
    }
    function circleVsObbGap(cx, cz, cr, b) {
      const l = obbLocal(cx, cz, b);
      const ox = Math.max(0, Math.abs(l.x) - b.hw);
      const oz = Math.max(0, Math.abs(l.z) - b.hd);
      return Math.hypot(ox, oz) - cr;
    }
    const radii = {
      paperUmbrella: 0.3, soupCauldron: 0.62, hempSack: 0.3, marketCrate: 0.4,
      standingBrazier: 0.28, stoneMoonGate: 1.5, paperScroll: 0.1, scrollRack: 0.65,
    };
    for (const { id, L } of MAPS) {
      const fixed = [
        ...L.BUILDINGS.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw, hw: b.hw, hd: b.hd, tag: '楼' })),
        ...(L.STALL_PLANS || []).map((p) => { const s = L.stallPlace(p); return { x: s.x, z: s.z, yaw: s.yaw, hw: 1.6, hd: 1.0, tag: '摊' }; }),
      ];
      const oldProps = L.PROPS.filter((p) => !newIds.has(p.id) && p.block);
      const newProps = L.PROPS.filter((p) => newIds.has(p.id));
      for (let i = 0; i < newProps.length; i++) {
        const p = newProps[i];
        const r = radii[p.id] || p.block || 0.3;
        for (const b of fixed) {
          const gap = circleVsObbGap(p.x, p.z, r, b);
          expect(gap, `${id} 新道具 ${p.id}(${p.x},${p.z}) 穿进${b.tag}(${b.x.toFixed(1)},${b.z.toFixed(1)}) gap=${gap.toFixed(2)}`).toBeGreaterThan(-0.05);
        }
        for (const op of oldProps) {
          const d = Math.hypot(p.x - op.x, p.z - op.z);
          expect(d, `${id} 新道具 ${p.id} 与旧道具 ${op.id} 重叠`).toBeGreaterThan(r * 0.8 + op.block * 0.8);
        }
        for (let j = i + 1; j < newProps.length; j++) {
          const q = newProps[j];
          const rq = radii[q.id] || q.block || 0.3;
          const d = Math.hypot(p.x - q.x, p.z - q.z);
          expect(d, `${id} 两个新道具 ${p.id} 与 ${q.id} 重叠`).toBeGreaterThan((r + rq) * 0.72);
        }
      }
    }
  });

  it('无名巷月洞门：门洞 5 条车道能走进去，两侧石柱确实撞得住（不穿柱）', () => {
    const gates = A.MOON_GATES;
    expect(gates.length).toBe(1);
    const g = gates[0];
    const c = Math.cos(g.yaw), s = Math.sin(g.yaw);
    // 局部坐标：lx 沿横向，lz 沿穿行方向；还原世界点 = (gx + c*lx + s*lz, gz - s*lx + c*lz)
    const toWorld = (lx, lz) => ({ x: g.x + c * lx + s * lz, z: g.z - s * lx + c * lz });

    for (const lx of [-0.8, -0.4, 0, 0.4, 0.8]) {
      let x = toWorld(lx, -4).x, z = toWorld(lx, -4).z;
      let passed = false;
      for (let step = 0; step < 240; step++) {
        const nx = x + s * 0.06, nz = z + c * 0.06;
        const r = rA(nx, nz);
        x = r.x; z = r.z;
        // 计算当前 lz
        const curLx = c * (x - g.x) - s * (z - g.z);
        const curLz = s * (x - g.x) + c * (z - g.z);
        if (curLz > 2.6 && Math.abs(curLx - lx) < 0.5) { passed = true; break; }
      }
      expect(passed, `月洞门车道 lx=${lx} 走不过去`).toBe(true);
    }

    // 柱体实心：往左柱中心推人被推出（视觉与碰撞一致）
    const insidePillar = toWorld(-1.25 * g.scale, 0);
    const res = rA(insidePillar.x, insidePillar.z);
    expect(res.hit, '走进月门石柱竟然没被推出来').toBe(true);
    expect(moonGateBoxes(gates).length).toBe(2);
  });

  it('全部剧情站位锚点可站人：在可走面、不被碰撞推开、不压 leave 触发盒、不压落点', () => {
    for (const { id, H, resolve } of MAPS) {
      const spots = Object.values(CH5_STORY_SPOTS[id] || {});
      expect(spots.length, `${id} 缺剧情锚点`).toBeGreaterThanOrEqual(5);
      const links = LINKS[id];
      for (const sp of spots) {
        expect(H.edgeOver(sp.x, sp.z), `${id}.${sp.id} edgeOver`).toBeLessThan(-0.45);
        expect(Math.abs(H.terrainHeight(sp.x, sp.z) - (id === 'ch5-nightroad' ? H.BASE : H.BASE))).toBeLessThan(0.2);
        const r = resolve(sp.x, sp.z);
        expect(Math.hypot(r.x - sp.x, r.z - sp.z), `${id}.${sp.id} 站位被碰撞推走`).toBeLessThan(0.02);
        for (const g of links.leave || []) {
          expect(gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, sp.x, sp.z), `${id}.${sp.id} 压到 leave 触发盒`).toBe(false);
        }
        for (const land of Object.values(links.land || {})) {
          expect(Math.hypot(sp.x - land.x, sp.z - land.z), `${id}.${sp.id} 离落点太近`).toBeGreaterThan(1.5);
        }
        expect(sp.reach).toBeGreaterThanOrEqual(2.0);
      }
    }
  });

  it('纯几何合批构件全部输出有限坐标、无 NaN（含土院石板、岁牌、木牌堆、旧梦灯、食街纸街、天都峰）', () => {
    const stonesA = buildCourtyardStones({ pads: A.PADS, routes: A.ROUTES, edgeOver: HA.edgeOver, yAt: HA.terrainHeight, base: A.BASE, seed: 37 });
    assertCleanGeometry(stonesA, '岁街石板铺装');
    const stonesN = buildCourtyardStones({ pads: N.PADS, routes: N.ROUTES, edgeOver: HN.edgeOver, yAt: HN.terrainHeight, base: N.BASE, seed: 29 });
    assertCleanGeometry(stonesN, '夜路石板铺装');

    const suiPlaces = A.STALL_PLANS.filter((p) => p.kind === 'sui').map((p) => ({ ...A.stallPlace(p), scale: 1 }));
    const sui = buildSuiDressing(suiPlaces, A.BASE, 11);
    assertCleanGeometry(sui.geometry, '岁摊木牌');
    expect(sui.signs.length).toBeGreaterThan(suiPlaces.length * 5);
    assertCleanGeometry(sui.veilGeometry, '岁摊半边影');

    const wan = buildWanTagDetail({ ...A.stallPlace(A.STALL_PLANS[18]), scale: 1 }, A.BASE);
    assertCleanGeometry(wan.geometry, '晚字木牌');
    assertCleanGeometry(wan.veilGeometry, '晚字木牌薄雾');

    const nameless = buildNamelessDressing({
      base: A.BASE,
      tagPiles: [{ x: 8.5, z: -43.5, yaw: 0.5 }, { x: 21, z: -17, yaw: -0.8 }],
      jarLid: { x: -2.2, z: -4.2, y: A.BASE, yaw: 0.6 },
      emptyStall: { ...A.stallPlace(A.STALL_PLANS.find((p) => p.x === 9.8)), scale: 1 },
      scatterPoints: [{ x: 8, z: -10, y: A.BASE }],
    });
    assertCleanGeometry(nameless.geometry, '无名巷合批');
    expect(nameless.signs.some((s) => s.text === '七')).toBe(true);

    const dream = buildDreamLampDressing(B.VIEW_STALL, B.BASE);
    assertCleanGeometry(dream.solid, '旧梦灯 solid');
    assertCleanGeometry(dream.lit, '旧梦灯 lit 灯罩');
    expect(dream.signs.length).toBeGreaterThan(0);

    const food = buildFoodDressing({
      soupStalls: B.STALL_PLANS.filter((p) => p.kind === 'soup').slice(0, 4).map((p) => B.stallPlace(p)),
      greedTables: [{ x: 17.5, z: -30.5, yaw: 0.45 }],
      steamCauldrons: [{ x: 12, z: -24, scale: 0.9 }],
      base: B.BASE,
    });
    assertCleanGeometry(food.solid, '食街 solid');
    assertCleanGeometry(food.lit, '食街炭火 lit');

    const paper = buildPaperDressing([{ ...B.stallPlace(B.STALL_PLANS[10]), scale: 1 }], { ...B.stallPlace(B.STALL_PLANS.find((p) => p.z === 28)), scale: 1 }, B.BASE);
    assertCleanGeometry(paper.solid, '纸街 solid');
    expect(paper.scrollItems.length).toBeGreaterThan(0);
    expect(paper.paintingQuads.length).toBe(3);

    const posts = buildPalaceLanternPosts([{ x: -6.6, z: 97.5, yaw: 0 }], B.BASE);
    assertCleanGeometry(posts.solid, '宫灯柱 solid');
    assertCleanGeometry(posts.lit, '宫灯柱 lit');

    const south = buildSouthPassClosure(N.BASE, N.EXTRA_CIRCLES, HN.terrainHeight);
    assertCleanGeometry(south.geometry, '南端塌石收口');
    assertCleanGeometry(south.lit, '南端灯芯');

    const dressingSrc = readFileSync('src/scenes/game/maps/kit/Ch5Dressing.jsx', 'utf8');
    expect(dressingSrc).toContain('RIDGE_URL.peak');
    expect(dressingSrc).toContain('TianduPeakVista');
  });

  it('摊位与模型走合批渲染，三图代码零 <audio>，天都峰不被 150m 近雾吞掉，夜路南端 t=0 不撞塌石', () => {
    for (const mp of ['ch5-nightroad', 'ch5-market-a', 'ch5-market-b']) {
      const sceneSrc = readFileSync(`src/scenes/game/maps/${mp}/Scene.jsx`, 'utf8');
      expect(sceneSrc).toContain('VendorBatch');
      expect(sceneSrc).not.toContain('<audio');
      expect(sceneSrc).not.toContain('new Audio');
      expect(sceneSrc).toContain('Dressing');
    }
    for (const file of ['kit/ch5StoryDressing.js', 'kit/Ch5Dressing.jsx', 'kit/TextAtlasBatch.jsx']) {
      const src = readFileSync(`src/scenes/game/maps/${file}`, 'utf8');
      expect(src).not.toContain('<audio');
      expect(src).not.toContain('new Audio(');
    }
    const dressingSrc = readFileSync('src/scenes/game/maps/kit/Ch5Dressing.jsx', 'utf8');
    expect(dressingSrc).toContain('fog={false}');

    // 夜路南端 t=0 路线点不被南端塌石封住
    const f0 = routeFrameAt(N.ROUTES.south, 0);
    const r = rN(f0.x, f0.z);
    expect(r.hit, '南端路线 t=0 被新塌石碰撞挡住').toBe(false);
    expect(Math.hypot(r.x - f0.x, r.z - f0.z)).toBeLessThan(0.01);

    // cellRectFor 保证汉字宽高比不被拉伸
    const rc = cellRectFor({ w: 2, h: 1 });
    expect(rc.dw / rc.dh).toBeCloseTo(2, 5);
    expect(rc.dw).toBeLessThanOrEqual(250);
  });

  it('NPC 立牌文件齐全、剧情立牌与锚点同位、街面背景立牌不嵌进墙或摊位', () => {
    for (const [key, a] of Object.entries(CH5_PORTRAIT_ASSETS)) {
      const standRel = a.stand.split('/portraits/')[1];
      expect(standRel, `${key} 立牌路径异常`).toBeTruthy();
      expect(existsSync(`public/portraits/${standRel}`), `缺立牌 ${standRel}`).toBe(true);
      const portRel = a.portrait.split('/portraits/')[1];
      expect(existsSync(`public/portraits/${portRel}`), `缺头像 ${portRel}`).toBe(true);
      if (a.calmStand) {
        expect(existsSync(`public/portraits/${a.calmStand.split('/portraits/')[1]}`)).toBe(true);
      }
    }
    for (const { id, L, H, resolve } of MAPS) {
      const stands = getCh5NpcStands(id, L);
      expect(stands.length).toBeGreaterThanOrEqual(5);
      for (const st of stands) {
        expect(Number.isFinite(H.terrainHeight(st.x, st.z))).toBe(true);
        if (!st.behindCounter) {
          const r = resolve(st.x, st.z);
          expect(Math.hypot(r.x - st.x, r.z - st.z), `${id} 立牌 ${st.name}(${st.x},${st.z}) 被建筑/碰撞推出`).toBeLessThan(0.05);
          expect(H.edgeOver(st.x, st.z), `${id} 立牌 ${st.name} 不在地面栈上 edgeOver`).toBeLessThan(0.05);
        }
      }
      // 剧情立牌与 STORY_SPOTS.npcAnchor 对齐（若有 anchor）
      for (const sp of Object.values(CH5_STORY_SPOTS[id] || {})) {
        if (!sp.npcAnchor) continue;
        const near = stands.filter((s) => s.spotId === sp.id);
        expect(near.length, `${id} ${sp.id} 应有对应剧情立牌`).toBeGreaterThanOrEqual(1);
        expect(Math.hypot(near[0].x - sp.npcAnchor.x, near[0].z - sp.npcAnchor.z), `${id} ${sp.id} 立牌与 npcAnchor 偏离`).toBeLessThan(0.5);
      }
    }
  });

  it('VendorBatch 传给 InstancedPack 的模型路径经 publicUrl 还原后与 VENDOR 完全一致（防双前缀 404），三图均挂 NPC 立牌且不走 Suspense', () => {
    const rel = vendorRelativeModels();
    for (const key of Object.keys(VENDOR)) {
      expect(rel[key], `vendorRelativeModels 缺 ${key}`).toBeTruthy();
      expect(publicUrl(rel[key]), `VendorBatch 路径二次拼接后与 VENDOR 不符：${key}`).toBe(VENDOR[key]);
    }
    const dressingSrc = readFileSync('src/scenes/game/maps/kit/Ch5Dressing.jsx', 'utf8');
    const count = (dressingSrc.match(/<Ch5NpcStands\b/g) || []).length;
    expect(count, '三张图 Dressing 必须各挂一个 Ch5NpcStands').toBe(3);
    const standCompSrc = readFileSync('src/scenes/game/maps/kit/Ch5NpcStands.jsx', 'utf8');
    expect(standCompSrc).not.toContain('useTexture(');
    expect(standCompSrc).toContain('TextureLoader');
  });
});
