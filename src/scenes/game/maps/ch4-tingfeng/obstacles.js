import { pushCircles } from '../kit/block';
import { pushInside } from '../kit/terrain';
import { getDress } from './dress';
import { edgeOver, holdOnRidge } from './heightfield';

export function resolvePlayerObstacles(px, pz) {
  const pushed = pushCircles(px, pz, 0.34, getDress().grid);
  const held = holdOnRidge(pushed.x, pushed.z);
  return pushInside(edgeOver, held || pushed, 0.35);
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
