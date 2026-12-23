import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { pushCirclesRaw } from '../kit/ch7LayoutTools';
import { OBSTACLES } from './layout';
import { edgeOver } from './heightfield';

const OBBS = OBSTACLES.boxes.filter((b) => b.hw != null);
const CIRCLES = OBSTACLES.boxes.filter((b) => b.r != null && b.r > 0);

export function resolvePlayerObstacles(px, pz) {
  const p = pushCircleOBBs(px, pz, 0.34, OBBS);
  const c = pushCirclesRaw(p.x, p.z, 0.34, CIRCLES);
  let nx = p.hit ? p.nx : c.nx;
  let nz = p.hit ? p.nz : c.nz;
  const rim = pushInside(edgeOver, c, 0.4);
  if (rim.hit) { nx = rim.nx; nz = rim.nz; }
  return {
    x: rim.x,
    z: rim.z,
    nx,
    nz,
    hit: Boolean(p.hit || c.hit || rim.hit),
  };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
