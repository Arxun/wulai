import { normalFrom } from '../normal';
import { gridAxis, smoothstep } from '../kit/terrain';
import { valueNoise2 } from '../../../../lib/math/noise';
import { shapeSdf } from '../kit/ch5Network';
import {
  ASK, BASE, BORDER_OUT, CLOUD_Y, HALF, LAND, MAP_SIZE, PAD, PAD_Y, PADS, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW,
  ROUTES,
} from './layout';

export {
  ASK, BASE, BORDER_OUT, CLOUD_Y, HALF, LAND, MAP_SIZE, PAD, PAD_Y, ROUTES, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW,
};

/** 第四章 · 请山台：山顶石台 + 三条石路围出的东西两院，北端是抬高的请山台。 */
export function pathX(z) {
  return routeFrameAtZ(ROUTES.main, z).x;
}

export function pathDist(x, z) {
  return Math.abs(x - pathX(z));
}

function padRadius(x, z) {
  const dx = (x - PAD.x) / PAD.rx;
  const dz = (z - PAD.z) / PAD.rz;
  return Math.hypot(dx, dz);
}

export function edgeOver(x, z) {
  let o = 1e9;
  for (const p of PADS) {
    const d = shapeSdf(p, x, z);
    if (d < o) o = d;
  }
  const pad = (padRadius(x, z) - 0.96) * 12;
  return Math.min(o, pad);
}

export function terrainHeight(x, z) {
  const o = edgeOver(x, z);
  let h;
  if (o <= 0) {
    h = BASE;
  } else {
    const d = smoothstep(0, 3.2, o);
    const rough = (valueNoise2(x * 0.12, z * 0.12, 17) - 0.5) * 1.8 * Math.min(1, o / 4);
    h = BASE - d * 8.4 - Math.max(0, o - 3.2) * 0.12 + rough;
  }
  // 台面融进请山台石台
  const r = padRadius(x, z);
  if (r < 1.16) {
    const k = 1 - smoothstep(0.9, 1.12, r);
    h = h * (1 - k) + PAD_Y * k;
  }
  const bowl = Math.hypot(x - ASK.x, z - ASK.z);
  if (r < 1 && bowl < 3.4) h -= (1 - smoothstep(1.6, 3.4, bowl)) * 0.14;
  return h;
}

/** 台面石台模型区域把地面沉下去一点，免得和台面抢深度。 */
export function groundHeight(x, z) {
  const h = terrainHeight(x, z);
  if (padRadius(x, z) < 0.94) return h - 0.72;
  return h;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 6], [-HALF, 3], [-44, 1.6], [44, 1.6], [HALF, 3], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 6], [-HALF, 3], [-46, 2.2], [-6, 1.6], [104, 1.6], [HALF, 3], [EDGE]]);
export const GRID = GRID_X;
