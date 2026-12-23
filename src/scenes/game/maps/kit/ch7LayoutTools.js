import { routeFrameAtZ } from './ch5Network';
import { CH7_MODEL_SIZE } from './ch7Models';

/** 纯数据工具：摆放、墙段、路障与碰撞盒共用一份坐标，测试可直接在 Node 里验。 */

export function prop(model, x, z, yaw = 0, scale = 1, tint = 1, extra = {}) {
  return { model, x, z, yaw, scale, tint, ...extra };
}

export function placeBeside(route, { z, side = 1, setback = 8 }) {
  const f = routeFrameAtZ(route, z);
  const ox = f.nx * side;
  const oz = f.nz * side;
  return {
    x: f.x + ox * setback,
    z: f.z + oz * setback,
    yaw: Math.atan2(-ox, -oz),
    ox,
    oz,
    frame: f,
  };
}

export function buildingBox(item, fill = 0.9) {
  const dim = CH7_MODEL_SIZE[item.model];
  const sx = Array.isArray(item.scale) ? item.scale[0] : item.scale ?? 1;
  const sz = Array.isArray(item.scale) ? item.scale[2] : item.scale ?? 1;
  return {
    x: item.x,
    z: item.z,
    yaw: item.yaw || 0,
    hw: dim[0] * sx * 0.5 * fill,
    hd: dim[2] * sz * 0.5 * fill,
  };
}

export function building(model, x, z, scale = 1, yaw = 0, tint = 0.9, fill = 0.88) {
  const item = prop(model, x, z, yaw, scale, tint);
  return { item, box: buildingBox(item, fill) };
}

/** 沿路两侧放铺面：setback 是房子中心离路心的距离。 */
export function shopAt(route, z, side, model, scale = 0.9, setback = 8, tint = 0.88, fill = 0.88) {
  const p = placeBeside(route, { z, side, setback });
  return building(model, p.x, p.z, scale, p.yaw, tint, fill);
}

/**
 * 一段连续围墙：按节展开成实例，碰撞合成一条 OBB（不会在接缝处卡人）。
 * yaw 与 pushCircleOBBs 一致：局部 X 沿墙走向。
 */
export function wallRun(x1, z1, x2, z2, { kind = 'dobei', scale = 1, y = null, tint = null, gap = 0.02 } = {}) {
  if (tint == null) tint = kind === 'dobei' || kind === 'garden' ? 0.34 : kind === 'city' ? 0.56 : kind === 'stoneFence' ? 0.55 : 0.78;
  const modelByKind = { dobei: 'dobeiWall', crypt: 'cryptWall', stone: 'ishigakiWall', city: 'cityWall', stoneFence: 'stoneFence', wood: 'woodenFence', garden: 'gardenWall' };
  const model = modelByKind[kind] || 'dobeiWall';
  const dim = CH7_MODEL_SIZE[model];
  const segW = dim[0] * scale;
  const len = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.max(1, Math.round(len / segW));
  const step = len / n;
  const flip = x2 < x1 || (x2 === x1 && z2 < z1);
  const ax = flip ? x2 : x1;
  const az = flip ? z2 : z1;
  const bx = flip ? x1 : x2;
  const bz = flip ? z1 : z2;
  const dx = (bx - ax) / len;
  const dz = (bz - az) / len;
  // 局部 +X 经绕 Y 旋转后为 (cos yaw, -sin yaw)
  const yaw = Math.atan2(-dz, dx);
  const items = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    items.push(prop(model, x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, yaw, scale, tint, { y, wall: true }));
  }
  const thick = dim[2] * scale;
  const box = {
    x: (x1 + x2) * 0.5,
    z: (z1 + z2) * 0.5,
    yaw,
    hw: Math.max(segW, step * n) * 0.5 + 0.04,
    hd: thick * 0.5 + 0.04,
    tag: 'wall',
  };
  return { items, box, thickness: thick + gap };
}

/** 方过梁石门洞：两边石墩挡人，中间净空宽 span。 */
export function stoneArchSpec(x, z, y, { span = 7, height = 6.5, depth = 2.2, pier = 2.2, yaw = 0, tint = 0.78 } = {}) {
  const off = span * 0.5 + pier * 0.5;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    x, z, y, span, height, depth, pier, yaw, tint,
    piers: [-1, 1].map((sgn) => {
      const lx = sgn * off;
      return { x: x + c * lx, z: z - s * lx, yaw, hw: pier * 0.5, hd: depth * 0.5, tag: 'arch' };
    }),
  };
}

