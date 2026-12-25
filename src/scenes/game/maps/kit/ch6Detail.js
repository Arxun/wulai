import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  coloredGeo, boxPart, cylPart, slopedSheet, beamBetween,
  tileRoof, buildGreatStoneLamp,
} from './ch7Geometry';

/**
 * 第六章「天都峰 · 天都观」精细合批几何构件库（纯函数，无 React / 音频）。
 *
 * 约定：
 * - 每个 builder 在局部坐标构建零件数组 L，最后 emit(L, out, o, yaw) 统一乘 (o, yaw) 追加进总列表，
 *   由 Scene 的 useMemo 调用 mergeParts 合成少量 StaticGeo（必须在组件内新建，StaticGeo 卸载时会 dispose）。
 * - texts 数组项：{ lines, x, y, z, yaw, w, h, flat, options }，交给 Ch6Scenery 的 <InscriptionBatch> 渲染。
 * - 碰撞 OBB 与局部几何用同一组 worldPt 变换：局部 (lx, lz) -> 世界 (o.x + c*lx + s*lz, o.z - s*lx + c*lz)，
 *   与 maps/push.js 的 pushCircleOBBs 完全一致。
 */

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _one = new THREE.Vector3(1, 1, 1);

function bx(L, w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  boxPart(L, w, h, d, color, x, y, z, rx || ry || rz ? [rx, ry, rz] : null);
}

function cy(L, rt, rb, h, seg, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  _q.setFromEuler(_e.set(rx, ry, rz, 'XYZ'));
  _m.compose(new THREE.Vector3(x, y, z), _q, _one);
  g.applyMatrix4(_m);
  L.push(coloredGeo(g, color));
}

function sp(L, r, color, x, y, z, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(r, 8, 6);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  L.push(coloredGeo(g, color));
}

function torus(L, r, tube, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.TorusGeometry(r, tube, 5, 18);
  _q.setFromEuler(_e.set(rx, ry, rz));
  _m.compose(new THREE.Vector3(x, y, z), _q, _one);
  g.applyMatrix4(_m);
  L.push(coloredGeo(g, color));
}

function lathe(L, pts, color, x, y, z, seg = 12) {
  const g = new THREE.LatheGeometry(pts.map(([px, py]) => new THREE.Vector2(px, py)), seg);
  g.translate(x, y, z);
  L.push(coloredGeo(g, color));
}

function cb(L, a, b, r, color, seg = 6, rTop = null) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  if (len < 1e-4) return;
  const g = new THREE.CylinderGeometry(rTop == null ? r : rTop, r, len, seg);
  _q.setFromUnitVectors(_up, dir.normalize());
  _m.compose(va.clone().add(vb).multiplyScalar(0.5), _q, _one);
  g.applyMatrix4(_m);
  L.push(coloredGeo(g, color));
}

function bm(L, a, b, w, h, color) {
  beamBetween(L, a, b, w, h, color);
}

/** 单坡青瓦屋檐（靠墙披檐，比双坡更合适前廊/展廊）。 */
function leanRoof(L, { x0 = -5, x1 = 5, zHigh = -1.4, yHigh = 3.7, zLow = 1.5, yLow = 2.95, dark = '#28323a', mid = '#36414a' }) {
  slopedSheet(L, [0, yHigh, zHigh], [0, yLow, zLow], [1, 0, 0], x1 - x0, 0.14, dark);
  // 把上面以 x 居中生成的板平移到 (x0+x1)/2
  L[L.length - 1].translate((x0 + x1) * 0.5, 0, 0);
  const n = Math.max(6, Math.round((x1 - x0) / 0.42));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    slopedSheet(L, [x, yHigh + 0.08, zHigh], [x, yLow + 0.08, zLow], [1, 0, 0], 0.11, 0.07, i % 3 === 0 ? dark : mid);
  }
  bx(L, x1 - x0 + 0.2, 0.22, 0.22, '#20282f', (x0 + x1) * 0.5, yLow - 0.05, zLow);
  bx(L, x1 - x0 + 0.2, 0.16, 0.18, '#3b2f25', (x0 + x1) * 0.5, yLow - 0.2, zLow + 0.12);
}

export function worldPt(o, yaw, lx, ly, lz) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [o.x + c * lx + s * lz, o.y + ly, o.z - s * lx + c * lz];
}

function emit(L, out, o, yaw) {
  _q.setFromAxisAngle(_up, yaw);
  _m.compose(new THREE.Vector3(o.x, o.y, o.z), _q, _one);
  for (const g of L) {
    g.applyMatrix4(_m);
    out.push(g);
  }
}

function addBox(boxes, o, yaw, lx, lz, hw, hd, tag = 'prop') {
  const p = worldPt(o, yaw, lx, 0, lz);
  boxes.push({ x: p[0], z: p[2], yaw, hw, hd, tag });
}

function addCircle(circles, o, yaw, lx, lz, r, tag = 'prop') {
  const p = worldPt(o, yaw, lx, 0, lz);
  circles.push({ x: p[0], z: p[2], r, tag });
}

function addText(texts, o, yaw, lx, ly, lz, w, h, lines, options = {}, yawOff = 0, flat = false) {
  const p = worldPt(o, yaw, lx, ly, lz);
  texts.push({ lines, x: p[0], y: p[1], z: p[2], yaw: yaw + yawOff, w, h, options, flat });
}

const WHITE = ['#ccc8bc', '#c3bfb3', '#d3cfc3', '#b8b3a7'];
const PLASTER = '#d3d0c7';
const PLASTER_SHADE = '#c3c0b6';
const WOOD = '#3e2f24';
const WOOD_DARK = '#2a2019';
const WOOD_WORN = '#4f3d30';
const TILE = '#2c363e';
const TILE_MID = '#39454e';

/* ---------------- 小构件 ---------------- */
function coursePier(L, lx, lz, w, h, d, drop = 1.1) {
  const y0 = -drop;
  bx(L, w + 0.34, drop + 0.26, d + 0.34, '#8d8a80', lx, y0 + (drop + 0.26) * 0.5, lz);
  bx(L, w + 0.18, 0.18, d + 0.18, '#a8a397', lx, 0.36, lz);
  const top = h - 0.62;
  const n = Math.max(3, Math.round(top / 0.48));
  const ch = top / n;
  for (let i = 0; i < n; i++) {
    const y = 0.46 + (i + 0.5) * ch;
    const c0 = WHITE[(i * 2) % WHITE.length];
    const c1 = WHITE[(i * 2 + 1) % WHITE.length];
    bx(L, w * 0.5 - 0.012, ch - 0.018, d - 0.01, c0, lx + w * 0.25, y, lz);
    bx(L, w * 0.5 - 0.012, ch - 0.018, d - 0.01, c1, lx - w * 0.25, y, lz);
  }
  bx(L, w + 0.24, 0.2, d + 0.24, '#a8a397', lx, h - 0.1, lz);
}

function brackets(L, xs, y, z, s = 1) {
  for (const lx of xs) {
    bx(L, 0.3 * s, 0.16 * s, 0.42 * s, WOOD_DARK, lx, y, z);
    bx(L, 0.5 * s, 0.13 * s, 0.52 * s, WOOD_WORN, lx, y + 0.14 * s, z + 0.08 * s);
    bx(L, 0.7 * s, 0.11 * s, 0.62 * s, WOOD_DARK, lx, y + 0.26 * s, z + 0.14 * s);
  }
}

function staticChime(L, x, y, z, n = 5) {
  bx(L, 0.58, 0.05, 0.06, WOOD_DARK, x, y, z);
  for (let i = 0; i < n; i++) {
    const px = x - 0.22 + (0.44 * i) / Math.max(1, n - 1);
    const len = 0.24 + (i % 3) * 0.07;
    cb(L, [px, y - 0.02, z], [px, y - 0.1, z], 0.009, '#5e6260', 4);
    cy(L, 0.021, 0.024, len, 6, '#a2a8a4', px, y - 0.1 - len / 2, z);
  }
  bx(L, 0.15, 0.03, 0.05, '#6d5640', x, y - 0.66, z);
}

function hangingLantern(L, glow, x, y, z, lit = false, s = 1) {
  cb(L, [x, y, z], [x, y - 0.22 * s, z], 0.01 * s, '#2b2621', 4);
  cy(L, 0.12 * s, 0.1 * s, 0.3 * s, 8, lit ? '#c99a58' : '#5b574f', x, y - 0.38 * s, z);
  bx(L, 0.29 * s, 0.04 * s, 0.29 * s, WOOD_DARK, x, y - 0.21 * s, z);
  bx(L, 0.29 * s, 0.04 * s, 0.29 * s, WOOD_DARK, x, y - 0.54 * s, z);
  if (lit) cy(glow, 0.055 * s, 0.055 * s, 0.16 * s, 6, '#ffd58a', x, y - 0.38 * s, z);
}

function mossSpot(L, x, y, z, w = 0.45, d = 0.25) {
  bx(L, w, 0.025, d, '#46583f', x, y, z, 0, 0.3, 0);
}

/* ---------------- 白石山门（天都峰山门） ---------------- */
export function buildWhiteStoneGate(out, texts, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const L = [];
  const boxes = [];
  const glow = [];
  bx(L, 13.2, 0.18, 3.6, '#959186', 0, 0.02, 0);
  for (const px of [-5.6, -2.85, 2.85, 5.6]) {
    const outer = Math.abs(px) > 4;
    const gw = outer ? 0.98 : 0.82;
    const gh = outer ? 4.85 : 4.48;
    // 各柱根部的地面起伏通过柱础下沉消除，不悬空也不露缝
    const wp = worldPt(o, yaw, px, 0, 0);
    const ground = spec.yAt ? spec.yAt(wp[0], wp[2]) : o.y;
    const dy = ground - o.y;
    const sub = [];
    coursePier(sub, 0, 0, gw, gh + 0.1, outer ? 0.98 : 0.86, 1.3);
    for (const g of sub) g.translate(px, dy, 0);
    L.push(...sub);
    addBox(boxes, o, yaw, px, 0, outer ? 0.54 : 0.44, outer ? 0.56 : 0.48, 'gatePier');
  }
  // 抱鼓石
  for (const s of [-1, 1]) {
    bx(L, 0.52, 0.58, 0.92, '#aaa59a', s * 2.32, 0.34, 0.34);
    cy(L, 0.29, 0.29, 0.2, 10, '#bcb7ab', s * 2.32, 0.68, 0.34, 0, 0, Math.PI / 2);
  }
  // 侧短墙 + 线脚 + 小瓦帽（基脚下沉贴坡）
  for (const s of [-1, 1]) {
    const wp = worldPt(o, yaw, s * 7.65, 0, 0);
    const ground = spec.yAt ? spec.yAt(wp[0], wp[2]) : o.y;
    const dy = ground - o.y;
    const sub = [];
    bx(sub, 3.3, 3.9, 0.58, PLASTER, 0, -0.2, 0);
    bx(sub, 3.35, 0.5, 0.68, '#9c978d', 0, 0.32, 0);
    for (let k = 0; k < 4; k++) bx(sub, 0.5, 0.07, 0.04, '#b4afa3', -0.93 + k * 0.62, 2.12, 0.3);
    tileRoof(sub, { cx: 0, cz: 0, yEave: 2.62, yTop: 3.1, halfSpan: 0.88, length: 3.5, along: 'x', dark: TILE, mid: TILE_MID });
    for (const g of sub) { g.translate(s * 7.65, dy, 0); L.push(g); }
    addBox(boxes, o, yaw, s * 7.65, 0, 1.66, 0.32, 'gateWing');
  }
  for (let i = 0; i < 12; i++) bx(L, 0.97, 0.48, 0.68, i % 2 ? '#c4c0b4' : '#cbc7bb', -5.5 + i, 4.54, 0);
  bx(L, 5.8, 0.2, 0.64, '#9d988d', 0, 4.08, 0);
  for (const s of [-1, 1]) bx(L, 2.3, 0.32, 0.52, '#b4afa2', s * 4.22, 4.02, 0);
  brackets(L, [-5.3, -4.4, -3.5, -2.2, -1.1, 0, 1.1, 2.2, 3.5, 4.4, 5.3], 4.88, 0.05, 1.0);
  tileRoof(L, { cx: 0, cz: 0, yEave: 4.22, yTop: 4.92, halfSpan: 2.0, length: 5.8, along: 'x', dark: '#252e35', mid: '#333d45' });
  tileRoof(L, { cx: 0, cz: 0, yEave: 5.22, yTop: 6.68, halfSpan: 3.0, length: 14.8, along: 'x', dark: TILE, mid: TILE_MID });
  for (let i = -9; i <= 9; i++) bx(L, 0.12, 0.14, 3.4, WOOD, i * 0.7, 5.16, 0);
  // 门匾底托挂在下檐额枋下（低于 4.22 檐口，完全不被屋面挡字，双面可见）
  for (const sz of [0.54, -0.54]) {
    bx(L, 3.12, 0.86, 0.12, '#2b2721', 0, 3.5, sz);
    bx(L, 3.26, 0.07, 0.15, '#6c5b43', 0, 3.96, sz);
    bx(L, 3.26, 0.07, 0.15, '#6c5b43', 0, 3.04, sz);
    bx(L, 0.14, 0.55, 0.5, WOOD_DARK, -1.2, 3.96, sz * 0.6);
    bx(L, 0.14, 0.55, 0.5, WOOD_DARK, 1.2, 3.96, sz * 0.6);
  }
  // 柱联阴刻石条底
  for (const px of [-2.85, 2.85]) {
    for (const sz of [1, -1]) {
      bx(L, 0.72, 2.96, 0.025, '#b4afa3', px, 2.45, sz * 0.435);
      bx(L, 0.76, 0.06, 0.03, '#918c80', px, 3.95, sz * 0.445);
      bx(L, 0.76, 0.06, 0.03, '#918c80', px, 0.95, sz * 0.445);
    }
  }
  staticChime(L, -4.35, 4.95, 1.65, 6);
  staticChime(L, 4.35, 4.95, 1.65, 6);
  staticChime(L, 0, 4.45, -1.65, 5);
  emit(L, out, o, yaw);

  addText(texts, o, yaw, 0, 3.5, 0.61, 2.92, 0.78, ['天都观'], {
    vertical: false, bg: '#2a2722', fg: '#e2d4b0', hi: '#8a7c64', stone: false, width: 640, height: 200, seed: 7, border: 12,
  }, 0);
  addText(texts, o, yaw, 0, 3.5, -0.61, 2.92, 0.78, ['天都观'], {
    vertical: false, bg: '#2a2722', fg: '#e2d4b0', hi: '#8a7c64', stone: false, width: 640, height: 200, seed: 7, border: 12,
  }, Math.PI);
  for (const [px, cols] of [[-2.85, ['守约者', '不问亲疏']], [2.85, ['守山者', '不问善恶']]]) {
    for (const [sz, yo] of [[0.456, 0], [-0.445, Math.PI]]) {
      addText(texts, o, yaw, px, 2.45, sz, 0.54, 2.72, cols, {
        vertical: true, bg: '#b4afa3', fg: '#33312b', hi: '#d5d0c3', stone: true, width: 220, height: 700, seed: px < 0 ? 21 : 22, fontScale: 1.1,
      }, yo);
    }
  }
  return { boxes };
}

