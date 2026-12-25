/**
 * 第九程《抉择》三张夜图共享纯工具（SDF 地块、连续边界院墙、鬼怪刷新与碰撞工厂）。
 * 不 import three / React；不依赖 ch8 模块，保持第九程自包含。
 */
import { valueNoise2 } from '../../../lib/math/noise';
import { makeMonsterState } from '../monsters/pack';

export function boxShape(cx, cz, hx, hz, y, r = 2.0) {
  return { kind: 'box', cx, cz, hx, hz, r, y };
}
export function capShape(ax, az, bx, bz, half, ya, yb = ya) {
  return { kind: 'cap', ax, az, bx, bz, half, ya, yb };
}

function sdBox(x, z, cx, cz, hx, hz, r) {
  const qx = Math.abs(x - cx) - (hx - r);
  const qz = Math.abs(z - cz) - (hz - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

export function segmentProject(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
  return { t, px: ax + dx * t, pz: az + dz * t, dist: Math.hypot(x - (ax + dx * t), z - (az + dz * t)) };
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

/** 构建 SDF 与高度场（外圈向山岩坡下沉，无白边平切） */
export function makeSdfAndHeight(shapes, seed = 500) {
  function walkSdf(x, z) {
    let best = 1e9;
    for (let i = 0; i < shapes.length; i++) {
      const d = shapeSdf(shapes[i], x, z);
      if (d < best) best = d;
    }
    return best;
  }
  function rawWalkHeight(x, z) {
    let dMin = 1e9;
    for (let i = 0; i < shapes.length; i++) {
      const d = shapeSdf(shapes[i], x, z);
      if (d < dMin) dMin = d;
    }
    let wSum = 0, hSum = 0;
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      const d = shapeSdf(s, x, z);
      if (d > dMin + 2.0) continue;
      const w = Math.exp(-Math.max(0, d - dMin) * 1.6);
      wSum += w;
      hSum += shapeHeight(s, x, z) * w;
    }
    return wSum > 0 ? hSum / wSum : 0.5;
  }
  function heightAt(x, z) {
    const over = walkSdf(x, z);
    const base = rawWalkHeight(x, z);
    const n = (valueNoise2(x * 0.45, z * 0.45, seed) - 0.5) * 0.03;
    const t = Math.max(0, Math.min(1, (over + 0.6) / 3.4));
    const s = t * t * (3 - 2 * t);
    const outer = -3.2 + (valueNoise2(x * 0.2, z * 0.2, 55) - 0.5) * 0.5;
    const hWalk = base + n * (1 - s);
    return hWalk + (outer - hWalk) * s;
  }
  return { walkSdf, rawWalkHeight, heightAt };
}

/** 沿可走域边界在 walkSdf ∈ [0.85, 2.2] 生成连续青石院墙盒（模型与碰撞 1:1 同源）。 */
export function buildWallBoxesForSdf(walkSdf, cell = 1.5) {
  const marked = new Map();
  for (let iz = -26; iz <= 26; iz++) {
    for (let ix = -26; ix <= 26; ix++) {
      const x = ix * cell;
      const z = iz * cell;
      const d = walkSdf(x, z);
      if (d >= 0.85 && d <= 2.2) marked.set(`${ix},${iz}`, { ix, iz });
    }
  }
  const byRow = new Map();
  for (const c of marked.values()) {
    if (!byRow.has(c.iz)) byRow.set(c.iz, []);
    byRow.get(c.iz).push(c);
  }
  const rows = [...byRow.keys()].sort((a, b) => a - b);
  const boxes = [];
  for (const iz of rows) {
    const list = byRow.get(iz).sort((a, b) => a.ix - b.ix);
    let start = null, prev = null;
    const flush = () => {
      if (!start || !prev) return;
      for (let a = start.ix; a <= prev.ix; a += 4) {
        const b = Math.min(prev.ix, a + 3);
        boxes.push({
          x: ((a + b) * 0.5) * cell,
          z: iz * cell,
          hw: ((b - a + 1) * cell) * 0.5 + 0.04,
          hd: cell * 0.5,
          yaw: 0,
          h: 1.25,
        });
      }
      start = null;
    };
    for (const c of list) {
      if (prev && c.ix !== prev.ix + 1) flush();
      if (!start) start = c;
      prev = c;
    }
    flush();
  }
  return boxes;
}

export function makePerimeterRocksAndPines(walkSdf, seedOffset = 0) {
  // 生成外圈装饰山石与老松摆放坐标（全在 walkSdf > 3.6 不可走外圈，不碰玩家与主线）
  const items = [];
  for (let i = 0; i < 36; i++) {
    const a = ((i + 0.3 * (seedOffset % 7)) / 36) * Math.PI * 2;
    let r = 24;
    for (; r < 50; r += 0.5) {
      if (walkSdf(Math.cos(a) * r, Math.sin(a) * r) > 3.6) break;
    }
    const wx = Math.cos(a) * r, wz = Math.sin(a) * r;
    items.push({ type: 'rock', x: wx, z: wz, yaw: a * 2.3, s: 2.0 + (i % 3) * 0.4 });
    if (i % 2 === 0) {
      const a2 = a + 0.05;
      const px = Math.cos(a2) * (r + 5.5), pz = Math.sin(a2) * (r + 5.5);
      items.push({ type: 'pine', x: px, z: pz, yaw: a * 1.7, s: 0.9 + (i % 4) * 0.1 });
    }
    if (i % 3 === 0) {
      const gx = Math.cos(a + 0.025) * (r + 1.8), gz = Math.sin(a + 0.025) * (r + 1.8);
      items.push({ type: 'wall', x: gx, z: gz, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), s: 1.45 });
    }
  }
  return items;
}

/** 边缘可刷鬼怪（复用血海骨骼怪，带 zone 拴在外围台、死后重生供练级） */
export function makeCh9Monster(kind, x, z, zone, id) {
  const m = makeMonsterState(id, kind, x, z, 0);
  m.zone = zone;
  m.noRespawn = false; // 用户要求：外围放少量可刷鬼怪练级
  m.hold = false;
  return m;
}
