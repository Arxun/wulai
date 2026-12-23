import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { cliffCap, dropOffPad, makePathX, ridgeTop, spineHeight } from '../kit/ridge';

/**
 * 请山台。山脊尽头伸向云海的石台，三面落下。
 * 南头石阶进来，台后没有绕路。不是围山盆地。
 */
export const MAP_SIZE = 140;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 28;
export const SPAWN = [0, 58];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.24;
export const SPAWN_DIST = 7.6;
export const CLOUD_Y = 10.2;

export const pathX = makePathX({ half: HALF, amp: 2.4, freq: 0.05, phase: 0.2, drift: 0.8 });

export function pathDist(x, z) {
  return Math.abs(x - pathX(z));
}

export const PAD = { x: -1.4, z: -24, rx: 17.5, rz: 20.5 };
export const PAD_Y = 27.6;

function padRadius(x, z) {
  const dx = (x - PAD.x) / PAD.rx;
  const dz = (z - PAD.z) / PAD.rz;
  return Math.hypot(dx, dz);
}

function stairs(x, z) {
  return z > PAD.z + 8 && pathDist(x, z) < 4.2;
}

export function edgeOver(x, z) {
  const pad = (padRadius(x, z) - 0.96) * 12;
  const stair = stairs(x, z) ? pathDist(x, z) - 4.0 : 8;
  const ends = Math.abs(z) - (HALF - 5);
  let o = Math.min(pad, stair);
  if (z > HALF - 14 && z < HALF - 3.2 && pathDist(x, z) < 3.6) o = Math.min(o, -0.2);
  if (z < -HALF + 8) o = Math.max(o, -z - (HALF - 6));
  return Math.max(o, ends);
}

export function terrainHeight(x, z) {
  const r = padRadius(x, z);
  const spine = spineHeight(z, { south: 24.2, rise: 0.028 });
  let h = ridgeTop(pathX, x, z, spine, 23);
  const onStairs = stairs(x, z) || (z > PAD.z + 6 && pathDist(x, z) < 5.4);
  if (r < 1.18) {
    const k = 1 - smoothstep(0.9, 1.12, r);
    h = h * (1 - k) + PAD_Y * k;
    const bowl = Math.hypot(x + 2.1, z + 28);
    if (bowl < 3.4) h -= (1 - smoothstep(1.6, 3.4, bowl)) * 0.14;
  }
  // 南头石阶接着台，不能跟着台沿一起掉进云里
  if (r >= 0.96 && !onStairs) h += dropOffPad((r - 0.96) * 14, 0, 8.5, 16.5);
  if (z > PAD.z + PAD.rz - 1 && pathDist(x, z) > 5.2) {
    h += cliffCap(pathDist(x, z) - 5.2, x, z, 23) * 0.45;
  }
  return h;
}

/** 台面由石台模型来画，地面网格沉到台下，免得和台面抢深度。南头石阶仍走原来的高度。 */
export function groundHeight(x, z) {
  const h = terrainHeight(x, z);
  if (z > PAD.z + 12) return h;
  const r = padRadius(x, z);
  if (r < 0.94) return h - 0.72;
  return h;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 5], [-HALF, 2.2], [-28, 1.05], [26, 2.2], [HALF, 5], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 5], [-HALF, 2.2], [-52, 1.05], [48, 2.2], [HALF, 5], [EDGE]]);
export const GRID = GRID_X;
