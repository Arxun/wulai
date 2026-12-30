import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../../lib/publicUrl';
import Stand from '../../story/Stand';
import { chapter, leaveSong, noteSong, returnRoad } from '../../story/chapter1';
import { hasRelic } from '../../story/relics';
import { combat, world } from '../../stores/combatStore';
import { getMonsterPack } from '../../monsters/pack';
import Chest from '../kit/Chest';
import GridGround from '../kit/GridGround';
import Meadow from '../kit/Meadow';
import RelicPiece from '../kit/relicPiece';
import StoneBridge from '../kit/StoneBridge';
import Stream from '../kit/Stream';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { getMeadow, groundPaint } from './dress';
import { MAP_ENV } from './env';
import { BRIDGE, CREEK, GRID_X, GRID_Z, bridgeEnds, forkPathDist, groundHeight, mainPathDist, stepPoses, terrainHeight } from './heightfield';
import FarVillage from './FarVillage';
import XieSparStage from './XieSparStage';
import { isXieVisualHold } from '../../story/xieSparDuel';

/** 松林底下暗，草色压一档。 */
const SHADE_GREEN = ['#3c4a36', '#4d5f40', '#62714a'];

/** 回门前山道的石碑、往不见村的石门。位置跟剧情热点共用一份坐标。 */
const GATE_ROAD = gateOf('songjie', 'yudao');
const GATE_VILLAGE = gateOf('songjie', 'bujian');

const WAN = publicUrl('/portraits/wanning/wanning-stand.png');
const XIE = publicUrl('/portraits/xie/xie-stand.png');
const QIN = publicUrl('/portraits/qin/qin-stand.png');
const GUEST = publicUrl('/portraits/guest/guest-stand.png');
const STELE_URL = publicUrl('/models/songjie/songfeng-stele.glb');
const HALF_URL = publicUrl('/models/songjie/stele-half.glb');
const STEP_URLS = [
  publicUrl('/models/songjie/stone-step-a.glb'),
  publicUrl('/models/songjie/stone-step-b.glb'),
  publicUrl('/models/songjie/stone-step-c.glb'),
];
const DRACO_PATH = publicUrl('/draco/gltf/');
useGLTF.preload(STELE_URL, DRACO_PATH, false);
useGLTF.preload(HALF_URL, DRACO_PATH, false);
for (const url of STEP_URLS) useGLTF.preload(url, DRACO_PATH, false);

function release(mesh) {
  mesh.geometry.dispose();
  mesh.material.dispose();
  mesh.dispose();
}

function paintStone(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    const painted = node.geometry?.getAttribute('color_1');
    if (painted) node.geometry.setAttribute('color', painted);
    node.castShadow = true;
    node.receiveShadow = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      mat.vertexColors = true;
      mat.metalness = 0;
      mat.roughness = 1;
    }
  });
}

function StoneProp({ url, position, rotation = [0, 0, 0], visible = true }) {
  const gltf = useGLTF(url, DRACO_PATH, false);
  const model = useMemo(() => {
    const root = gltf.scene.clone(true);
    paintStone(root);
    return root;
  }, [gltf]);
  return <primitive object={model} position={position} rotation={rotation} visible={visible} />;
}

function Steles() {
  const half = useRef(null);
  const steleY = terrainHeight(-3.4, 44);
  const halfY = terrainHeight(-4.85, 43.6);
  useFrame(() => {
    if (half.current) half.current.visible = !chapter.qinStele && !chapter.qinDone;
  });
  return (
    <Suspense fallback={null}>
      <StoneProp url={STELE_URL} position={[-3.4, steleY, 44]} />
      <group ref={half} position={[-4.85, halfY, 43.6]} rotation={[0, 0.3, 0]}>
        <StoneProp url={HALF_URL} position={[0, 0, 0]} />
      </group>
    </Suspense>
  );
}

function stepAsset(gltf) {
  let src = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((node) => {
    if (!src && node.isMesh) src = node;
  });
  const geo = src.geometry.clone();
  geo.applyMatrix4(src.matrixWorld);
  const painted = geo.getAttribute('color_1') || geo.getAttribute('color');
  if (painted) geo.setAttribute('color', painted);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  return { geo, mat };
}

