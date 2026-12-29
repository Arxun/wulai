import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../../../lib/math/random';
import { world } from '../../stores/combatStore';
import { textTexture } from './inscriptionTexture';
import { createWindGrassMaterial, parseWindGrassPoints } from './ch4FoliageRules';

/**
 * 通用山脊渲染组件（不绑定任何地图 id，全部由 props 传入参数）。
 * 原理学习自用户指定的 GitHub 参考仓库（guizang-game-skill / Eteru-ThreeJS-VFX / meteor-web），GLSL 与几何全部原创编写：
 * - WindGrassField：顺风阵空间相位行波 + 波峰草尖泛银增亮、世界风折转局部与保弧长；
 * - FlutedPeakSkyline：多环竖向岩槽棱线主峰 + 副峰 + 断口石笋，合并为单个网格（1 draw call、山脚沉云海）；
 * - DistantPineBelt：小剪影 DataTexture 交叉面片外圈远松林，alphaTest 硬裁剪、按林带成片调色（1 draw call）；
 * - GravityWaterfalls：按重力下落时间参数化的多股瀑布带合并 1 网格 + 合并水雾公告板 1 网格（近镜头淡出）；
 * - WindPennants：素麻水墨山纹布幡合并 1 网格，布面行波随风向翻飞（纯画面零音效）。
 */

const SHARED_TIME = { value: 0 };

/** 单帧驱动统一时钟（菜单暂停时停走） */
function useWindClock(fast = false) {
  useFrame(({ clock }) => {
    if (!world.paused) SHARED_TIME.value = clock.elapsedTime * (fast ? 1 : 1);
  });
}

/* ---------------- 1. 顺风行波风阵草（1 InstancedMesh） ---------------- */

