import { pushCircles } from '../kit/block';
import { getDress } from './dress';

export function resolvePlayerObstacles(px, pz) {
  return pushCircles(px, pz, 0.34, getDress().grid);
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
