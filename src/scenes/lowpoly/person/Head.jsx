import { useMemo } from 'react';
import * as THREE from 'three';
import FacetMesh from '../../../lib/components/FacetMesh';
import { makeBlobGeometry } from '../../../lib/geometry/organic';
import { makeLoftGeometry } from '../../../lib/geometry/loft';
import { smoothNormals } from '../../../lib/geometry/normals';
import { applyFaceTint, toColor } from '../../../lib/geometry/vertexColor';
import { skinTextures } from '../../../lib/textures/procedural';
import { BODY } from './anatomy';
import { C } from './palette';

/**
 * 头部：连续放样的头骨/面部 + 自然衔接的颈部 + 杏仁眼 / 眉 / 鼻 / 唇 + 设计过的整组发束。
 * 以首屏原画的红外套少年为准：清瘦亚洲少年脸、黑短发、无墨镜。
 * 所有坐标是缩放前的世界坐标（m），头顶 1.78，下巴 1.54，眼线 1.662。
 */

const PI = Math.PI;
const FRONT = PI / 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const gauss = (x, c, s) => Math.exp(-(((x - c) / s) ** 2));
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const pair = (theta, off, width) => gauss(wrap(theta - FRONT), -off, width) + gauss(wrap(theta - FRONT), off, width);

/**
 * 头部横截面：每一环都保持水平（不沿曲线切向倾斜），这是头骨/面部建模更稳定的做法。
 * 每项：y 高度，z 截面中心前后位置，a 左右半宽，b 前后半厚。
 * 前表面 z = z + b，后脑 z = z - b。
 */
const FACE_KEYS = [
  { y: 1.54, z: 0.033, a: 0.05, b: 0.053 },
  { y: 1.555, z: 0.025, a: 0.066, b: 0.07 },
  { y: 1.575, z: 0.018, a: 0.075, b: 0.08 },
  { y: 1.592, z: 0.0115, a: 0.08, b: 0.0875 },
  { y: 1.615, z: 0.0075, a: 0.086, b: 0.0925 },
  { y: 1.64, z: 0.005, a: 0.09, b: 0.098 },
  { y: 1.668, z: 0.003, a: 0.091, b: 0.101 },
  { y: 1.695, z: 0.0005, a: 0.09, b: 0.1025 },
  { y: 1.72, z: -0.001, a: 0.088, b: 0.102 },
  { y: 1.745, z: -0.004, a: 0.078, b: 0.094 },
  { y: 1.765, z: -0.01, a: 0.055, b: 0.072 },
  { y: 1.778, z: -0.0075, a: 0.026, b: 0.0275 },
];
const FACE_Y = FACE_KEYS.map((k) => k.y);

