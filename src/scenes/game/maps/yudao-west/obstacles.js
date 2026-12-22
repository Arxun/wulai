import { pushCircles } from '../kit/block';
import { pushInside } from '../kit/terrain';
import { getDress } from './dress';
import { edgeOver } from './heightfield';

const CHEST = { x: -9, z: 0, r: 0.42 };

function pushChest(hit) {
  const dx = hit.x - CHEST.x;
  const dz = hit.z - CHEST.z;
  const min = CHEST.r + 0.34;
  const d = Math.hypot(dx, dz);
  if (d >= min || d < 1e-4) return hit;
  const k = (min - d) / d;
  return { x: hit.x + dx * k, z: hit.z + dz * k, nx: dx / d, nz: dz / d, hit: true };
}

/** 树和石头的圆，再加空地的边线：人停在石坎脚下，挡人的线就是看得见的那道坎。 */
export function resolvePlayerObstacles(px, pz) {
  return pushInside(edgeOver, pushChest(pushCircles(px, pz, 0.34, getDress().grid)), 0.35);
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
