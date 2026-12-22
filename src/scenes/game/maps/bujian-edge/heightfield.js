import { closeGateOver, gateCorridorOver } from '../kit/stoneGate';
import { gridAxis, makeGlade } from '../kit/terrain';
import { LINKS } from '../links';
import { normalFrom } from '../normal';
import groundHeights from './ground-heights.json';

const SOUTH_GATE = LINKS['bujian-edge'].leave.find((g) => g.kind === 'gate');

/**
 * 不见村外。南门回村，北门上黄山步道。
 * 空地比原来铺开，边线是弯的，外面是山壁。三条小路绕过三处符印，符印坐标不动。
 */
export const MAP_SIZE = 104;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 22;
export const SPAWN = [0, 32];
export const SPAWN_YAW = 0;
/** 北口石碑。黄山步道的回头路是不见村，不从这里再开一条。 */
export const NORTH_GATE = { kind: 'stele', x: 0, z: -40, yaw: 0, label: '黄山步道' };

export const GLADE = makeGlade({
  radius: 36,
  stretch: 1.12,
  waves: [
    [2, 2.4, 0.4],
    [3, 1.6, 1.7],
    [5, 0.9, 0.2],
  ],
});

/** 主路和西边绕路。点是路心，撒点和地面都让开。 */
const ROADS = [
  [
    [0, 40],
    [1.2, 28],
    [-1, 18],
    [-6.5, 8],
    [-3, 3],
    [4, 2],
    [7.2, 1],
    [3, -5],
    [0.4, -10],
    [-1.2, -22],
    [0, -40],
  ],
  [
    [-6.5, 8],
    [-14, 5],
    [-16, -4],
    [-8, -9],
    [0.4, -10],
  ],
];

function segmentDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

/** 离最近一条路心多远。 */
export function pathDist(x, z) {
  let best = Infinity;
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, az] = road[i];
      const [bx, bz] = road[i + 1];
      const d = segmentDist(x, z, ax, az, bx, bz);
      if (d < best) best = d;
    }
  }
  return best;
}

/** 走出空地多远。北口仍是宽豁口；南口收到石门洞，门后绕不过去。 */
export function edgeOver(x, z) {
  let o = GLADE.over(x, z);
  if (z < -31 && Math.abs(x) < 14) o = Math.min(o, Math.abs(x) - 11);
  if (SOUTH_GATE) {
    const corridor = gateCorridorOver(x, z, SOUTH_GATE, 1, 9);
    if (corridor < o) o = corridor;
    o = closeGateOver(o, x, z, SOUTH_GATE, 1);
  }
  return o;
}

const { origin: HEIGHT_ORIGIN, step: HEIGHT_STEP, n: HEIGHT_N, h: HEIGHTS } = groundHeights;

/** Blender 雕出来的地面。表和看见的网格是同一份。 */
export function terrainHeight(x, z) {
  const fx = (x - HEIGHT_ORIGIN) / HEIGHT_STEP;
  const fz = (z - HEIGHT_ORIGIN) / HEIGHT_STEP;
  if (fx <= 0 || fz <= 0 || fx >= HEIGHT_N - 1 || fz >= HEIGHT_N - 1) return 18;
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const tx = fx - x0;
  const tz = fz - z0;
  const at = (zz, xx) => HEIGHTS[zz * HEIGHT_N + xx];
  const a = at(z0, x0);
  const b = at(z0, x0 + 1);
  const c = at(z0 + 1, x0);
  const d = at(z0 + 1, x0 + 1);
  return a * (1 - tx) * (1 - tz) + b * tx * (1 - tz) + c * (1 - tx) * tz + d * tx * tz;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID = gridAxis([
  [-EDGE, 5],
  [-46, 2.2],
  [-34, 1.05],
  [34, 2.2],
  [46, 5],
  [EDGE],
]);

export const SEALS = [
  { id: 'seal-gate', x: -6.5, z: 8, label: '村口符印' },
  { id: 'seal-road', x: 7.2, z: 1, label: '村道符印' },
  { id: 'seal-slope', x: 0.4, z: -10, label: '坡下符印' },
];
