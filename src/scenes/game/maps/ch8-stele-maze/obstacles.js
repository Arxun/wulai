import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { OBSTACLES, mazeWallBoxes } from './layout';
import { edgeOver, terrainHeight } from './heightfield';
import { buildWallAndBuildingCameraObbs } from '../kit/cameraObbs';
import { closedBloodGateBoxes } from './bloodGates';

const WALLS = OBSTACLES.boxes;

/** 空间哈希分桶（8m 格）加速碑墙 OBB 查询：玩家与迷宫鬼怪共用，避免全表扫描。 */
const CELL_BUCKET = 8;
const buckets = new Map();
function keyOf(bx, bz) { return `${bx},${bz}`; }
for (let i = 0; i < WALLS.length; i++) {
  const b = WALLS[i];
  const x0 = Math.floor((b.x - b.hw - 1.5) / CELL_BUCKET);
  const x1 = Math.floor((b.x + b.hw + 1.5) / CELL_BUCKET);
  const z0 = Math.floor((b.z - b.hd - 1.5) / CELL_BUCKET);
  const z1 = Math.floor((b.z + b.hd + 1.5) / CELL_BUCKET);
  for (let bx = x0; bx <= x1; bx++) {
    for (let bz = z0; bz <= z1; bz++) {
      const k = keyOf(bx, bz);
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(b);
    }
  }
}

export function wallsNear(px, pz) {
  return buckets.get(keyOf(Math.floor(px / CELL_BUCKET), Math.floor(pz / CELL_BUCKET))) || [];
}

export function resolvePlayerObstacles(px, pz) {
  // 只查附近格子的墙段（最多跨两格，检查 2 遍防止交界处漏推）
  let x = px;
  let z = pz;
  let hit = false;
  for (let pass = 0; pass < 2; pass++) {
    const near = [];
    const cx = Math.floor(x / CELL_BUCKET);
    const cz = Math.floor(z / CELL_BUCKET);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = buckets.get(keyOf(cx + dx, cz + dz));
        if (list) near.push(...list);
      }
    }
    for (const b of closedBloodGateBoxes()) near.push(b); // 血纹碑门关闭期动态碰撞（开启后自动撤出）
    const r = pushCircleOBBs(x, z, 0.34, near);
    x = r.x;
    z = r.z;
    if (r.hit) hit = true;
  }
  const rim = pushInside(edgeOver, { x, z }, -0.25);
  return {
    x: rim.x,
    z: rim.z,
    nx: rim.nx || 0,
    nz: rim.nz || 0,
    hit: hit || rim.hit,
  };
}

/** 供本图 Director 每帧推挤鬼怪不穿碑墙（空间哈希 O(1) 邻域查询）。 */
export function pushMonsterOutOfWalls(mx, mz, radius = 0.55) {
  const cx = Math.floor(mx / CELL_BUCKET);
  const cz = Math.floor(mz / CELL_BUCKET);
  const near = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const list = buckets.get(keyOf(cx + dx, cz + dz));
      if (list) for (const b of list) if (!near.includes(b)) near.push(b);
    }
  }
  for (const b of closedBloodGateBoxes()) near.push(b);
  const r = pushCircleOBBs(mx, mz, radius, near);
  return { x: r.x, z: r.z, hit: r.hit };
}

let _camObbs = null;
/** 相机防穿墙：只收迷宫连续碑墙（真实高 2.05~3.3m 区间取 3.1m，高俯视角不被矮碑乱拉）；宝箱/拓片圆碰撞与门柱另由透视窗处理 */
export function cameraObstacles() {
  if (!_camObbs) {
    _camObbs = buildWallAndBuildingCameraObbs({
      walls: mazeWallBoxes,
      groundYAt: terrainHeight,
      wallHeight: 3.1,
    });
  }
  return _camObbs;
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
