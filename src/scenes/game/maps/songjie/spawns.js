import { MONSTER_KINDS } from '../../monsters/kinds';
import { bindSongReset } from '../../story/chapter1';
import { CREEK_BED, pathDist, roadOffset, terrainHeight } from './heightfield';

/** 沿整条石阶摊开，南北都有。茶亭、旧客、谢孤鸿和宝箱脚边不摆。 */
const ALONG = [
  ['pineWraith', 54, 1],
  ['woodborer', 46, -1],
  ['mistVine', 38, 1],
  ['woodborer', 30, -1],
  ['pineWraith', 22, 1],
  ['mistVine', 14, -1],
  ['woodborer', 6, 1],
  ['pineWraith', -8, -1],
  ['mistVine', -18, 1],
  ['woodborer', -28, -1],
  ['pineWraith', -38, 1],
  ['mistVine', -48, -1],
  ['woodborer', -56, 1],
];

function place(z, side) {
  for (const dz of [0, 1.6, -1.6, 3.2, -3.2]) {
    for (const dist of [4.6, 5.4, 6.2, 7.2, 9.0]) {
      for (const s of [side, -side]) {
        const [x, sz] = roadOffset(z + dz, s, dist);
        if (pathDist(x, sz) >= 3.3 && CREEK_BED.clear(x, sz) > 0.6) return [x, sz];
      }
    }
  }
  return roadOffset(z, side, 8.4);
}

function zoneAround(x, z) {
  return { x0: x - 6.5, x1: x + 6.5, z0: z - 7.5, z1: z + 7.5 };
}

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
    zone: zoneAround(x, z),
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
  list = ALONG.map(([kind, z, side], i) => {
    const [x, sz] = place(z, side);
    return make(i + 1, kind, x, sz);
  });
  return list;
}

export function resetSongMonsters() {
  list = null;
}

bindSongReset(resetSongMonsters);
