import {
  makeRoute, placeOnRoute, routeFrameAt, routeFrameAtZ, yawToFaceRoute,
} from '../kit/ch5Network';

/** 第四章 · 请山台。山顶一大片石台，三条石路围出东西两个院子，北端抬起请山台石台。 */
export const MAP_SIZE = 220;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 28;
export const CLOUD_Y = 10.2;
export const BASE = 25.6;

export const PAD = { x: -1.4, z: -24, rx: 17.5, rz: 20.5 };
export const PAD_Y = 27.6;

export const FRONT = { x: -1.6, z: -12 };
export const ASK = { x: -2.1, z: -28 };
export const EDGE = { x: 2.4, z: -18 };
export const ASK_RADIUS = 3.2;

export const SPAWN = [0, 90];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.24;
export const SPAWN_DIST = 7.6;

const MAIN_CTRL = [
  [0, 102, 4.6],
  [0, 96, 4.4],
  [0, 88, 4.0],
  [-1, 80, 3.6],
  [1, 72, 3.4],
  [0, 64, 3.4],
  [1, 56, 3.4],
  [0, 48, 3.4],
  [-1.2, 40, 3.4],
  [-0.6, 32, 3.5],
  [-0.4, 24, 3.7],
  [-1, 16, 4.0],
  [-1.4, 8, 4.3],
  [-1.4, 2, 4.4],
  [-1.4, -4, 4.4],
];

const EAST_CTRL = [
  [0, 86, 3.6],
  [16, 86, 3.0],
  [30, 78, 3.0],
  [39, 64, 3.0],
  [37, 46, 3.0],
  [27, 32, 3.0],
  [13, 23, 3.0],
  [0, 26, 3.2],
];

const WEST_CTRL = [
  [0, 78, 3.6],
  [-16, 78, 3.0],
  [-30, 71, 3.0],
  [-39, 56, 3.0],
  [-37, 38, 3.0],
  [-27, 24, 3.0],
  [-13, 16, 3.0],
  [0, 19, 3.2],
];

export const ROUTES = {
  main: makeRoute(MAIN_CTRL, 2.0),
  east: makeRoute(EAST_CTRL, 2.0),
  west: makeRoute(WEST_CTRL, 2.0),
};
export const ROUTE_LIST = Object.values(ROUTES);

/** 山顶一大块岩石台（圆角矩形），比东、西两圈的街还宽一圈。 */
function roundRectPoly(cx, cz, hw, hd, r, seg = 5) {
  const pts = [];
  const corners = [
    [cx + hw - r, cz + hd - r, 0],
    [cx - hw + r, cz + hd - r, Math.PI / 2],
    [cx - hw + r, cz - hd + r, Math.PI],
    [cx + hw - r, cz - hd + r, -Math.PI / 2],
  ];
  for (const [x, z, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      pts.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
    }
  }
  return pts;
}

export const TERRACE = { id: 'terrace', poly: roundRectPoly(0, 49, 43, 55, 12) };
export const PAGODA_ISLE = { id: 'pagoda-isle', x: -82, z: -62, rx: 6.5, rz: 6.5 };
export const PADS = [TERRACE, PAGODA_ISLE];
export const PLAZAS = [];
export const ARCHES = [{ x: 0, z: 93, yaw: 0, label: '请山台', scale: 0.95 }];
export const POND = { x: 39.2, z: 38, rx: 2.2, rz: 1.7 };
export const WATERFALL = { x: 44.9, z: 38, y: 9.6, height: 15.6, yaw: -Math.PI / 2, lean: 0.05 };

