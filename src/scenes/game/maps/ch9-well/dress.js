import * as THREE from 'three';
import { valueNoise2 } from '../../../../lib/math/noise';
import { edgeOver } from './heightfield';

const c = new THREE.Color();
const cStone = new THREE.Color('#3f565b');
const cStoneDark = new THREE.Color('#2f4347');
const cMoss = new THREE.Color('#3d5a45');
const cLeaf = new THREE.Color('#6e5238');
const cNeedle = new THREE.Color('#6b6242');

function put(out, offset) {
  out[offset] = c.r; out[offset + 1] = c.g; out[offset + 2] = c.b;
}

export function nightWellPaint(x, z, _y, _slope, out, offset) {
  const over = edgeOver(x, z);
  const n = valueNoise2(x * 0.5, z * 0.5, 419);
  const n2 = valueNoise2(x * 1.5, z * 1.5, 733);
  c.copy(cStoneDark).lerp(cStone, n * 0.85);

  // 苔藓斑与湿水洼（祖井庭院青苔湿石板特征）
  const m = valueNoise2(x * 0.22, z * 0.22, 901);
  if (m > 0.62) c.lerp(cMoss, Math.min(0.75, (m - 0.62) * 2.4));
  if (over > -1.6) c.multiplyScalar(0.86);

  c.multiplyScalar(0.92 + n2 * 0.16);
  put(out, offset);
}
