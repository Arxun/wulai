import { makeRoute, routeFrameAt, routeSdf } from '../kit/ch5Network';
import { mulberry32 } from '../../../../lib/math/random';
import { TINT, item, poleItem } from '../kit/ch6Assets';
import {
  ch6WallRun, combineWalls, ellipseRail, localOBB, localXZ, partitionWallRun, pointInOBBLocal, rectSdf, splitBlenderBamboo,
} from '../kit/ch6Layout';

/**
 * 第六章第三张：天都观内院 · 戒律廊 · 茶寮 · 中庭。
 * 西边一条刻满旧约条文的戒律长廊绕到观后茶寮（陆沉）；中庭是八卦戒律阵石台与旧灾三证意象；
 * 东边一座被木条铁锁封死的旧殿；南月洞门回外院，北侧月洞做成封砖花窗照墙（不通路），
 * 观后古井从东侧偏门月洞错开进入，不再压在中轴正北直线上。
 * 全图多路可绕：主道、东圈绕封殿、西戒律廊、茶寮支路彼此连通。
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
  [0, 80, 3.4], [0, 70, 3.0], [0, 56, 2.8], [0, 42, 2.7], [0, 26, 2.8],
  [0, 8, 2.6], [0, -10, 2.5], [0, -26, 2.5], [0, -42, 2.5], [3, -54, 2.5], [0, -64, 2.7], [0, -70.5, 3.0],
];
const CORRIDOR_CTRL = [
  [0, 58, 2.6], [-12, 57, 2.1], [-20, 52, 2.0], [-25, 44, 2.0], [-26, 34, 2.0],
  [-26, 22, 2.0], [-26, 10, 2.0], [-26, -2, 2.0], [-24, -10, 2.0], [-18, -15, 2.0],
  [-10, -19, 2.0], [0, -22, 2.4],
];
const EAST_CTRL = [
  [0, 32, 2.7], [10, 34, 2.2], [20, 30, 2.1], [28, 22, 2.1], [31, 10, 2.1],
  [28, -2, 2.1], [20, -10, 2.1], [10, -12, 2.1], [0, -10, 2.5],
];
const TEA_PATH_CTRL = [
  [-2, -4.2, 2.2], [-7, -3.6, 2.0], [-12, -3.4, 2.0],
];
const GARDEN_LOOP_CTRL = [
  [2, 42, 2.3], [10, 42, 2.0], [18, 36, 2.0], [16, 24, 2.0], [10, 17, 2.0], [1, 15, 2.3],
];

const WELL_GATE_CTRL = [
  [10, -11.5, 2.3], [20, -15.5, 2.1], [30, -18, 2.1], [37.5, -18, 2.2], [44.2, -18, 2.8],
];

export const ROUTES = {
  main: makeRoute(MAIN_CTRL, 2.0),
  corridor: makeRoute(CORRIDOR_CTRL, 1.9),
  east: makeRoute(EAST_CTRL, 2.0),
  wellGate: makeRoute(WELL_GATE_CTRL, 2.0),
  teaPath: makeRoute(TEA_PATH_CTRL, 1.8),
  gardenLoop: makeRoute(GARDEN_LOOP_CTRL, 2.0),
};
export const ROUTE_LIST = Object.values(ROUTES);

export const COURT_BOUNDS = { minX: -42, maxX: 42, minZ: -77, maxZ: 77 };

export const PADS = [
  { id: 'entry', x: 0, z: 70, rx: 8.0, rz: 6.5 },
  { id: 'debateCourt', x: 0, z: 26, rx: 17.0, rz: 13.0 },
  { id: 'teaYard', x: -13.5, z: -6.5, rx: 8.5, rz: 8.5 },
  { id: 'sealedCourt', x: 20, z: 0.5, rx: 9.0, rz: 9.5 },
  { id: 'sealedApron', x: 20.5, z: 12.5, rx: 11.0, rz: 5.6 },
  { id: 'backCourt', x: 0, z: -58, rx: 12.0, rz: 10.0 },
  { id: 'eastWellForecourt', x: 38.2, z: -18, rx: 4.2, rz: 4.6 },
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
  const b = COURT_BOUNDS;
  const rect = rectSdf(x, z, b.minX + 0.38, b.maxX - 0.38, b.minZ + 0.38, b.maxZ - 0.38);
  if (rect < d) d = rect;
  return d;
}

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

/* ---------------- 月洞门与围墙 ---------------- */
export const MOON_SOUTH = { x: 0, z: 77, yaw: 0, width: 6.6, height: 3.45, radius: 1.85 };
/** 北侧不再直通古井：月洞砌砖加木窗棂做成花窗照墙（blind），看得见实体封死，碰撞整面贴合。 */
export const MOON_NORTH = { x: 0, z: -77, yaw: 0, width: 6.6, height: 3.45, radius: 1.85, blind: true };
/** 东侧月洞门通往观后古井（偏离中轴，z = -18，匾「古井」朝院内）。 */
export const MOON_EAST = { x: 42, z: -18, yaw: -Math.PI / 2, width: 6.4, height: 3.4, radius: 1.8, label: '古井' };

