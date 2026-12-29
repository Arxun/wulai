import {
  makeRoute, placeOnRoute, routeFrameAt, routeFrameAtZ, lightOnRoute, yawToFaceRoute,
} from '../kit/ch5Network';
import { marketAExtra, CH5_STORY_SPOTS } from '../ch5UpgradeData';

/** 第五章第二张：云海夜市入口 · 岁街 · 无名巷（摊开的街区，不是一条直街）。 */
export const MAP_SIZE = 260;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 28;
export const CLOUD_Y = 1.2;
export const BASE = 5.8;

export const SPAWN = [0, 84];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.26;
export const SPAWN_DIST = 7.2;

const MAIN_CTRL = [
  [0, 121, 6.4],
  [0, 112, 8.2],
  [0, 102, 8.6],
  [0, 92, 6.4],
  [1.2, 82, 5.4],
  [-1.2, 70, 5.4],
  [-2.0, 60, 5.4],
  [0.4, 50, 6.0],
  [0.6, 40, 6.4],
  [1.6, 30, 5.4],
  [2.4, 18, 5.2],
  [2.2, 8, 5.4],
  [0.4, -4, 5.2],
  [-1.6, -18, 5.2],
  [-0.6, -32, 5.4],
  [0.2, -44, 5.6],
  [0, -58, 6.0],
  [0, -70, 7.6],
  [0, -80, 7.8],
  [0, -90, 6.8],
  [0, -100, 6.2],
  [0, -106, 6.0],
];

const EAST_CTRL = [
  [2, 62, 4.8],
  [16, 63, 4.4],
  [30, 60, 4.2],
  [44, 52, 4.2],
  [52, 40, 4.2],
  [54, 26, 4.2],
  [48, 12, 4.2],
  [36, 6, 4.4],
  [22, 8, 4.4],
  [10, 12, 4.6],
  [2, 12, 4.8],
];

const WEST_CTRL = [
  [-2, 66, 4.8],
  [-16, 66, 4.4],
  [-30, 62, 4.2],
  [-42, 52, 4.2],
  [-49, 38, 4.2],
  [-47, 24, 4.2],
  [-38, 14, 4.2],
  [-24, 12, 4.4],
  [-10, 16, 4.6],
  [-1, 16, 4.8],
];

const DARK_CTRL = [
  [1, -2, 2.6],
  [12, -6, 2.3],
  [24, -10, 2.2],
  [34, -20, 2.2],
  [36, -32, 2.2],
  [28, -42, 2.2],
  [16, -46, 2.3],
  [4, -46, 2.5],
  [-1, -42, 2.7],
];

export const ROUTES = {
  main: makeRoute(MAIN_CTRL, 2.0),
  east: makeRoute(EAST_CTRL, 2.0),
  west: makeRoute(WEST_CTRL, 2.0),
  dark: makeRoute(DARK_CTRL, 1.6),
};

/** 大块可走的土院/院落（填在街坊中间，建筑坐在上面）。 */
const loopPoly = (route) => route.points.map((p) => [p[0], p[1]]);

export const PADS = [
  // 街坊中间整块是土院：多边形的边就压在围街的中心线上，和街面接得严丝合缝
  { id: 'east-block', poly: loopPoly(ROUTES.east) },
  { id: 'west-block', poly: loopPoly(ROUTES.west) },
  { id: 'dark-block', poly: loopPoly(ROUTES.dark) },
  { id: 'tower-pad', x: -10, z: 100, rx: 6.4, rz: 6.0 },
  { id: 'pagoda-isle', x: 94, z: -110, rx: 6.5, rz: 6.5 },
];

/** 木台广场（本图没有独立木台广场，街口直接放宽在街道上）。 */
export const PLAZAS = [];

export const SOUTH_ARCH = { x: 0, z: 108, yaw: 0, label: '云海夜市', scale: 0.95 };
export const NORTH_ARCH = { x: 0, z: -92, yaw: 0, label: '灯街', scale: 0.95 };
export const ARCHES = [SOUTH_ARCH, NORTH_ARCH];

