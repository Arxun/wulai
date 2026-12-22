import { valueNoise2 } from '../../../../lib/math/noise';
import { hash3 } from '../../../../lib/math/random';
import { dressMap } from '../kit/dress';
import { meadowPoints } from '../kit/place';
import { lin, mixInto } from '../kit/paint';
import { ringPins, smoothstep } from '../kit/terrain';
import { GLADE, HALF, SEALS, SPAWN, edgeOver, pathDist, terrainHeight } from './heightfield';
import { BAMBOO, GATE_ROCKS, HERO_PINES, HERO_ROCKS, LOGS, SPOTS, STONE_GATE } from './layout';

const AVOID = [
  { x: 0, z: 40, r: 2.8 },
  { x: 0, z: -40, r: 2.8 },
  { x: SPAWN[0], z: SPAWN[1], r: 2.4 },
  { x: 0, z: -32, r: 2.2 },
  ...SEALS.map((s) => ({ x: s.x, z: s.z, r: 2.3 })),
  ...SPOTS.map(([, x, z]) => ({ x, z, r: 1.6 })),
  ...LOGS.map((p) => ({ x: p.x, z: p.z, r: 1.4 })),
  ...HERO_PINES.map((p) => ({ x: p.x, z: p.z, r: 3.2 })),
  ...HERO_ROCKS.map((p) => ({ x: p.x, z: p.z, r: 1.8 })),
  { x: STONE_GATE.x, z: STONE_GATE.z, r: 2.4 },
  ...GATE_ROCKS.map((p) => ({ x: p.x, z: p.z, r: 1.3 })),
  ...BAMBOO.map((p) => ({ x: p.x, z: p.z, r: 1.7 })),
];

function inGlade(x, z) {
  if (edgeOver(x, z) > -0.8) return 0;
  return Math.max(0, pathDist(x, z) - 2.1);
}

function onRim(x, z) {
  const o = edgeOver(x, z);
  return o > 1.4 && o < 14 ? o : 0;
}

function atMouth(x, z) {
  if (z < -28 && Math.abs(x) < 12) return true;
  return z > 28 && Math.abs(x) < 1.6;
}

const RIM = { half: HALF + 14, edge: 0, maxSlope: 8, minClear: 1, avoid: [] };

export function getDress() {
  return dressMap('bujian-edge', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: inGlade,
    avoid: AVOID,
    layers: [
      { kind: 'fir', count: 6, seed: 613, minClear: 4.2, maxSlope: 0.65 },
      { kind: 'bush', count: 16, seed: 614, minClear: 1.3, maxSlope: 0.75 },
      { kind: 'fern', count: 22, seed: 615, minClear: 0.7, maxSlope: 0.85 },
      { kind: 'rock', count: 12, seed: 616, minClear: 1.2, maxSlope: 0.8 },
      { kind: 'conifer', count: 42, seed: 621, clearAt: onRim, ...RIM },
      { kind: 'broadleaf', count: 8, seed: 622, clearAt: onRim, ...RIM },
    ],
    pins: [
      ...LOGS,
      ...ringPins(GLADE, { kind: 'boulder', count: 22, seed: 71, out: [0.8, 2.1], size: [0.9, 1.7], skip: atMouth }),
      ...ringPins(GLADE, { kind: 'rock', count: 16, seed: 73, out: [0.15, 1.1], size: [1.0, 1.8], skip: atMouth }),
      ...ringPins(GLADE, { kind: 'fern', count: 14, seed: 77, out: [-0.5, 0.5], size: [0.85, 1.2], skip: atMouth }),
    ],
  });
}

let meadow = null;

const MEADOW = ['#4d5c3e', '#62744a', '#7c8a58'];

export function getMeadow() {
  if (!meadow) {
    meadow = meadowPoints({
      count: 1800,
      seed: 641,
      heightAt: terrainHeight,
      pick: (rnd) => [(rnd() * 2 - 1) * 34, (rnd() * 2 - 1) * 36],
      allow: (x, z) => {
        const o = edgeOver(x, z);
        if (o > 1.6) return 0;
        return smoothstep(1.5, 3.2, pathDist(x, z)) * (o > 0 ? 0.4 : 1);
      },
    });
  }
  return meadow;
}

export const MEADOW_PALETTE = MEADOW;

const GRASS = lin('#4e5c42');
const ROCKY = lin('#6d6862');
const PATH = lin('#6a6254');
const SOIL = lin('#5c5646');
const LITTER = lin('#6a5a3e');
const CRAG = lin('#5a5854');
const MOSSY = lin('#3e4c36');

export function groundPaint(x, z, _y, slope, out, offset) {
  const off = pathDist(x, z);
  const over = edgeOver(x, z);
  const n = valueNoise2(x * 0.28 + 8, z * 0.28, 6);
  out[offset] = GRASS[0];
  out[offset + 1] = GRASS[1];
  out[offset + 2] = GRASS[2];
  mixInto(out, offset, LITTER, smoothstep(0.55, 0.8, n) * 0.55);
  mixInto(out, offset, ROCKY, slope * 1.2);
  mixInto(out, offset, SOIL, (1 - smoothstep(2.2, 4.4, off + n * 0.6)) * 0.55);
  mixInto(out, offset, PATH, 1 - smoothstep(1.5, 2.8, off + (n - 0.5) * 0.7));
  if (over > -0.4) {
    mixInto(out, offset, CRAG, smoothstep(-0.4, 1.1, over) * 0.85);
    mixInto(out, offset, MOSSY, smoothstep(0.45, 0.8, valueNoise2(x * 0.4, z * 0.4, 9)) * 0.45 * smoothstep(0, 2.2, over));
  }
  const shade = 0.9 + hash3(Math.floor(x * 2), Math.floor(z * 2), 3, 4) * 0.14;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}