function moonSideBoxes(moon) {
  const W = moon.width;
  const R = moon.radius;
  const hh = Math.sqrt(R * R - (R * 0.55) ** 2);
  const sw = W / 2 - hh;
  return [
    localOBB(moon.x, moon.z, moon.yaw, -(hh + sw / 2), 0, sw / 2 + 0.04, 0.31, 'moonWall'),
    localOBB(moon.x, moon.z, moon.yaw, hh + sw / 2, 0, sw / 2 + 0.04, 0.31, 'moonWall'),
  ];
}
export const MOON_BLOCKERS = [
  ...moonSideBoxes(MOON_SOUTH),
  ...moonSideBoxes(MOON_EAST),
  { x: MOON_NORTH.x, z: MOON_NORTH.z, yaw: MOON_NORTH.yaw, hw: MOON_NORTH.width / 2 + 0.05, hd: 0.31, tag: 'moonWall' },
];

const b = COURT_BOUNDS;
const perimeter = combineWalls([
  ch6WallRun(b.minX, -77, b.minX, 77, { model: 'dobeiWall', scale: 1.35, bodyHd: 0.33, tint: TINT.wall, y: BASE - 0.08 }),
  ch6WallRun(b.maxX, -77, b.maxX, MOON_EAST.z - MOON_EAST.width / 2, { model: 'dobeiWall', scale: 1.35, bodyHd: 0.33, tint: TINT.wall, y: BASE - 0.08 }),
  ch6WallRun(b.maxX, MOON_EAST.z + MOON_EAST.width / 2, b.maxX, 77, { model: 'dobeiWall', scale: 1.35, bodyHd: 0.33, tint: TINT.wall, y: BASE - 0.08 }),
  ch6WallRun(b.minX, -77, -3.3, -77, { model: 'gardenWindowWall', scale: 1.15, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
  ch6WallRun(3.3, -77, b.maxX, -77, { model: 'gardenWindowWall', scale: 1.15, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
  ch6WallRun(b.minX, 77, -3.3, 77, { model: 'gardenWindowWall', scale: 1.15, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
  ch6WallRun(3.3, 77, b.maxX, 77, { model: 'gardenWindowWall', scale: 1.15, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
]);

/* ---------------- 建筑（Polyfork 主件 + 定制封门/茶寮细节） ---------------- */
export const SEALED_HALL = { model: 'customSealedHall', x: 20, z: 8.2, yaw: 0, scale: 1, width: 10.4, depth: 6.4 };
export const SEALED_HALL_BOX = { x: 20, z: 8.2, yaw: 0, hw: 5.3, hd: 3.25, tag: 'sealedHall' };
export const SEAL_BARRIERS = [
  { model: 'fieldBarricade', x: 16.3, z: 13.05, yaw: 0, scale: 1.05 },
  { model: 'fieldBarricade', x: 18.8, z: 13.05, yaw: 0, scale: 1.05 },
  { model: 'fieldBarricade', x: 21.2, z: 13.05, yaw: 0, scale: 1.05 },
  { model: 'fieldBarricade', x: 23.7, z: 13.05, yaw: 0, scale: 1.05 },
];
export const SEAL_BARRIER_BOX = { x: 20, z: 13.05, yaw: 0, hw: 5.1, hd: 0.38, tag: 'sealBar' };
export const SEAL_PLATE = { x: 20, y: BASE, z: 11.75, yaw: 0, width: 2.6, lift: 1.65 };
export const SEALED_HALL_BOXES = [SEALED_HALL_BOX, SEAL_BARRIER_BOX];

export const TEA_HOUSE = { model: 'gardenTeahouse', x: -13.4, z: -9.8, yaw: 0, scale: 0.86 };
export const TEA_HOUSE_BOX = { x: -13.4, z: -9.8, yaw: 0, hw: 3.05, hd: 2.95, tag: 'teaHouse' };
export const TEA_SET_SPEC = { x: -13.6, y: BASE, z: -4.6, yaw: 0 };
export const TEA_SHED = { x: TEA_HOUSE.x, z: TEA_HOUSE.z, yaw: 0, scale: TEA_HOUSE.scale, model: 'gardenTeahouse' };
export const TEA_TABLE = { x: TEA_SET_SPEC.x, z: TEA_SET_SPEC.z, yaw: 0 };

// 茶寮桌、炭炉、灯油架碰撞（与 ch6Detail.buildTeaCourtSet 完全一致）
const ts = TEA_SET_SPEC;
export const TEA_SET_BOXES = [
  localOBB(ts.x, ts.z, ts.yaw, 0, 0, 1.02, 0.66, 'teaTable'),
  localOBB(ts.x, ts.z, ts.yaw, -2.3, 0.45, 0.52, 0.48, 'charcoalStove'),
  localOBB(ts.x, ts.z, ts.yaw, 2.35, -0.55, 0.68, 0.38, 'oilRack'),
];

export const LUCHEN_POS = { x: -15.4, z: -5.85, yaw: 0.5 };
/** 核档执事：戒律廊旧纸槽北侧弯段外沿，不挡暗格、不挤茶寮。 */
export const REGISTRY_POS = { x: -23.0, z: 1.5, yaw: -1.45 };

/* ---------------- 戒律廊分段与碰撞 ---------------- */
function corridorSegments() {
  const route = ROUTES.corridor;
  const step = 3.25;
  const start = 3.0;
  const end = route.total - 3.6;
  const out = [];
  let i = 0;
  for (let d = start; d < end; d += step) {
    const f = routeFrameAt(route, d / route.total);
    const len = Math.min(step + 0.16, end - d + 0.16);
    out.push({ x: f.x, z: f.z, yaw: Math.atan2(f.tx, f.tz), length: len, index: i });
    i += 1;
  }
  return out;
}
export const CORRIDOR_SEGMENTS = corridorSegments();
export const SLOT_INDEX = (() => {
  let best = 0;
  let bd = 1e9;
  for (const s of CORRIDOR_SEGMENTS) {
    const d = Math.hypot(s.x + 26, s.z + 2);
    if (d < bd) { bd = d; best = s.index; }
  }
  return best;
})();

export const CORRIDOR_LINES = [
  '守约者不问亲疏', '名册既定不可追问', '不得私改祭名', '守山者不问善恶', '问疏者自去',
];

export const CORRIDOR_WALL_BOXES = [];
export const CORRIDOR_PILLAR_CIRCLES = [];
for (const s of CORRIDOR_SEGMENTS) {
  const len = s.length + 0.14;
  CORRIDOR_WALL_BOXES.push(localOBB(s.x, s.z, s.yaw, 1.7, 0, 0.2, len / 2 + 0.04, 'corridorWall'));
  const [px, pz] = localXZ(s.x, s.z, s.yaw, -1.5, -len / 2 + 0.22);
  CORRIDOR_PILLAR_CIRCLES.push({ x: px, z: pz, r: 0.15, tag: 'pillar' });
}

/* ---------------- 中庭阵台、碑与石栏 ---------------- */
export const RITUAL_DISC = { x: 0, z: 26, r: 5.6, platformR: 6.9 };
export const COURT_STELES = [
  { x: -10.8, z: 37.2, yaw: 2.3, lines: ['守约者', '不问亲疏'], seed: 31 },
  { x: 10.8, z: 37.2, yaw: -2.3, lines: ['名册既定', '不可追问'], seed: 32 },
  { x: -13.4, z: 20.5, yaw: 1.35, lines: ['不得私改祭名'], seed: 33, dark: true },
];
export const COURT_STELE_BOXES = COURT_STELES.map((s) => ({ x: s.x, z: s.z, yaw: s.yaw, hw: 0.62, hd: 0.3, tag: 'courtStele' }));

// 旧灾三处证据小石座（放在中庭外圈三角方位，偏离所有主路心）
export const EVIDENCE_SPOTS = [
  { x: -9.2, z: 18.5, yaw: 0.5, label: '旧灾证一·焦木' },
  { x: -9.8, z: 26.0, yaw: 1.57, label: '旧灾证二·残碑' },
  { x: -7.8, z: 34.5, yaw: 2.4, label: '旧灾证三·碎名牌' },
].filter((e) => ROUTE_LIST.every((r) => routeSdf(r, e.x, e.z) > 2.2));

const onRoute = (x, z) => {
  for (const r of ROUTE_LIST) if (routeSdf(r, x, z) < 2.9) return true;
  return false;
};
const courtRailRes = ellipseRail(0, 26, 15.6, 11.8, {
  model: 'stoneFence', scale: 0.86, tint: TINT.stone, skip: onRoute,
});
export const COURT_RAILS = courtRailRes.items;
export const COURT_RAIL_BOXES = courtRailRes.boxes;

export const COMPANIONS = {
  wanning: { x: -2.4, z: 63.5, yaw: 2.9 },
  qingwu: { x: 2.5, z: 62.0, yaw: -2.9 },
};

const slotSeg = CORRIDOR_SEGMENTS.find((s) => s.index === SLOT_INDEX) || CORRIDOR_SEGMENTS[8];
const cmdSeg = CORRIDOR_SEGMENTS.find((s) => s.index === 5) || CORRIDOR_SEGMENTS[5];
const [oilX, oilZ] = localXZ(ts.x, ts.z, ts.yaw, 2.9, -1.4);

export const LORE_SPOTS = {
  commandment: { x: cmdSeg.x, z: cmdSeg.z },
  paperSlot: { x: slotSeg.x, z: slotSeg.z },
  luchen: { x: LUCHEN_POS.x, z: LUCHEN_POS.z },
  registryDeacon: { x: REGISTRY_POS.x, z: REGISTRY_POS.z, yaw: REGISTRY_POS.yaw },
  oilRack: { x: oilX, z: oilZ },
  ritual: { x: 0, z: 17.8 },
  sealedHall: { x: 20, z: 15.2 },
  wanning: { x: COMPANIONS.wanning.x, z: COMPANIONS.wanning.z },
  qingwu: { x: COMPANIONS.qingwu.x, z: COMPANIONS.qingwu.z },
};

/* ---------------- 石灯、杂物与满园树石 ---------------- */
export const STONE_LAMPS = [
  { x: -2.8, z: 54.0, scale: 0.4, lit: true },
  { x: 2.8, z: 51.0, scale: 0.4, lit: false },
  { x: -2.8, z: 13.5, scale: 0.38, lit: false },
  { x: 2.8, z: 2.0, scale: 0.38, lit: false },
  { x: -3.2, z: -64.5, scale: 0.38, lit: false },
  { x: 3.2, z: -64.5, scale: 0.38, lit: false },
  { x: -18.6, z: -1.6, scale: 0.36, lit: false },
  { x: 13.5, z: 18.5, scale: 0.36, lit: false },
];

const buildingBoxes = [SEALED_HALL_BOX, SEAL_BARRIER_BOX, TEA_HOUSE_BOX, ...TEA_SET_BOXES];
const interior = combineWalls([
  partitionWallRun(-11.5, 69, -11.5, 47, { routes: ROUTE_LIST, pads: PADS, avoidBoxes: buildingBoxes, clear: 1.4 }),
  partitionWallRun(-11.5, -3, -11.5, -44, { routes: ROUTE_LIST, pads: PADS, avoidBoxes: buildingBoxes, clear: 1.4 }),
  partitionWallRun(31, -66, 31, 50, { routes: ROUTE_LIST, pads: PADS, avoidBoxes: buildingBoxes, clear: 1.4 }),
]);

export const WALL_ITEMS = [...perimeter.items, ...interior.items];
export const WALL_BOXES = [...perimeter.boxes, ...interior.boxes];
export const WALL_STRIPS = [...perimeter.strips, ...interior.strips];

const OBSTACLE_CIRCLES = [];
const OBSTACLE_BOXES = [
  ...WALL_BOXES, ...MOON_BLOCKERS, ...CORRIDOR_WALL_BOXES, ...COURT_RAIL_BOXES,
  ...SEALED_HALL_BOXES, TEA_HOUSE_BOX, ...TEA_SET_BOXES, ...COURT_STELE_BOXES,
];
function addCircle(x, z, r, tag = 'prop') { OBSTACLE_CIRCLES.push({ x, z, r, tag }); }

const PROP_ITEMS = [];
PROP_ITEMS.push(item(TEA_HOUSE.model, TEA_HOUSE.x, TEA_HOUSE.z, 0, TEA_HOUSE.scale, TINT.plain));
for (const s of SEAL_BARRIERS) PROP_ITEMS.push(item(s.model, s.x, s.z, s.yaw, s.scale, TINT.woodDark));
for (const r of COURT_RAILS) PROP_ITEMS.push(item(r.model, r.x, r.z, r.yaw, r.scale, r.tint));
for (const l of STONE_LAMPS) addCircle(l.x, l.z, 1.12 * l.scale, 'stoneLamp');
addCircle(LUCHEN_POS.x, LUCHEN_POS.z, 0.3, 'luchen');
addCircle(REGISTRY_POS.x, REGISTRY_POS.z, 0.3, 'registryDeacon');
for (const c of Object.values(COMPANIONS)) addCircle(c.x, c.z, 0.28, 'companion');

// 茶寮经卷架、柴火堆、陶罐与廊外水缸
const CLUTTER = [
  { model: 'scrollRack', x: -6.8, z: -12.8, yaw: -0.8, scale: 1.0, r: 0.62 },
  { model: 'cordwoodPile', x: -7.6, z: -14.6, yaw: 0.2, scale: 1.05, r: 0.72 },
  { model: 'clayPot', x: -6.8, z: -13.6, yaw: 0.5, scale: 1.25, r: 0.28 },
  { model: 'clayPot', x: -7.6, z: -13.2, yaw: 0.2, scale: 1.0, r: 0.22 },
  { model: 'waterTrough', x: -21.5, z: 4.6, yaw: 0.2, scale: 1.05, r: 0.65 },
  { model: 'crate', x: 27.4, z: 4.2, yaw: 0.5, scale: 1.0, r: 0.42 },
  { model: 'offeringBox', x: 2.6, z: -71.5, yaw: 0, scale: 1.0, r: 0.5 },
];
for (const st of [{ x: -14.7, z: -5.85 }, { x: -13.4, z: -6.2 }]) {
  PROP_ITEMS.push(item('stool', st.x, st.z, 0.3, 1.0, TINT.wood));
  addCircle(st.x, st.z, 0.24, 'stool');
}
for (const c of CLUTTER) {
  // 任何杂物都不得压到路心走廊或落在可走面之外
  const onRoute = ROUTE_LIST.some((r) => routeSdf(r, c.x, c.z) < c.r + 1.1);
  if (onRoute || walkSdf(c.x, c.z) > -0.3) continue;
  PROP_ITEMS.push(item(c.model, c.x, c.z, c.yaw, c.scale, TINT.wood));
  addCircle(c.x, c.z, c.r, c.model);
}
// 让 CLUTTER 里的 stool 不在路心（stool 位于茶寮后檐内侧，不在任何路线中心线上）

// 中庭旧灾三证石座上的物件（小箱、残碑石、陶罐等）
for (let i = 0; i < EVIDENCE_SPOTS.length; i++) {
  const e = EVIDENCE_SPOTS[i];
  PROP_ITEMS.push(item('stoneAltar', e.x, e.z, e.yaw, 0.62, TINT.stoneDark));
  PROP_ITEMS.push(item(i === 0 ? 'crate' : i === 1 ? 'rockSpire' : 'clayPot', e.x, e.z, e.yaw, i === 1 ? 0.22 : 0.6, TINT.stone, { lift: 0.6 }));
  addCircle(e.x, e.z, 0.55, 'evidence');
}

// 满园松、竹、梅、山石（自动避开路线、铺装广场、建筑、走廊和热点）
export const GARDEN_TREES = [];
{
  const rnd = mulberry32(7712);
  const models = [
    { m: 'pineBlack', w: 0.44, s: [0.75, 1.05] },
    { m: 'sugi', w: 0.38, s: [0.38, 0.56] },
    { m: 'pineSculpted', w: 0.36, s: [0.95, 1.3] },
    { m: 'bamboo', w: 0.85, s: [0.45, 0.68] },
    { m: 'plum', w: 0.26, s: [1.05, 1.3] },
    { m: 'twistedPineRock', w: 0.9, s: [0.72, 1.0] },
  ];
  const occupied = [...OBSTACLE_CIRCLES];
  const isFree = (x, z, r) => {
    if (paveSdf(x, z) < r + 1.15) return false;
    for (const rt of ROUTE_LIST) if (routeSdf(rt, x, z) < r + 0.9) return false;
    for (const b2 of buildingBoxes) if (pointInOBBLocal(x, z, b2, r + 1.2)) return false;
    for (const b2 of [...WALL_BOXES, ...CORRIDOR_WALL_BOXES]) if (pointInOBBLocal(x, z, b2, r + 1.1)) return false;
    for (const c of CORRIDOR_PILLAR_CIRCLES) if (Math.hypot(c.x - x, c.z - z) < c.r + r + 1.4) return false;
    for (const b2 of COURT_RAIL_BOXES) if (pointInOBBLocal(x, z, b2, r + 0.9)) return false;
    if (Math.hypot(x - RITUAL_DISC.x, z - RITUAL_DISC.z) < RITUAL_DISC.platformR + r + 1.4) return false;
    for (const st of COURT_STELES) if (Math.hypot(st.x - x, st.z - z) < r + 1.8) return false;
    for (const e of EVIDENCE_SPOTS) if (Math.hypot(e.x - x, e.z - z) < r + 1.8) return false;
    for (const c of occupied) if (Math.hypot(c.x - x, c.z - z) < c.r + r + 1.2) return false;
    for (const sp of Object.values(LORE_SPOTS)) if (Math.hypot(sp.x - x, sp.z - z) < 2.4) return false;
    return true;
  };

  let placed = 0;
  for (let i = 0; i < 6000 && placed < 56; i++) {
    const x = -40 + rnd() * 80;
    const z = -74 + rnd() * 148;
    const pick = models[Math.floor(rnd() * models.length)];
    const scale = pick.s[0] + rnd() * (pick.s[1] - pick.s[0]);
    const r = pick.w * (pick.m === 'bamboo' ? scale * 1.5 : 1);
    if (!isFree(x, z, r)) continue;
    const yaw = rnd() * Math.PI * 2;
    GARDEN_TREES.push({ model: pick.m, x, z, yaw, scale, r });
    occupied.push({ x, z, r });
    PROP_ITEMS.push(poleItem(pick.m, x, z, yaw, scale, pick.m === 'bamboo' || pick.m === 'plum' ? TINT.leaf : TINT.plain, { yOffset: -0.12 }));
    addCircle(x, z, r, 'tree');
    placed += 1;
  }
  // 太湖石与苔石
  let rocks = 0;
  for (let i = 0; i < 2000 && rocks < 26; i++) {
    const x = -40 + rnd() * 80;
    const z = -74 + rnd() * 148;
    const rm = i % 2 ? 'taihu' : 'largeBoulder';
    const scale = rm === 'taihu' ? 0.95 + rnd() * 0.35 : 0.8 + rnd() * 0.35;
    const r = rm === 'taihu' ? 0.6 * scale : 0.7 * scale;
    if (!isFree(x, z, r)) continue;
    occupied.push({ x, z, r });
    PROP_ITEMS.push(poleItem(rm, x, z, rnd() * 6.28, scale, TINT.rockClean, { yOffset: -0.1 }));
    addCircle(x, z, r, 'rock');
    rocks += 1;
  }
}

for (let i = 0; i < 60; i++) {
  const x = -40 + ((i * 29.3) % 80);
  const z = -74 + ((i * 41.7) % 148);
  if (paveSdf(x, z) < 0.8) continue;
  PROP_ITEMS.push(item('mossPatch', x, z, i * 0.8, 1.0 + (i % 3) * 0.3, TINT.plain, { yOffset: 0.01 }));
}

/* ---------------- 外背景（北墙后主殿屋顶、东墙外配房、云海石柱） ---------------- */
export const SCENERY_ITEMS = [];
{
  SCENERY_ITEMS.push(item('templeMainHall', -4, -110, 0, 0.92, '#a6b0ba', { y: BASE - 1.5 }));
  SCENERY_ITEMS.push(item('kuraStorehouse', 30, -98, 0.2, 1.35, TINT.plain, { y: BASE - 2 }));
  SCENERY_ITEMS.push(item('kuraStorehouse', 52, -30, -Math.PI / 2, 1.2, TINT.plain, { y: BASE - 2.0 }));
  SCENERY_ITEMS.push(item('kuraStorehouse', -54, -20, Math.PI / 2, 1.2, TINT.plain, { y: BASE - 2.0 }));
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    const x = Math.cos(a) * 53;
    const z = Math.sin(a) * 90;
    if (x > 42 && z > -28 && z < -8) continue; // 东侧古井月洞门外远景小径走廊留空
    SCENERY_ITEMS.push(item(i % 2 ? 'largeBoulder' : 'rockSpire', x, z, a, i % 2 ? 2.8 : 1.6, TINT.rockClean, { y: BASE - 3.5 }));
  }
  for (const [x, z] of [[-50, -65], [50, -65], [-48, 50], [48, 55], [-52, 5], [52, 22]]) {
    SCENERY_ITEMS.push(item('karstPeak', x * 3.8, z * 3.6, x * 0.1, [4.2, 5.5, 4.2], '#9aaab6', { y: CLOUD_Y - 12 }));
  }
  SCENERY_ITEMS.push(item('pagodaFive', -165, -210, 0.2, 0.9, '#8fa0ad', { y: CLOUD_Y + 30 }));
}
for (const [x, z, m, s] of [[-46, 30, 'sugi', 0.55], [-46, -40, 'sugi', 0.6], [46, 40, 'pineBlack', 1.2], [50, -34, 'sugi', 0.58], [-30, -82, 'pineBlack', 1.25], [28, -82, 'sugi', 0.6]]) {
  SCENERY_ITEMS.push(poleItem(m, x, z, x, s, TINT.leaf, { y: BASE - 2.0 }));
}

export const PROPS = PROP_ITEMS;
export const SCENERY = SCENERY_ITEMS;
export const WALLS = [];
export { OBSTACLE_BOXES, OBSTACLE_CIRCLES };

const __split = splitBlenderBamboo(Array.from(new Set([...WALL_ITEMS, ...PROP_ITEMS, ...SCENERY_ITEMS])), OBSTACLE_CIRCLES, ROUTE_LIST);
export const ALL_INSTANCES = __split.instances;
export const BAMBOO_ITEMS = __split.bamboo;