function Steps() {
  const a = useGLTF(STEP_URLS[0], DRACO_PATH, false);
  const b = useGLTF(STEP_URLS[1], DRACO_PATH, false);
  const c = useGLTF(STEP_URLS[2], DRACO_PATH, false);
  const meshes = useMemo(() => {
    const poses = stepPoses();
    const assets = [stepAsset(a), stepAsset(b), stepAsset(c)];
    const buckets = [[], [], []];
    poses.forEach((step, i) => buckets[i % 3].push(step));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    return assets.map((asset, v) => {
      const list = buckets[v];
      const im = new THREE.InstancedMesh(asset.geo, asset.mat, Math.max(1, list.length));
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.count = list.length;
      list.forEach((step, i) => {
        q.setFromEuler(new THREE.Euler(0, step.yaw, 0));
        pos.set(step.x, terrainHeight(step.x, step.z) - 0.012, step.z);
        const s = step.width / 5.2;
        scl.set(s, 1, step.width > 4 ? 1 : 0.9);
        m.compose(pos, q, scl);
        im.setMatrixAt(i, m);
      });
      return im;
    });
  }, [a, b, c]);
  useEffect(() => () => meshes.forEach(release), [meshes]);
  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={STEP_URLS[i]} object={mesh} />
      ))}
    </group>
  );
}

function Marks() {
  const guest = useRef(null);
  const gleam = useRef(null);
  const bowl = useRef(null);
  const resin = useRef(null);
  useFrame(() => {
    if (guest.current) guest.current.visible = chapter.woke !== true;
    if (gleam.current) gleam.current.visible = chapter.woke === true;
    if (bowl.current) bowl.current.visible = chapter.woke === true;
    if (resin.current) resin.current.visible = !hasRelic('resin');
  });
  const holeY = terrainHeight(-6.2, 16);
  const guestY = terrainHeight(0.2, -16);
  return (
    <group>
      <Steles />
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
        <Stand url={GUEST} position={[0, 0, 0]} />
      </group>
      <mesh ref={gleam} visible={false} position={[0.2, guestY + 0.08, -16]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.7, 16]} />
        <meshBasicMaterial color="#efe6cf" transparent opacity={0.55} />
      </mesh>
      <group ref={bowl} visible={false} position={[0.55, guestY, -15.6]}>
        <RelicPiece kind="rice" castShadow={false} />
      </group>
    </group>
  );
}

function Along() {
  const wan = useRef(null);
  const xie = useRef(null);
  const xieY = terrainHeight(3.4, -40);
  useFrame(() => {
    const group = wan.current;
    if (group) {
      group.visible = true;
      const tx = 1.5;
      const tz = world.z + 2.8;
      group.position.x += (tx - group.position.x) * 0.06;
      group.position.z += (tz - group.position.z) * 0.06;
      const y = terrainHeight(group.position.x, group.position.z);
      group.position.y += (y - group.position.y) * 0.2;
    }
    if (xie.current) xie.current.visible = !chapter.xieGone && !(chapter.xieSpar > 0) && !isXieVisualHold();
  });
  return (
    <group>
      <group ref={wan} position={[1.5, terrainHeight(1.5, 60), 60]}>
        <Stand url={WAN} position={[0, 0, 0]} />
      </group>
      <group ref={xie} position={[3.4, xieY, -40]}>
        <Stand url={XIE} position={[0, 0, 0]} />
      </group>
      <Stand url={QIN} position={[8.55, terrainHeight(8.55, 29.75), 29.75]} />
    </group>
  );
}

function WatchSong() {
  useFrame((_, dt) => {
    noteSong(getMonsterPack(), dt);
  });
  return null;
}

/** 松间石阶浓雾参数与驱雾退开后的视野参数（退雾后近处清透、远处仍留薄雾林意）。 */
export const SONG_FOG_BASE = { near: MAP_ENV.fog[1], far: MAP_ENV.fog[2] };
export const SONG_FOG_CLEARED = { near: 26, far: 88 };

/** 纯函数：根据退雾混合度 mix(0..1) 返回线性雾 near/far（Node 可直接验证「用了驱雾散雾真的散开」）。 */
export function songMistFogRange(mix) {
  const m = Math.max(0, Math.min(1, Number(mix) || 0));
  return {
    near: SONG_FOG_BASE.near + (SONG_FOG_CLEARED.near - SONG_FOG_BASE.near) * m,
    far: SONG_FOG_BASE.far + (SONG_FOG_CLEARED.far - SONG_FOG_BASE.far) * m,
  };
}

