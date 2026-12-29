import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import Stand from '../../story/Stand';
import { canLeaveInn, chapter, chapterView, leaveInn, noteInnWander, startInn } from '../../story/chapter1';
import { world } from '../../stores/combatStore';
import { FxLight } from '../../fx/FxLight';
import MapGate from '../MapGate';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { Piece } from '../kit/Furnish';
import RelicPiece from '../kit/relicPiece';
import { InscriptionBatch } from '../kit/Ch6Scenery';
import { gateOf } from '../links';
import { chapterViewForFrame } from '../../story/castViewFrame';
import {
  GATE_HINGE,
  INN_PLAQUES,
  buildInnGeometry,
  gateLeafGeometry,
  roofSurfaceY,
} from './buildInn';

/** 通往门前山道的木牌。位置跟剧情热点共用一份坐标。 */
const GATE_ROAD = gateOf('banshan', 'yudao');

function dressKey() {
  return `${chapter.beat}|${chapter.soup ? 1 : 0}|${chapter.letter ? 1 : 0}`;
}

/** 刨花、热汤、耳环、密信跟着这一拍出现。耳环留到她出门前自己收走。坐标与原逻辑严格一致。 */
function InnDress() {
  const [key, setKey] = useState(dressKey);
  useFrame(() => {
    const next = dressKey();
    setKey((prev) => (prev === next ? prev : next));
  });
  const [beat, soup, letter] = key.split('|');
  const working = beat === 'start' || beat === 'greet';
  const earringOut = beat === 'start' || beat === 'greet' || beat === 'look' || beat === 'sister' || beat === 'pack';
  return (
    <group>
      {working ? <Piece kind="plank" position={[0.42, 0.92, 1.28]} rotation={[0, 0.25, 0]} /> : null}
      {working ? <Piece kind="woodPlane" position={[-0.04, 0.92, 1.34]} rotation={[0, 0.35, 0]} /> : null}
      {working ? <Piece kind="shavings" position={[0.1, 0.93, 1.48]} /> : null}
      {beat === 'look' && soup === '0' ? <Piece kind="bowl" position={[3.35, 0.78, 3.02]} /> : null}
      {earringOut ? <RelicPiece kind="earring" position={[-0.55, 0.93, 1.58]} /> : null}
      {beat === 'pack' && letter === '0' ? <RelicPiece kind="letter" position={[3.88, 0.8, -2.15]} rotation={[0, 0.5, 0]} /> : null}
    </group>
  );
}

function InnWander() {
  useFrame(() => {
    noteInnWander(world.x, world.z);
  });
  return null;
}

function WanNing() {
  const [pose, setPose] = useState(() => chapterView().wanPose);
  useFrame(({ clock }) => {
    const next = chapterViewForFrame(clock.elapsedTime).wanPose;
    setPose((prev) => {
      if (!next && !prev) return prev;
      if (prev && next && prev.key === next.key) return prev;
      return next;
    });
  });
  if (!pose) return null;
  return <Stand url={pose.url} position={[pose.x, 0, pose.z]} yaw={pose.yaw} />;
}

/**
 * 屋顶 + 上部墙体联动镜头剖切（cutaway）：
 * - 正常在屋里看：青瓦屋顶、椽檩大梁、粉墙全都在，是完整的木屋大堂；
 * - 玩家仍在屋里、但镜头退到四面墙外或被拉到梁架之上时：上部墙体（0.97m 裙板以上）和屋顶一起平滑隐去，
 *   视线越过 0.97m 木裙板直接落到小武和晚宁身上，永远不会被高墙或屋顶挡住；
 * - 玩家自己走到院子里时恢复完整屋舍外观（除非镜头高于屋面俯视）。
 */