/** 一维 Catmull-Rom，跟 loft.js 的控制点插值保持一致的手感 */
function catmullScalar(values, f) {
  const n = values.length;
  const i = Math.min(n - 2, Math.max(0, Math.floor(f)));
  const t = f - i;
  const p0 = values[Math.max(0, i - 1)];
  const p1 = values[i];
  const p2 = values[i + 1];
  const p3 = values[Math.min(n - 1, i + 2)];
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** 水平截面放样：生成连续头骨/面部曲面（自定义 BufferGeometry，非拼接基本几何体） */
function makeHeadGeometry({ samples = 56, segments = 64, profile, colorFn, uvMeters = 0.085 }) {
  const zs = FACE_KEYS.map((k) => k.z);
  const as = FACE_KEYS.map((k) => k.a);
  const bs = FACE_KEYS.map((k) => k.b);
  const pos = [];
  const col = [];
  const uvs = [];
  const ready = new THREE.Color();
  const push = (x, y, z, c, u, v) => {
    pos.push(x, y, z);
    ready.copy(toColor(c));
    col.push(ready.r, ready.g, ready.b);
    uvs.push(u, v);
  };
  const n = FACE_KEYS.length;
  const at = (i, j) => {
    const t = i / (samples - 1);
    const f = t * (n - 1);
    const y = catmullScalar(FACE_Y, f);
    const z0 = catmullScalar(zs, f);
    const a = Math.max(0.005, catmullScalar(as, f));
    const b = Math.max(0.005, catmullScalar(bs, f));
    const theta = (Math.PI * 2 * j) / segments;
    const r = profile ? profile(y, theta) : 1;
    return {
      x: a * r * Math.cos(theta),
      y,
      z: z0 + b * r * Math.sin(theta),
      a,
      b,
      t,
      theta,
    };
  };
  const tri = (p0, p1, p2) => {
    push(p0.x, p0.y, p0.z, colorFn(p0.y, p0.theta, p0.t), 0, 0);
    push(p1.x, p1.y, p1.z, colorFn(p1.y, p1.theta, p1.t), 0, 0);
    push(p2.x, p2.y, p2.z, colorFn(p2.y, p2.theta, p2.t), 0, 0);
  };
  const grid = [];
  for (let i = 0; i < samples; i++) {
    const row = [];
    for (let j = 0; j < segments; j++) row.push(at(i, j));
    grid.push(row);
  }
  for (let i = 0; i < samples - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const j1 = (j + 1) % segments;
      const p00 = grid[i][j];
      const p10 = grid[i + 1][j];
      const p01 = grid[i][j1];
      const p11 = grid[i + 1][j1];
      tri(p00, p10, p01);
      tri(p10, p11, p01);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  smoothNormals(geom, { crease: 75 });
  applyFaceTint(geom, 0.004, 103);
  return geom;
}
const FACE_R = 0.09;

/**
 * 面部起伏：全部是 2~5mm 的柔和放样位移，塑造眉弓、眼窝、颧骨、鼻梁基底、下颌和下巴。
 * d 是径向位移量（米），避免超过 6mm 的夸张鼓起。
 */
const FACE_FEATURES = [
  { y: 1.553, ys: 0.012, d: 0.0018, ang: (th) => gauss(wrap(th - FRONT), 0, 0.42) }, // 下巴
  { y: 1.568, ys: 0.007, d: 0, ang: (th) => gauss(wrap(th - FRONT), 0, 0.32) }, // 颏唇沟
  { y: 1.593, ys: 0.014, d: 0.0005, ang: (th) => gauss(wrap(th - FRONT), 0, 0.46) }, // 口轮匝肌
  { y: 1.615, ys: 0.007, d: -0.0005, ang: (th) => gauss(wrap(th - FRONT), 0, 0.1) }, // 人中
  { y: 1.575, ys: 0.02, d: 0.0026, ang: (th) => pair(th, 1.28, 0.28) }, // 下颌角
  { y: 1.607, ys: 0.022, d: 0.0016, ang: (th) => pair(th, 1.05, 0.32) }, // 咬肌/下颌线
  { y: 1.634, ys: 0.02, d: 0.0034, ang: (th) => pair(th, 0.76, 0.3) }, // 颧骨
  { y: 1.652, ys: 0.016, d: -0.0022, ang: (th) => pair(th, 0.44, 0.22) }, // 眼窝
  { y: 1.667, ys: 0.02, d: 0.0012, ang: (th) => gauss(wrap(th - FRONT), 0, 0.2) }, // 鼻根/鼻梁基底
  { y: 1.692, ys: 0.011, d: 0.0034, ang: (th) => pair(th, 0.48, 0.36) }, // 眉弓
  { y: 1.701, ys: 0.032, d: -0.0026, ang: (th) => pair(th, 1.18, 0.28) }, // 太阳穴
  { y: 1.735, ys: 0.024, d: 0.002, ang: (th) => pair(th, 0.35, 0.38) }, // 额丘
  { y: 1.70, ys: 0.04, d: 0.003, ang: (th) => gauss(wrap(th + FRONT), 0, 0.85) }, // 后脑饱满
];

function faceProfile(y, theta) {
  let d = 0;
  for (const f of FACE_FEATURES) d += f.d * gauss(y, f.y, f.ys) * f.ang(theta);
  return 1 + d / FACE_R;
}

/** 杏仁形眼睛平面：左右眼角收尖，上弧略高、下弧略浅 */
function almondGeometry(w, top, bottom) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.quadraticCurveTo(0, top, w / 2, 0);
  s.quadraticCurveTo(0, bottom, -w / 2, 0);
  return new THREE.ShapeGeometry(s, 20);
}

/** 沿上眼睑的细弧线（睫毛/眼线），用细管而不是悬浮球 */
function lashGeometry(w, top) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    const x = -w / 2 + w * u;
    // 与杏仁形上弧重合：二次曲线顶点高度是控制点的一半
    const y = top * 0.5 * (1 - (2 * u - 1) ** 2);
    pts.push(new THREE.Vector3(x, y - 0.0002, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 16, 0.0011, 5, false);
}

/** 上眼睑肤色面片：压住眼白/虹膜上缘，避免瞪眼表情 */
function upperLidGeometry(w) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0.0006);
  s.quadraticCurveTo(0, 0.0088, w / 2, 0.0006);
  s.lineTo(w / 2, 0.032);
  s.lineTo(-w / 2, 0.032);
  s.closePath();
  return new THREE.ShapeGeometry(s, 16);
}

