import { makeRoute, routeSdf, shapeSdf } from '../kit/ch5Network';
import { CH7_MODEL_SIZE } from '../kit/ch7Models';
import {
  barrier, building, foodShopSpec, prop, ringBoundaryWall, shopAt,
  fillBoundaryWalls, stoneArchSpec, wallRun,
} from '../kit/ch7LayoutTools';

export const MAP_SIZE = 160;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 20;
export const BASE = 12;
export const SPAWN = [0, 64];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.28;
export const SPAWN_DIST = 6.4;

export const ROUTES = {
  main: makeRoute([
    [0, 78, 6.2], [-1, 64, 6.5], [0, 48, 6.8], [1.5, 32, 7], [0.5, 16, 7],
    [-1, 0, 7], [-1.5, -18, 7], [0, -34, 6.8], [1, -50, 6.5], [0, -66, 6], [0, -78, 5.8],
  ], 2.0),
  eastLane: makeRoute([[0.5, 34, 4.8], [9, 34, 4.5], [20, 33, 4.4], [30, 29, 4.4], [35, 24, 4.5]], 2.0),
  westLane: makeRoute([[-0.5, 14, 4.4], [-12, 14, 3.1], [-25, 15, 3.0], [-38, 13, 3.2], [-48, 8, 3.5], [-56, 2, 4.0]], 1.8),
  shrineLane: makeRoute([[-1, -40, 4.6], [-9, -41, 4.2], [-17, -40, 4.4]], 1.8),
};
export const ROUTE_LIST = Object.values(ROUTES);

export const EAST_COURT = { id: 'eastCourt', x: 31, z: 23, rx: 11, rz: 11 };
export const WATCH_COURT = { id: 'watchCourt', x: -55, z: 2, rx: 10, rz: 10 };
export const SHRINE_COURT = { id: 'shrineCourt', x: -19, z: -40, rx: 8.5, rz: 8.5 };
export const EAT_FRONT = { id: 'eatFront', x: 9.0, z: -6, rx: 5.0, rz: 9.5 };
export const EAT_INSIDE = { id: 'eatInside', x: 18.3, z: -6, rx: 7.2, rz: 7.0 };
export const EAT_YARD = { id: 'eatYard', x: 30.0, z: -4.8, rx: 5.2, rz: 6.8 };
export const EAT_YARD_LINK = makeRoute([[22.8, -4.8, 2.2], [26.5, -4.8, 2.6], [30, -4.8, 4.0]], 1.5);
export const PADS = [EAST_COURT, WATCH_COURT, SHRINE_COURT, EAT_FRONT, EAT_INSIDE, EAT_YARD];

export function walkSdf(x, z) {
  let best = 1e9;
  for (const r of ROUTE_LIST) best = Math.min(best, routeSdf(r, x, z));
  best = Math.min(best, routeSdf(EAT_YARD_LINK, x, z));
  for (const p of PADS) best = Math.min(best, shapeSdf(p, x, z));
  return best;
}

export const FOOD = foodShopSpec(11.5, -6);

/* ---------------- 铺面与院落建筑 ---------------- */
const b = [];
b.push(shopAt(ROUTES.main, 66, -1, 'machiyaTownhouse', 0.92, 8.6, 0.86));
b.push(shopAt(ROUTES.main, 53, -1, 'smithy', 0.95, 8.4, 0.92)); // 旧铁铺
b.push(shopAt(ROUTES.main, 41, -1, 'rammedEarthFarmhouse', 0.9, 8.2, 0.86));
b.push(shopAt(ROUTES.main, 27, -1, 'machiyaTownhouse', 0.92, 8.4, 0.9));
// 门底街北侧左侧给旧更巷口留出 8~23 的口
b.push(shopAt(ROUTES.main, 2, -1, 'minkaFarmhouse', 0.88, 8.8, 0.88));
b.push(shopAt(ROUTES.main, -10, -1, 'machiyaTownhouse', 0.95, 8.4, 0.88));
b.push(shopAt(ROUTES.main, -23, -1, 'wineInn', 0.85, 11.0, 0.84));
// shrineLane 在 -40 左右往西，留口
b.push(shopAt(ROUTES.main, -51, -1, 'kuraStorehouse', 0.95, 8.2, 0.88));
b.push(shopAt(ROUTES.main, -63, -1, 'rammedEarthFarmhouse', 0.9, 8.2, 0.86));

