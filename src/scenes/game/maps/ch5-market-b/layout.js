import {
  makeRoute, placeOnRoute, routeFrameAt, routeFrameAtZ, lightOnRoute, yawToFaceRoute,
} from '../kit/ch5Network';
import { marketBExtra, CH5_STORY_SPOTS } from '../ch5UpgradeData';

/** 第五章第三张：云海夜市后段 · 灯街 / 纸街 / 食街 / 云海边栈台 / 出口。 */
export const MAP_SIZE = 260;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 28;
export const CLOUD_Y = 1.2;
export const BASE = 6.1;

export const SPAWN = [0, 84];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.26;
export const SPAWN_DIST = 7.2;

const MAIN_CTRL = [
  [0, 121, 6.4],
  [0, 112, 8.2],
  [0, 104, 8.4],
  [0, 96, 6.8],
  [-1.2, 86, 5.6],
  [0.8, 76, 5.6],
  [1.6, 66, 6.4],
  [0, 58, 6.8],
  [-1.6, 50, 5.6],
  [-2.4, 40, 5.4],
  [-1, 28, 5.2],
  [0.8, 18, 5.2],
  [1.4, 8, 5.4],
  [0, -4, 5.2],
  [-1.4, -18, 5.2],
  [-0.4, -32, 5.4],
  [0.8, -44, 5.6],
  [0, -58, 6.0],
  [0, -70, 6.4],
  [0, -82, 6.2],
  [0, -92, 5.8],
  [0, -104, 5.6],
  [0, -108, 5.4],
];

// 食街：东侧一圈，围出食街广场和汤棚
const FOOD_CTRL = [
  [1, -2, 4.8],
  [16, 0, 4.4],
  [30, -6, 4.2],
  [40, -18, 4.2],
  [42, -32, 4.2],
  [36, -44, 4.2],
  [24, -52, 4.4],
  [12, -52, 4.6],
  [2, -50, 4.8],
];

// 灯街西巷 + 纸坊大院子：西侧一大圈，接云海边栈台
const WEST_CTRL = [
  [-1, 46, 4.8],
  [-16, 48, 4.4],
  [-30, 42, 4.2],
  [-44, 32, 4.2],
  [-52, 18, 4.2],
  [-54, 2, 4.2],
  [-50, -14, 4.2],
  [-46, -30, 4.2],
  [-38, -44, 4.2],
  [-24, -52, 4.4],
  [-10, -50, 4.6],
  [0, -48, 4.8],
];

export const ROUTES = {
  main: makeRoute(MAIN_CTRL, 2.0),
  food: makeRoute(FOOD_CTRL, 2.0),
  west: makeRoute(WEST_CTRL, 2.0),
};

export const VIEW = { x: -66, z: 6, rx: 10.0, rz: 8.5 };
export const VIEW_ENTRY_ANGLE = Math.atan2(-4, 12);
export const VIEW_STALL = { kind: 'lantern', x: -69.5, z: 7.6, yaw: 2.0, scale: 0.9, seed: 61, cloth: 0, label: '梦灯' };

const loopPoly = (route) => route.points.map((p) => [p[0], p[1]]);

export const PADS = [
  { id: 'food-block', poly: loopPoly(ROUTES.food) },
  { id: 'west-block', poly: loopPoly(ROUTES.west) },
  { id: 'exit-landing', x: 0, z: -108.2, rx: 4.8, rz: 2.0 },
  { id: 'pagoda-isle', x: -36, z: -136, rx: 7.5, rz: 7.5 },
];
export const PLAZAS = [VIEW];

export const SOUTH_ARCH = { x: 0, z: 108, yaw: 0, label: '灯街', scale: 0.95 };
export const ARCHES = [SOUTH_ARCH];

