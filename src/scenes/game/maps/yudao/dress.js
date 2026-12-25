import * as THREE from 'three';
import { paintRainAt } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { meadowPoints } from '../kit/place';
import { bankPins, overEdge, smoothstep } from '../kit/terrain';
import { hash3 } from '../../../../lib/math/random';
import { BRIDGE, CREEK_BED, HALF, groundHeight, roadCenterX, terrainHeight, trailZ } from './heightfield';
import { APPROACH_LANTERNS } from './buildApproach';

const AVOID = [
  { x: 0, z: 14, r: 4.2 },
  { x: 0, z: 35.2, r: 4.2 },
  ...APPROACH_LANTERNS.map((l) => ({ x: l.x, z: l.z, r: 1.8 })),
  { x: 0, z: 41.6, r: 3.6 },
  { x: 0, z: -41.6, r: 3.6 },
  { x: 0, z: -38.4, r: 2.6 },
  { x: 0.2, z: -15.5, r: 2.4 },
  { x: 41.4, z: 2, r: 3 },
  { x: -41.4, z: 2, r: 3 },
  { x: 38.4, z: 2, r: 2.4 },
  { x: -38.4, z: 2, r: 2.4 },
  { x: 6.9, z: 4.7, r: 2.8 },
  { x: 8.6, z: -10, r: 2.4 },
  { x: -8.2, z: -7, r: 2.4 },
  { x: 7.2, z: -7.6, r: 3.2 },
  { x: -6.2, z: -2.4, r: 2.6 },
  { x: 2.9, z: -6, r: 1.6 },
  { x: -3.8, z: 12, r: 1.4 },
  { x: BRIDGE.x, z: BRIDGE.z, r: 4 },
  { x: 11.6, z: -38.6, r: 2.4 },
];

/** 离人要走的地方多远：山道、东西岔路、溪床，取最近的那个。 */
function walkClear(x, z) {
  const road = Math.abs(x - roadCenterX(z)) - 2.6;
  const trail = Math.abs(z - trailZ(x)) - 1.7;
  return Math.max(0, Math.min(road, trail, CREEK_BED.clear(x, z)));
}

/** 黄山松只长在山道两侧看得见的地方，远处交给便宜的冷杉。 */
function nearRoad(x, z) {
  if (Math.abs(x - roadCenterX(z)) > 16 || Math.abs(x) < 4.4) return 0;
  return walkClear(x, z);
}

/** 外圈山壁上的密林：只长在走不到的那一圈，路口的豁口留空。 */
function onRim(x, z) {
  if (overEdge(x, z, HALF - 5) <= 0) return 0;
  const ax = Math.abs(x);
  const az = Math.abs(z);
  if (az > ax && Math.abs(x) < 5) return 0;
  if (ax >= az && Math.abs(z - 2) < 4) return 0;
  if (x > 0 && z > 0 && Math.abs(x - z) < 6) return 0;
  return 9;
}

/** 外圈的大石头：西坡整片都有，别处稀一些。 */
function onRockRim(x, z) {
  return x < -HALF + 4 || hash3(Math.floor(x), Math.floor(z), 0, 9) < 0.45 ? onRim(x, z) : 0;
}

const RIM = { half: HALF + 10, edge: 0, maxSlope: 2, avoid: [] };

function nearAvoid(x, z) {
  for (let i = 0; i < AVOID.length; i++) {
    if (Math.hypot(x - AVOID[i].x, z - AVOID[i].z) < AVOID[i].r) return true;
  }
  return Math.abs(z - trailZ(x)) < 2.6;
}

