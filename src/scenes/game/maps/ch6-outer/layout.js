import { makeRoute, placeOnRoute, routeFrameAt, shapeSdf } from '../kit/ch5Network';
import { arcWalls, ringPoses, wallRun } from '../kit/ch6Layout';

/**
 * 第六章第二张：天都观外院 · 观星台 · 祭器库。
 * 青石外院，白墙青瓦围出前院、东侧院、西边祭器库和西侧高台观星台；北面月洞门通内院。
 * 南面是来时的白石山门（云海长路）。
 */
export const MAP_SIZE = 170;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 24;
export const CLOUD_Y = 7.0;
export const BASE = 21.8;

export const SPAWN = [0, 68];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.24;
export const SPAWN_DIST = 7.4;

const MAIN_CTRL = [
  [0, 80, 3.4], [0, 70, 3.0], [0, 54, 2.8], [0, 38, 2.7], [0, 22, 2.6],
  [0, 4, 2.6], [0, -14, 2.6], [0, -34, 2.6], [0, -52, 2.7], [0, -66, 2.8], [0, -79, 3.5],
];
const WEST_CTRL = [
  [0, 54, 2.7], [-12, 56, 2.2], [-22, 51, 2.1], [-29, 42, 2.1], [-33, 30, 2.1],
  [-29, 19, 2.1], [-16, 14, 2.2], [0, 16, 2.5],
];
const EAST_CTRL = [
  [0, 50, 2.7], [14, 53, 2.2], [28, 49, 2.1], [39, 40, 2.1], [45, 29, 2.1],
  [44, 17, 2.1], [36, 7, 2.1], [22, 3, 2.2], [8, 6, 2.4], [0, 8, 2.5],
];
const BELL_CTRL = [
  [28, 49, 2.1], [22, 44, 1.9], [16, 39, 1.9], [8, 32, 1.9], [0, 28, 2.4],
];
const SIDE_CTRL = [
  [45, 29, 2.1], [52, 28, 1.9], [59, 27, 1.9], [64, 26, 1.8],
];
const TERRACE_CTRL = [
  [0, 22, 2.6], [-10, 20, 2.0], [-18, 14, 2.0], [-24, 8, 2.0], [-27, 2, 2.0], [-31, 0, 2.0],
];

export const ROUTES = {
  main: makeRoute(MAIN_CTRL, 2.0),
  west: makeRoute(WEST_CTRL, 2.0),
  east: makeRoute(EAST_CTRL, 2.0),
  bell: makeRoute(BELL_CTRL, 2.0),
  side: makeRoute(SIDE_CTRL, 1.8),
  terrace: makeRoute(TERRACE_CTRL, 2.0),
};
export const ROUTE_LIST = Object.values(ROUTES);

/** 西边高台：观星台。比院子高 2.4 米，东侧有石阶上去。 */
export const TERRACE = { x: -36, z: -8, rx: 16, rz: 13.5 };
export const TERRACE_Y = BASE + 2.4;
export const TERRACE_GAP_ANGLE = 0.94;

export const PADS = [
  { id: 'entry', x: 0, z: 71, rx: 8.0, rz: 6.5 },
  { id: 'frontCourt', x: -1, z: 38, rx: 18, rz: 15.5 },
  { id: 'armoryYard', x: -35, z: 37, rx: 6.5, rz: 7.5 },
  { id: 'bellYard', x: 17, z: 41, rx: 5.5, rz: 5.0 },
  { id: 'sideYard', x: 58.2, z: 27, rx: 8.8, rz: 7.4 },
  { id: 'backCourt', x: 0, z: -60, rx: 11, rz: 9 },
  { id: 'starTerrace', x: TERRACE.x, z: TERRACE.z, rx: TERRACE.rx, rz: TERRACE.rz },
];
export const PLAZAS = [];

/* ---------------- 建筑与石构件 ---------------- */
export const ENTRY_GATE = { x: 0, z: 76, yaw: 0 };
export const NORTH_MOON = { x: 0, z: -76, yaw: 0, width: 6.8, height: 3.55, radius: 2.0 };
export const ARMORY = { x: -40.5, z: 37, yaw: Math.PI / 2 };
export const SIDE_DOOR = { x: 66, z: 26, yaw: -Math.PI / 2, width: 4.4 };
export const BELL_TOWER = { id: 'templeBellTower', x: 17, z: 44.2, yaw: 0, scale: 0.74, block: 1.45 };

