import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../../../lib/math/random';

/** 纯 JS 几何拼装：一次合并成一个 BufferGeometry，给整个场景只做一次 draw call。 */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();

export function coloredGeo(geom, color) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (g !== geom) geom.dispose();
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const c = new THREE.Color(color);
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export function mergeParts(parts) {
  if (!parts.length) return new THREE.BufferGeometry();
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

export function boxPart(list, w, h, d, color, x, y, z, rot = null) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rot) {
    _q.setFromEuler(_e.set(rot[0] || 0, rot[1] || 0, rot[2] || 0));
    _m.compose(_v.set(x, y, z), _q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(_m);
  } else {
    g.translate(x, y, z);
  }
  list.push(coloredGeo(g, color));
}

export function cylPart(list, rTop, rBot, h, seg, color, x, y, z, rot = null) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, false);
  if (rot) {
    _q.setFromEuler(_e.set(rot[0] || 0, rot[1] || 0, rot[2] || 0));
    _m.compose(_v.set(x, y, z), _q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(_m);
  } else {
    g.translate(x, y, z);
  }
  list.push(coloredGeo(g, color));
}

export function ballPart(list, r, color, x, y, z, scale = [1, 1, 1], detail = 0) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  g.scale(scale[0], scale[1], scale[2]);
  g.translate(x, y, z);
  list.push(coloredGeo(g, color));
}

/** 局部 XZ 旋转后的盒子（lx/lz 是旋转前偏移；w 沿局部 X，d 沿局部 Z）。 */
export function localBox(list, origin, yaw, lx, ly, lz, w, h, d, color) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const x = origin.x + c * lx + s * lz;
  const z = origin.z - s * lx + c * lz;
  boxPart(list, w, h, d, color, x, origin.y + ly, z, [0, yaw, 0]);
}

/** 任意两点之间的方梁。 */
export function beamBetween(list, a, b, w, h, color) {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  if (len < 1e-4) return;
  dir.multiplyScalar(1 / len);
  _q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
  const g = new THREE.BoxGeometry(len, h, w);
  _m.compose(va.clone().add(vb).multiplyScalar(0.5), _q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(_m);
  list.push(coloredGeo(g, color));
}

/** 斜屋面/斜坡板：p1→p2 沿坡向，width 沿 lateral 方向。 */
export function slopedSheet(list, p1, p2, lateral, width, thickness, color) {
  const a = new THREE.Vector3(...p1);
  const b = new THREE.Vector3(...p2);
  const xAxis = b.clone().sub(a);
  const len = xAxis.length();
  if (len < 1e-4) return;
  xAxis.multiplyScalar(1 / len);
  let zAxis = new THREE.Vector3(...lateral);
  zAxis.addScaledVector(xAxis, -zAxis.dot(xAxis)).normalize();
  const yAxis = zAxis.clone().cross(xAxis).normalize();
  const g = new THREE.BoxGeometry(len, thickness, width);
  const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  m.setPosition(a.clone().add(b).multiplyScalar(0.5));
  g.applyMatrix4(m);
  list.push(coloredGeo(g, color));
}

/** 双坡瓦屋顶（脊梁沿 z 或 x，tile ribs 做成真条）。 */
export function tileRoof(list, { cx, cz, yEave, yTop, halfSpan, length, along = 'z', overhang = 0.2, dark = '#2c333b', mid = '#39424b' }) {
  if (along === 'z') {
    // 脊梁沿 Z，坡沿 X 下落
    for (const s of [-1, 1]) {
      const pIn = [cx, yTop, cz];
      const pOut = [cx + s * halfSpan, yEave, cz];
      slopedSheet(list, pIn, pOut, [0, 0, 1], length, 0.2, dark);
      const ribs = Math.max(4, Math.floor(length / 0.46));
      for (let i = 0; i <= ribs; i++) {
        const zOff = ((i / ribs) - 0.5) * (length - 0.25);
        slopedSheet(
          list,
          [pIn[0], pIn[1] + 0.11, cz + zOff],
          [pOut[0], pOut[1] + 0.11, cz + zOff],
          [0, 0, 1],
          0.14,
          0.09,
          i % 3 === 0 ? dark : mid,
        );
      }
    }
    boxPart(list, 0.5, 0.38, length + 0.4, '#252b32', cx, yTop + 0.12, cz);
    boxPart(list, halfSpan * 2 + 0.25, 0.18, 0.22, '#2a221c', cx, yEave - 0.05, cz - length * 0.5 + 0.06);
    boxPart(list, halfSpan * 2 + 0.25, 0.18, 0.22, '#2a221c', cx, yEave - 0.05, cz + length * 0.5 - 0.06);
  } else {
    // 脊梁沿 X，坡沿 Z 下落（用于朝街的旧城门城楼）
    for (const s of [-1, 1]) {
      const pIn = [cx, yTop, cz];
      const pOut = [cx, yEave, cz + s * halfSpan];
      slopedSheet(list, pIn, pOut, [1, 0, 0], length, 0.2, dark);
      const ribs = Math.max(4, Math.floor(length / 0.46));
      for (let i = 0; i <= ribs; i++) {
        const xOff = ((i / ribs) - 0.5) * (length - 0.25);
        slopedSheet(
          list,
          [cx + xOff, pIn[1] + 0.11, pIn[2]],
          [cx + xOff, pOut[1] + 0.11, pOut[2]],
          [1, 0, 0],
          0.14,
          0.09,
          i % 3 === 0 ? dark : mid,
        );
      }
    }
    boxPart(list, length + 0.4, 0.38, 0.5, '#252b32', cx, yTop + 0.12, cz);
  }
  return overhang;
}

/** 青灰潮湿石板铺装：一块块有细缝、高低略微错开的石板，合成一个网格。 */
export function buildPaving({ routes, pads = [], edgeOver, yAt, seed = 1, exclude = null, step = 0.95, palette = ['#41484f', '#3d454c', '#464d53', '#3b434a', '#454b51'] }) {
  const list = [];
  const rnd = mulberry32(seed);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const r of routes) {
    for (const p of r.points) {
      minX = Math.min(minX, p[0] - p[2] - 2);
      maxX = Math.max(maxX, p[0] + p[2] + 2);
      minZ = Math.min(minZ, p[1] - p[2] - 2);
      maxZ = Math.max(maxZ, p[1] + p[2] + 2);
    }
  }
  for (const p of pads) {
    minX = Math.min(minX, p.x - p.rx - 1);
    maxX = Math.max(maxX, p.x + p.rx + 1);
    minZ = Math.min(minZ, p.z - p.rz - 1);
    maxZ = Math.max(maxZ, p.z + p.rz + 1);
  }
  for (let z = Math.floor(minZ / step) * step; z <= maxZ; z += step) {
    for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) {
      if (edgeOver(x, z) > -0.45) continue;
      if (exclude && exclude(x, z)) continue;
      const r1 = rnd();
      const r2 = rnd();
      const r3 = rnd();
      const jx = x + (r1 - 0.5) * 0.06 + ((Math.round(z / step) % 2) * 0.28);
      const jz = z + (r2 - 0.5) * 0.05;
      if (exclude && exclude(jx, jz)) continue;
      const w = step - 0.05 - r2 * 0.03;
      const d = step - 0.055 - r3 * 0.025;
      const y = yAt(jx, jz);
      const color = palette[Math.floor(r1 * palette.length) % palette.length];
      boxPart(list, w, 0.05, d, color, jx, y - 0.012 + (r3 - 0.5) * 0.006, jz, [0, (r2 - 0.5) * 0.025, 0]);
      // 约百分之四的石缝/表面生苔
      if (r3 > 0.955) boxPart(list, w * 0.32, 0.02, d * 0.3, '#334333', jx + w * 0.2, y + 0.03, jz - d * 0.2);
    }
  }
  return mergeParts(list);
}

