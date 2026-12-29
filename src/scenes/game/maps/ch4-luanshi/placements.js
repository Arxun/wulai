import { CH4_MODEL_SIZE, CH4_TINT } from '../kit/ch4Models';
import { carvedRockBox, yawAlong } from '../kit/ch4StoneCraft';
import { mulberry32 } from '../../../../lib/math/random';
import { LINKS } from '../links';
import { LOOK, WIND1, CARVE, SIGN } from './layout';
import {
  groundHeight, pathX, walkLandSdf, pavingSdf, PLAZAS, CLOUD_Y, MAIN_ROUTE, EAST_LOOP, MID_LOOP, L_BRIDGE, ROUTES, lBridgeDeckY,
} from './heightfield';
import { routeSdf } from '../kit/ch5Network';

/**
 * 乱石坡纯数据摆放（Node 安全，obstacles 与 Scene/Scatter 共用同一份数据，碰撞与模型实测尺寸严格同源）。
 * 核心叙事 POI 锚点与所有落点/立牌点本身留站立空地，大件碑石/小龛偏移到旁侧。
 */

const LINK = LINKS['ch4-luanshi'];
const LANDS = Object.values(LINK.land);
const GATES = LINK.leave;

const PAVILION_PILLARS = [
  [1.562, -0.073], [0.833, 1.279], [-0.828, 1.281], [-1.554, -0.073], [-0.774, -1.446], [0.777, -1.445],
];

function yawToRoute(route, x, z) {
  let best = Infinity, bx = x, bz = z;
  for (const p of route.points) {
    const d = Math.hypot(p[0] - x, p[1] - z);
    if (d < best) { best = d; bx = p[0]; bz = p[1]; }
  }
  return Math.atan2(bx - x, bz - z);
}

const PROTECTED = [];
for (const p of [LOOK, WIND1, CARVE, SIGN]) PROTECTED.push({ x: p.x, z: p.z, clear: 0.75 });
for (const l of LANDS) PROTECTED.push({ x: l.x, z: l.z, clear: 0.85 });
for (const g of GATES) PROTECTED.push({ x: g.x, z: g.z, clear: 2.25 });
// storyPointCast 与对话舞台可能槽位
for (const [x, z] of [
  [1.3, 106.4], [-1.3, 106.4], [-4.05, 85.6], [-6.75, 86.4], [-3.25, -36.4], [-5.95, -35.6],
  [-3.5, 70], // 旧档迁移硬编码点
]) PROTECTED.push({ x, z, clear: 0.8 });


function circleClearProtected(cx, cz, r) {
  if (Math.abs(cz) < 114 && Math.abs(cx - pathX(cz)) < 1.0 + r) return false;
  for (const p of PROTECTED) {
    if (Math.hypot(cx - p.x, cz - p.z) < p.clear + r) return false;
  }
  return true;
}

function boxClearProtected(b, margin = 0) {
  for (const dz of [-2.5, 0, 2.5]) {
    const pz = b.z + dz;
    if (Math.abs(pz) < 114) {
      const px = pathX(pz);
      const qx = Math.max(Math.abs(px - b.x) - b.hw, 0), qz = Math.max(Math.abs(pz - b.z) - b.hd, 0);
      if (Math.hypot(qx, qz) < 0.95 + margin) return false;
    }
  }
  const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
  for (const p of PROTECTED) {
    const dx = p.x - b.x, dz = p.z - b.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const qx = Math.max(Math.abs(lx) - b.hw, 0), qz = Math.max(Math.abs(lz) - b.hd, 0);
    if (Math.hypot(qx, qz) < p.clear + margin) return false;
  }
  return true;
}

function circleOnChasm(cx, cz, r) {
  if (L_BRIDGE.on(cx, cz)) return true;
  for (let a = 0; a < 10; a++) {
    const t = (a / 10) * Math.PI * 2;
    if (L_BRIDGE.on(cx + Math.cos(t) * r, cz + Math.sin(t) * r)) return true;
  }
  return false;
}

