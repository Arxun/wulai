import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import { BASE, PADS, PLAZAS, ROUTES } from './layout';

const ROCK = lin('#343b3e');
const MOSS = lin('#2b352f');
const FOREST = lin('#26352c');
const EARTH = lin('#4a4034');
const CLOUDED = lin('#5d6b72');

const clamp01 = (v) => Math.max(0, Math.min(1, v));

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

export function groundPaint(x, z, y, slope, out, offset) {
  out[offset] = ROCK[0];
  out[offset + 1] = ROCK[1];
  out[offset + 2] = ROCK[2];
  mixInto(out, offset, MOSS, slope < 0.35 ? 0.5 : 0.24);
  // 林坡
  if (y > BASE + 0.4) mixInto(out, offset, FOREST, clamp01((y - BASE) / 6) * 0.5);
  // 土路和院子
  let inside = 1e9;
  for (const r of Object.values(ROUTES)) inside = Math.min(inside, routeSdf(r, x, z));
  for (const p of [...PADS, ...PLAZAS]) inside = Math.min(inside, shapeSdf(p, x, z));
  const yard = clamp01((0.25 - inside) / 1.2);
  if (yard > 0) {
    mixInto(out, offset, EARTH, yard * 0.78);
    mixInto(out, offset, ROCK, yard * clamp01((valueNoise(x, z) - 0.5) * 2) * 0.25);
  }
  mixInto(out, offset, CLOUDED, clamp01((BASE - y) / 5.5) * 0.7);
  const shade = 0.86 + hash3(Math.floor(x * 2), Math.floor(z * 2), 5, 7) * 0.2;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}
