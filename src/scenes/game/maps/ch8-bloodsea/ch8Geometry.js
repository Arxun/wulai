import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeLoftGeometry } from '../../../../lib/geometry/loft';
import { makeBlobGeometry } from '../../../../lib/geometry/organic';
import { mulberry32 } from '../../../../lib/math/random';
import { RETREAT_STAIR } from './layout';
import { terrainHeight } from './heightfield';
import { segmentProject } from './layout';

/**
 * 第八章纯几何生成。全部带顶点色，输出非索引合并网格，方便合批成极少数 draw call。
 */

function prep(geom, colorOverride = null) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (g !== geom) geom.dispose();
  const pos = g.getAttribute('position');
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'color') g.deleteAttribute(key);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (colorOverride) {
    const c = new THREE.Color(colorOverride);
    const arr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  } else if (!g.attributes.color) {
    const arr = new Float32Array(pos.count * 3).fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  return g;
}

export function mergeColored(parts) {
  if (!parts.length) return new THREE.BufferGeometry();
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

function placedBox(w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  return prep(g, color);
}

function placedCyl(rt, rb, h, seg, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  return prep(g, color);
}

/**
 * 晚宁旧剑：原点 = 右手握柄处，剑尖沿 -Y 向下（默认垂水），剑柄沿 +Y。
 * 使用时对挂点绕 X 轴转 `-swordPitch`（swordPitch 0 = 竖直下垂，1.57 = 水平前刺）。
 */
export function makeWanningSwordGeometry() {
  const parts = [];
  // 缠布剑柄（磨损深褐布）
  parts.push(prep(makeLoftGeometry({
    keys: [
      { p: [0, -0.01, 0], a: 0.015, b: 0.013 },
      { p: [0, 0.08, 0], a: 0.016, b: 0.014 },
      { p: [0, 0.17, 0], a: 0.014, b: 0.012 },
    ],
    samples: 5, segments: 8, capColor: '#2b2729', faceTint: 0.06, jitter: 0.06, seed: 801,
    color: (t, th) => (Math.sin(t * 28 + th * 2) > 0 ? '#332c2e' : '#272326'),
  })));
  // 剑首小铁环
  parts.push(placedCyl(0.02, 0.022, 0.028, 8, '#50525b', 0, 0.186, 0));
  // 素铁小剑格（横宽）
  parts.push(placedBox(0.17, 0.028, 0.034, '#4d5059', 0, -0.018, 0));
  parts.push(placedBox(0.1, 0.014, 0.038, '#5e626d', 0, -0.004, 0));
  // 窄直剑身：菱形起脊，冷铁色带下段暗红水锈
  parts.push(prep(makeLoftGeometry({
    keys: [
      { p: [0, -0.03, 0], a: 0.026, b: 0.0062 },
      { p: [0, -0.5, 0], a: 0.024, b: 0.0055 },
      { p: [0, -0.92, 0], a: 0.019, b: 0.0042 },
      { p: [0, -1.05, 0], a: 0.0015, b: 0.001 },
    ],
    samples: 10, segments: 8, capColor: '#555b66', faceTint: 0.05, jitter: 0.008, seed: 802,
    profile: (_t, th) => 0.38 + 0.62 * Math.abs(Math.sin(th)),
    color: (t, th) => {
      const rust = t > 0.45 && Math.sin(t * 23 + Math.sin(th * 3) * 2) > 0.35;
      if (rust) return '#57212b';
      return Math.abs(Math.sin(th)) > 0.8 ? '#7a8392' : '#5f6775';
    },
  })));
  return mergeColored(parts);
}

/** 血棘魔剑拾取体（不发光版）：剑尖在原点 (0,0,0)，剑身沿 +Y 向上，方便斜插进石缝。 */
export function makeBloodSwordRelicGeometry() {
  const parts = [];
  // 剑身（沿 +Y，起血棘棱但材质哑光暗铁锈红，不用自发光材质）
  parts.push(prep(makeLoftGeometry({
    keys: [
      { p: [0, 0, 0], a: 0.003, b: 0.0015 },
      { p: [0, 0.24, 0], a: 0.038, b: 0.01 },
      { p: [0, 0.62, 0], a: 0.044, b: 0.009 },
      { p: [0, 0.92, 0], a: 0.03, b: 0.007 },
    ],
    samples: 12, segments: 10, capColor: '#2b0e14', faceTint: 0.08, jitter: 0.02, seed: 811,
    profile: (t, th) => {
      const edge = Math.pow(Math.abs(Math.cos(th)), 3);
      const teeth = Math.sin(t * Math.PI * 16 + Math.sign(Math.cos(th)) * 0.7);
      return 1 + edge * Math.max(0, teeth) * 0.26;
    },
    color: (t, th) => {
      const edge = Math.pow(Math.abs(Math.cos(th)), 2);
      return edge > 0.55 ? '#8c1f2f' : '#4c121d';
    },
  })));
  // 剑脊暗纹（细棱，暗红非自发光）
  parts.push(prep(makeLoftGeometry({
    keys: [
      { p: [0, 0.06, 0.007], a: 0.003, b: 0.002 },
      { p: [0.003, 0.45, 0.007], a: 0.003, b: 0.002 },
      { p: [0, 0.86, 0.005], a: 0.002, b: 0.0015 },
    ],
    samples: 6, segments: 6, color: '#6e1a28', faceTint: 0.02, seed: 812,
  })));
  // 护手与烂布柄
  parts.push(placedBox(0.2, 0.036, 0.042, '#4b1d25', 0, 0.935, 0, 0, 0, -0.06));
  parts.push(prep(makeLoftGeometry({
    keys: [
      { p: [0, 0.95, 0], a: 0.019, b: 0.016 },
      { p: [0.004, 1.1, 0], a: 0.018, b: 0.015 },
      { p: [0, 1.22, 0], a: 0.016, b: 0.014 },
    ],
    samples: 6, segments: 8, color: (t, th) => (Math.sin(t * 30 + th) > 0.1 ? '#5c1622' : '#3a1018'), jitter: 0.07, faceTint: 0.06, seed: 813,
  })));
  parts.push(prep(makeBlobGeometry({ radius: 0.026, detail: 1, scale: [1, 0.85, 1], color: '#5a1824', seed: 814 })).translate(0, 1.24, 0));
  return mergeColored(parts);
}

/** 旧护心镜（血海玄纹护心）：微弧圆铁护心 + 暗红水纹同心凸环 + 残旧皮系带，不发光。原点中心、平躺朝上。 */
export function makeBloodVestRelicGeometry() {
  const parts = [];
  // 圆牌主体（微拱：两层叠盘）
  parts.push(placedCyl(0.145, 0.152, 0.016, 26, '#3f434d', 0, 0, 0));
  parts.push(placedCyl(0.112, 0.138, 0.014, 26, '#4c515d', 0, 0.013, 0));
  // 暗红玄纹同心细环（极扁圆柱环模拟水纹圈）
  for (const [r, y] of [[0.118, 0.016], [0.082, 0.021], [0.045, 0.023]]) {
    const ring = new THREE.TorusGeometry(r, 0.0045, 5, 32);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, y, 0);
    parts.push(prep(ring, '#6e1c27'));
  }
  // 中心凸起玄钮与 8 颗铆点
  parts.push(placedCyl(0.02, 0.026, 0.012, 10, '#5a606d', 0, 0.026, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(placedCyl(0.007, 0.008, 0.008, 6, '#2f323a', Math.cos(a) * 0.134, 0.01, Math.sin(a) * 0.134));
  }
  // 两侧残旧皮革系带
  parts.push(placedBox(0.028, 0.006, 0.14, '#2c211d', -0.13, -0.002, 0.16, 0.08, 0.2, 0.05));
  parts.push(placedBox(0.026, 0.006, 0.12, '#332722', 0.13, -0.002, -0.15, -0.06, -0.3, 0));
  return mergeColored(parts);
}

/**
 * 视觉石阶踏条：水平踏步顶面、下方插入坡体（碰撞走 terrainHeight 平滑坡，视觉是真实一阶阶湿石阶）。
 * 覆盖主下行石阶、西侧残门阶、旧门阶退路三段折线。合成单个 geometry，一次 draw call。
 */
export function buildStairTreadsGeometry() {
  const runs = [
    { pts: [[0, 27.2, 4.6], [1.2, 21.0, 2.75], [-0.4, 16.4, 1.2], [0, 13.0, 0.52]], half: 1.72, seed: 91 },
    { pts: [[-6.2, 29.6, 4.6], [-9.0, 23.4, 3.05], [-7.2, 17.4, 1.45], [-4.2, 13.0, 0.52]], half: 1.38, seed: 92 },
    { pts: RETREAT_STAIR.map((p) => [p[0], p[1], p[2]]), half: 1.48, seed: 93 },
  ];
  const parts = [];
  for (const run of runs) {
    const rnd = mulberry32(run.seed);
    for (let s = 0; s < run.pts.length - 1; s++) {
      const [ax, az, ay] = run.pts[s];
      const [bx, bz, by] = run.pts[s + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const yaw = Math.atan2(bx - ax, bz - az);
      const stepLen = 0.42;
      const n = Math.max(2, Math.floor(len / stepLen));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        const topY = ay + (by - ay) * t;
        const w = run.half * 2 * (0.96 + rnd() * 0.05);
        const jitterX = (rnd() - 0.5) * 0.05;
        const shade = 0.82 + rnd() * 0.3;
        const baseCol = new THREE.Color('#3c3d45').multiplyScalar(shade);
        // 顶面水平踏步（厚 0.22m 往下插入坡里），底面最低不低于地形下方
        const ground = terrainHeight(x, z);
        const h = Math.max(0.2, topY - ground + 0.22);
        const cy = topY - h / 2 - 0.004;
        parts.push(placedBox(w, h, stepLen * 0.98, `#${baseCol.getHexString()}`, x + Math.cos(yaw) * jitterX, cy, z - Math.sin(yaw) * jitterX, 0, yaw + (rnd() - 0.5) * 0.025, 0));
        // 踏步外沿水锈暗红薄边（偶发）
        if (rnd() < 0.42) {
          parts.push(placedBox(w * 0.85, 0.012, 0.04, '#4a1c24', x + Math.sin(yaw) * (stepLen * 0.42), topY - 0.006, z + Math.cos(yaw) * (stepLen * 0.42), 0, yaw, 0));
        }
      }
    }
  }
  return mergeColored(parts);
}

/** 门隙裂口深坑外沿崩裂石唇（楔形石块贴紧围一圈，内径与 RIFT_HOLE 碰撞圆严格匹配）。 */
export function buildRiftRimGeometry(cx, cz, rInner) {
  const parts = [];
  const rnd = mulberry32(880);
  const count = 18;
  const yBase = terrainHeight(cx, cz - rInner - 0.6);
  for (let i = 0; i < count; i++) {
    const a0 = (i / count) * Math.PI * 2;
    const a1 = ((i + 1) / count) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const rMid = rInner + 0.42;
    const chord = 2 * rMid * Math.sin((a1 - a0) * 0.5) * 1.06;
    const h = 0.22 + rnd() * 0.18;
    const col = new THREE.Color('#34333a').multiplyScalar(0.85 + rnd() * 0.25);
    parts.push(placedBox(chord, h, 0.86, `#${col.getHexString()}`, cx + Math.cos(am) * rMid, yBase + h * 0.25, cz + Math.sin(am) * rMid, 0.06 * Math.sin(am), -am + Math.PI / 2, 0.06 * Math.cos(am)));
  }
  // 坠落台周边几堆散落碎石（均在台缘外，不占通道）
  return mergeColored(parts);
}

/** 青芜按着的那块湿裂立石（与碰撞圆 QINGWU_ROCK 严格同尺寸），底部带碎石贴紧地面。 */
export function buildQingwuRockGeometry(x, z, r, height) {
  const parts = [];
  const y0 = terrainHeight(x, z);
  parts.push(prep(makeBlobGeometry({
    radius: r, detail: 1, scale: [1.05, height / (2 * r), 0.95], jitter: 0.14, seed: 901, color: '#3b3c45', faceTint: 0.08,
  }), null).scale(1, 1, 1).translate(x, y0 + height * 0.46, z));
  // 立石暗红渗纹（贴表面一条细棱）
  parts.push(placedBox(0.05, height * 0.65, 0.05, '#5a1721', x + r * 0.82, y0 + height * 0.5, z + 0.08, 0.08, 0, 0.12));
  // 底部贴地碎石
  const rnd = mulberry32(902);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const d = r * 0.95;
    const px = x + Math.cos(a) * d;
    const pz = z + Math.sin(a) * d;
    parts.push(prep(makeBlobGeometry({ radius: 0.18, detail: 0, scale: [1.2, 0.65, 1], color: '#2d2e35', seed: 910 + i })).translate(px, terrainHeight(px, pz) + 0.05, pz));
  }
  return mergeColored(parts);
}

