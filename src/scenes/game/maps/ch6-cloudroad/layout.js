import { makeRoute, routeFrameAt } from '../kit/ch5Network';
import { mulberry32 } from '../../../../lib/math/random';
import { barrier } from '../kit/ch7LayoutTools';
import { CH6_MODEL_SIZE, TINT, item, poleItem, poleCenter } from '../kit/ch6Assets';
import { ch6FenceRun, ch6WallRun, rimGuards, pointInOBBLocal, splitBlenderBamboo } from '../kit/ch6Layout';

/**
 * 第六章第一张：云海长路 · 天都峰山门。
 * 夜市北口出来的山路一路往上，两侧是云海与高出云海的石柱远山；
 * 半山岔出旧香道绕进断碑山坳，另一条岔路被木障与塌石封死（可望见远处山门一点灯，走不过去）；
 * 尽头是白石山门、镇山碑、入观石阶刻字与观门道童影。
 *
 * 本文件只放纯数据：实例摆放、碰撞盒与地形高度用同一批坐标，不含音效。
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
  [0, 108, 3.6], [0, 100, 3.0], [2.5, 90, 2.7], [-3.5, 80, 2.5], [-7, 70, 2.5], [-4, 60, 2.6],
  [2.5, 50, 2.6], [1, 40, 2.5], [-4, 32, 2.4], [-3, 22, 2.4], [2, 12, 2.5], [-2, 2, 2.5],
  [0, -10, 2.5], [4, -20, 2.5], [2, -32, 2.5], [-4, -44, 2.5], [-6, -56, 2.5], [-1, -68, 2.5],
  [2, -78, 2.6], [0, -88, 2.9], [0, -98, 3.8],
];
const HOLLOW_CTRL = [
  [2.5, 50, 2.5], [10, 52, 2.2], [18, 50, 2.2], [23, 43, 2.2], [23, 35, 2.2], [18, 29, 2.1],
  [11, 27, 2.1], [4, 30, 2.2], [-3, 32, 2.4],
];
const EASTVIEW_CTRL = [
  [-7, 70, 2.5], [-1, 70, 1.8], [5, 68, 1.8], [9, 64, 1.7], [12, 59, 1.7], [14, 55, 1.7],
];
const PINE_NOOK_CTRL = [
  [-1, -73, 2.0], [-4.5, -75.8, 1.9], [-7.4, -77.2, 1.9],
];

export const ROUTES = {
  main: makeRoute(MAIN_CTRL, 1.9),
  hollow: makeRoute(HOLLOW_CTRL, 1.9),
  eastview: makeRoute(EASTVIEW_CTRL, 1.8),
  pineNook: makeRoute(PINE_NOOK_CTRL, 1.8),
};
export const ROUTE_LIST = Object.values(ROUTES);

export const PADS = [
  { id: 'southGate', x: 0, z: 102, rx: 8.0, rz: 6.5 },
  { id: 'hollow', x: 20.5, z: 38, rx: 7.5, rz: 7.0 },
  { id: 'gatePlaza', x: 0, z: -89, rx: 12.5, rz: 11.5 },
  { id: 'pineNookPad', x: -7.6, z: -77.4, rx: 4.2, rz: 3.8 },
];
export const PLAZAS = [];

/* ---------------- 山门、石碑、灯与人物点位 ---------------- */
export const TEMPLE_GATE = { x: 0, z: -91, yaw: 0 };
export const BROKEN_STELE = { x: 21.5, z: 39.4, yaw: -0.6, scale: 1.05, width: 1.15, height: 2.2 };
export const ZHENSHAN_STELE = { x: 8.4, z: -86.9, yaw: -0.72, scale: 2.05, width: 1.12, height: 2.4, depth: 0.34 };

/** 石阶最下级「入观者，卸尘」刻字踏石（白石山门南边第一级平台）。 */
export const ENGRAVED_STEP = { x: 0, z: -80.6, yaw: 0 };

