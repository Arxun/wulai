/**
 * 冰川冰晶 / 霜冻冰面材质模块（纯画面零音效，纯程序化 GLSL 不依赖外部贴图）。
 *
 * 移植自 GitHub 开源项目 achrefelouafi/HandCastAbilityThreeJS（MIT License）：
 * - 源文件 1：src/materials/GlacialMaterials.js（createIceCrystalMaterial / createIceFloorMaterial / ICE_GLSL 等）
 * - 源文件 2：src/shaders/lib/noise.glsl.js（noiseGLSL 程序化噪声库）
 * - 原仓库：https://github.com/achrefelouafi/HandCastAbilityThreeJS
 * 许可与版权原文：
 * MIT License
 * Copyright (c) 2026 mohamedachrefelouafi
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
 * associated documentation files (the "Software"), to deal in the Software without restriction...
 * (完整许可文本见同目录 THIRD_PARTY_GlacialMaterials_LICENSE.txt 或源仓库 LICENSE)
 *
 * 针对本作「玩家冰封状态」适配：
 * - 去掉原晶体材质必须绑定自定义 attribute aData 的要求（普通 mesh / instancedMesh 直接可用）；
 * - 增加 uFreezeLine 参数：冻结瞬间霜线从脚底向上爬升，霜线边泛亮白霜；未冻结处透明露出角色本身；
 * - 环境反射 uEnvMap 使用内置程序化生成的等距柱状冰蓝天空渐变纹理，不额外拉取大图资源。
 */
import * as THREE from 'three';


export const noiseGLSL = /* glsl */ `
#ifndef NOISE_LIB_INCLUDED
#define NOISE_LIB_INCLUDED

vec3 mod289v3(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289v4(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute289(vec4 x) { return mod289v4(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt4(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

vec2 hash21(float p) {
  vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 hash31(float p) {
  vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yzz) * p3.zyx);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

/* ---- Ashima / Stefan Gustavson simplex noise ---- */
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289v3(i);
  vec4 p = permute289(permute289(permute289(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt4(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

/** snoise remapped to 0..1 */
float snoise01(vec3 p) { return snoise(p) * 0.5 + 0.5; }

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * snoise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return v;
}

float fbm4(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * snoise(p);
    p = p * 2.03 + vec3(17.3, 5.1, 9.7);
    a *= 0.5;
  }
  return v;
}

/** Ridged multifractal — sharp filaments, ideal for flames and cracks. */
float ridged(vec3 p, int unusedOctaves) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * (1.0 - abs(snoise(p)));
    p *= 2.06;
    a *= 0.5;
  }
  return v;
}

/** Divergence-free curl noise — used to swirl particles and flames. */
vec3 curlNoise(vec3 p) {
  const float e = 0.12;
  vec3 dx = vec3(e, 0.0, 0.0);
  vec3 dy = vec3(0.0, e, 0.0);
  vec3 dz = vec3(0.0, 0.0, e);

  float x0 = snoise(p - dx), x1 = snoise(p + dx);
  float y0 = snoise(p - dy), y1 = snoise(p + dy);
  float z0 = snoise(p - dz), z1 = snoise(p + dz);

  vec3 pb = p + vec3(31.416, 47.853, 12.793);
  float bx0 = snoise(pb - dx), bx1 = snoise(pb + dx);
  float by0 = snoise(pb - dy), by1 = snoise(pb + dy);
  float bz0 = snoise(pb - dz), bz1 = snoise(pb + dz);

  float inv = 1.0 / (2.0 * e);
  vec3 grad1 = vec3(x1 - x0, y1 - y0, z1 - z0) * inv;
  vec3 grad2 = vec3(bx1 - bx0, by1 - by0, bz1 - bz0) * inv;
  return normalize(cross(grad1, grad2) + 1e-5);
}

/** Cheap 2D voronoi. Returns x = distance to closest cell, y = cell id hash. */
vec2 voronoi2(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float minDist = 8.0;
  float id = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash21(dot(n + g, vec2(7.13, 113.17)));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < minDist) { minDist = d; id = hash11(dot(n + g, vec2(31.7, 57.1))); }
    }
  }
  return vec2(sqrt(minDist), id);
}

mat2 rot2(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

#endif
`;

