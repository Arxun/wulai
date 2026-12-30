import { useMemo } from 'react';
import MapGate from '../MapGate';
import { LINKS } from '../links';
import { interact } from '../../story/chapter1';
import { Ch8Ground, Ch8Stand } from '../ch8SceneKit';
import BloodseaSea from '../ch8-bloodsea/BloodseaSea';
import { buildBonesPack } from '../ch8BonesPack';
import { InstancedPack } from '../kit/Ch7Scenery';
import { CH8_MODELS } from '../ch8-bloodsea/ch8Models';
import EscapeScenery from './EscapeScenery';
import EscapeDirector from './EscapeDirector';
import { GRID_X, GRID_Z, terrainHeight, edgeOver } from './heightfield';
import { stepsPaint } from './dress';
import { POINTS, LOOKOUTS } from './layout';

// 远处海面里的晚宁身影锚点（越往上爬越远越小；朝南 +Z 海面）
const FAR_WANNING = [78, 0.05, 235];

export default function Scene() {
  const leaves = LINKS['ch8-steps']?.leave || [];
  const bones = useMemo(() => buildBonesPack({
    walkSdf: (x, z) => edgeOver(x, z),
    terrainHeight,
    waterY: 0.03,
    seed: 9650,
    bounds: { x0: -68, x1: 68, z0: -92, z1: 92 },
    avoidCircles: [[0, 76, 9], [0, -80, 8]],
    avoidSegments: [],
    scale: 0.6, // 盘山路缘少放大型骨堆（路缘石坎已清晰），水中浮头远观很密
    waterSkulls: 40,
  }), []);

  return (
    <group>
      <EscapeDirector />
      <Ch8Ground heightAt={terrainHeight} xs={GRID_X} zs={GRID_Z} paint={stepsPaint} />
      <BloodseaSea waterY={0.03} />
      <InstancedPack items={bones} models={CH8_MODELS} />
      <EscapeScenery />

      {/* 回望断碑旁的立碑与远处血海里晚宁的身影锚点（附高处一线冷光） */}
      {LOOKOUTS.map((l) => (
        <mesh key={l.id} position={[l.stoneX, terrainHeight(l.stoneX, l.stoneZ) + 0.9, l.stoneZ]} visible={false} />
      ))}
      <group position={[FAR_WANNING[0], FAR_WANNING[1], FAR_WANNING[2]]}>
        <Ch8Stand url="/portraits/wanning/wanning-stand.png" position={[0, 0, 0]} height={4.2} tint="#e8eef8" shadow={false} />
        <mesh position={[0, 18, 0]}>
          <planeGeometry args={[0.9, 30]} />
          <meshBasicMaterial color="#8fa8c4" transparent opacity={0.35} depthWrite={false} fog />
        </mesh>
      </group>

      {/* 起点回 ch8-bloodsea 石碑 */}
      {leaves.map((g) => (
        <MapGate
          key={g.to}
          kind={g.kind}
          x={g.x}
          z={g.z}
          yaw={g.yaw}
          label={g.label}
          onEnter={() => interact(g.hotspot.id)}
        />
      ))}
    </group>
  );
}
