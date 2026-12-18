import { bindVillageReset } from '../../story/chapter1';
import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight } from './heightfield';

/** 祠堂墙根的畜形残影。贴着北墙，不堵门口。 */
const SPOTS = [
  ['shade', -12.6, -8.5],
  ['shade', -10.2, -8.6],
  ['shade', -11.2, -8.2],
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

export function villageMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z], i) => make(i + 1, kind, x, z));
  return list;
}

export function resetVillageMonsters() {
  list = null;
}

bindVillageReset(resetVillageMonsters);
