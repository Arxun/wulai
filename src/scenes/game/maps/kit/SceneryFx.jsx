import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Vendor } from './MarketKit';

/** 生成一张柔和的径向渐变贴图（发光池、雾团、水光）。 */
const texCache = new Map();
function radialTexture(kind = 'glow') {
  if (texCache.has(kind)) return texCache.get(kind);
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (kind === 'mist') {
    grd.addColorStop(0, 'rgba(255,255,255,0.62)');
    grd.addColorStop(0.42, 'rgba(255,255,255,0.26)');
    grd.addColorStop(0.78, 'rgba(255,255,255,0.07)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.75, 'rgba(255,255,255,0.12)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
  }
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  texCache.set(kind, tex);
  return tex;
}

function rng(seed) {
  let k = (seed * 9301 + 49297) >>> 0;
  return () => {
    k = (k * 1664525 + 1013904223) >>> 0;
    return k / 4294967296;
  };
}

/** 贴着云面慢慢流过去的雾团。横向大软片，会漂、会轻轻转。 */
export function MistDrift({
  center = [0, 20], rx = 78, rz = 88,
  yMin = 2.5, yMax = 4.3, count = 15, seed = 1,
  color = '#b7c5d0', opacity = 0.22,
}) {
  const ref = useRef();
  const items = useMemo(() => {
    const rnd = rng(seed);
    return Array.from({ length: count }, () => {
      const a = rnd() * Math.PI * 2;
      const rad = 0.7 + rnd() * 0.34;
      return {
        x: center[0] + Math.cos(a) * rx * rad,
        z: center[1] + Math.sin(a) * rz * rad,
        y: yMin + rnd() * (yMax - yMin),
        size: 15 + rnd() * 20,
        rot: rnd() * Math.PI * 2,
        ph: rnd() * Math.PI * 2,
        sp: 0.16 + rnd() * 0.22,
        amp: 3 + rnd() * 5,
      };
    });
  }, [center[0], center[1], rx, rz, yMin, yMax, count, seed]);
  const texture = useMemo(() => radialTexture('mist'), []);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    map: texture, color, transparent: true, opacity,
    depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
  }), [texture, color, opacity]);
  useEffect(() => () => { mat.dispose(); geo.dispose(); }, [mat, geo]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(
        it.x + Math.sin(t * it.sp + it.ph) * it.amp,
        it.y + Math.sin(t * 0.28 + it.ph * 1.7) * 0.35,
        it.z + Math.cos(t * it.sp * 0.8 + it.ph) * it.amp,
      );
      dummy.rotation.set(-Math.PI / 2, 0, it.rot + t * 0.015);
      dummy.scale.set(it.size, it.size * 0.68, 1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geo, null, count]} frustumCulled={false}>
      <primitive object={mat} attach="material" />
    </instancedMesh>
  );
}

/**
 * 挂在裂口前的雾幕：两片竖着的薄雾，向两边慢慢让开一道缝，再慢慢合上。
 * 村口石阶断口 / 村后小坡都用它，不挡路也不进碰撞。
 */
export function MistCurtain({
  x = 0, z = 0, y = 0, width = 11, height = 5.2,
  color = '#e4dfd2', opacity = 0.4, open = 1.6, seed = 1,
}) {
  const panels = useRef([]);
  const texture = useMemo(() => radialTexture('mist'), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  }), [texture, color, opacity]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const part = open * (0.4 + 0.6 * Math.sin(t * 0.16 + seed * 1.7));
    for (let i = 0; i < panels.current.length; i++) {
      const m = panels.current[i];
      if (!m) continue;
      const side = i === 0 ? -1 : 1;
      const drift = Math.sin(t * 0.24 + seed + i * 2.1) * 0.3;
      m.position.set(
        x + side * (width * 0.24 + part) + drift,
        y + height * 0.5 + Math.sin(t * 0.3 + seed + i) * 0.08,
        z + (i ? 0.12 : -0.12),
      );
      m.scale.set(width * 0.6, height, 1);
    }
    mat.opacity = opacity * (0.82 + 0.18 * Math.sin(t * 0.22 + seed));
  });
  return (
    <group>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(el) => { panels.current[i] = el; }} material={mat}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      ))}
    </group>
  );
}