export const BUILDINGS = [
  { id: 'courtyardResidence', x: -27, z: -4, yaw: Math.PI / 2, scale: 0.74, hw: 5.92, hd: 5.92 },
  { id: 'kuraStorehouse', x: -38, z: -24, yaw: 1.3, scale: 0.8, hw: 2.4, hd: 1.6 },
  { id: 'machiyaTownhouse', x: -18, z: -28, yaw: 1.6, scale: 0.85, hw: 3.4, hd: 1.7 },
  { id: 'openFrontTeahouse', x: 24, z: -24, yaw: -Math.PI / 2, scale: 0.95, hw: 1.9, hd: 1.9 },
  { id: 'windlassWell', x: 15, z: -36, yaw: 0.4, scale: 0.72, hw: 1.45, hd: 1.45 },
];
for (const b of BUILDINGS) {
  if (!b.fixedYaw) b.yaw = yawToFaceRoute(Object.values(ROUTES), b.x, b.z, { maxDist: 26 });
}


/* ---------------- 摊位 ---------------- */
const STALL_PLANS = [
  // 灯街（南段主街）
  { route: 'main', z: 101, side: -1, kind: 'lantern', seed: 1, cloth: 0 },
  { route: 'main', z: 99, side: 1, kind: 'lantern', seed: 2, cloth: 4 },
  { route: 'main', z: 90, side: -1, kind: 'lantern', seed: 3, cloth: 2 },
  { route: 'main', z: 88, side: 1, kind: 'cloth', seed: 4, cloth: 1 },
  { route: 'main', z: 80, side: -1, kind: 'lantern', seed: 5, cloth: 5 },
  { route: 'main', z: 78, side: 1, kind: 'lantern', seed: 6, cloth: 3 },
  { route: 'main', z: 70, side: -1, kind: 'lantern', seed: 7, cloth: 0 },
  { route: 'main', z: 68, side: 1, kind: 'basic', seed: 8, cloth: 2, label: '灯油' },
  { route: 'main', z: 60, side: -1, kind: 'lantern', seed: 9, cloth: 4 },
  { route: 'main', z: 58, side: 1, kind: 'lantern', seed: 10, cloth: 1 },
  // 纸街（中段主街）
  { route: 'main', z: 50, side: 1, kind: 'paper', seed: 11, cloth: 4 },
  { route: 'main', z: 56, side: -1, kind: 'paper', seed: 12, cloth: 2 },
  { route: 'main', z: 40, side: 1, kind: 'paper', seed: 13, cloth: 0 },
  { route: 'main', z: 38, side: -1, kind: 'paper', seed: 14, cloth: 5 },
  { route: 'main', z: 30, side: 1, kind: 'paper', seed: 15, cloth: 1 },
  { route: 'main', z: 28, side: -1, kind: 'paper', seed: 16, cloth: 3 },
  { route: 'main', z: 20, side: 1, kind: 'paper', seed: 17, cloth: 2 },
  { route: 'main', z: 18, side: -1, kind: 'paper', seed: 18, cloth: 4 },
  { route: 'main', z: 10, side: 1, kind: 'paper', seed: 19, cloth: 0 },
  // 食街（东圈 + 主街北段）
  { route: 'food', t: 0.12, side: 1, kind: 'soup', seed: 21, cloth: 1 },
  { route: 'food', t: 0.24, side: -1, kind: 'soup', seed: 22, cloth: 5 },
  { route: 'food', t: 0.36, side: 1, kind: 'soup', seed: 23, cloth: 0 },
  { route: 'food', t: 0.48, side: -1, kind: 'soup', seed: 24, cloth: 3 },
  { route: 'food', t: 0.6, side: 1, kind: 'soup', seed: 25, cloth: 2 },
  { route: 'food', t: 0.72, side: -1, kind: 'soup', seed: 26, cloth: 4 },
  { route: 'food', t: 0.84, side: 1, kind: 'soup', seed: 27, cloth: 1 },
  { route: 'main', z: -10, side: -1, kind: 'soup', seed: 28, cloth: 3 },
  { route: 'main', z: -26, side: -1, kind: 'soup', seed: 29, cloth: 0 },
  { route: 'main', z: -38, side: -1, kind: 'soup', seed: 30, cloth: 2 },
  // 西巷 / 纸坊圈
  { route: 'west', t: 0.1, side: -1, kind: 'lantern', seed: 31, cloth: 5 },
  { route: 'west', t: 0.2, side: 1, kind: 'paper', seed: 32, cloth: 2 },
  { route: 'west', t: 0.32, side: -1, kind: 'paper', seed: 33, cloth: 4 },
  { route: 'west', t: 0.44, side: 1, kind: 'cloth', seed: 34, cloth: 1 },
  { route: 'west', t: 0.56, side: -1, kind: 'paper', seed: 35, cloth: 0 },
  { route: 'west', t: 0.68, side: 1, kind: 'lantern', seed: 36, cloth: 3 },
  { route: 'west', t: 0.8, side: -1, kind: 'paper', seed: 37, cloth: 5 },
  { route: 'west', t: 0.9, side: 1, kind: 'cloth', seed: 38, cloth: 2 },
  // 北段出口
  { route: 'main', z: -60, side: 1, kind: 'lantern', seed: 41, cloth: 0 },
  { route: 'main', z: -68, side: -1, kind: 'paper', seed: 42, cloth: 1 },
  { route: 'main', z: -78, side: 1, kind: 'lantern', seed: 43, cloth: 5 },
  { route: 'main', z: -84, side: -1, kind: 'basic', seed: 44, cloth: 2, label: '茶' },
  { route: 'main', z: -96, side: 1, kind: 'lantern', seed: 45, cloth: 4 },
];
export { STALL_PLANS };
export function stallPlace(p) {
  if (p.x != null) return { x: p.x, z: p.z, yaw: p.yaw ?? 0, frame: null };
  return placeOnRoute(ROUTES[p.route ?? 'main'], { ...p, inset: p.inset ?? 1.8 });
}

