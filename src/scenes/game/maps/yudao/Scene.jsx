import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { MONSTER_KINDS } from '../../monsters/kinds';
import Stand from '../../story/Stand';
import { chapter, chapterView, leaveRoad, leaveToEast, leaveToWest, noteBoss, noteGuestGuard, noteRoad, returnInn } from '../../story/chapter1';
import { hasRelic } from '../../story/relics';
import { world } from '../../stores/combatStore';
import { FxLight } from '../../fx/FxLight';
import { publicUrl } from '../../../../lib/publicUrl';
import FacetMesh from '../../../../lib/components/FacetMesh';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import StoneBridge from '../kit/StoneBridge';
import Stream from '../kit/Stream';
import MapGate from '../MapGate';
import RelicPiece from '../kit/relicPiece';
import { propMesh } from '../kit/props';
import { gateOf } from '../links';
import { getMeadow, groundPaint } from './dress';
import { BRIDGE, CREEK, GRID_X, GRID_Z, bridgeEnds, groundHeight, roadCenterX, terrainHeight } from './heightfield';
import { roadMonsters } from './spawns';
import { APPROACH_LANTERNS, buildApproachGeometry } from './buildApproach';

/** 南口过渡段：回望可见雨雾里的半山居灯火，两座石灯笼照一段青石板小路再进山弯。 */
function RoadApproach() {
  const geo = useMemo(() => buildApproachGeometry(), []);
  useEffect(
    () => () => {
      geo.solid.dispose();
      geo.glow.dispose();
    },
    [geo],
  );
  return (
    <group>
      <FacetMesh geometry={geo.solid} roughness={0.9} />
      <mesh geometry={geo.glow}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      {APPROACH_LANTERNS.map((l, i) => (
        <FxLight key={i} position={[l.x, l.y + 1.25, l.z]} color="#ffc070" intensity={3.2} distance={7.5} decay={2} />
      ))}
    </group>
  );
}

function Prop({ kind, ...props }) {
  const geometry = useMemo(() => propMesh(kind), [kind]);
  return <FacetMesh geometry={geometry} roughness={0.9} {...props} />;
}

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
    noteGuestGuard(pack, boss);
    noteRoad(pack);
    noteBoss(boss, Math.hypot(world.x - boss.x, world.z - boss.z), MONSTER_KINDS.guest.hp, quiet);
  });
  return null;
}

function ZhouStand() {
  const [gone, setGone] = useState(() => chapter.zhouDone);
  useFrame(() => {
    setGone((prev) => (prev === chapter.zhouDone ? prev : chapter.zhouDone));
  });
  if (gone) return null;
  return <Stand url={ZHOU} position={[6.0, terrainHeight(6.0, 4.7), 4.7]} />;
}

function RoadFind() {
  const [key, setKey] = useState(() => `${chapter.zhouSalt ? 1 : 0}|${chapter.zhouOil ? 1 : 0}|${chapter.riceOnGround && !hasRelic('rice') ? 1 : 0}|${chapter.zhouMet && !chapter.zhouPass && !chapter.zhouDone ? 1 : 0}`);
  useFrame(() => {
    const next = `${chapter.zhouSalt ? 1 : 0}|${chapter.zhouOil ? 1 : 0}|${chapter.riceOnGround && !hasRelic('rice') ? 1 : 0}|${chapter.zhouMet && !chapter.zhouPass && !chapter.zhouDone ? 1 : 0}`;
    setKey((prev) => (prev === next ? prev : next));
  });
  const [salt, oil, rice, hunt] = key.split('|');
  return (
    <group>
      {hunt === '1' && salt === '0' ? <Prop kind="saltPack" position={[6.4, terrainHeight(6.4, -7.4), -7.4]} /> : null}
      {hunt === '1' && oil === '0' ? <Prop kind="oilPot" position={[-5.6, terrainHeight(-5.6, -1.6), -1.6]} /> : null}
      {rice === '1' ? <RelicPiece kind="rice" position={[0.2, terrainHeight(0.2, -15.2), -15.2]} /> : null}
    </group>
  );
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

/** 南口檐外和北头石阶尽头各铺一段青石板，中间打怪的那一截还是土路。 */
function Flagstones() {
  const mesh = useMemo(() => {
    const zs = [];
    for (let z = 27; z <= 60; z += 2.2) zs.push(z, -z);
    const geo = new THREE.BoxGeometry(4.4, 0.1, 1.7);
    const mat = new THREE.MeshStandardMaterial({ color: '#8f887c', roughness: 0.94 });
    const im = new THREE.InstancedMesh(geo, mat, zs.length);
    im.receiveShadow = true;
    im.frustumCulled = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    zs.forEach((z, i) => {
      const x = roadCenterX(z) + Math.sin(z * 1.7) * 0.25;
      const rise = (terrainHeight(x, z - 0.8) - terrainHeight(x, z + 0.8)) / 1.6;
      e.set(Math.atan(rise), Math.sin(z * 2.3) * 0.05, 0);
      q.setFromEuler(e);
      pos.set(x, terrainHeight(x, z) + 0.03, z);
      scl.set(0.9 + (Math.sin(z * 3.1) + 1) * 0.08, 1, 1);
      m.compose(pos, q, scl);
      im.setMatrixAt(i, m);
    });
    return im;
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}

export default function YudaoScene() {
  const [deckWest, deckEast] = bridgeEnds();
  return (
    <group>
      <GridGround heightAt={groundHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Flagstones />
      <RoadApproach />
      <Meadow points={getMeadow()} />
      <Stream points={CREEK} heightAt={groundHeight} step={1.25} color="#5f7f86" shallow="#9fb4b4" />
      <StoneBridge deck={BRIDGE} y0={deckWest} y1={deckEast} />
      <Watcher />
      <ZhouStand />
      <RoadFind />
      <WatchRoad />
      <MapGate {...GATE_INN} onEnter={returnInn} />
      <MapGate {...GATE_SONG} onEnter={leaveRoad} />
      <MapGate {...GATE_EAST} onEnter={leaveToEast} />
      <MapGate {...GATE_WEST} onEnter={leaveToWest} />
    </group>
  );
}