const ICE_UNIFORMS_GLSL = /* glsl */ `
  uniform vec3  uColorDeep;
  uniform vec3  uColorIce;
  uniform vec3  uColorFrost;
  uniform vec3  uColorGlow;
  uniform sampler2D uEnvMap;
  uniform float uEnvStrength;
  uniform vec3  uSunColor;
  uniform float uSunSpec;
`;

export const ICE_GLSL = /* glsl */ `
  #define ICE_TAU 6.283185307179586

  vec2 iceEquirect(vec3 d) {
    float u = atan(d.z, d.x) * 0.15915494309 + 0.5;
    float v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830988618 + 0.5;
    return vec2(u, v);
  }

  vec3 iceEnv(vec3 dir) {
    return texture2D(uEnvMap, iceEquirect(dir)).rgb * uEnvStrength;
  }

  /* 冰的折射率约 1.31：正看通透，掠射角强反射 */
  float iceFresnel(float NdotV, float power) {
    return 0.02 + 0.98 * pow(1.0 - NdotV, power);
  }

  vec3 iceSpecular(vec3 N, vec3 V, vec3 L, float shininess) {
    vec3 H = normalize(L + V);
    return uSunColor * pow(max(dot(N, H), 0.0), shininess) * uSunSpec;
  }

  float iceFrostPatch(vec3 p, float scale, float seed) {
    return smoothstep(0.25, 0.72, fbm3(p * scale + seed) * 0.5 + 0.5);
  }

  float iceVoronoiEdge(vec2 p, out float id) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    id = 0.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash21(dot(n + g, vec2(7.13, 113.17)));
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = hash11(dot(n + g, vec2(31.7, 57.1)));
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    return sqrt(d2) - sqrt(d1);
  }
`;

// 原作预乘 Alpha 混合：颜色乘 alpha 后再叠加自发光辉光，冰体清澈不发灰白雾
const PREMULTIPLIED = {
  transparent: true,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  toneMapped: false,
};

let _envTex = null;
/** 程序化等距柱状环境反射贴图（天顶淡青白 → 地平线冷蓝 → 地面深蓝，加一道柔光高光带） */
function getProceduralEnvTexture() {
  if (_envTex) return _envTex;
  const w = 64, h = 32;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 底 → 1 顶
    const r = 0.14 + 0.78 * Math.pow(v, 1.6);
    const g = 0.3 + 0.65 * Math.pow(v, 1.2);
    const b = 0.5 + 0.48 * v;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const hi = Math.exp(-Math.pow((u - 0.28) / 0.08, 2)) * Math.exp(-Math.pow((v - 0.72) / 0.12, 2));
      const i = (y * w + x) * 4;
      data[i] = Math.min(255, Math.round((r + hi * 0.8) * 255));
      data[i + 1] = Math.min(255, Math.round((g + hi * 0.8) * 255));
      data[i + 2] = Math.min(255, Math.round((b + hi * 0.7) * 255));
      data[i + 3] = 255;
    }
  }
  _envTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  _envTex.magFilter = THREE.LinearFilter;
  _envTex.minFilter = THREE.LinearFilter;
  _envTex.wrapS = THREE.RepeatWrapping;
  _envTex.colorSpace = THREE.SRGBColorSpace;
  _envTex.needsUpdate = true;
  return _envTex;
}

/** 共享的冰块色板与时间 uniform（多个材质共享引用，每帧只更新一次 uTime） */
export function createIceSharedUniforms() {
  return {
    uColorDeep: { value: new THREE.Color(0.05, 0.23, 0.38) },
    uColorIce: { value: new THREE.Color(0.46, 0.77, 0.95) },
    uColorFrost: { value: new THREE.Color(0.92, 0.98, 1.0) },
    uColorGlow: { value: new THREE.Color(0.45, 0.86, 1.0) },
    uEnvMap: { value: getProceduralEnvTexture() },
    uEnvStrength: { value: 0.9 },
    uSunColor: { value: new THREE.Color(0.92, 0.97, 1.0) },
    uSunSpec: { value: 1.0 },
    uLightDir: { value: new THREE.Vector3(0.35, 0.82, 0.45).normalize() },
    uTime: { value: 0 },
  };
}

