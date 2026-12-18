import { paintVillage } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { meadowPoints } from '../kit/place';
import { HALF, SEALS, edgeOver, terrainHeight } from './heightfield';

const AVOID = [
  { x: 0, z: 16, r: 2.4 },
  { x: 0, z: 24, r: 2.6 },
  { x: 0, z: -24, r: 2.6 },
  { x: 0, z: -18, r: 2 },
  ...SEALS.map((s) => ({ x: s.x, z: s.z, r: 1.8 })),
];

export function getDress() {
  return dressMap('bujian-edge', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: (x) => Math.max(0, Math.abs(x) - 2.2),
    avoid: AVOID,
    layers: [
      { kind: 'rock', count: 14, seed: 501, minClear: 1.2, maxSlope: 0.9 },
      { kind: 'boulder', count: 8, seed: 502, minClear: 1.4, maxSlope: 0.85 },
      { kind: 'dryGrass', count: 18, seed: 503, minClear: 0.4, maxSlope: 0.7 },
      { kind: 'deadTree', count: 3, seed: 504, minClear: 2, maxSlope: 0.5 },
      { kind: 'bush', count: 6, seed: 505, minClear: 1.2, maxSlope: 0.6 },
    ],
  });
}

let meadow = null;

export function getMeadow() {
  if (!meadow) {
    meadow = meadowPoints({
      count: 700,
      seed: 511,
      heightAt: terrainHeight,
      pick: (rnd) => [(rnd() * 2 - 1) * 18, (rnd() * 2 - 1) * 20],
      allow: (x, z) => (edgeOver(x, z) > 1.2 || Math.abs(x) < 2.4 ? 0 : 0.7),
    });
  }
  return meadow;
}

export const groundPaint = paintVillage;
