import { createSpatialResolver } from '../kit/ch4SpatialCollide';
import { getLuanshiPlacements } from './placements';
import { edgeOver, L_BRIDGE, L_RAVINE_Z, isBridge } from './heightfield';

let _resolve = null;

function chasmGuard(x, z) {
  // 深涧干谷非桥面处不可落：推回两岸（桥面与桥栏碰撞之外的兜底保险，正常玩家先被石桥栏 OBB 拦住）
  if (!isBridge(x, z) && Math.abs(z - L_RAVINE_Z) < 3.3 && Math.abs(x) < 32) {
    const goS = z >= L_RAVINE_Z;
    return { x, z: L_RAVINE_Z + (goS ? 3.32 : -3.32), nx: 0, nz: goS ? 1 : -1, hit: true };
  }
  return null;
}

function getResolver() {
  if (_resolve) return _resolve;
  const p = getLuanshiPlacements();
  _resolve = createSpatialResolver({
    boxes: p.boxes,
    circles: p.circles,
    edgeOver,
    chasmGuard,
    hashCell: 8,
  });
  return _resolve;
}

export function resolvePlayerObstacles(px, pz) {
  return getResolver()(px, pz);
}

export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}

void L_BRIDGE;
