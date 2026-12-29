import { createSpatialResolver } from '../kit/ch4SpatialCollide';
import { getTingfengPlacements } from './placements';
import { edgeOver, RAVINE_Z, signedPath, SPANS } from './heightfield';

let _resolve = null;

function chasmGuard(x, z) {
  const bs = SPANS.main, gs = SPANS.gully;
  if (!bs.on(x, z) && !gs.on(x, z) && Math.abs(z - RAVINE_Z) < 5.3 && signedPath(x, z) > -20 && signedPath(x, z) < 24) {
    const goS = z >= RAVINE_Z;
    return { x, z: RAVINE_Z + (goS ? 5.3 : -5.3), nx: 0, nz: goS ? 1 : -1, hit: true };
  }
  return null;
}

function getResolver() {
  if (_resolve) return _resolve;
  const p = getTingfengPlacements();
  _resolve = createSpatialResolver({
    boxes: p.boxes,
    circles: p.circles,
    edgeOver,
    chasmGuard,
    hashCell: 8,
  });
  return _resolve;
}

export function resolvePlayerObstacles(px, pz) {
  return getResolver()(px, pz);
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
