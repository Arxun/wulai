import { valueNoise2 } from '../../../../lib/math/noise';
import { hash3 } from '../../../../lib/math/random';
import { dressMap } from '../kit/dress';
import { meadowPoints } from '../kit/place';
import { lin, mixInto } from '../kit/paint';
import { ringPins, smoothstep } from '../kit/terrain';
import { GLADE, HALF, SPAWN, edgeOver, terrainHeight, trailZ } from './heightfield';
import { HERB, NEEDLE, SPOTS } from './layout';

const AVOID = [
  { x: -15.4, z: 0.7, r: 2.6 },
  { x: SPAWN[0], z: SPAWN[1], r: 2 },
  { x: HERB.x, z: HERB.z, r: 1.6 },
  { x: NEEDLE.x, z: NEEDLE.z, r: 1.3 },
  { x: 9, z: 0, r: 1.6 },
  ...SPOTS.map(([, x, z]) => ({ x, z, r: 1.2 })),
];

/** 空地里、离岔路多远。出了空地边线算 0，什么都不放。 */
function inGlade(x, z) {
  if (edgeOver(x, z) > -0.9) return 0;
  return Math.max(0, Math.abs(z - trailZ(x)) - 1.9);
}

/** 走不到的那一圈山壁：贴着边线的十来米，再远就是雾，不用种。 */
function onRim(x, z) {
  const o = edgeOver(x, z);
  return o > 1.6 && o < 13 ? o : 0;
}

/** 石坎脚下：边线外一两步。 */
function onBank(x, z) {
  const o = edgeOver(x, z);
  return o > 0.5 && o < 4.5 ? 9 : 0;
}

/** 西头豁口：石头别堵在路上。 */
function atMouth(x, z) {
  return x < -6 && Math.abs(z - trailZ(x)) < 3.8;
}

const RIM = { half: HALF + 12, edge: 0, maxSlope: 2, minClear: 1, avoid: [] };

export function getDress() {
  return dressMap('yudao-east', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: inGlade,
    avoid: AVOID,
    layers: [
      { kind: 'pine', count: 4, seed: 301, minClear: 2.4, maxSlope: 0.7 },
      { kind: 'fir', count: 5, seed: 311, minClear: 2.2, maxSlope: 0.7 },
      { kind: 'maple', count: 5, seed: 312, minClear: 1.8, maxSlope: 0.7 },
      { kind: 'bush', count: 10, seed: 302, minClear: 1.2, maxSlope: 0.8 },
      { kind: 'fern', count: 18, seed: 303, minClear: 0.6, maxSlope: 0.9 },
      { kind: 'grass', count: 22, seed: 304, minClear: 0.4, maxSlope: 0.7 },
      { kind: 'rock', count: 9, seed: 305, minClear: 1.1, maxSlope: 0.9 },
      { kind: 'moss', count: 10, seed: 306, minClear: 0.5, maxSlope: 0.9 },
      { kind: 'flower', count: 14, seed: 307, minClear: 0.5, maxSlope: 0.6 },
      { kind: 'mushroom', count: 6, seed: 308, minClear: 0.5, maxSlope: 0.6 },
      { kind: 'roots', count: 4, seed: 309, minClear: 1.2, maxSlope: 0.7 },
      { kind: 'deadTree', count: 2, seed: 310, minClear: 1.8, maxSlope: 0.6 },
      { kind: 'clover', count: 14, seed: 313, minClear: 0.4, maxSlope: 0.5 },
      { kind: 'leafPile', count: 12, seed: 314, minClear: 0.7, maxSlope: 0.6 },
      // 走不到的一圈：石坎脚下的乱石，山壁上的杉林
      { kind: 'conifer', count: 60, seed: 321, clearAt: onRim, ...RIM },
      { kind: 'broadleaf', count: 8, seed: 323, clearAt: onRim, ...RIM },
      { kind: 'thorn', count: 10, seed: 324, clearAt: onBank, ...RIM },
    ],
    pins: [
      // 掉松针的老松，就在松针热点后面
      { kind: 'ancientPine', x: -3.7, z: 5.3, s: 1.0, rot: 0.2 },
      { kind: 'ancientPine', x: 8.4, z: -6.2, s: 0.92, rot: 1.4 },
      { kind: 'hollowStump', x: -6.8, z: -6.0, rot: 0.4 },
      { kind: 'fallenLog', x: 6.4, z: 7.4, rot: 0.5 },
      // 石坎：沿边线一圈大石头，豁口留空
      ...ringPins(GLADE, { kind: 'boulder', count: 20, seed: 41, out: [0.9, 2.0], size: [1.0, 1.9], skip: atMouth }),
      ...ringPins(GLADE, { kind: 'rock', count: 18, seed: 43, out: [0.2, 1.1], size: [1.1, 2.2], skip: atMouth }),
      ...ringPins(GLADE, { kind: 'fern', count: 16, seed: 47, out: [-0.6, 0.6], size: [0.9, 1.3], skip: atMouth }),
      // 东北角用村界外那丛 Blender 竹子收边。一丛就有四米宽，少摆几丛。
      ...ringPins(GLADE, { kind: 'bamboo', count: 4, seed: 53, out: [1.4, 2.6], size: [0.92, 1.12], from: 0.25, to: 1.15 }),
    ],
  });
}

