import { paintSteps } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { ribbonClear } from '../kit/place';
import { HALF, terrainHeight } from './heightfield';

const AVOID = [
  { x: 0, z: 33, r: 4.5 },
  { x: 0, z: 40, r: 3.6 },
  { x: 0, z: -33, r: 4 },
  { x: 0, z: -40, r: 3.6 },
  { x: 3.3, z: -2, r: 1.8 },
];

export function getDress() {
  return dressMap('songjie', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: (x) => ribbonClear(x, 2.5),
    avoid: AVOID,
    layers: [
      { kind: 'conifer', count: 24, seed: 301, minClear: 2.1, maxSlope: 0.7 },
      { kind: 'pine', count: 12, seed: 302, minClear: 1.6, maxSlope: 0.6 },
      { kind: 'deadTree', count: 5, seed: 307, minClear: 2.2, maxSlope: 0.6 },
      { kind: 'stump', count: 6, seed: 308, minClear: 1.7, maxSlope: 0.65 },
      { kind: 'fallenLog', count: 5, seed: 309, minClear: 2, maxSlope: 0.55 },
      { kind: 'bush', count: 8, seed: 310, minClear: 1.4, maxSlope: 0.6 },
      { kind: 'fern', count: 14, seed: 311, minClear: 0.8, maxSlope: 0.65 },
      { kind: 'mushroom', count: 8, seed: 312, minClear: 0.5, maxSlope: 0.55 },
      { kind: 'rock', count: 16, seed: 303, minClear: 1.2, maxSlope: 0.85 },
      { kind: 'moss', count: 14, seed: 304, minClear: 0.6, maxSlope: 0.75 },
      { kind: 'grass', count: 40, seed: 305, minClear: 0.4, maxSlope: 0.5 },
      { kind: 'leafPile', count: 12, seed: 313, minClear: 0.4, maxSlope: 0.55 },
    ],
  });
}

export const groundPaint = paintSteps;