// 东侧（无名食肆占 -17..5，留空给前场与柴院入口）
b.push(shopAt(ROUTES.main, 68, 1, 'kuraStorehouse', 0.9, 7.6, 0.88));
b.push(shopAt(ROUTES.main, 55, 1, 'machiyaTownhouse', 0.92, 8.4, 0.88));
b.push(shopAt(ROUTES.main, 43, 1, 'raisedGranary', 0.88, 8.3, 0.86));
// eastLane 在 34 左右往东，留口
b.push(shopAt(ROUTES.main, 18, 1, 'minkaFarmhouse', 0.88, 8.6, 0.88));
b.push(shopAt(ROUTES.main, 10, 1, 'marketStall', 0.95, 7.4, 0.9, 0.78));
b.push(shopAt(ROUTES.main, -27, 1, 'machiyaTownhouse', 0.92, 8.4, 0.87));
b.push(shopAt(ROUTES.main, -40, 1, 'rammedEarthFarmhouse', 0.88, 8.3, 0.88));
b.push(shopAt(ROUTES.main, -52, 1, 'wineInn', 0.78, 9.8, 0.84));
b.push(shopAt(ROUTES.main, -65, 1, 'machiyaTownhouse', 0.88, 8.2, 0.87));

// 东西侧院的围合建筑
b.push(building('machiyaTownhouse', 40.5, 23, 0.84, -Math.PI / 2, 0.86));
b.push(building('minkaFarmhouse', -62.5, 2, 0.74, Math.PI / 2, 0.88)); // 旧更铺（朝东）
b.push(building('ancestralShrine', -23.5, -40, 1.05, Math.PI / 2, 0.88)); // 巷尾小土地祠
b.push(building('kuraStorehouse', 22, 48.5, 0.9, Math.PI, 0.88)); // 背街库楼作天际层次

export const BUILDINGS = b.map((entry) => entry.item);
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
export const BUILD_BOXES = b.map((entry) => entry.box);

/* ---------------- 牌坊式过梁与路障 ---------------- */
export const ARCHES = [
  stoneArchSpec(0, 75.2, BASE, { span: 5.2, height: 5.6, depth: 2.0, pier: 1.8, yaw: 0 }), // 南口
  stoneArchSpec(0.5, -75.2, BASE, { span: 5.0, height: 5.8, depth: 2.1, pier: 1.8, yaw: 0 }), // 北口往门楼
  stoneArchSpec(-8.6, 14.0, BASE, { span: 6.4, height: 5.3, depth: 1.8, pier: 1.6, yaw: Math.PI / 2 }), // 旧更巷口（东西向穿过）
  stoneArchSpec(-8.5, -40.6, BASE, { span: 5.6, height: 5.0, depth: 1.7, pier: 1.5, yaw: Math.PI / 2 }), // 小祠巷口
];
export const ARCH_BOXES = ARCHES.flatMap((a) => a.piers);

