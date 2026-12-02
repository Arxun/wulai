import { normalFrom } from '../normal';

/** 雾散开的一块村子。南口接回松间石阶，北口上黄山步道。 */
export const MAP_SIZE = 52;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 8;
export const SPAWN = [0, 12];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.28;
export const SPAWN_DIST = 5.6;

export function terrainHeight(x, z) {
  const bank = Math.max(0, Math.abs(x) - 9);
  const end = Math.max(0, Math.abs(z) - 14);
  return bank * bank * 0.08 + end * end * 0.06;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}
