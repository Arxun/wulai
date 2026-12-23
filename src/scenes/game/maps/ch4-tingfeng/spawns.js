import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight, pathX } from './heightfield';

/** 听风台：风灵贴着云海飘，石脊兽伏在桥外石道旁。 */
const SPOTS = [
  ['windling', 2.7, 78],
  ['windling', 3.0, 60],
  ['windling', -3.2, 34],
  ['ridgebeast', 3.2, -22],
  ['windling', 3.0, -48],
  ['ridgebeast', -3.3, -72],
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

export function tingfengMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, dx, z], i) => make(i + 1, kind, pathX(z) + dx, z));
  return list;
}