const FROST_CRYSTAL_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vLocalY;
  varying float vFade;
  varying float vSeed;
  void main() {
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = modelMatrix * instanceMatrix;
    #endif
    vec4 world = m * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormal = normalize(mat3(m) * normal);
    vLocalY = clamp(position.y, 0.0, 1.0);
    vFade = 1.0;
    vSeed = fract(sin(m[3][0] * 12.9898 + m[3][2] * 78.233 + m[3][1] * 37.719) * 43758.5453) * 10.0;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FROST_CRYSTAL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uScreenKey;
  uniform float uInclusions;
  uniform float uRim;
  uniform float uFade;
  uniform float uFreezeLine;
  uniform vec3  uLightDir;
  ${ICE_UNIFORMS_GLSL}
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vLocalY;
  varying float vFade;
  varying float vSeed;
  ${noiseGLSL}
  ${ICE_GLSL}

  void main() {
    if (vFade < 0.002) discard;
    // 霜线自下而上爬升：高度（局部 y*1.8）高于 uFreezeLine 的部分尚未冻结
    float localHeight = vLocalY * 1.85;
    float edgeBand = 1.0 - smoothstep(0.0, 0.14, uFreezeLine - localHeight);
    if (uFreezeLine > 0.01 && localHeight > uFreezeLine) discard;
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorld);
    if (dot(N, V) < 0.0) N = -N;

    // The key is blended toward the camera: a prism lit only by the overhead
    // sun lands its visible facets on one value and reads as a cut-out. A
    // key that sits upper-left of the view guarantees a lit face and a
    // shadow face on every crystal from every angle.
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 screenKey = normalize(-camRight * 0.6 + camUp * 0.75 + V * 0.35);
    vec3 L = normalize(mix(uLightDir, screenKey, uScreenKey));

    float NdotL = dot(N, L);
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float lambert = 0.5 + 0.5 * NdotL;
    float fres = iceFresnel(NdotV, 3.0);

    // Inclusions: frost trapped a little way inside, sampled along the view
    // so it sits behind the facet rather than on it.
    float incl = fbm3((vWorld - V * 0.04) * uInclusions + vSeed * 3.0) * 0.5 + 0.5;
    float frosted = smoothstep(0.3, 0.75, incl);

    vec3 body = mix(uColorDeep, uColorIce, 0.35 + 0.65 * lambert);
    body = mix(body, uColorFrost, frosted * 0.5);
    vec3 lit = body * lambert;
    // Light through the thin tip.
    float tip = smoothstep(0.25, 1.0, vLocalY);
    float through = pow(clamp(-NdotL * 0.5 + 0.5, 0.0, 1.0), 2.0) * tip;
    lit += uColorGlow * through * 0.5;
    vec3 refl = reflect(-V, N);
    lit += iceEnv(refl) * (0.2 + 0.8 * fres) * (1.0 - frosted * 0.5);
    lit += iceSpecular(N, V, L, 90.0);

    // A glint that twinkles per facet as the crystal turns.
    vec3 H = normalize(L + V);
    float tw = snoise(N * 5.0 + vec3(vSeed * 10.0, uTime * 1.3, -uTime * 0.7));
    vec3 glow = uSunColor * smoothstep(0.7, 0.95, tw) * pow(max(dot(N, H), 0.0), 6.0) * 1.2;
    glow += uColorGlow * fres * uRim;
    glow += uColorFrost * edgeBand * 1.4; // 霜线前沿亮白霜边

    float alpha = (0.72 + 0.28 * frosted) * vFade * uOpacity * uFade;
    gl_FragColor = vec4(lit * alpha + glow * vFade * uFade, alpha);
  }
