import { makeRoute, routeFrameAtZ, routeSdf, shapeSdf } from '../kit/ch5Network';
import { CH7_MODEL_SIZE } from '../kit/ch7Models';
import {
  barrier, building, fillBoundaryWalls, prop, ringBoundaryWall, shopAt, stoneArchSpec, wallRun,
} from '../kit/ch7LayoutTools';

export const MAP_SIZE = 96;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 18;
export const BASE = 12;
export const SPAWN = [0, 33.5];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.28;
export const SPAWN_DIST = 6.6;
export const WELL_TOP_Z = 43.5;
export const STAIR_BOTTOM_Z = 25;

export const ROUTES = {
  main: makeRoute([
    [0, 41.5, 3.7], [0, 34, 3.8], [0, 29.5, 3.9], [-1, 22, 5.4], [-1, 10, 5.8],
    [1, 0, 5.8], [1, -12, 5.8], [0, -24, 5.8], [0, -34, 5.4], [0, -41.5, 5.2],
  ], 2.0),
  alcoveW: makeRoute([[-1, 10, 3.8], [-9, 9, 3.5], [-15, 6, 3.6]], 1.8),
  alcoveE: makeRoute([[1, -14, 3.8], [9, -15, 3.5], [14, -16, 3.6]], 1.8),
};
export const ROUTE_LIST = Object.values(ROUTES);
export const WEST_PAD = { id: 'westAlcove', x: -14, z: 6, rx: 6.2, rz: 6.2 };
export const EAST_PAD = { id: 'eastAlcove', x: 14, z: -16, rx: 6.2, rz: 6.2 };
export const PADS = [WEST_PAD, EAST_PAD];

export function walkSdf(x, z) {
  let best = 1e9;
  for (const r of ROUTE_LIST) best = Math.min(best, routeSdf(r, x, z));
  for (const p of PADS) best = Math.min(best, shapeSdf(p, x, z));
  return best;
}

/* ---------------- 来城入口与两侧旧铺 ---------------- */
const b = [
  shopAt(ROUTES.main, 18, -1, 'machiyaTownhouse', 0.88, 8.2, 0.88),
  shopAt(ROUTES.main, 0, -1, 'rammedEarthFarmhouse', 0.88, 8.4, 0.86),
  shopAt(ROUTES.main, -12, -1, 'minkaFarmhouse', 0.88, 8.6, 0.88),
  shopAt(ROUTES.main, -25, -1, 'machiyaTownhouse', 0.92, 8.4, 0.86),
  shopAt(ROUTES.main, -36, -1, 'kuraStorehouse', 0.92, 8.0, 0.88),

  shopAt(ROUTES.main, 20, 1, 'minkaFarmhouse', 0.9, 8.4, 0.88),
  shopAt(ROUTES.main, 10, 1, 'kuraStorehouse', 0.92, 8.2, 0.87),
  shopAt(ROUTES.main, -2, 1, 'rammedEarthFarmhouse', 0.88, 8.3, 0.86),
  shopAt(ROUTES.main, -27, 1, 'machiyaTownhouse', 0.9, 8.4, 0.88),
  shopAt(ROUTES.main, -37, 1, 'rammedEarthFarmhouse', 0.86, 8.2, 0.86),

  building('smithy', -21.5, 9.5, 0.68, 0.15, 0.9), // 西侧院里的铁匠小作坊（只露门面）
  building('raisedGranary', 20.5, -17.5, 0.72, Math.PI, 0.88),
  building('ancestralShrine', -15.2, 1.2, 0.85, 0, 0.9),
  building('kuraStorehouse', 19.8, -11.8, 0.68, 0, 0.88),
];
export const BUILDINGS = b.map((x) => x.item);
export function facadePlaque(bItem, uOffset, yLift, lines, w, h) {
  const dim = CH7_MODEL_SIZE[bItem.model];
  const sz = Array.isArray(bItem.scale) ? bItem.scale[2] : bItem.scale ?? 1;
  const dHalf = (dim[2] * sz * 0.5) + 0.045;
  const c = Math.cos(bItem.yaw || 0);
  const sn = Math.sin(bItem.yaw || 0);
  return {
    lines, w, h, yaw: bItem.yaw || 0, posts: false, yLift,
    x: bItem.x + c * uOffset + sn * dHalf,
    z: bItem.z - sn * uOffset + c * dHalf,
  };
}
export const BUILD_BOXES = b.map((x) => x.box);

