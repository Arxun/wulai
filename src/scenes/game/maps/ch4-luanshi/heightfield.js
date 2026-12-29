import { smoothstep, pushInside, gridAxis } from '../kit/terrain';
import { makeRoute, routeSdf, ellipseSdf } from '../kit/ch5Network';
import { makePathX } from '../kit/ridge';
import { valueNoise2 } from '../../../../lib/math/noise';
import { normalFrom } from '../normal';

/**
 * 第四章 · 乱石坡 纯高度与边线（不 import three / 场景，Node 可直接导入）。
 * 规则：可走地面（edgeOver <= 0）是平滑连续的脊面与圆石台；只有边线之外（edgeOver > 0 的不可走崖谷）
 * 才平滑跌落进云海或抬成右侧山壁——消除旧版 riseCliff 台阶跳变与网格三角跨坎悬空误差。
 * 深涧干谷（z≈0）只能由跨涧石桥 L_BRIDGE 通过（断崖只从桥上过）；桥面曲线由同一 lBridgeSurfaceY 提供给视觉桥板。
 */

export const MAP_SIZE = 240;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 28;
export const SPAWN = [0, 108];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.26;
export const SPAWN_DIST = 7.4;
export const CLOUD_Y = 8.2;

export const pathX = makePathX({ half: HALF, amp: 5.6, freq: 0.034, phase: 0.4, drift: 3.4 });
export const pathDist = (x, z) => Math.abs(x - pathX(z));
export const signedPath = (x, z) => x - pathX(z);

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const sm = (a, b, x) => smoothstep(a, b, x);

function makeSpanDeck(ax, az, bx, bz, width) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  return {
    x: (ax + bx) / 2, z: (az + bz) / 2, yaw: Math.atan2(dx, dz), length: len, width, ux, uz,
    tAt: (px, pz) => clamp01(((px - ax) * ux + (pz - az) * uz) / len),
    on: (px, pz) => {
      const t = ((px - ax) * ux + (pz - az) * uz) / len;
      if (t < 0 || t > 1) return false;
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

export const L_RAVINE_Z = 0;
const lBridgeSpan = makeSpanDeck(pathX(6.0), 6.0, pathX(-6.0), -6.0, 4.2);
/** 乱石坡跨深涧石桥参数（Scene 画石板桥时读同一组 ends/width 与 lBridgeDeckY） */
export const L_BRIDGE = {
  x: lBridgeSpan.x, z: lBridgeSpan.z, yaw: lBridgeSpan.yaw, length: lBridgeSpan.length, width: lBridgeSpan.width,
  ends: lBridgeSpan.ends, on: lBridgeSpan.on,
};

// 多路回环路网：主脊 + 东环大环线（绕白棱石台与山神小龛）+ 北段东支环 + 四个观景支台
const mainCtrl = [];
for (let z = 117; z >= -117; z -= 6.0) mainCtrl.push([pathX(z), z, 3.45]);
export const MAIN_ROUTE = makeRoute(mainCtrl, 1.0);

export const EAST_LOOP = makeRoute([
  [pathX(80) + 2.5, 80, 3.0],
  [pathX(76) + 6.0, 75, 2.3],
  [pathX(66) + 8.6, 66, 2.3],
  [pathX(56) + 9.0, 56, 2.3],
  [pathX(46) + 8.6, 46, 2.3],
  [pathX(38) + 6.2, 38, 2.3],
  [pathX(32) + 2.0, 32, 3.0],
], 1.0);

export const MID_LOOP = makeRoute([
  [pathX(-18) + 2.2, -18, 2.8],
  [pathX(-26) + 6.6, -26, 2.2],
  [pathX(-38) + 8.2, -38, 2.2],
  [pathX(-50) + 7.2, -50, 2.2],
  [pathX(-60) + 2.4, -60, 2.8],
], 1.0);

export const ROUTES = [MAIN_ROUTE, EAST_LOOP, MID_LOOP];
export const ROUTE_LIST = ROUTES;

// 多片摊开的乱石坡台地（与主路、东环、北内环融合成大片可走坡地：不再是窄条走到尾）
export const PLAZAS = [
  { x: pathX(90) - 1.2, z: 90, rx: 8.6, rz: 11.5 },   // 回望石南坪（俯瞰不见村）
  { x: pathX(58) + 2.2, z: 58, rx: 9.8, rz: 14.0 },   // 东环内院白棱乱石大坪（含小祠、风口、石群）
  { x: pathX(12) + 1.2, z: 12, rx: 8.4, rz: 7.2 },    // 深涧南岸石刻乱石坪（CARVE）
  { x: pathX(-11) + 0.8, z: -11, rx: 8.4, rz: 7.4 },  // 深涧北岸石坪
  { x: pathX(-36) + 2.2, z: -36, rx: 9.8, rz: 12.5 }, // 下山旧路标与北内环大坪
  { x: pathX(-82) - 0.5, z: -82, rx: 8.4, rz: 11.0 }, // 北段风口大石滩
];

export const PADS = {
  look: { x: -4.6, z: 86, rx: 3.3, rz: 4.4 },
  wind1: { x: -3.9, z: 58, rx: 3.7, rz: 4.4 },
  carve: { x: 5.8, z: 12, rx: 3.2, rz: 4.6 },
  sign: { x: -4.5, z: -36, rx: 3.4, rz: 4.6 },
};

// 路线包围盒预筛：结果与 routeSdf 完全一致，减少无关长折线循环
const ROUTE_BBOX = ROUTES.map((r) => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, hw = 0;
  for (const p of r.points) {
    x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]);
    z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]);
    hw = Math.max(hw, p[2]);
  }
  return { r, x0: x0 - hw - 18, x1: x1 + hw + 18, z0: z0 - hw - 18, z1: z1 + hw + 18 };
});

