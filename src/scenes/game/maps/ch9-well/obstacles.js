import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { pushCirclesRaw } from '../kit/ch7LayoutTools';
import { OBSTACLES, WALL_BOXES, MOON_WALL_BOXES } from './layout';
import { edgeOver, terrainHeight } from './heightfield';
import { buildWallAndBuildingCameraObbs } from '../kit/cameraObbs';
import { getCh9NpcColliders } from '../../story/chapter9RuntimeData';

const OBBS = OBSTACLES.boxes.filter((b) => b.hw != null);
const CIRCLES = OBSTACLES.boxes.filter((b) => b.r != null && b.r > 0);

export function resolvePlayerObstacles(px, pz) {
  let p = pushCircleOBBs(px, pz, 0.34, OBBS);
  p = pushCirclesRaw(p.x, p.z, 0.34, CIRCLES);
  const npc = getCh9NpcColliders();
  if (npc.length) p = pushCirclesRaw(p.x, p.z, 0.34, npc);
  const rim = pushInside(edgeOver, p, -0.35);
  return { x: rim.x, z: rim.z, nx: rim.nx || 0, nz: rim.nz || 0, hit: Boolean(p.hit || rim.hit) };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}

let _camObbs = null;
/** 相机防穿墙：观后井台 2.65m 高真院墙（自带 h 自动采用真实高度）与月洞墙砖垛 */
export function cameraObstacles() {
  if (!_camObbs) {
    _camObbs = buildWallAndBuildingCameraObbs({
      walls: [...WALL_BOXES, ...MOON_WALL_BOXES],
      groundYAt: terrainHeight,
      wallHeight: 2.7,
    });
  }
  return _camObbs;
}