const bar = [];
// 堵死的侧支与塌巷（主路本身全部畅通）
bar.push(barrier('wood', -6.9, 34.0, Math.PI / 2, { width: 4.0, scale: 1, seed: 2 })); // 西侧暗巷口木栅（不占主路）
bar.push(barrier('gate', 26.5, 33.5, 0, { width: 4.4, scale: 0.95 })); // 东院北侧岔口旧铁栅，不占横街
bar.push(barrier('rubble', 26.5, 36.2, 0, { width: 5.0, scale: 1.15, seed: 5 })); // 铁栅后塌方
bar.push(barrier('ironDoor', -64.5, -4.5, Math.PI / 2, { width: 3.0, scale: 1 })); // 更铺后封门
bar.push(barrier('gate', -63.5, 9.5, 0.2, { width: 4.2, scale: 1 })); // 更铺旁暗道口铁栅
bar.push(barrier('rubble', -65, 10.2, 0.4, { width: 5.2, scale: 1.1, seed: 8 }));
bar.push(barrier('wood', -27.5, -40.2, Math.PI / 2, { width: 4.8, scale: 1 })); // 小祠后封路木栅
bar.push(barrier('rubble', -29.5, -40.2, Math.PI / 2, { width: 4.8, scale: 1.2, seed: 11 }));
bar.push(barrier('wood', 30.0, -11.6, 0, { width: 5.2, scale: 1.0 })); // 柴院北墙外封巷木栅（院墙外，不进院）
bar.push(barrier('wood', -13.5, 36.5, Math.PI / 2, { width: 3.8, scale: 0.95 })); // 西房之间暗巷封栅

export const BARRIERS = bar.flatMap((x) => x.items);
export const BARRIER_BOXES = bar.flatMap((x) => x.boxes);

/* ---------------- 围墙（把房缝、院沿全部收住） ---------------- */
const avoid = [
  { x: 0, z: 73, r: 3.2 }, { x: 0.5, z: -71.5, r: 3.2 },
  { x: -8.6, z: 14, r: 2.5 }, { x: -8.5, z: -40.6, r: 2.2 },
];
const wallsA = fillBoundaryWalls({
  routes: [...ROUTE_LIST, EAT_YARD_LINK], walkSdf, buildingBoxes: BUILD_BOXES, avoid, margin: 0.55, step: 1.35, kind: 'dobei', scale: 0.96, y: null,
});
const wallsB = ringBoundaryWall(EAST_COURT.x, EAST_COURT.z, EAST_COURT.rx, EAST_COURT.rz, { walkSdf, buildingBoxes: BUILD_BOXES, avoid, y: null });
const wallsC = ringBoundaryWall(WATCH_COURT.x, WATCH_COURT.z, WATCH_COURT.rx, WATCH_COURT.rz, { walkSdf, buildingBoxes: BUILD_BOXES, avoid, y: null });
const wallsD = ringBoundaryWall(SHRINE_COURT.x, SHRINE_COURT.z, SHRINE_COURT.rx, SHRINE_COURT.rz, { walkSdf, buildingBoxes: BUILD_BOXES, avoid, y: null });
const doorBackWall = wallRun(8.7, 20.6, 8.7, 25.8, { kind: 'crypt', scale: 1.05, y: null });
const wallsE = ringBoundaryWall(EAT_YARD.x, EAT_YARD.z, EAT_YARD.rx, EAT_YARD.rz, { walkSdf, buildingBoxes: BUILD_BOXES, avoid, kind: 'crypt', scale: 0.88, y: null });

// 南北端拱门两侧横墙（中间留过梁门洞）
const endWalls = [
  wallRun(-12, 76, -3.5, 76, { kind: 'dobei', scale: 0.96, y: null, tint: 0.5 }),
  wallRun(3.5, 76, 12, 76, { kind: 'dobei', scale: 0.96, y: null, tint: 0.5 }),
  wallRun(-12, -76, -2.5, -76, { kind: 'dobei', scale: 0.96, y: null, tint: 0.5 }),
  wallRun(2.5, -76, 13, -76, { kind: 'dobei', scale: 0.96, y: null, tint: 0.5 }),
];

export const WALL_ITEMS = [
  ...wallsA.items, ...wallsB.items, ...wallsC.items, ...wallsD.items, ...wallsE.items,
  ...endWalls.flatMap((w) => w.items),
  ...doorBackWall.items,
];
export const WALL_BOXES = [
  ...wallsA.boxes, ...wallsB.boxes, ...wallsC.boxes, ...wallsD.boxes, ...wallsE.boxes,
  ...endWalls.map((w) => w.box),
  doorBackWall.box,
];

