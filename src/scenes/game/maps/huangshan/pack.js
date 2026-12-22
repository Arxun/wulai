import { HALF, SPAWN, SPAWN_SAFE, nearestPath, slopeAt, terrainHeight } from './heightfield';

/**
 * 黄山步道现在是第四程的山脊步道，路上不刷自由区的怪。
 * 刷怪点函数留着，描述符字段还要齐。
 */

/** 刷怪点：躲开出生台、离山路远一点、坡不能太陡 */
export function pickSpot(rnd, spec = {}, minPlayer = SPAWN_SAFE) {
  const height = spec.height || [-99, 99];
  const maxSlope = spec.maxSlope ?? 0.5;
  const minPath = spec.minPath ?? 4;
  const near = spec.near;
  const limit = HALF - 10;
  for (let i = 0; i < 200; i++) {
    let x;
    let z;
    if (near && rnd() < 0.8) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * near[2];
      x = near[0] + Math.cos(a) * r;
      z = near[1] + Math.sin(a) * r;
    } else {
      x = (rnd() * 2 - 1) * limit;
      z = (rnd() * 2 - 1) * limit;
    }
    if (Math.abs(x) > limit || Math.abs(z) > limit) continue;
    if (Math.hypot(x - SPAWN[0], z - SPAWN[1]) < minPlayer) continue;
    const y = terrainHeight(x, z);
    if (y < height[0] || y > height[1]) continue;
    if (nearestPath(x, z).dist < minPath) continue;
    if (slopeAt(x, z) > maxSlope) continue;
    return { x, z, y };
  }
  return { x: 18, z: -22, y: terrainHeight(18, -22) };
}

const EMPTY = [];

export function buildMonsters() {
  return EMPTY;
}
