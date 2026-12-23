import { makeRoute, routeFrameAt, shapeSdf } from '../kit/ch5Network';
import { ringPoses, wallRun } from '../kit/ch6Layout';

/**
 * 第六章第三张：天都观内院 · 戒律廊 · 茶寮 · 中庭。
 * 西边一条有顶戒律廊绕到观后小茶寮，东边绕着一座封门的旧殿，中间是刻着戒律阵的中庭。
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
  [0, 8, 2.6], [0, -10, 2.5], [0, -26, 2.5], [0, -42, 2.5],
  [3, -54, 2.5], [0, -66, 2.7], [0, -79, 3.5],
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

export const ROUTES = {
  main: makeRoute(MAIN_CTRL, 2.0),
  corridor: makeRoute(CORRIDOR_CTRL, 1.9),
  east: makeRoute(EAST_CTRL, 2.0),
};

export const PADS = [
  { id: 'entry', x: 0, z: 70, rx: 8.0, rz: 6.5 },
  { id: 'debateCourt', x: 0, z: 26, rx: 17.0, rz: 13.0 },
  { id: 'teaYard', x: -14, z: -8, rx: 8.5, rz: 9.0 },
  { id: 'sealedCourt', x: 20, z: 0.5, rx: 9.0, rz: 9.5 },
  { id: 'sealedApron', x: 20.5, z: 10.5, rx: 10.8, rz: 4.8 },
  { id: 'backCourt', x: 0, z: -58, rx: 11.0, rz: 9.0 },
];
export const PLAZAS = [];

/* ---------------- 月洞门与墙 ---------------- */
export const MOON_SOUTH = { x: 0, z: 77, yaw: 0, width: 6.6, height: 3.55, radius: 1.95 };
export const MOON_NORTH = { x: 0, z: -77, yaw: 0, width: 6.6, height: 3.55, radius: 1.95 };
export const MOON_BLOCKERS = [
  ...[-1, 1].map((s) => ({ x: s * 2.65, z: MOON_SOUTH.z, yaw: 0, hw: 0.98, hd: 0.45 })),
  ...[-1, 1].map((s) => ({ x: s * 2.65, z: MOON_NORTH.z, yaw: 0, hw: 0.98, hd: 0.45 })),
];
export const WALLS = [
  ...wallRun('earthenTempleWall', -30, 77, -3.45, 77, { scale: 0.95 }),
  ...wallRun('earthenTempleWall', 3.45, 77, 30, 77, { scale: 0.95 }),
  ...wallRun('earthenTempleWall', -30, -77, -3.45, -77, { scale: 0.95 }),
  ...wallRun('earthenTempleWall', 3.45, -77, 30, -77, { scale: 0.95 }),
  // 封门旧殿背后的院墙
  ...wallRun('earthenTempleWall', 40, 17, 40, -12, { scale: 0.95 }),
  ...wallRun('earthenTempleWall', 34, 17, 40, 17, { scale: 0.95 }),
  ...wallRun('earthenTempleWall', 34, -12, 40, -12, { scale: 0.95 }),
];

/* ---------------- 戒律廊分段 ---------------- */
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
    out.push({
      x: f.x,
      z: f.z,
      yaw: Math.atan2(f.tx, f.tz),
      length: len,
      index: i,
    });
    i += 1;
  }
  return out;
}
export const CORRIDOR_SEGMENTS = corridorSegments();
export const CORRIDOR_WALL_BOXES = CORRIDOR_SEGMENTS.map((s) => {
  const c = Math.cos(s.yaw);
  const sn = Math.sin(s.yaw);
  return {
    x: s.x + c * 1.68,
    z: s.z - sn * 1.68,
    yaw: s.yaw,
    hw: 0.22,
    hd: s.length / 2,
  };
});

/* ---------------- 中庭、封殿、茶寮 ---------------- */
export const RITUAL_DISC = { x: 0, z: 26, r: 5.0 };
export const COURT_STELES = [
  { x: -10.5, z: 37.6, yaw: 2.24, lines: ['守约者', '不问亲疏'], seed: 31 },
  { x: 10.5, z: 37.6, yaw: -2.24, lines: ['名册既定', '不可追问'], seed: 32 },
  { x: -13.0, z: 21.0, yaw: 1.2, lines: ['不得私改祭名'], seed: 33, dark: true },
];
export const COURT_STELE_BLOCKS = COURT_STELES.map((s) => ({ x: s.x, z: s.z, r: 0.52 }));

