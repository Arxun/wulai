import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import { dressMap } from '../kit/dress';
import { meadowPoints } from '../kit/place';
import { BASE, PADS, PLAZAS, ROUTES, TERRACE, TERRACE_Y } from './layout';
import { edgeOver, terraceR, terrainHeight } from './heightfield';

const GRASS = lin('#55624b');
const MOSS = lin('#475644');
const ROCK = lin('#767770');
const CLIFF = lin('#5a6265');
const COURT = lin('#95958f');
const COURT_DARK = lin('#807f79');
const STONE = lin('#a5a39a');
const STONE_EDGE = lin('#7e7b71');
const CLOUDY = lin('#a5b0b3');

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

function yardDist(x, z) {
  let d = 1e9;
  for (const r of Object.values(ROUTES)) d = Math.min(d, routeSdf(r, x, z));
  for (const p of [...PADS, ...PLAZAS]) d = Math.min(d, shapeSdf(p, x, z));
  return d;
}

export function groundPaint(x, z, y, slope, out, offset) {
  const n = fbmish(x, z);
  const d = yardDist(x, z);
  const r = terraceR(x, z);
  out[offset] = GRASS[0];
  out[offset + 1] = GRASS[1];
  out[offset + 2] = GRASS[2];
  mixInto(out, offset, MOSS, clamp01((n - 0.32) * 1.6) * 0.55);
  if (d < 0.45) {
    // 青石院子与石路：大块石面，横竖都有缝
    mixInto(out, offset, COURT_DARK, 1 - clamp01((d + 0.45) / 0.6));
    mixInto(out, offset, COURT, 1 - clamp01((d + 0.05) / 0.42));
    const jointX = Math.abs(((x * 0.62 + 0.3) % 1) / 1 - 0.5);
    const jointZ = Math.abs(((z * 0.62 + 0.1) % 1) / 1 - 0.5);
    if (jointX > 0.46 || jointZ > 0.46) mixInto(out, offset, COURT_DARK, 0.42);
    if (r < 0.98) {
      // 高台旧石更冷、更旧，夹青苔
      mixInto(out, offset, STONE, 0.55);
      mixInto(out, offset, MOSS, clamp01((0.42 - n) * 2.4) * 0.4);
    }
    if (d < 0.05) mixInto(out, offset, STONE_EDGE, 0.5);
  } else {
    mixInto(out, offset, ROCK, clamp01(slope * 1.7) * 0.72);
    if (slope > 0.48) mixInto(out, offset, CLIFF, clamp01((slope - 0.48) * 1.5) * 0.8);
    if (y < 12) mixInto(out, offset, CLOUDY, clamp01((12 - y) / 8) * 0.65);
  }
  const shade = 0.9 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.14;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}

let meadow = null;
export function getMeadow() {
  if (!meadow) {
    meadow = meadowPoints({
      count: 460,
      seed: 671,
      heightAt: terrainHeight,
      pick: (rnd) => [(rnd() * 2 - 1) * 84, (rnd() * 2 - 1) * 84],
      allow: (x, z) => {
        const o = edgeOver(x, z);
        if (o < 0.15 || o > 5.0) return 0;
        if (terraceR(x, z) < 1.12) return 0;
        if (fbmish(x + 3, z - 2) < 0.34) return 0;
        return 0.55;
      },
    });
  }
  return meadow;
}

const RIM = { half: 85, edge: 0, maxSlope: 2.0, minClear: 1.0, avoid: [] };
export function getDress() {
  return dressMap('ch6-outer', {
    half: 85,
    heightAt: terrainHeight,
    clearAt: () => 99,
    avoid: [],
    layers: [
      {
        kind: 'conifer',
        count: 26,
        seed: 681,
        clearAt: (x, z) => {
          const o = edgeOver(x, z);
          return o > 0.6 && o < 15 ? 2 : 0;
        },
        ...RIM,
      },
      {
        kind: 'boulder',
        count: 12,
        seed: 683,
        clearAt: (x, z) => {
          const o = edgeOver(x, z);
          return o > 0.4 && o < 9 ? 2 : 0;
        },
        ...RIM,
      },
    ],
    pins: [],
  });
}
