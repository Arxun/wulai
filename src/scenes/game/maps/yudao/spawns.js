import { MONSTER_KINDS } from '../../monsters/kinds';
import { bindRoadReset } from '../../story/chapter1';
import { terrainHeight } from './heightfield';

const SPOTS = [
  ['moss', -1.4, 8.2],
  ['moss', 1.6, 6.4],
  ['moss', 0.2, 4.6],
  ['mite', -1.2, 1.2],
  ['mite', 1.1, 0.4],
  ['mite', 0.2, -0.6],
  ['mite', -0.8, -1.4],
  ['mite', 1.4, -2.2],
  ['mite', 0, -3],
  ['wraith', -1.1, -7.2],
  ['wraith', 1.2, -9.4],
  ['moss', -7.2, 9],
  ['mite', 7.4, 1.5],
  ['wraith', -6.8, -5],
  ['guest', 0.2, -15.5],
];

function make(id, kind, x, z) {
  const spec = MONSTER_KINDS[kind];
  const y = terrainHeight(x, z);
  return {
    id,
    kind,
    x,
    y,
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
    hold: kind === 'guest',
  };
}

let list = null;

export function roadMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z], i) => make(i + 1, kind, x, z));
  return list;
}

export function resetRoadMonsters() {
  list = null;
}

bindRoadReset(resetRoadMonsters);