function makeWindBladeGeometry(blades = 5) {
  const rnd = mulberry32(4207);
  const pos = [], uv = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + rnd() * 0.55;
    const ox = Math.cos(a) * 0.06, oz = Math.sin(a) * 0.06;
    const h = 0.34 + rnd() * 0.22;
    const hw = 0.021 + rnd() * 0.009; // 叶片半宽 2.1~3.0cm（防宽叶坑）
    const face = a + 0.5 + rnd() * 0.5;
    const wx = Math.cos(face), wz = Math.sin(face);
    const lean = 0.12 + rnd() * 0.1;
    const lx = Math.cos(a) * lean, lz = Math.sin(a) * lean;
    // 3 段弯曲叶面（5 顶点：底 2、中 2、顶 1）= 3 三角形
    const b0 = pos.length / 3;
    pos.push(
      ox - wx * hw, 0, oz - wz * hw,
      ox + wx * hw, 0, oz + wz * hw,
      ox + lx * 0.35 - wx * hw * 0.75, h * 0.52, oz + lz * 0.35 - wz * hw * 0.75,
      ox + lx * 0.35 + wx * hw * 0.75, h * 0.52, oz + lz * 0.35 + wz * hw * 0.75,
      ox + lx, h, oz + lz,
    );
    for (let k = 0; k < 5; k++) uv.push(0, [0, 0, 0.52, 0.52, 1][k]);
    idx.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2, b0 + 2, b0 + 3, b0 + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function WindGrassField({ points, windDir = [0.16, -1], palette = ['#4f6046', '#687952', '#859366'], strength = 1 }) {
  const ref = useRef(null);
  useWindClock();
  const built = useMemo(() => {
    const geo = makeWindBladeGeometry(5);
    const dirLen = Math.hypot(windDir[0], windDir[1]) || 1;
    const wx = windDir[0] / dirLen, wz = windDir[1] / dirLen;
    // 颜色全部来自 instanceColor（setColorAt），几何体无 color 属性，故 vertexColors=false 防缺失属性按黑色相乘
    const mat = createWindGrassMaterial();
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = SHARED_TIME;
      shader.uniforms.uWindDir = { value: new THREE.Vector2(wx, wz) };
      shader.uniforms.uWindPower = { value: strength };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uTime; uniform vec2 uWindDir; uniform float uWindPower;
          varying float vGust; varying float vH; varying float vSeed;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          objectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), 0.75));`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 wgRoot = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #else
            vec3 wgRoot = vec3(0.0);
          #endif
          float wgH = clamp(position.y / 0.5, 0.0, 1.2);
          float wgK = wgH * wgH;
          float wgPh = dot(wgRoot.xz, uWindDir) * 0.19;
          float wgG = sin(uTime * 1.08 - wgPh) * 0.5 + 0.5;
          wgG = wgG * wgG;
          float wgSwell = sin(uTime * 0.41 - wgPh * 0.33 + 1.3) * 0.5 + 0.5;
          vGust = wgG * (0.4 + 0.6 * wgSwell);
          vH = wgH;
          vSeed = fract(wgRoot.x * 12.9898 + wgRoot.z * 78.233);
          // 世界空间顺风弯折 + 横向微颤（顺风贴地伏，南风向北吹）
          vec2 wgBendWorld = uWindDir * (0.09 + 0.32 * vGust) * uWindPower
            + vec2(-uWindDir.y, uWindDir.x) * sin(uTime * 3.2 + vSeed * 31.4 + wgRoot.x) * 0.03 * (0.5 + wgG);
          #ifdef USE_INSTANCING
            float wgSxz = max(0.0001, length(instanceMatrix[0].xyz));
            vec3 wgBendLocal = transpose(mat3(instanceMatrix)) * vec3(wgBendWorld.x, 0.0, wgBendWorld.y) / (wgSxz * wgSxz);
            transformed.xz += wgBendLocal.xz * wgK;
          #else
            transformed.xz += wgBendWorld * wgK;
          #endif
          // 保弧长下压，叶片弯曲不变长
          transformed.y -= wgK * dot(wgBendWorld, wgBendWorld) * 0.85;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vGust; varying float vH; varying float vSeed;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          // 根暗梢亮 + 阵风波峰泛银增亮（风带滚过清晰可见）
          diffuseColor.rgb *= mix(0.55, 1.08, smoothstep(0.0, 0.85, vH));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.28, 1.32, 1.24), vGust * smoothstep(0.35, 1.0, vH) * 0.65);`);
    };
    mat.customProgramCacheKey = () => 'wulai-ch4-wind-grass-v2';
    return { geo, mat };
  }, [windDir[0], windDir[1], strength]);

  useEffect(() => () => {
    built.geo.dispose();
    built.mat.dispose();
  }, [built]);

  // points 契约固定为每组 4 浮点 [x, y, z, scale]（此前按 stride 5 读导致错位放大出百米黑草楔子）
  const entries = useMemo(() => parseWindGrassPoints(points), [points]);
  const count = entries.length;
  const colors = useMemo(() => palette.map((c) => new THREE.Color(c)), [palette]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || !count) return;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const { x, y, z, scale: sc } = entries[i];
      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set(0, (i * 2.39996) % 6.283, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      c.copy(colors[i % colors.length]);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
  }, [entries, count, colors]);

  return count ? (
    <instancedMesh ref={ref} args={[built.geo, built.mat, count]} frustumCulled={false} />
  ) : null;
}

/* ---------------- 2. 多棱竖向岩槽群峰天际线（合并 1 网格） ---------------- */