/* ---------------- 生活痕迹与街景道具 ---------------- */
const props = [];
// 无名食肆本身的桌椅、碗碟、后厨杂件
props.push(...FOOD.props);

props.push(prop('woodenFence', 26.2, -10.6, 0, 1.1, 0.9));
props.push(prop('guardianLion', -4.8, -71.8, 0.2, 1.5, 0.9, { block: 0.42 }));
props.push(prop('guardianLion', 5.4, -71.8, -0.2, 1.5, 0.9, { block: 0.42 }));
props.push(prop('stoneAltar', -19.6, -40.1, Math.PI / 2, 1.05, 0.95, { block: 0.62 }));
props.push(prop('stoneWell', 32.8, 20.6, 0.2, 1.0, 0.92, { block: 0.78 }));
props.push(prop('bellTower', -71.5, 1.5, 0.35, 1.35, 0.46));
props.push(prop('templeHall', 0, -106, 0, 1.25, 0.42));
props.push(prop('queTower', -24, -92, 0, 1.25, 0.44));
props.push(prop('queTower', 25, -92, 0, 1.25, 0.44));
// 柴院檐下干柴堆（老灶支线取柴处）与院角水缸
export const WOOD_PILE = { x: 33.0, z: -8.8 };
props.push(prop('crate', 33.6, -7.4, -0.3, 0.95, 0.88));
props.push(prop('crate', 32.4, -9.6, 0.1, 1.0, 0.88));
props.push(prop('wineJar', 33.2, 0.2, 0, 1.5, 0.9, { block: 0.35 }));
props.push(prop('waterTrough', 26.6, -9.8, 0, 1.0, 0.9));

// 门口的小凳与空碗位置（碗用自定义几何画）
export const BOWL_STOOL = { x: 4.9, z: 22.5, yaw: 0.4 };
props.push(prop('stool', BOWL_STOOL.x, BOWL_STOOL.z, 0.3, 1.05, 0.88));

// 旧衣竹竿（外部晾衣线 + 小衣夹细节由自定义几何补）
export const CLOTHES = [
  { x: -5.8, z: 20.0, yaw: 0.12, s: 1.05 },
  { x: 6.6, z: 59.5, yaw: -0.18, s: 1.0 },
  { x: -5.9, z: 61.0, yaw: 0.08, s: 0.95 },
  { x: 25.5, z: 25.5, yaw: 0.4, s: 1.05 },
  { x: 34.5, z: 18.0, yaw: -0.3, s: 1.0 },
  { x: -19.5, z: 11.5, yaw: 0.15, s: 1.05 },
  { x: 12.4, z: 2.8, yaw: 0.0, s: 0.95 },
];
for (const c of CLOTHES.slice(1)) {
  props.push(prop('laundryLine', c.x, c.z, c.yaw, c.s, 0.86, { lift: 0.95 }));
}
export const LAUNDRY = CLOTHES[0];

// 店铺外小柜、算盘账单台（算盘由自定义几何画）
export const ABACUS_COUNTER = { x: -5.9, z: 46.5, yaw: Math.PI / 2 };
props.push(prop('table', ABACUS_COUNTER.x, ABACUS_COUNTER.z, ABACUS_COUNTER.yaw, 1.05, 0.88));
props.push(prop('ironChest', -7.1, 51.2, Math.PI / 2, 1.15, 0.95, { block: 0.46 }));
props.push(prop('clayPot', -5.4, 49.2, 0.2, 1.15, 0.9, { block: 0.28 }));
props.push(prop('floorLantern', -6.4, 54.6, 0.2, 1.1, 0.95));
props.push(prop('floorLantern', 26.6, -2.0, 0, 1.1, 0.95));