/**
 * 洞窟穹顶壳：四周向中心合拢的黑岩顶盖，中央偏北留出一条狭长冷光缝（不开天空盒）。
 * 顶点色近黑湿岩色，内面硬法线。同时返回冷光缝位置与朝向信息供冷光板摆放。
 */
export function buildCavernCeilingGeometry() {
  const parts = [];
  // 极坐标环带网格：内圈是一条绕 (0, -4) 的长椭圆缝（X 半宽 2.6，Z 半长 13），外圈半径 82m
  const radialSegs = 72;
  const rings = 8;
  const pos = [];
  const col = [];
  const indices = [];
  const cIn = new THREE.Color('#181419');
  const cOut = new THREE.Color('#22171b');
  const tmp = new THREE.Color();
  const rnd = mulberry32(950);
  // 预生成稳定角向噪声
  const noiseRing = Array.from({ length: radialSegs }, (_, i) => Math.sin(i * 1.7) * 0.5 + Math.cos(i * 2.9) * 0.3 + (rnd() - 0.5) * 0.35);
  for (let r = 0; r <= rings; r++) {
    const tr = r / rings;
    for (let i = 0; i <= radialSegs; i++) {
      const ii = i % radialSegs;
      const a = (ii / radialSegs) * Math.PI * 2;
      // 内边界椭圆（缝长轴沿 Z，略斜 0.18 rad）
      const inRx = 2.4 + noiseRing[ii % radialSegs] * 0.5;
      const inRz = 12.5 + noiseRing[ii % radialSegs] * 1.6;
      let ix = Math.cos(a) * inRx;
      let iz = Math.sin(a) * inRz;
      // 外边界圆
      const outR = 122;
      const ox = Math.cos(a) * outR;
      const oz = Math.sin(a) * outR;
      const lx = ix + (ox - ix) * tr;
      const lz = iz + (oz - iz) * tr;
      // 略斜旋转让缝不那么机械
      const cs = Math.cos(0.16);
      const sn = Math.sin(0.16);
      const x = lx * cs - lz * sn;
      const z = lx * sn + lz * cs - 4;
      // 穹顶内面：内圈高 25.5m，外圈略降到 23m（与围谷崖壁顶端相接）
      const arch = Math.sin(tr * Math.PI) * 4.2;
      const y = 32.5 - tr * 2.6 + arch + noiseRing[(ii + r * 5) % radialSegs] * (0.6 + tr * 2.2);
      pos.push(x, y, z);
      tmp.copy(cIn).lerp(cOut, tr).multiplyScalar(0.85 + (noiseRing[ii] + 1) * 0.12);
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = r * (radialSegs + 1) + i;
      const b = a + 1;
      const c = a + (radialSegs + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return prep(g);
}

/**
 * 支线入口 B「残碑骨道·支线」引路残碑灯柱与沿道断碑几何（与 buildMazeEntranceMarkers 纯数据 1:1）。
 * 全部位于非行走水缘（walkSdf ≥ 0.45），不挡路不需要额外碰撞；合成两份合批几何（石体 1 draw + 冷光石 1 draw）。
 */
export function buildMazeEntranceGeometries(markers) {
  const body = [];
  const glow = [];
  for (const l of markers.lanterns) {
    // 半浸潮里的宽石座 + 微斜高灯碑柱（顶约 y=3.5m，离红潮水面 3m 多高，一眼可见）
    body.push(placedBox(1.5, 0.9, 1.5, '#292a32', l.x, -0.35, l.z, 0, 0.3, l.tilt * 0.4));
    body.push(placedBox(0.82, 3.6, 0.62, '#35363f', l.x, 1.45, l.z, l.tilt, 0.4, l.tilt));
    // 顶部灯龛框（上下两层夹住自发光冷青石芯）
    const topX = l.x - Math.sin(l.tilt) * 1.6;
    body.push(placedBox(1.02, 0.2, 0.8, '#25262d', topX, 3.28, l.z, l.tilt, 0.4, l.tilt));
    body.push(placedBox(1.2, 0.18, 0.98, '#2d2e37', topX, 3.56, l.z, l.tilt, 0.4, l.tilt));
    glow.push(placedBox(0.44, 0.46, 0.42, '#9bf7e6', topX, 3.08, l.z, l.tilt, 0.4, l.tilt));
  }
  for (const m of markers.waymarks) {
    // 潮水里斜插的断碑路标（顶约 y=1.6m），顶面嵌一颗较暗的青碧残纹石指引方向
    body.push(placedBox(0.7, 2.1, 0.46, '#32333b', m.x, 0.55, m.z, m.tilt, m.yaw, m.tilt * 0.6));
    const topX = m.x - Math.sin(m.tilt * 0.6) * 1.02;
    glow.push(placedBox(0.32, 0.14, 0.24, '#4fb8a8', topX, 1.56, m.z, m.tilt, m.yaw, m.tilt * 0.6));
  }
  return { bodyGeo: mergeColored(body), glowGeo: mergeColored(glow) };
}
