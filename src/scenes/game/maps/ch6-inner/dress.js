import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { paveSdf } from './layout';
import { edgeOver } from './heightfield';

const LAWN = lin('#334438');
const MOSS = lin('#2b3b30');
const EARTH = lin('#3a3930');
const STONE = lin('#555f64');
const STONE_DARK = lin('#424b50');
const CLIFF = lin('#374047');

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function fbmish(x, z) {
  const xi = Math.floor(x * 0.33);
  const zi = Math.floor(z * 0.33);
  const xf = x * 0.33 - xi;
  const zf = z * 0.33 - zi;
  const v = (a, b) => hash3(a, b, 5, 11);
  const u = xf * xf * (3 - 2 * xf);
  const w = zf * zf * (3 - 2 * zf);
  return (v(xi, zi) * (1 - u) + v(xi + 1, zi) * u) * (1 - w) + (v(xi, zi + 1) * (1 - u) + v(xi + 1, zi + 1) * u) * w;
}

export function groundPaint(x, z, y, slope, out, offset) {
  const n = fbmish(x, z);
  const o = edgeOver(x, z);
  const pd = paveSdf(x, z);
  out[offset] = LAWN[0];
  out[offset + 1] = LAWN[1];
  out[offset + 2] = LAWN[2];
  mixInto(out, offset, MOSS, clamp01((n - 0.32) * 1.7) * 0.62);
  mixInto(out, offset, EARTH, clamp01((0.34 - n) * 2) * 0.32);
  if (pd < 0.6) {
    mixInto(out, offset, STONE_DARK, 1 - clamp01((pd + 0.2) / 0.8));
    mixInto(out, offset, STONE, 1 - clamp01((pd + 0.3) / 0.45));
  }
  // 戒律廊外一侧更阴冷潮湿
  if (x < -20 && z > -22 && z < 48) mixInto(out, offset, MOSS, 0.22);
  if (o > 0.5 || slope > 0.4) mixInto(out, offset, CLIFF, Math.max(clamp01((o - 0.5) / 3.5), clamp01((slope - 0.4) * 1.5)) * 0.85);
  const shade = 0.88 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.18;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}