/** 路障：kind = wood / gate / ironDoor / rubble。返回实例与碰撞。 */
export function barrier(kind, x, z, yaw = 0, { width = 3.6, scale = 1, y = null, tint = null, seed = 1 } = {}) {
  if (tint == null) tint = kind === 'wood' ? 0.6 : 0.85;
  const items = [];
  const boxes = [];
  if (kind === 'wood') {
    const model = 'fieldBarricade';
    const segW = 2.0 * scale;
    const n = Math.max(1, Math.round(width / segW));
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (let i = 0; i < n; i++) {
      const lx = ((i + 0.5) / n - 0.5) * width;
      items.push(prop(model, x + c * lx, z - s * lx, yaw, scale, tint, { y, barrier: true }));
    }
    boxes.push({ x, z, yaw, hw: width * 0.5, hd: 0.42 * scale + 0.08, tag: 'barrier' });
  } else if (kind === 'gate' || kind === 'ironDoor') {
    const model = kind === 'gate' ? 'portcullis' : 'ironDoor';
    const segW = (kind === 'gate' ? 2.0 : 1.5) * scale;
    const n = Math.max(1, Math.round(width / segW));
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (let i = 0; i < n; i++) {
      const lx = ((i + 0.5) / n - 0.5) * (n * segW);
      items.push(prop(model, x + c * lx, z - s * lx, yaw, scale, tint, { y, barrier: true }));
    }
    boxes.push({ x, z, yaw, hw: n * segW * 0.5, hd: 0.26 * scale, tag: 'barrier' });
  } else {
    // 塌房碎石封路：中间大石堆 + 一圈落石散块（小石块不单独撞人）。
    items.push(prop('rubbleMound', x, z, yaw, scale, tint, { y, barrier: true }));
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const spread = width * 0.5;
    for (let i = 0; i < 8; i++) {
      const t = ((i * 0.37 + seed * 0.13) % 1 - 0.5) * 2 * spread;
      const off = ((i * 0.53) % 1 - 0.5) * 2.4 * scale;
      const lx = t;
      const lz = off;
      items.push(prop('fallenAshlar', x + c * lx + s * lz, z - s * lx + c * lz, yaw + i * 0.7, scale * (0.85 + (i % 3) * 0.2), tint, { y, scatter: true }));
    }
    boxes.push({ x, z, yaw, hw: Math.min(width * 0.52, 1.45 * scale), hd: 1.15 * scale, tag: 'barrier' });
  }
  return { items, boxes };
}

/**
 * 无名食肆的纯数据骨架：面西（-X）朝街，d 从街往店里递增，u 沿街道方向（世界 Z 相对偏移）。
 * 所有墙与灶台碰撞盒都在这里生成，渲染与碰撞共用。
 */
