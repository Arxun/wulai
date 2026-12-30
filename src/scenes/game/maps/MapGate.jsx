import { MAPS, getMapId } from './registry';
import { LINKS } from './links';
import { runWhenIdle } from '../lib/runWhenIdle';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../lib/publicUrl';
import { story } from '../story/storyStore';
import { world } from '../stores/combatStore';
import { terrainHeight } from './ground';

const STONE_GATE_URL = publicUrl('/models/gates/stone-gate.glb');
const SIGN_URL = publicUrl('/models/exits/exit-sign.glb');
const STELE_URL = publicUrl('/models/exits/exit-stele.glb');
const ARRAY_URL = publicUrl('/models/exits/exit-array.glb');
const MARK_URL = publicUrl('/models/exits/exit-mark.glb');
const DRACO_PATH = publicUrl('/draco/gltf/');
// 不在模块顶层无差别预拉全部 5 种门模型（会把当前图用不到的 593KB 石门也拉下来并抢首屏带宽）；
// 各门子组件均带局部 <Suspense>，挂载到哪一扇才按需 useGLTF 加载哪一扇，经 GLTFLoader/drei 缓存复用。

const signs = new Map();

function signTexture(text, kind) {
  const key = `${kind}:${text}`;
  const cached = signs.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (kind === 'array') {
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = '#f3e2a8';
    g.font = '600 48px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 64);
  } else if (kind === 'gate') {
    g.fillStyle = '#7a756c';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#3e3a34';
    g.lineWidth = 10;
    g.strokeRect(8, 10, 240, 108);
    g.strokeRect(18, 20, 220, 88);
    g.fillStyle = '#241f1a';
    g.font = '600 42px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 68);
  } else if (kind === 'stele') {
    g.fillStyle = '#8a8478';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#4a463e';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 236, 108);
    g.fillStyle = '#2a261f';
    g.font = '600 46px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 68);
  } else {
    g.fillStyle = '#6b4632';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#e6c98a';
    g.lineWidth = 8;
    g.strokeRect(8, 8, 240, 112);
    g.fillStyle = '#f4e6c8';
    g.font = '600 46px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  signs.set(key, tex);
  return tex;
}

/** 切图触发盒判定（导出供测试直接验证生产判定）。 */
export function gateInside(kind, x, z, halfW, halfD, wx, wz) {
  if (kind === 'array') return Math.hypot(wx - x, wz - z) < (halfW ?? 1.15);
  if (kind === 'gate') {
    return Math.abs(wx - x) < (halfW ?? 0.72) && Math.abs(wz - z) < (halfD ?? 0.85);
  }
  return Math.abs(wx - x) < (halfW ?? 1.2) && Math.abs(wz - z) < (halfD ?? 1.05);
}

function inside(kind, x, z, halfW, halfD) {
  return gateInside(kind, x, z, halfW, halfD, world.x, world.z);
}

function paintModel(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    const painted = node.geometry?.getAttribute('color_1') || node.geometry?.getAttribute('color');
    if (painted) node.geometry.setAttribute('color', painted);
    node.castShadow = true;
    node.receiveShadow = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      mat.vertexColors = true;
      mat.metalness = 0;
      mat.roughness = 1;
    }
  });
  return root;
}

function ExitMesh({ url }) {
  const gltf = useGLTF(url, DRACO_PATH, false);
  const model = useMemo(() => paintModel(gltf.scene.clone(true)), [gltf]);
  return <primitive object={model} />;
}

