/**
 * 第八程 · 血海边缘（ch8-bloodsea）纯数据布局。
 * 不 import three、不 import 场景；坐标、SDF 可行走域、固定点位与碰撞同源。
 *
 * 方向约定：北 = -Z。南侧高处是门隙坠落裂口台，往北下旧石阶到血海边缘浅滩石脊。
 * 分区按剧本附录：单图 `ch8-bloodsea`，`HALF = 52`（MAP_SIZE 104m，规范 90–120m）。
 */

export const MAP_ID = 'ch8-bloodsea';
export const HALF = 72;
export const MAP_SIZE = 144;
export const BORDER_OUT = 24;
export const EDGE = HALF + BORDER_OUT;

/** 暗红潮水基准面高度（吞光不透明，石台高出于此；晚宁站浅滩微凹处水深约 6cm）。 */
export const WATER_BASE_Y = 0.03;

/** 出生点：坠落裂口台北侧，脸朝北 (-Z) 看向旧石阶与血海。 */
export const SPAWN = [0, 38];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.3;
export const SPAWN_DIST = 7.5;

/** 门隙坠落裂口（台内破裂深缝，碰撞圆挡在裂缝沿外，缝里透暗红潮光）。 */
export const RIFT_HOLE = { x: -8.5, z: 39.5, r: 1.8 };

/** 晚宁（本能剑）初始站位：主石脊前方略低浅滩，水刚好没过脚踝下。 */
export const WANNING_START = { x: 0, z: -8.35 };
/** 青芜按石站位：后方入口高台西北角，背靠湿裂岩块，一手按石，不进浅水与战区。 */
export const QINGWU_POS = { x: -4.35, z: 11.55 };
export const QINGWU_ROCK = { x: -3.8, z: 11.15, r: 0.58, height: 1.35 };

/** 主战区参考框（用于测试与距离描述：14m × 11m，大于附录 12×8m 底线）。 */
export const ARENA_CORE = { cx: 0, cz: -1.5, hx: 7.0, hz: 5.5 };
/** 晚宁活动限制：不追进深水、不远离石脊战区。 */
export const WADE_BOUNDS = { cx: 0, cz: -3.5, rx: 12.5, rz: 9.5 };

/** 可选旧物点（两块半露石台，台间潮沟 3m，石梁连通，距主战区外缘约 4.1m）。 */
export const BLOOD_SWORD_SPOT = { x: 11.1, z: -2.3 };
export const BLOOD_VEST_SPOT = { x: -11.1, z: -1.3 };
export const SWORD_LEDGE = { x: 13.0, z: -2.0, hx: 3.0, hz: 3.6 };
export const VEST_LEDGE = { x: -13.0, z: -1.2, hx: 3.0, hz: 3.5 };

/** 旧门阶退路（东北角外环两条曲道汇入台阶脚平台 → 沿东北湿岩壁蜿蜒爬升 → 顶层冷光残门台）。 */
export const RETREAT_STAIR = [
  [41.0, -31.8, 0.55],
  [43.8, -35.0, 1.8],
  [43.2, -38.4, 3.25],
  [45.0, -40.8, 4.8],
];
export const RETREAT_START = { x: 41.0, z: -30.6 };
export const RETREAT_END = { x: 45.0, z: -40.8 };

