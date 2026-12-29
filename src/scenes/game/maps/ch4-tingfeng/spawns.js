import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight, edgeOver, pathX } from './heightfield';
import { resolvePlayerObstacles } from './obstacles';

/**
 * 断碑岭·听风台游怪：风灵贴崖、石脊兽伏路侧（kind 集合恒为 {ridgebeast, windling}，12 只基数，wildBalance 补至野外标准）。
 * 刷点均避开碰撞障碍、深涧、沟壕、引路点与剧情立绘圈，zone 收窄防怪走下崖。
 */
const SPOTS = [
  ['windling', 3.2, 84.0],
  ['windling', -2.8, 71.0],
  ['ridgebeast', 2.6, 62.0],
  ['windling', -3.6, 51.0],
  ['ridgebeast', -3.2, 40.5],
  ['windling', 3.6, 20.5],
  ['ridgebeast', 1.8, -4.5],
  ['windling', 2.4, -13.5],
  ['ridgebeast', -2.6, -31.5],
  ['windling', 1.5, -58.0],
  ['ridgebeast', -1.6, -73.0],
  ['windling', 2.2, -83.0],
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
    zone: { x0: x - 3.2, x1: x + 3.2, z0: z - 4.5, z1: z + 4.5 },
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

export function tingfengMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, ox, z], i) => {
    let x = pathX(z) + ox;
    // 确保初始位置不在碰撞内（向主路中线收敛）
    for (let k = 0; k < 6; k++) {
      const r = resolvePlayerObstacles(x, z);
      if (!r.hit && edgeOver(x, z) < -1.0) break;
      x += (pathX(z) - x) * 0.4;
    }
    return make(i + 1, kind, x, z);
  });
  return list;
}
