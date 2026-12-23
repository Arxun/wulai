import { pushCircleOBBs, pushCircleAABBs } from '../push';
import { pushOutOfEllipse } from '../kit/ch5Network';
import { pushInside } from '../kit/terrain';
import { edgeOver } from './heightfield';
import { BARRIER_BOXES, BROKEN_STELE, GATE_BLOCKERS, POOLS, PROPS, ZHENSHAN_STELE } from './layout';

const BOXES = [...GATE_BLOCKERS, ...BARRIER_BOXES];
const CIRCLES = [
  ...PROPS.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block })),
  { x: BROKEN_STELE.x, z: BROKEN_STELE.z, r: 0.55 },
  { x: ZHENSHAN_STELE.x, z: ZHENSHAN_STELE.z, r: 0.72 * ZHENSHAN_STELE.scale },
];

function pushCirclesRaw(px, pz, radius, list) {
  let x = px;
  let z = pz;
  let nx = 0;
  let nz = 0;
  let hit = false;
  for (const c of list) {
    const dx = x - c.x;
    const dz = z - c.z;
    const min = c.r + radius;
    const d = Math.hypot(dx, dz);
    if (d < 1e-4) {
      z += min;
      nx = 0;
      nz = 1;
      hit = true;
      continue;
    }
    if (d >= min) continue;
    const k = (min - d) / d;
    x += dx * k;
    z += dz * k;
    nx = dx / d;
    nz = dz / d;
    hit = true;
  }
  return { x, z, nx, nz, hit };
}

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
  const rim = pushInside(edgeOver, cur, 0.35);
  if (rim.hit) { hit = true; nx = rim.nx; nz = rim.nz; }
  return { x: rim.x, z: rim.z, nx, nz, hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
