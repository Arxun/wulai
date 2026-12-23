import { hash3 } from '../../../../lib/math/random';
import { lin, mixInto } from '../kit/paint';
import { routeSdf, shapeSdf } from '../kit/ch5Network';
import { dressMap } from '../kit/dress';
import { meadowPoints } from '../kit/place';
import { PADS, PLAZAS, ROUTES } from './layout';
import { terrainHeight } from './heightfield';

const GRASS = lin('#3d4e40');
const MOSS = lin('#2f4037');
const ROCK = lin('#595f5c');
const CLIFF = lin('#3f484e');
const PATH = lin('#908b7e');
const PATH_EDGE = lin('#625e54');
const EARTH = lin('#494337');
const CLOUDY = lin('#8c9aa1');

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
  mixInto(out, offset, MOSS, clamp01((n - 0.32) * 1.7) * 0.55);
  if (d < 0.5) {
    // 山路石面：冷灰白，带横缝
    mixInto(out, offset, PATH_EDGE, 1 - clamp01((d + 0.65) / 0.7));
    mixInto(out, offset, PATH, 1 - clamp01((d + 0.1) / 0.55));
    if (d < -0.1) {
      const band = Math.abs(((x * 0.42 + z * 0.91) % 1.3) / 1.3 - 0.5);
      if (band > 0.45) mixInto(out, offset, PATH_EDGE, 0.55);
    }
  } else {
    // 坡地：草、土、岩，越往外越像崖
    mixInto(out, offset, EARTH, clamp01((n - 0.5) * 2) * 0.45);
    mixInto(out, offset, ROCK, clamp01(slope * 1.7) * 0.7);
    if (slope > 0.5) mixInto(out, offset, CLIFF, clamp01((slope - 0.5) * 1.5) * 0.75);
    if (y < 5) mixInto(out, offset, CLOUDY, clamp01((5 - y) / 6) * 0.75);
  }
  const shade = 0.88 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.18;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}

let meadow = null;
export function getMeadow() {
  if (!meadow) {
    meadow = meadowPoints({
      count: 1250,
      seed: 621,
      heightAt: terrainHeight,
      pick: (rnd) => [(rnd() * 2 - 1) * 108, (rnd() * 2 - 1) * 108],
      allow: (x, z) => {
        const d = pathDist(x, z);
        if (d < 0.55 || d > 5.2) return 0;
        if (fbmish(x + 4, z - 3) < 0.28) return 0;
        return 0.62;
      },
    });
  }
  return meadow;
}

const RIM = { half: 120, edge: 0, maxSlope: 1.6, minClear: 1.0, avoid: [] };
export function getDress() {
  return dressMap('ch6-cloudroad', {
    half: 120,
    heightAt: terrainHeight,
    clearAt: () => 99,
    avoid: [],
    layers: [
      { kind: 'conifer', count: 34, seed: 631, clearAt: (x, z) => (pathDist(x, z) > 2.2 && pathDist(x, z) < 16 ? 2 : 0), ...RIM },
      { kind: 'boulder', count: 18, seed: 633, clearAt: (x, z) => (pathDist(x, z) > 1.8 && pathDist(x, z) < 12 ? 2 : 0), ...RIM },
    ],
    pins: [],
  });
}