// 小件成群摆在店铺门前与街角（全部留出主路心）
const PROP_SPOTS = [
  ['grainSack', -5.6, 60.2, 0.2, 1.2], ['grainSack', -6.2, 59.3, -0.3, 1.1], ['crate', -5.4, 58.2, 0.1, 1.0],
  ['wineJar', -5.4, 36.5, 0.4, 1.15], ['barrel', -5.9, 35.5, 0, 1.0], ['crate', 6.1, 60.8, 0.2, 1.0],
  ['basketProduce', 5.6, 17.4, 0.5, 1.2], ['basketProduce', 6.3, 16.5, 1.1, 1.1], ['clayPot', 6.4, 15.6, 0, 1.1],
  ['laundryBasket', 24.2, 24.5, 0.2, 1.25], ['laundryBasket', 24.8, 23.8, -0.4, 1.05], ['bucket', 26.0, 27.5, 0, 1.1],
  ['dryingRack', 33.5, 17.2, 0.3, 1.1], ['riceDrying', 36.8, 28.2, -0.2, 1.05], ['riceDrying', -22.5, 11.2, 0.15, 1.05],
  ['handCart', 5.2, -21.5, -0.35, 1.0], ['woodenBarrelUnused', 0, 0, 0, 0],
];
for (const [model, x, z, yaw, scale] of PROP_SPOTS) {
  if (model === 'woodenBarrelUnused') continue;
  props.push(prop(model, x, z, yaw, scale, 0.9, { block: scale > 1.05 ? 0.38 : 0 }));
}

// 路灯与火盆：只亮几盏，不做灯海
const LAMP_PROPS = [
  { model: 'stoneLantern', x: -4.4, z: 68, s: 1.15 }, { model: 'lanternPost', x: 4.6, z: 47, s: 1.05 },
  { model: 'lanternPost', x: -4.8, z: 31, s: 1.05 }, { model: 'floorLantern', x: 9.6, z: -0.2, s: 1.05 },
  { model: 'floorLantern', x: -4.6, z: -14.5, s: 1.05 }, { model: 'stoneLantern', x: -16.5, z: -37.2, s: 1.0 },
  { model: 'ironBrazier', x: -14.5, z: 10.4, s: 1.0 }, { model: 'ironBrazier', x: -52.5, z: -1.8, s: 1.0 },
  { model: 'floorLantern', x: -53.5, z: -3.8, s: 1.05 }, { model: 'stoneLantern', x: 26.2, z: 21.2, s: 1.0 },
];
for (const l of LAMP_PROPS) props.push(prop(l.model, l.x, l.z, 0, l.s, 0.95, { block: 0.3 }));

// 来城空城里没有鲜活绿树，只有枯死的枝干
export const DEAD_TREES = [
  { x: 34.5, z: 26.5, yaw: 0.4, s: 1.15, seed: 11 },
  { x: -58.5, z: 5.8, yaw: -0.2, s: 1.0, seed: 23 },
  { x: 28.5, z: 16.0, yaw: 0.9, s: 0.88, seed: 31 },
];

// 街道水沟石槽、井盖、苔斑
for (let z = -58; z <= 60; z += 18) {
  props.push(prop('drainGrate', 1.5, z, 0, [0.3, 0.8, 0.3], 0.95));
  props.push(prop('waterTrough', -5.3, z + 6, Math.PI / 2, 0.95, 0.88));
}
for (let i = 0; i < 26; i++) {
  const x = ((i * 13.7) % 14 - 7) + (i % 2 ? 5 : -5);
  const z = 66 - i * 5.1;
  if (walkSdf(x, z) < -1.2) props.push(prop('mossPatch', x, z, i * 0.7, 1.4, 0.75));
}

