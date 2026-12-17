import { MONSTER_KINDS } from '../../monsters/kinds';
import { bindSongReset } from '../../story/chapter1';
import { terrainHeight } from './heightfield';

/** 松间石阶的雾道怪。松风残魂/雾缠枝/夜行蠹按点摆，不进黄山随机分布。 */
const SPOTS = [
  ['pineWraith', -3.2, 34],
  ['pineWraith', 3.0, 22],
  ['mistVine', 4.6, 44],
  ['mistVine', -4.8, 8],
  ['woodborer', 2.4, 18],
  ['woodborer', -2.4, 18],
  ['woodborer', 1.8, -8],
  ['woodborer', -2.1, -8.6],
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
    yaw: 0,
    hp: spec.hp,
    dead: false,
    fade: 0,
    respawn: 0,
    cd: 0.4,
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

export function songMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z], i) => make(i + 1, kind, x, z));
  return list;
}

export function resetSongMonsters() {
  list = null;
}

bindSongReset(resetSongMonsters);
