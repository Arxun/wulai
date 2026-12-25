import { normalFrom } from '../normal';
import { gridAxis } from '../kit/terrain';
import { BORDER_OUT, EDGE, HALF, MAP_SIZE, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, rawHeight, walkSdf } from './layout';

export { BORDER_OUT, HALF, MAP_SIZE, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };

export function edgeOver(x, z) {
  return walkSdf(x, z);
}

export function terrainHeight(x, z) {
  return rawHeight(x, z);
}

export function terrainNormal(x, z, eps = 0.5) {
  return normalFrom(terrainHeight, x, z, eps);
}

export const GRID_X = gridAxis([[-EDGE, 5], [-HALF, 2.2], [-22, 0.85], [22, 0.85], [HALF, 2.2], [EDGE, 5]]);
export const GRID_Z = gridAxis([[-EDGE, 5], [-HALF, 2.2], [-32, 0.85], [34, 0.85], [HALF, 2.2], [EDGE, 5]]);
