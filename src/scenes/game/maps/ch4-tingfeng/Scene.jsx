import { useMemo } from 'react';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { leaveTingfeng, returnLuanshi } from '../../story/chapter1';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import MapGate from '../MapGate';
import { propMesh } from '../kit/props';
import { gateOf } from '../links';
import Ch4Cast from '../kit/Ch4Cast';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import Cableway from '../kit/Cableway';
import WoodBridge from '../kit/WoodBridge';
import PlankWalk from '../kit/PlankWalk';
import Waterfall from '../kit/Waterfall';
import { getMeadow, groundPaint } from './dress';
import { BORDER_OUT, BRIDGE, CLOUD_Y, GRID_X, GRID_Z, GULLY_BRIDGE, HALF, bridgeEnds, groundHeight, gullyBridgeEnds, pathX } from './heightfield';
import { BROKEN, STONE } from './layout';

const BACK = gateOf('ch4-tingfeng', 'ch4-luanshi');
const NEXT = gateOf('ch4-tingfeng', 'ch4-qingshan');

function Mark({ kind, x, z, yaw = 0, scale = 1 }) {
  const geometry = useMemo(() => propMesh(kind), [kind]);
  return (
    <FacetMesh
      geometry={geometry}
      position={[x, groundHeight(x, z), z]}
      rotation={[0, yaw, 0]}
      scale={scale}
      roughness={0.95}
    />
  );
}

export default function TingfengScene() {
  const ends = bridgeEnds();
  const gullyEnds = gullyBridgeEnds();
  return (
    <group>
      <GridGround heightAt={groundHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Meadow points={getMeadow()} />
      <CloudSea y={CLOUD_Y - 1.2} size={560} seed={17} />
      <FarPeaks half={HALF} border={BORDER_OUT} y={CLOUD_Y - 0.6} seed={17} />
      <Cableway deck={BRIDGE} y0={ends[0]} y1={ends[1]} />
      <WoodBridge deck={GULLY_BRIDGE} y0={gullyEnds[0]} y1={gullyEnds[1]} />
      <PlankWalk pathX={pathX} heightAt={groundHeight} z0={18.2} z1={36} side={1} lip={6.6} />
      <Waterfall
        x={pathX(12.4) + 9.15}
        y={3.35}
        z={12.4}
        height={groundHeight(pathX(12.4) + 16.6, 12.4) - 3.35}
        yaw={-Math.PI / 2}
        lean={0.05}
      />
      <Mark kind="brokenStele" x={BROKEN.x} z={BROKEN.z} yaw={BROKEN.yaw} scale={1.2} />
      <Mark kind="millstone" x={STONE.x} z={STONE.z} scale={0.9} />
      <MapGate {...BACK} onEnter={returnLuanshi} />
      <MapGate {...NEXT} onEnter={leaveTingfeng} />
      <Ch4Cast />
    </group>
  );
}