export const ARCHES = [
  stoneArchSpec(0, 25.6, BASE, { span: 7.4, height: 5.4, depth: 2.4, pier: 1.8, yaw: 0 }), // 来城入口大门洞
  stoneArchSpec(0, -44.2, BASE, { span: 5.8, height: 5.2, depth: 2.0, pier: 1.7, yaw: 0 }), // 北口往门底街
  stoneArchSpec(0, 45.2, BASE, { span: 6.4, height: 5.2, depth: 2.4, pier: 1.8, yaw: 0 }), // 井口上沿石拱
];
// 井口上沿的石拱位于坡道顶，y 用坡道顶高度修正
ARCHES[2].y = BASE + 5.4;
export const ARCH_BOXES = ARCHES.flatMap((a) => a.piers);

const bar = [
  // 井口单向铁栅：封住往上回井的路（玩家落在它南/下侧）
  barrier('gate', 0, 43.5, 0, { width: 6.8, scale: 1.05, y: null }),
  // 两侧塌巷与废门：全在路外封巷口，不占主路
  barrier('wood', -5.9, 32.2, Math.PI / 2, { width: 3.2, scale: 1.0 }),
  barrier('rubble', -8.3, 32.2, 0.2, { width: 4.2, scale: 1.1, seed: 3 }),
  barrier('ironDoor', 7.2, 2.8, Math.PI / 2, { width: 3.0, scale: 1.0 }),
  barrier('wood', 7.6, -8.6, Math.PI / 2, { width: 3.8, scale: 1.0 }),
  barrier('rubble', 17.8, -14.0, 0.3, { width: 4.8, scale: 1.15, seed: 7 }),
  barrier('gate', -18.5, 11.2, Math.PI / 2, { width: 3.8, scale: 0.95 }),
];
export const BARRIERS = bar.flatMap((x) => x.items);
export const BARRIER_BOXES = bar.flatMap((x) => x.boxes);

const avoid = [
  { x: 0, z: -42, r: 3.2 }, { x: 0, z: 43.5, r: 3.2 },
];
const wA = fillBoundaryWalls({ routes: ROUTE_LIST, walkSdf, buildingBoxes: BUILD_BOXES, avoid, margin: 0.55, step: 1.25, kind: 'dobei', scale: 0.95, y: null });
const wB = ringBoundaryWall(WEST_PAD.x, WEST_PAD.z, WEST_PAD.rx, WEST_PAD.rz, { walkSdf, buildingBoxes: BUILD_BOXES, avoid, y: null });
const wC = ringBoundaryWall(EAST_PAD.x, EAST_PAD.z, EAST_PAD.rx, EAST_PAD.rz, { walkSdf, buildingBoxes: BUILD_BOXES, avoid, y: null });
const wellWalls = [
  wallRun(-14, 25.6, -7.4, 25.6, { kind: 'crypt', scale: 1.2, y: null }),
  wallRun(7.4, 25.6, 14, 25.6, { kind: 'crypt', scale: 1.2, y: null }),
  wallRun(-7.6, 46.8, 7.6, 46.8, { kind: 'crypt', scale: 1.4, y: null }),
];

export const WALL_ITEMS = [
  ...wA.items, ...wB.items, ...wC.items,
  ...wellWalls.flatMap((w) => w.items),
];
export const WALL_BOXES = [...wA.boxes, ...wB.boxes, ...wC.boxes, ...wellWalls.map((w) => w.box)];