/** 谢孤鸿伏笔：山门外石阶下老松根旁的远远人影（不交谈）。 */
export const XIE_ROOT = { x: -8.9, z: -78.3, yaw: 0.85 };
export const XIE_PINE = { x: -10.2, z: -79.2 };

/** 观门道童影站位（偏离路心，不挡直行碰撞测试；走近或入山门触发三问）。 */
export const GATE_SPIRIT = { x: -1.55, z: -86.4, yaw: 0.25 };

export const COMPANIONS = {
  wanning: { x: -1.5, z: 96.0, yaw: 2.8 },
  qingwu: { x: 2.8, z: 98.5, yaw: -2.6 },
};

export const LORE_SPOTS = {
  fork: { x: 4.6, z: 50.8 },
  stele: { x: BROKEN_STELE.x, z: BROKEN_STELE.z },
  gateStele: { x: 7.1, z: -85.6 },
  xieRoot: { x: XIE_ROOT.x + 1.2, z: XIE_ROOT.z + 1.4 },
  spirit: { x: GATE_SPIRIT.x, z: GATE_SPIRIT.z },
  wanning: { x: COMPANIONS.wanning.x, z: COMPANIONS.wanning.z },
  qingwu: { x: COMPANIONS.qingwu.x, z: COMPANIONS.qingwu.z },
};

export const POOLS = [{ x: 16.4, z: 31.6, rx: 2.0, rz: 1.6 }];

/* ---------------- 碰撞容器 ---------------- */
const obstacleBoxes = [];
const obstacleCircles = [];
const instances = [];

function addCircle(x, z, r, tag = 'prop') {
  obstacleCircles.push({ x, z, r, tag });
}

/* ---------------- 白石山门与碑刻碰撞 ---------------- */
// 白石山门四柱与侧墙碰撞在 ch6Detail.buildWhiteStoneGate 生成；此处用同尺寸参数算一份同源盒，
// Scene 内生成几何时也返回同组 boxes（下面 assert 由测试锁定路心与柱碰撞）。
export const GATE_BLOCKERS = [
  { x: -5.6, z: -91, yaw: 0, hw: 0.54, hd: 0.56, tag: 'gatePier' },
  { x: 5.6, z: -91, yaw: 0, hw: 0.54, hd: 0.56, tag: 'gatePier' },
  { x: -2.85, z: -91, yaw: 0, hw: 0.44, hd: 0.48, tag: 'gatePier' },
  { x: 2.85, z: -91, yaw: 0, hw: 0.44, hd: 0.48, tag: 'gatePier' },
  { x: -7.65, z: -91, yaw: 0, hw: 1.66, hd: 0.32, tag: 'gateWing' },
  { x: 7.65, z: -91, yaw: 0, hw: 1.66, hd: 0.32, tag: 'gateWing' },
];
obstacleBoxes.push(...GATE_BLOCKERS);
// 白石山门四柱三间有三道门洞；翼墙外侧沿 z=-91 接白墙段到路缘外，封住绕外圈的山口缺口
const northGateWalls = [
  ch6WallRun(9.25, -91, 13.8, -91, { model: 'dobeiWall', scale: 0.95, bodyHd: 0.34, tint: TINT.wall, tag: 'gateWingExt' }),
  ch6WallRun(-13.8, -91, -9.25, -91, { model: 'dobeiWall', scale: 0.95, bodyHd: 0.34, tint: TINT.wall, tag: 'gateWingExt' }),
];
for (const r of northGateWalls) {
  instances.push(...r.items);
  obstacleBoxes.push(r.box);
}
// 南口回云海夜市的两侧石栏收口（与 links 触发盒配合：门洞中穿过必触发，栏杆外伸入路缘外不可绕）
export const SOUTH_RAIL_RUNS = [
  ch6FenceRun(-7.6, 106.0, -3.3, 106.0, { model: 'stoneFence', scale: 1.0, hd: 0.18, tint: TINT.stone }),
  ch6FenceRun(3.3, 106.0, 7.6, 106.0, { model: 'stoneFence', scale: 1.0, hd: 0.18, tint: TINT.stone }),
];
for (const r of SOUTH_RAIL_RUNS) {
  instances.push(...r.items);
  obstacleBoxes.push(...r.boxes);
}

