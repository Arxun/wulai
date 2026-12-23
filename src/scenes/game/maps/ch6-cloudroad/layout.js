import { makeRoute, placeOnRoute, routeFrameAt } from '../kit/ch5Network';

/**
 * 第六章第一张：云海长路 · 天都峰山门。
 * 夜市北口出来，山路一路缓缓往上；主路两边云海，半山腰岔出旧香道绕过断碑山坳，
 * 另一边岔路被塌方木障封死（可望不可即）；尽头是白石山门和镇山碑。
 */
export const MAP_SIZE = 240;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 28;
export const CLOUD_Y = 2.2;
export const BASE = 10.0;
export const RISE = 12.5;
export const SOUTH_Z = 108;
export const NORTH_Z = -98;

export const SPAWN = [0, 100];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.24;
export const SPAWN_DIST = 7.2;

const MAIN_CTRL = [
  [0, 108, 3.6],
  [0, 100, 3.0],
  [2.5, 90, 2.7],
  [-3.5, 80, 2.5],
  [-7, 70, 2.5],
  [-4, 60, 2.6],
  [2.5, 50, 2.6],
  [1, 40, 2.5],
  [-4, 32, 2.4],
  [-3, 22, 2.4],
  [2, 12, 2.5],
  [-2, 2, 2.5],
  [0, -10, 2.5],
  [4, -20, 2.5],
  [2, -32, 2.5],
  [-4, -44, 2.5],
  [-6, -56, 2.5],
  [-1, -68, 2.5],
  [2, -78, 2.6],
  [0, -88, 2.9],
  [0, -98, 3.8],
];
const HOLLOW_CTRL = [
  [2.5, 50, 2.5],
  [10, 52, 2.2],
  [18, 50, 2.2],
  [23, 43, 2.2],
  [23, 35, 2.2],
  [18, 29, 2.1],
  [11, 27, 2.1],
  [4, 30, 2.2],
  [-3, 32, 2.4],
];
const EASTVIEW_CTRL = [
  [-7, 70, 2.5],
  [-1, 70, 1.8],
  [5, 68, 1.8],
  [9, 64, 1.7],
  [12, 59, 1.7],
  [14, 55, 1.7],
];

export const ROUTES = {
  main: makeRoute(MAIN_CTRL, 1.9),
  hollow: makeRoute(HOLLOW_CTRL, 1.9),
  eastview: makeRoute(EASTVIEW_CTRL, 1.8),
};
export const ROUTE_LIST = Object.values(ROUTES);

export const PADS = [
  { id: 'southGate', x: 0, z: 102, rx: 8.0, rz: 6.5 },
  { id: 'hollow', x: 20.5, z: 38, rx: 7.5, rz: 7.0 },
  { id: 'gatePlaza', x: 0, z: -90, rx: 12.0, rz: 9.0 },
];
export const PLAZAS = [];

/** 白石山门位置（与 maps/links.js 的出口坐标一致）。 */
export const TEMPLE_GATE = { x: 0, z: -91 };
export const GATE_BLOCKERS = [
  // 山门四柱：两内柱夹出路心，两外柱撑檐
  { x: -2.75, z: -91, yaw: 0, hw: 0.42, hd: 0.55 },
  { x: 2.75, z: -91, yaw: 0, hw: 0.42, hd: 0.55 },
  { x: -5.45, z: -91, yaw: 0, hw: 0.52, hd: 0.62 },
  { x: 5.45, z: -91, yaw: 0, hw: 0.52, hd: 0.62 },
];

/** 路边断碑「天都峰」与山门旁的镇山碑。 */
export const BROKEN_STELE = { x: 21.5, z: 39.4, yaw: 1.55, scale: 1.0 };
export const ZHENSHAN_STELE = { x: 8.4, z: -86.9, yaw: -0.72, scale: 2.15 };

/** 塌方路障：两根旧木障横在岔路上，后面就是断口。 */
function barrierPair(route, t) {
  const f = routeFrameAt(route, t);
  const yaw = Math.atan2(-f.nz, f.nx);
  return [-1, 1].map((side) => ({
    id: 'fieldBarricade',
    x: f.x + f.nx * side * 0.78,
    z: f.z + f.nz * side * 0.78,
    yaw,
    scale: 0.96,
    block: 0.5,
  }));
}
export const BARRIERS = [
  ...barrierPair(ROUTES.eastview, 0.58),
  ...barrierPair(ROUTES.eastview, 0.69),
];
export const BARRIER_BOXES = BARRIERS.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw, hw: 1.0 * b.scale, hd: 0.45 * b.scale }));

