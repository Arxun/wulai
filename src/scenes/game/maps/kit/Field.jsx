import { useMemo } from 'react';
import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { useFoliageMaterial, useFoliageWind } from './foliageWind';
import { drawSpec, isTuft, meshVariants, sways, tuftGeometry } from './kinds';

function Batch({ items, geometry, roughness, sink, scale, wind }) {
  const mesh = useRef();
  const leafy = useFoliageMaterial(roughness);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y - sink * it.s * scale, it.z);
      dummy.rotation.set(0, it.rot, 0);
      dummy.scale.setScalar(it.s * scale);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [items, sink, scale]);
  if (!items.length) return null;
  return (
    <instancedMesh ref={mesh} args={[geometry, wind ? leafy : undefined, items.length]} castShadow={false} receiveShadow={false} frustumCulled={false}>
      {wind ? null : <meshStandardMaterial flatShading={false} vertexColors roughness={roughness} />}
    </instancedMesh>
  );
}

function MeshLayer({ kind, items }) {
  const variants = useMemo(() => meshVariants(kind), [kind]);
  const spec = drawSpec(kind);
  const wind = sways(kind);
  const groups = useMemo(() => {
    const g = variants.map(() => []);
    for (let i = 0; i < items.length; i++) g[items[i].v % variants.length].push(items[i]);
    return g;
  }, [items, variants]);
  return (
    <group>
      {groups.map((list, i) => (
        <Batch
          key={i}
          items={list}
          geometry={variants[i]}
          roughness={spec.roughness}
          sink={spec.sink}
          scale={spec.scale}
          wind={wind}
        />
      ))}
    </group>
  );
}

function TuftLayer({ kind, items }) {
  const geometry = useMemo(() => tuftGeometry(kind, items), [kind, items]);
  if (!geometry) return null;
  return <FacetMesh geometry={geometry} roughness={0.95} castShadow={false} receiveShadow={false} side={2} />;
}

/** 把一张图撒好的素材画出来。树石合批，草花各一个网格。 */
export default function Field({ dress }) {
  useFoliageWind();
  const names = Object.keys(dress.layers);
  return (
    <group>
      {names.map((kind) =>
        isTuft(kind) ? (
          <TuftLayer key={kind} kind={kind} items={dress.layers[kind]} />
        ) : (
          <MeshLayer key={kind} kind={kind} items={dress.layers[kind]} />
        ),
      )}
    </group>
  );
}
