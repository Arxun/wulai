import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import {
  BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, PADS, PLAZAS, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW,
} from './layout';

export { BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };
export const STREET = ROUTES.main.points;
export const ROUTE_LIST = Object.values(ROUTES);

/**
 * 第五章第二张：云海夜市入口（岁街）+ 无名巷。
 * 摊开的街区：主街南北贯通，东横街、西巷各围出一个可进去逛的院落，无名巷绕东侧仓库一圈。
 * 街道/广场是木栈，街坊中间是压实的土院；整个台地外就是云海暗谷。
 */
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
  const d = smoothstep(0, 3.2, o);
  const rough = (valueNoise2(x * 0.14, z * 0.14, 7) - 0.5) * 2.4 * Math.min(1, o / 4.5);
  return BASE - d * 8.4 - Math.max(0, o - 3.2) * 0.1 + rough * 0.7;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 7], [-HALF, 3], [-62, 1.9], [-14, 1.5], [14, 1.5], [62, 1.9], [HALF, 3], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 7], [-HALF, 3], [-114, 1.9], [-44, 1.5], [16, 1.5], [66, 1.5], [120, 1.7], [HALF, 3], [EDGE]]);