export const BUILDINGS = [
  { id: 'drumTower', x: -10, z: 100, yaw: Math.PI / 2, scale: 0.9, hw: 2.0, hd: 2.0 },
  { id: 'courtyardResidence', x: 23, z: 38, yaw: -0.12, scale: 0.72, hw: 5.8, hd: 5.8 },
  { id: 'wineInn', x: 40, z: 21, yaw: -1.1, scale: 0.8, hw: 3.2, hd: 3.2 },
  { id: 'rammedEarthFarmhouse', x: -24, z: 45, yaw: 0.08, scale: 0.92, hw: 3.7, hd: 1.9 },
  { id: 'kuraStorehouse', x: -38, z: 25, yaw: 1.3, scale: 0.82, hw: 2.5, hd: 1.7 },
  { id: 'kuraStorehouse', x: 17, z: -25, yaw: 0.25, scale: 0.78, hw: 2.4, hd: 1.6 },
];
for (const b of BUILDINGS) {
  if (!b.fixedYaw) b.yaw = yawToFaceRoute(Object.values(ROUTES), b.x, b.z, { maxDist: 26 });
}

/* ---------------- 摊位 ---------------- */
const STALL_PLANS = [
  // 岁街（主街）两侧
  { route: 'main', z: 100, side: -1, kind: 'sui', seed: 1, cloth: 0 },
  { route: 'main', z: 98, side: 1, kind: 'cloth', seed: 2, cloth: 2 },
  { route: 'main', z: 88, side: -1, kind: 'sui', seed: 3, cloth: 3 },
  { route: 'main', z: 86, side: 1, kind: 'sui', seed: 4, cloth: 1 },
  { route: 'main', z: 78, side: -1, kind: 'paper', seed: 5, cloth: 4 },
  { route: 'main', z: 76, side: 1, kind: 'lantern', seed: 6, cloth: 2 },
  { route: 'main', z: 56, side: -1, kind: 'sui', seed: 7, cloth: 5 },
  { route: 'main', z: 44, side: 1, kind: 'sui', seed: 8, cloth: 0 },
  { route: 'main', z: 40, side: -1, kind: 'cloth', seed: 9, cloth: 1 },
  { route: 'main', z: 32, side: 1, kind: 'sui', seed: 10, cloth: 4 },
  { route: 'main', z: 28, side: -1, kind: 'sui', seed: 11, cloth: 2 },
  { route: 'main', z: 22, side: 1, kind: 'lantern', seed: 12, cloth: 3 },
  { route: 'main', z: 6, side: -1, kind: 'sui', seed: 13, cloth: 1 },
  { route: 'main', z: -8, side: -1, kind: 'sui', seed: 14, cloth: 4 },
  { route: 'main', z: -14, side: 1, kind: 'lantern', seed: 15, cloth: 5 },
  { route: 'main', z: -22, side: -1, kind: 'sui', seed: 16, cloth: 0 },
  { route: 'main', z: -28, side: 1, kind: 'cloth', seed: 17, cloth: 2 },
  { route: 'main', z: -34, side: -1, kind: 'sui', seed: 18, cloth: 3 },
  { route: 'main', z: -56, side: 1, kind: 'paper', seed: 20, cloth: 4 },
  { route: 'main', z: -62, side: -1, kind: 'sui', seed: 21, cloth: 5 },
  { route: 'main', z: -68, side: 1, kind: 'sui', seed: 22, cloth: 1 },
  { route: 'main', z: -76, side: -1, kind: 'lantern', seed: 23, cloth: 0 },
  { route: 'main', z: -80, side: 1, kind: 'paper', seed: 24, cloth: 2 },
  { route: 'main', z: -86, side: -1, kind: 'sui', seed: 25, cloth: 3 },
  { route: 'main', z: -97, side: 1, kind: 'lantern', seed: 26, cloth: 1 },
  // 东横街（环路）
  { route: 'east', t: 0.14, side: 1, kind: 'sui', seed: 31, cloth: 0 },
  { route: 'east', t: 0.24, side: -1, kind: 'cloth', seed: 32, cloth: 1 },
  { route: 'east', t: 0.34, side: 1, kind: 'sui', seed: 33, cloth: 2 },
  { route: 'east', t: 0.44, side: -1, kind: 'paper', seed: 34, cloth: 3 },
  { route: 'east', t: 0.54, side: 1, kind: 'lantern', seed: 35, cloth: 4 },
  { route: 'east', t: 0.64, side: -1, kind: 'sui', seed: 36, cloth: 5 },
  { route: 'east', t: 0.74, side: 1, kind: 'cloth', seed: 37, cloth: 0 },
  { route: 'east', t: 0.84, side: -1, kind: 'sui', seed: 38, cloth: 1 },
  { route: 'east', t: 0.92, side: 1, kind: 'lantern', seed: 39, cloth: 2 },
  // 西巷（环路）
  { route: 'west', t: 0.14, side: -1, kind: 'sui', seed: 41, cloth: 3 },
  { route: 'west', t: 0.24, side: 1, kind: 'cloth', seed: 42, cloth: 4 },
  { route: 'west', t: 0.31, side: -1, kind: 'sui', seed: 43, cloth: 5 },
  { route: 'west', t: 0.46, side: 1, kind: 'paper', seed: 44, cloth: 0 },
  { route: 'west', t: 0.57, side: -1, kind: 'sui', seed: 45, cloth: 1 },
  { route: 'west', t: 0.73, side: 1, kind: 'lantern', seed: 46, cloth: 2 },
  { route: 'west', t: 0.79, side: -1, kind: 'sui', seed: 47, cloth: 3 },
  { route: 'west', t: 0.89, side: 1, kind: 'sui', seed: 48, cloth: 4 },
  // 无名巷：空摊都摆在巷内小院里，不挡窄巷的路
  { x: 8.2, z: -14, yaw: 0.9, kind: 'basic', seed: 51, cloth: 4, label: '空' },
  { x: 9.8, z: -32.5, yaw: -0.8, kind: 'basic', seed: 52, cloth: 0, label: '' },
  { x: 25.5, z: -24.5, yaw: 1.5, kind: 'lantern', seed: 53, cloth: 5 },
  { x: 15.2, z: -36, yaw: 2.0, kind: 'basic', seed: 54, cloth: 2, label: '旧' },
];
export { STALL_PLANS };