function pushFlutedPeak(pos, col, x, z, yBase, height, rx, rz, seed, leanX = 0, cBase, cMid, cTop, hazeK) {
  const rnd = mulberry32(seed >>> 0);
  const segs = 13;
  const rings = [0, 0.2, 0.36, 0.52, 0.66, 0.8, 0.91, 1];
  const radii = Array.from({ length: segs }, () => 0.68 + rnd() * 0.52);
  const offs = Array.from({ length: segs }, () => (rnd() - 0.5) * 0.42);
  const c = new THREE.Color();
  const ringPt = (ri, si) => {
    const t = rings[ri];
    const taper = (1.08 - t * 0.86) * (t > 0.98 ? 0.32 : 1);
    const th = ((si % segs) + offs[si % segs]) * (Math.PI * 2 / segs);
    const rr = radii[si % segs] * taper;
    const lx = Math.cos(th) * rr * rx + t * leanX;
    const lz = Math.sin(th) * rr * rz + Math.sin(t * 3.1) * rx * 0.06;
    const ly = yBase + height * (t + (t > 0 && t < 1 ? (rnd() - 0.5) * 0.015 : 0));
    return [x + lx, ly, z + lz, t];
  };
  // 预生成环顶点与颜色（固定 rnd 顺序不随三角形重复消耗）
  const grid = [];
  for (let ri = 0; ri < rings.length; ri++) {
    const row = [];
    for (let si = 0; si < segs; si++) row.push(ringPt(ri, si));
    grid.push(row);
  }
  const emitTri = (p0, p1, p2) => {
    const t = (p0[3] + p1[3] + p2[3]) / 3;
    c.copy(cBase).lerp(cMid, Math.min(1, t * 1.4)).lerp(cTop, Math.max(0, (t - 0.45) / 0.55));
    // 空气透视预混雾色（越远山峰越沉进天光雾色）
    c.lerp(cTop, hazeK * 0.55);
    pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  };
  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let si = 0; si < segs; si++) {
      const a = grid[ri][si], b = grid[ri][(si + 1) % segs];
      const d = grid[ri + 1][si], e = grid[ri + 1][(si + 1) % segs];
      emitTri(a, b, d);
      emitTri(b, e, d);
    }
  }
  // 封顶扇面
  const topCenter = [x + leanX, yBase + height * 1.04, z, 1];
  const topRow = grid[rings.length - 1];
  for (let si = 0; si < segs; si++) emitTri(topRow[si], topRow[(si + 1) % segs], topCenter);
}

