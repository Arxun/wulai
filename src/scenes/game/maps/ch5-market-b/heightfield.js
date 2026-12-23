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

/** 第五章第三张：云海夜市后段 · 灯街 / 纸街 / 食街 / 云海边栈台 / 出口。 */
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

function baseTerrain(x, z) {
  const o = edgeOver(x, z);
  if (o <= 0) return BASE;
  const d = smoothstep(0, 3.2, o);
  const rough = (valueNoise2(x * 0.14, z * 0.14, 9) - 0.5) * 2.4 * Math.min(1, o / 4.5);
  return BASE - d * 8.4 - Math.max(0, o - 3.2) * 0.1 + rough * 0.7;
}

/** 北端出口：木栈尽头接一段往上的山道（不下云里）。只在出口附近抬起来。 */
function exitRamp(x, z) {
  const along = -z - 108.5;
  if (along <= 0) return null;
  const width = 7 + along * 0.25;
  const k = 1 - smoothstep(width, width + 7, Math.abs(x));
  if (k <= 0) return null;
  const rough = (valueNoise2(x * 0.2, z * 0.2, 13) - 0.5) * 0.36 * Math.min(1, along);
  return { h: BASE + along * 0.56 + rough, k };
}

export function terrainHeight(x, z) {
  const b = baseTerrain(x, z);
  const ramp = exitRamp(x, z);
  if (!ramp) return b;
  return b * (1 - ramp.k) + ramp.h * ramp.k;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 7], [-HALF, 3], [-72, 2.0], [-12, 1.5], [16, 1.5], [58, 1.9], [HALF, 3], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-146, 3.0], [-126, 2.2], [-112, 1.7], [-42, 1.55], [58, 1.55], [113, 1.8], [HALF, 3], [EDGE]]);
