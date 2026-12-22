import { MONSTER_KINDS } from '../../monsters/kinds';
import { bindEastReset } from '../../story/chapter1';
import { terrainHeight } from './heightfield';
import { SPOTS } from './layout';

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
    zone: { x0: -9.5, x1: 9.5, z0: -8.5, z1: 8.5 },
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

export function eastMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z], i) => make(i + 1, kind, x, z));
  return list;
}

export function resetEastMonsters() {
  list = null;
}

bindEastReset(resetEastMonsters);