export const STAR_DISC = { x: -36, z: -8, r: 4.3 };
export const ARMILLARY = { x: -41.4, z: -13.6, scale: 1.0, block: 0.9 };
export const STAR_STELES = [
  { x: -41.0, z: -17.4, yaw: 0.44, lines: ['五十年一纪。'], seed: 21 },
  { x: -36.0, z: -20.2, yaw: 0, lines: ['门隙有应。'], seed: 22 },
  { x: -30.8, z: -17.5, yaw: -0.46, lines: ['一人入城', '众生得安'], seed: 23 },
];

/* ---------------- 白墙青瓦 ---------------- */
export const WALLS = [
  // 南墙：白石山门两边
  ...wallRun('earthenTempleWall', -31, 76, -6.8, 76, { scale: 1.0 }),
  ...wallRun('earthenTempleWall', 6.8, 76, 27, 76, { scale: 1.0 }),
  // 东墙 + 东侧旧木门两边
  ...wallRun('earthenTempleWall', 66, 38, 66, 28.8, { scale: 0.92 }),
  ...wallRun('earthenTempleWall', 66, 23.2, 66, 10, { scale: 0.92 }),
  // 东侧院南北两墙
  ...wallRun('dobeiPlasterWall', 49, 35, 64, 35, { scale: 1.35 }),
  ...wallRun('dobeiPlasterWall', 49, 17.5, 64, 17.5, { scale: 1.35 }),
  // 北墙：月洞门两边（从门洞外沿开始摆，别把墙段塞进门洞）
  ...wallRun('earthenTempleWall', -30, -76, -3.55, -76, { scale: 0.98 }),
  ...wallRun('earthenTempleWall', 3.55, -76, 30, -76, { scale: 0.98 }),
  // 前院两边的院墙：把大院子收出边界
  ...wallRun('earthenTempleWall', -20.5, 61.0, -4.2, 61.0, { scale: 0.96 }),
  ...wallRun('earthenTempleWall', 4.2, 61.0, 20.5, 61.0, { scale: 0.96 }),
  ...wallRun('earthenTempleWall', -20.5, 48.0, -20.5, 31.0, { scale: 0.96 }),
  // 祭器库后墙外一小段挡墙
  ...wallRun('dobeiPlasterWall', -49, 45, -49, 29, { scale: 1.3 }),
  // 观星台北侧半圈旧院墙（与高台石栏叠在一起）
  ...arcWalls('chineseGardenWall', TERRACE.x, TERRACE.z, 16.9, 14.3, Math.PI * 0.92, Math.PI * 1.42, { scale: 0.9, step: 3.0 }),
];

export const SIDE_DOOR_BOX = { x: SIDE_DOOR.x, z: SIDE_DOOR.z, yaw: SIDE_DOOR.yaw, hw: SIDE_DOOR.width / 2 + 0.15, hd: 0.42 };
export const NORTH_GATE_BLOCKERS = [
  { x: -2.75, z: NORTH_MOON.z, yaw: 0, hw: 1.05, hd: 0.5 },
  { x: 2.75, z: NORTH_MOON.z, yaw: 0, hw: 1.05, hd: 0.5 },
];
export const ENTRY_GATE_BLOCKERS = [
  { x: -2.75, z: ENTRY_GATE.z, yaw: 0, hw: 0.42, hd: 0.55 },
  { x: 2.75, z: ENTRY_GATE.z, yaw: 0, hw: 0.42, hd: 0.55 },
  { x: -5.45, z: ENTRY_GATE.z, yaw: 0, hw: 0.52, hd: 0.62 },
  { x: 5.45, z: ENTRY_GATE.z, yaw: 0, hw: 0.52, hd: 0.62 },
  { x: -9.5, z: ENTRY_GATE.z, yaw: 0, hw: 2.5, hd: 0.42 },
  { x: 9.5, z: ENTRY_GATE.z, yaw: 0, hw: 2.5, hd: 0.42 },
];
export const ARMORY_BOX = { x: ARMORY.x, z: ARMORY.z, yaw: ARMORY.yaw, hw: 5.6, hd: 3.05 };

const railPositions = ringPoses(TERRACE.x, TERRACE.z, TERRACE.rx - 0.95, TERRACE.rz - 0.88, 22)
  .filter((p) => {
    let d = Math.abs(p.a - TERRACE_GAP_ANGLE);
    if (d > Math.PI) d = Math.PI * 2 - d;
    return d > 0.4;
  });
export const TERRACE_RAIL = railPositions.map((p, i) => ({
  id: 'stoneFencePanel',
  x: p.x,
  z: p.z,
  yaw: p.tangentYaw,
  scale: 0.86 + (i % 3) * 0.03,
}));
export const TERRACE_RAIL_BOXES = TERRACE_RAIL.map((p) => ({
  x: p.x, z: p.z, yaw: p.yaw, hw: 1.75 * p.scale, hd: 0.23,
}));

