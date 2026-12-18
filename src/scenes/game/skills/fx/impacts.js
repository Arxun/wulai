import * as THREE from 'three';
import { surfaceHeight } from '../../maps/ground';
import { weaponPalette } from './fxKit';

/**
 * 砸在地上的那一下：落点留在世界里，不跟着人走。
 * 招式特效在刃落地的那一帧调 spawnImpact，ImpactFx 每帧读这张表来画。
 */

export const IMPACT_SLOTS = 4;
export const IMPACT_SPIKES = 9;

/**
 *   chop   劈：前方一小片裂纹
 *   slam   下砸：一整圈
 *   burst  崩击：往前炸开的扇面，带一排石刺
 *   gust   旋：只有一圈气浪和尘土
 */
export const IMPACT_KINDS = {
  chop: { life: 0.55, radius: 2.0, fan: 1.15, cracks: 15, sparks: 10, dust: 5, rocks: 2, spikes: 0, ring: 0.8, ring2: 0 },
  slam: { life: 0.72, radius: 3.2, fan: 4, cracks: 9, sparks: 14, dust: 8, rocks: 5, spikes: 0, ring: 1, ring2: 0.6 },
  burst: { life: 1.05, radius: 3.7, fan: 1.5, cracks: 18, sparks: 14, dust: 8, rocks: 6, spikes: IMPACT_SPIKES, ring: 1, ring2: 0.7 },
  gust: { life: 0.45, radius: 3.1, fan: 4, cracks: 0, sparks: 0, dust: 8, rocks: 0, spikes: 0, ring: 0.55, ring2: 0 },
};

export const impacts = Array.from({ length: IMPACT_SLOTS }, () => ({
  on: false,
  fresh: false,
  kind: 'chop',
  age: 0,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  power: 1,
  tint: new THREE.Color(),
  hot: new THREE.Color(),
  spikeY: new Float32Array(IMPACT_SPIKES),
}));

let next = 0;

/** 一根石刺相对落点的位置：三路往前排开，越远越晚冒头。 */
export function spikeSpot(i, out) {
  const lane = (i % 3) - 1;
  const row = Math.floor(i / 3);
  const reach = 0.95 + row * 0.85 - Math.abs(lane) * 0.2;
  const angle = lane * (0.44 + row * 0.05);
  out.x = Math.sin(angle) * reach;
  out.z = Math.cos(angle) * reach;
  out.delay = row * 0.065 + Math.abs(lane) * 0.02;
  out.angle = angle;
  out.row = row;
  return out;
}

const spot = { x: 0, z: 0, delay: 0, angle: 0, row: 0 };

/** 在世界坐标 (x, z) 留下一次落地。yaw 是出招的朝向，weapon 决定颜色。 */
export function spawnImpact({ x, z, yaw = 0, kind = 'chop', weapon = '', power = 1 }) {
  const slot = impacts[next];
  next = (next + 1) % IMPACT_SLOTS;
  const palette = weaponPalette(weapon);
  slot.on = true;
  slot.fresh = true;
  slot.kind = Object.hasOwn(IMPACT_KINDS, kind) ? kind : 'chop';
  slot.age = 0;
  slot.x = x;
  slot.z = z;
  slot.y = surfaceHeight(x, z);
  slot.yaw = yaw;
  slot.power = power;
  slot.tint.copy(palette.tint);
  slot.hot.copy(palette.hot);
  if (IMPACT_KINDS[slot.kind].spikes) {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    for (let i = 0; i < IMPACT_SPIKES; i += 1) {
      spikeSpot(i, spot);
      slot.spikeY[i] = surfaceHeight(x + spot.x * cos + spot.z * sin, z - spot.x * sin + spot.z * cos);
    }
  }
  return slot;
}

/** 在人正前方 ahead 米处落地。world 是 combatStore 的 world。 */
export function spawnImpactAhead(world, ahead, options) {
  const yaw = world.yaw || 0;
  return spawnImpact({
    ...options,
    x: world.x + Math.sin(yaw) * ahead,
    z: world.z + Math.cos(yaw) * ahead,
    yaw,
  });
}

export function clearImpacts() {
  for (const slot of impacts) {
    slot.on = false;
    slot.fresh = false;
  }
}
