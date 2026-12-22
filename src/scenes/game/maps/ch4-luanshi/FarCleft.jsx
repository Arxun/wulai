import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';
import { terrainHeight } from './heightfield';

/** 回望石南边谷底的不见村轮廓。只作远景，不挡人。 */
const HOUSES = [
  [-10, 138, 4.6, 3.8, 2.3, 0.15],
  [-3.2, 141, 5.4, 4.2, 2.6, -0.08],
  [4.4, 137.5, 4.2, 3.6, 2.2, 0.1],
  [11, 140.5, 5.0, 4.0, 2.5, -0.12],
];

function hamletGeometry() {
  const parts = [];
  for (const [x, z, w, d, h, rot] of HOUSES) {
    const y = terrainHeight(x, z) - 0.2;
    const wall = paintSolid(new THREE.BoxGeometry(w, h, d).toNonIndexed(), '#4b4a45');
    wall.rotateY(rot).translate(x, y + h / 2, z);
    const roof = paintSolid(new THREE.ConeGeometry(1, 1, 4).toNonIndexed(), '#383b3a');
    roof.rotateY(Math.PI / 4).scale((w + 0.8) / Math.SQRT2, 1.35, (d + 0.8) / Math.SQRT2);
    roof.rotateY(rot).translate(x, y + h + 0.68, z);
    parts.push(wall, roof);
  }
  const geom = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return applyFaceTint(geom, 0.06, 11);
}

export default function FarCleft() {
  const geometry = useMemo(() => hamletGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <FacetMesh geometry={geometry} roughness={1} castShadow={false} />;
}
