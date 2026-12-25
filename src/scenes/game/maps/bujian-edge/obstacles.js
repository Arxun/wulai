import { chapter } from '../../story/chapter1';
import { pushCircles } from '../kit/block';
import { pushCircleAABBs } from '../push';
import { pushInside } from '../kit/terrain';
import { getDress } from './dress';
import { SEALS, edgeOver } from './heightfield';
import { pushStoneGate } from '../kit/stoneGate';
import { BAMBOO, GATE_ROCKS, HERO_PINES, HERO_ROCKS, STONE_GATE } from './layout';
import { EDGE_NORTH_PERMA_BOXES } from '../bujian/gatePlan';

/** 碰撞半径按模型落地后的占地，不按树冠或叶尖。碎掉的符印不再挡人。 */
const SEAL_R = 0.42;
const PINE_R = 0.95;
const ROCK_R = 1.42;
const BAMBOO_R = 1.15;

function pushSeals(px, pz, radius) {
  let x = px;
  let z = pz;
  let nx = 0;
  let nz = 0;
  let hit = false;
  const pillars = [
    ...HERO_ROCKS.map((p) => ({ x: p.x, z: p.z, r: ROCK_R * (p.s || 1) })),
    ...GATE_ROCKS.map((p) => ({ x: p.x, z: p.z, r: ROCK_R * (p.s || 1) })),
    ...HERO_PINES.map((p) => ({ x: p.x, z: p.z, r: PINE_R * (p.s || 1) })),
    ...BAMBOO.map((p) => ({ x: p.x, z: p.z, r: BAMBOO_R * (p.s || 1) })),
  ];
  for (const pillar of pillars) {
    const dx = x - pillar.x;
    const dz = z - pillar.z;
    const min = pillar.r + radius;
    const d = Math.hypot(dx, dz);
    if (d >= min) continue;
    const dirx = d < 1e-5 ? 1 : dx / d;
    const dirz = d < 1e-5 ? 0 : dz / d;
    const push = min - d;
    x += dirx * push;
    z += dirz * push;
    nx += dirx;
    nz += dirz;
    hit = true;
  }
  for (let i = chapter.seals; i < SEALS.length; i++) {
    const seal = SEALS[i];
    const dx = x - seal.x;
    const dz = z - seal.z;
    const min = SEAL_R + radius;
    const d = Math.hypot(dx, dz);
    if (d >= min) continue;
    const dirx = d < 1e-5 ? 1 : dx / d;
    const dirz = d < 1e-5 ? 0 : dz / d;
    const push = min - d;
    x += dirx * push;
    z += dirz * push;
    nx += dirx;
    nz += dirz;
    hit = true;
  }
  return { x, z, nx, nz, hit };
}

export function resolvePlayerObstacles(px, pz) {
  const blocked = pushInside(edgeOver, pushCircles(px, pz, 0.34, getDress().grid), 0.35);
  const seals = pushSeals(blocked.x, blocked.z, 0.34);
  const at = seals.hit
    ? { x: seals.x, z: seals.z, nx: seals.nx || blocked.nx, nz: seals.nz || blocked.nz, hit: true }
    : blocked;
  const g = pushStoneGate(at, STONE_GATE);
  const fenceBoxes = EDGE_NORTH_PERMA_BOXES;
  const f = pushCircleAABBs(g.x, g.z, 0.34, fenceBoxes);
  return { x: f.x, z: f.z, nx: f.hit ? f.nx : g.nx, nz: f.hit ? f.nz : g.nz, hit: g.hit || f.hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