// 旧更巷与两侧院的杂物、矮篱、木栅
for (const [m, x, z, yaw, sc] of [
  ['woodenFence', -22, 19.6, 0.08, 1.0], ['woodenFence', -24.1, 19.8, 0.04, 1.0],
  ['crate', -18.4, 9.2, 0.3, 1.0], ['barrel', -19.5, 9.5, 0, 1.0], ['wineJar', -20.3, 9.2, 0, 1.1],
  ['waterTrough', -37.5, 16.8, -0.1, 1.0], ['clayPot', -36.2, 17.1, 0, 1.2],
  ['stoneFence', -43.5, 5.4, 0.62, 1.0], ['stoneFence', 18.5, 37.8, 0.2, 1.0],
  ['boulderCluster', 38.2, 29.5, 0.4, 1.1], ['largeBoulder', 36.5, 31.8, 1.1, 1.0],
  ['riceDrying', 35.8, 22.4, 1.2, 1.05], ['basketProduce', -14.6, 12.0, 0, 1.1],
]) {
  props.push(prop(m, x, z, yaw, sc, 0.88));
}
export const PROPS = props;




/* ---------------- 环境旁白与灯火点 ---------------- */
export const LAMPS = [
  { x: -4.4, z: 68, lift: 1.45, intensity: 4.2, distance: 11, color: '#ffb56e' },
  { x: 4.6, z: 47, lift: 2.2, intensity: 4.0, distance: 11, color: '#f4a45c' },
  { x: -4.8, z: 31, lift: 2.2, intensity: 3.8, distance: 10, color: '#f5ab62' },
  { x: 10.0, z: -0.2, lift: 0.55, intensity: 4.5, distance: 10, color: '#ffae60' },
  { x: -4.6, z: -14.5, lift: 0.55, intensity: 3.4, distance: 10, color: '#f0a35c' },
  { x: -16.5, z: -37.2, lift: 1.45, intensity: 4.0, distance: 12, color: '#f7b46d' },
  // 老灶余火与更铺更灯
  { x: FOOD.stoveWorld.x - 1.3, z: FOOD.stoveWorld.z, y: BASE + 1.25, intensity: 7.5, distance: 13, color: '#ff8438', coreSize: 0.08 },
  { x: FOOD.frontX + 1.1, z: FOOD.centerZ + 5.5, y: BASE + 2.65, intensity: 6.5, distance: 14, color: '#ffbe78', coreSize: 0.035 },
  { x: FOOD.frontX + 9.2, z: FOOD.centerZ + 1.9, y: BASE + 2.45, intensity: 6.2, distance: 14, color: '#ffbe78', coreSize: 0.035 },
  { x: -6.4, z: 54.6, lift: 0.55, intensity: 3.8, distance: 9, color: '#ffb56e', coreSize: 0.035 },
  { x: 26.6, z: -2.0, lift: 0.55, intensity: 3.6, distance: 10, color: '#ffb56e', coreSize: 0.035 },
  { x: -14.5, z: 10.4, lift: 1.25, intensity: 4.5, distance: 9, color: '#f09a50' },
  { x: -52.5, z: -1.8, lift: 1.2, intensity: 4.2, distance: 9, color: '#f3a65d' },
  { x: -53.5, z: -3.8, lift: 0.55, intensity: 3.0, distance: 8, color: '#f6b56e' },
  { x: 26.2, z: 21.2, lift: 1.4, intensity: 3.6, distance: 10, color: '#f2aa62' },
];

export const GHOST_SPOTS = [
  // 站门口等人
  { x: -5.4, z: 63.5, yaw: 1.4, pose: 0 }, { x: -6.2, z: 62.4, yaw: 1.8, pose: 4 },
  // 铺内/柜后算账
  { x: -7.2, z: 46.8, yaw: 1.6, pose: 1 }, { x: 6.2, z: 55.2, yaw: -1.5, pose: 1 },
  // 抱布 / 择菜 / 守铺
  { x: 5.4, z: 41.5, yaw: -1.7, pose: 2 }, { x: -5.2, z: 29.5, yaw: 1.3, pose: 2 },
  { x: -5.8, z: 19.6, yaw: 1.5, pose: 3 }, { x: 22.0, z: 25.5, yaw: 2.4, pose: 3 },
  { x: 34.0, z: 19.5, yaw: -1.8, pose: 0 }, { x: -17.5, z: 15.5, yaw: 1.5, pose: 4 },
  { x: -29.5, z: 12.0, yaw: 1.7, pose: 0 }, { x: -52.0, z: 0.4, yaw: 1.6, pose: 1 },
  { x: -5.3, z: -12.5, yaw: 1.4, pose: 4 }, { x: 5.5, z: -31.5, yaw: -1.5, pose: 0 },
  { x: -5.6, z: -53.5, yaw: 1.6, pose: 2 }, { x: 4.8, z: -60.5, yaw: -1.6, pose: 4 },
  { x: -17.8, z: -38.0, yaw: -1.6, pose: 0 }, { x: 13.4, z: -4.0, yaw: -1.5, pose: 0 },
  { x: -9.8, z: 60.0, yaw: 1.1, pose: 3 }, { x: 8.5, z: 62.0, yaw: -1.2, pose: 4 },
];

