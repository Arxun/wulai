import { smoothPath } from './terrain';

/**
 * 第五章街区/山路网络用的折线工具。
 * 一条 route 是 [x, z, 半宽] 的平滑折线；可以多条路 + 广场 + 院子取并集，
 * 所以地图不必是一条长街走到头，可以成环、分岔、围出院子。
 */
export function makeRoute(ctrl, step = 2.0) {
  const points = smoothPath(ctrl, step);
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return { points, cum, total: cum[cum.length - 1] || 1 };
}

export function routeFrameAt(route, t) {
  const p = Math.max(0, Math.min(1, t));
  const target = p * route.total;
  const { points, cum } = route;
  let i = 0;
  while (i < points.length - 2 && cum[i + 1] < target) i++;
  const a = points[i];
  const b = points[Math.min(points.length - 1, i + 1)];
  const seg = cum[i + 1] - cum[i] || 1;
  const k = Math.max(0, Math.min(1, (target - cum[i]) / seg));
  const x = a[0] + (b[0] - a[0]) * k;
  const z = a[1] + (b[1] - a[1]) * k;
  const half = a[2] + (b[2] - a[2]) * k;
  const prev = points[Math.max(0, i - 1)];
  const next = points[Math.min(points.length - 1, i + 2)];
  const dx = next[0] - prev[0];
  const dz = next[1] - prev[1];
  const len = Math.hypot(dx, dz) || 1;
  return { x, z, half, tx: dx / len, tz: dz / len, nx: -dz / len, nz: dx / len, t: p };
}

/** 给南北向（z 单调）的街按 z 取断面；找不到就退到最近的一头。 */
export function routeFrameAtZ(route, z) {
  const { points, cum, total } = route;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if ((a[1] - z) * (b[1] - z) <= 0 && a[1] !== b[1]) {
      const k = (z - a[1]) / (b[1] - a[1]);
      return routeFrameAt(route, (cum[i] + (cum[i + 1] - cum[i]) * k) / total);
    }
  }
  const first = points[0];
  const last = points[points.length - 1];
  return routeFrameAt(route, Math.abs(z - first[1]) <= Math.abs(z - last[1]) ? 0 : 1);
}

/**
 * 路线有符号距离：折线胶囊（路宽随点变化），首尾按端面切平。
 * 弯道用圆角，避免分段矩形在弯外侧留假缺口；端面只切端点那一头。
 */
const _routeSegCache = new WeakMap();

/** 懒缓存折线段的 dx/dz/len2 与包围盒（按 route.points 引用键控，WeakMap 随对象回收不泄漏；兼容手写 route 对象）。 */
function getRouteSegs(P) {
  let segs = _routeSegCache.get(P);
  if (segs) return segs;
  segs = new Array(P.length);
  for (let i = 0; i < P.length; i++) {
    const a = P[i];
    segs[i] = { x: a[0], z: a[1], w: a[2] };
  }
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i];
    const b = P[i + 1];
    const s = segs[i];
    s.dx = b[0] - a[0];
    s.dz = b[1] - a[1];
    s.len2 = s.dx * s.dx + s.dz * s.dz || 1;
    s.maxHalf = Math.max(a[2], b[2]);
    s.minX = a[0] < b[0] ? a[0] : b[0];
    s.maxX = a[0] > b[0] ? a[0] : b[0];
    s.minZ = a[1] < b[1] ? a[1] : b[1];
    s.maxZ = a[1] > b[1] ? a[1] : b[1];
  }
  _routeSegCache.set(P, segs);
  return segs;
}

