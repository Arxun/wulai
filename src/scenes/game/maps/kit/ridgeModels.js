import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { publicUrl } from '../../../../lib/publicUrl';

const DRACO_PATH = publicUrl('/draco/gltf/');

export const RIDGE_URL = {
  cliff: publicUrl('/models/ridge/cliff-face.glb'),
  peak: publicUrl('/models/ridge/far-peak.glb'),
  cloud: publicUrl('/models/ridge/cloud-bank.glb'),
  puff: publicUrl('/models/ridge/cloud-puff.glb'),
};

for (const url of Object.values(RIDGE_URL)) useGLTF.preload(url, DRACO_PATH, false);

/** 从 glb 里取出第一块网格，顶点色接到 color 上。 */
export function useRidgeGeometry(url) {
  const gltf = useGLTF(url, DRACO_PATH, false);
  return useMemo(() => {
    let found = null;
    gltf.scene.traverse((node) => {
      if (!found && node.isMesh) found = node;
    });
    if (!found) return null;
    const geo = found.geometry.clone();
    const painted = geo.getAttribute('color_1') || geo.getAttribute('color') || found.geometry.getAttribute('color');
    if (painted) geo.setAttribute('color', painted);
    return geo;
  }, [gltf]);
}
