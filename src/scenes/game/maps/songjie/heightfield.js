import { normalFrom } from '../normal';

/**
 * 往上的一长段松林石阶。两边是能走进去的缓坡，不是夹沟。
 * 南头接门前山道，北头地势沉下去，进不见村。
 */
export const MAP_SIZE = 168;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 12;
export const STEP = 2.8;
export const RISE = 0.035;
const SOUTH = 66;
const NORTH = -66;

/** 从门前山道上来，站在南口内侧，面朝石阶上方。 */
export const SPAWN = [0, 58];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.28;
export const SPAWN_DIST = 7.2;

export function stepCenters() {
  const list = [];
  for (let z = SOUTH; z >= NORTH; z -= STEP) list.push(z);
  return list;
}

/** 石阶中心线：一条缓慢左右摆动的山路，不是笔直一条。 */
export function roadCenterX(z) {
  const env = Math.cos(Math.min(1, Math.abs(z) / 60) * Math.PI * 0.5);
  return (Math.sin((z + 76) * Math.PI / 76) * 3.4 + Math.sin((z + 76) * Math.PI / 38) * 0.8) * env;
}

export function terrainHeight(x, z) {
  const idx = Math.round((SOUTH - z) / STEP);
  const steps = Math.round((SOUTH - NORTH) / STEP);
  const clamped = Math.max(0, Math.min(idx, steps));
  let along = clamped * RISE;
  const hollow = Math.exp(-((z + 16) * (z + 16)) / 260);
  along *= 1 - 0.7 * hollow;
  if (z < -48) along -= (-48 - z) * 0.045;
  const dx = Math.abs(x - roadCenterX(z));
  const bank = Math.max(0, dx - 4.4);
  const side = Math.min(2.6, bank * 0.06) + Math.sin(x * 0.3 + z * 0.19) * Math.min(0.35, bank * 0.025);
  if (dx < 2.8) return along;
  return along + side;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}
