import { pushCircleOBBs } from '../push';
import { paifangPostBoxes } from '../kit/ch5Network';
import { pushInside } from '../kit/terrain';
import { edgeOver } from './heightfield';
import {
  ARCHES, BOARD_PLANS, BUILDINGS, EXIT_STELE, EXIT_STAIR_PIER_BOXES, EXIT_STAIR_RAIL_BOXES, PROPS, STALL_PLANS, VIEW_STALL, boardPlace, stallPlace,
} from './layout';

export function stallBoxes() {
  const out = STALL_PLANS.map((p) => {
    const pos = stallPlace(p);
    return { x: pos.x, z: pos.z, yaw: pos.yaw, hw: 1.6, hd: 1.0 };
  });
  out.push({ x: VIEW_STALL.x, z: VIEW_STALL.z, yaw: VIEW_STALL.yaw, hw: 1.55, hd: 1.0 });
  return out;
}

export function fixedBoxes() {
  return [
    ...paifangPostBoxes(ARCHES),
    ...BUILDINGS.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw, hw: b.hw, hd: b.hd })),
    ...BOARD_PLANS.map((b) => {
      const pos = boardPlace(b);
      return { x: pos.x, z: pos.z, yaw: pos.yaw, hw: (b.w ?? 1.0) / 2 + 0.1, hd: 0.24 };
    }),
    { x: EXIT_STELE.x, z: EXIT_STELE.z, yaw: EXIT_STELE.yaw, hw: EXIT_STELE.w / 2 + 0.1, hd: 0.2 },
    ...EXIT_STAIR_RAIL_BOXES,
    ...EXIT_STAIR_PIER_BOXES,
  ];
}

const PROP_BLOCKS = PROPS.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block }));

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
    if (d >= min || d < 1e-4) continue;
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
  const p = pushCircleOBBs(px, pz, 0.34, [...stallBoxes(), ...fixedBoxes()]);
  let hit = p.hit;
  let nx = p.nx;
  let nz = p.nz;
  const blocks = pushCirclesRaw(p.x, p.z, 0.34, PROP_BLOCKS);
  if (blocks.hit) { hit = true; nx = blocks.nx; nz = blocks.nz; }
  const rim = pushInside(edgeOver, blocks, 0.4);
  if (rim.hit) { hit = true; nx = rim.nx; nz = rim.nz; }
  return { x: rim.x, z: rim.z, nx, nz, hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
