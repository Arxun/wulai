import { gridAxis, makeGlade, rimWall } from '../kit/terrain';
import { normalFrom } from '../normal';

/** 村界外的一片荒坡。南头回不见村，北头上黄山步道。外圈是弯的山壁，不是一条槽。 */
export const MAP_SIZE = 64;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 16;
export const SPAWN = [0, 16];
export const SPAWN_YAW = Math.PI;

export const GLADE = makeGlade({
  radius: 20,
  stretch: 1.25,
  waves: [
    [2, 1.8, 1.1],
    [3, 1.1, 2.4],
    [4, 0.6, 0.6],
  ],
});

/** 只有南门、北门贴墙的那几步开口。 */
export function edgeOver(x, z) {
  let o = GLADE.over(x, z);
  if (z > 20 && Math.abs(x) < 4.4) o = Math.min(o, Math.abs(x) - 4);
  if (z < -20 && Math.abs(x) < 4.4) o = Math.min(o, Math.abs(x) - 4);
  return o;
}

export function terrainHeight(x, z) {
  let h = Math.sin(x * 0.31 + 1.2) * 0.1 + Math.cos(z * 0.22) * 0.07;
  const over = edgeOver(x, z);
  if (over > 0) h += 0.75 * Math.min(1, over) + rimWall(over, x, z, 4);
  return h;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID = gridAxis([[-EDGE, 4], [-22, 1.6], [22, 4], [EDGE]]);

export const SEALS = [
  { id: 'seal-gate', x: -6.5, z: 8, label: '村口符印' },
  { id: 'seal-road', x: 7.2, z: 1, label: '村道符印' },
  { id: 'seal-slope', x: 0.4, z: -10, label: '坡下符印' },
];
