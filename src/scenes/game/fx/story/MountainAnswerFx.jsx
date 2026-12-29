import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { FxLight } from '../FxLight';
import { makeFxBatch } from '../../skills/fx/fxBatch';
import { makeGroundMaterial, makeDecalGeometry, drapeDecal } from '../../skills/fx/fxKit';
import { terrainHeight } from '../../maps/ground';

/**
 * 群山回应「允」：万山光纹如涟漪回拢到请山台，青金柔和天光垂落台心，无数山灵微光缓缓升空。
 * 纯画面无音效，无爆炸刺眼闪白，只留温和宏大的回应感。
 */
const { clamp } = THREE.MathUtils;
const MOTES = 64;

export default function MountainAnswerFx({ inst }) {
  const t = useRef(0);
  const beam = useRef();
  const outerRing = useRef();
  const light = useRef();

  const decalGeo = useMemo(() => makeDecalGeometry(32), []);
  const decalMat = useMemo(() => makeGroundMaterial({ color: '#9fe0c8', hot: '#fff4d4' }), []);
  useEffect(() => {
    drapeDecal(decalGeo, inst.x, inst.z, 14, 0, (x, z) => terrainHeight(x, z), 0.16);
  }, [decalGeo, inst.x, inst.z]);

  const geo = useMemo(() => {
    const cyl = new THREE.CylinderGeometry(1.8, 2.8, 26, 32, 1, true);
    const pos = cyl.attributes.position;
    const col = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const k = (pos.getY(i) + 13) / 26;
      col[i * 4] = 1; col[i * 4 + 1] = 1; col[i * 4 + 2] = 1;
      col[i * 4 + 3] = Math.pow(1 - k, 1.8) * 0.7;
    }
    cyl.setAttribute('color', new THREE.BufferAttribute(col, 4));
    return { cyl, ring: new THREE.RingGeometry(0.92, 1.0, 72) };
  }, []);
  const mats = useMemo(
    () => ({
      beam: new THREE.MeshBasicMaterial({ color: '#d8f5e4', vertexColors: true, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      ring: new THREE.MeshBasicMaterial({ color: '#bfead6', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    }),
    [],
  );
  const batch = useMemo(
    () => ({
      motes: makeFxBatch(
        new THREE.SphereGeometry(0.045, 6, 5),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
        Array.from({ length: MOTES }, (_, i) => (i % 3 ? '#c8f2dc' : '#ffe6a8')),
        { opacity: 1 },
      ),
    }),
    [],
  );

  useEffect(() => () => {
    decalGeo.dispose();
    decalMat.dispose();
    geo.cyl.dispose();
    geo.ring.dispose();
    mats.beam.dispose();
    mats.ring.dispose();
    batch.motes.mesh.geometry.dispose();
    batch.motes.mesh.material.dispose();
    batch.motes.mesh.dispose?.();
  }, [decalGeo, decalMat, geo, mats, batch]);

  useFrame((state, dt) => {
    t.current += Math.min(dt, 0.06);
    const time = t.current;
    const rise = clamp(time / 1.8, 0, 1);
    const fade = 1 - clamp((time - (inst.duration - 1.4)) / 1.4, 0, 1);
    const k = rise * fade;

    if (beam.current) {
      beam.current.scale.set(0.7 + rise * 0.35, 1, 0.7 + rise * 0.35);
      mats.beam.opacity = 0.32 * k * (0.88 + Math.sin(time * 2.2) * 0.12);
    }
    if (outerRing.current) {
      outerRing.current.rotation.z = time * 0.3;
      mats.ring.opacity = 0.45 * k;
    }
    decalMat.uniforms.uTime.value = state.clock.elapsedTime;
    decalMat.uniforms.uOpacity.value = fade;
    // 外圈光纹一圈圈向台心回拢（uRing2 反向收缩视觉：用缩半径+亮度表现）
    const pull = (time * 0.32) % 1;
    decalMat.uniforms.uRing.value.set(0.18 + pull * 0.9, 0.05, (1 - pull) * 0.45 * fade, 0.02);
    decalMat.uniforms.uSeal.value.set(1.05, 0.55 * fade, time * 0.2, 0.7);

    batch.motes.items.forEach((m, i) => {
      const sd = ((i * 41) % 89) / 89;
      const life = (time * (0.14 + sd * 0.1) + sd) % 1;
      const a = sd * Math.PI * 2 + time * 0.15;
      const r = 0.8 + sd * 7.5;
      m.position.set(Math.cos(a) * r, 0.3 + life * 7.5, Math.sin(a) * r);
      m.scale.setScalar(0.7 + sd * 0.8);
      m.opacity = Math.sin(life * Math.PI) * fade * 0.9;
    });
    batch.motes.sync();
    if (light.current) light.current.intensity = k * 12;

    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <>
      <mesh geometry={decalGeo} material={decalMat} renderOrder={3} />
      <group position={[inst.x, inst.y, inst.z]}>
        <mesh ref={beam} geometry={geo.cyl} material={mats.beam} position={[0, 13, 0]} />
        <mesh ref={outerRing} geometry={geo.ring} material={mats.ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.12, 0]} />
        <primitive object={batch.motes.mesh} />
        <FxLight ref={light} color="#cdeed9" intensity={0} distance={26} decay={2} position={[0, 2.5, 0]} />
      </group>
    </>
  );
}
