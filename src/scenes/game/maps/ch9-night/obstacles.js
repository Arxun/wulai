import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { pushCirclesRaw } from '../kit/ch7LayoutTools';
import { OBSTACLES } from './layout';
import { edgeOver } from './heightfield';
import { getCh9NpcColliders } from '../../story/chapter9RuntimeData';

const OBBS = OBSTACLES.boxes.filter((b) => b.hw != null);
const CIRCLES = OBSTACLES.boxes.filter((b) => b.r != null && b.r > 0);

export function resolvePlayerObstacles(px, pz) {
  let p = pushCircleOBBs(px, pz, 0.34, OBBS);
  p = pushCirclesRaw(p.x, p.z, 0.34, CIRCLES);
  const npc = getCh9NpcColliders();
  if (npc.length) p = pushCirclesRaw(p.x, p.z, 0.34, npc);
  const rim = pushInside(edgeOver, p, -0.35);
  return { x: rim.x, z: rim.z, nx: rim.nx || 0, nz: rim.nz || 0, hit: Boolean(p.hit || rim.hit) };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
