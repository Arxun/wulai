import { hasSu7 } from '../../story/ride';
import { SPAWN, terrainHeight } from './heightfield';
import { blockersNear } from './props';

/** 与 GameScene / Su7CarPlacement 共用同一组摆放参数 */
export const SU7_SPAWN = {
  x: SPAWN[0] + 5,
  z: SPAWN[1] + 0.8,
  sink: 0.06,
  rotationY: Math.PI * 0.85,
  scale: 1,
  halfWidth: 1.12,
  halfLength: 2.45,
};

export const PLAYER_COLLIDE_R = 0.42;

function su7ObstacleAt(x, z, rotY) {
  return {
    kind: 'obb',
    x,
    z,
    rotY,
    halfW: SU7_SPAWN.halfWidth * SU7_SPAWN.scale,
    halfL: SU7_SPAWN.halfLength * SU7_SPAWN.scale,
  };
}

function resolveCircleOBB(px, pz, ob, radius = PLAYER_COLLIDE_R) {
  const cos = Math.cos(ob.rotY);
  const sin = Math.sin(ob.rotY);
  const dx = px - ob.x;
  const dz = pz - ob.z;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const { halfW, halfL } = ob;
  const cx = Math.max(-halfW, Math.min(halfW, lx));
  const cz = Math.max(-halfL, Math.min(halfL, lz));
  let qx = lx - cx;
  let qz = lz - cz;
  let distSq = qx * qx + qz * qz;
  const r = radius;

  if (distSq > r * r - 1e-8) {
    return { x: px, z: pz, nx: 0, nz: 0, hit: false };
  }

  let nx;
  let nz;
  if (distSq < 1e-10) {
    const penX = halfW + r - Math.abs(lx);
    const penZ = halfL + r - Math.abs(lz);
    if (penX < penZ) {
      qx = Math.sign(lx || 1) * (halfW + r);
      qz = lz;
      nx = Math.sign(lx || 1);
      nz = 0;
    } else {
      qx = lx;
      qz = Math.sign(lz || 1) * (halfL + r);
      nx = 0;
      nz = Math.sign(lz || 1);
    }
  } else {
    const dist = Math.sqrt(distSq);
    const push = r - dist;
    nx = qx / dist;
    nz = qz / dist;
    qx = lx + nx * push;
    qz = lz + nz * push;
  }

  const wx = ob.x + qx * cos + qz * sin;
  const wz = ob.z - qx * sin + qz * cos;
  const wnx = nx * cos - nz * sin;
  const wnz = nx * sin + nz * cos;
  return { x: wx, z: wz, nx: wnx, nz: wnz, hit: true };
}

/** @param {{ ignoreSu7?: boolean, car?: { carX: number, carZ: number, carYaw: number } }} [opts] */
export function resolvePlayerObstacles(px, pz, opts = {}) {
  const obstacles = [];
  if (!opts.ignoreSu7 && (opts.car || hasSu7())) {
    const car = opts.car ?? {
      carX: SU7_SPAWN.x,
      carZ: SU7_SPAWN.z,
      carYaw: SU7_SPAWN.rotationY,
    };
    obstacles.push(su7ObstacleAt(car.carX, car.carZ, car.carYaw));
  }
  let x = px;
  let z = pz;
  let nx = 0;
  let nz = 0;
  let hit = false;
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    for (const ob of obstacles) {
      const r = resolveCircleOBB(x, z, ob);
      if (r.hit) {
        x = r.x;
        z = r.z;
        nx = r.nx;
        nz = r.nz;
        hit = true;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { x, z, nx, nz, hit };
}

/**
 * 开车时把车从树和石头里推出来。只在车上用，走路仍可穿过林子。
 * 圆被车身顶开多少，车就往反方向让多少。
 */
export function resolveDriveBlockers(px, pz, yaw) {
  const halfW = SU7_SPAWN.halfWidth * (SU7_SPAWN.scale || 1);
  const halfL = SU7_SPAWN.halfLength * (SU7_SPAWN.scale || 1);
  const ob = { x: px, z: pz, rotY: yaw, halfW, halfL };
  let x = px;
  let z = pz;
  let nx = 0;
  let nz = 0;
  let hit = false;
  for (let iter = 0; iter < 3; iter++) {
    ob.x = x;
    ob.z = z;
    const near = blockersNear(x, z);
    let moved = false;
    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      const r = resolveCircleOBB(b.x, b.z, ob, b.r);
      if (!r.hit) continue;
      x -= r.x - b.x;
      z -= r.z - b.z;
      nx = -r.nx;
      nz = -r.nz;
      hit = true;
      moved = true;
      ob.x = x;
      ob.z = z;
    }
    if (!moved) break;
  }
  return { x, z, nx, nz, hit };
}

export function su7GroundY() {
  return terrainHeight(SU7_SPAWN.x, SU7_SPAWN.z) - SU7_SPAWN.sink;
}
