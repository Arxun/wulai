import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { pushCirclesRaw } from '../kit/ch7LayoutTools';
import { edgeOver, terrainHeight } from './heightfield';
import {
  OBSTACLE_BOXES, OBSTACLE_CIRCLES, CORRIDOR_PILLAR_CIRCLES,
  WALL_BOXES, CORRIDOR_WALL_BOXES, SEALED_HALL_BOX, TEA_HOUSE_BOX,
} from './layout';
import { buildWallAndBuildingCameraObbs } from '../kit/cameraObbs';

const BOXES = OBSTACLE_BOXES;
const CIRCLES = [...OBSTACLE_CIRCLES, ...CORRIDOR_PILLAR_CIRCLES];

export function resolvePlayerObstacles(px, pz) {
  const p = pushCircleOBBs(px, pz, 0.34, BOXES);
  let hit = p.hit;
  let nx = p.nx;
  let nz = p.nz;
  const cur = pushCirclesRaw(p.x, p.z, 0.34, CIRCLES);
  if (cur.hit) { hit = true; nx = cur.nx; nz = cur.nz; }
  const rim = pushInside(edgeOver, cur, 0.05);
  if (rim.hit) { hit = true; nx = rim.nx; nz = rim.nz; }
  return { x: rim.x, z: rim.z, nx, nz, hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}

let _camObbs = null;
/** 相机防穿墙：内院围墙、戒律廊墙、封闭戒堂与茶寮房体（院栏、细柱、碑牌不挡镜头） */
export function cameraObstacles() {
  if (!_camObbs) {
    _camObbs = buildWallAndBuildingCameraObbs({
      walls: [...WALL_BOXES, ...CORRIDOR_WALL_BOXES],
      buildings: [SEALED_HALL_BOX, TEA_HOUSE_BOX],
      groundYAt: terrainHeight,
      wallHeight: 4.0,
      buildingHeight: 5.2,
    });
  }
  return _camObbs;
}
