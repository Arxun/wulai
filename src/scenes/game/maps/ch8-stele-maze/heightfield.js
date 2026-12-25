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

// 迷宫走廊格 5.6m，用 ~0.8m 密格保证碑墙根部贴地；外圈潮底用大格
export const GRID_X = gridAxis([[-EDGE, 6], [-64, 4], [-62, 0.85], [62, 0.85], [64, 4], [EDGE, 6]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-64, 4], [-62, 0.85], [64, 0.85], [66, 4], [EDGE, 6]]);
