import { paintRainAt } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { ribbonClear } from '../kit/place';
import { HALF, roadCenterX, terrainHeight } from './heightfield';

const AVOID = [
  { x: 0, z: 14, r: 4.2 },
  { x: 0, z: 21.6, r: 3.4 },
  { x: 0, z: -21.6, r: 3.6 },
  { x: 0.2, z: -15.5, r: 2.4 },
  { x: 21.4, z: 2, r: 2.6 },
  { x: -21.4, z: 2, r: 2.6 },
  { x: 6.9, z: 4.7, r: 2.8 },
  { x: 8.6, z: -10, r: 2.4 },
  { x: -8.2, z: -7, r: 2.4 },
];

export function getDress() {
  return dressMap('yudao', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: (x, z) => Math.max(0, Math.abs(x - roadCenterX(z)) - 2.6),
    avoid: AVOID,
    pins: [
      { kind: 'carryingPole', x: 6.9, z: 4.85, rot: 0.4 },
      { kind: 'basket', x: 7.45, z: 4.15, rot: 0.2 },
      { kind: 'saltPack', x: 6.2, z: 4.05, rot: -0.3 },
      { kind: 'oilPot', x: 6.55, z: 5.3, rot: 0.2 },
      { kind: 'rationPack', x: 7.5, z: 5.05, rot: 0.6 },
      { kind: 'redString', x: 6.3, z: 5.5, rot: 0.1 },
      { kind: 'ancientPine', x: 8.6, z: -10, s: 1.08, rot: 0.2 },
      { kind: 'ancientPine', x: -8.2, z: -7, s: 1.02, rot: -0.4 },
      { kind: 'bamboo', x: -7.2, z: 8.5, s: 1.0, rot: 0.2 },
      { kind: 'bamboo', x: 8.8, z: 12.5, s: 0.9, rot: 0.5 },
    ],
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
      { kind: 'flower', count: 12, seed: 213, minClear: 0.5, maxSlope: 0.55 },
      { kind: 'thorn', count: 5, seed: 214, minClear: 1.2, maxSlope: 0.6 },
      { kind: 'berry', count: 4, seed: 215, minClear: 1.0, maxSlope: 0.55 },
      { kind: 'toadstool', count: 4, seed: 216, minClear: 0.5, maxSlope: 0.55 },
      { kind: 'roots', count: 5, seed: 217, minClear: 1.4, maxSlope: 0.6 },
      { kind: 'hollowStump', count: 2, seed: 218, minClear: 1.8, maxSlope: 0.55 },
      { kind: 'fir', count: 8, seed: 219, minClear: 1.9, maxSlope: 0.6 },
      { kind: 'maple', count: 5, seed: 220, minClear: 1.8, maxSlope: 0.55 },
      { kind: 'clover', count: 14, seed: 221, minClear: 0.4, maxSlope: 0.5 },
    ],
  });
}

export const groundPaint = (x, z, y, slope, out, offset) => paintRainAt(x, z, y, slope, out, offset, roadCenterX(z));
