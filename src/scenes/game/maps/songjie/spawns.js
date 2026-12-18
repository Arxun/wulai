import { MONSTER_KINDS } from '../../monsters/kinds';
import { bindSongReset } from '../../story/chapter1';
import { roadCenterX, terrainHeight } from './heightfield';

/** 沿着石阶两侧散开。茶亭、旧客和谢孤鸿脚边不摆。 */
const ALONG = [
  ['pineWraith', 48, 1],
  ['woodborer', 44, -1],
  ['mistVine', 40, -1],
  ['woodborer', 34, 1],
  ['pineWraith', 22, -1],
  ['woodborer', 18, 1],
  ['mistVine', 14, 1],
  ['woodborer', 10, -1],
  ['pineWraith', 6, 1],
  ['woodborer', 2, -1],
  ['mistVine', -4, -1],
];

const SPOTS = ALONG.map(([kind, z, side]) => [kind, roadCenterX(z) + side * 4.6, z]);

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
