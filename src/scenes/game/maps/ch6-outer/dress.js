import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { edgeOver, terraceR } from './heightfield';
import { paveSdf } from './layout';

const LAWN = lin('#344638');
const MOSS = lin('#2d3e31');
const EARTH = lin('#3d3c33');
const STONE = lin('#586166');
const STONE_DARK = lin('#454e53');
const CLIFF = lin('#39434a');
const CLOUDY = lin('#7c8b93');

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function fbmish(x, z) {
  const xi = Math.floor(x * 0.32);
  const zi = Math.floor(z * 0.32);
  const xf = x * 0.32 - xi;
  const zf = z * 0.32 - zi;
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
  mixInto(out, offset, MOSS, clamp01((n - 0.35) * 1.6) * 0.6);
  mixInto(out, offset, EARTH, clamp01((0.35 - n) * 2) * 0.35);
  if (pd < 0.6) {
    mixInto(out, offset, STONE_DARK, 1 - clamp01((pd + 0.2) / 0.8));
    mixInto(out, offset, STONE, 1 - clamp01((pd + 0.3) / 0.45));
  }
  // 观星台高台顶面偏冷青灰、夹苔痕
  const tr = terraceR(x, z);
  if (tr < 0.9) {
    mixInto(out, offset, STONE, 0.55);
    mixInto(out, offset, MOSS, clamp01((0.45 - n) * 2.2) * 0.28);
  }
  if (o > 0.5) {
    mixInto(out, offset, CLIFF, clamp01((o - 0.5) / 3.5) * 0.85);
    if (slope > 0.4) mixInto(out, offset, CLIFF, 0.4);
  }
  if (y < 13) mixInto(out, offset, CLOUDY, clamp01((13 - y) / 7) * 0.55);
  const shade = 0.88 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.18;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}