/** 石阶最下级「入观者，卸尘」横刻踏石（贴在坡面上，四周裙边埋进坡里）。 */
export function buildEngravedStep(out, texts, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const L = [];
  bx(L, 4.6, 0.6, 1.7, '#747a7c', 0, -0.26, 0);
  bx(L, 4.4, 0.04, 1.56, '#83898a', 0, 0.04, 0);
  emit(L, out, o, yaw);
  addText(texts, o, yaw, 0, 0.068, 0, 3.8, 1.1, [spec.text || '入观者，卸尘'], {
    vertical: false, bg: '#83898a', fg: '#2d302d', hi: '#a5aaa8', stone: true, width: 900, height: 260, seed: 61, fontScale: 1.02,
  }, 0, true);
}

/* ---------------- 古碑 ---------------- */
export function buildStele(out, texts, spec) {
  const s = spec.scale ?? 1;
  const w = spec.width ?? 1.05;
  const h = spec.height ?? 2.3;
  const d = spec.depth ?? 0.3;
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const lean = spec.lean ?? 0;
  const L = [];
  const bodyL = [];
  bx(L, w * 1.48 * s, 0.24 * s, d * 2.6, '#6f6e68', 0, 0.12 * s - 0.06, 0);
  bx(L, w * 1.22 * s, 0.22 * s, d * 1.9, '#828079', 0, 0.35 * s - 0.06, 0);

  const sh = new THREE.Shape();
  const hw = w / 2;
  const h0 = 0.44;
  const top = h0 + h;
  sh.moveTo(-hw, h0);
  sh.lineTo(hw, h0);
  if (spec.broken) {
    sh.lineTo(hw * 0.95, h0 + h * 0.62);
    sh.lineTo(hw * 0.62, h0 + h * 0.56);
    sh.lineTo(hw * 0.44, h0 + h * 0.8);
    sh.lineTo(hw * 0.06, top - 0.08);
    sh.lineTo(-hw * 0.2, top);
    sh.lineTo(-hw * 0.36, h0 + h * 0.84);
    sh.lineTo(-hw * 0.68, h0 + h * 0.9);
    sh.lineTo(-hw * 0.84, h0 + h * 0.7);
    sh.lineTo(-hw, h0 + h * 0.76);
  } else {
    sh.lineTo(hw, top - 0.26);
    sh.quadraticCurveTo(hw * 0.92, top, hw * 0.5, top);
    sh.lineTo(-hw * 0.5, top);
    sh.quadraticCurveTo(-hw * 0.92, top, -hw, top - 0.26);
  }
  sh.closePath();
  const body = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 5 });
  body.translate(0, 0, -d / 2);
  body.scale(s, s, s);
  bodyL.push(coloredGeo(body, spec.stone || '#85847c'));
  // 碑身下部线脚（始终在断口以下，不会像顶梁那样悬在断口上空）
  bx(bodyL, w * 0.92 * s, 0.035 * s, 0.02, '#6b6962', 0, (h0 + 0.12) * s, (d / 2 + 0.012) * s);
  if (!spec.broken) {
    bx(bodyL, w * 0.86 * s, 0.035 * s, 0.02, '#6b6962', 0, (top - 0.22) * s, (d / 2 + 0.012) * s);
  }
  mossSpot(bodyL, -w * 0.34 * s, 0.47 * s, d * 0.72 * s, 0.28 * s, 0.14 * s);
  mossSpot(bodyL, w * 0.28 * s, 0.47 * s, d * 0.7 * s, 0.22 * s, 0.12 * s);
  // 倾斜风化（绕底部旋转）
  if (lean) {
    for (const g of bodyL) {
      g.translate(0, -0.44 * s, 0);
      g.rotateX(lean);
      g.translate(0, 0.44 * s, 0);
    }
  }
  L.push(...bodyL);
  emit(L, out, o, yaw);
  // 碑身前倾时文字牌同步绕同一支点前倾并沿法线外推，绝不陷进前倾碑面里
  const leanPush = (lx, ly, lz) => {
    const piv = h0 * s;
    const dy = ly - piv;
    const cl = Math.cos(lean);
    const sl = Math.sin(lean);
    return { lx, ly: piv + dy * cl - lz * sl, lz: dy * sl + lz * cl, pitch: lean };
  };
  if (spec.lines?.length) {
    const tp = leanPush(0, (h0 + h * 0.5) * s, (d / 2 + 0.036) * s);
    const p = worldPt(o, yaw, tp.lx, tp.ly, tp.lz);
    texts.push({
      lines: spec.lines, x: p[0], y: p[1], z: p[2], yaw, pitch: tp.pitch,
      w: w * 0.82 * s, h: h * (spec.broken ? 0.68 : 0.82) * s, flat: false,
      options: {
        vertical: spec.vertical !== false,
        transparentBg: true,
        bg: spec.bg || spec.stone || '#85847c',
        fg: spec.ink || '#282824',
        hi: spec.hi || '#c2beb2',
        stone: true,
        width: spec.vertical === false ? 680 : Math.max(180, (spec.lines.length || 1) * 150),
        height: spec.vertical === false ? 260 : 680,
        seed: spec.seed || 5,
        motif: spec.motif || '',
        fontScale: spec.fontScale || 1.0,
      },
    });
  }
  if (spec.plaque) {
    const tp = leanPush(0, (spec.plaque.y ?? 0.9) * s, (d / 2 + 0.034) * s);
    const p = worldPt(o, yaw, tp.lx, tp.ly, tp.lz);
    texts.push({
      lines: spec.plaque.lines, x: p[0], y: p[1], z: p[2], yaw, pitch: tp.pitch,
      w: (spec.plaque.w ?? 1.1) * s, h: (spec.plaque.h ?? 0.36) * s, flat: false,
      options: { vertical: false, bg: '#4c493f', fg: '#e0d6b8', hi: '#958b74', stone: true, width: 560, height: 150, seed: (spec.seed || 5) + 3, fontScale: 0.95 },
    });
  }
  return { boxes: [{ x: spec.x, z: spec.z, yaw, hw: w * 0.62 * s, hd: d * 0.85 * s, tag: 'stele' }] };
}

/* ---------------- 月洞门（层砌白墙 + 券石 + 墙帽青瓦） ---------------- */
export function buildMoonWall(out, texts, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const W = spec.width ?? 6.8;
  const H = spec.height ?? 3.85;
  const R = spec.radius ?? 1.95;
  const D = 0.56;
  const cyHole = R * 0.55;
  const L = [];
  const boxes = [];
  const rowH = 0.3;
  const rows = Math.floor((H - 0.4) / rowH);
  for (let r = 0; r < rows; r++) {
    const y = 0.42 + (r + 0.5) * rowH;
    const dy = y - cyHole;
    const halfHole = Math.abs(dy) < R ? Math.sqrt(R * R - dy * dy) : 0;
    for (const side of [-1, 1]) {
      const from = side < 0 ? -W / 2 : halfHole;
      const to = side < 0 ? -halfHole : W / 2;
      const len = to - from;
      if (len <= 0.1) continue;
      const n = Math.max(1, Math.round(len / 0.7));
      for (let i = 0; i < n; i++) {
        const bw = len / n - 0.014;
        const cx = from + ((i + 0.5) * len) / n;
        const col = (r + i + (side > 0 ? 1 : 0)) % 6 === 0 ? PLASTER_SHADE : PLASTER;
        bx(L, bw, rowH - 0.012, D, col, cx, y, 0);
      }
    }
  }
  // 盲月花窗：圆洞内部青砖封砌（略退后）+ 圆形木框与十字菱花窗棂，实心不通行
  if (spec.blind) {
    const stepY = 0.2;
    for (let yy = cyHole - R + stepY * 0.5; yy < cyHole + R; yy += stepY) {
      if (yy < 0.16) continue;
      const dy = yy - cyHole;
      const hw = Math.sqrt(Math.max(0, (R - 0.03) * (R - 0.03) - dy * dy));
      if (hw < 0.05) continue;
      const nB = Math.max(1, Math.round((hw * 2) / 0.52));
      const bw = (hw * 2) / nB;
      for (let b = 0; b < nB; b++) {
        const bx0 = -hw + (b + 0.5) * bw;
        bx(L, bw - 0.016, stepY - 0.016, D * 0.52, (Math.round(yy * 10) + b) % 3 === 0 ? '#777d79' : '#858b86', bx0, yy, -0.04);
      }
    }
    torus(L, R - 0.03, 0.045, '#4a3527', 0, cyHole, 0.18);
    // 十字木棂 + 内圈细棂（避开中心交点重叠，按圆弦长截断）
    const chord = (off) => Math.sqrt(Math.max(0.01, (R - 0.08) * (R - 0.08) - off * off));
    for (const off of [-0.95, -0.48, 0, 0.48, 0.95]) {
      const ch = chord(off);
      bx(L, 0.055, ch * 2, 0.06, '#4a3527', off, cyHole, 0.2);
      bx(L, ch * 2, 0.055, 0.06, '#4a3527', 0, cyHole + off, 0.2);
    }
    // 用一根横梁在中线以下补齐窗下裙板，避免底部砖缝与窗台不齐
    bx(L, R * 1.9, 0.12, D + 0.06, '#8e8b82', 0, 0.18, 0);
  }
  // 石脚墙裙与压顶砖线
  for (const s of [-1, 1]) {
    const sw = Math.max(0.2, W * 0.5 - R * 0.72);
    bx(L, sw, 0.46, D + 0.08, '#8e8b82', s * (R * 0.72 + sw * 0.5), 0.22, 0);
    bx(L, 0.3, H - 0.35, D + 0.04, '#bab6aa', s * (W / 2 - 0.15), (H - 0.35) * 0.5 + 0.2, 0);
  }
  // 券石一圈放射石
  const startA = -Math.asin(Math.max(-0.98, cyHole / R)) + 0.03;
  const endA = Math.PI - startA - 0.03;
  const segs = 29;
  for (let i = 0; i <= segs; i++) {
    const a = startA + ((endA - startA) * i) / segs;
    const rr = R + 0.13;
    const px = Math.cos(a) * rr;
    const py = cyHole + Math.sin(a) * rr;
    if (py < 0.06) continue;
    bx(L, 0.34, (Math.PI * R) / segs + 0.018, D + 0.1, i % 3 === 0 ? '#b2afa5' : '#c1bdb2', px, py, 0, 0, 0, a + Math.PI / 2);
  }
  tileRoof(L, { cx: 0, cz: 0, yEave: H + 0.02, yTop: H + 0.5, halfSpan: D * 0.5 + 0.48, length: W + 0.45, along: 'x', dark: TILE, mid: TILE_MID });
  staticChime(L, -W * 0.3, H - 0.05, 0.45, 4);
  staticChime(L, W * 0.3, H - 0.05, 0.45, 4);
  if (spec.label) {
    bx(L, 1.36, 0.46, 0.08, '#a5a196', 0, H - 0.38, D * 0.5 + 0.02);
  }
  emit(L, out, o, yaw);
  if (spec.label) {
    addText(texts, o, yaw, 0, H - 0.38, D * 0.5 + 0.065, 1.24, 0.38, [spec.label], {
      vertical: false, bg: '#a5a196', fg: '#2e2c26', hi: '#cbc6b8', stone: true, width: 420, height: 130, seed: spec.seed || 44, fontScale: 0.95,
    });
  }
  const halfAtGround = Math.sqrt(Math.max(0.2, R * R - cyHole * cyHole));
  const sideW = Math.max(0.1, W / 2 - halfAtGround);
  addBox(boxes, o, yaw, -(halfAtGround + sideW / 2), 0, sideW / 2 + 0.04, D / 2 + 0.03, 'moonWall');
  addBox(boxes, o, yaw, halfAtGround + sideW / 2, 0, sideW / 2 + 0.04, D / 2 + 0.03, 'moonWall');
  return { boxes, openingHalf: halfAtGround };
}

