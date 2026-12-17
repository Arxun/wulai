import { paintRainAcross } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { HERB } from './layout';
import { HALF, terrainHeight, trailZ } from './heightfield';

const AVOID = [
  { x: 8.4, z: 0, r: 2.4 },
  { x: 5.6, z: 0, r: 1.8 },
  { x: HERB.x, z: HERB.z, r: 1.6 },
];

export function getDress() {
  return dressMap('yudao-west', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: (x, z) => Math.max(0, Math.abs(z - trailZ(x)) - 1.9),
    avoid: AVOID,
    layers: [
      { kind: 'pine', count: 8, seed: 401, minClear: 1.6, maxSlope: 0.7 },
      { kind: 'fallenLog', count: 2, seed: 407, minClear: 1.8, maxSlope: 0.55 },
      { kind: 'bush', count: 5, seed: 402, minClear: 1.2, maxSlope: 0.65 },
      { kind: 'fern', count: 6, seed: 403, minClear: 0.6, maxSlope: 0.7 },
      { kind: 'grass', count: 14, seed: 404, minClear: 0.4, maxSlope: 0.6 },
      { kind: 'rock', count: 5, seed: 405, minClear: 1.1, maxSlope: 0.85 },
      { kind: 'moss', count: 6, seed: 406, minClear: 0.5, maxSlope: 0.8 },
      { kind: 'flower', count: 8, seed: 408, minClear: 0.5, maxSlope: 0.55 },
      { kind: 'toadstool', count: 4, seed: 409, minClear: 0.5, maxSlope: 0.55 },
      { kind: 'thorn', count: 3, seed: 410, minClear: 1.2, maxSlope: 0.55 },
      { kind: 'roots', count: 3, seed: 411, minClear: 1.2, maxSlope: 0.6 },
    ],
    pins: [
      { kind: 'ancientPine', x: -7.2, z: -5.4, s: 1.0, rot: -0.2 },
      { kind: 'hollowStump', x: 6.8, z: -6.0, rot: 0.2 },
      { kind: 'bamboo', x: 7.6, z: 6.0, s: 0.95, rot: 0.2 },
    ],
  });
}

export const groundPaint = (x, z, y, slope, out, offset) => paintRainAcross(x, z, y, slope, out, offset, trailZ(x));
