import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { FxLight } from '../FxLight';
import { makeFxBatch } from '../../skills/fx/fxBatch';
import { spawnImpact } from '../../skills/fx/impacts';

/**
 * 仙符崩碎：方印四个角片炸裂飞旋 + 三十六道金色符屑四散 + 素材库真实 slam 落地冲击环与地裂。
 */
const { clamp } = THREE.MathUtils;
const MOTES = 36;

export default function SealShatterFx({ inst }) {
  const t = useRef(0);
  const fired = useRef(false);
  const shards = useRef([]);
  const flash = useRef();
  const light = useRef();
  const seeds = useMemo(() => Array.from({ length: MOTES }, (_, i) => ((i * 37) % 101) / 101), []);

  const geo = useMemo(() => ({
    shards: [0, 1, 2, 3].map((i) => new THREE.RingGeometry(0.55, 0.88, 4, 1, (i * Math.PI) / 2, Math.PI / 2)),
    flash: new THREE.SphereGeometry(0.5, 14, 10),
  }), []);
  const shardMats = useMemo(
    () => [0, 1, 2, 3].map(() => new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })),
    [],
  );
  const flashMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#fff3c8', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
    [],
  );
  const batch = useMemo(
    () => ({
      motes: makeFxBatch(
        new THREE.TetrahedronGeometry(0.055),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
        Array.from({ length: MOTES }, (_, i) => (i % 3 ? '#ffd269' : '#fff6d6')),
        { opacity: 1 },
      ),
    }),
    [],
  );

  useEffect(() => () => {
    geo.shards.forEach((g) => g.dispose());
    geo.flash.dispose();
    shardMats.forEach((m) => m.dispose());
    flashMat.dispose();
    batch.motes.mesh.geometry.dispose();
    batch.motes.mesh.material.dispose();
    batch.motes.mesh.dispose?.();
  }, [geo, shardMats, flashMat, batch]);

  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.06);
    const time = t.current;
    if (!fired.current) {
      fired.current = true;
      spawnImpact({ x: inst.x, z: inst.z, yaw: 0, kind: 'slam', weapon: '', power: 1.25 });
    }
    const fly = clamp(time / 1.5, 0, 1);
    const fade = 1 - clamp((time - 0.9) / 1.2, 0, 1);
    for (let i = 0; i < 4; i++) {
      const s = shards.current[i];
      if (!s) continue;
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      s.position.set(Math.cos(a) * fly * 2.8, 1.0 + fly * 2.6 - fly * fly * 2.2, Math.sin(a) * fly * 2.8);
      s.rotation.set(time * (1.5 + i * 0.3), time * 2.2, time * 3.5);
      s.scale.setScalar(1 - fly * 0.5);
      s.visible = fade > 0.02;
      shardMats[i].opacity = fade * 0.9;
    }
    if (flash.current) {
      flash.current.scale.setScalar(0.5 + clamp(time / 0.45, 0, 1) * 3.2);
      flash.current.position.y = 1.0;
      flashMat.opacity = time < 0.5 ? Math.sin(clamp(time / 0.5, 0, 1) * Math.PI) * 0.85 : 0;
    }
    batch.motes.items.forEach((m, i) => {
      const sd = seeds[i];
      const a = sd * Math.PI * 2;
      const sp = 1.4 + (i % 7) * 0.35;
      const life = clamp(time / 1.8, 0, 1);
      m.position.set(Math.cos(a) * life * sp, 0.9 + life * (2.2 + sd * 2) - life * life * 1.4, Math.sin(a) * life * sp);
      m.rotation.set(time * 4 + i, time * 3, a);
      m.scale.setScalar(Math.max(0.001, (1 - life) * 0.95));
      m.opacity = (1 - life) * fade;
    });
    batch.motes.sync();
    if (light.current) light.current.intensity = (1 - clamp(time / 1.3, 0, 1)) * 18;
    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <group position={[inst.x, inst.y, inst.z]}>
      {geo.shards.map((g, i) => (
        <mesh key={i} ref={(n) => { shards.current[i] = n; }} geometry={g} material={shardMats[i]} />
      ))}
      <mesh ref={flash} geometry={geo.flash} material={flashMat} />
      <primitive object={batch.motes.mesh} />
      <FxLight ref={light} color="#ffd06a" intensity={0} distance={14} decay={2} position={[0, 1.2, 0]} />
    </group>
  );
}
