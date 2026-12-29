import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { guardFrame } from '../../game/debug/reportError';
import Arms from './Arms';
import Head from './Head';
import Torso from './Torso';
import { BODY } from './anatomy';
import { DRIVER_RIG } from './rigs';

/** 与 Person 一致的上半身层级（从骨盆起） */
const PELVIS = BODY.pelvisPivot;
const NECK = BODY.neckPivot;

/**
 * 主驾：头 + 躯干 + 双手（无腿、无背包、无武器）。
 */
export default function DriverBust({ poseRef, active }) {
  const upper = useRef();
  const head = useRef();

  useFrame(
    guardFrame('lowpoly/DriverBust', () => {
      if (active && !active()) return; // 不可见（未在车上）时姿态不变，无需每帧写旋转
      const pose = poseRef?.current;
      if (!pose) return;
      if (upper.current) upper.current.rotation.set(pose.lean, pose.twist, pose.roll);
      if (head.current) head.current.rotation.set(pose.headPitch, pose.headYaw, 0);
    }),
  );

  return (
    <group>
      <group ref={upper}>
        <group position={[-PELVIS[0], -PELVIS[1], -PELVIS[2]]}>
          <Torso />
          <Arms rig={DRIVER_RIG.arms} poseRef={poseRef} active={active} />
          <group position={NECK} ref={head}>
            <group position={[-NECK[0], -NECK[1], -NECK[2]]}>
              <Head />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
