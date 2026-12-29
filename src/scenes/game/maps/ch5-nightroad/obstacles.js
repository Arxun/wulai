import { pushCircleOBBs } from '../push';
import { paifangPostBoxes, pushOutOfEllipse } from '../kit/ch5Network';
import { moonGateBoxes } from '../ch5UpgradeData';
import { pushInside } from '../kit/terrain';
import { edgeOver, terrainHeight } from './heightfield';
import { buildArchitectureCameraObbs } from '../kit/cameraObbs';
import { ARCHES, BUILDINGS, ENTRANCE_BOARD, POND, PROPS, EXTRA_CIRCLES, EXTRA_OBBS, MOON_GATES } from './layout';

function fixedBoxes() {
  return [
    ...paifangPostBoxes(ARCHES),
    ...moonGateBoxes(MOON_GATES),
    ...EXTRA_OBBS,
    ...BUILDINGS.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw, hw: b.hw, hd: b.hd })),
    { x: ENTRANCE_BOARD.x, z: ENTRANCE_BOARD.z, yaw: ENTRANCE_BOARD.yaw, hw: ENTRANCE_BOARD.w / 2 + 0.1, hd: 0.25 },
  ];
}

const PROP_BLOCKS = [
  ...PROPS.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block })),
  ...EXTRA_CIRCLES.map((c) => ({ x: c.x, z: c.z, r: c.r })),
];

function pushCirclesRaw(px, pz, radius, list) {
  let x = px;
  let z = pz;
  let nx = 0;
  let nz = 0;
  let hit = false;
  for (const c of list) {
    const dx = x - c.x;
    const dz = z - c.z;
    const min = c.r + radius;
    const d = Math.hypot(dx, dz);
    if (d >= min || d < 1e-4) continue;
    const k = (min - d) / d;
    x += dx * k;
    z += dz * k;
    nx = dx / d;
    nz = dz / d;
    hit = true;
  }
  return { x, z, nx, nz, hit };
}

let _camObbs = null;
/** 相机防穿墙实心盒（缓存一次复用）：封闭楼体 + 月门墩柱 + 牌坊立柱，不含摊棚顶 */
export function cameraObstacles() {
  if (!_camObbs) {
    _camObbs = buildArchitectureCameraObbs({
      buildings: BUILDINGS,
      moonPillarBoxes: moonGateBoxes(MOON_GATES),
      paifangPostBoxes: paifangPostBoxes(ARCHES),
      groundYAt: terrainHeight,
    });
  }
  return _camObbs;
}

// 固定障碍盒由 layout 常量静态推导，模块加载时构建一次复用
const FIXED_PLAYER_OBBS = fixedBoxes();

export function resolvePlayerObstacles(px, pz) {
  const p = pushCircleOBBs(px, pz, 0.34, FIXED_PLAYER_OBBS);
  let hit = p.hit;
  let nx = p.nx;
  let nz = p.nz;
  let blocks = pushCirclesRaw(p.x, p.z, 0.34, PROP_BLOCKS);
  if (blocks.hit) { hit = true; nx = blocks.nx; nz = blocks.nz; }
  const pond = pushOutOfEllipse(POND, blocks.x, blocks.z, 0.34);
  if (pond.hit) { hit = true; nx = pond.nx; nz = pond.nz; blocks = { ...blocks, x: pond.x, z: pond.z }; }
  const rim = pushInside(edgeOver, blocks, 0.4);
  if (rim.hit) { hit = true; nx = rim.nx; nz = rim.nz; }
  return { x: rim.x, z: rim.z, nx, nz, hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
