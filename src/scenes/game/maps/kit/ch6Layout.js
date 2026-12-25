import { CH6_MODEL_SIZE, TINT, item, poleCenter } from './ch6Assets';
/**
 * 第六章天都观几张图的布景公用算法：白墙成排、月洞门墙、沿弧摆石栏。
 * 只算位置和朝向，不碰 three，也不认识某一张图。
 */

/** 白墙/院墙模型的尺寸（按 public/models/ch6 里的实际包围盒，单位米）。 */
export const WALL_SPECS = {
  earthenTempleWall: { hw: 2.0, hd: 0.47, h: 2.6 },
  dobeiPlasterWall: { hw: 1.0, hd: 0.33, h: 2.0 },
  chineseGardenWall: { hw: 1.5, hd: 0.38, h: 2.95 },
};

/** 墙沿本地 +X 方向摆；yaw 让本地 +X 指向 (bx-ax, bz-az)。 */
export function wallRun(id, ax, az, bx, bz, { scale = 1 } = {}) {
  const spec = WALL_SPECS[id];
  if (!spec) return [];
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return [];
  const seg = spec.hw * 2 * scale * 0.985;
  const n = Math.max(1, Math.ceil(len / seg));
  const yaw = Math.atan2(-dz, dx);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out.push({ id, x: ax + dx * t, z: az + dz * t, yaw, scale });
  }
  return out;
}

/** 沿椭圆弧摆一排墙（用每小段弦来摆，留下缺口就传不连续的角度区间）。 */
export function arcWalls(id, cx, cz, rx, rz, a0, a1, { scale = 1, step = 3.6 } = {}) {
  const spec = WALL_SPECS[id];
  if (!spec) return [];
  const mid = (a0 + a1) / 2;
  const arcLen = Math.abs(a1 - a0) * ((rx + rz) / 2);
  const n = Math.max(1, Math.round(arcLen / (step * scale)));
  const out = [];
  for (let i = 0; i < n; i++) {
    const t0 = a0 + ((a1 - a0) * i) / n;
    const t1 = a0 + ((a1 - a0) * (i + 1)) / n;
    const x0 = cx + Math.cos(t0) * rx;
    const z0 = cz + Math.sin(t0) * rz;
    const x1 = cx + Math.cos(t1) * rx;
    const z1 = cz + Math.sin(t1) * rz;
    const seg = Math.hypot(x1 - x0, z1 - z0);
    const s = scale * Math.max(0.7, Math.min(1.18, seg / (spec.hw * 2)));
    out.push({
      id,
      x: (x0 + x1) / 2,
      z: (z0 + z1) / 2,
      yaw: Math.atan2(-(z1 - z0), x1 - x0),
      scale: s,
    });
  }
  return out;
}

/** 每段墙转成挡人的 OBB（朝向跟墙一致）。 */
export function wallBoxes(walls) {
  const out = [];
  for (const w of walls || []) {
    const spec = WALL_SPECS[w.id];
    if (!spec) continue;
    const s = w.scale ?? 1;
    out.push({ x: w.x, z: w.z, yaw: w.yaw, hw: spec.hw * s + 0.04, hd: spec.hd * s + 0.04 });
  }
  return out;
}

/** 椭圆一圈的角度采样，方便摆石栏、石灯、树。 */
export function ringPoses(cx, cz, rx, rz, count, a0 = 0, a1 = Math.PI * 2) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / count;
    const x = cx + Math.cos(a) * rx;
    const z = cz + Math.sin(a) * rz;
    const tx = -Math.sin(a) * rx;
    const tz = Math.cos(a) * rz;
    out.push({
      a,
      x,
      z,
      yaw: Math.atan2(tx, tz), // 面朝圆心
      tangentYaw: Math.atan2(-tz, tx),
    });
  }
  return out;
}