export function stallPlace(p) {
  if (p.x != null) return { x: p.x, z: p.z, yaw: p.yaw ?? 0, frame: null };
  return placeOnRoute(ROUTES[p.route ?? 'main'], { ...p, inset: p.inset ?? 1.8 });
}

/* ---------------- 木牌 ---------------- */
export const BOARD_PLANS = [
  { route: 'main', z: 104, side: -1, inset: 0.62, lines: ['岁街'], w: 1.1, bg: '#34261c', fg: '#e8d4ad', seed: 5 },
  { route: 'main', z: -54, side: 1, inset: 0.6, lines: ['晚……'], w: 1.05, bg: '#34261c', fg: '#e8d4ad', seed: 6 },
  { route: 'dark', t: 0.03, side: -1, inset: 0.35, lines: ['无名巷'], w: 1.15, bg: '#33271e', fg: '#e2cfa8', seed: 8 },
];
export function boardPlace(b) {
  return placeOnRoute(ROUTES[b.route ?? 'main'], b);
}

/* ---------------- 灯串 / 暖光 ---------------- */
function lanternLine(route, spec) {
  const f = spec.z != null ? routeFrameAtZ(route, spec.z) : routeFrameAt(route, spec.t ?? 0);
  const span = Math.max(0.65, f.half - (spec.inset ?? 0.5));
  const count = spec.count ?? Math.max(3, Math.round((span * 2) / 1.75));
  return {
    x1: f.x - f.nx * span,
    z1: f.z - f.nz * span,
    x2: f.x + f.nx * span,
    z2: f.z + f.nz * span,
    count,
    height: spec.height ?? 3.05,
    sag: spec.sag ?? 0.55,
    scale: spec.scale ?? 0.92,
    pole: spec.pole !== false,
  };
}

const LINES = [];
for (const z of [112, 100, 88, 76, 66, 54, 48, 36, 26, 18, 8, -10, -22, -34, -46, -56, -66, -76, -86, -96]) {
  LINES.push(lanternLine(ROUTES.main, { z }));
}
for (const t of [0.12, 0.25, 0.38, 0.52, 0.66, 0.8, 0.92]) LINES.push(lanternLine(ROUTES.east, { t, height: 2.95, sag: 0.5, scale: 0.88 }));
for (const t of [0.12, 0.26, 0.4, 0.54, 0.68, 0.82, 0.93]) LINES.push(lanternLine(ROUTES.west, { t, height: 2.95, sag: 0.5, scale: 0.88 }));
for (const t of [0.22, 0.46, 0.7, 0.9]) LINES.push(lanternLine(ROUTES.dark, { t, height: 2.5, sag: 0.34, scale: 0.8, count: 2 }));
LINES.push({ x1: -3.45, z1: SOUTH_ARCH.z, x2: 3.45, z2: SOUTH_ARCH.z, count: 7, height: 3.7, sag: 0.5, scale: 0.95, pole: false });
LINES.push({ x1: -3.3, z1: NORTH_ARCH.z, x2: 3.3, z2: NORTH_ARCH.z, count: 6, height: 3.55, sag: 0.5, scale: 0.95, pole: false });
export { LINES as LANTERN_LINES };