/** 眉毛：内端稍粗、外端收细的微弧 */
function browGeometry() {
  const s = new THREE.Shape();
  const w = 0.05;
  s.moveTo(-w / 2, -0.0018);
  s.quadraticCurveTo(-0.008, 0.0072, w / 2, 0.0004);
  s.quadraticCurveTo(-0.006, -0.0036, -w / 2, -0.0018);
  return new THREE.ShapeGeometry(s, 16);
}

/** 嘴：一条轻微上扬的细唇线，避免厚唇/香肠嘴 */
function mouthGeometry() {
  const pts = [
    new THREE.Vector3(-0.0225, 1.5808, 0.089),
    new THREE.Vector3(-0.013, 1.5784, 0.0985),
    new THREE.Vector3(0, 1.5772, 0.1022),
    new THREE.Vector3(0.013, 1.5784, 0.0985),
    new THREE.Vector3(0.0225, 1.5808, 0.089),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 24, 0.00155, 6, false);
}

function faceColor(skin, shade, blush) {
  return (y, theta, t) => {
    const front = smooth(0.1, 0.55, Math.sin(theta));
    const c = skin.clone();
    // 颧骨一点点自然血色，不做高饱和腮红
    const warm = gauss(y, 1.628, 0.026) * pair(theta, 0.78, 0.5) * front;
    c.lerp(blush, Math.min(0.16, warm * 0.22));
    // 很轻的眼窝和下颌过渡，整体保持干净
    c.multiplyScalar(1 - 0.025 * gauss(y, 1.655, 0.013) * pair(theta, 0.45, 0.25));
    c.multiplyScalar(1 + 0.02 * gauss(y, 1.732, 0.03) * front);
    if (y < 1.545) c.lerp(shade, (1.545 - y) / 0.02 * 0.06);
    return c;
  };
}

/**
 * 设计过的发束（不是随机散片）：az 90° 是正前，0° 是 +X；el 从水平面向上。
 * 每束：az/el 发根位置、len 长度、wid 宽度、thk 厚度、flow 生长方向、lift 离头皮程度、curl 末端弯曲。
 */