/** 观星台东侧的石阶（模型朝向东南低处）。 */
export const TERRACE_STAIRS = { x: -26.0, z: 3.6, yaw: 0.72, scale: 0.78 };

/** 前院石桌茶具与长凳（清和曾在这里递茶）。 */
export const TEA_TABLE = { x: 10.0, z: 45.0, yaw: -0.5 };
export const TEA_BENCHES = [
  { id: 'teahouseBench', x: 8.6, z: 46.0, yaw: -0.5, scale: 0.95 },
  { id: 'teahouseBench', x: 11.7, z: 43.8, yaw: 2.3, scale: 0.95 },
];

/* ---------------- 树、灯、石、竹 ---------------- */
export const PROPS = [
  BELL_TOWER,
  { id: 'guardianLion', x: -6.0, z: 73.6, yaw: 0, scale: 1.35, block: 0.36 },
  { id: 'guardianLion', x: 6.0, z: 73.6, yaw: 0, scale: 1.35, block: 0.36 },
  // 前院古松
  { id: 'japaneseBlackPine', x: -13.5, z: 48.0, yaw: 0.4, scale: 0.8, block: 0.62 },
  { id: 'japaneseBlackPine', x: 7.8, z: 42.2, yaw: 1.2, scale: 0.66, block: 0.56 },
  { id: 'sugiCedar', x: -2.45, z: 66.5, yaw: 0.3, scale: 0.6, block: 0.46 },
  { id: 'sculptedPine', x: 13.0, z: 47.2, yaw: 0.8, scale: 0.78, block: 0.5 },
  { id: 'plumTree', x: -5.8, z: 48.5, yaw: 0.2, scale: 0.86, block: 0.4 },
  // 东侧院 / 门前古松
  { id: 'japaneseBlackPine', x: 54.5, z: 31.2, yaw: 0.5, scale: 0.75, block: 0.58 },
  { id: 'sculptedPine', x: 58.8, z: 21.4, yaw: 1.4, scale: 0.7, block: 0.46 },
  // 祭器库院、钟楼附近
  { id: 'twistedPine', x: -13.4, z: 54.7, yaw: 0.4, scale: 0.74, block: 0.5 },
  { id: 'sugiCedar', x: -30.0, z: 43.0, yaw: 0.3, scale: 0.6, block: 0.48 },
  { id: 'japaneseBlackPine', x: 22.2, z: 46.4, yaw: 0.7, scale: 0.72, block: 0.56 },
  { id: 'plumTree', x: 12.0, z: 38.2, yaw: 1.2, scale: 0.82, block: 0.38 },
  // 观星台（高台）上
  { id: 'twistedPine', x: -43.6, z: -4.4, yaw: 0.3, scale: 0.76, block: 0.5 },
  { id: 'sculptedPine', x: -28.8, z: -10.4, yaw: 1.0, scale: 0.62, block: 0.46 },
  // 后庭
  { id: 'japaneseBlackPine', x: -7.5, z: -64.5, yaw: 0.4, scale: 0.75, block: 0.58 },
  { id: 'japaneseBlackPine', x: 7.5, z: -64.5, yaw: 2.1, scale: 0.7, block: 0.56 },
  { id: 'sugiCedar', x: 2.2, z: -55.0, yaw: 0.7, scale: 0.58, block: 0.46 },
  // 石灯 / 旧铁灯架
  { id: 'stoneLantern', x: -2.35, z: 58.0, yaw: 0.3, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: 2.35, z: 58.0, yaw: -0.3, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: -9.8, z: 34.0, yaw: 0.4, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: 10.2, z: 28.0, yaw: -0.2, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: -27.8, z: -15.8, yaw: 0.3, scale: 0.92, block: 0.22 },
  { id: 'ironTrailLanternPost', x: 63.4, z: 29.6, yaw: 0.5, scale: 0.95, block: 0.16 },
  { id: 'ironTrailLanternPost', x: -2.2, z: -68.4, yaw: 2.4, scale: 0.95, block: 0.16 },
  { id: 'ironTrailLanternPost', x: 2.2, z: -68.4, yaw: -2.4, scale: 0.95, block: 0.16 },
  // 竹篱、石栏、石头
  { id: 'takegakiBambooFence', x: 53.5, z: 22.0, yaw: 1.57, scale: 0.95, block: 0.25 },
  { id: 'takegakiBambooFence', x: 55.8, z: 21.7, yaw: 1.57, scale: 0.95, block: 0.25 },
  { id: 'takegakiBambooFence', x: -36.5, z: 31.0, yaw: 0.2, scale: 0.95, block: 0.25 },
  { id: 'taihuRock', x: 13.4, z: 39.8, yaw: 0.5, scale: 1.2, block: 0.42 },
  { id: 'taihuRock', x: -20.8, z: 54.0, yaw: 0.8, scale: 1.05, block: 0.38 },
  { id: 'largeBoulder', x: 55.0, z: 31.6, yaw: 0.4, scale: 0.8, block: 0.55 },
  { id: 'boulderFieldCluster', x: -31.8, z: 42.6, yaw: 0.5, scale: 0.8, block: 0.7 },
  { id: 'tsukubaiBasin', x: 13.8, z: 41.0, yaw: 0.3, scale: 0.9, block: 0.36 },
  ...TEA_BENCHES,
];

