import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, walkSdf } from './layout';

export { BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };
export const ROUTE_LIST = Object.values(ROUTES);

export function edgeOver(x, z) {
  return walkSdf(x, z);
}

export function terrainHeight(x, z) {
  const o = edgeOver(x, z);
  if (o <= 1.6) return BASE;
  const d = smoothstep(1.6, 5.0, o);
  const rough = (valueNoise2(x * 0.14, z * 0.14, 7) - 0.5) * 2.2 * Math.min(1, (o - 1.6) / 2.5);
  return BASE - d * 11.0 - Math.max(0, o - 5.0) * 0.16 + rough;
}

export function groundHeight(x, z) {
  return terrainHeight(x, z);
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 6], [-HALF, 3], [-48, 1.8], [-16, 1.35], [18, 1.35], [50, 1.8], [HALF, 3], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-HALF, 3], [-74, 1.8], [-30, 1.35], [10, 1.35], [56, 1.8], [HALF, 3], [EDGE]]);
