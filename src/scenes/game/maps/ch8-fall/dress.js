import * as THREE from 'three';
import { valueNoise2 } from '../../../../lib/math/noise';
import { edgeOver } from './heightfield';

const c = new THREE.Color();
const cLow = new THREE.Color('#2c2f38');
const cHigh = new THREE.Color('#3f4450');
const cWet = new THREE.Color('#4c242d');
const cBed = new THREE.Color('#21060c');

export function fallPaint(x, z, _y, slope, out, offset) {
  const n = valueNoise2(x * 0.4, z * 0.4, 812);
  const over = edgeOver(x, z);
  if (over > 0.5) {
    c.copy(cBed).multiplyScalar(0.85 + n * 0.3);
  } else {
    c.copy(cLow).lerp(cHigh, n);
    c.lerp(cWet, Math.max(0, 1 - Math.max(0, -over) / 1.8) * 0.45 + Math.min(1, slope) * 0.12);
    if (z > 20) c.multiplyScalar(0.92); // 高处冷铁色更多
  }
  out[offset] = c.r;
  out[offset + 1] = c.g;
  out[offset + 2] = c.b;
}
