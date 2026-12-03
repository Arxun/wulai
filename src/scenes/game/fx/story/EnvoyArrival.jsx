import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FxLight } from '../FxLight';
import { endStoryFx } from '../storyFxStore';
import { makeFxBatch } from '../../skills/fx/fxBatch';

/**
 * 接引光柱：仙使下来时，村界外劈下一道金色的光。
 *
 *  0.00–0.28  光起
 *  0.00–1.00  地面涟漪荡开
 *  0.25–1.15  光柱从天上落到底
 *  1.10–1.70  落地炸开一圈亮光
 *  1.05–4.60  地面留下金色的方印
 *  2.30–3.90  光柱淡出
 *  0.00–5.00  金色灵屑一直往上飘
 */

const { clamp } = THREE.MathUtils;
const MOTES = 30;
const BEAM_H = 26;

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

/** 光柱：顶端淡出、底下最亮。顶点的 alpha 跟着高度走。 */
function beamGeo(rTop, rBottom, height) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, height, 28, 1, true);
  const pos = geo.attributes.position;
  const arr = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const k = (pos.getY(i) + height / 2) / height; // 0 底 → 1 顶
    arr[i * 4] = 1;
    arr[i * 4 + 1] = 1;
    arr[i * 4 + 2] = 1;
    arr[i * 4 + 3] = Math.pow(1 - k, 1.7);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 4));
  return geo;
}

export default function EnvoyArrival({ inst }) {
  const beam = useRef();
  const core = useRef();
  const ripple = useRef();
  const seal = useRef();
  const flash = useRef();
  const light = useRef();
  const t = useRef(0);
  const seeds = useMemo(() => Array.from({ length: MOTES }, () => Math.random()), []);

  const geo = useMemo(
    () => ({
      beam: beamGeo(0.62, 0.95, BEAM_H),
      core: beamGeo(0.14, 0.26, BEAM_H),
      ripple: new THREE.RingGeometry(0.88, 1, 56),
      seal: new THREE.RingGeometry(0.72, 0.94, 4, 1),
      flash: new THREE.SphereGeometry(1, 18, 12),
    }),
    [],
  );
  const mat = useMemo(
    () => ({
      beam: new THREE.MeshBasicMaterial({
        color: '#ffcf6a',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexColors: true,
      }),
      core: new THREE.MeshBasicMaterial({
        color: '#fff6d8',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexColors: true,
      }),
      ripple: addMat('#ffd06a'),
      seal: addMat('#ffe6a8'),
      flash: addMat('#fff2c4'),
    }),
    [],
  );
  const batch = useMemo(() => {
    const spark = () => new THREE.TetrahedronGeometry(0.05);
    const colors = Array.from({ length: MOTES }, (_, i) => (i % 3 === 0 ? '#fff6d8' : '#ffbf4a'));
    return { motes: makeFxBatch(spark(), addMat('#ffffff', 1), colors, { opacity: 0.9 }) };
  }, []);

  // 特效是演一次挂一次，走了就把显存还回去
  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose();
      for (const m of Object.values(mat)) m.dispose();
      batch.motes.mesh.geometry.dispose();
      batch.motes.mesh.material.dispose();
    },
    [geo, mat, batch],
  );

  useFrame((state, delta) => {
    t.current += delta;
    const time = t.current;
    const clock = state.clock.elapsedTime;

    const appear = clamp(time / 0.28, 0, 1);
    const drop = clamp((time - 0.25) / 0.9, 0, 1);
    const ease = drop * drop * (3 - 2 * drop);
    const bottom = (1 - ease) * 16; // 光柱下沿离地多高
    const fade = 1 - clamp((time - 2.3) / 1.6, 0, 1);
    const rip = clamp(time / 1.0, 0, 1);
    const ft = clamp((time - 1.1) / 0.6, 0, 1);
    const flashK = time > 1.1 && time < 1.7 ? Math.sin(ft * Math.PI) : 0;

    if (beam.current) {
      beam.current.position.y = bottom + BEAM_H / 2;
      beam.current.scale.set(0.55 + ease * 0.55, 1, 0.55 + ease * 0.55);
      beam.current.material.opacity = appear * fade * 0.42;
    }
    if (core.current) {
      core.current.position.y = bottom + BEAM_H / 2;
      core.current.scale.set(0.6 + ease * 0.5, 1, 0.6 + ease * 0.5);
      core.current.material.opacity = appear * fade * 0.85;
    }
    if (ripple.current) {
      ripple.current.scale.setScalar(0.3 + rip * 2.7);
      ripple.current.material.opacity = (1 - rip) * 0.8 * appear;
    }
    if (seal.current) {
      seal.current.rotation.z = clock * 0.45;
      seal.current.material.opacity = clamp((time - 1.05) / 0.7, 0, 1) * 0.34 * (1 - clamp((time - 3.4) / 1.2, 0, 1));
    }
    if (flash.current) {
      flash.current.scale.setScalar(0.6 + ft * 3.6);
      flash.current.material.opacity = flashK * 0.55;
    }

    batch.motes.items.forEach((m, i) => {
      const seed = seeds[i];
      const life = (clock * 0.32 + seed) % 1;
      const a = seed * Math.PI * 2;
      const r = 0.18 + seed * 0.8;
      m.position.set(Math.cos(a) * r, 0.05 + life * 3.4, Math.sin(a) * r);
      m.scale.setScalar((1 - life) * (0.4 + seed * 0.7));
      m.opacity = (1 - life) * 0.85 * appear * (1 - clamp((time - 3.6) / 1.4, 0, 1));
    });
    batch.motes.sync();

    if (light.current) {
      light.current.intensity = appear * fade * (5 + flashK * 22);
    }

    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <group position={[inst.x, inst.y, inst.z]}>
      <mesh ref={beam} geometry={geo.beam} material={mat.beam} />
      <mesh ref={core} geometry={geo.core} material={mat.core} />
      <mesh ref={ripple} geometry={geo.ripple} material={mat.ripple} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} />
      <mesh ref={seal} geometry={geo.seal} material={mat.seal} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} />
      <mesh ref={flash} geometry={geo.flash} material={mat.flash} position={[0, 0.5, 0]} />
      <primitive object={batch.motes.mesh} />
      <FxLight ref={light} color="#ffcf6a" intensity={0} distance={18} decay={2} position={[0, 1.2, 0]} />
    </group>
  );
}
