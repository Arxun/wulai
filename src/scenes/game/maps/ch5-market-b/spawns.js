import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight } from './heightfield';

/** 灯街 / 纸街 / 食街：岁签小妖与食街口的大岁签。 */
const SPOTS = [
  ['talisman', 2.0, 68],
  ['talisman', -2.0, 34],
  ['talisman', 2.1, 4],
  ['talisman', -1.9, -22],
  ['talisman', 2.0, -54],
  ['talismanElder', 35, -11],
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
    zone: { x0: x - 7, x1: x + 7, z0: z - 9, z1: z + 9 },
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

export function marketBMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z], i) => make(i + 1, kind, x, z));
  return list;
}
