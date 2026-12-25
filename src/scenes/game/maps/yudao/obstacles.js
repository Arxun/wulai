import { pushCircles } from '../kit/block';
import { pushCircleAABBs } from '../push';
import { getDress } from './dress';
import { APPROACH_OBSTACLES } from './buildApproach';

export function resolvePlayerObstacles(px, pz) {
  const r = pushCircles(px, pz, 0.34, getDress().grid);
  const r2 = pushCircleAABBs(r.x, r.z, 0.34, APPROACH_OBSTACLES);
  return { x: r2.x, z: r2.z, nx: r2.nx, nz: r2.nz, hit: r.hit || r2.hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
