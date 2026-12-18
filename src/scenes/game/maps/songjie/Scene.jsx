import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../../lib/publicUrl';
import Stand from '../../story/Stand';
import { chapter, leaveSong, returnRoad } from '../../story/chapter1';
import { hasRelic } from '../../story/relics';
import { combat, world } from '../../stores/combatStore';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import RelicPiece from '../kit/relicPiece';
import StoneBridge from '../kit/StoneBridge';
import Stream from '../kit/Stream';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { getMeadow, groundPaint } from './dress';
import { BRIDGE, CREEK, GRID_X, GRID_Z, bridgeEnds, groundHeight, roadCenterX, stepCenters, terrainHeight } from './heightfield';
import FarVillage from './FarVillage';

/** 松林底下暗，草色压一档。 */
const SHADE_GREEN = ['#3c4a36', '#4d5f40', '#62714a'];

/** 回门前山道的石碑、往不见村的石门。位置跟剧情热点共用一份坐标。 */
const GATE_ROAD = gateOf('songjie', 'yudao');
const GATE_VILLAGE = gateOf('songjie', 'bujian');

const WAN = publicUrl('/portraits/wanning/wanning-stand.png');
const XIE = publicUrl('/portraits/xie/xie-stand.png');
const QIN = publicUrl('/portraits/qin/qin-stand.png');
const faceV = new THREE.Vector3();

function release(mesh) {
  mesh.geometry.dispose();
  mesh.material.dispose();
  mesh.dispose();
}

function cardTexture(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 128, 160);
  draw(g);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function steleMap() {
  return cardTexture((g) => {
    g.fillStyle = '#8d877c';
    g.fillRect(28, 8, 72, 144);
    g.fillStyle = '#2a261f';
    g.font = '28px serif';
    g.textAlign = 'center';
    ['松', '风', '古', '道'].forEach((ch, i) => g.fillText(ch, 64, 42 + i * 32));
  });
}

function guestMap() {
  return cardTexture((g) => {
    g.fillStyle = 'rgba(214,216,210,0.82)';
    g.beginPath();
    g.ellipse(64, 36, 16, 18, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(40, 54, 48, 78);
    g.fillStyle = 'rgba(90,94,88,0.45)';
    g.fillRect(46, 70, 36, 8);
  });
}

function Face({ map, position, size = [0.7, 0.9] }) {
  const ref = useRef(null);
  useFrame(({ camera }) => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.getWorldPosition(faceV);
    mesh.rotation.y = Math.atan2(camera.position.x - faceV.x, camera.position.z - faceV.z);
  });
  return (
    <mesh ref={ref} position={position}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={map} transparent depthWrite={false} />
    </mesh>
  );
}

function Steps() {
  const mesh = useMemo(() => {
    const zs = stepCenters();
    const geo = new THREE.BoxGeometry(5.2, 0.08, 2.62);
    const mat = new THREE.MeshStandardMaterial({ color: '#9a9184', roughness: 0.93 });
    const im = new THREE.InstancedMesh(geo, mat, zs.length);
    im.receiveShadow = true;
    im.frustumCulled = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3(1, 1, 1);
    zs.forEach((z, i) => {
      const x = roadCenterX(z);
      const slope = (roadCenterX(z - 0.5) - roadCenterX(z + 0.5)) / 1.0;
      q.setFromEuler(new THREE.Euler(0, Math.atan(slope), 0));
      pos.set(x, terrainHeight(x, z) + 0.04, z);
      m.compose(pos, q, scl);
      im.setMatrixAt(i, m);
    });
    return im;
  }, []);
  useEffect(() => () => release(mesh), [mesh]);
  return <primitive object={mesh} />;
}

