import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight } from './heightfield';

/** 灯街 / 纸街 / 食街：常态下折在巷口纸堆里蛰伏（hold=true），不追人、不扰市；
 * 贪寿客·空影机制战时由 ch5Events 调用 1 只大岁签作「空影显形」载体、3 只岁签小妖作「岁签锁链」。
 * 保留数量满足 monsterRig 契约测试。 */
const SPOTS = [
  ['talisman', 26.0, 68],
  ['talisman', -24.0, 34],
  ['talisman', 38.0, 4],
  ['talisman', 44.0, -22],
  ['talisman', 24.0, -60],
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
    hold: true,
  };
}

let list = null;

export function marketBMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z], i) => make(i + 1, kind, x, z));
  return list;
}