/* ---------------- 东侧旧木侧门（关闭 + 灯龛） ---------------- */
export function buildSideDoorWall(out, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const W = spec.width ?? 4.6;
  const H = 3.15;
  const L = [];
  // 前表面统一在 local lz = +0.28，碰撞盒前表面也严格对齐 0.28
  const sideW = (W - 1.9) / 2;
  for (const s of [-1, 1]) {
    bx(L, sideW, H + 0.5, 0.56, PLASTER, s * (0.95 + sideW / 2), H / 2 - 0.2, 0);
    bx(L, sideW + 0.04, 0.5, 0.62, '#8d8980', s * (0.95 + sideW / 2), 0.22, 0);
  }
  bx(L, 1.96, 0.62, 0.56, PLASTER, 0, H - 0.31, 0);
  for (const s of [-1, 1]) {
    bx(L, 0.2, 2.55, 0.24, WOOD_DARK, s * 0.98, 1.32, 0.2);
    bx(L, 0.34, 0.26, 0.44, '#8a867d', s * 0.98, 0.13, 0.2);
  }
  bx(L, 2.2, 0.24, 0.26, WOOD_DARK, 0, 2.62, 0.2);
  bx(L, 2.24, 0.18, 0.54, '#8a867e', 0, 0.09, 0);
  for (let i = 0; i < 8; i++) {
    const px = -0.77 + i * 0.22;
    bx(L, 0.205, 2.36, 0.08, i % 2 ? '#403329' : '#493a2f', px, 1.27, 0.24);
  }
  for (const yy of [0.48, 1.22, 2.05]) {
    bx(L, 1.72, 0.075, 0.04, '#2c2925', 0, yy, 0.295);
    for (let k = -3; k <= 3; k++) bx(L, 0.045, 0.045, 0.03, '#6d685e', k * 0.26, yy, 0.31);
  }
  bx(L, 1.9, 0.13, 0.08, '#2e231b', 0, 1.45, 0.33);
  for (const s of [-1, 1]) {
    torus(L, 0.095, 0.022, '#857b5f', s * 0.2, 1.3, 0.35);
    sp(L, 0.045, '#746b52', s * 0.2, 1.4, 0.33);
  }
  // 灯龛（清和支线「侧门留着的一盏灯」点灯位置）
  const nx = 1.42;
  bx(L, 0.5, 0.68, 0.08, '#56534c', nx, 1.72, 0.29);
  bx(L, 0.62, 0.08, 0.22, '#8c887e', nx, 1.37, 0.34);
  cy(L, 0.11, 0.13, 0.2, 8, '#696258', nx, 1.5, 0.36);
  bx(L, 0.42, 0.04, 0.22, '#37302a', nx, 2.08, 0.32);
  mossSpot(L, -1.25, 0.48, 0.3, 0.6, 0.1);
  tileRoof(L, { cx: 0, cz: 0, yEave: H + 0.02, yTop: H + 0.46, halfSpan: 0.85, length: W + 0.4, along: 'x', dark: TILE, mid: TILE_MID });
  emit(L, out, o, yaw);
  // 碰撞：局部 lz 从 -0.34 到 +0.28，前表面恰在 0.28
  const boxes = [{ ...boxAt(o, yaw, 0, -0.03, W / 2 + 0.06, 0.31), tag: 'sideDoor' }];
  const nicheP = worldPt(o, yaw, nx, 1.62, 0.36);
  return { boxes, niche: { x: nicheP[0], y: nicheP[1], z: nicheP[2] }, nicheLocal: { lx: nx, ly: 1.62, lz: 0.36 } };
}
function boxAt(o, yaw, lx, lz, hw, hd) {
  const p = worldPt(o, yaw, lx, 0, lz);
  return { x: p[0], z: p[2], yaw, hw, hd };
}

/* ---------------- 祭器库前廊展架（9~15 件旧物 + 年份牌 + 拦手木栏） ---------------- */
function tinyRelic(L, kind, lx, ly, lz) {
  switch (kind) {
    case 'comb': {
      bx(L, 0.44, 0.06, 0.1, '#7f5834', lx, ly + 0.16, lz);
      for (let k = 0; k < 8; k++) {
        if (k === 2 || k === 5) continue; // 断齿
        bx(L, 0.022, 0.12, 0.035, '#6f4c2c', lx - 0.17 + k * 0.05, ly + 0.08, lz);
      }
      break;
    }
    case 'sandal': {
      for (const s of [-1, 1]) {
        bx(L, 0.32, 0.045, 0.14, '#b7a066', lx + s * 0.1, ly + 0.03, lz, 0, s * 0.15, 0);
        bx(L, 0.27, 0.025, 0.02, '#8b784a', lx + s * 0.1, ly + 0.08, lz + 0.045, 0.2, s * 0.15, 0);
      }
      break;
    }
    case 'knife': {
      bx(L, 0.42, 0.032, 0.06, '#a8aba7', lx - 0.06, ly + 0.08, lz, 0, 0, 0.05);
      bx(L, 0.18, 0.06, 0.075, '#513527', lx + 0.22, ly + 0.09, lz);
      bx(L, 0.07, 0.07, 0.085, '#9b352b', lx + 0.23, ly + 0.09, lz); // 褪色红布缠柄
      bx(L, 0.12, 0.02, 0.04, '#8f3229', lx + 0.32, ly + 0.06, lz + 0.04, 0, 0.3, -0.3);
      break;
    }
    case 'bundle': {
      sp(L, 0.2, '#697087', lx, ly + 0.14, lz, 1.25, 0.72, 0.9);
      sp(L, 0.06, '#8d95a8', lx - 0.09, ly + 0.27, lz, 1.4, 0.8, 1);
      sp(L, 0.06, '#8d95a8', lx + 0.09, ly + 0.27, lz, 1.4, 0.8, 1);
      break;
    }
    case 'jade': {
      torus(L, 0.12, 0.035, '#6f9480', lx, ly + 0.16, lz);
      cb(L, [lx, ly + 0.32, lz], [lx, ly + 0.24, lz], 0.011, '#8b2f28', 4);
      break;
    }
    case 'bottle': {
      lathe(L, [[0, 0], [0.085, 0], [0.11, 0.1], [0.1, 0.24], [0.05, 0.3], [0.05, 0.38], [0, 0.38]], '#77837d', lx, ly, lz, 10);
      break; // 空药瓶不塞瓶塞
    }
    case 'horse': {
      // 掉了漆的小木马，底座歪刻福字
      bx(L, 0.42, 0.17, 0.16, '#8a6442', lx, ly + 0.2, lz);
      bx(L, 0.16, 0.14, 0.165, '#a58058', lx - 0.08, ly + 0.22, lz); // 掉漆露浅木
      bx(L, 0.13, 0.2, 0.12, '#8a6442', lx + 0.2, ly + 0.33, lz, 0, 0, -0.3);
      bx(L, 0.1, 0.06, 0.1, '#694b31', lx + 0.26, ly + 0.42, lz);
      for (const x0 of [-0.15, 0.15]) for (const z0 of [-0.055, 0.055]) bx(L, 0.05, 0.17, 0.04, '#6e5135', lx + x0, ly + 0.08, lz + z0);
      bx(L, 0.52, 0.04, 0.22, '#5f4631', lx, ly + 0.02, lz, 0, 0.08, 0);
      break;
    }
    case 'hairpin': {
      cy(L, 0.016, 0.02, 0.48, 6, '#7a5536', lx, ly + 0.06, lz, 0, 0, Math.PI / 2);
      sp(L, 0.038, '#8e6642', lx - 0.24, ly + 0.06, lz);
      break;
    }
    case 'bowl': {
      lathe(L, [[0, 0], [0.08, 0], [0.13, 0.08], [0.15, 0.16], [0.13, 0.16], [0.11, 0.08], [0, 0.03]], '#8d8678', lx, ly, lz, 10);
      break;
    }
    case 'bell': {
      lathe(L, [[0, 0], [0.08, 0], [0.075, 0.1], [0.04, 0.14], [0, 0.14]], '#9c895d', lx, ly, lz, 8);
      torus(L, 0.025, 0.007, '#7a6a47', lx, ly + 0.16, lz);
      break;
    }
    case 'pouch': {
      sp(L, 0.1, '#8d4d42', lx, ly + 0.1, lz, 0.85, 1.15, 0.8);
      cb(L, [lx - 0.05, ly + 0.2, lz], [lx + 0.05, ly + 0.2, lz], 0.01, '#c4b285', 4);
      break;
    }
    case 'brush': {
      cy(L, 0.018, 0.018, 0.46, 6, '#6e4f33', lx, ly + 0.03, lz, 0, 0, Math.PI / 2);
      cy(L, 0.01, 0.024, 0.1, 6, '#d6cbb2', lx + 0.27, ly + 0.03, lz, 0, 0, -Math.PI / 2);
      break;
    }
    default: {
      bx(L, 0.24, 0.2, 0.2, '#78694f', lx, ly + 0.1, lz);
    }
  }
}

