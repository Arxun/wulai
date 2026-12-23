import { ridgeDress } from '../kit/ridgeDress';
import { HALF, PAD, edgeOver, pathDist, terrainHeight } from './heightfield';
import { ASK, EDGE, FRONT } from './layout';
import { LINKS } from '../links';

const south = LINKS['ch4-qingshan'].leave.find((g) => g.to === 'ch4-tingfeng');

const packed = ridgeDress('ch4-qingshan', {
  half: HALF,
  heightAt: terrainHeight,
  edgeOver,
  pathDist,
  seed: 450,
  avoid: [
    { x: south.x, z: south.z, r: 3 },
    { x: FRONT.x, z: FRONT.z, r: 2.4 },
    { x: ASK.x, z: ASK.z, r: 4.2 },
    { x: EDGE.x, z: EDGE.z, r: 2.2 },
    { x: 0, z: 58, r: 2.6 },
    { x: PAD.x, z: PAD.z, r: 16 },
  ],
  blockMeadow: (x, z) => Math.hypot((x - PAD.x) / PAD.rx, (z - PAD.z) / PAD.rz) < 1.02,
});

export function getDress() {
  return packed.dress;
}
export function getMeadow() {
  return packed.meadow;
}
export const groundPaint = packed.groundPaint;
