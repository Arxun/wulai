import {
  makeRoute, placeOnRoute, routeFrameAt, routeFrameAtZ, railTrimFor, lightOnRoute, yawToFaceRoute,
} from '../kit/ch5Network';
import { nightroadExtra, CH5_STORY_SPOTS } from '../ch5UpgradeData';

/** 第五章第一张：夜路 · 云海边缘（山腰小村 / 岔路 / 观云台）。 */
export const MAP_SIZE = 230;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 28;
export const CLOUD_Y = 1.4;
export const BASE = 4.6;

export const SPAWN = [12, 94];
export const SPAWN_YAW = 0.38;
export const SPAWN_PITCH = 0.26;
export const SPAWN_DIST = 7.0;

const SOUTH_CTRL = [
  [16, 108, 4.8], [14, 98, 4.6], [9, 86, 4.6], [4, 78, 5.0], [0, 74, 5.2],
];
const EAST_CTRL = [
  [0, 74, 4.8], [18, 71, 4.4], [28, 59, 4.2], [25, 48, 4.2], [14, 41, 4.4], [4, 40, 4.8], [2, 40, 4.8],
];
const WEST_CTRL = [
  [0, 74, 4.8], [-16, 70, 4.4], [-30, 62, 4.2], [-39, 51, 4.2], [-34, 42, 4.2], [-18, 38, 4.4], [2, 40, 4.8],
];
const NORTH_CTRL = [
  [2, 40, 5.0], [5, 28, 4.5], [2, 16, 4.4], [-4, 4, 4.4], [-6, -10, 4.4], [-4, -24, 4.4],
  [-2, -36, 4.4], [-4, -48, 4.4], [-4, -60, 4.6], [-2, -70, 5.0], [-2, -74, 5.2],
];
// 溪边窄路：从北路的岔口绕到村口
const CREEK_LANE_CTRL = [
  [-4, 4, 3.0], [-16, -2, 2.8], [-26, -12, 2.8], [-32, -24, 2.8], [-30, -36, 2.8],
  [-24, -46, 2.8], [-14, -56, 2.9], [-8, -64, 3.0], [-4, -71, 3.2], [-2, -74, 4.0],
];
const LINK_CTRL = [
  [-3, -35, 3.0], [-14, -36, 2.8], [-24, -36, 2.8], [-31, -36, 2.8],
];
const SPUR_CTRL = [
  [-39, 51, 3.6], [-47, 55, 3.2], [-54, 57, 3.2], [-58, 57, 3.2],
];

export const ROUTES = {
  south: makeRoute(SOUTH_CTRL, 2.0),
  east: makeRoute(EAST_CTRL, 2.0),
  west: makeRoute(WEST_CTRL, 2.0),
  north: makeRoute(NORTH_CTRL, 2.0),
  creek: makeRoute(CREEK_LANE_CTRL, 1.8),
  link: makeRoute(LINK_CTRL, 1.8),
  spur: makeRoute(SPUR_CTRL, 1.8),
};

export const VIEW = { x: -66, z: 58, rx: 9.0, rz: 8.0 };
export const POND = { x: -22, z: -20, rx: 3.2, rz: 2.6 };
export const VIEW_ENTRY_ANGLE = Math.atan2(57 - VIEW.z, -58 - VIEW.x);
export const ENTRANCE = { x: -2, z: -80, rx: 10.5, rz: 8.5 };
export const PLAZAS = [ENTRANCE, VIEW];
export const ARCHES = [{ x: -2, z: -86, yaw: 0, label: '云海夜市', scale: 0.95 }];

const loopPoly = (route) => route.points.map((p) => [p[0], p[1]]);
const sliceZ = (route, zMax, zMin) => route.points
  .filter((p) => p[1] <= zMax && p[1] >= zMin)
  .map((p) => [p[0], p[1]]);

// 村心大院：西圈 + 东圈反向围合
const greenPoly = [...loopPoly(ROUTES.west), ...loopPoly(ROUTES.east).reverse()];
// 北面两个院子：北路做东边，溪边路做西边，横巷收口
const north1Poly = [
  ...sliceZ(ROUTES.north, 4.2, -36),
  ...loopPoly(ROUTES.link),
  ...sliceZ(ROUTES.creek, 4.2, -36).reverse(),
];
const north2Poly = [
  ...sliceZ(ROUTES.north, -35.5, -80),
  ...sliceZ(ROUTES.creek, -35.5, -80).reverse(),
];