/* ---------------- 木牌 ---------------- */
export const BOARD_PLANS = [
  { route: 'main', z: 92, side: -1, inset: 0.62, lines: ['灯街'], w: 0.95, bg: '#34261c', fg: '#e9d5ac', seed: 3 },
  { route: 'main', z: 44, side: 1, inset: 0.6, lines: ['纸街'], w: 0.95, bg: '#33271f', fg: '#e5cfab', seed: 4 },
  { route: 'main', z: -8, side: -1, inset: 0.6, lines: ['食街'], w: 0.95, bg: '#34251b', fg: '#ead4a9', seed: 5 },
  { route: 'west', t: 0.5, side: -1, inset: 0.42, lines: ['云海边'], w: 1.1, bg: '#30251c', fg: '#e6d3ae', seed: 6 },
];
/** 出口石阶两侧收口石栏（与碰撞盒同源），防止绕开石阶触发区上台阶。 */
export const EXIT_STAIR_RAILS = [
  { x: -4.5, z: -108.8, w: 4.6, h: 1.05, d: 0.42 }, // x ∈ [-6.8, -2.2]
  { x: 4.5, z: -108.8, w: 4.6, h: 1.05, d: 0.42 },  // x ∈ [2.2, 6.8]
];
export const EXIT_STAIR_RAIL_BOXES = EXIT_STAIR_RAILS.map((r) => ({ x: r.x, z: r.z, yaw: 0, hw: r.w / 2, hd: r.d / 2, tag: 'exitRail' }));
// 石阶两侧黑色旧石柱墩连续碰撞（ExitStairs 中 4 段 1.5m 深石柱连成的整体）
export const EXIT_STAIR_PIER_BOXES = [
  { x: -2.55, z: -112.25, yaw: 0, hw: 0.3, hd: 3.0, tag: 'exitPier' },
  { x: 2.55, z: -112.25, yaw: 0, hw: 0.3, hd: 3.0, tag: 'exitPier' },
];

/** 出口石阶旁「天都峰」旧石碑：已接第六程，石阶与石碑即去天都峰长路的入口标志。 */
export const EXIT_STELE = { x: 3.25, z: -110.8, yaw: -0.3, lines: ['天都峰'], w: 0.3, h: 1.4, posts: false, vertical: true, sink: 0.2, bg: '#54544f', fg: '#e8e1ce', seed: 7 };
export function boardPlace(b) {
  return placeOnRoute(ROUTES[b.route ?? 'main'], b);
}

