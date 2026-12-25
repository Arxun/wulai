import * as THREE from 'three';
import { valueNoise2 } from '../../../../lib/math/noise';
import { edgeOver } from './heightfield';

const c = new THREE.Color();
const cPathA = new THREE.Color('#34333a');
const cPathB = new THREE.Color('#44424a');
const cBoneAsh = new THREE.Color('#5a5654');
const cWetRed = new THREE.Color('#4b1822');
const cBed = new THREE.Color('#1f050a');

/** 骨道浅滩地面：湿灰石色混少量灰白垩骨粉质感斑驳，无绿苔。 */
export function mazePaint(x, z, _y, slope, out, offset) {
  const n = valueNoise2(x * 0.45, z * 0.45, 845);
  const n2 = valueNoise2(x * 1.7, z * 1.7, 846);
  const over = edgeOver(x, z);
  if (over > 0.4) {
    c.copy(cBed);
  } else {
    c.copy(cPathA).lerp(cPathB, n);
    if (n2 > 0.66) c.lerp(cBoneAsh, (n2 - 0.66) * 1.4);
    c.lerp(cWetRed, Math.max(0, 1 - Math.max(0, -over) / 1.5) * 0.4 + Math.min(1, slope) * 0.1);
  }
  out[offset] = c.r;
  out[offset + 1] = c.g;
  out[offset + 2] = c.b;
}
