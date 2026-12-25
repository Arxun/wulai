import { makeRoamingMonster } from '../ch8Common';
import { makeMonsterState } from '../../monsters/pack';

/**
 * 第八程 · 血海外围鬼怪（用户 2026-12-24 拍板：血海加入可打怪升级的鬼怪）。
 * 全部布在主战区（晚宁本能剑战区）以外的外圈大残台与曲折支路上，zone 与 leash 拴在外圈，
 * 绝不涌入晚宁三阶段「只守不杀」的核心战区；普通怪死后自动重生供刷经验升级。
 */
const RING_SPOTS = [
  // [kind, x, z, zone] —— 均在晚宁站位 (0,-8.35) 20m 以外，且不在主路正中央挡死
  ['soulDrowned', -9.5, 40.5, { x0: -11, x1: 11, z0: 34, z1: 43 }],   // 南外广场西角（让开中央 x∈[-4,4] 通道）
  ['soulLantern', 10.5, 39.5, { x0: -11, x1: 11, z0: 34, z1: 43 }],   // 南外广场东角
  ['crimsonGhoul', 29.5, 4.5, { x0: 23, x1: 35, z0: -3, z1: 7 }],     // 东外大残台
  ['soulDrowned', 32, -2.5, { x0: 23, x1: 35, z0: -4, z1: 8 }],       // 东外大残台北侧
  ['soulLantern', 34, -13, { x0: 28, x1: 37, z0: -21, z1: -5 }],      // 东外曲折石道
  ['crimsonGhoul', -29.5, 4.5, { x0: -35, x1: -23, z0: -3, z1: 7 }],  // 西外大残台
  ['soulDrowned', -32.5, -11, { x0: -37, x1: -27, z0: -17, z1: -5 }], // 西北栈道外侧
  ['soulLantern', 32, -26, { x0: 27, x1: 37, z0: -30, z1: -21 }],     // 东北外残台
  ['crimsonGhoul', -7, -28, { x0: -12, x1: -2, z0: -31, z1: -25 }],   // 北外残台一
  ['bloodFiend', 9, -29, { x0: 4, x1: 14, z0: -32, z1: -26 }],        // 北外残台二（血魔精英游怪，可刷）
];

/** 主线「血海魔主」受管实例：默认 spawned=false 隐藏，由本能剑后的剧情触发从血海升起。 */
export function bloodseaLordSpawn() {
  const m = makeMonsterState(8299, 'bloodseaLord', 0, -4.5, 0);
  m.bossAi = 'ch8Lord';
  m.spawned = false;
  m.dead = true;
  m.noRespawn = true;
  m.fade = 0;
  m.yOffset = 0;
  return m;
}

export function bloodseaMonsters() {
  return [
    ...RING_SPOTS.map(([kind, x, z, zone], i) => makeRoamingMonster(kind, x, z, zone, { noRespawn: false, id: 8200 + i })),
    bloodseaLordSpawn(),
  ];
}

export const BLOOD_SHADE_SPEC = {
  kind: 'wraith',
  label: '旧预留血海噬影（已由血魔 bloodFiend 取代，不再单独启用）',
  enabledByDefault: false,
};

export function optionalShadeMonsters(enabled = false) {
  return enabled ? bloodseaMonsters() : [];
}
