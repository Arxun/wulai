import { makeRoute, routeSdf } from '../kit/ch5Network';
import { mulberry32 } from '../../../../lib/math/random';
import { TINT, item, poleItem } from '../kit/ch6Assets';
import { ch6WallRun, combineWalls, localOBB, localXZ, pointInOBBLocal, rectSdf, splitBlenderBamboo } from '../kit/ch6Layout';

/**
 * 第六章第四张：观后古井 · 祖井石阶（与内院中轴错开的偏院）。
 * 从东侧偏门月洞进入（内院也是走东侧门过来），入院后路线往西北折向祖井；
 * 旧正南中轴入口封成连续实墙，祖井青苔井圈与清水偏居西北侧，井边石灯与玄一扫叶；
 * 北墙根渗水细流沿石沟汇入小洼，东侧老松探崖可望云海石柱；
 * 西侧山岩里嵌着井壁旧门（西侧缺角旧纹，嵌【山纹玉片】后侧滑开，露出刻三句的下山石阶）。
 *
 * 井壁石阶按设定只能单向向下：门前保留固定碰撞盒（有可见门槛石），下井走剧情黑场单向转场，
 * 不在 maps/links.js 增加双向 leave，全程无音效。
 */
export const MAP_SIZE = 104;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 24;
export const CLOUD_Y = 6.2;
export const BASE = 20.8;

export const SPAWN = [16.5, 16];
export const SPAWN_YAW = Math.PI / 2;
export const SPAWN_PITCH = 0.24;
export const SPAWN_DIST = 6.8;

const ENTRY_CTRL = [
  [24.2, 16, 3.4], [19.5, 16, 2.6], [14, 14.5, 2.2], [8.5, 10.5, 2.2], [5, 5.2, 2.3], [2.8, 1.5, 2.3],
];
const WEST_SPUR = [
  [-6, 2, 1.8], [-11, -3, 1.7], [-15, -8, 1.7], [-18, -10.5, 1.7],
];
const EAST_SPUR = [
  [6, 1, 1.8], [9, -3, 1.7], [11, -7, 1.7],
];
const WELL_RING = [
  [-5.5, 2.5, 1.8], [-10.2, -1.5, 1.7], [-10.5, -8.5, 1.7], [-5.2, -12.2, 1.8],
  [2.2, -12.2, 1.8], [7.6, -9.2, 1.7], [8.2, -2.2, 1.7], [5.8, 2.0, 1.8],
];

export const ROUTES = {
  entry: makeRoute(ENTRY_CTRL, 1.8),
  west: makeRoute(WEST_SPUR, 1.8),
  east: makeRoute(EAST_SPUR, 1.8),
  wellRing: makeRoute(WELL_RING, 1.6),
};
export const ROUTE_LIST = Object.values(ROUTES);

export const COURT_BOUNDS = { minX: -28, maxX: 22, minZ: -25, maxZ: 44 };

