import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight, pathX } from './heightfield';

/** 乱石坡的补充游怪：石脊兽与一只山脊风灵，不堵主路中心。 */
const SPOTS = [
  ['ridgebeast', 2.8, 92],
  ['ridgebeast', 3.5, 56],
  ['ridgebeast', -3.4, 20],
  ['windling', 3.0, -18],
  ['ridgebeast', 3.2, -54],
  ['ridgebeast', -3.5, -82],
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
    zone: { x0: x - 14, x1: x + 14, z0: z - 16, z1: z + 16 },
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
  list = SPOTS.map(([kind, dx, z], i) => make(i + 1, kind, pathX(z) + dx, z));
  return list;
}
