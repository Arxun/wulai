import { mulberry32 } from '../../../lib/math/random';

/**
 * 第八程骷髅与骸骨环境摆放生成器（纯 JS，可单测）。
 * 产出直接兼容 <InstancedPack models={CH8_MODELS}>（4 个 c8 键模型，合批后共 4 次 draw call）。
 *
 * 摆放原则：
 * - 骷髅浮头只摆在 walkSdf ∈ [0.3, 4.2] 的不可走潮水里，半埋只露颅顶与黑洞眼窝，玩家走不到故不加碰撞；
 * - 骨堆、肋骨残骸贴碑墙根或台子边缘（避开主线折线、核心战区和出生点/热点圈），不挡路不卡人；
 * - 散骨薄片贴地不加碰撞，避开主路中心线与机制战核心走位区。
 */
export function buildBonesPack({
  walkSdf,
  terrainHeight,
  waterY = 0.03,
  seed = 9601,
  bounds = { x0: -60, x1: 60, z0: -60, z1: 60 },
  wallBoxes = [],
  avoidCircles = [],
  avoidSegments = [],
  scale = 1,
  waterSkulls = 50,
}) {
  const items = [];
  const rnd = mulberry32(seed);
  const add = (model, x, y, z, yaw, s = 1, rx = 0, rz = 0, sy = null) => {
    items.push({ model, x, y, z, yaw, scale: [s, sy ?? s, s], rx, rz, tint: 1 });
  };

  const isAvoided = (x, z) => {
    for (const [cx, cz, r] of avoidCircles) {
      if (Math.hypot(x - cx, z - cz) < r) return true;
    }
    for (const [ax, az, bx, bz, r] of avoidSegments) {
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < r) return true;
    }
    return false;
  };

  // 1) 暗红潮水中半露的骷髅浮头（颅骨下半浸在红潮里，只露额头、黑洞眼窝与鼻梁）
  {
    let n = 0;
    let tries = 0;
    while (n < waterSkulls && tries++ < 1800) {
      const x = bounds.x0 + rnd() * (bounds.x1 - bounds.x0);
      const z = bounds.z0 + rnd() * (bounds.z1 - bounds.z0);
      const over = walkSdf(x, z);
      if (over < 0.3 || over > 4.5) continue;
      if (isAvoided(x, z)) continue;
      add('c8Skull', x, waterY - 0.115, z, rnd() * Math.PI * 2, 0.95 + rnd() * 0.25, (rnd() - 0.5) * 0.28, (rnd() - 0.5) * 0.25);
      n++;
    }
  }

  // 2) 碑墙墙根骸骨（有 wallBoxes 的迷宫/废墟图：沿墙根贴摆骨堆、骷髅头与肋骨残骸，碰撞由墙 OBB 覆盖）
  if (wallBoxes.length && scale > 0) {
    for (let i = 0; i < wallBoxes.length; i++) {
      const b = wallBoxes[i];
      if (b.hw < 1.5 && b.hd < 1.5) continue; // 只挑较长墙段
      const lenX = b.hw >= b.hd;
      const halfLen = (lenX ? b.hw : b.hd) - 0.6;
      const sides = lenX ? [1, -1] : [1, -1];
      for (const side of sides) {
        for (let k = 0; k < 2; k++) {
          if (rnd() > 0.62 * scale) continue;
          const along = (rnd() * 2 - 1) * halfLen;
          const off = 0.52 + b.hw * (lenX ? 0 : 1) * 0 + 0.5; // 贴墙外侧面 0.5m 处（墙 OBB 已挡住玩家不穿模）
          const x = lenX ? b.x + along : b.x + side * (b.hw + 0.52);
          const z = lenX ? b.z + side * (b.hd + 0.52) : b.z + along;
          void off;
          if (walkSdf(x, z) > -0.2 || isAvoided(x, z)) continue;
          const rPick = rnd();
          const y = terrainHeight(x, z);
          if (rPick < 0.42) {
            add('c8BonesScatter', x, y + 0.006, z, rnd() * Math.PI * 2, 0.85 + rnd() * 0.4);
          } else if (rPick < 0.72) {
            add('c8RibRemains', x, y - 0.01, z, rnd() * Math.PI * 2, 0.95 + rnd() * 0.4, 0, (rnd() - 0.5) * 0.2);
          } else {
            add('c8SkullPile', x, y - 0.02, z, rnd() * Math.PI * 2, 0.85 + rnd() * 0.25);
          }
        }
      }
    }
  }

  // 3) 台岸边缘半埋骨堆与肋骨残骸（walkSdf ∈ [-1.7, -0.7] 台沿内侧，避开主路与热点）
  {
    let piles = 0;
    let tries = 0;
    const maxPiles = Math.round(26 * scale);
    while (piles < maxPiles && tries++ < 2000) {
      const x = bounds.x0 + rnd() * (bounds.x1 - bounds.x0);
      const z = bounds.z0 + rnd() * (bounds.z1 - bounds.z0);
      const over = walkSdf(x, z);
      if (over > -0.75 || over < -1.9) continue;
      if (isAvoided(x, z)) continue;
      const y = terrainHeight(x, z);
      if (rnd() < 0.55) {
        add('c8SkullPile', x, y - 0.02, z, rnd() * Math.PI * 2, 0.9 + rnd() * 0.3);
      } else {
        add('c8RibRemains', x, y - 0.012, z, rnd() * Math.PI * 2, 1.0 + rnd() * 0.4);
      }
      piles++;
    }
  }

  // 4) 浅水滩涂里半露的单颗骷髅与散骨（台外浅水 walkSdf ∈ [0.05, 0.8]）
  {
    let n = 0;
    let tries = 0;
    const maxShore = Math.round(36 * scale);
    while (n < maxShore && tries++ < 1500) {
      const x = bounds.x0 + rnd() * (bounds.x1 - bounds.x0);
      const z = bounds.z0 + rnd() * (bounds.z1 - bounds.z0);
      const over = walkSdf(x, z);
      if (over < 0.05 || over > 0.85) continue;
      if (isAvoided(x, z)) continue;
      if (rnd() < 0.55) {
        add('c8Skull', x, waterY - 0.05, z, rnd() * Math.PI * 2, 1.0, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4);
      } else {
        add('c8BonesScatter', x, terrainHeight(x, z) + 0.012, z, rnd() * Math.PI * 2, 1.1);
      }
      n++;
    }
  }

  return items;
}
