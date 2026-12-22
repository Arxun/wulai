import { pushCircles } from '../kit/block';
import { pushStoneGate } from '../kit/stoneGate';
import { pushInside } from '../kit/terrain';
import { LINKS } from '../links';
import { getDress } from './dress';
import { edgeOver } from './heightfield';

const STELE = { x: -3.4, z: 44, r: 0.55 };
const STELE_HALF = { x: -4.85, z: 43.6, r: 0.34 };
const CHESTS = [
  { x: -3.0, z: -32.4, r: 0.42 },
  { x: -18, z: 52, r: 0.42 },
  { x: 16, z: 50, r: 0.42 },
  { x: 12, z: -52, r: 0.42 },
  { x: -14.4, z: -3.2, r: 0.42 },
  { x: -22, z: 36, r: 0.42 },
];
const NORTH_GATE = LINKS.songjie.leave.find((g) => g.kind === 'gate');

function pushOne(hit, block, radius) {
  const dx = hit.x - block.x;
  const dz = hit.z - block.z;
  const min = block.r + radius;
  const d = Math.hypot(dx, dz);
  if (d >= min) return hit;
  const dirx = d < 1e-4 ? 1 : dx / d;
  const dirz = d < 1e-4 ? 0 : dz / d;
  return {
    x: hit.x + dirx * (min - d),
    z: hit.z + dirz * (min - d),
    nx: dirx,
    nz: dirz,
    hit: true,
  };
}

export function resolvePlayerObstacles(px, pz) {
  const hit = pushCircles(px, pz, 0.34, getDress().grid);
  let stele = pushOne(pushOne(hit, STELE, 0.34), STELE_HALF, 0.34);
  for (let i = 0; i < CHESTS.length; i++) stele = pushOne(stele, CHESTS[i], 0.34);
  const rim = pushInside(edgeOver, stele, 0.35);
  const gate = NORTH_GATE ? pushStoneGate(rim, NORTH_GATE) : rim;
  if (!gate.hit && !rim.hit) return stele.hit ? stele : hit;
  return {
    x: gate.x,
    z: gate.z,
    nx: gate.hit ? gate.nx : rim.nx,
    nz: gate.hit ? gate.nz : rim.nz,
    hit: true,
  };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
