import { valueNoise2 } from '../../../../lib/math/noise';
import { closeGateOver } from '../kit/stoneGate';
import { gridAxis, makeChannel, makeDeck, smoothPath, smoothstep } from '../kit/terrain';
import { LINKS } from '../links';
import { normalFrom } from '../normal';

/**
 * 雾开之后的不见村：被山体裂隙包住的一块盆地，不是一条两头对穿的直谷。
 *
 * 村子本体是几块不规则空地叠在一起（主村、西边祠堂、东边场院、西北仓院），
 * 边线再压一道岩层起伏，山壁的走向就处处不同。
 * 南北两口都是岔开山肩的短裂隙：
 *   南口 —— 从村南绕过一段岩肩，经断掉的石阶到石门，窄而弯；
 *   北口 —— 村后小坡，先弯过落石再略收，到竹栏和界碑前才重新放平。
 * 两口都不和村子中轴对齐，从村里看不到另一头。
 */
export const MAP_SIZE = 96;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 16;
export const SPAWN = [0, 12];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.28;
export const SPAWN_DIST = 5.6;

/** 一块带波瓣的不规则空地，返回「走出边线多少米」。rot 绕中心转，x 方向先拉成椭圆再转。 */
function lobe(cx, cz, rx, rz, rot, waves) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const unit = Math.min(rx, rz);
  return (x, z) => {
    const dx = x - cx;
    const dz = z - cz;
    const u = (dx * c + dz * s) / rx;
    const v = (-dx * s + dz * c) / rz;
    const th = Math.atan2(v, u);
    let reach = 1;
    for (let i = 0; i < waves.length; i++) {
      reach += (waves[i][1] / unit) * Math.sin(waves[i][0] * th + waves[i][2]);
    }
    const rho = Math.hypot(u, v);
    return (rho - reach) * unit;
  };
}

const BASE_LOBES = [
  // 主村：屋舍、晒场、井台都在里面；南边收得比旧版短，南口单独走裂隙
  lobe(-0.5, 0, 29.5, 21.5, 0.08, [
    [2, 1.7, 0.6],
    [3, 1.0, 2.1],
    [4, 0.5, 0.3],
  ]),
  // 西边祠堂，跨过溪和桥才到
  lobe(-27.5, -4.5, 14.5, 13.5, -0.08, [
    [2, 1.1, 1.1],
    [3, 0.6, 0.2],
  ]),
  // 西北仓院、竹丛和水车
  lobe(-17.5, 13.5, 11.5, 10.5, -0.22, [
    [2, 1.0, 0.4],
    [3, 0.6, 1.9],
  ]),
  // 东边场院，放得下晒架的院子和新仓
  lobe(13, 5, 15, 14, 0.18, [
    [2, 1.2, 0.8],
    [3, 0.7, 2.5],
  ]),
];

/**
 * 南口裂隙：由村南向东南拐，再折回石门。half 是中心线到岩壁的半宽。
 * 末段放进石门和门后，门两侧的岩肩由 stoneGate 裁。
 */
export const SOUTH_PATH = [
  [2.4, 14.0, 5.2],
  [5.4, 18.0, 3.8],
  [4.6, 21.2, 3.1],
  [1.2, 23.8, 2.9],
  [-2.4, 26.2, 2.8],
  [-1.6, 28.4, 3.0],
  [0.0, 30.2, 2.4],
  [0, 32.0, 2.3],
  [0, 34.6, 2.6],
];

/** 北口小坡：先往西让过一块岩肩，再绕回界碑与乱石坡。 */
export const NORTH_PATH = [
  [0.8, -16.5, 6.5],
  [-2.6, -20.5, 5.5],
  [-2.4, -24.2, 5.0],
  [0.6, -27.0, 4.9],
  [0.1, -29.3, 5.0],
  [0, -31.4, 4.7],
  [0, -34.8, 4.4],
];

/** 沿中心线（smoothPath 加密）算出来的「离裂隙边线多少米」，负值在里头。 */
function corridorField(rawPoints) {
  const pts = smoothPath(rawPoints, 2);
  const seg = pts.length - 1;
  const ax = new Float64Array(seg);
  const az = new Float64Array(seg);
  const dx = new Float64Array(seg);
  const dz = new Float64Array(seg);
  const len = new Float64Array(seg);
  const w0 = new Float64Array(seg);
  const dw = new Float64Array(seg);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < seg; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    ax[i] = a[0];
    az[i] = a[1];
    dx[i] = b[0] - a[0];
    dz[i] = b[1] - a[1];
    len[i] = Math.max(1e-6, dx[i] * dx[i] + dz[i] * dz[i]);
    w0[i] = a[2];
    dw[i] = b[2] - a[2];
    const reach = Math.max(a[2], b[2]) + 2;
    minX = Math.min(minX, Math.min(a[0], b[0]) - reach);
    maxX = Math.max(maxX, Math.max(a[0], b[0]) + reach);
    minZ = Math.min(minZ, Math.min(a[1], b[1]) - reach);
    maxZ = Math.max(maxZ, Math.max(a[1], b[1]) + reach);
  }
  return (x, z) => {
    if (x < minX || x > maxX || z < minZ || z > maxZ) return 99;
    let best = 99;
    for (let i = 0; i < seg; i++) {
      let t = ((x - ax[i]) * dx[i] + (z - az[i]) * dz[i]) / len[i];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = x - (ax[i] + dx[i] * t);
      const qz = z - (az[i] + dz[i] * t);
      const d = Math.sqrt(qx * qx + qz * qz) - (w0[i] + dw[i] * t);
      if (d < best) best = d;
    }
    return best;
  };
}