export function buildArmoryDisplay(out, texts, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const W = spec.width ?? 10.4;
  const D = spec.depth ?? 2.8;
  const L = [];
  const glow = [];
  const boxes = [];
  // 石台与踏脚（前表面在 local lz = +D/2）
  bx(L, W + 0.4, 0.9, D + 0.2, '#87847c', 0, -0.16, 0);
  bx(L, W + 0.2, 0.06, D, '#949189', 0, 0.3, 0);
  // 后排墙裙与木腰板（靠库房墙）
  bx(L, W, 1.3, 0.18, '#7f7c74', 0, 0.9, -D / 2 + 0.15);
  // 前廊柱与梁
  const colsX = [-W / 2 + 0.25, -W * 0.17, W * 0.17, W / 2 - 0.25];
  for (const cx of colsX) {
    bx(L, 0.22, 3.1, 0.22, WOOD, cx, 1.82, D / 2 - 0.2);
    bx(L, 0.36, 0.18, 0.36, '#87837b', cx, 0.4, D / 2 - 0.2);
  }
  bx(L, W, 0.24, 0.26, WOOD_DARK, 0, 3.24, D / 2 - 0.2);
  brackets(L, [-W / 2 + 0.4, -W * 0.17, 0, W * 0.17, W / 2 - 0.4], 3.38, D / 2 - 0.2, 0.8);
  leanRoof(L, { x0: -W / 2 - 0.5, x1: W / 2 + 0.5, zHigh: -D / 2 - 0.15, yHigh: 3.85, zLow: D / 2 + 0.55, yLow: 3.22, dark: TILE, mid: TILE_MID });

  // 三层木架（三层搁板 + 立柱隔档），层板顶面与旧物落点严格一致
  const shelfZ = -D / 2 + 0.72;
  const boardCenters = [0.8, 1.44, 2.08];
  const boardTops = boardCenters.map((y) => y + 0.045);
  for (const yy of [...boardCenters, 2.72]) bx(L, W - 0.8, 0.09, 0.68, '#4d3a2a', 0, yy, shelfZ);
  for (let i = 0; i <= 5; i++) {
    const px = -(W - 0.8) / 2 + (i * (W - 0.8)) / 5;
    bx(L, 0.09, 2.05, 0.09, WOOD_DARK, px, 1.78, shelfZ - 0.28);
    bx(L, 0.09, 2.05, 0.09, WOOD_DARK, px, 1.78, shelfZ + 0.28);
  }

  const slots = [
    { label: '五十年一纪·三', kind: 'comb' },
    { label: '五十年一纪·五', kind: 'sandal' },
    { label: '五十年一纪·六', kind: 'knife' },
    { label: '五十年一纪·八', kind: 'bundle' },
    { label: '五十年一纪·十', kind: 'jade' },
    { label: '五十年一纪·十二', kind: 'bottle' },
    { label: '年份磨没了', kind: 'horse' },
    { label: '五十年一纪·十四', kind: 'hairpin' },
    { label: '五十年一纪·十六', kind: 'bowl' },
    { label: '五十年一纪·十八', kind: 'bell' },
    { label: '五十年一纪·二十', kind: 'pouch' },
    { label: '五十年一纪·廿二', kind: 'brush' },
    { label: '年份磨没了', kind: 'box' },
    { label: '五十年一纪·廿七', kind: 'sandal' },
    { label: '五十年一纪·三十', kind: 'comb' },
  ];
  const focusLocal = {};
  slots.forEach((it, idx) => {
    const lv = Math.floor(idx / 5);
    const col = idx % 5;
    const lx = -(W - 0.8) / 2 + (W - 0.8) * ((col + 0.5) / 5);
    const ly = boardTops[lv]; // 旧物底部正好落在层板顶面，不悬空
    tinyRelic(L, it.kind, lx, ly, shelfZ - 0.06);
    // 年份木牌平放在层板前缘（博物馆式平放小木牌，不挡后面的旧物）
    const tagZ = shelfZ + 0.24;
    bx(L, 0.68, 0.022, 0.155, '#5a4632', lx, ly + 0.012, tagZ);
    addText(texts, o, yaw, lx, ly + 0.025, tagZ, 0.62, 0.135, [it.label], {
      vertical: false, bg: '#5a4632', fg: '#efe2c0', hi: '#9c8663', stone: false, width: 440, height: 96, seed: 200 + idx, fontScale: 0.92,
    }, 0, true);
    if (it.kind === 'horse') focusLocal.horse = [lx, ly, shelfZ - 0.06];
    if (it.kind === 'comb') focusLocal.comb = [lx, ly, shelfZ - 0.06];
    if (it.kind === 'hairpin') focusLocal.hairpin = [lx, ly, shelfZ - 0.06];
    if (it.kind === 'knife') focusLocal.knife = [lx, ly, shelfZ - 0.06];
  });

  // 拦手木栏杆（在最前侧，玩家能走到栏杆前看，但摸不到木架）
  const railZ = D / 2 - 0.18;
  for (let i = 0; i <= 20; i++) {
    const px = -W / 2 + 0.45 + (i * (W - 0.9)) / 20;
    bx(L, 0.06, 0.78, 0.06, WOOD_DARK, px, 0.72, railZ);
  }
  for (const yy of [0.64, 1.12]) bx(L, W - 0.3, 0.08, 0.11, '#463528', 0, yy, railZ);
  for (const s of [-1, 1]) {
    bx(L, 0.14, 1.25, 0.14, WOOD_DARK, s * (W / 2 - 0.12), 0.92, railZ);
    bx(L, 0.08, 0.85, D * 0.7, WOOD, s * (W / 2 - 0.12), 0.85, railZ - D * 0.36);
  }
  hangingLantern(L, glow, -W / 2 + 0.6, 3.08, D / 2 + 0.1, false, 0.9);
  hangingLantern(L, glow, W / 2 - 0.6, 3.08, D / 2 + 0.1, false, 0.9);
  staticChime(L, 0, 3.28, D / 2 + 0.38, 5);
  // 吊挂式「祭器库」小匾（挂在横梁下两根木吊带间，避开前披檐遮挡）
  bx(L, 2.3, 0.52, 0.1, '#2d2822', 0, 2.66, D / 2 - 0.12);
  for (const sx of [-0.85, 0.85]) bx(L, 0.06, 0.28, 0.06, WOOD_DARK, sx, 2.98, D / 2 - 0.12);
  emit(L, out, o, yaw);
  for (const g of glow) out.push(g);

  addText(texts, o, yaw, 0, 2.66, D / 2 - 0.065, 2.14, 0.44, ['祭器库'], {
    vertical: false, bg: '#2d2822', fg: '#e4d7b4', hi: '#8a7d63', stone: false, width: 560, height: 130, seed: 31, border: 8,
  });

  // 碰撞：前栏杆（玩家身体贴着栏杆，前端正好停在栏杆视觉面）、后墙、两端
  const railFace = railZ + 0.06;
  const railBoxMid = railFace - 0.12;
  boxes.push({ ...boxAt(o, yaw, 0, railBoxMid, W / 2 + 0.05, 0.12), tag: 'armoryRail' });
  addBox(boxes, o, yaw, 0, -D / 2 + 0.12, W / 2, 0.18, 'armoryBack');
  addBox(boxes, o, yaw, -W / 2 + 0.12, 0, 0.14, D / 2, 'armorySide');
  addBox(boxes, o, yaw, W / 2 - 0.12, 0, 0.14, D / 2, 'armorySide');

  const toWorld3 = (arr) => {
    const p = worldPt(o, yaw, arr[0], arr[1], arr[2]);
    return { x: p[0], y: p[1], z: p[2] };
  };
  const focus = {};
  for (const k of Object.keys(focusLocal)) focus[k] = toWorld3(focusLocal[k]);
  const railFrontWorld = worldPt(o, yaw, 0, 0, railFace);
  const porchLP = worldPt(o, yaw, 0, 2.5, shelfZ + 0.9);
  return { boxes, focus, railFace: { x: railFrontWorld[0], z: railFrontWorld[2] }, porchLight: { x: porchLP[0], y: porchLP[1], z: porchLP[2] }, railBox: boxes.find((b) => b.tag === 'armoryRail') };
}

/* ---------------- 茶寮前茶具、炭炉与灯油架 ---------------- */
export function buildTeaCourtSet(out, glow, texts, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const L = [];
  const boxes = [];
  // 矮方茶桌与四蒲团（桌面离地 0.68）
  const tz = 0;
  bx(L, 1.9, 0.09, 1.2, '#4d3a2a', 0, 0.66, tz);
  for (const lx of [-0.78, 0.78]) for (const lz of [tz - 0.45, tz + 0.45]) bx(L, 0.09, 0.62, 0.09, '#2e231b', lx, 0.31, lz);
  // 茶具：竹托盘、粗陶壶、四只茶杯、陆沉倒好没人喝的那盏凉茶
  bx(L, 0.68, 0.03, 0.42, '#7c6a48', -0.22, 0.725, tz - 0.05);
  lathe(L, [[0, 0], [0.09, 0], [0.14, 0.09], [0.15, 0.18], [0.09, 0.24], [0.06, 0.26], [0, 0.26]], '#7b7061', -0.26, 0.74, tz - 0.06, 12);
  bm(L, [-0.4, 0.84, tz - 0.06], [-0.55, 0.95, tz - 0.06], 0.04, 0.04, '#6e6457');
  torus(L, 0.09, 0.018, '#5d5449', -0.12, 0.91, tz - 0.06, 0, Math.PI / 2, 0);
  for (const [sx, sz, c] of [[-0.1, 0.24, '#a89e8c'], [-0.44, 0.22, '#9b9180'], [0.35, -0.2, '#a29886']]) {
    cy(L, 0.07, 0.055, 0.09, 8, c, sx, 0.755, tz + sz);
    cy(L, 0.052, 0.052, 0.01, 8, '#4c4c43', sx, 0.8, tz + sz);
  }
  // 单独那盏凉茶（放在陆沉手边，颜色稍浅、液面平静）
  cy(L, 0.075, 0.058, 0.1, 10, '#c8bea8', 0.62, 0.76, tz - 0.34);
  cy(L, 0.06, 0.06, 0.01, 10, '#5d5140', 0.62, 0.812, tz - 0.34);
  for (const [px, pz] of [[-1.32, tz], [1.32, tz], [0.25, tz + 1.05], [0.1, tz - 1.05]]) {
    cy(L, 0.31, 0.33, 0.11, 12, '#777162', px, 0.055, pz);
  }
  boxes.push({ ...boxAt(o, yaw, 0, tz, 1.02, 0.66), tag: 'teaTable' });

  // 砖砌小炭炉 + 铁壶（壶嘴位置返回给 Steam 粒子）
  const sx = -2.3;
  const sz = 0.45;
  bx(L, 0.95, 0.7, 0.86, '#5c5248', sx, 0.35, sz);
  bx(L, 0.82, 0.06, 0.72, '#1f1915', sx, 0.72, sz);
  bx(L, 0.44, 0.24, 0.04, '#15110e', sx, 0.42, sz + 0.44);
  cy(glow, 0.17, 0.2, 0.05, 8, '#ff7a2e', sx, 0.75, sz);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    cy(glow, 0.045, 0.055, 0.04, 5, i % 2 ? '#ff9b3d' : '#e85c22', sx + Math.cos(a) * 0.13, 0.77, sz + Math.sin(a) * 0.12);
  }
  lathe(L, [[0, 0], [0.15, 0], [0.22, 0.14], [0.21, 0.26], [0.12, 0.3], [0.09, 0.34], [0, 0.34]], '#2f3438', sx, 0.77, sz, 12);
  bm(L, [sx + 0.19, 0.92, sz], [sx + 0.37, 1.05, sz], 0.05, 0.05, '#292d30');
  torus(L, 0.15, 0.018, '#24282b', sx, 1.13, sz, 0, 0, 0);
  addBox(boxes, o, yaw, sx, sz, 0.52, 0.48, 'charcoalStove');

  // 灶边灯油杂物架（清和支线取灯油处）：旧铜灯油壶（壶嘴缺一角）+ 折起的纸条
  const rx = 2.35;
  const rz = -0.55;
  bx(L, 1.25, 0.09, 0.66, '#4a392b', rx, 0.76, rz);
  for (const ox of [rx - 0.5, rx + 0.5]) bx(L, 0.09, 0.74, 0.09, WOOD_DARK, ox, 0.37, rz);
  lathe(L, [[0, 0], [0.13, 0], [0.18, 0.11], [0.17, 0.25], [0.1, 0.3], [0.075, 0.38], [0, 0.38]], '#8e7c55', rx - 0.24, 0.805, rz, 10);
  // 缺了一小块的壶嘴（缺角处露出暗口）
  cy(L, 0.035, 0.045, 0.2, 6, '#7c6b47', rx - 0.13, 1.08, rz + 0.04, 0.3, 0, -0.65);
  cy(L, 0.022, 0.022, 0.02, 6, '#221d16', rx - 0.07, 1.13, rz + 0.06);
  // 折起的纸条（上面三行小字纹）
  bx(L, 0.34, 0.012, 0.26, '#cfc4a8', rx + 0.26, 0.815, rz + 0.05, 0, 0.22, 0);
  for (let k = 0; k < 3; k++) bx(L, 0.2, 0.004, 0.012, '#4a4135', rx + 0.25, 0.824, rz - 0.01 + k * 0.05, 0, 0.22, 0);
  bx(L, 1.32, 0.06, 0.1, '#453426', rx, 1.45, rz - 0.32);
  bx(L, 0.58, 0.25, 0.03, '#4d3d2c', rx - 0.24, 1.3, rz - 0.25);
  addBox(boxes, o, yaw, rx, rz, 0.68, 0.38, 'oilRack');
  emit(L, out, o, yaw);

  addText(texts, o, yaw, rx - 0.24, 1.3, rz - 0.23, 0.5, 0.21, ['灯油'], {
    vertical: false, bg: '#4d3d2c', fg: '#e3d4b0', hi: '#8a7657', stone: false, width: 240, height: 100, seed: 411, fontScale: 0.95,
  });
  const steam = worldPt(o, yaw, sx + 0.37, 1.1, sz);
  const fire = worldPt(o, yaw, sx, 0.95, sz + 0.4);
  const oilSpot = worldPt(o, yaw, rx - 0.24, 1.2, rz + 0.3);
  return {
    boxes,
    steamPos: { x: steam[0], y: steam[1], z: steam[2] },
    firePos: { x: fire[0], y: fire[1], z: fire[2] },
    oilSpot: { x: oilSpot[0], y: oilSpot[1], z: oilSpot[2] },
  };
}

/* ---------------- 戒律廊 + 旧纸槽暗格 ---------------- */
function oldPaperSlotLocal(L, sx, texts, o, yaw, wallX = 1.68) {
  const xFace = wallX - 0.17;
  bx(L, 0.06, 0.78, 0.48, '#7c7971', xFace - 0.02, 1.45, sx);
  bx(L, 0.07, 0.58, 0.3, '#141618', xFace - 0.06, 1.46, sx);
  bx(L, 0.09, 0.08, 0.58, '#b6b2a7', xFace - 0.03, 1.86, sx);
  bx(L, 0.09, 0.08, 0.58, '#b6b2a7', xFace - 0.03, 1.05, sx);
  bx(L, 0.09, 0.78, 0.07, '#b6b2a7', xFace - 0.03, 1.45, sx - 0.26);
  bx(L, 0.09, 0.78, 0.07, '#b6b2a7', xFace - 0.03, 1.45, sx + 0.26);
  // 暗格抽屉拉出一指宽
  bx(L, 0.16, 0.08, 0.34, '#918d83', xFace - 0.15, 1.16, sx);
  bx(L, 0.012, 0.34, 0.17, '#c8bb99', xFace - 0.09, 1.48, sx + 0.03, 0.05, 0, 0.04);
  for (let k = 0; k < 4; k++) bx(L, 0.014, 0.012, 0.14, '#4c453b', xFace - 0.098, 1.36 + k * 0.065, sx + 0.03, 0, 0, 0);
  bm(L, [xFace - 0.105, 1.6, sx - 0.05], [xFace - 0.105, 1.38, sx + 0.08], 0.01, 0.01, '#5b5245');
  void texts; void o; void yaw;
}

