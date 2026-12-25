import { normalFrom } from '../normal';
import { gridAxis } from '../kit/terrain';
import { BORDER_OUT, EDGE, HALF, MAP_SIZE, rawHeight, walkSdf } from './layout';

export { BORDER_OUT, HALF, MAP_SIZE };
export const SPAWN_DIST = 7.5;
export const SPAWN_PITCH = 0.28;

/** 起点出生点（land.fromBloodsea 同点，距回退石碑 6m）。 */
export const SPAWN = [0, 76];
export const SPAWN_YAW = 0; // 脸朝北看向盘山长阶

export function edgeOver(x, z) {
  return walkSdf(x, z);
}

export function terrainHeight(x, z) {
  return rawHeight(x, z);
}

export function terrainNormal(x, z, eps = 0.6) {
  return normalFrom(terrainHeight, x, z, eps);
}

// 大折返盘山路覆盖面大，密格 1.2m 覆盖 x∈[-56,56], z∈[-88,88]，外圈潮底大格
export const GRID_X = gridAxis([[-EDGE, 6], [-62, 3.5], [-56, 1.2], [56, 1.2], [62, 3.5], [EDGE, 6]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-92, 3.5], [-86, 1.2], [88, 1.2], [92, 3.5], [EDGE, 6]]);
