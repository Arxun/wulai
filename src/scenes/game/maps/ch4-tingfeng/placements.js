import { CH4_MODEL_SIZE, CH4_TINT } from '../kit/ch4Models';
import { yawAlong } from '../kit/ch4StoneCraft';
import { mulberry32 } from '../../../../lib/math/random';
import { LINKS } from '../links';
import { WIND2, BROKEN, STONE, DECK, WIND3, ASK_DOWN_GUIDE_LIGHTS } from './layout';
import {
  groundHeight, terrainHeight, pathX, walkLandSdf, pavingSdf, PLAZAS, edgeOver, CLOUD_Y, DECK_H, DECK as DECK_CIRCLE,
  ROUTES, MAIN_SOUTH, DETOUR, MID_RIDGE, WEST_SHOULDER, NORTH_DESCENT, EAST_RIDGE,
  SPANS, SURFACES, BREAK_PIT, GULLY_BOX, RAVINE_Z, B_IT_Y, B_SX, B_SY, B_SZ,
} from './heightfield';
import { routeSdf } from '../kit/ch5Network';

/**
 * 断碑岭·听风台 纯数据摆放（Node 安全，碰撞与模型实测尺寸严格同源）。
 * 原型验证过的两段西肩坪护沿 OBB（parapetA / parapetB）原值保留，并画成同位置可见砌石崖沿护栏，做到「碰撞跟画面走」。
 */

const LINK = LINKS['ch4-tingfeng'];
const LANDS = Object.values(LINK.land);
const GATES = LINK.leave;

// 原型已验证两段崖沿护栏 OBB（保证 (-2,-26).hit=true、(-2,-18) 北走沿肩坪下台、沟桥 41 点、引路点全部满足）
const ORIGIN_PARAPETS = [
  { x: -1.82, z: -24.15, yaw: 0.28, hw: 0.13, hd: 0.52, h: 0.78, tag: 'parapetA' },
  { x: -2.16, z: -26.65, yaw: 0.05, hw: 0.14, hd: 1.35, h: 0.78, tag: 'parapetB' },
];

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
for (const p of [WIND2, BROKEN, STONE, DECK, WIND3]) PROTECTED.push({ x: p.x, z: p.z, clear: 0.8 });
for (const l of LANDS) PROTECTED.push({ x: l.x, z: l.z, clear: 0.9 });
for (const g of GATES) PROTECTED.push({ x: g.x, z: g.z, clear: g.kind === 'sign' ? 1.25 : 2.2 });
// storyPointCast 全部立绘站位 + 道人立牌三点 + 道人/剧情触发点 + 旧档迁移点
for (const [x, z] of [
  [-9.2, -33.0], [-10.8, -32.0], [-14.8, -34.1], [-11.6, -39.8], [-8.3, -33.6],
  [-13.4, -37.5], [-14.5, -35.3], [-11.4, -38.2],
  [-9.5, -34.0], [-3.5, -25.5], [-4.0, -26.0],
  [3.6, -26.0], // 旧档迁移点
]) PROTECTED.push({ x, z, clear: 0.72 });
for (const [gx, gz] of ASK_DOWN_GUIDE_LIGHTS) PROTECTED.push({ x: gx, z: gz, clear: 0.7 });
// 主路中心线（南段）与沟西肩坪测试走线净空

for (let z = -36; z <= -18; z += 1.2) PROTECTED.push({ x: -2.0, z, clear: 0.38, isWalkLine: true });

function circleClearProtected(cx, cz, r) {
  if (cz > 16.5 && cz < 96 && Math.abs(cx - pathX(cz)) < 1.05 + r) return false;
  for (const p of PROTECTED) {
    if (p.isWalkLine) {
      // 保留原型 parapetA/B 本身，其它物不放进 x=-2 走线
      if (Math.abs(cz - p.z) < 2.5 && cx - r < -1.55 && cx + r > -2.45) return false;
      continue;
    }
    if (Math.hypot(cx - p.x, cz - p.z) < p.clear + r) return false;
  }
  return true;
}

function boxClearProtected(b, margin = 0) {
  for (const dz of [-2.5, 0, 2.5]) {
    const pz = b.z + dz;
    if (pz > 16.5 && pz < 96) {
      const px = pathX(pz);
      if (Math.hypot(Math.max(Math.abs(px - b.x) - b.hw, 0), Math.max(Math.abs(pz - b.z) - b.hd, 0)) < 1.0 + margin) return false;
    }
  }
  const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
  for (const p of PROTECTED) {
    if (p.isWalkLine) {
      const qx = Math.max(Math.abs(-2.0 - b.x) - b.hw, 0), qz = Math.max(Math.abs(p.z - b.z) - b.hd, 0);
      if (Math.hypot(qx, qz) < 0.38) return false;
      continue;
    }
    const dx = p.x - b.x, dz = p.z - b.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const qx = Math.max(Math.abs(lx) - b.hw, 0), qz = Math.max(Math.abs(lz) - b.hd, 0);
    if (Math.hypot(qx, qz) < p.clear + margin) return false;
  }
  return true;
}

