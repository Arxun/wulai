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
  const rim = pushInside(edgeOver, { x: c.x, z: c.z }, -0.25);
  return {
    x: rim.x,
    z: rim.z,
    nx: rim.nx || c.nx || 0,
    nz: rim.nz || c.nz || 0,
    hit: Boolean(p.hit || c.hit || rim.hit),
  };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