let meadow = null;

/** 成片的草：路两边到石坎脚下，车前草周围留空，看得见药。 */
export function getMeadow() {
  if (!meadow) {
    meadow = meadowPoints({
      count: 2200,
      seed: 331,
      heightAt: terrainHeight,
      pick: (rnd) => [(rnd() * 2 - 1) * 18.5, (rnd() * 2 - 1) * 16.5],
      allow: (x, z) => {
        const o = edgeOver(x, z);
        if (o > 2.2 || Math.hypot(x - HERB.x, z - HERB.z) < 0.9) return 0;
        return smoothstep(1.6, 3.4, Math.abs(z - trailZ(x))) * (o > 0 ? 0.45 : 1);
      },
    });
  }
  return meadow;
}

const GRASS = lin('#55624c');
const ROCKY = lin('#6a6560');
const PATH = lin('#5e584e');
const SOIL = lin('#5a5443');
const LITTER = lin('#6b5a40');
const CRAG = lin('#5c5a55');
const MOSSY = lin('#44523a');

/** 草地上有落叶斑，路边是踩实的土，路沿毛一点；石坎和山壁是夹着苔的石色。 */
export function groundPaint(x, z, _y, slope, out, offset) {
  const off = Math.abs(z - trailZ(x));
  const over = edgeOver(x, z);
  const n = valueNoise2(x * 0.33 + 20, z * 0.33 + 20, 5);
  out[offset] = GRASS[0];
  out[offset + 1] = GRASS[1];
  out[offset + 2] = GRASS[2];
  mixInto(out, offset, LITTER, smoothstep(0.56, 0.78, n) * 0.6);
  mixInto(out, offset, ROCKY, slope * 1.35);
  // 岔路走到东头就淡进草里，不顶着石坎
  const fade = x > 0 ? 1 - smoothstep(-3.2, -0.8, over) : 1;
  mixInto(out, offset, SOIL, (1 - smoothstep(2.4, 4.2, off + n * 0.8)) * 0.6 * fade);
  mixInto(out, offset, PATH, (1 - smoothstep(1.7, 2.9, off + (n - 0.5) * 0.9)) * fade);
  if (over > -0.4) {
    mixInto(out, offset, CRAG, smoothstep(-0.4, 0.9, over) * 0.85);
    mixInto(out, offset, MOSSY, smoothstep(0.5, 0.8, valueNoise2(x * 0.5, z * 0.5, 9)) * 0.5 * smoothstep(0, 2, over));
  }
  const shade = 0.9 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.16;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
}