export const PADS = [
  { id: 'j1', x: 0, z: 74, rx: 9.0, rz: 8.0 },
  { id: 'j2', x: 2, z: 40, rx: 9.5, rz: 8.5 },
  { id: 'green', poly: greenPoly },
  { id: 'shrine', x: -45, z: 42, rx: 8.0, rz: 7.0 },
  { id: 'north1', poly: north1Poly },
  { id: 'north2', poly: north2Poly },
  { id: 'pagoda-isle', x: -80, z: -86, rx: 6.5, rz: 6.5 },
];

const ALL_SHAPES = [...PADS, ...PLAZAS];
export const RAIL_TRIMS = {
  south: railTrimFor(ROUTES.south, [PADS[0]]),
  east: railTrimFor(ROUTES.east, [PADS[0], PADS[1]]),
  west: railTrimFor(ROUTES.west, [PADS[0], PADS[1]]),
  north: railTrimFor(ROUTES.north, [PADS[1], ENTRANCE]),
  spur: railTrimFor(ROUTES.spur, [VIEW]),
};
export { ALL_SHAPES };

/** 木栈铺在哪些路线；溪边窄路和横巷保持土路。 */
export const DECK_ROUTES = ['south', 'east', 'west', 'north', 'spur'];

/** 夜市入口的旧木牌：远看字多，不解释。 */
export const ENTRANCE_BOARD = {
  x: -7.4, z: -75.6, yaw: 0.28, w: 1.5,
  lines: ['云海有市', '不问来处', '不问归处', '只问价', '不收金银', '不收命', '收……'],
  bg: '#35261b', fg: '#e8d5ad', sub: '#b2946a', seed: 5,
};

export const BUILDINGS = [
  { id: 'courtyardResidence', x: -14, z: 57, yaw: Math.PI / 2, scale: 0.72, hw: 5.76, hd: 5.76 },
  { id: 'openFrontTeahouse', x: -2, z: 55, yaw: Math.PI / 2, scale: 0.95, hw: 1.9, hd: 1.9 },
  { id: 'timberTowerHouse', x: 14, z: 57, yaw: -Math.PI / 2, scale: 0.78, hw: 3.12, hd: 3.12 },
  { id: 'ancestralShrine', x: -45.5, z: 42.5, yaw: 1.0, scale: 0.9, hw: 1.8, hd: 1.8 },
  { id: 'rammedEarthFarmhouse', x: -15, z: -16, yaw: 0.15, scale: 0.86, hw: 3.44, hd: 1.72 },
  { id: 'raisedGranary', x: -14, z: -47, yaw: 0.05, scale: 0.66, hw: 2.7, hd: 1.4 },
  { id: 'drumTower', x: -8.5, z: -80.5, yaw: Math.PI / 2, scale: 0.9, hw: 1.8, hd: 1.8 },
];
for (const b of BUILDINGS) {
  if (!b.fixedYaw) b.yaw = yawToFaceRoute(Object.values(ROUTES), b.x, b.z, { maxDist: 26 });
}


/* ---------------- 灯串 ---------------- */
function lineOn(route, spec) {
  const f = spec.z != null ? routeFrameAtZ(route, spec.z) : routeFrameAt(route, spec.t ?? 0);
  const span = Math.max(0.65, f.half - (spec.inset ?? 0.5));
  const count = spec.count ?? Math.max(3, Math.round((span * 2) / 1.8));
  return {
    x1: f.x - f.nx * span,
    z1: f.z - f.nz * span,
    x2: f.x + f.nx * span,
    z2: f.z + f.nz * span,
    count,
    height: spec.height ?? 2.95,
    sag: spec.sag ?? 0.5,
    scale: spec.scale ?? 0.9,
    pole: spec.pole !== false,
  };
}

export const LANTERN_LINES = [
  ...[0.18, 0.42, 0.66, 0.86].map((t) => lineOn(ROUTES.south, { t })),
  ...[0.14, 0.32, 0.5, 0.68, 0.86].map((t) => lineOn(ROUTES.east, { t })),
  ...[0.14, 0.32, 0.5, 0.68, 0.86].map((t) => lineOn(ROUTES.west, { t })),
  ...[0.08, 0.22, 0.36, 0.5, 0.64, 0.78, 0.92].map((t) => lineOn(ROUTES.north, { t })),
  ...[0.2, 0.42, 0.62, 0.82].map((t) => lineOn(ROUTES.creek, { t, height: 2.35, sag: 0.3, scale: 0.78, count: 2 })),
  lineOn(ROUTES.spur, { t: 0.55, height: 2.45, sag: 0.32, count: 2 }),
  { x1: -6.4, z1: -86, x2: 2.4, z2: -86, count: 4, height: 2.85, sag: 0.45, scale: 0.9, pole: false },
];

