import { ridgeDress } from '../kit/ridgeDress';
import { GULLY_BRIDGE, HALF, edgeOver, pathDist, pathX, terrainHeight } from './heightfield';
import { BROKEN, DECK, STONE, WIND2 } from './layout';
import { LINKS } from '../links';

const south = LINKS['ch4-tingfeng'].leave.find((g) => g.to === 'ch4-luanshi');
const north = LINKS['ch4-tingfeng'].leave.find((g) => g.to === 'ch4-qingshan');

const packed = ridgeDress('ch4-tingfeng', {
  half: HALF,
  heightAt: terrainHeight,
  edgeOver,
  pathDist,
  seed: 430,
  avoid: [
    { x: south.x, z: south.z, r: 3 },
    { x: north.x, z: north.z, r: 3 },
    { x: WIND2.x, z: WIND2.z, r: 1.8 },
    { x: BROKEN.x, z: BROKEN.z, r: 1.8 },
    { x: STONE.x, z: STONE.z, r: 1.6 },
    { x: DECK.x, z: DECK.z, r: 2.4 },
    { x: 0, z: 88, r: 2.6 },
    { x: 0, z: -88, r: 2.6 },
    { x: pathX(12.4) + 11.5, z: 12.4, r: 8.4 },
    { x: -11.2, z: -37.2, r: 2.4 },
    { x: GULLY_BRIDGE.x, z: GULLY_BRIDGE.z, r: 3.2 },
  ],
});

export function getDress() {
  return packed.dress;
}
export function getMeadow() {
  return packed.meadow;
}
export const groundPaint = packed.groundPaint;
