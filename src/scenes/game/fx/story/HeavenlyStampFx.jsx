import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { FxLight } from '../FxLight';
import { spawnImpact } from '../../skills/fx/impacts';
import { driveSlash, makeGroundMaterial, makeDecalGeometry, drapeDecal, makeLanceGeometry, makeSlashMaterial } from '../../skills/fx/fxKit';
import { terrainHeight } from '../../maps/ground';

/**
 * 仙界重印压顶：巨金印与通金光柱自天而降砸到台心，落地瞬间触发素材库 burst 崩击（石刺+地裂+冲击环）。
 * 用于第四章 ch4-beat-1 金印压台、ch4-phase3 镇压金光。
 */
const { clamp } = THREE.MathUtils;

export default function HeavenlyStampFx({ inst }) {
  const t = useRef(0);
  const fired = useRef(false);
  const stamp = useRef();
  const pillar = useRef();
  const flash = useRef();
  const light = useRef();

  const decalGeo = useMemo(() => makeDecalGeometry(32), []);
  const decalMat = useMemo(() => makeGroundMaterial({ color: '#ffb43a', hot: '#fff4cf' }), []);
  useEffect(() => {
    drapeDecal(decalGeo, inst.x, inst.z, 8.5, 0, (x, z) => terrainHeight(x, z), 0.14);
  }, [decalGeo, inst.x, inst.z]);

  const geo = useMemo(() => ({
    outer: new THREE.RingGeometry(1.45, 1.85, 4),
    inner: new THREE.RingGeometry(0.85, 1.05, 4),
    barA: new THREE.BoxGeometry(2.4, 0.08, 0.12),
    barB: new THREE.BoxGeometry(0.08, 2.4, 0.12),
    lance: makeLanceGeometry(16, 1.8),
    flash: new THREE.SphereGeometry(1, 18, 12),
  }), []);
  const mats = useMemo(
    () => ({
      seal: new THREE.MeshBasicMaterial({ color: '#ffd46a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      sealCore: new THREE.MeshBasicMaterial({ color: '#fff4cf', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
      flash: new THREE.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
      lance: makeSlashMaterial({ color: '#ffbe45', hot: '#fff8df', flow: 8, core: 0.5 }),
    }),
    [],
  );

  useEffect(() => () => {
    decalGeo.dispose();
    decalMat.dispose();
    Object.values(geo).forEach((g) => g.dispose());
    mats.seal.dispose();
    mats.sealCore.dispose();
    mats.flash.dispose();
    mats.lance.dispose();
  }, [decalGeo, decalMat, geo, mats]);

  useFrame((state, dt) => {
    t.current += Math.min(dt, 0.06);
    const time = t.current;
    const drop = clamp(time / 0.62, 0, 1);
    const ease = drop * drop;
    const after = Math.max(0, time - 0.62);
    const fade = 1 - clamp((after - 0.7) / 1.4, 0, 1);

    if (!fired.current && time >= 0.62) {
      fired.current = true;
      spawnImpact({ x: inst.x, z: inst.z, yaw: 0.6, kind: 'burst', weapon: '', power: 1.55 });
    }
    if (stamp.current) {
      stamp.current.position.y = 1.1 + (1 - ease) * 13;
      stamp.current.rotation.set(Math.PI / 2, 0, time * 0.9);
      stamp.current.visible = fade > 0.01;
      mats.seal.opacity = fade * 0.9;
      mats.sealCore.opacity = fade * 0.85;
    }
    if (pillar.current) {
      pillar.current.rotation.set(-Math.PI / 2, 0, 0);
      pillar.current.position.y = 0.1;
      pillar.current.scale.set(1, 1, (stamp.current ? stamp.current.position.y : 1) / 16);
      pillar.current.visible = time < 2.2;
      driveSlash(mats.lance, 1, 1, clamp((time - 0.62) / 1.3, 0, 1), (time < 0.62 ? 0.6 : fade * 0.55), time);
    }
    if (flash.current) {
      flash.current.position.y = 0.9;
      const fk = time >= 0.62 && time < 1.25 ? Math.sin(clamp((time - 0.62) / 0.63, 0, 1) * Math.PI) : 0;
      flash.current.scale.setScalar(0.8 + after * 4.5);
      mats.flash.opacity = fk * 0.8;
    }
    decalMat.uniforms.uTime.value = state.clock.elapsedTime;
    decalMat.uniforms.uOpacity.value = fade;
    decalMat.uniforms.uRing.value.set(0.3 + clamp(after / 1.4, 0, 1) * 1.1, 0.14, after > 0 ? (1 - clamp(after / 1.4, 0, 1)) * 0.95 : 0, 0.05);
    decalMat.uniforms.uCrack.value.set(clamp(after / 0.7, 0, 1), fade * 0.8, 6.3, 10);
    if (light.current) light.current.intensity = (time < 0.62 ? ease * 8 : fade * (time < 1.1 ? 24 : 10));

    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <>
      <mesh geometry={decalGeo} material={decalMat} renderOrder={3} />
      <group position={[inst.x, inst.y, inst.z]}>
        <group ref={stamp}>
          <mesh geometry={geo.outer} material={mats.seal} />
          <mesh geometry={geo.inner} material={mats.sealCore} />
          <mesh geometry={geo.barA} material={mats.sealCore} rotation={[0, 0, 0]} />
          <mesh geometry={geo.barB} material={mats.sealCore} />
        </group>
        <mesh ref={pillar} geometry={geo.lance} material={mats.lance} />
        <mesh ref={flash} geometry={geo.flash} material={mats.flash} />
        <FxLight ref={light} color="#ffc45c" intensity={0} distance={20} decay={2} position={[0, 2, 0]} />
      </group>
    </>
  );
}
