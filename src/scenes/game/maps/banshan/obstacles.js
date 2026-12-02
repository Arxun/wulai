import { canLeaveInn } from '../../story/chapter1';
import { pushCircleAABBs } from '../push';
import { roomBlockers } from './furnish';

const WALL = 0.18;

function boxes() {
  const gate = canLeaveInn() ? [] : [{ x: 0, z: 8.15, hw: 1.15, hd: WALL }];
  return [
    { x: -5.9, z: 0.6, hw: WALL, hd: 5.6 },
    { x: 5.9, z: 0.6, hw: WALL, hd: 5.6 },
    { x: 0, z: -4.85, hw: 5.8, hd: WALL },
    { x: -3.6, z: 6.15, hw: 2.2, hd: WALL },
    { x: 3.6, z: 6.15, hw: 2.2, hd: WALL },
    { x: -4.7, z: 8.15, hw: 3.5, hd: WALL },
    { x: 4.7, z: 8.15, hw: 3.5, hd: WALL },
    ...gate,
    ...roomBlockers(),
  ];
}

export function resolvePlayerObstacles(px, pz) {
  return pushCircleAABBs(px, pz, 0.34, boxes());
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