/* ---------------- 木牌 ---------------- */
export const BOARDS = [
  {
    x: 4.8, z: 94.5, yaw: -1.95, w: 1.05, lines: ['天都峰', '云海长路'], seed: 11,
    bg: '#3a2b20', fg: '#ead9b4', sub: '#c4a77e',
  },
  {
    x: -9.3, z: 67.2, yaw: 0.55, w: 1.05, lines: ['旧香道', '断碑山坳'], seed: 12,
    bg: '#352a20', fg: '#e7d5b0', sub: '#bda178',
  },
  {
    x: 6.8, z: 65.8, yaw: -0.85, w: 1.05, lines: ['山道塌了', '莫再往前'], seed: 13,
    bg: '#3b2c20', fg: '#f0ddb4', sub: '#c69b6f',
  },
];

/* ---------------- 路边木栏（纯挡退，不挡路心） ---------------- */
function fenceAt(route, t, side) {
  const f = routeFrameAt(route, t);
  const off = f.half - 0.06;
  return {
    id: 'woodenFenceSection',
    x: f.x + f.nx * side * off,
    z: f.z + f.nz * side * off,
    yaw: Math.atan2(-f.tz, f.tx),
    scale: 0.9,
    block: 0,
  };
}
const EDGE_FENCES = [
  fenceAt(ROUTES.main, 0.045, 1),
  fenceAt(ROUTES.main, 0.07, -1),
  fenceAt(ROUTES.main, 0.1, 1),
  fenceAt(ROUTES.main, 0.16, -1),
  fenceAt(ROUTES.main, 0.2, 1),
  fenceAt(ROUTES.main, 0.3, -1),
  fenceAt(ROUTES.main, 0.36, 1),
  fenceAt(ROUTES.main, 0.62, -1),
  fenceAt(ROUTES.main, 0.68, 1),
  fenceAt(ROUTES.main, 0.82, -1),
  fenceAt(ROUTES.main, 0.88, 1),
  fenceAt(ROUTES.hollow, 0.24, 1),
  fenceAt(ROUTES.hollow, 0.46, -1),
  fenceAt(ROUTES.hollow, 0.7, 1),
];

/* ---------------- 树石、灯架、道具 ---------------- */
/** 顺路摆在路沿里头一点（inset 米），不落到崖下，也不挡路心。 */
function lineProp(id, route, where, side, { inset = 0.42, scale = 0.85, block = 0.5, yaw = null } = {}) {
  const p = where.z != null
    ? placeOnRoute(route, { z: where.z, side, inset })
    : placeOnRoute(route, { t: where.t, side, inset });
  return { id, x: p.x, z: p.z, yaw: yaw ?? p.yaw, scale, block };
}

export const PROPS = [
  // 山道旧铁灯
  lineProp('ironTrailLanternPost', ROUTES.main, { z: 96.2 }, 1, { inset: 0.35, scale: 0.95, block: 0.16 }),
  lineProp('ironTrailLanternPost', ROUTES.main, { z: 61.2 }, -1, { inset: 0.35, scale: 0.95, block: 0.16 }),
  lineProp('ironTrailLanternPost', ROUTES.main, { z: 24.2 }, 1, { inset: 0.35, scale: 0.95, block: 0.16 }),
  lineProp('ironTrailLanternPost', ROUTES.main, { z: -52.4 }, -1, { inset: 0.35, scale: 0.95, block: 0.16 }),
  lineProp('ironTrailLanternPost', ROUTES.main, { z: -77.2 }, 1, { inset: 0.35, scale: 0.95, block: 0.16 }),
  // 山门石狮
  { id: 'guardianLion', x: -5.9, z: -88.4, yaw: -0.15, scale: 1.3, block: 0.36 },
  { id: 'guardianLion', x: 5.9, z: -88.4, yaw: 0.15, scale: 1.3, block: 0.36 },
  // 山坳里的老树（在空地里面）
  { id: 'twistedPine', x: 16.5, z: 42.6, yaw: 0.4, scale: 0.72, block: 0.5 },
  { id: 'sculptedPine', x: 15.4, z: 34.4, yaw: 1.2, scale: 0.75, block: 0.5 },
  { id: 'bambooClump', x: 18.6, z: 32.2, yaw: 0.3, scale: 0.5, block: 0.6 },
  // 沿路松、杉、枫、竹、石
  lineProp('sugiCedar', ROUTES.main, { z: 94.2 }, 1, { inset: 0.5, scale: 0.6, block: 0.48 }),
  lineProp('japaneseBlackPine', ROUTES.main, { z: 72.2 }, -1, { inset: 0.5, scale: 0.8, block: 0.62 }),
  lineProp('plumTree', ROUTES.main, { z: 42.8 }, -1, { inset: 0.45, scale: 0.82, block: 0.4 }),
  lineProp('bambooClump', ROUTES.hollow, { t: 0.18 }, 1, { inset: 0.45, scale: 0.48, block: 0.58 }),
  lineProp('bambooClump', ROUTES.main, { z: 48.6 }, -1, { inset: 0.42, scale: 0.46, block: 0.58 }),
  lineProp('largeBoulder', ROUTES.main, { z: 58.4 }, 1, { inset: 0.55, scale: 0.8, block: 0.55 }),
  lineProp('largeBoulder', ROUTES.main, { z: 8.2 }, 1, { inset: 0.55, scale: 0.8, block: 0.55 }),
  lineProp('sugiCedar', ROUTES.main, { z: -24.0 }, -1, { inset: 0.5, scale: 0.55, block: 0.46 }),
  lineProp('largeBoulder', ROUTES.main, { z: -34.4 }, 1, { inset: 0.55, scale: 0.8, block: 0.55 }),
  lineProp('japaneseBlackPine', ROUTES.main, { z: -58.8 }, 1, { inset: 0.5, scale: 0.7, block: 0.58 }),
  lineProp('rockSpire', ROUTES.hollow, { t: 0.42 }, 1, { inset: 0.55, scale: 0.68, block: 0.4 }),
  lineProp('taihuRock', ROUTES.hollow, { t: 0.78 }, -1, { inset: 0.48, scale: 0.9, block: 0.38 }),
  // 山门广场边两棵老树（镇山碑在右边，不挡碑）
  { id: 'sugiCedar', x: -8.2, z: -84.0, yaw: 0.4, scale: 0.62, block: 0.48 },
  { id: 'sculptedPine', x: -6.6, z: -85.8, yaw: 0.2, scale: 0.68, block: 0.46 },
  ...EDGE_FENCES,
];

