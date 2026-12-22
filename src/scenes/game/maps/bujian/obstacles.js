import { pushCircleAABBs } from '../push';
import { pushCircles } from '../kit/block';
import { pushStoneGate } from '../kit/stoneGate';
import { pushInside } from '../kit/terrain';
import { LINKS } from '../links';
import { chapter } from '../../story/chapter1';
import { getDress } from './dress';
import { edgeOver } from './heightfield';
import { HOUSES, SHRINE } from './layout';

const SOUTH_GATE = LINKS.bujian.leave.find((g) => g.kind === 'gate');

/**
 * 北口竹栏横满路心那条缝，两头伸进土坎里。缝外的坡本身就走不上去。
 * 仙使那场过了才撤。
 */
const NORTH_FENCE = { x: 0, z: -29.2, hw: 5.2, hd: 0.5 };

export function resolvePlayerObstacles(px, pz) {
  const boxes = [
    ...HOUSES.map((h) => ({ x: h.x, z: h.z, hw: h.w / 2, hd: h.d / 2 })),
    { x: 2.8, z: -4.2, hw: 0.55, hd: 0.55 },
    { x: SHRINE.x, z: SHRINE.z, hw: SHRINE.w / 2, hd: SHRINE.d / 2 },
  ];
  if (chapter.beat !== 'rite' && chapter.beat !== 'envoy') boxes.push(NORTH_FENCE);
  const wall = pushCircleAABBs(px, pz, 0.34, boxes);
  const tree = pushCircles(wall.x, wall.z, 0.34, getDress().grid);
  const rim = pushInside(edgeOver, tree, 0.4);
  const gate = SOUTH_GATE ? pushStoneGate(rim, SOUTH_GATE) : rim;
  return {
    x: gate.x,
    z: gate.z,
    nx: gate.hit ? gate.nx : rim.hit ? rim.nx : tree.hit ? tree.nx : wall.nx,
    nz: gate.hit ? gate.nz : rim.hit ? rim.nz : tree.hit ? tree.nz : wall.nz,
    hit: wall.hit || tree.hit || rim.hit || gate.hit,
  };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}

export { HOUSES } from './layout';