const bsBox = { x: BROKEN_STELE.x, z: BROKEN_STELE.z, yaw: BROKEN_STELE.yaw, hw: BROKEN_STELE.width * BROKEN_STELE.scale * 0.62, hd: 0.3 * BROKEN_STELE.scale * 0.85, tag: 'stele' };
const zsBox = { x: ZHENSHAN_STELE.x, z: ZHENSHAN_STELE.z, yaw: ZHENSHAN_STELE.yaw, hw: ZHENSHAN_STELE.width * ZHENSHAN_STELE.scale * 0.62, hd: ZHENSHAN_STELE.depth * ZHENSHAN_STELE.scale * 0.85, tag: 'stele' };
obstacleBoxes.push(bsBox, zsBox);

// 镇山碑旁一对大石灯（合并几何，位置与碰撞一致）
export const GATE_LAMPS = [
  { x: -4.6, z: -83.8, scale: 0.4, lit: false },
  { x: 4.6, z: -83.8, scale: 0.4, lit: true },
];
for (const l of GATE_LAMPS) addCircle(l.x, l.z, 1.15 * l.scale, 'stoneLamp');

// 镇山碑两侧石狮（白石山门内侧，不挡路心）
for (const [x, z, yaw] of [[-4.3, -86.4, 0.2], [4.5, -87.2, -0.2]]) {
  instances.push(item('guardianLion', x, z, yaw, 1.2, TINT.stone));
  addCircle(x, z, 0.45, 'lion');
}

/* ---------------- 塌方路障（主岔路走不通的那条：木障 + 塌石 + 断涧雾） ---------------- */
export const BARRIERS = [];
export const BARRIER_BOXES = [];
export const MIST_WALLS = [];
{
  const b1 = routeFrameAt(ROUTES.eastview, 0.58);
  const yaw1 = Math.atan2(-b1.nz, b1.nx);
  const wood = barrier('wood', b1.x, b1.z, yaw1, { width: b1.half * 2.6, scale: 1.02, tint: TINT.woodDark });
  BARRIERS.push(...wood.items);
  BARRIER_BOXES.push(...wood.boxes);

  // 第二道塌石堆在木障后方 t=0.69，配合崖边巨石把断口完全封住
  const b2 = routeFrameAt(ROUTES.eastview, 0.68);
  const yaw2 = Math.atan2(-b2.nz, b2.nx);
  const rub = barrier('rubble', b2.x, b2.z, yaw2, { width: b2.half * 2.2, scale: 1.25, tint: TINT.rock, seed: 9 });
  BARRIERS.push(...rub.items);
  BARRIER_BOXES.push(...rub.boxes);

  // 路尽头崖边崩落巨石与玄武岩柱（不可达断口外）
  for (let i = 0; i < 7; i++) {
    const t = 0.72 + i * 0.04;
    const f = routeFrameAt(ROUTES.eastview, Math.min(1, t));
    const off = (i % 2 ? -1 : 1) * (0.7 + (i % 3) * 0.85);
    instances.push(item(i % 2 ? 'largeBoulder' : 'rockSpire', f.x + f.nx * off, f.z + f.nz * off, i * 0.9, 1.05 + (i % 3) * 0.2, TINT.rockClean, { yOffset: -0.15 }));
  }
  instances.push(item('largeBoulder', 28.2, 47.6, 0.4, 1.6, TINT.rockClean, { yOffset: -0.25 }));
  instances.push(item('rockSpire', -18, 62, 1.2, 1.5, TINT.rockClean, { yOffset: -0.4 }));
  // 断涧对岸的残桥与远处一点山门灯（可望不可达）
  instances.push(item('ropeBridge', 31, 42, 0.55, 1.5, TINT.woodDark, { yOffset: -1.8 }));
  instances.push(item('lanternPost', 37.5, 34.5, -0.6, 1.1, TINT.plain, { yOffset: 0.2 }));
  MIST_WALLS.push({ x: b2.x + 2.0, z: b2.z - 2.2, y: null, width: 9.5, height: 5.2, open: 1.2, seed: 5, opacity: 0.42 });
}
obstacleBoxes.push(...BARRIER_BOXES);
instances.push(...BARRIERS);

