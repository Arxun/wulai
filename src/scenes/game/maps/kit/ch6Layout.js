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
