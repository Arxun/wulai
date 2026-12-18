import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { world } from '../../stores/combatStore';

/**
 * 一条会流的溪水。
 *
 * points    [[x, z, 半宽?], ...]，**上游在前、下游在后**，世界坐标，单位米。
 *           和这张图 heightfield 里挖溪床用的是同一份点。
 * width     某个点没写半宽时用它。是**半宽**：水面中线到一侧床底边的距离
 * heightAt  看得见的地面高度 (x, z) => y。要传不含桥面的那一个，水才从桥下过
 * lift      水面比溪床中线高多少，默认 0.28
 * margin    水带比床底再宽出多少，好伸到岸坡底下，默认 0.9
 * step      沿流向每多少米一段，默认 2；总段数不超过 maxSegments（120）
 * color / shallow / foam / opacity / speed  水色、浅水色、水花色、不透明度、流速倍率
 *
 * 水面在横向是平的，高度取溪床中线加 lift，并且只往下游降不往回升，
 * 所以床底有小起伏的地方会积成一小洼。岸线不是画出来的：
 * 每个顶点记着这里水有多深，深度到 0 的地方透明，正好落在岸坡上。
 * 床底陡的地方（跌水）自动变快、变白，不用另外传参数。
 *
 * 动画只有一个 uTime，world.paused 时停；几何建一次，卸图时连材质一起释放。
 *
 *   <Stream points={CREEK} heightAt={groundHeight} />
 */

