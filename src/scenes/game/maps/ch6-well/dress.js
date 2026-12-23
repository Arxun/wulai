import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import { dressMap } from '../kit/dress';
import { meadowPoints } from '../kit/place';
import { PADS, PLAZAS, POOLS, ROUTES, WELL } from './layout';
import { edgeOver, terrainHeight } from './heightfield';

const GRASS = lin('#4a5a49');
const MOSS = lin('#3d5042');
const ROCK = lin('#6c6f6a');
const CLIFF = lin('#515b5e');
const COURT = lin('#878b86');
const COURT_DARK = lin('#70746f');
const STONE = lin('#999b93');
const WET = lin('#5b6a65');
const CLOUDY = lin('#9ea9ad');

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

function yardDist(x, z) {
  let d = 1e9;
  for (const r of Object.values(ROUTES)) d = Math.min(d, routeSdf(r, x, z));
  for (const p of [...PADS, ...PLAZAS]) d = Math.min(d, shapeSdf(p, x, z));
  return d;
}

export function groundPaint(x, z, y, slope, out, offset) {
  const n = fbmish(x, z);
  const d = yardDist(x, z);
  out[offset] = GRASS[0];
  out[offset + 1] = GRASS[1];
  out[offset + 2] = GRASS[2];
  mixInto(out, offset, MOSS, clamp01((n - 0.26) * 1.8) * 0.62);
  if (d < 0.45) {
    mixInto(out, offset, COURT_DARK, 1 - clamp01((d + 0.45) / 0.6));
    mixInto(out, offset, COURT, 1 - clamp01((d + 0.05) / 0.42));
    const jointX = Math.abs(((x * 0.82 + 0.15) % 1) / 1 - 0.5);
    const jointZ = Math.abs(((z * 0.82 + 0.35) % 1) / 1 - 0.5);
    if (jointX > 0.44 || jointZ > 0.44) {
      mixInto(out, offset, COURT_DARK, 0.42);
      // 石缝里长苔
      if (n > 0.42) mixInto(out, offset, MOSS, 0.3);
    }
    // 井沿周围总是湿的
    const dw = Math.hypot(x - WELL.x, z - WELL.z);
    if (dw < 4.2) {
      const k = clamp01((4.2 - dw) / 3.2);
      mixInto(out, offset, WET, k * 0.32);
      mixInto(out, offset, STONE, k * 0.25);
    }
    for (const p of POOLS) {
      const dp = Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz);
      if (dp < 1.35) mixInto(out, offset, WET, (1 - clamp01((dp - 0.75) / 0.6)) * 0.7);
    }
  } else {
    mixInto(out, offset, ROCK, clamp01(slope * 1.7) * 0.72);
    if (slope > 0.46) mixInto(out, offset, CLIFF, clamp01((slope - 0.46) * 1.5) * 0.82);
    if (y < 11) mixInto(out, offset, CLOUDY, clamp01((11 - y) / 7) * 0.7);
  }
  const shade = 0.88 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.16;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}

let meadow = null;
export function getMeadow() {
  if (!meadow) {
    meadow = meadowPoints({
      count: 360,
      seed: 781,
      heightAt: terrainHeight,
      pick: (rnd) => [(rnd() * 2 - 1) * 50, (rnd() * 2 - 1) * 50],
      allow: (x, z) => {
        const o = edgeOver(x, z);
        if (o < 0.12 || o > 4.5) return 0;
        if (fbmish(x + 1, z - 3) < 0.34) return 0;
        return 0.55;
      },
    });
  }
  return meadow;
}

const RIM = { half: 52, edge: 0, maxSlope: 2.0, minClear: 1.0, avoid: [] };
export function getDress() {
  return dressMap('ch6-well', {
    half: 52,
    heightAt: terrainHeight,
    clearAt: () => 99,
    avoid: [],
    layers: [
      {
        kind: 'conifer',
        count: 16,
        seed: 791,
        clearAt: (x, z) => {
          const o = edgeOver(x, z);
          return o > 0.6 && o < 12 ? 2 : 0;
        },
        ...RIM,
      },
      {
        kind: 'boulder',
        count: 8,
        seed: 793,
        clearAt: (x, z) => {
          const o = edgeOver(x, z);
          return o > 0.4 && o < 8 ? 2 : 0;
        },
        ...RIM,
      },
    ],
    pins: [],
  });
}
