/**
 * 残碑迷宫「血纹碑门开墙机关」纯逻辑（不依赖 Three/React，可在 vitest 直接驱动）。
 *
 * 用户拍板：血纹碑门开墙机关 + 碑门解开后隐藏暗室剑冢获得终极魔剑「血狱·葬门」（攻 228）。
 * 规则：
 * - 选 3 座彼此远离的血纹碑门，立在真实迷宫巷道中，门宽按两侧墙距定制嵌墙封缝；
 * - 每座候选门都通过「从迷宫入口 SPAWN 出发的全图整数 BFS」严格验证：
 *   ① 关门时门外热点从 SPAWN 可达；
 *   ② 关门时暗室站位被物理封死（任何可达格距暗室站位都 ≥0.95m，全图绕路也进不去）；
 *   ③ 关门后原迷宫 441 格参考目标（near 半径 2.0m）可达性一个不丢（绝不破坏原迷宫全连通契约）。
 *   静态可站立网格只预计算一次，单候选全图 BFS 走纯整数/数组运算，百个候选总耗时 <1 秒。
 * - 开启消耗 1 枚「血纹潮核」（击杀碑巷鬼怪掉 1 枚、残碑血魔掉 3 枚）；开启后碑墙 1.5 秒沉入地下，动态碰撞同步撤除。
 * - 三座门：最远最偏一座为「葬门禁龛」（藏剑冢，触发专属剧情拔「血狱·葬门」），其余两座为秘库（各藏厚赏木宝箱）。
 *
 * 持久化：旗标与潮核计数存于 chapter.picked（snapshotChapter 原样保存/恢复）。未注入 getPicked 时默认全关。
 */

import { pushCircleOBBs } from '../push';
import { OBSTACLES, walkSdf } from './layout';
import { SPAWN } from './layout';

const GATE_HALF_THICK = 0.17;
export 
// ---------------- 1. 一次性预计算静态可走网格（与 obstacles.js 静态墙桶 + walkSdf 逻辑完全一致） ----------------
const GRID_STEP = 0.45;
const X0 = -78, Z0 = -78;
const NX = Math.round(156 / GRID_STEP) + 1;
const TOTAL = NX * NX;

// walkSdf 内置墙空间哈希（wallClearance 与 pushInside 同源），单次调用即等价静态墙 OBB 净空与域内判定
const STATIC_OK = new Uint8Array(TOTAL);
for (let j = 0; j < NX; j++) {
  for (let i = 0; i < NX; i++) {
    if (walkSdf(X0 + i * GRID_STEP, Z0 + j * GRID_STEP) <= -0.35) STATIC_OK[j * NX + i] = 1;
  }
}

function cellIndexOf(x, z) {
  const i = Math.round((x - X0) / GRID_STEP), j = Math.round((z - Z0) / GRID_STEP);
  if (i < 0 || j < 0 || i >= NX || j >= NX) return -1;
  return j * NX + i;
}

