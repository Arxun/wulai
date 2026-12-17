import * as THREE from 'three';
import { hash3 } from '../../../../lib/math/random';

/**
 * 地面着色。一张图选一种，顶点色一次写完。
 * 雪、冰川、熔岩、血海先备在这里，写到那一程再铺到那张图上。
 */
const c = new THREE.Color();
const low = new THREE.Color();
const high = new THREE.Color();
const path = new THREE.Color();

function put(out, offset) {
  out[offset] = c.r;
  out[offset + 1] = c.g;
  out[offset + 2] = c.b;
}

function shade(x, z) {
  return 0.9 + hash3(Math.floor(x * 2), Math.floor(z * 2), 1, 4) * 0.16;
}

function ribbon(x, z, slope, pathHalf, lowHex, highHex, pathHex) {
  const on = Math.abs(x) < pathHalf;
  c.copy(on ? path.set(pathHex) : low.set(lowHex));
  if (!on) c.lerp(high.set(highHex), Math.min(1, slope * 1.35));
  c.multiplyScalar(shade(x, z));
}

function ribbonAt(x, z, slope, pathHalf, lowHex, highHex, pathHex, centerX = 0) {
  const on = Math.abs(x - centerX) < pathHalf;
  c.copy(on ? path.set(pathHex) : low.set(lowHex));
  if (!on) c.lerp(high.set(highHex), Math.min(1, slope * 1.35));
  c.multiplyScalar(shade(x, z));
}

export function paintRainAt(x, z, _y, slope, out, offset, centerX = 0) {
  ribbonAt(x, z, slope, 2.7, '#55624c', '#6a6560', '#5e584e', centerX);
  put(out, offset);
}

export function paintRain(x, z, _y, slope, out, offset) {
  paintRainAt(x, z, _y, slope, out, offset, 0);
}

/** 横向山道（东/西岔路）：路心由 centerZ(x) 给出，用同一套雨天地面色。 */
export function paintRainAcross(x, z, _y, slope, out, offset, centerZ = 0) {
  const on = Math.abs(z - centerZ) < 2.7;
  c.copy(on ? path.set('#5e584e') : low.set('#55624c'));
  if (!on) c.lerp(high.set('#6a6560'), Math.min(1, slope * 1.35));
  c.multiplyScalar(shade(x, z));
  put(out, offset);
}

export function paintStepsAt(x, z, _y, slope, out, offset, centerX = 0) {
  ribbonAt(x, z, slope, 2.5, '#3f4c3c', '#6a6560', '#8b8376', centerX);
  put(out, offset);
}

export function paintSteps(x, z, _y, slope, out, offset) {
  paintStepsAt(x, z, _y, slope, out, offset, 0);
}

export function paintVillage(x, z, _y, slope, out, offset) {
  ribbon(x, z, slope, 2.3, '#6a7a48', '#7a7268', '#8d734f');
  put(out, offset);
}

export function paintSnow(x, z, y, slope, out, offset) {
  c.set('#d5dee4');
  c.lerp(low.set('#8e98a0'), Math.min(1, slope * 1.2));
  c.lerp(high.set('#eef3f4'), Math.min(1, Math.max(0, y) * 0.08));
  c.multiplyScalar(shade(x, z));
  put(out, offset);
}

export function paintGlacier(x, z, _y, slope, out, offset) {
  c.set('#b7d4d2');
  c.lerp(low.set('#6e8e96'), Math.min(1, slope));
  c.multiplyScalar(shade(x, z));
  put(out, offset);
}

export function paintLava(x, z, _y, slope, out, offset) {
  c.set('#3a2824');
  c.lerp(low.set('#8a341c'), (1 - Math.min(1, slope)) * 0.85);
  c.multiplyScalar(shade(x, z));
  put(out, offset);
}

export function paintBlood(x, z, _y, slope, out, offset) {
  c.set('#4a1822');
  c.lerp(low.set('#7a2430'), 1 - Math.min(1, slope));
  c.multiplyScalar(shade(x, z));
  put(out, offset);
}

export function paintDesert(x, z, _y, slope, out, offset) {
  c.set('#c4a36a');
  c.lerp(low.set('#8a6844'), Math.min(1, slope));
  c.multiplyScalar(shade(x, z));
  put(out, offset);
}

export function paintSwamp(x, z, _y, slope, out, offset) {
  c.set('#3e4a32');
  c.lerp(low.set('#2a3024'), Math.min(1, slope));
  c.multiplyScalar(shade(x, z));
  put(out, offset);
}

export function paintCoast(x, z, _y, slope, out, offset) {
  c.set('#d8c8a4');
  c.lerp(low.set('#7a9aa4'), Math.min(1, slope * 0.8));
  c.multiplyScalar(shade(x, z));
  put(out, offset);
}

export function paintRuin(x, z, _y, slope, out, offset) {
  c.set('#8a8478');
  c.lerp(low.set('#5c584e'), Math.min(1, slope));
  c.multiplyScalar(shade(x, z));
  put(out, offset);
}

export const GROUND = {
  rain: paintRain,
  steps: paintSteps,
  village: paintVillage,
  snow: paintSnow,
  glacier: paintGlacier,
  lava: paintLava,
  blood: paintBlood,
  desert: paintDesert,
  swamp: paintSwamp,
  coast: paintCoast,
  ruin: paintRuin,
};

/** 每种地面建议搭配的素材。地图按自己的面积再改数量。 */
export const BIOME_LAYERS = {
  rain: ['pine', 'birch', 'bush', 'fern', 'mushroom', 'fallenLog', 'stump', 'rock', 'moss', 'grass', 'leafPile', 'insect'],
  steps: ['conifer', 'ancientPine', 'pine', 'deadTree', 'stump', 'fallenLog', 'fern', 'bush', 'rock', 'moss', 'grass'],
  village: ['pine', 'broadleaf', 'bush', 'flower', 'grass', 'fence', 'hay', 'vegPatch', 'chicken', 'beast', 'rock'],
  snow: ['conifer', 'snowRock', 'snowBush', 'dryGrass'],
  glacier: ['iceRock', 'iceSpike', 'snowRock'],
  lava: ['lavaRock', 'ore', 'boulder'],
  blood: ['bloodTuft', 'rock'],
  desert: ['cactus', 'deadTree', 'rock'],
  swamp: ['deadTree', 'reed', 'mushroom', 'roots'],
  coast: ['palm', 'rock', 'driftwood', 'shell'],
  ruin: ['ruinPillar', 'cairn', 'milestone', 'rock'],
};
