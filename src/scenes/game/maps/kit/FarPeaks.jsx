import { useEffect, Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RIDGE_URL, useRidgeGeometry } from './ridgeModels';

/**
 * 云海里冒出来的远峰。同一份山模铺成几圈，近的高出云面，远的只剩轮廓。
 */
function peakItems(half, border, seed) {
  const items = [];
  let k = (seed * 997 + 13) >>> 0;
  const rnd = () => {
    k = (k * 1664525 + 1013904223) >>> 0;
    return k / 4294967296;
  };
  const rings = [
    { n: 14, r: half + border + 18, j: 12, s0: 1.05, s1: 1.48, sink: 9 },
    { n: 18, r: half + border + 54, j: 18, s0: 0.92, s1: 1.62, sink: 11 },
    { n: 14, r: half + border + 102, j: 24, s0: 1.2, s1: 2.05, sink: 13 },
  ];
  for (const ring of rings) {
    for (let i = 0; i < ring.n; i++) {
      const a = ((i + rnd() * 0.62) / ring.n) * Math.PI * 2;
      const r = ring.r + (rnd() - 0.5) * ring.j;
      items.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        s: ring.s0 + rnd() * (ring.s1 - ring.s0),
        yaw: rnd() * Math.PI * 2,
        sink: ring.sink + rnd() * 4,
      });
    }
  }
  return items;
}

function Peaks({ half, border, y, seed = 3 }) {
  const geometry = useRidgeGeometry(RIDGE_URL.peak);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  const items = useMemo(() => peakItems(half, border, seed), [half, border, seed]);
  const mesh = useRef();
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m || !geometry) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, y - it.sink, it.z);
      dummy.rotation.set(0, it.yaw, 0);
      dummy.scale.setScalar(it.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [geometry, items, y]);
  if (!geometry) return null;
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, items.length]}
      castShadow={false}
      receiveShadow={false}
      frustumCulled={false}
    >
      <meshStandardMaterial flatShading vertexColors roughness={1} />
    </instancedMesh>
  );
}

export default function FarPeaks(props) {
  return (
    <Suspense fallback={null}>
      <Peaks {...props} />
    </Suspense>
  );
}
