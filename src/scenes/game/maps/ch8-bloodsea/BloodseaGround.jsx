import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { buildGridGround } from '../kit/GridGround';
import { groundDetail } from '../kit/groundDetail';
import { isGamePerfMobile } from '../../config/perf';
import { GRID_X, GRID_Z, terrainHeight } from './heightfield';
import { bloodseaPaint } from './dress';

/** 湿滑湿铁石地面：复用 kit/GridGround 的不等距网格几何，材质用较低粗糙度表现湿冷潮气。 */
export default function BloodseaGround() {
  const geometry = useMemo(() => buildGridGround(terrainHeight, GRID_X, GRID_Z, bloodseaPaint), []);
  const material = useMemo(() => {
    const detail = groundDetail(isGamePerfMobile());
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.08,
      map: detail.map,
      flatShading: false,
    });
    if (detail.normalMap) {
      mat.normalMap = detail.normalMap;
      mat.normalScale.set(0.7, 0.7);
    }
    return mat;
  }, []);

  useEffect(() => groundDetail(isGamePerfMobile()).whenReady((d) => {
    material.color.setRGB(d.lift * 1.04, d.lift * 1.0, d.lift * 1.02);
  }), [material]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  return <mesh geometry={geometry} material={material} receiveShadow />;
}