/** 可行走地块与坡道形状。`d` 为负在可走湿石内；高度在接缝处平滑过渡。 */
export const SHAPES = [
  // 南侧高处坠落裂口台
  { kind: 'box', cx: 0, cz: 32, hx: 8.2, hz: 6.2, r: 2.5, y: 4.6 },
  // 主下行石阶（东折线主阶）
  { kind: 'cap', ax: 0, az: 27.2, bx: 1.2, bz: 21.0, half: 1.8, ya: 4.6, yb: 2.75 },
  { kind: 'circle', cx: 1.2, cz: 21.0, r: 2.7, y: 2.75 },
  { kind: 'cap', ax: 1.2, az: 21.0, bx: -0.4, bz: 16.4, half: 1.8, ya: 2.75, yb: 1.2 },
  { kind: 'cap', ax: -0.4, az: 16.4, bx: 0, bz: 13.0, half: 1.85, ya: 1.2, yb: 0.52 },
  // 西侧残门阶支路（与主阶首尾相连成可绕环路）
  { kind: 'cap', ax: -6.2, az: 29.6, bx: -9.0, bz: 23.4, half: 1.45, ya: 4.6, yb: 3.05 },
  { kind: 'circle', cx: -9.0, cz: 23.4, r: 2.2, y: 3.05 },
  { kind: 'cap', ax: -9.0, az: 23.4, bx: -7.2, bz: 17.4, half: 1.45, ya: 3.05, yb: 1.45 },
  { kind: 'cap', ax: -7.2, az: 17.4, bx: -4.2, bz: 13.0, half: 1.5, ya: 1.45, yb: 0.52 },
  // 血海入口观察台（B 区）
  { kind: 'box', cx: 0, cz: 12.6, hx: 6.2, hz: 4.4, r: 2.0, y: 0.52 },
  // 入口到主石脊的主脊道
  { kind: 'cap', ax: 0, az: 9.0, bx: 0, bz: 3.6, half: 2.6, ya: 0.52, yb: 0.52 },
  // 主石脊台核心战区（14×11m）
  { kind: 'box', cx: ARENA_CORE.cx, cz: ARENA_CORE.cz, hx: ARENA_CORE.hx, hz: ARENA_CORE.hz, r: 1.6, y: 0.52 },
  // 前方浅滩（晚宁站立处，地面微低、踝下浅湿）
  { kind: 'box', cx: 0, cz: -8.6, hx: 6.2, hz: 2.9, r: 1.5, y: 0.04 },
  // 东旧剑半露石台与连接石梁
  { kind: 'box', cx: SWORD_LEDGE.x, cz: SWORD_LEDGE.z, hx: SWORD_LEDGE.hx, hz: SWORD_LEDGE.hz, r: 1.2, y: 0.58 },
  { kind: 'cap', ax: 6.2, az: -2.2, bx: 10.8, bz: -2.2, half: 1.25, ya: 0.55, yb: 0.55 },
  // 西护心半露石台与连接石梁
  { kind: 'box', cx: VEST_LEDGE.x, cz: VEST_LEDGE.z, hx: VEST_LEDGE.hx, hz: VEST_LEDGE.hz, r: 1.2, y: 0.58 },
  { kind: 'cap', ax: -6.2, az: -1.4, bx: -10.8, bz: -1.4, half: 1.25, ya: 0.55, yb: 0.55 },
  // 东北外翼半露台与环路线（主战区 ↔ 旧剑台 ↔ 东北外台 ↔ 主战区 / 浅滩东翼）
  { kind: 'box', cx: 11.2, cz: -11.2, hx: 2.9, hz: 2.8, r: 1.2, y: 0.48 },
  { kind: 'cap', ax: 5.8, az: -5.6, bx: 9.8, bz: -10.0, half: 1.1, ya: 0.5, yb: 0.5 },
  { kind: 'cap', ax: 12.2, az: -8.8, bx: 12.8, bz: -5.0, half: 1.0, ya: 0.52, yb: 0.52 },
  { kind: 'cap', ax: 9.0, az: -11.5, bx: 5.6, bz: -9.8, half: 1.05, ya: 0.46, yb: 0.46 },
  // 西北外翼半露台与环路线（对称支环）
  { kind: 'box', cx: -11.2, cz: -10.6, hx: 2.9, hz: 2.8, r: 1.2, y: 0.48 },
  { kind: 'cap', ax: -5.8, az: -5.4, bx: -9.8, bz: -9.4, half: 1.1, ya: 0.5, yb: 0.5 },
  { kind: 'cap', ax: -12.2, az: -8.2, bx: -12.8, bz: -4.2, half: 1.0, ya: 0.52, yb: 0.52 },
  { kind: 'cap', ax: -9.0, az: -10.9, bx: -5.6, bz: -9.4, half: 1.05, ya: 0.46, yb: 0.46 },
  // 旧门阶退路（东北角台阶脚平台 + 蜿蜒上阶 + 顶层冷光残门台，终点与台面同高 4.8m 无接缝）
  { kind: 'box', cx: 41.0, cz: -31.0, hx: 3.0, hz: 2.6, r: 1.2, y: 0.55 },
  ...RETREAT_STAIR.slice(0, -1).map((p, i) => ({
    kind: 'cap',
    ax: p[0],
    az: p[1],
    bx: RETREAT_STAIR[i + 1][0],
    bz: RETREAT_STAIR[i + 1][1],
    half: 1.55,
    ya: p[2],
    yb: RETREAT_STAIR[i + 1][2],
  })),
  { kind: 'box', cx: RETREAT_END.x, cz: RETREAT_END.z, hx: 5.2, hz: 4.2, r: 1.4, y: 4.8 },
];

