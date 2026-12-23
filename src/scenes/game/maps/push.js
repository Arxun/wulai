/** 把人从一组轴对齐的墙和家具里推出来。 */
export function pushCircleAABBs(px, pz, radius, boxes) {
  let x = px;
  let z = pz;
  let nx = 0;
  let nz = 0;
  let hit = false;
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    for (const b of boxes) {
      const minX = b.x - b.hw - radius;
      const maxX = b.x + b.hw + radius;
      const minZ = b.z - b.hd - radius;
      const maxZ = b.z + b.hd + radius;
      if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
      const penL = x - minX;
      const penR = maxX - x;
      const penD = z - minZ;
      const penU = maxZ - z;
      const m = Math.min(penL, penR, penD, penU);
      if (m === penL) {
        x = minX;
        nx = -1;
        nz = 0;
      } else if (m === penR) {
        x = maxX;
        nx = 1;
        nz = 0;
      } else if (m === penD) {
        z = minZ;
        nx = 0;
        nz = -1;
      } else {
        z = maxZ;
        nx = 0;
        nz = 1;
      }
      hit = true;
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z, nx, nz, hit };
}

/**
 * 圆（玩家）被一组带转角的盒子推出去。盒子按 three.js 的绕 Y 旋转：
 * 局部 X 是宽 hw，局部 Z 是深 hd。
 */
export function pushCircleOBBs(px, pz, radius, boxes) {
  let x = px;
  let z = pz;
  let nx = 0;
  let nz = 0;
  let hit = false;
  for (let iter = 0; iter < 3; iter++) {
    let moved = false;
    for (const b of boxes) {
      const c = Math.cos(b.yaw || 0);
      const s = Math.sin(b.yaw || 0);
      const dx = x - b.x;
      const dz = z - b.z;
      let lx = dx * c - dz * s;
      let lz = dx * s + dz * c;
      const qx = Math.max(-b.hw, Math.min(b.hw, lx));
      const qz = Math.max(-b.hd, Math.min(b.hd, lz));
      const ex = lx - qx;
      const ez = lz - qz;
      const dist = Math.hypot(ex, ez);
      if (dist > radius - 1e-5) continue;
      if (dist < 1e-5) {
        const penX = b.hw - Math.abs(lx);
        const penZ = b.hd - Math.abs(lz);
        if (penX < penZ) {
          const sign = lx >= 0 ? 1 : -1;
          lx = sign * (b.hw + radius);
          nx = sign * c;
          nz = -sign * s;
        } else {
          const sign = lz >= 0 ? 1 : -1;
          lz = sign * (b.hd + radius);
          nx = sign * s;
          nz = sign * c;
        }
      } else {
        const push = radius - dist;
        const ux = ex / dist;
        const uz = ez / dist;
        lx += ux * push;
        lz += uz * push;
        nx = ux * c + uz * s;
        nz = -ux * s + uz * c;
      }
      x = b.x + c * lx + s * lz;
      z = b.z - s * lx + c * lz;
      hit = true;
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z, nx, nz, hit };
}
