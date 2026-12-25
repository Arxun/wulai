import { pushCircleOBBs } from '../push';
import { pushInside } from '../kit/terrain';
import { pushCirclesRaw } from '../kit/ch7LayoutTools';
import { OBSTACLES } from './layout';
import { edgeOver } from './heightfield';
import { rite } from '../../story/bloodseaRite';
import { getLordBodyCircle } from '../../story/bloodseaBoss';

const OBBS = OBSTACLES.boxes.filter((b) => b.hw != null);
const CIRCLES = OBSTACLES.boxes.filter((b) => b.r != null && b.r > 0);

/**
 * 步行碰撞：可见裂石/裂口/青芜按石 → 晚宁本人软推离（仅她在场时）→ 湿石入水边缘推回。
 * 踩向深水会被温柔推回最近石台，不留隐形空气墙。
 */
export function resolvePlayerObstacles(px, pz) {
  let p = pushCircleOBBs(px, pz, 0.34, OBBS);
  const c = pushCirclesRaw(p.x, p.z, 0.34, CIRCLES);
  p = c;
  // 晚宁在场（非开场坠落前消失状态）时，身体不能被玩家直接穿过
  if (rite.present) {
    const dx = p.x - rite.x;
    const dz = p.z - rite.z;
    const d = Math.hypot(dx, dz);
    const minR = 0.72 + 0.34;
    if (d < minR && d > 1e-6) {
      p = { ...p, x: rite.x + (dx / d) * minR, z: rite.z + (dz / d) * minR, hit: true };
    } else if (d <= 1e-6) {
      p = { ...p, x: rite.x, z: rite.z + minR, hit: true };
    }
  }
  // Boss 魔主躯干软碰撞（站着时不会被玩家穿模进 4 米魔躯里；Boss 招式红区照样能命中近身玩家）
  const bc = getLordBodyCircle();
  if (bc.active) {
    const dx = p.x - bc.x, dz = p.z - bc.z;
    const d = Math.hypot(dx, dz);
    const minR = bc.r + 0.34;
    if (d < minR && d > 1e-6) {
      p = { ...p, x: bc.x + (dx / d) * minR, z: bc.z + (dz / d) * minR, hit: true };
    }
  }
  // 负内正外：limit 传 -0.25 表示把人收在湿石边线内侧 0.25m（水线在水线坡度过渡带外，不悬空站水上）
  const rim = pushInside(edgeOver, p, -0.25);
  return {
    x: rim.x,
    z: rim.z,
    nx: rim.nx || c.nx || 0,
    nz: rim.nz || c.nz || 0,
    hit: Boolean(p.hit || rim.hit),
  };
}

/** 血海无车：不写 resolveDriveBlockers 的拦截行为。 */
export function resolveDriveBlockers(px, pz) {
  return { x: px, z: pz, nx: 0, nz: 0, hit: false };
}