/* ---------------- 路口指示牌（合批文字牌，不用散件模型） ---------------- */
export const BOARDS = [
  { x: 4.8, z: 94.5, yaw: -0.2, w: 1.45, h: 0.82, lines: ['云海长路', '天都峰'], seed: 11 },
  { x: -9.6, z: 67.4, yaw: 0.7, w: 1.35, h: 0.76, lines: ['旧香道', '断碑山坳'], seed: 12 },
  { x: 6.4, z: 72.6, yaw: -0.85, w: 1.35, h: 0.76, lines: ['山道塌了', '莫再往前'], seed: 13 },
];
for (const b of BOARDS) addCircle(b.x, b.z, 0.18, 'board');

/* ---------------- 山道灯柱（poleItem 精确把杆脚放在指定点） ---------------- */
const LAMP_SPOTS = [
  [-5.2, 99.2, -1.4], [-4.2, 84.0, -1.4], [1.8, 61.2, 1.6], [-3.4, 44.5, -1.5],
  [5.2, 24.2, 1.6], [-6.6, 4.0, -1.4], [-0.6, -24.5, 1.5], [-8.6, -52.4, -1.5], [4.6, -70.5, 1.5],
];
for (const [px, pz, yaw] of LAMP_SPOTS) {
  const it = poleItem('ironTrailLanternPost', px, pz, yaw, 0.95, TINT.iron);
  instances.push(it);
  addCircle(px, pz, 0.24, 'lampPole');
}
/** 铁灯柱挂灯位置（灯臂在 local +X 约 +0.45m）：给暖色灯晕与灯光定位。 */
export const LAMP_FLAME_SPOTS = LAMP_SPOTS.map(([px, pz, yaw], i) => {
  const lift = 2.02;
  const arm = 0.42;
  return {
    x: px + Math.cos(yaw) * arm,
    z: pz - Math.sin(yaw) * arm,
    lift,
    lit: i === 0 || i === 3 || i === 8, // 灯火很少：整条山路只亮三盏，其余只挂冷铁灯
    intensity: 2.5,
    distance: 9.5,
  };
});

/* ---------------- 广场老树与景观树（不挡路线、不压石碑灯座） ---------------- */
export const HERO_TREES = [
  { model: 'pineBlack', x: -9.6, z: -86.5, yaw: 0.5, scale: 1.05, r: 0.5 },
  { model: 'pineSculpted', x: -13.2, z: -83.5, yaw: 1.4, scale: 1.2, r: 0.38 },
  { model: 'twistedPineRock', x: XIE_PINE.x, z: XIE_PINE.z, yaw: 0.4, scale: 1.35, r: 1.15 },
  { model: 'pineBlack', x: 26.4, z: 44.8, yaw: -0.5, scale: 0.95, r: 0.45 },
  { model: 'pineSculpted', x: 27.2, z: 44.6, yaw: 1.2, scale: 1.05, r: 0.35 },
  { model: 'bamboo', x: 26.4, z: 34.2, yaw: 0.4, scale: 0.62, r: 0.7 },
  { model: 'plum', x: 14.8, z: 34.6, yaw: 0.2, scale: 1.2, r: 0.28 },
  { model: 'bamboo', x: 26.4, z: 38.2, yaw: 0.9, scale: 0.5, r: 0.6 },
];
for (const t of HERO_TREES) {
  instances.push(poleItem(t.model, t.x, t.z, t.yaw, t.scale, t.model === 'bamboo' || t.model === 'plum' ? TINT.leaf : TINT.plain, { yOffset: -0.15 }));
  addCircle(t.x, t.z, t.r, 'tree');
}
addCircle(XIE_ROOT.x, XIE_ROOT.z, 0.34, 'drinker');
for (const c of Object.values(COMPANIONS)) addCircle(c.x, c.z, 0.28, 'companion');

