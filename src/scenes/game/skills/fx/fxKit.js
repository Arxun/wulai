import * as THREE from 'three';
import { makeFxBatch } from './fxBatch';

/**
 * 技能特效的共用件：刀光着色器、贴地纹着色器、几种粒子批次。
 *
 * 所有刀光共用一个着色器程序，所有贴地纹共用另一个，运行时只改 uniform，
 * 不换材质、不改 define，所以放技能时不会再编译着色器。
 * 发光的走 ADD，尘土和碎石走普通混合，两类分开成批。
 */

export const TAU = Math.PI * 2;
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
/** x 从 a 走到 b 时，结果从 0 升到 1 */
export const ramp = (x, a, b) => clamp01((x - a) / (b - a));
export const easeOut = (x) => 1 - (1 - clamp01(x)) ** 3;
export const easeIn = (x) => clamp01(x) ** 2;
export function hash(n) {
  const x = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * 把烘焙出来的刃的轨迹（bladePaths.js）换成绕某个圆心的角度表，单位度，连续不跳变。
 * plane 'tall'：前后竖面里的仰角，0 朝前，90 朝上，圆心是 (y, z)。
 * plane 'flat'：水平面里往左偏的角，0 朝前，90 朝左，圆心是 (x, z)。
 * 只在模块加载时算一次；每帧用 sampleTrack 取值。
 */
export function bladeAngles(path, plane, a, b) {
  const count = path.length / 3;
  const track = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const rise = plane === 'tall' ? path[i * 3 + 1] - a : path[i * 3] - a;
    let degrees = Math.atan2(rise, path[i * 3 + 2] - b) * 180 / Math.PI;
    if (i > 0) degrees -= 360 * Math.round((degrees - track[i - 1]) / 360);
    track[i] = degrees;
  }
  return track;
}

/** 等间隔的表按进度 t（0..1）线性取值。 */
export function sampleTrack(track, t) {
  const at = clamp01(t) * (track.length - 1);
  const i = Math.min(track.length - 2, Math.floor(at));
  return track[i] + (track[i + 1] - track[i]) * (at - i);
}

/** 刃的轨迹按进度 t 取一个点，写进 out（Vector3）。 */
export function sampleBladePoint(path, t, out) {
  const at = clamp01(t) * (path.length / 3 - 1);
  const i = Math.min(path.length / 3 - 2, Math.floor(at));
  const k = at - i;
  const j = i * 3;
  return out.set(
    path[j] + (path[j + 3] - path[j]) * k,
    path[j + 1] + (path[j + 4] - path[j + 1]) * k,
    path[j + 2] + (path[j + 5] - path[j + 2]) * k,
  );
}

const NOISE = /* glsl */ `
  float fxHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float fxNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(fxHash(i), fxHash(i + vec2(1.0, 0.0)), f.x),
      mix(fxHash(i + vec2(0.0, 1.0)), fxHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
`;

// 六件武器各自的刀光颜色：[主色, 亮芯]
const PALETTE = {
  wood: ['#ffc45e', '#fff3cf'],
  iron: ['#8fc6ff', '#f2faff'],
  frost: ['#35c2ff', '#e2fbff'],
  ember: ['#ff6418', '#ffe9a0'],
  storm: ['#6d7cff', '#eaf2ff'],
  blood: ['#ff1846', '#ffd3df'],
  zangmen: ['#ff180c', '#ffd25a'], // 血狱·葬门：正猩红主体 + 熔金亮芯（覆盖普攻剑气、重击与打击火星）
};
const palettes = new Map();

/** 这件武器的刀光颜色。返回的 Color 是共用的，只读。 */
export function weaponPalette(id) {
  const key = Object.hasOwn(PALETTE, id) ? id : 'wood';
  let hit = palettes.get(key);
  if (!hit) {
    hit = { tint: new THREE.Color(PALETTE[key][0]), hot: new THREE.Color(PALETTE[key][1]) };
    palettes.set(key, hit);
  }
  return hit;
}

/**
 * 刀光材质。网格的 uv.x 沿着刀走过的路，uv.y 从内缘到外缘。
 *   uHead   亮头走到路上的哪里（0~1）
 *   uTail   亮头后面拖多长
 *   uErode  0 完整，1 碎光散尽
 *   uCore   亮芯在 uv.y 上的位置：月牙放在外缘 0.86，光枪和光柱放中间 0.5
 */
