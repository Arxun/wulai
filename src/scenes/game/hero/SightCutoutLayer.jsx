import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { world } from '../stores/combatStore';
import {
  SIGHT_CUT_SPEC,
  attachSightCutout,
  createSightCutoutUniforms,
  getSightCutoutEnabled,
  isSightCutoutMesh,
  projectBodySegToDepth,
} from './sightCutout';

/**
 * 遮挡透视 R3F 控制器（放在 <Player> 之后，确保读到本帧最新主角坐标与相机矩阵）。
 */
export default function SightCutout({ groupRef, mapId }) {
  const { camera } = useThree();
  const uniforms = useRef(null);
  if (!uniforms.current) uniforms.current = createSightCutoutUniforms();
  const restores = useRef([]);
  const seen = useRef(new WeakSet());
  const strength = useRef(0);
  const scratch = useRef({ vLow: new THREE.Vector3(), vHigh: new THREE.Vector3(), feetView: new THREE.Vector3(), upView: new THREE.Vector3() });

  useEffect(() => {
    restores.current = [];
    seen.current = new WeakSet();
    strength.current = 0;
    return () => {
      for (const fn of restores.current) fn();
      restores.current = [];
      seen.current = new WeakSet();
    };
  }, [mapId]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, Math.max(0, rawDt || 0));
    const enabled = getSightCutoutEnabled();
    const target = enabled ? 1 : 0;
    strength.current += (target - strength.current) * (1 - Math.exp(-14 * dt));
    if (Math.abs(strength.current - target) < 0.004) strength.current = target;

    camera.updateMatrixWorld();
    const { vLow, vHigh, feetView, upView } = scratch.current;
    const viewMat = camera.matrixWorldInverse;
    feetView.set(world.x, world.y, world.z).applyMatrix4(viewMat);
    vLow.set(world.x, world.y + SIGHT_CUT_SPEC.bodyLowLift, world.z).applyMatrix4(viewMat);
    vHigh.set(world.x, world.y + SIGHT_CUT_SPEC.bodyHighLift, world.z).applyMatrix4(viewMat);
    const e = viewMat.elements;
    upView.set(e[4], e[5], e[6]).normalize();
    const heroDepth = -vLow.z;

    const seg = projectBodySegToDepth(vLow, vHigh, heroDepth);
    // dot(vPoint, upView) - footProj == 片元相对主角脚底的世界高度差（旋转保内积）
    const footProj = feetView.x * upView.x + feetView.y * upView.y + feetView.z * upView.z;
    uniforms.current.uSightHero.value.set(footProj, 0, heroDepth, strength.current);
    uniforms.current.uSightSeg.value.set(seg.ax, seg.ay, seg.bx, seg.by);
    uniforms.current.uSightUp.value.copy(upView);

    const root = groupRef.current;
    if (!root || !enabled || strength.current <= 0.001) return;

    const lastScan = root.userData.__sightLastScan || 0;
    const now = performance.now();
    if (now - lastScan < 500) return;
    root.userData.__sightLastScan = now;

    root.traverse((obj) => {
      if (seen.current.has(obj) || !isSightCutoutMesh(obj)) return;
      seen.current.add(obj);
      const restore = attachSightCutout(obj, uniforms.current);
      if (restore) restores.current.push(restore);
    });
  });

  return null;
}
