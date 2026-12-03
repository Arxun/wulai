import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef, useState } from 'react';
import { publicUrl } from '../../../../lib/publicUrl';
import Stand from '../../story/Stand';
import { chapter, chapterView, leaveVillage, returnSong } from '../../story/chapter1';
import HeightMesh from '../HeightMesh';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { groundPaint } from './dress';
import { HALF, terrainHeight } from './heightfield';
import { HOUSES, VILLAGE } from './layout';
import EnvoySeals from './EnvoySeals';

/** 回松间石阶的石门、上黄山步道的石碑。位置跟剧情热点共用一份坐标。 */
const GATE_SONG = gateOf('bujian', 'songjie');
const GATE_TRAIL = gateOf('bujian', 'huangshan');

const EARTH = '#8d6b45';
const EARTH_DARK = '#6a4e34';
const THATCH = '#c2ae86';
const THATCH_DARK = '#8d734f';
const STONE = '#8e8a82';
const WOOD = '#4a3428';

const ELDER = publicUrl('/portraits/villager/elder-stand.png');
const WOMAN = publicUrl('/portraits/villager/woman-stand.png');
const CHILD = publicUrl('/portraits/villager/child-stand.png');
const ENVOY = publicUrl('/portraits/envoy/envoy-stand.png');

function feet(x, z) {
  return [x, terrainHeight(x, z), z];
}

/** 法印撞上之后，从仙使身前飞到界碑旁。印先飞 0.42 秒，人再跟着出去。 */
function XieKnock({ pose }) {
  const group = useRef();
  const phase = useRef('place');
  const seen = useRef(pose.key);
  const from = useRef([pose.x, pose.z]);
  const wait = useRef(0);
  const fly = useRef(0);

  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    g.position.set(...feet(pose.x, pose.z));
  }, []);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (seen.current !== pose.key) {
      if (seen.current === 'block' && pose.key === 'hurt') {
        from.current = [g.position.x, g.position.z];
        phase.current = 'wait';
        wait.current = 0;
        fly.current = 0;
      }
      seen.current = pose.key;
    }
    if (phase.current === 'wait') {
      wait.current += dt;
      if (wait.current >= 0.42) phase.current = 'fly';
      return;
    }
    if (phase.current === 'fly') {
      fly.current = Math.min(1, fly.current + dt / 0.62);
      const k = fly.current;
      const ease = k * k * (3 - 2 * k);
      const x = from.current[0] + (pose.x - from.current[0]) * ease;
      const z = from.current[1] + (pose.z - from.current[1]) * ease;
      g.position.set(x, terrainHeight(x, z) + Math.sin(k * Math.PI) * 1.05, z);
      g.rotation.z = Math.sin(k * Math.PI) * 0.42;
      if (k >= 1) {
        phase.current = 'place';
        g.rotation.z = 0;
      }
      return;
    }
    g.position.set(...feet(pose.x, pose.z));
    g.rotation.z = 0;
  });

  return (
    <group ref={group}>
      <Stand url={pose.url} position={[0, 0, 0]} />
    </group>
  );
}

function House({ id, x, z, w, d }) {
  const y = terrainHeight(x, z);
  const wall = 2.12;
  const doorZ = d / 2 + 0.04;
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.32, 0]} receiveShadow>
        <boxGeometry args={[w + 0.12, 0.64, d + 0.12]} />
        <meshStandardMaterial color={EARTH_DARK} roughness={0.96} />
      </mesh>
      <mesh position={[0, wall / 2 + 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, wall - 0.2, d]} />
        <meshStandardMaterial color={EARTH} roughness={0.94} />
      </mesh>
      <mesh position={[0, wall + 0.22, 0]} castShadow>
        <boxGeometry args={[w + 0.85, 0.14, d + 0.85]} />
        <meshStandardMaterial color={THATCH} roughness={0.92} />
      </mesh>
      <mesh position={[0, wall + 0.58, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[Math.max(w, d) * 0.46, 0.62, 4]} />
        <meshStandardMaterial color={THATCH_DARK} roughness={0.94} />
      </mesh>
      <mesh position={[w * 0.28, wall + 0.72, -d * 0.22]}>
        <boxGeometry args={[0.28, 0.46, 0.28]} />
        <meshStandardMaterial color="#6d5c4c" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.95, doorZ]}>
        <boxGeometry args={[0.86, 1.55, 0.07]} />
        <meshStandardMaterial color={WOOD} roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.06, doorZ + 0.46]} receiveShadow>
        <boxGeometry args={[1.25, 0.1, 0.62]} />
        <meshStandardMaterial color={STONE} roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.12, doorZ + 0.46]}>
        <boxGeometry args={[0.62, 0.025, 0.28]} />
        <meshStandardMaterial color="#5c5852" roughness={0.55} />
      </mesh>
      {id === 'west' ? (
        <mesh position={[0.2, 0.13, doorZ + 0.78]}>
          <boxGeometry args={[0.7, 0.03, 0.08]} />
          <meshStandardMaterial color="#6e3834" roughness={0.6} />
        </mesh>
      ) : null}
    </group>
  );
}