// 石六支线与更铺热点坐标
export const SHILIU_SPOTS = {
  shiliu: { x: -53.8, z: 0.6 },
  watchLamp: { x: -58.2, z: 4.2 },
  watchChest: { x: -59.2, z: -0.6 },
  watchPoint1: { x: -49.2, z: 1.4 },
  watchPoint2: { x: -4.2, z: 19.4 },
};
export const WATCH_POINT_PROPS = [
  { id: 'watchPoint1', x: -50.2, z: 1.0, yaw: 0.3 },
  { id: 'watchPoint2', x: -5.3, z: 19.8, yaw: 0 },
  { id: 'watchLaneLamp', x: -7.4, z: 17.6, yaw: 0 },
];
export const WOOD_PILE_SPOT = WOOD_PILE;
export const MAIL_CHEST_POS = { x: -7.1, z: 51.2, topY: 0.68 };
export const BOWL_STOOL_POS = BOWL_STOOL;
export const HALF_DOOR_POS = { x: 7.85, z: 23.2, yaw: -Math.PI / 2 };
export const STONE_SHOP_NPC = { x: -55.2, z: 1.6, yaw: Math.PI / 2 };
export const LAOZAO_NPC = { x: FOOD.stoveWorld.x - 2.4, z: FOOD.stoveWorld.z - 1.45, yaw: 0 };

const westIron = BUILDINGS[1];   // 旧铁铺 smithy
export const SIGN_SPOTS = [
  { lines: ['门底街'], x: -4.7, z: 59.5, yaw: 0.12, w: 1.45, h: 0.58, posts: true, yLift: 1.95 },
  facadePlaque(westIron, 0.6, 3.25, ['铁铺'], 1.35, 0.62),
  facadePlaque(BUILDINGS[12], 0.4, 3.1, ['旧衣', '缝补'], 0.92, 1.18),
  facadePlaque(BUILDINGS[4], -0.8, 3.05, ['药'], 0.85, 0.85),
  facadePlaque(BUILDINGS[11], 0.3, 3.0, ['米行'], 1.1, 0.58),
  { lines: ['夜后闭门', '旧城门侧，勿近', '更响三遍，各归各屋'], x: -4.4, z: 34.2, yaw: Math.PI / 2, w: 1.8, h: 1.5, posts: true, yLift: 1.45 },
  { lines: ['更巷'], x: -7.0, z: 18.6, yaw: Math.PI / 2, w: 0.95, h: 0.52, posts: true, yLift: 2.0 },
  { lines: ['柴院'], x: FOOD.frontX + 13.26, z: FOOD.centerZ + 4.3, yaw: -Math.PI / 2, w: 0.95, h: 0.52, posts: false, yLift: 2.35 },
];

export const SIGN_BOXES = SIGN_SPOTS
  .filter((s) => s.posts)
  .map((s) => ({ x: s.x, z: s.z, yaw: s.yaw, hw: s.w * 0.42, hd: 0.14, tag: 'sign' }));