export function getDress() {
  return dressMap('yudao', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: walkClear,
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
      { kind: 'bamboo', x: -8.4, z: 8.5, s: 0.92, rot: 0.2 },
      { kind: 'bamboo', x: 9.6, z: 12.5, s: 0.88, rot: 0.5 },
      // 老松树根：岔路北侧一棵老松，根露在外面
      { kind: 'ancientPine', x: -6.2, z: -2.4, s: 0.96, rot: 1.1 },
      { kind: 'roots', x: -5.0, z: -1.5, s: 1.3, rot: 0.4 },
      { kind: 'roots', x: -7.3, z: -1.0, s: 1.2, rot: 2.2 },
      { kind: 'roots', x: -5.4, z: -3.6, s: 1.1, rot: 4.0 },
      // 塌石堆：乱石、断木和半截旧路标，堵住往东的旧近路
      { kind: 'boulder', x: 6.6, z: -7.0, s: 0.72, rot: 0.3 },
      { kind: 'boulder', x: 8.0, z: -7.9, s: 0.9, rot: 1.9 },
      { kind: 'boulder', x: 6.9, z: -8.8, s: 0.6, rot: 3.4 },
      { kind: 'rock', x: 5.5, z: -8.2, s: 1.3, rot: 0.8 },
      { kind: 'rock', x: 5.8, z: -6.1, s: 1.1, rot: 2.6 },
      { kind: 'fallenLog', x: 6.2, z: -9.9, s: 1.1, rot: 0.5 },
      { kind: 'milestone', x: 4.6, z: -6.9, s: 1.0, rot: -0.5 },
      // 北头岩缝：山溪从这两块石头中间渗出来
      { kind: 'boulder', x: 10.5, z: -39.3, s: 0.8, rot: 0.6 },
      { kind: 'boulder', x: 12.9, z: -39.6, s: 0.95, rot: 2.3 },
      { kind: 'rock', x: 11.7, z: -40.4, s: 1.4, rot: 1.2 },
      ...bankPins(CREEK_BED, { kind: 'rock', every: 4.5, seed: 41, out: 0.1, size: [0.7, 1.25], skip: nearAvoid }),
      ...bankPins(CREEK_BED, { kind: 'fern', every: 3.2, seed: 57, out: 0.35, size: [0.9, 1.3], skip: nearAvoid }),
      ...bankPins(CREEK_BED, { kind: 'reed', every: 2.4, seed: 63, out: -0.35, skip: nearAvoid }),
    ],
    layers: [
      { kind: 'pine', count: 12, seed: 201, minClear: 1.7, maxSlope: 0.72, clearAt: nearRoad },
      { kind: 'birch', count: 14, seed: 206, minClear: 2, maxSlope: 0.6 },
      { kind: 'bush', count: 20, seed: 207, minClear: 1.3, maxSlope: 0.65 },
      { kind: 'fern', count: 30, seed: 208, minClear: 0.7, maxSlope: 0.7 },
      { kind: 'mushroom', count: 16, seed: 209, minClear: 0.5, maxSlope: 0.6 },
      { kind: 'fallenLog', count: 9, seed: 210, minClear: 2, maxSlope: 0.55 },
      { kind: 'stump', count: 9, seed: 211, minClear: 1.6, maxSlope: 0.6 },
      { kind: 'rock', count: 30, seed: 202, minClear: 1.15, maxSlope: 0.9 },
      { kind: 'moss', count: 12, seed: 203, minClear: 0.7, maxSlope: 0.8 },
      { kind: 'grass', count: 80, seed: 204, minClear: 0.45, maxSlope: 0.55 },
      { kind: 'leafPile', count: 24, seed: 212, minClear: 0.4, maxSlope: 0.6 },
      { kind: 'insect', count: 14, seed: 205, minClear: 0.35, maxSlope: 0.7 },
      { kind: 'flower', count: 28, seed: 213, minClear: 0.5, maxSlope: 0.55 },
      { kind: 'thorn', count: 10, seed: 214, minClear: 1.2, maxSlope: 0.6 },
      { kind: 'berry', count: 8, seed: 215, minClear: 1.0, maxSlope: 0.55 },
      { kind: 'toadstool', count: 8, seed: 216, minClear: 0.5, maxSlope: 0.55 },
      { kind: 'roots', count: 10, seed: 217, minClear: 1.4, maxSlope: 0.6 },
      { kind: 'hollowStump', count: 4, seed: 218, minClear: 1.8, maxSlope: 0.55 },
      { kind: 'fir', count: 44, seed: 219, minClear: 1.9, maxSlope: 0.6 },
      { kind: 'maple', count: 6, seed: 220, minClear: 1.8, maxSlope: 0.55 },
      { kind: 'clover', count: 34, seed: 221, minClear: 0.4, maxSlope: 0.5 },
      // 走不到的外圈：密冷杉和大石头把边收住
      { kind: 'conifer', count: 110, seed: 231, minClear: 1, clearAt: onRim, ...RIM },
      { kind: 'boulder', count: 30, seed: 232, minClear: 1, clearAt: onRockRim, ...RIM },
    ],
  });
}

let meadow = null;

/** 成片的草：山道和岔路两边各一条带子，路面、溪床、摊子和路口留空。 */
export function getMeadow() {
  if (!meadow) {
    meadow = meadowPoints({
      count: 3600,
      seed: 241,
      heightAt: groundHeight,
      pick: (rnd) => {
        const side = rnd() < 0.5 ? -1 : 1;
        const off = side * (2.6 + rnd() * 7.5);
        if (rnd() < 0.24) {
          const x = (rnd() * 2 - 1) * 40;
          return [x, trailZ(x) + off * 0.6];
        }
        const z = (rnd() * 2 - 1) * 45;
        return [roadCenterX(z) + off, z];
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

const BED = new THREE.Color('#454b48').toArray();
const PATH = new THREE.Color('#57524a').toArray();

/** 山道照旧；岔路踩出一条土色，溪床是湿的深色砾石。 */
export function groundPaint(x, z, y, slope, out, offset) {
  paintRainAt(x, z, y, slope, out, offset, roadCenterX(z));
  const onTrail = Math.abs(x - roadCenterX(z)) > 2.7 ? 1 - Math.min(1, Math.max(0, Math.abs(z - trailZ(x)) - 0.7) / 0.9) : 0;
  const wet = Math.min(1, CREEK_BED.wet(x, z) / 0.55);
  for (let c = 0; c < 3; c++) {
    let v = out[offset + c];
    v += (PATH[c] - v) * onTrail * 0.7;
    v += (BED[c] - v) * wet * 0.85;
    out[offset + c] = v;
  }
}
