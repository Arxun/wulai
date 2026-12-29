import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

/**
 * 夜空的月亮、星星和远处飘在云上的孔明灯。
 * 只做远景气氛，不参与碰撞，也不进主光。
 */
export function NightSky({ seed = 1 }) {
  const stars = useMemo(() => {
    let k = (seed * 7919 + 13) >>> 0;
    const rnd = () => {
      k = (k * 1664525 + 1013904223) >>> 0;
      return k / 4294967296;
    };
    const pos = [];
    for (let i = 0; i < 260; i++) {
      const a = rnd() * Math.PI * 2;
      const el = Math.asin(0.08 + rnd() * 0.9);
      const r = 300 + rnd() * 40;
      pos.push(Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r + 12, Math.sin(a) * Math.cos(el) * r);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return geo;
  }, [seed]);
  useEffect(() => () => stars.dispose(), [stars]);
  const moonX = -56 + (seed % 3) * 8;
  return (
    <group>
      <points geometry={stars} frustumCulled={false}>
        <pointsMaterial color="#dbe4ef" size={2.1} sizeAttenuation={false} transparent opacity={0.82} depthWrite={false} fog={false} toneMapped={false} />
      </points>
      <group position={[moonX, 138, -252]}>
        <mesh>
          <circleGeometry args={[11.5, 30]} />
          <meshBasicMaterial color="#f4eedf" fog={false} toneMapped={false} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0, -0.2]}>
          <circleGeometry args={[21, 32]} />
          <meshBasicMaterial color="#bdcde0" transparent opacity={0.16} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, -0.4]}>
          <circleGeometry args={[34, 36]} />
          <meshBasicMaterial color="#a9bdd6" transparent opacity={0.08} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** 云海和屋顶上方慢慢飘的孔明灯。 */
export function SkyLanterns({ count = 26, seed = 5, center = [0, 0], rx = 80, rz = 85, y0 = 7, y1 = 16 }) {
  const mesh = useRef();
  const items = useMemo(() => {
    let k = (seed * 6151 + 7) >>> 0;
    const rnd = () => {
      k = (k * 1664525 + 1013904223) >>> 0;
      return k / 4294967296;
    };
    return Array.from({ length: count }, () => {
      const a = rnd() * Math.PI * 2;
      const rad = 0.62 + rnd() * 0.4;
      return {
        x: center[0] + Math.cos(a) * rx * rad,
        z: center[1] + Math.sin(a) * rz * rad,
        y: y0 + rnd() * (y1 - y0),
        s: 1.0 + rnd() * 1.4,
        ph: rnd() * Math.PI * 2,
        sp: 0.35 + rnd() * 0.3,
      };
    });
  }, [count, seed, center[0], center[1], rx, rz, y0, y1]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(
        it.x + Math.sin(t * 0.16 * it.sp + it.ph) * 2.2,
        it.y + Math.sin(t * 0.42 + it.ph) * 0.7,
        it.z + Math.cos(t * 0.13 * it.sp + it.ph) * 1.8,
      );
      const sc = it.s * (1 + Math.sin(t * 1.8 + it.ph) * 0.05);
      dummy.scale.set(sc, sc * 1.25, sc);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[null, null, count]} frustumCulled={false}>
      <cylinderGeometry args={[0.11, 0.16, 0.4, 6]} />
      <meshBasicMaterial color="#ffb055" toneMapped={false} transparent opacity={0.92} fog={false} />
    </instancedMesh>
  );
}

/** 一盏挂着的暖灯笼的小光晕（挂在牌坊柱边或檐下）。 */
export function WarmHalo({ x, y, z, size = 0.9, color = '#ffb663' }) {
  return (
    <mesh position={[x, y, z]}>
      <sphereGeometry args={[size, 8, 6]} />
      <meshBasicMaterial color={color} transparent opacity={0.14} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
    </mesh>
  );
}
