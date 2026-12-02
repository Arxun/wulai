import { useFrame } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import Stand from '../../story/Stand';
import { canLeaveInn, chapterView, leaveInn, startInn } from '../../story/chapter1';
import { FxLight } from '../../fx/FxLight';
import MapGate from '../MapGate';
import { Piece, WoodFloor } from '../kit/Furnish';
import { ROOM } from './furnish';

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
      {open ? <MapGate kind="sign" x={0} z={7.35} label="门前山道" yaw={Math.PI} onEnter={leaveInn} /> : null}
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
      <WanNing />
    </group>
  );
}