/* ---------------- 道具、衣物、苔痕、山体岩石 ---------------- */
export const CLOTHES = [
  { x: -5.0, z: 17.5, yaw: 0.1, s: 1.0 }, { x: 5.4, z: 13.5, yaw: -0.2, s: 1.0 },
  { x: -13.2, z: 9.5, yaw: 0.5, s: 0.95 }, { x: 12.8, z: -18.8, yaw: -0.3, s: 1.0 },
  { x: -5.8, z: -18.5, yaw: 0.12, s: 1.05 },
];
export const LAUNDRY = CLOTHES[0];

const props = [];
for (const c of CLOTHES.slice(1)) props.push(prop('laundryLine', c.x, c.z, c.yaw, c.s, 0.86, { lift: 1.0 }));
const pSpots = [
  ['crate', -5.6, 21.2, 0.2, 1.0], ['grainSack', -5.4, 20.2, 0.4, 1.1], ['grainSack', -4.9, 19.5, -0.2, 1.0],
  ['wineJar', 5.5, 21.8, 0, 1.15], ['barrel', 5.8, 20.8, 0, 1.0], ['laundryBasket', -11.8, 8.5, 0.3, 1.2],
  ['bucket', -3.8, 35.8, 0.2, 1.0], ['bucket', 4.4, 29.5, -0.1, 1.0], ['handCart', 5.0, -5.2, -0.4, 1.0],
  ['basketProduce', -4.8, -3.5, 0.5, 1.1], ['clayPot', -5.3, -4.4, 0, 1.0], ['dryingRack', 14.2, -13.2, 0.2, 1.05],
  ['riceDrying', 16.8, -17.5, -0.3, 1.05], ['feedSack', -16.2, 5.0, 0.4, 1.1], ['crate', -15.5, 4.2, 0, 0.95],
  ['stoneWell', -15.2, 10.2, 0, 0.95], // 侧院旧井圈
  ['stoneLantern', -7.4, 23.0, 0, 1.25], ['stoneLantern', 7.4, 23.0, 0, 1.25],
  ['lanternPost', -4.8, 6.5, 0, 1.05], ['lanternPost', 4.8, -9.5, 0, 1.05],
  ['floorLantern', -12.0, 6.4, 0, 1.0], ['stoneLantern', 3.9, -35.0, 0, 1.1],
];
for (const [model, x, z, yaw, scale] of pSpots) props.push(prop(model, x, z, yaw, scale, 0.92, { block: model === 'stoneWell' ? 0.78 : 0.28 }));

// 水井小院的井与古树
export const DEAD_TREES = [
  { x: -18.6, z: 5.2, yaw: 0.4, s: 0.95, seed: 71 },
  { x: 16.5, z: -20.5, yaw: 0.2, s: 0.9, seed: 73 },
];

// 外圈山腹岩柱、钟乳与洞口岩拱（都在路外）
const rocks = [];
const rockLine = [
  [-18, 40], [18, 41], [-25, 30], [25, 29], [-25, 17], [25, 14], [-26, -2], [26, -4],
  [-26, -20], [26, -26], [-24, -40], [24, -39], [-32, 44], [32, 44], [-35, -12], [35, -12],
];
for (const [x, z] of rockLine) {
  rocks.push(prop('rockSpire', x, z, (x * 0.13) % 3, 2.4 + (Math.abs(x) % 5) * 0.2, 0.72));
  rocks.push(prop('stalagmite', x * 0.92, z + 3.5, (z * 0.21) % 3, 1.5, 0.78));
}
for (const [x, z, s, yaw] of [[-14, 48, 1.1, 0.1], [14, 48, 1.1, -0.1], [0, 51, 1.25, 0], [-32, 36, 0.9, 1.2], [32, 36, 0.9, -1.2]]) {
  rocks.push(prop('caveArch', x, z, yaw, s, 0.74, { y: BASE - 1.5 }));
}
// 墙根盘根与苔斑
for (let i = 0; i < 20; i++) {
  const side = i % 2 ? 1 : -1;
  const z = 21 - i * 3.1;
  const f = routeFrameAtZ(ROUTES.main, z);
  const x = f.x + side * (f.half + 0.15);
  if (walkSdf(x, z) < 0.35) rocks.push(prop('rootIntrusion', x, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, 1.05 + (i % 3) * 0.15, 0.82));
}
for (let i = 0; i < 28; i++) {
  const side = i % 2 ? 1 : -1;
  const x = side * (4.6 + (i % 3) * 0.6);
  const z = 35 - i * 3.0;
  if (walkSdf(x, z) < -0.5) rocks.push(prop('mossPatch', x, z, i * 0.9, 1.5, 0.8));
}

