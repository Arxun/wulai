import { paintSteps } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { ribbonClear } from '../kit/place';
import { HALF, terrainHeight } from './heightfield';

const AVOID = [
  { x: 0, z: 58, r: 5 },
  { x: 0, z: 76, r: 4 },
  { x: 0, z: -58, r: 5 },
  { x: 0, z: -72, r: 3.2 },
  { x: 0, z: -76, r: 4 },
  { x: -3.4, z: 44, r: 2.4 },
  { x: -6.2, z: 16, r: 2.2 },
  { x: 6.2, z: 2, r: 2.2 },
  { x: 0.2, z: -16, r: 3.2 },
  { x: 3.4, z: -40, r: 3.4 },
  { x: 0, z: -60, r: 3 },
];

export function getDress() {
  return dressMap('songjie', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: (x) => ribbonClear(x, 4.4),
    avoid: AVOID,
    pins: [
      { kind: 'conifer', x: 7.4, z: -44, s: 1.4, rot: 0.4 },
      { kind: 'deadTree', x: -8.2, z: 16, s: 1.15, rot: 0.2 },
    ],
    layers: [
      { kind: 'conifer', count: 64, seed: 301, minClear: 2.2, maxSlope: 0.55 },
      { kind: 'pine', count: 28, seed: 302, minClear: 1.8, maxSlope: 0.5 },
      { kind: 'deadTree', count: 8, seed: 307, minClear: 2.2, maxSlope: 0.5 },
      { kind: 'stump', count: 10, seed: 308, minClear: 1.6, maxSlope: 0.55 },
      { kind: 'fallenLog', count: 8, seed: 309, minClear: 2, maxSlope: 0.5 },
      { kind: 'bush', count: 16, seed: 310, minClear: 1.3, maxSlope: 0.55 },
      { kind: 'fern', count: 22, seed: 311, minClear: 0.8, maxSlope: 0.55 },
      { kind: 'mushroom', count: 12, seed: 312, minClear: 0.5, maxSlope: 0.5 },
      { kind: 'rock', count: 18, seed: 303, minClear: 1.4, maxSlope: 0.7 },
      { kind: 'moss', count: 20, seed: 304, minClear: 0.6, maxSlope: 0.65 },
      { kind: 'grass', count: 48, seed: 305, minClear: 0.4, maxSlope: 0.45 },
      { kind: 'leafPile', count: 16, seed: 313, minClear: 0.4, maxSlope: 0.5 },
    ],
  });
}

export const groundPaint = paintSteps;
