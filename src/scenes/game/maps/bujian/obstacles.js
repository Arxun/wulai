import { pushCircles } from '../kit/block';
import { pushCircleAABBs } from '../push';
import { getDress } from './dress';
import { HOUSES } from './layout';

export function resolvePlayerObstacles(px, pz) {
  const boxes = [
    ...HOUSES.map((h) => ({ x: h.x, z: h.z, hw: h.w / 2, hd: h.d / 2 })),
    { x: 2.8, z: -4.2, hw: 0.55, hd: 0.55 },
  ];
  const wall = pushCircleAABBs(px, pz, 0.34, boxes);
  const tree = pushCircles(wall.x, wall.z, 0.34, getDress().grid);
  return {
    x: tree.x,
    z: tree.z,
    nx: tree.hit ? tree.nx : wall.nx,
    nz: tree.hit ? tree.nz : wall.nz,
    hit: wall.hit || tree.hit,
  };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}

export { HOUSES } from './layout';
