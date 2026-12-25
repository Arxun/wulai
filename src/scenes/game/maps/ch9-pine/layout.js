/**
 * 第九程《抉择》③ 山门外·老松石阶（ch9-pine）——有真实高差的山道石阶、老松盘根、山门紧闭白石牌坊。
 * 高度剖面：南入院石坪 0.5m → 下段登山石阶（z 14→4 升 2.4m）→ 中腰老松守夜坪 2.9m → 上段石阶（z -6→-14 升 1.9m）→ 北山门平台 4.8m。
 * 行走高度采用连续坡面（与 ch6-cloudroad 同法，贴地石阶条同源 yAt），脚底/碰撞/地面网格 100% 重合。
 */
import { boxShape, buildWallBoxesForSdf, makeCh9Monster, makeSdfAndHeight } from '../ch9NightCommon';
import { XIE_POS, LU_PINE_POS } from '../../story/chapter9RuntimeData';

export const MAP_ID = 'ch9-pine';
export const HALF = 32;
export const MAP_SIZE = 64;
export const BORDER_OUT = 14;
export const EDGE = HALF + BORDER_OUT;

export const SPAWN = [-10.5, 18.0];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.22;
export const SPAWN_DIST = 7.2;

export function pineProfileY(z) {
  if (z >= 14) return 0.5;
  if (z >= 4) return 0.5 + (14 - z) * (2.4 / 10);
  if (z >= -6) return 2.9;
  if (z >= -14) return 2.9 + (-6 - z) * (1.9 / 8);
  return 4.8;
}

export const OLD_PINE = { x: -10.5, z: -2.6, r: 1.05 };
export const XIE_SPOT = { x: XIE_POS.x, z: XIE_POS.z };         // 坐姿谢孤鸿：(-8.2, -0.2)
export const LU_PINE_SPOT = { x: LU_PINE_POS.x, z: LU_PINE_POS.z }; // (-2.5, -7.2)
export const WHITE_GATE = { x: 0.0, z: -22.5, yaw: 0, y: 4.8 };  // 天都观白石山门（紧闭，夜里谁也不放进观内）

export const SHAPES = [
  boxShape(0, 18.5, 21.0, 5.5, 0.5, 1.5),          // 南入院石坪
  boxShape(0, 9.0, 10.5, 5.5, 1.7, 1.0),           // 下段登山石阶带
  boxShape(0, -1.0, 18.5, 5.2, 2.9, 1.5),          // 中腰老松守夜坪
  boxShape(0, -10.0, 8.5, 4.5, 3.85, 1.0),         // 上段登山石阶带
  boxShape(0, -19.0, 18.0, 6.0, 4.8, 1.5),         // 北山门下平台
  boxShape(22.5, 0.0, 5.0, 5.5, 2.9, 1.5),         // 东侧松林荒台（可刷怪，与守夜坪同高 2.9）
  boxShape(-21.0, -1.0, 4.5, 4.5, 2.9, 1.5),       // 西侧中腰侧门台（与守夜坪同高 2.9）
];

const field = makeSdfAndHeight(SHAPES, 713);
export const walkSdf = field.walkSdf;

export function rawWalkHeight(x, z) {
  return pineProfileY(z);
}

export const WALL_BOXES = buildWallBoxesForSdf(walkSdf, 1.5).map((b) => ({ ...b, h: 1.15, hd: 0.24 }));

// 白石山门碰撞盒（门柱 + 侧墙 + 紧闭大门扇，玩家不能穿门进观内）
export function whiteGateObstacles() {
  // 与 buildWhiteStoneGate 柱位一致：px ∈ [-5.6,-2.85,2.85,5.6]，侧短墙 ±7.65
  const list = [];
  for (const px of [-5.6, -2.85, 2.85, 5.6]) {
    const outer = Math.abs(px) > 4;
    list.push({ x: WHITE_GATE.x + px, z: WHITE_GATE.z, hw: outer ? 0.54 : 0.44, hd: 0.56, yaw: 0 });
  }
  list.push({ x: WHITE_GATE.x, z: WHITE_GATE.z, hw: 2.5, hd: 0.32, yaw: 0 }); // 中央紧闭山门门扇
  for (const s of [-1, 1]) list.push({ x: WHITE_GATE.x + s * 7.65, z: WHITE_GATE.z, hw: 1.65, hd: 0.3, yaw: 0 });
  return list;
}

export const OBSTACLES = {
  boxes: [
    { x: OLD_PINE.x, z: OLD_PINE.z, r: OLD_PINE.r },
    ...whiteGateObstacles(),
    ...WALL_BOXES,
  ],
};

export const WALK_ROUTES = {
  southToMidTerrace: [[-10.5, 18.0], [-6, 16], [0, 14], [0, 9], [-2, 4], [-4.5, 1.0]],
  midToXie: [[0, 14], [0, 9], [-1, 4], [-5.5, 1.8]],
  southWestGateToMid: [[-10.5, 18.0], [-14, 15], [-7, 13], [-1, 8], [-3, 2]],
  southEastGateToMid: [[10.5, 18.0], [12, 15], [5, 12], [1, 7], [-2, 2]],
  midToNightSpotToLuchen: [[-4.5, 0.8], [-4, -3], [-3.5, -5.2]],
  midToCloudDoor: [[-4.5, 0.8], [-10, 3.6], [-15, 3.6], [-19.5, 0.5]],
  midToMonsterTerrace: [[0, 0], [8, 0], [14, 0], [20, 0]],
};

const MONSTER_ZONE = { x0: 19.5, x1: 26.5, z0: -4.2, z1: 4.2 };
export const MONSTER_SPAWNS = [
  ['soulDrowned', 21.5, -2.5],
  ['crimsonGhoul', 24.0, 1.5],
  ['soulLantern', 22.5, 3.0],
  ['crimsonGhoul', 25.0, -3.2],
];

function makeHiddenBattleEntity(kind, id, x, z, bossAi, extra = {}) {
  const m = makeCh9Monster(kind, x, z, { x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 }, id);
  m.bossAi = bossAi;
  m.spawned = false;
  m.dead = true;
  m.dissolved = true;
  m.noRespawn = true;
  m.moving = false;
  return Object.assign(m, extra);
}

export function buildPineMonsters() {
  const outer = MONSTER_SPAWNS.map(([kind, x, z], i) => makeCh9Monster(kind, x, z, MONSTER_ZONE, 9300 + i));
  // 门前双局 Boss 实体与战斗部件：初始 spawned=false / dissolved=true 完全隐藏且不可被砍，开打时才点亮
  const boss1 = makeHiddenBattleEntity('thresholdSovereign', 9401, 4.0, -3.0, 'ch9Boss', { maxHp: 36000 });
  const boss2 = makeHiddenBattleEntity('thunderAvatar', 9402, 4.5, -3.5, 'ch9Boss', { maxHp: 48000 });
  const pins = [
    [-4, -2.6], [11, -2.6], [-4, 5], [11, 5],
  ].map(([x, z], i) => makeHiddenBattleEntity('ch9ThunderPin', 9411 + i, x, z, 'ch9Pin', { maxHp: 3600 }));
  const adds = [
    [0, -4], [7, -4], [-1, 2], [8, 2],
  ].map(([x, z], i) => makeHiddenBattleEntity('ch9BossAdd', 9421 + i, x, z, 'ch9Add', { maxHp: 1800 }));
  return [...outer, boss1, boss2, ...pins, ...adds];
}