function Marks() {
  const stele = useMemo(() => steleMap(), []);
  const guestTex = useMemo(() => guestMap(), []);
  const guest = useRef(null);
  const gleam = useRef(null);
  const resin = useRef(null);
  useFrame(() => {
    if (guest.current) guest.current.visible = chapter.woke !== true;
    if (gleam.current) gleam.current.visible = chapter.woke === true;
    if (resin.current) resin.current.visible = !hasRelic('resin');
  });
  const steleY = terrainHeight(-3.4, 44);
  const holeY = terrainHeight(-6.2, 16);
  const guestY = terrainHeight(0.2, -16);
  return (
    <group>
      <mesh position={[-3.4, steleY + 0.55, 44]} castShadow>
        <boxGeometry args={[0.7, 1.15, 0.22]} />
        <meshStandardMaterial color="#7a746a" roughness={0.94} />
      </mesh>
      <Face map={stele} position={[-3.4, steleY + 1.15, 44.16]} size={[0.62, 0.78]} />
      <group position={[-6.2, holeY, 16]}>
        <mesh position={[0, 0.45, 0]}>
          <boxGeometry args={[0.85, 0.9, 0.4]} />
          <meshStandardMaterial color="#2a241c" roughness={0.95} />
        </mesh>
        <group ref={resin} position={[0, 0.48, 0.22]}>
          <RelicPiece kind="resin" castShadow={false} />
        </group>
      </group>
      <group ref={guest} position={[0.2, guestY, -16]}>
        <Face map={guestTex} position={[0, 0.95, 0]} size={[0.72, 1.15]} />
      </group>
      <mesh ref={gleam} visible={false} position={[0.2, guestY + 0.08, -16]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.7, 16]} />
        <meshBasicMaterial color="#efe6cf" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function Along() {
  const wan = useRef(null);
  const xieY = terrainHeight(3.4, -40);
  useFrame(() => {
    const group = wan.current;
    if (!group) return;
    const withHer = chapter.fork === 'together' || chapter.caught;
    group.visible = withHer;
    if (!withHer) return;
    const tx = 1.5;
    const tz = world.z + 2.8;
    group.position.x += (tx - group.position.x) * 0.06;
    group.position.z += (tz - group.position.z) * 0.06;
    const y = terrainHeight(group.position.x, group.position.z);
    group.position.y += (y - group.position.y) * 0.2;
  });
  return (
    <group>
      <group ref={wan} position={[1.5, terrainHeight(1.5, 60), 60]}>
        <Stand url={WAN} position={[0, 0, 0]} />
      </group>
      <group position={[3.4, xieY, -40]}>
        <Stand url={XIE} position={[0, 0, 0]} />
      </group>
      <Stand url={QIN} position={[8.55, terrainHeight(8.55, 29.75), 29.75]} />
    </group>
  );
}

/** 南段石阶到旧客前面这一截是深雾。站太久会迷向、慢慢磨血，撒驱雾散就退开。 */
function DeepMist() {
  const dwell = useRef(0);
  useEffect(() => () => {
    world.mistLost = false;
    world.mistClear = 0;
  }, []);
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    if (world.paused) return;
    if (world.mistClear > 0) {
      world.mistClear = Math.max(0, world.mistClear - step);
      world.mistLost = false;
      dwell.current = 0;
      return;
    }
    const off = Math.abs(world.x - roadCenterX(world.z));
    const inFog = world.z < 50 && world.z > -8 && off < 7.5;
    dwell.current = inFog ? dwell.current + step : Math.max(0, dwell.current - step * 1.5);
    const lost = dwell.current > 16;
    if (lost && !world.mistLost) {
      combat.toast = '雾太浓了，脚步有点偏';
      combat.toastAge = 2.2;
    }
    world.mistLost = lost;
    if (lost && !combat.dead) combat.hp = Math.max(1, combat.hp - step * 0.55);
  });
  return null;
}

export default function SongjieScene() {
  const [deckWest, deckEast] = bridgeEnds();
  return (
    <group>
      <GridGround heightAt={groundHeight} xs={GRID_X} zs={GRID_Z} paint={groundPaint} />
      <Meadow points={getMeadow()} palette={SHADE_GREEN} />
      <Stream points={CREEK} heightAt={groundHeight} step={1.2} color="#63858a" shallow="#a6bcb8" />
      <StoneBridge deck={BRIDGE} y0={deckWest} y1={deckEast} />
      <FarVillage />
      <Steps />
      <Marks />
      <Along />
      <DeepMist />
      <MapGate {...GATE_ROAD} onEnter={returnRoad} />
      <MapGate {...GATE_VILLAGE} onEnter={leaveSong} />
    </group>
  );
}
