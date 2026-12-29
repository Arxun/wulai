import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { chapter, noteAskFight, noteAskAftercareWatch, returnTingfeng } from '../../story/chapter1';
import { rite, tickRite } from '../../story/askRite';
import { story } from '../../story/storyStore';
import GridGround from '../kit/GridGround';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import Ch4Cast from '../kit/Ch4Cast';
import CloudSea from '../kit/CloudSea';
import FarPeaks from '../kit/FarPeaks';
import AskPad from '../kit/AskPad';
import Waterfall from '../kit/Waterfall';
import { MistDrift, FloatingIsles, BirdFlock, SpringPool } from '../kit/SceneryFx';
import { PaifangGate, Vendor } from '../kit/MarketKit';
import { groundPaint } from './dress';
import {
  BORDER_OUT, CLOUD_Y, GRID_X, GRID_Z, HALF, PAD, PAD_Y, groundHeight, terrainHeight,
} from './heightfield';
import {
  ARCHES, ASK, ASK_RADIUS, BUILDINGS, POND, PROPS, QINGSHAN_DESCEND_LIGHTS, SCENERY, WATERFALL,
} from './layout';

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
    noteAskAftercareWatch();
  });
  return null;
}

/** 祈请后留在请山台引玩家自己走回听风台的金色引路光点（从台心铺到南口前，纯视觉无碰撞）。 */
function DescendGuideLights() {
  const ref = useRef();
  const count = QINGSHAN_DESCEND_LIGHTS.length;
  useFrame((state) => {
    const mesh = ref.current;
    if (!mesh) return;
    const show = chapter.askHeard && !chapter.askDown;
    mesh.visible = show;
    if (!show) return;
    const t = state.clock.elapsedTime;
    const m = new THREE.Matrix4();
    const qt = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const axis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      const [x, z] = QINGSHAN_DESCEND_LIGHTS[i];
      const pulse = 0.8 + Math.sin(t * 3.5 - i * 0.6) * 0.22;
      pos.set(x, terrainHeight(x, z) + 0.09 + Math.sin(t * 2.5 - i) * 0.03, z);
      qt.setFromAxisAngle(axis, t * 1.2 + i);
      sc.set(pulse, pulse, pulse);
      m.compose(pos, qt, sc);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <octahedronGeometry args={[0.17, 0]} />
      <meshBasicMaterial color="#ffd36b" transparent opacity={0.88} toneMapped={false} />
    </instancedMesh>
  );
}

export default function QingshanScene() {
  return (
    <group>
      <GridGround heightAt={groundHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <CloudSea y={CLOUD_Y - 0.8} size={540} seed={23} />
      <FarPeaks half={HALF} border={BORDER_OUT} y={CLOUD_Y - 0.2} seed={23} />
      <AskPad x={PAD.x} y={PAD_Y} z={PAD.z} />
      <MistDrift center={[0, 20]} rx={64} rz={74} yMin={12.5} yMax={17.5} count={12} seed={23} color="#e2e9ee" opacity={0.17} />
      <SpringPool x={POND.x} z={POND.z} rx={POND.rx} rz={POND.rz} y={terrainHeight(POND.x, POND.z)} />
      <Waterfall x={WATERFALL.x} y={WATERFALL.y} z={WATERFALL.z} yaw={WATERFALL.yaw} height={WATERFALL.height} lean={WATERFALL.lean} />
      <FloatingIsles isles={[
        { x: -78, y: 40, z: 16, size: 1.35, top: 'chinesePavilion', topScale: 0.75, yaw: 0.5, topYaw: 0.5, phase: 0.3 },
        { x: 82, y: 46, z: -8, size: 1.15, top: 'sugiCedar', topScale: 0.55, yaw: 1.4, topYaw: 1.4, phase: 1.8 },
        { x: -60, y: 36, z: -78, size: 1.0, top: 'japaneseBlackPine', topScale: 0.7, yaw: 2.2, topYaw: 2.2, phase: 3.2 },
      ]} />
      <BirdFlock count={6} center={[0, 24]} rx={52} rz={62} y={44} seed={19} color="#272c32" size={0.95} />
      {ARCHES.map((a, i) => (
        <PaifangGate key={i} {...a} y={terrainHeight(a.x, a.z)} seed={31 + i * 2} />
      ))}
      <AskRing />
      <RiteMarks />
      <MapGate {...BACK} onEnter={returnTingfeng} />
      <Ch4Cast />
      <WatchRite />
      <Suspense fallback={null}>
        {BUILDINGS.map((b, i) => (
          <Vendor
            key={`b-${i}`}
            id={b.id}
            x={b.x}
            z={b.z}
            y={terrainHeight(b.x, b.z)}
            yaw={b.yaw}
            scale={b.scale}
          />
        ))}
        {PROPS.map((p, i) => (
          <Vendor
            key={`p-${i}`}
            id={p.id}
            x={p.x}
            z={p.z}
            y={terrainHeight(p.x, p.z)}
            yaw={p.yaw}
            scale={p.scale}
          />
        ))}
        {SCENERY.map((s, i) => (
          <Vendor
            key={`s-${i}`}
            id={s.id}
            x={s.x}
            z={s.z}
            y={s.y}
            yaw={s.yaw}
            scale={s.scale}
            noShadow={s.noShadow}
          />
        ))}
      </Suspense>
      <DescendGuideLights />
    </group>
  );
}