export function routeSdf(route, x, z) {
  const P = route.points;
  const n = P.length;
  const segs = getRouteSegs(P);
  let best = 1e9;
  for (let i = 0; i < n - 1; i++) {
    const a = P[i];
    const b = P[i + 1];
    const sg = segs[i];
    // AABB 粗筛（仅中间圆角段：其公式 d = L2 - w 严格 >= boxDist - maxHalf；首尾平端面分支用 L∞ max(e,lat-w) 公式，保留原精算不动）
    if (i > 0 && i < n - 2) {
      const lim = best + sg.maxHalf;
      if (lim > 0) {
        const ddx = x < sg.minX ? sg.minX - x : x > sg.maxX ? x - sg.maxX : 0;
        const ddz = z < sg.minZ ? sg.minZ - z : z > sg.maxZ ? z - sg.maxZ : 0;
        if (ddx * ddx + ddz * ddz > lim * lim) continue;
      }
    }
    const dx = sg.dx;
    const dz = sg.dz;
    const len2 = sg.len2;
    const len = Math.sqrt(len2);
    const tx = dx / len;
    const tz = dz / len;
    const px = x - a[0];
    const pz = z - a[1];
    const raw = (px * dx + pz * dz) / len2;
    if (i === 0 && raw < 0) {
      // 起点外：平端面
      const e = -(px * tx + pz * tz);
      const lat = Math.abs(-px * tz + pz * tx);
      const d = Math.max(e, lat - a[2]);
      if (d < best) best = d;
    } else if (i === n - 2 && raw > 1) {
      // 终点外：平端面
      const qx = x - b[0];
      const qz = z - b[1];
      const e = qx * tx + qz * tz;
      const lat = Math.abs(-qx * tz + qz * tx);
      const d = Math.max(e, lat - b[2]);
      if (d < best) best = d;
    } else {
      const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const qx = a[0] + dx * t;
      const qz = a[1] + dz * t;
      const w = a[2] + (b[2] - a[2]) * t;
      const d = Math.hypot(x - qx, z - qz) - w;
      if (d < best) best = d;
    }
  }
  return best;
}

const _polyEdgeCache = new WeakMap();

function getPolyEdges(poly) {
  let edges = _polyEdgeCache.get(poly);
  if (edges) return edges;
  edges = new Array(poly.length);
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    const dx = xj - xi, dz = zj - zi;
    edges[i] = {
      xi, zi, dx, dz,
      len2: dx * dx + dz * dz || 1,
      minX: xi < xj ? xi : xj, maxX: xi > xj ? xi : xj,
      minZ: zi < zj ? zi : zj, maxZ: zi > zj ? zi : zj,
    };
  }
  _polyEdgeCache.set(poly, edges);
  return edges;
}

/** 闭合多边形的有符号距离：里面为负，外面为正。 */
export function polySdf(poly, x, z) {
  let inside = false;
  let best = 1e9;
  const edges = getPolyEdges(poly);
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const e = edges[i];
    // inside 奇偶判定与原公式逐字一致（所有边照常检查）
    if (((e.zi > z) !== (poly[j][1] > z)) && (x < (e.dx * (z - e.zi)) / (poly[j][1] - e.zi) + e.xi)) inside = !inside;
    // 距离剪枝：若 best >= 0 且点到边包围盒距离已 > best，则点到该边任意点距离必 > best（同理会 >= 原 d），跳过 hypot 精算
    if (best >= 0) {
      const ddx = x < e.minX ? e.minX - x : x > e.maxX ? x - e.maxX : 0;
      const ddz = z < e.minZ ? e.minZ - z : z > e.maxZ ? z - e.maxZ : 0;
      if (ddx * ddx + ddz * ddz > best * best) continue;
    }
    let t = ((x - e.xi) * e.dx + (z - e.zi) * e.dz) / e.len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - (e.xi + e.dx * t), z - (e.zi + e.dz * t));
    if (d < best) best = d;
  }
  return inside ? -best : best;
}

export function shapeSdf(shape, x, z) {
  return shape.poly ? polySdf(shape.poly, x, z) : ellipseSdf(shape, x, z);
}

export function ellipseSdf(c, x, z) {
  const r = Math.hypot((x - c.x) / c.rx, (z - c.z) / c.rz);
  return (r - 1) * Math.min(c.rx, c.rz);
}

/** 台地边缘距离工厂：路线 SDF -> 台地 PADS SDF -> 广场 PLAZAS SDF 依次取最小值（循环顺序与原 4 份内联实现一致）。 */
export function makeEdgeOver(routeList, pads, plazas) {
  return function edgeOver(x, z) {
    let best = 1e9;
    for (const r of routeList) {
      const d = routeSdf(r, x, z);
      if (d < best) best = d;
    }
    for (const p of pads) {
      const d = shapeSdf(p, x, z);
      if (d < best) best = d;
    }
    for (const p of plazas) {
      const d = shapeSdf(p, x, z);
      if (d < best) best = d;
    }
    return best;
  };
}