const WARM = [];
for (const z of [102, 90, 78, 66, 54, 44, 34, 24, 14, 4, -10, -24, -38, -52, -64, -76, -88, -98]) {
  WARM.push(lightOnRoute(ROUTES.main, { z, y: BASE + 2.9, intensity: 4.7, distance: 13 }));
}
for (const t of [0.22, 0.5, 0.78]) WARM.push(lightOnRoute(ROUTES.east, { t, y: BASE + 2.7, intensity: 4.1, distance: 11 }));
for (const t of [0.22, 0.5, 0.78]) WARM.push(lightOnRoute(ROUTES.west, { t, y: BASE + 2.7, intensity: 4.1, distance: 11 }));
for (const t of [0.3, 0.72]) WARM.push(lightOnRoute(ROUTES.dark, { t, y: BASE + 2.1, intensity: 2.6, distance: 8 }));
WARM.push(
  { x: 22, y: BASE + 2.8, z: 36, intensity: 4.2, distance: 12 },
  { x: -24, y: BASE + 2.6, z: 42, intensity: 4.0, distance: 11 },
  { x: 17, y: BASE + 2.3, z: -24, intensity: 2.4, distance: 8 },
  { x: -10, y: BASE + 3.6, z: 100, intensity: 4.6, distance: 13 },
);
export { WARM as WARM_LIGHTS };

/* ---------------- Polyfork 建筑以外的树石、灯架、道具 ---------------- */
const darkSpot = (t, side) => placeOnRoute(ROUTES.dark, { t, side, inset: 0.4 });

export const PROPS = [
  { id: 'guardianBeast', x: -4.8, z: 105.2, yaw: 0.35, scale: 0.82, block: 0.5 },
  { id: 'guardianBeast', x: 4.8, z: 105.2, yaw: -0.35, scale: 0.82, block: 0.5 },
  { id: 'scholar', x: -5.8, z: 94.5, yaw: 0.4, scale: 0.62, block: 0.6 },
  { id: 'weepingWillow', x: 11.5, z: 49, yaw: 0.5, scale: 0.7, block: 0.55 },
  { id: 'cherryTree', x: 27, z: 24, yaw: 1.2, scale: 0.8, block: 0.5 },
  { id: 'jujubeTree', x: -31, z: 51, yaw: 0.3, scale: 0.85, block: 0.55 },
  { id: 'japaneseMaple', x: -12, z: 56, yaw: 1.7, scale: 0.85, block: 0.5 },
  { id: 'bambooClump', x: 19.5, z: -15, yaw: 0.2, scale: 0.55, block: 0.75 },
  { id: 'roofedWell', x: -24, z: 29, yaw: 0.4, scale: 0.82, block: 1.05 },
  { id: 'tsukubaiBasin', x: 16.2, z: 31.5, yaw: 0.2, scale: 0.9, block: 0.38 },
  { id: 'wineJar', x: 35.2, z: 24.2, yaw: 0.5, scale: 1.0, block: 0.25 },
  { id: 'wineJar', x: -19.6, z: 40.6, yaw: 1.2, scale: 0.9, block: 0.24 },
  { id: 'barrel', x: 43.8, z: 25.5, yaw: 0.2, scale: 0.9, block: 0.32 },
  { id: 'barrel', x: 21, z: -22, yaw: 0.8, scale: 0.82, block: 0.3 },
  { id: 'barrel', x: -29.5, z: 14.8, yaw: 1.4, scale: 0.8, block: 0.3 },
  { id: 'handCart', x: -20, z: 22, yaw: 0.9, scale: 0.9, block: 0.65 },
  { id: 'oxCart', x: 31, z: 27, yaw: 1.2, scale: 0.9, block: 0.85 },
  { id: 'bench', x: -4.6, z: 46, yaw: 1.3, scale: 0.9, block: 0.5 },
  { id: 'bench', x: 10.5, z: -8.5, yaw: 1.5, scale: 0.85, block: 0.48 },
  { id: 'noboriBanner', x: 4.4, z: 112.5, yaw: 0.2, scale: 0.9, block: 0.1 },
  { id: 'noboriBanner', x: -4.4, z: 112.5, yaw: -0.2, scale: 0.9, block: 0.1 },
  { id: 'noboriBanner', x: 4.2, z: -88.5, yaw: 0.1, scale: 0.9, block: 0.1 },
  { id: 'factionBannerPole', x: 5.2, z: 101.5, yaw: 0.4, scale: 0.82, noBlock: true },
  { id: 'bronzeLampStand', x: -7.2, z: 98.6, yaw: 0.6, scale: 0.9, block: 0.12 },
  { id: 'bronzeLampStand', x: 2.2, z: 52.4, yaw: 1.3, scale: 0.9, block: 0.12 },
  { id: 'kagaribiFireBasket', x: -5.6, z: 101.8, yaw: 0.3, scale: 0.9, block: 0.25 },
  { id: 'kagaribiFireBasket', x: 1.4, z: 42.5, yaw: 0.6, scale: 0.85, block: 0.24 },
  { id: 'andonLantern', ...darkSpot(0.25, 1), yaw: 0.4, scale: 0.9, block: 0.14 },
  { id: 'andonLantern', ...darkSpot(0.55, -1), yaw: 1.1, scale: 0.8, block: 0.14 },
  { id: 'andonLantern', ...darkSpot(0.86, 1), yaw: 0.8, scale: 0.75, block: 0.14 },
  { id: 'bambooNoticeBoard', x: 4.8, z: 91.5, yaw: -1.35, scale: 0.82, block: 1.05 },
  { id: 'taihuRock', x: 24, z: -30, yaw: 0.4, scale: 1.2, block: 0.42 },
  { id: 'marketStall', x: -5.2, z: 100.4, yaw: Math.PI / 2, scale: 0.82, block: 1.55 },
];

