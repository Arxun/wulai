import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import { MONSTER_KINDS } from '../../monsters/kinds';
import Stand from '../../story/Stand';
import { chapterView, leaveRoad, noteBoss, returnInn } from '../../story/chapter1';
import { world } from '../../stores/combatStore';
import HeightMesh from '../HeightMesh';
import MapGate from '../MapGate';
import { groundPaint } from './dress';
import { HALF, terrainHeight } from './heightfield';
import { roadMonsters } from './spawns';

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
      <WatchRoad />
      <MapGate kind="sign" x={0} z={20} label="半山居" yaw={Math.PI} onEnter={returnInn} />
      <MapGate kind="stele" x={0} z={-20} label="松间石阶" onEnter={leaveRoad} />
    </group>
  );
}