function sdBox(x, z, cx, cz, hx, hz, r) {
  const qx = Math.abs(x - cx) - (hx - r);
  const qz = Math.abs(z - cz) - (hz - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

/** 点到线段的投影比例 t 与最近点距离。 */
export function segmentProject(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
  const px = ax + dx * t;
  const pz = az + dz * t;
  return { t, px, pz, dist: Math.hypot(x - px, z - pz) };
}


function boxShape(cx, cz, hx, hz, y, r) {
  return { kind: 'box', cx, cz, hx, hz, r, y };
}
function capShape(ax, az, bx, bz, half, ya, yb = ya) {
  return { kind: 'cap', ax, az, bx, bz, half, ya, yb };
}

export function shapeSdf(s, x, z) {
  if (s.kind === 'box') return sdBox(x, z, s.cx, s.cz, s.hx, s.hz, s.r);
  if (s.kind === 'circle') return Math.hypot(x - s.cx, z - s.cz) - s.r;
  return segmentProject(x, z, s.ax, s.az, s.bx, s.bz).dist - s.half;
}

function shapeHeight(s, x, z) {
  if (s.kind === 'cap') return s.ya + (s.yb - s.ya) * segmentProject(x, z, s.ax, s.az, s.bx, s.bz).t;
  return s.y;
}

/** 可行走 SDF：负值在湿石/浅滩上，正值进入暗红潮水非行走区。 */
export function walkSdf(x, z) {
  let best = 1e9;
  for (let i = 0; i < SHAPES.length; i++) {
    const d = shapeSdf(SHAPES[i], x, z);
    if (d < best) best = d;
  }
  return best;
}

/** 各分区高度加权平滑值（用于 heightfield 内部，再叠外缘入水坡）。 */
export function rawWalkHeight(x, z) {
  let dMin = 1e9;
  for (let i = 0; i < SHAPES.length; i++) {
    const d = shapeSdf(SHAPES[i], x, z);
    if (d < dMin) dMin = d;
  }
  let wSum = 0;
  let hSum = 0;
  for (let i = 0; i < SHAPES.length; i++) {
    const s = SHAPES[i];
    const d = shapeSdf(s, x, z);
    if (d > dMin + 2.0) continue;
    const w = Math.exp(-Math.max(0, d - dMin) * 1.6);
    wSum += w;
    hSum += shapeHeight(s, x, z) * w;
  }
  return wSum > 0 ? hSum / wSum : 0.5;
}

/** 静态碰撞体（盒为 OBB，圆为 r）：只放有对应可见模型/裂口的位置，不碰任何主路与环路。 */
export const OBSTACLES = {
  boxes: [
    // 门隙裂口深缝（视觉为塌陷裂口，碰撞挡在裂缝边）
    { x: RIFT_HOLE.x, z: RIFT_HOLE.z, r: RIFT_HOLE.r },
    // 青芜身旁她按着的那块湿裂立石
    { x: QINGWU_ROCK.x, z: QINGWU_ROCK.z, r: QINGWU_ROCK.r },
    // 青芜本人（小半径，防撞穿立绘、不妨碍走位）
    { x: QINGWU_POS.x, z: QINGWU_POS.z, r: 0.34 },
    // 坠落台后缘残门框两截断柱（视觉几何在 BloodseaScenery 的 rimRuins）
    { x: -4.6, z: 34.2, hw: 0.55, hd: 0.55, yaw: 0 },
    { x: 4.6, z: 34.2, hw: 0.55, hd: 0.55, yaw: 0 },
  ],
};

/** 剧情点位名（供热点与测试对齐；坐标全从这里或 links.js 取）。 */
export const POINTS = {
  fallRim: { x: 0, z: 32.4, label: '门隙裂口' },
  stairMid: { x: 1.2, z: 21.0, label: '旧门阶折台' },
  shoreView: { x: 0, z: 13.6, label: '血海边缘' },
  swordLedge: { x: BLOOD_SWORD_SPOT.x, z: BLOOD_SWORD_SPOT.z, label: '暗红旧剑' },
  vestLedge: { x: BLOOD_VEST_SPOT.x, z: BLOOD_VEST_SPOT.z, label: '湿石下的旧护心' },
  qingwu: { x: QINGWU_POS.x, z: QINGWU_POS.z, label: '青芜' },
  retreat: { x: RETREAT_START.x, z: RETREAT_START.z, label: '旧门阶退路' },
  retreatTop: { x: RETREAT_END.x, z: RETREAT_END.z, label: '门隙冷光台' },
};


// ---- 用户 2026-12-24 扩展：地图放大至 HALF=72，增加外圈大残台、南北外环与偏僻支线秘境栈道 ----
SHAPES.push(
  boxShape(0, 38, 11, 5.5, 0.62, 2.2),
  // 南蜿蜒石道连接原入口观察台与南外广场
  capShape(0, 14, 4, 24, 2.6, 0.52, 0.56),
  capShape(4, 24, -2, 31, 2.5, 0.56, 0.6),
  capShape(-2, 31, 0, 36, 2.6, 0.6, 0.62),
  // 南外左右绕环
  capShape(-5, 14, -13, 22, 1.9, 0.52, 0.58),
  capShape(-13, 22, -12, 32, 1.9, 0.58, 0.6),
  capShape(-12, 32, -6, 37, 1.9, 0.6, 0.62),
  capShape(5, 14, 13, 23, 1.9, 0.52, 0.58),
  capShape(13, 23, 12, 32, 1.9, 0.58, 0.6),
  capShape(12, 32, 6, 37, 1.9, 0.6, 0.62),
  // 东外大残台与双曲道环路
  boxShape(29, 2, 7, 6, 0.58, 2.0),
  capShape(13.5, -1, 18, 5, 1.8, 0.58, 0.6),
  capShape(18, 5, 24, 7, 1.8, 0.6, 0.6),
  capShape(24, 7, 27, 4, 1.8, 0.6, 0.58),
  capShape(14, -4, 21, -7, 2.25, 0.55, 0.55),
  capShape(21, -7, 26, -3, 2.25, 0.55, 0.58),
  // 西外大残台与双曲道环路
  boxShape(-29, 2, 7, 6, 0.58, 2.0),
  capShape(-13.5, -0.5, -18, 6, 1.8, 0.58, 0.6),
  capShape(-18, 6, -24, 7, 1.8, 0.6, 0.6),
  capShape(-24, 7, -27, 4, 1.8, 0.6, 0.58),
  capShape(-14, -4, -21, -7, 2.25, 0.55, 0.55),
  capShape(-21, -7, -26, -3, 2.25, 0.55, 0.58),
  // 西北偏僻曲折石栈道（通往支线迷宫「沉碑石巷」，远离主路）
  capShape(-30, -3, -34, -14, 1.7, 0.58, 0.62),
  capShape(-34, -14, -26, -24, 1.7, 0.62, 0.66),
  capShape(-26, -24, -37, -32, 1.7, 0.66, 0.68),
  capShape(-37, -32, -44, -38, 1.7, 0.68, 0.7),
  boxShape(-46, -40, 6, 5.5, 0.72, 1.8),
  // 东北外残台与两条连路
  boxShape(32, -26, 5.5, 4.8, 0.48, 1.5),
  capShape(31, -3, 34, -13, 1.7, 0.58, 0.55),
  capShape(34, -13, 33, -21, 1.7, 0.55, 0.48),
  capShape(13.5, -11.5, 22, -18, 1.6, 0.48, 0.48),
  capShape(22, -18, 28, -24, 1.6, 0.48, 0.48),
  // 北侧两块新浅滩残台与连环桥
  boxShape(-7, -28, 5.2, 3.8, 0.38, 1.3),
  boxShape(9, -29, 5.2, 3.8, 0.38, 1.3),
  capShape(-5.5, -10.5, -7, -18, 1.6, 0.08, 0.25),
  capShape(-7, -18, -7, -24.5, 1.6, 0.25, 0.38),
  capShape(-2, -27, 3, -27.6, 1.4, 0.38, 0.38),
  capShape(3, -27.6, 6, -27.6, 1.4, 0.38, 0.38),
  capShape(8, -25.5, 12, -20, 1.5, 0.38, 0.35),
  capShape(12, -20, 11, -13, 1.5, 0.35, 0.15),
  capShape(11, -13, 9.5, -10, 1.5, 0.15, 0.2),
  // 东北角旧门阶退路两条弯曲引路（分别接现有东北外环东路与东北外残台北路，汇入台阶脚成环路，不在南广场 A 旁设 C）
  capShape(34, -13, 39, -18, 1.7, 0.55, 0.58),
  capShape(39, -18, 45, -24, 1.7, 0.58, 0.6),
  capShape(45, -24, 41.0, -30.5, 1.7, 0.6, 0.55),
  capShape(35, -25.5, 38.5, -27.5, 1.6, 0.48, 0.52),
  capShape(38.5, -27.5, 41.0, -30.5, 1.6, 0.52, 0.55),
);

/**
 * 主要通行骨架折线（测试逐段断言无碰撞、不踩深水；画面石阶/石梁也沿这些折线铺）。
 */
export const WALK_ROUTES = {
  mainStair: [[0, 38], [0, 34], [-2, 31], [4, 24], [0, 14], [0, 8.0], [0, 3.0], [0, -1.5]],
  southLoop: [[0, 14], [-5, 14], [-13, 22], [-12, 32], [-6, 37], [0, 38], [6, 37], [12, 32], [13, 23], [5, 14], [0, 14]],
  eastSwordSpur: [[0, -1.5], [5.8, -2.2], [9.5, -2.2], [BLOOD_SWORD_SPOT.x - 0.85, BLOOD_SWORD_SPOT.z + 0.4]],
  westVestSpur: [[0, -1.5], [-5.8, -1.4], [-9.5, -1.4], [BLOOD_VEST_SPOT.x + 0.85, BLOOD_VEST_SPOT.z + 0.4]],
  eastRing: [[5.2, -4.6], [7.8, -7.8], [10.8, -11.2], [12.4, -7.0], [12.6, -3.5], [9.5, -2.2], [5.8, -2.2]],
  westRing: [[-5.2, -4.4], [-7.8, -7.2], [-10.8, -10.6], [-12.4, -6.8], [-12.6, -2.8], [-9.5, -1.4], [-5.8, -1.4]],
  frontShore: [[-5.6, -8.8], [-2.5, -9.6], [0, -10.0], [2.5, -9.6], [5.6, -9.4]],
  eastOuterLoop: [[8, -1.5], [13.5, -1], [18, 5], [24, 7], [27, 4], [29, 2], [26, -3], [21, -7], [14, -2.5], [13.5, -1]],
  westOuterLoop: [[-8, -1.5], [-13.5, -0.5], [-18, 6], [-24, 7], [-27, 4], [-29, 2], [-26, -3], [-21, -7], [-14, -2.5], [-13.5, -0.5]],
  mazeApproach: [[-29, 2], [-30, -3], [-34, -14], [-26, -24], [-37, -32], [-44, -38], [-46, -39]],
  northEastOuter: [[29, -2], [31, -3], [34, -13], [33, -21], [32, -26], [28, -24], [22, -18], [13.5, -11.5]],
  northOuterLoop: [[-5.5, -10.5], [-7, -18], [-7, -26], [-4, -27], [3, -27.6], [8, -27], [8, -25.5], [12, -20], [11, -13], [9.5, -10]],
  stepsApproachEast: [[29, -2], [31, -3], [34, -13], [39, -18], [45, -24], [41.0, -30.5]],
  stepsApproachNorth: [[13.5, -11.5], [22, -18], [28, -24], [32, -26], [35, -25.5], [38.5, -27.5], [41.0, -30.5]],
  retreatClimb: [[41.0, -30.5], [41.0, -31.8], [43.8, -35.0], [43.2, -38.4], [45.0, -40.8], [46.2, -41.4]],
};

/** 三个路口门牌位置（写入 maps/links.js，门牌与热点共用）。 */
export const GATE_TO_FALL = { x: -6.5, z: 42.2 }; // 南外广场西南侧回 ch8-fall 的石碑（不影响中央主线 (0,38)）
export const GATE_TO_MAZE = { x: -48.5, z: -41.5 }; // 西北孤台深处的沉碑石门（支线入口）
export const GATE_TO_STEPS = { x: 47.6, z: -42.2 }; // 东北角顶层冷光残门台上的旧门阶退路石门
export const MAIN_LEAVE_LAND = {
  fromFall: { x: 0, z: 37.0, yaw: 0 }, // camYaw=0 面北(-Z)看向主战区
  fromMaze: { x: -44.5, z: -37.5, yaw: -Math.PI * 0.7 }, // 面朝东南沿支线栈道回主路（与 links.js 一致）
  fromSteps: { x: 43.4, z: -39.2, yaw: Math.PI * 0.85 }, // 距 C 石门 5.16m 防弹回，面朝西南顺石阶看主岛（与 links.js 一致）
};
