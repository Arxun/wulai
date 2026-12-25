import { normalFrom } from '../normal';
import { gridAxis } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { smoothstep } from '../kit/terrain';
import { BORDER_OUT, EDGE, HALF, MAP_SIZE, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, WANNING_START, rawWalkHeight, walkSdf } from './layout';

export { BORDER_OUT, HALF, MAP_SIZE, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };

/** 可走 SDF（负在内）。 */
export function edgeOver(x, z) {
  return walkSdf(x, z);
}

export function terrainHeight(x, z) {
  const over = walkSdf(x, z);
  const base = rawWalkHeight(x, z);
  // 湿石微起伏：只加在可行走台面上，幅度极小（±2.5cm），不绊脚不爬坡
  const n = (valueNoise2(x * 0.55, z * 0.55, 308) - 0.5) * 0.05;
  // 晚宁浅滩局部微凹：水面 y≈0.03，她脚边水深约 6cm，刚好没过脚踝下
  const dWan = Math.hypot(x - WANNING_START.x, z - WANNING_START.z);
  const dip = -0.078 * (1 - smoothstep(0.5, 2.4, dWan)) * (1 - smoothstep(2.0, 3.6, Math.abs(over)));
  // 湿石边缘向潮海缓坡入水：水线落在 edgeOver≈0.35 附近，碰撞挡在 edgeOver≈-0.32 内侧，看得见水线不悬空
  const s = smoothstep(-0.9, 1.5, over);
  const deepBed = -1.9 + (valueNoise2(x * 0.15, z * 0.15, 77) - 0.5) * 0.35;
  const walkH = base + n * (1 - smoothstep(-1.2, 0.0, over)) + dip;
  return walkH * (1 - s) + deepBed * s;
}

export function terrainNormal(x, z, eps = 0.5) {
  return normalFrom(terrainHeight, x, z, eps);
}

// 不等距地面网格：可行走湿石区（含东北角旧门阶石阶与顶层残门台）密格 1.1m，外圈潮底用大格 3~6m 省顶点（总顶点 < 15000）
export const GRID_X = gridAxis([
  [-EDGE, 6],
  [-54, 3.0],
  [-48, 1.1],
  [54, 1.1],
  [58, 3.0],
  [EDGE, 6],
]);

export const GRID_Z = gridAxis([
  [-EDGE, 6],
  [-54, 3.0],
  [-50, 1.1],
  [44, 1.1],
  [48, 3.0],
  [EDGE, 6],
]);