export function buildCorridor(out, texts, glow, segments, yAt, { slotIndex = 8, lines = [] } = {}) {
  const wallBoxes = [];
  const pillarCircles = [];
  for (const seg of segments) {
    const o = { x: seg.x, y: yAt(seg.x, seg.z), z: seg.z };
    const yaw = seg.yaw;
    const len = seg.length + 0.14;
    const L = [];
    const isSlot = seg.index === slotIndex;
    bx(L, 3.55, 0.05, len, '#6b7173', 0, 0.018, 0);
    for (let k = -1; k <= 1; k++) {
      for (let j = -2; j <= 2; j++) {
        bx(L, 0.65, 0.022, len / 3 - 0.05, (j + k + seg.index) % 2 ? '#7f8587' : '#757c7e', j * 0.67, 0.045, k * (len / 3));
      }
    }
    // 左（local +X）刻字墙：石裙 + 白灰墙板
    bx(L, 0.3, 0.62, len, '#8d8c84', 1.7, 0.33, 0);
    bx(L, 0.28, 2.0, len, '#ccc9c0', 1.7, 1.62, 0);
    bx(L, 0.34, 0.12, len + 0.04, '#5a4b3c', 1.7, 2.64, 0);
    bx(L, 0.32, 0.09, len, '#4c3e32', 1.7, 0.66, 0);
    for (const zc of [-len / 2 + 0.22, len / 2 - 0.22]) {
      bx(L, 0.23, 2.95, 0.23, '#3d2f25', -1.5, 1.62, zc);
      bx(L, 0.38, 0.2, 0.38, '#7f807a', -1.5, 0.2, zc);
      bx(L, 0.34, 0.12, 0.34, WOOD_DARK, -1.5, 3.12, zc);
      bx(L, 0.15, 2.8, 0.15, '#3d2f25', 1.48, 1.55, zc);
      bm(L, [-1.48, 2.55, zc], [-0.85, 3.18, zc], 0.1, 0.1, WOOD_WORN);
      bm(L, [1.46, 2.6, zc], [0.92, 3.2, zc], 0.1, 0.1, WOOD_WORN);
    }
    for (const zc of [-len / 2 + 0.22, len / 2 - 0.22]) bx(L, 3.5, 0.2, 0.18, WOOD_DARK, 0, 3.2, zc);
    for (const rx of [-1.5, 0, 1.52]) bx(L, 0.14, 0.16, len, WOOD, rx, 3.34, 0);
    tileRoof(L, { cx: 0, cz: 0, yEave: 3.46, yTop: 4.22, halfSpan: 2.3, length: len + 0.08, along: 'z', dark: TILE, mid: TILE_MID });
    for (let r = 0; r < 4; r++) bx(L, 4.4, 0.1, 0.09, WOOD_DARK, 0, 3.42, -len / 2 + 0.4 + (r * (len - 0.8)) / 3);

    if (isSlot) {
      oldPaperSlotLocal(L, 0, texts, o, yaw);
      bx(L, 0.04, 0.34, 1.5, '#b5b1a6', 1.54, 2.26, 0);
      addText(texts, o, yaw, 1.515, 2.26, 0, 1.4, 0.28, ['不得私改祭名'], {
        vertical: false, bg: '#b5b1a6', fg: '#2d2b26', hi: '#d4cfc1', stone: true, width: 680, height: 130, seed: 314, fontScale: 0.95,
      }, -Math.PI / 2);
      // 暗格旁边贴着的一道小封纸
      bx(L, 0.016, 0.32, 0.1, '#d6ccb2', 1.525, 0.96, 0.42, 0.06, 0, 0.08);
    } else {
      const line = lines.length ? lines[seg.index % lines.length] : '守山者不问亲疏';
      const scratched = seg.index % 4 === 1 || seg.index % 7 === 3;
      bx(L, 0.035, 1.9, Math.min(0.96, len * 0.62), '#b5b1a6', 1.545, 1.5, 0);
      bx(L, 0.045, 0.04, Math.min(1.02, len * 0.66), '#918d82', 1.54, 2.46, 0);
      bx(L, 0.045, 0.04, Math.min(1.02, len * 0.66), '#918d82', 1.54, 0.54, 0);
      addText(texts, o, yaw, 1.518, 1.5, 0, Math.min(0.88, len * 0.58), 1.78, [line], {
        vertical: true, bg: '#b5b1a6', fg: '#34322b', hi: '#d4cfc1', stone: true, width: 190, height: 640, seed: 90 + seg.index, fontScale: 1.04, scratched,
      }, -Math.PI / 2);
    }
    if (seg.index % 5 === 2) {
      const lit = seg.index % 10 === 2;
      hangingLantern(L, lit ? glow : L, -1.18, 3.08, 0, lit, 0.78);
    }
    staticChime(L, -1.3, 3.38, len * 0.26, 4);
    emit(L, out, o, yaw);

    addBox(wallBoxes, o, yaw, 1.7, 0, 0.2, len / 2 + 0.04, 'corridorWall');
    addCircle(pillarCircles, o, yaw, -1.5, -len / 2 + 0.22, 0.15, 'corridorPillar');
  }
  return { boxes: wallBoxes, circles: pillarCircles };
}

/* ---------------- 中庭石台与八卦刻纹 ---------------- */
export function buildRitualPlatform(out, cx, cz, y, radius = 7.2) {
  const L = [];
  const rings = [[0, radius * 0.48, 0.08], [radius * 0.48, radius * 0.76, 0.12], [radius * 0.76, radius, 0.07]];
  const segs = 48;
  for (const [r0, r1, h] of rings) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p00 = [cx + Math.cos(a0) * r0, y + h, cz + Math.sin(a0) * r0];
      const p01 = [cx + Math.cos(a1) * r0, y + h, cz + Math.sin(a1) * r0];
      const p10 = [cx + Math.cos(a0) * r1, y + h, cz + Math.sin(a0) * r1];
      const p11 = [cx + Math.cos(a1) * r1, y + h, cz + Math.sin(a1) * r1];
      const col = (i + Math.round(r0)) % 3 === 0 ? '#7d8385' : (i % 2 ? '#757c7f' : '#70777b');
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...p00, ...p10, ...p11, ...p00, ...p11, ...p01], 3));
      g.computeVertexNormals();
      L.push(coloredGeo(g, col));
    }
  }
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const r = radius + 0.04;
    const tx = -Math.sin(a);
    const tz = Math.cos(a);
    bx(L, (2 * Math.PI * r) / segs + 0.03, 0.16, 0.24, i % 2 ? '#5d6469' : '#686e73', cx + Math.cos(a) * r, y + 0.06, cz + Math.sin(a) * r, 0, Math.atan2(-tz, tx), 0);
  }
  for (const rr of [radius * 0.5, radius * 0.76, radius * 0.94]) {
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      bx(L, (2 * Math.PI * rr) / 40 + 0.02, 0.018, 0.07, '#3c4449', cx + Math.cos(a) * rr, y + 0.145, cz + Math.sin(a) * rr, 0, Math.atan2(-Math.cos(a), -Math.sin(a)), 0);
    }
  }
  const gua = [[1, 1, 1], [0, 1, 1], [1, 0, 1], [0, 0, 1], [1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const rr = radius * 0.63;
    const ox = cx + Math.cos(a) * rr;
    const oz = cz + Math.sin(a) * rr;
    const tx = -Math.sin(a);
    const tz = Math.cos(a);
    const nx = Math.cos(a);
    const nz = Math.sin(a);
    const yaw = Math.atan2(-tz, tx);
    for (let r = 0; r < 3; r++) {
      const off = (r - 1) * 0.26;
      if (gua[k][r]) bx(L, 0.62, 0.018, 0.07, '#363d43', ox + nx * off, y + 0.148, oz + nz * off, 0, yaw, 0);
      else for (const s of [-1, 1]) bx(L, 0.25, 0.018, 0.07, '#363d43', ox + nx * off + tx * s * 0.19, y + 0.148, oz + nz * off + tz * s * 0.19, 0, yaw, 0);
    }
  }
  out.push(...L);
}

/** 观星台碑座下延向观后的旧石槽（不是水槽，是引魂旧径伏笔）。 */
export function buildStoneGroove(out, points, yAt) {
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx2, bz2] = points[i + 1];
    const len = Math.hypot(bx2 - ax, bz2 - az);
    const n = Math.max(1, Math.ceil(len / 0.9));
    const yaw = Math.atan2(-(bz2 - az), bx2 - ax);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const x = ax + (bx2 - ax) * t;
      const z = az + (bz2 - az) * t;
      const y = yAt(x, z);
      bx(out, len / n - 0.03, 0.03, 0.34, '#5c6468', x, y + 0.012, z, 0, yaw, 0);
      // 中间浅刻槽（平贴石板不凸成铁轨）
      bx(out, len / n - 0.06, 0.012, 0.07, '#384045', x, y + 0.03, z, 0, yaw, 0);
    }
  }
}

/* ---------------- 砌筑青苔古井 ---------------- */
export function buildAncientWell(out, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const L = [];
  const R = 1.12;
  const innerR = 0.84;
  for (let ix = -3; ix <= 3; ix++) {
    for (let iz = -3; iz <= 3; iz++) {
      const x = ix * 0.78;
      const z = iz * 0.78;
      if (Math.hypot(x, z) < 1.22 || Math.hypot(x, z) > 3.1) continue;
      bx(L, 0.72, 0.035, 0.72, (ix + iz) % 3 === 0 ? '#687171' : '#787f7d', x, 0.018, z, 0, ((ix * 7 + iz * 3) % 5) * 0.01, 0);
    }
  }
  const cols = ['#5c6462', '#68706c', '#565e5c', '#727a74'];
  for (let course = 0; course < 3; course++) {
    const n = 14;
    const y = 0.16 + course * 0.28;
    for (let i = 0; i < n; i++) {
      const a = ((i + (course % 2) * 0.5) / n) * Math.PI * 2;
      const r = (R + innerR) * 0.5;
      const tx = -Math.sin(a);
      const tz = Math.cos(a);
      const yaw = Math.atan2(-tz, tx);
      const w = (2 * Math.PI * r) / n - 0.03;
      bx(L, w, 0.27, 0.44, cols[(i + course) % cols.length], Math.cos(a) * r, y, Math.sin(a) * r, 0, yaw, 0);
      if (course === 2 && (i % 3 === 0 || i === 5)) {
        bx(L, w * 0.7, 0.03, 0.3, '#455a3f', Math.cos(a) * r, y + 0.145, Math.sin(a) * r, 0, yaw, 0);
      }
    }
  }
  // 压顶石圈（外半径 ~1.18，顶高 1.12）
  const nCap = 16;
  for (let i = 0; i < nCap; i++) {
    const a = (i / nCap) * Math.PI * 2;
    const r = (R + innerR) * 0.5 + 0.02;
    const yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
    bx(L, (2 * Math.PI * r) / nCap - 0.02, 0.2, 0.47, i % 3 === 0 ? '#7f847c' : '#8e9289', Math.cos(a) * r, 1.02, Math.sin(a) * r, 0, yaw, 0);
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    bx(L, 0.32, 0.82, 0.1, '#2d3738', Math.cos(a) * innerR, 0.55, Math.sin(a) * innerR, 0, -a + Math.PI / 2, 0);
  }
  // 井边打水桶与盘绳
  lathe(L, [[0, 0], [0.2, 0], [0.23, 0.06], [0.25, 0.42], [0, 0.42]], '#756049', 1.95, 0, 0.65, 12);
  for (const yy of [0.12, 0.36]) torus(L, 0.225, 0.015, '#3d3f40', 1.95, yy, 0.65, Math.PI / 2, 0, 0);
  for (let k = 0; k < 3; k++) torus(L, 0.2 + k * 0.04, 0.02, '#8b7a58', -1.75, 0.03 + k * 0.03, 0.9, Math.PI / 2, 0, 0);
  emit(L, out, o, spec.yaw || 0);
  return { waterY: o.y + 0.94, waterR: innerR + 0.05, outerR: 1.18 };
}

