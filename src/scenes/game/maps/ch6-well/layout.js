import { makeRoute, shapeSdf } from '../kit/ch5Network';
import { wallRun } from '../kit/ch6Layout';

/**
 * 第六章第四张：观后古井 · 祖井石阶。
 * 天都观后偏僻小院：白墙转角、青苔古井、井边旧石灯、玄一的扫帚与落叶；
 * 西边小院挡着一扇刻满旧纹的石门（井壁石阶封着），东北角老松下能看远山。
 */
export const MAP_SIZE = 104;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 24;
export const CLOUD_Y = 6.2;
export const BASE = 20.8;

export const SPAWN = [0, 37];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.24;
export const SPAWN_DIST = 6.8;

const ENTRY_CTRL = [
  [0, 46, 3.6], [0, 40, 2.8], [0, 33, 2.4], [0, 26, 2.2], [0, 17, 2.2], [0, 12, 2.4],
];
const WEST_SPUR = [
  [-6, 2, 1.8], [-11, -3, 1.7], [-15, -8, 1.7], [-18, -10, 1.7],
];
const EAST_SPUR = [
  [6, 1, 1.8], [9, -3, 1.7], [11, -7, 1.7],
];

export const ROUTES = {
  entry: makeRoute(ENTRY_CTRL, 1.8),
  west: makeRoute(WEST_SPUR, 1.8),
  east: makeRoute(EAST_SPUR, 1.8),
};

export const PADS = [
  { id: 'entryPad', x: 0, z: 36, rx: 7.0, rz: 7.0 },
  { id: 'wellYard', x: 0, z: 1, rx: 13.5, rz: 12.5 },
  { id: 'stairCourt', x: -18, z: -11, rx: 6.0, rz: 6.0 },
  { id: 'pineNook', x: 11, z: -8, rx: 4.5, rz: 4.5 },
];
export const PLAZAS = [];

/* ---------------- 门与墙 ---------------- */
export const MOON_ENTRY = { x: 0, z: 44, yaw: 0, width: 6.4, height: 3.5, radius: 1.9 };
export const MOON_BLOCKERS = [-1, 1].map((s) => ({ x: s * 2.6, z: MOON_ENTRY.z, yaw: 0, hw: 0.96, hd: 0.44 }));
export const WALLS = [
  // 来路月洞门两边的墙
  ...wallRun('earthenTempleWall', -17, 44, -3.4, 44, { scale: 0.94 }),
  ...wallRun('earthenTempleWall', 3.4, 44, 17, 44, { scale: 0.94 }),
  // 古井小院的院墙：南墙留入口，西墙留去石阶小院的缺口
  ...wallRun('earthenTempleWall', -15.5, 15.5, -3.2, 15.5, { scale: 0.92 }),
  ...wallRun('earthenTempleWall', 3.2, 15.5, 15.5, 15.5, { scale: 0.92 }),
  ...wallRun('earthenTempleWall', 15.5, 15.5, 15.5, -12.5, { scale: 0.92 }),
  ...wallRun('earthenTempleWall', -15.5, 15.5, -15.5, -4.6, { scale: 0.92 }),
  ...wallRun('earthenTempleWall', -15.5, -11.2, -15.5, -12.5, { scale: 0.92 }),
  ...wallRun('chineseGardenWall', -15.5, -12.5, 15.5, -12.5, { scale: 0.96 }),
];

export const WELL = { x: 0, z: -4.0, block: 1.18, scale: 1.08 };
export const WELL_MARK = { x: -3.5, z: -4.8, yaw: 1.15 };
export const STAIR_GATE = { x: -22.0, z: -11.0, yaw: Math.PI / 2, scale: 1.0 };
export const STAIR_GATE_BOX = { x: -22.0, z: -11.0, yaw: Math.PI / 2, hw: 2.85, hd: 0.9 };

/* ---------------- 茶寮后的小件 ---------------- */
export const LAMP = { id: 'stoneLantern', x: 2.8, z: -4.4, yaw: 0.2, scale: 1.02, block: 0.22 };
export const BENCH = { id: 'bench', x: -5.8, z: -1.2, yaw: 0.4, scale: 1.0, block: 0.55 };
export const BUCKET = { x: -2.7, z: -6.4, yaw: 0.5, scale: 1.15, block: 0.18 };
export const CLUTTER = { x: -4.2, z: -9.8, yaw: 0.25 };
export const CLUTTER_BLOCK = { x: -4.2, z: -9.8, r: 0.42 };
export const POOLS = [{ x: -6.6, z: -7.8, rx: 1.7, rz: 1.15 }];

