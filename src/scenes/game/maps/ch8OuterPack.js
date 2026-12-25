import { mulberry32 } from '../../../lib/math/random';

/**
 * 第八程各图通用外圈布景（纯 JS，不 import three）：
 * 在 walkSdf 可走区之外铺设围谷玄武岩柱、洞窟岩壁、尖岩、远水石笋、半埋断柱和石台裂纹贴面石板。
 * 输出直接兼容 `<InstancedPack models={CH8_MODELS}>`（所有 model key 均使用 c8 前缀隔离缓存）。
 */
export function buildOuterRingPack({
  walkSdf,
  terrainHeight,
  cx = 0,
  cz = 0,
  innerRx = 58,
  innerRz = 62,
  seed = 9001,
  waterY = 0.03,
  anchors = [],
  slabZones = [],
  ceilingY = 30,
}) {
  const items = [];
  const add = (model, x, y, z, yaw, sx, sy = sx, sz = sx, rx = 0, rz = 0, tint = 1) => {
    items.push({ model, x, y, z, yaw, scale: [sx, sy, sz], rx, rz, tint });
  };

  // 1) 外圈玄武岩柱林
  {
    const rnd = mulberry32(seed + 1);
    const n = 64;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.05;
      const r = 1 + rnd() * 0.2;
      const x = cx + Math.cos(a) * (innerRx + 14) * r;
      const z = cz + Math.sin(a) * (innerRz + 14) * r;
      if (walkSdf(x, z) < 8) continue;
      const s = 5.0 + rnd() * 3.5;
      add('c8BasaltColumn', x, waterY - 2.6, z, rnd() * Math.PI * 2, s, s * (0.9 + rnd() * 0.4), s, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.08);
    }
  }

  // 2) 内圈洞窟残岩壁连续围合
  {
    const rnd = mulberry32(seed + 2);
    const n = 50;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = cx + Math.cos(a) * innerRx;
      const z = cz + Math.sin(a) * innerRz;
      if (walkSdf(x, z) < 5) continue;
      const yaw = Math.atan2(-Math.cos(a) * innerRx, -Math.sin(a) * innerRz);
      const s = 3.4 + rnd() * 1.1;
      add('c8CaveWall', x, waterY - 2.2, z, yaw, s * 1.3, s * (1.05 + rnd() * 0.3), s * 1.6);
    }
  }

  // 3) 黑曜石尖岩簇（封面黑尖峰剪影）
  {
    const rnd = mulberry32(seed + 3);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + 0.2;
      const ccx = cx + Math.cos(a) * (innerRx * 0.72);
      const ccz = cz + Math.sin(a) * (innerRz * 0.72);
      for (let j = 0; j < 3; j++) {
        const x = ccx + (rnd() - 0.5) * 6;
        const z = ccz + (rnd() - 0.5) * 6;
        if (walkSdf(x, z) < 3.2) continue;
        const s = 3.4 + rnd() * 3.4;
        add('c8ObsidianFang', x, waterY - 0.7, z, rnd() * Math.PI * 2, s * 0.9, s * 1.25, s, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12);
      }
    }
  }

  // 4) 远水石笋与细高岩峰
  {
    const rnd = mulberry32(seed + 4);
    let placed = 0;
    let guard = 0;
    while (placed < 36 && guard++ < 600) {
      const x = cx + (rnd() - 0.5) * innerRx * 2.2;
      const z = cz + (rnd() - 0.5) * innerRz * 2.2;
      if (walkSdf(x, z) < 4.5) continue;
      const s = 2.1 + rnd() * 2.8;
      add('c8Stalagmite', x, waterY - 1.0, z, rnd() * Math.PI * 2, s * 0.9, s * (1.1 + rnd() * 0.6), s);
      placed++;
    }
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + 0.1;
      const x = cx + Math.cos(a) * (innerRx * 0.82);
      const z = cz + Math.sin(a) * (innerRz * 0.82);
      if (walkSdf(x, z) < 6) continue;
      const s = 4.4 + rnd() * 3;
      add('c8RockSpire', x, waterY - 1.6, z, rnd() * Math.PI * 2, s, s * (1.1 + rnd() * 0.4), s);
    }
  }

  // 5) 洞顶倒挂钟乳石
  {
    const rnd = mulberry32(seed + 5);
    for (let i = 0; i < 110; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 10 + rnd() * (innerRx * 0.62);
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const sy = 3.0 + rnd() * 5.5;
      const sxz = 1.3 + rnd() * 1.8;
      add('c8Stalactite', x, ceilingY - 1.0 - 1.8 * sy, z, rnd() * Math.PI * 2, sxz, sy, sxz);
    }
  }

  // 6) 石台外缘潮水里半埋断方柱（仅 walkSdf > 0.95 非行走区）
  {
    const rnd = mulberry32(seed + 6);
    for (const [ax, az, baseR] of anchors) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + rnd() * 0.4;
        const r = baseR + rnd() * 3.4;
        const x = ax + Math.cos(a) * r;
        const z = az + Math.sin(a) * r;
        if (walkSdf(x, z) < 0.95) continue;
        const s = 0.85 + rnd() * 0.65;
        add('c8BrokenColumn', x, waterY - 0.45, z, rnd() * Math.PI * 2, s * 0.9, s * (0.8 + rnd() * 0.4), s * 0.9, (rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.14);
      }
    }
  }

  // 7) 石台裂纹贴面石板（walkSdf < -1.3 内部半嵌）
  {
    const rnd = mulberry32(seed + 7);
    for (const [zx, zz, rx, rz, count] of slabZones) {
      let n = 0;
      let tries = 0;
      while (n < count && tries++ < 100) {
        const x = zx + (rnd() - 0.5) * 2 * rx;
        const z = zz + (rnd() - 0.5) * 2 * rz;
        if (walkSdf(x, z) > -1.3) continue;
        const y = terrainHeight(x, z) - 0.024;
        const s = 1.5 + rnd() * 1.5;
        add('c8CrackedSlab', x, y, z, rnd() * Math.PI, s, 1, s * (0.85 + rnd() * 0.3));
        n++;
      }
    }
  }

  // 8) 崖壁铁镣环垂链
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const x = cx + Math.cos(a) * (innerRx - 1.4);
    const z = cz + Math.sin(a) * (innerRz - 1.4);
    if (walkSdf(x, z) < 4) continue;
    const yaw = Math.atan2(-x + cx, cz - z);
    add('c8Manacle', x, waterY + 4.5 + (i % 3) * 1.4, z, yaw, 2.6, 2.6, 2.6);
  }

  return items;
}
