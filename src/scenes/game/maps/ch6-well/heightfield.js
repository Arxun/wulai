import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, walkSdf } from './layout';

export { BASE, BORDER_OUT, CLOUD_Y, HALF, MAP_SIZE, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW };
export const ROUTE_LIST = Object.values(ROUTES);

export function edgeOver(x, z) {
  return walkSdf(x, z);
}

export function terrainHeight(x, z) {
  const o = edgeOver(x, z);
  let h = BASE;
  if (o > 1.6) {
    const d = smoothstep(1.6, 4.8, o);
    const rough = (valueNoise2(x * 0.16, z * 0.16, 7) - 0.5) * 2.2 * Math.min(1, (o - 1.6) / 2.2);
    h = BASE - d * 11.0 - Math.max(0, o - 4.8) * 0.18 + rough;
  }
  // 井壁石门后的下行石阶井槽：只在门槛石后方（x ∈ [-26.5, -21.42]）下挖，
  // 该区域位于固定碰撞门槛 x = -21.15 之后，玩家走不到；边缘精确对齐下方网格插针，绝不斜插进石阶。
  const dxFront = 1 - smoothstep(-21.6, -21.42, x);
  const dxBack = smoothstep(-26.65, -26.5, x);
  const dzIn = 1 - smoothstep(1.44, 1.56, Math.abs(z + 11));
  const cut = dxFront * dxBack * dzIn;
  if (cut > 0) h -= cut * 3.0;
  return h;
}

export function groundHeight(x, z) {
  return terrainHeight(x, z);
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
function pinAxis(axis, pins) {
  const out = axis.filter((v) => pins.every((p) => Math.abs(v - p) > 0.08));
  for (const p of pins) out.push(p);
  return out.sort((a, b) => a - b);
}
export const GRID_X = pinAxis(gridAxis([[-EDGE, 6], [-HALF, 2.6], [-24, 1.5], [-6, 1.15], [12, 1.15], [26, 1.5], [HALF, 2.6], [EDGE]]), [-26.65, -26.5, -21.6, -21.42, -21.15]);
export const GRID_Z = pinAxis(gridAxis([[-EDGE, 6], [-HALF, 2.6], [-24, 1.5], [-6, 1.2], [16, 1.2], [38, 1.5], [HALF, 2.6], [EDGE]]), [-12.56, -12.44, -9.56, -9.44]);
