import { smoothstep, gridAxis } from '../kit/terrain';
import { makeRoute, routeSdf, ellipseSdf } from '../kit/ch5Network';
import { makePathX } from '../kit/ridge';
import { valueNoise2 } from '../../../../lib/math/noise';
import { normalFrom } from '../normal';

/**
 * 断碑岭·听风台 纯高度与边线（Node 安全，无 three/DOM 依赖）。
 * 两大片区：
 *  1) 断碑岭垭口（南段 z∈[14,95]）：焦黑雷劈断碑、塌路坑（东侧栈道绕行）、z=10 深涧古索桥（桥面曲线与 terrainHeight 同源）；
 *  2) 听风台（北偏西 DECK(-11.6,-38)）：三面云海的石台（精确高 21.644）、松根下第二块石、西侧伸入云海的夜路栈道、
 *     北侧宽阔后石阶引路走廊去请山台。另有多路：东侧绕岭环支路 EAST_RIDGE、西侧肩坪护堤栈道 WEST_SHOULDER、跨沟桥 GULLY_BRIDGE。
 * 可走区（edgeOver <= 0）高度平滑连续，网格插值误差小；只有边线外与深涧/沟壕才平滑下切。
 */

export const MAP_SIZE = 200;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 28;
export const SPAWN = [0, 88];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.26;
export const SPAWN_DIST = 7.2;
export const CLOUD_Y = 9.4;
export const RAVINE_Z = 10;
export const RAVINE_HALF = 5.8;
export const RAVINE_LIP = 7.5;
export const GULLY_BANK = 18.4;

export const pathX = makePathX({ half: HALF, amp: 4.8, freq: 0.04, phase: 1.05, drift: 2.2 });
export const pathDist = (x, z) => Math.abs(x - pathX(z));
export const signedPath = (x, z) => x - pathX(z);

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const sm = (a, b, x) => smoothstep(a, b, x);

function makeSpanDeck(ax, az, bx, bz, width) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  return {
    x: (ax + bx) / 2, z: (az + bz) / 2, yaw: Math.atan2(ux, uz), length: len, width, ux, uz,
    tAt: (px, pz) => clamp01(((px - ax) * ux + (pz - az) * uz) / len),
    on: (px, pz) => {
      const t = ((px - ax) * ux + (pz - az) * uz) / len;
      if (t < -0.01 || t > 1.01) return false;
      const lat = Math.abs(-(px - ax) * uz + (pz - az) * ux);
      return lat <= width * 0.5;
    },
    inner: (px, pz) => {
      const t = ((px - ax) * ux + (pz - az) * uz) / len;
      if (t < 0 || t > 1) return false;
      const lat = Math.abs(-(px - ax) * uz + (pz - az) * ux);
      return lat <= width * 0.5 - 0.3;
    },
    ends: [[ax, az], [bx, bz]],
  };
}

function spanRectSdf(deck, x, z) {
  const hl = deck.length * 0.5, hw = deck.width * 0.5;
  const du = (x - deck.x) * deck.ux + (z - deck.z) * deck.uz;
  const dv = -(x - deck.x) * deck.uz + (z - deck.z) * deck.ux;
  const qx = Math.abs(du) - hl, qz = Math.abs(dv) - hw;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}
function rectSDF(cx, cz, hw, hd, x, z) {
  const qx = Math.abs(x - cx) - hw, qz = Math.abs(z - cz) - hd;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}

export const DECK = { x: -11.6, z: -38, r: 8.4 };
export const DECK_H = 20.2 + 38 * 0.038; // 21.644 精确值

const BRIDGE_SPAN = makeSpanDeck(pathX(RAVINE_Z), 18.6, pathX(RAVINE_Z), 1.4, 3.4);
export { BRIDGE_SPAN };
export const BRIDGE = {
  x: BRIDGE_SPAN.x, z: BRIDGE_SPAN.z, yaw: Math.PI / 2, length: 17.2, width: 3.4,
  on: BRIDGE_SPAN.on, along: (x, z) => 1 - BRIDGE_SPAN.tAt(x, z), ends: BRIDGE_SPAN.ends,
};

