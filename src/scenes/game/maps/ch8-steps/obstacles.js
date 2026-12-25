import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { pushCirclesRaw } from '../kit/ch7LayoutTools';
import { OBSTACLES, ROUTE, segmentProject } from './layoutHelpers';
import { edgeOver } from './heightfield';

const OBBS = OBSTACLES.boxes.filter((b) => b.hw != null);
const CIRCLES = OBSTACLES.boxes.filter((b) => b.r != null && b.r > 0);

export function resolvePlayerObstacles(px, pz) {
  const p = pushCircleOBBs(px, pz, 0.34, OBBS);
  const c = pushCirclesRaw(p.x, p.z, 0.34, CIRCLES);
  const rim = pushInside(edgeOver, { x: c.x, z: c.z }, -0.25);
  return {
    x: rim.x,
    z: rim.z,
    nx: rim.nx || c.nx || 0,
    nz: rim.nz || c.nz || 0,
    hit: Boolean(p.hit || c.hit || rim.hit),
  };
}

/**
 * SU7 开车防坠崖：车心限制在离可见石坎路缘至少 1.45m 的路面内（窄桥半宽 3.2m 也能留出安全缓冲），
 * 沿可见路缘矮石坎滑回不坠海、不穿山，绝不卡死。
 */
export function resolveDriveBlockers(px, pz) {
  const rim = pushInside(edgeOver, { x: px, z: pz }, -1.45);
  const boxesPush = pushCircleOBBs(rim.x, rim.z, 1.45, OBBS);
  return {
    x: boxesPush.x,
    z: boxesPush.z,
    nx: boxesPush.nx || rim.nx || 0,
    nz: boxesPush.nz || rim.nz || 0,
    hit: Boolean(boxesPush.hit || rim.hit),
  };
}

void ROUTE;
void segmentProject;
