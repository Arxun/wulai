import * as THREE from 'three';
import { mergeParts, boxPart, cylPart, beamBetween } from './ch7Geometry';
import { mulberry32 } from '../../../../lib/math/random';

/**
 * 通用山脊石木构建器（纯函数、Node 可安全导入、无 canvas/GLTF 顶层副作用，不绑定具体地图 id）。
 * 所有输出零件均为非索引、仅含 position / normal / color 的几何，可直接交 mergeParts 合成 StaticGeo（1 次绘制）。
 * 视觉摆放与返回的 boxes/circles 碰撞盒同参数同源生成。
 */

const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/** 将 BufferGeometry 规整为非索引 position/normal/color 三属性，并按回调写每顶点色。 */
export function paintGeometry(geom, colorFn) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    _c.set(colorFn(pos.getX(i), pos.getY(i), pos.getZ(i), nrm.getX(i), nrm.getY(i), nrm.getZ(i), i));
    arr[i * 3] = _c.r;
    arr[i * 3 + 1] = _c.g;
    arr[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (geom !== g) geom.dispose();
  return g;
}

export function localPt(ox, oy, oz, yaw, lx, ly, lz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [ox + c * lx + s * lz, oy + ly, oz - s * lx + c * lz];
}

/** 局部盒子（yaw 与 three rotation.y / pushCircleOBBs 完全一致：local X 半宽 w/2、local Z 半深 d/2）。 */
export function pushLocalBox(out, ox, oy, oz, yaw, lx, ly, lz, w, h, d, color, extraRot = null) {
  const p = localPt(ox, oy, oz, yaw, lx, ly, lz);
  const rot = extraRot || [0, yaw, 0];
  boxPart(out, w, h, d, color, p[0], p[1], p[2], rot);
}

/** 朝向线段方向 (dx, dz) 的局部 +Z 轴 yaw（与 pushCircleOBBs / three rotation.y 一致）。 */
export function yawAlong(dx, dz) {
  return Math.atan2(dx, dz);
}

/**
 * 多平面半空间裁切风化碎岩（原理学习自 GitHub SunneV/Eteru-ThreeJS-VFX 的破石思路，原创实现）：
 * 立方体细格先去重成公共顶点表再做半空间平面投影（公共顶点共享变换，零裂缝），切面保留平整棱面。
 * 位于切面上的三角形用「新断面浅色 freshColor」（乱石坡棱角发白），外表面用 baseColor，朝上面微混苔色。
 */
