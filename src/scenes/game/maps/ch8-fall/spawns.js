import { makeRoamingMonster } from '../ch8Common';

/**
 * 门隙裂口坠落台：几只从门隙漏出来的鬼怪分布在两侧外挑残台（不在下山主路正中）。
 * 普通怪死亡后 38~60s 重生，供玩家热身打怪升级；主路可绕开不打。
 */
const SPOTS = [
  ['soulDrowned', -24.5, -3.2, { x0: -30, x1: -20, z0: -9, z1: 1 }],
  ['soulDrowned', -25.5, -19.5, { x0: -26, x1: -17, z0: -24, z1: -14 }],
  ['soulLantern', 25.5, -1.5, { x0: 21, x1: 30, z0: -6, z1: 3 }],
  ['soulLantern', 22, -20.5, { x0: 18, x1: 26, z0: -25, z1: -16 }],
  ['crimsonGhoul', -22, -22, { x0: -26, x1: -18, z0: -24, z1: -16 }],
];

export function fallMonsters() {
  return SPOTS.map(([kind, x, z, zone], i) => makeRoamingMonster(kind, x, z, zone, { noRespawn: false, id: 8100 + i }));
}