/** 方过梁石门洞（和 stoneArchSpec 的 piers 完全同位）。 */
export function buildStoneArch(list, spec) {
  const local = [];
  const { y = 0, span, height, depth, pier, yaw = 0, x, z } = spec;
  const stoneCols = ['#5a6065', '#62686d', '#51575d', '#696e72'];
  for (const s of [-1, 1]) {
    const px = s * (span * 0.5 + pier * 0.5);
    const courses = Math.max(3, Math.round(height / 1.05));
    const ch = height / courses;
    for (let i = 0; i < courses; i++) {
      const ly = (i + 0.5) * ch;
      boxPart(local, pier - 0.04, ch - 0.025, depth, stoneCols[(i + (s > 0 ? 1 : 0)) % stoneCols.length], px, ly, 0);
      boxPart(local, 0.08, ch - 0.06, depth * 0.72, '#4b5157', px - s * pier * 0.5 + s * 0.04, ly, 0);
    }
    boxPart(local, pier + 0.25, 0.32, depth + 0.25, '#50565c', px, 0.16, 0);
    boxPart(local, pier + 0.22, 0.28, depth + 0.2, '#676d72', px, height - 0.14, 0);
    boxPart(local, 0.8, 0.32, depth * 0.85, '#666b70', s * (span * 0.5 - 0.28), height - 0.55, 0);
  }
  const fullW = span + pier * 2 + 0.6;
  boxPart(local, fullW, 1.05, depth + 0.25, '#5e6469', 0, height + 0.5, 0);
  boxPart(local, fullW + 0.5, 0.26, depth + 0.55, '#4f555b', 0, height + 1.15, 0);
  tileRoof(local, { cx: 0, cz: 0, yEave: height + 1.32, yTop: height + 2.25, halfSpan: depth * 0.5 + 0.65, length: fullW + 0.9, along: 'x' });

  _q.setFromEuler(_e.set(0, yaw, 0));
  _m.compose(new THREE.Vector3(x, spec.y, z), _q, new THREE.Vector3(1, 1, 1));
  for (const g of local) {
    g.applyMatrix4(_m);
    list.push(g);
  }
  return y;
}

/** 井壁下来的石阶：视觉上是一级级台阶，高度贴着平滑坡道走。 */
export function buildWellSteps(list, { zTop, zBottom, width = 7.4, xAt, yAt }) {
  const steps = 38;
  const dz = (zBottom - zTop) / steps;
  for (let i = 0; i < steps; i++) {
    const z = zTop + (i + 0.5) * dz;
    const x = xAt(z);
    const y = yAt(x, z);
    const c = i % 3 === 0 ? '#555c62' : i % 3 === 1 ? '#4f565c' : '#5d6368';
    boxPart(list, width, 0.24, Math.abs(dz) + 0.035, c, x, y - 0.09, z);
    // 被踩亮的踏步前缘
    boxPart(list, width * 0.94, 0.022, 0.055, '#6d7378', x, y + 0.032, z + Math.abs(dz) * 0.5 - 0.04);
  }
  // 两侧石勒墙 + 木扶手（在可行走宽度外）
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const za = zTop + (zBottom - zTop) * (i / 10);
      const zb = zTop + (zBottom - zTop) * ((i + 1) / 10);
      const xa = xAt(za) + s * (width * 0.5 + 0.32);
      const xb = xAt(zb) + s * (width * 0.5 + 0.32);
      beamBetween(list, [xa, yAt(xa, za) - 0.08, za], [xb, yAt(xb, zb) - 0.08, zb], 0.48, 0.58, '#4b5258');
    }
    for (let i = 0; i <= 7; i++) {
      const z = zTop + (zBottom - zTop) * (i / 7);
      const x = xAt(z) + s * (width * 0.5 + 0.15);
      const y = yAt(x, z);
      cylPart(list, 0.055, 0.065, 1.15, 6, '#3b2d23', x, y + 0.62, z);
    }
    // 扶手上沿与下沿连梁
    for (let i = 0; i < 7; i++) {
      const za = zTop + (zBottom - zTop) * (i / 7);
      const zb = zTop + (zBottom - zTop) * ((i + 1) / 7);
      const xa = xAt(za) + s * (width * 0.5 + 0.15);
      const xb = xAt(zb) + s * (width * 0.5 + 0.15);
      beamBetween(list, [xa, yAt(xa, za) + 1.2, za], [xb, yAt(xb, zb) + 1.2, zb], 0.07, 0.07, '#4a382b');
      beamBetween(list, [xa, yAt(xa, za) + 0.65, za], [xb, yAt(xb, zb) + 0.65, zb], 0.035, 0.035, '#6e5c42');
    }
  }
}

