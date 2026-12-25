import { box, cap, circle, polylineLengths, capsFromPolyline } from '../ch8Common';
import { makeShapeField } from '../ch8Common';

export const MAP_ID = 'ch8-steps';
export const HALF = 98;
export const MAP_SIZE = 196;
export const BORDER_OUT = 20;
export const EDGE = HALF + BORDER_OUT;
export const WATER_Y = 0.03;

/** 起点残门广场（南低处，回 ch8-bloodsea 路口与车契剧情点都在此）与山顶终点古井石门。 */
export const START_PLAZA = { x: 0, z: 76 };
export const END_PLAZA = { x: 0, z: -80 };
export const END_GATE = { x: 0, z: -84 };
export const BACK_GATE = { x: 0, z: 82.0 }; // 回 ch8-bloodsea 石碑（落点 z=76 距它 6m > 4m 不弹回）

/**
 * 盘山逃亡主路径（[x, z, y] 折线）：7 层「之」字折返湿石长阶，总里程约 600m。
 * 坡度每段约 3% 平缓可跑车；路宽主段半宽 4.5m（宽 9m，SU7 畅开），中段两处窄梁半宽 3.2m（宽 6.4m 车能过但要稳）。
 */
export const ROUTE = [
  [0, 76, 2.0],
  [34, 70, 3.6],
  [48, 62, 4.8],
  [0, 54, 7.2],
  [-44, 46, 10.2],
  [-48, 38, 11.0],
  [-6, 32, 13.4],
  [44, 25, 16.6],
  [48, 18, 17.2],
  [2, 11, 20.0],
  [-44, 4, 23.0],
  [-48, -3, 23.8],
  [0, -10, 26.8],
  [44, -18, 30.0],
  [48, -25, 30.8],
  [4, -34, 33.8],
  [-24, -56, 36.8],
  [-6, -72, 38.8],
  [0, -80, 39.5],
];

const { cum: ROUTE_CUM, total: ROUTE_TOTAL } = polylineLengths(ROUTE);
export const ROUTE_CUM_LEN = ROUTE_CUM;
export const ROUTE_TOTAL_LEN = ROUTE_TOTAL;

// 分段生成 cap，其中窄桥段单独给半宽 3.2（段索引 5→6 与 11→12 为窄梁挑战段，6.4m 宽仍可跑车）
const routeCaps = [];
for (let i = 0; i < ROUTE.length - 1; i++) {
  const a = ROUTE[i];
  const b = ROUTE[i + 1];
  const narrow = (i === 5 || i === 11);
  routeCaps.push(cap(a[0], a[1], b[0], b[1], narrow ? 3.2 : 4.5, a[2], b[2]));
}

/** 回望外挑台（伸到南侧崖外凸台上，可俯视远处血海晚宁方向）。 */
export const LOOKOUTS = [
  { id: 'lookBack1', x: -48, z: 47, label: '回望台（下层）', standX: -48, standZ: 48.5, stoneX: -52.5, stoneZ: 49 },
  { id: 'lookBack2', x: 48, z: 27, label: '回望台（中层）', standX: 48, standZ: 29, stoneX: 52.5, stoneZ: 29.5 },
  { id: 'lookBack3', x: -48, z: 5, label: '回望台（上层）', standX: -48, standZ: 7.5, stoneX: -52.5, stoneZ: 8 },
];

export const SHAPES = [
  box(0, 76, 12, 9, 2.0, 3.0), // 起点大广场（可开车掉头、按 V 叫车）
  box(0, 82, 6, 3.5, 2.0, 1.2), // 起点南端连回 ch8-bloodsea 石碑台（与 leave 点 (0,82) 衔接）
  ...routeCaps,
  // 折返大圆台（转弯半径充足）
  circle(48, 62, 8.0, 4.8),
  circle(-48, 38, 8.0, 11.0),
  circle(48, 18, 8.0, 17.2),
  circle(-48, -3, 8.0, 23.8),
  circle(48, -25, 8.0, 30.8),
  // 外挑回望台与连桥
  ...LOOKOUTS.flatMap((l, idx) => {
    const zAnchor = idx === 0 ? 38 : idx === 1 ? 18 : -3;
    return [
      box(l.x, zAnchor + 7.5, 5.5, 6.5, (idx === 0 ? 11.4 : idx === 1 ? 17.6 : 24.2), 1.6),
      cap(l.x, zAnchor + 1, l.x, zAnchor + 7, 3.4, (idx === 0 ? 11.0 : idx === 1 ? 17.2 : 23.8), (idx === 0 ? 11.4 : idx === 1 ? 17.6 : 24.2)),
    ];
  }),
  // 终点山顶古井引魂石广场
  box(0, -80, 11, 8.5, 39.5, 2.6),
];

const field = makeShapeField(SHAPES, { waterY: WATER_Y, seed: 850, bump: 0.03 });
export const walkSdf = field.walkSdf;
export const rawHeight = field.terrainHeight;

export const OBSTACLES = {
  boxes: [
    // 回望台残碑碰撞（在台角远离热点站位）
    ...LOOKOUTS.map((l) => ({ x: l.stoneX, z: l.stoneZ, r: 0.38 })),
    // 终点石门两侧石柱（门洞中央 x∈[-3,3] 宽 6m 可通人与车，人过触发终点交互）
    { x: -3.8, z: END_GATE.z, hw: 0.6, hd: 0.6, yaw: 0 },
    { x: 3.8, z: END_GATE.z, hw: 0.6, hd: 0.6, yaw: 0 },
    // 起点南侧回 ch8-bloodsea 石碑旁小柱（放在石碑后两侧不挡路）
    { x: -3.4, z: 84.5, r: 0.4 },
    { x: 3.4, z: 84.5, r: 0.4 },
  ],
};

/** SU7 停车位（起点广场东南侧宽敞处）。 */
export const VEHICLE_SPAWN = { x: 6.5, z: 75, rotationY: -Math.PI * 0.5 };

/** 主步行测试路线（折线全部点）。 */
export const WALK_ROUTES = {
  fullRoute: ROUTE.map((p) => [p[0], p[1]]),
  startToGateBack: [[0, 76], [0, 79], [0, 80.5]],
  lookout1: [[-48, 38], [-48, 42], [-48, 48.5]],
  lookout2: [[48, 18], [48, 23], [48, 29]],
  lookout3: [[-48, -3], [-48, 1], [-48, 7.5]],
  toEndGate: [[0, -80], [0, -82.5]],
};

export const POINTS = {
  carStone: { x: 8.5, z: 71.5, label: '车契石台（召 SU7）' },
  backStele: { x: 0, z: 82.0, label: '回血海浅滩' },
  finish: { x: 0, z: -82.2, label: '古井引魂石门' },
};
