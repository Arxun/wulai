import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyFaceTint, paintSolid } from '../../../../lib/geometry/vertexColor';

/**
 * 硬面顶点色小构件通用图元（零场景状态，供 furniture / props / relicMesh 共用）。
 * 与原各文件内联函数执行顺序逐字一致：先 toNonIndexed / translate / paintSolid，最后 merge 再 applyFaceTint。
 */

export function partBox(w, h, d, color, x, y, z) {
  const geo = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  geo.translate(x, y, z);
  paintSolid(geo, color);
  return geo;
}

export function partCyl(rTop, rBot, h, seg, color, x, y, z) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg).toNonIndexed();
  geo.translate(x, y, z);
  paintSolid(geo, color);
  return geo;
}

export function partBall(r, color, x, y, z) {
  const geo = new THREE.IcosahedronGeometry(r, 0);
  const out = geo.index ? geo.toNonIndexed() : geo;
  out.translate(x, y, z);
  paintSolid(out, color);
  return out;
}

export function partLeanCone(r, h, color, yaw, leanAmt, x, y, z) {
  const geo = new THREE.ConeGeometry(r, h, 4).toNonIndexed();
  geo.translate(0, h / 2, 0);
  geo.rotateZ(leanAmt);
  geo.rotateY(yaw);
  geo.translate(x, y, z);
  paintSolid(geo, color);
  return geo;
}

export function mergePaintedParts(parts, seed, tint = 0.05) {
  const geo = mergeGeometries(parts, false);
  applyFaceTint(geo, tint, seed);
  geo.computeVertexNormals();
  return geo;
}