/** 云面上的反光/月色光斑。 */
function GlowPatch({ p, y }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    map: radialTexture('glow'),
    color: p.color,
    transparent: true,
    opacity: p.opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }), [p.color, p.opacity]);
  useEffect(() => () => mat.dispose(), [mat]);
  const mesh = useRef();
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const t = clock.elapsedTime;
    mat.opacity = p.opacity * (0.82 + 0.18 * Math.sin(t * (p.speed ?? 0.35) + (p.phase ?? 0)));
    mesh.current.scale.x = p.rx * 2 * (1 + Math.sin(t * 0.22 + (p.phase ?? 0)) * 0.03);
  });
  return (
    <mesh ref={mesh} position={[p.x, y + (p.dy ?? 0), p.z]} rotation={[-Math.PI / 2, 0, p.rot ?? 0]} scale={[p.rx * 2, p.rz * 2, 1]}>
      <planeGeometry args={[1, 1]} />
      <primitive object={mat} attach="material" />
    </mesh>
  );
}

/** 云海上的倒影 / 灯光晕。patches: [{x,z,rx,rz,color,opacity,phase,speed}] */
export function CloudGlow({ y, patches = [] }) {
  return (
    <group>
      {patches.map((p, i) => <GlowPatch key={i} p={p} y={y} />)}
    </group>
  );
}

/** 木栈面上的暖灯光池（灯笼串下面淡淡的一层暖光）。 */
export function WarmPools({ lines, y, depth = 5.4, color = '#ff9a4d', opacity = 0.15 }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    map: radialTexture('glow'),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }), [color, opacity]);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  useEffect(() => () => {
    mat.dispose();
    geo.dispose();
  }, [mat, geo]);
  useFrame(({ clock }) => {
    mat.opacity = opacity * (0.86 + 0.14 * Math.sin(clock.elapsedTime * 1.7));
  });
  const pools = useMemo(() => lines.map((l) => {
    const dx = l.x2 - l.x1;
    const dz = l.z2 - l.z1;
    return {
      x: (l.x1 + l.x2) / 2,
      z: (l.z1 + l.z2) / 2,
      w: Math.max(5.5, Math.min(18, Math.hypot(dx, dz) * 1.0)),
    };
  }), [lines]);
  // 同 geo 同 mat 的光池用单个 InstancedMesh 画完（40 draw -> 1 draw）；AdditiveBlending 顺序无关画面不变
  const ref = useRef(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < pools.length; i++) {
      const p = pools[i];
      dummy.position.set(p.x, y, p.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(p.w, depth, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere?.();
  }, [pools, y, depth, dummy]);
  return <instancedMesh ref={ref} args={[geo, mat, pools.length]} />;
}

/* ---------------- 浮空岛 ---------------- */
function isleGeometry(seed) {
  const h = 3.8;
  const geo = new THREE.CylinderGeometry(4.4, 0.65, h, 7, 3, false).toNonIndexed();
  geo.translate(0, -h / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y + h) / h; // 0 底 1 顶
    const ang = Math.atan2(z, x);
    const j = 1 + (1 - t) * 0.17 * Math.sin(ang * 3 + seed * 1.7 + y * 0.9) + 0.06 * Math.sin(ang * 5 + y * 2.1 + seed);
    pos.setXYZ(i, x * j, y + (1 - t) * 0.28 * Math.sin(ang * 2 + seed), z * j);
  }
  const col = new Float32Array(pos.count * 3);
  const grass = new THREE.Color('#5a6a4d');
  const moss = new THREE.Color('#4d5e45');
  const rock = new THREE.Color('#6c6b63');
  const deep = new THREE.Color('#454a4f');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y + h) / h));
    const c = new THREE.Color();
    if (t > 0.86) c.copy(grass).lerp(moss, (Math.sin(pos.getX(i) * 0.9 + seed) + 1) * 0.25);
    else if (t > 0.25) c.copy(rock).lerp(deep, 1 - t);
    else c.copy(deep);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

