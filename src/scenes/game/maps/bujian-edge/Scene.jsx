import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import { chapter, leaveEdgeNorth, returnFromEdge } from '../../story/chapter1';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { getMeadow, groundPaint } from './dress';
import { GRID, SEALS, terrainHeight } from './heightfield';

const BACK = gateOf('bujian-edge', 'bujian');
const DRY = ['#8a7a52', '#a89060', '#c4b48a'];

function SealMarks() {
  return (
    <group>
      {SEALS.map((seal) => {
        const y = terrainHeight(seal.x, seal.z);
        const broken = chapter.seals > SEALS.indexOf(seal);
        return (
          <group key={seal.id} position={[seal.x, y, seal.z]}>
            <mesh position={[0, 0.55, 0]} castShadow>
              <boxGeometry args={[0.7, 1.1, 0.12]} />
              <meshStandardMaterial color={broken ? '#6a655c' : '#d7c27a'} roughness={0.6} emissive={broken ? '#000' : '#8a6a28'} emissiveIntensity={broken ? 0 : 0.35} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function NorthGate() {
  const [open, setOpen] = useState(() => chapter.seals >= 3);
  useFrame(() => {
    const next = chapter.seals >= 3;
    setOpen((prev) => (prev === next ? prev : next));
  });
  if (!open) return null;
  return <MapGate kind="stele" x={0} z={-24} yaw={0} label="黄山步道" onEnter={leaveEdgeNorth} />;
}

export default function EdgeScene() {
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID} zs={GRID} paint={groundPaint} />
      <Meadow points={getMeadow()} palette={DRY} />
      <SealMarks />
      <MapGate {...BACK} onEnter={returnFromEdge} />
      <NorthGate />
    </group>
  );
}
