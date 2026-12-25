import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { FxLight } from '../FxLight';
import { makeGroundMaterial, makeDecalGeometry, drapeDecal } from '../../skills/fx/fxKit';
import { terrainHeight } from '../../maps/ground';

/**
 * 白岑接引光丝：仙使抬手，五道金色光丝跨过空间拴住青芜，脚下金色引灵法阵缓缓转动收紧。
 * 纯画面无音效，复用素材库贴地法阵材质（makeGroundMaterial）。
 */
const { clamp } = THREE.MathUtils;

export default function GoldenTethers({ inst }) {
  const t = useRef(0);
  const strands = useRef([]);
  const runes = useRef();
  const halo = useRef();
  const light = useRef();

  const decalGeo = useMemo(() => makeDecalGeometry(26), []);
  const decalMat = useMemo(() => makeGroundMaterial({ color: '#ffcf6a', hot: '#fff6d6' }), []);
  useEffect(() => {
    drapeDecal(decalGeo, inst.x, inst.z, 4.2, 0, (x, z) => terrainHeight(x, z), 0.12);
  }, [decalGeo, inst.x, inst.z]);

  const strandMats = useMemo(
    () => Array.from({ length: 5 }, () => new THREE.MeshBasicMaterial({ color: '#ffd46a', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })),
    [],
  );
  const mats = useMemo(
    () => ({
      ringA: new THREE.MeshBasicMaterial({ color: '#ffe49a', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      ringB: new THREE.MeshBasicMaterial({ color: '#fff3c8', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      halo: new THREE.MeshBasicMaterial({ color: '#ffd46a', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    }),
    [],
  );
  const geo = useMemo(() => {
    const cyl = new THREE.CylinderGeometry(0.018, 0.018, 1, 6, 1, true);
    cyl.translate(0, 0.5, 0);
    cyl.rotateX(Math.PI / 2); // 沿 +Z 伸 0..1
    return { cyl, ring: new THREE.RingGeometry(0.75, 0.95, 4), ring2: new THREE.RingGeometry(1.15, 1.28, 6) };
  }, []);

  useEffect(() => () => {
    decalGeo.dispose();
    decalMat.dispose();
    strandMats.forEach((m) => m.dispose());
    Object.values(mats).forEach((m) => m.dispose());
    geo.cyl.dispose();
    geo.ring.dispose();
    geo.ring2.dispose();
  }, [decalGeo, decalMat, strandMats, mats, geo]);

  const upZ = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  const dir = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.06);
    const time = t.current;
    const appear = clamp(time / 0.5, 0, 1);
    const fade = 1 - clamp((time - (inst.duration - 0.9)) / 0.9, 0, 1);
    const k = appear * fade;

    const fx = (inst.fromX ?? inst.x) - inst.x;
    const fy = (inst.fromY ?? inst.y) - inst.y + 1.45;
    const fz = (inst.fromZ ?? inst.z) - inst.z;
    for (let i = 0; i < 5; i++) {
      const m = strands.current[i];
      if (!m) continue;
      const a = (i / 5) * Math.PI * 2 + time * 0.4;
      const wob = Math.sin(time * 4.2 + i * 1.7) * 0.16;
      const tx = Math.cos(a) * (0.32 + wob);
      const ty = 0.75 + (i % 3) * 0.32 + Math.cos(time * 3 + i) * 0.06;
      const tz = Math.sin(a) * (0.32 + wob);
      m.position.set(fx, fy, fz);
      dir.set(tx - fx, ty - fy, tz - fz);
      const len = dir.length();
      dir.normalize();
      m.quaternion.setFromUnitVectors(upZ, dir);
      m.scale.set(1, 1, Math.max(0.01, len * appear));
      strandMats[i].opacity = (0.35 + 0.4 * Math.abs(Math.sin(time * 3.5 + i))) * k;
    }
    if (runes.current) {
      runes.current.visible = k > 0.02;
      runes.current.position.y = 1.35;
      runes.current.rotation.set(Math.PI / 2, 0, time * 1.4);
      runes.current.scale.setScalar(0.8 + Math.sin(time * 3) * 0.08);
      mats.ringA.opacity = 0.55 * k;
      mats.ringB.opacity = 0.45 * k;
    }
    if (halo.current) {
      halo.current.rotation.set(-Math.PI / 2, 0, time * 0.9);
      mats.halo.opacity = 0.45 * k;
    }
    decalMat.uniforms.uTime.value = time;
    decalMat.uniforms.uOpacity.value = k;
    decalMat.uniforms.uSeal.value.set(Math.min(1, time * 1.4), 0.85 * k, time * 0.45, 0.94);
    if (light.current) light.current.intensity = k * 8;

    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <>
      <mesh geometry={decalGeo} material={decalMat} renderOrder={3} />
      <group position={[inst.x, inst.y, inst.z]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} ref={(n) => { strands.current[i] = n; }} geometry={geo.cyl} material={strandMats[i]} />
        ))}
        <group ref={runes} rotation={[Math.PI / 2, 0, 0]}>
          <mesh geometry={geo.ring} material={mats.ringA} />
          <mesh geometry={geo.ring2} material={mats.ringB} rotation={[0, 0, 0.4]} />
        </group>
        <mesh ref={halo} geometry={geo.ring2} material={mats.halo} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} />
        <FxLight ref={light} color="#ffd06a" intensity={0} distance={12} decay={2} position={[0, 1.6, 0]} />
      </group>
    </>
  );
}
