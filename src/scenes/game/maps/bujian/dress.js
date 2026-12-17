import { paintVillage } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { ribbonClear } from '../kit/place';
import { HOUSES, VILLAGE } from './layout';
import { HALF, terrainHeight } from './heightfield';

const AVOID = [
  { x: 0, z: 12, r: 4 },
  { x: 0, z: 20.2, r: 3.4 },
  { x: 0, z: -20.2, r: 2.4 },
  { x: VILLAGE.well.x, z: VILLAGE.well.z, r: 1.6 },
  { x: VILLAGE.rack.x, z: VILLAGE.rack.z, r: 1.8 },
  { x: VILLAGE.stele.x, z: VILLAGE.stele.z, r: 1.5 },
  { x: VILLAGE.envoy.x, z: VILLAGE.envoy.z, r: 1.4 },
  { x: VILLAGE.xie.x, z: VILLAGE.xie.z, r: 1.2 },
  { x: VILLAGE.xieDown.x, z: VILLAGE.xieDown.z, r: 1.2 },
  { x: VILLAGE.qing.x, z: VILLAGE.qing.z, r: 1.2 },
  { x: VILLAGE.wan.x, z: VILLAGE.wan.z, r: 1.1 },
  { x: VILLAGE.elder.x, z: VILLAGE.elder.z, r: 3.2 },
  { x: VILLAGE.yard.x, z: VILLAGE.yard.z, r: 2.6 },
  { x: VILLAGE.child.x, z: VILLAGE.child.z, r: 1.6 },
  ...HOUSES.map((h) => ({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.7 })),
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
      { kind: 'clover', count: 10, seed: 406, minClear: 0.4, maxSlope: 0.45 },
      { kind: 'fir', count: 4, seed: 408, minClear: 2.2, maxSlope: 0.5 },
      { kind: 'maple', count: 3, seed: 409, minClear: 2.2, maxSlope: 0.45 },
    ],
    pins: [
      { kind: 'fence', x: -6.6, z: 9.6, rot: 0.5 },
      { kind: 'fence', x: -5.2, z: 8.8, rot: 0.2 },
      { kind: 'fence', x: -7.4, z: -2.4, rot: 1.1 },
      { kind: 'fence', x: -3.8, z: -1.4, rot: 0.7 },
      { kind: 'fence', x: 6.8, z: 2.4, rot: 0.4 },
      { kind: 'fence', x: 7.8, z: 1.5, rot: 1.0 },
      { kind: 'hay', x: -6.4, z: 10.2 },
      { kind: 'hay', x: -3.6, z: -1.0 },
      { kind: 'jar', x: -9.4, z: 9.2 },
      { kind: 'jar', x: 7.2, z: 2.8 },
      { kind: 'crate', x: 7.8, z: -6.6 },
      { kind: 'woodpile', x: -10.6, z: 2.2 },
      { kind: 'millstone', x: 2.6, z: -3.2 },
      { kind: 'lantern', x: -8.8, z: 9.2 },
      { kind: 'vegPatch', x: -11.2, z: -1.2 },
      { kind: 'vegPatch', x: 11.2, z: -4.4 },
      { kind: 'scarecrow', x: 11.0, z: -3.2 },
    ],
  });
}

export const groundPaint = paintVillage;
