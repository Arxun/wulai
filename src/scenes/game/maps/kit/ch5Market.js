import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';
import { hash3 } from '../../../../lib/math/random';

/**
 * 第五章·云海夜市的程序化低模件：木栈、平台、摊位、栏杆、招牌。
 * 全部顶点色 + 平面着色，跟项目里其它地图一个材质口径。
 */

export const MARKET_COLORS = {
  woodDark: '#33251c',
  wood: '#55402f',
  woodLight: '#7a5f45',
  woodPale: '#a4865f',
  plankA: '#604a37',
  plankB: '#52402f',
  plankC: '#6b543d',
  plankD: '#473727',
  paper: '#d7c8a3',
  paperDim: '#b5a37c',
  iron: '#292827',
  ceramic: '#6d6152',
  ceramicDark: '#453d34',
  ember: '#c96737',
  gold: '#b89555',
};

export const STALL_CLOTHS = ['#6f3d33', '#3e4c59', '#7a6244', '#495545', '#5c4a5c', '#7b4b3a'];

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** 一个非索引、带顶点色的盒子。旋转用欧拉角 rx / ry / rz。 */
export function boxPart(w, h, d, color, x, y, z, { rx = 0, ry = 0, rz = 0 } = {}) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (rx || ry || rz) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(_e.set(rx, ry, rz)));
  }
  g.translate(x, y, z);
  return paintSolid(g, color);
}

export function cylPart(rTop, rBot, h, seg, color, x, y, z, { rx = 0, ry = 0, rz = 0 } = {}) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg).toNonIndexed();
  if (rx || ry || rz) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(_e.set(rx, ry, rz)));
  }
  g.translate(x, y, z);
  return paintSolid(g, color);
}

export function ballPart(r, color, x, y, z, scale = [1, 1, 1]) {
  const g = new THREE.IcosahedronGeometry(r, 0);
  const out = g.index ? g.toNonIndexed() : g;
  out.scale(scale[0], scale[1], scale[2]);
  out.translate(x, y, z);
  return paintSolid(out, color);
}

export function mergePainted(parts, seed = 1, amount = 0.055) {
  if (!parts.length) return new THREE.BufferGeometry();
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  applyFaceTint(g, amount, seed);
  g.computeVertexNormals();
  return g;
}

function hash01(a, b, seed = 1) {
  return hash3(a, b, seed, seed + 1);
}

function shadeHex(hex, k) {
  return '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
}

/**
 * 沿一条 [x, z, 半宽] 折线铺木栈。返回一块合并网格。
 * options:
 *   yAt(x,z)       地面高度（栈面会在其上加 surface）
 *   surface        栈面离地高度，默认 0.07
 *   stiltDepth     栈板下面立柱插入云里的深度；0 不建立柱
 *   posts          { every: 4, size: 0.15 }  立柱，按折线点序号
 *   rails          [-1, 1] 任一侧加栏杆；1 是折线方向右侧，-1 左侧
 *   railEvery      每隔几个折线点一根柱
 *   railH          栏杆高
 *   plank          每块板大概多宽（只影响颜色分列）
 */
