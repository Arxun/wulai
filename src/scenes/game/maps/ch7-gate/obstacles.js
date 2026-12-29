import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { pushCirclesRaw } from '../kit/ch7LayoutTools';
import { OBSTACLES, BUILD_BOXES, WALL_BOXES, ARCH_BOXES } from './layout';
import { edgeOver, terrainHeight } from './heightfield';
import { buildWallAndBuildingCameraObbs } from '../kit/cameraObbs';

const OBBS = OBSTACLES.boxes.filter((b) => b.hw != null);
const CIRCLES = OBSTACLES.boxes.filter((b) => b.r != null && b.r > 0);

export function resolvePlayerObstacles(px, pz) {
  const p = pushCircleOBBs(px, pz, 0.34, OBBS);
  const c = pushCirclesRaw(p.x, p.z, 0.34, CIRCLES);
  let nx = p.hit ? p.nx : c.nx;
  let nz = p.hit ? p.nz : c.nz;
  const rim = pushInside(edgeOver, c, 0.4);
  if (rim.hit) { nx = rim.nx; nz = rim.nz; }
  return {
    x: rim.x,
    z: rim.z,
    nx,
    nz,
    hit: Boolean(p.hit || c.hit || rim.hit),
  };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}

let _camObbs = null;
/** 相机防穿墙：旧城门城墙、房体与城门楼主体（门洞两侧门垛保留开口、石灯树木路障不挡镜头） */
export function cameraObstacles() {
  if (!_camObbs) {
    _camObbs = buildWallAndBuildingCameraObbs({
      walls: WALL_BOXES,
      buildings: [...BUILD_BOXES, ...ARCH_BOXES.filter((b) => b.tag === 'gatehouse')],
      groundYAt: terrainHeight,
      wallHeight: 4.6,
      buildingHeight: 5.8,
    });
  }
  return _camObbs;
}
