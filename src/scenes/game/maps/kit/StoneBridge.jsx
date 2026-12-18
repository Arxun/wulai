import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import FacetMesh from '../../../../lib/components/FacetMesh';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';

function block(w, h, d, x, y, z, color, tilt = 0) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (tilt) g.rotateY(tilt);
  g.translate(x, y, z);
  return paintSolid(g, color);
}

/** 三块青石板搭的平桥：两头各一块桥台，中间一块立在水里的墩子。合成一个网格。 */
function bridgeGeometry(length, width) {
  const third = length / 3;
  const parts = [
    block(third - 0.05, 0.2, width, -third, -0.1, 0, '#7d8784', 0.012),
    block(third - 0.05, 0.22, width - 0.08, 0, -0.11, 0, '#727c7a', -0.016),
    block(third - 0.05, 0.2, width, third, -0.1, 0, '#858e8a', 0.01),
    block(0.7, 1.0, width + 0.3, -length / 2 + 0.3, -0.7, 0, '#6a726f'),
    block(0.7, 1.0, width + 0.3, length / 2 - 0.3, -0.7, 0, '#6e7673'),
    block(0.46, 1.2, width - 0.4, 0, -0.8, 0, '#646c6a', 0.05),
  ];
  const geom = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return applyFaceTint(geom, 0.07, 5);
}

/**
 * 跨溪的青石平桥。`deck` 是 kit/terrain.js 的 makeDeck；
 * `y0`、`y1` 是西头、东头的桥面高度，由这张图的 heightfield 给，人脚下踩的就是这两个数连成的线。
 */
export default function StoneBridge({ deck, y0, y1 }) {
  const geometry = useMemo(() => bridgeGeometry(deck.length, deck.width), [deck.length, deck.width]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group position={[deck.x, (y0 + y1) / 2, deck.z]} rotation={[0, deck.yaw, Math.atan2(y1 - y0, deck.length)]}>
      <FacetMesh geometry={geometry} roughness={0.92} castShadow={false} />
    </group>
  );
}