const HAIR_LOCKS = [
  // 刘海：从发际线前缘垂到眉上，露出眉毛；整体略向画面右侧斜扫
  { az: 44, el: 30, len: 0.034, wid: 0.056, thk: 0.011, flow: [0.64, -0.54, 0.2], lift: 0.16, curl: 0.3 },
  { az: 56, el: 29, len: 0.038, wid: 0.056, thk: 0.011, flow: [0.54, -0.6, 0.2], lift: 0.16, curl: 0.34 },
  { az: 69, el: 29, len: 0.044, wid: 0.054, thk: 0.011, flow: [0.46, -0.66, 0.2], lift: 0.16, curl: 0.36 },
  { az: 82, el: 28, len: 0.042, wid: 0.052, thk: 0.011, flow: [0.36, -0.66, 0.2], lift: 0.16, curl: 0.36 },
  { az: 92, el: 31, len: 0.036, wid: 0.054, thk: 0.011, flow: [0.36, -0.64, 0.2], lift: 0.16, curl: 0.32 },
  { az: 104, el: 30, len: 0.036, wid: 0.052, thk: 0.011, flow: [0.22, -0.62, 0.2], lift: 0.16, curl: 0.3 },
  { az: 121, el: 30, len: 0.036, wid: 0.05, thk: 0.011, flow: [-0.1, -0.64, 0.2], lift: 0.16, curl: 0.3 },
  { az: 134, el: 31, len: 0.034, wid: 0.048, thk: 0.011, flow: [-0.26, -0.6, 0.2], lift: 0.16, curl: 0.28 },
  { az: 146, el: 32, len: 0.032, wid: 0.044, thk: 0.01, flow: [-0.38, -0.56, 0.18], lift: 0.16, curl: 0.26 },
  // 顶部：向后上方蓬起，形成饱满颅顶（7 束）
  { az: 35, el: 62, len: 0.078, wid: 0.05, thk: 0.014, flow: [0.32, 0.06, -0.55], lift: 0.3, curl: 0.44 },
  { az: 65, el: 70, len: 0.086, wid: 0.054, thk: 0.015, flow: [0.22, 0.14, -0.58], lift: 0.33, curl: 0.46 },
  { az: 90, el: 74, len: 0.086, wid: 0.054, thk: 0.015, flow: [0.04, 0.16, -0.6], lift: 0.34, curl: 0.46 },
  { az: 115, el: 72, len: 0.082, wid: 0.052, thk: 0.015, flow: [-0.14, 0.14, -0.58], lift: 0.32, curl: 0.46 },
  { az: 148, el: 62, len: 0.068, wid: 0.046, thk: 0.013, flow: [-0.36, 0.02, -0.5], lift: 0.24, curl: 0.38 },
  { az: 10, el: 56, len: 0.058, wid: 0.042, thk: 0.012, flow: [0.46, -0.04, -0.35], lift: 0.2, curl: 0.36 },
  { az: 178, el: 56, len: 0.058, wid: 0.042, thk: 0.012, flow: [-0.46, -0.04, -0.35], lift: 0.2, curl: 0.36 },
  // 两侧：短而贴，盖住鬓角上方（4 束）
  { az: 162, el: 16, len: 0.044, wid: 0.038, thk: 0.009, flow: [-0.14, -0.8, -0.08], lift: 0.12, curl: 0.22 },
  { az: 182, el: 26, len: 0.042, wid: 0.036, thk: 0.009, flow: [-0.1, -0.68, -0.2], lift: 0.12, curl: 0.2 },
  { az: 18, el: 16, len: 0.044, wid: 0.038, thk: 0.009, flow: [0.14, -0.8, -0.08], lift: 0.12, curl: 0.22 },
  { az: -2, el: 26, len: 0.042, wid: 0.036, thk: 0.009, flow: [0.1, -0.68, -0.2], lift: 0.12, curl: 0.2 },
  // 后脑与后颈：顺着头骨向下收（5 束）
  { az: 225, el: 38, len: 0.06, wid: 0.044, thk: 0.011, flow: [0.1, -0.45, -0.55], lift: 0.14, curl: 0.32 },
  { az: 255, el: 48, len: 0.066, wid: 0.048, thk: 0.012, flow: [0, -0.4, -0.58], lift: 0.15, curl: 0.34 },
  { az: 285, el: 46, len: 0.062, wid: 0.046, thk: 0.011, flow: [0.05, -0.42, -0.56], lift: 0.14, curl: 0.32 },
  { az: 312, el: 34, len: 0.056, wid: 0.042, thk: 0.011, flow: [0.18, -0.48, -0.5], lift: 0.13, curl: 0.3 },
  { az: 270, el: 15, len: 0.052, wid: 0.042, thk: 0.01, flow: [0, -0.62, -0.42], lift: 0.1, curl: 0.24 },
  { az: 238, el: 16, len: 0.048, wid: 0.038, thk: 0.01, flow: [0.08, -0.62, -0.4], lift: 0.1, curl: 0.24 },
  // 后颈发际：补一层短束，盖住后脑下缘和发帽边
  { az: 210, el: 8, len: 0.046, wid: 0.044, thk: 0.009, flow: [-0.04, -0.78, -0.32], lift: 0.08, curl: 0.2 },
  { az: 245, el: 4, len: 0.05, wid: 0.044, thk: 0.009, flow: [0, -0.82, -0.36], lift: 0.08, curl: 0.18 },
  { az: 285, el: 5, len: 0.05, wid: 0.044, thk: 0.009, flow: [0.03, -0.8, -0.36], lift: 0.08, curl: 0.18 },
  { az: 318, el: 9, len: 0.046, wid: 0.042, thk: 0.009, flow: [0.1, -0.76, -0.32], lift: 0.08, curl: 0.2 },
];