/* ---------------- 山上建筑（Polyfork，门尽量朝最近石路，没路朝南） ---------------- */
export const BUILDINGS = [
  { id: 'buddhistTempleHall', x: 21, z: 56, yaw: 0, scale: 0.84, hw: 4.2, hd: 3.36 },
  { id: 'openFrontTeahouse', x: 21, z: 75, yaw: 0, scale: 0.95, hw: 1.9, hd: 1.9 },
  { id: 'chinesePavilion', x: -22, z: 66, yaw: 0, scale: 0.9, hw: 2.3, hd: 2.1 },
  { id: 'machiyaTownhouse', x: -21, z: 30, yaw: 0, scale: 0.85, hw: 3.4, hd: 1.7 },
  { id: 'templeBellTower', x: 7.5, z: 12, yaw: 0, scale: 0.85, hw: 1.7, hd: 1.7 },
  { id: 'rammedEarthFarmhouse', x: -25, z: 84, yaw: 0, scale: 0.88, hw: 3.52, hd: 1.76 },
  { id: 'smallShrineHall', x: -31, z: 48, yaw: 0, scale: 0.9, hw: 1.8, hd: 1.8 },
];
for (const b of BUILDINGS) {
  if (!b.fixedYaw) b.yaw = yawToFaceRoute(ROUTE_LIST, b.x, b.z, { maxDist: 28 });
}

/* ---------------- 石灯、树、香炉、旗 ---------------- */
function lanternAt(route, where, side, inset = 0.5) {
  const p = placeOnRoute(route, { ...where, side, inset });
  return { id: 'stoneLantern', x: p.x, z: p.z, yaw: 0, scale: 0.95, block: 0.2 };
}
function bannerAt(route, where, side) {
  const p = placeOnRoute(route, { ...where, side, inset: 0.45 });
  return { id: 'noboriBanner', x: p.x, z: p.z, yaw: p.yaw + Math.PI, scale: 0.9, block: 0.08 };
}

export const PROPS = [
  // 石灯沿三条石路两边
  lanternAt(ROUTES.main, { z: 86 }, -1),
  lanternAt(ROUTES.main, { z: 82 }, 1),
  lanternAt(ROUTES.main, { z: 68 }, -1),
  lanternAt(ROUTES.main, { z: 64 }, 1),
  lanternAt(ROUTES.main, { z: 52 }, -1),
  lanternAt(ROUTES.main, { z: 48 }, 1),
  lanternAt(ROUTES.main, { z: 36 }, -1),
  lanternAt(ROUTES.main, { z: 32 }, 1),
  lanternAt(ROUTES.main, { z: 20 }, -1),
  lanternAt(ROUTES.main, { z: 14 }, 1),
  lanternAt(ROUTES.east, { t: 0.16 }, 1),
  lanternAt(ROUTES.east, { t: 0.34 }, -1),
  lanternAt(ROUTES.east, { t: 0.54 }, 1),
  lanternAt(ROUTES.east, { t: 0.74 }, -1),
  lanternAt(ROUTES.west, { t: 0.16 }, -1),
  lanternAt(ROUTES.west, { t: 0.34 }, 1),
  lanternAt(ROUTES.west, { t: 0.54 }, -1),
  lanternAt(ROUTES.west, { t: 0.74 }, 1),
  // 路边的长幡
  bannerAt(ROUTES.main, { z: 90 }, 1),
  bannerAt(ROUTES.main, { z: 74 }, -1),
  bannerAt(ROUTES.main, { z: 58 }, 1),
  bannerAt(ROUTES.main, { z: 42 }, -1),
  bannerAt(ROUTES.main, { z: 26 }, 1),
  // 山门石阙两旁的长幡
  { id: 'factionBannerPole', x: -11.5, z: 89, yaw: 0.2, scale: 0.9, block: 0.15 },
  { id: 'factionBannerPole', x: 11.5, z: 89, yaw: -0.2, scale: 0.9, block: 0.15 },
  // 台前石兽一对、香炉
  { id: 'guardianBeast', x: -7.8, z: 2.2, yaw: 0.35, scale: 0.82, block: 0.5 },
  { id: 'guardianBeast', x: 5.0, z: 2.2, yaw: -0.35, scale: 0.82, block: 0.5 },
  { id: 'kagaribiFireBasket', x: -6.6, z: 8.2, yaw: 0.2, scale: 0.95, block: 0.26 },
  { id: 'kagaribiFireBasket', x: 4.2, z: 8.2, yaw: -0.2, scale: 0.95, block: 0.26 },
  { id: 'bronzeLampStand', x: -9.2, z: 14, yaw: 0.4, scale: 0.9, block: 0.12 },
  { id: 'bronzeLampStand', x: 6.6, z: 18, yaw: 0.8, scale: 0.9, block: 0.12 },
  { id: 'bronzeLampStand', x: 17.2, z: 53, yaw: 0.5, scale: 0.9, block: 0.12 },
  { id: 'bronzeLampStand', x: -27, z: 73, yaw: 0.5, scale: 0.9, block: 0.12 },
  // 松、杉、枫、竹
  { id: 'japaneseBlackPine', x: 7, z: 78, yaw: 0.3, scale: 0.74, block: 0.65 },
  { id: 'japaneseBlackPine', x: -30, z: 40, yaw: 1.1, scale: 0.78, block: 0.7 },
  { id: 'japaneseBlackPine', x: 32, z: 48, yaw: 2.0, scale: 0.68, block: 0.62 },
  { id: 'sugiCedar', x: -35, z: 94, yaw: 0.2, scale: 0.6, block: 0.55 },
  { id: 'sugiCedar', x: 34, z: 92, yaw: 0.7, scale: 0.55, block: 0.5 },
  { id: 'sugiCedar', x: -35, z: 26, yaw: 1.3, scale: 0.54, block: 0.5 },
  { id: 'sugiCedar', x: 35, z: 16, yaw: 0.4, scale: 0.5, block: 0.46 },
  { id: 'cherryTree', x: -9, z: 46, yaw: 0.3, scale: 0.8, block: 0.5 },
  { id: 'japaneseMaple', x: 12, z: 44, yaw: 1.5, scale: 0.85, block: 0.5 },
  { id: 'twistedPine', x: -32, z: 58, yaw: 0.5, scale: 0.7, block: 0.5 },
  { id: 'bambooClump', x: 32, z: 64, yaw: 0.6, scale: 0.5, block: 0.7 },
  { id: 'scholar', x: 13, z: 68, yaw: 0.3, scale: 0.55, block: 0.55 },
  // 院里的井、手水钵、告示木牌
  { id: 'roofedWell', x: 15.5, z: 70.5, yaw: 0.4, scale: 0.8, block: 1.0 },
  { id: 'tsukubaiBasin', x: 14, z: 50, yaw: 0.2, scale: 0.9, block: 0.36 },
  { id: 'bambooNoticeBoard', x: -8.8, z: 84.5, yaw: 0.2, scale: 0.82, block: 1.0 },
  { id: 'taihuRock', x: 16.2, z: 62.5, yaw: 0.5, scale: 1.2, block: 0.4 },
];