/* ---------------- 沿路肩外侧（护栏外平地肩带）铺满松、杉、竹、石，形成山道两侧树墙 ---------------- */
function segClearOfRoutes(x, z) {
  // 与每条路线 SDF 比较：正值表示在路廊之外
  let best = 1e9;
  for (const r of ROUTE_LIST) {
    const P = r.points;
    let dmin = 1e9;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i]; const b = P[i + 1];
      const dx = b[0] - a[0]; const dz = b[1] - a[1];
      const l2 = dx * dx + dz * dz || 1;
      const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
      const half = a[2] + (b[2] - a[2]) * u;
      const d = Math.hypot(x - (a[0] + dx * u), z - (a[1] + dz * u)) - half;
      if (d < dmin) dmin = d;
    }
    if (dmin < best) best = dmin;
  }
  return best;
}

export const SHOULDER_TREES = [];
{
  const rnd = mulberry32(6219);
  const treeModels = ['pineBlack', 'sugi', 'pineSculpted', 'bamboo', 'mapleTree', 'rowanBare', 'pineBlack', 'sugi'];
  for (let i = 0; i < 900 && SHOULDER_TREES.length < 110; i++) {
    const x = (rnd() * 2 - 1) * 36;
    const z = 108 - rnd() * 216;
    const d = segClearOfRoutes(x, z);
    if (d < 1.3 || d > 8.5) continue; // 在路廊外侧肩带/坡上，不伸进路里
    if (Math.hypot(x - BROKEN_STELE.x, z - BROKEN_STELE.z) < 8.5) continue; // 断碑观赏视野留空
    if (Math.hypot(x - ZHENSHAN_STELE.x, z - ZHENSHAN_STELE.z) < 7.5) continue; // 镇山碑前留空
    if (z < -95 && Math.abs(x) < 14) continue; // 山门外天都观前庭视线留空
    // 检查不和已有圆碰撞重叠
    if (obstacleCircles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.3)) continue;
    if (SHOULDER_TREES.some((t) => Math.hypot(t.x - x, t.z - z) < 2.4)) continue;
    const model = treeModels[Math.floor(rnd() * treeModels.length)];
    const scale = model === 'sugi' ? 0.42 + rnd() * 0.2 : model === 'bamboo' ? 0.42 + rnd() * 0.2 : 0.62 + rnd() * 0.28;
    SHOULDER_TREES.push({ model, x, z, yaw: rnd() * Math.PI * 2, scale });
  }
  for (const t of SHOULDER_TREES) {
    // 只有竹子用叶绿乘色；松/杉/枫保持原模型冷绿与枝干色，避免枫叶被染成亮绿团块
    const tint = t.model === 'bamboo' ? TINT.leaf : TINT.plain;
    instances.push(poleItem(t.model, t.x, t.z, t.yaw, t.scale, tint, { yOffset: -0.2 }));
  }
}

/* ---------------- 悬崖外沿可见护栏（石栏 / 木栏混排，碰撞同源） ---------------- */
// walkSdf 在 Scene/heightfield 里同一份（routes + pads），这里用轻量近似保证路口留空
import { routeSdf, shapeSdf } from '../kit/ch5Network';
export function walkSdf(x, z) {
  let d = 1e9;
  for (const r of ROUTE_LIST) d = Math.min(d, routeSdf(r, x, z));
  for (const p of PADS) d = Math.min(d, shapeSdf(p, x, z));
  for (const p of PLAZAS) d = Math.min(d, shapeSdf(p, x, z));
  return d;
}

