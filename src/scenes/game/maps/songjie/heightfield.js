import { normalFrom } from '../normal';
import { gridAxis, makeChannel, makeDeck, overEdge, rimWall, smoothPath, smoothstep } from '../kit/terrain';

/**
 * 往上的一长段松林石阶。两边是能走进去的缓坡，不是夹沟。
 * 南头接门前山道，北头地势沉下去，进不见村。
 * 冷泉在石阶东侧，泉水贴着石阶往北流，到山坳折向东，跌进东边的溪谷。
 * 四周抬成松林山壁；北头石门外留一片洼地，雾里是不见村的屋影。
 */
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
  const dx = Math.abs(x - roadCenterX(z));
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
      const road = z > ax ? 1 - smoothstep(4, 12, dx) : 0;
      h += rimWall(over, x, z, 5) * (1 - 0.82 * road);
    }
  }
  return h;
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

/** 地面网格的两条轴：石阶和冷泉溪一带一米一格，远处的坡和雾里的山壁放疏。 */
const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 6], [-HALF, 3], [-30, 2], [-10, 1], [24, 1.5], [42, 3.5], [HALF, 6], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-HALF, 2.25], [-32, 1], [8, 2.3], [HALF, 6], [EDGE]]);
