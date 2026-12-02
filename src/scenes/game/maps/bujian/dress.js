import { paintVillage } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { ribbonClear } from '../kit/place';
import { HOUSES } from './layout';
import { HALF, terrainHeight } from './heightfield';

const AVOID = [
  { x: 0, z: 12, r: 4 },
  { x: 0, z: 17.5, r: 3.4 },
  { x: 0, z: -16, r: 2.4 },
  { x: 2.8, z: -4.2, r: 1.6 },
  { x: -2.8, z: 6.2, r: 1.6 },
  ...HOUSES.map((h) => ({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.62 })),
];

export function getDress() {
  return dressMap('bujian', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: (x) => ribbonClear(x, 2.2),
    avoid: AVOID,
    layers: [
      { kind: 'pine', count: 8, seed: 401, minClear: 2.2, maxSlope: 0.55 },
      { kind: 'broadleaf', count: 5, seed: 402, minClear: 2.4, maxSlope: 0.4 },
      { kind: 'bush', count: 6, seed: 407, minClear: 1.5, maxSlope: 0.45 },
      { kind: 'rock', count: 6, seed: 403, minClear: 1.4, maxSlope: 0.7 },
      { kind: 'flower', count: 14, seed: 404, minClear: 0.6, maxSlope: 0.45 },
      { kind: 'grass', count: 22, seed: 405, minClear: 0.4, maxSlope: 0.5 },
    ],
    pins: [
      { kind: 'fence', x: -3.5, z: -1.2, rot: Math.PI / 2 },
      { kind: 'fence', x: -3.5, z: 1.1, rot: Math.PI / 2 },
      { kind: 'fence', x: -3.5, z: 4.6, rot: Math.PI / 2 },
      { kind: 'fence', x: -3.5, z: 8.2, rot: Math.PI / 2 },
      { kind: 'fence', x: 3.6, z: 3.4, rot: Math.PI / 2 },
      { kind: 'fence', x: 3.6, z: 5.8, rot: Math.PI / 2 },
      { kind: 'fence', x: 3.6, z: 8.6, rot: Math.PI / 2 },
      { kind: 'hay', x: 5.2, z: 4.4 },
      { kind: 'hay', x: -4.7, z: 6.6 },
      { kind: 'jar', x: -4.3, z: 4.3 },
      { kind: 'jar', x: 4.9, z: 3.5 },
      { kind: 'crate', x: 5.4, z: -4.6 },
      { kind: 'woodpile', x: -7.4, z: -4.2 },
      { kind: 'millstone', x: 4.4, z: -5.6 },
      { kind: 'signpost', x: 3.2, z: 14.4 },
      { kind: 'lantern', x: -4.4, z: 4.6 },
      { kind: 'vegPatch', x: -9.2, z: 6.4 },
      { kind: 'vegPatch', x: 9.4, z: -4.2 },
      { kind: 'scarecrow', x: 8.2, z: -4.2 },
      { kind: 'chicken', x: 3.8, z: 4.6 },
      { kind: 'chicken', x: -3.8, z: 5.4 },
      { kind: 'chicken', x: 4.2, z: -6.2 },
      { kind: 'rabbit', x: 6.4, z: 6.2 },
      { kind: 'rabbit', x: -7.2, z: 7.4 },
    ],
  });
}

export const groundPaint = paintVillage;
