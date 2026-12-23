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
    { x: pathX(22.6), z: 22.6, r: 3.4 },
    { x: pathX(22.6) + 5.2, z: 22.4, r: 2.2 },
  ],
  pins: [
    { kind: 'boulder', x: pathX(25.1) - 2.25, z: 25.1, s: 1.05, rot: 0.35 },
    { kind: 'rock', x: pathX(22.8) - 0.45, z: 22.8, s: 1.3, rot: 0.8 },
    { kind: 'rock', x: pathX(22.2) + 0.35, z: 22.2, s: 1.1, rot: 1.9 },
    { kind: 'boulder', x: pathX(20.4) - 2.2, z: 20.4, s: 1.0, rot: 2.1 },
    { kind: 'boulder', x: pathX(22.6) + 7.55, z: 23.4, s: 1.2, rot: 0.55 },
  ],
});

export function getDress() {
  return packed.dress;
}
export function getMeadow() {
  return packed.meadow;
}
export const groundPaint = packed.groundPaint;