/** 无名食肆的木屋、隔断、老灶、柴院顶棚。 */
export function buildFoodShop({ spec, yAt }) {
  const solid = [];
  const ember = [];
  const y0 = yAt(spec.frontX + 6, spec.centerZ);
  const fx = spec.frontX;
  const cz = spec.centerZ;

  // 木地板（薄层贴合地面）
  for (let i = 0; i < 30; i++) {
    const u = -6.55 + i * 0.455;
    const c = i % 3 === 0 ? '#3b2e24' : i % 3 === 1 ? '#46362a' : '#413227';
    boxPart(solid, 13.6, 0.018, 0.43, c, fx + 6.9, y0 + 0.008, cz + u);
  }

  // 墙板 + 上部木格栅
  const addWall = (wall) => {
    const baseY = y0;
    const alongX = wall.wd >= wall.wu; // wd 沿 X、wu 沿 Z
    const length = alongX ? wall.wd : wall.wu;
    const thick = alongX ? wall.wu : wall.wd;
    const cxw = fx + wall.d;
    const czw = cz + wall.u;
    // 下裙板到 1.35m
    boxPart(solid, alongX ? length : thick, 1.35, alongX ? thick : length, '#3d3026', cxw, baseY + 0.675, czw);
    // 竖板压条
    const n = Math.max(3, Math.round(length / 0.42));
    for (let i = 0; i <= n; i++) {
      const t = (i / n - 0.5) * (length - 0.1);
      if (alongX) boxPart(solid, 0.06, 1.3, thick + 0.05, '#2d231c', cxw + t, baseY + 0.68, czw);
      else boxPart(solid, thick + 0.05, 1.3, 0.06, '#2d231c', cxw, baseY + 0.68, czw + t);
    }
    // 腰枋、上窗框与直棂
    const beamH = (yy, th) => {
      if (alongX) boxPart(solid, length + 0.1, th, thick + 0.12, '#2a211a', cxw, yy, czw);
      else boxPart(solid, thick + 0.12, th, length + 0.1, '#2a211a', cxw, yy, czw);
    };
    beamH(baseY + 1.35, 0.14);
    beamH(baseY + 2.05, 0.07);
    beamH(baseY + wall.h, 0.18);
    const m = Math.max(3, Math.round(length / 0.55));
    for (let i = 0; i <= m; i++) {
      const t = (i / m - 0.5) * (length - 0.2);
      const mh = wall.h - 1.35;
      if (alongX) boxPart(solid, 0.055, mh, 0.065, '#35281f', cxw + t, baseY + 1.35 + mh * 0.5, czw);
      else boxPart(solid, 0.065, mh, 0.055, '#35281f', cxw, baseY + 1.35 + mh * 0.5, czw + t);
    }
  };
  for (const w of spec.walls) addWall(w);

  // 木柱、柱础、门楣、横枋
  for (const u of [-6.0, -2.1, 2.1, 6.0]) {
    cylPart(solid, 0.27, 0.31, 0.2, 8, '#53565a', fx + 1.2, y0 + 0.1, cz + u);
    boxPart(solid, 0.34, 3.4, 0.34, '#3b2a1f', fx + 1.2, y0 + 1.78, cz + u);
    boxPart(solid, 0.5, 0.24, 0.55, '#2d2118', fx + 1.2, y0 + 3.36, cz + u);
  }
  boxPart(solid, 0.3, 0.34, 13.2, '#2c2018', fx + 1.2, y0 + 3.58, cz);
  boxPart(solid, 0.3, 0.3, 13.0, '#2e221a', fx + 8.8, y0 + 2.82, cz);
  boxPart(solid, 0.32, 0.3, 13.0, '#2c2119', fx + 13.5, y0 + 2.92, cz);
  boxPart(solid, 0.32, 0.3, 13.0, '#2c2119', fx + 10.4, y0 + 2.8, cz);
  for (const u of [-6.0, -2.1, 2.1, 6.0]) {
    beamBetween(solid, [fx - 1.4, y0 + 3.25, cz + u], [fx + 14.6, y0 + 3.25, cz + u], 0.18, 0.22, '#2b2018');
  }

  // 双坡瓦屋面（脊梁在 d=6）
  tileRoof(solid, { cx: fx + 6.8, cz, yEave: y0 + 3.2, yTop: y0 + 5.5, halfSpan: 8.5, length: 14.6, along: 'z', dark: '#262c33', mid: '#333b44' });
  // 山墙封板（两端 u=±6.95）
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const hStep = 1.95 - i * 0.28;
      const dCenter = 6.8;
      boxPart(solid, Math.max(0.6, hStep * 2.3), 0.26, 0.12, '#3d2e23', fx + dCenter, y0 + 3.3 + i * 0.27, cz + s * 6.88);
    }
  }

  // 门口烟熏布帘：只挂两侧，留中间宽门洞
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const u = side * (3.45 + k * 0.58);
      const h = 1.3 + ((k * 7 + (side > 0 ? 3 : 0)) % 4) * 0.06;
      boxPart(solid, 0.045, h, 0.52, k % 2 ? '#2b221d' : '#332720', fx + 0.35, y0 + 3.25 - h * 0.5, cz + u);
    }
  }

  // 后厨老灶台：砖石灶身、铁箍、火口、烟囱
  const st = spec.stove;
  const sx = fx + st.d;
  const sz = cz + st.u;
  boxPart(solid, st.wd, st.h, st.wu, '#4d4943', sx, y0 + st.h * 0.5, sz);
  boxPart(solid, st.wd + 0.14, 0.14, st.wu + 0.14, '#67635c', sx, y0 + st.h + 0.07, sz);
  // 砖缝横带
  for (let i = 0; i < 4; i++) {
    boxPart(solid, st.wd + 0.03, 0.035, st.wu + 0.03, '#36322e', sx, y0 + 0.22 + i * 0.24, sz);
  }
  // 朝 -X（厨房一侧）的灶膛口：砖砌拱框、黑膛口、暗红底火
  const mouthX = sx - st.wd * 0.5 - 0.015;
  boxPart(solid, 0.05, 0.68, 1.26, '#2a2622', mouthX + 0.01, y0 + 0.46, sz);
  boxPart(solid, 0.055, 0.54, 1.04, '#0e0c0a', mouthX - 0.01, y0 + 0.4, sz);
  boxPart(solid, 0.07, 0.1, 1.34, '#5b5650', mouthX, y0 + 0.79, sz);
  boxPart(solid, 0.07, 0.12, 1.34, '#3a3530', mouthX, y0 + 0.06, sz);
  boxPart(ember, 0.05, 0.14, 0.82, '#c93f12', mouthX - 0.035, y0 + 0.19, sz);
  boxPart(ember, 0.06, 0.08, 0.46, '#ff9c3c', mouthX - 0.05, y0 + 0.17, sz);
  // 灶台上坐一口大铁锅（旋成薄壁锅体 + 锅沿），旁边一口小汤锅与木盖
  const wokPts = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.24, 0.01), new THREE.Vector2(0.38, 0.1),
    new THREE.Vector2(0.47, 0.24), new THREE.Vector2(0.49, 0.26), new THREE.Vector2(0.46, 0.26),
    new THREE.Vector2(0.35, 0.11), new THREE.Vector2(0.2, 0.035), new THREE.Vector2(0.0, 0.03),
  ];
  const wokGeo = new THREE.LatheGeometry(wokPts, 18);
  wokGeo.translate(sx - 0.12, y0 + st.h + 0.12, sz + 0.18);
  solid.push(coloredGeo(wokGeo, '#23272c'));
  const potPts = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.16, 0.0), new THREE.Vector2(0.24, 0.12),
    new THREE.Vector2(0.25, 0.25), new THREE.Vector2(0.23, 0.25), new THREE.Vector2(0.2, 0.12), new THREE.Vector2(0.0, 0.03),
  ];
  const potGeo = new THREE.LatheGeometry(potPts, 14);
  potGeo.translate(sx + 0.18, y0 + st.h + 0.12, sz - 0.82);
  solid.push(coloredGeo(potGeo, '#2b2f34'));
  cylPart(solid, 0.26, 0.26, 0.04, 14, '#6b5236', sx + 0.55, y0 + st.h + 0.15, sz + 0.9);
  // 灶边地上的湿柴堆与火钳
  for (let i = 0; i < 7; i++) {
    boxPart(solid, 0.1, 0.09, 0.95, i % 2 ? '#3c2d20' : '#4b3828', sx - 1.35 - (i % 3) * 0.1, y0 + 0.05 + Math.floor(i / 3) * 0.085, sz - 1.1 + (i % 3) * 0.13, [0, 0.2 * (i % 2 ? 1 : -1), 0]);
  }
  boxPart(solid, 0.03, 0.03, 1.15, '#24292f', mouthX - 0.35, y0 + 0.03, sz + 0.65, [0, 0.25, 0]);
  // 烟囱
  boxPart(solid, 0.66, 5.2, 0.66, '#43403c', sx + 0.35, y0 + st.h + 2.6, sz - 0.55);

  // 墙上挂的两盏旧油纸灯（几何小灯芯，暖光由 FxLight 提供）
  for (const lp of [[fx + 1.1, y0 + 2.65, cz + 5.5], [fx + 9.2, y0 + 2.45, cz + 1.9]]) {
    cylPart(solid, 0.13, 0.11, 0.26, 8, '#c99958', lp[0], lp[1], lp[2]);
    boxPart(solid, 0.32, 0.04, 0.32, '#2c241d', lp[0], lp[1] + 0.15, lp[2]);
    boxPart(solid, 0.32, 0.04, 0.32, '#2c241d', lp[0], lp[1] - 0.15, lp[2]);
    cylPart(ember, 0.065, 0.065, 0.15, 6, '#ffd58a', lp[0], lp[1], lp[2]);
  }

  return { solid: mergeParts(solid), ember: mergeParts(ember) };
}

/** 算盘 + 摊开的账单：放在柜台或桌上，算盘珠停在算到一半的位置。 */
export function buildAbacusLedger(list, { x, y, z, yaw = 0 }) {
  const o = { x, y, z };
  const wood = '#5a3b23';
  const woodDk = '#382515';
  const bead = '#3b2214';
  const brass = '#8f7344';
  // 框
  localBox(list, o, yaw, 0, 0.018, -0.18, 0.58, 0.036, 0.03, woodDk);
  localBox(list, o, yaw, 0, 0.018, 0.18, 0.58, 0.036, 0.03, woodDk);
  localBox(list, o, yaw, -0.275, 0.018, 0, 0.03, 0.036, 0.36, wood);
  localBox(list, o, yaw, 0.275, 0.018, 0, 0.03, 0.036, 0.36, wood);
  // 梁
  localBox(list, o, yaw, 0, 0.02, 0.045, 0.54, 0.026, 0.022, brass);
  const pattern = [1, 0, 3, 2, 0, 4, 1, 2, 3];
  for (let i = 0; i < 9; i++) {
    const lx = -0.22 + i * 0.055;
    // 档杆沿 z
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const wx = o.x + c * lx;
    const wz = o.z - s * lx;
    cylPart(list, 0.004, 0.004, 0.33, 5, '#7b5c39', wx, y + 0.02, wz, [Math.PI / 2, 0, -yaw]);
    // 上二珠、下五珠，按 pattern 把几颗珠拨到梁边
    const b = pattern[i];
    const topOffsets = b === 0 ? [-0.14, -0.115] : b === 1 ? [-0.03, -0.14] : [-0.115, -0.09];
    for (const dz of topOffsets) {
      const lz = dz;
      const bx = o.x + c * lx + s * lz;
      const bz = o.z - s * lx + c * lz;
      cylPart(list, 0.015, 0.015, 0.02, 6, bead, bx, y + 0.022, bz, [Math.PI / 2, 0, -yaw]);
    }
    const bottomStart = b >= 4 ? -0.07 : -0.12 + b * 0.022;
    for (let k = 0; k < 5; k++) {
      const lz = bottomStart - k * 0.021;
      const bx = o.x + c * lx + s * lz;
      const bz = o.z - s * lx + c * lz;
      cylPart(list, 0.014, 0.014, 0.018, 6, k % 2 ? '#4a2d1b' : bead, bx, y + 0.022, bz, [Math.PI / 2, 0, -yaw]);
    }
  }
  // 账单纸与墨字、旧私印
  localBox(list, o, yaw, 0.46, 0.006, 0.04, 0.38, 0.012, 0.29, '#cbb894');
  for (let i = 0; i < 6; i++) {
    localBox(list, o, yaw, 0.46, 0.014, -0.09 + i * 0.038, 0.27 - (i === 5 ? 0.1 : 0), 0.004, 0.01, '#2c2620');
  }
  localBox(list, o, yaw, 0.56, 0.015, 0.09, 0.045, 0.004, 0.045, '#8b2f26');
}

