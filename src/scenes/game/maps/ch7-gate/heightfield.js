import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { BASE, BORDER_OUT, BUILD_BOXES, DAIS, HALF, MAP_SIZE, OLD_GATE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, walkSdf } from './layout';
import { obbPadSdf } from '../kit/ch7LayoutTools';

export { BASE, BORDER_OUT, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };

export function edgeOver(x, z) {
  return walkSdf(x, z);
}

/** 守门台圆台：台心微抬 0.9m，rOuter 外平滑落回街面，行走不卡台阶。 */
export function groundOver(x, z) {
  // 内城大院（x±49，z -59..63.5）和南门楼门洞走廊全部平坦，山腹岩壁只在围墙外隆起
  const boxCourt = Math.max(Math.abs(x) - 49.0, -59.0 - z, z - 63.5);
  const tunnel = Math.max(Math.abs(x) - 9.2, 59.0 - z, z - 72.0);
  let o = Math.min(boxCourt, tunnel);
  for (const b of BUILD_BOXES) {
    const bo = obbPadSdf(x, z, b, 1.5);
    if (bo < o) o = bo;
  }
  return o;
}

export function terrainHeight(x, z) {
  const o = groundOver(x, z);
  const r = Math.hypot(x - DAIS.x, z - DAIS.z);
  const daisLift = DAIS.height * (1 - smoothstep(DAIS.rInner, DAIS.rOuter, r));
  if (o <= 0.8) return BASE + daisLift;
  const d = smoothstep(0.8, 7.5, o);
  const n = (valueNoise2(x * 0.12, z * 0.12, 89) - 0.5) * 3.0 * Math.min(1, (o - 0.8) / 4);
  return BASE + daisLift + d * 13.5 + Math.max(0, o - 7.5) * 0.12 + n;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 5], [-HALF, 2.5], [-56, 1.8], [56, 1.8], [HALF, 2.5], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 5], [-HALF, 2.5], [-54, 1.6], [66, 1.8], [HALF, 2.5], [EDGE]]);