export function FlutedPeakSkyline({
  peaks = [], baseY = -12, cBase = '#3d4b58', cMid = '#556877', cTop = '#7d8f9c',
  materialColor = '#ffffff', flatShading = true,
} = {}) {
  const geo = useMemo(() => {
    const pos = [], col = [];
    const cb = new THREE.Color(cBase), cm = new THREE.Color(cMid), ct = new THREE.Color(cTop);
    for (const p of peaks) {
      const [x, z, height, rx, rz, seed, hazeK = 0.2, leanX = 0] = p;
      pushFlutedPeak(pos, col, x, z, baseY, height, rx, rz, seed, leanX, cb, cm, ct, hazeK);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }, [peaks, baseY, cBase, cMid, cTop]);

  useEffect(() => () => geo.dispose(), [geo]);

  const mat = useMemo(() => new THREE.MeshLambertMaterial({
    color: materialColor, vertexColors: true, flatShading, fog: true,
  }), [materialColor, flatShading]);
  useEffect(() => () => mat.dispose(), [mat]);

  return (
    <mesh geometry={geo} material={mat} castShadow={false} receiveShadow={false} frustumCulled={true} />
  );
}

/* ---------------- 3. 远景剪纸松林带（1 实例网格） ---------------- */

let _pineTex = null;
function pineSilhouetteTexture() {
  if (_pineTex) return _pineTex;
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  const rnd = mulberry32(919);
  // 画横展层叠松针簇（原创像素画）
  const dab = (cx, cy, r, tone) => {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(S - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(S - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = ((x - cx) * (x - cx)) / (r * r * 1.5) + ((y - cy) * (y - cy)) / (r * r * 0.42);
        if (d > 1.15 || (tone > 20 && d > 0.45 + rnd() * 0.75)) continue;
        const k = (y * S + x) * 4;
        const edgeDark = y > cy ? 0.78 : 1.05;
        const v = Math.min(255, Math.max(data[k], tone * edgeDark));
        data[k] = v;
        data[k + 1] = v * 1.06;
        data[k + 2] = v * 0.98;
        data[k + 3] = 255;
      }
    }
  };
  // 主干
  for (let y = 14; y < 118; y++) dab(64 + Math.sin(y * 0.05) * 2, y, 2.4, 110);
  // 13 层横展松枝
  for (let layer = 0; layer < 13; layer++) {
    const yy = 108 - layer * 7.2;
    const spread = 8 + layer * 3.2;
    const count = 3 + (layer % 3);
    for (let j = 0; j < count; j++) {
      const f = (j + 0.5) / count - 0.5;
      const px = 64 + f * spread * 2.1;
      const py = yy + Math.abs(f) * 4 - 2;
      dab(px, py, 6 + (1 - Math.abs(f)) * 5, 175 + layer * 4);
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  _pineTex = tex; // 共享缓存贴图（不随单图 dispose）
  return tex;
}

/** items: [{ x, y, z, h, w, yaw, shade }] —— 每项 2 张交叉面片合进 1 个 InstancedMesh。 */
export function DistantPineBelt({ items = [] }) {
  const built = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const mat = new THREE.MeshLambertMaterial({
      map: pineSilhouetteTexture(),
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      color: '#ffffff',
      fog: true,
    });
    mat.customProgramCacheKey = () => 'wulai-distant-pine-belt-v1';
    return { geo, mat };
  }, []);
  useEffect(() => () => {
    built.geo.dispose();
    built.mat.dispose();
  }, [built]);

  const ref = useRef(null);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const cA = new THREE.Color('#3c544c'), cB = new THREE.Color('#58716a');
    let n = 0;
    items.forEach((it, idx) => {
      for (let k = 0; k < 2; k++) {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, (it.yaw || 0) + k * (Math.PI / 2), 0);
        dummy.scale.set(it.w, it.h, 1);
        dummy.updateMatrix();
        im.setMatrixAt(n, dummy.matrix);
        const standNoise = 0.5 + 0.5 * Math.sin(it.x * 0.043 + it.z * 0.031 + idx * 0.17);
        col.copy(cA).lerp(cB, Math.min(1, standNoise * (it.shade ?? 1)));
        im.setColorAt(n, col);
        n++;
      }
    });
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.frustumCulled = false;
  }, [items]);

  if (!items.length) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[built.geo, built.mat, Math.max(1, items.length * 2)]}
      castShadow={false}
      receiveShadow={false}
      frustumCulled={false}
    />
  );
}

/* ---------------- 4. 重力时间参数化瀑布 + 合并水雾（共 2 draw call） ---------------- */

const _hashNoiseGLSL = `
  float ch4Hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float ch4Noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(ch4Hash(i), ch4Hash(i + vec2(1.0, 0.0)), u.x), mix(ch4Hash(i + vec2(0.0, 1.0)), ch4Hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
`;

/**
 * falls: [{ x, yTop, z, drop, width, dirX, dirZ, throwDist }] —— dirX/dirZ 为出崖外推方向单位向量。
 * yBottom = yTop - drop。全部瀑布水丝合并 1 网格，底部水雾公告板合并 1 网格。
 */
