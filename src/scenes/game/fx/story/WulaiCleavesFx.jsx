import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { FxLight } from '../FxLight';
import { makeFxBatch } from '../../skills/fx/fxBatch';
import { spawnImpact } from '../../skills/fx/impacts';
import { driveSlash, makeArcGeometry, makeSlashMaterial } from '../../skills/fx/fxKit';
import { makeWulaiSwordGeometry } from '../../skills/fx/wulaiSword';

/**
 * 武来一式·万剑破印（素材库 makeWulaiSwordGeometry 金剑几何 + 刀光 shader）：
 * 在小武（from）相对台心（at，本组局部原点）的位置上方结成剑阵、剑尖齐指台心 → 破空齐射 → 金芒横扫与 burst 崩击。
 * 子对象一律用相对外层 group（inst.x/y/z）的局部坐标；纯演出不改战斗状态，无音效。
 */
const { clamp } = THREE.MathUtils;
const SWORDS = 36;
const GOLDEN = 2.39996323;

export default function WulaiCleavesFx({ inst }) {
  const t = useRef(0);
  const burstFired = useRef(false);
  const arcRef = useRef();
  const light = useRef();

  const arcMat = useMemo(() => makeSlashMaterial({ color: '#ffc14d', hot: '#fff8de', flow: 9, core: 0.8 }), []);
  const arcGeo = useMemo(() => makeArcGeometry({ inner: 1.2, outer: 4.2, from: -1.1, to: 1.1, segs: 48, plane: 'face' }), []);
  const swordGeo = useMemo(() => makeWulaiSwordGeometry(), []);
  const swordMat = useMemo(
    () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.97, blending: THREE.NormalBlending, depthWrite: true, side: THREE.DoubleSide }),
    [],
  );
  const swordBatch = useMemo(
    () => ({ swords: makeFxBatch(swordGeo, swordMat, Array.from({ length: SWORDS }, () => '#ffffff'), { opacity: 1, alpha: false }) }),
    [swordGeo, swordMat],
  );

  useEffect(() => () => {
    arcMat.dispose();
    arcGeo.dispose();
    swordMat.dispose();
    swordGeo.dispose();
  }, [arcMat, arcGeo, swordMat, swordGeo]);

  // 相对台心的剑阵中心（小武身侧，至少离台心 4 米不然全挤在一点）
  const originLocal = useMemo(() => {
    let lx = (inst.fromX ?? inst.x) - inst.x;
    let lz = (inst.fromZ ?? inst.z) - inst.z;
    const len = Math.hypot(lx, lz);
    if (len < 3.5) {
      lx = 0;
      lz = 6.5; // 默认台心南侧上空剑阵
    } else if (len > 26) {
      lx = (lx / len) * 12;
      lz = (lz / len) * 12;
    }
    return { x: lx, z: lz };
  }, [inst.x, inst.z, inst.fromX, inst.fromZ]);

  const plusZ = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  const dirV = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.06);
    const time = t.current;

    if (!burstFired.current && time >= 1.18) {
      burstFired.current = true;
      spawnImpact({ x: inst.x, z: inst.z, yaw: 0.4, kind: 'burst', weapon: '', power: 2.0 });
    }

    swordBatch.swords.items.forEach((m, i) => {
      const ring = i % 3;
      const baseA = (i / SWORDS) * Math.PI * 2 * 3;
      const delay = 0.85 + (i % 12) * 0.018;
      const form = clamp((time - (i % 9) * 0.02) / 0.45, 0, 1);
      const shoot = clamp((time - delay) / 0.22, 0, 1);
      const ease = shoot * shoot;
      // 剑阵环心围绕 originLocal，齐射到局部目标 (0, 1.3, 0)
      const ax = originLocal.x + Math.cos(baseA) * (2.2 + ring * 1.0);
      const az = originLocal.z + Math.sin(baseA) * (2.2 + ring * 1.0);
      const ay = 1.3 + ring * 0.6 + Math.sin(time * 3 + i) * 0.07;
      const tx = Math.cos(baseA) * 0.3;
      const tz = Math.sin(baseA) * 0.3;
      const x = ax + (tx - ax) * ease;
      const y = ay + (1.3 - ay) * ease;
      const z = az + (tz - az) * ease;
      const fade = time > delay ? 1 - clamp((time - delay - 0.14) / 0.12, 0, 1) : 1;
      m.position.set(x, y, z);
      dirV.set(tx - x, 1.3 - y, tz - z);
      if (dirV.lengthSq() < 1e-4) dirV.set(0, 0, -1);
      dirV.normalize();
      m.quaternion.setFromUnitVectors(plusZ, dirV);
      m.scale.setScalar(Math.max(0.001, form * 1.05 * Math.max(0.05, fade)));
    });
    swordBatch.swords.sync();

    const swing = clamp((time - 1.1) / 0.5, 0, 1);
    const fadeA = 1 - clamp((time - 1.3) / 1.2, 0, 1);
    if (arcRef.current) {
      arcRef.current.visible = time > 1.05 && fadeA > 0.01;
      arcRef.current.position.set(0, 1.3, 0);
      arcRef.current.rotation.set(0, originLocal.x >= 0 ? 0.2 : -0.2, -0.6 + swing * 1.2);
      arcRef.current.scale.setScalar(0.65 + swing * 0.6);
      driveSlash(arcMat, Math.min(1, swing * 1.7), 0.95, (1 - fadeA) * 0.7, fadeA, time);
    }
    if (light.current) light.current.intensity = time < 1.18 ? time * 6 : (1 - clamp((time - 1.18) / 1.5, 0, 1)) * 24;
    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <group position={[inst.x, inst.y, inst.z]}>
      <primitive object={swordBatch.swords.mesh} />
      <mesh ref={arcRef} geometry={arcGeo} material={arcMat} visible={false} />
      <FxLight ref={light} color="#ffca5f" intensity={0} distance={24} decay={2} position={[0, 2, 0]} />
    </group>
  );
}
