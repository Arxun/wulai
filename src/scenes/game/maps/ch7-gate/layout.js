import { makeRoute, routeSdf } from '../kit/ch5Network';
import {
  barrier, building, pointInOBB, prop, stoneArchSpec, wallRun,
} from '../kit/ch7LayoutTools';

export const MAP_SIZE = 156;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 18;
export const BASE = 12;
export const SPAWN = [0, 55];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.26;
export const SPAWN_DIST = 6.8;

export const DAIS = { x: 0, z: -12, rInner: 12, rOuter: 16, height: 0.9 };
export const OLD_GATE = { x: 0, z: -56, y: BASE };
export const SOUTH_GATEHOUSE = { x: 0, z: 66, span: 11, height: 8.5, depth: 9, pier: 3.4 };

// 内城大院：长方形带圆角，x∈[-44,44]、z∈[-46.4,60]，四周由高墙与连续铺面封死，中间完全开阔
export const COURT = { x: 0, z: 6.8, hx: 44, hz: 53.2, r: 6 };

function roundedRectSdf(x, z, c) {
  const qx = Math.abs(x - c.x) - (c.hx - c.r);
  const qz = Math.abs(z - c.z) - (c.hz - c.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - c.r;
}

export const ROUTES = {
  main: makeRoute([
    [0, 69, 4.4], [0, 60, 4.6], [0, 48, 7.0], [0, 32, 9.0], [0, 16, 10.0],
    [0, 0, 10.5], [0, -16, 10.5], [0, -30, 10.0], [0, -42, 8.0],
  ], 2.0),
  westWalk: makeRoute([[-4, 8, 7.0], [-20, 8, 6.5], [-34, 4, 6.0], [-38, -16, 6.0]], 2.0),
  eastWalk: makeRoute([[4, 8, 7.0], [20, 8, 6.5], [34, 4, 6.0], [38, -16, 6.0]], 2.0),
};
export const ROUTE_LIST = Object.values(ROUTES);

export function walkSdf(x, z) {
  let best = roundedRectSdf(x, z, COURT);
  for (const r of ROUTE_LIST) best = Math.min(best, routeSdf(r, x, z));
  return best;
}

export const PADS = [];

/* ---------------- 内城四周的建筑：贴边围合，不伸进中央战区 ---------------- */
const b = [];
// 西侧一排铺面/住家（面朝东 +X，yaw = π/2），中心 x=-45，前面到 x≈-42.6
const westRow = [
  [-45.0, 49, 'minkaFarmhouse', 0.92, Math.PI / 2],
  [-45.0, 35, 'rammedEarthFarmhouse', 0.9, Math.PI / 2],
  [-45.0, 21, 'machiyaTownhouse', 0.92, Math.PI / 2],
  [-45.0, -2, 'bellPavilion', 0.92, 0],       // 西鼓楼
  [-45.5, -25, 'kuraStorehouse', 0.96, Math.PI / 2],
  [-44.5, -38, 'rammedEarthFarmhouse', 0.86, Math.PI / 2],
];
for (const [x, z, m, sc, yaw] of westRow) b.push(building(m, x, z, sc, yaw, 0.84));

// 东侧一排（面朝西 -X，yaw = -π/2）
const eastRow = [
  [45.0, 49, 'kuraStorehouse', 0.94, -Math.PI / 2],
  [45.0, 35, 'machiyaTownhouse', 0.92, -Math.PI / 2],
  [45.0, 21, 'minkaFarmhouse', 0.9, -Math.PI / 2],
  [45.5, -3, 'rammedEarthFarmhouse', 0.9, -Math.PI / 2],
  [45.5, -24, 'kuraStorehouse', 0.94, -Math.PI / 2],
  [44.5, -38, 'machiyaTownhouse', 0.86, -Math.PI / 2],
];
for (const [x, z, m, sc, yaw] of eastRow) b.push(building(m, x, z, sc, yaw, 0.84));

// 南门楼两侧的前排房（面朝北 -Z 向内院，yaw = Math.PI）
for (const [x, z, m, sc] of [
  [-32, 56.5, 'machiyaTownhouse', 0.9], [-18.5, 56.5, 'rammedEarthFarmhouse', 0.88],
  [18.5, 56.5, 'minkaFarmhouse', 0.88], [32, 56.5, 'machiyaTownhouse', 0.9],
]) {
  b.push(building(m, x, z, sc, Math.PI, 0.84));
}

export const BUILDINGS = b.map((x) => x.item);
export const BUILD_BOXES = b.map((x) => x.box);

export const SKYLINE = [
  prop('wallCornerTower', -66, -64, 0.2, 1.25, 0.44),
  prop('wallCornerTower', 66, -64, -0.2, 1.25, 0.44),
  prop('wallCornerTower', -66, 76, 0.5, 1.2, 0.44),
  prop('wallCornerTower', 66, 76, -0.5, 1.2, 0.44),
  prop('queTower', -40, -72, 0, 1.35, 0.42),
  prop('queTower', 41, -72, 0, 1.35, 0.42),
  prop('templeHall', -66, 42, Math.PI / 2, 0.8, 0.4),
  prop('templeHall', 68, -20, -Math.PI / 2, 0.8, 0.4),
];

/* ---------------- 围墙与路障：沿院落外沿与房缝封口，绝不在场中拉墙 ---------------- */
export const SOUTH_ARCH_SPEC = stoneArchSpec(0, SOUTH_GATEHOUSE.z, BASE, {
  span: SOUTH_GATEHOUSE.span,
  height: SOUTH_GATEHOUSE.height,
  depth: SOUTH_GATEHOUSE.depth,
  pier: SOUTH_GATEHOUSE.pier,
  yaw: 0,
});

const perimeterRuns = [
  // 南门洞两侧翼城台墙（z=62.5，从南门台 x=±9 接到两侧院角 x=±44.5）
  wallRun(-44.8, 62.5, -8.9, 62.5, { kind: 'city', scale: 1.1, y: null }),
  wallRun(8.9, 62.5, 44.8, 62.5, { kind: 'city', scale: 1.1, y: null }),
  // 东西两侧外高墙（在房子背后 x=±48.2）
  wallRun(-48.2, -57, -48.2, 62.5, { kind: 'crypt', scale: 1.5, y: null }),
  wallRun(48.2, -57, 48.2, 62.5, { kind: 'crypt', scale: 1.5, y: null }),
  // 旧城门两侧高城墙（与旧城门门墩齐平接高墙）
  wallRun(-48.2, -55.5, -12, -55.5, { kind: 'city', scale: 1.35, y: null }),
  wallRun(12, -55.5, 48.2, -55.5, { kind: 'city', scale: 1.35, y: null }),
  // 旧城门前的连续安全石栏（x -44..44）+ 两端折回旧城门高墙，门扇不可近不可开
  wallRun(-44.5, -46.2, 44.5, -46.2, { kind: 'stoneFence', scale: 1.05, y: null }),
  wallRun(-44.5, -46.2, -44.5, -55.5, { kind: 'stoneFence', scale: 1.05, y: null }),
  wallRun(44.5, -46.2, 44.5, -55.5, { kind: 'stoneFence', scale: 1.05, y: null }),
];

// 房与房之间的缝用矮灰墙补在正面外沿（x=±42.4、z=61.5 房缝），玩家碰不到后面的空隙
const fillerWalls = [];
for (const side of [-1, 1]) {
  const xs = side * 42.6;
  for (let z = -44; z <= 56; z += 3.5) {
    const cx = xs;
    const blockedByHouse = BUILD_BOXES.some((bb) => pointInOBB(cx, z, bb, 0.5));
    if (!blockedByHouse && walkSdf(cx, z) > 0.05) {
      fillerWalls.push(wallRun(cx, z - 2.1, cx, z + 2.1, { kind: 'dobei', scale: 1.12, y: null }));
    }
  }
}
// 南侧前排房缝（z=61.2）
for (let x = -40; x <= 40; x += 3.5) {
  if (Math.abs(x) < 10.5) continue;
  const blockedByHouse = BUILD_BOXES.some((bb) => pointInOBB(x, 61.2, bb, 0.5));
  if (!blockedByHouse) fillerWalls.push(wallRun(x - 2.1, 61.2, x + 2.1, 61.2, { kind: 'dobei', scale: 1.12, y: null }));
}

// 外侧不可达环廊补墙（挡视线用，已经在 pushInside 与石栏之外）
const outerSealWalls = [
  wallRun(-44.5, -55.5, -44.5, -46.2, { kind: 'crypt', scale: 1.2, y: null }),
  wallRun(44.5, -55.5, 44.5, -46.2, { kind: 'crypt', scale: 1.2, y: null }),
];
const allWRuns = [...perimeterRuns, ...outerSealWalls];
export const WALL_ITEMS = [
  ...allWRuns.flatMap((w) => w.items),
  ...fillerWalls.flatMap((w) => w.items),
];
export const WALL_BOXES = [
  ...allWRuns.map((w) => w.box),
  ...fillerWalls.map((w) => w.box),
];
export const ARCH_BOXES = [
  ...SOUTH_ARCH_SPEC.piers,
  { x: -14.45, z: 66, yaw: 0, hw: 5.6, hd: 5.75, tag: 'gatehouse' },
  { x: 14.45, z: 66, yaw: 0, hw: 5.6, hd: 5.75, tag: 'gatehouse' },
];

const bar = [
  // 东西外巷封巷口：在院子两侧墙根的暗巷口放铁栅与塌石（贴边，不占中央战区）
  barrier('gate', -43.6, 10.6, Math.PI / 2, { width: 3.6, scale: 1.0 }),
  barrier('rubble', -46.2, 10.6, 0.2, { width: 3.8, scale: 1.05, seed: 21 }),
  barrier('wood', 43.6, 10.6, Math.PI / 2, { width: 3.6, scale: 1.0 }),
  barrier('rubble', 46.2, 10.6, -0.3, { width: 3.8, scale: 1.05, seed: 22 }),
  // 北广场左右角被封死的旧城门边门（在石栏外侧的角巷口，玩家能走近石栏看见）
  barrier('ironDoor', -38.5, -48.6, 0, { width: 3.0, scale: 1.05 }),
  barrier('gate', 38.5, -48.6, 0, { width: 3.0, scale: 1.05 }),
];
export const BARRIERS = bar.flatMap((x) => x.items);
export const BARRIER_BOXES = bar.flatMap((x) => x.boxes);

/* ---------------- 石灯、晚姝、同伴、道具与枯树（战区 r<25 内零障碍） ---------------- */
export const WANSHU_POS = { x: 4.2, z: 14.2, yaw: Math.PI };
export const WANSHU_LAMP = { x: 7.2, z: 14.2, scale: 1.12, lit: true };
export const SOUTH_LAMPS = [
  { x: -5.6, z: 56.8, scale: 0.9, lit: true },
  { x: 5.6, z: 56.8, scale: 0.9, lit: true },
];
// 6 座外圈石灯，全部离守门台中心 29m 以上（石灯熏黑不亮）
export const RING_LAMPS = [
  [-27, 5], [27, 5],
  [-28, -29], [28, -29],
  [-17, -37], [17, -37],
].map(([x, z], i) => ({ x, z, scale: 1.0, lit: false, id: i }));
export const ALL_STONE_LAMPS = [WANSHU_LAMP, ...SOUTH_LAMPS, ...RING_LAMPS];

export const WANNING_POS = { x: 1.3, z: 18.3, yaw: Math.PI };
export const QINGWU_POS = { x: -1.5, z: 19.0, yaw: Math.PI };
export const SHILIU_LAST_POS = { x: -10.5, z: -37.2, yaw: -0.6 };
export const SHILIU_WATCH_POINT3 = { id: 'watchPoint3', x: -11.6, z: -38.6, yaw: 0.4 };

const props = [];
const PERSON_CIRCLES = [
  { x: WANSHU_POS.x, z: WANSHU_POS.z, r: 0.34, tag: 'wanshu' },
  { x: WANNING_POS.x, z: WANNING_POS.z, r: 0.3, tag: 'wanning' },
  { x: QINGWU_POS.x, z: QINGWU_POS.z, r: 0.3, tag: 'qingwu' },
];
const LAMP_BOXES = ALL_STONE_LAMPS.map((l) => ({ x: l.x, z: l.z, yaw: 0, hw: 1.05 * l.scale, hd: 1.05 * l.scale, tag: 'stoneLamp' }));

// 旧调谱压着的石案：在石灯北侧靠墙根（离战区很远）
export const SCORE_ALTAR = { x: 8.9, z: 15.8 };
props.push(prop('stoneAltar', SCORE_ALTAR.x, SCORE_ALTAR.z, 0.15, 0.95, 0.92, { block: 0.62 }));

// 两侧沿边的生活痕迹与杂物（都在 |x|>33 的沿边地带）
export const DEAD_TREES = [
  { x: -37.5, z: 26.5, yaw: 0.4, s: 1.2, seed: 41 },
  { x: 37.5, z: 27.5, yaw: -0.2, s: 1.15, seed: 47 },
  { x: -35.5, z: -20.5, yaw: 1.1, s: 1.05, seed: 43 },
  { x: 36.0, z: -18.5, yaw: -0.8, s: 1.0, seed: 53 },
];

props.push(prop('cryptWellHead', -35.8, 30.5, 0.2, 1.05, 0.9, { block: 1.05 }));
props.push(prop('waterTrough', -33.2, 31.8, 0.3, 1.05, 0.88));
props.push(prop('bucket', -33.8, 29.0, 0, 1.1, 0.9));
props.push(prop('stoneAltar', -34.5, 42.5, 0.2, 1.05, 0.88, { block: 0.75 }));
props.push(prop('crate', -37.5, 44.8, 0.2, 1.05, 0.9));
props.push(prop('barrel', -36.5, 45.6, 0, 1.05, 0.9));
props.push(prop('wineJar', -38.4, 43.8, 0, 1.2, 0.88));
props.push(prop('crate', -36.2, 12.2, 0.3, 1.0, 0.9));

props.push(prop('hexPavilion', 36.8, -33.0, 0.2, 1.05, 0.86, { block: 1.35 }));
props.push(prop('dryingRack', 36.5, 40.0, 0.2, 1.05, 0.88));
props.push(prop('riceDrying', 35.0, 41.8, -0.25, 1.05, 0.88));
props.push(prop('ironChest', 38.5, 38.8, 0.4, 1.15, 0.92, { block: 0.45 }));
props.push(prop('crate', 39.6, 39.8, -0.1, 1.05, 0.88));
props.push(prop('clayPot', 37.6, 40.4, 0, 1.15, 0.9));

export const MOSSY_STEPS = { x: -38.6, z: -38.5, yaw: 0.4 };
props.push(prop('mossySteps', MOSSY_STEPS.x, MOSSY_STEPS.z, MOSSY_STEPS.yaw, 1.05, 0.88, { block: 1.0 }));
props.push(prop('ironBrazier', -8.5, 51.5, 0, 1.1, 0.9, { block: 0.35 }));
props.push(prop('ironBrazier', 8.5, 51.5, 0, 1.1, 0.9, { block: 0.35 }));
for (const [x, z] of [[-33, -38], [33, -38], [-33, 20], [33, 20]]) {
  props.push(prop('stoneLantern', x, z, 0, 1.2, 0.9, { block: 0.26 }));
}
for (let i = 0; i < 36; i++) {
  const x = ((i * 17.3) % 80 - 40);
  const z = ((i * 23.1) % 100 - 42);
  if (walkSdf(x, z) < -1.2 && Math.hypot(x - DAIS.x, z - DAIS.z) > DAIS.rOuter + 2) {
    props.push(prop('mossPatch', x, z, i, 1.5, 0.78));
  }
}

const rocks = [];
for (let i = 0; i < 26; i++) {
  const a = (i / 26) * Math.PI * 2;
  const x = Math.cos(a) * 70;
  const z = Math.sin(a) * 80 - 2;
  if (z > 74 || z < -64) continue;
  rocks.push(prop('rockSpire', x, z, a, 3.2, 0.68));
  rocks.push(prop('rockOutcrop', x * 0.92, z * 0.94, a + 1, 2.6, 0.7));
}

export const ROCK_PROPS = rocks;
export const PROPS = [...props, ...rocks, ...SKYLINE];
export const PERSON_CIRCLE_BOXES = PERSON_CIRCLES;
export const LAMP_OBBS = LAMP_BOXES;

export const OBSTACLES = {
  boxes: [
    ...BUILD_BOXES, ...WALL_BOXES, ...ARCH_BOXES, ...BARRIER_BOXES, ...LAMP_BOXES,
    ...PROPS.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block, tag: 'prop' })),
    ...PERSON_CIRCLES,
    ...DEAD_TREES.map((t) => ({ x: t.x, z: t.z, r: 0.32, tag: 'tree' })),
  ],
};

