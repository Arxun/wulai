import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { returnFromEast } from '../../story/chapter1';
import { hasRelic } from '../../story/relics';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import RelicPiece from '../kit/relicPiece';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { getMeadow, groundPaint } from './dress';
import { GRID, terrainHeight } from './heightfield';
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
      <GridGround heightAt={terrainHeight} xs={GRID} zs={GRID} paint={groundPaint} />
      <Meadow points={getMeadow()} />
      <Plantain />
      <MapGate {...GATE} onEnter={returnFromEast} />
    </group>
  );
}