/** 月洞门两侧的墙：门洞宽 opening，墙沿本地 X，两侧各留出实体墙。 */
export function moonGateSides(id, x, z, yaw, opening, width, { scale = 1 } = {}) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // 本地 +X 换算到世界（three 的 rotation.y：x' = c*x + s*z, z' = -s*x + c*z）
  const ax = c * 1 + s * 0;
  const az = -s * 1 + c * 0;
  const half = width / 2;
  const edge = opening / 2;
  const left = wallRun(id, x - ax * half, z - az * half, x - ax * edge, z - az * edge, { scale });
  const right = wallRun(id, x + ax * edge, z + az * edge, x + ax * half, z + az * half, { scale });
  return [...left, ...right];
}

/* =====================================================================
 * 第六章建模升级版：实例 model 目录（CH6_MODELS）与碰撞盒同源工具。
 * 全部纯数据，不碰 three；yaw 与 pushCircleOBBs / boxPart 完全一致：
 * 局部 (lx, lz) 对应世界 (x + c*lx + s*lz, z - s*lx + c*lz)。
 * ===================================================================== */

/** 点到线段的带宽度 SDF（内部为负），用于给墙根地形找平。 */
export function segStripSdf(ax, az, bx, bz, halfW, x, z) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t)) - halfW;
}

export function wallStripsSdf(strips, x, z) {
  let best = 1e9;
  for (const s of strips || []) {
    const d = segStripSdf(s.ax, s.az, s.bx, s.bz, s.w, x, z);
    if (d < best) best = d;
  }
  return best;
}

/**
 * 一段连续院墙（Polyfork 白墙青瓦 GLB 实例），返回展开实例、合并碰撞 OBB、地形找平条带。
 * bodyHd：墙体砖石本身半厚（不含挑檐！），确保碰撞贴墙面、不挡墙前空气。
 */
export function ch6WallRun(ax, az, bx, bz, {
  model = 'gardenWindowWall', scale = 1, tint = TINT.wall, bodyHd = 0.27, y = null, tag = 'wall',
} = {}) {
  const dim = CH6_MODEL_SIZE[model];
  const segW = dim[0] * scale;
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.3 || !dim) return { items: [], box: null, strip: null };
  const n = Math.max(1, Math.ceil(len / segW));
  const yaw = Math.atan2(-dz, dx);
  const items = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    items.push(item(model, ax + dx * t, az + dz * t, yaw, scale, tint, y != null ? { y } : {}));
  }
  const box = {
    x: (ax + bx) * 0.5,
    z: (az + bz) * 0.5,
    yaw,
    hw: len * 0.5 + 0.03,
    hd: bodyHd * scale,
    tag,
  };
  const strip = { ax, az, bx, bz, w: Math.max(1.0, bodyHd * scale * 2 + 0.9) };
  return { items, box, strip };
}

/** 多段墙线合并为一个结果。 */
export function combineWalls(runs) {
  const items = [];
  const boxes = [];
  const strips = [];
  for (const r of runs) {
    items.push(...r.items);
    if (r.box) boxes.push(r.box);
    if (r.strip) strips.push(r.strip);
  }
  return { items, boxes, strips };
}

/**
 * 石栏 / 木栏连续段：返回实例与匹配碰撞盒（石栏 4m、木栏 2m 按真实节距拼，不出隐形缝）。
 */
export function ch6FenceRun(ax, az, bx, bz, { model = 'stoneFence', scale = 1, hd = 0.15, tint = TINT.stone, y = null } = {}) {
  const dim = CH6_MODEL_SIZE[model];
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.4 || !dim) return { items: [], boxes: [] };
  const segW = dim[0] * scale * 0.985;
  const n = Math.max(1, Math.ceil(len / segW));
  const yaw = Math.atan2(-dz, dx);
  const items = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    items.push(item(model, ax + dx * t, az + dz * t, yaw, scale, tint, y != null ? { y } : {}));
  }
  return {
    items,
    boxes: [{ x: (ax + bx) * 0.5, z: (az + bz) * 0.5, yaw, hw: len * 0.5, hd, tag: 'fence' }],
  };
}

