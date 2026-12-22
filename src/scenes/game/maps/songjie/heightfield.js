import { normalFrom } from '../normal';
import { closeGateOver } from '../kit/stoneGate';
import { gridAxis, makeChannel, makeDeck, overEdge, rimWall, smoothPath, smoothstep } from '../kit/terrain';
import { LINKS } from '../links';

/**
 * 往上的一长段松林石阶。主路左右折，另有几条岔路：茶亭、树洞、冷泉、古松，
 * 深雾里还有一条走不出去的假路。两边是能走进去的缓坡，不是夹沟。
 * 南头接门前山道，北头地势沉下去，进不见村。
 * 冷泉在石阶东侧，泉水贴着石阶往北流，到山坳折向东，跌进东边的溪谷。
 * 四周抬成松林山壁；北头石门外留一片洼地，雾里是不见村的屋影。
 * 北口石门卡在出口上，两侧山壁收到柱边，门后走不过去。
 */

const NORTH_GATE = LINKS.songjie.leave.find((g) => g.kind === 'gate');
const GATE_WALL_LEAD = 2.6;
export const MAP_SIZE = 168;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 24;
export const STEP = 2.8;
export const RISE = 0.035;
const SOUTH = 66;
const NORTH = -66;

/** 从门前山道上来，站在南口内侧，面朝石阶上方。 */
export const SPAWN = [0, 58];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.28;
export const SPAWN_DIST = 7.2;

/**
 * 主路拐点，南→北。出生点、旧客、南北口仍贴着原来的位置，中间左右折。
 * 半宽跟着点走，给 smoothPath 用。
 */
const MAIN_CTRL = [
  [0, 78, 2.6],
  [0, 70, 2.6],
  [0.2, 62, 2.6],
  [-0.6, 56, 2.6],
  [-5.6, 51, 2.6],
  [-10.2, 46.2, 2.6],
  [-4.4, 42, 2.6],
  [1.8, 37.2, 2.6],
  [2.6, 32.2, 2.6],
  [1.0, 27.2, 2.6],
  [-2.6, 22.2, 2.6],
  [-2.4, 17.0, 2.6],
  [-1.2, 12.2, 2.6],
  [0.6, 7.2, 2.6],
  [-1.0, 2.2, 2.6],
  [-3.6, -2.6, 2.6],
  [-6.8, -8.0, 2.6],
  [-2.8, -12.8, 2.6],
  [0.2, -16.0, 2.6],
  [4.2, -22.0, 2.6],
  [7.0, -28.0, 2.6],
  [5.2, -34.0, 2.6],
  [3.4, -40.0, 2.6],
  [-1.8, -46.0, 2.6],
  [-7.2, -51.2, 2.6],
  [-3.0, -57.0, 2.6],
  [0, -64, 2.6],
  [0, -72, 2.6],
  [0, -78, 2.6],
];

/** 岔路：茶亭、树洞、冷泉石桥、西侧古松、深雾假路。不截断主路。 */
const FORK_CTRL = [
  [
    [2.6, 32.2, 1.8],
    [5.4, 31.2, 1.8],
    [7.3, 29.5, 1.8],
  ],
  [
    [-2.4, 17.0, 1.7],
    [-4.6, 16.4, 1.7],
    [-6.1, 16.0, 1.7],
  ],
  [
    [-1.0, 2.2, 1.7],
    [2.2, 2.0, 1.7],
    [4.4, 1.4, 1.7],
    [4.6, 1.6, 1.7],
    [4.0, -3.6, 1.7],
    [6.1, -4.0, 1.7],
  ],
  [
    [5.2, -34.0, 1.6],
    [0.4, -34.4, 1.6],
    [-4.6, -34.2, 1.6],
    [-6.4, -34.0, 1.6],
  ],
  [
    [0.6, 7.2, 1.6],
    [-3.2, 5.0, 1.6],
    [-8.6, 3.2, 1.6],
    [-13.6, 0.6, 1.6],
    [-16.4, -2.4, 1.6],
  ],
];

