import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { returnFromEast } from '../../story/chapter1';
import { hasRelic } from '../../story/relics';
import RelicPiece from '../kit/relicPiece';
import HeightMesh from '../HeightMesh';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { groundPaint } from './dress';
import { HALF, terrainHeight } from './heightfield';
import { HERB } from './layout';

const GATE = gateOf('yudao-east', 'yudao');

function Plantain() {
  const ref = useRef(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = !hasRelic('plantain');
  });
  const y = terrainHeight(HERB.x, HERB.z);
  return (
    <group ref={ref} position={[HERB.x, y, HERB.z]}>
      <RelicPiece kind="plantain" castShadow={false} />
    </group>
  );
}

export default function EastScene() {
  return (
    <group>
      <HeightMesh heightAt={terrainHeight} half={HALF} seg={28} paint={groundPaint} />
      <Plantain />
      <MapGate {...GATE} onEnter={returnFromEast} />
    </group>
  );
}