/* ---------------- 井壁单向石阶：石门套 + 石阶 + 三句刻字 + 玉片缺纹 ---------------- */
/**
 * 门脸朝 local +Z。固定门框前脸在 lz = +0.85（世界 x = STAIR_GATE.x + 0.85）。
 * 封石在门框后侧滑槽（lz = 0.185）左右滑开，由 <WellStairDoor> 单独渲染移动；
 * 碰撞使用固定 STAIR_GATE_BOX（前表面 lz = 0.85），门前有可见石门坎石，不穿模、不坠井。
 */
/** 错缝石块砌墙面（局部矩形块拼贴，前面在 lz，2cm 灰缝，四色冷灰石）。 */
function coursedStonePatch(L, x0, y0, w, h, lzFace, depth = 0.36, seed = 3, palette = ['#767c79', '#828884', '#6e7472', '#8c918c']) {
  const rowH = 0.31;
  const rows = Math.max(1, Math.round(h / rowH));
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const yy = y0 + (r + 0.5) * rh;
    const bw0 = 0.66;
    const cols = Math.max(1, Math.round(w / bw0));
    const bw = w / cols;
    for (let c = 0; c < cols; c++) {
      const lx = x0 - w / 2 + (c + 0.5) * bw;
      const idx = (r * 7 + c * 3 + seed) % palette.length;
      // 每块独立盒子，底面统一在 lzFace - depth，前面平齐在 lzFace
      bx(L, bw - 0.022, rh - 0.022, depth, palette[idx], lx, yy, lzFace - depth / 2);
    }
  }
}

export function buildWellStairPortal(out, metal, texts, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const L = [];
  const M = [];
  // 立面整体左右对称：lx ∈ [-6.4, 6.4]（世界 z ∈ [-17.4, -4.6]），前脸统一在 lz = 0.855（碰撞前表面 lz = 0.85）
  // 洞口净宽 3.12m（lx ∈ [-1.56, 1.56]），门扇滑槽 lz ∈ [-0.005, 0.375]，滑入门右侧石腔后藏于 lx ∈ [1.8, 5.3]

  // 两侧墙脚石座（不伸进洞口，绝不盖住石阶）
  for (const s of [-1, 1]) bx(L, 4.84, 0.42, 1.3, '#6c7370', s * 3.99, -0.06, 0.2);
  // 洞口低石门槛：顶面 y=0.10，前脸 lz=0.85（与固定碰撞前表面严格一致，可见石坎不挡第一级视线）
  bx(L, 3.12, 0.36, 0.27, '#7f8682', 0, -0.08, 0.715);
  bx(L, 2.96, 0.02, 0.06, '#5b6360', 0, 0.104, 0.81);

  // 左右门套前石皮（lzFace = 0.855，厚 0.43 → 背面 lz = 0.425，正好在滑门槽前）
  coursedStonePatch(L, -4.74, 0.12, 3.32, 2.76, 0.855, 0.43, 19);
  coursedStonePatch(L, -2.33, 0.12, 1.5, 2.76, 0.855, 0.43, 11);
  coursedStonePatch(L, 3.99, 0.12, 4.82, 2.76, 0.855, 0.43, 17);

  // 滑门槽后的暗石背壁（前脸 lz = -0.05，左右内沿严格停在 lx = ∓1.60，洞口内无任何遮挡）
  bx(L, 4.82, 4.4, 0.32, '#495154', -4.01, 2.0, -0.21);
  bx(L, 4.82, 4.4, 0.32, '#495154', 4.01, 2.0, -0.21);

  // 洞道两侧壁、洞顶与深处黑壁（洞顶下沿 y = 2.88，高于滑门扇顶 2.87）
  for (const s of [-1, 1]) bx(L, 0.5, 6.6, 5.0, '#3b4448', s * 1.81, 0.2, -1.9);
  bx(L, 3.2, 0.62, 5.0, '#4a5356', 0, 3.19, -1.9);
  bx(L, 3.2, 6.6, 0.3, '#070a0d', 0, -0.5, -4.35);

  // 门楣横带（y ∈ [2.88, 4.42]，前脸与石柱齐平 lz = 0.855）+ 简洁古山纹圆浮雕（不重复刻石阶三句）
  coursedStonePatch(L, 0, 2.88, 12.8, 1.54, 0.855, 0.43, 21, ['#7b817d', '#878c88', '#737976']);
  torus(L, 0.42, 0.03, '#5d6462', 0, 3.65, 0.865);
  torus(L, 0.28, 0.02, '#555c5a', 0, 3.65, 0.868);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      bx(L, 0.62 - k * 0.1, 0.035, 0.03, '#59605e', s * (1.15 + k * 0.22), 3.48 + k * 0.15, 0.862);
    }
  }
  // 腰线挑石（y = 4.44）与上层退台砌石、压顶石（全部关于 lx = 0 对称）
  bx(L, 12.95, 0.13, 0.58, '#8c928d', 0, 4.46, 0.6);
  bx(L, 12.4, 1.1, 0.72, '#6c7371', 0, 5.04, 0.14);
  coursedStonePatch(L, 0, 4.53, 12.8, 1.06, 0.6, 0.16, 29, ['#747a77', '#7f8581', '#6c7270', '#888d88']);
  bx(L, 13.1, 0.2, 1.1, '#545b5c', 0, 5.64, 0.24);
  bx(L, 12.8, 0.14, 0.88, '#6a716f', 0, 5.8, 0.26);
  mossSpot(L, -3.6, 4.53, 0.62, 0.9, 0.06);
  mossSpot(L, 3.5, 4.53, 0.62, 1.1, 0.06);

  // 左柱井壁缺角旧纹：圆山纹环 + 玉片形凹槽（与 WellSlidingDoor 的 slotLocal lx=-2.33 一致）
  const jlx = -2.33;
  torus(L, 0.33, 0.022, '#535a58', jlx, 1.72, 0.862);
  torus(L, 0.24, 0.014, '#4b5250', jlx, 1.72, 0.862);
  for (let k = 0; k < 3; k++) {
    bm(L, [jlx - 0.42, 1.72 - 0.32 + k * 0.3, 0.86], [jlx - 0.3, 1.72 - 0.24 + k * 0.3, 0.86], 0.016, 0.016, '#484f4d');
    bm(L, [jlx + 0.3, 1.72 - 0.24 + k * 0.3, 0.86], [jlx + 0.42, 1.72 - 0.32 + k * 0.3, 0.86], 0.016, 0.016, '#484f4d');
  }
  bx(L, 0.26, 0.42, 0.04, '#161b1d', jlx, 1.72, 0.856);
  bx(L, 0.08, 0.11, 0.04, '#161b1d', jlx + 0.135, 1.72 + 0.05, 0.856);

  // 门内斜向山腹下行石阶（14 级宽踏步，盒体严格首尾相接零重叠，实心落到井槽底 y=-3.5 绝不漏地）
  // 头三级宽踏 0.40m、缓降 0.10m：踏面 yTop = 0.34 / 0.24 / 0.14，三句刻字直接刻在各自踏面上（与台词逐字对应）
  const stepTexts = ['门内不问来处', '门外不问归处', '入者自负'];
  for (let i = 0; i < 14; i++) {
    const frontL = 0.6 - i * 0.4; // 第 i 级前缘 lz；后缘 = frontL - 0.4（即第 i+1 级前缘）
    const yTop = i < 3 ? 0.34 - i * 0.1 : 0.14 - (i - 2) * 0.14;
    const h = yTop + 3.5;
    const col = i < 3 ? (i % 2 ? '#a9b0aa' : '#b8beb8') : i % 2 ? '#4d5659' : '#576063';
    bx(L, 3.12, h, 0.4, col, 0, yTop - h / 2, frontL - 0.2);
    if (i < 3) {
      addText(texts, o, yaw, 0, yTop + 0.008, frontL - 0.2, 2.84, 0.32, [stepTexts[i]], {
        vertical: false, transparentBg: true, fg: '#1a201f', hi: '#eef1e8', stone: true, width: 880, height: 100, seed: 540 + i, fontScale: 1.22,
      }, 0, true);
    }
  }

  // 洞口两侧石灯（火芯按玄一点灯状态点亮；门环只装在会滑动的门扇上，不在门洞里留悬空环）
  const lampFlames = [];
  for (const s of [-1, 1]) {
    buildGreatStoneLamp(L, [], s * 1.3, 0.1, 0.68, 0.22, false);
    const wp = worldPt(o, yaw, s * 1.3, 0.1 + 2.95 * 0.22, 0.68);
    lampFlames.push({ x: wp[0], y: wp[1], z: wp[2] });
  }
  void M;

  emit(L, out, o, yaw);
  emit(M, metal, o, yaw);

  return {
    jadeSlot: (() => { const p = worldPt(o, yaw, jlx, 1.72, 0.91); return { x: p[0], y: p[1], z: p[2] }; })(),
    lampFlames,
    doorClosedLocal: { lx: 0, ly: 1.44, lz: 0.185 },
    doorOpenOffset: 3.55,
    boxes: [],
  };
}

/** 滑动的厚石封门扇（局部原点在门扇中心，返回一个合并好的 BufferGeometry）。 */
export function buildWellDoorLeaf() {
  const L = [];
  const w = 3.5;
  const h = 2.86;
  const d = 0.38;
  // 错缝条石面
  const rows = 6;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const y = -h / 2 + (r + 0.5) * rh;
    const cols = r % 2 ? 3 : 4;
    for (let c = 0; c < cols; c++) {
      const cw = w / cols;
      const x = -w / 2 + (c + 0.5) * cw;
      bx(L, cw - 0.02, rh - 0.02, d, (r + c) % 3 === 0 ? '#707673' : (r + c) % 2 ? '#7d837f' : '#878d88', x, y, 0);
    }
  }
  // 正面古石门环与山纹浮雕
  for (const zf of [d / 2 + 0.012, -d / 2 - 0.012]) {
    torus(L, 0.92, 0.045, '#646a67', 0, 0, zf);
    torus(L, 0.68, 0.03, '#5d6360', 0, 0, zf);
    for (let k = 0; k < 5; k++) {
      const yy = -0.7 + k * 0.35;
      bm(L, [-1.2, yy - 0.1, zf], [-0.7, yy + 0.08, zf], 0.035, 0.035, '#555b58');
      bm(L, [0.7, yy + 0.08, zf], [1.2, yy - 0.1, zf], 0.035, 0.035, '#555b58');
    }
    torus(L, 0.14, 0.03, '#565c5d', -0.45, -0.15, zf);
    torus(L, 0.14, 0.03, '#565c5d', 0.45, -0.15, zf);
  }
  const merged = mergeGeometries(L.map((g) => g), false);
  for (const g of L) g.dispose();
  merged.computeBoundingSphere();
  return merged;
}

/* ---------------- 观星台浑仪与星台护壁 ---------------- */
export function buildArmillary(out, metal, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const s = spec.scale ?? 1;
  const L = [];
  const M = [];
  // 石座八角须弥座
  cy(L, 1.55 * s, 1.7 * s, 0.24 * s, 8, '#666d72', 0, 0.12 * s, 0);
  cy(L, 1.35 * s, 1.5 * s, 0.28 * s, 8, '#787f83', 0, 0.38 * s, 0);
  cy(L, 1.05 * s, 1.25 * s, 0.32 * s, 8, '#6c7378', 0, 0.68 * s, 0);
  cy(L, 1.25 * s, 1.05 * s, 0.18 * s, 8, '#7f868a', 0, 0.92 * s, 0);
  // 青铜四龙/云纹支柱托起地平环
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const x0 = Math.cos(a) * 0.85 * s;
    const z0 = Math.sin(a) * 0.85 * s;
    const x1 = Math.cos(a) * 1.45 * s;
    const z1 = Math.sin(a) * 1.45 * s;
    cb(M, [x0, 0.95 * s, z0], [x1, 1.45 * s, z1], 0.085 * s, '#5d5742', 6);
    sp(M, 0.14 * s, '#6c6348', x1, 1.45 * s, z1);
  }
  // 地平环与刻字方位圈
  torus(M, 1.62 * s, 0.075 * s, '#7b6c49', 0, 1.55 * s, 0, Math.PI / 2, 0, 0);
  torus(M, 1.42 * s, 0.04 * s, '#5c533c', 0, 1.55 * s, 0, Math.PI / 2, 0, 0);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const rr = 1.62 * s;
    boxPart(M, 0.025 * s, 0.09 * s, (i % 4 === 0 ? 0.16 : 0.09) * s, '#8d7d55', Math.cos(a) * rr, 1.61 * s, Math.sin(a) * rr, [0, -a, 0]);
  }
  // 赤道环、子午双环（不同倾角同心环）
  const cyM = 2.95 * s;
  const tiltSpecs = [[0.42, 0, '#6e6347'], [0, Math.PI / 2, '#85754f'], [0.42, Math.PI / 2 + 0.28, '#5a533e']];
  for (const [rx, rz, col] of tiltSpecs) {
    torus(M, 1.34 * s, 0.055 * s, col, 0, cyM, 0, Math.PI / 2 + rx, 0, rz);
  }
  torus(M, 1.08 * s, 0.045 * s, '#8b7b52', 0, cyM, 0, Math.PI / 2, 0.38, 0.2);
  // 窥管（斜指天极）与十字横梁
  cb(M, [-0.85 * s, cyM - 1.0 * s, -0.6 * s], [0.88 * s, cyM + 1.05 * s, 0.62 * s], 0.075 * s, '#4d4939', 8);
  cy(M, 0.09 * s, 0.09 * s, 0.12 * s, 8, '#8b7b52', 0.9 * s, cyM + 1.07 * s, 0.63 * s, 0.7, 0, -0.68);
  // 中心天极轴
  cb(M, [0, cyM - 1.45 * s, 0], [0, cyM + 1.45 * s, 0], 0.03 * s, '#8b7b52', 6);
  sp(M, 0.11 * s, '#a8935e', 0, cyM + 1.46 * s, 0);

  emit(L, out, o, spec.yaw || 0);
  emit(M, metal, o, spec.yaw || 0);
  return { circle: { x: spec.x, z: spec.z, r: 1.62 * s } };
}

