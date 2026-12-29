import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight } from './heightfield';

/** 岁街与无名巷：常态下这些岁签只是折在侧巷纸堆里的空壳（hold=true 蛰伏，chapter 状态同步维护）；
 * 护岁异动（CH05_unrest_started）触发时，由 ch5Events 唤醒其中 5 只岁签小妖在街口醒来抢岁。
 * 注意 monsterRig 测试要求保留 >=4 只 talisman 与 1 只 talismanElder 在怪表里，切勿删数量。 */
const SPOTS = [
  ['talisman', 18.5, 64],
  ['talisman', -19.5, 50],
  ['talisman', 21.0, 18],
  ['talisman', -20.0, -12],
  ['talisman', 26.0, -48],
  ['talismanElder', 35, -27],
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

export function marketAMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z], i) => make(i + 1, kind, x, z));
  return list;
}