export function buildBoardwalk(points, {
  yAt,
  surface = 0.07,
  stiltDepth = 0,
  posts = null,
  rails = [],
  railEvery = 4,
  railH = 0.78,
  railGaps = [],
  railTrim = [0, 1],
  railOpen = null,
  plank = 0.72,
  seed = 1,
} = {}) {
  if (!points || points.length < 2) return new THREE.BufferGeometry();
  const inRailGap = (side, z) => railGaps.some((g) => (g.side == null || g.side === side)
    && z >= Math.min(g.from, g.to) && z <= Math.max(g.from, g.to));
  const pos = [];
  const col = [];
  const uv = [];
  const parts = [];
  const palette = [MARKET_COLORS.plankA, MARKET_COLORS.plankB, MARKET_COLORS.plankC];
  const c = new THREE.Color();
  const trimAt = [0];
  for (let i = 1; i < points.length; i++) {
    trimAt.push(trimAt[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const trimTotal = trimAt[trimAt.length - 1] || 1;
  const inTrim = (t) => t >= railTrim[0] && t <= railTrim[1];

  // 每个折点的斜接法线：相邻两段共用同一组边点，弯道不裂口
  const jointNormals = [];
  const joints = points.map((p, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    const nx = -tz;
    const nz = tx;
    let miter = 1;
    if (i > 0 && i < points.length - 1) {
      const ax = p[0] - prev[0];
      const az = p[1] - prev[1];
      const al = Math.hypot(ax, az) || 1;
      const bx = next[0] - p[0];
      const bz = next[1] - p[1];
      const bl = Math.hypot(bx, bz) || 1;
      const n1x = -az / al;
      const n1z = ax / al;
      const n2x = -bz / bl;
      const n2z = bx / bl;
      const dot = nx * n1x + nz * n1z;
      miter = 1 / Math.max(0.55, Math.min(1, Math.abs(dot)));
      const sumx = n1x + n2x;
      const sumz = n1z + n2z;
      const sl = Math.hypot(sumx, sumz) || 1;
      jointNormals[i] = [sumx / sl, sumz / sl];
    }
    return { nx, nz, miter };
  });
  for (let i = 0; i < points.length; i++) {
    if (!jointNormals[i]) jointNormals[i] = [joints[i].nx, joints[i].nz];
  }

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    const tx = dx / len;
    const tz = dz / len;
    const nx = -tz;
    const nz = tx;
    const wa = a[2];
    const wb = b[2];
    const ya = yAt(a[0], a[1]) + surface;
    const yb = yAt(b[0], b[1]) + surface;
    const [anx, anz] = jointNormals[i];
    const [bnx, bnz] = jointNormals[i + 1];
    const am = joints[i].miter;
    const bm = joints[i + 1].miter;
    // 1) 深木色垫层整板（在板缝下 3cm，露出深色缝隙，不用受光随机色差）
    const uy = -0.028;
    const q0 = [a[0] - anx * wa * am, ya + uy, a[1] - anz * wa * am];
    const q1 = [a[0] + anx * wa * am, ya + uy, a[1] + anz * wa * am];
    const q2 = [b[0] + bnx * wb * bm, yb + uy, b[1] + bnz * wb * bm];
    const q3 = [b[0] - bnx * wb * bm, yb + uy, b[1] - bnz * wb * bm];
    c.set('#2e231a');
    for (const tri of [q0, q1, q2, q0, q2, q3]) {
      pos.push(tri[0], tri[1], tri[2]);
      col.push(c.r, c.g, c.b);
    }
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    // 2) 横铺木板（沿路方向逐条排板，3cm 板缝 + 3.4cm 板厚，整条板统一色差不再对角劈色）
    const pitch = plank ? plank * 0.52 : 0.38;
    const nPlanks = Math.max(2, Math.round(len / pitch));
    const deckYaw = Math.atan2(dx, dz);
    for (let k = 0; k < nPlanks; k++) {
      const u = (k + 0.5) / nPlanks;
      const cx = a[0] + dx * u;
      const cz = a[1] + dz * u;
      const mm = am + (bm - am) * u;
      const wWidth = Math.max(0.5, 2 * (wa + (wb - wa) * u) * mm - 0.04);
      const pd = Math.max(0.08, (len / nPlanks) - 0.035);
      const yTop = ya + (yb - ya) * u + 0.006;
      const kh = hash01(i * 17 + k, k * 31 + seed, seed + 7);
      const base = palette[(i + k) % palette.length];
      c.set(base).multiplyScalar(0.9 + kh * 0.2);
      parts.push(boxPart(wWidth, 0.034, pd, c.getHex(), cx, yTop - 0.017, cz, { ry: deckYaw }));
    }
    // 两侧边梁
    const beamLen = len;
    const yaw = Math.atan2(dx, dz);
    for (const side of [-1, 1]) {
      const hA = (side < 0 ? wa : wb);
      const mx = (a[0] + b[0]) / 2 + nx * ((wa + wb) / 2) * side;
      const mz = (a[1] + b[1]) / 2 + nz * ((wa + wb) / 2) * side;
      parts.push(boxPart(0.1, 0.24, beamLen + 0.04, MARKET_COLORS.woodDark, mx, (ya + yb) / 2 - 0.14, mz, { ry: yaw }));
    }
    // 栏杆横梁（每段）
    for (const side of rails) {
      const mx = (a[0] + b[0]) / 2 + nx * ((wa + wb) / 2) * side;
      const mz = (a[1] + b[1]) / 2 + nz * ((wa + wb) / 2) * side;
      if (inRailGap(side, (a[1] + b[1]) / 2)) continue;
      if (!inTrim(((trimAt[i] || 0) + (trimAt[i + 1] || trimTotal)) / 2 / trimTotal)) continue;
      if (railOpen?.(mx + nx * side * 0.55, mz + nz * side * 0.55)) continue;
      const baseY = (ya + yb) / 2;
      parts.push(boxPart(0.07, 0.07, beamLen, MARKET_COLORS.woodDark, mx, baseY + railH, mz, { ry: yaw }));
      parts.push(boxPart(0.05, 0.055, beamLen, MARKET_COLORS.wood, mx, baseY + railH * 0.55, mz, { ry: yaw }));
    }
  }
  // 栈面
  const deck = new THREE.BufferGeometry();
  deck.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  deck.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  deck.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  deck.computeVertexNormals();
  parts.push(deck);

  // 支撑立柱
  const every = posts?.every ?? 4;
  const ps = posts?.size ?? 0.16;
  if (stiltDepth > 0 && every > 0) {
    for (let i = 0; i < points.length; i += every) {
      const p = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const y = yAt(p[0], p[1]);
      for (const side of [-1, 1]) {
        const x = p[0] + nx * p[2] * side * 0.92;
        const z = p[1] + nz * p[2] * side * 0.92;
        parts.push(boxPart(ps, stiltDepth + surface, ps, MARKET_COLORS.woodDark, x, y - stiltDepth / 2 + surface / 2, z));
      }
    }
  }
  // 栏杆立柱
  for (const side of rails) {
    for (let i = 0; i < points.length; i += railEvery) {
      const p = points[i];
      if (inRailGap(side, p[1])) continue;
      if (!inTrim((trimAt[i] || 0) / trimTotal)) continue;
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const y = yAt(p[0], p[1]) + surface;
      const x = p[0] + nx * p[2] * side * 0.98;
      const z = p[1] + nz * p[2] * side * 0.98;
      if (railOpen?.(x + nx * side * 0.55, z + nz * side * 0.55)) continue;
      parts.push(boxPart(0.12, railH + 0.18, 0.12, MARKET_COLORS.woodDark, x, y + (railH + 0.18) / 2 - 0.02, z));
    }
  }
  return mergePainted(parts, seed, 0);
}

const c2 = new THREE.Color();

/** 椭圆木台（云海边栈台、小广场）。沿 Z 一行行铺板，按椭圆裁边。 */
export function buildPlatform({ x, z, rx, rz, y, seed = 1, row = 0.4 }) {
  const parts = [];
  const rows = Math.max(4, Math.ceil((rz * 2) / row));
  for (let i = 0; i < rows; i++) {
    const t = ((i + 0.5) / rows) * 2 - 1;
    const dz = t * rz;
    const half = rx * Math.sqrt(Math.max(0, 1 - (dz / rz) ** 2)) - 0.06;
    if (half < 0.18) continue;
    const base = i % 3 === 0 ? MARKET_COLORS.plankB : i % 2 ? MARKET_COLORS.plankC : MARKET_COLORS.plankA;
    c2.set(base).multiplyScalar(0.92 + hash01(i, seed, 3) * 0.16);
    parts.push(boxPart(half * 2, 0.075, row - 0.035, c2.getHex(), x, y + 0.045, z + dz));
  }
  // 外圈梁
  const rimSeg = 18;
  for (let i = 0; i < rimSeg; i++) {
    const a0 = (i / rimSeg) * Math.PI * 2;
    const a1 = ((i + 1) / rimSeg) * Math.PI * 2;
    const x0 = x + Math.cos(a0) * (rx - 0.12);
    const z0 = z + Math.sin(a0) * (rz - 0.12);
    const x1 = x + Math.cos(a1) * (rx - 0.12);
    const z1 = z + Math.sin(a1) * (rz - 0.12);
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    const len = Math.hypot(x1 - x0, z1 - z0);
    parts.push(boxPart(0.16, 0.22, len + 0.05, MARKET_COLORS.woodDark, mx, y - 0.1, mz, { ry: Math.atan2(x1 - x0, z1 - z0) }));
  }
  return mergePainted(parts, seed, 0.012);
}

/** 矩形木台（入口 / 街口小平台）。yaw 绕 Y 旋转。 */
export function buildRectDeck({ x, z, w, d, y, yaw = 0, seed = 1 }) {
  const parts = [];
  const n = Math.max(2, Math.round(d / 0.45));
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  for (let i = 0; i < n; i++) {
    const lz = ((i + 0.5) / n - 0.5) * d;
    const px = x + s * lz;
    const pz = z + c * lz;
    const base = i % 2 ? MARKET_COLORS.plankB : MARKET_COLORS.plankA;
    c2.set(base).multiplyScalar(0.92 + hash01(i, seed, 9) * 0.16);
    parts.push(boxPart(w, 0.075, d / n - 0.03, c2.getHex(), px, y + 0.045, pz, { ry: yaw }));
  }
  return mergePainted(parts, seed, 0.012);
}

/** 椭圆台边上的矮木栏（留一个入口缺口）。角度从 +X 起算。 */
export function buildRimRail({ x, z, rx, rz, y, from = 0, gap = 0, posts = 18 }) {
  const parts = [];
  if (!gap) gap = 0.9;
  const total = Math.PI * 2 - gap;
  const start = from + gap / 2;
  for (let i = 0; i < posts; i++) {
    const a = start + (total * i) / (posts - 1);
    const px = x + Math.cos(a) * (rx - 0.28);
    const pz = z + Math.sin(a) * (rz - 0.28);
    parts.push(boxPart(0.12, 1.0, 0.12, MARKET_COLORS.woodDark, px, y + 0.5, pz));
    if (i < posts - 1) {
      const a2 = start + (total * (i + 1)) / (posts - 1);
      const x2 = x + Math.cos(a2) * (rx - 0.28);
      const z2 = z + Math.sin(a2) * (rz - 0.28);
      const len = Math.hypot(x2 - px, z2 - pz);
      const yaw = Math.atan2(x2 - px, z2 - pz);
      parts.push(boxPart(0.07, 0.075, len, MARKET_COLORS.woodDark, (px + x2) / 2, y + 0.98, (pz + z2) / 2, { ry: yaw }));
      parts.push(boxPart(0.05, 0.05, len, MARKET_COLORS.wood, (px + x2) / 2, y + 0.56, (pz + z2) / 2, { ry: yaw }));
    }
  }
  return mergePainted(parts, 17, 0.06);
}

/** 摊位的局部尺寸：宽沿 X，前脸朝 +Z。 */
export const STALL_SIZE = { w: 3.2, d: 2.0, h: 2.45 };

function stallGoods(kind, parts) {
  const C = MARKET_COLORS;
  const top = 0.86;
  if (kind === 'soup') {
    parts.push(boxPart(0.72, 0.17, 0.62, C.ceramicDark, -0.55, 0.71, 0.58));
    parts.push(cylPart(0.34, 0.3, 0.28, 10, C.iron, -0.55, 0.96, 0.58));
    parts.push(cylPart(0.36, 0.36, 0.035, 10, '#4a4643', -0.55, 1.11, 0.58));
    parts.push(cylPart(0.035, 0.04, 0.5, 5, C.woodLight, -0.35, 1.24, 0.58, { rz: 0.25 }));
    for (let i = 0; i < 4; i++) parts.push(cylPart(0.09, 0.07, 0.055, 7, C.paper, 0.35 + i * 0.22, top + 0.03, 0.5 + (i % 2) * 0.14));
    parts.push(cylPart(0.1, 0.08, 0.07, 7, C.ceramic, 0.92, top + 0.04, 0.62));
    parts.push(cylPart(0.1, 0.08, 0.07, 7, C.ceramic, 0.92, top + 0.12, 0.62));
    parts.push(boxPart(0.42, 0.26, 0.38, C.wood, 1.05, 0.13, -0.1));
  } else if (kind === 'paper') {
    for (let i = 0; i < 6; i++) {
      const x = -1.15 + i * 0.46;
      parts.push(boxPart(0.22, 0.34 + (i % 2) * 0.1, 0.015, i % 2 ? C.paper : C.paperDim, x, 1.86 - (i % 2) * 0.05, 1.04));
      parts.push(boxPart(0.012, 0.12, 0.012, C.woodDark, x, 2.1, 1.04));
    }
    for (let i = 0; i < 5; i++) parts.push(boxPart(0.3, 0.05, 0.2, i % 2 ? C.paper : '#e2d6b8', -0.9 + i * 0.22, top + 0.03 + i * 0.045, 0.48));
    parts.push(ballPart(0.18, C.ceramicDark, 0.92, 0.95, 0.55, [1, 0.9, 1]));
    parts.push(boxPart(0.4, 0.3, 0.36, C.wood, -1.02, 0.15, -0.08));
  } else if (kind === 'lantern') {
    // 摊上立个小灯架，灯本身由场景里的发光灯实例另画
    parts.push(boxPart(0.08, 1.55, 0.08, C.woodDark, -1.05, 1.64, 0.72));
    parts.push(boxPart(0.08, 1.55, 0.08, C.woodDark, 1.05, 1.64, 0.72));
    parts.push(boxPart(2.2, 0.06, 0.06, C.woodDark, 0, 2.38, 0.72));
    for (const x of [-0.65, 0, 0.65]) parts.push(cylPart(0.015, 0.015, 0.35, 4, C.woodDark, x, 2.18, 0.72));
    parts.push(boxPart(0.5, 0.35, 0.4, C.wood, 0.92, 0.18, -0.2));
    parts.push(cylPart(0.11, 0.09, 0.2, 7, C.ceramic, -0.9, top + 0.1, 0.55));
    parts.push(boxPart(0.42, 0.05, 0.26, C.paperDim, 0.35, top + 0.03, 0.55));
  } else if (kind === 'sui') {
    // 后排两只小木签匣（不与前排放置的「三岁/七岁…」木牌穿插）
    for (const bx of [-0.82, 0.12]) {
      parts.push(boxPart(0.38, 0.13, 0.22, C.woodDark, bx, top + 0.065, 0.32));
      for (let j = 0; j < 5; j++) {
        parts.push(boxPart(0.022, 0.15 + (j % 2) * 0.04, 0.022, j % 2 ? C.woodPale : C.paperDim, bx - 0.12 + j * 0.06, top + 0.16, 0.32, { rz: (j - 2) * 0.05 }));
      }
    }
    for (let i = 0; i < 3; i++) parts.push(boxPart(0.34, 0.025, 0.24, C.paper, 0.55 + (i % 2) * 0.15, top + 0.03 + i * 0.03, 0.48 + (i % 2) * 0.1, { ry: (i - 1) * 0.25 }));
    parts.push(ballPart(0.16, C.ceramicDark, -1.03, 0.93, 0.52));
    parts.push(boxPart(0.44, 0.32, 0.38, C.woodDark, 1.05, 0.16, -0.18));
  } else if (kind === 'cloth') {
    for (let i = 0; i < 5; i++) parts.push(boxPart(0.55, 0.14, 0.3, i % 2 ? '#5d4f5c' : '#6b453a', -0.9 + i * 0.36, top + 0.08 + (i % 2) * 0.05, 0.54));
    parts.push(ballPart(0.22, C.ceramic, -0.98, 0.97, 0.48, [1, 1.1, 1]));
    parts.push(boxPart(0.5, 0.36, 0.42, C.wood, 1.02, 0.18, -0.15));
  } else {
    for (let i = 0; i < 3; i++) parts.push(cylPart(0.1, 0.085, 0.2, 7, C.ceramicDark, -0.9 + i * 0.3, top + 0.1, 0.55 + (i % 2) * 0.1));
    parts.push(boxPart(0.55, 0.38, 0.42, C.wood, 0.85, 0.19, -0.14));
  }
}

/** 一个带棚摊位。kind: sul/paper/lantern/soup/cloth/basic */
export function buildStall(kind = 'basic', clothColor = STALL_CLOTHS[0], seed = 1) {
  const C = MARKET_COLORS;
  const { w: W, d: D } = STALL_SIZE;
  const parts = [];
  // 立柱
  for (const x of [-W / 2 + 0.18, W / 2 - 0.18]) {
    parts.push(boxPart(0.14, 2.32, 0.14, C.woodDark, x, 1.16, -D / 2 + 0.14));
    parts.push(boxPart(0.14, 2.08, 0.14, C.woodDark, x, 1.04, D / 2 - 0.14));
  }
  // 顶横梁
  parts.push(boxPart(W, 0.12, 0.12, C.woodDark, 0, 2.2, -D / 2 + 0.14));
  parts.push(boxPart(W, 0.1, 0.1, C.woodDark, 0, 2.02, D / 2 - 0.14));
  // 布棚，前低后高
  parts.push(boxPart(W + 0.38, 0.065, D + 0.18, clothColor, 0, 2.33, 0.02, { rx: 0.14 }));
  parts.push(boxPart(W + 0.38, 0.2, 0.055, shadeHex(clothColor, 0.8), 0, 2.07, D / 2 + 0.08));
  parts.push(boxPart(0.055, 0.24, D + 0.08, shadeHex(clothColor, 0.84), W / 2 + 0.19, 2.11, 0.02));
  parts.push(boxPart(0.055, 0.24, D + 0.08, shadeHex(clothColor, 0.84), -W / 2 - 0.19, 2.11, 0.02));
  // 柜台
  parts.push(boxPart(W - 0.32, 0.78, 0.62, C.wood, 0, 0.39, 0.58));
  parts.push(boxPart(W - 0.18, 0.065, 0.72, C.woodLight, 0, 0.83, 0.58));
  for (const x of [-W / 2 + 0.18, W / 2 - 0.18]) parts.push(boxPart(0.09, 0.78, 0.09, C.woodDark, x, 0.39, 0.86));
  // 后架
  parts.push(boxPart(W - 0.55, 0.06, 0.42, C.woodDark, 0, 1.28, -0.62));
  parts.push(boxPart(0.07, 1.24, 0.06, C.woodDark, -W / 2 + 0.36, 0.66, -0.62));
  parts.push(boxPart(0.07, 1.24, 0.06, C.woodDark, W / 2 - 0.36, 0.66, -0.62));
  // 招牌小木板
  parts.push(boxPart(0.62, 0.28, 0.045, C.woodDark, 0, 1.8, D / 2 - 0.09));
  for (const x of [-0.22, 0.22]) parts.push(boxPart(0.018, 0.16, 0.018, C.woodPale, x, 1.96, D / 2 - 0.09));
  stallGoods(kind, parts);
  return mergePainted(parts, seed, 0.06);
}

/** 纸页/布条串：给纸街的挂件用，合并成小网格。 */
export function buildPaperLine(a, b, yAt, { count = 9, height = 2.7, sag = 0.55, seed = 1 } = {}) {
  const parts = [];
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const ya = yAt(a[0], a[1]) + height;
  const yb = yAt(b[0], b[1]) + height;
  const seg = 8;
  for (let i = 0; i < seg; i++) {
    const t0 = i / seg;
    const t1 = (i + 1) / seg;
    const p0 = [a[0] + dx * t0, ya + (yb - ya) * t0 - Math.sin(Math.PI * t0) * sag, a[1] + dz * t0];
    const p1 = [a[0] + dx * t1, ya + (yb - ya) * t1 - Math.sin(Math.PI * t1) * sag, a[1] + dz * t1];
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const yaw = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]);
    const pitch = Math.atan2(p1[1] - p0[1], Math.hypot(p1[0] - p0[0], p1[2] - p0[2]));
    parts.push(boxPart(0.025, 0.025, len + 0.03, MARKET_COLORS.woodDark, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, { rx: -pitch, ry: yaw }));
  }
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    const y = ya + (yb - ya) * t - Math.sin(Math.PI * t) * sag;
    const h = 0.28 + hash01(i, seed, seed) * 0.18;
    const wdt = 0.16 + hash01(i + 3, seed, seed + 1) * 0.1;
    const c = i % 3 === 0 ? MARKET_COLORS.paperDim : MARKET_COLORS.paper;
    parts.push(boxPart(wdt, h, 0.012, c, x, y - 0.08 - h / 2, z, { ry: (hash01(i, 2, seed) - 0.5) * 0.5, rz: (hash01(i, 5, seed) - 0.5) * 0.16 }));
    parts.push(boxPart(0.01, 0.1, 0.01, MARKET_COLORS.woodDark, x, y - 0.04, z));
  }
  return mergePainted(parts, seed, 0.04);
}

