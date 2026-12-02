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
