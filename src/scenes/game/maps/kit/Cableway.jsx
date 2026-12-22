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

/** 深涧上的索道：两头木架、两根索、一排踏板。人只从这里过。 */
function cableGeometry(length, width) {
  const parts = [];
  const n = Math.max(8, Math.round(length / 0.55));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    const sag = Math.sin((i + 0.5) / n * Math.PI) * 0.18;
    parts.push(box(length / n - 0.06, 0.07, width, t * length, -sag, 0, i % 2 ? '#6a5640' : '#5c4a36'));
  }
  parts.push(box(length, 0.05, 0.05, 0, 0.72, -width * 0.48, '#3a332c'));
  parts.push(box(length, 0.05, 0.05, 0, 0.72, width * 0.48, '#3a332c'));
  for (const end of [-length * 0.5, length * 0.5]) {
    parts.push(box(0.22, 2.4, 0.22, end, 0.7, -width * 0.55, '#4a3c2c'));
    parts.push(box(0.22, 2.4, 0.22, end, 0.7, width * 0.55, '#4a3c2c'));
    parts.push(box(0.28, 0.18, width + 1.3, end, 1.85, 0, '#3e3228'));
  }
  const geom = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return applyFaceTint(geom, 0.05, 6);
}

export default function Cableway({ deck, y0, y1 }) {
  const geometry = useMemo(() => cableGeometry(deck.length, deck.width), [deck.length, deck.width]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group position={[deck.x, (y0 + y1) / 2, deck.z]} rotation={[0, deck.yaw, Math.atan2(y1 - y0, deck.length)]}>
      <FacetMesh geometry={geometry} roughness={0.92} castShadow={false} />
    </group>
  );
}