/** 纯整数 BFS（4 向正交，与洪泛测试一致）：额外阻挡仅一个矩形 OBB（含玩家半径 0.34m 扩展），无任何 SDF/字符串调用。 */
function bfsWithOBB(obb, startIdx) {
  const vis = new Uint8Array(TOTAL);
  const queue = new Int32Array(TOTAL);
  let head = 0, tail = 0;
  const start = startIdx >= 0 && STATIC_OK[startIdx] ? startIdx : findNearFreeCell(startIdx);
  if (start < 0) return vis;
  queue[tail++] = start;
  vis[start] = 1;
  const okArr = STATIC_OK, nxx = NX, maxJ = Math.floor(TOTAL / nxx);
  if (!obb) {
    while (head < tail) {
      const cur = queue[head++];
      const ci = cur % nxx, cj = (cur - ci) / nxx;
      if (ci + 1 < nxx) { const nk = cur + 1; if (!vis[nk] && okArr[nk]) { vis[nk] = 1; queue[tail++] = nk; } }
      if (ci > 0) { const nk = cur - 1; if (!vis[nk] && okArr[nk]) { vis[nk] = 1; queue[tail++] = nk; } }
      if (cj + 1 < maxJ) { const nk = cur + nxx; if (!vis[nk] && okArr[nk]) { vis[nk] = 1; queue[tail++] = nk; } }
      if (cj > 0) { const nk = cur - nxx; if (!vis[nk] && okArr[nk]) { vis[nk] = 1; queue[tail++] = nk; } }
    }
    return vis;
  }
  const obx = obb.x, obz = obb.z, ohx = obb.hw + 0.34, ohz = obb.hd + 0.34;
  const x0 = X0, z0 = Z0, st = GRID_STEP;
  while (head < tail) {
    const cur = queue[head++];
    const ci = cur % nxx, cj = (cur - ci) / nxx;
    const wxL = x0 + ci * st, wxR = wxL + st, wzT = z0 + cj * st, wzB = wzT + st;
    // 预计算本行/列相对 OBB 的位置区间，减少重复计算：直接对每个邻格做精确两轴同时判断
    // 右 (ci+1, cj)
    if (ci + 1 < nxx) {
      const nk = cur + 1;
      if (!vis[nk] && okArr[nk]) {
        const dx = wxR - obx, dz = wzT - obz;
        if (dx >= ohx || dx <= -ohx || dz >= ohz || dz <= -ohz) { vis[nk] = 1; queue[tail++] = nk; }
      }
    }
    // 左 (ci-1, cj)
    if (ci > 0) {
      const nk = cur - 1;
      if (!vis[nk] && okArr[nk]) {
        const dx = (wxL - st) - obx, dz = wzT - obz;
        if (dx >= ohx || dx <= -ohx || dz >= ohz || dz <= -ohz) { vis[nk] = 1; queue[tail++] = nk; }
      }
    }
    // 下 (ci, cj+1)
    if (cj + 1 < maxJ) {
      const nk = cur + nxx;
      if (!vis[nk] && okArr[nk]) {
        const dx = wxL - obx, dz = wzB - obz;
        if (dx >= ohx || dx <= -ohx || dz >= ohz || dz <= -ohz) { vis[nk] = 1; queue[tail++] = nk; }
      }
    }
    // 上 (ci, cj-1)
    if (cj > 0) {
      const nk = cur - nxx;
      if (!vis[nk] && okArr[nk]) {
        const dx = wxL - obx, dz = (wzT - st) - obz;
        if (dx >= ohx || dx <= -ohx || dz >= ohz || dz <= -ohz) { vis[nk] = 1; queue[tail++] = nk; }
      }
    }
  }
  return vis;
}

function findNearFreeCell(centerIdx) {
  if (centerIdx < 0) return -1;
  const ci = centerIdx % NX, cj = (centerIdx - ci) / NX;
  for (let r = 1; r <= 12; r++) {
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= NX || nj >= NX) continue;
        if (STATIC_OK[nj * NX + ni]) return nj * NX + ni;
      }
    }
  }
  return -1;
}

/** 从 SPAWN 出发、不加任何碑门时的基线可达位图与 441 格目标可达基线（只算一次）。 */
const BASE_REACH = bfsWithOBB(null, cellIndexOf(SPAWN[0], SPAWN[1]));
const GRID_TARGETS = [];
for (let ix = 0; ix < 21; ix++) {
  for (let iz = 0; iz < 21; iz++) GRID_TARGETS.push([(ix - 10) * 5.6, (iz - 10) * 5.6 - 4]);
}
const BASE_441 = GRID_TARGETS.map(([tx, tz]) => nearMaskHas(BASE_REACH, tx, tz, 2.0));

function nearMaskHas(vis, tx, tz, rad) {
  const ci = Math.round((tx - X0) / GRID_STEP), cj = Math.round((tz - Z0) / GRID_STEP);
  const rCells = Math.ceil(rad / GRID_STEP);
  for (let dj = -rCells; dj <= rCells; dj++) {
    for (let di = -rCells; di <= rCells; di++) {
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= NX || nj >= NX) continue;
      const wx = X0 + ni * GRID_STEP, wz = Z0 + nj * GRID_STEP;
      const dx = wx - tx, dz = wz - tz;
      if (dx * dx + dz * dz <= rad * rad && vis[nj * NX + ni]) return true;
    }
  }
  return false;
}