export const SOUTH_CLEFT = corridorField(SOUTH_PATH);
export const NORTH_CLEFT = corridorField(NORTH_PATH);

/** 两口裂隙的合成场：负值是可走的岩缝里。dress 也拿它来让路。 */
export function cleftOver(x, z) {
  return Math.min(SOUTH_CLEFT(x, z), NORTH_CLEFT(x, z));
}

/** 空地合成场（不含岩壁噪声）。 */
function shapeOver(x, z) {
  let over = cleftOver(x, z);
  for (let i = 0; i < BASE_LOBES.length; i++) over = Math.min(over, BASE_LOBES[i](x, z));
  return over;
}

/** 边线压一层岩层起伏，山壁才不是拿圆规画出来的。往里深处保持原值，免得动到屋基。 */
function rockEdge(x, z, over) {
  const near = 1 - smoothstep(-11, -2, over);
  if (near <= 0) return over;
  const n1 = valueNoise2(x * 0.17 + 4.7, z * 0.17 - 1.3, 73) - 0.5;
  const n2 = valueNoise2(x * 0.41 - 2.1, z * 0.41 + 3.4, 91) - 0.5;
  return over + (n1 * 1.7 + n2 * 0.8) * near;
}

export const GLADE = {
  over(x, z) {
    const raw = shapeOver(x, z);
    return rockEdge(x, z, raw);
  },
  /** 给测试和撒点用的近似外沿：沿 th 方向找边线（不含石门裁剪）。 */
  edge(th, out = 0) {
    const cx = Math.cos(th);
    const cz = Math.sin(th);
    let lo = 1;
    let hi = 60;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (shapeOver(mid * cx, mid * cz) < 0) lo = mid;
      else hi = mid;
    }
    const r = (lo + hi) / 2 + out;
    return [cx * r, cz * r];
  },
};

const SOUTH_GATE = LINKS.bujian.leave.find((g) => g.kind === 'gate');

/** 走出村子多远。北口由裂隙自己收；南口仍收到石门洞，门后和门两侧出不去。 */
export function edgeOver(x, z) {
  let o = GLADE.over(x, z);
  if (SOUTH_GATE) o = closeGateOver(o, x, z, SOUTH_GATE, 1, 0.9);
  return o;
}

/** 村西小溪，从北坡流到南边的裂隙里。上游在前。 */
export const CREEK = smoothPath(
  [
    [-16.4, -12, 0.7],
    [-15.2, -6, 0.85],
    [-15.6, -1, 0.95],
    [-14.6, 5, 1.05],
    [-15.4, 11, 1.15],
    [-16.6, 18, 1.3],
  ],
  2.2,
);

function bowl(x, z) {
  return Math.sin(x * 0.22 + 0.7) * 0.07 + Math.cos(z * 0.18 - 0.3) * 0.06;
}

export const CREEK_BED = makeChannel(CREEK, { bank: 1.15, depth: 0.75, base: bowl });

/** 晒场西边的石桥，桥长沿东西，跨过南北向的溪。 */
export const BRIDGE = makeDeck({ x: -15.2, z: -4, yaw: 0, length: 5.2, width: 1.8 });

/** 裂隙两壁：离边线越远抬得越快，但封顶，免得远山把天际顶穿。 */
function cleftWall(over, x, z) {
  if (over <= 0) return 0;
  const rough = 0.74 + valueNoise2(x * 0.12, z * 0.12, 9) * 0.52;
  const rise = over * 0.58 + over * over * 0.065;
  return Math.min(23, rise) * rough;
}

function rimOver(x, z) {
  return GLADE.over(x, z);
}

function upland(x, z) {
  let h = bowl(x, z);
  const over = rimOver(x, z);
  if (over > 0) h += 0.7 * smoothstep(0, 1.0, over) + cleftWall(over, x, z);
  return h;
}

/** 看得见的地面：含溪床，不含桥面。 */
export function groundHeight(x, z) {
  return CREEK_BED.carve(x, z, upland(x, z));
}

let deckEnds = null;

export function bridgeEnds() {
  if (!deckEnds) deckEnds = BRIDGE.ends.map(([x, z]) => groundHeight(x, z) + 0.05);
  return deckEnds;
}

export function terrainHeight(x, z) {
  const g = groundHeight(x, z);
  if (!BRIDGE.on(x, z)) return g;
  const ends = bridgeEnds();
  return Math.max(g, ends[0] + (ends[1] - ends[0]) * BRIDGE.along(x, z));
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 4], [-40, 2], [-18, 1], [14, 1], [30, 2], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 4], [-34, 2], [-18, 1], [18, 1], [34, 2], [EDGE]]);