const HAIR_CENTER = [0, 1.69, -0.008];
const HAIR_RADII = [0.096, 0.105, 0.112];
const HAIR_PALETTE = ['#181410', '#1d1713', '#231b15'];

function hairRoot(azDeg, elDeg) {
  const az = (azDeg * PI) / 180;
  const el = (elDeg * PI) / 180;
  const x = HAIR_RADII[0] * Math.cos(el) * Math.cos(az);
  const y = HAIR_RADII[1] * Math.sin(el);
  const z = HAIR_RADII[2] * Math.cos(el) * Math.sin(az);
  const normal = [x / (HAIR_RADII[0] ** 2), y / (HAIR_RADII[1] ** 2), z / (HAIR_RADII[2] ** 2)];
  const nlen = Math.hypot(...normal) || 1;
  return {
    root: [HAIR_CENTER[0] + x, HAIR_CENTER[1] + y, HAIR_CENTER[2] + z],
    normal: normal.map((v) => v / nlen),
  };
}

function makeHairLock(spec, index) {
  const { root, normal } = hairRoot(spec.az, spec.el);
  const flow = spec.flow;
  const flen = Math.hypot(...flow) || 1;
  const fn = flow.map((v) => v / flen);
  const dir = [
    normal[0] * spec.lift + fn[0],
    normal[1] * spec.lift + fn[1],
    normal[2] * spec.lift + fn[2],
  ];
  const dlen = Math.hypot(...dir) || 1;
  const d = dir.map((v) => v / dlen);
  const len = spec.len;
  const curl = spec.curl;
  const bend = [fn[0] * curl * len * 0.22, fn[1] * curl * len * 0.22, fn[2] * curl * len * 0.22];
  const p1 = [root[0] + d[0] * len * 0.34, root[1] + d[1] * len * 0.34, root[2] + d[2] * len * 0.34];
  const p2 = [root[0] + d[0] * len * 0.68 + bend[0] * 0.45, root[1] + d[1] * len * 0.68 + bend[1] * 0.45, root[2] + d[2] * len * 0.68 + bend[2] * 0.45];
  const tip = [root[0] + d[0] * len + bend[0], root[1] + d[1] * len + bend[1], root[2] + d[2] * len + bend[2]];
  const base = toColor(HAIR_PALETTE[index % HAIR_PALETTE.length]);
  const tipColor = base.clone().lerp(toColor(C.hairTip), 0.38);
  return makeLoftGeometry({
    keys: [
      { p: root, a: spec.wid * 0.5, b: spec.thk },
      { p: p1, a: spec.wid * 0.48, b: spec.thk * 0.92 },
      { p: p2, a: spec.wid * 0.3, b: spec.thk * 0.7 },
      { p: tip, a: spec.wid * 0.035, b: spec.thk * 0.25 },
    ],
    ref: normal,
    samples: 6,
    segments: 6,
    smooth: { crease: 42 },
    color: (t) => base.clone().lerp(tipColor, t * t * 0.85),
    faceTint: 0.035,
    seed: 700 + index,
  });
}