/** 粗陶碗（旋成面），摆在凳上或桌上。 */
export function buildBowl(list, x, y, z, scale = 1, color = '#b9ad96', fill = null) {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.055, 0.0),
    new THREE.Vector2(0.09, 0.022),
    new THREE.Vector2(0.112, 0.06),
    new THREE.Vector2(0.118, 0.068),
    new THREE.Vector2(0.104, 0.066),
    new THREE.Vector2(0.082, 0.028),
    new THREE.Vector2(0.05, 0.014),
    new THREE.Vector2(0.0, 0.014),
  ].map((p) => new THREE.Vector2(p.x * scale, p.y * scale));
  const g = new THREE.LatheGeometry(pts, 12);
  g.translate(x, y, z);
  list.push(coloredGeo(g, color));
  if (fill) {
    cylPart(list, 0.08 * scale, 0.075 * scale, 0.022 * scale, 10, fill, x, y + 0.048 * scale, z);
  }
}

/** 封死的旧城门：石砌门楼、双层包铁木门、门钉、被摸亮的门环、铁箍与冷缝。 */
export function buildOldCityGate({ x = 0, z = -50, y = 12 }) {
  const body = [];
  const metal = [];
  const glow = [];
  const doorZ = z + 1.75;
  const stonePal = ['#565c62', '#5f656b', '#4f555b', '#676d73'];

  // 中央两侧包砖石门墩（真实砌块错缝）
  for (const side of [-1, 1]) {
    for (let row = 0; row < 11; row++) {
      const h = 1.12;
      const yy = y + (row + 0.5) * h;
      for (let col = 0; col < 3; col++) {
        const w = 1.95;
        const bx = side * (6.5 + col * 1.95) + ((row % 2) * side * 0.12);
        boxPart(body, w - 0.05, h - 0.04, 4.4, stonePal[(row + col) % 4], x + bx, yy, z);
      }
    }
  }
  // 门楣巨石与额枋
  boxPart(body, 19.2, 1.25, 4.7, '#62686e', x, y + 12.65, z);
  boxPart(body, 20.4, 0.45, 4.95, '#4d5359', x, y + 13.55, z);
  // 两侧延伸砖石墙（把城门接进城墙）
  for (const side of [-1, 1]) {
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        const bx = side * (12.3 + col * 2.4) + (row % 2) * 0.7 * side;
        boxPart(body, 2.34, 1.24, 4.2, stonePal[(row * 3 + col) % 4], x + bx, y + (row + 0.5) * 1.27, z - 0.1);
      }
    }
  }

  // 双扇木门
  for (const side of [-1, 1]) {
    const leafCx = x + side * 3.08;
    boxPart(body, 6.0, 11.45, 0.56, '#2b211a', leafCx, y + 5.72, doorZ);
    // 木板条与板缝深浅
    for (let p = 0; p < 6; p++) {
      const px = leafCx - 2.48 + p * 0.99;
      const col = p % 3 === 0 ? '#34281f' : p % 3 === 1 ? '#2e241c' : '#3a2d22';
      boxPart(body, 0.96, 11.35, 0.06, col, px, y + 5.72, doorZ + 0.3);
    }
    // 门扇上的木闩梁暗色
    boxPart(body, 5.4, 0.16, 0.08, '#231b15', leafCx, y + 2.1, doorZ + 0.33);
    // 四道铁箍
    for (const hh of [1.2, 3.85, 6.45, 9.15]) {
      boxPart(metal, 5.86, 0.24, 0.09, '#333d49', leafCx, y + hh, doorZ + 0.36);
      for (let k = 0; k < 5; k++) {
        const sx = leafCx - 2.25 + k * 1.12;
        ballPart(metal, 0.085, '#65727f', sx, y + hh, doorZ + 0.43, [1, 1, 0.42], 0);
      }
    }
    // 门边竖铁条
    boxPart(metal, 0.16, 11.2, 0.09, '#252b33', x + side * 0.28, y + 5.72, doorZ + 0.36);
    boxPart(metal, 0.16, 11.2, 0.09, '#252b33', x + side * 5.88, y + 5.72, doorZ + 0.36);

    // 兽首铺首：放在手能够到的 2.85m 高处，门环下沿被摸得发亮；上方再做一枚旧大铺首
    const bx = x + side * 2.15;
    for (const [yy, rr] of [[y + 2.85, 0.34], [y + 6.3, 0.46]]) {
      cylPart(metal, rr, rr, 0.1, 12, '#4f422f', bx, yy, doorZ + 0.38, [Math.PI / 2, 0, 0]);
      cylPart(metal, rr * 0.56, rr * 0.62, 0.12, 10, '#7d6844', bx, yy, doorZ + 0.46, [Math.PI / 2, 0, 0]);
      ballPart(metal, rr * 0.3, '#6a583c', bx - rr * 0.68, yy + rr * 0.7, doorZ + 0.44, [0.7, 1.1, 0.6], 0);
      ballPart(metal, rr * 0.3, '#6a583c', bx + rr * 0.68, yy + rr * 0.7, doorZ + 0.44, [0.7, 1.1, 0.6], 0);
    }
    const torus = new THREE.TorusGeometry(0.27, 0.038, 8, 22);
    torus.translate(bx, y + 2.48, doorZ + 0.53);
    metal.push(coloredGeo(torus, '#c4a062'));
    const torus2 = new THREE.TorusGeometry(0.37, 0.048, 8, 20);
    torus2.translate(bx, y + 5.82, doorZ + 0.52);
    metal.push(coloredGeo(torus2, '#8d744a'));
    // 中缝底部门槛与冷光贴地一线
    boxPart(body, 12.4, 0.22, 0.85, '#474d53', x, y + 0.11, doorZ + 0.2);
  }

  // 中缝与门栓孔：只透一丝极细的冷光
  boxPart(glow, 0.028, 11.2, 0.03, '#a8c3d6', x, y + 5.72, doorZ + 0.35);
  boxPart(glow, 11.6, 0.022, 0.03, '#9fb8cc', x, y + 0.24, doorZ + 0.37);
  boxPart(metal, 0.55, 0.34, 0.12, '#2a3139', x - 0.3, y + 3.85, doorZ + 0.4);
  boxPart(metal, 0.55, 0.34, 0.12, '#2a3139', x + 0.3, y + 3.85, doorZ + 0.4);

  // 门楼二层木廊与瓦檐
  for (let i = -6; i <= 6; i++) {
    const px = x + i * 1.85;
    boxPart(body, 0.32, 3.2, 0.34, '#33261d', px, y + 15.35, z + 1.85);
  }
  boxPart(body, 25.2, 0.36, 0.42, '#2b2018', x, y + 16.95, z + 1.85);
  boxPart(body, 25.6, 0.3, 4.2, '#3a2c21', x, y + 14.05, z + 0.4);
  for (let i = -11; i <= 11; i++) {
    boxPart(body, 0.09, 1.55, 0.12, '#241c16', x + i * 0.95, y + 15.6, z + 1.92);
  }
  tileRoof(body, { cx: x, cz: z + 0.4, yEave: y + 16.65, yTop: y + 19.6, halfSpan: 4.4, length: 26.4, along: 'x', dark: '#232a32', mid: '#323c47' });

  // 门两侧石护栏小台与旧台阶沿
  boxPart(body, 36, 0.1, 2.2, '#5b6167', x, y + 0.04, doorZ + 1.25);

  return {
    body: mergeParts(body),
    metal: mergeParts(metal),
    glow: mergeParts(glow),
    doorFrontZ: doorZ + 0.45,
  };
}