const GULLY_A = [8.4, -18.4], GULLY_B = [-5.6, -32.6];
const gBridge = makeSpanDeck(GULLY_A[0], GULLY_A[1], GULLY_B[0], GULLY_B[1], 2.9);
export { gBridge as GBRIDGE_SPAN };
export const GULLY_BRIDGE = {
  x: gBridge.x, z: gBridge.z, yaw: Math.atan2(gBridge.ux, gBridge.uz), length: gBridge.length,
  width: gBridge.width, on: gBridge.on, along: (x, z) => 1 - gBridge.tAt(x, z), ends: gBridge.ends,
};

const nightWalk = makeSpanDeck(-10.6, -40.2, -18.8, -40.6, 4.2);
export const NIGHT_SPAN = nightWalk;

const southCtrl = [];
for (let z = 96; z >= 16.6; z -= 3.0) southCtrl.push([pathX(z), z, 4.3]);
export const MAIN_SOUTH = makeRoute(southCtrl, 1.2);
export const DETOUR = makeRoute([[pathX(28), 28.2, 2.8], [7.4, 26.0, 2.0], [8.86, 22.6, 2.05], [8.0, 19.8, 2.0], [pathX(18.4), 18.5, 2.8]], 0.8);
export const MID_RIDGE = makeRoute([[pathX(3.2), 3.2, 3.5], [pathX(-6), -6, 3.5], [pathX(-13), -13, 3.6], [-1.8, -17.5, 2.8]], 0.9);
export const WEST_SHOULDER = makeRoute([[-1.8, -16.5, 2.8], [-2.7, -21.0, 1.95], [-2.8, -25.0, 1.75], [-2.95, -28.5, 1.75], [-4.0, -31.5, 1.9], [-6.8, -34.0, 2.2]], 0.7);
export const NORTH_DESCENT = makeRoute([[0, -95, 3.5], [0, -88, 3.2], [0, -75, 2.8], [0, -63, 2.8], [0, -59, 2.8], [-1, -52, 2.8], [-1, -48, 2.8], [-1.5, -43, 2.8], [-3.5, -40, 2.8], [-8.6, -34.5, 2.6]], 0.8);
export const EAST_RIDGE = makeRoute([[pathX(-10) + 1, -10, 3.0], [5.8, -17.5, 2.6], [5.8, -26.0, 2.5], [6.2, -34.0, 2.4], [4.5, -44.0, 2.5], [1.0, -54.0, 2.6], [0, -60.0, 2.8]], 0.9);

export const ROUTES = [MAIN_SOUTH, DETOUR, MID_RIDGE, WEST_SHOULDER, NORTH_DESCENT, EAST_RIDGE];
export const ROUTE_LIST = ROUTES;

export const SEED_PAD = { x: -2.8, z: -22.0, rx: 2.0, rz: 2.4 };
export const WIND2_PAD = { x: 4.8, z: 36, rx: 3.2, rz: 3.6 };
export const OVERLOOK_PAD = { x: 0.6, z: -2.0, rx: 4.6, rz: 3.4 };
export const BREAK_PIT = { x: pathX(22.6), z: 22.6, hw: 2.2, hd: 1.55 };
export const PLAZAS = [
  { x: pathX(38) + 0.8, z: 38, rx: 8.6, rz: 9.5 },    // 断碑雷火石坪（含风口二、断碑、焦土乱石）
  { x: pathX(68), z: 68, rx: 7.8, rz: 13.0 },        // 断碑岭南段风口道台坪（多路可散走）
  { x: pathX(17) - 0.4, z: 17.2, rx: 7.6, rz: 4.8 }, // 深涧南岸桥口坪
  { x: pathX(1.5) + 1.0, z: 1.2, rx: 7.8, rz: 5.2 }, // 深涧北岸望台坪
];