export function foodShopSpec(frontX = 11.5, centerZ = -6) {
  const boxes = [];
  const props = [];
  const pushWall = (u, d, wu, wd, h) => {
    boxes.push({ x: frontX + d, z: centerZ + u, yaw: 0, hw: wd * 0.5, hd: wu * 0.5, tag: 'food' });
    return { u, d, wu, wd, h };
  };
  const walls = [];
  // 门口四根木柱，中间三个宽口都能进
  for (const u of [-6.0, -2.1, 2.1, 6.0]) {
    boxes.push({ x: frontX + 1.2, z: centerZ + u, yaw: 0, hw: 0.18, hd: 0.18, tag: 'pillar' });
  }
  // 南北两侧山墙（进深 d=1.2..13.5）
  walls.push(pushWall(-6.4, 7.35, 0.36, 12.3, 2.6));
  walls.push(pushWall(6.4, 7.35, 0.36, 12.3, 2.6));
  // 外厅与后厨隔断：正中留 3.6m 宽门洞（世界 z=-7.8..-4.2）
  walls.push(pushWall(-4.1, 8.8, 4.6, 0.35, 2.6));
  walls.push(pushWall(4.1, 8.8, 4.6, 0.35, 2.6));
  // 后墙（d=13.5）：偏南（u=1.2，世界 z=-4.8）留 2.6m 宽后门通柴院
  walls.push(pushWall(-2.95, 13.5, 6.9, 0.4, 2.7));
  walls.push(pushWall(4.75, 13.5, 3.3, 0.4, 2.7));

  // 后厨老灶台：靠北后墙根，灶口朝西（-X）开向厨房空地
  const stove = { u: -3.5, d: 12.1, wu: 2.8, wd: 1.9, h: 1.08 };
  boxes.push({ x: frontX + stove.d, z: centerZ + stove.u, yaw: 0, hw: stove.wd * 0.5, hd: stove.wu * 0.5, tag: 'stove' });

  // 外厅两张主桌（南北对摆，中间留 4m 主过道）+ 北窗下一张“旧客空桌”
  const tables = [
    { u: -3.6, d: 4.2, name: 'tableA' },
    { u: 3.6, d: 4.2, name: 'tableB' },
    { u: -5.0, d: 7.0, name: 'emptyCorner' },
  ];
  const benchDefs = [];
  for (const t of tables) {
    const tx = frontX + t.d;
    const tz = centerZ + t.u;
    // table 模型宽 1.6 沿本地 X、深 0.7 沿本地 Z；转 π/2 后长边沿世界 Z
    props.push(prop('table', tx, tz, Math.PI / 2, 0.95, 0.86));
    boxes.push({ x: tx, z: tz, yaw: Math.PI / 2, hw: 0.76, hd: 0.34, tag: 'table' });
    const offs = t.name === 'emptyCorner' ? [0.95] : [-0.95, 0.95];
    for (const off of offs) {
      const bu = t.u + off;
      const bd = t.d;
      const bx = frontX + bd;
      const bz = centerZ + bu;
      props.push(prop('bench', bx, bz, Math.PI / 2, 0.95, 0.58));
      benchDefs.push({ u: bu, d: bd, x: bx, z: bz });
      boxes.push({ x: bx, z: bz, yaw: Math.PI / 2, hw: 0.68, hd: 0.24, tag: 'bench' });
    }
    // 桌上粗碗与小汤罐（桌高 0.76*0.95 ≈ 0.72）
    props.push(prop('crockery', tx + 0.05, tz + 0.24, 0.4 + t.d, 1.1, 0.95, { lift: 0.73 }));
    if (t.name !== 'emptyCorner') props.push(prop('soupPot', tx - 0.12, tz - 0.28, 0, 0.62, 1, { lift: 0.73 }));
  }

  // 后厨案台（靠厨房南隔墙根）、水桶与陶坛
  const kx = frontX + 10.4;
  const kz = centerZ + 4.4;
  props.push(prop('table', kx, kz, Math.PI / 2, 0.95, 0.88));
  boxes.push({ x: kx, z: kz, yaw: Math.PI / 2, hw: 0.74, hd: 0.34, tag: 'kitchenTable' });
  props.push(prop('crockery', kx, kz + 0.18, 1.2, 1.15, 1, { lift: 0.73 }));
  props.push(prop('bucket', frontX + 12.6, centerZ + 5.5, 0.4, 1.1, 0.9));
  props.push(prop('clayPot', frontX + 12.7, centerZ + 4.7, 0.2, 1.25, 0.9));
  props.push(prop('clayPot', frontX + 12.3, centerZ + 5.8, -0.2, 1.0, 0.86));

  return {
    frontX,
    centerZ,
    boxes,
    walls,
    props,
    tables,
    stove,
    benchDefs,
    stoveWorld: { x: frontX + stove.d, z: centerZ + stove.u },
    stoveFront: { x: frontX + stove.d - stove.wd * 0.5 - 0.7, z: centerZ + stove.u },
    doorMain: { x: frontX + 8.8, z: centerZ },
    doorBack: { x: frontX + 13.5, z: centerZ + 1.2 },
    emptyTableWorld: { x: frontX + 7.0, z: centerZ - 5.0 },
  };
}

/** 小圆圈碰撞推挤（水井、石灯、大陶罐等）。 */
export function pushCirclesRaw(px, pz, radius, circles) {
  let x = px;
  let z = pz;
  let nx = 0;
  let nz = 0;
  let hit = false;
  for (const c of circles) {
    const dx = x - c.x;
    const dz = z - c.z;
    const min = c.r + radius;
    const d = Math.hypot(dx, dz);
    if (d >= min) continue;
    if (d < 1e-4) {
      x += min;
      nx = 1;
      nz = 0;
      hit = true;
      continue;
    }
    const k = (min - d) / d;
    x += dx * k;
    z += dz * k;
    nx = dx / d;
    nz = dz / d;
    hit = true;
  }
  return { x, z, nx, nz, hit };
}

export function pointInOBB(px, pz, b, margin = 0) {
  const c = Math.cos(b.yaw || 0);
  const s = Math.sin(b.yaw || 0);
  const dx = px - b.x;
  const dz = pz - b.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= b.hw + margin && Math.abs(lz) <= b.hd + margin;
}

/**
 * 沿街边界自动补墙：只在“不在别的路/院里、也不压房子”的外沿补连续墙体，
 * 路口与巷口自然留空。返回实例与合并碰撞。
 */
