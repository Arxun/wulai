import { useMemo } from 'react';
import BloodseaGround from './BloodseaGround';
import BloodseaSea from './BloodseaSea';
import BloodseaScenery from './BloodseaScenery';
import BloodseaWanning from './BloodseaWanning';
import BloodseaDirector from './BloodseaDirector';
import MapGate from '../MapGate';
import HiddenMazeEntrance from './HiddenMazeEntrance';
import { LINKS } from '../links';
import { interact } from '../../story/chapter1';
import { InstancedPack } from '../kit/Ch7Scenery';
import { CH8_MODELS } from './ch8Models';
import { buildBonesPack } from '../ch8BonesPack';
import RetreatGateSeal from './RetreatGateSeal';
import { GATE_TO_FALL, GATE_TO_MAZE, GATE_TO_STEPS, RETREAT_END, WALK_ROUTES } from './layout';
import { terrainHeight, edgeOver } from './heightfield';

/** 门隙下血海边缘·浅滩石脊主图：核心三阶段机制战 + 外圈多环残台与可刷鬼怪 + 支线迷宫/退路入口。 */
const BONE_AVOID_CIRCLES = [
  [0, -8.35, 15], [0, 12.6, 5.5], [11.1, -2.3, 4.5], [-11.1, -1.3, 4.5],
  [GATE_TO_FALL.x, GATE_TO_FALL.z, 5], [GATE_TO_MAZE.x, GATE_TO_MAZE.z, 5],
  [GATE_TO_STEPS.x, GATE_TO_STEPS.z, 5], [RETREAT_END.x, RETREAT_END.z, 7],
];

const BONE_AVOID_SEGMENTS = [
  [0, 38, 0, 14, 4.5], [0, 14, 0, -8, 4.5], [0, -2, 11, -2, 4], [0, -1, -11, -1, 4],
  [-30, -3, -46, -40, 3.5],
  ...['stepsApproachEast', 'stepsApproachNorth', 'retreatClimb'].flatMap((k) =>
    WALK_ROUTES[k].slice(0, -1).map((pt, i) => [pt[0], pt[1], WALK_ROUTES[k][i + 1][0], WALK_ROUTES[k][i + 1][1], 3.2]),
  ),
];

export default function Scene() {
  const leaves = LINKS['ch8-bloodsea']?.leave || [];
  const bones = useMemo(() => buildBonesPack({
    walkSdf: (x, z) => edgeOver(x, z),
    terrainHeight,
    waterY: 0.03,
    seed: 9612,
    bounds: { x0: -64, x1: 58, z0: -54, z1: 52 },
    avoidCircles: BONE_AVOID_CIRCLES,
    avoidSegments: BONE_AVOID_SEGMENTS,
    scale: 0.85,
    waterSkulls: 64,
  }), []);
  return (
    <group>
      <BloodseaGround />
      <BloodseaSea />
      <BloodseaScenery />
      <InstancedPack items={bones} models={CH8_MODELS} />
      <BloodseaWanning />
      <BloodseaDirector />
      {leaves.map((g) => (
        <group key={g.to}>
          {g.to === 'ch8-stele-maze' ? (
            // 迷宫入口是彩蛋：去掉石门与自动踩盒切图，改成隐秘残石窄缝，只有靠近点提示/按键才进
            <HiddenMazeEntrance x={g.x} z={g.z} yaw={g.yaw} />
          ) : (
            <MapGate
              kind={g.kind}
              x={g.x}
              z={g.z}
              yaw={g.yaw}
              label={g.label}
              onEnter={() => interact(g.hotspot.id)}
            />
          )}
          {g.to === 'ch8-steps' ? <RetreatGateSeal x={g.x} z={g.z} yaw={g.yaw} /> : null}
        </group>
      ))}
    </group>
  );
}
