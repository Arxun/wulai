import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { returnFromWest } from '../../story/chapter1';
import { hasRelic } from '../../story/relics';
import RelicPiece from '../kit/relicPiece';
import HeightMesh from '../HeightMesh';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { groundPaint } from './dress';
import { HALF, terrainHeight } from './heightfield';
import { HERB } from './layout';

const GATE = gateOf('yudao-west', 'yudao');

function RainMushrooms() {
  const ref = useRef(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = !hasRelic('mushroom');
  });
  const y = terrainHeight(HERB.x, HERB.z);
  return (
    <group ref={ref} position={[HERB.x, y, HERB.z]}>
      <RelicPiece kind="raincap" castShadow={false} />
    </group>
  );
}

export default function WestScene() {
  return (
    <group>
      <HeightMesh heightAt={terrainHeight} half={HALF} seg={28} paint={groundPaint} />
      <RainMushrooms />
      <MapGate {...GATE} onEnter={returnFromWest} />
    </group>
  );
}