export const PADS = [
  { id: 'entryPad', x: 18.0, z: 15.6, rx: 5.2, rz: 5.2 },
  { id: 'wellYard', x: 0, z: 1, rx: 13.5, rz: 12.5 },
  { id: 'stairCourt', x: -18, z: -10.5, rx: 6.8, rz: 6.8 },
  { id: 'pineNook', x: 11.5, z: -8, rx: 5.5, rz: 5.5 },
  { id: 'northRimPad', x: -4, z: -13, rx: 7.5, rz: 5.0 },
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

/* ---------------- 月洞门与院墙 ---------------- */
export const MOON_ENTRY = { x: 22, z: 16, yaw: -Math.PI / 2, width: 6.4, height: 3.4, radius: 1.8, label: '内院' };

export const MOON_BLOCKERS = (() => {
  const R = MOON_ENTRY.radius;
  const W = MOON_ENTRY.width;
  const hh = Math.sqrt(R * R - (R * 0.55) ** 2);
  const sw = W / 2 - hh;
  return [
    localOBB(MOON_ENTRY.x, MOON_ENTRY.z, MOON_ENTRY.yaw, -(hh + sw / 2), 0, sw / 2 + 0.04, 0.31, 'moonWall'),
    localOBB(MOON_ENTRY.x, MOON_ENTRY.z, MOON_ENTRY.yaw, hh + sw / 2, 0, sw / 2 + 0.04, 0.31, 'moonWall'),
  ];
})();

const b = COURT_BOUNDS;
const perimeter = combineWalls([
  ch6WallRun(b.minX, -25, b.minX, 44, { model: 'dobeiWall', scale: 1.3, bodyHd: 0.32, tint: TINT.wall, y: BASE - 0.08 }),
  ch6WallRun(b.maxX, -25, b.maxX, MOON_ENTRY.z - MOON_ENTRY.width / 2, { model: 'dobeiWall', scale: 1.3, bodyHd: 0.32, tint: TINT.wall, y: BASE - 0.08 }),
  ch6WallRun(b.maxX, MOON_ENTRY.z + MOON_ENTRY.width / 2, b.maxX, 44, { model: 'dobeiWall', scale: 1.3, bodyHd: 0.32, tint: TINT.wall, y: BASE - 0.08 }),
  ch6WallRun(b.minX, -25, b.maxX, -25, { model: 'gardenWindowWall', scale: 1.14, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
  ch6WallRun(b.minX, 44, b.maxX, 44, { model: 'gardenWindowWall', scale: 1.14, bodyHd: 0.27, tint: TINT.wall, y: BASE - 0.05 }),
]);
export const WALL_ITEMS = perimeter.items;
export const WALL_BOXES = perimeter.boxes;
export const WALL_STRIPS = perimeter.strips;

/* ---------------- 古井与井边物件 ---------------- */
export const WELL = { x: 0, z: -4.0, block: 1.2, scale: 1.0 };
export const WELL_MARK = { x: -3.5, z: -4.8, yaw: 1.15 };
export const WELL_LAMP = { x: 3.6, z: -5.6, yaw: 0.3, scale: 0.44 };
export const LAMP = { x: WELL_LAMP.x, z: WELL_LAMP.z, yaw: WELL_LAMP.yaw, scale: WELL_LAMP.scale, block: 0.52 };
export const BENCH = { model: 'bench', x: -4.2, z: 2.8, yaw: 0.4, scale: 1.0 };
export const BUCKET = { model: 'woodenBucket', x: -2.2, z: -6.8, yaw: 0.5, scale: 1.2 };
export const XUANYI_POS = { x: -4.6, z: -2.2, yaw: 0.85 };
export const LEAVES_POS = { x: -3.4, z: -7.2 };
export const OIL_JAR = { x: 4.35, z: -5.9, yaw: 0.2 };

/** 井边另一侧旧小石灯（未亮）与来路灯柱 */
export const OTHER_LAMPS = [
  { x: -14.6, z: -14.8, scale: 0.38, lit: false },
  { x: 2.6, z: 21.5, scale: 0.36, lit: false },
  { x: -2.6, z: 23.5, scale: 0.36, lit: false },
];

export const POOLS = [{ x: -6.6, z: -7.8, rx: 1.7, rz: 1.15 }];

/** 北墙渗水细流路径（贴在地面流入小泉洼，纯视觉无碰撞）。 */
export const SEEP_STREAM = {
  wallX: -11.6,
  wallZ: -24.58,
  wallTopY: BASE + 2.35,
  path: [[-11.6, -24.4], [-11.4, -19.5], [-10.6, -14.8], [-8.6, -10.8], [-7.4, -8.8]],
};

/* ---------------- 井壁旧石门（核心交接点） ---------------- */
export const STAIR_GATE = { x: -22.0, z: -11.0, yaw: Math.PI / 2, scale: 1.0 };
/** 固定碰撞盒：前表面严格对齐门槛石/门框前脸 x = -22 + 0.85 = -21.15（与 Scene 可见门槛石一致）。 */
export const STAIR_GATE_BOX = { x: -22.0, z: -11.0, yaw: Math.PI / 2, hw: 6.42, hd: 0.85, tag: 'wellStairGate' };

// 石门后壁与西院墙之间填实山石，不开后面暗巷（玩家绕不到门后空腔）
export const PORTAL_ROCK_BOXES = [
  { x: -26.0, z: -11.0, yaw: 0, hw: 2.2, hd: 7.8, tag: 'cliffRock' },
  { x: -23.0, z: -2.9, yaw: 0, hw: 1.3, hd: 1.4, tag: 'rockClump' },
  { x: -23.1, z: -19.2, yaw: 0, hw: 1.4, hd: 1.4, tag: 'rockClump' },
];

export const COMPANIONS = {
  wanning: { x: 15.2, z: 19.6, yaw: 0.75 },
  qingwu: { x: 12.2, z: 9.6, yaw: 1.05 },
};

export const LORE_SPOTS = {
  xuanyi: { x: XUANYI_POS.x, z: XUANYI_POS.z },
  leaves: { x: LEAVES_POS.x, z: LEAVES_POS.z },
  wellLamp: { x: WELL_LAMP.x, z: WELL_LAMP.z },
  listen: { x: WELL.x, z: WELL.z + 2.1 },
  wellWater: { x: WELL.x, z: WELL.z },
  gate: { x: -20.3, z: -11 },
  goDown: { x: -19.6, z: -11 },
  wanning: { x: COMPANIONS.wanning.x, z: COMPANIONS.wanning.z },
  qingwu: { x: COMPANIONS.qingwu.x, z: COMPANIONS.qingwu.z },
};

/* ---------------- 碰撞与实例 ---------------- */
const OBSTACLE_BOXES = [
  ...WALL_BOXES, ...MOON_BLOCKERS, STAIR_GATE_BOX, ...PORTAL_ROCK_BOXES,
];
const OBSTACLE_CIRCLES = [];
function addCircle(x, z, r, tag = 'prop') { OBSTACLE_CIRCLES.push({ x, z, r, tag }); }

addCircle(WELL.x, WELL.z, WELL.block, 'well');
addCircle(WELL_MARK.x, WELL_MARK.z, 0.38, 'wellMark');
addCircle(WELL_LAMP.x, WELL_LAMP.z, 1.15 * WELL_LAMP.scale, 'wellLamp');
addCircle(OIL_JAR.x, OIL_JAR.z, 0.22, 'oilJar');
addCircle(BENCH.x, BENCH.z, 0.48, 'bench');
addCircle(XUANYI_POS.x, XUANYI_POS.z, 0.3, 'xuanyi');
for (const l of OTHER_LAMPS) addCircle(l.x, l.z, 1.12 * l.scale, 'stoneLamp');
for (const c of Object.values(COMPANIONS)) addCircle(c.x, c.z, 0.28, 'companion');

const PROP_ITEMS = [];
for (const w of WALL_ITEMS) PROP_ITEMS.push(w);
PROP_ITEMS.push(item('bench', BENCH.x, BENCH.z, BENCH.yaw, BENCH.scale, '#b4aea6'));
PROP_ITEMS.push(item('woodenBucket', BUCKET.x, BUCKET.z, BUCKET.yaw, BUCKET.scale, TINT.wood));
PROP_ITEMS.push(item('clayPot', OIL_JAR.x, OIL_JAR.z, OIL_JAR.yaw, 0.9, TINT.woodDark));

// 井壁石门外的可见碰撞由 PORTAL_ROCK_BOXES 与两侧苔石 OBB 提供；具体苔石几何在 Scene 的 buildRockCluster 中生成
// 井边老树、东北角崖边松、井苔石与蕨石（避开路心、井圈碰撞与热点）
const HERO_TREES = [
  { m: 'pineBlack', x: -11.5, z: 6.8, yaw: 0.4, s: 0.88, r: 0.44 },
  { m: 'pineSculpted', x: 9.6, z: 8.6, yaw: 0.8, s: 1.15, r: 0.36 },
  { m: 'plum', x: 14.2, z: -0.6, yaw: 0.2, s: 1.2, r: 0.26 },
  { m: 'twistedPineRock', x: 14.8, z: -11.2, yaw: -0.5, s: 1.05, r: 0.95 },
  { m: 'bamboo', x: 17.6, z: -14.5, yaw: 0.3, s: 0.55, r: 0.6 },
  { m: 'bamboo', x: -16.2, z: 4.2, yaw: 0.9, s: 0.5, r: 0.6 },
  { m: 'sugi', x: -9.5, z: 36.5, yaw: 0.3, s: 0.46, r: 0.35 },
  { m: 'pineBlack', x: 8.6, z: 34.8, yaw: 1.1, s: 0.78, r: 0.4 },
];
for (const t of HERO_TREES) {
  // 离路线中心与热点校验（若太近则跳过，保证路心不撞）
  let ok = true;
  for (const r of ROUTE_LIST) if (routeSdf(r, t.x, t.z) < t.r + 0.9) ok = false;
  for (const sp of Object.values(LORE_SPOTS)) if (Math.hypot(sp.x - t.x, sp.z - t.z) < t.r + 1.6) ok = false;
  if (Math.hypot(t.x - WELL.x, t.z - WELL.z) < 2.5 + t.r) ok = false;
  if (!ok) continue;
  PROP_ITEMS.push(poleItem(t.m, t.x, t.z, t.yaw, t.s, t.m === 'bamboo' || t.m === 'plum' ? TINT.leaf : TINT.plain, { yOffset: -0.12 }));
  addCircle(t.x, t.z, t.r, 'tree');
}

// 小泉边缘玄武岩与苔石（贴水不挡路）
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2;
  const x = POOLS[0].x + Math.cos(a) * (POOLS[0].rx + 0.14);
  const z = POOLS[0].z + Math.sin(a) * (POOLS[0].rz + 0.14);
  PROP_ITEMS.push(item('basaltBoulder', x, z, a, 0.62, TINT.rock, { yOffset: -0.1 }));
}
// 井沿苔石和蕨石散点
const mossyRocks = [[-4.8, -10.5, 0.8], [4.8, -8.8, 0.7], [-5.8, -0.6, 0.65], [12.8, -12.4, 1.0], [16.4, -5.2, 0.9]];
for (const [x, z, s] of mossyRocks) {
  let ok = true;
  for (const r of ROUTE_LIST) if (routeSdf(r, x, z) < s * 0.5 + 1.0) ok = false;
  if (!ok) continue;
  PROP_ITEMS.push(poleItem('taihu', x, z, x + z, s * 0.85, TINT.stone, { yOffset: -0.08 }));
  addCircle(x, z, s * 0.55, 'fernRock');
}

// 院子边缘补几棵竹与灌木，让墙根不生硬
{
  const rnd = mulberry32(9931);
  for (let i = 0; i < 400; i++) {
    // 只在院墙根与角落种竹，井周 8m 内与玄一/灯座前绝不让竹子挡视线
    const side = i % 3;
    const x = side === 0 ? -26 + rnd() * 7 : side === 1 ? 16.5 + rnd() * 4.2 : -24 + rnd() * 44;
    const z = side === 2 ? -23.2 + rnd() * 4.2 : -22 + rnd() * 62;
    let ok = paveSdf(x, z) < -0.2;
    if (Math.hypot(x - WELL.x, z - WELL.z) < 8.0) ok = false;
    if (Math.hypot(x - XUANYI_POS.x, z - XUANYI_POS.z) < 4.5) ok = false;
    if (Math.hypot(x - WELL_LAMP.x, z - WELL_LAMP.z) < 3.6) ok = false;
    if (x < -17 && z < -2 && z > -20) ok = false; // 石门小院前完全敞亮
    if (x > 10 && Math.abs(z - 15.5) < 5.2) ok = false; // 新东侧月洞门来路走廊完全留空
    if (!ok) continue;
    for (const r of ROUTE_LIST) if (routeSdf(r, x, z) < 2.8) ok = false;
    for (const c of OBSTACLE_CIRCLES) if (Math.hypot(c.x - x, c.z - z) < c.r + 1.4) ok = false;
    if (!ok) continue;
    const s = 0.36 + rnd() * 0.18;
    PROP_ITEMS.push(poleItem('bamboo', x, z, rnd() * 6.28, s, TINT.leaf, { yOffset: -0.1 }));
    addCircle(x, z, 0.45, 'bamboo');
    if (OBSTACLE_CIRCLES.length > 52) break;
  }
}

/* ---------------- 外墙外风景（不进碰撞） ---------------- */
export const SCENERY_ITEMS = [];
{
  // 北墙外远一些的山体与细瀑来源（退远、压暗冷灰，不出现贴墙白方块）
  SCENERY_ITEMS.push(item('rockSpire', -15, -32, 0.3, 3.2, TINT.rockClean, { y: BASE - 5 }));
  SCENERY_ITEMS.push(item('rockSpire', -7, -33, 1.1, 3.6, TINT.rockClean, { y: BASE - 5.5 }));
  SCENERY_ITEMS.push(item('rockSpire', -18, -30, 0.8, 2.6, TINT.rockClean, { y: BASE - 4.5 }));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const x = -3 + Math.cos(a) * 34;
    const z = 9 + Math.sin(a) * 42;
    if (x > 21 && z > 7 && z < 25) continue; // 东侧回内院月洞门外甬道留空
    SCENERY_ITEMS.push(item(i % 2 ? 'largeBoulder' : 'rockSpire', x, z, a, i % 2 ? 2.8 : 1.5, TINT.rockClean, { y: BASE - 3.5 }));
  }
  for (const [x, z, s] of [[-105, -95, 4.4], [110, -105, 4.8], [-125, 48, 4.0], [128, 58, 4.2], [10, -165, 5.0]]) {
    SCENERY_ITEMS.push(item('karstPeak', x, z, x * 0.1, [s, s * 1.25, s], '#93a4b0', { y: CLOUD_Y - 14 }));
  }
  SCENERY_ITEMS.push(item('pagodaFive', -105, -95, 0.3, 0.8, '#8c9eab', { y: CLOUD_Y - 14 + 13.017 * 4.4 * 1.25 - 2 }));
  for (const [x, z, m, s] of [[-32, 12, 'pineBlack', 1.3], [26, -14, 'pineBlack', 1.25], [-32, -18, 'sugi', 0.6], [16, -30, 'sugi', 0.56]]) {
    SCENERY_ITEMS.push(poleItem(m, x, z, x, s, TINT.leaf, { y: BASE - 2.2 }));
  }
}

export const PROPS = PROP_ITEMS;
export const SCENERY = SCENERY_ITEMS;
export const WALLS = [];
export { OBSTACLE_BOXES, OBSTACLE_CIRCLES };

const __split = splitBlenderBamboo(Array.from(new Set([...WALL_ITEMS, ...PROP_ITEMS, ...SCENERY_ITEMS])), OBSTACLE_CIRCLES, ROUTE_LIST);
export const ALL_INSTANCES = __split.instances;
export const BAMBOO_ITEMS = __split.bamboo;
