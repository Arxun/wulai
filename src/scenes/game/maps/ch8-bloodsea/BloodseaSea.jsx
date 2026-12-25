import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WATER_BASE_Y } from './layout';
import { rite } from '../../story/bloodseaRite';

/**
 * 暗红吞光潮海（不透明，1 次 draw call）+ 水面薄灰雾（合并 1 次 draw call）。
 * 性能约定：
 * - 材质创建后不切换 transparent / blending /  defines 等着色器编译属性，只更新 uniform 与 transform。
 * - 不做实时反射/平面镜，水面映不出完整倒影，远看融进暗红雾，不露方形边。
 */

const VERT = /* glsl */ `
uniform float uTime;
uniform float uSurge;
varying vec3 vWorld;
#include <common>
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  float w = sin(p.x * 0.32 + uTime * 0.55) * 0.022 + sin(p.z * 0.41 - uTime * 0.42) * 0.018;
  p.y += w * (1.0 + uSurge * 1.4);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uSurge;
uniform float uSurgeRadius;
uniform float uWarm;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uGlint;
uniform vec3 uWarmColor;
varying vec3 vWorld;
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
  vec2 xz = vWorld.xz;
  float t = uTime;
  // 横向绵长的细波纹（像封面里的暗红绸面），叠加缓慢噪声错位
  float n = vnoise(xz * 0.32 + vec2(t * 0.03, -t * 0.02)) * 2.2 + vnoise(xz * 0.9 - t * 0.04) * 0.7;
  float r1 = sin(xz.y * 2.15 + n * 2.4 - t * 0.55) * 0.5 + 0.5;
  float r2 = sin(xz.y * 3.7 - xz.x * 0.18 + n * 1.8 + t * 0.38) * 0.5 + 0.5;
  float ridge = smoothstep(0.86, 0.99, r1) * 0.65 + smoothstep(0.9, 1.0, r2) * 0.45;

  vec3 col = mix(uDeep, uShallow, clamp(r1 * 0.32 + n * 0.16 + r2 * 0.12, 0.0, 1.0));
  // 水光：暗红细亮纹，局部混一点极淡冷光缝倒影色（不映完整物体）
  float coldSpot = exp(-pow(length(xz - vec2(0.0, -5.0)) / 11.0, 2.0));
  vec3 glintCol = mix(uGlint, vec3(0.16, 0.17, 0.2), coldSpot * 0.42);
  col += glintCol * ridge * (0.42 + uSurge * 0.5);

  // 潮压水线：从外海卷向石脊的一道暗红翻涌水线
  float distC = length(xz - vec2(0.0, -3.0));
  float ringD = distC - uSurgeRadius;
  float ring = exp(-(ringD * ringD) / 5.5) * uSurge;
  float foamN = vnoise(vec2(atan(xz.y + 3.0, xz.x) * 18.0, ringD * 2.5 - t * 2.0));
  col = mix(col, uShallow * 1.45 + vec3(0.05, 0.004, 0.008), clamp(ring * (0.65 + foamN * 0.55), 0.0, 0.85));

  // 暖光只在水面反射一点点人的温度（偏剑 / 本能护人，极淡）
  float warmMask = exp(-pow(length(xz - vec2(0.0, -6.5)) / 7.5, 2.0));
  col += uWarmColor * warmMask * uWarm * (0.5 + ridge);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

function makeMistTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size - 0.5) * 2;
      const ny = (y / size - 0.5) * 2;
      const r = Math.hypot(nx, ny);
      const wob = 0.12 * Math.sin(nx * 7 + ny * 3) + 0.08 * Math.cos(ny * 11 - nx * 5) + 0.05 * Math.sin(nx * 19 + ny * 17);
      const a = Math.max(0, 1 - r + wob);
      const alpha = Math.pow(Math.min(1, a * 1.35), 1.8);
      const o = (y * size + x) * 4;
      img.data[o] = 255;
      img.data[o + 1] = 255;
      img.data[o + 2] = 255;
      img.data[o + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildMistSheetsGeometry() {
  // 固定几片贴在远水与石台外圈水面上的薄雾面片，合成单网格
  const spots = [
    [0, -28, 44, 26], [-24, -18, 30, 20], [25, -16, 32, 20],
    [-28, 6, 28, 18], [29, 8, 30, 18], [-22, 28, 26, 18], [24, 30, 26, 18],
    [0, -40, 52, 22], [-14, -9, 20, 12], [15, -8, 20, 12],
  ];
  const geos = [];
  spots.forEach(([cx, cz, w, d], i) => {
    const g = new THREE.PlaneGeometry(w, d, 1, 1);
    g.rotateX(-Math.PI / 2);
    g.rotateY(i * 0.73);
    g.translate(cx, 0.55 + (i % 3) * 0.48, cz);
    // 把 UV 缩到贴图的一部分，让雾团交错不齐
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(k, uv.getX(k) * 0.65 + (i * 0.21) % 0.35, uv.getY(k) * 0.65 + (i * 0.17) % 0.35);
    }
    geos.push(g);
  });
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

export default function BloodseaSea({ waterY = WATER_BASE_Y }) {
  const seaRef = useRef(null);
  const mistRef = useRef(null);

  const { geometry, material } = useMemo(() => {
    const g = new THREE.PlaneGeometry(200, 200, 96, 96);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      fog: true,
      transparent: false,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uSurge: { value: 0 },
          uSurgeRadius: { value: 24 },
          uWarm: { value: 0 },
          uDeep: { value: new THREE.Color('#430a14') },
          uShallow: { value: new THREE.Color('#6e1522') },
          uGlint: { value: new THREE.Color('#8f2c3a') },
          uWarmColor: { value: new THREE.Color('#a44c2c') },
        },
      ]),
    });
    return { geometry: g, material: m };
  }, []);

  const mist = useMemo(() => {
    const tex = makeMistTexture();
    const g = buildMistSheetsGeometry();
    const m = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color('#5c2b35'),
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      fog: true,
      side: THREE.DoubleSide,
    });
    return { geometry: g, material: m, tex };
  }, []);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
    mist.geometry.dispose();
    mist.material.dispose();
    mist.tex.dispose();
  }, [geometry, material, mist]);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    material.uniforms.uTime.value = t;
    // rite.surge 在状态机每帧平滑写值；这里再平滑一层防止跳变
    material.uniforms.uSurge.value += (rite.surge - material.uniforms.uSurge.value) * Math.min(1, delta * 5);
    material.uniforms.uSurgeRadius.value = rite.surgeRadius;
    material.uniforms.uWarm.value = rite.warmGlow;
    if (seaRef.current) {
      const targetLift = waterY + rite.surge * 0.11;
      seaRef.current.position.y += (targetLift - seaRef.current.position.y) * Math.min(1, delta * 3);
    }
    if (mistRef.current) {
      mist.tex.offset.x = (t * 0.0045) % 1;
      mist.tex.offset.y = (t * 0.003) % 1;
      mist.material.opacity = 0.2 + Math.sin(t * 0.27) * 0.045 + rite.surge * 0.06;
    }
  });

  return (
    <group>
      <mesh ref={seaRef} geometry={geometry} material={material} position={[0, waterY, 0]} receiveShadow={false} />
      <mesh ref={mistRef} geometry={mist.geometry} material={mist.material} renderOrder={2} />
    </group>
  );
}
