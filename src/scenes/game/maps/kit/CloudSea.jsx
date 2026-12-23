import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { world } from '../../stores/combatStore';

/**
 * 远观的云海。大尺度起伏铺满谷底，亮顶暗谷，慢慢流动。
 */

const VERT = /* glsl */ `
uniform float uTime;
uniform float uAmp;
varying vec2 vUv;
varying float vH;
varying vec3 vWorld;
#include <common>
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec3 p = position;
  float t = uTime * 0.028;
  float w = sin(p.x * 0.046 + t) * 0.62 + sin(p.z * 0.038 - t * 0.72) * 0.5;
  w += sin((p.x * 0.7 + p.z) * 0.078 + t * 1.15) * 0.32;
  w += sin((p.x - p.z * 0.6) * 0.13 - t * 0.9) * 0.18;
  p.y += w * uAmp;
  vH = w;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform vec3 uLow;
uniform vec3 uHigh;
uniform vec3 uShade;
varying vec2 vUv;
varying float vH;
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
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.07 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec2 p = vWorld.xz * 0.045 + vec2(uTime * 0.012, -uTime * 0.008);
  float n = fbm(p);
  float billow = fbm(p * 0.42 + 3.1);
  float h = clamp(n * 0.5 + billow * 0.38 + vH * 0.22 + 0.08, 0.0, 1.0);
  float hx = fbm(p + vec2(0.045, 0.0)) - fbm(p - vec2(0.045, 0.0));
  float hz = fbm(p + vec2(0.0, 0.045)) - fbm(p - vec2(0.0, 0.045));
  vec3 nrm = normalize(vec3(-hx * 7.5, 1.0, -hz * 7.5));
  float lit = clamp(dot(nrm, normalize(vec3(0.42, 0.74, 0.32))), 0.0, 1.0);
  vec3 col = mix(uShade, uLow, smoothstep(0.12, 0.46, h));
  col = mix(col, uHigh, smoothstep(0.5, 0.9, h));
  col *= 0.48 + lit * 0.68;
  gl_FragColor = vec4(col, uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

function layerMaterial(amp, low, high, shade, opacity = 1) {
  const soft = opacity < 0.999;
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uAmp: { value: amp },
      uLow: { value: new THREE.Color(low) },
      uHigh: { value: new THREE.Color(high) },
      uShade: { value: new THREE.Color(shade) },
    },
    fog: true,
    transparent: soft,
    depthWrite: !soft,
  });
}

/**
 * 远观的云海。默认是厚实的云层；传 amp / opacity 可以压成低矮、半透明的雾海，
 * 用来让云只在脚边和崖下翻，不把台地盖住。
 */
export default function CloudSea({ y = 6, size = 520, seed = 3, amp = 1, opacity = 1 }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(size, size, 96, 96);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [size]);
  const mats = useMemo(() => ([
    layerMaterial(5.6 * amp, '#9aafbc', '#e4eef3', '#4e6472', opacity * 0.55),
    layerMaterial(4.2 * amp, '#c5d5de', '#f4f8fa', '#6d8492', opacity * 0.75),
    layerMaterial(3.1 * amp, '#dce6eb', '#ffffff', '#8aa0ac', opacity * 0.9),
  ]), [amp, opacity]);
  useEffect(() => () => {
    geo.dispose();
    mats.forEach((m) => m.dispose());
  }, [geo, mats]);
  useFrame((_, dt) => {
    if (world.paused) return;
    const step = Math.min(dt, 0.05);
    for (const m of mats) m.uniforms.uTime.value += step;
  });
  return (
    <group>
      <mesh geometry={geo} material={mats[0]} position={[seed * 0.01, y - 1.8, 0]} />
      <mesh geometry={geo} material={mats[1]} position={[0, y + 0.5, seed * 0.02]} />
      <mesh geometry={geo} material={mats[2]} position={[-seed * 0.01, y + 2.2, 0]} />
    </group>
  );
}