/** 挂灯串的绳索和挂钩（灯体由 Ch5Market.jsx 的发光实例另画）。 */
export function buildLanternRope(a, b, yAt, { height = 3.05, sag = 0.55, seed = 1 } = {}) {
  const parts = [];
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const ya = yAt(a[0], a[1]) + height;
  const yb = yAt(b[0], b[1]) + height;
  const seg = 8;
  for (let i = 0; i < seg; i++) {
    const t0 = i / seg;
    const t1 = (i + 1) / seg;
    const p0 = [a[0] + dx * t0, ya + (yb - ya) * t0 - Math.sin(Math.PI * t0) * sag, a[1] + dz * t0];
    const p1 = [a[0] + dx * t1, ya + (yb - ya) * t1 - Math.sin(Math.PI * t1) * sag, a[1] + dz * t1];
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const yaw = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]);
    const pitch = Math.atan2(p1[1] - p0[1], Math.hypot(p1[0] - p0[0], p1[2] - p0[2]));
    parts.push(boxPart(0.022, 0.022, len + 0.03, '#241b15', (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, { rx: -pitch, ry: yaw }));
  }
  return mergePainted(parts, seed, 0.04);
}

/** 一排灯笼的几何体：纸灯身 + 上下木口/穗子。返回 [bodyGeo, capGeo]。 */
let lanternGeo = null;
export function lanternGeometries() {
  if (lanternGeo) return lanternGeo;
  const body = new THREE.SphereGeometry(0.2, 8, 5).toNonIndexed();
  body.scale(1, 1.12, 1);
  body.computeVertexNormals();
  const caps = mergeGeometries(
    [
      boxPart(0.17, 0.045, 0.17, MARKET_COLORS.woodDark, 0, 0.225, 0),
      boxPart(0.19, 0.045, 0.19, MARKET_COLORS.woodDark, 0, -0.225, 0),
      boxPart(0.024, 0.16, 0.024, '#7a3a2f', 0, -0.33, 0),
    ],
    false,
  );
  lanternGeo = { body, caps };
  return lanternGeo;
}

