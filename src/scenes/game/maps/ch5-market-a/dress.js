import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { shapeSdf } from '../kit/ch5Network';
import { BASE, PADS } from './layout';

const ROCK = lin('#353d41');
const MOSS = lin('#2e3a36');
const EARTH = lin('#4b3e31');
const STONE = lin('#55524c');
const CLOUDED = lin('#5d6b72');

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function groundPaint(x, z, y, slope, out, offset) {
  out[offset] = ROCK[0];
  out[offset + 1] = ROCK[1];
  out[offset + 2] = ROCK[2];
  mixInto(out, offset, MOSS, slope < 0.35 ? 0.45 : 0.2);
  let pad = 1e9;
  for (const p of PADS) {
    const d = shapeSdf(p, x, z);
    if (d < pad) pad = d;
  }
  // 街坊土院：踩实的土夹碎石，跟木栈分得开
  const yard = clamp01((0.35 - pad) / 1.1);
  if (yard > 0) {
    mixInto(out, offset, EARTH, yard * 0.86);
    mixInto(out, offset, STONE, yard * clamp01((valueNoise(x, z) - 0.55) * 2.2) * 0.45);
  }
  mixInto(out, offset, CLOUDED, clamp01(1 - (BASE - y) / 4.6) * 0.72);
  const shade = 0.86 + hash3(Math.floor(x * 2), Math.floor(z * 2), 5, 7) * 0.2;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}

function valueNoise(x, z) {
  const xi = Math.floor(x * 0.35);
  const zi = Math.floor(z * 0.35);
  const xf = x * 0.35 - xi;
  const zf = z * 0.35 - zi;
  const v = (a, b) => hash3(a, b, 9, 13);
  const u = xf * xf * (3 - 2 * xf);
  const w = zf * zf * (3 - 2 * zf);
  return (v(xi, zi) * (1 - u) + v(xi + 1, zi) * u) * (1 - w) + (v(xi, zi + 1) * (1 - u) + v(xi + 1, zi + 1) * u) * w;
}