/* ---------------- 暖光 ---------------- */
const WARM = [];
const warmAt = (route, t, y, intensity = 4.2, distance = 11) => {
  const f = routeFrameAt(route, t);
  WARM.push({ x: f.x, z: f.z, y, intensity, distance });
};
for (const t of [0.2, 0.55, 0.85]) warmAt(ROUTES.south, t, BASE + 2.7, 4.1, 11);
for (const t of [0.2, 0.5, 0.8]) warmAt(ROUTES.east, t, BASE + 2.7, 4.1, 11);
for (const t of [0.2, 0.5, 0.8]) warmAt(ROUTES.west, t, BASE + 2.7, 4.1, 11);
for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) warmAt(ROUTES.north, t, BASE + 2.7, 4.3, 12);
for (const t of [0.3, 0.7]) warmAt(ROUTES.creek, t, BASE + 2.2, 3.1, 9);
WARM.push(
  { x: -14, y: BASE + 2.7, z: 57, intensity: 4.6, distance: 13 },
  { x: -2, y: BASE + 2.5, z: 55, intensity: 4.4, distance: 12 },
  { x: 14, y: BASE + 3.2, z: 57, intensity: 4.6, distance: 13 },
  { x: 0, y: BASE + 2.6, z: 74, intensity: 4.2, distance: 12 },
  { x: 2, y: BASE + 2.5, z: 40, intensity: 4.1, distance: 11 },
  { x: -45, y: BASE + 2.5, z: 43, intensity: 3.6, distance: 10 },
  { x: -15, y: BASE + 2.4, z: -16, intensity: 3.6, distance: 10 },
  { x: -15, y: BASE + 2.3, z: -52, intensity: 3.4, distance: 9 },
  { x: -2, y: BASE + 2.7, z: -80, intensity: 4.6, distance: 13 },
  { x: -66, y: BASE + 2.4, z: 58, intensity: 3.8, distance: 11 },
);
export { WARM as WARM_LIGHTS };

/* ---------------- 树石、器物、灯架 ---------------- */
const bannerAt = (route, t, side) => {
  const p = placeOnRoute(route, { t, side, inset: 0.55 });
  return { id: 'noboriBanner', x: p.x, z: p.z, yaw: p.yaw + Math.PI, scale: 0.9, block: 0.08 };
};
const andonAt = (route, t, side) => {
  const p = placeOnRoute(route, { t, side, inset: 0.36 });
  return { id: 'andonLantern', x: p.x, z: p.z, yaw: 0.3, scale: 0.85, block: 0.14 };
};

