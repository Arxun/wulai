import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * 仙使周身悬着的金色法印。
 *
 * 他落在村界外，袍子不沾泥，这几枚印绕着他一直转。跟仙使的立绘同进同退。
 */

const SEALS = 4;

export default function EnvoySeals({ position }) {
  const seals = useRef([]);
  const glow = useRef();

  const geo = useMemo(() => {
    const g = new THREE.RingGeometry(0.55, 0.78, 4, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const mats = useMemo(
    () =>
      Array.from(
        { length: SEALS },
        () =>
          new THREE.MeshBasicMaterial({
            color: '#ffd06a',
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
      ),
    [],
  );
  const glowGeo = useMemo(() => new THREE.CircleGeometry(0.52, 24), []);
  const glowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffcf6a',
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      geo.dispose();
      glowGeo.dispose();
      for (const m of mats) m.dispose();
      glowMat.dispose();
    },
    [geo, glowGeo, mats, glowMat],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < SEALS; i++) {
      const m = seals.current[i];
      if (!m) continue;
      const a = t * (0.55 + i * 0.16) + (i * Math.PI) / 2;
      const r = 0.62 + Math.sin(t * 0.8 + i) * 0.06;
      m.position.set(Math.cos(a) * r, 1.05 + i * 0.22 + Math.sin(t * 1.1 + i) * 0.06, Math.sin(a) * r);
      m.rotation.set(Math.sin(t * 0.9 + i) * 0.6, -a, Math.cos(t * 0.7 + i) * 0.5);
      m.material.opacity = 0.5 + 0.25 * Math.sin(t * 2.2 + i * 1.7);
    }
    if (glow.current) glow.current.material.opacity = 0.13 + 0.05 * Math.sin(t * 1.6);
  });

  return (
    <group position={position}>
      {mats.map((m, i) => (
        <mesh
          key={i}
          ref={(el) => {
            seals.current[i] = el;
          }}
          geometry={geo}
          material={m}
        />
      ))}
      <mesh ref={glow} geometry={glowGeo} material={glowMat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} />
    </group>
  );
}
