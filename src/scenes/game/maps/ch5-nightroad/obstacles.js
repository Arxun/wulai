import { pushCircleOBBs } from '../push';
import { paifangPostBoxes, pushOutOfEllipse } from '../kit/ch5Network';
import { pushInside } from '../kit/terrain';
import { edgeOver } from './heightfield';
import { ARCHES, BUILDINGS, ENTRANCE_BOARD, POND, PROPS } from './layout';

function fixedBoxes() {
  return [
    ...paifangPostBoxes(ARCHES),
    ...BUILDINGS.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw, hw: b.hw, hd: b.hd })),
    { x: ENTRANCE_BOARD.x, z: ENTRANCE_BOARD.z, yaw: ENTRANCE_BOARD.yaw, hw: ENTRANCE_BOARD.w / 2 + 0.1, hd: 0.25 },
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
  const p = pushCircleOBBs(px, pz, 0.34, fixedBoxes());
  let hit = p.hit;
  let nx = p.nx;
  let nz = p.nz;
  let blocks = pushCirclesRaw(p.x, p.z, 0.34, PROP_BLOCKS);
  if (blocks.hit) { hit = true; nx = blocks.nx; nz = blocks.nz; }
  const pond = pushOutOfEllipse(POND, blocks.x, blocks.z, 0.34);
  if (pond.hit) { hit = true; nx = pond.nx; nz = pond.nz; blocks = { ...blocks, x: pond.x, z: pond.z }; }
  const rim = pushInside(edgeOver, blocks, 0.4);
  if (rim.hit) { hit = true; nx = rim.nx; nz = rim.nz; }
  return { x: rim.x, z: rim.z, nx, nz, hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
