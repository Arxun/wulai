import { canLeaveInn } from '../../story/chapter1';
import { pushCircleAABBs } from '../push';
import { roomBlockers } from './furnish';
import { terrainHeight } from './heightfield';
import { buildWallAndBuildingCameraObbs } from '../kit/cameraObbs';

const WALL = 0.18;

/** 客栈客房四面外墙（前墙分门洞左右两段，保留门洞开口不堵门） */
const INN_OUTER_WALLS = [
  { x: -5.9, z: 0.6, hw: WALL, hd: 5.6 },
  { x: 5.9, z: 0.6, hw: WALL, hd: 5.6 },
  { x: 0, z: -4.85, hw: 5.8, hd: WALL },
  { x: -3.6, z: 6.15, hw: 2.2, hd: WALL },
  { x: 3.6, z: 6.15, hw: 2.2, hd: WALL },
];

function boxes() {
  const gate = canLeaveInn() ? [] : [{ x: 0, z: 8.15, hw: 1.15, hd: WALL }];
  return [
    ...INN_OUTER_WALLS,
    { x: -4.7, z: 8.15, hw: 3.5, hd: WALL },
    { x: 4.7, z: 8.15, hw: 3.5, hd: WALL },
    ...gate,
    { x: 5.0, z: -3.95, hw: 0.18, hd: 0.18 },
    { x: 4.75, z: -3.35, hw: 0.22, hd: 0.22 },
    { x: -3.6, z: 7.25, hw: 0.24, hd: 0.22 },
    { x: 3.15, z: 7.18, hw: 0.2, hd: 0.2 },
    ...roomBlockers(),
  ];
}

export function resolvePlayerObstacles(px, pz) {
  return pushCircleAABBs(px, pz, 0.34, boxes());
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}

const _camCache = { open: null, closed: null };
/** 室内相机防穿墙：只挡四面外墙（高 3.2m）与未开门时的门板，不挡床桌椅家具（家具遮挡交给透视窗） */
export function cameraObstacles() {
  const key = canLeaveInn() ? 'open' : 'closed';
  if (!_camCache[key]) {
    const gate = canLeaveInn() ? [] : [{ x: 0, z: 8.15, hw: 1.15, hd: WALL }];
    _camCache[key] = buildWallAndBuildingCameraObbs({
      walls: [...INN_OUTER_WALLS, ...gate],
      groundYAt: terrainHeight,
      wallHeight: 3.2,
    });
  }
  return _camCache[key];
}