/**
 * 沿路外沿（崖边）摆看得见的护栏，并把护栏碰撞算进去：
 * - 只在该点「外侧确实掉下崖/离开可走面」、且「不是通往另一条支路/广场的路口」时摆；
 * - 留 skip(x, z) 排除山口、门洞、观景台视野口；
 * - 护栏摆在路沿往里 0.1m，玩家先碰到栏杆，绝不会先撞到看不见的 edgeOver 边界。
 */
export function rimGuards({ routes, walkSdf, kind = 'stone', scale = 0.84, skip = null, seed = 7, yAt = null, sink = 0.12 }) {
  const items = [];
  const boxes = [];
  const model = kind === 'wood' ? 'woodenFence' : 'stoneFence';
  const panelW = CH6_MODEL_SIZE[model][0] * scale * 0.97;
  const hd = 0.16 * scale + 0.02;

  const boxOk = (box) => {
    // 碰撞盒内部所有采样点都必须在可走区之外（walkSdf > 0.05），从几何上保证绝不压路、不挡岔口！
    const c = Math.cos(box.yaw);
    const s = Math.sin(box.yaw);
    for (let lx = -box.hw; lx <= box.hw + 1e-6; lx += Math.max(0.25, box.hw / 2)) {
      for (let lz = -box.hd - 0.12; lz <= box.hd + 0.12; lz += Math.max(0.2, box.hd)) {
        const px = box.x + c * lx + s * lz;
        const pz = box.z - s * lx + c * lz;
        if (walkSdf(px, pz) < 0.05) return false;
      }
    }
    if (skip) {
      for (let lx = -box.hw; lx <= box.hw + 1e-6; lx += Math.max(0.3, box.hw)) {
        const px = box.x + c * lx;
        const pz = box.z - s * lx;
        if (skip(px, pz)) return false;
      }
    }
    return true;
  };

  const overlapsExisting = (box) => boxes.some((b) => {
    // 粗略中心距去重，同侧连续段不叠
    return Math.hypot(b.x - box.x, b.z - box.z) < (Math.min(b.hw, box.hw) * 0.7);
  });

  for (const route of routes) {
    const step = 0.9;
    const n = Math.max(2, Math.ceil(route.total / step));
    for (const side of [-1, 1]) {
      let prevBox = null;
      for (let i = 0; i <= n; i++) {
        const goal = (i / n) * route.total;
        let x = 0; let z = 0; let half = route.points[0][2]; let tx = 1; let tz = 0;
        let acc = 0;
        for (let k = 0; k < route.points.length - 1; k++) {
          const a = route.points[k];
          const b = route.points[k + 1];
          const d = route.cum[k + 1] - route.cum[k];
          if (acc + d >= goal || k === route.points.length - 2) {
            const u = d > 0 ? Math.max(0, Math.min(1, (goal - acc) / d)) : 0;
            x = a[0] + (b[0] - a[0]) * u;
            z = a[1] + (b[1] - a[1]) * u;
            half = a[2] + (b[2] - a[2]) * u;
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            tx = (b[0] - a[0]) / l;
            tz = (b[1] - a[1]) / l;
            break;
          }
          acc += d;
        }
        const nx = -tz * side;
        const nz = tx * side;
        // 沿外法线找可走边界（walkSdf 从负变正处）
        let edgeOff = Math.max(0.6, half - 0.6);
        for (let s = 0; s < 40; s++) {
          if (walkSdf(x + nx * (edgeOff + 0.2), z + nz * (edgeOff + 0.2)) > 0.02) break;
          edgeOff += 0.2;
        }
        const px = x + nx * (edgeOff + 0.26);
        const pz = z + nz * (edgeOff + 0.26);
        const yaw = Math.atan2(-tz, tx);
        // 跳转角很大的位置（弯道内侧由相邻段覆盖）
        if (prevBox) {
          const c1 = Math.cos(prevBox.yaw) * Math.cos(yaw) + Math.sin(prevBox.yaw) * Math.sin(yaw);
          if (c1 < 0.86) { prevBox = null; continue; }
        }
        const box = { x: px, z: pz, yaw, hw: panelW * 0.5, hd, tag: 'rail' };
        if (!boxOk(box) || overlapsExisting(box)) { prevBox = null; continue; }
        items.push(item(model, px, pz, yaw, scale, TINT.stone, yAt ? { y: yAt(px, pz) - sink } : {}));
        boxes.push(box);
        prevBox = box;
      }
    }
  }
  void seed;
  return { items, boxes };
}

