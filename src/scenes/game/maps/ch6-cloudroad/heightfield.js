import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import {
  BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, NORTH_Z, PADS, PLAZAS, RISE, ROUTES, SOUTH_Z, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW,
} from './layout';

export {
  BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW,
};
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

/** 山路由南往北缓缓升高，只看着 z 走，路两边和石阶都在同一条坡上。 */
export function gradeAt(z) {
  return BASE + RISE * smoothstep(SOUTH_Z, NORTH_Z, z);
}

export function terrainHeight(x, z) {
  const o = edgeOver(x, z);
  const top = gradeAt(z);
  if (o <= 0) return top;
  const fall = smoothstep(0, 3.6, o);
  const rough = (valueNoise2(x * 0.16, z * 0.16, 7) - 0.5) * 2.6 * smoothstep(0, 2.2, o);
  return top - fall * (top - (CLOUD_Y - 2.2)) - Math.max(0, o - 3.6) * 0.32 + rough;
}

export function groundHeight(x, z) {
  return terrainHeight(x, z);
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 7], [-HALF, 3], [-70, 2.2], [-28, 1.5], [0, 1.25], [28, 1.5], [70, 2.2], [HALF, 3], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 7], [-HALF, 3], [-104, 1.9], [-60, 1.4], [0, 1.35], [60, 1.4], [108, 1.8], [HALF, 3], [EDGE]]);