export const MAIN = smoothPath(MAIN_CTRL, 1.5);
export const FORKS = FORK_CTRL.map((pts) => smoothPath(pts, 1.4));
const ROADS = [MAIN, ...FORKS];

function segmentDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

function distTo(path, x, z) {
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const d = segmentDist(x, z, path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

/** 离主路路心多远。深雾只认主路。 */
export function mainPathDist(x, z) {
  return distTo(MAIN, x, z);
}

/** 离岔路路心多远。 */
export function forkPathDist(x, z) {
  let best = Infinity;
  for (let i = 0; i < FORKS.length; i++) {
    const d = distTo(FORKS[i], x, z);
    if (d < best) best = d;
  }
  return best;
}

/** 离最近一条路心多远：主路和岔路。 */
export function pathDist(x, z) {
  return Math.min(mainPathDist(x, z), forkPathDist(x, z));
}

function xOn(path, z) {
  if (z >= path[0][1]) return path[0][0];
  const last = path[path.length - 1];
  if (z <= last[1]) return last[0];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if ((a[1] - z) * (b[1] - z) <= 0 && a[1] !== b[1]) {
      const t = (z - a[1]) / (b[1] - a[1]);
      return a[0] + (b[0] - a[0]) * t;
    }
  }
  return last[0];
}

export function stepCenters() {
  const list = [];
  for (let z = SOUTH; z >= NORTH; z -= STEP) list.push(z);
  return list;
}

/** 石阶中心线：主路在这个 z 上的 x。岔路不走这个函数。 */
export function roadCenterX(z) {
  return xOn(MAIN, z);
}

/** 主路两侧偏开。side 为 +1 时，路直着往北就是东边。 */
export function roadOffset(z, side, dist) {
  const x = roadCenterX(z);
  const tx = roadCenterX(z - 0.8) - roadCenterX(z + 0.8);
  const tz = -1.6;
  const len = Math.hypot(tx, tz) || 1;
  return [x + side * dist * (-tz / len), z + side * dist * (tx / len)];
}

function posesAlong(path, spacing, width, skipMain) {
  const out = [];
  let walked = 0;
  let next = spacing * 0.45;
  for (let i = 0; i < path.length - 1; i++) {
    const ax = path[i][0];
    const az = path[i][1];
    const bx = path[i + 1][0];
    const bz = path[i + 1][1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-5) continue;
    while (next <= walked + len) {
      const t = (next - walked) / len;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      if (!skipMain || distTo(MAIN, x, z) > 1.9) {
        out.push({ x, z, yaw: Math.atan2(bx - ax, bz - az), width });
      }
      next += spacing;
    }
    walked += len;
  }
  return out;
}

/** 主路和岔路上的石阶位置。岔路窄一截，接头处不叠两块。 */
export function stepPoses() {
  const poses = posesAlong(MAIN, STEP, 5.2, false);
  for (let i = 0; i < FORKS.length; i++) poses.push(...posesAlong(FORKS[i], 2.45, 3.35, true));
  return poses;
}

/** 冷泉溪，上游在前。[x, z, 床底半宽]。头一个点是泉眼的小池。 */
export const CREEK = smoothPath(
  [
    [6.2, 2, 1.25],
    [6.4, -1, 0.7],
    [6.1, -4, 0.75],
    [6.4, -7.5, 0.75],
    [6.9, -11, 0.8],
    [7.6, -15, 0.8],
    [8.8, -19, 0.85],
    [11.2, -22.2, 0.9],
    [14.5, -24.2, 0.9],
    [18.5, -25.3, 1.0],
    [22.5, -25.9, 1.1],
    [26.5, -26.4, 1.4],
    [31, -27, 2.6],
    [35, -27.3, 1.4],
  ],
  2.2,
);
export const CREEK_BED = makeChannel(CREEK, { bank: 1.1, depth: 0.8, base: upland });

/** 石阶东侧跨溪的青石桥，桥长沿东西。 */
export const BRIDGE = makeDeck({ x: 6.1, z: -4, yaw: 0, length: 4.8, width: 2.0 });

/** 没挖溪之前的山坡：石阶、两侧缓坡、东边的溪谷、外圈山壁。 */
function upland(x, z) {
  const idx = Math.round((SOUTH - z) / STEP);
  const steps = Math.round((SOUTH - NORTH) / STEP);
  const clamped = Math.max(0, Math.min(idx, steps));
  let along = clamped * RISE;
  const hollow = Math.exp(-((z + 16) * (z + 16)) / 260);
  along *= 1 - 0.7 * hollow;
  if (z < -48) along -= (-48 - z) * 0.045;
  const dx = pathDist(x, z);
  let h = along;
  if (dx >= 2.8) {
    const bank = Math.max(0, dx - 4.4);
    h += Math.min(2.6, bank * 0.06) + Math.sin(x * 0.3 + z * 0.19) * Math.min(0.35, bank * 0.025);
  }

  // 东边的溪谷：从山坳东侧往外沉下去，泉水顺着它跌落。谷底在水洼外侧略抬一道坎，水到这里积住
  if (x > 10 && z < -4 && z > -50) {
    const across = (z + 26) / 8;
    h -= (5 * smoothstep(11, 22, x) + 0.06 * Math.max(0, x - 26) - 0.7 * smoothstep(33, 39, x)) * Math.exp(-across * across);
  }

  const over = overEdge(x, z, HALF - 2);
  if (over > 0) {
    const ax = Math.abs(x);
    if (z < 0 && -z > ax) {
      // 北头：石门外是一片洼地，山壁退到屋影后面
      const open = 1 - smoothstep(22, 40, ax);
      h += rimWall(over, x, z, 5) * (1 - open) + rimWall(Math.max(0, -z - 98) * 1.3, x, z, 5) * open;
    } else {
      // 南头顺着石阶留一道豁口，路在雾里缓缓抬上去
      const road = z > ax ? 1 - smoothstep(4, 12, Math.abs(x - roadCenterX(z))) : 0;
      h += rimWall(over, x, z, 5) * (1 - 0.82 * road);
    }
  }
  // 北口石门两侧抬成山壁，门洞留空。洼地仍能从门洞里看见。
  if (NORTH_GATE && z < NORTH_GATE.z + GATE_WALL_LEAD) {
    const side = Math.abs(x - NORTH_GATE.x) - 2.75;
    if (side > 0) h += 0.95 * smoothstep(0, 1.15, side) + rimWall(side, x, z, 7);
  }
  return h;
}

/** 走出能走的地方多远。北口只留石门洞，两侧和门后都算出界。 */
export function edgeOver(x, z) {
  let o = -4;
  const rim = overEdge(x, z, HALF - 5);
  if (rim > 0) o = rim;
  if (!NORTH_GATE) return o;
  return closeGateOver(o, x, z, NORTH_GATE, -1);
}

/** 看得见的地面：含溪床，不含桥面。水面和地面网格用它。 */
export function groundHeight(x, z) {
  return CREEK_BED.carve(x, z, upland(x, z));
}

let deckEnds = null;

/** 桥面两头的高度 [西头, 东头]，贴着两岸的地面。 */
export function bridgeEnds() {
  if (!deckEnds) deckEnds = BRIDGE.ends.map(([x, z]) => groundHeight(x, z) + 0.05);
  return deckEnds;
}

/** 脚下的高度：桥上踩桥面，别处踩地面。 */
export function terrainHeight(x, z) {
  const g = groundHeight(x, z);
  if (!BRIDGE.on(x, z)) return g;
  const ends = bridgeEnds();
  return Math.max(g, ends[0] + (ends[1] - ends[0]) * BRIDGE.along(x, z));
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

/** 地面网格的两条轴：石阶、岔路和冷泉溪一带加密，远处的坡和雾里的山壁放疏。 */
const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 6], [-HALF, 3], [-32, 2], [-20, 1.15], [22, 1.4], [42, 3.5], [HALF, 6], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-HALF, 2.25], [-36, 1], [10, 2.3], [HALF, 6], [EDGE]]);
