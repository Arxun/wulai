import { cap, circle, makeShapeField, segmentProject } from '../ch8Common';
import { getMazeData } from './mazeGen';

export const MAP_ID = 'ch8-stele-maze';
export const HALF = 80;
export const MAP_SIZE = 160;
export const BORDER_OUT = 22;
export const EDGE = HALF + BORDER_OUT;
export const WATER_Y = 0.03;

export const SPAWN = [0, 59];
export const SPAWN_YAW = 0; // 脸朝北看向残碑巷深处
export const SPAWN_PITCH = 0.24;
export const SPAWN_DIST = 7.0;

const maze = getMazeData();

/** 入口南正门位置（在迷宫最外边界 z=54.8 处，由 hW[10][21]=false 打开大门洞）。 */
export const SOUTH_GATE = { x: 0, z: maze.southGateZ };

/** 开放域 SDF（负在可去的石道/广场范围内；用于限制外圈潮水，不含墙内部，墙内部由墙盒净空负责）。 */
const DOMAIN_BOXES = [
  // 迷宫围墙外扩一点点包住南门洞台阶
  { cx: 0, cz: -4, hx: (maze.N * 5.6) / 2 + 0.2, hz: (maze.N * 5.6) / 2 + 0.2 },
  // 南门洞外的入口连接石道矩形（宽 4.6m，与门洞衔接）
  { cx: 0, cz: (SOUTH_GATE.z + 64) * 0.5, hx: 2.4, hz: (64 - SOUTH_GATE.z) * 0.5 + 0.5 },
];

function sdRect(x, z, r) {
  const qx = Math.abs(x - r.cx) - r.hx;
  const qz = Math.abs(z - r.cz) - r.hz;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}

function domainSdf(x, z) {
  let m = 1e9;
  for (const r of DOMAIN_BOXES) {
    const d = sdRect(x, z, r);
    if (d < m) m = d;
  }
  return m;
}

// 空间哈希分桶（8m 格）加速墙净空查询
const BUCKET = 8;
const buckets = new Map();
const keyOf = (bx, bz) => `${bx},${bz}`;
maze.wallBoxes.forEach((b) => {
  const x0 = Math.floor((b.x - b.hw - 6) / BUCKET);
  const x1 = Math.floor((b.x + b.hw + 6) / BUCKET);
  const z0 = Math.floor((b.z - b.hd - 6) / BUCKET);
  const z1 = Math.floor((b.z + b.hd + 6) / BUCKET);
  for (let bx = x0; bx <= x1; bx++) {
    for (let bz = z0; bz <= z1; bz++) {
      const k = keyOf(bx, bz);
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(b);
    }
  }
});

/** 离最近墙表面的有向距离（墙外正数，墙内负数）。 */
function wallClearance(x, z) {
  const cx = Math.floor(x / BUCKET);
  const cz = Math.floor(z / BUCKET);
  let minD = 12;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const list = buckets.get(keyOf(cx + dx, cz + dz));
      if (!list) continue;
      for (const b of list) {
        // 轴对齐盒有向距离（正外负内）
        const qx = Math.abs(x - b.x) - b.hw;
        const qz = Math.abs(z - b.z) - b.hd;
        const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
        if (d < minD) minD = d;
      }
    }
  }
  return minD;
}

/**
 * 统一可走 SDF（负值在可走的走廊/广场/石道上）：
 * - 墙内或开放域外为正；
 * - 走廊正中间值为负（如 -2.3m），打通的格间没有任何断层或暗坎；
 * - 越靠近墙面值越趋近 0，配合 pushInside(edgeOver, ..., -0.25) 与墙 OBB 严丝合缝。
 */
export function walkSdf(x, z) {
  const wallTerm = -wallClearance(x, z); // 墙外负、越远离墙越负
  return Math.max(wallTerm, domainSdf(x, z));
}

import { valueNoise2 } from '../../../../lib/math/noise';

export function rawHeight(x, z) {
  const over = walkSdf(x, z);
  // 区内全平（0.36m 微起伏 ±1.5cm），只在真正的外潮水/墙缝边缘平滑下潜到水下，绝不因走廊连通处塌沟
  const s = smoothstepLocal(0.3, 2.2, over);
  const n = (valueNoise2(x * 0.5, z * 0.5, 830) - 0.5) * 0.03;
  return (0.36 + n) * (1 - s) + (-1.6) * s;
}

function smoothstepLocal(e0, e1, v) {
  const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** 碑墙 OBB 只读别名导出（供相机防穿墙与碰撞同源读取，不改原对象） */
export const mazeWallBoxes = maze.wallBoxes;

export const OBSTACLES = {
  boxes: [
    ...maze.wallBoxes,
    { x: maze.monolithPos.x, z: maze.monolithPos.z, hw: 1.15, hd: 0.6, yaw: 0 },
    ...maze.chests.map((c) => ({ x: c.x, z: c.z, r: 0.32 })),
    ...maze.rubbings.map((r) => ({ x: r.x, z: r.z, r: 0.28 })),
    // 南正门两侧门柱（位于门洞外两侧，门洞净宽 ≥6m，不挡门洞通道）
    { x: -3.6, z: SOUTH_GATE.z, hw: 0.5, hd: 0.5, yaw: 0 },
    { x: 3.6, z: SOUTH_GATE.z, hw: 0.5, hd: 0.5, yaw: 0 },
  ],
};

/** 宝箱与拓印古碑坐标导出。 */
export const CHESTS = maze.chests;
export const RUBBINGS = maze.rubbings;
export const MONOLITH = maze.monolithPos;
export const EXIT_GATE = { x: 0, z: 64.0 };

export const POINTS = {
  entry: { x: 0, z: 59, label: '沉碑石巷入口' },
  monolith: { x: MONOLITH.x, z: MONOLITH.z + 1.8, label: '无字镇魂碑' },
};
