import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';

function box(w, h, d, x, y, z, color) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y, z);
  return paintSolid(g, color);
}

/** 贴着崖走的木栈道。木板、立柱和外侧扶手合成一块。 */
export default function PlankWalk({ pathX, heightAt, z0, z1, side = 1, lip = 7.2 }) {
  const geometry = useMemo(() => {
    const parts = [];
    const step = 0.62;
    const deckW = 2.15;
    for (let z = z0; z <= z1 + 0.01; z += step) {
      const x = pathX(z) + side * (lip - 1.35);
      const y = heightAt(x, z) + 0.1;
      parts.push(box(deckW, 0.12, 0.5, x, y, z, '#6a5640'));
      if (Math.round((z - z0) / step) % 3 === 0) {
        const railX = x + side * (deckW * 0.5 - 0.08);
        parts.push(box(0.12, 1.05, 0.12, railX, y + 0.58, z, '#4a3c2c'));
        parts.push(box(0.1, 0.1, 1.7, railX, y + 1.05, z + 0.7, '#3e3228'));
      }
    }
    const geom = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return applyFaceTint(geom, 0.05, 8);
  }, [pathX, heightAt, z0, z1, side, lip]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <FacetMesh geometry={geometry} roughness={0.93} castShadow={false} />;
}
