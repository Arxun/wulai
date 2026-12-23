import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { obbPadSdf } from '../kit/ch7LayoutTools';
import {
  BASE, BORDER_OUT, BUILD_BOXES, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW,
  STAIR_BOTTOM_Z, WELL_TOP_Z, walkSdf,
} from './layout';

export { BASE, BORDER_OUT, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, STAIR_BOTTOM_Z, WELL_TOP_Z };

/** 井壁下来的单向坡高：z>=45 是井口高台（BASE+5.4），z<=25 是来城平地（BASE）。 */
export function stairGradeAt(z) {
  return BASE + 5.4 * smoothstep(STAIR_BOTTOM_Z, WELL_TOP_Z, z);
}

export function edgeOver(x, z) {
  return walkSdf(x, z);
}

export function groundOver(x, z) {
  // 井口平台走廊一直平到后方井壁石墙（z 41.5~49），铁栅后的坡顶不会拱成山包
  let o = Math.max(Math.abs(x) - 4.2, 41.5 - z, z - 49);
  if (edgeOver(x, z) < o) o = edgeOver(x, z);
  for (const b of BUILD_BOXES) {
    const bo = obbPadSdf(x, z, b, 1.5);
    if (bo < o) o = bo;
  }
  return o;
}

export function terrainHeight(x, z) {
  const o = groundOver(x, z);
  const grade = stairGradeAt(z);
  if (o <= 0.8) return grade;
  // 井阶两侧与街道外侧留出台阶/墙基平地后，再向上长成山腹岩壁
  const d = smoothstep(0.8, 6.8, o);
  const n = (valueNoise2(x * 0.15, z * 0.15, 57) - 0.5) * 2.6 * Math.min(1, (o - 0.8) / 3.5);
  return grade + d * 12.5 + Math.max(0, o - 6.8) * 0.14 + n;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 5], [-HALF, 2.5], [-22, 1.5], [22, 1.5], [HALF, 2.5], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 5], [-HALF, 2.5], [-42, 1.5], [48, 1.2], [HALF, 2.5], [EDGE]]);
