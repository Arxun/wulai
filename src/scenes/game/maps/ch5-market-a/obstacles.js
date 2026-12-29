import { pushCircleOBBs } from '../push';
import { paifangPostBoxes } from '../kit/ch5Network';
import { moonGateBoxes } from '../ch5UpgradeData';
import { pushInside } from '../kit/terrain';
import { edgeOver, terrainHeight } from './heightfield';
import { buildArchitectureCameraObbs } from '../kit/cameraObbs';
import {
  ARCHES, BOARD_PLANS, BUILDINGS, PROPS, STALL_PLANS, boardPlace, stallPlace, EXTRA_CIRCLES, EXTRA_OBBS, MOON_GATES } from './layout';

export function stallBoxes() {
  return STALL_PLANS.map((p) => {
    const pos = stallPlace(p);
    return { x: pos.x, z: pos.z, yaw: pos.yaw, hw: 1.6, hd: 1.0 };
  });
}

export function fixedBoxes() {
  return [
    ...paifangPostBoxes(ARCHES),
    ...moonGateBoxes(MOON_GATES),
    ...EXTRA_OBBS,
    ...BUILDINGS.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw, hw: b.hw, hd: b.hd })),
    ...BOARD_PLANS.map((b) => {
      const pos = boardPlace(b);
      return { x: pos.x, z: pos.z, yaw: pos.yaw, hw: (b.w ?? 1.1) / 2 + 0.1, hd: 0.24 };
    }),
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

// 摊位与固定障碍盒均由 layout 常量静态推导，模块加载时构建一次复用，避免每帧重跑 map/flatMap 建几十个盒对象
const PLAYER_OBBS = [...stallBoxes(), ...fixedBoxes()];

export function resolvePlayerObstacles(px, pz) {
  const p = pushCircleOBBs(px, pz, 0.34, PLAYER_OBBS);
  let hit = p.hit;
  let nx = p.nx;
  let nz = p.nz;
  const blocks = pushCirclesRaw(p.x, p.z, 0.34, PROP_BLOCKS);
  if (blocks.hit) { hit = true; nx = blocks.nx; nz = blocks.nz; }
  const rim = pushInside(edgeOver, blocks, 0.4);
  if (rim.hit) { hit = true; nx = rim.nx; nz = rim.nz; }
  return { x: rim.x, z: rim.z, nx, nz, hit };
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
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