`;

const FLOOR_VERTEX = /* glsl */ `
  uniform float uOuter;
  varying vec2 vLocal;
  varying vec3 vWorld;
  void main() {
    // A unit disc laid flat: metres from the centre come off xz, never y.
    vLocal = position.xz * uOuter;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FLOOR_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uRadius;
  uniform float uOuter;
  uniform float uFront;
  uniform float uSeed;
  uniform float uOpacity;
  uniform float uFrost;
  uniform float uFrostScale;
  uniform float uCrackScale;
  uniform float uCrackWidth;
  uniform float uCrackGlow;
  uniform float uDepth;
  uniform float uSpokes;
  uniform float uFootGlow;
  uniform float uSparkle;
  uniform float uPulse;
  uniform float uFade;
  uniform float uGlowFade;
  uniform vec3  uLightDir;
  ${ICE_UNIFORMS_GLSL}
  varying vec2 vLocal;
  varying vec3 vWorld;
  ${noiseGLSL}
  ${ICE_GLSL}

  /* Radial cracks out of the centre: the sheet failed from the point in. */
  float spokes(vec2 local, float r, float R, float count, float width, float seed) {
    float a = atan(local.y, local.x) / ICE_TAU + 0.5;
    float k = a * count;
    float cell = floor(k);
    float f = fract(k);
    float centre = 0.5 + (hash11(cell + seed) - 0.5) * 0.45 + snoise(vec3(r * 1.7, cell * 3.1, seed)) * 0.1;
    float dist = abs(f - centre) * ICE_TAU / count * r;
    float w = width * (1.4 - 0.9 * clamp(r / R, 0.0, 1.0));
    float line = 1.0 - smoothstep(0.0, max(w, 1e-3), dist);
    float reach = R * (0.6 + 0.45 * hash11(cell * 7.7 + seed));
    return line * smoothstep(0.06 * R, 0.22 * R, r) * (1.0 - smoothstep(reach - 0.25, reach, r));
  }

  void main() {
    float r = length(vLocal);
    float R = uRadius;
    if (r > uFront) discard;
    vec2 dir = vLocal / max(r, 1e-4);
    vec3 V = normalize(cameraPosition - vWorld);

    /* ---- the sheet, its ragged rim, and the hoarfrost beyond it ---- */
    float rimNoise = snoise(vec3(dir * 2.6, uSeed)) * 0.1 * R;
    float sheet = 1.0 - smoothstep(R + rimNoise - 0.1, R + rimNoise + 0.1, r);
    float reach = (r - R) / max(uOuter - R, 0.05);
    float feather = fbm3(vec3(vLocal * uFrostScale, uSeed + 3.0)) * 0.5 + 0.5;
    feather = feather * 0.7 + (ridged(vec3(vLocal * uFrostScale * 2.3, uSeed), 3) - 0.4) * 0.5;
    float frost = smoothstep(0.1, 0.75, feather - reach * 1.15) * (1.0 - sheet) * (1.0 - smoothstep(0.8, 1.0, reach));

    /* ---- the surface ---- */
    vec3 N = normalize(vec3(
      snoise(vec3(vLocal * 5.0, uSeed)) * 0.05,
      1.0,
      snoise(vec3(vLocal * 5.0 + 7.0, uSeed)) * 0.05
    ));
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fres = iceFresnel(NdotV, 3.0);
    float frosted = iceFrostPatch(vec3(vLocal, 0.0), 2.0, uSeed);

    // Clear ice lets the deep colour through; frosted ice is a pale body.
    vec3 body = mix(uColorDeep, uColorIce, 0.3 + 0.7 * frosted);
    body = mix(body, uColorFrost, frosted * 0.55);
    float lambert = 0.55 + 0.45 * max(dot(N, uLightDir), 0.0);
    vec3 lit = body * lambert;
    vec3 refl = reflect(-V, N);
    lit += iceEnv(refl) * (0.12 + 0.7 * fres) * (1.0 - frosted * 0.5);
    lit += iceSpecular(N, V, uLightDir, 110.0) * (1.0 - frosted * 0.4);

    // Glitter: tiny facets in the frost catching the sun.
    vec3 Nj = normalize(N + vec3(hash21(floor(vLocal.x * 60.0) + floor(vLocal.y * 60.0) * 131.0) - 0.5, 0.0).xzy * 0.5);
    vec3 H = normalize(uLightDir + V);
    float twinkle = 0.5 + 0.5 * sin(uTime * 3.0 + hash11(floor(vLocal.x * 60.0) * 3.7 + floor(vLocal.y * 60.0)) * 40.0);
    lit += uSunColor * pow(max(dot(Nj, H), 0.0), 60.0) * twinkle * uSparkle * (0.3 + 0.7 * frosted) * uSunSpec;

    /* ---- what is under the surface: cracks at a depth ---- */
    // The sheet has thickness. A layer a little way down is seen through
    // the surface from where the camera is, so it shifts against the top
    // as the view moves - which is the whole read of a slab rather than a
    // decal.
    vec2 deepLocal = vLocal - V.xz * (uDepth / max(V.y, 0.2));
    float id;
    float edge = iceVoronoiEdge(deepLocal * uCrackScale + uSeed, id);
    float web = 1.0 - smoothstep(0.0, uCrackWidth * uCrackScale, edge);
    web *= 0.55 + 0.45 * id;
    float rays = spokes(deepLocal, length(deepLocal), R, uSpokes, uCrackWidth, uSeed);
    float ring = 1.0 - smoothstep(0.0, uCrackWidth * 1.3, abs(length(deepLocal) - R * (0.52 + snoise(vec3(dir * 3.0, uSeed + 9.0)) * 0.05)));
    ring *= smoothstep(0.3, 0.6, hash11(floor(atan(deepLocal.y, deepLocal.x) * 3.0) + uSeed));
    float crack = max(max(web * 0.8, rays), ring * 0.7) * sheet;
    crack *= smoothstep(0.0, 0.25 * R, r);

    // And deeper still, a haze of trapped air.
    vec2 deeper = vLocal - V.xz * (uDepth * 2.2 / max(V.y, 0.2));
    float haze = smoothstep(0.35, 0.9, fbm3(vec3(deeper * 1.4, uSeed + 5.0)) * 0.5 + 0.5) * sheet;
    lit = mix(lit, uColorFrost * 0.7, haze * 0.25);

    /* ---- the cold light in it ---- */
    float pulse = 1.0 + uPulse * sin(uTime * 1.6 + r * 1.5);
    vec3 glow = uColorGlow * crack * uCrackGlow * pulse * uGlowFade;
    // Where the wall stands.
    glow += uColorGlow * exp(-pow((r - R) / 0.09, 2.0)) * uFootGlow * uGlowFade;
    // The freeze front racing outward when it lands.
    float front = exp(-pow((uFront - r) / 0.22, 2.0)) * (1.0 - smoothstep(uOuter - 0.4, uOuter, uFront));
    glow += uColorFrost * front * 2.6;

    /* ---- alpha ---- */
    float alpha = clamp(sheet * uOpacity + frost * uFrost, 0.0, 1.0);
    alpha = max(alpha, front * 0.9) * uFade;
    glow *= uFade;
    if (alpha < 0.003 && dot(glow, glow) < 1e-6) discard;
    gl_FragColor = vec4(lit * alpha + glow, alpha);
  }
`;

/** 冰晶/冰膜材质（原 GlacialMaterials.createIceCrystalMaterial 去 attribute 依赖 + uFreezeLine 爬霜） */
export function createFrostCrystalMaterial(shared, { opacity = 0.5, depthWrite = false, rim = 0.55, inclusions = 5.0, freezeLine = 3.0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uOpacity: { value: opacity },
      uScreenKey: { value: 0.58 },
      uInclusions: { value: inclusions },
      uRim: { value: rim },
      uFade: { value: 1 },
      uFreezeLine: { value: freezeLine },
    },
    vertexShader: FROST_CRYSTAL_VERTEX,
    fragmentShader: FROST_CRYSTAL_FRAGMENT,
    side: THREE.DoubleSide,
    depthWrite,
    depthTest: true,
    ...PREMULTIPLIED,
  });
}

/** 地面霜冻冰面材质（原 GlacialMaterials.createIceFloorMaterial：Voronoi 视差冰裂、霜羽边、星点闪烁） */
export function createFrostFloorMaterial(shared, { radius = 1.1, outer = 1.6, opacity = 0.76 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uRadius: { value: radius },
      uOuter: { value: outer },
      uFront: { value: outer },
      uSeed: { value: 3.7 },
      uOpacity: { value: opacity },
      uFrost: { value: 0.82 },
      uFrostScale: { value: 2.4 },
      uCrackScale: { value: 1.8 },
      uCrackWidth: { value: 0.028 },
      uCrackGlow: { value: 1.45 },
      uDepth: { value: 0.1 },
      uSpokes: { value: 11 },
      uFootGlow: { value: 0.8 },
      uSparkle: { value: 1.2 },
      uPulse: { value: 0.22 },
      uFade: { value: 1 },
      uGlowFade: { value: 1 },
    },
    vertexShader: FLOOR_VERTEX,
    fragmentShader: FLOOR_FRAGMENT,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    ...PREMULTIPLIED,
  });
}

/**
 * 竖直六棱刻面冰晶几何：底部 y=0、尖端 y≈1（归一化高度，配合 shader 尖端透光），多环非对称切面平法线。
 * 用作脚边簇生小冰晶与破冰碎块，无大尖刺扎人感。
 */
export function createUprightCrystalGeometry({ sides = 6, jitter = 0.24, seed = 11 } = {}) {
  const h11 = (x) => {
    const s = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const profile = [[0, 0.58], [0.24, 1.0], [0.55, 0.84], [0.8, 0.5]];
  const rings = profile.map(([y, r], ri) => {
    const arr = [];
    for (let i = 0; i < sides; i++) {
      const a = ((i + (ri % 2) * 0.28) / sides) * Math.PI * 2 + (h11(ri * 13 + i * 3) - 0.5) * 0.35 * jitter;
      const rr = r * (1 + (h11(ri * 7 + i * 17) - 0.5) * 0.45 * jitter);
      arr.push(new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr));
    }
    return arr;
  });
  const apex = new THREE.Vector3(0.04, 1.0, -0.02);
  const foot = new THREE.Vector3(0, -0.06, 0);
  const tris = [];
  const fan = (apexP, ring) => {
    for (let i = 0; i < ring.length; i++) tris.push([ring[i], ring[(i + 1) % ring.length], apexP, new THREE.Vector3(0, ring[0].y * 0.8, 0)]);
  };
  const band = (lo, hi) => {
    for (let i = 0; i < lo.length; i++) {
      const j = (i + 1) % lo.length;
      tris.push([lo[i], lo[j], hi[i], new THREE.Vector3(0, (lo[i].y + hi[i].y) * 0.5, 0)]);
      tris.push([lo[j], hi[j], hi[i], new THREE.Vector3(0, (lo[i].y + hi[i].y) * 0.5, 0)]);
    }
  };
  fan(foot, rings[0]); // 底扇（顺序向内，下方修正绕向）
  for (let r = 0; r < rings.length - 1; r++) band(rings[r], rings[r + 1]);
  fan(apex, rings[rings.length - 1]);

  const pos = [], norm = [];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3(), out = new THREE.Vector3();
  for (const [p0, p1, p2, ctr] of tris) {
    e1.subVectors(p1, p0); e2.subVectors(p2, p0);
    n.crossVectors(e1, e2).normalize();
    c.copy(p0).add(p1).add(p2).multiplyScalar(1 / 3);
    out.subVectors(c, ctr);
    const pts = [p0, p1, p2];
    if (n.dot(out) < 0) { pts.reverse(); n.negate(); }
    for (const v of pts) { pos.push(v.x, v.y, v.z); norm.push(n.x, n.y, n.z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.computeBoundingSphere();
  return g;
}
