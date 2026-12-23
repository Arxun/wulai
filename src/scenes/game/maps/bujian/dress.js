import { hash3 } from '../../../../lib/math/random';
import { paintVillage } from '../kit/biomes';
import { dressMap } from '../kit/dress';
import { meadowPoints } from '../kit/place';
import { lin, mixInto } from '../kit/paint';
import { overEdge, smoothstep } from '../kit/terrain';
import { BRIDGE, CREEK_BED, HALF, cleftOver, edgeOver, groundHeight, terrainHeight } from './heightfield';
import { EXTRA_BUILDINGS, EXTRA_PROPS, HOUSES, SHRINE, VILLAGE } from './layout';

const AVOID = [
  { x: 0, z: 12, r: 4 },
  { x: 0, z: 32, r: 3.2 },
  { x: 0, z: -32, r: 3.2 },
  { x: 0, z: -27, r: 2.4 },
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
  { x: BRIDGE.x, z: BRIDGE.z, r: 3.2 },
  { x: SHRINE.x, z: SHRINE.z, r: 7.2 },
  ...HOUSES.map((h) => ({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.62 })),
  ...EXTRA_BUILDINGS.map((b) => ({ x: b.x, z: b.z, r: Math.max(b.hw, b.hd) + 1.0 })),
  ...EXTRA_PROPS.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block + 0.9 })),
];

function lane(x, z, ax, az, bx, bz, half) {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz) || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len)));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t)) - half;
}

function walkClear(x, z) {
  let clear = Math.abs(x) - 2.6;
  clear = Math.min(clear, lane(x, z, -2.2, -4.0, -23.8, -4.2, 1.5));
  for (const house of HOUSES) {
    const doorZ = house.z + house.d / 2 + 0.4;
    clear = Math.min(clear, lane(x, z, 0, doorZ, house.x, doorZ, 1.15));
  }
  clear = Math.min(clear, cleftOver(x, z));
  return Math.max(0, Math.min(clear, CREEK_BED.clear(x, z)));
}

/** 崖顶上的树石：贴过崖面的外沿才摆，离崖脚留出崖面本身的厚度。 */
function onRim(x, z) {
  const o = edgeOver(x, z);
  if (o < 6.5 || o > 17) return 0;
  if (cleftOver(x, z) < 3.4) return 0;
  return o;
}

const RIM = { half: HALF + 8, edge: 0, maxSlope: 2, minClear: 1, avoid: [] };

export function getDress() {
  return dressMap('bujian', {
    half: HALF,
    heightAt: terrainHeight,
    clearAt: walkClear,
    avoid: AVOID,
    layers: [
      { kind: 'pine', count: 6, seed: 401, minClear: 2.4, maxSlope: 0.55 },
      { kind: 'broadleaf', count: 6, seed: 402, minClear: 2.2, maxSlope: 0.5 },
      { kind: 'bush', count: 10, seed: 407, minClear: 1.4, maxSlope: 0.6 },
      { kind: 'rock', count: 8, seed: 403, minClear: 1.3, maxSlope: 0.8 },
      { kind: 'flower', count: 16, seed: 404, minClear: 0.6, maxSlope: 0.5 },
      { kind: 'grass', count: 24, seed: 405, minClear: 0.4, maxSlope: 0.55 },
      { kind: 'clover', count: 12, seed: 406, minClear: 0.4, maxSlope: 0.5 },
      { kind: 'fern', count: 14, seed: 410, minClear: 0.6, maxSlope: 0.7 },
      { kind: 'leafPile', count: 10, seed: 411, minClear: 0.6, maxSlope: 0.6 },
      { kind: 'conifer', count: 48, seed: 412, clearAt: onRim, ...RIM },
      { kind: 'boulder', count: 16, seed: 413, clearAt: onRim, ...RIM },
    ],
    pins: [
      { kind: 'fence', x: -5.0, z: 10.4, rot: 0.5 },
      { kind: 'fence', x: -4.2, z: 9.6, rot: 0.2 },
      { kind: 'fence', x: -5.2, z: -1.6, rot: 1.1 },
      { kind: 'fence', x: -3.8, z: -1.4, rot: 0.7 },
      { kind: 'fence', x: 5.4, z: 4.4, rot: 0.4 },
      { kind: 'fence', x: 6.2, z: 3.6, rot: 1.0 },
      { kind: 'hay', x: -5.2, z: 10.8 },
      { kind: 'hay', x: -3.6, z: -1.0 },
      { kind: 'jar', x: -6.2, z: 10.6 },
      { kind: 'jar', x: 6.4, z: 4.6 },
      { kind: 'crate', x: 6.2, z: -6.2 },
      { kind: 'woodpile', x: -5.6, z: 2.2 },
      { kind: 'millstone', x: 2.6, z: -3.2 },
      { kind: 'lantern', x: -6.0, z: 10.4 },
      { kind: 'vegPatch', x: -5.4, z: -1.0 },
      { kind: 'vegPatch', x: 11.2, z: -4.4 },
      { kind: 'scarecrow', x: 11.0, z: -3.2 },
      { kind: 'rock', x: -17.6, z: -6.4, s: 1.1, rot: 0.4 },
      { kind: 'rock', x: -13.2, z: -2.2, s: 0.9, rot: 1.6 },
      { kind: 'fern', x: -14.2, z: 2.4, s: 1.1, rot: 0.8 },
      { kind: 'moss', x: -16.2, z: 6.5, s: 1.0, rot: 0.2 },
    ],
  });
}

