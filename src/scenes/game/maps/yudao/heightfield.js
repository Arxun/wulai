import { normalFrom } from '../normal';
import { gridAxis, makeChannel, makeDeck, overEdge, rimWall, smoothPath, smoothstep } from '../kit/terrain';

/**
 * 一条往北升高的山道。南头回半山居，北头过了残影才是松间石阶。
 * 路东一条山溪从北头岩缝渗出来，顺着山道往南流，过了第一道山弯跌进东南角的溪谷。
 * 东、西两条岔路在 z≈2 分出去，东边那条过青石桥。四周抬成山壁，路口留豁口。
 */
export const MAP_SIZE = 96;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 24;
export const SPAWN = [0, 14];
/** 面朝山道上方（-Z）。 */
export const SPAWN_YAW = 0;

/** 山道的中心线：中间微微摆动，两头贴近原本木牌/石碑的位置。 */
export function roadCenterX(z) {
  const env = Math.cos(Math.min(1, Math.abs(z) / 27) * Math.PI * 0.5);
  return (Math.sin(z * 0.21 + 0.4) * 3.1 + Math.sin(z * 0.45 + 1.7) * 0.6) * env;
}

/** 东西两条岔路的中心线。两头的木牌都立在 z = 2。 */
export function trailZ(x) {
  const env = Math.cos(Math.min(1, Math.abs(x) / 36) * Math.PI * 0.5);
  return 2 - Math.sin(x * 0.17) * 1.2 * env;
}

/** 山溪，上游在前。[x, z, 床底半宽]。场景里的水面和这里挖的溪床用同一份点。 */
export const CREEK = smoothPath(
  [
    [11.6, -37.6, 0.5],
    [13.2, -30, 0.8],
    [12.2, -20, 0.9],
    [14.4, -10, 1.0],
    [13.5, -3.5, 1.0],
    [13.6, 1.3, 1.0],
    [14.5, 9, 1.1],
    [13.4, 16.5, 1.1],
    [15, 22, 1.2],
    [18.5, 26.5, 1.2],
    [22.5, 30, 1.3],
    [27, 33.5, 1.5],
    [31.5, 37.5, 2.4],
    [36, 42, 1.5],
  ],
  2.5,
);
export const CREEK_BED = makeChannel(CREEK, { bank: 1.3, depth: 0.9, base: upland });

/** 东岔路跨溪的青石桥，桥长沿东西。 */
export const BRIDGE = makeDeck({ x: 13.6, z: trailZ(13.6), yaw: 0, length: 5.6, width: 2.2 });

/** 没挖溪之前的山坡：山道、两侧土坎、东南角的溪谷、外圈山壁。 */
function upland(x, z) {
  const dx = Math.abs(x - roadCenterX(z));
  const base = -z * 0.035 + Math.sin(z * 0.16 + 0.7) * 0.18 + Math.cos(x * 0.21 - 0.4) * 0.08;
  const bank = Math.max(0, dx - 3.4);
  const side = Math.min(2.2, bank * 0.07) + Math.sin(x * 0.33 + z * 0.17) * Math.min(0.32, bank * 0.02);
  let h = base + side;

  // 东南角沉成溪谷，山溪在这里跌下去
  if (x > 10 && z > 12) h -= 4.5 * smoothstep(50, 60, x + z) * smoothstep(10, 20, x) * smoothstep(12, 22, z);

  const over = overEdge(x, z, HALF - 2);
  if (over > 0) {
    // 路口留豁口：南北顺着山道，东西顺着岔路，东南角是溪谷往外的口子
    const ax = Math.abs(x);
    const az = Math.abs(z);
    const road = az > ax ? 1 - smoothstep(4, 11, dx) : 0;
    const trail = ax >= az ? 1 - smoothstep(3, 9, Math.abs(z - 2)) : 0;
    const gorge = x > 0 && z > 0 ? 1 - smoothstep(5, 13, Math.abs(x - z)) : 0;
    h += rimWall(over, x, z, 3) * (1 - 0.82 * Math.max(road, trail)) * (1 - 0.7 * gorge);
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

/** 地面网格的两条轴：山道和溪边一米一格，雾里的山壁六米一格。 */
export const GRID_X = gridAxis([[-(HALF + BORDER_OUT), 6], [-HALF, 2], [-14, 1], [24, 1.5], [HALF, 6], [HALF + BORDER_OUT]]);
export const GRID_Z = gridAxis([[-(HALF + BORDER_OUT), 6], [-HALF, 1.2], [HALF, 6], [HALF + BORDER_OUT]]);
