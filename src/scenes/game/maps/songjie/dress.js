import { paintStepsAt } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { ribbonClear } from '../kit/place';
import { HALF, roadCenterX, terrainHeight } from './heightfield';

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
  { x: 9.2, z: 30, r: 3.8 },
  { x: -8.6, z: -34, r: 2.2 },
  { x: 8.4, z: 12, r: 2.2 },
];

export function getDress() {
  return dressMap('songjie', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: (x, z) => Math.max(0, Math.abs(x - roadCenterX(z)) - 4.4),
    avoid: AVOID,
    pins: [
      { kind: 'conifer', x: 7.4, z: -44, s: 1.4, rot: 0.4 },
      { kind: 'deadTree', x: -8.2, z: 16, s: 1.15, rot: 0.2 },
      { kind: 'ancientPine', x: -8.6, z: -34, s: 1.18, rot: 0.3 },
      { kind: 'ancientPine', x: 8.4, z: 12, s: 1.02, rot: -0.25 },
      { kind: 'teaShed', x: 9.2, z: 30, rot: -Math.PI / 2 },
      { kind: 'clayStove', x: 7.9, z: 30.8, rot: 0.35 },
      { kind: 'teaTable', x: 9.15, z: 30.1, rot: 0.2 },
      { kind: 'teaBench', x: 9.0, z: 28.9, rot: 0.08 },
      { kind: 'teaPot', x: 9.55, z: 30.35, rot: 0.4 },
      { kind: 'paperLantern', x: 7.85, z: 29.0, rot: 0.25 },
      { kind: 'basket', x: 10.35, z: 31.0, rot: 0.5 },
      { kind: 'brokenStele', x: -4.85, z: 43.6, rot: 0.3 },
      { kind: 'bamboo', x: 7.8, z: 27.0, s: 1.0, rot: 0.2 },
      { kind: 'bamboo', x: 10.6, z: 32.2, s: 0.9, rot: 0.5 },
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
      { kind: 'flower', count: 14, seed: 314, minClear: 0.6, maxSlope: 0.45 },
      { kind: 'thorn', count: 6, seed: 315, minClear: 1.2, maxSlope: 0.55 },
      { kind: 'berry', count: 6, seed: 316, minClear: 1.0, maxSlope: 0.5 },
      { kind: 'toadstool', count: 4, seed: 317, minClear: 0.6, maxSlope: 0.5 },
      { kind: 'roots', count: 6, seed: 318, minClear: 1.4, maxSlope: 0.55 },
      { kind: 'fir', count: 14, seed: 319, minClear: 2.2, maxSlope: 0.55 },
      { kind: 'maple', count: 6, seed: 320, minClear: 2.0, maxSlope: 0.5 },
      { kind: 'clover', count: 18, seed: 321, minClear: 0.4, maxSlope: 0.45 },
    ],
  });
}

export const groundPaint = (x, z, y, slope, out, offset) => paintStepsAt(x, z, y, slope, out, offset, roadCenterX(z));