let meadow = null;

export function getMeadow() {
  if (!meadow) {
    meadow = meadowPoints({
      count: 1600,
      seed: 421,
      heightAt: groundHeight,
      pick: (rnd) => [(rnd() * 2 - 1) * 36, (rnd() * 2 - 1) * 30],
      allow: (x, z) => {
        if (edgeOver(x, z) > 1.5 || CREEK_BED.clear(x, z) < 0.4) return 0;
        if (cleftOver(x, z) < 1.4) return 0;
        if (roadMask(x, z) < 0.35) return 0;
        if (Math.hypot(x - SHRINE.x, z - SHRINE.z) < 7.0) return 0;
        for (let i = 0; i < AVOID.length; i++) {
          if (Math.hypot(x - AVOID[i].x, z - AVOID[i].z) < AVOID[i].r) return 0;
        }
        return 0.85;
      },
    });
  }
  return meadow;
}

const BED = lin('#4a524c');
const BANK = lin('#6a6256');

const ROAD = lin('#8a7354');
const ROAD_EDGE = lin('#6f624c');

function roadMask(x, z) {
  let d = Math.abs(x) - 2.15;
  d = Math.min(d, cleftOver(x, z) + 1.2);
  d = Math.min(d, lane(x, z, -2.2, -4.0, -23.8, -4.2, 1.35));
  for (const house of HOUSES) {
    const doorZ = house.z + house.d / 2 + 0.35;
    d = Math.min(d, lane(x, z, 0, doorZ, house.x, doorZ, 1.05));
  }
  return d;
}

export function groundPaint(x, z, y, slope, out, offset) {
  paintVillage(x, z, y, slope, out, offset);
  const road = roadMask(x, z);
  if (road < 0.55) {
    mixInto(out, offset, ROAD, smoothstep(0.55, -0.15, road) * 0.92);
    mixInto(out, offset, ROAD_EDGE, smoothstep(0.55, 0.15, road) * 0.35);
  }
  const wet = Math.min(1, CREEK_BED.wet(x, z) / 0.55);
  mixInto(out, offset, BED, wet * 0.85);
  mixInto(out, offset, BANK, (1 - wet) * smoothstep(0.2, 1.4, CREEK_BED.clear(x, z) < 1.2 ? 1.2 - CREEK_BED.clear(x, z) : 0) * 0.45);
  const shade = 0.9 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.12;
  out[offset] *= shade;
  out[offset + 1] *= shade;
  out[offset + 2] *= shade;
  if (overEdge(x, z, HALF - 4) > 2) {
    out[offset] *= 0.92;
    out[offset + 1] *= 0.93;
    out[offset + 2] *= 0.95;
  }
}
