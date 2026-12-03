import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FxLight } from '../FxLight';
import { endStoryFx } from '../storyFxStore';
import { makeFxBatch } from '../../skills/fx/fxBatch';

/**
 * 金光探喉：从仙使胸口伸向青芜，到她面前被斜里的风切断。
 *  0.00–0.70  金线探出去
 *  1.05–1.35  一刀风把它切断
 *  1.25–2.40  碎光散掉
 */

const { clamp } = THREE.MathUtils;
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const MOTES = 14;

function addMat(color, opacity = 0) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export default function EnvoyReach({ inst }) {
  const beam = useRef();
  const slash = useRef();
  const light = useRef();
  const t = useRef(0);
  const start = useRef(new THREE.Vector3());
  const end = useRef(new THREE.Vector3(0, 1.22, 0));
  const tip = useRef(new THREE.Vector3());
  const mid = useRef(new THREE.Vector3());
  const dir = useRef(new THREE.Vector3());
  const quat = useRef(new THREE.Quaternion());
  const seeds = useMemo(() => Array.from({ length: MOTES }, () => Math.random()), []);

  const geo = useMemo(
    () => ({
      beam: new THREE.CylinderGeometry(0.05, 0.1, 1, 12, 1, true),
      slash: new THREE.PlaneGeometry(1.7, 0.1),
    }),
    [],
  );
  const mat = useMemo(
    () => ({
      beam: addMat('#ffd27a'),
      slash: addMat('#fff4d2'),
    }),
    [],
  );
  const batch = useMemo(() => {
    const colors = Array.from({ length: MOTES }, (_, i) => (i % 2 ? '#fff6d8' : '#ffbf4a'));
    return { motes: makeFxBatch(new THREE.TetrahedronGeometry(0.045), addMat('#ffffff', 1), colors, { opacity: 0.85 }) };
  }, []);

  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose();
      for (const m of Object.values(mat)) m.dispose();
      batch.motes.mesh.geometry.dispose();
      batch.motes.mesh.material.dispose();
    },
    [geo, mat, batch],
  );

  useFrame((_, delta) => {
    t.current += delta;
    const time = t.current;
    const src = start.current;
    if (inst.fromX == null) src.set(0, 1.55, 5.2);
    else src.set(inst.fromX - inst.x, inst.fromY - inst.y + 1.55, inst.fromZ - inst.z);

    const reach = clamp(time / 0.7, 0, 1);
    const ease = reach * reach * (3 - 2 * reach);
    const cut = clamp((time - 1.05) / 0.28, 0, 1);
    const fade = 1 - clamp((time - 1.25) / 1.15, 0, 1);
    const along = ease * (1 - cut * 0.4);

    tip.current.copy(src).lerp(end.current, along * 0.9);
    mid.current.copy(src).lerp(tip.current, 0.5);
    dir.current.copy(tip.current).sub(src);
    if (dir.current.lengthSq() < 1e-4) dir.current.set(0, 1, 0);
    else dir.current.normalize();
    quat.current.setFromUnitVectors(Y_AXIS, dir.current);
    const len = Math.max(0.08, src.distanceTo(tip.current));

    if (beam.current) {
      beam.current.position.copy(mid.current);
      beam.current.quaternion.copy(quat.current);
      beam.current.scale.set(1, len, 1);
      beam.current.material.opacity = fade * (1 - cut * 0.9) * 0.75;
    }
    if (slash.current) {
      slash.current.position.copy(tip.current);
      slash.current.quaternion.copy(quat.current);
      slash.current.rotateZ(0.65);
      slash.current.scale.setScalar(0.35 + cut * 1.5);
      slash.current.material.opacity = Math.sin(Math.min(cut, 1) * Math.PI) * fade * 0.9;
    }

    batch.motes.items.forEach((m, i) => {
      const seed = seeds[i];
      const life = clamp((time - 1.05 - seed * 0.25) / 1.05, 0, 1);
      const ang = seed * Math.PI * 2;
      m.position.copy(tip.current);
      m.position.x += Math.cos(ang) * life * 1.25;
      m.position.y += (0.15 + seed) * life;
      m.position.z += Math.sin(ang) * life * 1.25;
      m.scale.setScalar((1 - life) * (0.35 + seed * 0.5));
      m.opacity = (1 - life) * cut * fade;
    });
    batch.motes.sync();

    if (light.current) {
      light.current.position.copy(tip.current);
      light.current.intensity = fade * (3.2 + cut * 9);
    }

    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <group position={[inst.x, inst.y, inst.z]}>
      <mesh ref={beam} geometry={geo.beam} material={mat.beam} />
      <mesh ref={slash} geometry={geo.slash} material={mat.slash} />
      <primitive object={batch.motes.mesh} />
      <FxLight ref={light} color="#ffcf6a" intensity={0} distance={9} decay={2} />
    </group>
  );
}
