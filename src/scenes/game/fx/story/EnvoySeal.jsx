import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FxLight } from '../FxLight';
import { endStoryFx } from '../storyFxStore';
import { makeFxBatch } from '../../skills/fx/fxBatch';

/**
 * 法印撞胸：一块金印从仙使那边飞来，砸在谢孤鸿胸口，然后散开。
 *  0.00–0.42  印飞过来
 *  0.42–0.70  撞上，亮一下
 *  0.70–2.00  印碎掉
 */

const { clamp } = THREE.MathUtils;
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const MOTES = 12;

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

export default function EnvoySeal({ inst }) {
  const seal = useRef();
  const flash = useRef();
  const light = useRef();
  const t = useRef(0);
  const start = useRef(new THREE.Vector3());
  const chest = useRef(new THREE.Vector3(0, 1.2, 0));
  const pos = useRef(new THREE.Vector3());
  const dir = useRef(new THREE.Vector3());
  const quat = useRef(new THREE.Quaternion());
  const seeds = useMemo(() => Array.from({ length: MOTES }, () => Math.random()), []);

  const geo = useMemo(
    () => ({
      seal: new THREE.RingGeometry(0.34, 0.56, 4),
      flash: new THREE.SphereGeometry(0.45, 14, 10),
    }),
    [],
  );
  const mat = useMemo(
    () => ({
      seal: addMat('#ffe6a8'),
      flash: addMat('#fff6d4'),
    }),
    [],
  );
  const batch = useMemo(() => {
    const colors = Array.from({ length: MOTES }, () => '#ffd27a');
    return { motes: makeFxBatch(new THREE.TetrahedronGeometry(0.04), addMat('#ffffff', 1), colors, { opacity: 0.8 }) };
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
    if (inst.fromX == null) src.set(2.2, 1.7, 3.4);
    else src.set(inst.fromX - inst.x, inst.fromY - inst.y + 1.6, inst.fromZ - inst.z);

    const fly = clamp(time / 0.42, 0, 1);
    const ease = fly * fly * (3 - 2 * fly);
    const hit = clamp((time - 0.42) / 0.22, 0, 1);
    const fade = 1 - clamp((time - 0.7) / 1.2, 0, 1);
    pos.current.copy(src).lerp(chest.current, ease);
    dir.current.copy(chest.current).sub(src);
    if (dir.current.lengthSq() < 1e-4) dir.current.set(0, 0, 1);
    else dir.current.normalize();
    quat.current.setFromUnitVectors(Z_AXIS, dir.current);

    if (seal.current) {
      seal.current.position.copy(pos.current);
      seal.current.quaternion.copy(quat.current);
      seal.current.rotateZ(time * 2.2);
      const punch = 1 + hit * 0.45;
      seal.current.scale.setScalar(punch);
      seal.current.material.opacity = fade * (0.35 + hit * 0.4);
    }
    if (flash.current) {
      flash.current.position.copy(chest.current);
      flash.current.scale.setScalar(0.4 + hit * 2.2);
      flash.current.material.opacity = Math.sin(Math.min(hit, 1) * Math.PI) * fade * 0.55;
    }

    batch.motes.items.forEach((m, i) => {
      const seed = seeds[i];
      const life = clamp((time - 0.42 - seed * 0.15) / 1.1, 0, 1);
      const ang = seed * Math.PI * 2;
      m.position.copy(chest.current);
      m.position.x += Math.cos(ang) * life * 1.4;
      m.position.y += (seed - 0.2) * life * 0.8;
      m.position.z += Math.sin(ang) * life * 1.4;
      m.scale.setScalar((1 - life) * 0.65);
      m.opacity = (1 - life) * hit * fade;
    });
    batch.motes.sync();

    if (light.current) {
      light.current.position.copy(pos.current);
      light.current.intensity = fade * (2.4 + hit * 14);
    }

    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <group position={[inst.x, inst.y, inst.z]}>
      <mesh ref={seal} geometry={geo.seal} material={mat.seal} />
      <mesh ref={flash} geometry={geo.flash} material={mat.flash} />
      <primitive object={batch.motes.mesh} />
      <FxLight ref={light} color="#ffcf6a" intensity={0} distance={8} decay={2} />
    </group>
  );
}
