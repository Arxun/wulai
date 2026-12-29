import { normalFrom } from '../normal';
import { gridAxis } from '../kit/terrain';
import { BORDER_OUT, EDGE, HALF, MAP_SIZE, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, walkSdf, rawWalkHeight } from './layout';

export { BORDER_OUT, HALF, MAP_SIZE, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };

export function edgeOver(x, z) { return walkSdf(x, z); }

export function terrainHeight(x, z) {
  const over = walkSdf(x, z);
  const base = rawWalkHeight(x, z);
  if (over <= 0.6) return base;
  const t = Math.max(0, Math.min(1, (over - 0.6) / 3.6));
  const s = t * t * (3 - 2 * t);
  return base + (-3.2 - base) * s;
}

export function terrainNormal(x, z, eps = 0.5) { return normalFrom(terrainHeight, x, z, eps); }

export const GRID_X = gridAxis([[-EDGE, 4], [-28, 1.5], [28, 1.5], [EDGE, 4]]);
export const GRID_Z = gridAxis([[-EDGE, 4], [-24, 1.5], [26, 1.5], [EDGE, 4]]);
