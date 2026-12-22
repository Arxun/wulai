import { useFrame } from '@react-three/fiber';
import { Suspense, useRef } from 'react';
import { chapter, returnFromEast } from '../../story/chapter1';
import { hasRelic } from '../../story/relics';
import Chest from '../kit/Chest';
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
    if (ref.current) ref.current.visible = !chapter.picked.plantain && !hasRelic('plantain');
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
      <Suspense fallback={null}>
        <Chest flag="eastChest" position={[9, terrainHeight(9, 0), 0]} rotation={[0, -Math.PI / 2, 0]} />
      </Suspense>
      <MapGate {...GATE} onEnter={returnFromEast} />
    </group>
  );
}