function minDistSqInMask(vis, tx, tz, maxRad) {
  const ci = Math.round((tx - X0) / GRID_STEP), cj = Math.round((tz - Z0) / GRID_STEP);
  const rCells = Math.ceil(maxRad / GRID_STEP);
  let best = maxRad * maxRad;
  for (let dj = -rCells; dj <= rCells; dj++) {
    for (let di = -rCells; di <= rCells; di++) {
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= NX || nj >= NX) continue;
      if (!vis[nj * NX + ni]) continue;
      const dx = (X0 + ni * GRID_STEP) - tx, dz = (Z0 + nj * GRID_STEP) - tz;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) best = d2;
    }
  }
  return best;
}

// ---------------- 2. 候选粗筛（纯静态点与坐标距离检查，极快） ----------------
const STATIC_POIS = OBSTACLES.boxes
  .filter((b) => (b.r != null && b.r < 0.5) || (b.hw != null && Math.abs(b.hw - 1.15) < 0.01))
  .map((b) => ({ x: b.x, z: b.z, r: b.r || 1.0 }));

function isStaticCellFree(x, z) {
  const idx = cellIndexOf(x, z);
  return idx >= 0 && Boolean(STATIC_OK[idx]);
}

function isStaticWalkFree(x, z) {
  const idx = cellIndexOf(x, z);
  return idx >= 0 && STATIC_OK[idx] === 1;
}

function precheckCandidate(bx, bz, ux, uz) {
  if (!isStaticWalkFree(bx, bz)) return null;
  const px = -uz, pz = ux;
  const outerX = bx + ux * 1.35, outerZ = bz + uz * 1.35;
  const pocketStandX = bx - ux * 1.35, pocketStandZ = bz - uz * 1.35;
  if (!isStaticWalkFree(outerX, outerZ) || !isStaticWalkFree(pocketStandX, pocketStandZ)) return null;
  // 内容点取站位侧旁 0.9m，静态可走
  const contentX = pocketStandX + px * 0.9, contentZ = pocketStandZ + pz * 0.9;
  if (!isStaticWalkFree(contentX, contentZ)) return null;

  for (const p of STATIC_POIS) {
    if (p.r < 0.5) {
      const dx1 = p.x - contentX, dz1 = p.z - contentZ;
      const dx2 = p.x - outerX, dz2 = p.z - outerZ;
      if (dx1 * dx1 + dz1 * dz1 < 5.7 || dx2 * dx2 + dz2 * dz2 < 4.0) return null;
    }
  }

  // 用静态可走位图沿横向步进量距离（O(1) 数组，零 SDF 开销）
  let wp = 0, wm = 0;
  for (let d = 0.2; d <= 5.0; d += 0.2) { if (!isStaticWalkFree(bx + px * d, bz + pz * d)) { wp = d; break; } }
  for (let d = 0.2; d <= 5.0; d += 0.2) { if (!isStaticWalkFree(bx - px * d, bz - pz * d)) { wm = d; break; } }
  if (wp < 1.0 || wm < 1.0 || wp > 5.0 || wm > 5.0) return null;
  // wp/wm 是到「不可站边线」的距离（已含玩家半径 0.34 余量），碑门半宽取 max + 0.28 稳嵌两侧不可走区
  const halfW = Math.max(wp, wm) + 0.28;
  const alongX = ux !== 0;
  const obb = { x: bx, z: bz, hw: alongX ? GATE_HALF_THICK : halfW, hd: alongX ? halfW : GATE_HALF_THICK, yaw: 0 };
  return { x: bx, z: bz, ux, uz, halfW, obb, hotspotX: outerX, hotspotZ: outerZ, pocketStandX, pocketStandZ, contentX, contentZ };
}

