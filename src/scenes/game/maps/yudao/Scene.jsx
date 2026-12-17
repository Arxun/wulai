import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import { MONSTER_KINDS } from '../../monsters/kinds';
import Stand from '../../story/Stand';
import { chapterView, leaveRoad, leaveToEast, leaveToWest, noteBoss, returnInn } from '../../story/chapter1';
import { world } from '../../stores/combatStore';
import { publicUrl } from '../../../../lib/publicUrl';
import HeightMesh from '../HeightMesh';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { groundPaint } from './dress';
import { HALF, terrainHeight } from './heightfield';
import { roadMonsters } from './spawns';

/** 回半山居的木牌、往松间石阶的石碑。位置跟剧情热点共用一份坐标。 */
const GATE_INN = gateOf('yudao', 'banshan');
const GATE_SONG = gateOf('yudao', 'songjie');
const GATE_EAST = gateOf('yudao', 'yudao-east');
const GATE_WEST = gateOf('yudao', 'yudao-west');
const ZHOU = publicUrl('/portraits/zhou/zhou-stand.png');

function WatchRoad() {
  const pack = roadMonsters();
  const boss = pack.find((m) => m.kind === 'guest');
  useFrame(() => {
    if (!boss) return;
    const quiet = pack.every((m) => m === boss || m.dead || Math.hypot(world.x - m.x, world.z - m.z) > 4.5);
    noteBoss(boss, Math.hypot(world.x - boss.x, world.z - boss.z), MONSTER_KINDS.guest.hp, quiet);
  });
  return null;
}

function Watcher() {
  const [pose, setPose] = useState(() => chapterView().wanPose);
  useFrame(() => {
    const next = chapterView().wanPose;
    setPose((prev) => {
      if (!next && !prev) return prev;
      if (prev && next && prev.key === next.key) return prev;
      return next;
    });
  });
  if (!pose) return null;
  const y = terrainHeight(pose.x, pose.z);
  return <Stand url={pose.url} position={[pose.x, y, pose.z]} yaw={pose.yaw} />;
}

export default function YudaoScene() {
  return (
    <group>
      <HeightMesh heightAt={terrainHeight} half={HALF} seg={40} paint={groundPaint} />
      <Watcher />
      <Stand url={ZHOU} position={[6.0, terrainHeight(6.0, 4.7), 4.7]} />
      <WatchRoad />
      <MapGate {...GATE_INN} onEnter={returnInn} />
      <MapGate {...GATE_SONG} onEnter={leaveRoad} />
      <MapGate {...GATE_EAST} onEnter={leaveToEast} />
      <MapGate {...GATE_WEST} onEnter={leaveToWest} />
    </group>
  );
}
