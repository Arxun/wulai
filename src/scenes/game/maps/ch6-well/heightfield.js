import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import { BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, PADS, PLAZAS, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW } from './layout';

export { BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };
export const ROUTE_LIST = Object.values(ROUTES);

export function edgeOver(x, z) {
  let best = 1e9;
  for (const r of ROUTE_LIST) {
    const d = routeSdf(r, x, z);
    if (d < best) best = d;
  }
  for (const p of PADS) {
    const d = shapeSdf(p, x, z);
    if (d < best) best = d;
  }
  for (const p of PLAZAS) {
    const d = shapeSdf(p, x, z);
    if (d < best) best = d;
  }
  return best;
}

export function terrainHeight(x, z) {
  const o = edgeOver(x, z);
  if (o <= 0) return BASE;
  const d = smoothstep(0, 3.3, o);
  const rough = (valueNoise2(x * 0.16, z * 0.16, 7) - 0.5) * 2.4 * Math.min(1, o / 4);
  return BASE - d * 10.6 - Math.max(0, o - 3.3) * 0.18 + rough;
}

export function groundHeight(x, z) {
  return terrainHeight(x, z);
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 6], [-HALF, 2.6], [-24, 1.5], [-6, 1.15], [12, 1.15], [26, 1.5], [HALF, 2.6], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-HALF, 2.6], [-24, 1.5], [-6, 1.2], [16, 1.2], [38, 1.5], [HALF, 2.6], [EDGE]]);