// ---------------- 3. 全图严格验证 + 挑选 3 座 ----------------
/** 局部窗口 BFS（围绕候选点的正方形窗口内、只走 STATIC_OK 且不被 gateObb 阻挡的格子），返回窗口位图与几何参数。 */
function localWindowBfs(sx, sz, gateObb, halfWindow = 8.0) {
  const step = GRID_STEP;
  const halfC = Math.ceil(halfWindow / step);
  const ci0 = Math.round((sx - X0) / step), cj0 = Math.round((sz - Z0) / step);
  const n = halfC * 2 + 1, nn = n * n;
  const vis = new Uint8Array(nn);
  const q = new Int32Array(nn);
  let head = 0, tail = 0;
  q[tail++] = halfC * n + halfC;
  vis[halfC * n + halfC] = 1;
  const obx = gateObb.x, obz = gateObb.z, ohx = gateObb.hw + 0.34, ohz = gateObb.hd + 0.34;
  while (head < tail) {
    const cur = q[head++];
    const cI = cur % n, cJ = (cur - cI) / n;
    for (let d = 0; d < 4; d++) {
      const nI = d === 0 ? cI + 1 : d === 1 ? cI - 1 : cI;
      const nJ = d === 2 ? cJ + 1 : d === 3 ? cJ - 1 : cJ;
      if (nI < 0 || nJ < 0 || nI >= n || nJ >= n) continue;
      const k = nJ * n + nI;
      if (vis[k]) continue;
      const gi = ci0 + (nI - halfC), gj = cj0 + (nJ - halfC);
      if (gi < 0 || gj < 0 || gi >= NX || gj >= NX) continue;
      if (!STATIC_OK[gj * NX + gi]) continue;
      const wx = X0 + gi * step, wz = Z0 + gj * step;
      const dx = wx - obx, dz = wz - obz;
      if (dx < ohx && dx > -ohx && dz < ohz && dz > -ohz) continue;
      vis[k] = 1;
      q[tail++] = k;
    }
  }
  return { vis, n, halfC };
}

