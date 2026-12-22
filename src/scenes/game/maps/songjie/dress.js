import * as THREE from 'three';
import { paintStepsAt } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { meadowPoints } from '../kit/place';
import { bankPins, overEdge, smoothstep } from '../kit/terrain';
import { hash3 } from '../../../../lib/math/random';
import { BRIDGE, CREEK_BED, FORKS, HALF, edgeOver, groundHeight, pathDist, roadCenterX, terrainHeight } from './heightfield';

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
  { x: -3.0, z: -32.4, r: 1.8 },
  { x: -18, z: 52, r: 1.8 },
  { x: 16, z: 50, r: 1.8 },
  { x: 12, z: -52, r: 1.8 },
  { x: -14.4, z: -3.2, r: 1.8 },
  { x: -22, z: 36, r: 1.8 },
  { x: 8.4, z: 12, r: 2.2 },
  { x: BRIDGE.x, z: BRIDGE.z, r: 3.6 },
  { x: 31, z: -27, r: 4.2 },
];

/** 离人要走的地方多远：石阶、岔路和冷泉溪，取近的那个。 */
function walkClear(x, z) {
  return Math.max(0, Math.min(pathDist(x, z) - 4.4, CREEK_BED.clear(x, z)));
}

/** 黄山松长在石阶两侧看得见的地方，再远就是雾，交给便宜的冷杉。 */
function nearRoad(x, z) {
  return pathDist(x, z) > 26 ? 0 : walkClear(x, z);
}

/** 走不到的外圈。南头石阶的豁口留空；北口石门两侧可以落石头。 */
function onRim(x, z) {
  const ax = Math.abs(x);
  if (z > ax && ax < 6) return 0;
  if (z < -73 && ax < 1.8) return 0;
  if (edgeOver(x, z) > 0.4) return 9;
  if (overEdge(x, z, HALF - 5) <= 0) return 0;
  if (z < 0 && -z > ax && ax < 30) return 0;
  return 9;
}

/** 杉林里面稀、外圈密：里面按原来的疏密，外圈整圈收住。 */
function sparseInside(x, z) {
  const rim = onRim(x, z);
  if (rim) return rim;
  if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 5) return 0;
  return hash3(Math.floor(x * 0.5), Math.floor(z * 0.5), 0, 7) < 0.25 ? walkClear(x, z) : 0;
}

const WIDE = { half: HALF + 9, edge: 0, avoid: AVOID };

function nearAvoid(x, z) {
  for (let i = 0; i < AVOID.length; i++) {
    if (Math.hypot(x - AVOID[i].x, z - AVOID[i].z) < AVOID[i].r) return true;
  }
  // 溪西岸贴着石阶，湿石别压到石阶边上
  return pathDist(x, z) < 4.3;
}

export function getDress() {
  return dressMap('songjie', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: walkClear,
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
      { kind: 'boulder', x: -2.45, z: -76.15, s: 1.35, rot: 0.4 },
      { kind: 'boulder', x: 2.5, z: -75.9, s: 1.4, rot: 1.1 },
      { kind: 'boulder', x: -3.65, z: -76.35, s: 1.25, rot: 0.8 },
      { kind: 'boulder', x: 3.7, z: -76.2, s: 1.3, rot: 1.6 },
      { kind: 'bamboo', x: 11.8, z: 24.8, s: 0.95, rot: 0.2 },
      { kind: 'bamboo', x: 12.6, z: 34.4, s: 0.9, rot: 0.5 },
      // 泉眼边的湿石
      { kind: 'rock', x: 8.3, z: 2.9, s: 1.25, rot: 0.7 },
      { kind: 'rock', x: 7.6, z: 4.1, s: 0.9, rot: 2.1 },
      { kind: 'moss', x: 8.6, z: 1.2, s: 1.1, rot: 0.3 },
      ...bankPins(CREEK_BED, { kind: 'rock', every: 4.2, seed: 73, out: 0.1, size: [0.7, 1.2], skip: nearAvoid }),
      ...bankPins(CREEK_BED, { kind: 'fern', every: 3, seed: 91, out: 0.3, size: [0.9, 1.3], skip: nearAvoid }),
      ...bankPins(CREEK_BED, { kind: 'reed', every: 2.2, seed: 97, out: -0.3, skip: nearAvoid }),
    ],
    layers: [
      { kind: 'conifer', count: 200, seed: 301, minClear: 2.2, maxSlope: 2, clearAt: sparseInside, ...WIDE },
      { kind: 'pine', count: 20, seed: 302, minClear: 1.8, maxSlope: 0.5, clearAt: nearRoad },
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
      { kind: 'boulder', count: 36, seed: 323, minClear: 1, maxSlope: 2, clearAt: onRim, half: HALF + 9, edge: 0, avoid: [] },
    ],
  });
}

let meadow = null;

/** 成片的草：石阶两边各一条带子，石阶、溪床、茶棚和碑前留空。林子里暗，草也矮一截、稀一点。 */
export function getMeadow() {
  if (!meadow) {
    meadow = meadowPoints({
      count: 3800,
      seed: 341,
      heightAt: groundHeight,
      pick: (rnd) => {
        if (rnd() < 0.22) {
          const fork = FORKS[Math.floor(rnd() * FORKS.length)];
          const p = fork[Math.floor(rnd() * fork.length)];
          const side = rnd() < 0.5 ? -1 : 1;
          return [p[0] + side * (3.2 + rnd() * 6), p[1] + (rnd() - 0.5) * 3];
        }
        const side = rnd() < 0.5 ? -1 : 1;
        const z = -76 + rnd() * 154;
        return [roadCenterX(z) + side * (4.4 + rnd() * 7), z];
      },
      allow: (x, z) => {
        for (let i = 0; i < AVOID.length; i++) {
          if (Math.hypot(x - AVOID[i].x, z - AVOID[i].z) < AVOID[i].r - 0.6) return 0;
        }
        return smoothstep(0.05, 1.3, walkClear(x, z));
      },
    });
  }
  return meadow;
}

const BED = new THREE.Color('#434a48').toArray();

/** 石阶照旧；溪床是湿的深色砾石。 */
export function groundPaint(x, z, y, slope, out, offset) {
  paintStepsAt(x, z, y, slope, out, offset, pathDist(x, z) < 2.5 ? x : 1e6);
  const wet = Math.min(1, CREEK_BED.wet(x, z) / 0.55) * 0.85;
  if (!wet) return;
  for (let c = 0; c < 3; c++) out[offset + c] += (BED[c] - out[offset + c]) * wet;
}
