import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import Arms from './Arms';
import Gear from './Gear';
import Head from './Head';
import Legs from './Legs';
import Torso from './Torso';
import { BODY } from './anatomy';
import { IDLE_RIG } from './rigs';
import { guardFrame } from '../../game/debug/reportError';
import { vehicle } from '../../game/vehicles/runtime';

const PELVIS = BODY.pelvisPivot;
const NECK = BODY.neckPivot;

/** 首屏低模展示的放松站姿：重心略偏一侧、头微转、下巴微收 */
const IDLE_POSE = {
  bodyY: 0,
  lean: 0.014,
  roll: -0.026,
  twist: 0.055,
  legs: [
    { thigh: 0, knee: 0, ankle: 0 },
    { thigh: 0, knee: 0, ankle: 0 },
  ],
  arms: [
    { shoulder: 0, elbow: 0, yaw: 0, roll: 0 },
    { shoulder: 0, elbow: 0, yaw: 0, roll: 0 },
  ],
  headYaw: 0.16,
  headPitch: 0.025,
};

export default function Person({ idle = true, poseRef, rig = IDLE_RIG, ghost = false }) {
  const root = useRef();
  const upper = useRef();
  const head = useRef();
  const fallbackPose = useRef(IDLE_POSE);
  const activePose = poseRef ?? fallbackPose;
  const ghostMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffb24a',
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  useLayoutEffect(() => {
    if (!ghost || !root.current || root.current.userData.ghosted) return;
    root.current.userData.ghosted = true;
    root.current.traverse((o) => {
      if (o.isLight) {
        o.visible = false;
        return;
      }
      if (!o.isMesh || !o.material) return;
      o.castShadow = false;
      o.receiveShadow = false;
      o.material = ghostMat;
    });
  }, [ghost, ghostMat]);

  useFrame(
    guardFrame('lowpoly/Person', ({ clock }) => {
      if (vehicle?.inCar) {
        if (root.current) root.current.visible = false;
        return;
      }
      if (root.current) root.current.visible = true;

      const pose = activePose.current;
      if (!pose) return;
      // 展示模式加一点极轻的呼吸，不影响关节姿势
      const breath = idle && !poseRef ? Math.sin(clock.getElapsedTime() * 1.25) * 0.0014 : 0;
      if (root.current) root.current.position.y = pose.bodyY + breath;
      if (upper.current) upper.current.rotation.set(pose.lean, pose.twist, pose.roll);
      if (head.current) head.current.rotation.set(pose.headPitch, pose.headYaw, 0);
    }),
  );

  return (
    <group ref={root}>
      <Legs rig={rig.legs} poseRef={activePose} />
      <group position={PELVIS}>
        <group ref={upper}>
          <group position={[-PELVIS[0], -PELVIS[1], -PELVIS[2]]}>
            <Torso />
            <Arms rig={rig.arms} poseRef={activePose} />
            <Gear />
            <group position={NECK} ref={head}>
              <group position={[-NECK[0], -NECK[1], -NECK[2]]}>
                <Head />
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