/** 守门台圆石台：顶点高度严格等于 terrainHeight，外圈自然成坡。 */
export function buildDaisMesh({ cx, cz, rInner = 13.5, rOuter = 17.5, yAt }) {
  const parts = [];
  const radii = [0.01, 3, 6, 9, 12, 13, 13.5, 14.1, 14.7, 15.4, 16.1, 16.8, 17.5, 18.1];
  const segs = 64;
  for (let ri = 0; ri < radii.length - 1; ri++) {
    const r0 = radii[ri];
    const r1 = radii[ri + 1];
    const shade = ri % 2 === 0 ? '#5d6267' : '#565b60';
    const vertices = [];
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const p00 = [cx + Math.cos(a0) * r0, yAt(cx + Math.cos(a0) * r0, cz + Math.sin(a0) * r0) + 0.09, cz + Math.sin(a0) * r0];
      const p01 = [cx + Math.cos(a1) * r0, yAt(cx + Math.cos(a1) * r0, cz + Math.sin(a1) * r0) + 0.09, cz + Math.sin(a1) * r0];
      const p10 = [cx + Math.cos(a0) * r1, yAt(cx + Math.cos(a0) * r1, cz + Math.sin(a0) * r1) + 0.09, cz + Math.sin(a0) * r1];
      const p11 = [cx + Math.cos(a1) * r1, yAt(cx + Math.cos(a1) * r1, cz + Math.sin(a1) * r1) + 0.09, cz + Math.sin(a1) * r1];
      const tris = [p00, p10, p11, p00, p11, p01];
      for (const p of tris) vertices.push(...p);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.computeVertexNormals();
    parts.push(coloredGeo(g, shade));
  }
  // 外圈石阶立面与边缘压条（一圈段块）
  for (let s = 0; s < 64; s++) {
    const a = (s / 64) * Math.PI * 2;
    const r = rOuter + 0.2;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const y = yAt(x, z);
    boxPart(parts, (2 * Math.PI * r) / 64 + 0.03, 0.22, 0.34, s % 2 ? '#4d5258' : '#555a60', x, y - 0.05, z, [0, -a + Math.PI / 2, 0]);
  }
  // 石环刻槽（不是发光法阵）：三道环纹 + 三道裂纹
  const ringRadii = [5.2, 8.6, 11.6];
  for (const rr of ringRadii) {
    for (let s = 0; s < 48; s++) {
      const a = (s / 48) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr;
      const z = cz + Math.sin(a) * rr;
      boxPart(parts, (2 * Math.PI * rr) / 48 + 0.02, 0.02, 0.11, '#383d42', x, yAt(x, z) + 0.11, z, [0, -a + Math.PI / 2, 0]);
    }
  }
  for (let k = 0; k < 3; k++) {
    const ang = 0.35 + k * (Math.PI * 2 / 3);
    let prev = null;
    for (let j = 0; j < 6; j++) {
      const r = 1.5 + j * 1.85;
      const aa = ang + Math.sin(j * 2.1 + k) * 0.08;
      const p = [cx + Math.cos(aa) * r, yAt(cx + Math.cos(aa) * r, cz + Math.sin(aa) * r) + 0.11, cz + Math.sin(aa) * r];
      if (prev) beamBetween(parts, prev, p, 0.09 + (j % 2) * 0.04, 0.02, '#2c3035');
      prev = p;
    }
  }
  return mergeParts(parts);
}

/** 山洞顶壳：从洞里仰望是岩层拱顶，顶点下挂钟乳。 */
export function buildCaveCeiling({ radius = 76, baseY = 12, height = 31, cx = 0, cz = 0, seed = 7 }) {
  const g = new THREE.SphereGeometry(radius, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = Math.sin(x * 0.11 + seed) * Math.cos(z * 0.095 - seed) * 1.8 + Math.sin((x + z) * 0.21) * 0.9;
    const scaleY = height / radius;
    pos.setXYZ(i, x + cx + Math.sin(z * 0.17) * 0.6, baseY + y * scaleY + n - 2.2, z + cz);
  }
  g.computeVertexNormals();
  const parts = [coloredGeo(g, '#1e262f')];
  // 顶端一圈垂下的岩脉（简单的暗色圆盘补顶心，防止顶心对称感太强）
  return mergeParts(parts);
}

export function ceilingHeightAt(x, z, { radius = 76, baseY = 12, height = 31, cx = 0, cz = 0, seed = 7 } = {}) {
  const dx = x - cx;
  const dz = z - cz;
  const r2 = Math.min(radius * radius * 0.96, dx * dx + dz * dz);
  const y = Math.sqrt(Math.max(0, radius * radius - r2));
  const n = Math.sin(dx * 0.11 + seed) * Math.cos(dz * 0.095 - seed) * 1.8 + Math.sin((dx + dz) * 0.21) * 0.9;
  return baseY + y * (height / radius) + n - 2.2;
}

/** 檐下半盖油布的干柴捆：劈柴有浅色断面和深色树皮。 */
export function buildFirewood(list, x, y, z, yaw = 0, scale = 1) {
  const o = { x, y, z };
  const bark = ['#3b2b1f', '#463325', '#32251b', '#503b2b'];
  const cut = ['#a68b62', '#b3986b', '#947a54'];
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const place = (lx, ly, lz) => [x + c * lx + s * lz, y + ly, z - s * lx + c * lz];
  // 柴堆木垫枕木
  for (const lz of [-0.42, 0.42]) localBox(list, o, yaw, 0, 0.05 * scale, lz * scale, 1.85 * scale, 0.1 * scale, 0.12 * scale, '#2d2118');
  for (let layer = 0; layer < 5; layer++) {
    const n = layer < 4 ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const lx = ((i - (n - 1) / 2) * 0.23 + (layer % 2) * 0.05) * scale;
      const ly = (0.18 + layer * 0.155) * scale;
      const lz = (Math.sin(i * 3.1 + layer) * 0.05) * scale;
      const halfL = (0.54 + ((i + layer) % 3) * 0.06) * scale;
      const a = place(lx, ly, lz - halfL);
      const b = place(lx, ly, lz + halfL);
      beamBetween(list, a, b, 0.16 * scale, 0.145 * scale, bark[(i + layer) % 4]);
      // 朝向院心（+Z 本地）的劈柴浅色断面
      localBox(list, o, yaw, lx, ly, lz + halfL + 0.008, 0.135 * scale, 0.125 * scale, 0.016 * scale, cut[(i + layer) % 3]);
    }
  }
  // 半截盖着的旧油布（深青灰防水布）
  localBox(list, o, yaw, -0.1 * scale, 0.9 * scale, -0.22 * scale, 1.62 * scale, 0.035 * scale, 0.85 * scale, '#2c3538');
  localBox(list, o, yaw, -0.1 * scale, 0.68 * scale, -0.63 * scale, 1.62 * scale, 0.44 * scale, 0.035 * scale, '#273034');
}

