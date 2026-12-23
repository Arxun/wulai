import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { wallBoxes } from '../kit/ch6Layout';
import { edgeOver } from './heightfield';
import {
  ARMORY_BOX, ARMILLARY, ENTRY_GATE_BLOCKERS, NORTH_GATE_BLOCKERS, PROPS, SIDE_DOOR_BOX,
  STAR_STELES, TEA_TABLE, TERRACE_RAIL_BOXES, WALLS,
} from './layout';

const BOXES = [
  ...wallBoxes(WALLS),
  SIDE_DOOR_BOX,
  ...NORTH_GATE_BLOCKERS,
  ...ENTRY_GATE_BLOCKERS,
  ARMORY_BOX,
  ...TERRACE_RAIL_BOXES,
];
const CIRCLES = [
  ...PROPS.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block })),
  { x: TEA_TABLE.x, z: TEA_TABLE.z, r: 1.05 },
  ...STAR_STELES.map((s) => ({ x: s.x, z: s.z, r: 0.5 })),
  { x: ARMILLARY.x, z: ARMILLARY.z, r: ARMILLARY.block },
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
  const cur = pushCirclesRaw(p.x, p.z, 0.34, CIRCLES);
  if (cur.hit) { hit = true; nx = cur.nx; nz = cur.nz; }
  const rim = pushInside(edgeOver, cur, 0.35);
  if (rim.hit) { hit = true; nx = rim.nx; nz = rim.nz; }
  return { x: rim.x, z: rim.z, nx, nz, hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
