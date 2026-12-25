import { useMemo } from 'react';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { leaveLuanshi, returnFromLuanshi } from '../../story/chapter1';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import MapGate from '../MapGate';
import { propMesh } from '../kit/props';
import { gateOf } from '../links';
import Ch4Cast from '../kit/Ch4Cast';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import Waterfall from '../kit/Waterfall';
import FarCleft from './FarCleft';
import { getMeadow, groundPaint } from './dress';
import { BORDER_OUT, CLOUD_Y, GRID_X, GRID_Z, HALF, pathX, terrainHeight } from './heightfield';
import { CARVE, LOOK, SIGN } from './layout';

const BACK = gateOf('ch4-luanshi', 'huangshan');
const NEXT = gateOf('ch4-luanshi', 'ch4-tingfeng');

function Mark({ kind, x, z, yaw = 0, scale = 1 }) {
  const geometry = useMemo(() => propMesh(kind), [kind]);
  return (
    <FacetMesh
      geometry={geometry}
      position={[x, terrainHeight(x, z), z]}
      rotation={[0, yaw, 0]}
      scale={scale}
      roughness={0.95}
    />
  );
}

export default function LuanshiScene() {
  return (
    <group>
      <GridGround heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Meadow points={getMeadow()} />
      <CloudSea y={CLOUD_Y - 1.0} size={580} seed={11} />
      <FarPeaks half={HALF} border={BORDER_OUT} y={CLOUD_Y - 0.4} seed={11} />
      <Waterfall
        x={pathX(34) + 8.55}
        y={terrainHeight(pathX(34) + 8.9, 34) + 0.04}
        z={34}
        height={Math.hypot(7.7, terrainHeight(pathX(34) + 16.6, 34) - terrainHeight(pathX(34) + 8.9, 34))}
        yaw={-Math.PI / 2}
        lean={Math.atan2(7.7, terrainHeight(pathX(34) + 16.6, 34) - terrainHeight(pathX(34) + 8.9, 34))}
      />
      <FarCleft />
      <Mark kind="millstone" x={LOOK.x} z={LOOK.z} scale={1.35} />
      <Mark kind="brokenStele" x={CARVE.x} z={CARVE.z} yaw={CARVE.yaw} scale={1.3} />
      <Mark kind="signpost" x={SIGN.x} z={SIGN.z} yaw={SIGN.yaw} scale={1.2} />
      <MapGate {...BACK} onEnter={returnFromLuanshi} />
      <MapGate {...NEXT} onEnter={leaveLuanshi} />
      <Ch4Cast />
    </group>
  );
}
