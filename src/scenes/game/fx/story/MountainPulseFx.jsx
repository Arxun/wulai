import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { endStoryFx } from '../storyFxStore';
import { FxLight } from '../FxLight';
import { makeFxBatch } from '../../skills/fx/fxBatch';
import { spawnImpact } from '../../skills/fx/impacts';

/**
 * 三声山震「咚、咚、咚」：按三拍节奏从地底深处往外推出三道金色厚土冲击环，碎石随每拍跳起（无音效纯视觉节奏）。
 */
const { clamp } = THREE.MathUtils;
const BEATS = [0.05, 0.72, 1.39];
const CHIPS = 24;

export default function MountainPulseFx({ inst }) {
  const t = useRef(0);
  const fired = useRef([false, false, false]);
  const rings = useRef([]);
  const light = useRef();

  const geo = useMemo(() => new THREE.RingGeometry(0.82, 1.0, 64), []);
  const ringMats = useMemo(
    () => [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: '#e8c57a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })),
    [],
  );
  const batch = useMemo(
    () => ({
      chips: makeFxBatch(
        new THREE.DodecahedronGeometry(0.09),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.NormalBlending, depthWrite: true }),
        Array.from({ length: CHIPS }, (_, i) => (i % 2 ? '#8a7d66' : '#a8987d')),
        { opacity: 1, alpha: false },
      ),
    }),
    [],
  );

  useEffect(() => () => {
    geo.dispose();
    ringMats.forEach((m) => m.dispose());
    batch.chips.mesh.material.dispose();
    // dodecahedron geometry 在 batch 内创建，安全释放
    batch.chips.mesh.geometry.dispose();
    batch.chips.mesh.dispose?.();
  }, [geo, ringMats, batch]);

  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.06);
    const time = t.current;
    let lightK = 0;
    for (let b = 0; b < 3; b++) {
      const local = time - BEATS[b];
      if (!fired.current[b] && local >= 0) {
        fired.current[b] = true;
        spawnImpact({ x: inst.x, z: inst.z, yaw: b * 1.1, kind: 'gust', weapon: '', power: 1.2 + b * 0.2 });
      }
      const m = rings.current[b];
      const p = clamp(local / 1.25, 0, 1);
      if (m) {
        m.visible = local >= 0 && p < 1;
        m.scale.setScalar(1.2 + p * 12.5);
        ringMats[b].opacity = local >= 0 ? Math.pow(1 - p, 1.6) * 0.85 : 0;
        if (local >= 0 && p < 1) lightK = Math.max(lightK, (1 - p) * (b + 1) * 6);
      }
    }
    batch.chips.items.forEach((m, i) => {
      const b = i % 3;
      const local = time - BEATS[b];
      const a = (i / CHIPS) * Math.PI * 4;
      const p = clamp(local / 1.1, 0, 1);
      const r = 1.4 + (i % 5) * 0.6 + p * 3.5;
      m.position.set(Math.cos(a) * r, local >= 0 ? Math.sin(p * Math.PI) * (0.8 + (i % 4) * 0.3) : -2, Math.sin(a) * r);
      m.rotation.set(time * 3 + i, time * 2, a);
      m.scale.setScalar(local >= 0 && p < 1 ? 1 - p * 0.6 : 0.001);
    });
    batch.chips.sync();
    if (light.current) light.current.intensity = lightK;
    if (!inst.hold && time > inst.duration) endStoryFx(inst.key);
  });

  return (
    <group position={[inst.x, inst.y, inst.z]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(n) => { rings.current[i] = n; }} geometry={geo} material={ringMats[i]} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06 + i * 0.01, 0]} visible={false} />
      ))}
      <primitive object={batch.chips.mesh} />
      <FxLight ref={light} color="#f0cf86" intensity={0} distance={22} decay={2} position={[0, 1.2, 0]} />
    </group>
  );
}