/** 中庭一周的低石栏：南、北、东三处路口留缺；剧情里戒律阵起时就像从这些石栏外压上来。 */
export const COURT_RAILS = ringPoses(0, 26, 15.6, 11.8, 24)
  .filter((p) => {
    const gap = (target) => {
      let d = Math.abs(p.a - target) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      return d;
    };
    return gap(Math.PI / 2) > 0.2 && gap(-Math.PI / 2) > 0.2 && gap(0.67) > 0.22;
  })
  .map((p) => ({
    id: 'stoneFencePanel',
    x: p.x,
    z: p.z,
    yaw: p.tangentYaw,
    scale: 0.9,
  }));
export const COURT_RAIL_BOXES = COURT_RAILS.map((p) => ({
  x: p.x, z: p.z, yaw: p.yaw, hw: 1.78 * p.scale, hd: 0.22,
}));

export const SEALED_HALL = { x: 20, z: 8, yaw: 0, width: 11.2, depth: 6.8 };
export const SEALED_HALL_BOX = { x: SEALED_HALL.x, z: SEALED_HALL.z, yaw: 0, hw: 5.9, hd: 4.5 };

export const TEA_SHED = { id: 'openFrontTeahouse', x: -14, z: -11.8, yaw: 0, scale: 0.94, block: 1.75 };
export const TEA_TABLE = { x: -14, z: -7.9, yaw: 0 };
export const TEA_BENCHES = [
  { id: 'teahouseBench', x: -16.1, z: -7.8, yaw: 0.4, scale: 0.94, block: 0.42 },
  { id: 'teahouseBench', x: -11.9, z: -7.8, yaw: -0.4, scale: 0.94, block: 0.42 },
];

/* ---------------- 树石、灯、篱 ---------------- */
export const PROPS = [
  TEA_SHED,
  ...TEA_BENCHES,
  // 入口与庭院古松
  { id: 'japaneseBlackPine', x: -6.6, z: 67.2, yaw: 0.3, scale: 0.76, block: 0.58 },
  { id: 'japaneseBlackPine', x: 6.6, z: 67.0, yaw: 1.4, scale: 0.7, block: 0.54 },
  { id: 'sugiCedar', x: -7.4, z: 55.5, yaw: 0.5, scale: 0.58, block: 0.46 },
  { id: 'japaneseBlackPine', x: -13.4, z: 32.4, yaw: 0.4, scale: 0.76, block: 0.58 },
  { id: 'japaneseBlackPine', x: 14.8, z: 26.4, yaw: 1.8, scale: 0.7, block: 0.54 },
  { id: 'sculptedPine', x: 11.2, z: -1.2, yaw: 0.8, scale: 0.72, block: 0.46 },
  { id: 'plumTree', x: 2.0, z: -5.2, yaw: 0.4, scale: 0.86, block: 0.38 },
  // 茶寮小院
  { id: 'twistedPine', x: -20.8, z: -10.6, yaw: 0.5, scale: 0.7, block: 0.5 },
  { id: 'sculptedPine', x: -7.4, z: -11.2, yaw: 1.1, scale: 0.66, block: 0.44 },
  { id: 'bambooClump', x: -20.6, z: -6.0, yaw: 0.3, scale: 0.5, block: 0.58 },
  { id: 'bambooClump', x: -8.4, z: -14.2, yaw: 1.0, scale: 0.46, block: 0.54 },
  { id: 'bambooClump', x: -8.2, z: -13.8, yaw: 0.7, scale: 0.48, block: 0.56 },
  { id: 'takegakiBambooFence', x: -21.0, z: -9.0, yaw: 1.57, scale: 0.95, block: 0.22 },
  { id: 'takegakiBambooFence', x: -18.4, z: -5.6, yaw: 1.4, scale: 0.95, block: 0.22 },
  { id: 'takegakiBambooFence', x: -9.2, z: -15.2, yaw: -0.2, scale: 0.95, block: 0.22 },
  // 后庭
  { id: 'japaneseBlackPine', x: -7.5, z: -62.5, yaw: 0.4, scale: 0.74, block: 0.56 },
  { id: 'japaneseBlackPine', x: 7.5, z: -62.5, yaw: 2.2, scale: 0.7, block: 0.54 },
  { id: 'sugiCedar', x: 4.3, z: -54.0, yaw: 0.7, scale: 0.56, block: 0.46 },
  // 石灯
  { id: 'stoneLantern', x: -2.3, z: 51.0, yaw: 0.3, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: 2.3, z: 48.0, yaw: -0.2, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: -2.2, z: 13.0, yaw: 0.4, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: 2.2, z: 2.8, yaw: -0.3, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: -2.2, z: -66.8, yaw: 0.2, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: 2.2, z: -66.8, yaw: -0.2, scale: 0.95, block: 0.22 },
  { id: 'stoneLantern', x: -18.9, z: -4.2, yaw: 0.5, scale: 0.9, block: 0.2 },
  { id: 'stoneLantern', x: 25.2, z: 2.4, yaw: 0.1, scale: 0.9, block: 0.2 },
  // 石头与庭木
  { id: 'taihuRock', x: -2.0, z: 45.8, yaw: 0.4, scale: 1.1, block: 0.4 },
  { id: 'taihuRock', x: 6.8, z: 15.0, yaw: 0.9, scale: 1.0, block: 0.38 },
  { id: 'largeBoulder', x: -2.2, z: -30.2, yaw: 0.7, scale: 0.8, block: 0.55 },
  { id: 'tsukubaiBasin', x: -19.2, z: -4.4, yaw: 0.3, scale: 0.88, block: 0.34 },
];