export function makeCutRockGeometry({
  seed = 1,
  sx = 1,
  sy = 1,
  sz = 1,
  cuts = 9,
  baseColor = '#7d8488',
  freshColor = '#bfc6cb',
  mossColor = '#626f58',
  mossAmount = 0.22,
} = {}) {
  const rnd = mulberry32(seed >>> 0);
  const src = new THREE.BoxGeometry(2, 2, 2, 3, 3, 3);
  const sp = src.attributes.position;
  const si = src.index.array;
  src.dispose();

  // 公共顶点去重表（保证相邻三角形共用同一移动后的顶点）
  const keyMap = new Map();
  const canon = [];
  const remap = new Int32Array(sp.count);
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
    const k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let id = keyMap.get(k);
    if (id === undefined) {
      id = canon.length;
      keyMap.set(k, id);
      canon.push([x, y, z]);
    }
    remap[i] = id;
  }

  const planes = [];
  for (let i = 0; i < cuts; i++) {
    const th = rnd() * Math.PI * 2;
    const up = rnd() * 1.7 - 0.85;
    const r = Math.sqrt(Math.max(0, 1 - up * up));
    const nx = Math.cos(th) * r, ny = up, nz = Math.sin(th) * r;
    planes.push({ nx, ny, nz, d: 0.56 + rnd() * 0.3 });
  }
  // 两轮平面裁切 + 极轻边缘磕口
  for (let pass = 0; pass < 2; pass++) {
    for (const p of canon) {
      for (const pl of planes) {
        const over = p[0] * pl.nx + p[1] * pl.ny + p[2] * pl.nz - pl.d;
        if (over > 0) {
          p[0] -= over * pl.nx;
          p[1] -= over * pl.ny;
          p[2] -= over * pl.nz;
        }
      }
    }
  }
  for (const p of canon) {
    const h = Math.sin(p[0] * 12.3 + seed) * Math.cos(p[2] * 9.7 - seed) * Math.sin(p[1] * 11.1);
    p[0] += h * 0.018;
    p[2] -= h * 0.016;
  }

  const triCount = si.length / 3;
  const posArr = new Float32Array(triCount * 9);
  const colArr = new Float32Array(triCount * 9);
  const cBase = new THREE.Color(baseColor);
  const cFresh = new THREE.Color(freshColor);
  const cMoss = new THREE.Color(mossColor);
  const tmpC = new THREE.Color();

  for (let t = 0; t < triCount; t++) {
    const ia = remap[si[t * 3]], ib = remap[si[t * 3 + 1]], ic = remap[si[t * 3 + 2]];
    const a = canon[ia], b = canon[ib], c = canon[ic];
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _v.crossVectors(_a, _b).normalize();
    if (_v.lengthSq() < 0.1) { _v.set(0, 1, 0); }
    // 该三角面是否贴近某个切割平面（法向一致且中点距平面很近）→ 新切面
    const mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3, mz = (a[2] + b[2] + c[2]) / 3;
    let isCut = false;
    for (const pl of planes) {
      const dotN = _v.x * pl.nx + _v.y * pl.ny + _v.z * pl.nz;
      const dist = Math.abs(mx * pl.nx + my * pl.ny + mz * pl.nz - pl.d);
      if (dotN > 0.965 && dist < 0.035) { isCut = true; break; }
    }
    tmpC.copy(isCut ? cFresh : cBase);
    // 面朝向微明度差强化棱线体积
    const shade = isCut ? 1.02 : 0.86 + 0.18 * Math.max(0, _v.y) + 0.05 * _v.x;
    tmpC.multiplyScalar(shade);
    if (!isCut && _v.y > 0.55 && mossAmount > 0) {
      tmpC.lerp(cMoss, mossAmount * (_v.y - 0.55) * 2.2);
    }
    const verts = [a, b, c];
    for (let k = 0; k < 3; k++) {
      const o = (t * 3 + k) * 3;
      posArr[o] = verts[k][0] * sx;
      posArr[o + 1] = verts[k][1] * sy * 0.62; // sy 参数代表整石约半高基准，压成自然厚宽比
      posArr[o + 2] = verts[k][2] * sz;
      colArr[o] = tmpC.r;
      colArr[o + 1] = tmpC.g;
      colArr[o + 2] = tmpC.b;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * 摆放一组切岩簇（多颗石头严格收在 footprintR 半径内，方便圆碰撞与可见石体严格一致）。
 * spec: { x, y, z, scale, footprintR, seed, baseColor, freshColor, mossColor, count? }
 * 返回追加进 out 的几何零件数组与用到的覆盖半径。
 */
export function buildCutRockCluster(out, spec) {
  const { x, y, z, seed = 1, scale = 1, footprintR = 1.4, count = 3, baseColor, freshColor, mossColor, mossAmount = 0.2 } = spec;
  const rnd = mulberry32((seed * 2654435761) >>> 0);
  const parts = [];
  for (let k = 0; k < count; k++) {
    const rMax = footprintR * (k === 0 ? 0.62 : 0.34 + rnd() * 0.1);
    const ang = k * 2.39996 + seed * 0.7 + rnd() * 0.4;
    const dist = k === 0 ? 0 : Math.max(0.1, footprintR - rMax - rnd() * footprintR * 0.12);
    // 确保 dx+rMax 不越出 footprintR（旋转前按对角余量收紧）
    const dClamped = Math.min(dist, Math.max(0, footprintR - rMax * 1.25));
    const ox = Math.cos(ang) * dClamped;
    const oz = Math.sin(ang) * dClamped;
    const g = makeCutRockGeometry({
      seed: seed * 31 + k * 17,
      sx: rMax * (1.05 + rnd() * 0.25),
      sy: rMax * (0.95 + rnd() * 0.35),
      sz: rMax * (0.95 + rnd() * 0.2),
      cuts: 9,
      baseColor: baseColor || '#737b80',
      freshColor: freshColor || '#c4ccd2',
      mossColor: mossColor || '#5d6c52',
      mossAmount,
    });
    g.rotateY(rnd() * Math.PI * 2);
    // 底脚埋进地面 0.18m 不悬空：石头局部底约在 -rMax*sy*0.62
    const halfH = rMax * (0.95 + 0.15) * 0.62;
    g.translate(x + ox, y + halfH * 0.52, z + oz);
    parts.push(g);
  }
  out.push(...parts);
  return footprintR;
}

/**
 * 砌石矮护栏段（错缝石基 + 压顶石），并返回与墙体一致的碰撞 OBB。
 * yAt 为地面高度函数；碰撞 OBB 沿 segment 中心、宽 thickness、长 len。
 */
export function buildParapetWall(out, boxes, ax, az, bx, bz, yAt, {
  height = 0.78,
  thickness = 0.34,
  color = '#7e858a',
  capColor = '#979ea3',
  skipCollision = false,
  seed = 1,
} = {}) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  if (len < 0.4) return;
  const yaw = yawAlong(dx, dz);
  const cx = (ax + bx) / 2, cz = (az + bz) / 2;
  const n = Math.max(1, Math.round(len / 0.78));
  const step = len / n;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const px = ax + dx * t, pz = az + dz * t;
    const gy = yAt(px, pz);
    const tone = ((i * 37 + seed * 11) % 7) * 0.025 - 0.07;
    const baseCol = new THREE.Color(color).multiplyScalar(1 + tone).getStyle();
    // 两皮错缝基座（底脚埋进坡里 0.18m 防悬空）
    pushLocalBox(out, px, gy, pz, yaw, 0, height * 0.22 - 0.09, 0, thickness, height * 0.44 + 0.18, step - 0.018, baseCol);
    pushLocalBox(out, px, gy, pz, yaw, ((i % 2) - 0.5) * 0.02, height * 0.58, 0, thickness * 0.94, height * 0.3, step - 0.02, baseCol);
    // 压顶石略出檐
    pushLocalBox(out, px, gy, pz, yaw, 0, height - 0.055, 0, thickness + 0.07, 0.13, step - 0.012, capColor);
  }
  if (!skipCollision) {
    boxes.push({ x: cx, z: cz, yaw, hw: thickness * 0.5 + 0.03, hd: len * 0.5, h: height, tag: 'parapet' });
  }
}