/** 从 x/z 路径点取路灯、摊位等位置用的法线。 */
export function pathFrame(points, index) {
  const p = points[index];
  const prev = points[Math.max(0, index - 1)];
  const next = points[Math.min(points.length - 1, index + 1)];
  const dx = next[0] - prev[0];
  const dz = next[1] - prev[1];
  const len = Math.hypot(dx, dz) || 1;
  return { x: p[0], z: p[1], half: p[2], tx: dx / len, tz: dz / len, nx: -dz / len, nz: dx / len };
}

/** 沿路径按 z 或索引取一个可用摆摊的位置。折线由 smoothPath 生成，z 单调。 */
export function samplePathZ(points, z) {
  if (!points?.length) return null;
  if (z >= points[0][1]) return pathFrame(points, 0);
  const last = points.length - 1;
  if (z <= points[last][1]) return pathFrame(points, last);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if ((a[1] - z) * (b[1] - z) <= 0 && a[1] !== b[1]) {
      const t = (z - a[1]) / (b[1] - a[1]);
      const x = a[0] + (b[0] - a[0]) * t;
      const half = a[2] + (b[2] - a[2]) * t;
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(last, i + 2)];
      const dx = next[0] - prev[0];
      const dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      return { x, z, half, tx: dx / len, tz: dz / len, nx: -dz / len, nz: dx / len };
    }
  }
  return pathFrame(points, last);
}

