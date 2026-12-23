import { normalFrom } from '../normal';
import { gridAxis, overEdge, rimWall, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import {
  BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, PADS, PLAZAS, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW,
} from './layout';

export { BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };
export const ROUTE_LIST = Object.values(ROUTES);

/**
 * 第五章第一张：夜路 · 云海边缘。
 * 山腰一块临云的台地，几条路在村口、村心、入口广场汇合：
 * 南路、东西两圈、北路、溪边窄路、横巷、观云台支路，围出几块能进去的院子和坡地。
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
  const rough = (valueNoise2(x * 0.14, z * 0.14, 7) - 0.5) * 2.4 * Math.min(1, Math.max(0, o) / 4.5);
  if (o <= 0) {
    const r = overEdge(x, z, HALF - 4, 14);
    return BASE + (r > 0 ? rimWall(r, x, z, 13) * 0.04 : 0);
  }
  const drop = smoothstep(0, 3.2, o);
  const down = BASE - drop * 8.4 - Math.max(0, o - 3.2) * 0.1 + rough * 0.7;
  // 东边靠山、南边是来路：台地外沿往上起坡；西、北两面落进云海
  const eastK = smoothstep(34, 72, x) * 0.9;
  const southK = smoothstep(80, 112, z) * 0.92;
  const riseK = Math.max(eastK, southK);
  let h = down;
  if (riseK > 0) {
    const up = BASE + smoothstep(0, 4.6, o) * 9.5 * riseK + rough * 0.5;
    h = down * (1 - riseK) + up * riseK;
  }
  const rim = overEdge(x, z, HALF - 4, 14);
  if (rim > 0) h += rimWall(rim, x, z, 13) * 0.52;
  return h;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 7], [-HALF, 3], [-72, 2.0], [-30, 1.6], [36, 1.6], [62, 1.9], [HALF, 3], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-HALF, 2.8], [-90, 1.8], [-20, 1.5], [44, 1.5], [90, 1.6], [HALF, 2.8], [EDGE]]);