export function fillBoundaryWalls({
  routes, walkSdf, buildingBoxes = [], avoid = [],
  margin = 0.5, step = 1.35, kind = 'dobei', scale = 0.96, y = null, tint = 0.34,
}) {
  const inBuilding = (x, z, m = 0.4) => buildingBoxes.some((b) => pointInOBB(x, z, b, m));
  const inAvoid = (x, z) => avoid.some((a) => Math.hypot(x - a.x, z - a.z) < (a.r ?? 1.5));
  const items = [];
  const boxes = [];

  const flush = (pts, wallKind) => {
    if (pts.length < 2) return;
    // 长段拆成约 9m 的小段，贴合弯道
    let start = 0;
    while (start < pts.length - 1) {
      let end = start + 1;
      while (end < pts.length - 1 && end - start < 7 && Math.hypot(pts[end + 1].x - pts[start].x, pts[end + 1].z - pts[start].z) < 10) end++;
      const a = pts[start];
      const b = pts[end];
      if (Math.hypot(b.x - a.x, b.z - a.z) > 1.1) {
        const w = wallRun(a.x, a.z, b.x, b.z, { kind: wallKind, scale, y, tint });
        items.push(...w.items);
        boxes.push(w.box);
      }
      start = end;
    }
  };

  for (const route of routes) {
    const steps = Math.max(2, Math.ceil(route.total / step));
    for (const side of [-1, 1]) {
      let run = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        // 按 t 找最近 frame（等距采样近似即可，墙段只用中心与方向）
        const idx = Math.min(route.points.length - 1, Math.floor(t * (route.points.length - 1)));
        const p0 = route.points[Math.max(0, idx - 1)];
        const p1 = route.points[Math.min(route.points.length - 1, idx + 1)];
        const target = route.points[idx];
        // 用 cum 插值出精确 frame
        let acc = 0;
        let f = { x: target[0], z: target[1], half: target[2], nx: 1, nz: 0 };
        const goal = t * route.total;
        for (let k = 0; k < route.cum.length - 1; k++) {
          const d = route.cum[k + 1] - route.cum[k];
          if (acc + d >= goal) {
            const u = d > 0 ? (goal - acc) / d : 0;
            const a = route.points[k];
            const b = route.points[k + 1];
            const dx = b[0] - a[0];
            const dz = b[1] - a[1];
            const len = Math.hypot(dx, dz) || 1;
            f = { x: a[0] + dx * u, z: a[1] + dz * u, half: a[2] + (b[2] - a[2]) * u, nx: -dz / len, nz: dx / len };
            break;
          }
          acc += d;
        }
        const cx = f.x + f.nx * side * (f.half + margin);
        const cz = f.z + f.nz * side * (f.half + margin);
        const ok = walkSdf(cx, cz) > 0.12 && !inBuilding(cx, cz, 0.55) && !inAvoid(cx, cz);
        if (ok) run.push({ x: cx, z: cz });
        else {
          flush(run, kind);
          run = [];
        }
        void p0;
        void p1;
      }
      flush(run, kind);
    }
  }
  return { items, boxes };
}

/** 给院落椭圆外沿补围墙，连接巷道的缺口自动留空。 */
export function ringBoundaryWall(cx, cz, rx, rz, {
  walkSdf, buildingBoxes = [], avoid = [], kind = 'dobei', scale = 0.96, y = null, offset = 0.45, tint = 0.34,
}) {
  const inBuilding = (x, z, m = 0.4) => buildingBoxes.some((b) => pointInOBB(x, z, b, m));
  const inAvoid = (x, z) => avoid.some((a) => Math.hypot(x - a.x, z - a.z) < (a.r ?? 1.5));
  const n = 64;
  const items = [];
  const boxes = [];
  let run = [];
  const flush = () => {
    if (run.length >= 2) {
      for (let s = 0; s < run.length - 1; s += 5) {
        const a = run[s];
        const b = run[Math.min(run.length - 1, s + 5)];
        if (Math.hypot(b.x - a.x, b.z - a.z) > 0.6) {
          const w = wallRun(a.x, a.z, b.x, b.z, { kind, scale, y, tint });
          items.push(...w.items);
          boxes.push(w.box);
        }
      }
    }
    run = [];
  };
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = cx + Math.cos(a) * (rx + offset);
    const z = cz + Math.sin(a) * (rz + offset);
    const ok = walkSdf(x, z) > 0.05 && !inBuilding(x, z, 0.4) && !inAvoid(x, z);
    if (ok) run.push({ x, z });
    else flush();
  }
  flush();
  return { items, boxes };
}

/** 房子地基范围的 SDF（外扩 pad 米，内部为负），给地形找平坦建筑用地，避免山体从房子里长出来。 */
export function obbPadSdf(x, z, b, pad = 1.2) {
  const c = Math.cos(b.yaw || 0);
  const s = Math.sin(b.yaw || 0);
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = Math.abs(dx * c - dz * s) - (b.hw + pad);
  const lz = Math.abs(dx * s + dz * c) - (b.hd + pad);
  const ox = Math.max(lx, 0);
  const oz = Math.max(lz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(lx, lz), 0);
}