/** 木栈桥两侧护栏碰撞 OBB（与 buildPlankBridgeParts 内栏杆世界坐标同一公式，placements 与几何共用）。 */
export function plankBridgeRailBoxes(span, railH = 0.92) {
  const [ax, az] = span.ends[0], [bx, bz] = span.ends[1];
  const len = span.length;
  const ux = (bx - ax) / len, uz = (bz - az) / len;
  const yaw = yawAlong(ux, uz);
  const cx = (ax + bx) * 0.5, cz = (az + bz) * 0.5;
  const out = [];
  for (const side of [-1, 1]) {
    const rc = localPt(cx, 0, cz, yaw, side * (span.width * 0.5 + 0.02), 0, 0);
    out.push({ x: rc[0], z: rc[2], yaw, hw: 0.08, hd: len * 0.5, h: railH + 0.2, tag: 'bridgeRail' });
  }
  return out;
}

/**
 * 精细木板栈桥 / 沟桥（板顶严格贴 surfaceY(x,z)，两根纵梁 + 桥桩到 groundY + 悬链下垂绳索扶手）。
 * 返回碰撞 boxes（两侧扶手护栏 OBB 与 visual 栏杆同位置；桥面中心 100% 无碰撞）。
 */
export function buildPlankBridgeParts(out, boxes, span, surfaceY, groundY, {
  withCollisionRails = true,
  railH = 0.92,
  woodColor = '#765c43',
  woodAlt = '#67503b',
  postColor = '#544130',
  ropeColor = '#5b4a38',
} = {}) {
  const [ax, az] = span.ends[0], [bx, bz] = span.ends[1];
  const len = span.length;
  const ux = (bx - ax) / len, uz = (bz - az) / len;
  // 横向单位向量（与 localPt 的 localX 对齐：localX=(c, -s)）
  const yaw = yawAlong(ux, uz); // local +Z 沿桥前进方向（yawAlong 的 localZ = (sin yaw, cos yaw)）
  // 用局部 Z 沿桥轴：lx 横向偏移，lz 沿桥长度
  const cx = (ax + bx) * 0.5, cz = (az + bz) * 0.5;
  const nPlanks = Math.max(4, Math.round(len / 0.34));
  for (let i = 0; i < nPlanks; i++) {
    const lz = -len / 2 + (i + 0.5) * (len / nPlanks);
    const p = localPt(cx, 0, cz, yaw, 0, 0, lz);
    const topY = surfaceY(p[0], p[2]) - 0.012; // 板顶略低于脚底 1.2cm，绝不悬空不陷脚
    const th = 0.075;
    const jitter = ((i * 53) % 7 - 3) * 0.004;
    pushLocalBox(out, p[0], topY, p[2], yaw, jitter, -th * 0.5, 0, span.width - 0.06, th, (len / nPlanks) * 0.88, i % 3 ? woodColor : woodAlt);
  }
  // 纵梁与桥桩
  for (const side of [-1, 1]) {
    const lx = side * (span.width * 0.5 - 0.22);
    const segs = Math.max(4, Math.ceil(len / 2.2));
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const a = localPt(cx, 0, cz, yaw, lx, 0, -len / 2 + t0 * len);
      const b = localPt(cx, 0, cz, yaw, lx, 0, -len / 2 + t1 * len);
      beamBetween(out, [a[0], surfaceY(a[0], a[2]) - 0.14, a[2]], [b[0], surfaceY(b[0], b[2]) - 0.14, b[2]], 0.16, 0.18, postColor);
    }
    // 立柱与下垂扶绳（每 ~1.8m 一柱）
    const nPosts = Math.max(3, Math.round(len / 1.8));
    for (let i = 0; i <= nPosts; i++) {
      const t = i / nPosts;
      const p = localPt(cx, 0, cz, yaw, side * (span.width * 0.5 + 0.02), 0, -len / 2 + t * len);
      const py = surfaceY(p[0], p[2]);
      const footY = groundY(p[0], p[2]) - 0.25;
      const botY = Math.min(py - 0.55, footY);
      boxPart(out, 0.13, py + railH + 0.08 - botY, 0.13, postColor, p[0], (py + railH + 0.08 + botY) * 0.5, p[2], [0, yaw, 0]);
      // 斜撑到纵梁
      const inner = localPt(cx, 0, cz, yaw, side * (span.width * 0.5 - 0.28), 0, -len / 2 + t * len);
      beamBetween(out, [p[0], py - 0.5, p[2]], [inner[0], surfaceY(inner[0], inner[2]) - 0.14, inner[2]], 0.07, 0.07, postColor);
      // 柱顶与下一柱之间下垂扶绳（分 3 段悬链）
      if (i < nPosts) {
        const pNext = localPt(cx, 0, cz, yaw, side * (span.width * 0.5 + 0.02), 0, -len / 2 + ((i + 1) / nPosts) * len);
        const pyNext = surfaceY(pNext[0], pNext[2]);
        for (let k = 0; k < 3; k++) {
          const tA = k / 3, tB = (k + 1) / 3;
          const sagA = Math.sin(Math.PI * tA) * 0.12, sagB = Math.sin(Math.PI * tB) * 0.12;
          beamBetween(
            out,
            [p[0] + (pNext[0] - p[0]) * tA, (py + railH) * (1 - tA) + (pyNext + railH) * tA - sagA, p[2] + (pNext[2] - p[2]) * tA],
            [p[0] + (pNext[0] - p[0]) * tB, (py + railH) * (1 - tB) + (pyNext + railH) * tB - sagB, p[2] + (pNext[2] - p[2]) * tB],
            0.042, 0.042, ropeColor,
          );
          // 中间低一道扶绳
          beamBetween(
            out,
            [p[0] + (pNext[0] - p[0]) * tA, (py + railH * 0.52) * (1 - tA) + (pyNext + railH * 0.52) * tA - sagA * 0.8, p[2] + (pNext[2] - p[2]) * tA],
            [p[0] + (pNext[0] - p[0]) * tB, (py + railH * 0.52) * (1 - tB) + (pyNext + railH * 0.52) * tB - sagB * 0.8, p[2] + (pNext[2] - p[2]) * tB],
            0.03, 0.03, ropeColor,
          );
        }
      }
    }
  }
  if (withCollisionRails) {
    for (const rb of plankBridgeRailBoxes(span, railH)) boxes.push(rb);
  }
}