export const SLAB_ROUTES = [
  { points: ROUTES.main.points, width: 0.84, step: 2.4 },
  { points: ROUTES.east.points, width: 0.78, step: 2.5 },
];

export const WARM_LIGHTS = [
  { x: 2.3, z: 48.0, dy: 1.45, intensity: 3.0, distance: 8.0, color: '#ffc486' },
  { x: -2.2, z: 13.0, dy: 1.45, intensity: 3.0, distance: 8.0, color: '#ffc486' },
  { x: -14.0, z: -8.0, dy: 1.35, intensity: 3.8, distance: 10.0, color: '#ffb36b' },
  { x: -15.4, z: -11.0, dy: 2.3, intensity: 2.6, distance: 8.0, color: '#ffbf7c' },
  { x: 2.2, z: -66.8, dy: 1.45, intensity: 2.8, distance: 8.0, color: '#ffc486' },
  { x: 25.2, z: 2.4, dy: 1.45, intensity: 2.2, distance: 7.0, color: '#ffc486' },
];

export const SCENERY = [
  { id: 'rockOutcrop', x: -62, z: 64, yaw: 0.4, scale: 2.4 },
  { id: 'rockSpire', x: 68, z: 48, yaw: 0.8, scale: 2.5 },
  { id: 'rockOutcrop', x: 62, z: -48, yaw: 0.2, scale: 2.5 },
  { id: 'rockSpire', x: -58, z: -46, yaw: 0.5, scale: 2.3 },
  { id: 'rockOutcrop', x: -4, z: -82, yaw: 0.3, scale: 2.6 },
  { id: 'windblownLarch', x: -56, z: 24, yaw: 0.2, scale: 0.8 },
  { id: 'windblownLarch', x: 58, z: 12, yaw: 1.4, scale: 0.78 },
  { id: 'sugiCedar', x: -52, z: 72, yaw: 0.4, scale: 1.05, noShadow: true },
  { id: 'japaneseBlackPine', x: 48, z: 70, yaw: 0.8, scale: 1.0, noShadow: true },
  { id: 'bambooClump', x: -48, z: 56, yaw: 0.3, scale: 1.0, noShadow: true },
  { id: 'boulderFieldCluster', x: 54, z: -28, yaw: 0.5, scale: 1.9, noShadow: true },
];