/** 南段石阶到旧客前面这一截是深雾。站太久会迷向、慢慢磨血；撒驱雾散/松脂/磷粉后画面浓雾真实退开。 */
function DeepMist() {
  const scene = useThree((s) => s.scene);
  const dwell = useRef(0);
  const fogMix = useRef(0);
  const prevClear = useRef(0);
  const pulseT = useRef(99);
  const pulseOrigin = useRef([0, 0, 0]);
  const ringRef = useRef(null);
  const ringMatRef = useRef(null);

  useEffect(() => () => {
    world.mistLost = false;
    world.mistClear = 0;
    // 离开松间石阶恢复原始雾距，绝不把退雾参数带到别的图
    if (scene?.fog && 'near' in scene.fog) {
      scene.fog.near = SONG_FOG_BASE.near;
      scene.fog.far = SONG_FOG_BASE.far;
    }
  }, [scene]);

  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    if (!world.paused) {
      if (world.mistClear > 0) {
        world.mistClear = Math.max(0, world.mistClear - step);
        world.mistLost = false;
        dwell.current = 0;
      } else {
        const onMain = mainPathDist(world.x, world.z) < 7.5;
        const onFork = forkPathDist(world.x, world.z) < 3.4;
        const inFog = world.z < 50 && world.z > -8 && (onMain || onFork);
        dwell.current = inFog ? dwell.current + step : Math.max(0, dwell.current - step * 1.5);
        const lost = dwell.current > 16;
        if (lost && !world.mistLost) {
          combat.toast = '雾太浓了，脚步有点偏';
          combat.toastAge = 2.2;
        }
        world.mistLost = lost;
        if (lost && !combat.dead) combat.hp = Math.max(1, combat.hp - step * 0.55);
      }
      // 刚撒下清雾（mistClear 数值上跳）时触发一圈可见的地面散雾光环
      if (world.mistClear > prevClear.current + 0.5) {
        pulseT.current = 0;
        pulseOrigin.current = [world.x, terrainHeight(world.x, world.z) + 0.14, world.z];
      }
      prevClear.current = world.mistClear;

      // 退雾混合度：撒开后快速退开，剩最后 3 秒时平缓回浓给玩家预警
      const goal = world.mistClear > 3 ? 1 : Math.max(0, world.mistClear / 3);
      fogMix.current += (goal - fogMix.current) * Math.min(1, step * 3.2);
      if (Math.abs(goal - fogMix.current) < 0.002) fogMix.current = goal;
      pulseT.current += step;
    }

    // 每帧同步 scene.fog（暂停时也保持当前雾距，不被外部覆盖）
    if (scene?.fog && 'near' in scene.fog) {
      const range = songMistFogRange(fogMix.current);
      scene.fog.near = range.near;
      scene.fog.far = range.far;
    }

    // 地面退雾光环动画（纯视觉零音效，单 mesh 更新矩阵/透明度，不分配临时对象）
    const ring = ringRef.current;
    if (ring) {
      const t = pulseT.current / 1.15;
      if (t >= 0 && t < 1) {
        const ease = 1 - (1 - t) * (1 - t);
        const r = 2 + 27 * ease;
        ring.visible = true;
        ring.position.set(pulseOrigin.current[0], pulseOrigin.current[1], pulseOrigin.current[2]);
        ring.scale.set(r, r, 1);
        if (ringMatRef.current) ringMatRef.current.opacity = 0.62 * (1 - t);
      } else {
        ring.visible = false;
        if (ringMatRef.current) ringMatRef.current.opacity = 0;
      }
    }
  });

  return (
    <mesh ref={ringRef} visible={false} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
      <ringGeometry args={[0.88, 1, 64]} />
      <meshBasicMaterial ref={ringMatRef} color="#d6efe4" transparent opacity={0} depthWrite={false} fog={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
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
      <Suspense fallback={null}>
        <Steps />
        <Chest flag="songChest" position={[-3.0, terrainHeight(-3.0, -32.4), -32.4]} rotation={[0, Math.PI, 0]} />
        <Chest flag="songChestSW" position={[-18, terrainHeight(-18, 52), 52]} rotation={[0, Math.PI / 2, 0]} />
        <Chest flag="songChestSE" position={[16, terrainHeight(16, 50), 50]} rotation={[0, -Math.PI / 2, 0]} />
        <Chest flag="songChestNE" position={[12, terrainHeight(12, -52), -52]} rotation={[0, -Math.PI / 2, 0]} />
        <Chest flag="songChestFork" position={[-14.4, terrainHeight(-14.4, -3.2), -3.2]} rotation={[0, Math.PI / 2, 0]} />
        <Chest flag="songChestWest" position={[-22, terrainHeight(-22, 36), 36]} rotation={[0, Math.PI / 2, 0]} />
      </Suspense>
      <Marks />
      <Along />
      <DeepMist />
      <WatchSong />
      <Suspense fallback={null}>
        <XieSparStage />
      </Suspense>
      <MapGate {...GATE_ROAD} onEnter={returnRoad} />
      <MapGate {...GATE_VILLAGE} onEnter={leaveSong} />
    </group>
  );
}