function fastRouteSdf(entry, x, z) {
  if (x < entry.x0 || x > entry.x1 || z < entry.z0 || z > entry.z1) return 999;
  return routeSdf(entry.r, x, z);
}

export function walkLandSdf(x, z) {
  let d = 1e9;
  for (let i = 0; i < ROUTE_BBOX.length; i++) {
    const v = fastRouteSdf(ROUTE_BBOX[i], x, z);
    if (v < d) d = v;
  }
  d = Math.min(d, ellipseSdf(PADS.look, x, z), ellipseSdf(PADS.wind1, x, z), ellipseSdf(PADS.carve, x, z), ellipseSdf(PADS.sign, x, z));
  for (const p of PLAZAS) d = Math.min(d, ellipseSdf(p, x, z));
  d = Math.min(d, spanRectSdf(lBridgeSpan, x, z));
  d = Math.min(d, rectSDF(0, 113.0, 4.2, 1.8, x, z), rectSDF(0.1, -113.0, 4.2, 1.8, x, z));
  return d;
}

export function edgeOver(x, z) {
  let o = walkLandSdf(x, z);
  o = Math.max(o, Math.abs(x) - 114.5, Math.abs(z) - 114.5);
  if (Math.abs(z - L_RAVINE_Z) < 3.3 && Math.abs(x) < 32) {
    if (!lBridgeSpan.on(x, z)) o = Math.max(o, 3.3 - Math.abs(z - L_RAVINE_Z));
  }
  if (lBridgeSpan.inner(x, z)) o = Math.min(o, -0.35);
  return o;
}

export function spineElev(z) {
  return 18.4 - 0.042 * z;
}
const FLOOR_H = CLOUD_Y - 4.5;

/** 非桥地面高度（供 GridGround 与 groundHeight 逻辑）；可走区平滑，崖谷平滑跌落。 */
export function groundHeight(x, z) {
  const o = walkLandSdf(x, z);
  const spine = spineElev(z);
  const n = (valueNoise2(x * 0.1, z * 0.1, 11) - 0.5) * 0.26;
  const walkW = 1 - sm(0.0, 1.1, o); // o <= 0 恒为 1（纯 spine 线性场，网格零插值误差）
  let h = (spine + n) * (1 - walkW) + spine * walkW;

  const rightM = sm(9.5, 16.5, signedPath(x, z));
  const outsideTarget = FLOOR_H * (1 - rightM) + (spine + 12.0) * rightM;
  const vDrop = sm(0.02, 4.4, Math.max(0, o));
  h = h * (1 - vDrop) + outsideTarget * vDrop;

  const dz = Math.abs(z - L_RAVINE_Z);
  const ravIn = (1 - sm(1.9, 3.3, dz)) * (1 - sm(20, 28, Math.abs(x)));
  h = h * (1 - ravIn) + (CLOUD_Y - 5.5) * ravIn;

  const rwOut = sm(11.5, 16.5, signedPath(x, z)) * sm(0.02, 1.8, Math.max(0, o));
  h = h * (1 - rwOut) + (spine + 11.0) * rwOut;

  return h;
}

/** 桥面顶面曲线（视觉石板桥与 terrainHeight 共用，板顶与脚底严丝合缝）。 */
export function lBridgeDeckY(x, z) {
  const t = lBridgeSpan.tAt(x, z);
  const [ax, az] = lBridgeSpan.ends[0], [bx, bz] = lBridgeSpan.ends[1];
  const ya = groundHeight(ax, az + 1.6), yb = groundHeight(bx, bz - 1.6);
  const curve = ya + (yb - ya) * t + 0.12 * Math.sin(Math.PI * t);
  return Math.max(curve, groundHeight(x, z) + 0.04);
}

export function isBridge(x, z) {
  return lBridgeSpan.on(x, z);
}

export function terrainHeight(x, z) {
  if (lBridgeSpan.on(x, z)) return lBridgeDeckY(x, z);
  return groundHeight(x, z);
}

export function terrainNormal(x, z, eps = 0.5) {
  return normalFrom(terrainHeight, x, z, eps || 0.5);
}

export const GRID_X = gridAxis([[-148, 5], [-122, 3.0], [-30, 2.2], [-24, 0.8], [26, 0.8], [32, 2.2], [122, 3.0], [148, 5]]);
export const GRID_Z = gridAxis([[-148, 5], [-120, 2.4], [-116, 0.8], [116, 0.8], [120, 2.4], [148, 5]]);
export const GRID = GRID_X;

/** 供碰撞与放置模块共用边界钳制。 */
/** 石板古道铺装 SDF（比可走路窄约 1.5m，两侧露出土草路肩，更有山野古道质感）。 */
const PAVE_BB = ROUTES.map((r) => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of r.points) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  return { r, x0: x0 - 4.5, x1: x1 + 4.5, z0: z0 - 4.5, z1: z1 + 4.5 };
});
export function pavingSdf(x, z) {
  let d = 1e9;
  for (let i = 0; i < PAVE_BB.length; i++) {
    const b = PAVE_BB[i];
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) d = Math.min(d, routeSdf(b.r, x, z) + 1.35);
  }
  return d;
}

export function pushInsideWalkable(x, z) {
  return pushInside(edgeOver, { x, z }, 0.0);
}
