import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { BASE, BORDER_OUT, BUILD_BOXES, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, walkSdf } from './layout';
import { obbPadSdf } from '../kit/ch7LayoutTools';

export { BASE, BORDER_OUT, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };

/** 来城在山腹里：街面平坦，街外山体向上收拢成岩壁，不是云海断崖。 */
export function edgeOver(x, z) {
  return walkSdf(x, z);
}

export function groundOver(x, z) {
  let o = edgeOver(x, z);
  for (const b of BUILD_BOXES) {
    const bo = obbPadSdf(x, z, b, 1.6);
    if (bo < o) o = bo;
  }
  return o;
}

export function terrainHeight(x, z) {
  const o = groundOver(x, z);
  if (o <= 0.8) return BASE;
  const d = smoothstep(0.8, 8.2, o);
  const n = (valueNoise2(x * 0.13, z * 0.13, 31) - 0.5) * 3.2 * Math.min(1, (o - 0.8) / 4);
  return BASE + d * 13 + Math.max(0, o - 8.2) * 0.12 + n;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 6], [-HALF, 3], [-46, 1.7], [46, 1.7], [HALF, 3], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-HALF, 3], [-66, 2.0], [66, 2.0], [HALF, 3], [EDGE]]);
