import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import {
  BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW,
  TERRACE, TERRACE_Y, walkSdf,
} from './layout';

export {
  BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, TERRACE, TERRACE_Y,
};
export const ROUTE_LIST = Object.values(ROUTES);

export function edgeOver(x, z) {
  return walkSdf(x, z);
}

export function terraceR(x, z) {
  return Math.hypot((x - TERRACE.x) / TERRACE.rx, (z - TERRACE.z) / TERRACE.rz);
}

export function terrainHeight(x, z) {
  const o = edgeOver(x, z);
  let h;
  // 整座外院连同墙根台地都是平整的，墙外 1.6m 台沿之后才落入云海
  if (o <= 1.6) {
    h = BASE;
  } else {
    const d = smoothstep(1.6, 5.0, o);
    const rough = (valueNoise2(x * 0.14, z * 0.14, 7) - 0.5) * 2.2 * Math.min(1, (o - 1.6) / 2.5);
    h = BASE - d * 11.0 - Math.max(0, o - 5.0) * 0.16 + rough;
  }
  const r = terraceR(x, z);
  if (r < 1.07) {
    const k = 1 - smoothstep(0.76, 1.07, r);
    h = h * (1 - k) + TERRACE_Y * k;
  }
  return h;
}

export function groundHeight(x, z) {
  return terrainHeight(x, z);
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 6], [-HALF, 3], [-56, 1.8], [-18, 1.4], [18, 1.4], [56, 1.8], [HALF, 3], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-HALF, 3], [-72, 1.8], [-30, 1.4], [10, 1.4], [56, 1.8], [HALF, 3], [EDGE]]);
