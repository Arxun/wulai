import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { coloredGeo, mergeParts } from './ch7Geometry';
import { StaticGeo } from './Ch7Scenery';
import { mulberry32 } from '../../../../lib/math/random';

/**
 * 天都峰群峰飞瀑（纯视觉、无碰撞、不可到达）：
 * - 每条瀑布都背靠一整面从云海之下长起来的花岗岩崖壁，水从崖口石唇泻下，绝不悬空立白柱。
 * - 3 层青蓝半透明水帘用纵向流动水丝 shader（窄顶宽底、两侧羽化、底端化入雾中），全图合并成 1 个 draw call。
 * - 崖脚水雾用柔和公告板雾团缓慢翻涌，全图 1 个 draw call；山岩崖壁合并 1 个 draw call。
 */

/* ---------------- 四图山崖瀑布布点（全部在院墙/可走路径之外，纯观赏） ---------------- */

export function buildWaterfallSpecs(variant) {
  switch (variant) {
    case 'well':
      return [
        // 北墙后花岗岩双峰瀑布（替换原来孤立的大白水柱）：远看主瀑+侧瀑一宽一细从山岩口泻下
        { x: -13.5, z: -31.5, yTop: 34.2, drop: 22.0, width: 4.2, yaw: 0, cliffW: 11, cloudY: 6.2, seed: 11 },
        { x: -1.0, z: -33.5, yTop: 37.0, drop: 24.0, width: 2.6, yaw: -0.1, cliffW: 9, cloudY: 6.2, seed: 12 },
        // 西侧井壁石门外的高山岩瀑与东北角远瀑
        { x: -35.0, z: 8.5, yTop: 33.5, drop: 23.0, width: 3.4, yaw: Math.PI / 2, cliffW: 10, cloudY: 6.2, seed: 13 },
        { x: -37.0, z: -7.5, yTop: 30.0, drop: 20.0, width: 2.2, yaw: Math.PI / 2, cliffW: 8, cloudY: 6.2, seed: 14 },
        { x: 30.5, z: -12.5, yTop: 35.5, drop: 25.0, width: 3.8, yaw: -Math.PI / 2, cliffW: 14, cliffH: 37, cloudY: 6.2, seed: 15 },
      ];
    case 'cloudroad':
      return [
        // 长路西侧云海群峰瀑布（退到外围山上，不贴路肩）
        { x: -48, z: 62, yTop: 34, drop: 27, width: 3.4, yaw: Math.PI / 2, cliffW: 14, cloudY: 2.2, seed: 21 },
        { x: -56, z: 36, yTop: 41, drop: 34, width: 2.8, yaw: Math.PI / 2, cliffW: 12, cloudY: 2.2, seed: 22 },
        { x: -46, z: 12, yTop: 39, drop: 32, width: 3.6, yaw: Math.PI / 2 + 0.2, cliffW: 14, cloudY: 2.2, seed: 23 },
        // 东侧云海群峰瀑布
        { x: 50, z: 74, yTop: 36, drop: 29, width: 3.8, yaw: -Math.PI / 2, cliffW: 15, cloudY: 2.2, seed: 24 },
        { x: 54, z: 20, yTop: 43, drop: 35, width: 3.0, yaw: -Math.PI / 2, cliffW: 13, cloudY: 2.2, seed: 25 },
        { x: 48, z: -24, yTop: 47, drop: 39, width: 3.2, yaw: -Math.PI / 2 - 0.15, cliffW: 14, cloudY: 2.2, seed: 26 },
        // 天都观山门两侧护山远瀑（不挡中轴山门视线）
        { x: -68, z: -114, yTop: 48, drop: 40, width: 4.0, yaw: 0.3, cliffW: 18, cloudY: 2.2, seed: 27 },
        { x: 68, z: -114, yTop: 48, drop: 40, width: 4.0, yaw: -0.3, cliffW: 18, cloudY: 2.2, seed: 28 },
      ];
    case 'outer':
      return [
        { x: -76, z: 42, yTop: 36, drop: 27, width: 3.8, yaw: Math.PI / 2, cliffW: 14, cliffH: 38, cloudY: 7.0, seed: 31 },
        { x: -78, z: -8, yTop: 40, drop: 30, width: 4.4, yaw: Math.PI / 2, cliffW: 16, cliffH: 42, cloudY: 7.0, seed: 32 },
        { x: -76, z: -48, yTop: 38, drop: 28, width: 2.8, yaw: Math.PI / 2, cliffW: 12, cliffH: 40, cloudY: 7.0, seed: 33 },
        { x: 78, z: -26, yTop: 37, drop: 28, width: 3.6, yaw: -Math.PI / 2, cliffW: 14, cliffH: 39, cloudY: 7.0, seed: 34 },
        { x: -38, z: -90, yTop: 40, drop: 30, width: 3.6, yaw: 0, cliffW: 14, cliffH: 42, cloudY: 7.0, seed: 35 },
        { x: 40, z: 90, yTop: 36, drop: 27, width: 3.4, yaw: Math.PI, cliffW: 13, cliffH: 38, cloudY: 7.0, seed: 36 },
      ];
    case 'inner':
      return [
        { x: -56, z: 40, yTop: 36, drop: 27, width: 3.6, yaw: Math.PI / 2, cliffW: 14, cliffH: 38, cloudY: 7.0, seed: 41 },
        { x: -56, z: -26, yTop: 40, drop: 30, width: 3.8, yaw: Math.PI / 2, cliffW: 15, cliffH: 42, cloudY: 7.0, seed: 42 },
        { x: 56, z: 52, yTop: 37, drop: 28, width: 3.4, yaw: -Math.PI / 2, cliffW: 13, cliffH: 39, cloudY: 7.0, seed: 43 },
        { x: 57, z: -44, yTop: 41, drop: 31, width: 4.0, yaw: -Math.PI / 2, cliffW: 15, cliffH: 43, cloudY: 7.0, seed: 44 },
        { x: -24, z: -92, yTop: 40, drop: 30, width: 3.4, yaw: 0, cliffW: 13, cliffH: 42, cloudY: 7.0, seed: 45 },
      ];
    default:
      return [];
  }
}

