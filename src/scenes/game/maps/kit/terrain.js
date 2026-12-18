import { valueNoise2 } from '../../../../lib/math/noise';

/**
 * 地形公用的纯函数：外圈山壁、不等距网格轴、溪床、桥面。
 * 每张图的 heightfield.js 拿它们拼自己的高度，这里不认识任何一张图。
 */

export function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** 走出 `inner` 这个方框多远。四角收圆，免得山壁在对角线上折出一条棱。 */
export function overEdge(x, z, inner, round = 8) {
  const ax = Math.max(0, Math.abs(x) - (inner - round));
  const az = Math.max(0, Math.abs(z) - (inner - round));
  return Math.max(0, Math.hypot(ax, az) - round);
}

/** 外圈山壁抬多高：越往外越陡，脊线带一点起伏。`over` 用 overEdge 算。 */
export function rimWall(over, x, z, seed = 3) {
  if (over <= 0) return 0;
  const rough = 0.72 + valueNoise2(x * 0.09, z * 0.09, seed) * 0.56;
  return (over * 0.32 + over * over * 0.03) * rough;
}

/**
 * 不等距的网格轴，人走得到的地方密，雾里的山壁疏。
 * spans: [[起点, 步长], ..., [终点]]，每一段按步长均分。
 */
export function gridAxis(spans) {
  const out = [];
  for (let i = 0; i < spans.length - 1; i++) {
    const a = spans[i][0];
    const b = spans[i + 1][0];
    const n = Math.max(1, Math.round((b - a) / spans[i][1]));
    for (let k = 0; k < n; k++) out.push(a + ((b - a) * k) / n);
  }
  out.push(spans[spans.length - 1][0]);
  return out;
}

/**
 * 把几个拐点连成一条顺的折线（Catmull-Rom），大约每 `step` 米一个点。
 * points: [[x, z, 半宽], ...]，半宽跟着一起插值。
 */
export function smoothPath(points, step = 2.5) {
  const out = [];
  const n = points.length;
  const at = (i) => points[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const cuts = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < cuts; k++) {
      const t = k / cuts;
      const t2 = t * t;
      const t3 = t2 * t;
      const row = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        row[c] = 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3);
      }
      out.push(row);
    }
  }
  out.push([...points[n - 1]]);
  return out;
}

/**
 * 沿一条折线下切的溪床。points: [[x, z, 半宽], ...]，上游在前。
 * `base(x, z)` 是没挖溪之前的地面。床底比原地面低 `depth`，并且只往下游降，
 * 水不会倒着往上流；地面鼓起来的地方溪床就切得深一点。
 * 床底在「半宽」以内是平的，往外 `bank` 米收回到原来的地面。
 *   carve(x, z, h)  把这一点的地面高度 h 挖成溪床，返回挖完的高度
 *   wet(x, z)       0..1，这一点在溪床里多深的位置。地面着色用
 *   clear(x, z)     离溪床外沿多远，负数是在溪床里。撒点让路用
 */
