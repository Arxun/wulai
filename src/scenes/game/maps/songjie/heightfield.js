import { normalFrom } from '../normal';

/** 一段能走一阵的石阶。南头接门前山道，北头进不见村。 */
export const MAP_SIZE = 100;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 10;
export const STEP = 2.4;
export const RISE = 0.2;
/** 从门前山道上来，站在南口内侧，面朝石阶上方。 */
export const SPAWN = [0, 33];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.34;
export const SPAWN_DIST = 6.2;
/** 从不见村下来，站在北口内侧，面朝山下。 */
export const GATES = {
  north: { x: 0, z: -33, yaw: Math.PI },
};

export function stepCenters() {
  const list = [];
  for (let z = 36; z >= -36; z -= STEP) list.push(z);
  return list;
}

export function terrainHeight(x, z) {
  const idx = Math.round((36 - z) / STEP);
  const stair = idx * RISE;
  const bank = Math.max(0, Math.abs(x) - 6);
  if (Math.abs(x) < 2.7) return stair;
  return stair + bank * 0.16;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}