/** 梯形不规则断面石柱/斜插残柱（带台阶石础与风化色差），返回几何放进 out。 */
export function buildWeatheredPier(out, { x, y, z, yaw = 0, w = 1.1, h = 3.0, d = 1.0, leanX = 0, leanZ = 0, color = '#787f84', capColor = '#959ca1', seed = 1 }) {
  const shape = new THREE.Shape();
  shape.moveTo(-w * 0.5, 0);
  shape.lineTo(w * 0.5, 0);
  shape.lineTo(w * 0.45, h * 0.52);
  shape.lineTo(w * 0.38 + ((seed % 3) - 1) * 0.06, h);
  shape.lineTo(-w * 0.33, h - 0.14);
  shape.lineTo(-w * 0.48, h * 0.45);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 1, curveSegments: 2 });
  g.translate(0, 0, -d / 2);
  // 先绕底部做倾斜（前倾/侧倾），再旋转 yaw 平移到目标位置
  if (leanX) g.rotateX(leanX);
  if (leanZ) g.rotateZ(leanZ);
  g.rotateY(yaw);
  g.translate(x, y - 0.12, z);
  out.push(paintGeometry(g, (px, py, pz, nx, ny) => (ny > 0.6 ? capColor : color)));
  // 双层石础紧贴柱脚
  pushLocalBox(out, x, y - 0.1, z, yaw, 0, 0.1, 0, w * 1.36, 0.24, d * 1.36, capColor);
  pushLocalBox(out, x, y, z, yaw, 0, 0.26, 0, w * 1.2, 0.12, d * 1.2, color);
  return { hw: w * 0.56, hd: d * 0.62 };
}

