import { pushCircleOBBs } from '../push';
import { pushCirclesRaw } from './ch7LayoutTools';
import { pushInside } from './terrain';

/**
 * 空间哈希加速的纯数据玩家碰撞器（Node 安全、无每帧分配临时大数组，单例缓存桶列表）。
 * - OBB 与圆碰撞只查目标点周围 3×3 网格桶；
 * - 推挤顺序与已验证原型完全一致：先 OBB/圆 → 再调用方提供的 chasmGuard（深涧硬推回岸） → 再 pushInside(edgeOver, ..., 0.0)；
 * - 玩家半径恒 0.34（与既有测试一致）。
 */
export function createSpatialResolver({ boxes = [], circles = [], edgeOver, chasmGuard = null, hashCell = 8 }) {
  const boxGrid = new Map();
  const circleGrid = new Map();
  const keyOf = (ix, iz) => (ix + 1024) * 4096 + (iz + 1024);

  function insertBox(b, ix0, iz0, ix1, iz1) {
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const k = keyOf(ix, iz);
        let arr = boxGrid.get(k);
        if (!arr) { arr = []; boxGrid.set(k, arr); }
        arr.push(b);
      }
    }
  }

  for (const b of boxes) {
    const c = Math.abs(Math.cos(b.yaw || 0)), s = Math.abs(Math.sin(b.yaw || 0));
    const ex = b.hw * c + b.hd * s + 0.4;
    const ez = b.hw * s + b.hd * c + 0.4;
    const ix0 = Math.floor((b.x - ex) / hashCell), ix1 = Math.floor((b.x + ex) / hashCell);
    const iz0 = Math.floor((b.z - ez) / hashCell), iz1 = Math.floor((b.z + ez) / hashCell);
    insertBox(b, ix0, iz0, ix1, iz1);
  }

  for (const c of circles) {
    const r = c.r + 0.4;
    const ix0 = Math.floor((c.x - r) / hashCell), ix1 = Math.floor((c.x + r) / hashCell);
    const iz0 = Math.floor((c.z - r) / hashCell), iz1 = Math.floor((c.z + r) / hashCell);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const k = keyOf(ix, iz);
        let arr = circleGrid.get(k);
        if (!arr) { arr = []; circleGrid.set(k, arr); }
        arr.push(c);
      }
    }
  }

  // 预分配复用查询缓冲（单线程同步调用安全）
  const nearBoxes = [];
  const nearCircles = [];
  const EMPTY = [];

  let queryStamp = 1;
  const BOX_STAMP = Symbol('qidBox');
  const CIR_STAMP = Symbol('qidCir');

  function collect(ix, iz) {
    nearBoxes.length = 0;
    nearCircles.length = 0;
    const st = queryStamp++;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const k = keyOf(ix + dx, iz + dz);
        const ba = boxGrid.get(k) || EMPTY;
        for (let i = 0; i < ba.length; i++) {
          const b = ba[i];
          if (b[BOX_STAMP] === st) continue;
          b[BOX_STAMP] = st;
          nearBoxes.push(b);
        }
        const ca = circleGrid.get(k) || EMPTY;
        for (let i = 0; i < ca.length; i++) {
          const c = ca[i];
          if (c[CIR_STAMP] === st) continue;
          c[CIR_STAMP] = st;
          nearCircles.push(c);
        }
      }
    }
  }

  function resolvePlayerObstacles(px, pz) {
    const ix = Math.floor(px / hashCell), iz = Math.floor(pz / hashCell);
    collect(ix, iz);
    const ob = pushCircleOBBs(px, pz, 0.34, nearBoxes);
    const cr = pushCirclesRaw(ob.x, ob.z, 0.34, nearCircles);
    let x = cr.x, z = cr.z;
    let hit = Boolean(ob.hit || cr.hit);
    let nx = cr.hit ? cr.nx : ob.nx, nz = cr.hit ? cr.nz : ob.nz;

    if (chasmGuard) {
      const g = chasmGuard(x, z);
      if (g) return g;
    }
    const pin = pushInside(edgeOver, { x, z }, 0.0);
    if (pin.hit) {
      return { x: pin.x, z: pin.z, nx: pin.nx || 0, nz: pin.nz || 0, hit: true };
    }
    return { x, z, nx: nx || 0, nz: nz || 0, hit };
  }

  return resolvePlayerObstacles;
}
