import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import Stand from '../../story/Stand';
import { chapter, chapterView, leaveVillage, returnSong } from '../../story/chapter1';
import HeightMesh from '../HeightMesh';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { groundPaint } from './dress';
import { HALF, terrainHeight } from './heightfield';
import { HOUSES } from './layout';

/** 回松间石阶的石门、上黄山步道的石碑。位置跟剧情热点共用一份坐标。 */
const GATE_SONG = gateOf('bujian', 'songjie');
const GATE_TRAIL = gateOf('bujian', 'huangshan');

function House({ x, z, w, d }) {
  const y = terrainHeight(x, z);
  const wall = 2.05;
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, wall / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, wall, d]} />
        <meshStandardMaterial color="#6b4632" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.15, d / 2 + 0.02]}>
        <boxGeometry args={[0.7, 1.15, 0.06]} />
        <meshStandardMaterial color="#2a211c" roughness={0.8} />
      </mesh>
      <mesh position={[0, wall + 0.42, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[Math.max(w, d) * 0.62, 0.95, 4]} />
        <meshStandardMaterial color="#3e342c" roughness={0.92} />
      </mesh>
    </group>
  );
}

function Well() {
  const y = terrainHeight(2.8, -4.2);
  return (
    <group position={[2.8, y, -4.2]}>
      <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.7, 0.78, 0.76, 8]} />
        <meshStandardMaterial color="#7a756c" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.12, 8]} />
        <meshStandardMaterial color="#1c2428" roughness={0.4} />
      </mesh>
    </group>
  );
}

/** 村口晒松针的架子。 */
function Rack() {
  const y = terrainHeight(-2.8, 6.2);
  return (
    <group position={[-2.8, y, 6.2]}>
      <mesh position={[-0.7, 0.7, 0]} castShadow>
        <boxGeometry args={[0.08, 1.4, 0.08]} />
        <meshStandardMaterial color="#5c4634" roughness={0.9} />
      </mesh>
      <mesh position={[0.7, 0.7, 0]} castShadow>
        <boxGeometry args={[0.08, 1.4, 0.08]} />
        <meshStandardMaterial color="#5c4634" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <boxGeometry args={[1.6, 0.06, 0.06]} />
        <meshStandardMaterial color="#5c4634" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.95, 0]} rotation={[0.15, 0, 0]}>
        <boxGeometry args={[1.35, 0.04, 0.7]} />
        <meshStandardMaterial color="#6a8a48" roughness={0.95} />
      </mesh>
    </group>
  );
}

function Envoy() {
  const y = terrainHeight(0.2, 1.4);
  return (
    <group position={[0.2, y, 1.4]}>
      <mesh position={[0, 0.78, 0]} castShadow>
        <coneGeometry args={[0.38, 1.45, 6]} />
        <meshStandardMaterial color="#d9d3c4" roughness={0.72} />
      </mesh>
      <mesh position={[0, 1.62, 0]}>
        <sphereGeometry args={[0.13, 8, 8]} />
        <meshStandardMaterial color="#efe8d8" roughness={0.6} />
      </mesh>
    </group>
  );
}

function UpTrail() {
  const [open, setOpen] = useState(() => chapter.beat === 'envoy');
  useFrame(() => {
    const next = chapter.beat === 'envoy';
    setOpen((prev) => (prev === next ? prev : next));
  });
  if (!open) return null;
  return <MapGate {...GATE_TRAIL} onEnter={leaveVillage} />;
}

function People() {
  const [view, setView] = useState(() => chapterView());
  useFrame(() => {
    const next = chapterView();
    setView((prev) => {
      if (prev.wanPose?.key === next.wanPose?.key && prev.qingPose?.key === next.qingPose?.key && prev.envoy === next.envoy) return prev;
      return next;
    });
  });
  return (
    <group>
      {view.wanPose ? <Stand url={view.wanPose.url} position={[view.wanPose.x, 0, view.wanPose.z]} /> : null}
      {view.qingPose ? <Stand url={view.qingPose.url} position={[view.qingPose.x, 0, view.qingPose.z]} /> : null}
      {view.envoy ? <Envoy /> : null}
    </group>
  );
}

export default function BujianScene() {
  return (
    <group>
      <HeightMesh heightAt={terrainHeight} half={HALF} seg={36} paint={groundPaint} />
      {HOUSES.map((h) => (
        <House key={`${h.x}:${h.z}`} {...h} />
      ))}
      <Well />
      <Rack />
      <People />
      <MapGate {...GATE_SONG} onEnter={returnSong} />
      <UpTrail />
    </group>
  );
}
