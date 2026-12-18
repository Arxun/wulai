import { pushCircles } from '../kit/block';
import { pushInside } from '../kit/terrain';
import { getDress } from './dress';
import { edgeOver } from './heightfield';

/** 树和石头的圆，再加空地的边线：人停在石坎脚下，挡人的线就是看得见的那道坎。 */
export function resolvePlayerObstacles(px, pz) {
  return pushInside(edgeOver, pushCircles(px, pz, 0.34, getDress().grid), 0.35);
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
