import * as THREE from 'three';
import { valueNoise2 } from '../../../../lib/math/noise';
import { edgeOver } from './heightfield';

const c = new THREE.Color();
const cStone = new THREE.Color('#505763');
const cStoneDark = new THREE.Color('#3e444e');
const cMoss = new THREE.Color('#3d5a45');
const cLeaf = new THREE.Color('#6e5238');
const cNeedle = new THREE.Color('#6b6242');

function put(out, offset) {
  out[offset] = c.r; out[offset + 1] = c.g; out[offset + 2] = c.b;
}

export function nightCourtPaint(x, z, _y, _slope, out, offset) {
  const over = edgeOver(x, z);
  const n = valueNoise2(x * 0.5, z * 0.5, 419);
  const n2 = valueNoise2(x * 1.5, z * 1.5, 733);
  c.copy(cStoneDark).lerp(cStone, n * 0.85);

  // 暖褐松针落叶点与木廊前阶沿阴影
  const leaf = valueNoise2(x * 2.4, z * 2.4, 551);
  if (leaf > 0.84) c.lerp(cLeaf, 0.55);
  if (z < -11.5 && x > -2.5 && x < 14.5) c.multiplyScalar(0.86);

  c.multiplyScalar(0.92 + n2 * 0.16);
  put(out, offset);
}
