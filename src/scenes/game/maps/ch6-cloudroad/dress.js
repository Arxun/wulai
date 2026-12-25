import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import { PADS, PLAZAS, ROUTES } from './layout';
import { terrainHeight } from './heightfield';

const GRASS = lin('#3c4b3e');
const MOSS = lin('#314237');
const ROCK = lin('#4e585f');
const CLIFF = lin('#37424b');
const PATH = lin('#6d7579');
const PATH_EDGE = lin('#4b5358');
const EARTH = lin('#413f36');
const CLOUDY = lin('#768690');

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function fbmish(x, z) {
  const xi = Math.floor(x * 0.3);
  const zi = Math.floor(z * 0.3);
  const xf = x * 0.3 - xi;
  const zf = z * 0.3 - zi;
  const v = (a, b) => hash3(a, b, 5, 11);
  const u = xf * xf * (3 - 2 * xf);
  const w = zf * zf * (3 - 2 * zf);
  return (v(xi, zi) * (1 - u) + v(xi + 1, zi) * u) * (1 - w) + (v(xi, zi + 1) * (1 - u) + v(xi + 1, zi + 1) * u) * w;
}

function pathDist(x, z) {
  let d = 1e9;
  for (const r of Object.values(ROUTES)) d = Math.min(d, routeSdf(r, x, z));
  for (const p of [...PADS, ...PLAZAS]) d = Math.min(d, shapeSdf(p, x, z));
  return d;
}

export function groundPaint(x, z, y, slope, out, offset) {
  const n = fbmish(x, z);
  const d = pathDist(x, z);
  out[offset] = GRASS[0];
  out[offset + 1] = GRASS[1];
  out[offset + 2] = GRASS[2];
  mixInto(out, offset, MOSS, clamp01((n - 0.3) * 1.7) * 0.6);
  if (d < 0.4) {
    // 铺装下层冷灰青石色（上面还铺了合并石板），去掉了旧版发白的浅灰
    mixInto(out, offset, PATH_EDGE, 1 - clamp01((d + 0.5) / 0.8));
    mixInto(out, offset, PATH, 1 - clamp01((d + 0.15) / 0.55));
  } else {
    mixInto(out, offset, EARTH, clamp01((n - 0.5) * 2) * 0.5);
    mixInto(out, offset, ROCK, clamp01(slope * 1.6) * 0.75);
    if (slope > 0.42) mixInto(out, offset, CLIFF, clamp01((slope - 0.42) * 1.5) * 0.8);
    if (y < 6) mixInto(out, offset, CLOUDY, clamp01((6 - y) / 6) * 0.7);
  }
  const shade = 0.86 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.2;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}

