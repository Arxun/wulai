import { ridgeDress } from '../kit/ridgeDress';
import { HALF, edgeOver, pathDist, pathX, terrainHeight } from './heightfield';
import { CARVE, LOOK, SIGN, WIND1 } from './layout';
import { LINKS } from '../links';

const south = LINKS['ch4-luanshi'].leave.find((g) => g.to === 'huangshan');
const north = LINKS['ch4-luanshi'].leave.find((g) => g.to === 'ch4-tingfeng');

const packed = ridgeDress('ch4-luanshi', {
  half: HALF,
  heightAt: terrainHeight,
  edgeOver,
  pathDist,
  seed: 410,
  avoid: [
    { x: south.x, z: south.z, r: 3 },
    { x: north.x, z: north.z, r: 3 },
    { x: LOOK.x, z: LOOK.z, r: 2 },
    { x: WIND1.x, z: WIND1.z, r: 1.8 },
    { x: CARVE.x, z: CARVE.z, r: 1.8 },
    { x: SIGN.x, z: SIGN.z, r: 1.8 },
    { x: 0, z: 108, r: 2.6 },
    { x: 0.1, z: -108, r: 2.6 },
    { x: pathX(34) + 12.5, z: 34, r: 9.4 },
  ],
});

export function getDress() {
  return packed.dress;
}
export function getMeadow() {
  return packed.meadow;
}
export const groundPaint = packed.groundPaint;
