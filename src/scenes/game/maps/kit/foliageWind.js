import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { world } from '../../stores/combatStore';

/**
 * 树冠和灌木的风。整片叶子共用一个材质、一个 uTime。
 * 弯的是离地越高的顶点，树干根部几乎不动。暂停时停。
 */
const uTime = { value: 0 };

export function useFoliageWind() {
  useFrame((_, dt) => {
    if (!world.paused) uTime.value += Math.min(dt, 0.05);
  });
}

export function useFoliageMaterial(roughness) {
  return useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness: 0,
      flatShading: false,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 leafRoot = instanceMatrix[3].xyz;
          float leafGust = sin(uTime * 1.25 + leafRoot.x * 0.31 + leafRoot.z * 0.22)
            + sin(uTime * 2.1 + leafRoot.z * 0.47) * 0.35;
          float leafBend = position.y * position.y * 0.011;
          transformed.x += leafGust * leafBend;
          transformed.z += leafGust * leafBend * 0.55;
        #endif`,
      );
    };
    mat.customProgramCacheKey = () => `wulai-foliage-${roughness}`;
    return mat;
  }, [roughness]);
}
