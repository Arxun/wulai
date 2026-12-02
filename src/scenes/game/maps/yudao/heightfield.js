import { normalFrom } from '../normal';

/** 一条往北升高的石阶。南头回半山居，北头过了残影才是松间石阶。 */
export const MAP_SIZE = 56;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 8;
export const SPAWN = [0, 14];
/** 面朝山道上方（-Z）。 */
export const SPAWN_YAW = 0;
/** 从松间石阶下来，站在北口内侧，面朝山下。 */
export const GATES = {
  north: { x: 0, z: -16.2, yaw: Math.PI },
};

export function terrainHeight(x, z) {
  const bank = Math.max(0, Math.abs(x) - 3.4);
  return -z * 0.055 + bank * bank * 0.28;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}
