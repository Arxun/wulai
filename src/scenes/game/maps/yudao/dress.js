import { paintRain } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { ribbonClear } from '../kit/place';
import { HALF, terrainHeight } from './heightfield';

const AVOID = [
  { x: 0, z: 14, r: 4.2 },
  { x: 0, z: 21.6, r: 3.4 },
  { x: 0, z: -21.6, r: 3.6 },
  { x: 0.2, z: -15.5, r: 2.4 },
  { x: 21.4, z: 2, r: 2.6 },
  { x: -21.4, z: 2, r: 2.6 },
];

export function getDress() {
  return dressMap('yudao', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: (x) => ribbonClear(x, 2.6),
    avoid: AVOID,
    layers: [
      { kind: 'pine', count: 22, seed: 201, minClear: 1.7, maxSlope: 0.72 },
      { kind: 'birch', count: 6, seed: 206, minClear: 2, maxSlope: 0.6 },
      { kind: 'bush', count: 8, seed: 207, minClear: 1.3, maxSlope: 0.65 },
      { kind: 'fern', count: 12, seed: 208, minClear: 0.7, maxSlope: 0.7 },
      { kind: 'mushroom', count: 8, seed: 209, minClear: 0.5, maxSlope: 0.6 },
      { kind: 'fallenLog', count: 4, seed: 210, minClear: 2, maxSlope: 0.55 },
      { kind: 'stump', count: 4, seed: 211, minClear: 1.6, maxSlope: 0.6 },
      { kind: 'rock', count: 14, seed: 202, minClear: 1.15, maxSlope: 0.9 },
      { kind: 'moss', count: 10, seed: 203, minClear: 0.7, maxSlope: 0.8 },
      { kind: 'grass', count: 32, seed: 204, minClear: 0.45, maxSlope: 0.55 },
      { kind: 'leafPile', count: 10, seed: 212, minClear: 0.4, maxSlope: 0.6 },
      { kind: 'insect', count: 8, seed: 205, minClear: 0.35, maxSlope: 0.7 },
    ],
  });
}

export const groundPaint = paintRain;
