import { Suspense, useLayoutEffect, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RIDGE_URL, useRidgeGeometry } from './ridgeModels';

/**
 * 沿崖沿贴 Blender 做的花岗岩崖面。
 */
function Wall({ pathX, heightAt, lip, z0, z1, side = -1, step = 9.2 }) {
  const geometry = useRidgeGeometry(RIDGE_URL.cliff);
  const spots = useMemo(() => {
    const out = [];
    for (let z = z0; z <= z1; z += step) {
      const x = pathX(z) + side * (lip + 1.1);
      const top = heightAt(pathX(z) + side * (lip - 0.3), z);
      out.push({ x, z, y: top - 13.6, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
    return out;
  }, [pathX, heightAt, lip, z0, z1, side, step]);
  const mesh = useRef();
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0,
  }), []);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m || !geometry) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [geometry, spots]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry || !spots.length) return null;
  return <instancedMesh ref={mesh} args={[geometry, material, spots.length]} frustumCulled={false} />;
}

export default function CliffWall(props) {
  return (
    <Suspense fallback={null}>
      <Wall {...props} />
    </Suspense>
  );
}
