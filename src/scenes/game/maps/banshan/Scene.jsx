import { useFrame } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import Stand from '../../story/Stand';
import { canLeaveInn, chapter, chapterView, leaveInn, startInn } from '../../story/chapter1';
import { FxLight } from '../../fx/FxLight';
import MapGate from '../MapGate';
import { gateOf } from '../links';
import { Piece, WoodFloor } from '../kit/Furnish';
import RelicPiece from '../kit/relicPiece';
import { ROOM } from './furnish';

/** 通往门前山道的木牌。位置跟剧情热点共用一份坐标。 */
const GATE_ROAD = gateOf('banshan', 'yudao');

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
      <WanNing />
    </group>
  );
}