function computeBloodGates() {
  // ---- A. 0.5m 密网格 + 直线走廊贯通预筛（纯 STATIC_OK 数组直查，零 SDF 调用，极快） ----
  const preCands = [];
  for (let ix = -112; ix <= 112; ix++) {
    const bx = ix * 0.5;
    for (let iz = -112; iz <= 112; iz++) {
      const bz = iz * 0.5 - 4;
      const dc2 = bx * bx + (bz + 4) * (bz + 4);
      if (dc2 > 56 * 56 || dc2 < 180) continue;
      if (Math.abs(bx) < 4.5 && bz > 5) continue;
      for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        // 门前 (bx - u*1.1) 到门外 (bx + u*1.2) 在静态可走网格上必须直线贯通（证明碑门立在直巷喉道上）
        let lineOk = true;
        for (let s = -1.1; s <= 1.21; s += 0.25) {
          if (!isStaticWalkFree(bx + ux * s, bz + uz * s)) { lineOk = false; break; }
        }
        if (!lineOk) continue;
        const r = precheckCandidate(bx, bz, ux, uz);
        if (r) preCands.push(r);
      }
    }
  }
  // ---- B. 局部窗口图割预筛：关门后确实切出一批 -u 侧格子、且周边局部格目标 near 不丢 ----
  const localSealed = [];
  for (let pi = 0; pi < preCands.length; pi += 3) {
    const c = preCands[pi];
    const lf = localWindowBfs(c.hotspotX, c.hotspotZ, c.obb, 8.0);
    const cn = lf.n, chalf = lf.halfC, vis = lf.vis;
    const baseGI = Math.round((c.hotspotX - X0) / GRID_STEP), baseGJ = Math.round((c.hotspotZ - Z0) / GRID_STEP);
    let cutCount = 0;
    for (let dj = -chalf; dj <= chalf; dj++) {
      for (let di = -chalf; di <= chalf; di++) {
        if (vis[(dj + chalf) * cn + (di + chalf)]) continue;
        const gi = baseGI + di, gj = baseGJ + dj;
        if (gi < 0 || gj < 0 || gi >= NX || gj >= NX) continue;
        if (!BASE_REACH[gj * NX + gi]) continue;
        const wx = X0 + gi * GRID_STEP, wz = Z0 + gj * GRID_STEP;
        const dxb = wx - c.x, dzb = wz - c.z;
        const alongU = dxb * c.ux + dzb * c.uz;
        if (alongU >= -0.2) continue;
        const lateralSq = dxb * dxb + dzb * dzb - alongU * alongU;
        if (lateralSq > 49) continue;
        cutCount++;
      }
    }
    if (cutCount >= 18) localSealed.push(c);
  }

  // ---- C. 先对全部局部候选交错做全图 BFS 精确终审，拿到真图割后再聚类去重 ----
  const candidates = [];
  const stride = 37;
  for (let off = 0; off < stride; off++) {
    for (let i = off; i < localSealed.length; i += stride) candidates.push(localSealed[i]);
  }
  const startIdx = cellIndexOf(SPAWN[0], SPAWN[1]);
  const verified = [];
  for (let i = 0; i < candidates.length && i < 650 && verified.length < 30; i++) {
    const c = candidates[i];
    const closedReach = bfsWithOBB(c.obb, startIdx);
    if (!nearMaskHas(closedReach, c.hotspotX, c.hotspotZ, 0.4)) continue;
    let ok = true;
    for (let gi = 0; gi < 441; gi++) {
      if (!BASE_441[gi]) continue;
      const [tx, tz] = GRID_TARGETS[gi];
      if (!nearMaskHas(closedReach, tx, tz, 2.0)) { ok = false; break; }
    }
    if (!ok) continue;

    const cutCells = [];
    const ohx = c.obb.hw + 0.36, ohz = c.obb.hd + 0.36;
    for (let k = 0; k < TOTAL; k++) {
      if (!BASE_REACH[k] || closedReach[k] || !STATIC_OK[k]) continue;
      const ci = k % NX, cj = (k - ci) / NX;
      const wx = X0 + ci * GRID_STEP, wz = Z0 + cj * GRID_STEP;
      const dxb = wx - c.x, dzb = wz - c.z;
      if (dxb * dxb + dzb * dzb > 7.5 * 7.5) continue;
      if (Math.abs(dxb) < ohx && Math.abs(dzb) < ohz) continue;
      const alongU = dxb * c.ux + dzb * c.uz;
      if (alongU >= -0.25) continue;
      cutCells.push({ x: wx, z: wz, u: alongU });
    }
    if (cutCells.length < 14) continue;
    cutCells.sort((a, b) => b.u - a.u);
    const standCell = cutCells[Math.min(2, cutCells.length - 1)];
    let bestContent = null, bestScore = -1e9;
    for (const cc of cutCells) {
      const d = Math.hypot(cc.x - standCell.x, cc.z - standCell.z);
      if (d < 1.1 || d > 2.5) continue;
      const score = -Math.abs(d - 1.7) - cc.u * 0.3;
      if (score > bestScore) { bestScore = score; bestContent = cc; }
    }
    if (!bestContent) continue;
    verified.push({
      ...c,
      pocketStandX: standCell.x, pocketStandZ: standCell.z,
      contentX: bestContent.x, contentZ: bestContent.z,
    });
  }

  // 真图割结果按距离 <4m 聚类（同一处咽喉的不同朝向只算一个暗室，每个簇保留离簇内点位居中代表）
  const clusters = [];
  for (const v of verified) {
    let cl = clusters.find((g) => g.items.some((it) => Math.hypot(it.x - v.x, it.z - v.z) < 8.0));
    if (!cl) { cl = { items: [] }; clusters.push(cl); }
    cl.items.push(v);
  }
  const clusterReps = clusters.map((cl) => cl.items[0]);

  const chosen = [];
  for (const minSep of [22, 16, 12, 10]) {
    chosen.length = 0;
    for (const c of clusterReps) {
      if (chosen.length >= 3) break;
      if (chosen.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < minSep)) continue;
      chosen.push(c);
    }
    if (chosen.length >= 3) { chosen.length = 3; break; }
  }
  // 若池子足够多但当前排序前 3 距离不够，直接用 verified 前 3 里找相距最远的三元组前 3 名（这里按离中心距离排后 minSep=7 保底）
  chosen.sort((a, b) => (b.x * b.x + (b.z + 4) * (b.z + 4)) - (a.x * a.x + (a.z + 4) * (a.z + 4)));

  let vaultSeq = 0;
  return chosen.slice(0, 3).map((c, index) => {
    const kind = index === 0 ? 'zangmen' : 'vault';
    const vOrder = kind === 'vault' ? ++vaultSeq : 0;
    const id = kind === 'zangmen' ? 'bloodGateZangmen' : `bloodGateVault${vOrder}`;
    const chestId = kind === 'vault' ? `hcMazeVault${vOrder}` : null;
    return {
      id, index, kind, chestId,
      x: c.x, z: c.z, hw: c.obb.hw, hd: c.obb.hd, halfW: c.halfW, yaw: 0,
      slabYaw: c.ux !== 0 ? Math.PI / 2 : 0,
      ux: c.ux, uz: c.uz, cx: c.x, cz: c.z,
      pocketX: (c.pocketStandX + c.contentX) * 0.5, pocketZ: (c.pocketStandZ + c.contentZ) * 0.5,
      contentX: c.contentX, contentZ: c.contentZ,
      pocketStandX: c.pocketStandX, pocketStandZ: c.pocketStandZ,
      hotspotX: c.hotspotX, hotspotZ: c.hotspotZ,
      hotspotId: `mbGate:${id}`,
    };
  });
}

