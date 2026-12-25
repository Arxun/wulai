import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { POOLS, WELL, paveSdf } from './layout';
import { edgeOver } from './heightfield';

const LAWN = lin('#2f4237');
const MOSS = lin('#283b2e');
const WET = lin('#354846');
const STONE = lin('#4f5b5e');
const STONE_DARK = lin('#3f4a4d');
const CLIFF = lin('#323d44');

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function fbmish(x, z) {
  const xi = Math.floor(x * 0.38);
  const zi = Math.floor(z * 0.38);
  const xf = x * 0.38 - xi;
  const zf = z * 0.38 - zi;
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
  mixInto(out, offset, MOSS, clamp01((n - 0.26) * 1.8) * 0.62);
  if (pd < 0.6) {
    mixInto(out, offset, STONE_DARK, 1 - clamp01((pd + 0.2) / 0.8));
    mixInto(out, offset, STONE, 1 - clamp01((pd + 0.3) / 0.45));
  }
  const dw = Math.hypot(x - WELL.x, z - WELL.z);
  if (dw < 4.5) mixInto(out, offset, WET, clamp01((4.5 - dw) / 3.0) * 0.55);
  for (const p of POOLS) {
    const dp = Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz);
    if (dp < 1.5) mixInto(out, offset, WET, (1 - clamp01((dp - 0.75) / 0.75)) * 0.75);
  }
  if (o > 0.5 || slope > 0.4) mixInto(out, offset, CLIFF, Math.max(clamp01((o - 0.5) / 3.5), clamp01((slope - 0.4) * 1.5)) * 0.85);
  const shade = 0.88 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.18;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}