function Isle({ x, y, z, size = 1, top = null, topScale = 0.6, topYaw = 0, yaw = 0, phase = 0, seed = 1 }) {
  const group = useRef();
  const geo = useMemo(() => isleGeometry(seed), [seed]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.elapsedTime;
    group.current.position.y = y + Math.sin(t * 0.30 + phase) * 0.65;
    group.current.rotation.y = yaw + Math.sin(t * 0.06 + phase) * 0.06;
  });
  return (
    <group ref={group} position={[x, y, z]} rotation={[0, yaw, 0]}>
      <mesh geometry={geo} scale={[size, size * 1.05, size]} castShadow={false} receiveShadow={false}>
        <meshStandardMaterial vertexColors flatShading roughness={1} metalness={0} />
      </mesh>
      {top ? (
        <Vendor id={top} x={0} z={0} y={-0.04} yaw={topYaw} scale={topScale} noShadow />
      ) : null}
    </group>
  );
}

/** 云海上的浮空岛群：只能远看，去不了。 */
export function FloatingIsles({ isles = [] }) {
  return (
    <Suspense fallback={null}>
      {isles.map((it, i) => <Isle key={i} {...it} seed={it.seed ?? i + 3} />)}
    </Suspense>
  );
}

/* ---------------- 飞鸟 ---------------- */
/** 远处盘旋的鸟群。夜里是剪影，白天是山雀。 */
export function BirdFlock({
  count = 8, center = [0, 20], rx = 55, rz = 68, y = 30, seed = 1,
  color = '#0f141a', size = 0.85, speed = 0.09,
}) {
  const mesh = useRef();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    // 一只小纸鸟：两片三角翼 + 中间细身
    const v = new Float32Array([
      0, 0, 0.55, -1.05, 0.16, -0.26, 0, 0, -0.36,
      0, 0, 0.55, 0, 0, -0.36, 1.05, 0.16, -0.26,
      0, 0.05, 0.42, -0.12, 0, -0.3, 0.12, 0, -0.3,
    ]);
    g.setAttribute('position', new THREE.BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  const items = useMemo(() => {
    const rnd = rng(seed);
    return Array.from({ length: count }, () => ({
      ph: rnd() * Math.PI * 2,
      r: 0.72 + rnd() * 0.34,
      y: (rnd() - 0.5) * 6,
      sz: 0.7 + rnd() * 0.55,
      dir: rnd() > 0.35 ? 1 : -1,
      wob: rnd() * Math.PI * 2,
    }));
  }, [count, seed]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const a = t * speed * it.dir + it.ph;
      const x = center[0] + Math.cos(a) * rx * it.r;
      const z = center[1] + Math.sin(a) * rz * it.r;
      const yy = y + it.y + Math.sin(t * 0.8 + it.wob) * 1.4;
      const tx = -Math.sin(a) * rx * it.dir;
      const tz = Math.cos(a) * rz * it.dir;
      dummy.position.set(x, yy, z);
      dummy.rotation.set(0, Math.atan2(tx, tz), Math.sin(t * 3.4 + it.ph) * 0.35);
      const sc = size * it.sz;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[geo, null, count]} frustumCulled={false}>
      <meshBasicMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.92} fog />
    </instancedMesh>
  );
}