/** 山门台阶、观星台石阶之外，几条石路上的薄石板。 */
export const SLAB_ROUTES = [
  { points: ROUTES.main.points, width: 0.84, step: 2.4 },
  { points: ROUTES.west.points, width: 0.78, step: 2.5 },
  { points: ROUTES.east.points, width: 0.78, step: 2.5 },
  { points: ROUTES.bell.points, width: 0.74, step: 2.5 },
  { points: ROUTES.side.points, width: 0.72, step: 2.4 },
  { points: ROUTES.terrace.points, width: 0.76, step: 2.4 },
];

export const WARM_LIGHTS = [
  { x: -2.35, z: 58.0, dy: 1.45, intensity: 3.2, distance: 8.5, color: '#ffc486' },
  { x: 2.35, z: 58.0, dy: 1.45, intensity: 3.2, distance: 8.5, color: '#ffc486' },
  { x: 10.0, z: 45.0, dy: 1.1, intensity: 3.4, distance: 8.5, color: '#ffb873' },
  { x: 17.0, z: 44.2, dy: 2.2, intensity: 3.0, distance: 9.0, color: '#ffbf7c' },
  { x: 63.4, z: 29.6, dy: 2.1, intensity: 2.4, distance: 7.5, color: '#ffc486' },
  { x: -2.2, z: -68.4, dy: 2.1, intensity: 3.2, distance: 8.5, color: '#ffc486' },
  { x: 2.2, z: -68.4, dy: 2.1, intensity: 3.2, distance: 8.5, color: '#ffc486' },
  { x: -27.8, z: -15.8, dy: 1.45, intensity: 2.8, distance: 8.0, color: '#ffc486' },
];

/** 院墙、远崖、屋脊之外的远景大石与老树（不进碰撞）。 */
export const SCENERY = [
  { id: 'rockOutcrop', x: -47.5, z: 26.0, yaw: 0.4, scale: 2.0 },
  { id: 'rockOutcrop', x: -64, z: 58, yaw: 0.3, scale: 2.4 },
  { id: 'rockSpire', x: 72, z: 46, yaw: 0.6, scale: 2.6 },
  { id: 'rockOutcrop', x: 64, z: -44, yaw: 1.1, scale: 2.6 },
  { id: 'rockSpire', x: -60, z: -52, yaw: 0.4, scale: 2.5 },
  { id: 'rockOutcrop', x: -6, z: -76, yaw: 0.8, scale: 2.8 },
  { id: 'rockOutcrop', x: 42, z: -68, yaw: 0.2, scale: 2.2 },
  { id: 'windblownLarch', x: -56, z: 22, yaw: 0.3, scale: 0.8 },
  { id: 'windblownLarch', x: 58, z: 4, yaw: 1.1, scale: 0.78 },
  { id: 'windblownLarch', x: -58, z: -28, yaw: 0.6, scale: 0.85 },
  { id: 'sugiCedar', x: -51, z: 62, yaw: 0.3, scale: 1.1, noShadow: true },
  { id: 'japaneseBlackPine', x: 46, z: 66, yaw: 0.7, scale: 1.05, noShadow: true },
  { id: 'taihuRock', x: -54, z: 12, yaw: 0.4, scale: 2.1, noShadow: true },
  { id: 'boulderFieldCluster', x: 56, z: -22, yaw: 0.5, scale: 2.0, noShadow: true },
  { id: 'rockCascadeWaterfall', x: -66, z: -34, yaw: 0.9, scale: 5.5, dy: -4.5, noShadow: true },
  { id: 'rockCascadeWaterfall', x: 70, z: 62, yaw: -0.6, scale: 4.0, dy: -5.0, noShadow: true },
];