/** 沿椭圆台地边沿摆一圈石栏，留指定角度缺口（上下石阶口），碰撞段与每段栏杆严格同位。 */
export function ellipseRail(cx, cz, rx, rz, { gaps = [], gapHalf = 0.22, model = 'stoneFence', scale = 0.84, tint = TINT.stone, skip = null } = {}) {
  const items = [];
  const boxes = [];
  const n = 120;
  const panelLen = CH6_MODEL_SIZE[model][0] * scale * 0.96;
  const inGap = (a) => gaps.some((g) => {
    let raw = Math.abs(a - g) % (Math.PI * 2);
    if (raw > Math.PI) raw = Math.PI * 2 - raw;
    return raw < gapHalf;
  });
  let run = [];
  const flush = () => {
    let s = 0;
    while (s < run.length - 1) {
      let e = s + 1;
      let d = Math.hypot(run[e].x - run[s].x, run[e].z - run[s].z);
      while (e < run.length - 1 && d < panelLen * 0.72) {
        e += 1;
        d = Math.hypot(run[e].x - run[s].x, run[e].z - run[s].z);
      }
      const a = run[s];
      const b = run[e];
      if (d > 0.6) {
        const midYaw = Math.atan2(-(b.z - a.z), b.x - a.x);
        const segLen = d;
        const nSeg = Math.max(1, Math.ceil(segLen / (CH6_MODEL_SIZE[model][0] * scale)));
        for (let i = 0; i < nSeg; i++) {
          const t = (i + 0.5) / nSeg;
          items.push(item(model, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, midYaw, scale, tint));
        }
        boxes.push({ x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5, yaw: midYaw, hw: segLen * 0.5, hd: 0.17, tag: 'rail' });
      }
      s = e;
    }
    run = [];
  };
  for (let i = 0; i <= n; i++) {
    const a = ((i % n) / n) * Math.PI * 2;
    const p = { x: cx + Math.cos(a) * rx, z: cz + Math.sin(a) * rz };
    if (inGap(a) || (skip && skip(p.x, p.z))) flush();
    else run.push(p);
  }
  flush();
  return { items, boxes };
}

/** 矩形 SDF（内部为负）。 */
export function rectSdf(x, z, minX, maxX, minZ, maxZ) {
  const dx = Math.max(minX - x, x - maxX);
  const dz = Math.max(minZ - z, z - maxZ);
  const ox = Math.max(dx, 0);
  const oz = Math.max(dz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(dx, dz), 0);
}

export function localXZ(cx, cz, yaw, lx, lz) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [cx + c * lx + s * lz, cz - s * lx + c * lz];
}

export function localOBB(cx, cz, yaw, lx, lz, hw, hd, tag = 'prop') {
  const [x, z] = localXZ(cx, cz, yaw, lx, lz);
  return { x, z, yaw, hw, hd, tag };
}

export function pointInOBBLocal(x, z, b, margin = 0) {
  const c = Math.cos(b.yaw || 0);
  const s = Math.sin(b.yaw || 0);
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= b.hw + margin && Math.abs(lz) <= b.hd + margin;
}

function segRouteSdf(route, x, z) {
  const P = route.points;
  let best = 1e9;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i];
    const b = P[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    const px = a[0] + dx * t;
    const pz = a[1] + dz * t;
    const half = a[2] + (b[2] - a[2]) * t;
    const d = Math.hypot(x - px, z - pz) - half;
    if (d < best) best = d;
  }
  return best;
}