const skipGuard = (x, z) => {
  // 山口、塌方岔口、山坳岔口、松林小径岔口、断碑泉眼边留开口视野
  if (Math.hypot(x, z + 91) < 8.5) return true;
  if (Math.hypot(x - 5.5, z - 69) < 6.2) return true;
  if (Math.hypot(x - 3.5, z - 50) < 5.4) return true;
  if (Math.hypot(x + 1.5, z - 32) < 5.2) return true;
  if (Math.hypot(x + 1.5, z + 73.5) < 5.0) return true;
  if (Math.hypot(x - 16.4, z - 31.6) < 3.4) return true;
  return false;
};
const cliffGuard = rimGuards({ routes: [ROUTES.main, ROUTES.hollow, ROUTES.pineNook], walkSdf, kind: 'stone', scale: 0.84, skip: skipGuard, sink: 0.14 });
instances.push(...cliffGuard.items);
obstacleBoxes.push(...cliffGuard.boxes);

/* ---------------- 泉眼石围、苔藓石与远山石柱（大风景） ---------------- */
// 小泉一圈玄武岩压边（在泉的碰撞椭圆外沿，玩家不会踩进水里）
for (let i = 0; i < 14; i++) {
  const a = (i / 14) * Math.PI * 2;
  const x = POOLS[0].x + Math.cos(a) * (POOLS[0].rx + 0.18);
  const z = POOLS[0].z + Math.sin(a) * (POOLS[0].rz + 0.18);
  if (i % 3 !== 2) instances.push(item('largeBoulder', x + Math.sin(i * 3.1) * 0.15, z, a, 0.52 + (i % 3) * 0.08, TINT.rockClean, { yOffset: -0.12 }));
}

export const DISTANT_ROCKS = [];
{
  // 云海里的喀斯特石柱峰林与五重塔剪影（纯远景，超出可走边界）
  const peaks = [
    [-185, -205, 4.4, 0.3, 1.0], [192, -215, 4.8, 1.1, 0], [-195, -35, 4.0, 0.5, 0], [205, -25, 4.2, 2.0, 0],
    [-175, 135, 3.8, 0.7, 0], [185, 150, 4.2, 1.6, 0], [-95, -275, 4.6, 0.2, 0], [105, -285, 4.4, 1.4, 1.0],
    [-245, -135, 4.2, 0.9, 0], [250, -130, 4.6, 0.4, 0],
  ];
  for (const [x, z, s, yaw] of peaks) {
    const baseY = CLOUD_Y - 14;
    DISTANT_ROCKS.push(item('karstPeak', x, z, yaw, [s, s * 1.35, s], '#9aaab6', { y: baseY }));
  }
  // 两座远峰上的五重塔剪影与山门主殿远景（烟雨雾里的古刹轮廓）
  DISTANT_ROCKS.push(item('pagodaFive', -185, -205, 0.4, 0.85, '#8fa0ad', { y: CLOUD_Y - 14 + 13.017 * 4.4 * 1.35 - 2 }));
  DISTANT_ROCKS.push(item('pagodaFive', 105, -285, -0.3, 0.8, '#8fa0ad', { y: CLOUD_Y - 14 + 13.017 * 4.4 * 1.35 - 2 }));

  // 路外侧岩壁露头与柱状节理（看得见的高岸与低崖）
  const outcrops = [
    [-17, 98, 2.4], [19, 88, 2.2], [-22, 56, 2.6], [21, 18, 2.4], [-20, -14, 2.8], [22, -38, 2.6],
    [-21, -64, 2.5], [18, -98, 2.6], [-16, -104, 2.8], [15, -106, 2.4],
  ];
  for (const [x, z, s] of outcrops) {
    DISTANT_ROCKS.push(item('largeBoulder', x, z, x * 0.3, s * 1.4, TINT.rockClean, { yOffset: -0.4 }));
    DISTANT_ROCKS.push(item('rockSpire', x * 1.1, z - 2, z * 0.2, s * 0.85, TINT.rockClean, { yOffset: -0.4 }));
  }
}
instances.push(...DISTANT_ROCKS);