/** 观星台高台外沿层砌石护壁（让高台看起来是石砌高台而不是土坡），上下石阶口留空。 */
export function buildTerraceRetainingWall(out, cx, cz, rx, rz, rFrac, baseY, topY, skipFn) {
  const L = [];
  const n = 108;
  const courses = 5;
  for (let c = 0; c < courses; c++) {
    const y = baseY + ((topY - baseY) * (c + 0.5)) / courses;
    const h = (topY - baseY) / courses - 0.022;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const x = cx + Math.cos(am) * rx * rFrac;
      const z = cz + Math.sin(am) * rz * rFrac;
      if (skipFn && skipFn(x, z, am)) continue;
      const x0 = cx + Math.cos(a0) * rx * rFrac;
      const z0 = cz + Math.sin(a0) * rz * rFrac;
      const x1 = cx + Math.cos(a1) * rx * rFrac;
      const z1 = cz + Math.sin(a1) * rz * rFrac;
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(-(z1 - z0), x1 - x0);
      const col = (i + c) % 4 === 0 ? '#6d7478' : (i + c) % 2 ? '#7b8286' : '#757c80';
      bx(L, segLen - 0.018, h, 0.42, col, x, y + (c === courses - 1 ? 0.02 : 0), z, 0, yaw, 0);
    }
  }
  // 顶面压沿石（台面内沿一圈齐平压顶）
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const x = cx + Math.cos(am) * rx * rFrac;
    const z = cz + Math.sin(am) * rz * rFrac;
    if (skipFn && skipFn(x, z, am)) continue;
    const x0 = cx + Math.cos(a0) * (rx * rFrac - 0.25);
    const z0 = cz + Math.sin(a0) * (rz * rFrac - 0.25);
    const x1 = cx + Math.cos(a1) * (rx * rFrac - 0.25);
    const z1 = cz + Math.sin(a1) * (rz * rFrac - 0.25);
    const segLen = Math.hypot(x1 - x0, z1 - z0) + 0.2;
    bx(L, segLen, 0.12, 0.56, i % 2 ? '#8c9295' : '#83898d', x, topY - 0.02, z, 0, Math.atan2(-(z1 - z0), x1 - x0), 0);
  }
  out.push(...L);
}

/* ---------------- 山路铺装：贴合坡面的青石板 + 踏阶线 + 路缘勒石 ---------------- */
export function buildMountainPaving(out, { routes, pads = [], walkSdf, yAt, seed = 65, exclude = null, step = 0.92, palette = ['#687176', '#727a7f', '#60696f', '#7b8286', '#687277'] }) {
  let seedN = seed >>> 0;
  const rnd = () => { seedN = (seedN * 1664525 + 1013904223) >>> 0; return seedN / 4294967296; };
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const r of routes) for (const p of r.points) {
    minX = Math.min(minX, p[0] - p[2] - 2);
    maxX = Math.max(maxX, p[0] + p[2] + 2);
    minZ = Math.min(minZ, p[1] - p[2] - 2);
    maxZ = Math.max(maxZ, p[1] + p[2] + 2);
  }
  for (const p of pads) {
    minX = Math.min(minX, p.x - p.rx - 1);
    maxX = Math.max(maxX, p.x + p.rx + 1);
    minZ = Math.min(minZ, p.z - p.rz - 1);
    maxZ = Math.max(maxZ, p.z + p.rz + 1);
  }
  for (let z = Math.floor(minZ / step) * step; z <= maxZ; z += step) {
    for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) {
      if (walkSdf(x, z) > -0.12) continue;
      if (exclude && exclude(x, z)) continue;
      const r1 = rnd(); const r2 = rnd(); const r3 = rnd();
      const jx = x + (r1 - 0.5) * 0.05 + ((Math.round(z / step) % 2) * 0.22);
      const jz = z + (r2 - 0.5) * 0.04;
      if (walkSdf(jx, jz) > -0.12) continue;
      if (exclude && exclude(jx, jz)) continue;
      const w = step - 0.06 - r2 * 0.03;
      const d = step - 0.06 - r3 * 0.03;
      const y = yAt(jx, jz);
      // 厚板下延 0.12m 埋进坡里，顶面只高出地面 1.5cm，绝不悬空
      boxPart(out, w, 0.14, d, palette[Math.floor(r1 * palette.length) % palette.length], jx, y - 0.055 + (r3 - 0.5) * 0.004, jz, [0, (r2 - 0.5) * 0.02, 0]);
      if (r3 > 0.962) boxPart(out, w * 0.3, 0.02, d * 0.28, '#364739', jx + w * 0.22, y + 0.02, jz - d * 0.2);
    }
  }
  // 路外沿一圈勒石 / 护边石（看得见的路界，也提示崖边）
  for (const r of routes) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i];
      const b = r.points[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n = Math.max(1, Math.ceil(len / 0.85));
      const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const cx = a[0] + (b[0] - a[0]) * t;
        const cz = a[1] + (b[1] - a[1]) * t;
        const half = (a[2] + (b[2] - a[2]) * t) * 0.92;
        const nx = Math.cos(yaw);
        const nz = -Math.sin(yaw);
        for (const s of [-1, 1]) {
          const px = cx + nx * s * half;
          const pz = cz + nz * s * half;
          // 必须是真正的外侧边界：外侧 1.3m 已出可走区，内侧 1.3m 与前后都深处可走区（路口交汇处不放勒石）
          if (walkSdf(px, pz) < -0.25 || walkSdf(px + nx * s * 1.3, pz + nz * s * 1.3) < 0.02) continue;
          if (walkSdf(px - nx * s * 1.3, pz - nz * s * 1.3) > -0.85) continue;
          const tdx = Math.sin(yaw);
          const tdz = Math.cos(yaw);
          if (walkSdf(px - tdx * 1.1, pz - tdz * 1.1) > -0.35 || walkSdf(px + tdx * 1.1, pz + tdz * 1.1) > -0.35) continue;
          if (exclude && exclude(px, pz)) continue;
          boxPart(out, 0.24, 0.2, (len / n) * 0.94, '#555e63', px, yAt(px, pz) + 0.01, pz, [0, yaw, 0]);
        }
      }
    }
  }
}

/* ---------------- 人物三维小像（合并进场景大网格，无贴图纸片感） ---------------- */
function robedBody(L, robe, robeShade, skin, hair, height = 1.65, stoop = 0) {
  const k = height / 1.65;
  cy(L, 0.17 * k, 0.31 * k, 0.95 * k, 10, robe, 0, 0.54 * k, 0, stoop, 0, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    bx(L, 0.035 * k, 0.88 * k, 0.04 * k, i % 2 ? robeShade : robe, Math.sin(a) * 0.26 * k, 0.52 * k, Math.cos(a) * 0.26 * k, stoop, a, 0);
  }
  sp(L, 0.21 * k, robe, 0, 1.17 * k, stoop * 0.25, 1.15, 0.75, 0.85);
  bm(L, [-0.15 * k, 1.32 * k, 0.14 * k], [0.12 * k, 1.02 * k, 0.18 * k], 0.045 * k, 0.03 * k, '#d8d3c5');
  cy(L, 0.21 * k, 0.21 * k, 0.07 * k, 10, '#2b2a27', 0, 0.98 * k, 0);
  sp(L, 0.105 * k, skin, 0, 1.46 * k, stoop * 0.4 + 0.02, 0.94, 1.12, 0.96);
  sp(L, 0.11 * k, hair, 0, 1.5 * k, stoop * 0.4 - 0.03, 1, 0.95, 1);
  sp(L, 0.062 * k, hair, 0, 1.64 * k, stoop * 0.4 - 0.02, 1, 1.1, 1);
  cy(L, 0.012 * k, 0.012 * k, 0.22 * k, 5, '#5b4430', 0, 1.63 * k, stoop * 0.4 - 0.02, 0, 0, Math.PI / 2);
  bx(L, 0.11 * k, 0.06 * k, 0.2 * k, '#242424', -0.09 * k, 0.04 * k, 0.06);
  bx(L, 0.11 * k, 0.06 * k, 0.2 * k, '#242424', 0.09 * k, 0.04 * k, 0.06);
}

export function buildQinghe(out, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const L = [];
  robedBody(L, '#3f5260', '#354652', '#d6bba2', '#23252b', 1.52);
  bm(L, [-0.22, 1.2, 0.03], [-0.2, 1.02, 0.28], 0.12, 0.13, '#3f5260');
  bm(L, [0.22, 1.2, 0.03], [0.2, 1.02, 0.28], 0.12, 0.13, '#3f5260');
  sp(L, 0.045, '#d6bba2', -0.18, 1.03, 0.3);
  sp(L, 0.045, '#d6bba2', 0.18, 1.03, 0.3);
  cy(L, 0.26, 0.24, 0.035, 12, '#5a4330', 0, 1.06, 0.32);
  for (const [cx, cz] of [[-0.11, 0.3], [0.1, 0.31], [0, 0.4]]) {
    cy(L, 0.04, 0.032, 0.07, 8, '#a69c8a', cx, 1.11, cz);
  }
  emit(L, out, o, yaw);
}

export function buildXuanyi(out, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const L = [];
  robedBody(L, '#62655e', '#51544e', '#c7b8a7', '#cfd1cb', 1.68, 0.22);
  bx(L, 0.09, 0.1, 0.05, '#d5d6d0', 0, 1.38, 0.2, 0.22, 0, 0);
  bm(L, [-0.22, 1.25, 0.08], [-0.12, 1.02, 0.4], 0.12, 0.13, '#62655e');
  bm(L, [0.22, 1.25, 0.08], [0.16, 1.16, 0.36], 0.12, 0.13, '#62655e');
  sp(L, 0.042, '#c7b8a7', -0.12, 1.02, 0.4);
  sp(L, 0.042, '#c7b8a7', 0.16, 1.16, 0.36);
  cb(L, [0.16, 1.24, 0.42], [-0.18, 0.05, 0.98], 0.024, '#8f7b4f', 6);
  for (let i = 0; i < 11; i++) {
    const spread = (i / 10 - 0.5) * 0.5;
    cb(L, [-0.16, 0.15, 0.92], [-0.18 + spread, 0.01, 1.22 + Math.abs(spread) * 0.15], 0.012, i % 2 ? '#a68c58' : '#8d7648', 4);
  }
  for (let i = 0; i < 14; i++) {
    const a = i * 2.1;
    const r = 0.5 + (i % 4) * 0.32;
    bx(L, 0.15, 0.012, 0.09, i % 3 ? '#7d6b43' : '#948156', Math.cos(a) * r, 0.02, 1.05 + Math.sin(a) * r, 0, a, 0);
  }
  // 竹簸箕
  cy(L, 0.26, 0.22, 0.09, 10, '#9b865a', 0.75, 0.05, 0.65);
  for (let i = 0; i < 6; i++) bx(L, 0.12, 0.015, 0.08, '#7e6b44', 0.7 + (i % 3) * 0.06, 0.1, 0.6 + Math.floor(i / 3) * 0.08, 0, i, 0);
  emit(L, out, o, yaw);
}

export function buildSeatedDrinker(out, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const L = [];
  const robe = '#3c3832';
  const shade = '#2f2c27';
  cy(L, 0.2, 0.33, 0.68, 10, robe, 0, 0.4, -0.05, -0.18, 0, 0);
  sp(L, 0.11, '#b8a38e', 0, 0.96, -0.08, 0.95, 1.08, 0.95);
  sp(L, 0.12, '#27251f', 0, 1.0, -0.11, 1, 0.85, 1);
  for (const s of [-1, 1]) {
    bm(L, [s * 0.14, 0.36, 0.04], [s * 0.2, 0.42, 0.38], 0.15, 0.15, robe);
    bm(L, [s * 0.2, 0.42, 0.38], [s * 0.22, 0.08, 0.46], 0.12, 0.12, shade);
  }
  sp(L, 0.12, '#9b7543', 0.38, 0.26, 0.28, 1, 1.15, 1);
  sp(L, 0.085, '#ab8047', 0.38, 0.45, 0.28, 1, 1.1, 1);
  cy(L, 0.03, 0.03, 0.07, 6, '#3c2b1b', 0.38, 0.56, 0.28);
  emit(L, out, o, yaw);
}

