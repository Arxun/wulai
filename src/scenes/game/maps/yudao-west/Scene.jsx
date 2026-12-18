import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { returnFromWest } from '../../story/chapter1';
import { hasRelic } from '../../story/relics';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import RelicPiece from '../kit/relicPiece';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { getMeadow, groundPaint } from './dress';
import { GRID, terrainHeight } from './heightfield';
import { HERB } from './layout';

const GATE = gateOf('yudao-west', 'yudao');
/** 坡上潮，草色比东边暗一点。 */
const DAMP_GREEN = ['#46563b', '#5c6e45', '#72804f'];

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
      <GridGround heightAt={terrainHeight} xs={GRID} zs={GRID} paint={groundPaint} />
      <Meadow points={getMeadow()} palette={DAMP_GREEN} />
      <RainMushrooms />
      <MapGate {...GATE} onEnter={returnFromWest} />
    </group>
  );
}