/* ---------------- 灯串 / 纸串 ---------------- */
function lineOn(route, spec) {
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

const LANTERN_LINES = [];
for (const z of [112, 102, 92, 82, 74, 66, 58, -8, -18, -28, -38, -48, -58, -68, -78, -88, -98]) {
  LANTERN_LINES.push(lineOn(ROUTES.main, { z }));
}
for (const t of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) LANTERN_LINES.push(lineOn(ROUTES.food, { t, height: 2.9, sag: 0.48, scale: 0.88 }));
for (const t of [0.12, 0.3, 0.5, 0.68, 0.85]) LANTERN_LINES.push(lineOn(ROUTES.west, { t, height: 2.9, sag: 0.5, scale: 0.88 }));
LANTERN_LINES.push({ x1: -3.45, z1: SOUTH_ARCH.z, x2: 3.45, z2: SOUTH_ARCH.z, count: 7, height: 3.7, sag: 0.5, scale: 0.95, pole: false });

// 纸街：旧信、纸条挂成一串串
const PAPER_LINES = [];
for (const z of [46, 36, 26, 14, 4]) PAPER_LINES.push(lineOn(ROUTES.main, { z, inset: 0.42, count: 9, height: 2.78, sag: 0.5, scale: 0.9 }));
for (const t of [0.34, 0.52, 0.72]) PAPER_LINES.push(lineOn(ROUTES.west, { t, inset: 0.4, count: 7, height: 2.7, sag: 0.45, scale: 0.86 }));

export const ALL_LANTERN_LINES = LANTERN_LINES;
export const ALL_PAPER_LINES = PAPER_LINES;
export const ALL_SUPPORT_LINES = [...LANTERN_LINES, ...PAPER_LINES];

export function lanternPolePoints() {
  return [...LANTERN_LINES, ...PAPER_LINES].filter((l) => l.pole !== false).flatMap((l) => [
    [l.x1, l.z1], [l.x2, l.z2],
  ]);
}

const WARM = [];
for (const z of [104, 92, 80, 68, 56, 46, 36, 26, 16, 6, -8, -20, -32, -44, -56, -68, -80, -90, -100]) {
  WARM.push(lightOnRoute(ROUTES.main, { z, y: BASE + 2.9, intensity: 4.7, distance: 13 }));
}
for (const t of [0.16, 0.4, 0.64, 0.86]) WARM.push(lightOnRoute(ROUTES.food, { t, y: BASE + 2.7, intensity: 4.2, distance: 11 }));
for (const t of [0.16, 0.38, 0.6, 0.82]) WARM.push(lightOnRoute(ROUTES.west, { t, y: BASE + 2.7, intensity: 4.0, distance: 11 }));
WARM.push(
  { x: 24, y: BASE + 2.8, z: -22, intensity: 4.6, distance: 13 },
  { x: -67, y: BASE + 2.6, z: 6, intensity: 4.2, distance: 12 },
  { x: 0, y: BASE + 2.8, z: 104, intensity: 4.7, distance: 13 },
  { x: 0, y: BASE + 2.8, z: -104, intensity: 4.2, distance: 12 },
);
export { WARM as WARM_LIGHTS };

/* ---------------- 树石、器物、灯架 ---------------- */
const sideSpot = (route, where, side, inset = 0.5) => placeOnRoute(route, { ...where, side, inset });

export const PROPS = [
  { id: 'weepingWillow', x: -6.0, z: 91.5, yaw: 0.4, scale: 0.62, block: 0.5 },
  { id: 'cherryTree', x: -6.4, z: 99.5, yaw: 1.0, scale: 0.68, block: 0.5 },
  { id: 'cherryTree', x: -10, z: -10, yaw: 0.7, scale: 0.75, block: 0.5 },
  { id: 'japaneseMaple', x: -31, z: -36, yaw: 1.6, scale: 0.85, block: 0.5 },
  { id: 'weepingWillow', x: -45, z: 10, yaw: 0.2, scale: 0.62, block: 0.5 },
  { id: 'jujubeTree', x: 33, z: -36, yaw: 0.3, scale: 0.85, block: 0.55 },
  { id: 'bambooClump', x: 12, z: -20, yaw: 0.5, scale: 0.5, block: 0.7 },
  { id: 'tsukubaiBasin', x: -19.5, z: 2.5, yaw: 0.5, scale: 0.9, block: 0.36 },
  { id: 'teahouseBench', x: 20.5, z: -20.4, yaw: 0.15, scale: 0.95, block: 0.45 },
  { id: 'teahouseBench', x: 27.6, z: -20.6, yaw: -0.1, scale: 0.95, block: 0.45 },
  { id: 'teahouseBench', x: 24.2, z: -29.8, yaw: 1.55, scale: 0.95, block: 0.45 },
  { id: 'wineJar', x: 27.8, z: -27.2, yaw: 0.5, scale: 1.0, block: 0.25 },
  { id: 'wineJar', x: 21.2, z: -27.6, yaw: 1.2, scale: 0.9, block: 0.24 },
  { id: 'barrel', x: 28.4, z: -30.2, yaw: 0.4, scale: 0.85, block: 0.3 },
  { id: 'barrel', x: -16.6, z: -6.2, yaw: 0.9, scale: 0.9, block: 0.3 },
  { id: 'handCart', x: -13, z: -31, yaw: 0.7, scale: 0.9, block: 0.65 },
  { id: 'oxCart', x: 11, z: -40, yaw: 1.1, scale: 0.9, block: 0.85 },
  { id: 'kagaribiFireBasket', x: 20.4, z: -27.6, yaw: 0.4, scale: 0.9, block: 0.24 },
  { id: 'taihuRock', x: -11, z: -10, yaw: 0.3, scale: 1.15, block: 0.4 },
  { id: 'bronzeLampStand', x: 30.5, z: -22.5, yaw: 0.8, scale: 0.9, block: 0.12 },
  { id: 'bronzeLampStand', x: -62.4, z: 3.4, yaw: 0.2, scale: 0.9, block: 0.12 },
  { id: 'andedLanternPlaceholder', x: 0, z: 0, yaw: 0, scale: 0 },
];
PROPS.pop();

const benchPos = placeOnRoute(ROUTES.main, { z: 54, side: -1, inset: 0.7 });
PROPS.push({ id: 'bench', x: benchPos.x, z: benchPos.z, yaw: 1.4, scale: 0.9, block: 0.5 });

for (const [t, side] of [[0.2, 1], [0.42, -1], [0.62, 1], [0.8, -1]]) {
  const p = sideSpot(ROUTES.west, { t }, side, 0.36);
  PROPS.push({ id: 'andonLantern', x: p.x, z: p.z, yaw: 0.4, scale: 0.85, block: 0.14 });
}
for (const z of [42, 22, 2]) {
  const p = sideSpot(ROUTES.main, { z }, -1, 0.34);
  PROPS.push({ id: 'andonLantern', x: p.x, z: p.z, yaw: 0.4, scale: 0.85, block: 0.14 });
}


export const VIEW_STALL_PLAN = VIEW_STALL;

export const SCENERY = [
  { id: 'chinesePagoda', x: -36, z: -136, y: BASE, yaw: 0.6, scale: 1.05, noShadow: true },
  { id: 'japaneseMaple', x: -30.5, z: -132.5, y: BASE, yaw: 0.2, scale: 0.8, noShadow: true },
  { id: 'karstPeak', x: 64, z: -130, y: 0.4, yaw: 1.4, scale: 2.0, noShadow: true },
];

export const LAND = { south: { x: 0, z: 105, yaw: 0 } };

/* ---------------- 建模升级新增：落地汤锅/卷轴架、宫灯柱与独桌碰撞、剧情锚点 ---------------- */
const EXTRA = marketBExtra(ROUTES);
PROPS.push(...EXTRA.props);
export const EXTRA_CIRCLES = EXTRA.extraCircles;
export const EXTRA_OBBS = EXTRA.extraObbs;
export const MOON_GATES = EXTRA.moonGates;
export const STORY_SPOTS = CH5_STORY_SPOTS['ch5-market-b'];
