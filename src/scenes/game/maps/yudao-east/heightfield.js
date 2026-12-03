import { normalFrom } from '../normal';

/** 门前山道东边的一块土坎。西头的木牌回到主路。 */
export const MAP_SIZE = 28;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 6;
export const SPAWN = [-5.6, 0];
export const SPAWN_YAW = -Math.PI / 2;

export function terrainHeight(x, z) {
  const rim = Math.max(0, Math.hypot(x, z) - 8);
  return Math.min(0.7, rim * 0.05);
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}