/* ---------------- 山泉池 ---------------- */
const POOL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const POOL_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uShallow;
varying vec2 vUv;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 p = (vUv - 0.5) * vec2(7.0, 5.0);
  float t = uTime;
  float ripples = sin(length(p) * 11.0 - t * 2.0 + sin(p.x * 3.1 + t) * 0.9) * 0.5 + 0.5;
  float n = vn(p * 1.3 + vec2(t * 0.10, -t * 0.08));
  vec3 col = mix(uDeep, uShallow, smoothstep(0.18, 0.82, n * 0.62 + ripples * 0.38));
  col += vec3(0.65, 0.78, 0.8) * pow(ripples, 7.0) * 0.35;
  float edge = smoothstep(0.5, 0.36, length(vUv - 0.5));
  gl_FragColor = vec4(col, 0.86 * edge);
}
`;

export function SpringPool({ x, z, rx = 2.4, rz = 1.9, y, deep = '#213d40', shallow = '#6f9a98' }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: POOL_VERT,
    fragmentShader: POOL_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }), [deep, shallow]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => {
    mat.uniforms.uTime.value += Math.min(dt, 0.05);
  });
  const geo = useMemo(() => new THREE.CircleGeometry(1, 30), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group position={[x, y, z]}>
      <mesh geometry={geo} material={mat} rotation={[-Math.PI / 2, 0, 0]} scale={[rx, rz, 1]} position={[0, 0.045, 0]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} scale={[rx * 1.04, rz * 1.04, 1]}>
        <torusGeometry args={[1, 0.085, 6, 26]} />
        <meshStandardMaterial color="#78756c" roughness={0.96} flatShading />
      </mesh>
    </group>
  );
}

/** 屋顶升起来的一缕炊烟。 */
export function SmokePlume({
  x, y, z, count = 6, height = 4.6, spread = 1.1, scale = 1.0, opacity = 0.2,
  color = '#cfc9bd', seed = 1, driftX = 0.9, driftZ = -0.4,
}) {
  const sprites = useRef([]);
  const items = useMemo(() => {
    const rnd = rng(seed);
    return Array.from({ length: count }, (_, i) => ({
      phase: i / count + rnd() * 0.06,
      ox: (rnd() - 0.5) * spread,
      oz: (rnd() - 0.5) * spread,
      wob: rnd() * Math.PI * 2,
      sz: 0.75 + rnd() * 0.55,
      speed: 0.13 + rnd() * 0.03,
    }));
  }, [count, spread, seed]);
  const mats = useMemo(() => items.map(() => new THREE.SpriteMaterial({
    map: radialTexture('mist'),
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  })), [items, color]);
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const sp = sprites.current[i];
      if (!sp) continue;
      const k = (t * it.speed + it.phase) % 1;
      const sway = Math.sin(t * 0.5 + it.wob) * 0.45 * k;
      sp.position.set(
        x + it.ox + driftX * k + sway,
        y + height * k,
        z + it.oz + driftZ * k + Math.cos(t * 0.42 + it.wob) * 0.35 * k,
      );
      const grow = (0.45 + k * 1.7) * it.sz * scale;
      sp.scale.set(grow, grow, 1);
      mats[i].opacity = opacity * Math.min(1, k / 0.14) * (1 - k) ** 1.15;
    }
  });
  return (
    <group>
      {mats.map((mat, i) => (
        <sprite key={i} ref={(el) => { sprites.current[i] = el; }} position={[x, y, z]}>
          <primitive object={mat} attach="material" />
        </sprite>
      ))}
    </group>
  );
}

/** 祠堂院子里打旋的灰白落叶（不出声，只慢慢落）。 */
export function FallingLeaves({ center = [0, 0], count = 12, radius = 6, height = 2.4, seed = 1, color = '#d9d5c8' }) {
  const mesh = useRef();
  const geo = useMemo(() => new THREE.PlaneGeometry(0.24, 0.13), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const items = useMemo(() => {
    const rnd = rng(seed);
    return Array.from({ length: count }, () => ({
      a: rnd() * Math.PI * 2,
      r: 1.2 + rnd() * radius,
      h: rnd(),
      sp: 0.025 + rnd() * 0.025,
      wob: rnd() * Math.PI * 2,
      sz: 0.7 + rnd() * 0.8,
    }));
  }, [count, radius, seed]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const fall = (it.h + t * it.sp) % 1;
      const ang = it.a + t * 0.08 + Math.sin(t * 0.4 + it.wob) * 0.35;
      const rr = it.r * (0.85 + fall * 0.15);
      dummy.position.set(
        center[0] + Math.cos(ang) * rr + Math.sin(t * 0.7 + it.wob) * 0.4,
        0.12 + height * (1 - fall),
        center[1] + Math.sin(ang) * rr + Math.cos(t * 0.6 + it.wob) * 0.35,
      );
      dummy.rotation.set(
        -Math.PI / 2 + Math.sin(t * 1.1 + it.wob) * 0.7,
        t * 0.5 + it.wob,
        Math.cos(t * 0.9 + it.wob) * 0.6,
      );
      const sc = it.sz;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[geo, null, count]} frustumCulled={false}>
      <meshBasicMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.78} depthWrite={false} fog />
    </instancedMesh>
  );
}