/** 洗到发白的短褂和木夹：专门给「旧衣竹竿」交互点做近景细节。 */
export function buildHeroLaundry(list, x, y, z, yaw = 0) {
  const o = { x, y, z };
  // 两根斜撑竹竿 + 一根长竹竿，比地面略高
  for (const lx of [-2.5, 2.5]) {
    const [px, , pz] = [x + Math.cos(yaw) * lx, y, z - Math.sin(yaw) * lx];
    cylPart(list, 0.045, 0.055, 2.75, 6, '#6d6043', px, y + 1.35, pz);
  }
  const poleY = y + 2.56;
  cylPart(list, 0.04, 0.04, 5.6, 8, '#8a7952', x, poleY, z, [0, 0, Math.PI / 2]);
  // 修正：竹竿沿本地 X，绕 Z 转 PI/2 后圆杆轴向沿 Y；改用两点梁做横竿
  const last = list.pop();
  last.dispose();
  beamBetween(list, [x - Math.cos(yaw) * 2.8, poleY, z + Math.sin(yaw) * 2.8], [x + Math.cos(yaw) * 2.8, poleY, z - Math.sin(yaw) * 2.8], 0.075, 0.075, '#8a7952');

  // 三件垂着的旧衣：左边短褂（主角），中间长衫，右边围裙/里衣
  const cloths = [
    { lx: -0.85, w: 0.96, h: 1.08, col: '#8e9698', sleeve: true },
    { lx: 0.45, w: 0.86, h: 1.32, col: '#6e777b', sleeve: true },
    { lx: 1.55, w: 0.66, h: 0.88, col: '#a39d8c', sleeve: false },
  ];
  for (const cl of cloths) {
    // 下摆分成三片，做一点摆角，像半干僵硬的布
    for (let k = -1; k <= 1; k++) {
      const segW = cl.w / 3;
      const lx = cl.lx + k * segW;
      const h = cl.h - Math.abs(k) * 0.04;
      const drop = poleY - y - 0.04;
      const wx = x + Math.cos(yaw) * lx + Math.sin(yaw) * (k * 0.015);
      const wz = z - Math.sin(yaw) * lx + Math.cos(yaw) * (k * 0.015);
      boxPart(list, segW - 0.012, h, 0.028, k === 0 ? cl.col : '#838b8e', wx, poleY - h * 0.5 - 0.02, wz, [0, yaw, k * 0.035]);
      void drop;
    }
    if (cl.sleeve) {
      for (const s of [-1, 1]) {
        const lx = cl.lx + s * (cl.w * 0.5 + 0.14);
        const wx = x + Math.cos(yaw) * lx;
        const wz = z - Math.sin(yaw) * lx;
        boxPart(list, 0.28, 0.48, 0.026, cl.col, wx, poleY - 0.32, wz, [0, yaw, s * 0.32]);
      }
    }
    // 衣角木夹：两枚浅黄褐小木夹子夹在布角上
    for (const s of [-1, 1]) {
      const lx = cl.lx + s * (cl.w * 0.46);
      const wx = x + Math.cos(yaw) * lx;
      const wz = z - Math.sin(yaw) * lx;
      boxPart(list, 0.032, 0.11, 0.045, '#c4a574', wx, poleY - 0.01, wz + 0.01, [0, yaw, 0]);
      boxPart(list, 0.036, 0.022, 0.05, '#8a6b42', wx, poleY - 0.005, wz + 0.012, [0, yaw, 0]);
    }
  }
}

/** 半掩旧木门：门框、门槛、半开的门扇、门缝里塞的旧纸。 */
export function buildHalfOpenDoor(list, { x, y, z, yaw = 0, scale = 1 }) {
  const o = { x, y, z };
  // 门槛与门枕石
  localBox(list, o, yaw, 0, 0.07 * scale, 0, 1.85 * scale, 0.14 * scale, 0.42 * scale, '#585d61');
  for (const s of [-1, 1]) {
    localBox(list, o, yaw, s * 0.84 * scale, 1.2 * scale, 0, 0.18 * scale, 2.4 * scale, 0.26 * scale, '#3b2c21');
    localBox(list, o, yaw, s * 0.84 * scale, 0.11 * scale, 0.14 * scale, 0.28 * scale, 0.22 * scale, 0.3 * scale, '#4f5458');
  }
  localBox(list, o, yaw, 0, 2.44 * scale, 0, 1.95 * scale, 0.2 * scale, 0.3 * scale, '#34271d');
  // 门扇：铰在左侧 (-0.74)，绕 y 打开 42°，朝 +Z（街面）开
  const open = 0.72; // 弧度
  const hx = -0.74 * scale;
  const leafW = 1.46 * scale;
  // 门扇中心在铰点 + 沿开门方向旋转后的半宽
  const lx = hx + Math.cos(open) * leafW * 0.5;
  const lz = Math.sin(open) * leafW * 0.5;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const wx = x + c * lx + s * lz;
  const wz = z - s * lx + c * lz;
  boxPart(list, leafW, 2.28 * scale, 0.075 * scale, '#3d2f24', wx, y + 1.2 * scale, wz, [0, yaw + open, 0]);
  // 门扇上的三道横档与铁门环
  for (const hy of [0.42, 1.2, 2.02]) {
    localBox(list, { x: wx, y, z: wz }, yaw + open, 0, hy * scale, 0.045 * scale, leafW * 0.92, 0.08 * scale, 0.02 * scale, '#2b2119');
  }
  // 门缝里塞着的一张旧纸（露出一半，发黄）
  localBox(list, o, yaw, -0.52 * scale, 1.48 * scale, 0.06 * scale, 0.2 * scale, 0.28 * scale, 0.012 * scale, '#cbbd99');
  localBox(list, o, yaw, -0.52 * scale, 1.5 * scale, 0.068 * scale, 0.13 * scale, 0.015 * scale, 0.008 * scale, '#3d352b');
}

/** 门底街排水沟：双侧石沿 + 深色湿沟底，贴在地面不绊人。 */
export function buildGutter(list, route, yAt) {
  // 沿主街按固定弧长 0.85m 铺一段石篦沟与断缝石沿（不做连续亮线，避免像铁轨）
  const P = route.points;
  let carry = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i];
    const b = P[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const tx = dx / len;
    const tz = dz / len;
    const nx = -dz / len;
    const nz = dx / len;
    const yaw = Math.atan2(-dz, dx);
    let dist = carry;
    while (dist < len) {
      const step = 0.86;
      const segLen = 0.81;
      const midD = Math.min(len - 0.4, dist + step * 0.5);
      const cx = a[0] + tx * midD + nx * 1.85;
      const cz = a[1] + tz * midD + nz * 1.85;
      const my = yAt(cx, cz);
      boxPart(list, segLen, 0.012, 0.44, '#1d242a', cx, my + 0.002, cz, [0, yaw, 0]);
      for (const side of [-1, 1]) {
        boxPart(list, segLen, 0.024, 0.2, '#464e56', cx + nx * side * 0.29, my + 0.002, cz + nz * side * 0.29, [0, yaw, 0]);
      }
      if (Math.round(dist / step) % 9 === 3) {
        // 一小段铁箅子盖过沟面
        boxPart(list, 0.56, 0.016, 0.4, '#282f36', cx, my + 0.008, cz, [0, yaw, 0]);
      }
      dist += step;
    }
    carry = (carry - len) - Math.floor((carry - len) / 0.86) * 0.86;
  }
}

/** 旧更巷两侧伸出的木挑檐与过街木梁：只往中间伸一部分，巷道上方仍留窄天缝。 */
export function buildAlleyEaves(list, route, yAt) {
  const n = Math.max(4, Math.floor(route.total / 3.4));
  for (let i = 1; i < n; i++) {
    const goal = (i / n) * route.total;
    let acc = 0;
    let f = null;
    for (let k = 0; k < route.cum.length - 1; k++) {
      const d = route.cum[k + 1] - route.cum[k];
      if (acc + d >= goal) {
        const u = (goal - acc) / (d || 1);
        const a = route.points[k];
        const b = route.points[k + 1];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz) || 1;
        f = { x: a[0] + dx * u, z: a[1] + dz * u, nx: -dz / len, nz: dx / len, half: a[2] + (b[2] - a[2]) * u };
        break;
      }
      acc += d;
    }
    if (!f) continue;
    const y = yAt(f.x, f.z);
    // 两侧木挑檐椽与旧瓦（伸 1.55m，高度 3.5m）
    for (const side of [-1, 1]) {
      const ex = f.x + f.nx * side * (f.half - 0.65);
      const ez = f.z + f.nz * side * (f.half - 0.65);
      const tx = f.tx || 1;
      const tz = f.tz || 0;
      beamBetween(
        list,
        [f.x + f.nx * side * (f.half + 0.8), y + 3.85, f.z + f.nz * side * (f.half + 0.8)],
        [ex, y + 3.48, ez],
        0.12,
        0.14,
        '#2e241c',
      );
      // 一小段瓦檐板
      const yawE = Math.atan2(-f.nx * side, f.nz * side);
      boxPart(list, 2.4, 0.07, 1.6, side > 0 ? '#2d353d' : '#333c45', f.x + f.nx * side * (f.half - 0.35), y + 3.72, f.z + f.nz * side * (f.half - 0.35), [0, yawE + Math.PI / 2, 0.06 * side]);
      void tx; void tz;
    }
    // 每隔一根加一根过街老横木梁（高度 4.5m，远高于人头与镜头下沿）
    if (i % 3 === 0) {
      beamBetween(
        list,
        [f.x + f.nx * (f.half + 1.1), y + 4.55, f.z + f.nz * (f.half + 1.1)],
        [f.x - f.nx * (f.half + 1.1), y + 4.55, f.z - f.nz * (f.half + 1.1)],
        0.22,
        0.24,
        '#2b2119',
      );
    }
  }
}

