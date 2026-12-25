import * as THREE from 'three';
import { valueNoise2 } from '../../../../lib/math/noise';
import { edgeOver } from './heightfield';

const c = new THREE.Color();
const cStone = new THREE.Color('#58574f');
const cStoneDark = new THREE.Color('#44453e');
const cMoss = new THREE.Color('#3d5a45');
const cLeaf = new THREE.Color('#6e5238');
const cNeedle = new THREE.Color('#6b6242');

function put(out, offset) {
  out[offset] = c.r; out[offset + 1] = c.g; out[offset + 2] = c.b;
}

export function nightPinePaint(x, z, _y, _slope, out, offset) {
  const over = edgeOver(x, z);
  const n = valueNoise2(x * 0.5, z * 0.5, 419);
  const n2 = valueNoise2(x * 1.5, z * 1.5, 733);
  c.copy(cStoneDark).lerp(cStone, n * 0.85);

  // 横向石阶条色差（z 落在 0.5m 一级踏步内时前 0.1m 画踏步立棱深线）与松针土黄
  if (z < 14 && z > -14) {
    const zz = ((z % 0.5) + 0.5) % 0.5;
    if (zz < 0.11) c.multiplyScalar(0.7);
    else c.multiplyScalar(1.05);
  }
  const needle = valueNoise2(x * 1.7, z * 1.7, 331);
  if (needle > 0.78) c.lerp(cNeedle, 0.5);

  c.multiplyScalar(0.92 + n2 * 0.16);
  put(out, offset);
}