/**
 * 「半塌石关口 / 断石夹道」门景：左右风化断石墩 + 一侧斜搭断梁（一端压在墩顶、一端落在旁侧落石墩上，不悬空）+ 两侧基座乱石。
 * 返回碰撞 boxes（只包左右墩体与落石，门洞中间与 MapGate 石碑之间完全畅通）。
 */
export function buildRuinedPassGate(out, texts, {
  x, z, yaw = 0, yAt, gapHalf = 3.5, gateGapOffsetZ = 0, seed = 1, color = '#6f777c', capColor = '#9aa1a6', style = 'ruin',
} = {}) {
  const boxes = [];
  const origin = { x, y: yAt(x, z), z };
  const pierH = style === 'poised' ? 3.6 : 2.85;
  for (const side of [-1, 1]) {
    const p = localPt(origin.x, origin.y, origin.z, yaw, side * gapHalf, 0, gateGapOffsetZ);
    const py = yAt(p[0], p[2]);
    const dims = buildWeatheredPier(out, {
      x: p[0], y: py, z: p[2], yaw: yaw + side * 0.06, w: 1.15, h: pierH + (side > 0 ? 0.35 : 0), d: 1.05,
      leanZ: side * 0.05, color, capColor, seed: seed + (side > 0 ? 5 : 2),
    });
    boxes.push({ x: p[0], z: p[2], yaw, hw: dims.hw, hd: dims.hd, h: pierH + 0.6, tag: 'gatePier' });
    // 墩脚乱石（往门外侧散，不占通道）
    const rp = localPt(origin.x, origin.y, origin.z, yaw, side * (gapHalf + 0.85), 0, gateGapOffsetZ + 0.4);
    buildCutRockCluster(out, {
      x: rp[0], y: yAt(rp[0], rp[2]), z: rp[2], scale: 1, footprintR: 0.95, seed: seed + side * 13, count: 3,
      baseColor: color, freshColor: capColor, mossAmount: 0.18,
    });
    boxes.push({ x: rp[0], z: rp[2], yaw: 0, hw: 0.85, hd: 0.85, h: 0.9, tag: 'rubble' });
  }
  if (style === 'ruin') {
    // 半塌横梁：左端搁在左墩顶偏内侧，另一端斜落在门外左侧落石墩上（避开中间通道）
    const leftTop = localPt(origin.x, origin.y, origin.z, yaw, -gapHalf * 0.92, pierH + 0.18, gateGapOffsetZ + 0.25);
    const lpy = yAt(leftTop[0], leftTop[2]);
    const rightFoot = localPt(origin.x, origin.y, origin.z, yaw, -(gapHalf + 2.15), 0, gateGapOffsetZ + 1.35);
    const rpy = yAt(rightFoot[0], rightFoot[2]);
    // 落石垫墩（承托梁尾）
    pushLocalBox(out, rightFoot[0], rpy, rightFoot[2], yaw, 0, 0.45, 0, 1.3, 1.0, 1.3, color);
    boxes.push({ x: rightFoot[0], z: rightFoot[2], yaw, hw: 0.65, hd: 0.65, h: 1.1, tag: 'gateRubbleBlock' });
    const topY = Math.max(lpy, origin.y + pierH) + 0.18;
    beamBetween(out, [leftTop[0], topY, leftTop[2]], [rightFoot[0], rpy + 0.96, rightFoot[2]], 0.56, 0.48, capColor);
  } else {
    // 风削斜石夹道：两墩顶各压一块斜向挑檐小盖石（压在墩身上不悬空，不进通道）
    for (const side of [-1, 1]) {
      const c = localPt(origin.x, origin.y, origin.z, yaw, side * (gapHalf + 0.12), pierH + 0.24, gateGapOffsetZ);
      boxPart(out, 1.45, 0.26, 1.28, capColor, c[0], c[1], c[2], [0, yaw, side * 0.12]);
    }
  }
  void texts;
  return boxes;
}

