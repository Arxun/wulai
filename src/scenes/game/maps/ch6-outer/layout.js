import { makeRoute, routeSdf } from '../kit/ch5Network';
import { mulberry32 } from '../../../../lib/math/random';
import { CH6_MODEL_SIZE, TINT, item, poleItem } from '../kit/ch6Assets';
import {
  ch6WallRun, combineWalls, ellipseRail, localOBB, localXZ, partitionWallRun, pointInOBBLocal, rectSdf, splitBlenderBamboo,
} from '../kit/ch6Layout';

/**
 * 第六章第二张：天都观外院 · 观星台 · 祭器库。
 * 整座外院是围合在高山台地上的白墙青瓦院落：南接白石山门（回云海长路），北通内院月洞门，
 * 东侧有锁着的旧木侧门（清和支线灯龛），西厢土藏祭器库前廊摆满只写年份的旧物，
 * 西侧高台是观星台星盘与三块旧约石碑，中北祖堂与钟亭、古松林把院子分成多个可绕行的院落。
 *
 * 所有实例、碰撞盒与地形找平数据同源，不加音效。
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

/* ---------------- 路网与广场 ---------------- */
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
const NW_CTRL = [
  [0, -26, 2.4], [-10, -30, 2.0], [-22, -38, 2.0], [-34, -48, 2.0], [-48, -58, 2.0], [-56, -62, 2.0],
];
const NE_CTRL = [
  [0, -28, 2.4], [12, -32, 2.0], [24, -38, 2.0], [36, -44, 2.0],
];
const EAST_BACK_CTRL = [
  [44, 17, 2.0], [50, 4, 1.9], [50, -10, 1.9], [44, -24, 1.9], [36, -44, 2.0],
];
const SHRINE_SPUR_CTRL = [
  [36, -44, 1.8], [36, -50, 1.8], [36, -53, 1.8],
];

export const ROUTES = {
  main: makeRoute(MAIN_CTRL, 2.0),
  west: makeRoute(WEST_CTRL, 2.0),
  east: makeRoute(EAST_CTRL, 2.0),
  bell: makeRoute(BELL_CTRL, 2.0),
  side: makeRoute(SIDE_CTRL, 2.0),
  terrace: makeRoute(TERRACE_CTRL, 2.0),
  nw: makeRoute(NW_CTRL, 2.0),
  ne: makeRoute(NE_CTRL, 2.0),
  eastBack: makeRoute(EAST_BACK_CTRL, 2.0),
  shrineSpur: makeRoute(SHRINE_SPUR_CTRL, 1.8),
};
export const ROUTE_LIST = Object.values(ROUTES);

export const TERRACE = { x: -36, z: -8, rx: 16, rz: 13.5 };
export const TERRACE_Y = BASE + 2.4;

export const COURT_BOUNDS = { minX: -64, maxX: 66, minZ: -76, maxZ: 76 };

export const PADS = [
  { id: 'entry', x: 0, z: 71, rx: 8.5, rz: 6.5 },
  { id: 'frontCourt', x: -1, z: 38, rx: 18, rz: 15.5 },
  { id: 'armoryYard', x: -33, z: 37, rx: 9.5, rz: 8.5 },
  { id: 'bellYard', x: 18, z: 44, rx: 8.5, rz: 7.5 },
  { id: 'sideYard', x: 58.2, z: 27, rx: 8.8, rz: 7.4 },
  { id: 'backCourt', x: 0, z: -60, rx: 14, rz: 11 },
  { id: 'starTerrace', x: TERRACE.x, z: TERRACE.z, rx: TERRACE.rx, rz: TERRACE.rz },
  { id: 'nwCourt', x: -48, z: -58, rx: 10, rz: 8 },
  { id: 'neCourt', x: 32, z: -38, rx: 9, rz: 8 },
  { id: 'eastPavilionYard', x: 54, z: -4, rx: 7, rz: 7 },
];
export const PLAZAS = [];

export function walkSdf(x, z) {
  let d = 1e9;
  for (const r of ROUTE_LIST) d = Math.min(d, routeSdf(r, x, z));
  for (const p of PADS) {
    const dx = (x - p.x) / p.rx;
    const dz = (z - p.z) / p.rz;
    const sd = (Math.hypot(dx, dz) - 1) * Math.min(p.rx, p.rz);
    if (sd < d) d = sd;
  }
  // 外院整座院落内部都能走（边界就是四周院墙的内表面，不是看不见的墙）
  const b = COURT_BOUNDS;
  const rect = rectSdf(x, z, b.minX + 0.38, b.maxX - 0.38, b.minZ + 0.38, b.maxZ - 0.38);
  if (rect < d) d = rect;
  return d;
}