/** 门楼大石灯：六方基座、灯柱、莲台、四面火窗（内暖光外熏黑）、攒尖石顶与宝珠。 */
export function buildGreatStoneLamp(list, glowList, x, y, z, scale = 1, lit = true) {
  const s = scale;
  cylPart(list, 1.05 * s, 1.2 * s, 0.3 * s, 6, '#4e545a', x, y + 0.15 * s, z);
  cylPart(list, 0.88 * s, 1.02 * s, 0.26 * s, 6, '#5b6167', x, y + 0.43 * s, z);
  cylPart(list, 0.32 * s, 0.4 * s, 1.35 * s, 8, '#555b61', x, y + 1.23 * s, z);
  cylPart(list, 0.46 * s, 0.38 * s, 0.16 * s, 8, '#646a70', x, y + 1.82 * s, z);
  // 莲台
  cylPart(list, 0.88 * s, 0.55 * s, 0.3 * s, 8, '#60666c', x, y + 2.05 * s, z);
  boxPart(list, 1.55 * s, 0.14 * s, 1.55 * s, '#6a7076', x, y + 2.27 * s, z);
  // 火室四角柱与上枋（熏黑）
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      boxPart(list, 0.16 * s, 1.05 * s, 0.16 * s, '#4f555b', x + sx * 0.6 * s, y + 2.86 * s, z + sz * 0.6 * s);
    }
  }
  // 火室下半截石围板
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    boxPart(list, 1.34 * s, 0.28 * s, 0.11 * s, '#50565c', x + Math.sin(a) * 0.6 * s, y + 2.48 * s, z + Math.cos(a) * 0.6 * s, [0, a, 0]);
    // 熏黑灯口罩沿
    boxPart(list, 1.42 * s, 0.14 * s, 0.14 * s, '#262a2f', x + Math.sin(a) * 0.62 * s, y + 3.34 * s, z + Math.cos(a) * 0.62 * s, [0, a, 0]);
  }
  boxPart(list, 1.58 * s, 0.2 * s, 1.58 * s, '#5d6369', x, y + 3.5 * s, z);
  if (lit) {
    // 灯光核心：不发光材质自发光顶点色，配 FxLight 照亮石灯内部
    cylPart(glowList, 0.22 * s, 0.26 * s, 0.62 * s, 8, '#ffcf85', x, y + 2.95 * s, z);
    ballPart(glowList, 0.24 * s, '#ffe2a8', x, y + 3.12 * s, z, [0.85, 1.35, 0.85], 1);
  } else {
    cylPart(list, 0.2 * s, 0.24 * s, 0.36 * s, 8, '#1d1d1c', x, y + 2.8 * s, z);
  }
  // 攒尖石顶（四层递减，做出宽檐深出挑）
  cylPart(list, 1.28 * s, 1.06 * s, 0.22 * s, 4, '#555b62', x, y + 3.71 * s, z, [0, Math.PI / 4, 0]);
  cylPart(list, 1.05 * s, 1.62 * s, 0.24 * s, 4, '#5d636a', x, y + 3.62 * s, z, [0, Math.PI / 4, 0]);
  cylPart(list, 0.85 * s, 1.15 * s, 0.28 * s, 4, '#596066', x, y + 3.96 * s, z, [0, Math.PI / 4, 0]);
  cylPart(list, 0.45 * s, 0.9 * s, 0.3 * s, 4, '#61676d', x, y + 4.24 * s, z, [0, Math.PI / 4, 0]);
  cylPart(list, 0.16 * s, 0.3 * s, 0.26 * s, 8, '#676d73', x, y + 4.5 * s, z);
  ballPart(list, 0.24 * s, '#6c7278', x, y + 4.76 * s, z, [1, 1.2, 1], 1);
}

/** 更点木架与更灯/木梆：未点亮或点亮都有清楚的视觉反馈位置。 */
export function buildWatchPost(list, glowList, x, y, z, yaw = 0, lit = false) {
  const o = { x, y, z };
  localBox(list, o, yaw, 0, 1.35, 0, 0.18, 2.7, 0.18, '#3d2d20');
  localBox(list, o, yaw, 0.28, 2.56, 0, 0.85, 0.12, 0.12, '#33261b');
  localBox(list, o, yaw, 0, 0.12, 0, 0.62, 0.24, 0.62, '#4e5458');
  // 挂着的小更灯（方灯笼 + 木框）
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const lx = 0.58;
  const wx = x + c * lx;
  const wz = z - s * lx;
  cylPart(list, 0.015, 0.015, 0.28, 5, '#26211b', wx, y + 2.38, wz);
  boxPart(list, 0.28, 0.36, 0.28, lit ? '#d2a765' : '#4a443a', wx, y + 2.06, wz, [0, yaw, 0]);
  boxPart(list, 0.34, 0.05, 0.34, '#2a2119', wx, y + 2.26, wz, [0, yaw, 0]);
  boxPart(list, 0.34, 0.05, 0.34, '#2a2119', wx, y + 1.86, wz, [0, yaw, 0]);
  if (lit) cylPart(glowList, 0.06, 0.06, 0.2, 6, '#ffd084', wx, y + 2.05, wz);
  // 木梆子挂在另一根短钉上（椭圆空心木梆）
  const bx = x + c * (-0.26);
  const bz = z - s * (-0.26);
  boxPart(list, 0.26, 0.16, 0.16, '#7d5735', bx, y + 1.55, bz, [0, yaw, 0.12]);
  boxPart(list, 0.04, 0.34, 0.04, '#5b3d24', bx + c * 0.2, y + 1.42, bz - s * 0.2, [0, yaw, -0.2]);
}

/** 来城旧甲：叠好的旧铁叶甲（胸口一道旧凹痕、甲片成行），摆在柜后或箱上。 */
export function buildFoldedArmor(list, metalList, x, y, z, yaw = 0, scale = 1) {
  const o = { x, y, z };
  localBox(list, o, yaw, 0, 0.05 * scale, 0, 0.66 * scale, 0.1 * scale, 0.48 * scale, '#2f353b');
  for (let r = 0; r < 5; r++) {
    for (let cIdx = 0; cIdx < 6; cIdx++) {
      const lx = -0.27 * scale + cIdx * 0.108 * scale;
      const lz = -0.18 * scale + r * 0.09 * scale;
      localBox(metalList, o, yaw, lx, (0.11 + (r % 2) * 0.004) * scale, lz, 0.098 * scale, 0.022 * scale, 0.082 * scale, (r + cIdx) % 2 ? '#5b656e' : '#4e5861');
    }
  }
  // 胸口那道旧凹痕（一道暗色细斜印）
  localBox(metalList, o, yaw, 0.02 * scale, 0.126 * scale, -0.02 * scale, 0.24 * scale, 0.006 * scale, 0.022 * scale, '#20262c');
}

/** 门楼内侧（南城楼背面）大山门洞与城楼二层。 */
export function buildSouthGatehouse(list, { x = 0, z = 68, y = 12, yaw = 0, span = 10, height = 8.5, depth = 8 } = {}) {
  buildStoneArch(list, { x, z, y, span, height, depth, pier: 3.4, yaw });
  // 两侧高大包砖城门台（延伸成两翼城台墙）
  const parts = [];
  const pal = ['#4e545a', '#565c62', '#484e54', '#5e646a'];
  for (const side of [-1, 1]) {
    const towerCx = side * (span * 0.5 + 3.4 + 5.5);
    for (let row = 0; row < 10; row++) {
      const h = 1.15;
      for (let col = 0; col < 5; col++) {
        const w = 2.25;
        const lx = side * (Math.abs(towerCx) - 4.5 + col * w) - side * (row % 2) * 0.3;
        boxPart(parts, w - 0.05, h - 0.04, depth + 2.5, pal[(row + col) % 4], x + Math.cos(yaw) * lx, y + (row + 0.5) * h, z - Math.sin(yaw) * lx);
      }
    }
    // 二层木廊柱与栏杆
    for (let k = -2; k <= 2; k++) {
      const lx = towerCx + k * 2.1;
      boxPart(parts, 0.34, 3.4, 0.34, '#33261d', x + Math.cos(yaw) * lx, y + 14.3, z - Math.sin(yaw) * lx);
    }
  }
  // 城楼上层木构围廊（门洞上方横跨）
  boxPart(parts, span + 21, 0.5, depth + 2.2, '#3a2c21', x, y + 12.5, z);
  for (let i = -12; i <= 12; i++) {
    const lx = i * 1.2;
    boxPart(parts, 0.22, 3.2, 0.24, '#2f231a', x + Math.cos(yaw) * lx, y + 14.2, z - Math.sin(yaw) * lx + Math.cos(yaw) * 3.6);
  }
  boxPart(parts, span + 22, 0.34, 0.36, '#281e17', x, y + 15.8, z - Math.sin(yaw) * 0 + Math.cos(yaw) * 3.6);
  tileRoof(parts, { cx: x, cz: z + 0.8, yEave: y + 15.9, yTop: y + 19.2, halfSpan: 6.8, length: span + 24, along: 'x', dark: '#222931', mid: '#303a45' });
  for (const g of parts) list.push(g);
}