/** 无名巷与院落的零碎道具（项目自带的破木箱、陶罐、竹筐，不挡路心）。 */
const scatterAt = (t, side, kind, yaw, scale) => {
  const p = placeOnRoute(ROUTES.dark, { t, side, inset: 0.32 });
  return { kind, x: p.x, z: p.z, yaw, scale };
};
export const SCATTER_PROPS = [
  scatterAt(0.1, 1, 'crate', 0.3, 0.9),
  scatterAt(0.3, -1, 'crate', 1.1, 0.78),
  scatterAt(0.46, 1, 'jar', 0.4, 1.0),
  scatterAt(0.64, -1, 'basket', 0.8, 0.95),
  scatterAt(0.74, 1, 'paperLantern', 2.2, 0.72),
  scatterAt(0.9, -1, 'jar', 1.2, 0.9),
  { kind: 'crate', x: 14.2, z: -30.2, yaw: 0.8, scale: 0.88 },
  { kind: 'jar', x: 20.6, z: -28.4, yaw: 0.2, scale: 0.9 },
];

/** 远景/装饰：不参与碰撞，放在院子边上或牌楼前后。 */
export const SCENERY = [
  { id: 'karstPeak', x: -100, z: -116, y: 0.6, yaw: 0.5, scale: 2.4, noShadow: true },
  { id: 'karstPeak', x: 112, z: -96, y: 0.6, yaw: 1.6, scale: 2.0, noShadow: true },
  { id: 'chinesePagoda', x: 94, z: -110, y: BASE, yaw: -0.4, scale: 1.05, noShadow: true },
];

/** 从别的图走进来落在哪（也用于测试）。 */
export const LAND = {
  south: { x: 0, z: 105, yaw: 0 },
  north: { x: 0, z: -88, yaw: Math.PI },
};

/* ---------------- 建模升级新增：月洞门、落地道具、额外碰撞与剧情锚点 ---------------- */
const EXTRA = marketAExtra(ROUTES);
PROPS.push(...EXTRA.props);
export const EXTRA_CIRCLES = EXTRA.extraCircles;
export const EXTRA_OBBS = EXTRA.extraObbs;
export const MOON_GATES = EXTRA.moonGates;
export const STORY_SPOTS = CH5_STORY_SPOTS['ch5-market-a'];
