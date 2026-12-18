import { gridAxis, makeChannel, makeDeck, makeGlade, rimWall, smoothPath, smoothstep } from '../kit/terrain';
import { normalFrom } from '../normal';

/**
 * 雾开之后的不见村。屋子和人在一块开阔地上，外圈才是弯的山壁。
 * 南口、北口只在墙根开一个短口，不是一条越走越窄的缝。
 * 西边一条溪沟把祠堂隔开，石桥才能过去。
 */
export const MAP_SIZE = 88;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 16;
export const SPAWN = [0, 12];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.28;
export const SPAWN_DIST = 5.6;

export const GLADE = makeGlade({
  radius: 32,
  stretch: 1.2,
  waves: [
    [2, 2.4, 0.4],
    [3, 1.6, 1.7],
    [5, 0.8, 0.2],
  ],
});

/** 走出村子多远。只有贴着南门、北门那几步才开口。 */
export function edgeOver(x, z) {
  let o = GLADE.over(x, z);
  if (z < -28 && Math.abs(x) < 4.8) o = Math.min(o, Math.abs(x) - 4.4);
  if (z > 28 && Math.abs(x) < 4.8) o = Math.min(o, Math.abs(x) - 4.4);
  return o;
}

/** 村西小溪，从北坡流到南边的裂隙里。上游在前。 */
export const CREEK = smoothPath(
  [
    [-16.4, -12, 0.7],
    [-15.2, -6, 0.85],
    [-15.6, -1, 0.95],
    [-14.6, 5, 1.05],
    [-15.4, 11, 1.15],
    [-16.6, 18, 1.3],
  ],
  2.2,
);

function bowl(x, z) {
  return Math.sin(x * 0.22 + 0.7) * 0.07 + Math.cos(z * 0.18 - 0.3) * 0.06;
}

export const CREEK_BED = makeChannel(CREEK, { bank: 1.15, depth: 0.75, base: bowl });

/** 晒场西边的石桥，桥长沿东西，跨过南北向的溪。 */
export const BRIDGE = makeDeck({ x: -15.2, z: -4, yaw: 0, length: 5.2, width: 1.8 });

function upland(x, z) {
  let h = bowl(x, z);
  const over = edgeOver(x, z);
  if (over > 0) h += 0.8 * smoothstep(0, 1.1, over) + rimWall(over, x, z, 9);
  return h;
}

/** 看得见的地面：含溪床，不含桥面。 */
export function groundHeight(x, z) {
  return CREEK_BED.carve(x, z, upland(x, z));
}

let deckEnds = null;

export function bridgeEnds() {
  if (!deckEnds) deckEnds = BRIDGE.ends.map(([x, z]) => groundHeight(x, z) + 0.05);
  return deckEnds;
}

export function terrainHeight(x, z) {
  const g = groundHeight(x, z);
  if (!BRIDGE.on(x, z)) return g;
  const ends = bridgeEnds();
  return Math.max(g, ends[0] + (ends[1] - ends[0]) * BRIDGE.along(x, z));
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 4], [-30, 2], [-18, 1], [14, 1], [30, 2], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 4], [-30, 2], [-18, 1], [18, 1], [30, 2], [EDGE]]);