export const GULLY_BOX = { x: 0.275, z: -25.4, hw: 1.725, hd: 6.2 }; // x∈[-1.45,2.0]（已验证 86/86 全绿配置）

export function inPathBreak(x, z) {
  return rectSDF(BREAK_PIT.x, BREAK_PIT.z, BREAK_PIT.hw, BREAK_PIT.hd, x, z) < 0;
}
export function onEastLedge(x, z) {
  return routeSdf(DETOUR, x, z) < 0;
}
export function onOverlook(x, z) {
  return ellipseSdf(OVERLOOK_PAD, x, z) < 0;
}

// 路线包围盒预筛（外扩 12m：routeSdf 满足 1-Lipschitz，框外真实 SDF >= 12 - hw > 3.6，大于 vDrop 饱和阈值 5.2 之外的精确要求——
// 为确保 groundHeight 的 vDrop 在 oWalk ∈ [5.2, 12] 区间也零误差，统一外扩 12m 且框外返回 12 + hw_min 下界仍 > 5.2！）
const ROUTE_BB = ROUTES.map((r) => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, hwMin = Infinity, hwMax = 0;
  for (const p of r.points) {
    x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]);
    z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]);
    hwMin = Math.min(hwMin, p[2]); hwMax = Math.max(hwMax, p[2]);
  }
  const pad = 12;
  return { r, x0: x0 - hwMax - pad, x1: x1 + hwMax + pad, z0: z0 - hwMax - pad, z1: z1 + hwMax + pad, hwMin };
});
function fastRouteSdf(idx, x, z) {
  const b = ROUTE_BB[idx];
  if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return 8.0 + b.hwMin; // > 5.2 且 > 3.6，所有 sm() 均已饱和
  return routeSdf(b.r, x, z);
}

function baseLandSdf(x, z) {
  let d = 1e9;
  for (let i = 0; i < ROUTE_BB.length; i++) d = Math.min(d, fastRouteSdf(i, x, z));
  d = Math.min(d, ellipseSdf(SEED_PAD, x, z), ellipseSdf(WIND2_PAD, x, z), ellipseSdf(OVERLOOK_PAD, x, z));
  for (const p of PLAZAS) d = Math.min(d, ellipseSdf(p, x, z));
  d = Math.min(d, Math.hypot(x - DECK.x, z - DECK.z) - DECK.r);
  d = Math.min(d, ellipseSdf({ x: pathX(RAVINE_Z), z: 17.2, rx: 2.7, rz: 2.0 }, x, z), ellipseSdf({ x: pathX(RAVINE_Z), z: 2.8, rx: 2.7, rz: 2.0 }, x, z));
  d = Math.min(d, rectSDF(0, 92.5, 3.8, 2.0, x, z), rectSDF(0, -92.5, 3.8, 2.0, x, z));
  return d;
}
function baseWalkSdf(x, z) {
  let d = baseLandSdf(x, z);
  d = Math.min(d, spanRectSdf(nightWalk, x, z), spanRectSdf(gBridge, x, z), spanRectSdf(BRIDGE_SPAN, x, z));
  return d;
}
export const walkLandSdf = baseWalkSdf;

/** 石板古道铺装 SDF（主路只铺中心，两侧留土草路肩；北引路道全宽铺石板保证干净庄重） */
const PAVE_ROUTES = [[MAIN_SOUTH, 1.6], [MID_RIDGE, 0.9], [NORTH_DESCENT, 0.35], [EAST_RIDGE, 1.1]].map(([r, extra]) => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of r.points) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  return { r, extra, x0: x0 - 6, x1: x1 + 6, z0: z0 - 6, z1: z1 + 6 };
});
export function pavingSdf(x, z) {
  let d = 1e9;
  for (let i = 0; i < PAVE_ROUTES.length; i++) {
    const b = PAVE_ROUTES[i];
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) d = Math.min(d, routeSdf(b.r, x, z) + b.extra);
  }
  return d;
}