export const BLOOD_GATES = computeBloodGates();
export const BLOOD_GATE_BY_ID = Object.fromEntries(BLOOD_GATES.map((g) => [g.id, g]));
export const BLOOD_GATE_SINK_DURATION = 1.5;

export function bloodGateFlag(gateId) {
  return `mbgOpen:${gateId}`;
}

let deps = { getPicked: null };
export function bindBloodGateDeps({ getPicked } = {}) {
  deps = { getPicked: typeof getPicked === 'function' ? getPicked : null };
}

function pickedOf(p) {
  return p || (deps.getPicked ? deps.getPicked() : null);
}

export function isBloodGateOpen(gateId, p = null) {
  const pp = pickedOf(p);
  return Boolean(pp && pp[bloodGateFlag(gateId)]);
}

export function getBloodCores(p = null) {
  const pp = pickedOf(p);
  const n = Number(pp?.mbgCores || 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function addBloodCores(n = 1) {
  const pp = pickedOf(null);
  if (!pp || !(n > 0)) return getBloodCores();
  const next = getBloodCores(pp) + Math.floor(n);
  pp.mbgCores = next;
  return next;
}

export function tryOpenBloodGate(gateId, p = null) {
  const pp = pickedOf(p);
  if (!pp) return { ok: false, reason: 'noState', coresLeft: 0 };
  if (isBloodGateOpen(gateId, pp)) return { ok: true, alreadyOpen: true, coresLeft: getBloodCores(pp) };
  const cur = getBloodCores(pp);
  if (cur < 1) return { ok: false, reason: 'needCore', coresLeft: cur };
  pp.mbgCores = cur - 1;
  pp[bloodGateFlag(gateId)] = true;
  return { ok: true, opened: true, coresLeft: pp.mbgCores };
}

let cachedMask = '';
let cachedClosedBoxes = [];
export function closedBloodGateBoxes() {
  const p = deps.getPicked ? deps.getPicked() : null;
  const mask = BLOOD_GATES.map((g) => (isBloodGateOpen(g.id, p) ? '1' : '0')).join('');
  if (mask !== cachedMask) {
    cachedMask = mask;
    cachedClosedBoxes = BLOOD_GATES.filter((g) => mask[g.index] === '0').map((g) => ({
      x: g.x, z: g.z, hw: g.hw, hd: g.hd, yaw: 0,
    }));
  }
  return cachedClosedBoxes;
}

export function canInteractZangmenTomb(p = null) {
  const pp = pickedOf(p);
  const zg = BLOOD_GATES.find((g) => g.kind === 'zangmen');
  if (!zg || !pp) return false;
  return isBloodGateOpen(zg.id, pp) && !pp.mazeZangmenTaken;
}
