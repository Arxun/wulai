import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../../lib/publicUrl';
import Stand from '../../story/Stand';
import { chapterView, noteAskFight } from '../../story/chapter1';
import { rite, tickRite } from '../../story/askRite';
import { story } from '../../story/storyStore';
import { terrainHeight } from './heightfield';
import { ASK_RADIUS, RIDGE } from './layout';

const ENVOY = publicUrl('/portraits/envoy/envoy-stand.png');

function feet(x, z) {
  return [x, terrainHeight(x, z), z];
}

function AskPad() {
  const y = terrainHeight(RIDGE.ask.x, RIDGE.ask.z);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[RIDGE.ask.x, y + 0.04, RIDGE.ask.z]}>
      <ringGeometry args={[ASK_RADIUS - 0.16, ASK_RADIUS, 32]} />
      <meshStandardMaterial color="#cfc6b4" roughness={0.9} metalness={0} />
    </mesh>
  );
}

function RiteMarks() {
  const seals = useRef([]);
  const quake = useRef();
  useFrame(() => {
    for (let i = 0; i < 3; i++) {
      const mesh = seals.current[i];
      const seal = rite.seals[i];
      if (!mesh) continue;
      mesh.visible = Boolean(rite.on && seal);
      if (!seal) continue;
      mesh.position.set(seal.x, terrainHeight(seal.x, seal.z) + 0.05, seal.z);
    }
    const q = quake.current;
    if (!q) return;
    q.visible = Boolean(rite.on && rite.quake);
    if (rite.quake) {
      q.position.set(rite.quake.x, terrainHeight(rite.quake.x, rite.quake.z) + 0.06, rite.quake.z);
      const k = rite.quake.warn > 0 ? 0.55 : 1;
      q.scale.setScalar(k);
    }
  });
  const sealMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#d4b15a', transparent: true, opacity: 0.38, depthWrite: false }), []);
  const quakeMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#e6c36a', transparent: true, opacity: 0.28, depthWrite: false }), []);
  useEffect(() => () => {
    sealMat.dispose();
    quakeMat.dispose();
  }, [sealMat, quakeMat]);
  return (
    <group>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(node) => { seals.current[i] = node; }}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
          material={sealMat}
        >
          <ringGeometry args={[2.55, 3, 24]} />
        </mesh>
      ))}
      <mesh ref={quake} rotation={[-Math.PI / 2, 0, 0]} visible={false} material={quakeMat}>
        <ringGeometry args={[7.6, 8.2, 28]} />
      </mesh>
    </group>
  );
}

function RidgeCast() {
  const [view, setView] = useState(() => chapterView());
  useFrame(() => {
    const next = chapterView();
    setView((prev) => (
      prev.wanPose?.key === next.wanPose?.key
      && prev.qingPose?.key === next.qingPose?.key
      && prev.envoy === next.envoy
        ? prev
        : next
    ));
  });
  return (
    <group>
      {view.wanPose ? <Stand url={view.wanPose.url} position={feet(view.wanPose.x, view.wanPose.z)} /> : null}
      {view.qingPose ? <Stand url={view.qingPose.url} position={feet(view.qingPose.x, view.qingPose.z)} /> : null}
      {view.envoy ? <Stand url={ENVOY} position={feet(view.envoyPose.x, view.envoyPose.z)} /> : null}
    </group>
  );
}

function WatchRite() {
  useFrame((_, dt) => {
    if (story.talkId) return;
    tickRite(dt);
    noteAskFight();
  });
  return null;
}

export default function HuangshanStory() {
  return (
    <group>
      <AskPad />
      <RiteMarks />
      <RidgeCast />
      <WatchRite />
    </group>
  );
}
