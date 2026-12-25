/**
 * 第九程《抉择》① 观后古井·夜井台（ch9-well）——与第六章 ch6-well 同一口祖井（天都观后祖井）的夜景版。
 * 纯数据布局：祖井 (0,-4)、井壁石阶石门套（去来城主石阶，夜间紧闭）、东侧月洞门（去半山冷茶台）、南侧石门（去山门外老松）。
 * 外圈东北侧竹林荒台放 4 只重生怪供刷经验，远离井台主线与门牌。
 */
import { boxShape, buildWallBoxesForSdf, makeCh9Monster, makeSdfAndHeight } from '../ch9NightCommon';

export const MAP_ID = 'ch9-well';
export const HALF = 32;
export const MAP_SIZE = 64;
export const BORDER_OUT = 14;
export const EDGE = HALF + BORDER_OUT;
export const BASE = 0.5;

export const SPAWN = [0.0, -0.6];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.22;
export const SPAWN_DIST = 6.6;

export const WELL = { x: 0.0, z: -4.0 };
export const WELL_MARK = { x: -3.6, z: -5.2, yaw: 1.15 };
export const WELL_LAMP = { x: 3.6, z: -5.6, yaw: 0.3, scale: 0.44 };
export const BENCH = { model: 'bench', x: -4.2, z: 3.2, yaw: 0.4, scale: 1.0 };
export const POOLS = [{ x: -6.6, z: -7.8, rx: 1.7, rz: 1.15 }, { x: 7.2, z: -9.2, rx: 1.3, rz: 0.9 }];
export const MOON_ENTRY = { x: 19.5, z: 12.0, yaw: -Math.PI / 2, width: 6.4, height: 3.4, radius: 1.8, label: '冷茶台' };
// 去来城方向的主井壁石阶石门套（与 ch6-well 同一构件，距祖井相对位置一致），夜间石门紧闭
export const STAIR_GATE = { x: -19.5, z: -11.0, yaw: Math.PI / 2, scale: 1.0 };
export const STAIR_GATE_BOX = { x: -19.5, z: -11.0, yaw: Math.PI / 2, hw: 6.42, hd: 0.85, tag: 'wellStairGate' };
// 血海旧阶并回井壁的暗阶出口（井台西南侧窄石井槽，带暗红水痕，解释血海上来的路）
export const BLOOD_STEP_CLEFT = { x: -5.8, z: -1.4 };

export const SHAPES = [
  boxShape(0, -2.0, 20.5, 18.0, BASE, 1.5),        // 祖井主庭院
  boxShape(-11.0, 19.0, 7.5, 5.0, BASE, 1.8),      // 南侧下山石门道
  boxShape(19.0, 12.0, 5.0, 5.0, BASE, 1.8),       // 东侧月洞门前坪
  boxShape(21.0, -15.0, 5.2, 4.8, BASE, 1.5),      // 东北竹林荒台（可刷怪）
];

const field = makeSdfAndHeight(SHAPES, 511);
export const walkSdf = field.walkSdf;
export const rawWalkHeight = field.rawWalkHeight;

export const WALL_BOXES = buildWallBoxesForSdf(walkSdf, 1.5).map((b) => ({ ...b, h: 2.65, hd: 0.42 }));

export const OBSTACLES = {
  boxes: [
    { x: WELL.x, z: WELL.z, r: 1.24 },
    { x: WELL_MARK.x, z: WELL_MARK.z, r: 0.45 },
    { x: WELL_LAMP.x, z: WELL_LAMP.z, r: 0.34 },
    { x: BENCH.x, z: BENCH.z, hw: 0.95, hd: 0.36, yaw: BENCH.yaw },
    { x: BLOOD_STEP_CLEFT.x, z: BLOOD_STEP_CLEFT.z, r: 1.15 },
    STAIR_GATE_BOX,
    ...WALL_BOXES,
  ],
};
// 月洞墙两侧砖垛碰撞由 ch9-well/layout 额外导出 MOON_WALL_BOXES 供 Scene 同源读取（obstacles 里直接算，避免重复）
import { moonSideOBBs } from '../ch9MoonObb';
export const MOON_WALL_BOXES = moonSideOBBs(MOON_ENTRY);
OBSTACLES.boxes.push(...MOON_WALL_BOXES);

export const WALK_ROUTES = {
  fromWellToMoon: [[0.0, -0.6], [4.0, 4.6], [10.5, 8.5], [17.5, 11.8]],
  fromWellToPineGate: [[0.0, -0.6], [-3, 4], [-8, 10], [-11, 14.5], [-11, 19.2]],
  wellToMojie: [[0.0, -0.6], [2.2, -1.8], [3.2, -2.8]],
  wellToMonsterTerrace: [[5, -7], [11, -11], [16, -14], [20.0, -15.0]],
};

const MONSTER_ZONE = { x0: 16.5, x1: 25.0, z0: -19.0, z1: -11.5 };
export const MONSTER_SPAWNS = [
  ['soulDrowned', 20.0, -14.0],
  ['crimsonGhoul', 23.0, -16.5],
  ['soulLantern', 21.0, -17.8],
  ['soulDrowned', 18.0, -17.0],
];

export function buildWellMonsters() {
  return MONSTER_SPAWNS.map(([kind, x, z], i) => makeCh9Monster(kind, x, z, MONSTER_ZONE, 9100 + i));
}