function onBridgeOrChasm(cx, cz, r) {
  const pts = [[cx, cz]];
  for (let a = 0; a < 8; a++) {
    const t = (a / 8) * Math.PI * 2;
    pts.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]);
  }
  for (const [px, pz] of pts) {
    if (SPANS.main.on(px, pz) || SPANS.gully.on(px, pz) || SPANS.night.on(px, pz)) return true;
    if (Math.abs(pz - RAVINE_Z) < 5.4) return true; // 深涧槽附近不摆石，防止悬空石
    // 沟壕内不摆
    const gdx = Math.abs(px - GULLY_BOX.x) - GULLY_BOX.hw, gdz = Math.abs(pz - GULLY_BOX.z) - GULLY_BOX.hd;
    if (Math.max(gdx, gdz) < 0.25) return true;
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
  for (let ri = 0; ri < ROUTES.length; ri++) {
    const rb = ROUTE_BOUNDS[ri];
    if (!routeNear(rb, x, z, r)) continue;
    const halfMin = ri === 0 ? 1.5 : 0.95;
    if (routeSdf(rb.r, x, z) < -halfMin) return true;
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      if (routeSdf(rb.r, x + dx, z + dz) < -halfMin * 0.85) return true;
    }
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
    noShadow = false, fixedRadius = null, exactBox = null, allowSlope = false,
  } = {}) {
    const sz = CH4_MODEL_SIZE[model] || [1, 1, 1];
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    if (exactBox) {
      if (!boxClearProtected(exactBox, 0.02)) return false;
      if (onBridgeOrChasm(x, z, Math.max(exactBox.hw, exactBox.hd))) return false;
      if (overlapsPlaced(x, z, Math.max(exactBox.hw, exactBox.hd))) return false;
      const baseY = y != null ? y : terrainHeight(x, z) - sink;
      instances.push({ model, x, z, y: baseY, yaw, scale, tint, noShadow });
      placedCircles.push({ x, z, r: Math.hypot(exactBox.hw, exactBox.hd) });
      boxes.push(exactBox);
      return true;
    }
    if (circleMode) {
      const rad = fixedRadius != null ? fixedRadius : Math.max(sz[0] * s[0], sz[2] * s[2]) * rFactor;
      if (!circleClearProtected(x, z, rad)) return false
      if (onBridgeOrChasm(x, z, rad)) return false;
      if (intrudesRouteCore(x, z, rad)) return false
      if (overlapsPlaced(x, z, rad)) return false
      const gy = groundHeight(x, z);
      if (!allowSlope && gy < CLOUD_Y + 1.2) return false
      // 山坡太陡（相邻高差大）不放立石防半埋或悬空
      if (!allowSlope && Math.abs(groundHeight(x + 0.8, z) - groundHeight(x - 0.8, z)) > 1.6) return false
      instances.push({ model, x, z, y: y != null ? y : gy - sink, yaw, scale, tint, noShadow });
      placedCircles.push({ x, z, r: rad });
      circles.push({ x, z, r: rad, tag });
      return true;
    }
    const bOBB = { x, z, yaw, hw: sz[0] * s[0] * 0.5, hd: sz[2] * s[2] * 0.5, h: sz[1] * s[1], tag };
    if (!boxClearProtected(bOBB, 0.05)) return false;
    if (onBridgeOrChasm(x, z, Math.max(bOBB.hw, bOBB.hd))) return false;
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
    if (onBridgeOrChasm(x, z, colR)) return false;
    if (intrudesRouteCore(x, z, colR * 0.7)) return false;
    // 切岩簇允许与邻近石簇交叠成自然乱石滩，只避免与已有大石头圆心几乎重合
    for (const pc of placedCircles) { if (Math.hypot(x - pc.x, z - pc.z) < (colR + pc.r) * 0.32) return false; }
    const gy = groundHeight(x, z);
    if (gy < CLOUD_Y + 0.8) return false;
    specs.push({
      type: 'cutRock', x, z, y: gy, footprintR, seed,
      baseColor: opts.baseColor || '#6f777d',
      freshColor: opts.freshColor || '#b9c2c9',
      mossColor: opts.mossColor || '#596652',
      mossAmount: opts.mossAmount ?? 0.16,
      count: opts.count || 3,
    });
    placedCircles.push({ x, z, r: colR });
    circles.push({ x, z, r: colR, tag: 'rockCluster' });
    return true;
  }

  // ================= A. 断碑岭垭口 =================
  // A1. 主路与东环/绕行石板铺装（塌坑与沟壕处 walkSdf > -0.12 自动不铺）
  specs.push({
    type: 'mountainPaving',
    routes: [MAIN_SOUTH, MID_RIDGE, NORTH_DESCENT, EAST_RIDGE],
    pads: [],
    walkSdf: pavingSdf,
    seed: 517,
    step: 0.94,
    palette: ['#767f86', '#838b91', '#6c757c', '#8b9399'],
  });
  // A2. 东侧塌坑绕行栈道 DETOUR 精细木栈道板（贴 terrainHeight，视觉告诉玩家从这边绕）
  // 在 DETOUR 与 WEST_SHOULDER 铺精细贴地木板步道（不额外加碰撞，高度即 terrainHeight）
  specs.push({ type: 'routePlanks', route: DETOUR, width: 2.5, colorA: '#7a6046', colorB: '#6b533c' });
  specs.push({ type: 'routePlanks', route: WEST_SHOULDER, width: 2.3, colorA: '#756048', colorB: '#654f3a' });

  // A3. 塌路坑 BREAK_PIT：坑内断桩斜木、塌落碎板、坑沿裸土石（不加额外碰撞，edgeOver 的坑 SDF 精确拦人）
  {
    const bx = BREAK_PIT.x, bz = BREAK_PIT.z;
    const rndPit = mulberry32(2261);
    for (let i = 0; i < 14; i++) {
      const px = bx - 1.8 + rndPit() * 3.6, pz = bz - 1.2 + rndPit() * 2.4;
      specs.push({ type: 'cutRock', x: px, z: pz, y: groundHeight(px, pz) - 0.35, footprintR: 0.55 + rndPit() * 0.35, seed: 3300 + i, baseColor: '#5d646a', freshColor: '#a5aeb5', mossAmount: 0.05, count: 2 });
    }
    // 断口斜插木板与折断桥桩（明显读出「路断了，从东边绕」）
    for (const side of [-1, 1]) {
      const zEdge = bz + side * (BREAK_PIT.hd + 0.15);
      for (let k = -1; k <= 1; k++) {
        const px = bx + k * 1.15;
        const py = groundHeight(px, zEdge + side * 0.6);
        specs.push({ type: 'brokenPlank', x: px, y: py, z: zEdge, dirZ: -side, seed: 70 + k * 3 + side });
      }
    }
    // 坑沿矮警戒石桩（在坑 OBB 外沿、保护点之外，给对应小圆碰撞）
    for (const [dx, dz] of [[-2.45, 1.85], [-2.45, -1.85], [2.45, 1.85], [2.45, -1.85]]) {
      const px = bx + dx, pz = bz + dz;
      const b = { x: px, z: pz, yaw: 0, hw: 0.16, hd: 0.16, h: 1.0, tag: 'pitPost' };
      if (boxClearProtected(b) && edgeOver(px, pz) < 0.4) {
        specs.push({ type: 'pier', x: px, z: pz, y: groundHeight(px, pz), yaw: 0.1, w: 0.28, h: 1.05, d: 0.28, color: '#5e4936', capColor: '#766047', seed: 5 });
        boxes.push(b);
      }
    }
  }

  // A4. 雷劈断碑 BROKEN(5.1, 28)：碑体放在锚点东北侧平地，正面朝锚点；旁立雷劈焦干、焦黑碎石与石壁凹槽
  {
    const bx = pathX(30.5) + 2.55, bz = 30.5;
    const yaw = Math.atan2(BROKEN.x - bx, BROKEN.z - bz);
    const steleW = 1.28, steleD = 0.34, steleS = 1.12;
    specs.push({
      type: 'stele', x: bx, z: bz, y: groundHeight(bx, bz), yaw, scale: steleS,
      width: steleW, height: 2.15, depth: steleD, broken: true, lean: -0.13,
      stone: '#3c4045', bg: '#383b40', ink: '#141517', hi: '#767d86',
      lines: ['山不救人'], fontScale: 1.05, seed: 88,
    });
    boxes.push({ x: bx, z: bz, yaw, hw: steleW * 0.62 * steleS, hd: steleD * 0.85 * steleS, h: 2.4, tag: 'stele' });
    // 底座周边焦黑碎石圈（点缀但不碰人）
    const rndC = mulberry32(991);
    for (let i = 0; i < 22; i++) {
      const a = rndC() * Math.PI * 2, dist = 2.2 + rndC() * 4.5;
      const cx = BROKEN.x + Math.cos(a) * dist, cz = BROKEN.z + Math.sin(a) * dist;
      addCluster(cx, cz, 0.65 + rndC() * 0.6, 4400 + i, {
        baseColor: '#36393d', freshColor: '#737a82', mossColor: '#3f4440', mossAmount: 0.04, count: 2 + (i % 2),
      });
    }
    // 雷劈焦黑尖裂残干（树干圆碰撞 0.32）
    addModel('c4DeadSnag', pathX(33.5) - 3.1, 33.5, { scale: 0.78, yaw: 0.7, tint: CH4_TINT.charred, fixedRadius: 0.34, sink: 0.15 });
    addModel('c4DeadSnag', pathX(25.5) + 4.4, 25.8, { scale: 0.64, yaw: 2.1, tint: CH4_TINT.charred, fixedRadius: 0.32, sink: 0.15 });
    addModel('c4DeadSnag', bx + 1.8, bz + 1.4, { scale: 0.7, yaw: 1.4, tint: CH4_TINT.charred, fixedRadius: 0.32, sink: 0.15 });

    // 石壁凹槽（断碑岭石壁意象，真 3D 凹龛，放在断碑后方路侧平地，槽口朝路）
    const gx = pathX(34.8) + 3.4, gz = 34.8;
    const gy = groundHeight(gx, gz);
    const gyaw = Math.atan2(pathX(34.8) - gx, 34.8 - gz);
    specs.push({ type: 'grooveWall', x: gx, y: gy, z: gz, yaw: gyaw, w: 1.9, h: 2.2, d: 0.85, stone: '#494d52', fresh: '#6d747b' });
    const gb = { x: gx, z: gz, yaw: gyaw, hw: 0.95, hd: 0.43, h: 2.4, tag: 'grooveWall' };
    if (boxClearProtected(gb)) boxes.push(gb);
  }

  // A5. 风口二 WIND2(4.8, 36)：风口石坪 + 风铃架 + 风幡 + 石灯
  {
    specs.push({ type: 'roundPaving', cx: WIND2.x, cz: WIND2.z, r: 2.8, step: 0.72, lift: 0.012, seed: 66, palette: ['#868f95', '#7d868c', '#929a9f'] });
    const cx = WIND2.x + 2.2, cz = WIND2.z + 1.4;
    specs.push({ type: 'windChime', x: cx, z: cz, y: groundHeight(cx, cz), yaw: -0.3, scale: 1.05 });
    circles.push({ x: cx, z: cz, r: 0.17, tag: 'chimePost' });
    const c = Math.cos(-0.3), s = Math.sin(-0.3);
    pennants.push({ x: cx + c * 0.42, y: groundHeight(cx, cz) + 2.36, z: cz - s * 0.42, yaw: 0.16, w: 0.36, h: 1.2, color: '#c8bca3' });
    addModel('c4StoneLantern', WIND2.x - 2.4, WIND2.z - 1.6, { scale: 1.0, rFactor: 0.46 });
  }

  // A6. 深涧（RAVINE_Z=10）跨涧 GitHub 古悬索桥：位置/缩放与 terrainHeight 主桥公式严格对应，两侧护栏 OBB 与模型扶手内沿一致
  {
    const bx = SPANS.main.x, bz = RAVINE_Z;
    instances.push({
      model: 'c4SuspensionBridge', x: bx, z: bz, y: B_IT_Y,
      yaw: Math.PI, // 模型局部 +Z 转到世界 -Z（桥从南 18.6 跨到北 1.4）；模型与桥曲线均关于中点对称
      scale: [B_SX, B_SY, B_SZ], // 与 heightfield 的 B_SX/B_SY/B_SZ 完全单源
      tint: CH4_TINT.plain, noShadow: true, // 桥自身阴影不遮死涧底，保持涧底细溪水光可见
    });
    // 两侧护栏碰撞（内沿在 lat=±1.55，与模型扶手内沿 1.14*1.36=1.55 精确重合）
    for (const side of [-1, 1]) {
      // BRIDGE_SPAN 沿 -Z 方向：ux=0, uz=-1，横向法线 nx = 1, nz = 0（±X）
      boxes.push({ x: bx + side * 1.62, z: bz, yaw: SPANS.main.yaw, hw: 0.07, hd: SPANS.main.length * 0.5, h: 1.1, tag: 'bridgeRail' });
    }
    // 桥头风蚀石墩（南北桥头外侧，不挡桥中心也不碰 pathX 走线）
    for (const [hz, side] of [[19.6, -1], [19.6, 1], [0.2, -1], [0.2, 1]]) {
      const px = pathX(hz) + side * 3.4;
      addCluster(px, hz, 0.9, 5100 + Math.round(hz * 10 + side), { baseColor: '#667078', freshColor: '#b5bfc7', mossAmount: 0.12, count: 3 });
    }
  }

  // ================= B. 中段深沟过渡与多路（沟桥 + 西肩坪栈道 + 东侧绕岭环） =================
  // B1. 跨沟索木板桥 GULLY_BRIDGE：板面曲线 = terrainHeight，两侧麻绳木桩护栏视觉（碰撞由沟壕 edgeOver 精确把守）
  specs.push({ type: 'plankBridge', bridgeKey: 'gully', railH: 0.9 });

  // B2. 西肩坪原型护栏 OBB 视觉化成砌石崖沿矮栏（含栏间一根短栏柱衔接，碰撞严格只用原 OBB）
  for (const bp of ORIGIN_PARAPETS) {
    boxes.push({ ...bp });
    const dx = Math.sin(bp.yaw) * bp.hd, dz = Math.cos(bp.yaw) * bp.hd;
    specs.push({
      type: 'parapet', ax: bp.x - dx, az: bp.z - dz, bx: bp.x + dx, bz: bp.z + dz,
      height: 0.72, thickness: bp.hw * 2, color: '#7b8389', capColor: '#a5aeb4', seed: 81,
    });
  }
  // 两栏之间 0.6m 栏口放一根矮栏柱与堆石（视觉补齐连续栏口，净距仍 < 玩家直径 0.68m，碰撞不新增以免改变测试曲线）
  specs.push({ type: 'pier', x: -1.99, z: -24.98, y: groundHeight(-1.99, -24.98), yaw: 0.15, w: 0.22, h: 0.78, d: 0.22, color: '#7b8389', capColor: '#a5aeb4', seed: 9 });

  // B3. 东侧绕岭环 EAST_RIDGE 外侧风口风幡与景观点缀
  {
    const ex = 10.8, ez = -26.0;
    addModel('c4RockSpire', ex + 2.2, ez, { scale: 1.3, yaw: 0.5, tint: CH4_TINT.rock, fixedRadius: 0.7, sink: 0.25 });
    addModel('c4StoneLantern', ex - 0.8, ez + 2.8, { scale: 1.0, rFactor: 0.45 });
  }

  // ================= C. 听风台片区（半圆石台 / 三面云海 / 松根第二块石 / 云海栈道） =================
  {
    // C1. 台面风磨青石板铺装（r=8.15）与台缘砌石立面（topY 与台面齐平，不外凸挡脚）
    specs.push({
      type: 'roundPaving', cx: DECK.x, cz: DECK.z, r: 8.05, step: 0.86, lift: 0.012, seed: 101,
      palette: ['#838c92', '#8e979d', '#798289', '#96a0a6'],
    });
    // 台面旧磨刻痕：同心弧槽 + 风向方位刻线（嵌在台面齐平深色细石条，1 draw call 内）
    specs.push({ type: 'deckCarvings', cx: DECK.x, cz: DECK.z, y: DECK_H, r: 7.6 });

    // 台缘砌石立面（高台外侧挡土石壁，顶面低于台面 3cm 不挡脚；在栈道/桥面/引路接口处 skip）
    const skipDeckEdge = (x, z) => {
      if (SPANS.night.on(x, z)) return true; // 西侧栈道口
      if (SPANS.gully.on(x, z)) return true; // 东侧沟桥口
      if (walkLandSdf(x, z) < -0.35) return true; // 所有支路接入口（引路北口、西肩坪）
      return false;
    };
    specs.push({
      type: 'terraceWall', cx: DECK.x, cz: DECK.z, rx: DECK_CIRCLE.r, rz: DECK_CIRCLE.r,
      rFrac: 0.995, baseY: DECK_H - 4.8, topY: DECK_H - 0.035, skipFnCustom: true, excludeKey: 'deckSkip',
    });

    // C2. 西侧伸入云海的夜路木栈道（nightWalk：板顶 = DECK_H 与听风台齐平，两侧麻绳木桩栏视觉）
    specs.push({ type: 'plankBridge', bridgeKey: 'night', railH: 0.95 });
    // 栈道尽头两侧风幡柱（距门 (-18.2,-40.5) 中心 1.3m 保护圈外，放到栈道南北两沿外侧）
    for (const side of [-1, 1]) {
      const px = -18.4, pz = -40.5 + side * 2.55;
      if (circleClearProtected(px, pz, 0.2)) {
        specs.push({ type: 'pier', x: px, z: pz, y: DECK_H, yaw: 0, w: 0.1, h: 2.6, d: 0.1, color: '#584535', capColor: '#6b5543', seed: 3 });
        circles.push({ x: px, z: pz, r: 0.13, tag: 'bannerPole' });
        pennants.push({ x: px + 0.08, y: DECK_H + 2.5, z: pz, yaw: 0.16, w: 0.42, h: 1.35, color: '#c4b99f' });
      }
    }

    // C3. 贴崖老松与次松（松冠倾向与草尖/风幡一致：统一 y 旋转使冠幅偏向北风去向，形成「万物顺风」视觉语言）
    const oldPineX = -18.25, oldPineZ = -34.55;
    addModel('c4PineBlack', oldPineX, oldPineZ, {
      scale: 1.18, yaw: -1.45, tint: CH4_TINT.pine, fixedRadius: 0.48, sink: 0.12, allowSlope: false,
    });
    addModel('c4PineSculpted', -17.65, -31.7, {
      scale: 1.12, yaw: -1.45, tint: CH4_TINT.pine, fixedRadius: 0.42, sink: 0.15, allowSlope: true,
    });
    // 松根抱石裸根（紧贴老松根部外围，避开栈道与所有立绘/道人点）
    addModel('c4ExposedRoots', -19.15, -36.25, {
      scale: 1.05, yaw: 0.9, tint: CH4_TINT.plain, fixedRadius: 0.62, sink: 0.04, allowSlope: true,
    });

    // C4. 第二块石「山只记人」（在崖边松根下、老松与 STONE 热点之间；不碰 STONE 锚点与道人立牌点）
    const sx = -16.75, sz = -36.95, syaw = Math.atan2(STONE.x - sx, STONE.z - sz);
    const sW = 1.18, sD = 0.42, sS = 1.0;
    specs.push({
      type: 'stele', x: sx, z: sz, y: groundHeight(sx, sz) - 0.08, yaw: syaw, scale: sS,
      width: sW, height: 1.12, depth: sD, broken: false, lean: 0.08,
      stone: '#646c73', bg: '#5d656b', ink: '#1d1f21', hi: '#9aa3ab',
      lines: ['山只记人'], fontScale: 1.0, seed: 95,
    });
    boxes.push({ x: sx, z: sz, yaw: syaw, hw: sW * 0.62 * sS, hd: sD * 0.85 * sS, h: 1.5, tag: 'stele' });

    // C5. 风口三 WIND3(-10.4, -38) 与听风台周围风铃、风幡（不放高物挡晚宁 (-11.6,-39.8) 镜头）
    {
      const cx = WIND3.x + 1.7, cz = WIND3.z + 1.5;
      if (circleClearProtected(cx, cz, 0.35)) {
        specs.push({ type: 'windChime', x: cx, z: cz, y: DECK_H, yaw: 0.5, scale: 1.0 });
        circles.push({ x: cx, z: cz, r: 0.16, tag: 'chimePost' });
        pennants.push({ x: cx + 0.38, y: DECK_H + 2.25, z: cz - 0.12, yaw: 0.16, w: 0.34, h: 1.1, color: '#cfc4ab' });
      }
    }

    // 听风台古亭残迹：台东北侧一座小石亭（六角亭 6 柱 OBB，开间通透）——选位在远离立绘的北侧台缘（z≈-45? DECK z=-38 r8.4 北缘在 -29.6，北侧 z=-32.5 靠近立绘，不放亭，保持听风台空旷听风意境，改放外围山岩与风蚀石柱）
    void PAVILION_PILLARS;
  }

  // ================= D. 北侧后石阶去请山台（引路走廊宽阔无遮挡）+ 南北关口 =================
  {
    // 南口（回乱石坡 (0,94)）与北口（去请山台 (0,-94)）风化石阙，正面朝路
    for (const [gx, gz, gap] of [[0, 93.6, 4.0], [0, -93.8, 4.0]]) {
      specs.push({ type: 'ruinGate', x: gx, z: gz, yaw: 0, gapHalf: gap, gateGapOffsetZ: 0, style: 'poised', seed: Math.round(Math.abs(gz)), color: '#7b838a', capColor: '#adb5bc' });
      for (const side of [-1, 1]) {
        const px = gx + side * gap, pz = gz;
        boxes.push({ x: px, z: pz, yaw: 0, hw: 0.64, hd: 0.62, h: 3.8, tag: 'gatePier' });
      }
    }
    // 引路石阶两侧石灯与风蚀短石柱（在保护圈外）
    for (const [z, side] of [[-86, -1], [-78, 1], [-70, -1], [-62, 1], [-54, -1], [-46, 1]]) {
      addModel('c4StoneLantern', side * 3.4, z, { scale: 1.0, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, rFactor: 0.46 });
    }
    addModel('c4QueTower', -6.2, -90.5, { scale: 0.62, yaw: 0, tint: CH4_TINT.stone, fixedRadius: 1.05, sink: 0.1 });
    addModel('c4QueTower', 6.2, -90.5, { scale: 0.62, yaw: 0, tint: CH4_TINT.stone, fixedRadius: 1.05, sink: 0.1 });
  }

  // ================= E. 全图乱石、山松与远林 =================
  const rnd = mulberry32(202604);
  // 焦黑断碑岭切岩与灰白棱乱石混生
  for (let i = 0; i < 360; i++) {
    const inPlaza = i % 3 === 0;
    const pz = PLAZAS[i % PLAZAS.length];
    const z = inPlaza ? pz.z + (rnd() - 0.5) * pz.rz * 1.6 : (-94 + rnd() * 188);
    const side = rnd() < 0.5 ? -1 : 1;
    const off = inPlaza ? (rnd() - 0.5) * pz.rx * 1.7 - (pz.x - pathX(z)) : (side < 0 ? -(3.2 + rnd() * 6.5) : (3.8 + rnd() * 7.0));
    const x = pathX(z) + off;
    const charredZone = z > 12;
    addCluster(x, z, 0.75 + rnd() * 1.1, 6000 + i, {
      baseColor: charredZone && i % 3 !== 0 ? '#3c4045' : '#707980',
      freshColor: charredZone && i % 3 !== 0 ? '#7c848d' : '#c2cbd2',
      mossAmount: charredZone ? 0.06 : 0.16,
      count: 2 + (i % 3 === 0 ? 1 : 0),
    });
  }
  // GitHub 安山岩/石灰岩/巨石簇点缀（断碑岭焦黑 tint 与灰白棱分区分明）
  for (let i = 0; i < 380; i++) {
    const inPlaza = i % 3 === 1;
    const pz = PLAZAS[i % PLAZAS.length];
    const z = inPlaza ? pz.z + (rnd() - 0.5) * pz.rz * 1.6 : (-94 + rnd() * 188);
    const side = rnd() < 0.5 ? -1 : 1;
    const off = inPlaza ? (rnd() - 0.5) * pz.rx * 1.8 - (pz.x - pathX(z)) : (side < 0 ? -(4.0 + rnd() * 7.0) : (4.2 + rnd() * 7.5));
    const x = pathX(z) + off;
    const m = ['c4AndesiteBoulder', 'c4PaleBoulder', 'c4BoulderPair', 'c4RockOutcrop'][i % 4];
    const isChar = z > 12 && i % 2 === 0;
    addModel(m, x, z, {
      scale: 0.75 + rnd() * 0.95, yaw: rnd() * Math.PI * 2,
      tint: isChar ? CH4_TINT.charred : CH4_TINT.plain,
      rFactor: 0.37, sink: 0.2,
    });
  }

  // 崖松与贴崖老松群（松倾方向统一朝北风去向偏东一点：yaw 基准 -1.45 加微小抖动 ±0.22，严格读得出「松倾向一侧」）
  const pines = [
    [-11.5, 42, 'c4PineBlack', 0.95], [13.5, 44, 'c4PineBlack', 1.0], [-10.8, 22, 'c4TwistedPineRock', 0.92],
    [13.8, 16, 'c4PineSculpted', 1.05], [-12.5, 2, 'c4PineBlack', 0.9], [13.5, -4, 'c4PineBlack', 0.95],
    [-12.0, -12, 'c4TwistedPineRock', 0.88], [14.8, -16, 'c4PineBlack', 0.95], [13.2, -38, 'c4PineSculpted', 1.08],
    [11.5, -48, 'c4PineBlack', 0.95], [-13.8, -24, 'c4PineBlack', 0.88], [-22.5, -30, 'c4PineSculpted', 0.95],
    [-23.5, -44, 'c4PineBlack', 0.92], [8.5, -68, 'c4PineBlack', 0.95], [-8.2, -66, 'c4PineSculpted', 1.0],
    [-9.5, -80, 'c4PineBlack', 0.92], [9.8, -78, 'c4PineBlack', 0.96],
  ];
  for (const [ox, z, m, sc] of pines) {
    const x = Math.abs(ox) > 15 ? ox : pathX(z) + ox;
    addModel(m, x, z, {
      scale: sc, yaw: -1.45 + ((Math.abs(x * 13) % 10) - 5) * 0.04, tint: CH4_TINT.pine,
      fixedRadius: m === 'c4TwistedPineRock' ? 0.8 : 0.42, sink: 0.15, allowSlope: Math.abs(ox) > 15,
    });
  }

  // 外圈山壁/远坡松林（noShadow 控阴影开销）与远松剪影
  for (let i = 0; i < 110; i++) {
    const z = -124 + (i / 110) * 248 + (rnd() - 0.5) * 3;
    const side = i % 2 ? 1 : -1;
    const x = side * (34 + rnd() * 50) + (rnd() - 0.5) * 10;
    const gy = groundHeight(x, z);
    if (gy < CLOUD_Y + 1.5) continue;
    instances.push({ model: i % 3 ? 'c4Sugi' : 'c4PineBlack', x, z, y: gy - 0.35, yaw: (x + z) % 6.28, scale: 0.5 + rnd() * 0.4, tint: CH4_TINT.pine, noShadow: true });
  }

  // 风口风幡挂杆
  for (const [px, pz] of [[pathX(68) - 4.6, 68], [pathX(48) + 4.6, 48], [7.8, -4.5], [-4.6, -56]]) {
    if (!circleClearProtected(px, pz, 0.25) || intrudesRouteCore(px, pz, 0.25)) continue;
    specs.push({ type: 'pier', x: px, z: pz, y: groundHeight(px, pz), yaw: 0, w: 0.1, h: 2.5, d: 0.1, color: '#594636', capColor: '#6b5543', seed: 2 });
    circles.push({ x: px, z: pz, r: 0.13, tag: 'bannerPole' });
    pennants.push({ x: px + 0.05, y: groundHeight(px, pz) + 2.42, z: pz, yaw: 0.16, w: 0.44, h: 1.4, color: '#c7bca4' });
  }

  // 深涧与深沟底部立体云团（GitHub summit-cloud-bank）与冷杉/碎石
  for (const [cx, cz, cy, cs] of [[-8, 10, CLOUD_Y - 3.6, 1.3], [16, 10, CLOUD_Y - 3.4, 1.2], [1.5, -25, 7.2, 0.9], [-32, 20, CLOUD_Y - 2.5, 2.0], [-36, -30, CLOUD_Y - 2.2, 2.2], [-35, -70, CLOUD_Y - 2.4, 2.1]]) {
    instances.push({ model: 'c4CloudBank', x: cx, z: cz, y: cy, yaw: cx * 0.4, scale: cs, tint: CH4_TINT.plain, noShadow: true });
  }

  // 贴地矮草（听风台外缘与土路肩网格采样，同步毫秒级）
  for (let z = -94; z <= 94; z += 0.72) {
    for (let x = -22; x <= 24; x += 0.72) {
      if (grass.length / 5 >= 3200) break;
      const jx = x + (rnd() - 0.5) * 0.5, jz = z + (rnd() - 0.5) * 0.5;
      const rDeck = Math.hypot(jx - DECK.x, jz - DECK.z);
      if (rDeck > 6.4 && rDeck < 8.25) {
        if (Math.hypot(jx - (DECK.x + 1.7), jz - (DECK.z + 1.5)) < 1.5) continue;
        grass.push(jx, DECK_H, jz, 0.7 + rnd() * 0.4);
        continue;
      }
      if (pavingSdf(jx, jz) < 0.12) continue;
      if (walkLandSdf(jx, jz) > 2.6) continue;
      if (Math.abs(jz - RAVINE_Z) < 5.4) continue;
      const gdx = Math.abs(jx - GULLY_BOX.x) - GULLY_BOX.hw, gdz = Math.abs(jz - GULLY_BOX.z) - GULLY_BOX.hd;
      if (Math.max(gdx, gdz) < 0.5) continue;
      if (Math.abs(jx - pathX(22.6)) < 2.4 && Math.abs(jz - 22.6) < 1.8) continue;
      const y = groundHeight(jx, jz);
      if (y < CLOUD_Y + 1.0 || y < 14) continue;
      grass.push(jx, y, jz, 0.75 + rnd() * 0.55);
    }
  }

  return {
    instances, specs, boxes, circles, pennants, textItems, grass,
    excludes: {
      deckSkip: (x, z) => skipDeckEdgeExport(x, z),
      shrineFootprint: null,
    },
  };
}

function skipDeckEdgeExport(x, z) {
  if (SPANS.night.on(x, z)) return true;
  if (SPANS.gully.on(x, z)) return true;
  if (walkLandSdf(x, z) < -0.35) return true;
  return false;
}

function inPathBreakSafe(x, z) { return Math.abs(x - pathX(22.6)) < 2.4 && Math.abs(z - 22.6) < 1.8; }

let _cache = null;
export function getTingfengPlacements() {
  if (_cache) return _cache;
  _cache = build();
  return _cache;
}

void terrainHeight;
void yawAlong;
