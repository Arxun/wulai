import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../../lib/publicUrl';
import { world } from '../../stores/combatStore';

/** 村界外那丛 Blender 竹子。第一、二章说的竹子都用这一份。 */
export const BAMBOO_URL = publicUrl('/models/bujian-edge/bamboo.glb?v=16');
useGLTF.preload(BAMBOO_URL, false);

const dummy = new THREE.Object3D();
const bambooTime = { value: 0 };

function paintBamboo(geometry) {
  const painted = geometry.getAttribute('color_1');
  if (painted) geometry.setAttribute('color', painted);
}

function BambooBatch({ items }) {
  const gltf = useGLTF(BAMBOO_URL, false);
  const mesh = useRef(null);
  useFrame((_, dt) => {
    if (!world.paused) bambooTime.value += Math.min(dt, 0.05);
  });
  const geometry = useMemo(() => {
    let found = null;
    gltf.scene.traverse((node) => {
      if (!found && node.isMesh) found = node.geometry;
    });
    const geo = found.clone();
    paintBamboo(geo);
    return geo;
  }, [gltf]);
  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = bambooTime;
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 bambooRoot = instanceMatrix[3].xyz;
          float bambooGust = sin(uTime * 1.15 + bambooRoot.x * 0.2 + bambooRoot.z * 0.17);
          float bambooBend = position.y * position.y * 0.0032;
          transformed.x += bambooGust * bambooBend;
          transformed.z += bambooGust * bambooBend * 0.45;
        #endif`,
      );
    };
    mat.customProgramCacheKey = () => 'wulai-blender-bamboo';
    return mat;
  }, []);
  useLayoutEffect(() => {
    const inst = mesh.current;
    if (!inst) return;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, it.rot || 0, 0);
      dummy.scale.setScalar(it.s || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }, [items]);
  useLayoutEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  if (!items.length) return null;
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, items.length]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
}

/** 按撒点把村界外的竹丛画出来。碰撞仍用同一份 dress 点。 */
export default function BlenderBamboo({ items }) {
  if (!items?.length) return null;
  return (
    <Suspense fallback={null}>
      <BambooBatch items={items} />
    </Suspense>
  );
}

/** 画面改画 Blender 竹子，程序竹丛不再上场。 */
export function withoutKitBamboo(dress) {
  const layers = { ...dress.layers };
  delete layers.bamboo;
  return { ...dress, layers };
}