/* ---------------- 山岩崖壁（层叠错缝花岗岩 + 湿水岩沟 + 两侧岩肋） ---------------- */

function buildCliffGeometry(specs) {
  const parts = [];
  // 自然冷灰花岗岩色（提亮后在院墙/雾里呈正常灰岩，不发黑）
  const granite = ['#82909a', '#8d9aa4', '#78858f', '#96a2ac'];
  const wetRock = '#65747f';
  const mossRock = '#6d7c74';

  // 位置哈希确定性扰动：同一空间点在不同三角形里偏移一致，网格绝不开裂
  const jitter = (x, y, z, seed) => {
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 19.19) * 43758.5453;
    return h - Math.floor(h);
  };

  // 用统一的矩阵辅助把「局部岩石(已平移到局部 lx,ly,lz)」旋转 yaw 后平移到世界
  const addRock = (s, lx, wy, lz, sx, sy, sz, color, yawJ, pitchJ, seed, maxLzWorldLocal = -0.5) => {
    const g0 = new THREE.IcosahedronGeometry(1, 1);
    const p = g0.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const k = 0.88 + jitter(vx, vy, vz, seed) * 0.26;
      p.setXYZ(i, vx * k * sx, vy * k * sy, vz * k * sz);
    }
    if (pitchJ) g0.rotateX(pitchJ);
    if (yawJ) g0.rotateY(yawJ);
    g0.translate(lx, wy, lz);
    // 限制水帘后方区域的前表面不越过 maxLzWorldLocal（相对水帘局部坐标）
    for (let i = 0; i < p.count; i++) {
      const zNow = p.getZ(i);
      if (zNow > maxLzWorldLocal) p.setZ(i, maxLzWorldLocal);
    }
    g0.computeVertexNormals();
    g0.rotateY(s.yaw);
    g0.translate(s.x, 0, s.z);
    const cg = coloredGeo(g0, color);
    cg.computeVertexNormals();
    parts.push(cg);
    g0.dispose();
  };

  for (const s of specs) {
    const rnd = mulberry32(s.seed * 31 + 7);
    const yBot = s.cloudY - 4.0; // 岩石底部深入云海以下，不悬空
    const topRim = s.yTop + 2.0;

    // 1) 主背崖：6~8 块叠合花岗岩巨石，铺满从云海底到崖顶上方，前表面压在 lz = -0.5 之后
    const segs = 7;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1);
      const wy = yBot + t * (topRim - yBot);
      const sy = (topRim - yBot) / (segs - 1) * 0.85 + 2.2;
      for (const side of [-1, 1]) {
        const sx = s.width * 0.75 * (0.95 + rnd() * 0.2);
        const lx = side * s.width * 0.58 + (rnd() - 0.5) * 0.4;
        const sz = 3.2 + rnd() * 1.2;
        const lz = -sz * 0.65 - 0.55;
        const col = i >= segs - 2 && Math.abs(lx) > s.width * 0.5 ? mossRock : (Math.abs(lx) < s.width * 0.5 ? wetRock : granite[(i + (side > 0 ? 1 : 0)) % granite.length]);
        addRock(s, lx, wy, lz, sx, sy * 0.6, sz, col, rnd() * 0.6, (rnd() - 0.5) * 0.2, s.seed * 100 + i * 7 + (side > 0 ? 3 : 1), -0.5);
      }
    }
    // 水缝正后方补一块贴水的湿暗岩心，让水帘背景连续不透光
    addRock(s, 0, (yBot + topRim) * 0.5, -2.6, s.width * 0.78, (topRim - yBot) * 0.58, 2.4, wetRock, 0, 0, s.seed * 91, -0.4);

    // 2) 两侧岩肩（略前伸但严格在 |lx| > 水宽一半 之外，夹出天然水道）
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const wy = yBot + (j + 0.5) * ((s.yTop - yBot) / 3) + 1.5;
        const sx = s.width * 0.48 + rnd() * 0.45;
        const lx = side * (s.width * 0.62 + sx * 0.75);
        const sy = (s.yTop - yBot) * 0.24 + 3.5;
        const sz = 3.4 + rnd() * 1.4;
        const lz = -0.8; // 前表面最多到 lz ≈ +0.5，但横向在 |lx| 外，碰不到水帘
        addRock(s, lx, wy, lz, sx, sy, sz, granite[(j + (side > 0 ? 2 : 0)) % granite.length], (rnd() - 0.5) * 0.7, side * -0.12, s.seed * 200 + j * 5 + (side > 0 ? 2 : 0), 99);
      }
      // 两侧岩肩后靠山峰（一直顶到崖口上方形成山头）
      addRock(s, side * s.width * 1.05, s.yTop - 1.5, -5.0, s.width * 0.85, 8.5, 5.0, granite[1], (rnd() - 0.5) * 0.5, 0, s.seed * 300 + (side > 0 ? 1 : 2), 99);
    }

    // 3) 崖口后方的山脊延续（水从山坳里流出）
    addRock(s, 0, s.yTop + 3.2, -8.0, s.width * 1.6, 5.0, 5.5, granite[2], 0.3, 0, s.seed * 401, -1.5);
    addRock(s, -s.width * 0.5, s.yTop + 5.2, -11.0, s.width * 1.3, 7.0, 6.0, granite[0], -0.2, 0, s.seed * 402, -4.0);
  }

  return mergeParts(parts);
}