export function edgeOver(x, z) {
  let o = baseWalkSdf(x, z);
  o = Math.max(o, Math.abs(x) - 94.3, Math.abs(z) - 94.3);
  const pitD = rectSDF(BREAK_PIT.x, BREAK_PIT.z, BREAK_PIT.hw, BREAK_PIT.hd, x, z);
  if (pitD < 0) o = Math.max(o, -pitD);
  const gullyD = rectSDF(GULLY_BOX.x, GULLY_BOX.z, GULLY_BOX.hw, GULLY_BOX.hd, x, z);
  if (gullyD < 0 && !gBridge.on(x, z)) o = Math.max(o, -gullyD);
  if (Math.abs(z - RAVINE_Z) < 5.3 && signedPath(x, z) > -20 && signedPath(x, z) < 24) {
    if (!BRIDGE_SPAN.on(x, z)) o = Math.max(o, 5.3 - Math.abs(z - RAVINE_Z));
  }
  if (BRIDGE_SPAN.inner(x, z) || gBridge.inner(x, z) || nightWalk.inner(x, z)) o = Math.min(o, -0.35);
  return o;
}

function spineElev(z) { return 20.2 - 0.038 * z; }
const FLOOR_H = CLOUD_Y - 5.0;

export function groundHeight(x, z) {
  const oWalk = baseWalkSdf(x, z);
  const spine = spineElev(z);
  const n = (valueNoise2(x * 0.11, z * 0.11, 17) - 0.5) * 0.24;
  let h = spine + n;
  const rDeck = Math.hypot(x - DECK.x, z - DECK.z);
  const deckTop = 1 - sm(6.2, 8.4, rDeck);
  h = h * (1 - deckTop) + DECK_H * deckTop;

  const rightM = sm(9.2, 16.8, signedPath(x, z));
  const outsideTarget = FLOOR_H * (1 - rightM) + (spine + 11.5) * rightM;
  // oWalk <= 1.2 恒保持纯脊线高（与走面内噪声隔离），崖谷下切只在 1.2m 净距外开始 → 采样点周围格点同高、零插值误差
  const flatW = 1 - sm(1.2, 2.2, oWalk);
  h = (spine + n * 0) * flatW + h * (1 - flatW);
  const vDrop = sm(1.2, 6.0, Math.max(0, oWalk));
  h = h * (1 - vDrop) + outsideTarget * vDrop;

  const dzR = Math.abs(z - RAVINE_Z);
  const ravIn = (1 - sm(3.1, 4.7, dzR)) * sm(-22, -16, signedPath(x, z)) * (1 - sm(19, 25, signedPath(x, z)));
  h = h * (1 - ravIn) + (CLOUD_Y - 6.2) * ravIn;

  const wsR = routeSdf(WEST_SHOULDER, x, z);
  const wsW = 1 - sm(-0.2, 3.6, wsR);
  h = h * (1 - wsW) + (spineElev(z) + 0.25) * wsW;

  const gullyD = rectSDF(GULLY_BOX.x, GULLY_BOX.z, GULLY_BOX.hw, GULLY_BOX.hd, x, z);
  // gm 下切只作用在 gullyD < -0.8（比 edgeOver<=0 沟线退进沟内 0.8m，沟沿外 0.8m 全为纯平路肩）
  const gm = Math.max(0, Math.min(1, (-0.8 - gullyD) / 2.4));
  h = h * (1 - gm) + 3.2 * gm;
  return h;
}

// 跨涧主索桥模型（suspension-footbridge.glb）烘焙后桥板曲线参数：
// 模型 min.y=0，桥板局部高度 y = bridgeModelLocalY(lzRaw)，按 B_SY 缩放后加 B_IT_Y 精确得到世界桥面高度。
export const B_IT_Y = 20.26;
export const B_SY = 0.68;
export const B_SZ = 17.2 / 27.92;
export const B_SX = 1.36; // 扶手内侧净宽 1.14*2 * 1.36 ≈ 3.10m（护栏内沿 ±1.55m，与两侧护栏碰撞内沿一致）