export function GravityWaterfalls({ falls = [], fogColor = '#d5dee6', opacity = 0.92 }) {
  useWindClock(true);
  const built = useMemo(() => {
    const pos = [], uv = [], seedA = [], idx = [];
    const mPos = [], mUv = [], mSize = [], mIdx = [];
    falls.forEach((f, fi) => {
      const len = Math.hypot(f.dirX || 0, f.dirZ || 1) || 1;
      const dx = (f.dirX || 0) / len, dz = (f.dirZ || 1) / len;
      // 横向垂直于外推方向
      const px = -dz, pz = dx;
      const streams = [
        [0, 0.62, 1.0, 0.13],
        [-0.32, 0.2, 0.82, 0.57],
        [0.34, 0.24, 1.16, 0.89],
      ];
      for (const [off, wFrac, speed, ph] of streams) {
        const steps = 22, cols = 4;
        const base = pos.length / 3;
        for (let j = 0; j <= steps; j++) {
          const t = j / steps;
          for (let i = 0; i <= cols; i++) {
            const u = i / cols;
            // 重力抛物线轨迹：下落 y 按 t^2 加速，水平抛距按 t 推进
            const lat = (off + (u - 0.5) * wFrac) * f.width * (0.85 + 0.32 * t);
            const out = (f.throwDist || 1.2) * t * speed;
            pos.push(
              f.x + px * lat + dx * out,
              f.yTop - f.drop * t * t,
              f.z + pz * lat + dz * out,
            );
            uv.push(u, t);
            seedA.push(ph + fi * 0.37, f.drop, f.width * wFrac);
            if (j > 0 && i > 0) {
              const row = cols + 1, a = base + j * row + i;
              idx.push(a - row - 1, a - 1, a - row, a - row, a - 1, a);
            }
          }
        }
      }
      // 底部水雾团（每个瀑布 4 片大软雾合并进同一个 mesh）
      const yB = f.yTop - f.drop;
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + fi;
        const cx = f.x + dx * (f.throwDist || 1.2) * 0.95 + Math.cos(a) * f.width * 0.3;
        const cz = f.z + dz * (f.throwDist || 1.2) * 0.95 + Math.sin(a) * f.width * 0.3;
        const b = mPos.length / 3;
        for (let v = 0; v < 4; v++) {
          mPos.push(cx, yB + 0.4, cz);
          mUv.push(v % 2, Math.floor(v / 2));
          mSize.push(f.width * (2.2 + (k % 2) * 0.8), f.width * 1.4, 0.32 - k * 0.04 + (fi % 2) * 0.05);
        }
        mIdx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
      }
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(seedA, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();

    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uTime: SHARED_TIME, uFogColor: { value: new THREE.Color(fogColor) }, uOpacity: { value: opacity } },
      vertexShader: `
        attribute vec3 aFlow;
        uniform float uTime;
        varying vec2 vUv; varying vec3 vFlow; varying float vDist;
        void main() {
          vUv = uv; vFlow = aFlow;
          vec3 p = position;
          p.x += 0.07 * uv.y * sin(uv.x * 9.0 + uTime * 6.0 - uv.y * 14.0 + aFlow.x * 9.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uFogColor; uniform float uOpacity;
        varying vec2 vUv; varying vec3 vFlow; varying float vDist;
        ${_hashNoiseGLSL}
        void main() {
          float s = vUv.y * 5.5 - uTime * 1.6 * (0.85 + vFlow.x * 0.3);
          float streak = ch4Noise(vec2(vUv.x * 18.0 + vFlow.x * 13.0, s * 1.4)) * 0.55
            + ch4Noise(vec2(vUv.x * 42.0, s * 3.1)) * 0.45;
          float edge = smoothstep(0.0, 0.22, min(vUv.x, 1.0 - vUv.x));
          float foam = smoothstep(0.62, 1.0, vUv.y);
          float body = 0.28 + 0.72 * smoothstep(0.25, 0.85, streak);
          vec3 col = mix(vec3(0.52, 0.66, 0.72), vec3(0.94, 0.98, 1.0), clamp(streak * 0.8 + foam * 0.5, 0.0, 1.0));
          float a = edge * body * (0.45 + 0.45 * streak + 0.2 * foam) * uOpacity * smoothstep(1.2, 7.0, vDist);
          col = mix(col, uFogColor, smoothstep(60.0, 240.0, vDist) * 0.72);
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.94));
        }`,
    });
    mat.customProgramCacheKey = () => 'wulai-gravity-waterfall-v1';

    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
    mGeo.setAttribute('uv', new THREE.Float32BufferAttribute(mUv, 2));
    mGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(mSize, 3));
    mGeo.setIndex(mIdx);
    const mMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uTime: SHARED_TIME, uFogColor: { value: new THREE.Color(fogColor) } },
      vertexShader: `
        attribute vec3 aSize;
        uniform float uTime;
        varying vec2 vUv; varying float vOp; varying float vDist;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float ph = position.x * 0.31 + position.z * 0.19;
          vec2 drift = vec2(0.9 * sin(uTime * 0.35 + ph), 0.4 * cos(uTime * 0.5 + ph));
          mv.xy += aSize.xy * (uv - 0.5 + drift * 0.12);
          vDist = -mv.z;
          vOp = aSize.z * smoothstep(2.0, 11.0, vDist);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uFogColor;
        varying vec2 vUv; varying float vOp; varying float vDist;
        ${_hashNoiseGLSL}
        void main() {
          vec2 q = 2.0 * vUv - 1.0;
          float r2 = dot(q, q);
          if (r2 > 1.0) discard;
          float mask = pow(1.0 - r2, 1.6);
          float n = ch4Noise(vUv * 5.0 + vec2(uTime * 0.18, -uTime * 0.25)) * 0.6 + 0.4;
          gl_FragColor = vec4(mix(vec3(0.9, 0.95, 0.98), uFogColor, 0.35), mask * n * vOp);
        }`,
    });
    mMat.customProgramCacheKey = () => 'wulai-waterfall-mist-v1';
    return { geo, mat, mGeo, mMat };
  }, [falls, fogColor, opacity]);

  useEffect(() => () => {
    built.geo.dispose();
    built.mat.dispose();
    built.mGeo.dispose();
    built.mMat.dispose();
  }, [built]);

  if (!falls.length) return null;
  return (
    <group>
      <mesh geometry={built.geo} material={built.mat} renderOrder={2} frustumCulled={false} />
      <mesh geometry={built.mGeo} material={built.mMat} renderOrder={3} frustumCulled={false} />
    </group>
  );
}

