import { MONSTER_KINDS } from '../../monsters/kinds';
import { bindGuestMites, bindRoadReset } from '../../story/chapter1';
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

export function rallyGuestMites() {
  const pack = roadMonsters();
  const spec = MONSTER_KINDS.mite;
  let n = 0;
  for (const m of pack) {
    if (m.kind !== 'mite') continue;
    if (!m.dead && Math.hypot(m.x - 0.2, m.z + 15.5) < 8) {
      n += 1;
      continue;
    }
    if (!m.dead) continue;
    m.dead = false;
    m.hp = spec.hp;
    m.fade = 0;
    m.x = 0.2 + (n - 1) * 1.15;
    m.z = -14.1;
    m.homeX = m.x;
    m.homeZ = m.z;
    m.y = terrainHeight(m.x, m.z);
    n += 1;
    if (n >= 3) break;
  }
}

bindRoadReset(resetRoadMonsters);
bindGuestMites(rallyGuestMites);