export const PROPS = [
  LAMP,
  BENCH,
  // 古井院里的老树
  { id: 'japaneseBlackPine', x: -10.5, z: 6.2, yaw: 0.4, scale: 0.76, block: 0.56 },
  { id: 'sculptedPine', x: 8.2, z: 8.6, yaw: 0.8, scale: 0.74, block: 0.46 },
  { id: 'plumTree', x: 12.4, z: -1.0, yaw: 0.2, scale: 0.8, block: 0.36 },
  // 东北角松林
  { id: 'twistedPine', x: 12.4, z: -10.6, yaw: 0.4, scale: 0.86, block: 0.5 },
  { id: 'taihuRock', x: 9.2, z: -10.4, yaw: 0.7, scale: 1.0, block: 0.38 },
  { id: 'takegakiBambooFence', x: 12.4, z: -11.2, yaw: 0.1, scale: 0.95, block: 0.22 },
  // 西边石阶小院
  { id: 'stoneLantern', x: -15.2, z: -13.8, yaw: 0.3, scale: 0.94, block: 0.2 },
  { id: 'taihuRock', x: -20.8, z: -6.8, yaw: 0.4, scale: 1.0, block: 0.38 },
  { id: 'sculptedPine', x: -13.2, z: -8.4, yaw: 1.2, scale: 0.62, block: 0.42 },
  { id: 'largeBoulder', x: -17.2, z: -15.4, yaw: 0.3, scale: 0.72, block: 0.5 },
  // 来路小径旁的松与石
  { id: 'sugiCedar', x: -5.6, z: 37.5, yaw: 0.3, scale: 0.58, block: 0.46 },
  { id: 'japaneseBlackPine', x: 6.4, z: 33.6, yaw: 1.1, scale: 0.66, block: 0.52 },
  { id: 'ironTrailLanternPost', x: 4.2, z: 38.2, yaw: 0.4, scale: 0.94, block: 0.16 },
  { id: 'stoneLantern', x: -2.0, z: 23.0, yaw: 0.2, scale: 0.92, block: 0.2 },
  { id: 'stoneLantern', x: 2.0, z: 21.0, yaw: -0.2, scale: 0.92, block: 0.2 },
];

export const SLAB_ROUTES = [
  { points: ROUTES.entry.points, width: 0.82, step: 2.3 },
  { points: ROUTES.west.points, width: 0.74, step: 2.3 },
  { points: ROUTES.east.points, width: 0.74, step: 2.3 },
];

export const WARM_LIGHTS = [
  { x: 2.8, z: -4.4, dy: 1.5, intensity: 3.4, distance: 8.5, color: '#ffbe78' },
  { x: 4.2, z: 38.2, dy: 2.1, intensity: 2.6, distance: 8.0, color: '#ffc486' },
  { x: -15.2, z: -13.8, dy: 1.45, intensity: 2.2, distance: 7.0, color: '#ffc486' },
];

export const SCENERY = [
  { id: 'rockOutcrop', x: -34, z: 28, yaw: 0.4, scale: 2.2 },
  { id: 'rockSpire', x: 32, z: 22, yaw: 0.8, scale: 2.4 },
  { id: 'rockOutcrop', x: 28, z: -28, yaw: 0.2, scale: 2.4 },
  { id: 'rockSpire', x: -28, z: -30, yaw: 0.5, scale: 2.3 },
  { id: 'rockOutcrop', x: -4, z: -36, yaw: 0.3, scale: 2.6 },
  { id: 'rockOutcrop', x: 18, z: 34, yaw: 1.0, scale: 2.2 },
  { id: 'windblownLarch', x: -30, z: 8, yaw: 0.2, scale: 0.8 },
  { id: 'windblownLarch', x: 28, z: -6, yaw: 1.4, scale: 0.76 },
  { id: 'sugiCedar', x: -26, z: 38, yaw: 0.4, scale: 1.0, noShadow: true },
  { id: 'japaneseBlackPine', x: 26, z: 42, yaw: 0.8, scale: 0.95, noShadow: true },
  { id: 'sculptedPine', x: -30, z: -16, yaw: 0.5, scale: 1.3, noShadow: true },
  { id: 'boulderFieldCluster', x: 30, z: -16, yaw: 0.5, scale: 1.9, noShadow: true },
  { id: 'rockOutcrop', x: -22, z: -24, yaw: 0.6, scale: 2.6, dy: 1.2 },
];
