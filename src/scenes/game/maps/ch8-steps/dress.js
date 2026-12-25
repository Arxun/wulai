import * as THREE from 'three';
import { valueNoise2 } from '../../../../lib/math/noise';
import { edgeOver } from './heightfield';

const c = new THREE.Color();
const cStone = new THREE.Color('#35353e');
const cLight = new THREE.Color('#464752');
const cRim = new THREE.Color('#55222c');
const cBed = new THREE.Color('#21050b');

export function stepsPaint(x, z, _y, slope, out, offset) {
  const n = valueNoise2(x * 0.35, z * 0.35, 852);
  const over = edgeOver(x, z);
  if (over > 0.5) {
    c.copy(cBed);
  } else {
    c.copy(cStone).lerp(cLight, n);
    c.lerp(cRim, Math.max(0, 1 - Math.max(0, -over) / 1.6) * 0.5 + Math.min(1, slope) * 0.15);
  }
  out[offset] = c.r;
  out[offset + 1] = c.g;
  out[offset + 2] = c.b;
}