/** 铺装遮罩（石板只铺在道路、广场与庭院中心，花园草地留作苔草与松竹）。 */
export function paveSdf(x, z) {
  let d = 1e9;
  for (const r of ROUTE_LIST) d = Math.min(d, routeSdf(r, x, z));
  for (const p of PADS) {
    const dx = (x - p.x) / p.rx;
    const dz = (z - p.z) / p.rz;
    const sd = (Math.hypot(dx, dz) - 1) * Math.min(p.rx, p.rz);
    if (sd < d) d = sd;
  }
  return d;
}

/* ---------------- 门、墙、侧门 ---------------- */
export const ENTRY_GATE = { x: 0, z: 76, yaw: 0 };
export const NORTH_MOON = { x: 0, z: -76, yaw: 0, width: 6.8, height: 3.42, radius: 1.85, label: '内院', seed: 45 };
export const SIDE_DOOR = { x: 66, z: 26, yaw: -Math.PI / 2, width: 4.6 };

// 白石山门侧墙外沿在 ±9.31，南墙从这里无缝接到东西角
const perimeter = combineWalls([
  ch6WallRun(-64, -76, -64, 76, { model: 'dobeiWall', scale: 1.35, bodyHd: 0.33, tint: TINT.wall, y: BASE - 0.08 }),
  ch6WallRun(66, -76, 66, 23.7, { model: 'dobeiWall', scale: 1.35, bodyHd: 0.33, tint: TINT.wall, y: BASE - 0.08 }),
  ch6WallRun(66, 28.3, 66, 76, { model: 'dobeiWall', scale: 1.35, bodyHd: 0.33, tint: TINT.wall, y: BASE - 0.08 }),
  ch6WallRun(-64, -76, -3.4, -76, { model: 'gardenWindowWall', scale: 1.15, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
  ch6WallRun(3.4, -76, 66, -76, { model: 'gardenWindowWall', scale: 1.15, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
  ch6WallRun(-64, 76, -9.3, 76, { model: 'gardenWindowWall', scale: 1.15, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
  ch6WallRun(9.3, 76, 66, 76, { model: 'gardenWindowWall', scale: 1.15, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
]);

/* ---------------- 主要建筑实例与碰撞 ---------------- */
export const KURA = { model: 'kuraStorehouse', x: -42.95, z: 37, yaw: Math.PI / 2, scale: 1.55 };
export const ARMORY = { x: KURA.x, z: KURA.z, yaw: KURA.yaw, scale: KURA.scale };
export const ARMORY_SPEC = { x: -38.70, y: BASE, z: 37, yaw: Math.PI / 2, width: 10.4, depth: 2.8 };
export const ARMORY_BOX = { x: KURA.x, z: KURA.z, yaw: KURA.yaw, hw: 4.65, hd: 3.1, tag: 'armoryHall' };

export const BELL_PAVILION = { x: 18, z: 46.5, yaw: 0, scale: 0.9 };
export const BELL_TOWER = { model: 'templeBellPavilion', x: BELL_PAVILION.x, z: BELL_PAVILION.z, yaw: 0, scale: BELL_PAVILION.scale };

export const SHRINE = { x: 36, z: -58.5, yaw: 0, scale: 1.3 };
export const SHRINE_BOX = { x: SHRINE.x, z: SHRINE.z, yaw: 0, hw: 2.45, hd: 2.45, tag: 'shrine' };

export const HEX_PAVILION = { x: 56.5, z: -4, yaw: 0, scale: 1.0 };
export const HEX_BOX = { x: HEX_PAVILION.x, z: HEX_PAVILION.z, yaw: 0, hw: 2.05, hd: 1.95, tag: 'pavilion' };

export const MINKA_HOUSES = [
  { model: 'kuraStorehouse', x: -56.5, z: 12, yaw: Math.PI / 2, scale: 1.25, box: { x: -56.5, z: 12, yaw: Math.PI / 2, hw: 3.65, hd: 2.4, tag: 'house' } },
  { model: 'kuraStorehouse', x: -56.5, z: -22, yaw: Math.PI / 2, scale: 1.2, box: { x: -56.5, z: -22, yaw: Math.PI / 2, hw: 3.5, hd: 2.3, tag: 'house' } },
  { model: 'kuraStorehouse', x: 52, z: 60, yaw: -Math.PI / 2, scale: 1.2, box: { x: 52, z: 60, yaw: -Math.PI / 2, hw: 3.5, hd: 2.3, tag: 'house' } },
];

// 与 ch6Detail 各 builder 内局部尺寸严格同一份解析碰撞参数（layout 保持纯数据，不建 THREE 几何）
const aW = ARMORY_SPEC.width;
const aD = ARMORY_SPEC.depth;
const aRailZ = aD / 2 - 0.18;
const aRailFace = aRailZ + 0.06;
export const ARMORY_RAIL_BOX = localOBB(ARMORY_SPEC.x, ARMORY_SPEC.z, ARMORY_SPEC.yaw, 0, aRailFace - 0.12, aW / 2 + 0.05, 0.12, 'armoryRail');
export const ARMORY_BOXES_DETAIL = [
  ARMORY_RAIL_BOX,
  localOBB(ARMORY_SPEC.x, ARMORY_SPEC.z, ARMORY_SPEC.yaw, 0, -aD / 2 + 0.12, aW / 2, 0.18, 'armoryBack'),
  localOBB(ARMORY_SPEC.x, ARMORY_SPEC.z, ARMORY_SPEC.yaw, -aW / 2 + 0.12, 0, 0.14, aD / 2, 'armorySide'),
  localOBB(ARMORY_SPEC.x, ARMORY_SPEC.z, ARMORY_SPEC.yaw, aW / 2 - 0.12, 0, 0.14, aD / 2, 'armorySide'),
];
export const ARMORY_FOCUS = (() => {
  const lx = -(aW - 0.8) / 2 + (aW - 0.8) * 0.3;
  const [x, z] = localXZ(ARMORY_SPEC.x, ARMORY_SPEC.z, ARMORY_SPEC.yaw, lx, -aD / 2 + 0.77);
  return { horse: { x, z } };
})();

export const NORTH_MOON_BOXES = (() => {
  const W = NORTH_MOON.width; const R = NORTH_MOON.radius;
  const halfHole = Math.sqrt(R * R - (R * 0.55) ** 2);
  const sw = W / 2 - halfHole;
  return [
    localOBB(NORTH_MOON.x, NORTH_MOON.z, NORTH_MOON.yaw, -(halfHole + sw / 2), 0, sw / 2 + 0.04, 0.31, 'moonWall'),
    localOBB(NORTH_MOON.x, NORTH_MOON.z, NORTH_MOON.yaw, halfHole + sw / 2, 0, sw / 2 + 0.04, 0.31, 'moonWall'),
  ];
})();
export const NORTH_GATE_BLOCKERS = NORTH_MOON_BOXES;

export const SIDE_DOOR_BOX = localOBB(SIDE_DOOR.x, SIDE_DOOR.z, SIDE_DOOR.yaw, 0, -0.03, SIDE_DOOR.width / 2 + 0.06, 0.31, 'sideDoor');
export const SIDE_DOOR_NICHE = (() => {
  const [x, z] = localXZ(SIDE_DOOR.x, SIDE_DOOR.z, SIDE_DOOR.yaw, 1.42, 0.36);
  return { x, y: BASE + 1.62, z };
})();

// 白石山门四柱与侧翼碰撞（与 buildWhiteStoneGate 内完全一致的参数）
export const ENTRY_GATE_BLOCKERS = [
  { x: -5.6, z: 76, yaw: 0, hw: 0.54, hd: 0.56 },
  { x: 5.6, z: 76, yaw: 0, hw: 0.54, hd: 0.56 },
  { x: -2.85, z: 76, yaw: 0, hw: 0.44, hd: 0.48 },
  { x: 2.85, z: 76, yaw: 0, hw: 0.44, hd: 0.48 },
  { x: -7.65, z: 76, yaw: 0, hw: 1.66, hd: 0.32 },
  { x: 7.65, z: 76, yaw: 0, hw: 1.66, hd: 0.32 },
];

const buildingBoxes = [
  ARMORY_BOX, SHRINE_BOX, HEX_BOX, ...MINKA_HOUSES.map((m) => m.box),
];

/* ---------------- 内部花园隔院墙（自动绕开路网与建筑，形成巷口） ---------------- */
const interior = combineWalls([
  partitionWallRun(-63.5, 61.5, 65.5, 61.5, { routes: ROUTE_LIST, pads: PADS, avoidBoxes: buildingBoxes, clear: 1.4 }),
  partitionWallRun(-24, 60, -24, -30, { routes: ROUTE_LIST, pads: PADS, avoidBoxes: buildingBoxes, clear: 1.4 }),
  partitionWallRun(28, 40, 28, -68, { routes: ROUTE_LIST, pads: PADS, avoidBoxes: buildingBoxes, clear: 1.4 }),
  partitionWallRun(-63.5, -32, -14, -32, { routes: ROUTE_LIST, pads: PADS, avoidBoxes: buildingBoxes, clear: 1.5 }),
]);

export const WALL_ITEMS = [...perimeter.items, ...interior.items];
export const WALL_BOXES = [...perimeter.boxes, ...interior.boxes];
export const WALL_STRIPS = [...perimeter.strips, ...interior.strips];

/* ---------------- 观星台（高台石碑、浑仪、星盘与石栏） ---------------- */
export const STAR_DISC = { x: -36, z: -8, r: 4.3 };
export const ARMILLARY = { x: -36, z: -8, scale: 1.05 };
export const STAR_STELES = [
  { x: -41.2, z: -17.2, yaw: 0.45, lines: ['五十年一纪。'], seed: 21 },
  { x: -36.0, z: -19.3, yaw: 0, lines: ['门隙有应。'], seed: 22 },
  { x: -30.8, z: -17.3, yaw: -0.45, lines: ['一人入城', '众生得安'], seed: 23 },
];

const terraceSkip = (x, z) => routeSdf(ROUTES.terrace, x, z) < 3.3;
const terraceRailRes = ellipseRail(TERRACE.x, TERRACE.z, TERRACE.rx * 0.72, TERRACE.rz * 0.72, {
  model: 'stoneFence', scale: 0.84, tint: TINT.stone, skip: terraceSkip, gapHalf: 0.3, gaps: [0.95],
});
export const TERRACE_RAIL = terraceRailRes.items;
export const TERRACE_RAIL_BOXES = terraceRailRes.boxes;

const starSteleBoxes = STAR_STELES.map((s) => ({ x: s.x, z: s.z, yaw: s.yaw, hw: 1.02 * 0.62, hd: 0.3 * 0.85, tag: 'stele' }));
export const STAR_STELE_BOXES = starSteleBoxes;

/* ---------------- 前院奉茶石桌与石凳（清和曾在这里递茶） ---------------- */
export const TEA_TABLE = { x: -10.5, z: 45.5, yaw: 0 };
export const QINGHE_POS = { x: -6.6, z: 48.2, yaw: -0.85 };
export const TEA_BENCHES = [
  { model: 'bench', x: TEA_TABLE.x, z: TEA_TABLE.z - 1.35, yaw: Math.PI / 2, scale: 1.0 },
  { model: 'bench', x: TEA_TABLE.x, z: TEA_TABLE.z + 1.35, yaw: Math.PI / 2, scale: 1.0 },
];
export const TEA_STUFF = [
  item('crockery', TEA_TABLE.x - 0.18, TEA_TABLE.z + 0.05, 0.3, 1.05, TINT.plain, { lift: 0.77 }),
  item('wineJarSmall', TEA_TABLE.x + 0.32, TEA_TABLE.z - 0.12, 0.5, 0.8, TINT.plain, { lift: 0.77 }),
  item('openBook', -16.6, 34.8, 0.25, 0.75, TINT.plain, { lift: 0 }), // 登记簿在祭器库前小案上（下面配案几）
];

export const COMPANIONS = {
  wanning: { x: -3.6, z: 65.5, yaw: 2.9 },
  qingwu: { x: 3.8, z: 64.2, yaw: -2.9 },
};

/** 巡院师兄：东侧门步道北侧路肩，不占廊、不抢灯龛。 */
export const PATROL_POS = { x: 54.0, z: 24.5, yaw: 0.165 };
/** 管库弟子：祭器库北侧院沿。原稿 (-34.5, 39.5) 距实测木马热点仅 1.94m，会抢点击，北移避开。 */
export const ARCHIVE_POS = { x: -34.2, z: 43.6, yaw: 2.058 };

export const LORE_SPOTS = {
  qinghe: { x: QINGHE_POS.x, z: QINGHE_POS.z },
  patrolSenior: { x: PATROL_POS.x, z: PATROL_POS.z, yaw: PATROL_POS.yaw },
  archiveAttendant: { x: ARCHIVE_POS.x, z: ARCHIVE_POS.z, yaw: ARCHIVE_POS.yaw },
  sideDoor: { x: 64.3, z: 26 },
  starSteles: { x: -36.0, z: -14.8 },
  armory: { x: -36.3, z: 34.2 },
  // 木马在中层第二格（local lx = -1.92 → 转到世界 z 方向偏移），放在栏杆外对应正前方
  woodHorse: (() => {
    const [hx, hz] = localXZ(ARMORY_SPEC.x, ARMORY_SPEC.z, ARMORY_SPEC.yaw, -1.92, ARMORY_SPEC.depth / 2 + 0.95);
    return { x: hx, z: hz };
  })(),
  bell: { x: BELL_PAVILION.x, z: BELL_PAVILION.z },
  wanning: { x: COMPANIONS.wanning.x, z: COMPANIONS.wanning.z },
  qingwu: { x: COMPANIONS.qingwu.x, z: COMPANIONS.qingwu.z },
};

/* ---------------- 石灯、石栏、树石与杂物实例 + 碰撞 ---------------- */
export const STONE_LAMPS = [
  { x: -2.8, z: 64.0, scale: 0.42, lit: true },
  { x: 2.8, z: 64.0, scale: 0.42, lit: true },
  { x: -3.0, z: 31.0, scale: 0.4, lit: false },
  { x: 3.0, z: 21.0, scale: 0.4, lit: false },
  { x: -3.1, z: -48.0, scale: 0.4, lit: false },
  { x: 3.1, z: -52.0, scale: 0.4, lit: false },
  { x: -27.2, z: -16.5, scale: 0.38, lit: false },
  { x: 55.5, z: 30.5, scale: 0.38, lit: false },
  { x: -36.5, z: 29.0, scale: 0.36, lit: false },
  { x: 13.5, z: -66.0, scale: 0.38, lit: false },
];

export const IRON_LANTERNS = [
  { px: 63.2, pz: 30.2, yaw: 1.5, lit: false },
  { px: -2.8, pz: -69.0, yaw: -1.5, lit: false },
  { px: 2.8, pz: -69.0, yaw: -1.5, lit: false },
];

const OBSTACLE_CIRCLES = [];
function addCircle(x, z, r, tag = 'prop') { OBSTACLE_CIRCLES.push({ x, z, r, tag }); }

const PROP_ITEMS = [];
// 建筑进实例
PROP_ITEMS.push(item(KURA.model, KURA.x, KURA.z, KURA.yaw, KURA.scale, TINT.plain));
PROP_ITEMS.push(item('templeBellPavilion', BELL_PAVILION.x, BELL_PAVILION.z, 0, BELL_PAVILION.scale, TINT.plain));
PROP_ITEMS.push(item('ancestralShrine', SHRINE.x, SHRINE.z, 0, SHRINE.scale, TINT.plain));
PROP_ITEMS.push(item('hexPavilion', HEX_PAVILION.x, HEX_PAVILION.z, 0, HEX_PAVILION.scale, TINT.plain));
for (const h of MINKA_HOUSES) PROP_ITEMS.push(item(h.model, h.x, h.z, h.yaw, h.scale, TINT.plain));

// 钟亭四根角柱碰撞 + 铜钟中心碰撞（中间能走进去看铜钟）
for (const [lx, lz] of [[-2.25, -2.25], [2.25, -2.25], [-2.25, 2.25], [2.25, 2.25]]) {
  addCircle(BELL_PAVILION.x + lx, BELL_PAVILION.z + lz, 0.3, 'bellCol');
}
addCircle(BELL_PAVILION.x, BELL_PAVILION.z, 1.0, 'bell');

// 石灯、铁灯
for (const l of STONE_LAMPS) addCircle(l.x, l.z, 1.12 * l.scale, 'stoneLamp');
for (const l of IRON_LANTERNS) {
  PROP_ITEMS.push(poleItem('ironTrailLanternPost', l.px, l.pz, l.yaw, 0.95, TINT.iron));
  addCircle(l.px, l.pz, 0.24, 'ironLamp');
}

// 前院茶桌与凳、茶具
PROP_ITEMS.push(item('stoneAltar', TEA_TABLE.x, TEA_TABLE.z, 0, 0.8, TINT.stone));
PROP_ITEMS.push(...TEA_BENCHES.map((b) => item(b.model, b.x, b.z, b.yaw, b.scale, TINT.wood)));
PROP_ITEMS.push(...TEA_STUFF.slice(0, 2));
addCircle(TEA_TABLE.x, TEA_TABLE.z, 0.85, 'teaTable');
for (const b of TEA_BENCHES) {
  // 凳碰撞用小盒放进 OBSTACLE_BOXES_EXTRA
  void b;
}

// 清和碰撞圆（人能走近说话，不穿人）
addCircle(QINGHE_POS.x, QINGHE_POS.z, 0.28, 'qinghe');
addCircle(PATROL_POS.x, PATROL_POS.z, 0.3, 'patrolSenior');
addCircle(ARCHIVE_POS.x, ARCHIVE_POS.z, 0.3, 'archiveAttendant');
for (const c of Object.values(COMPANIONS)) addCircle(c.x, c.z, 0.28, 'companion');

// 大铜鼎与功德箱、经卷架、登记案
const BRONZE_DING = { x: 31.5, z: -52.5, scale: 1.25 };
PROP_ITEMS.push(item('bronzeDing', BRONZE_DING.x, BRONZE_DING.z, 0.3, BRONZE_DING.scale, TINT.woodDark));
addCircle(BRONZE_DING.x, BRONZE_DING.z, 0.72, 'ding');

// 祭器库旁经卷架、木箱、陶罐、柴堆与小案（摆在展廊两侧与背巷，不挡前廊口）
const ARMORY_CLUTTER = [
  { model: 'scrollRack', x: -39.5, z: 29.2, yaw: 1.57, scale: 1.05, r: 0.6 },
  { model: 'scrollRack', x: -39.5, z: 44.8, yaw: 1.57, scale: 1.05, r: 0.6 },
  { model: 'crate', x: -37.4, z: 30.0, yaw: 0.2, scale: 1.0, r: 0.42 },
  { model: 'clayPot', x: -36.8, z: 30.7, yaw: 0.4, scale: 1.15, r: 0.24 },
  { model: 'cordwoodPile', x: -41.5, z: 46.6, yaw: 0, scale: 1.1, r: 0.7 },
  { model: 'offeringBox', x: -4.6, z: -72.5, yaw: 0, scale: 1.0, r: 0.5 },
];
for (const c of ARMORY_CLUTTER) {
  PROP_ITEMS.push(item(c.model, c.x, c.z, c.yaw, c.scale, TINT.plain));
  addCircle(c.x, c.z, c.r, c.model);
}

// 祖师堂前两盏石灯与功德箱已在上面，祭器库登记簿小案（table GLB）放在前廊东侧路边外沿
const REG_TABLE = { x: -29.2, z: 44.2, yaw: Math.PI / 2 };
PROP_ITEMS.push(item('table', REG_TABLE.x, REG_TABLE.z, REG_TABLE.yaw, 0.85, TINT.wood));
PROP_ITEMS.push(item('openBook', REG_TABLE.x, REG_TABLE.z, 0.3, 0.62, TINT.plain, { lift: 0.65 }));
PROP_ITEMS.push(...TEA_STUFF.slice(2, 2).map((it) => ({ ...it, x: REG_TABLE.x, z: REG_TABLE.z, lift: 0.65 })));

export const OBSTACLE_BOXES_EXTRA = [
  { x: REG_TABLE.x, z: REG_TABLE.z, yaw: REG_TABLE.yaw, hw: 0.72, hd: 0.32, tag: 'table' },
  ...TEA_BENCHES.map((b) => ({ x: b.x, z: b.z, yaw: b.yaw, hw: 0.68, hd: 0.24, tag: 'bench' })),
];

/* ---------------- 满园古松、竹、梅、太湖石（严格避开路线、广场热点与建筑） ---------------- */
export const GARDEN_TREES = [];
{
  const rnd = mulberry32(8821);
  const models = [
    { m: 'pineBlack', w: 0.44, s: [0.75, 1.05] },
    { m: 'sugi', w: 0.4, s: [0.38, 0.55] },
    { m: 'pineSculpted', w: 0.36, s: [0.95, 1.3] },
    { m: 'bamboo', w: 0.85, s: [0.45, 0.68] },
    { m: 'plum', w: 0.26, s: [1.05, 1.3] },
    { m: 'mapleTree', w: 0.3, s: [0.9, 1.2] },
    { m: 'twistedPineRock', w: 0.9, s: [0.75, 1.05] },
  ];
  const occupiedCircles = [...OBSTACLE_CIRCLES];
  const isFree = (x, z, r) => {
    if (walkSdf(x, z) > -0.6) return false;
    // 不在铺石道路/广场上（paveSdf 大于 r + 0.8），让树冠荫在花园草地里
    if (paveSdf(x, z) < r + 1.2) return false;
    // 离所有路线中心保持充足距离
    for (const rt of ROUTE_LIST) if (routeSdf(rt, x, z) < r + 0.8) return false;
    // 在观星台高台内圈不摆（留给星盘与碑）
    const tr = Math.hypot((x - TERRACE.x) / TERRACE.rx, (z - TERRACE.z) / TERRACE.rz);
    if (tr < 0.95) return false;
    for (const b of buildingBoxes) if (pointInOBBLocal(x, z, b, r + 1.4)) return false;
    for (const b of [...WALL_BOXES, ...ARMORY_BOXES_DETAIL, ...TERRACE_RAIL_BOXES, ...STAR_STELE_BOXES]) {
      if (pointInOBBLocal(x, z, b, r + 1.1)) return false;
    }
    if (pointInOBBLocal(x, z, SIDE_DOOR_BOX, r + 1.5)) return false;
    for (const c of occupiedCircles) if (Math.hypot(c.x - x, c.z - z) < c.r + r + 1.3) return false;
    for (const sp of Object.values(LORE_SPOTS)) if (Math.hypot(sp.x - x, sp.z - z) < 2.4) return false;
    return true;
  };

  const target = 68;
  let guard = 0;
  while (GARDEN_TREES.length < target && guard < 6000) {
    guard += 1;
    const x = -62 + rnd() * 126;
    const z = -74 + rnd() * 148;
    const pick = models[Math.floor(rnd() * models.length)];
    const scale = pick.s[0] + rnd() * (pick.s[1] - pick.s[0]);
    const r = pick.w * (pick.m === 'bamboo' ? scale * 1.6 : 1);
    if (!isFree(x, z, r)) continue;
    const yaw = rnd() * Math.PI * 2;
    GARDEN_TREES.push({ model: pick.m, x, z, yaw, scale, r });
    occupiedCircles.push({ x, z, r });
    PROP_ITEMS.push(poleItem(pick.m, x, z, yaw, scale, pick.m === 'bamboo' || pick.m === 'plum' || pick.m === 'mapleTree' ? TINT.leaf : TINT.plain, { yOffset: -0.12 }));
    addCircle(x, z, r, 'tree');
  }

  // 花园里再撒一些太湖石、苔石、蕨石与苔斑（看得见的园林层次）
  const rockModels = ['taihu', 'largeBoulder', 'rockSpire'];
  let placedRocks = 0;
  for (let i = 0; i < 3000 && placedRocks < 46; i++) {
    const x = -62 + rnd() * 126;
    const z = -74 + rnd() * 148;
    const rm = rockModels[Math.floor(rnd() * rockModels.length)];
    const scale = rm === 'taihu' ? 1.0 + rnd() * 0.45 : rm === 'largeBoulder' ? 0.85 + rnd() * 0.4 : 0.55 + rnd() * 0.3;
    const r = rm === 'taihu' ? 0.62 * scale : rm === 'largeBoulder' ? 0.75 * scale : 0.6 * scale;
    if (!isFree(x, z, r)) continue;
    GARDEN_TREES.push({ model: rm, x, z, yaw: rnd() * 6.28, scale, r });
    occupiedCircles.push({ x, z, r });
    PROP_ITEMS.push(poleItem(rm, x, z, rnd() * 6.28, scale, TINT.rockClean, { yOffset: -0.1 }));
    addCircle(x, z, r, 'rock');
    placedRocks += 1;
  }
}

// 苔斑（贴地薄模型，不碰撞）
for (let i = 0; i < 70; i++) {
  const x = -62 + ((i * 37.7) % 126);
  const z = -74 + ((i * 53.3) % 148);
  if (paveSdf(x, z) < 0.8) continue;
  PROP_ITEMS.push(item('mossPatch', x, z, i * 0.7, 1.1 + (i % 4) * 0.3, TINT.plain, { yOffset: 0.01 }));
}

/* ---------------- 院墙外与远处的风景（不进碰撞） ---------------- */
export const SCENERY_ITEMS = [];
{
  // 北面内院主殿从北墙后耸起（冷灰青瓦与沉木色调）
  SCENERY_ITEMS.push(item('kuraStorehouse', -34, -102, 0, 1.5, TINT.plain, { y: BASE - 2.0 }));
  SCENERY_ITEMS.push(item('kuraStorehouse', 38, -102, 0, 1.45, TINT.plain, { y: BASE - 2.0 }));
  // 外墙外的灰色山石坡脚（无雪顶、不发黑）
  for (let i = 0; i < 40; i++) {
    const t = i / 40;
    const perim = 2 * (130 + 152);
    let d = t * perim;
    let x = 0; let z = 0;
    if (d < 130) { x = -64 + d; z = 77.8; } else if ((d -= 130) < 152) { x = 67.8; z = 76 - d; } else if ((d -= 152) < 130) { x = 66 - d; z = -77.8; } else { d -= 130; x = -65.8; z = -76 + d; }
    SCENERY_ITEMS.push(item(i % 4 === 0 ? 'rockSpire' : 'largeBoulder', x, z, i * 0.9, i % 4 === 0 ? 1.8 : 3.0, TINT.rockClean, { y: BASE - 2.8 }));
  }
  // 远处云海里的石柱峰林与远塔（退到 170~280m 外融进雾里，不贴墙成灰墙）
  const peaks = [
    [-185, -165, 4.6], [190, -158, 4.8], [-195, 85, 4.2], [198, 95, 4.5], [-105, -255, 5.2], [115, -248, 4.8], [15, -290, 5.6],
  ];
  for (const [x, z, s] of peaks) {
    SCENERY_ITEMS.push(item('karstPeak', x, z, x * 0.05, [s, s * 1.35, s], '#9aaab6', { y: CLOUD_Y - 14 }));
  }
  SCENERY_ITEMS.push(item('pagodaFive', -185, -165, 0.2, 1.0, '#8fa0ad', { y: CLOUD_Y - 14 + 13.017 * 4.6 * 1.35 - 2 }));
  SCENERY_ITEMS.push(item('pagodaFive', 190, -158, -0.4, 1.0, '#8fa0ad', { y: CLOUD_Y - 14 + 13.017 * 4.8 * 1.35 - 2 }));
  const outerTrees = [
    [-68, 30, 'pineBlack', 1.3], [-68, -12, 'sugi', 0.6], [-68, -58, 'sugi', 0.55],
    [70, 44, 'pineBlack', 1.2], [70, 4, 'sugi', 0.6], [70, -44, 'sugi', 0.62],
    [-30, -80, 'sugi', 0.55], [30, -80, 'pineBlack', 1.3], [56, -80, 'sugi', 0.55], [-52, -80, 'sugi', 0.6],
    [-48, 80, 'pineBlack', 1.2], [46, 80, 'sugi', 0.58],
  ];
  for (const [x, z, m, s] of outerTrees) {
    SCENERY_ITEMS.push(poleItem(m, x, z, x * 0.2, s, TINT.leaf, { y: BASE - 2.2 }));
  }
}

export const PROPS = PROP_ITEMS;
export const SCENERY = SCENERY_ITEMS;
export const WALLS = []; // 旧 WALLS 字段保留空数组兼容；新墙在 WALL_ITEMS（model 体系）
export const BUILDINGS = [];
export const BARRIERS = [];
export const OBSTACLE_BOXES = [
  ...WALL_BOXES, ...TERRACE_RAIL_BOXES, ...STAR_STELE_BOXES,
  ...NORTH_MOON_BOXES, ...ENTRY_GATE_BLOCKERS, ...ARMORY_BOXES_DETAIL, SIDE_DOOR_BOX,
  ARMORY_BOX, SHRINE_BOX, HEX_BOX, ...MINKA_HOUSES.map((m) => m.box), ...OBSTACLE_BOXES_EXTRA,
];
export { OBSTACLE_CIRCLES };

const __split = splitBlenderBamboo(Array.from(new Set([...WALL_ITEMS, ...TERRACE_RAIL, ...PROP_ITEMS, ...SCENERY_ITEMS])), OBSTACLE_CIRCLES, ROUTE_LIST);
export const ALL_INSTANCES = __split.instances;
export const BAMBOO_ITEMS = __split.bamboo;