/**
 * 崖边石刻巨岩（岩体 + 平整刻石面 + 竖排刻字纹理项）。碰撞盒由 placements 收走。
 * carvePos 为岩体中心，文字面朝向 local +Z（yaw 决定朝向）。
 */
export function carvedRockBox({ x, z, yaw = 0, width = 3.0, depth = 1.1, height = 2.5 }) {
  return { x, z, yaw, hw: width * 0.53, hd: depth * 0.52, h: height, tag: 'carveRock' };
}

export function buildCarvedRockFace(out, texts, {
  x, y, z, yaw = 0, width = 3.0, height = 2.5, depth = 1.1, lines = ['向山开口者', '先问己心'], subLine = null,
  stone = '#6f767c', fresh = '#9ba2a7', seed = 1,
} = {}) {
  const partsLocal = [];
  // 主岩体：上窄下宽的风化厚石板轮廓，正面精确平整在 local z = +depth*0.5（刻字永不被乱石凸角遮挡）
  const sh = new THREE.Shape();
  const hw = width * 0.5;
  sh.moveTo(-hw * 1.04, 0);
  sh.lineTo(hw * 1.05, 0);
  sh.lineTo(hw * 0.98, height * 0.58);
  sh.lineTo(hw * 0.8, height * 0.98);
  sh.lineTo(-hw * 0.12, height * 1.03);
  sh.lineTo(-hw * 0.88, height * 0.9);
  sh.lineTo(-hw * 1.05, height * 0.48);
  sh.closePath();
  const body = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 2 });
  body.translate(0, -0.12, -depth * 0.5); // 底脚埋 0.12m，正面在 +depth/2
  partsLocal.push(paintGeometry(body, (px, py, pz, nx, ny, nz) => (nz > 0.8 || ny > 0.7 ? fresh : stone)));
  // 左右侧与背后点缀切岩增加山野自然感（严格收在 local z < depth*0.5 - 0.2 内，不挡刻字）
  const rnd = mulberry32(seed * 97 + 13);
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1;
    const g = makeCutRockGeometry({
      seed: seed * 13 + i, sx: 0.44 + rnd() * 0.2, sy: 0.65 + rnd() * 0.3, sz: 0.38 + rnd() * 0.18, cuts: 9,
      baseColor: stone, freshColor: fresh, mossColor: '#5b6852', mossAmount: 0.22,
    });
    const lx = side * (hw * 0.86 + 0.12), lz = -depth * 0.22 - rnd() * 0.12;
    g.translate(lx, 0.42 + rnd() * 0.5, lz);
    partsLocal.push(g);
  }
  const merged = mergeParts(partsLocal);
  merged.rotateY(yaw);
  merged.translate(x, y, z);
  out.push(merged);

  if (lines?.length) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    texts.push({
      text: lines.join('\n') + (subLine ? `\n${subLine}` : ''),
      x: x + s * (depth * 0.5 + 0.045), y: y + height * 0.5 - 0.1, z: z + c * (depth * 0.5 + 0.045), yaw,
      w: width * 0.72, h: height * 0.64,
      bg: stone, fg: '#202326', edge: '#4b5156', vertical: true, fontSize: 52,
    });
  }
  return { boxes: [carvedRockBox({ x, z, yaw, width, depth, height })] };
}

