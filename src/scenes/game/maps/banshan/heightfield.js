import { normalFrom } from '../normal';

/** 堂屋不大，人出了墙就被空气墙挡住。 */
export const MAP_SIZE = 28;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 4;
export const SPAWN = [0.15, 2.55];
/** 面朝柜台（-Z）。镜头跟在身后，仍留在南墙里面。 */
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.22;
export const SPAWN_DIST = 3.2;
/** 从山道走回来，站在门内，面朝堂屋。 */
export const GATES = {
  door: { x: 0.1, z: 4.6, yaw: 0 },
};

export function terrainHeight() {
  return 0;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}