const VERT = /* glsl */ `
attribute float aDepth;
attribute float aFall;
uniform float uTime;
uniform float uSpeed;
varying vec2 vFlow;
varying float vDepth;
varying float vFall;
#include <common>
#include <fog_pars_vertex>
void main() {
  vFlow = uv;
  vDepth = aDepth;
  vFall = aFall;
  vec3 p = position;
  float t = uTime * uSpeed;
  p.y += (sin(uv.y * 2.4 - t * 2.2) * 0.02 + sin(uv.y * 5.1 + uv.x * 3.0 - t * 3.1) * 0.012) * (1.0 - aFall * 0.6);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uSpeed;
uniform float uOpacity;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFoam;
varying vec2 vFlow;
varying float vDepth;
varying float vFall;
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

void main() {
  float t = uTime * uSpeed;
  float rush = 1.0 + vFall * 2.4;
  // 两层沿流向错速滚动的波纹，加一层拉长的水线
  float n1 = vnoise(vec2(vFlow.x * 1.3, (vFlow.y - t * 1.1 * rush) * 0.6));
  float n2 = vnoise(vec2(vFlow.x * 2.9 + 7.3, (vFlow.y - t * 1.9 * rush) * 1.25));
  float streak = vnoise(vec2(vFlow.x * 4.2 + 3.1, (vFlow.y - t * 1.5 * rush) * 0.3));
  float flow = n1 * 0.6 + n2 * 0.4;

  float shore = smoothstep(0.0, 0.16, vDepth);
  float shallow = 1.0 - smoothstep(0.04, 0.42, vDepth);

  vec3 col = mix(uDeep, uShallow, clamp(shallow * 0.75 + flow * 0.3, 0.0, 1.0));
  float foam = smoothstep(0.62, 0.9, flow + shallow * 0.3 + vFall * 0.55);
  foam = max(foam * (0.3 + vFall), smoothstep(0.66, 0.9, streak) * 0.3);
  foam = clamp(foam, 0.0, 1.0);
  col = mix(col, uFoam, foam);

  float alpha = shore * mix(uOpacity, 1.0, clamp(foam + vFall * 0.5, 0.0, 1.0));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const ACROSS = 6;

/** 沿折线等距取样。返回每个截面的中心、切向、半宽和沿程长度。 */
function sampleLine(points, width, step, maxSegments) {
  const lens = [0];
  for (let i = 1; i < points.length; i++) {
    lens.push(lens[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const total = lens[lens.length - 1];
  const count = Math.max(2, Math.min(maxSegments, Math.ceil(total / step)));
  const rows = [];
  let seg = 0;
  for (let k = 0; k <= count; k++) {
    const d = (total * k) / count;
    while (seg < points.length - 2 && lens[seg + 1] < d) seg++;
    const a = points[seg];
    const b = points[seg + 1];
    const span = Math.max(1e-6, lens[seg + 1] - lens[seg]);
    const t = (d - lens[seg]) / span;
    const wa = a[2] ?? width;
    const wb = b[2] ?? width;
    rows.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, half: wa + (wb - wa) * t, d });
  }
  for (let k = 0; k < rows.length; k++) {
    const p = rows[Math.max(0, k - 1)];
    const n = rows[Math.min(rows.length - 1, k + 1)];
    const len = Math.max(1e-6, Math.hypot(n.x - p.x, n.z - p.z));
    rows[k].tx = (n.x - p.x) / len;
    rows[k].tz = (n.z - p.z) / len;
  }
  return rows;
}

export function buildStreamGeometry({ points, width = 1, heightAt, lift = 0.28, margin = 0.9, step = 2, maxSegments = 120 }) {
  const rows = sampleLine(points, width, step, maxSegments);
  // 水面只降不升：床底鼓起来的地方水就深一点
  let level = Infinity;
  for (let k = 0; k < rows.length; k++) {
    level = Math.min(level, heightAt(rows[k].x, rows[k].z) + lift);
    rows[k].y = level;
  }
  // 两头各多伸一个截面，盖住泉眼和尽头水洼的圆头
  const head = rows[0];
  const tail = rows[rows.length - 1];
  const hr = head.half + margin;
  const tr = tail.half + margin;
  rows.unshift({ ...head, x: head.x - head.tx * hr, z: head.z - head.tz * hr, d: head.d - hr });
  rows.push({ ...tail, x: tail.x + tail.tx * tr, z: tail.z + tail.tz * tr, d: tail.d + tr });

  const n = rows.length;
  const cols = ACROSS + 1;
  const pos = new Float32Array(n * cols * 3);
  const uv = new Float32Array(n * cols * 2);
  const depth = new Float32Array(n * cols);
  const fall = new Float32Array(n * cols);
  for (let k = 0; k < n; k++) {
    const r = rows[k];
    const prev = rows[Math.max(0, k - 1)];
    const next = rows[Math.min(n - 1, k + 1)];
    const run = Math.max(1e-6, next.d - prev.d);
    const drop = Math.min(1, Math.max(0, ((prev.y - next.y) / run - 0.12) / 0.5));
    const reach = r.half + margin;
    for (let j = 0; j < cols; j++) {
      const s = (j / ACROSS) * 2 - 1;
      const x = r.x - r.tz * s * reach;
      const z = r.z + r.tx * s * reach;
      const o = k * cols + j;
      pos[o * 3] = x;
      pos[o * 3 + 1] = r.y;
      pos[o * 3 + 2] = z;
      uv[o * 2] = s * reach;
      uv[o * 2 + 1] = r.d;
      // 水带最外一圈压到 0：两头和漫过岸的地方都淡掉，不留一刀切的边
      const deep = r.y - heightAt(x, z);
      depth[o] = k === 0 || k === n - 1 || j === 0 || j === ACROSS ? Math.min(deep, 0) : deep;
      fall[o] = drop;
    }
  }
  const index = new Uint16Array((n - 1) * ACROSS * 6);
  let i = 0;
  for (let k = 0; k < n - 1; k++) {
    for (let j = 0; j < ACROSS; j++) {
      const a = k * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      index[i++] = a;
      index[i++] = c;
      index[i++] = b;
      index[i++] = b;
      index[i++] = c;
      index[i++] = d;
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
  geom.setAttribute('aFall', new THREE.BufferAttribute(fall, 1));
  geom.setIndex(new THREE.BufferAttribute(index, 1));
  geom.computeBoundingSphere();
  return geom;
}

export default function Stream({
  points,
  width = 1,
  heightAt,
  lift = 0.28,
  margin = 0.9,
  step = 2,
  maxSegments = 120,
  color = '#6f8b8f',
  shallow = '#a9bcba',
  foam = '#eef3f1',
  opacity = 0.8,
  speed = 1,
}) {
  const geometry = useMemo(
    () => buildStreamGeometry({ points, width, heightAt, lift, margin, step, maxSegments }),
    [points, width, heightAt, lift, margin, step, maxSegments],
  );
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
          uTime: { value: 0 },
          uSpeed: { value: speed },
          uOpacity: { value: opacity },
          uDeep: { value: new THREE.Color(color) },
          uShallow: { value: new THREE.Color(shallow) },
          uFoam: { value: new THREE.Color(foam) },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true,
      }),
    [color, shallow, foam, opacity, speed],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, dt) => {
    if (world.paused) return;
    material.uniforms.uTime.value += Math.min(dt, 0.05);
  });
  return <mesh geometry={geometry} material={material} renderOrder={1} />;
}