export function makeSlashMaterial({ core = 0.86, color = '#ffd27a', hot = '#fff6dc', flow = 3 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uHot: { value: new THREE.Color(hot) },
      uHead: { value: 0 },
      uTail: { value: 0.5 },
      uErode: { value: 0 },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uCore: { value: core },
      uFlow: { value: flow },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uHot;
      uniform float uHead;
      uniform float uTail;
      uniform float uErode;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uCore;
      uniform float uFlow;
      varying vec2 vUv;
      ${NOISE}
      void main() {
        float along = vUv.x;
        float across = vUv.y;
        float behind = uHead - along;
        float life = clamp(1.0 - behind / uTail, 0.0, 1.0);
        float sweep = smoothstep(-0.012, 0.0, behind) * pow(life, 1.35);
        float ends = smoothstep(0.0, 0.08, along) * smoothstep(1.0, 0.92, along);
        // 靠近亮头最宽，往尾巴收成一线，两端收尖：月牙的形状是在这里切出来的
        float width = mix(0.18, 1.0, pow(life, 0.55)) * ends;
        float d = across - uCore;
        float inward = smoothstep(-uCore * width, 0.0, d);
        float outward = 1.0 - smoothstep(0.0, (1.0 - uCore) * max(width, 0.3), d);
        float body = d < 0.0 ? pow(inward, 2.3) : outward;
        float core = exp(-d * d / 0.0018) * ends;
        // 细丝顺着刀走的方向拉长，往尾巴流
        float streak = fxNoise(vec2(along * 7.0 - uTime * uFlow, across * 30.0));
        float cloud = fxNoise(vec2(along * 9.0 + 3.7, across * 3.0 + uTime * 0.6));
        float grain = 0.22 + 0.78 * smoothstep(0.3, 0.8, streak);
        // 尾巴先碎
        float hold = cloud * 0.7 + life * 0.3;
        float alive = smoothstep(uErode * 1.3 - 0.3, uErode * 1.3, hold);
        // 亮头那一条是刃本身，最亮
        float edge = exp(-behind * behind / 0.0009) * step(0.0, behind) * (0.35 + 0.65 * inward);
        float alpha = (body * grain * 0.9 + core * 1.25 + edge * 0.8) * sweep * alive * uOpacity;
        // 很淡的那一片整个切掉，不然会在地上蒙一层灰
        alpha *= smoothstep(0.04, 0.26, alpha);
        vec3 color = mix(uColor, uHot, clamp(core + edge + body * body * 0.45, 0.0, 1.0));
        gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
}

/** 每帧只改这几个数。opacity 为 0 时调用方应当把网格藏起来。 */
export function driveSlash(material, head, tail, erode, opacity, time) {
  const u = material.uniforms;
  u.uHead.value = head;
  u.uTail.value = tail;
  u.uErode.value = erode;
  u.uOpacity.value = opacity;
  u.uTime.value = time;
}

export function tintSlash(material, palette) {
  material.uniforms.uColor.value.copy(palette.tint);
  material.uniforms.uHot.value.copy(palette.hot);
}

/**
 * 弧形刀光的网格，圆心在原点。from / to 是弧度。
 *   flat  躺在水平面里，角度从正前方（+Z）往左（+X）量
 *   tall  立在前后的竖直面里，角度从正前方往上量，过 90° 到身后
 *   face  立着正对前方的圆环
 */
export function makeArcGeometry({ inner, outer, from, to, segs = 40, plane = 'flat' }) {
  const positions = [];
  const uvs = [];
  const index = [];
  for (let i = 0; i <= segs; i += 1) {
    const u = i / segs;
    const a = from + (to - from) * u;
    const s = Math.sin(a);
    const c = Math.cos(a);
    for (const [r, v] of [[inner, 0], [outer, 1]]) {
      if (plane === 'tall') positions.push(0, s * r, c * r);
      else if (plane === 'face') positions.push(c * r, s * r, 0);
      else positions.push(s * r, 0, c * r);
      uvs.push(u, v);
    }
  }
  for (let i = 0; i < segs; i += 1) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  return geo;
}

/** 光枪 / 光柱：两片十字交叉的长条，从原点沿 +Z 伸出去，从哪边看都有宽度。 */
export function makeLanceGeometry(length, width) {
  const positions = [];
  const uvs = [];
  const index = [];
  const segs = 6;
  for (const upright of [false, true]) {
    const base = positions.length / 3;
    for (let i = 0; i <= segs; i += 1) {
      const u = i / segs;
      for (const [side, v] of [[-1, 0], [1, 1]]) {
        if (upright) positions.push(0, side * width, u * length);
        else positions.push(side * width, 0, u * length);
        uvs.push(u, v);
      }
    }
    for (let i = 0; i < segs; i += 1) {
      const a = base + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  return geo;
}

/**
 * 贴地纹材质：冲击环、放射地裂、法阵，画在一张铺在地上的网格里。
 * 网格的 aP 是 -1~1 的平面坐标，+Y 一侧是出招的正前方。
 *   uRing / uRing2  x 半径  y 环宽  z 亮度  w 边缘起伏
 *   uCrack          x 裂到多远  y 亮度  z 只画正前方多大的扇面（弧度，>π 是整圈） w 裂几条
 *   uSeal           x 从圆心展开到哪  y 亮度  z 转角  w 法阵半径
 */
export function makeGroundMaterial({ color = '#ffb347', hot = '#fff1c4' } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uHot: { value: new THREE.Color(hot) },
      uRing: { value: new THREE.Vector4(0, 0.1, 0, 0) },
      uRing2: { value: new THREE.Vector4(0, 0.1, 0, 0) },
      uCrack: { value: new THREE.Vector4(0, 0, 4, 9) },
      uSeal: { value: new THREE.Vector4(0, 0, 0, 0.4) },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aP;
      varying vec2 vP;
      void main() {
        vP = aP;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uHot;
      uniform vec4 uRing;
      uniform vec4 uRing2;
      uniform vec4 uCrack;
      uniform vec4 uSeal;
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vP;
      ${NOISE}
      float stroke(float d, float w) {
        return 1.0 - smoothstep(w * 0.35, w, abs(d));
      }
      float shockRing(float r, float theta, vec4 k) {
        if (k.z <= 0.001) return 0.0;
        float jag = (fxNoise(vec2(theta * 6.0, k.x * 11.0)) - 0.5) * k.w;
        float d = r - (k.x + jag);
        float front = 1.0 - smoothstep(0.0, k.y * 0.16, d);
        float wake = smoothstep(-k.y, 0.0, d);
        float shape = d > 0.0 ? front : wake * wake;
        float grain = 0.5 + 0.5 * fxNoise(vec2(theta * 16.0, r * 7.0 - uTime * 2.4));
        return shape * grain * k.z;
      }
      float polygon(float r, float theta, float sides, float radius) {
        float seg = 6.2831853 / sides;
        float a = mod(theta, seg) - seg * 0.5;
        float d = r * cos(a) - radius * cos(seg * 0.5);
        return stroke(d, 0.016) * step(r, radius + 0.03);
      }
      void main() {
        float r = length(vP);
        if (r > 1.0) discard;
        float theta = atan(vP.x, vP.y);
        float glow = shockRing(r, theta, uRing) + shockRing(r, theta, uRing2);
        float heat = 0.0;

        if (uCrack.y > 0.001) {
          float seg = 6.2831853 / uCrack.w;
          float slot = theta / seg + 0.5;
          float cell = mod(floor(slot), uCrack.w);
          float off = (fract(slot) - 0.5) * seg;
          float lean = (fxHash(vec2(cell, 7.0)) - 0.5) * seg * 0.5;
          float wobble = (fxNoise(vec2(r * 9.0 + cell * 3.1, cell)) - 0.5) * 0.34
            + (fxNoise(vec2(r * 34.0, cell * 1.7)) - 0.5) * 0.07;
          float d = abs(off - lean - wobble * (0.3 + r)) * r;
          float reach = uCrack.x * (0.5 + 0.5 * fxHash(vec2(cell, 3.0)));
          float tip = 1.0 - smoothstep(reach * 0.8, reach, r);
          float w = mix(0.03, 0.006, clamp(r / max(reach, 0.001), 0.0, 1.0));
          float fan = 1.0 - smoothstep(uCrack.z - 0.3, uCrack.z, abs(theta));
          float line = (1.0 - smoothstep(w * 0.3, w, d)) * tip * fan;
          float halo = (1.0 - smoothstep(w, w * 7.0, d)) * tip * fan;
          float pulse = 0.75 + 0.25 * fxNoise(vec2(r * 12.0 - uTime * 3.0, cell));
          glow += (line + halo * 0.22) * uCrack.y * pulse;
          heat += line * uCrack.y;
        }

        if (uSeal.y > 0.001) {
          float q = r / uSeal.w;
          if (q < 1.03) {
            float mark = stroke(q - 0.985, 0.022) + stroke(q - 0.80, 0.014) + stroke(q - 0.60, 0.012)
              + stroke(q - 0.30, 0.012);
            float band = (q - 0.82) / 0.145;
            if (band > 0.0 && band < 1.0) {
              vec2 g = vec2((theta + uSeal.z) / 6.2831853 * 40.0, band);
              vec2 f = fract(g);
              float h = fxHash(vec2(mod(floor(g.x), 40.0), 1.0));
              float glyph = step(0.3, h) * stroke(f.x - 0.5, 0.16) * step(0.14, f.y) * step(f.y, 0.86);
              glyph += step(h, 0.72) * stroke(f.y - 0.25 - 0.5 * fract(h * 7.0), 0.16) * step(0.16, f.x) * step(f.x, 0.84);
              glyph += step(0.55, fract(h * 13.0)) * stroke(f.x - f.y, 0.14) * step(0.2, f.x) * step(f.x, 0.8);
              mark += min(glyph, 1.0) * 0.85;
            }
            float turn = theta - uSeal.z * 1.6;
            mark += polygon(q, turn, 3.0, 0.60) + polygon(q, turn + 1.0471976, 3.0, 0.60);
            mark += polygon(q, theta + uSeal.z * 2.4, 4.0, 0.30) * 0.8;
            mark += (1.0 - smoothstep(0.0, 0.3, q)) * 0.35;
            float shown = 1.0 - smoothstep(uSeal.x - 0.08, uSeal.x, q);
            float breathe = 0.82 + 0.18 * sin(uTime * 5.0 - q * 9.0);
            glow += min(mark, 1.4) * shown * uSeal.y * breathe;
            heat += stroke(q - uSeal.x, 0.05) * step(uSeal.x, 1.02) * uSeal.y;
          }
        }

        float rim = 1.0 - smoothstep(0.93, 1.0, r);
        vec3 color = mix(uColor, uHot, clamp(heat + glow * 0.25, 0.0, 1.0));
        gl_FragColor = vec4(color, clamp(glow, 0.0, 1.0) * rim * uOpacity);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
}

/** 一张 n×n 格的贴地网格。顶点位置在 drapeDecal 里按地面重写，网格本身放在世界原点。 */
export function makeDecalGeometry(n) {
  const count = (n + 1) * (n + 1);
  const plane = new Float32Array(count * 2);
  const index = [];
  for (let j = 0; j <= n; j += 1) {
    for (let i = 0; i <= n; i += 1) {
      const k = j * (n + 1) + i;
      plane[k * 2] = (i / n) * 2 - 1;
      plane[k * 2 + 1] = (j / n) * 2 - 1;
    }
  }
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const a = j * (n + 1) + i;
      const b = a + n + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', position);
  geo.setAttribute('aP', new THREE.BufferAttribute(plane, 2));
  geo.setIndex(index);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
  return geo;
}

/**
 * 把贴地网格铺到 (cx, cz) 周围 radius 米的地面上，正前方是 yaw。
 * heightAt 每个顶点调一次，只在落点定下来的那一帧做。
 */
export function drapeDecal(geo, cx, cz, radius, yaw, heightAt, lift = 0.1) {
  const pos = geo.attributes.position;
  const plane = geo.attributes.aP.array;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  for (let i = 0; i < pos.count; i += 1) {
    const lx = plane[i * 2] * radius;
    const lz = plane[i * 2 + 1] * radius;
    const x = cx + lx * cos + lz * sin;
    const z = cz - lx * sin + lz * cos;
    pos.setXYZ(i, x, heightAt(x, z) + lift, z);
  }
  pos.needsUpdate = true;
  geo.boundingSphere.center.set(cx, heightAt(cx, cz), cz);
  geo.boundingSphere.radius = radius * 1.6;
}

function addMaterial(extra) {
  return new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
    ...extra,
  });
}

let softDot = null;
/** 一张柔边圆点贴图，所有光点和尘团共用。 */
export function softDotTexture() {
  if (softDot) return softDot;
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = ((x + 0.5) * 2) / size - 1;
      const v = ((y + 0.5) * 2) / size - 1;
      const k = (y * size + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = 255;
      data[k + 3] = Math.round(255 * clamp01(1 - Math.hypot(u, v)) ** 1.8);
    }
  }
  softDot = new THREE.DataTexture(data, size, size);
  softDot.colorSpace = THREE.SRGBColorSpace;
  softDot.magFilter = softDot.minFilter = THREE.LinearFilter;
  softDot.needsUpdate = true;
  return softDot;
}

/** 火星：两头尖的细长条，沿自身 +Z 拉长。摆的时候用 aimAlong 对准飞的方向。 */
export function makeSparkBatch(colors) {
  const geo = new THREE.OctahedronGeometry(1, 0);
  geo.scale(0.5, 0.5, 1);
  const batch = makeFxBatch(geo, addMaterial(), colors, { opacity: 0 });
  batch.mesh.count = 0;
  return batch;
}

/** 光点：朝镜头的柔边小片，ADD。 */
export function makeMoteBatch(colors) {
  const batch = makeFxBatch(new THREE.PlaneGeometry(1, 1), addMaterial({ map: softDotTexture() }), colors, { opacity: 0 });
  batch.mesh.count = 0;
  return batch;
}

/** 尘团：朝镜头的柔边片，普通混合，不发光。 */
export function makeDustBatch(colors) {
  const material = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    map: softDotTexture(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const batch = makeFxBatch(new THREE.PlaneGeometry(1, 1), material, colors, { opacity: 0 });
  batch.mesh.count = 0;
  return batch;
}

/** 碎石：受光的小四面体，不透明，靠缩小退场。 */
export function makeRockBatch(colors, geometry = new THREE.TetrahedronGeometry(1)) {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0.02, flatShading: true });
  const batch = makeFxBatch(geometry, material, colors, { alpha: false });
  batch.mesh.count = 0;
  return batch;
}

/** 整批粒子换成这件武器的颜色：每 every 颗里一颗用亮芯色，其余用主色。 */
export function paintBatch(batch, palette, every = 3) {
  const { mesh } = batch;
  for (let i = 0; i < batch.items.length; i += 1) mesh.setColorAt(i, i % every === 0 ? palette.hot : palette.tint);
  mesh.instanceColor.needsUpdate = true;
}

export function disposeBatch(batch) {
  batch.mesh.geometry.dispose();
  batch.mesh.material.dispose();
  batch.mesh.dispose();
}

const AXIS_Z = new THREE.Vector3(0, 0, 1);
const aim = new THREE.Vector3();

/** 把一颗粒子的 +Z 对准 (dx, dy, dz)。方向不必归一。 */
export function aimAlong(item, dx, dy, dz) {
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return;
  aim.set(dx / len, dy / len, dz / len);
  item.quaternion.setFromUnitVectors(AXIS_Z, aim);
}

/**
 * 招式时钟。出招期间时间跟着招式进度走；招式结束后自己再走 linger 秒，
 * 让碎光和尘土有时间散掉。暂停时两头都不动，方便停在某一帧看。
 */
export function makeFxClock(linger = 0.35) {
  return { id: '', t: 0, over: 0, live: false, linger };
}

/** @returns 这一帧是不是刚换了一招（或同一招重新起手） */
export function tickFxClock(clock, id, seconds, dt, paused = false) {
  if (id) {
    const fresh = clock.id !== id || !clock.live || clock.over > 0 || seconds < clock.t - 0.03;
    clock.id = id;
    clock.t = seconds;
    clock.over = 0;
    clock.live = true;
    return fresh;
  }
  if (clock.live && !paused) {
    clock.t += dt;
    clock.over += dt;
    if (clock.over >= clock.linger) clock.live = false;
  }
  return false;
}