function CutawayWall({ geometry, hideRef, children }) {
  const meshRef = useRef(null);
  const matRef = useRef(null);
  const groupRef = useRef(null);
  useFrame((_, dt) => {
    if (!meshRef.current || !matRef.current) return;
    const hide = !!hideRef.current;
    const m = matRef.current;
    m.opacity += ((hide ? 0 : 1) - m.opacity) * Math.min(1, dt * 14);
    if (Math.abs(m.opacity - (hide ? 0 : 1)) < 0.01) m.opacity = hide ? 0 : 1;
    meshRef.current.visible = m.opacity > 0.04;
    m.depthWrite = m.opacity > 0.65;
    if (groupRef.current) groupRef.current.visible = m.opacity > 0.4;
  });
  return (
    <group>
      <mesh ref={meshRef} geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial ref={matRef} vertexColors flatShading roughness={0.86} transparent opacity={1} />
      </mesh>
      {children ? <group ref={groupRef}>{children}</group> : null}
    </group>
  );
}

function CutawayShell({ geo, gateLeavesRef }) {
  // hideRef 用普通可变 ref 对象每帧就地更新，CutawayWall 各自读自己的 flag，免去 React 重渲染
  const flags = useMemo(() => ({ N: { v: false }, S: { v: false }, E: { v: false }, W: { v: false }, roof: { v: false }, gate: { v: false } }), []);
  useFrame((state) => {
    const cam = state.camera.position;
    const playerInside = Math.abs(world.x) < 5.6 && world.z > -4.55 && world.z < 6.05;
    const camHigh = cam.y > 2.88;
    const outW = cam.x < -5.62;
    const outE = cam.x > 5.62;
    const outN = cam.z < -4.58;
    const outS = cam.z > 5.88;
    const anyOut = outW || outE || outN || outS;
    flags.W.current = playerInside && (camHigh || outW);
    flags.E.current = playerInside && (camHigh || outE);
    flags.N.current = playerInside && (camHigh || outN);
    flags.S.current = playerInside && (camHigh || outS);
    flags.roof.current = cam.y > roofSurfaceY(cam.x, cam.z) - 0.25 || (playerInside && (camHigh || anyOut));
    flags.gate.current = playerInside && (camHigh || cam.z > 7.25);
    if (gateLeavesRef?.current) gateLeavesRef.current.visible = !flags.gate.current;
  });
  return (
    <group>
      <CutawayWall geometry={geo.upperN} hideRef={flags.N} />
      <CutawayWall geometry={geo.upperS} hideRef={flags.S}>
        <InscriptionBatch texts={INN_PLAQUES.slice(1)} />
      </CutawayWall>
      <CutawayWall geometry={geo.upperE} hideRef={flags.E} />
      <CutawayWall geometry={geo.upperW} hideRef={flags.W} />
      <CutawayWall geometry={geo.roof} hideRef={flags.roof} />
      <CutawayWall geometry={geo.gatehouse} hideRef={flags.gate}>
        <InscriptionBatch texts={INN_PLAQUES.slice(0, 1)} />
      </CutawayWall>
    </group>
  );
}

/** 院门双扇：未到时候关着（与闭门碰撞盒重合），剧情放行后向院外推开贴到外墙外侧，不挡路也不穿模。 */
function GateLeaves({ groupRef }) {
  const leftRef = useRef(null);
  const rightRef = useRef(null);
  const openRef = useRef(canLeaveInn());
  const geos = useMemo(() => ({ left: gateLeafGeometry(-1), right: gateLeafGeometry(1) }), []);
  useEffect(
    () => () => {
      geos.left.dispose();
      geos.right.dispose();
    },
    [geos],
  );
  useFrame((_, dt) => {
    const open = canLeaveInn();
    openRef.current = open;
    for (const [ref, side] of [[leftRef, -1], [rightRef, 1]]) {
      const g = ref.current;
      if (!g) continue;
      const target = open ? side * (Math.PI / 2) : 0;
      g.rotation.y += (target - g.rotation.y) * Math.min(1, dt * 7);
    }
  });
  return (
    <group ref={groupRef}>
      <group ref={leftRef} position={[-GATE_HINGE.x, 0, GATE_HINGE.z]}>
        <FacetMesh geometry={geos.left} roughness={0.86} />
      </group>
      <group ref={rightRef} position={[GATE_HINGE.x, 0, GATE_HINGE.z]}>
        <FacetMesh geometry={geos.right} roughness={0.86} />
      </group>
    </group>
  );
}