let _headGeoCache = null;
function cachedHeadGeo(build) {
  if (!_headGeoCache) _headGeoCache = build();
  return _headGeoCache;
}

export default function Head() {
  const tex = useMemo(() => skinTextures({ ruddy: 0.06 }), []);

  const g = useMemo(() => cachedHeadGeo(() => {
    const skin = toColor(C.skin);
    const shade = toColor(C.skinShade);
    const blush = toColor('#d9947d');

    // ---- 颈部：上窄下宽自然过渡，藏进立领；与下颌有自然重叠 ----
    const neck = makeLoftGeometry({
      keys: [
        { p: [0, 1.42, -0.004], a: 0.066, b: 0.062 },
        { p: [0, 1.47, -0.002], a: 0.057, b: 0.056 },
        { p: [0, 1.52, 0.0], a: 0.051, b: 0.053 },
        { p: [0, 1.575, 0.004], a: 0.052, b: 0.054 },
        { p: [0, 1.61, 0.01], a: 0.058, b: 0.06 },
      ],
      samples: 16,
      segments: 20,
      smooth: { crease: 72 },
      uvMeters: 0.1,
      color: (t, theta) => {
        const c = shade.clone().lerp(skin, 0.55 + 0.25 * t);
        const front = Math.max(0, Math.sin(theta));
        c.multiplyScalar(1 - 0.08 * Math.max(0, Math.sin(theta + PI / 2)) * 0.2 - 0.08 * (1 - front) * 0.12);
        return c;
      },
      faceTint: 0.006,
      seed: 101,
    });

    // ---- 头部：完整颅骨轮廓 + 连续面部曲面 ----
    const face = makeHeadGeometry({
      samples: 56,
      segments: 64,
      profile: faceProfile,
      colorFn: faceColor(skin, shade, blush),
    });

    // ---- 鼻子：与面部连成一体的直鼻梁，圆润鼻尖和小鼻翼，不是圆锥 ----
    const nose = makeLoftGeometry({
      keys: [
        { p: [0, 1.658, 0.095], a: 0.007, b: 0.0065 },
        { p: [0, 1.646, 0.097], a: 0.0078, b: 0.0074 },
        { p: [0, 1.633, 0.099], a: 0.009, b: 0.0084 },
        { p: [0, 1.62, 0.1], a: 0.0105, b: 0.0094 },
        { p: [0, 1.61, 0.101], a: 0.012, b: 0.0102 },
        { p: [0, 1.604, 0.099], a: 0.0134, b: 0.0088 },
        { p: [0, 1.599, 0.094], a: 0.0098, b: 0.0068 },
      ],
      samples: 18,
      segments: 20,
      smooth: { crease: 70 },
      uvMeters: 0.07,
      profile: (t, theta) => {
        const alae = Math.exp(-(((t - 0.87) / 0.1) ** 2));
        const lateral = Math.abs(Math.cos(theta)) ** 2;
        return 1 + 0.26 * alae * lateral;
      },
      color: (t, theta) => {
        const c = skin.clone();
        // 鼻头一点点暖色，鼻底轻压暗
        c.lerp(blush, 0.12 * Math.exp(-(((t - 0.76) / 0.14) ** 2)) * Math.max(0, Math.sin(theta)));
        c.multiplyScalar(1 - 0.1 * Math.exp(-(((t - 0.98) / 0.07) ** 2)));
        return c;
      },
      faceTint: 0.006,
      seed: 111,
    });
    const nostril = makeBlobGeometry({ radius: 0.0034, detail: 2, scale: [1, 0.5, 1.2], jitter: 0, color: '#5a3a32', smooth: true, seed: 114 });

    // ---- 耳朵：耳轮 + 耳窝 + 耳垂，位置在眼线与鼻底之间 ----
    const earOuter = makeBlobGeometry({ radius: 0.027, detail: 2, scale: [0.24, 1.0, 0.62], jitter: 0.01, color: '#dfa88f', smooth: true, seed: 130 });
    const earInner = makeBlobGeometry({ radius: 0.013, detail: 2, scale: [0.2, 0.9, 0.52], jitter: 0.02, color: '#b97f6b', smooth: true, seed: 131 });
    const earLobe = makeBlobGeometry({ radius: 0.01, detail: 2, scale: [0.36, 0.95, 0.72], jitter: 0.01, color: '#e0aa92', smooth: true, seed: 132 });

    // ---- 眼睛：杏仁形贴面片层（眼白/虹膜/瞳孔/高光/眼睑线）+ 眉毛面片 ----
    // 不再使用球体直接贴在脸上，避免“金鱼眼/眼球凸出”。
    const eyeWhite = almondGeometry(0.039, 0.021, -0.012);
    const iris = new THREE.CircleGeometry(0.0064, 28);
    const pupil = new THREE.CircleGeometry(0.003, 24);
    const glint = new THREE.CircleGeometry(0.0012, 16);
    const lashLine = lashGeometry(0.039, 0.021);
    const upperLid = upperLidGeometry(0.043);
    const brow = browGeometry();
    const mouthLine = mouthGeometry();

    // ---- 头发：贴头骨的基础轮廓 + 22 组设计发束 ----
    const hairCap = makeLoftGeometry({
      keys: [
        { p: [0, 1.638, -0.012], a: 0.086, b: 0.095 },
        { p: [0, 1.675, -0.01], a: 0.096, b: 0.104 },
        { p: [0, 1.723, -0.01], a: 0.097, b: 0.106 },
        { p: [0, 1.77, -0.012], a: 0.078, b: 0.088 },
        { p: [0, 1.798, -0.014], a: 0.038, b: 0.048 },
      ],
      samples: 14,
      segments: 24,
      smooth: { crease: 60 },
      gap: {
        center: FRONT,
        half: (t) => (t < 0.3 ? 1.1 : t < 0.62 ? 1.1 * (1 - (t - 0.3) / 0.32) : 0),
      },
      thickness: 0.013,
      color: '#17130f',
      innerColor: '#120f0c',
      rimColor: '#17130f',
      faceTint: 0.025,
      seed: 105,
    });
    const locks = HAIR_LOCKS.map((spec, i) => makeHairLock(spec, i));

    // 薄薄的鬓角，把耳前和发际接起来
    const sideburn = makeBlobGeometry({ radius: 0.014, detail: 2, scale: [0.42, 1.55, 0.5], jitter: 0.02, color: '#17130f', smooth: true, seed: 150 });

    return {
      neck, face, nose, nostril,
      earOuter, earInner, earLobe,
      eyeWhite, iris, pupil, glint, lashLine, upperLid, brow,
      mouthLine,
      hairCap, locks, sideburn,
    };
  }), []);

  return (
    <group>
      <FacetMesh geometry={g.neck} roughness={0.68} texture={tex} bumpScale={0.14} smooth castShadow={false} receiveShadow={false} />
      <FacetMesh geometry={g.face} roughness={0.6} texture={tex} bumpScale={0.12} smooth castShadow={false} receiveShadow={false} />

      {/* 耳朵 */}
      {[-1, 1].map((s) => (
        <group key={`ear${s}`} position={[s * 0.089, 1.648, -0.004]} scale={[s, 1, 1]} rotation={[0, 0, 0.03]}>
          <FacetMesh geometry={g.earOuter} roughness={0.66} texture={tex} bumpScale={0.12} smooth />
          <FacetMesh geometry={g.earInner} position={[-0.002, 0.0, 0.007]} roughness={0.72} castShadow={false} smooth />
          <FacetMesh geometry={g.earLobe} position={[0.001, -0.024, 0.004]} roughness={0.68} smooth />
        </group>
      ))}

      {/* 眼睛（杏仁形贴面片层，沿脸部法线略微内倾） */}
      {[-1, 1].map((s) => (
        <group key={`eye${s}`} position={[s * 0.037, 1.662, 0.1028]} rotation={[0, s * 0.1, 0]}>
          <mesh geometry={g.eyeWhite} castShadow={false}>
            <meshStandardMaterial color="#ece5dc" roughness={0.45} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
          </mesh>
          <mesh geometry={g.iris} position={[0, 0.0004, 0.0005]} castShadow={false}>
            <meshStandardMaterial color="#4c311f" roughness={0.38} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
          </mesh>
          <mesh geometry={g.pupil} position={[0, 0.0004, 0.0008]} castShadow={false}>
            <meshStandardMaterial color="#140e0a" roughness={0.32} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
          </mesh>
          <mesh geometry={g.glint} position={[-0.0018, 0.0014, 0.0011]} castShadow={false}>
            <meshBasicMaterial color="#fffaf2" side={THREE.DoubleSide} />
          </mesh>
          {/* 上眼睑肤色面片：压住虹膜上缘 */}
          <mesh geometry={g.upperLid} position={[0, 0, 0.0014]} castShadow={false}>
            <meshStandardMaterial color={C.skin} roughness={0.62} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4} />
          </mesh>
          <mesh geometry={g.lashLine} position={[0, 0.0004, 0.002]} castShadow={false}>
            <meshStandardMaterial color="#2d211a" roughness={0.65} side={THREE.DoubleSide} />
          </mesh>
          {/* 眉毛：只镜像形状，不镜像眉峰高度 */}
          <mesh geometry={g.brow} position={[0, 0.022, 0.005]} scale={[s, 1, 1]} rotation={[0, 0, s * -0.04]} castShadow={false}>
            <meshStandardMaterial color="#1f1813" roughness={0.72} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
          </mesh>
        </group>
      ))}

      {/* 鼻子 + 鼻孔（不向脸部投影，避免下巴出现胡须状硬阴影） */}
      <FacetMesh geometry={g.nose} roughness={0.58} texture={tex} bumpScale={0.1} smooth castShadow={false} />
      {[-1, 1].map((s) => (
        <FacetMesh key={`n${s}`} geometry={g.nostril} position={[s * 0.0068, 1.602, 0.104]} rotation={[0.15, s * 0.25, 0]} castShadow={false} receiveShadow={false} smooth />
      ))}

      {/* 嘴：一条自然上扬的细唇线 */}
      <mesh geometry={g.mouthLine} castShadow={false} receiveShadow={false}>
        <meshStandardMaterial color="#8f5d52" roughness={0.6} />
      </mesh>

      {/* 头发 */}
      <FacetMesh geometry={g.hairCap} side={2} roughness={0.72} smooth castShadow={false} />
      {g.locks.map((lock, i) => (
        <FacetMesh key={`hair${i}`} geometry={lock} side={2} roughness={0.55} metalness={0.02} smooth castShadow={false} />
      ))}
      {[-1, 1].map((s) => (
        <FacetMesh key={`sb${s}`} geometry={g.sideburn} position={[s * 0.086, 1.678, 0.018]} rotation={[0.1, 0, s * 0.08]} roughness={0.7} castShadow={false} smooth />
      ))}
    </group>
  );
}
