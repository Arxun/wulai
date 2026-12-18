import { valueNoise2 } from '../../../../lib/math/noise';
import { gridAxis, makeGlade, rimWall, smoothstep } from '../kit/terrain';
import { normalFrom } from '../normal';

/**
 * 门前山道西边的一块倒木坡。岔路从东头的豁口进来，整片地往北抬、往南落，
 * 坡上横着几道倒木挡出来的土棱，四周是石坎和山壁。空地的边线是条弯的闭合曲线，不是方框。
 * 东头的木牌回到主路。
 */
export const MAP_SIZE = 44;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 18;
export const SPAWN = [11.2, -0.9];
export const SPAWN_YAW = Math.PI / 2;

/** 岔路中心线：横向微微起伏，不压成一条直线。 */
export function trailZ(x) {
  return Math.sin(x * 0.36 + 0.2) * 0.9;
}

export const GLADE = makeGlade({
  radius: 12,
  stretch: 1.12,
  waves: [
    [2, 1.2, 3.6],
    [3, 1.1, 3.9],
    [4, 0.6, 4.2],
  ],
});

/** 走出空地多远，负数在空地里。东头的岔路是个豁口，顺着路一直通进雾里。 */
export function edgeOver(x, z) {
  const o = GLADE.over(x, z);
  return x > 6 ? Math.min(o, Math.abs(z - trailZ(x)) - 2.3) : o;
}

export function terrainHeight(x, z) {
  const zr = z - trailZ(x);
  const off = Math.abs(zr);
  const wob = valueNoise2(x * 0.21 + 60, z * 0.21 + 60, 17) - 0.5;
  const side = smoothstep(1.8, 4.2, off);
  // 路面和路肩保持原样，离路两米开外才开始有起伏
  let h = Math.sin(x * 0.24 + z * 0.2) * 0.08 + wob * 0.3 * side;
  // 北边是上坡，南边往下落
  h += zr < 0 ? 1.7 * smoothstep(2.6, 12, -zr) : -0.8 * smoothstep(2.6, 11, zr);
  // 坡上一道道横着的土棱，倒木挡住泥土攒出来的
  h += 0.14 * side * Math.sin(zr * 1.9 + wob * 3);
  const over = edgeOver(x, z);
  // 边上先是一道齐腰的石坎，再往外抬成山壁
  if (over > 0) h += 0.9 * smoothstep(0, 1.2, over) + rimWall(over, x, z, 13);
  return h;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
/** 地面网格的两条轴：空地里 0.75 米一格，雾里的山壁放粗。 */
export const GRID = gridAxis([[-EDGE, 4], [-26, 2], [-18, 0.75], [18, 2], [26, 4], [EDGE]]);