/** 断碑岭垭口石壁凹槽（四块框石围出真实 3D 凹龛 + 内凹背板，不是贴图假凹）。 */
export function buildGrooveWall(out, {
  x, y, z, yaw = 0, w = 1.9, h = 2.3, d = 0.9, slotW = 0.95, slotH = 1.25,
  stone = '#4e5154', fresh = '#6d7276',
} = {}) {
  // 墙体整体沿 local +Z 朝前；凹槽口开在 +Z 面
  const sideW = (w - slotW) * 0.5;
  const slotBottom = 0.58;
  pushLocalBox(out, x, y, z, yaw, -(slotW * 0.5 + sideW * 0.5), h * 0.5 - 0.05, 0, sideW, h, d, stone);
  pushLocalBox(out, x, y, z, yaw, slotW * 0.5 + sideW * 0.5, h * 0.5 - 0.05, 0, sideW, h, d, stone);
  pushLocalBox(out, x, y, z, yaw, 0, slotBottom + slotH + (h - slotBottom - slotH) * 0.5, 0, slotW + 0.04, h - slotBottom - slotH, d, stone);
  pushLocalBox(out, x, y, z, yaw, 0, slotBottom * 0.5 - 0.05, 0, slotW + 0.04, slotBottom + 0.1, d, stone);
  // 内凹背板（后缩 0.36m 形成真实凹槽深度）与顶盖石
  pushLocalBox(out, x, y, z, yaw, 0, slotBottom + slotH * 0.5, d * 0.5 - 0.24, slotW, slotH, 0.18, '#2d3033');
  pushLocalBox(out, x, y, z, yaw, 0, h + 0.05, 0, w + 0.2, 0.16, d + 0.12, fresh);
  return { x, z, yaw, hw: w * 0.5, hd: d * 0.5, h: h + 0.2, tag: 'grooveWall' };
}

/** 风口风铃木架（纯视觉几何 + 木杆圆碰撞由调用方加）。local +Z 为风来向/吹拂展示面。 */
export function buildWindChimeFrame(out, x, y, z, yaw = 0, scale = 1) {
  const s = scale;
  pushLocalBox(out, x, y, z, yaw, 0, 1.15 * s - 0.05, 0, 0.11 * s, 2.4 * s, 0.11 * s, '#5b4634');
  pushLocalBox(out, x, y, z, yaw, 0, 2.3 * s, 0, 1.15 * s, 0.09 * s, 0.09 * s, '#6d5640');
  pushLocalBox(out, x, y, z, yaw, 0, 2.45 * s, 0, 1.3 * s, 0.12 * s, 0.32 * s, '#4e3c2d');
  // 3 串铜管风铃（细圆柱）
  for (const lx of [-0.4, 0, 0.4]) {
    const p = localPt(x, y, z, yaw, lx * s, 0, 0);
    cylPart(out, 0.022 * s, 0.024 * s, 0.42 * s, 6, '#9b7c46', p[0], y + 1.96 * s, p[2]);
    cylPart(out, 0.018 * s, 0.02 * s, 0.32 * s, 6, '#8c6d3c', p[0], y + 1.8 * s, p[2] + 0.08 * s);
  }
  return { x, z, r: 0.2 * s, h: 2.5 * s, tag: 'chimePost' };
}

export function mergeCraftParts(parts) {
  return mergeParts(parts);
}

/** 圆形/椭圆石台错缝厚板铺装（顶面精确贴 yAt(x,z)+lift，底脚埋入 0.12m 不悬空）。 */
export function buildRoundPaving(out, { cx, cz, r, rx, rz, yAt, lift = 0.018, step = 0.86, palette = ['#7e858a', '#757d83', '#868d92', '#798187'], exclude = null, seed = 1 }) {
  const R_x = rx || r, R_z = rz || r;
  let sN = seed >>> 0;
  const rnd = () => { sN = (sN * 1664525 + 1013904223) >>> 0; return sN / 4294967296; };
  for (let z = cz - R_z; z <= cz + R_z; z += step) {
    for (let x = cx - R_x; x <= cx + R_x; x += step) {
      const jx = x + (Math.round((z - cz) / step) % 2) * step * 0.45 + (rnd() - 0.5) * 0.04;
      const jz = z + (rnd() - 0.5) * 0.04;
      const ex = (jx - cx) / (R_x * 0.94), ez = (jz - cz) / (R_z * 0.94);
      if (ex * ex + ez * ez > 1) continue;
      if (exclude && exclude(jx, jz)) continue;
      const col = palette[Math.floor(rnd() * palette.length) % palette.length];
      boxPart(out, step - 0.055, 0.13, step - 0.055, col, jx, yAt(jx, jz) + lift - 0.065, jz);
    }
  }
}
