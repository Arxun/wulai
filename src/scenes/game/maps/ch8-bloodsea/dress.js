import * as THREE from 'three';
import { valueNoise2 } from '../../../../lib/math/noise';
import { edgeOver, terrainHeight } from './heightfield';

/**
 * 地面顶点色（写线性色）：
 * 铁灰湿石 + 暗浊裂纹与潮气，外圈入水处转深暗红泥床。
 * 血海无绿草、无苔、无花，故不用通用 dressMap 撒植被。
 */
const c = new THREE.Color();
const cStoneLow = new THREE.Color('#27272d');
const cStoneHigh = new THREE.Color('#3b3c44');
const cRimWet = new THREE.Color('#462228');
const cCrack = new THREE.Color('#5c1620');
const cBed = new THREE.Color('#23060c');

function put(out, offset) {
  out[offset] = c.r;
  out[offset + 1] = c.g;
  out[offset + 2] = c.b;
}

export function bloodseaPaint(x, z, _y, slope, out, offset) {
  const n = valueNoise2(x * 0.35, z * 0.35, 811);
  const n2 = valueNoise2(x * 1.35, z * 1.35, 419);
  const over = edgeOver(x, z);

  if (over > 0.5) {
    c.copy(cBed).multiplyScalar(0.85 + n * 0.3);
    put(out, offset);
    return;
  }

  c.copy(cStoneLow).lerp(cStoneHigh, Math.min(1, n * 0.75 + n2 * 0.25));
  // 湿石细裂纹带一点暗红水脉（不发光，只是暗红石色）
  const crackLine = Math.abs(Math.sin(x * 1.9 + n * 4.2) * Math.cos(z * 1.7 - n2 * 3.4));
  if (crackLine < 0.045) c.lerp(cCrack, 0.55);
  // 靠近水缘的湿痕暗红反射
  const wetRim = Math.max(0, 1 - Math.max(0, -over) / 1.9);
  c.lerp(cRimWet, wetRim * 0.48 + Math.min(1, slope) * 0.12);
  // 高处坠落裂口石台更暗冷
  if (z > 22) c.multiplyScalar(0.88);
  c.multiplyScalar(0.92 + n2 * 0.16);
  put(out, offset);
}

export { terrainHeight as groundHeightAt, THREE };
