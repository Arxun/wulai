/**
 * 相机防穿墙纯数学（线段 vs 三维有向包围盒 OBB，slab 法，无场景遍历、零 GC、单帧微秒级）。
 *
 * 只挡实心建筑墙体、月门墩、牌坊柱等有明确高度的实心体；薄摊棚顶不放进碰撞盒，
 * 棚顶遮挡交给「点阵透视窗」处理，避免镜头被棚顶推得一跳一跳。
 * OBB 局部坐标旋转公式与 maps/push.js 的 pushCircleOBBs 完全一致：
 *   lx = (x - b.x) * cos(yaw) - (z - b.z) * sin(yaw)
 *   lz = (x - b.x) * sin(yaw) + (z - b.z) * cos(yaw)
 */

const DEFAULT_SAFE_OPTS = Object.freeze({ pad: 0.34 });

/**
 * 线段 a -> b 首次进入 OBB 的参数 t ∈ [0, 1]；不相交返回 null。
 * 若起点已经在盒内（tEnter < 0），返回 null 忽略该盒（避免镜头起点贴着盒壁时被吸到主角脸上）。
 * 纯标量计算，调用零临时对象/数组分配。
 */
export function segmentObbEntryT(ax, ay, az, bx, by, bz, obb) {
  if (!obb || !(obb.hw > 0) || !(obb.hd > 0)) return null;
  const yaw = obb.yaw || 0;
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const adx = ax - obb.x;
  const adz = az - obb.z;
  const bdx = bx - obb.x;
  const bdz = bz - obb.z;
  const lax = adx * c - adz * sn;
  const laz = adx * sn + adz * c;
  const lbx = bdx * c - bdz * sn;
  const lbz = bdx * sn + bdz * c;
  const y0 = Number.isFinite(obb.y0) ? obb.y0 : 0;
  const y1 = Number.isFinite(obb.y1) ? obb.y1 : 6;

  let tMin = 0;
  let tMax = 1;
  let lo;
  let hi;
  let o;
  let d;
  let t1;
  let t2;

  // 1) X slab
  lo = -obb.hw; hi = obb.hw; o = lax; d = lbx - lax;
  if (Math.abs(d) < 1e-9) {
    if (o < lo || o > hi) return null;
  } else {
    t1 = (lo - o) / d; t2 = (hi - o) / d;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // 2) Y slab
  lo = y0; hi = y1; o = ay; d = by - ay;
  if (Math.abs(d) < 1e-9) {
    if (o < lo || o > hi) return null;
  } else {
    t1 = (lo - o) / d; t2 = (hi - o) / d;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // 3) Z slab
  lo = -obb.hd; hi = obb.hd; o = laz; d = lbz - laz;
  if (Math.abs(d) < 1e-9) {
    if (o < lo || o > hi) return null;
  } else {
    t1 = (lo - o) / d; t2 = (hi - o) / d;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (tMin <= 1e-4 || tMin > 1) return null; // tMin<=0 表示起点已在盒内：不当作前方挡墙
  return tMin;
}

/**
 * 给定「注视目标 origin（主角胸口）」与「当前理想机位 target」，沿两点连线找最近的墙盒阻挡，
 * 返回安全参数 t ∈ (0, 1]：相机放在 origin + (target - origin) * safeT 处，并预留 pad 米离墙余量。
 * 返回纯数字，零对象分配，方便每帧在 Player.jsx 中调用。
 */
export function cameraSegmentSafeT(origin, target, obbs, opts = DEFAULT_SAFE_OPTS) {
  if (!Array.isArray(obbs) || !obbs.length) return 1;
  const pad = opts && opts.pad !== undefined ? opts.pad : 0.34;
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return 1;

  let bestT = 1;
  for (let i = 0; i < obbs.length; i++) {
    const t = segmentObbEntryT(origin.x, origin.y, origin.z, target.x, target.y, target.z, obbs[i]);
    if (t != null && t < bestT) bestT = t;
  }
  if (bestT >= 1) return 1;
  const allowedDist = Math.max(0.45, bestT * len - pad);
  return Math.min(1, allowedDist / len);
}
