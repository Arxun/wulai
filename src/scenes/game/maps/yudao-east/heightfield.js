import { valueNoise2 } from '../../../../lib/math/noise';
import { gridAxis, makeGlade, rimWall, smoothstep } from '../kit/terrain';
import { normalFrom } from '../normal';

/**
 * 门前山道东边的一块土坎。岔路从西头的豁口进来，北边是两级土坎，南边草坡缓缓落下去，
 * 四周是石坎和山壁。空地的边线是条弯的闭合曲线，不是方框。西头的木牌回到主路。
 */
export const MAP_SIZE = 44;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 18;
export const SPAWN = [-11.2, 0.6];
export const SPAWN_YAW = -Math.PI / 2;

/** 岔路中心线：横向微微起伏，不压成一条直线。 */
export function trailZ(x) {
  return Math.sin(x * 0.36 + 0.2) * 0.9;
}

export const GLADE = makeGlade({
  radius: 12.2,
  stretch: 1.1,
  waves: [
    [2, 1.4, 0.7],
    [3, 1.0, 2.1],
    [5, 0.5, 0.4],
  ],
});

/** 走出空地多远，负数在空地里。西头的岔路是个豁口，顺着路一直通进雾里。 */
export function edgeOver(x, z) {
  const o = GLADE.over(x, z);
  return x < -6 ? Math.min(o, Math.abs(z - trailZ(x)) - 2.3) : o;
}

export function terrainHeight(x, z) {
  const zr = z - trailZ(x);
  const wob = valueNoise2(x * 0.21 + 40, z * 0.21 + 40, 11) - 0.5;
  // 路面和路肩保持原样，离路两米开外才开始有土包
  let h = Math.sin(x * 0.24 + z * 0.2) * 0.08 + wob * 0.24 * smoothstep(1.8, 4.2, Math.abs(zr));
  // 北边两级土坎，坎沿跟着噪声弯
  const n = zr + wob * 2.2;
  h += 0.62 * smoothstep(5.3, 6.5, n) + 0.74 * smoothstep(9.2, 10.6, n);
  // 南边的草坡往下落
  h -= 0.5 * smoothstep(3.2, 9, -zr);
  const over = edgeOver(x, z);
  // 边上先是一道齐腰的石坎，再往外抬成山壁
  if (over > 0) h += 0.9 * smoothstep(0, 1.2, over) + rimWall(over, x, z, 7);
  return h;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
/** 地面网格的两条轴：空地里 0.75 米一格，雾里的山壁放粗。 */
export const GRID = gridAxis([[-EDGE, 4], [-26, 2], [-18, 0.75], [18, 2], [26, 4], [EDGE]]);
