import { useFrame } from '@react-three/fiber';
import { Suspense, useRef } from 'react';
import { chapter, returnFromWest } from '../../story/chapter1';
import { hasRelic } from '../../story/relics';
import Chest from '../kit/Chest';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import RelicPiece from '../kit/relicPiece';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { getMeadow, groundPaint } from './dress';
import { GRID, terrainHeight } from './heightfield';
import { HERB, MOSS } from './layout';

const GATE = gateOf('yudao-west', 'yudao');
/** 坡上潮，草色比东边暗一点。 */
const DAMP_GREEN = ['#46563b', '#5c6e45', '#72804f'];

function RainMushrooms() {
  const ref = useRef(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = !chapter.picked.mushroom && !hasRelic('mushroom');
  });
  const y = terrainHeight(HERB.x, HERB.z);
  return (
    <group ref={ref} position={[HERB.x, y, HERB.z]}>
      <RelicPiece kind="raincap" castShadow={false} />
    </group>
  );
}

function WetMoss() {
  const ref = useRef(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = !chapter.picked.westMoss;
  });
  const y = terrainHeight(MOSS.x, MOSS.z);
  return (
    <group ref={ref} position={[MOSS.x, y, MOSS.z]}>
      <RelicPiece kind="wetmoss" castShadow={false} />
    </group>
  );
}

export default function WestScene() {
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID} zs={GRID} paint={groundPaint} />
      <Meadow points={getMeadow()} palette={DAMP_GREEN} />
      <RainMushrooms />
      <WetMoss />
      <Suspense fallback={null}>
        <Chest flag="westChest" position={[-9, terrainHeight(-9, 0), 0]} rotation={[0, Math.PI / 2, 0]} />
      </Suspense>
      <MapGate {...GATE} onEnter={returnFromWest} />
    </group>
  );
}