/** 木牌坊：两根立柱 + 横梁 + 蓝布幡。灯绳和灯由场景里另挂。 */
export function buildArchGeometry({ w = 6.6, h = 3.8, cloth = '#3e4c59', seed = 1 } = {}) {
  const C = MARKET_COLORS;
  const parts = [];
  for (const x of [-w / 2, w / 2]) {
    parts.push(boxPart(0.22, h, 0.22, C.woodDark, x, h / 2, 0));
    parts.push(boxPart(0.4, 0.2, 0.52, C.wood, x, 0.1, 0));
    parts.push(boxPart(0.3, 0.16, 0.4, C.woodDark, x, h - 0.08, 0));
  }
  parts.push(boxPart(w + 0.75, 0.2, 0.24, C.woodDark, 0, h - 0.1, 0));
  parts.push(boxPart(w + 0.45, 0.12, 0.18, C.wood, 0, h - 0.42, 0));
  for (const x of [-w / 2 - 0.2, w / 2 + 0.2]) {
    parts.push(boxPart(0.13, 0.44, 0.13, C.woodDark, x, h - 0.35, 0));
  }
  // 旧蓝布幡从横梁垂下来
  for (const x of [-w / 2 + 0.5, w / 2 - 0.5]) {
    parts.push(boxPart(0.32, 0.95, 0.035, cloth, x, h - 0.92, 0.14, { rz: 0.02 }));
    parts.push(boxPart(0.34, 0.055, 0.045, shadeHex(cloth, 0.8), x, h - 1.38, 0.14));
  }
  return mergePainted(parts, seed, 0.06);
}


/** 灯串/纸串两端的细木杆。灯串挂在杆顶。 */
export function buildLineSupports(lines, { yAt, size = 0.1, seed = 1 } = {}) {
  const parts = [];
  let i = 0;
  for (const line of lines) {
    if (line.pole === false) { i++; continue; }
    const h = line.height ?? 3.05;
    for (const [x, z] of [[line.x1, line.z1], [line.x2, line.z2]]) {
      const gy = yAt(x, z);
      parts.push(boxPart(size, h + 0.18, size, MARKET_COLORS.woodDark, x, gy + (h + 0.18) / 2, z));
      parts.push(boxPart(size * 1.9, 0.055, size * 1.9, MARKET_COLORS.wood, x, gy + h + 0.14, z));
    }
    i++;
  }
  return mergePainted(parts, seed, 0.05);
}