/** 山坳里的小泉。 */
export const POOLS = [{ x: 16.4, z: 31.6, rx: 2.0, rz: 1.6 }];

/** 冷山里的几点灯（铁灯柱顶上）。 */
export const WARM_LIGHTS = [
  { x: 4.0, z: 96.2, dy: 2.15, intensity: 3.4, distance: 9.5, color: '#ffbf7c' },
  { x: -8.8, z: 61.2, dy: 2.15, intensity: 3.2, distance: 9.0, color: '#ffbf7c' },
  { x: 4.8, z: 24.2, dy: 2.15, intensity: 3.2, distance: 9.0, color: '#ffc185' },
  { x: -8.0, z: -52.4, dy: 2.15, intensity: 3.2, distance: 9.0, color: '#ffbf7c' },
  { x: 4.2, z: -77.2, dy: 2.15, intensity: 3.6, distance: 10.0, color: '#ffc185' },
];

/** 远景与崖坡上的大石、老树；不进碰撞，也不挡路。 */
export const SCENERY = [
  { id: 'rockOutcrop', x: -18, z: 96, yaw: 0.3, scale: 2.4 },
  { id: 'rockOutcrop', x: 19, z: 74, yaw: 1.1, scale: 2.6 },
  { id: 'rockSpire', x: -21, z: 62, yaw: 0.5, scale: 2.8 },
  { id: 'rockOutcrop', x: 25, z: 14, yaw: 0.8, scale: 2.3 },
  { id: 'rockSpire', x: -23, z: -34, yaw: 1.2, scale: 2.4 },
  { id: 'rockOutcrop', x: 23, z: -46, yaw: 0.6, scale: 2.5 },
  { id: 'rockOutcrop', x: -24, z: -72, yaw: 1.4, scale: 2.2 },
  { id: 'rockSpire', x: 20, z: -90, yaw: 0.2, scale: 2.2 },
  { id: 'windblownLarch', x: -16, z: 58, yaw: 0.4, scale: 0.85 },
  { id: 'windblownLarch', x: 22, z: 8, yaw: 1.3, scale: 0.72 },
  { id: 'windblownLarch', x: -19, z: -50, yaw: 0.8, scale: 0.88 },
  { id: 'windblownLarch', x: 17, z: -66, yaw: 2.0, scale: 0.75 },
  { id: 'mossyStoneSteps', x: 16.2, z: 52.0, yaw: 0.75, scale: 0.82, dy: -0.25 },
  { id: 'boulderFieldCluster', x: -14, z: 88, yaw: 0.2, scale: 2.1 },
  { id: 'largeBoulder', x: 12.6, z: 56.2, yaw: 0.8, scale: 2.2 },
];
