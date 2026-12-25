/**
 * 第九程《抉择》② 观外冷茶·抉择庭院（ch9-night）——半山崖边冷茶茶台。
 * 天际线：北侧茶寮木回廊纸窗暖灯、西侧月门（回祖井）、西北山径石门（去老松）、东侧内院侧门（第九章解封后通 ch6-inner）、南与东侧石栏外云海远峰。
 */
import { boxShape, capShape, buildWallBoxesForSdf, makeCh9Monster, makeSdfAndHeight } from '../ch9NightCommon';
import { moonSideOBBs } from '../ch9MoonObb';

export const MAP_ID = 'ch9-night';
export const HALF = 32;
export const MAP_SIZE = 64;
export const BORDER_OUT = 14;
export const EDGE = HALF + BORDER_OUT;
export const BASE = 0.5;

export const SPAWN = [1.5, 7.5];
export const SPAWN_YAW = -0.7;
export const SPAWN_PITCH = 0.2;
export const SPAWN_DIST = 6.8;

export const TEA_TABLE = { x: 11.5, z: 3.5, r: 0.95, topH: 0.76 };
export const STONE_STOOLS = [
  { x: 9.3, z: 4.3, r: 0.34 },
  { x: 13.7, z: 3.0, r: 0.34 },
  { x: 11.6, z: 5.8, r: 0.34 },
];
export const WEST_MOON = { x: -20.5, z: 10.5, yaw: Math.PI / 2, width: 6.4, height: 3.4, radius: 1.8, label: '古井' };
export const GATE_TO_PINE = { x: -13.0, z: -20.0 };
export const TEA_HOUSE_CORRIDOR = { cx: 6.0, z: -15.0, hw: 8.0, hd: 2.0 }; // 4 座茶寮 x ∈ [-2,14]、z ∈ [-17,-13]，让开西北上山口

export const SHAPES = [
  boxShape(-1.0, 3.5, 16.5, 12.0, BASE, 2.0),      // 主观景庭院
  boxShape(17.5, 3.5, 7.5, 9.0, BASE, 2.0),        // 东侧石桌茶台
  boxShape(-1.0, -10.5, 16.0, 4.5, BASE, 1.5),     // 北茶寮回廊前廊台
  boxShape(-13.0, -18.5, 5.5, 5.0, BASE, 1.5),     // 西北山径门坪
  capShape(-11.5, -7.5, -12.5, -15.5, 3.2, BASE, BASE),
  boxShape(-20.0, 10.5, 4.5, 4.5, BASE, 1.5),      // 西侧古井月门坪
  boxShape(22.0, -19.0, 5.0, 4.5, BASE, 1.5),      // 东北松林荒台（可刷怪）
  capShape(14.5, -12.0, 19.5, -16.0, 2.5, BASE, BASE),
];

const field = makeSdfAndHeight(SHAPES, 612);
export const walkSdf = field.walkSdf;
export const rawWalkHeight = field.rawWalkHeight;

export const WALL_BOXES = buildWallBoxesForSdf(walkSdf, 1.5).map((b) => ({ ...b, h: 1.05, hd: 0.24 }));

export const OBSTACLES = {
  boxes: [
    { x: TEA_TABLE.x, z: TEA_TABLE.z, r: TEA_TABLE.r + 0.03 },
    ...STONE_STOOLS.map((s) => ({ x: s.x, z: s.z, r: s.r })),
    { x: TEA_HOUSE_CORRIDOR.cx, z: TEA_HOUSE_CORRIDOR.z, hw: TEA_HOUSE_CORRIDOR.hw, hd: TEA_HOUSE_CORRIDOR.hd, yaw: 0 },
    ...moonSideOBBs(WEST_MOON),
    ...WALL_BOXES,
  ],
};

export const WALK_ROUTES = {
  fromWellToTeaTable: [[-13.5, 10.5], [-7, 8], [0, 6], [6, 4.5], [8.2, 4.0]],
  teaTableToPineGate: [[8.2, 4.0], [3, 0], [-4, -4], [-11.5, -8], [-12.5, -14], [-13, -18.5]],
  nightSpawnToPineGate: [[1.5, 7.5], [-3, 1], [-10, -6.5], [-11.5, -11], [-12.5, -15], [-13, -18.5]],
  toMonsterTerrace: [[8, -8.5], [12, -9.5], [15.8, -12.2], [20, -16.5], [22, -18.5]],
};

const MONSTER_ZONE = { x0: 18.0, x1: 26.0, z0: -22.0, z1: -15.5 };
export const MONSTER_SPAWNS = [
  ['soulLantern', 20.5, -18.0],
  ['crimsonGhoul', 23.0, -19.5],
  ['soulDrowned', 21.5, -21.0],
  ['soulLantern', 24.0, -17.0],
];

export function buildNightMonsters() {
  return MONSTER_SPAWNS.map(([kind, x, z], i) => makeCh9Monster(kind, x, z, MONSTER_ZONE, 9200 + i));
}
