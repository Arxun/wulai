import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { FxLight } from '../FxLight';
import { makeFxBatch } from '../../skills/fx/fxBatch';
import { makeGroundMaterial, makeDecalGeometry, drapeDecal } from '../../skills/fx/fxKit';
import { terrainHeight } from '../../maps/ground';

/**
 * 武来蓄势（取自大招「武来」的法阵与聚气视觉语言）：
 * 脚下古篆法阵一圈圈展开旋转，金色光丝螺旋从四周升起往杖尖汇聚。无音效、不碰战斗状态。
 */
const { clamp } = THREE.MathUtils;
const MOTES = 48;

export default function WulaiChargeFx({ inst }) {
  const t = useRef(0);
  const light = useRef();
  const seeds = useMemo(() => Array.from({ length: MOTES }, (_, i) => ((i * 53) % 97) / 97), []);

  const decalGeo = useMemo(() => makeDecalGeometry(36), []);
  const decalMat = useMemo(() => makeGroundMaterial({ color: '#ffb347', hot: '#fff3cf' }), []);
  useEffect(() => {
    drapeDecal(decalGeo, inst.x, inst.z, 5.2, 0, (x, z) => terrainHeight(x, z), 0.12);
  }, [decalGeo, inst.x, inst.z]);

  const batch = useMemo(
    () => ({
      motes: makeFxBatch(
        new THREE.OctahedronGeometry(0.05),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
        Array.from({ length: MOTES }, (_, i) => (i % 2 ? '#ffca5f' : '#fff4d2')),
        { opacity: 1 },
      ),
    }),
    [],
  );

  useEffect(() => () => {
    decalGeo.dispose();
    decalMat.dispose();
    batch.motes.mesh.geometry.dispose();
    batch.motes.mesh.material.dispose();
    batch.motes.mesh.dispose?.();
  }, [decalGeo, decalMat, batch]);

  useFrame((state, dt) => {
    t.current += Math.min(dt, 0.06);
    const time = t.current;
    const rise = clamp(time / 1.0, 0, 1);
    const fade = 1 - clamp((time - (inst.duration - 0.6)) / 0.6, 0, 1);
    const k = rise * fade;

    decalMat.uniforms.uTime.value = state.clock.elapsedTime;
    decalMat.uniforms.uOpacity.value = fade;
    decalMat.uniforms.uSeal.value.set(Math.min(1.1, rise * 1.1), 1.5 * fade, -time * 0.7, 0.96);

    batch.motes.items.forEach((m, i) => {
      const sd = seeds[i];
      const cycle = (time * (0.55 + sd * 0.3) + sd) % 1;
      const r = (1 - cycle) * 3.4 + 0.25;
      const a = sd * Math.PI * 2 + cycle * 4.2;
      m.position.set(Math.cos(a) * r, 0.15 + cycle * 1.9, Math.sin(a) * r);
      m.scale.setScalar((1 - cycle * 0.6) * fade);
      m.opacity = Math.sin(cycle * Math.PI) * fade;
    });
    batch.motes.sync();
    if (light.current) light.current.intensity = k * 11;
    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <>
      <mesh geometry={decalGeo} material={decalMat} renderOrder={3} />
      <group position={[inst.x, inst.y, inst.z]}>
        <primitive object={batch.motes.mesh} />
        <FxLight ref={light} color="#ffc864" intensity={0} distance={14} decay={2} position={[0, 1.4, 0]} />
      </group>
    </>
  );
}
