import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { noteAskFight, returnTingfeng } from '../../story/chapter1';
import { rite, tickRite } from '../../story/askRite';
import { story } from '../../story/storyStore';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import Ch4Cast from '../kit/Ch4Cast';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import AskPad from '../kit/AskPad';
import { getMeadow, groundPaint } from './dress';
import { BORDER_OUT, CLOUD_Y, GRID_X, GRID_Z, HALF, PAD, PAD_Y, groundHeight, terrainHeight } from './heightfield';
import { ASK, ASK_RADIUS } from './layout';

const BACK = gateOf('ch4-qingshan', 'ch4-tingfeng');

function AskRing() {
  const y = terrainHeight(ASK.x, ASK.z);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ASK.x, y + 0.04, ASK.z]}>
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
      q.scale.setScalar(rite.quake.warn > 0 ? 0.55 : 1);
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
        <mesh key={i} ref={(node) => { seals.current[i] = node; }} rotation={[-Math.PI / 2, 0, 0]} visible={false} material={sealMat}>
          <ringGeometry args={[2.55, 3, 24]} />
        </mesh>
      ))}
      <mesh ref={quake} rotation={[-Math.PI / 2, 0, 0]} visible={false} material={quakeMat}>
        <ringGeometry args={[3.6, 4.2, 28]} />
      </mesh>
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

export default function QingshanScene() {
  return (
    <group>
      <GridGround heightAt={groundHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Meadow points={getMeadow()} />
      <CloudSea y={CLOUD_Y - 0.8} size={540} seed={23} />
      <FarPeaks half={HALF} border={BORDER_OUT} y={CLOUD_Y - 0.2} seed={23} />
      <AskPad x={PAD.x} y={PAD_Y} z={PAD.z} />
      <AskRing />
      <RiteMarks />
      <MapGate {...BACK} onEnter={returnTingfeng} />
      <Ch4Cast />
      <WatchRite />
    </group>
  );
}