/** 封门旧殿门前交叉封门木条与封纸（位置按殿门世界坐标，yaw 让正面朝 +Z 来向）。 */
export function buildDoorSealCross(out, metal, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const L = [];
  const M = [];
  const w = spec.width ?? 2.6;
  const y0 = spec.lift ?? 1.3;
  // 两根斜交封门旧木板
  bm(L, [-w * 0.5, y0 - 0.55, 0], [w * 0.5, y0 + 0.55, 0], 0.16, 0.07, '#4f3d2d');
  bm(L, [-w * 0.5, y0 + 0.55, 0.05], [w * 0.5, y0 - 0.55, 0.05], 0.16, 0.07, '#463629');
  // 横向旧封门横木
  bx(L, w * 1.05, 0.18, 0.1, '#3b2d22', 0, y0 - 0.15, -0.02);
  // 铁锁链与铁锁
  for (let k = -6; k <= 6; k++) {
    torus(M, 0.045, 0.013, '#585e63', k * 0.11, y0 + k * 0.05 * 0.4, 0.09, k % 2 ? Math.PI / 2 : 0, 0, 0.3);
  }
  bx(M, 0.22, 0.28, 0.12, '#5f6059', 0, y0 - 0.05, 0.14);
  torus(M, 0.09, 0.02, '#6a6b63', 0, y0 + 0.12, 0.14);
  // 四道褪色封条（斜贴交叉纸条）
  for (const s of [-1, 1]) {
    bx(L, 0.16, 1.25, 0.015, '#cfc5ad', s * 0.45, y0 + 0.05, 0.11, 0, 0, s * 0.72);
    for (let r = 0; r < 4; r++) bx(L, 0.05, 0.06, 0.018, '#5b2e26', s * 0.45 + s * (r - 1.5) * 0.1, y0 + 0.05 + (r - 1.5) * 0.14, 0.12, 0, 0, s * 0.72);
  }
  emit(L, out, o, yaw);
  emit(M, metal, o, yaw);
}

/* ---------------- 程序化苔石/山石（无雪顶、不近黑、底脚深埋坡里不悬空） ---------------- */
function hash3Pos(x, y, z, seed) {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
  return v - Math.floor(v);
}

export function buildRockCluster(out, x, y, z, scale = 1, seed = 1, { count = 3, spread = 0.7, moss = true, tint = null } = {}) {
  for (let k = 0; k < count; k++) {
    const r = scale * (k === 0 ? 0.62 : 0.36 + ((k * 37 + seed) % 10) * 0.022);
    const a = k * 2.399 + seed;
    const d = k === 0 ? 0 : spread * scale * (0.4 + ((k * 53) % 7) * 0.07);
    const ox = Math.cos(a) * d;
    const oz = Math.sin(a) * d;
    let g = new THREE.IcosahedronGeometry(r, 1);
    const pos = g.attributes.position;
    // 按位置键做确定性位移，公共顶点移动一致，不开裂
    for (let i = 0; i < pos.count; i++) {
      const px = Math.round(pos.getX(i) * 500) / 500;
      const py = Math.round(pos.getY(i) * 500) / 500;
      const pz = Math.round(pos.getZ(i) * 500) / 500;
      const h = hash3Pos(px / (r || 1), py / (r || 1), pz / (r || 1), seed + k * 11);
      const f = 0.8 + h * 0.38;
      pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i) * f);
    }
    g.scale(1.15 + (k % 2) * 0.2, 0.66 + (k % 3) * 0.08, 0.95);
    g.rotateY(a * 0.7);
    g.computeVertexNormals();
    const nor = g.attributes.normal;
    const n = pos.count;
    const col = new Float32Array(n * 3);
    const baseC = new THREE.Color(tint || '#687176');
    const mossC = new THREE.Color('#4b5f43');
    for (let t = 0; t < n; t += 3) {
      const ny = nor.getY(t);
      const h = hash3Pos(pos.getX(t), pos.getY(t), pos.getZ(t), seed + 77);
      const c = baseC.clone().multiplyScalar(0.82 + h * 0.32 + Math.max(0, ny) * 0.12);
      if (moss && ny > 0.58 && h > 0.42) c.lerp(mossC, 0.62);
      for (let j = 0; j < 3; j++) {
        col[(t + j) * 3] = c.r;
        col[(t + j) * 3 + 1] = c.g;
        col[(t + j) * 3 + 2] = c.b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
    // 与 boxPart/coloredGeo 保持完全一致的几何属性集（position、normal、color），否则 mergeGeometries 会拒合
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
    if (g.index) { const ni = g.toNonIndexed(); g.dispose(); g = ni; }
    // 底脚往下埋到地面以下约 0.28*r，斜坡上也绝不露悬空底
    g.translate(x + ox, y - r * 0.18, z + oz);
    out.push(g);
  }
}

/* ---------------- 封门旧殿（白墙灰裙深木、紧闭木门交叉封条、瓦顶） ---------------- */
export function buildSealedOldHall(out, texts, metal, spec) {
  const o = { x: spec.x, y: spec.y, z: spec.z };
  const yaw = spec.yaw ?? 0;
  const W = spec.width ?? 10.4;
  const D = spec.depth ?? 6.4;
  const hw = W / 2;
  const hd = D / 2;
  const L = [];
  const M = [];

  // 台基：外圈错缝石砌面砖（不是一整块光盒子）
  bx(L, W + 0.7, 0.4, D + 0.7, '#7c7a73', 0, 0.2, 0);
  bx(L, W + 0.85, 0.08, D + 0.85, '#8f8c84', 0, 0.44, 0);
  const courses = 2;
  for (let c = 0; c < courses; c++) {
    const yy = 0.1 + c * 0.2;
    const nx = 18;
    for (let i = 0; i < nx; i++) {
      const bw = (W + 0.7) / nx;
      bx(L, bw - 0.025, 0.185, 0.08, (i + c) % 3 === 0 ? '#74726b' : '#85837b', -(W + 0.7) / 2 + (i + 0.5) * bw, yy, hd + 0.35);
      bx(L, bw - 0.025, 0.185, 0.08, (i + c) % 2 ? '#7a7870' : '#88867e', -(W + 0.7) / 2 + (i + 0.5) * bw, yy, -hd - 0.35);
    }
  }
  // 门前三级石阶与垂带石（外沿伸到 local z = hd + 1.15）
  for (let i = 0; i < 3; i++) {
    const topH = 0.34 - i * 0.13;
    bx(L, 5.2 + i * 0.2, topH + 0.18, 0.38, i % 2 ? '#8d8b83' : '#96948c', 0, (topH - 0.18) * 0.5, hd + 0.52 + i * 0.34);
  }
  for (const s of [-1, 1]) bx(L, 0.42, 0.5, 1.35, '#76746d', s * 2.85, 0.25, hd + 0.75);

  // 墙身：灰石墙裙 + 白灰墙面 + 木柱木枋（四面都有柱框线，绕到背面也完整）
  bx(L, W, 0.78, D, '#8a877f', 0, 0.48 + 0.39, 0);
  bx(L, W - 0.06, 2.55, D - 0.06, '#d0cdc3', 0, 1.26 + 1.275, 0);
  // 上下木腰线
  for (const yy of [1.25, 3.78]) bx(L, W + 0.06, 0.12, D + 0.06, WOOD_DARK, 0, yy, 0);

  // 正立面（local +Z，门面在 lz = hd + 0.03）
  const doorW = 2.9;
  bx(L, doorW + 0.4, 3.05, 0.12, WOOD_DARK, 0, 1.95, hd + 0.01);
  for (let i = 0; i < 12; i++) {
    bx(L, 0.215, 2.85, 0.08, i % 2 ? '#3a2f26' : '#44382e', -doorW / 2 + 0.13 + i * (doorW / 12), 1.92, hd + 0.05);
  }
  for (const yy of [0.85, 1.85, 2.85]) {
    bx(L, doorW - 0.1, 0.11, 0.04, '#262320', 0, yy, hd + 0.1);
    for (let k = -5; k <= 5; k++) sp(L, 0.03, '#6e685e', k * 0.24, yy, hd + 0.125, 1, 1, 0.6);
  }
  // 门栓铁锁与铜环
  bx(M, 1.8, 0.13, 0.08, '#3b3f43', 0, 1.42, hd + 0.12);
  for (const s of [-1, 1]) {
    torus(M, 0.1, 0.022, '#7d7258', s * 0.22, 1.3, hd + 0.14);
    sp(M, 0.04, '#6c634f', s * 0.22, 1.4, hd + 0.12);
  }
  // 交叉铁链与铁锁
  bm(M, [-1.15, 0.95, hd + 0.15], [1.15, 2.45, hd + 0.15], 0.045, 0.045, '#4d545a');
  bm(M, [-1.15, 2.45, hd + 0.15], [1.15, 0.95, hd + 0.15], 0.045, 0.045, '#4d545a');
  bx(M, 0.22, 0.26, 0.1, '#5e5f57', 0, 1.55, hd + 0.2);
  // 交叉封门旧木板与褪色封纸
  bm(L, [-1.55, 1.15, hd + 0.2], [1.55, 2.65, hd + 0.2], 0.15, 0.07, '#4f3d2d');
  bm(L, [-1.55, 2.65, hd + 0.24], [1.55, 1.15, hd + 0.24], 0.15, 0.07, '#47362a');
  for (const s of [-1, 1]) {
    bx(L, 0.15, 1.15, 0.015, '#cdc3ab', s * 0.42, 1.9, hd + 0.26, 0, 0, s * 0.72);
    for (let r = 0; r < 4; r++) bx(L, 0.05, 0.06, 0.018, '#5b2e26', s * 0.42 + s * (r - 1.5) * 0.09, 1.9 + (r - 1.5) * 0.13, hd + 0.27, 0, 0, s * 0.72);
  }

  // 木格窗（每侧两扇）与前檐柱
  for (const s of [-1, 1]) {
    for (const wx of [s * 3.45, s * 4.45]) {
      bx(L, 0.78, 1.35, 0.08, '#2b231c', wx, 2.35, hd + 0.02);
      for (let r = 0; r < 4; r++) bx(L, 0.72, 0.04, 0.04, '#685845', wx, 1.88 + r * 0.31, hd + 0.07);
      for (let c = 0; c < 3; c++) bx(L, 0.04, 1.28, 0.04, '#685845', wx - 0.24 + c * 0.24, 2.35, hd + 0.07);
    }
  }
  for (const px of [-hw + 0.2, -2.0, 2.0, hw - 0.2]) {
    bx(L, 0.26, 3.4, 0.26, WOOD, px, 2.15, hd + 0.3);
    bx(L, 0.42, 0.16, 0.42, '#8b8880', px, 0.55, hd + 0.3);
  }
  bx(L, W + 0.2, 0.28, 0.34, WOOD_DARK, 0, 3.88, hd + 0.3);
  brackets(L, [-hw + 0.4, -3.2, -1.6, 0, 1.6, 3.2, hw - 0.4], 4.04, hd + 0.3, 0.85);
  // 檐椽与瓦顶、脊端翘石
  for (let i = -10; i <= 10; i++) bx(L, 0.11, 0.12, D + 1.2, WOOD, i * (W / 20), 4.18, 0);
  tileRoof(L, { cx: 0, cz: 0, yEave: 4.28, yTop: 5.98, halfSpan: hd + 1.15, length: W + 2.2, along: 'x', dark: '#263038', mid: '#343f48' });
  for (const s of [-1, 1]) {
    bx(L, 0.38, 0.5, 0.42, '#242d34', s * (W / 2 + 1.0), 6.18, 0, 0, 0, -s * 0.28);
  }
  // 风化旧匾（字已磨平）
  bx(L, 2.4, 0.7, 0.12, '#37322b', 0, 3.42, hd + 0.38);
  for (let k = -3; k <= 3; k++) bx(L, 0.07, 0.3, 0.02, '#4a443b', k * 0.26, 3.42, hd + 0.45, 0, 0, (k % 2) * 0.14);
  staticChime(L, -3.3, 4.1, hd + 0.85, 5);
  staticChime(L, 3.3, 4.1, hd + 0.85, 5);

  // 背立面与两侧简单木门/封板细节
  bx(L, 2.2, 2.5, 0.08, '#3c3128', 0, 1.8, -hd - 0.02);
  for (const s of [-1, 1]) {
    bx(L, 0.2, 3.4, D + 0.06, WOOD_DARK, s * (hw + 0.02), 2.1, 0);
  }
  void texts;
  emit(L, out, o, yaw);
  emit(M, metal, o, yaw);
  return {};
}