export const SCENERY = [
  { id: 'chinesePagoda', x: -82, z: -62, y: 25.6, yaw: 0.3, scale: 1.05, noShadow: true },
  { id: 'karstPeak', x: -86, z: 34, y: 2.4, yaw: 0.5, scale: 2.2, noShadow: true },
  { id: 'karstPeak', x: 88, z: -68, y: 2.4, yaw: 1.3, scale: 2.4, noShadow: true },
  { id: 'karstPeak', x: 12, z: -128, y: 2.2, yaw: 2.1, scale: 2.0, noShadow: true },
];

export const LAND = { south: { x: 0, z: 90, yaw: 0 } };

// 兼容旧接口
export function pathX(z) {
  return routeFrameAtZ(ROUTES.main, z).x;
}
export function pathDist(x, z) {
  return Math.abs(x - pathX(z));
}
export { routeFrameAt };

/** 祈请结束后从台心 ASK 一路引到南口回听风台石门的金色引路点（末点 z=99 在南门触发盒 z>101.95 之外，不压门不悬空）。 */
export const QINGSHAN_DESCEND_LIGHTS = [
  [-2, -28], [-2, -22], [-2, -16], [-2, -10], [-2, -4], [-1.5, 2], [-1.5, 8.5], [-1.5, 14.5],
  [-1.5, 20.5], [-1.5, 26.5], [-0.5, 32.5], [-0.5, 38.5], [-0.5, 44.5], [-0.5, 50.5], [-0.5, 56.5],
  [-0.5, 62.5], [-0.5, 69], [-0.5, 75], [-0.5, 81], [-0.5, 87], [-0.5, 93], [-0.5, 99],
];