function Well() {
  const { x, z } = VILLAGE.well;
  const y = terrainHeight(x, z);
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.7, 0.78, 0.76, 8]} />
        <meshStandardMaterial color="#7a756c" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.12, 8]} />
        <meshStandardMaterial color="#1c2428" roughness={0.4} />
      </mesh>
    </group>
  );
}

/** 晒不干的青褐松针。匾是湿的，地上也散着几根。 */
function Rack() {
  const { x, z } = VILLAGE.rack;
  const y = terrainHeight(x, z);
  return (
    <group position={[x, y, z]}>
      <mesh position={[-0.7, 0.7, 0]}>
        <boxGeometry args={[0.08, 1.4, 0.08]} />
        <meshStandardMaterial color="#5c4634" roughness={0.9} />
      </mesh>
      <mesh position={[0.7, 0.7, 0]}>
        <boxGeometry args={[0.08, 1.4, 0.08]} />
        <meshStandardMaterial color="#5c4634" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[1.6, 0.06, 0.06]} />
        <meshStandardMaterial color="#5c4634" roughness={0.9} />
      </mesh>
      <mesh position={[0.15, 0.42, 0.55]}>
        <cylinderGeometry args={[0.46, 0.4, 0.08, 8]} />
        <meshStandardMaterial color="#6b5338" roughness={0.85} />
      </mesh>
      <mesh position={[0.15, 0.48, 0.55]}>
        <cylinderGeometry args={[0.38, 0.38, 0.06, 8]} />
        <meshStandardMaterial color="#3c4a2e" roughness={0.95} />
      </mesh>
      <mesh position={[-0.35, 0.03, 0.85]} rotation={[0, 0.4, 0]}>
        <boxGeometry args={[0.03, 0.012, 0.22]} />
        <meshStandardMaterial color="#3c4a2e" roughness={0.95} />
      </mesh>
      <mesh position={[0.55, 0.03, 0.95]} rotation={[0, -0.6, 0]}>
        <boxGeometry args={[0.03, 0.012, 0.18]} />
        <meshStandardMaterial color="#4a5534" roughness={0.95} />
      </mesh>
      <mesh position={[0.2, 0.03, 1.15]} rotation={[0, 1.1, 0]}>
        <boxGeometry args={[0.03, 0.012, 0.2]} />
        <meshStandardMaterial color="#3c4a2e" roughness={0.95} />
      </mesh>
    </group>
  );
}

function BlankStele() {
  const { x, z } = VILLAGE.stele;
  const y = terrainHeight(x, z);
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <boxGeometry args={[0.9, 0.24, 0.5]} />
        <meshStandardMaterial color="#6f6b64" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <boxGeometry args={[0.62, 1.25, 0.2]} />
        <meshStandardMaterial color="#b7b2a8" roughness={0.62} />
      </mesh>
    </group>
  );
}

function UpTrail() {
  const [open, setOpen] = useState(() => chapter.beat === 'envoy');
  useFrame(() => {
    const next = chapter.beat === 'envoy';
    setOpen((prev) => (prev === next ? prev : next));
  });
  if (!open) return null;
  return <MapGate {...GATE_TRAIL} onEnter={leaveVillage} />;
}

function People() {
  const [view, setView] = useState(() => chapterView());
  useFrame(() => {
    const next = chapterView();
    setView((prev) => {
      if (
        prev.wanPose?.key === next.wanPose?.key
        && prev.qingPose?.key === next.qingPose?.key
        && prev.xiePose?.key === next.xiePose?.key
        && prev.envoy === next.envoy
      ) return prev;
      return next;
    });
  });
  return (
    <group>
      <Stand url={ELDER} position={feet(VILLAGE.elder.x, VILLAGE.elder.z)} />
      <Stand url={WOMAN} position={feet(VILLAGE.yard.x, VILLAGE.yard.z)} />
      <Stand url={CHILD} position={feet(VILLAGE.child.x, VILLAGE.child.z)} height={1.12} />
      {view.wanPose ? <Stand url={view.wanPose.url} position={feet(view.wanPose.x, view.wanPose.z)} /> : null}
      {view.qingPose ? <Stand url={view.qingPose.url} position={feet(view.qingPose.x, view.qingPose.z)} /> : null}
      {view.xiePose ? <XieKnock pose={view.xiePose} /> : null}
      {view.envoy ? <Stand url={ENVOY} position={feet(VILLAGE.envoy.x, VILLAGE.envoy.z)} /> : null}
      {view.envoy ? <EnvoySeals position={feet(VILLAGE.envoy.x, VILLAGE.envoy.z)} /> : null}
    </group>
  );
}

export default function BujianScene() {
  return (
    <group>
      <HeightMesh heightAt={terrainHeight} half={HALF} seg={36} paint={groundPaint} />
      {HOUSES.map((house) => (
        <House key={house.id} {...house} />
      ))}
      <Well />
      <Rack />
      <BlankStele />
      <People />
      <MapGate {...GATE_SONG} onEnter={returnSong} />
      <UpTrail />
    </group>
  );
}