function Sign({ tex }) {
  return (
    <group>
      <Suspense fallback={null}>
        <ExitMesh url={SIGN_URL} />
      </Suspense>
      <mesh position={[0.24, 1.1, 0.09]}>
        <planeGeometry args={[0.82, 0.34]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0.24, 1.1, -0.01]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.82, 0.34]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Stele({ tex }) {
  return (
    <group>
      <Suspense fallback={null}>
        <ExitMesh url={STELE_URL} />
      </Suspense>
      <mesh position={[0, 0.86, 0.11]}>
        <planeGeometry args={[0.48, 0.28]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.86, -0.11]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.48, 0.28]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

function StoneGateMesh({ tex }) {
  const gltf = useGLTF(STONE_GATE_URL, DRACO_PATH, false);
  const model = useMemo(() => paintModel(gltf.scene.clone(true)), [gltf]);
  return (
    <group>
      <primitive object={model} />
      <mesh position={[0, 2.55, 0.28]}>
        <planeGeometry args={[1.7, 0.32]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.55, -0.28]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1.7, 0.32]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Gate({ tex }) {
  return (
    <Suspense fallback={null}>
      <StoneGateMesh tex={tex} />
    </Suspense>
  );
}

function ArrayGate({ tex, spin, glow }) {
  return (
    <group>
      <Suspense fallback={null}>
        <ExitMesh url={ARRAY_URL} />
      </Suspense>
      <group ref={spin} position={[0, 0.12, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.78, 0.92, 40]} />
          <meshBasicMaterial color="#f0d48a" transparent opacity={0.78} toneMapped={false} side={THREE.DoubleSide} fog={false} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.38, 0.5, 32]} />
          <meshBasicMaterial color="#ffe7a8" transparent opacity={0.7} toneMapped={false} side={THREE.DoubleSide} fog={false} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>
      <mesh ref={glow} position={[0, 0.85, 0]}>
        <cylinderGeometry args={[0.18, 0.42, 1.7, 16, 1, true]} />
        <meshBasicMaterial color="#f3e2a8" transparent opacity={0.28} toneMapped={false} side={THREE.DoubleSide} fog={false} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh position={[0, 1.55, 0]}>
        <planeGeometry args={[1.15, 0.36]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} side={THREE.DoubleSide} fog={false} />
      </mesh>
    </group>
  );
}

function EnterMark({ bob, pulse }) {
  return (
    <group>
      <group ref={bob} position={[0, 1.72, 0]}>
        <Suspense fallback={null}>
          <ExitMesh url={MARK_URL} />
        </Suspense>
      </group>
      <mesh ref={pulse} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.58, 24]} />
        <meshBasicMaterial color="#e6c98a" transparent opacity={0.72} toneMapped={false} side={THREE.DoubleSide} fog={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * 去下一张图的标记。客店和山道用木牌，进山用石碑，村子用石门。
 * 法阵只留给剧情传送或去奇异地图，走路能到的下一张图不用它。
 * 牌子上方有会动的进入标记。人走进标记就换图。`yaw` 让字朝向来路。
 */
let _lastMapPrefetchMs = 0;

/** 在浏览器空闲时预取当前图相邻出口地图的 JS chunk（只 import 模块不挂载场景、不改当前地图状态；失败静默忽略）。 */
function scheduleNeighborPrefetch() {
  const now = performance.now();
  if (now - _lastMapPrefetchMs < 2500) return;
  _lastMapPrefetchMs = now;
  runWhenIdle(() => {
    const cur = getMapId();
    const leaves = LINKS[cur]?.leave || [];
    for (const l of leaves) {
      const target = l.to;
      if (target && MAPS[target]) {
        try { MAPS[target].load().catch(() => {}); } catch (_) { /* 忽略预取失败 */ }
      }
    }
  }, { timeout: 1600 }).catch(() => {});
}

export default function MapGate({ x, z, label, yaw = 0, kind = 'sign', onEnter, marker = true, showModel = true, halfW, halfD }) {
  const latched = useRef(false);
  const bob = useRef();
  const pulse = useRef();
  const spin = useRef();
  const glow = useRef();
  const tex = useMemo(() => signTexture(label, kind), [label, kind]);
  const y = terrainHeight(x, z);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (bob.current) {
      bob.current.position.y = 1.72 + Math.sin(t * 2.2) * 0.08;
      bob.current.rotation.y = t * 0.7;
    }
    if (pulse.current) {
      const s = 1 + Math.sin(t * 2.6) * 0.12;
      pulse.current.scale.set(s, s, s);
      pulse.current.material.opacity = 0.42 + (Math.sin(t * 2.6) * 0.5 + 0.5) * 0.38;
    }
    if (spin.current) spin.current.rotation.y += 0.012;
    if (glow.current) {
      glow.current.material.opacity = 0.16 + (Math.sin(t * 2.1) * 0.5 + 0.5) * 0.22;
      glow.current.scale.y = 0.92 + Math.sin(t * 1.7) * 0.08;
    }
    // 距任一门牌 <16m 且未在对话中：节流调度浏览器空闲预取相邻地图 JS chunk
    if (!story.talkId && Math.abs(world.x - x) <= 16 && Math.abs(world.z - z) <= 16) scheduleNeighborPrefetch();
    const hit = inside(kind, x, z, halfW, halfD);
    if (!hit) {
      latched.current = false;
      return;
    }
    if (latched.current || story.talkId) return;
    latched.current = true;
    // 触发切图：若 onEnter 抛错或返回的 Promise reject，解锁 latched 让玩家可重试，并吸收异常避免 unhandledrejection
    try {
      const p = onEnter?.();
      if (p && typeof p.catch === 'function') p.catch(() => { latched.current = false; });
    } catch (_) {
      latched.current = false;
    }
  });

  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      {showModel && marker && kind === 'stele' ? <Stele tex={tex} /> : null}
      {showModel && marker && kind === 'gate' ? <Gate tex={tex} /> : null}
      {showModel && marker && kind === 'array' ? <ArrayGate tex={tex} spin={spin} glow={glow} /> : null}
      {showModel && marker && kind === 'sign' ? <Sign tex={tex} /> : null}
      {marker ? <EnterMark bob={bob} pulse={pulse} /> : null}
    </group>
  );
}