/* ---------------- 路边石灯与小道具细节（实例） ---------------- */
const EXTRA_PROPS = [
  ['mossPatch', 18.6, 34.8, 0.4, 1.4], ['mossPatch', 14.2, 29.8, 1.2, 1.2], ['mossPatch', -4.5, -83.5, 0.2, 1.1],
  ['taihu', 13.0, 35.8, 0.5, 0.85], ['largeBoulder', 23.8, 32.0, 1.1, 0.75],
  ['largeBoulder', -7.4, 92.0, 0.3, 0.85], ['rockSpire', 8.2, 82.4, 0.9, 0.55],
  ['largeBoulder', -9.4, 55.0, 0.5, 0.95], ['rockSpire', 7.4, -14.5, 1.4, 0.52],
  ['offeringBox', 6.4, -88.6, -0.2, 0.9],
];
for (const [model, x, z, yaw, scale] of EXTRA_PROPS) {
  instances.push(item(model, x, z, yaw, scale, model === 'mossPatch' ? TINT.plain : TINT.stone));
}
// 祭箱（offeringBox）小碰撞
addCircle(6.4, -88.6, 0.5, 'offeringBox');

// 兼容旧引用：PROPS / SCENERY 导出（tests 会按 model 检查）
export const PROPS = instances;
export const SCENERY = DISTANT_ROCKS;
export const OBSTACLE_BOXES = obstacleBoxes;
export const OBSTACLE_CIRCLES = obstacleCircles;

/** 剧情/探索用立绘与热点位置，与 layout 同源。 */
export const COMPANION_STANDS = [
  { who: 'wanning', x: COMPANIONS.wanning.x, z: COMPANIONS.wanning.z, yaw: COMPANIONS.wanning.yaw, height: 1.68 },
  { who: 'qingwu', x: COMPANIONS.qingwu.x, z: COMPANIONS.qingwu.z, yaw: COMPANIONS.qingwu.yaw, height: 1.64 },
];

export const WARM_LIGHTS = LAMP_FLAME_SPOTS.filter((l) => l.lit).map((l) => ({
  x: l.x, z: l.z, dy: l.lift, intensity: l.intensity, distance: l.distance, color: '#ffbf7c',
}));

// 塌方口前木栏（只铺到木障 t=0.52 之前，断口处自然断开）
const eastGuard = rimGuards({ routes: [makeRoute([...ROUTES.eastview.points.slice(0, 3), [7.5, 65.5, 1.7]], 1.8)], walkSdf, kind: 'wood', scale: 0.92, skip: skipGuard, sink: 0.12 });
instances.push(...eastGuard.items);
obstacleBoxes.push(...eastGuard.boxes);

// 塌方木障旁的立牌
{
  const fbw = routeFrameAt(ROUTES.eastview, 0.51);
  BOARDS.push({ x: fbw.x + fbw.nx * (fbw.half - 0.35), z: fbw.z + fbw.nz * (fbw.half - 0.35), yaw: -0.95, w: 1.3, h: 0.72, lines: ['前路桥断', '严禁通行'], seed: 14 });
}
// 警示牌小圆碰撞
addCircle(BOARDS[BOARDS.length - 1].x, BOARDS[BOARDS.length - 1].z, 0.18, 'board');

const __split = splitBlenderBamboo(Array.from(new Set([...PROPS, ...instances])), OBSTACLE_CIRCLES, ROUTE_LIST);
export const ALL_INSTANCES = __split.instances;
export const BAMBOO_ITEMS = __split.bamboo;
