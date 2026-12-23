import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import { BASE, PADS, ROUTES } from './layout';

const GRASS = lin('#59684f');
const MOSS = lin('#43543f');
const STONE = lin('#85837b');
const PATH = lin('#aba18d');
const PATH_EDGE = lin('#7c7667');
const ROCK = lin('#75736c');
const CLIFF = lin('#5d6162');
const CLOUDY = lin('#9ba5a9');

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

export function groundPaint(x, z, y, slope, out, offset) {
  const terrace = shapeSdf(PADS[0], x, z);
  const isle = PADS[1] ? shapeSdf(PADS[1], x, z) : 1;
  const n = fbmish(x, z);
  out[offset] = GRASS[0];
  out[offset + 1] = GRASS[1];
  out[offset + 2] = GRASS[2];
  mixInto(out, offset, MOSS, clamp01((n - 0.35) * 1.6) * 0.6);
  if (terrace <= 0.2 || isle <= 0.2) {
    // 石台台面：青石底，夹草缝
    mixInto(out, offset, STONE, 0.72);
    mixInto(out, offset, MOSS, clamp01((0.42 - n) * 2.2) * 0.35);
    let d = 1e9;
    for (const r of Object.values(ROUTES)) d = Math.min(d, routeSdf(r, x, z));
    // 三条石路：浅色条石，路边一圈深色压边
    mixInto(out, offset, PATH_EDGE, 1 - smooth01(d + 0.55, -0.1, 0.55));
    mixInto(out, offset, PATH, 1 - smooth01(d, -0.35, 0.35));
    // 路面条石横缝
    if (d < -0.15) {
      const band = Math.abs(((x * 0.55 + z * 0.83) % 1.1) / 1.1 - 0.5);
      if (band > 0.455) mixInto(out, offset, PATH_EDGE, 0.55);
    }
  } else {
    mixInto(out, offset, ROCK, clamp01(slope * 1.6) * 0.7);
    if (slope > 0.45) mixInto(out, offset, CLIFF, clamp01((slope - 0.45) * 1.4) * 0.8);
    mixInto(out, offset, CLOUDY, clamp01((BASE - y) / 10) * 0.6);
  }
  const shade = 0.9 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.14;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}

function smooth01(v, a, b) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}
