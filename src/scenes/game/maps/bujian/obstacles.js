import { pushCircleAABBs, pushCircleOBBs } from '../push';
import { gridCircles, pushCircles } from '../kit/block';
import { pushStoneGate } from '../kit/stoneGate';
import { pushInside } from '../kit/terrain';
import { LINKS } from '../links';
import { canEnterEdge, canLeaveVillage } from '../../story/chapter1';
import { getDress } from './dress';
import { edgeOver, terrainHeight } from './heightfield';
import { buildWallAndBuildingCameraObbs } from '../kit/cameraObbs';
import { CUSTOM_SOLIDS, EXTRA_BUILDINGS, EXTRA_PROPS, HOUSES, SHRINE } from './layout';
import { BACKSTOP_BOX, EDGE_DOOR_BOX, PERMA_FENCE_BOXES, TRAIL_DOOR_BOX } from './gatePlan';

const SOUTH_GATE = LINKS.bujian.leave.find((g) => g.kind === 'gate');

const EXTRA_OBB = [
  ...EXTRA_BUILDINGS.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw, hw: b.hw, hd: b.hd })),
  ...CUSTOM_SOLIDS,
];
const EXTRA_GRID = gridCircles(EXTRA_PROPS.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block })));

export function resolvePlayerObstacles(px, pz) {
  const boxes = [
    ...HOUSES.map((h) => ({ x: h.x, z: h.z, hw: h.w / 2, hd: h.d / 2 })),
    { x: 2.8, z: -4.2, hw: 0.55, hd: 0.55 },
    { x: SHRINE.x, z: SHRINE.z, hw: SHRINE.w / 2, hd: SHRINE.d / 2 },
  ];
  // 北口双车道：常驻左右外栏、中央分流栏、门后乱石（均有同尺寸可见模型）；门板按各自门控开关
  boxes.push(...PERMA_FENCE_BOXES, BACKSTOP_BOX);
  if (!canEnterEdge()) boxes.push(EDGE_DOOR_BOX);
  if (!canLeaveVillage()) boxes.push(TRAIL_DOOR_BOX);
  const wall = pushCircleAABBs(px, pz, 0.34, boxes);
  const extraWall = pushCircleOBBs(wall.x, wall.z, 0.34, EXTRA_OBB);
  const tree = pushCircles(extraWall.x, extraWall.z, 0.34, getDress().grid);
  const extraTree = pushCircles(tree.x, tree.z, 0.34, EXTRA_GRID);
  const rim = pushInside(edgeOver, extraTree, 0.4);
  const gate = SOUTH_GATE ? pushStoneGate(rim, SOUTH_GATE) : rim;
  const lastNormal = gate.hit ? gate : rim.hit ? rim : extraTree.hit ? extraTree : tree.hit ? tree : extraWall.hit ? extraWall : wall;
  return {
    x: gate.x,
    z: gate.z,
    nx: lastNormal.nx,
    nz: lastNormal.nz,
    hit: wall.hit || extraWall.hit || tree.hit || extraTree.hit || rim.hit || gate.hit,
  };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}

let _camObbs = null;
/** 相机防穿墙：不见村民宅、祠堂、粮仓库体（与步行碰撞同源房体盒；摊位、缝补摊小件不挡镜头） */
export function cameraObstacles() {
  if (!_camObbs) {
    const buildings = [
      ...HOUSES.map((h) => ({ x: h.x, z: h.z, yaw: 0, hw: h.w / 2, hd: h.d / 2 })),
      { x: SHRINE.x, z: SHRINE.z, yaw: 0, hw: SHRINE.w / 2, hd: SHRINE.d / 2 },
      ...EXTRA_BUILDINGS.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw || 0, hw: b.hw, hd: b.hd })),
    ];
    _camObbs = buildWallAndBuildingCameraObbs({ buildings, groundYAt: terrainHeight, buildingHeight: 5.8 });
  }
  return _camObbs;
}

export { HOUSES } from './layout';