/* ---------------- 5. 山口素麻风幡（合并 1 网格，纯视觉风标） ---------------- */

function makePennantTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#cbbfa6';
  g.fillRect(0, 0, 128, 512);
  // 布料经纬细纹
  g.fillStyle = 'rgba(90,78,58,0.08)';
  for (let y = 0; y < 512; y += 5) g.fillRect(0, y, 128, 1);
  // 山纹印（水墨山形，不用西式纹章）
  g.strokeStyle = 'rgba(42,40,36,0.72)';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(18, 200); g.lineTo(46, 136); g.lineTo(64, 162); g.lineTo(86, 118); g.lineTo(110, 200);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(24, 222); g.lineTo(104, 222); g.stroke();
  // 下边破洞撕口（alpha）
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.moveTo(0, 512); g.lineTo(0, 478); g.lineTo(20, 502); g.lineTo(38, 470); g.lineTo(62, 508); g.lineTo(86, 474); g.lineTo(106, 500); g.lineTo(128, 476); g.lineTo(128, 512);
  g.closePath();
  g.fill();
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** banners: [{ x, y, z, yaw, w, h, color }] —— 布条顶边固定在杆上，沿风向往下后方飘。 */
export function WindPennants({ banners = [], windDir = [0.16, -1] }) {
  useWindClock();
  const built = useMemo(() => {
    const tex = makePennantTexture();
    const geos = [];
    for (const b of banners) {
      // 布面局部：u 沿横向（从杆边向外或整幅宽），v 纵向 0=顶边 -> 1=下摆
      const g = new THREE.PlaneGeometry(b.w || 0.55, b.h || 1.55, 5, 12).toNonIndexed();
      const p = g.attributes.position, uv = g.attributes.uv;
      const col = new Float32Array(p.count * 3);
      const c = new THREE.Color(b.color || '#d8ccb4');
      for (let i = 0; i < p.count; i++) {
        // 顶边 y=+h/2 -> 0；把局部 x 转成沿风向悬挂距离，顶边中心在挂点
        const u = (p.getX(i) / (b.w || 0.55)) + 0.5; // 0..1 横向
        const vDown = 1 - ((p.getY(i) / (b.h || 1.55)) + 0.5); // 0 顶 -> 1 底
        g.attributes.position.setXYZ(i, (u - 0.5) * (b.w || 0.55), -vDown * (b.h || 1.55), 0);
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      // 重编码：把沿下垂位置的 phase 信息存进 uv.x（横向）与 uv.y（vDown）
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), 1 - uv.getY(i));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const yaw = Math.atan2(windDir[0], windDir[1]); // local +Z 指向 windDir
      g.rotateY(b.yaw != null ? b.yaw : yaw);
      g.translate(b.x, b.y, b.z);
      geos.push(g);
    }
    const geo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    geo.computeBoundingSphere();
    const mat = new THREE.MeshLambertMaterial({
      map: tex, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = SHARED_TIME;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uTime;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float down = clamp(-transformed.y * 0.0 + uv.y, 0.0, 1.0);
          // 用 uv.y（0顶->1底）驱动下摆行波：横向 z 向顺风鼓荡
          float ph = position.x * 3.1 + position.z * 2.7;
          float w1 = sin(uTime * 4.4 - uv.y * 5.2 + ph);
          float w2 = sin(uTime * 7.1 - uv.y * 8.5 + ph * 1.7) * 0.35;
          float amp = pow(uv.y, 1.35) * 0.32;
          transformed.z += (w1 + w2) * amp;
          transformed.y += abs(w1) * amp * 0.25;`);
    };
    mat.customProgramCacheKey = () => 'wulai-wind-pennant-v1';
    return { geo, mat, tex };
  }, [banners, windDir[0], windDir[1]]);

  useEffect(() => () => {
    built.geo.dispose();
    built.mat.dispose();
    built.tex.dispose();
  }, [built]);

  if (!banners.length) return null;
  return <mesh geometry={built.geo} material={built.mat} castShadow={false} receiveShadow={false} frustumCulled={false} />;
}

/* ---------------- 6. 石碑阴刻透底字牌（配 ch6Detail.buildStele 返回的 texts） ---------------- */

export function StoneInscriptions({ texts = [] }) {
  const built = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1, 1);
    const list = [];
    const cache = new Map();
    for (const t of texts) {
      const key = JSON.stringify([t.lines, t.options, t.w, t.h]);
      let m = cache.get(key);
      if (!m) {
        const tex = textTexture({ ...(t.options || {}), lines: t.lines, aspect: (t.w || 1) / (t.h || 1) });
        tex.needsUpdate = true;
        const transp = !!t.options?.transparentBg;
        m = new THREE.MeshBasicMaterial({
          map: tex, toneMapped: false, side: THREE.DoubleSide,
          transparent: transp, depthWrite: !transp,
          polygonOffset: transp, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        });
        cache.set(key, m);
      }
      list.push({ mat: m, item: t });
    }
    return { plane, list };
  }, [texts]);

  useEffect(() => () => {
    for (const item of built.list) item.mat.dispose();
    built.plane.dispose();
  }, [built]);

  return (
    <group>
      {built.list.map((entry, i) => {
        const t = entry.item;
        return (
          <group key={i} position={[t.x, t.y, t.z]} rotation={[0, t.yaw || 0, 0]}>
            <mesh geometry={built.plane} material={entry.mat} renderOrder={3} rotation={[t.pitch || 0, 0, 0]} scale={[t.w || 1, t.h || 1, 1]} />
          </group>
        );
      })}
    </group>
  );
}