/** 沿路摆东西：side=-1/+1 是路的左侧/右侧，inset 是从路边往里收多少米。 */
export function placeOnRoute(route, { t, z, side = 1, inset = 1.5 }) {
  const f = z != null ? routeFrameAtZ(route, z) : routeFrameAt(route, t ?? 0);
  const off = Math.max(0.1, f.half - inset);
  const ox = f.nx * side;
  const oz = f.nz * side;
  return {
    x: f.x + ox * off,
    z: f.z + oz * off,
    yaw: Math.atan2(-ox, -oz),
    frame: f,
    ox,
    oz,
    off,
  };
}

/** 横跨路面的一条绳（灯串/纸串）两端。 */
export function lineAcross(route, { t, z, inset = 0.45 }) {
  const f = z != null ? routeFrameAtZ(route, z) : routeFrameAt(route, t ?? 0);
  const span = Math.max(0.7, f.half - inset);
  return {
    x1: f.x - f.nx * span,
    z1: f.z - f.nz * span,
    x2: f.x + f.nx * span,
    z2: f.z + f.nz * span,
  };
}

/** 路上某点的暖光位置。 */
export function lightOnRoute(route, spec) {
  const f = spec.z != null ? routeFrameAtZ(route, spec.z) : routeFrameAt(route, spec.t ?? 0);
  return { x: f.x, z: f.z, y: spec.y, intensity: spec.intensity ?? 4.6, distance: spec.distance ?? 13 };
}

/** 一条路两头若有广场/院子，就只在离开广场之后才装栏杆，免得栏杆横进广场。 */
export function railTrimFor(route, shapes) {
  const inside = (t) => {
    const f = routeFrameAt(route, t);
    return shapes.some((s) => ellipseSdf(s, f.x, f.z) <= 0.1);
  };
  let a = 0;
  for (let t = 0; t <= 0.5; t += 0.005) {
    if (!inside(t)) { a = t; break; }
    a = t;
  }
  let b = 1;
  for (let t = 1; t >= 0.5; t -= 0.005) {
    if (!inside(t)) { b = t; break; }
    b = t;
  }
  return [Math.min(0.45, Math.max(0, a + 0.002)), Math.max(0.55, Math.min(1, b - 0.002))];
}

/** 找到离 (x,z) 最近的一条路（沿路采样）以及距离。 */
export function nearestRoutePoint(routes, x, z) {
  let best = null;
  for (const route of routes) {
    const steps = Math.max(12, Math.ceil(route.total / 1.2));
    for (let i = 0; i <= steps; i++) {
      const f = routeFrameAt(route, i / steps);
      const d = Math.hypot(f.x - x, f.z - z);
      if (!best || d < best.dist) best = { x: f.x, z: f.z, dist: d };
    }
  }
  return best;
}

/**
 * 房子大门（模型 +Z）尽量朝着最近的街/路；附近没有路就大门朝南（yaw 0）。
 */
export function yawToFaceRoute(routes, x, z, { maxDist = 28, fallback = 0 } = {}) {
  const p = nearestRoutePoint(routes, x, z);
  if (!p || p.dist > maxDist || p.dist < 0.3) return fallback;
  return Math.atan2(p.x - x, p.z - z);
}

/** 牌坊的四根柱子碰撞盒（按模型实际柱位）。 */
export function paifangPostBoxes(arches) {
  const out = [];
  for (const a of arches || []) {
    const sc = a.scale ?? 0.95;
    const c = Math.cos(a.yaw || 0);
    const s = Math.sin(a.yaw || 0);
    for (const lx of [-3.05, -1.35, 1.35, 3.05]) {
      out.push({ x: a.x + c * lx * sc, z: a.z - s * lx * sc, yaw: a.yaw || 0, hw: 0.3 * sc, hd: 0.24 * sc });
    }
  }
  return out;
}


/** 把圆（玩家）从椭圆水池里推出去。 */
export function pushOutOfEllipse(pond, px, pz, radius) {
  const dx = (px - pond.x) / pond.rx;
  const dz = (pz - pond.z) / pond.rz;
  const r = Math.hypot(dx, dz);
  const edge = 1.06 + radius / Math.min(pond.rx, pond.rz);
  if (r >= edge) return { x: px, z: pz, nx: 0, nz: 0, hit: false };
  if (r < 1e-4) {
    return { x: pond.x, z: pond.z + pond.rz * edge, nx: 0, nz: 1, hit: true };
  }
  const k = edge / r;
  return {
    x: pond.x + dx * pond.rx * k,
    z: pond.z + dz * pond.rz * k,
    nx: dx / r,
    nz: dz / r,
    hit: true,
  };
}
