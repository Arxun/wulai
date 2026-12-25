import { box, cap, circle, capsFromPolyline, makeShapeField } from '../ch8Common';

export const MAP_ID = 'ch8-fall';
export const HALF = 52;
export const MAP_SIZE = 104;
export const BORDER_OUT = 24;
export const EDGE = HALF + BORDER_OUT;
export const WATER_Y = 0.03;

/** 出生点：坠落裂口台北侧边缘，脸朝南偏裂口（camYaw=Math.PI 脸朝 +Z 南看向裂口，或默认 0 朝北看向石阶）。 */
export const SPAWN = [0, 23.5];
export const SPAWN_YAW = 0; // camYaw=0 → 玩家脸朝 -Z（北），看向三条下山石阶与远处血海
export const SPAWN_PITCH = 0.28;
export const SPAWN_DIST = 7.2;

/** 门隙坠落裂口深坑（台内大裂缝，碰撞圆挡住玩家不掉进去）。 */
export const RIFT = { x: 0, z: 30.5, r: 2.6 };

/** 青芜在坠落台裂口西北沿按石（碰撞圆与立石模型一致）。 */
export const QINGWU_FALL = { x: -3.8, z: 27.2 };
export const QINGWU_ROCK = { x: -3.15, z: 26.8, r: 0.56, height: 1.3 };

/** 三条下山路径折线 [x, z, y]。 */
export const MAIN_STAIR = [
  [0, 21, 6.2], [2, 12, 4.3], [-1.5, 0, 2.4], [0, -12, 1.0], [0, -24, 0.55],
];
export const WEST_PATH = [
  [-8, 24, 6.2], [-14, 14, 4.6], [-16, -2, 2.6], [-10, -16, 1.1], [-3, -24, 0.55],
];
export const EAST_PATH = [
  [8, 24, 6.2], [15, 15, 4.7], [17, 0, 2.7], [11, -16, 1.1], [3, -24, 0.55],
];

/** 出口石门（通往 ch8-bloodsea，LINKS.leave 坐标与此一致）。 */
export const EXIT_GATE = { x: 0, z: -31 };

export const SHAPES = [
  box(0, 28, 11, 7.5, 6.2, 2.4), // 坠落裂口高台
  ...capsFromPolyline(MAIN_STAIR, 2.0),
  ...capsFromPolyline(WEST_PATH, 1.8),
  ...capsFromPolyline(EAST_PATH, 1.8),
  // 两条中层连阶形成上下可绕环路
  ...capsFromPolyline([[-14, 14, 4.6], [-6, 10.5, 4.1], [2, 12, 4.3]], 1.5),
  ...capsFromPolyline([[17, 0, 2.7], [8, -4, 2.4], [-1.5, -5, 2.0]], 1.5),
  box(0, -24, 10, 6, 0.55, 2.2), // 北前庭（出口石门台）
  // 四块外挑半露台（支线热身打怪与小探索，可拐上可绕回）
  box(-25, -4, 4.8, 4.4, 0.95, 1.4),
  ...capsFromPolyline([[-16, -2, 2.6], [-20, -3, 1.7], [-23, -4, 0.95]], 1.5),
  box(26, -2, 4.8, 4.4, 0.95, 1.4),
  ...capsFromPolyline([[17, 0, 2.7], [21, -1, 1.8], [24, -2, 0.95]], 1.5),
  box(-22, -20, 4.2, 4.0, 0.5, 1.2),
  ...capsFromPolyline([[-10, -16, 1.1], [-16, -18, 0.8], [-20, -19.5, 0.5]], 1.4),
  box(22, -20, 4.2, 4.0, 0.5, 1.2),
  ...capsFromPolyline([[11, -16, 1.1], [16, -18, 0.8], [20, -19.5, 0.5]], 1.4),
  // 北前庭到出口石门之间略延伸（保证名牌与落点都在可走湿石上）
  box(0, -30, 5, 4, 0.55, 1.2),
];

const field = makeShapeField(SHAPES, { waterY: WATER_Y, seed: 810 });
export const walkSdf = field.walkSdf;
export const rawHeight = field.terrainHeight;

export const OBSTACLES = {
  boxes: [
    { x: RIFT.x, z: RIFT.z, r: RIFT.r },
    { x: QINGWU_ROCK.x, z: QINGWU_ROCK.z, r: QINGWU_ROCK.r },
    { x: QINGWU_FALL.x, z: QINGWU_FALL.z, r: 0.32 },
    // 残门石柱（放在路径外沿且不挡路）
    { x: -4.5, z: 32.5, r: 0.65 },
    { x: 4.5, z: 32.5, r: 0.65 },
    { x: -3.3, z: -31, hw: 0.55, hd: 0.55, yaw: 0 },
    { x: 3.3, z: -31, hw: 0.55, hd: 0.55, yaw: 0 },
    { x: -26.8, z: -6.2, r: 0.4 },
    { x: 27.8, z: -4.2, r: 0.4 },
  ],
};

/** 步行主路/环路骨架测试线。 */
export const WALK_ROUTES = {
  main: [[0, 23.5], [0, 21], [2, 12], [-1.5, 0], [0, -12], [0, -24], [0, -28.5]],
  westLoop: [[0, 23.5], [-8, 24], [-14, 14], [-6, 10.5], [2, 12], [-1.5, 0], [0, -12], [0, -24], [-3, -24], [-10, -16], [-16, -2], [-14, 14]],
  eastLoop: [[0, 23.5], [8, 24], [15, 15], [17, 0], [11, -16], [3, -24], [0, -24], [0, -12], [-1.5, -5], [8, -4], [17, 0]],
  westLedge: [[-16, -2], [-20, -3], [-24, -4]],
  eastLedge: [[17, 0], [21, -1], [25, -2]],
};

export const POINTS = {
  riftRim: { x: 0, z: 27.6, label: '门隙裂口' },
  qingwu: { x: QINGWU_FALL.x, z: QINGWU_FALL.z, label: '青芜' },
  westCamp: { x: -24, z: -4, label: '西侧断柱残台' },
  eastCamp: { x: 25, z: -2, label: '东侧残台栈道' },
};