/** 半山夜雨：屋檐下与院外斜织的雨丝（线段合批 1 draw call，避开屋顶 footprint 不往屋里漏雨，纯画面无音效）。 */
function InnRain({ count = 260 }) {
  const { geometry, base } = useMemo(() => {
    const positions = new Float32Array(count * 6);
    const drops = [];
    let seed = 9917;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let n = 0;
    while (n < count) {
      const x = (rnd() - 0.5) * 26;
      const z = (rnd() - 0.5) * 26 + 1.5;
      // 屋顶覆盖 x∈[-6.7,6.7], z∈[-6.45,7.75]，雨只落在屋檐线之外
      if (Math.abs(x) < 6.85 && z > -6.6 && z < 7.95) continue;
      const y = rnd() * 10;
      drops.push({ x, y, z, speed: 8.5 + rnd() * 3.5 });
      n += 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { geometry: geo, base: drops };
  }, [count]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame((_, dt) => {
    const attr = geometry.attributes.position;
    const arr = attr.array;
    const stepDt = Math.min(dt, 0.05);
    for (let i = 0; i < base.length; i++) {
      const d = base[i];
      d.y -= d.speed * stepDt;
      if (d.y < 0) d.y += 10;
      const o = i * 6;
      arr[o] = d.x;
      arr[o + 1] = d.y;
      arr[o + 2] = d.z;
      arr[o + 3] = d.x - 0.045;
      arr[o + 4] = d.y + 0.42;
      arr[o + 5] = d.z + 0.02;
    }
    attr.needsUpdate = true;
  });

  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <lineBasicMaterial color="#c3ced6" transparent opacity={0.34} depthWrite={false} />
    </lineSegments>
  );
}

export default function BanshanScene() {
  useEffect(() => {
    startInn();
  }, []);

  const geo = useMemo(() => buildInnGeometry(), []);
  const gateLeavesRef = useRef(null);
  useEffect(
    () => () => {
      geo.solid.dispose();
      geo.upperN.dispose();
      geo.upperS.dispose();
      geo.upperE.dispose();
      geo.upperW.dispose();
      geo.roof.dispose();
      geo.gatehouse.dispose();
      geo.glow.dispose();
    },
    [geo],
  );

  return (
    <group>
      <FacetMesh geometry={geo.solid} roughness={0.88} />
      <CutawayShell geo={geo} gateLeavesRef={gateLeavesRef} />
      <mesh geometry={geo.glow}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <InnRain />

      {/* 暖光走 FxLightPool（4 盏正好铺满槽位，不额外加真实点光） */}
      <FxLight position={[-0.85, 1.38, 1.32]} color="#ffb060" intensity={5} distance={8} decay={2} />
      <FxLight position={[4.15, 0.65, -1.7]} color="#ff7a35" intensity={3.6} distance={6.5} decay={2} />
      <FxLight position={[2.98, 1.25, 3.3]} color="#ffbe74" intensity={2.6} distance={6} decay={2} />
      <FxLight position={[0, 2.25, 7.35]} color="#ffa84e" intensity={4.5} distance={9} decay={2} />

      {/* 院门：GateLeaves 只管门扇开合，切图触发与原来一样走 MapGate（坐标、范围不变） */}
      <GateLeaves groupRef={gateLeavesRef} />
      <YardTrigger />
      <InnDress />
      <InnWander />
      <WanNing />
    </group>
  );
}

function YardTrigger() {
  const [open, setOpen] = useState(() => canLeaveInn());
  useFrame(() => {
    const next = canLeaveInn();
    setOpen((prev) => (prev === next ? prev : next));
  });
  return open ? <MapGate {...GATE_ROAD} onEnter={leaveInn} /> : null;
}
