import * as THREE from 'three';

/** 剧情/招式特效共用的加法混合材质工厂（参数与原四处内联 addMat 完全一致）。 */
export function additiveMaterial(color, opacity = 0) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