export const LAMPS = [
  { x: WANSHU_LAMP.x, z: WANSHU_LAMP.z, y: BASE + 3.15, intensity: 7.5, distance: 19, color: '#ffbe78', core: false },
  ...SOUTH_LAMPS.map((l) => ({ x: l.x, z: l.z, y: BASE + 2.75, intensity: 3.6, distance: 12, color: '#f3ac66', core: false })),
  { x: 0, z: -46.8, y: BASE + 2.2, intensity: 3.4, distance: 16, color: '#9ec1d8', core: false },
  { x: 0, z: -51.0, y: BASE + 1.2, intensity: 3.2, distance: 14, color: '#a8c8de', core: false },
];

export const LORE_SPOTS = {
  wanshu: { x: 3.1, z: 16.0 },
  wanning: { x: 0.5, z: 19.8 },
  qingwu: { x: -2.6, z: 19.8 },
  daisEye: { x: 0, z: -12 },
  daisRing: { x: -5.5, z: -5.0 },
  oldGate: { x: 0, z: -44.4 },
  scorePaper: { x: 7.6, z: 17.0 },
  westWell: { x: -33.4, z: 29.8 },
  eastPavilion: { x: 34.5, z: -32.5 },
  gateWallQing: { x: -18.5, z: -43.2 },
  shiliuPoint3: { x: SHILIU_WATCH_POINT3.x + 1.4, z: SHILIU_WATCH_POINT3.z + 1.0 },
};

export const GHOST_SPOTS = [
  { x: -14.5, z: 48.5, yaw: 0.4, pose: 0 }, { x: 15.0, z: 47.0, yaw: -0.5, pose: 4 },
  { x: -32.5, z: 14.5, yaw: 1.3, pose: 3 }, { x: 32.5, z: 15.5, yaw: -1.3, pose: 2 },
  { x: -36.5, z: 34.5, yaw: 2.2, pose: 0 }, { x: 36.2, z: 33.5, yaw: -1.8, pose: 4 },
  { x: -32.5, z: -32.5, yaw: 0.8, pose: 4 }, { x: 31.5, z: -34.5, yaw: -0.8, pose: 0 },
  { x: -22.5, z: -40.5, yaw: 0.2, pose: 0 }, { x: 23.5, z: -40.5, yaw: -0.2, pose: 4 },
];

export function gatePlaque() {
  return { lines: ['门楼'], x: 0, z: SOUTH_GATEHOUSE.z - SOUTH_GATEHOUSE.depth * 0.5 - 0.11, yaw: Math.PI, w: 2.2, h: 0.78, posts: false, groundY: BASE + SOUTH_GATEHOUSE.height + 0.12 };
}
