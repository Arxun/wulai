/**
 * 第八程四图共用纯函数工具（不 import three）：SDF 可走域、地形高度、刷怪状态工厂、折线里程投影。
 */
import { valueNoise2 } from '../../../lib/math/noise';
import { smoothstep } from './kit/terrain';
import { makeMonsterState } from '../monsters/pack';

export function sdRoundBox(x, z, cx, cz, hx, hz, r) {
  const qx = Math.abs(x - cx) - (hx - r);
  const qz = Math.abs(z - cz) - (hz - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

export function segmentProject(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
  const px = ax + dx * t;
  const pz = az + dz * t;
  return { t, px, pz, dist: Math.hypot(x - px, z - pz) };
}

export function shapeSdf(s, x, z) {
  if (s.kind === 'box') return sdRoundBox(x, z, s.cx, s.cz, s.hx, s.hz, s.r ?? 1);
  if (s.kind === 'circle') return Math.hypot(x - s.cx, z - s.cz) - s.r;
  return segmentProject(x, z, s.ax, s.az, s.bx, s.bz).dist - s.half;
}

function shapeHeight(s, x, z) {
  if (s.kind === 'cap') return s.ya + (s.yb - s.ya) * segmentProject(x, z, s.ax, s.az, s.bx, s.bz).t;
  return s.y;
}

export function cap(ax, az, bx, bz, half, ya, yb = ya) {
  return { kind: 'cap', ax, az, bx, bz, half, ya, yb };
}

export function box(cx, cz, hx, hz, y, r = 1.6) {
  return { kind: 'box', cx, cz, hx, hz, r, y };
}

export function circle(cx, cz, r, y) {
  return { kind: 'circle', cx, cz, r, y };
}

/** 把折线路径自动转成连续 cap 段（高度随折点插值）。 */
export function capsFromPolyline(pts, half) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    out.push(cap(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], half, pts[i][2], pts[i + 1][2]));
  }
  return out;
}

/** 由 SHAPES 构建统一的 walkSdf 与平滑高度场（外缘缓坡入水）。 */
export function makeShapeField(shapes, { waterY = 0.03, seed = 500, bump = 0.04 } = {}) {
  function walkSdf(x, z) {
    let best = 1e9;
    for (let i = 0; i < shapes.length; i++) {
      const d = shapeSdf(shapes[i], x, z);
      if (d < best) best = d;
    }
    return best;
  }

  function terrainHeight(x, z) {
    const over = walkSdf(x, z);
    let dMin = 1e9;
    for (let i = 0; i < shapes.length; i++) {
      const d = shapeSdf(shapes[i], x, z);
      if (d < dMin) dMin = d;
    }
    let wSum = 0;
    let hSum = 0;
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      const d = shapeSdf(s, x, z);
      if (d > dMin + 2.2) continue;
      const w = Math.exp(-Math.max(0, d - dMin) * 1.5);
      wSum += w;
      hSum += shapeHeight(s, x, z) * w;
    }
    const base = wSum > 0 ? hSum / wSum : 0.5;
    const n = (valueNoise2(x * 0.5, z * 0.5, seed) - 0.5) * bump;
    const s = smoothstep(-0.9, 1.5, over);
    const deepBed = waterY - 1.9;
    return (base + n) * (1 - s) + deepBed * s;
  }

  return { walkSdf, terrainHeight };
}

/** 计算一条折线路径的累计里程表（纯数据）。 */
export function polylineLengths(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  return { cum, total: cum[cum.length - 1] };
}

/** 按里程 s 在折线上取点（含 x,z 与切向 yaw），纯 JS 不分配依赖。 */
export function pointAtS(pts, cum, s, out = {}) {
  const maxS = cum[cum.length - 1];
  const ss = Math.max(0, Math.min(maxS, s));
  let i = 0;
  while (i < cum.length - 2 && cum[i + 1] < ss) i++;
  const span = Math.max(1e-6, cum[i + 1] - cum[i]);
  const t = (ss - cum[i]) / span;
  const ax = pts[i][0];
  const az = pts[i][1];
  const bx = pts[i + 1][0];
  const bz = pts[i + 1][1];
  out.x = ax + (bx - ax) * t;
  out.z = az + (bz - az) * t;
  out.yaw = Math.atan2(bx - ax, bz - az);
  return out;
}

/**
 * 连续里程窗口投影：只在上一次里程 refS 附近 ±window 米内找最近点，
 * 防止盘山「之」字回头弯把下层玩家误判到上层终点里程（防抄近道/跳段）。
 */
export function projectSWindowed(pts, cum, x, z, refS = 0, window = 16) {
  let bestD = Infinity;
  let bestS = refS;
  for (let i = 0; i < pts.length - 1; i++) {
    const s0 = cum[i];
    const s1 = cum[i + 1];
    if (s1 < refS - window || s0 > refS + window) continue;
    const p = segmentProject(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    const sProj = s0 + (s1 - s0) * p.t;
    if (Math.abs(sProj - refS) > window) continue;
    const d = p.dist;
    if (d < bestD) {
      bestD = d;
      bestS = sProj;
    }
  }
  return { s: bestS, dist: bestD };
}

/** 造一只可刷怪（普通怪默认死亡后重生，noRespawn=false；Boss 传 noRespawn=true）。 */
let uidBase = 800;
export function makeRoamingMonster(kind, x, z, zone, { noRespawn = false, id = null } = {}) {
  uidBase += 1;
  const m = makeMonsterState(id ?? uidBase, kind, x, z, 0);
  m.zone = zone || { x0: x - 11, x1: x + 11, z0: z - 11, z1: z + 11 };
  m.noRespawn = Boolean(noRespawn);
  m.hold = false;
  return m;
}


/** 生成悬链线铁索链节（供通用 <ChainLinks> 组件一次 InstancedMesh 绘制）。 */
export function buildChainLinkItems(runs) {
  const out = [];
  for (const run of runs) {
    const approxLen = Math.hypot(run.b[0] - run.a[0], run.b[1] - run.a[1], run.b[2] - run.a[2]) + (run.sag || 0) * 0.6;
    const scale = run.scale ?? 1.5;
    const step = 0.66 * scale;
    const count = Math.max(4, Math.floor(approxLen / step));
    for (let i = 0; i < count; i++) {
      const t0 = i / count;
      const t1 = (i + 1) / count;
      const p = (t) => ({
        x: run.a[0] + (run.b[0] - run.a[0]) * t,
        y: run.a[1] + (run.b[1] - run.a[1]) * t - Math.sin(t * Math.PI) * (run.sag || 0),
        z: run.a[2] + (run.b[2] - run.a[2]) * t,
      });
      const p0 = p(t0);
      const p1 = p(t1);
      out.push({
        x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5, z: (p0.z + p1.z) * 0.5,
        tx: p1.x - p0.x, ty: p1.y - p0.y, tz: p1.z - p0.z,
        roll: i % 2 ? Math.PI * 0.5 : 0, scale,
      });
    }
  }
  return out;
}
