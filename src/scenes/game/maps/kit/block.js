const _near = [];

/** 把圆碰撞收成格子，走路时只查身边九格。 */
export function gridCircles(list, cell = 6) {
  const cells = new Map();
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    const key = `${Math.floor(b.x / cell)},${Math.floor(b.z / cell)}`;
    let bucket = cells.get(key);
    if (!bucket) {
      bucket = [];
      cells.set(key, bucket);
    }
    bucket.push(b);
  }
  return { cells, cell, list };
}

function fillNear(grid, x, z) {
  _near.length = 0;
  const ix = Math.floor(x / grid.cell);
  const iz = Math.floor(z / grid.cell);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const bucket = grid.cells.get(`${ix + dx},${iz + dz}`);
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) _near.push(bucket[i]);
    }
  }
}

/** 把人从树干和石块的圆里推出来。和画面用同一份点。 */
export function pushCircles(px, pz, radius, grid) {
  if (!grid || !grid.list.length) return { x: px, z: pz, nx: 0, nz: 0, hit: false };
  let x = px;
  let z = pz;
  let nx = 0;
  let nz = 0;
  let hit = false;
  for (let iter = 0; iter < 3; iter++) {
    fillNear(grid, x, z);
    let moved = false;
    for (let i = 0; i < _near.length; i++) {
      const b = _near[i];
      const dx = x - b.x;
      const dz = z - b.z;
      const min = b.r + radius;
      const d = Math.hypot(dx, dz);
      if (d >= min || d < 1e-4) continue;
      const k = (min - d) / d;
      x += dx * k;
      z += dz * k;
      nx = dx / d;
      nz = dz / d;
      hit = true;
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z, nx, nz, hit };
}