/**
 * 院落分隔墙自动绕开所有路、广场与建筑：只在不挡路且离路沿有 clear 米间隔的区间落墙。
 * 路口自然形成宽门洞，不会在路中间伸出半截墙挡路或穿模。
 */
export function partitionWallRun(ax, az, bx, bz, {
  model = 'gardenWindowWall', scale = 1.0, bodyHd = 0.27, tint = TINT.wall,
  routes = [], pads = [], avoidBoxes = [], clear = 1.15, minLen = 2.2, padMargin = 0.6, y = null,
} = {}) {
  const total = Math.hypot(bx - ax, bz - az);
  const n = Math.max(2, Math.ceil(total / 0.45));
  const blocked = (x, z) => {
    for (const r of routes) if (segRouteSdf(r, x, z) < clear) return true;
    for (const p of pads) {
      const dx = (x - p.x) / p.rx;
      const dz = (z - p.z) / p.rz;
      if (dx * dx + dz * dz < 1.0 && Math.min(p.rx, p.rz) > 1) {
        // 椭圆广场外扩 padMargin 米近似
        const k = 1 + padMargin / Math.min(p.rx, p.rz);
        if (dx * dx + dz * dz < k * k) return true;
      }
    }
    for (const b of avoidBoxes) if (pointInOBBLocal(x, z, b, clear * 0.75)) return true;
    return false;
  };
  const items = [];
  const boxes = [];
  const strips = [];
  let runStart = null;
  let lastOk = null;
  const flush = () => {
    if (runStart && lastOk) {
      const len = Math.hypot(lastOk.x - runStart.x, lastOk.z - runStart.z);
      if (len >= minLen) {
        const r = ch6WallRun(runStart.x, runStart.z, lastOk.x, lastOk.z, { model, scale, bodyHd, tint, y });
        items.push(...r.items);
        if (r.box) boxes.push(r.box);
        if (r.strip) strips.push(r.strip);
      }
    }
    runStart = null;
    lastOk = null;
  };
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    if (!blocked(x, z)) {
      if (!runStart) runStart = { x, z };
      lastOk = { x, z };
    } else flush();
  }
  flush();
  return { items, boxes, strips };
}

/**
 * 把布局里原来的 kit 竹丛（poleItem('bamboo', ...)）统一分流为村外 BlenderBamboo 摆放项：
 * - 用 poleCenter 反推当初指定的竹根落点（px, pz），与碰撞圆同位；
 * - 原 ALL_INSTANCES 中剔除 model === 'bamboo'，避免新旧两套竹重叠；
 * - 碰撞圆尽量贴合竹丛半径，但绝不因此逼近任何路线中心。
 */
export function splitBlenderBamboo(allInstances, obstacleCircles = [], routes = []) {
  const bamboo = [];
  const instances = [];
  for (const it of allInstances) {
    if (it.model !== 'bamboo') { instances.push(it); continue; }
    const [px, pz] = poleCenter(it);
    const sc = Array.isArray(it.scale) ? it.scale[0] : (it.scale ?? 1);
    const s = Math.max(0.4, Math.min(0.95, sc));
    bamboo.push({ x: +px.toFixed(3), z: +pz.toFixed(3), s: +s.toFixed(3), rot: +(it.yaw || 0).toFixed(3) });
    const c = obstacleCircles.find((cc) => Math.hypot(cc.x - px, cc.z - pz) < 0.06);
    if (c) {
      let wantR = Math.min(1.1, Math.max(c.r, 0.85 * s));
      for (const rt of routes) {
        const dEdge = segRouteSdf(rt, px, pz); // 负值在路内，正值离路沿距离
        if (dEdge < wantR + 0.55) wantR = Math.max(c.r, dEdge - 0.5);
      }
      c.r = +wantR.toFixed(3);
    }
  }
  return { instances, bamboo };
}
