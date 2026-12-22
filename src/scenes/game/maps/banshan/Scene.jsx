import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import Stand from '../../story/Stand';
import { canLeaveInn, chapter, chapterView, leaveInn, noteInnWander, startInn } from '../../story/chapter1';
import { world } from '../../stores/combatStore';
import { FxLight } from '../../fx/FxLight';
import MapGate from '../MapGate';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { propMesh } from '../kit/props';
import { gateOf } from '../links';
import { Piece, WoodFloor } from '../kit/Furnish';
import RelicPiece from '../kit/relicPiece';
import { ROOM } from './furnish';

/** 通往门前山道的木牌。位置跟剧情热点共用一份坐标。 */
const GATE_ROAD = gateOf('banshan', 'yudao');

function Prop({ kind, ...props }) {
  const geometry = useMemo(() => propMesh(kind), [kind]);
  return <FacetMesh geometry={geometry} roughness={0.9} {...props} />;
}

function dressKey() {
  return `${chapter.beat}|${chapter.soup ? 1 : 0}|${chapter.letter ? 1 : 0}`;
}

/** 刨花、热汤、耳环、密信跟着这一拍出现。耳环留到她出门前自己收走。 */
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

const WALL_H = 2.15;

function Box({ position, args, color, roughness = 0.86 }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={args} />
      <meshStandardMaterial color={color} roughness={roughness} />
    </mesh>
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
  useFrame(() => {
    const next = chapterView().wanPose;
    setPose((prev) => {
      if (!next && !prev) return prev;
      if (prev && next && prev.key === next.key) return prev;
      return next;
    });
  });
  if (!pose) return null;
  return <Stand url={pose.url} position={[pose.x, 0, pose.z]} yaw={pose.yaw} />;
}

/** 南门口：门框、门槛和两扇向屋里敞开的木门。门扇不挡路，也不做碰撞。 */
function InnDoor() {
  const jamb = '#3a261c';
  const leaf = '#7a5340';
  const panel = '#5a3b2c';
  const lintel = '#c4a574';
  return (
    <group position={[0, 0, 6.15]}>
      <Box position={[-1.32, WALL_H / 2, 0]} args={[0.22, WALL_H, 0.36]} color={jamb} />
      <Box position={[1.32, WALL_H / 2, 0]} args={[0.22, WALL_H, 0.36]} color={jamb} />
      <Box position={[0, 1.96, 0]} args={[2.86, 0.22, 0.42]} color={jamb} />
      <Box position={[0, 2.12, 0.08]} args={[3.15, 0.1, 0.56]} color={lintel} roughness={0.72} />
      <Box position={[0, 0.045, 0.06]} args={[2.5, 0.07, 0.62]} color="#6d5344" />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 1.2, 0, -0.02]} rotation={[0, side * 1.15, 0]}>
          <Box position={[-side * 0.42, 0.96, 0]} args={[0.84, 1.78, 0.055]} color={leaf} />
          <Box position={[-side * 0.42, 0.62, 0.03]} args={[0.62, 0.58, 0.02]} color={panel} />
          <Box position={[-side * 0.42, 1.38, 0.03]} args={[0.62, 0.48, 0.02]} color={panel} />
          <Box position={[-side * 0.78, 0.96, 0.04]} args={[0.045, 0.16, 0.03]} color="#d2c6b4" roughness={0.45} />
        </group>
      ))}
    </group>
  );
}

function YardGate() {
  const [open, setOpen] = useState(() => canLeaveInn());
  useFrame(() => {
    const next = canLeaveInn();
    setOpen((prev) => (prev === next ? prev : next));
  });
  return (
    <group>
      <Box position={[-4.7, 0.42, 8.15]} args={[7, 0.84, 0.12]} color="#4a3428" />
      <Box position={[4.7, 0.42, 8.15]} args={[7, 0.84, 0.12]} color="#4a3428" />
      {open ? null : <Box position={[0, 0.42, 8.15]} args={[2.3, 0.84, 0.12]} color="#4a3428" />}
      {open ? <MapGate {...GATE_ROAD} onEnter={leaveInn} /> : null}
    </group>
  );
}

export default function BanshanScene() {
  useEffect(() => {
    startInn();
  }, []);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.6]} receiveShadow>
        <planeGeometry args={[22, 20]} />
        <meshStandardMaterial color="#6a6258" roughness={1} />
      </mesh>
      <WoodFloor w={11.2} d={10.5} position={[0, 0, 0.7]} />

      <Box position={[-5.9, WALL_H / 2, 0.6]} args={[0.28, WALL_H, 11.2]} color="#a07858" />
      <Box position={[5.9, WALL_H / 2, 0.6]} args={[0.28, WALL_H, 11.2]} color="#a07858" />
      <Box position={[0, WALL_H / 2, -4.85]} args={[11.6, WALL_H, 0.28]} color="#a07858" />
      <Box position={[-3.6, WALL_H / 2, 6.15]} args={[4.4, WALL_H, 0.28]} color="#3b2c22" />
      <Box position={[3.6, WALL_H / 2, 6.15]} args={[4.4, WALL_H, 0.28]} color="#3b2c22" />
      <InnDoor />

      {ROOM.map((it, i) => (
        <Piece
          key={`${it.kind}:${i}`}
          kind={it.kind}
          position={[it.x, it.y || 0, it.z]}
          rotation={[0, it.yaw || 0, 0]}
        />
      ))}
      <FxLight position={[-0.85, 1.32, 1.32]} color="#ffb060" intensity={5} distance={8} decay={2} />

      <YardGate />
      <InnDress />
      <InnWander />
      <WanNing />
      <Prop kind="oilPot" position={[-1.0, 0.92, 1.52]} rotation={[0, 0.3, 0]} />
      <Prop kind="redString" position={[1.02, 0.92, 1.5]} rotation={[0, 0.2, 0]} />
      <Prop kind="saltPack" position={[0.92, 0.92, 1.18]} rotation={[0, -0.2, 0]} />
      <Prop kind="jar" position={[5.0, 0, -3.95]} rotation={[0, 0.4, 0]} />
      <Prop kind="basket" position={[4.75, 0, -3.35]} rotation={[0, 0.2, 0]} />
      <Prop kind="rationPack" position={[3.78, 0, -3.7]} rotation={[0, 0.5, 0]} />
      <Prop kind="teaPot" position={[3.72, 0.78, 3.03]} rotation={[0, 0.6, 0]} />
      <Piece kind="oilLamp" position={[2.98, 0.78, 3.3]} />
      <Prop kind="lantern" position={[1.85, 0, 7.0]} />
      <Prop kind="basket" position={[3.15, 0, 7.18]} rotation={[0, 0.4, 0]} />
      <Prop kind="crate" position={[-3.6, 0, 7.25]} rotation={[0, 0.2, 0]} />
      <Prop kind="rationPack" position={[2.95, 0, 6.72]} rotation={[0, -0.3, 0]} />
    </group>
  );
}
