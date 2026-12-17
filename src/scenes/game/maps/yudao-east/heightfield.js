import { normalFrom } from '../normal';

/** 门前山道东边的一块土坎。西头的木牌回到主路。 */
export const MAP_SIZE = 28;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 6;
export const SPAWN = [-5.6, 0];
export const SPAWN_YAW = -Math.PI / 2;

/** 岔路中心线：横向微微起伏，不压成一条直线。 */
export function trailZ(x) {
  return Math.sin(x * 0.36 + 0.2) * 0.9;
}

export function terrainHeight(x, z) {
  const rim = Math.max(0, Math.hypot(x, z) - 8);
  const dz = Math.abs(z - trailZ(x));
  const bank = Math.max(0, dz - 2.2);
  return Math.min(0.7, rim * 0.05)
    + Math.sin(x * 0.24 + z * 0.2) * 0.08
    + Math.min(1.1, bank * 0.09);
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}
