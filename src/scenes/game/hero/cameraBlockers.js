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

/**
 * 有限速率双向低通平滑安全距离（“快缩慢放、但都不瞬跳”）——彻底滤除墙盒边缘 safeT 高频跳变。
 * 物理原理：低通滤波的输出函数处处连续，输入 rawAllowed 即便在相邻 OBB 边缘来回跳变，输出也绝不含突变断点；
 * 与旧版“先 lerp 再对中间点径向截断”相比，不会在 拉回→爬出→拉回 之间形成锯齿极限环。
 */
export function nextSmoothSafeDist(prev, rawAllowed, dt, snap = false, shrinkRate = 14, recoveryRate = 3.5) {
  if (snap || prev == null || !Number.isFinite(prev) || !(prev > 0) || !Number.isFinite(rawAllowed)) return rawAllowed;
  const step = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
  const rate = rawAllowed < prev ? shrinkRate : recoveryRate;
  return prev + (rawAllowed - prev) * (1 - Math.exp(-rate * step));
}

/**
 * 点级相机防嵌墙（只把“真正进入墙 OBB 内部”的相机点沿最小穿透的水平面法线推出盒外 pad 米，贴着墙外滑动）。
 * 不同于沿 target→cam 射线径向截断（会把相机往主角脸上拽、产生弹跳），点级推出只作用于穿模瞬间且方向沿墙法线，
 * 不拉回视线、不制造径向锯齿。仅处理水平 XZ（y 高度需落在墙体 y0..y1 区间内才判定嵌墙），绝不压入地面。
 * 直接修改并返回传入的 out 向量对象（{x,y,z}），零 GC。
 */
export function pushCamOutOfObbs(out, obbs, pad = 0.24) {
  if (!out || !Array.isArray(obbs) || !obbs.length) return out;
  for (let i = 0; i < obbs.length; i++) {
    const b = obbs[i];
    if (!b || !(b.hw > 0) || !(b.hd > 0)) continue;
    const yaw = b.yaw || 0;
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const dx = out.x - b.x;
    const dz = out.z - b.z;
    const lx = dx * c - dz * sn;
    const lz = dx * sn + dz * c;
    const y0 = Number.isFinite(b.y0) ? b.y0 : 0;
    const y1 = Number.isFinite(b.y1) ? b.y1 : 6;
    // 高度只算实际壁厚（上下各给 0.05m 容差），相机在屋顶上方不算嵌墙
    if (out.y < y0 - 0.05 || out.y > y1 + 0.05) continue;
    const ox = b.hw + pad - Math.abs(lx);
    const oz = b.hd + pad - Math.abs(lz);
    if (ox <= 0 || oz <= 0) continue;
    // 选水平穿透深度最小的轴推出，法线方向与局部坐标一致：lx 方向世界为 (c, sn)，lz 方向世界为 (-sn, c)
    if (ox < oz) {
      const sgn = lx >= 0 ? 1 : -1;
      const push = ox * sgn;
      out.x += push * c;
      out.z += push * sn;
    } else {
      const sgn = lz >= 0 ? 1 : -1;
      const push = oz * sgn;
      out.x += push * -sn;
      out.z += push * c;
    }
  }
  return out;
}