export function makeChannel(points, { bank = 1.2, depth = 0.9, base }) {
  const n = points.length;
  const seg = n - 1;
  const ax = new Float64Array(seg);
  const az = new Float64Array(seg);
  const dx = new Float64Array(seg);
  const dz = new Float64Array(seg);
  const inv = new Float64Array(seg);
  const w0 = new Float64Array(seg);
  const dw = new Float64Array(seg);
  const lo = new Float64Array(seg * 2);
  const hi = new Float64Array(seg * 2);
  const bed = new Float64Array(n);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let floor = Infinity;
  for (let i = 0; i < n; i++) {
    floor = Math.min(floor, base(points[i][0], points[i][1]) - depth);
    bed[i] = floor;
  }
  for (let i = 0; i < seg; i++) {
    const a = points[i];
    const b = points[i + 1];
    ax[i] = a[0];
    az[i] = a[1];
    dx[i] = b[0] - a[0];
    dz[i] = b[1] - a[1];
    inv[i] = 1 / Math.max(1e-6, dx[i] * dx[i] + dz[i] * dz[i]);
    w0[i] = a[2];
    dw[i] = b[2] - a[2];
    const reach = Math.max(a[2], b[2]) + bank;
    lo[i * 2] = Math.min(a[0], b[0]) - reach;
    hi[i * 2] = Math.max(a[0], b[0]) + reach;
    lo[i * 2 + 1] = Math.min(a[1], b[1]) - reach;
    hi[i * 2 + 1] = Math.max(a[1], b[1]) + reach;
    minX = Math.min(minX, lo[i * 2]);
    maxX = Math.max(maxX, hi[i * 2]);
    minZ = Math.min(minZ, lo[i * 2 + 1]);
    maxZ = Math.max(maxZ, hi[i * 2 + 1]);
  }

  /** 最近那一段的床底高度，wet 算完顺手记下，carve 接着用。 */
  let level = 0;

  function wet(x, z) {
    if (x < minX || x > maxX || z < minZ || z > maxZ) return 0;
    let best = 0;
    for (let i = 0; i < seg; i++) {
      if (x < lo[i * 2] || x > hi[i * 2] || z < lo[i * 2 + 1] || z > hi[i * 2 + 1]) continue;
      let t = ((x - ax[i]) * dx[i] + (z - az[i]) * dz[i]) * inv[i];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = x - (ax[i] + dx[i] * t);
      const qz = z - (az[i] + dz[i] * t);
      const d = Math.sqrt(qx * qx + qz * qz);
      const w = w0[i] + dw[i] * t;
      if (d >= w + bank) continue;
      const k = d <= w ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (d - w)) / bank);
      if (k > best) {
        best = k;
        level = bed[i] + (bed[i + 1] - bed[i]) * t;
      }
    }
    return best;
  }

  function carve(x, z, h) {
    const k = wet(x, z);
    return k > 0 && h > level ? h - k * (h - level) : h;
  }

  const FAR = 6;
  function clear(x, z) {
    if (x < minX - FAR || x > maxX + FAR || z < minZ - FAR || z > maxZ + FAR) return FAR;
    let best = FAR;
    for (let i = 0; i < seg; i++) {
      if (x < lo[i * 2] - FAR || x > hi[i * 2] + FAR || z < lo[i * 2 + 1] - FAR || z > hi[i * 2 + 1] + FAR) continue;
      let t = ((x - ax[i]) * dx[i] + (z - az[i]) * dz[i]) * inv[i];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = x - (ax[i] + dx[i] * t);
      const qz = z - (az[i] + dz[i] * t);
      const d = Math.sqrt(qx * qx + qz * qz) - (w0[i] + dw[i] * t) - bank;
      if (d < best) best = d;
    }
    return best;
  }

  return { points, bank, depth, carve, wet, clear };
}

/**
 * 沿溪两岸摆一串东西（湿石、蕨）。固定种子，返回 dressMap 的 pins。
 * `skip(x, z)` 返回 true 的位置不摆（桥头、牌子、热点）。
 */
export function bankPins(channel, { kind, every = 5, seed = 1, out = 0.5, size = [0.8, 1.2], skip = null }) {
  const pins = [];
  const pts = channel.points;
  let acc = every * 0.5;
  let k = seed;
  const rnd = () => {
    k = (k * 1664525 + 1013904223) >>> 0;
    return k / 4294967296;
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    acc += len;
    if (acc < every) continue;
    acc = 0;
    const side = rnd() < 0.5 ? -1 : 1;
    const off = a[2] + channel.bank * (0.55 + rnd() * 0.5) + out;
    const x = a[0] + (-(b[1] - a[1]) / len) * off * side;
    const z = a[1] + ((b[0] - a[0]) / len) * off * side;
    const s = size[0] + rnd() * (size[1] - size[0]);
    const rot = rnd() * Math.PI * 2;
    if (skip && skip(x, z)) continue;
    pins.push({ kind, x, z, s, rot });
  }
  return pins;
}

