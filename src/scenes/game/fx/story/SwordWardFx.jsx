import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { FxLight } from '../FxLight';
import { driveSlash, makeArcGeometry, makeSlashMaterial } from '../../skills/fx/fxKit';

/**
 * 谢孤鸿剑幕：拦在仙使与青芜之间立起一道青白色弧面剑幕（复用技能库刀光材质与弧形几何）。
 * 只做护人剑光，不篡改正史里他被重印打伤的结果。无音效。
 */
const { clamp } = THREE.MathUtils;

export default function SwordWardFx({ inst }) {
  const t = useRef(0);
  const arcA = useRef();
  const arcB = useRef();
  const light = useRef();

  // from → at 的方向作为护幕正前方（+Z）
  const faceYaw = useMemo(() => {
    const fx = inst.fromX ?? inst.x;
    const fz = inst.fromZ ?? inst.z + 1;
    return Math.atan2(fx - inst.x, fz - inst.z);
  }, [inst.x, inst.z, inst.fromX, inst.fromZ]);

  const geo = useMemo(() => ({
    a: makeArcGeometry({ inner: 1.1, outer: 2.1, from: -0.88, to: 0.88, segs: 44, plane: 'face' }),
    b: makeArcGeometry({ inner: 0.75, outer: 1.65, from: -0.7, to: 0.7, segs: 36, plane: 'face' }),
  }), []);
  const mat = useMemo(() => ({
    a: makeSlashMaterial({ color: '#9be4ff', hot: '#fffbe8', flow: 5, core: 0.72 }),
    b: makeSlashMaterial({ color: '#d4f2ff', hot: '#ffffff', flow: 8, core: 0.6 }),
  }), []);

  useEffect(() => () => {
    geo.a.dispose();
    geo.b.dispose();
    mat.a.dispose();
    mat.b.dispose();
  }, [geo, mat]);

  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.06);
    const time = t.current;
    const rise = clamp(time / 0.35, 0, 1);
    const fade = 1 - clamp((time - (inst.duration - 1.0)) / 1.0, 0, 1);
    const k = rise * fade;
    if (arcA.current) {
      // face 平面弧中点在 +X，绕 Z 转 π/2 后弧顶朝上立在地面
      arcA.current.rotation.set(0, 0, Math.PI / 2 + Math.sin(time * 5) * 0.03);
      arcA.current.scale.set(0.7 + rise * 0.3, 0.6 + rise * 0.45, 1);
      driveSlash(mat.a, 1.0, 0.95, (1 - k) * 0.75, k * 0.85, time);
    }
    if (arcB.current) {
      arcB.current.rotation.set(0, 0, Math.PI / 2 - 0.2 + time * 0.12);
      arcB.current.scale.set(0.75 + rise * 0.25, 0.7 + rise * 0.3, 1);
      driveSlash(mat.b, 1.0, 0.9, (1 - k) * 0.6, k * 0.65, time + 1.3);
    }
    if (light.current) light.current.intensity = k * 7;
    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <group position={[inst.x, inst.y, inst.z]} rotation={[0, faceYaw, 0]}>
      <mesh ref={arcA} geometry={geo.a} material={mat.a} position={[0, 0.25, 0]} />
      <mesh ref={arcB} geometry={geo.b} material={mat.b} position={[0, 0.45, -0.08]} />
      <FxLight ref={light} color="#a6e8ff" intensity={0} distance={10} decay={2} position={[0, 1.4, 0]} />
    </group>
  );
}
