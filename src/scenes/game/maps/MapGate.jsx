import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../lib/publicUrl';
import { story } from '../story/storyStore';
import { world } from '../stores/combatStore';
import { terrainHeight } from './ground';

const STONE_GATE_URL = publicUrl('/models/gates/stone-gate.glb');
const DRACO_PATH = publicUrl('/draco/gltf/');
useGLTF.preload(STONE_GATE_URL, DRACO_PATH, false);

const signs = new Map();

function signTexture(text, kind) {
  const key = `${kind}:${text}`;
  const cached = signs.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (kind === 'circle') {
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

function inside(kind, x, z) {
  if (kind === 'circle') return Math.hypot(world.x - x, world.z - z) < 1.7;
  if (kind === 'gate') return Math.abs(world.x - x) < 0.72 && Math.abs(world.z - z) < 0.85;
  return Math.abs(world.x - x) < 1.2 && Math.abs(world.z - z) < 1.05;
}

function Sign({ tex }) {
  return (
    <group>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[0.08, 1.1, 0.08]} />
        <meshStandardMaterial color="#4a3428" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.05, 0]}>
        <planeGeometry args={[1.15, 0.52]} />
        <meshBasicMaterial map={tex} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Stele({ tex }) {
  return (
    <group>
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[0.7, 0.1, 0.46]} />
        <meshStandardMaterial color="#5c584e" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[0.62, 1.2, 0.16]} />
        <meshStandardMaterial map={tex} color="#ffffff" roughness={0.92} />
      </mesh>
    </group>
  );
}

function StoneGateMesh({ tex }) {
  const gltf = useGLTF(STONE_GATE_URL, DRACO_PATH, false);
  const model = useMemo(() => {
    const root = gltf.scene.clone(true);
    root.traverse((node) => {
      if (!node.isMesh) return;
      const painted = node.geometry?.getAttribute('color_1');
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
  }, [gltf]);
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

/** 石门出入口。模型在 public/models/gates，别的图把 kind 写成 gate 就会用上。 */
function Gate({ tex }) {
  return (
    <Suspense fallback={null}>
      <StoneGateMesh tex={tex} />
    </Suspense>
  );
}

function Circle({ tex, spin }) {
  return (
    <group>
      <group ref={spin} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <ringGeometry args={[0.85, 1.15, 6]} />
          <meshBasicMaterial color="#e6c98a" toneMapped={false} side={THREE.DoubleSide} fog={false} />
        </mesh>
        <mesh>
          <ringGeometry args={[0.45, 0.58, 6]} />
          <meshBasicMaterial color="#f3e2a8" toneMapped={false} side={THREE.DoubleSide} fog={false} />
        </mesh>
      </group>
      <mesh position={[0, 0.9, 0]}>
        <planeGeometry args={[1.2, 0.48]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} side={THREE.DoubleSide} fog={false} />
      </mesh>
    </group>
  );
}

/**
 * 去下一张图的标记。客店和山道用木牌，进山用石碑，村子用石门牌匾。
 * 人走进标记就换图。`yaw` 让字朝向来路。
 */
export default function MapGate({ x, z, label, yaw = 0, kind = 'sign', onEnter, marker = true }) {
  const latched = useRef(false);
  const spin = useRef();
  const tex = useMemo(() => signTexture(label, kind), [label, kind]);
  const y = terrainHeight(x, z);

  useFrame((_, dt) => {
    if (spin.current) spin.current.rotation.z += dt * 0.35;
    const hit = inside(kind, x, z);
    if (!hit) {
      latched.current = false;
      return;
    }
    if (latched.current || story.talkId) return;
    latched.current = true;
    onEnter?.();
  });

  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      {marker && kind === 'stele' ? <Stele tex={tex} /> : null}
      {marker && kind === 'gate' ? <Gate tex={tex} /> : null}
      {marker && kind === 'circle' ? <Circle tex={tex} spin={spin} /> : null}
      {marker && kind === 'sign' ? <Sign tex={tex} /> : null}
    </group>
  );
}
