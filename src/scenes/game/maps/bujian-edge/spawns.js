import { bindEdgeReset } from '../../story/chapter1';
import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight } from './heightfield';

const SPOTS = [
  ['brink', 6.4, 9],
  ['brink', -6.8, -4],
];

function make(id, kind, x, z) {
  const spec = MONSTER_KINDS[kind];
  return {
    id, kind, x, z,
    y: terrainHeight(x, z),
    homeX: x, homeZ: z, yaw: 0,
    hp: spec.hp, dead: false, fade: 0, respawn: 0,
    cd: 0.5, hitLock: 0, burnLock: 0, hurt: 0,
    wander: 0, wx: 0, wz: 0, noRespawn: true, hold: false,
  };
}

let list = null;

export function edgeMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z], i) => make(i + 1, kind, x, z));
  return list;
}

export function resetEdgeMonsters() {
  list = null;
}

bindEdgeReset(resetEdgeMonsters);
