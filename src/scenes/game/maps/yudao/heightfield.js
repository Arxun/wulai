import { normalFrom } from '../normal';

/** 一条往北升高的石阶。南头回半山居，北头过了残影才是松间石阶。 */
export const MAP_SIZE = 56;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 8;
export const SPAWN = [0, 14];
/** 面朝山道上方（-Z）。 */
export const SPAWN_YAW = 0;

export function terrainHeight(x, z) {
  const bank = Math.max(0, Math.abs(x) - 4.2);
  return -z * 0.035 + Math.min(1.8, bank * 0.05);
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}