export const OBSTACLES = {
  boxes: [
    ...BUILD_BOXES,
    ...ARCH_BOXES,
    ...BARRIER_BOXES,
    ...WALL_BOXES,
    ...FOOD.boxes,
    ...PROPS.filter((p) => p.block).map((p) => ({ x: p.x, z: p.z, r: p.block, tag: 'prop' })),
    ...SIGN_BOXES,
    { x: LAOZAO_NPC.x, z: LAOZAO_NPC.z, r: 0.24, tag: 'laozao' },
    ...DEAD_TREES.map((t) => ({ x: t.x, z: t.z, r: 0.32, tag: 'tree' })),
  ],
};

// 给环境旁白用的位置（与上面的模型位置对应）
export const LORE_SPOTS = {
  laundry: { x: LAUNDRY.x, z: LAUNDRY.z },
  abacus: { x: ABACUS_COUNTER.x, z: ABACUS_COUNTER.z },
  bowl: { x: BOWL_STOOL.x, z: BOWL_STOOL.z },
  streetLamp: { x: 4.6, z: 47 },
  notice: { x: -2.75, z: 34.2 },
  foodDoor: { x: FOOD.frontX - 1.6, z: FOOD.centerZ },
  stove: { x: FOOD.stoveFront.x, z: FOOD.stoveFront.z },
  emptyTable: { x: FOOD.emptyTableWorld.x - 1.2, z: FOOD.emptyTableWorld.z + 0.6 },
  woodPile: { x: WOOD_PILE.x - 1.4, z: WOOD_PILE.z + 0.6 },
  restTable: { x: FOOD.frontX + 4.2, z: FOOD.centerZ + 1.2 },
  mailChest: { x: -5.5, z: 51.2 },
  coinJar: { x: -4.4, z: 49.2 },
  watchLane: { x: -7.6, z: 14.2 },
  watchShop: { x: -56.5, z: 2.0 },
};

export const ALL_LANDMARKS = [...BUILDINGS, ...PROPS, ...WALL_ITEMS, ...BARRIERS];
/** 石六在旧更巷里来回巡更的位置（Scene 每帧写入 SHILIU_POS，剧情热点跟着读）。 */
export const SHILIU_POS = { x: SHILIU_SPOTS.shiliu.x, z: SHILIU_SPOTS.shiliu.z, yaw: 0 };
export function shiliuPatrolAt(timeSec) {
  // 在更铺前（x=-53）到巷中（x=-23）之间慢慢走，到头停 2.6 秒折回
  const x0 = -52.0;
  const x1 = -23.5;
  const span = x1 - x0;
  const speed = 0.95;
  const walkDur = span / speed;
  const pause = 2.6;
  const period = (walkDur + pause) * 2;
  const t = ((timeSec % period) + period) % period;
  let x = x0;
  let dir = 1;
  if (t < walkDur) {
    x = x0 + t * speed;
    dir = 1;
  } else if (t < walkDur + pause) {
    x = x1;
    dir = 1;
  } else if (t < walkDur * 2 + pause) {
    x = x1 - (t - walkDur - pause) * speed;
    dir = -1;
  } else {
    x = x0;
    dir = -1;
  }
  // 沿着 westLane 折线贴合 z
  const r = ROUTES.westLane;
  let bestZ = 10;
  let bestD = 1e9;
  for (let i = 0; i < r.points.length - 1; i++) {
    const a = r.points[i];
    const b = r.points[i + 1];
    const dx = b[0] - a[0];
    if (Math.abs(dx) < 1e-4) continue;
    const u = (x - a[0]) / dx;
    if (u >= -0.05 && u <= 1.05) {
      bestZ = a[1] + (b[1] - a[1]) * u;
      bestD = 0;
      break;
    }
    const d = Math.abs(x - a[0]);
    if (d < bestD) { bestD = d; bestZ = a[1]; }
  }
  // 朝 +X 走 yaw = π/2，朝 -X 走 yaw = -π/2（立绘面朝本地 +Z）
  return { x, z: bestZ - 0.55, yaw: dir > 0 ? Math.PI / 2 : -Math.PI / 2 };
}