export const PROPS = [
  { id: 'roofedWell', x: -3, z: 45.2, yaw: 0.3, scale: 0.82, block: 1.05 },
  { id: 'weepingWillow', x: 5, z: 64, yaw: 0.5, scale: 0.6, block: 0.5 },
  { id: 'cherryTree', x: -6, z: 67.5, yaw: 0.8, scale: 0.78, block: 0.5 },
  { id: 'mulberryTree', x: -2, z: 66, yaw: 0.2, scale: 0.8, block: 0.5 },
  { id: 'weepingWillow', x: 18, z: 50, yaw: 1.4, scale: 0.56, block: 0.45 },
  { id: 'jujubeTree', x: -23, z: -26, yaw: 0.3, scale: 0.85, block: 0.55 },
  { id: 'japaneseMaple', x: -15, z: -9, yaw: 1.2, scale: 0.85, block: 0.5 },
  { id: 'bambooClump', x: -12, z: -42, yaw: 0.4, scale: 0.5, block: 0.7 },
  { id: 'tsukubaiBasin', x: -22.8, z: 61.5, yaw: 0.4, scale: 0.9, block: 0.36 },
  { id: 'teahouseBench', x: 1.7, z: 53.2, yaw: 0.4, scale: 0.95, block: 0.44 },
  { id: 'teahouseBench', x: -2.2, z: 51.2, yaw: 1.5, scale: 0.95, block: 0.44 },
  { id: 'wineJar', x: 3.2, z: 58.2, yaw: 0.5, scale: 1.0, block: 0.25 },
  { id: 'barrel', x: 19.2, z: 60.2, yaw: 0.3, scale: 0.85, block: 0.3 },
  { id: 'barrel', x: -4.6, z: 60.4, yaw: 1.1, scale: 0.8, block: 0.28 },
  { id: 'handCart', x: 6, z: 46, yaw: 0.8, scale: 0.9, block: 0.65 },
  { id: 'oxCart', x: -13, z: -20, yaw: 1.2, scale: 0.9, block: 0.85 },
  { id: 'bronzeLampStand', x: 2, z: 45.2, yaw: 0.8, scale: 0.9, block: 0.12 },
  { id: 'bronzeLampStand', x: -4.5, z: 80, yaw: 0.3, scale: 0.9, block: 0.12 },
  { id: 'kagaribiFireBasket', x: -1, z: 44.8, yaw: 0.5, scale: 0.9, block: 0.25 },
  { id: 'factionBannerPole', x: 4, z: -83.5, yaw: 0.6, scale: 0.85, block: 0.15 },
  { id: 'bambooNoticeBoard', x: -5.4, z: 79, yaw: 0.25, scale: 0.82, block: 1.0 },
  { id: 'guardianBeast', x: -6.8, z: -78, yaw: 0.3, scale: 0.82, block: 0.5 },
  { id: 'guardianBeast', x: 3, z: -78, yaw: -0.3, scale: 0.82, block: 0.5 },
  { id: 'twistedPine', x: -70, z: 61, yaw: 0.4, scale: 0.6, block: 0.45 },
  { id: 'lanternPost', x: -8.4, z: -86, yaw: 0.2, scale: 1.0, block: 0.16 },
  { id: 'lanternPost', x: 4.4, z: -86, yaw: -0.2, scale: 1.0, block: 0.16 },
  { id: 'taihuRock', x: 5.2, z: 60.5, yaw: 0.3, scale: 1.15, block: 0.4 },
  { id: 'streamWaterWheel', x: -18.1, z: -20.2, yaw: Math.PI / 2, scale: 0.86, block: 1.25 },
  bannerAt(ROUTES.south, 0.3, -1),
  bannerAt(ROUTES.south, 0.68, 1),
  bannerAt(ROUTES.east, 0.3, 1),
  bannerAt(ROUTES.east, 0.72, -1),
  bannerAt(ROUTES.west, 0.36, -1),
  bannerAt(ROUTES.west, 0.78, 1),
  bannerAt(ROUTES.north, 0.24, 1),
  bannerAt(ROUTES.north, 0.6, -1),
  andonAt(ROUTES.south, 0.5, 1),
  andonAt(ROUTES.east, 0.56, -1),
  andonAt(ROUTES.west, 0.6, 1),
  andonAt(ROUTES.north, 0.42, -1),
  andonAt(ROUTES.creek, 0.4, 1),
  andonAt(ROUTES.creek, 0.75, -1),
];

export const SCENERY = [
  { id: 'chinesePagoda', x: -80, z: -86, y: 4.6, yaw: 0.4, scale: 1.0, noShadow: true },
  { id: 'karstPeak', x: -95, z: 34, y: 0.4, yaw: 0.5, scale: 2.2, noShadow: true },
  { id: 'karstPeak', x: 92, z: -92, y: 0.4, yaw: 1.2, scale: 2.4, noShadow: true },
  { id: 'karstPeak', x: 66, z: 96, y: 0.4, yaw: 2.0, scale: 1.8, noShadow: true },
];

export const LAND = { north: { x: -2, z: -78, yaw: Math.PI }, south: { x: 13.0, z: 99.0, yaw: 0 } };

/* ---------------- 建模升级新增：落地 GLB 道具、自定义碰撞与剧情锚点 ---------------- */
const EXTRA = nightroadExtra(ROUTES);
PROPS.push(...EXTRA.props);
export const EXTRA_CIRCLES = EXTRA.extraCircles;
export const EXTRA_OBBS = EXTRA.extraObbs;
export const MOON_GATES = EXTRA.moonGates;
export const STORY_SPOTS = CH5_STORY_SPOTS['ch5-nightroad'];
