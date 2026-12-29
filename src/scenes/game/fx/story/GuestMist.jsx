import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { makeFxBatch } from '../../skills/fx/fxBatch';

/** 旧客残影散掉：细碎雾点往上飘，不掉血，也不加光源。 */

const MOTES = 28;

export default function GuestMist({ inst }) {
  const batch = useMemo(() => {
    const geo = new THREE.SphereGeometry(0.07, 6, 5);
    const mat = new THREE.MeshBasicMaterial({
      color: '#d7dde0',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const colors = Array.from({ length: MOTES }, () => new THREE.Color('#e4eaec'));
    return makeFxBatch(geo, mat, colors, { opacity: 0.55 });
  }, []);

  const seeds = useMemo(
    () => Array.from({ length: MOTES }, (_, i) => ({
      a: (i / MOTES) * Math.PI * 2,
      r: 0.25 + (i % 5) * 0.12,
      s: 0.55 + (i % 4) * 0.18,
      y: (i % 7) * 0.08,
    })),
    [],
  );

  const age = useRef(0);

  useEffect(() => () => {
    batch.mesh.geometry.dispose();
    batch.mesh.material.dispose();
    batch.mesh.dispose?.();
  }, [batch]);

  useFrame((_, dt) => {
    age.current += dt;
    const t = age.current / Math.max(0.2, inst.duration);
    const fade = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
    batch.items.forEach((mote, i) => {
      const seed = seeds[i];
      const rise = seed.y + age.current * seed.s;
      mote.position.set(
        Math.cos(seed.a + age.current * 0.4) * seed.r * (1 + t),
        0.4 + rise,
        Math.sin(seed.a + age.current * 0.4) * seed.r * (1 + t),
      );
      mote.scale.setScalar(0.7 + t * 1.4);
      mote.opacity = fade * 0.7;
    });
    batch.sync();
    if (age.current >= inst.duration) endStoryFx(inst.key);
  });

  return (
    <group position={[inst.x, inst.y, inst.z]}>
      <primitive object={batch.mesh} />
    </group>
  );
}