function bridgeModelLocalY(lzRaw) {
  const a = Math.abs(lzRaw);
  if (a <= 12.6) return 0.2 + 0.63 * (1 - (a / 12.8) ** 2);
  if (a <= 13.96) return 0.2 * (13.96 - a) / (13.96 - 12.6);
  return 0;
}

// nightWalk 栈道西段水平桥面高（略高于全段非桥地面，防地形网格穿出木板）
export const NIGHT_WALK_Y = 21.98;

function rawSpanDeckCurveY(deck, x, z, lift = 0.16) {
  const t = deck.tAt(x, z);
  const [, az] = deck.ends[0], [, bz] = deck.ends[1];
  const ya = spineElev(az), yb = spineElev(bz);
  return ya + (yb - ya) * t + lift * Math.sin(Math.PI * t);
}

export function bridgeSurfaceY(kind, x, z) {
  if (kind === 'night') {
    // 从听风台 DECK_H 平滑抬到栈道西段 NIGHT_WALK_Y，并与非桥地面保持 +4cm 安全余量
    const [ax, az] = nightWalk.ends[0], [bx, bz] = nightWalk.ends[1];
    const t = nightWalk.tAt(x, z);
    const base = DECK_H + (NIGHT_WALK_Y - DECK_H) * Math.min(1, t * 1.4);
    const gh = groundHeight(x, z);
    void ax; void az; void bx; void bz;
    return Math.max(base, gh + 0.04);
  }
  const deck = kind === 'gully' ? gBridge : BRIDGE_SPAN;
  const curve = kind === 'main' ? (B_IT_Y + B_SY * bridgeModelLocalY((z - RAVINE_Z) / B_SZ)) : rawSpanDeckCurveY(deck, x, z, 0.16);
  return Math.max(curve, groundHeight(x, z) + 0.04);
}

export function bridgeEnds() {
  return [
    groundHeight(BRIDGE_SPAN.ends[0][0], BRIDGE_SPAN.ends[0][1]),
    groundHeight(BRIDGE_SPAN.ends[1][0], BRIDGE_SPAN.ends[1][1]),
  ];
}
export function gullyBridgeEnds() {
  return [
    terrainHeight(gBridge.ends[0][0], gBridge.ends[0][1]),
    terrainHeight(gBridge.ends[1][0], gBridge.ends[1][1]),
  ];
}

export const SPANS = { main: BRIDGE_SPAN, gully: gBridge, night: nightWalk };
export const SURFACES = {
  main: (x, z) => bridgeSurfaceY('main', x, z),
  gully: (x, z) => bridgeSurfaceY('gully', x, z),
  night: (x, z) => bridgeSurfaceY('night', x, z),
};

export function terrainHeight(x, z) {
  // 桥面严格走桥板函数（与视觉桥板顶面同一条公式）；非桥地面严格等于 groundHeight
  if (BRIDGE_SPAN.on(x, z)) return bridgeSurfaceY('main', x, z);
  if (gBridge.on(x, z)) return bridgeSurfaceY('gully', x, z);
  if (nightWalk.on(x, z)) return bridgeSurfaceY('night', x, z);
  return groundHeight(x, z);
}

export function isBridge(x, z) {
  return BRIDGE_SPAN.on(x, z) || gBridge.on(x, z) || nightWalk.on(x, z);
}

export function terrainNormal(x, z, eps = 0.5) {
  return normalFrom(terrainHeight, x, z, eps || 0.5);
}

export function holdOnRidge() { return null; }

export const GRID_X = gridAxis([[-128, 5], [-100, 2.6], [-32, 1.6], [-28, 0.6], [28, 0.6], [32, 1.6], [100, 2.6], [128, 5]]);
export const GRID_Z = gridAxis([[-128, 5], [-98, 2.4], [-95, 0.6], [95, 0.6], [98, 2.4], [128, 5]]);
export const GRID = GRID_X;
