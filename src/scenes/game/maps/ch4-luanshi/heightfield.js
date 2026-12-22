import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { dropToCloud, makePathX, ridgeTop, riseCliff, spineHeight } from '../kit/ridge';

/**
 * 夹缝出口·乱石坡。路走在山脊上，往北爬。
 * 左侧落到云海深谷，右侧是峭壁。不是两边夹起来的谷。
 */
export const MAP_SIZE = 240;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 28;
export const SPAWN = [0, 108];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.26;
export const SPAWN_DIST = 7.4;
export const CLOUD_Y = 8.2;

export const pathX = makePathX({ half: HALF, amp: 5.6, freq: 0.034, phase: 0.4, drift: 3.4 });

export function pathDist(x, z) {
  return Math.abs(x - pathX(z));
}

export function signedPath(x, z) {
  return x - pathX(z);
}

const LEFT_LIP = 6.5;
const RIGHT_LIP = 8.6;

export function edgeOver(x, z) {
  const signed = signedPath(x, z);
  const side = Math.max(-LEFT_LIP - signed, signed - RIGHT_LIP);
  const ends = Math.abs(z) - (HALF - 5);
  if (Math.abs(z) > HALF - 14 && Math.abs(z) < HALF - 3.2 && pathDist(x, z) < 3.8) {
    return Math.min(side, -0.2);
  }
  return Math.max(side, ends);
}

export function terrainHeight(x, z) {
  const spine = spineHeight(z, { south: 18.4, rise: 0.042 });
  const signed = signedPath(x, z);
  let h = ridgeTop(pathX, x, z, spine, 11);
  h += dropToCloud(signed, LEFT_LIP, 15.5);
  h += riseCliff(signed, x, z, RIGHT_LIP, 11);
  // 南头回望：脊再往南沉一点，好看见下面的村子
  if (z > HALF - 22) h -= smoothstep(HALF - 22, HALF - 6, z) * 0.7;
  return h;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 5.5], [-HALF, 2.6], [-34, 1.15], [30, 2.5], [HALF, 5.5], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 5.5], [-HALF, 2.3], [-96, 1.35], [96, 2.3], [HALF, 5.5], [EDGE]]);
export const GRID = GRID_X;