const ROUTE_BOUNDS = ROUTES.map((r) => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, hw = 0;
  for (const p of r.points) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); hw = Math.max(hw, p[2]); }
  return { r, x0: x0 - hw - 8, x1: x1 + hw + 8, z0: z0 - hw - 8, z1: z1 + hw + 8, hw };
});
function routeNear(rb, x, z, margin) {
  return x >= rb.x0 - margin && x <= rb.x1 + margin && z >= rb.z0 - margin && z <= rb.z1 + margin;
}
function intrudesRouteCore(x, z, r) {
  if (routeNear(ROUTE_BOUNDS[0], x, z, r)) {
    if (routeSdf(MAIN_ROUTE, x, z) < -1.55) return true;
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (routeSdf(MAIN_ROUTE, x + dx, z + dz) < -1.5) return true;
  }
  if (routeNear(ROUTE_BOUNDS[1], x, z, r)) {
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (routeSdf(EAST_LOOP, x + dx, z + dz) < -0.95) return true;
  }
  if (routeNear(ROUTE_BOUNDS[2], x, z, r)) {
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (routeSdf(MID_LOOP, x + dx, z + dz) < -0.95) return true;
  }
  return false;
}

function build() {
  const instances = [];
  const specs = [];
  const boxes = [];
  const circles = [];
  const pennants = [];
  const textItems = [];
  const grass = [];
  const placedCircles = [];

  function overlapsPlaced(x, z, r) {
    for (const pc of placedCircles) {
      if (Math.hypot(x - pc.x, z - pc.z) < (r + pc.r) * 0.62) return true;
    }
    return false;
  }

  function addModel(model, x, z, {
    scale = 1, yaw = 0, tint = CH4_TINT.plain, rFactor = 0.36, circleMode = true, sink = 0.08, tag = 'prop', y,
    noShadow = false, fixedRadius = null,
  } = {}) {
    const sz = CH4_MODEL_SIZE[model] || [1, 1, 1];
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    if (circleMode) {
      const rad = fixedRadius != null ? fixedRadius : Math.max(sz[0] * s[0], sz[2] * s[2]) * rFactor;
      if (!circleClearProtected(x, z, rad)) return false
      if (circleOnChasm(x, z, rad)) return false;
      if (intrudesRouteCore(x, z, rad)) return false
      if (overlapsPlaced(x, z, rad)) return false
      if (groundHeight(x, z) < CLOUD_Y - 1.2) return false
      const baseY = y != null ? y : groundHeight(x, z) - sink;
      instances.push({ model, x, z, y: baseY, yaw, scale, tint, noShadow });
      placedCircles.push({ x, z, r: rad });
      circles.push({ x, z, r: rad, tag });
      return true;
    }
    // 按矩形 OBB 碰撞（宽 sz[0]*s[0]，深 sz[2]*s[2]）
    const bOBB = { x, z, yaw, hw: sz[0] * s[0] * 0.5, hd: sz[2] * s[2] * 0.5, h: sz[1] * s[1], tag };
    if (!boxClearProtected(bOBB, 0.05)) return false;
    if (circleOnChasm(x, z, Math.max(bOBB.hw, bOBB.hd))) return false;
    if (intrudesRouteCore(x, z, Math.max(bOBB.hw, bOBB.hd) * 0.8)) return false;
    if (overlapsPlaced(x, z, Math.max(bOBB.hw, bOBB.hd))) return false;
    const baseY = y != null ? y : groundHeight(x, z) - sink;
    instances.push({ model, x, z, y: baseY, yaw, scale, tint, noShadow });
    placedCircles.push({ x, z, r: Math.hypot(bOBB.hw, bOBB.hd) });
    boxes.push(bOBB);
    return true;
  }

  function addCluster(x, z, footprintR, seed, opts = {}) {
    const colR = footprintR * 0.8;
    if (!circleClearProtected(x, z, colR)) return false;
    if (circleOnChasm(x, z, colR)) return false;
    if (intrudesRouteCore(x, z, colR * 0.7)) return false;
    // 切岩簇允许与邻近石簇交叠成自然乱石滩，只避免与已有大石头圆心几乎重合
    for (const pc of placedCircles) { if (Math.hypot(x - pc.x, z - pc.z) < (colR + pc.r) * 0.32) return false; }
    if (groundHeight(x, z) < CLOUD_Y - 1.2) return false;
    const gy = groundHeight(x, z);
    specs.push({
      type: 'cutRock', x, z, y: gy, footprintR, seed,
      baseColor: opts.baseColor || '#747d84',
      freshColor: opts.freshColor || '#d3dce2',
      mossColor: opts.mossColor || '#65725b',
      mossAmount: opts.mossAmount ?? 0.2,
      count: opts.count || 3,
    });
    placedCircles.push({ x, z, r: colR });
    circles.push({ x, z, r: colR, tag: 'rockCluster' });
    return true;
  }

  // 1. 多路石板铺装（主脊 + 东环大环线 + 北段内环）
  specs.push({
    type: 'mountainPaving',
    routes: [MAIN_ROUTE, EAST_LOOP, MID_LOOP],
    pads: [],
    walkSdf: pavingSdf,
    seed: 410,
    step: 0.92,
    palette: ['#7a8389', '#868e94', '#707980', '#8c949a'],
  });

  // 2. 南口风削斜石夹道（huangshan 门 (0,114)）与北口半塌石关口（ch4-tingfeng 门 (0.2,-114)）
  {
    const gS = GATES.find((g) => g.to === 'huangshan');
    const gapHalf = 4.2, offZ = 0;
    specs.push({ type: 'ruinGate', x: gS.x, z: gS.z, yaw: 0, gapHalf, gateGapOffsetZ: offZ, style: 'poised', seed: 31, color: '#7b8389', capColor: '#adb5bb' });
    for (const side of [-1, 1]) {
      const px = gS.x + side * gapHalf, pz = gS.z + offZ;
      boxes.push({ x: px, z: pz, yaw: 0, hw: 0.66, hd: 0.64, h: 3.9, tag: 'gatePier' });
      boxes.push({ x: px + side * 0.85, z: pz + 0.4, yaw: 0, hw: 0.8, hd: 0.8, h: 0.9, tag: 'rubble' });
    }
  }
  {
    const gN = GATES.find((g) => g.to === 'ch4-tingfeng');
    const gapHalf = 4.2, offZ = 0; // 放在门牌外侧（z 更北 -115.4），不碰 land.north(-108) 与路径
    specs.push({ type: 'ruinGate', x: gN.x, z: gN.z, yaw: 0, gapHalf, gateGapOffsetZ: offZ, style: 'ruin', seed: 43, color: '#626a70', capColor: '#939ca2' });
    for (const side of [-1, 1]) {
      const px = gN.x + side * gapHalf, pz = gN.z + offZ;
      boxes.push({ x: px, z: pz, yaw: 0, hw: 0.66, hd: 0.64, h: 3.4, tag: 'gatePier' });
      boxes.push({ x: px + side * 0.85, z: pz + 0.4, yaw: 0, hw: 0.78, hd: 0.78, h: 0.9, tag: 'rubble' });
    }
    boxes.push({ x: gN.x - (gapHalf + 2.15), z: gN.z + offZ + 1.35, yaw: 0, hw: 0.62, hd: 0.62, h: 1.1, tag: 'gateRubbleBlock' });
  }

  // 3. 深涧干谷石桥：石板平梁桥（板顶 = lBridgeDeckY），两侧矮砌石桥栏视觉；桥边缘碰撞由 edgeOver 精确把守
  {
    specs.push({ type: 'stoneDeckBridge', bridgeKey: 'lBridge' });
    const [ax, az] = L_BRIDGE.ends[0], [bx, bz] = L_BRIDGE.ends[1];
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    const nx = -uz, nz = ux;
    for (const side of [-1, 1]) {
      const off = side * (L_BRIDGE.width * 0.5 - 0.04);
      for (let i = 0; i < 4; i++) {
        const x0 = ax + ux * (i * L / 4) + nx * off, z0 = az + uz * (i * L / 4) + nz * off;
        const x1 = ax + ux * ((i + 1) * L / 4) + nx * off, z1 = az + uz * ((i + 1) * L / 4) + nz * off;
        specs.push({ type: 'parapetOnBridge', ax: x0, az: z0, bx: x1, bz: z1, bridgeKey: 'lBridge', height: 0.66, thickness: 0.26, color: '#788187', capColor: '#a6aeb4', seed: 60 + i * 3 + (side > 0 ? 1 : 0) });
      }
      const rc = L_BRIDGE.width * 0.5 - 0.04;
      boxes.push({ x: L_BRIDGE.x + nx * side * rc, z: L_BRIDGE.z + nz * side * rc, yaw: L_BRIDGE.yaw, hw: 0.13, hd: L_BRIDGE.length * 0.5, h: 0.8, tag: 'bridgeRail' });
    }
  }

  // 4. 回望石 LOOK(-5.4, 86)：青石板坪 + 旁侧风磨青石与矮栏（避开青芜立绘 (-6.75, 86.4) 与晚宁 (-4.05, 85.6)）
  {
    specs.push({
      type: 'roundPaving', cx: LOOK.x, cz: LOOK.z, r: 3.4, step: 0.72, lift: 0.01, seed: 11,
      palette: ['#8c959b', '#828c92', '#97a0a6'],
    });
    // 磨面青石台放在 LOOK 西南外侧 (-8.4, 88.2)，远离青芜 1.9m 以外
    const sx = -8.35, sz = 88.15, syaw = -0.85;
    specs.push({ type: 'stele', x: sx, z: sz, yaw: syaw, scale: 0.85, width: 1.25, height: 0.95, depth: 0.5, broken: false, stone: '#87959b', lines: [], lean: 0.03 });
    boxes.push({ x: sx, z: sz, yaw: syaw, hw: 1.25 * 0.62 * 0.85, hd: 0.5 * 0.85 * 0.85, h: 1.4, tag: 'stele' });
    addModel('c4CairnRound', -6.8, 90.0, { scale: 0.75, tint: CH4_TINT.plain, rFactor: 0.44 });
    addModel('c4StoneLantern', -2.3, 90.0, { scale: 1.05, yaw: 0.3, rFactor: 0.46 });
  }

  // 5. 高石风口 WIND1(-4.4, 58)：石坪 + 风铃木架 + 素麻风幡（风铃架挂点与风幡挂点不重合防穿杆）
  {
    specs.push({
      type: 'roundPaving', cx: WIND1.x, cz: WIND1.z, r: 3.2, step: 0.74, lift: 0.012, seed: 22,
      palette: ['#8f989e', '#858e94', '#98a1a7'],
    });
    const cx = WIND1.x - 2.5, cz = WIND1.z - 1.1;
    specs.push({ type: 'windChime', x: cx, z: cz, y: groundHeight(cx, cz), yaw: 0.2, scale: 1.1 });
    circles.push({ x: cx, z: cz, r: 0.18, tag: 'chimePost' });
    // 挂在风铃架横杆端头下方的布幡（不碰立杆中心）
    const c = Math.cos(0.2), s = Math.sin(0.2);
    pennants.push({ x: cx + c * 0.46, y: groundHeight(cx, cz) + 2.48, z: cz - s * 0.46, yaw: 0.16, w: 0.38, h: 1.25, color: '#cfc3aa' });
    addModel('c4CairnRound', WIND1.x - 2.1, WIND1.z + 2.5, { scale: 0.8, rFactor: 0.44 });
  }

  // 6. 崖边石刻 CARVE(5.2, 12, yaw -1.1)：凿平巨岩「向山开口者 / 先问己心」正面朝西偏路
  {
    const rx = CARVE.x + 1.95, rz = CARVE.z + 0.55, ryaw = -Math.PI / 2 - 0.12;
    const width = 2.9, height = 2.5, depth = 1.1;
    specs.push({
      type: 'carveRock', x: rx, z: rz, y: groundHeight(rx, rz) - 0.05, yaw: ryaw, width, height, depth,
      lines: ['向山开口者', '先问己心'], subLine: null, stone: '#70797f', fresh: '#9ea7ad', seed: 77,
    });
    const cb = carvedRockBox({ x: rx, z: rz, yaw: ryaw, width, depth, height });
    if (boxClearProtected(cb)) boxes.push(cb);
    addModel('c4CairnSlate', CARVE.x + 1.5, CARVE.z - 2.9, { scale: 0.62, rFactor: 0.42 });
  }

  // 7. 旧行路标 SIGN(-4.6, -36)：半埋斜插石柱「下山」+ 倒伏旧木牌（避开立绘 (-3.25,-36.4) 与 (-5.95,-35.6)）
  {
    const px = -6.75, pz = -38.0, yaw = 0.58;
    specs.push({ type: 'pier', x: px, z: pz, y: groundHeight(px, pz), yaw, w: 0.7, h: 1.95, d: 0.54, leanX: 0.18, color: '#6d757b', capColor: '#8f979d', seed: 14 });
    const s = Math.sin(yaw), c = Math.cos(yaw);
    textItems.push({
      text: '下山', w: 0.58, h: 0.82,
      x: px + s * 0.34, y: groundHeight(px, pz) + 1.12, z: pz + c * 0.34, yaw,
      bg: '#6d757b', fg: '#222426', edge: '#8f979d', vertical: true, fontSize: 58,
    });
    boxes.push({ x: px, z: pz, yaw, hw: 0.35, hd: 0.28, h: 2.0, tag: 'signPillar' });
  }

  // 8. 山神小石龛（东环内白棱院坪，门朝最近路线）+ 六角亭（东环外台地，6 根实测亭柱 OBB，开间可穿行）
  {
    const sx = pathX(56) + 4.3, sz = 54.2;
    const yaw = yawToRoute(MAIN_ROUTE, sx, sz); // 朝最近主路（约 4.3m 外的主脊路）
    specs.push({
      type: 'roundPaving', cx: sx, cz: sz, r: 2.2, step: 0.68, lift: 0.01, seed: 33,
      palette: ['#889197', '#7f888e'],
    });
    const ok = addModel('c4ShrineNiche', sx, sz, {
      scale: 1.32, yaw, tint: CH4_TINT.plain, circleMode: false, sink: 0.04, y: groundHeight(sx, sz), tag: 'shrineNiche',
    });
    if (ok) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const side of [-1, 1]) {
        const lx = sx + c * (side * 1.15) + s * 0.9;
        const lz = sz - s * (side * 1.15) + c * 0.9;
        addModel('c4StoneLantern', lx, lz, { scale: 0.95, yaw, rFactor: 0.45 });
      }
    }
  }
  {
    // 六角亭放在东环路外侧山腰坪，面向东环路（东环点在 pathX(56)+9≈12.7，亭子放更外侧 x≈16.2 平台垫坡上）
    // 若该处地面因 edgeOver>0 跌落则不强行摆，优先保证地形自然：放在东环路内侧与山神龛错开的台坪（z=67 内侧）
    const tx = pathX(67) + 4.6, tz = 67.0;
    const rMain = Math.abs(routeSdf(MAIN_ROUTE, tx, tz)), rEast = Math.abs(routeSdf(EAST_LOOP, tx, tz));
    if (rMain > 2.7 && rEast > 2.6 && circleClearProtected(tx, tz, 2.5)) {
      const yaw = yawToRoute(EAST_LOOP, tx, tz);
      const sc = 0.9;
      specs.push({ type: 'roundPaving', cx: tx, cz: tz, r: 2.4, step: 0.74, lift: 0.01, seed: 41, palette: ['#8a9399', '#7f888f'] });
      instances.push({ model: 'c4HexPavilion', x: tx, z: tz, y: groundHeight(tx, tz) - 0.05, yaw, scale: sc, tint: CH4_TINT.plain });
      placedCircles.push({ x: tx, z: tz, r: 2.2 });
      for (const [lx, lz] of PAVILION_PILLARS) {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const wx = tx + c * (lx * sc) + s * (lz * sc);
        const wz = tz - s * (lx * sc) + c * (lz * sc);
        boxes.push({ x: wx, z: wz, yaw, hw: 0.17, hd: 0.17, h: 3.2, tag: 'pavilionPillar' });
      }
    }
  }

  // 9. 白棱乱石群（多平面半空间裁切棱角岩簇 + GitHub 石灰岩/安山岩/断口巨石 GLB 成片）
  const rnd = mulberry32(4102026);
  for (let i = 0; i < 320; i++) {
    const inPlaza = i % 3 === 0;
    const pz = PLAZAS[i % PLAZAS.length];
    const z = inPlaza ? pz.z + (rnd() - 0.5) * pz.rz * 1.6 : (-110 + rnd() * 220);
    const side = rnd() < 0.5 ? -1 : 1;
    const off = inPlaza ? (rnd() - 0.5) * pz.rx * 1.7 - (pz.x - pathX(z)) : (side < 0 ? -(2.7 + rnd() * 5.5) : (3.4 + rnd() * 6.5));
    const x = pathX(z) + off;
    const fp = 0.8 + rnd() * 1.15;
    addCluster(x, z, fp, 1000 + i, {
      baseColor: side < 0 ? '#7a838a' : '#6f787f',
      freshColor: '#d4dde3',
      mossAmount: 0.15 + rnd() * 0.14,
      count: 3 + (i % 2),
    });
  }
  const rockModels = ['c4PaleBoulder', 'c4AndesiteBoulder', 'c4BoulderPair', 'c4RockOutcrop', 'c4BoulderCluster'];
  for (let i = 0; i < 460; i++) {
    const inPlaza = i % 3 === 1;
    const pz = PLAZAS[i % PLAZAS.length];
    const z = inPlaza ? pz.z + (rnd() - 0.5) * pz.rz * 1.7 : (-112 + rnd() * 224);
    const side = rnd() < 0.48 ? -1 : 1;
    const off = inPlaza ? (rnd() - 0.5) * pz.rx * 1.8 - (pz.x - pathX(z)) : (side < 0 ? -(3.4 + rnd() * 6.2) : (3.6 + rnd() * 7.2));
    const x = pathX(z) + off;
    addModel(rockModels[i % rockModels.length], x, z, {
      scale: 0.8 + rnd() * 1.0,
      yaw: rnd() * Math.PI * 2,
      tint: i % 4 === 0 ? CH4_TINT.rock : CH4_TINT.plain,
      rFactor: 0.36, sink: 0.22, tag: 'boulder',
    });
  }

  // 10. 迎客松/黑松/风倒木/雷劈残干/裸根（按视觉尺寸给树干小圆碰撞或冠幅松根碰撞）
  const treeList = [
    ['c4TwistedPineRock', -10.5, 78, 1.0],
    ['c4TwistedPineRock', -11.2, 92, 0.95],
    ['c4PineBlack', -9.2, 97, 0.92],
    ['c4PineBlack', 13.2, 91, 1.02],
    ['c4PineBlack', 14.5, 47, 0.95],
    ['c4PineBlack', -9.5, 37, 0.9],
    ['c4PineBlack', 13.5, 20, 1.0],
    ['c4PineBlack', -9.2, -9, 0.9],
    ['c4PineBlack', 13.0, -19, 0.95],
    ['c4PineBlack', -10.5, -57, 0.95],
    ['c4PineSculpted', 14.2, 82, 1.08],
    ['c4PineSculpted', -9.6, 66, 1.05],
    ['c4PineSculpted', 13.8, 4, 1.0],
    ['c4PineSculpted', -10.4, -27, 1.05],
    ['c4PineSculpted', 11.5, -75, 1.08],
    ['c4WindblownLarch', -12.2, 72, 0.92],
    ['c4WindblownLarch', 15.0, 61, 0.88],
    ['c4WindblownLarch', 15.5, 30, 0.9],
    ['c4WindblownLarch', -12.8, 20, 0.86],
    ['c4WindblownLarch', 14.2, -44, 0.9],
    ['c4WindblownLarch', -12.4, -73, 0.88],
    ['c4DeadSnag', -8.6, 50, 0.62],
    ['c4DeadSnag', 10.6, -3, 0.56],
    ['c4DeadSnag', -9.8, -51, 0.6],
    ['c4ExposedRoots', -7.8, 84, 1.0],
    ['c4ExposedRoots', 10.4, 41, 1.1],
    ['c4ExposedRoots', -8.2, -62, 1.0],
  ];
  for (const [m, offX, z, sc] of treeList) {
    const x = pathX(z) + offX;
    // 松树冠大但树干细：树干碰撞半径取 0.38m 防隐形墙，树冠允许玩家穿行下（首人称/第三人称常规做法）；
    // 为严格守「模型多大碰撞多大」，贴地岩石底座/歪松岩根给 0.85m 半径，高大松树给树干半径 0.45m 并把保护圈外移避免立绘被树叶盖住
    const trunkR = m === 'c4TwistedPineRock' ? 0.85 : m === 'c4DeadSnag' ? 0.34 : m === 'c4ExposedRoots' ? 0.6 : 0.45;
    addModel(m, x, z, {
      scale: sc, yaw: (x * 1.7 + z) % 6.28, tint: m === 'c4ExposedRoots' || m === 'c4DeadSnag' ? CH4_TINT.plain : CH4_TINT.pine,
      fixedRadius: trunkR, sink: 0.15, tag: 'tree',
    });
  }

  // 外圈山壁与远坡松杉林（在不可达山壁上、高于云海的坡面，纯风景 noShadow 防远端拉阴影）
  for (let i = 0; i < 120; i++) {
    const z = -136 + (i / 120) * 272 + (rnd() - 0.5) * 3;
    const side = i % 2 ? 1 : -1;
    const x = side * (36 + rnd() * 56) + (rnd() - 0.5) * 10;
    const gy = groundHeight(x, z);
    if (gy < CLOUD_Y + 1.5) continue;
    instances.push({ model: i % 3 ? 'c4Sugi' : 'c4PineBlack', x, z, y: gy - 0.35, yaw: (x + z) % 6.28, scale: 0.55 + rnd() * 0.45, tint: CH4_TINT.pine, noShadow: true });
  }

  // 石灯与堆石路标沿路（rFactor 按实测尺寸收紧）
  for (const [z, side] of [[96, -1], [72, 1], [64, -1], [44, 1], [28, -1], [-14, 1], [-44, -1], [-72, 1], [-96, -1]]) {
    addModel('c4StoneLantern', pathX(z) + side * 3.5, z, { scale: 1.05, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, rFactor: 0.48 });
  }
  for (const [z, side] of [[80, 1], [50, -1], [16, 1], [-20, -1], [-62, 1], [-90, 1]]) {
    addModel('c4CairnRound', pathX(z) + side * 3.5, z, { scale: 0.78, rFactor: 0.45 });
  }

  // 山口素麻风幡与细挂杆
  const poleSpots = [[pathX(79) + 4.6, 79], [pathX(-22) + 4.5, -22], [pathX(12) - 4.6, 12], [pathX(-84) - 4.2, -84]];
  for (const [px, pz] of poleSpots) {
    const py = groundHeight(px, pz);
    if (!circleClearProtected(px, pz, 0.25) || intrudesRouteCore(px, pz, 0.25)) continue;
    specs.push({ type: 'pier', x: px, z: pz, y: py, yaw: 0, w: 0.1, h: 2.5, d: 0.1, color: '#594636', capColor: '#6b5543', seed: 2 });
    circles.push({ x: px, z: pz, r: 0.13, tag: 'bannerPole' });
    const yaw = 0.16;
    pennants.push({ x: px + Math.sin(yaw) * 0.28, y: py + 2.42, z: pz + Math.cos(yaw) * 0.28, yaw, w: 0.46, h: 1.45, color: '#c7bca4' });
  }

  // 贴地矮草点（沿路肩与台地 0.95m 网格规则撒布，顺南风向北伏；次数少、同步毫秒级）
  for (let z = -113; z <= 113; z += 1.05) {
    for (let x = -20; x <= 22; x += 1.05) {
      const jx = x + (rnd() - 0.5) * 0.55, jz = z + (rnd() - 0.5) * 0.55;
      if (Math.abs(jz) < 3.7 && Math.abs(jx) < 26) continue;
      if (walkLandSdf(jx, jz) > 2.4) continue;
      if (pavingSdf(jx, jz) < 0.15) continue;
      const y = groundHeight(jx, jz);
      if (y < CLOUD_Y + 1.5) continue;
      if (grass.length / 5 >= 2400) break;
      grass.push(jx, y, jz, 0.85 + rnd() * 0.6);
    }
  }

  // 桥下深谷云雾团（GitHub summit-cloud-bank，无碰撞，放在涧底与左云海半空）
  for (const [cx, cz, cs] of [[-12, 0.5, 1.4], [14, -1, 1.3], [0, 0, 1.1], [-28, -20, 1.8], [-34, 40, 2.0], [-32, -60, 1.9], [-40, 90, 2.1], [30, -30, 1.6]]) {
    instances.push({ model: 'c4CloudBank', x: cx, z: cz, y: CLOUD_Y - 3.2, yaw: cx * 0.3, scale: cs, tint: CH4_TINT.plain, noShadow: true });
  }

  void yawAlong;
  return {
    instances, specs, boxes, circles, pennants, textItems, grass,
    cameraBoxes: boxes.filter((b) => (b.h || 0) >= 3.2),
  };
}

let _cache = null;
export function getLuanshiPlacements() {
  if (_cache) return _cache;
  _cache = build();
  return _cache;
}
