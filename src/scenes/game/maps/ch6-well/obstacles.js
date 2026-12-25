import { pushCircleOBBs } from '../push';
import { pushOutOfEllipse } from '../kit/ch5Network';
import { pushInside } from '../kit/terrain';
import { pushCirclesRaw } from '../kit/ch7LayoutTools';
import { edgeOver } from './heightfield';
import { OBSTACLE_BOXES, OBSTACLE_CIRCLES, POOLS } from './layout';

const BOXES = OBSTACLE_BOXES;
const CIRCLES = OBSTACLE_CIRCLES;

export function resolvePlayerObstacles(px, pz) {
  const p = pushCircleOBBs(px, pz, 0.34, BOXES);
  let hit = p.hit;
  let nx = p.nx;
  let nz = p.nz;
  let cur = pushCirclesRaw(p.x, p.z, 0.34, CIRCLES);
  if (cur.hit) { hit = true; nx = cur.nx; nz = cur.nz; }
  for (const pond of POOLS) {
    const out = pushOutOfEllipse(pond, cur.x, cur.z, 0.34);
    if (out.hit) {
      hit = true;
      nx = out.nx;
      nz = out.nz;
      cur = { ...cur, x: out.x, z: out.z };
    }
  }
  const rim = pushInside(edgeOver, cur, 0.05);
  if (rim.hit) { hit = true; nx = rim.nx; nz = rim.nz; }
  return { x: rim.x, z: rim.z, nx, nz, hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
