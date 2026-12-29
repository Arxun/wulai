import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight, edgeOver, pathX } from './heightfield';
import { resolvePlayerObstacles } from './obstacles';

/**
 * 乱石坡游怪：石脊兽与山脊风灵（kind 集合恒为 {ridgebeast, windling}，共 12 只基数，由 wildBalance 补至野外标准）。
 * 全部刷在走廊净空处，zone 限制在走廊内防止怪物游荡走下崖边；不堵热点与主路中心。
 */
const SPOTS = [
  // [kind, x, z]（绝对坐标，经净空筛选；均不在热点 2.5m 内）
  ['ridgebeast', 3.4, 96.5],
  ['ridgebeast', 4.2, 63.0],
  ['windling', -8.5, 74.5],
  ['ridgebeast', 10.5, 46.5],
  ['windling', -6.8, 29.0],
  ['ridgebeast', -4.5, 17.5],
  ['windling', 5.4, -10.5],
  ['ridgebeast', -2.5, -24.5],
  ['windling', 7.5, -45.5],
  ['ridgebeast', 1.2, -66.0],
  ['windling', -4.2, -88.0],
  ['ridgebeast', 3.8, -102.0],
];

function make(id, kind, x, z) {
  const spec = MONSTER_KINDS[kind];
  return {
    id,
    kind,
    x,
    y: terrainHeight(x, z),
    z,
    homeX: x,
    homeZ: z,
    zone: { x0: x - 3.6, x1: x + 3.6, z0: z - 5.2, z1: z + 5.2 },
    yaw: 0,
    hp: spec.hp,
    dead: false,
    fade: 0,
    respawn: 0,
    cd: 0.5,
    hitLock: 0,
    burnLock: 0,
    hurt: 0,
    wander: 0,
    wx: 0,
    wz: 0,
    noRespawn: true,
    hold: false,
  };
}

let list = null;

export function luanshiMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, sx, sz], i) => {
    // 若原始点轻微擦碰石头，沿中心向 pathX 方向内推至净空（最多试 6 次）
    let x = sx, z = sz;
    for (let k = 0; k < 6; k++) {
      const r = resolvePlayerObstacles(x, z);
      if (!r.hit && edgeOver(x, z) < -1.2) break;
      x += (pathX(z) - x) * 0.32;
    }
    return make(i + 1, kind, x, z);
  });
  return list;
}
