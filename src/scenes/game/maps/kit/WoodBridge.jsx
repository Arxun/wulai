import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';

function plank(w, h, d, x, y, z, color) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y, z);
  return paintSolid(g, color);
}

/** 断碑岭深涧上的旧木桥：几块木板加两根梁，合成一个网格。 */
function bridgeGeometry(length, width) {
  const parts = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    parts.push(plank(length / n - 0.04, 0.08, width, t * length, 0.02, 0, i % 2 ? '#6a5640' : '#5e4c38'));
  }
  parts.push(plank(length, 0.18, 0.16, 0, -0.1, -width * 0.42, '#4a3c2c'));
  parts.push(plank(length, 0.18, 0.16, 0, -0.1, width * 0.42, '#4e4030'));
  const geom = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return applyFaceTint(geom, 0.06, 9);
}

export default function WoodBridge({ deck, y0, y1 }) {
  const geometry = useMemo(() => bridgeGeometry(deck.length, deck.width), [deck.length, deck.width]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group position={[deck.x, (y0 + y1) / 2, deck.z]} rotation={[0, deck.yaw, Math.atan2(y1 - y0, deck.length)]}>
      <FacetMesh geometry={geometry} roughness={0.94} castShadow={false} />
    </group>
  );
}