/* ---------------- 多层流动水帘（单几何单材质单 draw call） ---------------- */

const WATER_VERT = /* glsl */ `
attribute float aAlpha;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
#include <common>
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vColor = color.rgb;
  vAlpha = aAlpha;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const WATER_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
#include <common>
#include <fog_pars_fragment>

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  float t = uTime;
  // v=1 在崖顶，v=0 在崖脚；uTime 正向累加使纹理特征向 v 减小方向（向下）流动
  float s1 = vnoise(vec2(vUv.x * 30.0, vUv.y * 2.2 + t * 2.4));
  float s2 = vnoise(vec2(vUv.x * 56.0 + 7.0, vUv.y * 3.1 + t * 3.7));
  float s3 = vnoise(vec2(vUv.x * 11.0 + 3.0, vUv.y * 1.1 + t * 1.5));
  float streak = s1 * 0.42 + s2 * 0.34 + s3 * 0.34;
  float foam = smoothstep(0.52, 0.88, streak);

  vec3 col = mix(vColor, vec3(0.94, 0.98, 1.0), foam * 0.85);
  // 崖口溅白与底部水雾过渡
  float lipFoam = smoothstep(0.93, 1.0, vUv.y) * 0.55;
  col = mix(col, vec3(0.95, 0.99, 1.0), lipFoam);

  float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
  float botFade = smoothstep(0.0, 0.18, vUv.y);
  float topFade = smoothstep(1.0, 0.985, vUv.y);
  float alpha = vAlpha * (0.38 + 0.62 * foam + lipFoam) * edge * botFade * topFade;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

function buildWaterCurtainGeometry(specs) {
  const positions = [];
  const uvs = [];
  const colors = [];
  const alphas = [];
  const c = new THREE.Color();

  const layerDefs = [
    { lz: 0.42, color: '#4f94aa', alpha: 0.5, widthK: 0.94 }, // 后层：青蓝水体底
    { lz: 0.72, color: '#84c3d4', alpha: 0.44, widthK: 1.0 }, // 中层：浅青白水纹
    { lz: 1.05, color: '#c9eef6', alpha: 0.36, widthK: 1.08 }, // 前层：白色飞溅水丝
  ];

  for (const s of specs) {
    const cosY = Math.cos(s.yaw);
    const sinY = Math.sin(s.yaw);
    for (const L of layerDefs) {
      c.set(L.color);
      const hSegs = 14;
      const wSegs = 6;
      // 生成规则网格顶点并转非索引三角形
      const grid = [];
      for (let iy = 0; iy <= hSegs; iy++) {
        const v = 1 - iy / hSegs; // 顶 1 底 0
        const row = [];
        const wHere = s.width * L.widthK * (0.8 + (1 - v) * 0.38);
        const bow = Math.sin((1 - v) * Math.PI) * 0.65 + (1 - v) * (1 - v) * 1.1; // 出崖口略前抛、下落顺直
        for (let ix = 0; ix <= wSegs; ix++) {
          const u = ix / wSegs;
          const lx = (u - 0.5) * wHere;
          const ly = s.yTop - (1 - v) * s.drop;
          const lz = L.lz + bow;
          const wx = s.x + cosY * lx + sinY * lz;
          const wz = s.z - sinY * lx + cosY * lz;
          row.push({ p: [wx, ly, wz], uv: [u, v] });
        }
        grid.push(row);
      }
      for (let iy = 0; iy < hSegs; iy++) {
        for (let ix = 0; ix < wSegs; ix++) {
          const a = grid[iy][ix];
          const b = grid[iy][ix + 1];
          const d = grid[iy + 1][ix];
          const e = grid[iy + 1][ix + 1];
          for (const vtx of [a, d, b, b, d, e]) {
            positions.push(vtx.p[0], vtx.p[1], vtx.p[2]);
            uvs.push(vtx.uv[0], vtx.uv[1]);
            colors.push(c.r, c.g, c.b);
            alphas.push(L.alpha);
          }
        }
      }
    }

    // 崖口溢水白边（一小条平铺亮水舌，把水帘顶部和石唇连起来）
    const lipW = s.width * 0.85;
    const lipZ0 = -1.2;
    const lipZ1 = 0.95;
    const ly = s.yTop + 0.08;
    c.set('#dcf4fa');
    const lp = [
      [-lipW / 2, lipZ0], [lipW / 2, lipZ0], [lipW / 2, lipZ1],
      [-lipW / 2, lipZ0], [lipW / 2, lipZ1], [-lipW / 2, lipZ1],
    ];
    const luv = [[0, 0.97], [1, 0.97], [1, 1], [0, 0.97], [1, 1], [0, 1]];
    for (let i = 0; i < 6; i++) {
      const lx = lp[i][0];
      const lz = lp[i][1];
      positions.push(s.x + cosY * lx + sinY * lz, ly, s.z - sinY * lx + cosY * lz);
      uvs.push(luv[i][0], luv[i][1]);
      colors.push(c.r, c.g, c.b);
      alphas.push(0.7);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geo.computeBoundingSphere();
  return geo;
}

/* ---------------- 崖脚飞溅水雾（柔和公告板，缓慢翻涌） ---------------- */

let MIST_TEX = null;
function mistTexture() {
  if (MIST_TEX) return MIST_TEX;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.72, 'rgba(255,255,255,0.14)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  MIST_TEX = new THREE.CanvasTexture(c);
  MIST_TEX.colorSpace = THREE.SRGBColorSpace;
  return MIST_TEX;
}

function PlungeMist({ specs }) {
  const ref = useRef();
  const tex = useMemo(() => mistTexture(), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    map: tex, color: '#e4f1f7', transparent: true, opacity: 0.24,
    blending: THREE.NormalBlending, depthWrite: false, fog: true, toneMapped: true,
  }), [tex]);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const puffs = useMemo(() => {
    const out = [];
    for (const s of specs) {
      const baseY = s.yTop - s.drop;
      for (let i = 0; i < 5; i++) {
        out.push({
          x: s.x + (i - 2) * s.width * 0.3 * Math.cos(s.yaw),
          z: s.z - (i - 2) * s.width * 0.3 * Math.sin(s.yaw) + Math.cos(s.yaw) * 1.5,
          y: baseY,
          w: s.width * (1.8 + (i % 3) * 0.4),
          h: s.width * (1.1 + (i % 2) * 0.4),
          ph: (s.seed * 0.37 + i * 0.21) % 1,
          sp: 0.16 + (i % 3) * 0.04,
        });
      }
    }
    return out;
  }, [specs]);

  useEffect(() => () => { mat.dispose(); geo.dispose(); }, [mat, geo]);

  useFrame(({ clock, camera }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      const cyc = (t * p.sp + p.ph) % 1;
      dummy.position.set(p.x + Math.sin(t * 0.5 + i) * 0.5, p.y + cyc * p.h * 1.4, p.z);
      dummy.quaternion.copy(camera.quaternion);
      const k = 0.7 + cyc * 0.7;
      dummy.scale.set(p.w * k, p.h * k, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geo, mat, puffs.length]} frustumCulled={false} renderOrder={5} />;
}

export default function Ch6Waterfalls({ variant }) {
  const specs = useMemo(() => buildWaterfallSpecs(variant), [variant]);
  const rockGeo = useMemo(() => buildCliffGeometry(specs), [specs]);
  const waterGeo = useMemo(() => buildWaterCurtainGeometry(specs), [specs]);
  const waterMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 },
    },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  }), []);

  useEffect(() => () => { waterMat.dispose(); waterGeo.dispose(); }, [waterMat, waterGeo]);

  useFrame((_, dt) => {
    waterMat.uniforms.uTime.value += Math.min(dt || 0.016, 0.1);
  });

  if (!specs.length) return null;
  return (
    <group>
      {/* 合并山岩网格由 StaticGeo 负责卸载释放 */}
      <MergedRockMesh geometry={rockGeo} />
      <mesh geometry={waterGeo} material={waterMat} renderOrder={3} frustumCulled={false} />
      <PlungeMist specs={specs} />
    </group>
  );
}

function MergedRockMesh({ geometry }) {
  return <StaticGeo geometry={geometry} roughness={0.92} castShadow={false} />;
}
