import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { pushCirclesRaw } from '../kit/ch7LayoutTools';
import { GATE_OBSTACLES } from '../ch10SceneData';
import { edgeOver, terrainHeight } from './heightfield';
import { buildMixedCameraObbs } from '../kit/cameraObbs';

const OBB_LIST = GATE_OBSTACLES.boxes;
const CIRCLES = GATE_OBSTACLES.circles;

/** 步行碰撞：真实建筑/石栏/井亭/古碑碰撞 → 外圈边界（深渊/道观外圈不可跌落）。 */
export function resolvePlayerObstacles(px, pz) {
  const p0 = OBB_LIST.length ? pushCircleOBBs(px, pz, 0.34, OBB_LIST) : { x: px, z: pz, hit: false };
  const p1 = CIRCLES.length ? pushCirclesRaw(p0.x, p0.z, 0.34, CIRCLES) : p0;
  const rim = pushInside(edgeOver, { x: p1.x, z: p1.z, hit: false }, -0.25);
  return {
    x: rim.x,
    z: rim.z,
    nx: rim.nx || p1.nx || 0,
    nz: rim.nz || p1.nz || 0,
    hit: Boolean(p0.hit || p1.hit || rim.hit),
  };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}

let _camObbs = null;
/** 相机防穿墙：第十章碰撞以圆与外圈边界为主，boxes 无实体墙盒时返回空数组（不伪造 OBB 误推镜头；遮挡交透视窗） */
export function cameraObstacles() {
  if (!_camObbs) {
    _camObbs = buildMixedCameraObbs(OBB_LIST, { groundYAt: terrainHeight, wallHeight: 3.4, buildingHeight: 4.8 });
  }
  return _camObbs;
}