export const ROCK_PROPS = rocks;
export const PROPS = [...props, ...rocks];

// 头顶钟乳：实例位置 y 是底端，所以按 顶高 - 钟乳模型高 算
export const HANG_STALACTITES = (() => {
  const out = [];
  for (let i = 0; i < 42; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 8 + (i % 6) * 5.2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r - 2;
    if (Math.abs(x) < 3.5 && z > -30 && z < 40) continue; // 镜头主通道上空少挂一点
    out.push({ x, z, s: 1.3 + (i % 4) * 0.32 });
  }
  return out;
})();



export const LAMPS = [
  { x: -7.4, z: 23.0, lift: 1.65, intensity: 4.2, distance: 12, color: '#f4b06c' },
  { x: 7.4, z: 23.0, lift: 1.65, intensity: 4.2, distance: 12, color: '#f4b06c' },
  { x: -4.8, z: 6.5, lift: 2.2, intensity: 3.6, distance: 10, color: '#f0a25a' },
  { x: 4.8, z: -9.5, lift: 2.2, intensity: 3.6, distance: 10, color: '#f0a25a' },
  { x: -12.0, z: 6.4, lift: 0.5, intensity: 2.8, distance: 8, color: '#ffab62' },
  { x: 3.9, z: -35.0, lift: 1.5, intensity: 3.6, distance: 11, color: '#f3ac66' },
];

export const GHOST_SPOTS = [
  { x: -5.2, z: 15.2, yaw: 1.4, pose: 0 }, { x: 5.6, z: 12.0, yaw: -1.5, pose: 4 },
  { x: -12.5, z: 6.8, yaw: 1.2, pose: 3 }, { x: 12.4, z: -13.5, yaw: -1.6, pose: 2 },
  { x: -5.2, z: -6.5, yaw: 1.6, pose: 0 }, { x: 5.0, z: -26.0, yaw: -1.5, pose: 4 },
];

export const SIGN_SPOTS = [
  { lines: ['来城'], x: 0, z: 27.04, yaw: 0, w: 2.5, h: 0.86, posts: false, yLift: 5.92, arch: true },
  { lines: ['门底街', '由此入'], x: 4.6, z: 19.5, yaw: 0, w: 1.1, h: 1.15, posts: true, yLift: 1.05 },
  facadePlaque(BUILDINGS[2], 0.6, 3.05, ['夜后闭门'], 1.5, 0.6),
  facadePlaque(BUILDINGS[0], -0.5, 3.1, ['灯油', '杂货'], 0.85, 1.1),
  { lines: ['门底街'], x: 3.7, z: -41.6, yaw: 0, w: 1.2, h: 0.55, posts: true, yLift: 1.15 },
];
export const SIGN_BOXES = SIGN_SPOTS.filter((s) => s.posts).map((s) => ({ x: s.x, z: s.z, yaw: s.yaw, hw: s.w * 0.42, hd: 0.14, tag: 'sign' }));

export const OBSTACLES = {
  boxes: [
    ...BUILD_BOXES, ...ARCH_BOXES, ...BARRIER_BOXES, ...WALL_BOXES,
    // 井口铁栅单独封路，已经含在 BARRIER_BOXES
    ...props.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block, tag: 'prop' })),
    ...SIGN_BOXES,
    ...DEAD_TREES.map((t) => ({ x: t.x, z: t.z, r: 0.3, tag: 'tree' })),
  ],
};

export const LORE_SPOTS = {
  stairFoot: { x: -2.4, z: 28.5 },
  shaftGate: { x: 0, z: 41.8 },
  alleyWood: { x: -3.35, z: 32.2 },
  well: { x: -13.6, z: 10.2 },
  cityPlaque: { x: -1.8, z: 28.6 },
};