/** 给晾衣模型补上从地面立起来的竹木撑杆与横竿（按 lift 高度）。 */
export function buildLaundryPoles(list, clothes, yAt) {
  for (const c of clothes) {
    const cy = yAt(c.x, c.z);
    const lift = (c.lift ?? 0.95) + 1.12 * c.s;
    const c0 = Math.cos(c.yaw);
    const s0 = Math.sin(c.yaw);
    const halfSpan = 1.92 * c.s;
    for (const sg of [-1, 1]) {
      const px = c.x + c0 * halfSpan * sg;
      const pz = c.z - s0 * halfSpan * sg;
      cylPart(list, 0.042, 0.055, lift + 0.18, 6, '#716344', px, cy + (lift + 0.18) * 0.5, pz);
    }
    beamBetween(
      list,
      [c.x - c0 * (halfSpan + 0.3), cy + lift, c.z + s0 * (halfSpan + 0.3)],
      [c.x + c0 * (halfSpan + 0.3), cy + lift, c.z - s0 * (halfSpan + 0.3)],
      0.065,
      0.065,
      '#85754e',
    );
  }
}

/** 晚姝背影（初见前她背对来路面朝旧城门）：旧白衣、磨旧衣角、长发垂背、素木簪，无光效。 */
export function buildWanshuBackGeo() {
  const list = [];
  const robe = '#d7d3c8';
  const robeShade = '#bebab0';
  const robeDeep = '#a8a498';
  const hair = '#1d1e22';
  const hairHi = '#2a2b30';
  // 鞋尖（从裙角露出一点）
  for (const sx of [-0.09, 0.09]) boxPart(list, 0.09, 0.07, 0.2, '#3d3a36', sx, 0.035, 0.03);
  // 长袍下摆（圆锥台，外圈做几道竖褶）
  cylPart(list, 0.19, 0.34, 1.08, 12, robe, 0, 0.6, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    boxPart(list, 0.045, 1.02, 0.035, i % 2 ? robeShade : robeDeep, Math.sin(a) * 0.27, 0.58, Math.cos(a) * 0.27, [0, a, 0]);
  }
  // 衣角磨损暗边
  cylPart(list, 0.34, 0.345, 0.045, 12, robeDeep, 0, 0.08, 0);
  // 腰身与上身（背薄、肩窄）
  cylPart(list, 0.19, 0.2, 0.36, 10, robe, 0, 1.28, 0);
  ballPart(list, 0.21, robe, 0, 1.34, 0, [1.12, 0.52, 0.78], 0);
  // 腰带（旧素色布带，结垂在背后腰下）
  cylPart(list, 0.198, 0.205, 0.06, 10, '#9a968b', 0, 1.11, 0);
  boxPart(list, 0.09, 0.34, 0.035, '#a29e92', 0.02, 0.92, -0.205, [0.06, 0, 0.08]);
  // 垂袖与拢在身前的手（从背后看袖口略向前合）
  for (const sx of [-1, 1]) {
    beamBetween(list, [0.2 * sx, 1.32, 0], [0.25 * sx, 1.02, 0.07], 0.115, 0.13, robe);
    beamBetween(list, [0.25 * sx, 1.02, 0.07], [0.08 * sx, 1.05, 0.2], 0.11, 0.13, robeShade);
    // 袖口磨薄色稍浅
    boxPart(list, 0.11, 0.05, 0.12, '#e4e0d5', 0.1 * sx, 1.05, 0.2);
  }
  // 颈与微低的头
  cylPart(list, 0.05, 0.06, 0.12, 8, '#c9beb2', 0, 1.45, 0.01);
  ballPart(list, 0.105, '#cfc3b7', 0, 1.55, 0.035, [0.92, 1.12, 0.95], 1);
  // 长发：头顶发髻 + 脑后垂到腰下的长发块与发丝束
  ballPart(list, 0.112, hair, 0, 1.58, 0.012, [1, 1.04, 1], 1);
  ballPart(list, 0.062, hair, 0, 1.71, -0.03, [1.05, 0.9, 1.1], 1);
  cylPart(list, 0.008, 0.008, 0.19, 5, '#8a7352', 0, 1.72, -0.04, [0, 0, Math.PI / 2 - 0.18]);
  // 长发主体（背侧 -Z 一面）：从头顶完整垂到腰下的一整片厚发，不露脖颈
  ballPart(list, 0.14, hair, 0, 1.38, -0.095, [1.06, 2.45, 0.84], 1);
  ballPart(list, 0.11, hair, 0, 1.5, -0.04, [1.05, 1.3, 1.1], 1);
  for (let i = -3; i <= 3; i++) {
    cylPart(list, 0.03, 0.014, 0.76 + (3 - Math.abs(i)) * 0.04, 6, i % 2 ? hairHi : hair, i * 0.032, 1.1, -0.205 + Math.abs(i) * 0.006, [0.05, 0, i * 0.02]);
  }
  // 发尾磨碎不齐的层次
  for (let i = -2; i <= 2; i++) {
    ballPart(list, 0.034, hair, i * 0.038, 0.74 + (i % 2) * 0.03, -0.19, [1, 1.6, 0.8], 0);
  }
  return mergeParts(list);
}

/** 枯死的老树：扭曲主干、分叉秃枝，不长一片绿叶，符合死寂空城。 */
export function buildDeadTree(list, x, y, z, seed = 1, scale = 1, yaw = 0) {
  const rnd = (n) => {
    const v = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const bark = ['#2f2822', '#3a3129', '#27211c'];
  const branch = (ax, ay, az, dir, len, thick, depth, idx) => {
    const bx = ax + dir[0] * len;
    const by = ay + dir[1] * len;
    const bz = az + dir[2] * len;
    const w = thick * scale;
    // 方截面树枝用 beamBetween 转 color（bark 按 index 选）
    beamBetween(list, [ax, ay, az], [bx, by, bz], w * 0.95, w, bark[idx % 3]);
    if (depth <= 0) return;
    const count = depth >= 2 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const a = yaw + (rnd(idx * 7 + k * 13 + depth) - 0.5) * 2.6 + k * 1.9;
      const tilt = 0.42 + rnd(idx * 3 + k) * 0.55;
      const nd = [
        (dir[0] * 0.5 + Math.cos(a) * tilt),
        dir[1] * 0.78 + 0.32,
        (dir[2] * 0.5 + Math.sin(a) * tilt),
      ];
      const nl = Math.hypot(nd[0], nd[1], nd[2]) || 1;
      branch(bx, by, bz, [nd[0] / nl, nd[1] / nl, nd[2] / nl], len * (0.58 + rnd(idx + k) * 0.16), thick * 0.62, depth - 1, idx * 3 + k + 1);
    }
  };
  // 根颈和主干
  cylPart(list, 0.18 * scale, 0.32 * scale, 0.4 * scale, 7, '#2c251f', x, y + 0.2 * scale, z);
  branch(x, y + 0.3 * scale, z, [Math.sin(yaw) * 0.12, 0.985, Math.cos(yaw) * 0.12], 2.3 * scale, 0.24, 3, 1);
}