/**
 * 一座平桥的占地。桥长沿 `yaw` 转过的 X 方向，和 three 的 rotation.y 同一个约定。
 *   on(x, z)   这一点在不在桥面上
 *   along(x, z) 沿桥长的位置，0 在西头（-X 头），1 在另一头
 *   ends       两头的落脚点 [[x, z], [x, z]]
 */
export function makeDeck({ x, z, yaw = 0, length, width }) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const hl = length / 2;
  const hw = width / 2;
  const u = (px, pz) => (px - x) * c - (pz - z) * s;
  const v = (px, pz) => (px - x) * s + (pz - z) * c;
  return {
    x,
    z,
    yaw,
    length,
    width,
    on: (px, pz) => Math.abs(u(px, pz)) <= hl && Math.abs(v(px, pz)) <= hw,
    along: (px, pz) => u(px, pz) / length + 0.5,
    ends: [
      [x - c * hl, z + s * hl],
      [x + c * hl, z - s * hl],
    ],
  };
}

/**
 * 一块不规则的林间空地，边线是带几道波的闭合曲线，不是方框。
 * waves: [[几瓣, 幅度, 相位], ...]；stretch 把它沿 X 拉长。
 *   over(x, z)      走出边线多远，负数在空地里
 *   edge(th, out)   角度 th 上、边线再往外 out 米的那一点 [x, z]
 */
export function makeGlade({ radius, stretch = 1, waves = [] }) {
  const reach = (th) => {
    let r = radius;
    for (let i = 0; i < waves.length; i++) r += waves[i][1] * Math.sin(waves[i][0] * th + waves[i][2]);
    return r;
  };
  return {
    over(x, z) {
      const sx = x / stretch;
      const rho = Math.hypot(sx, z);
      return rho < 1e-6 ? -radius : rho - reach(Math.atan2(z, sx));
    },
    edge(th, out = 0) {
      const r = reach(th) + out;
      return [Math.cos(th) * r * stretch, Math.sin(th) * r];
    },
  };
}

/**
 * 把人留在 `over(x, z) <= limit` 的那一侧。和山壁、石坎用同一个 over，
 * 所以挡人的线就是看得见的那道边。没越线时原样返回传进来的 `at`，不新建对象。
 */
export function pushInside(over, at, limit = 0) {
  let x = at.x;
  let z = at.z;
  let o = over(x, z) - limit;
  if (o <= 0) return at;
  let nx = 0;
  let nz = 0;
  const e = 0.25;
  for (let i = 0; i < 4 && o > 1e-3; i++) {
    const gx = (over(x + e, z) - over(x - e, z)) / (2 * e);
    const gz = (over(x, z + e) - over(x, z - e)) / (2 * e);
    const len = Math.hypot(gx, gz);
    if (len < 1e-4) break;
    const step = o / len;
    nx = -gx / len;
    nz = -gz / len;
    x += nx * step;
    z += nz * step;
    o = over(x, z) - limit;
  }
  return { x, z, nx, nz, hit: true };
}

/**
 * 沿空地边线摆一圈东西（石坎、竹丛）。固定种子，返回 dressMap 的 pins。
 * `skip(x, z)` 返回 true 的位置不摆（路口）。
 */
export function ringPins(glade, { kind, count, seed = 1, out = [0.8, 1.6], size = [1, 1.6], from = 0, to = Math.PI * 2, skip = null }) {
  const pins = [];
  let k = seed;
  const rnd = () => {
    k = (k * 1664525 + 1013904223) >>> 0;
    return k / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const th = from + ((to - from) * (i + rnd() * 0.7)) / count;
    const [x, z] = glade.edge(th, out[0] + rnd() * (out[1] - out[0]));
    const s = size[0] + rnd() * (size[1] - size[0]);
    const rot = rnd() * Math.PI * 2;
    if (skip && skip(x, z)) continue;
    pins.push({ kind, x, z, s, rot });
  }
  return pins;
}
