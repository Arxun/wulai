import { MONSTER_KINDS } from '../../monsters/kinds';
import { HALF, SPAWN, SPAWN_SAFE, nearestPath, slopeAt, terrainHeight } from './heightfield';

/**
 * 黄山步道：第四程的练级山道（恢复自由区练级定位——小怪多、可自动刷新、两只小 Boss 镇守两侧山台）。
 * - 路侧 23 个固定刷怪点（避开主路正中可步行穿行，均衡器会自动补满到 34 只普通小怪上限并开启 18~26 秒刷新）；
 * - 小 Boss 1「玄甲天魁」titan 驻南段林间空地 (-18, 9)，小 Boss 2「赤鳞魇龙」wyrm 驻北段林间空地 (-28, -66)；
 * - 两只 Boss 均不掉血棘魔剑（血剑只属于西北角山坳彩蛋剧情），仇恨半径 13m，不离开各自山台追人。
 */

const TRAIL_MOBS = [
  ['crow', -1.6, 88.8], ['pebble', 19.4, 90.7], ['golem', 2.7, 70], ['fox', 20.2, 66.2],
  ['crow', 1, 64], ['fox', 13, 42.7], ['crow', -6.7, 52.6], ['pebble', -4.5, 35.1],
  ['fox', 4.2, 28.3], ['crow', 2.5, 14], ['fox', 10, 18.2], ['crow', 0.3, -4.5],
  ['pebble', 18.2, -2.8], ['golem', 4.6, -16.5], ['fox', 20.3, -28.6], ['crow', -2.5, -18.8],
  ['fox', 6.5, -40.9], ['crow', -13.8, -35], ['golem', -24.5, -50], ['crow', -24.7, -75.7],
  ['crow', -10.9, -92.5], ['pebble', 7.9, -87.9], ['golem', -7.6, -100.1],
];

const BOSS_SPOTS = [
  { id: 9501, kind: 'titan', x: -18, z: 9, box: 12 },
  { id: 9502, kind: 'wyrm', x: -28, z: -66, box: 12 },
];

function makeInstance(id, kind, x, z, extra = {}) {
  const spec = MONSTER_KINDS[kind];
  const y = terrainHeight(x, z);
  return {
    id,
    kind,
    x,
    y,
    z,
    homeX: x,
    homeZ: z,
    yaw: 0,
    hp: spec.hp,
    maxHp: spec.hp,
    dead: false,
    fade: 0,
    respawn: 0,
    cd: 0.6,
    hitLock: 0,
    burnLock: 0,
    hurt: 0,
    wander: 0,
    wx: 0,
    wz: 0,
    noRespawn: false,
    hold: false,
    ...extra,
  };
}

export function buildMonsters() {
  const out = TRAIL_MOBS.map(([kind, x, z], i) => makeInstance(i + 1, kind, x, z, {
    zone: { x0: x - 9, x1: x + 9, z0: z - 9, z1: z + 9 },
  }));
  for (const b of BOSS_SPOTS) {
    out.push(makeInstance(b.id, b.kind, b.x, b.z, {
      zone: { x0: b.x - b.box, x1: b.x + b.box, z0: b.z - b.box, z1: b.z + b.box },
      leash: 14,
      noRespawn: true, // 本图内驻场 Boss，打倒后重进图刷新；普通小怪无限刷新供练级
    }));
  }
  return out;
}

/** 保留地图描述符要求的随机落点函数（供均衡/外部调用兜底）。 */
export function pickSpot(rnd, spec = {}, minPlayer = SPAWN_SAFE) {
  const height = spec.height || [-99, 99];
  const maxSlope = spec.maxSlope ?? 0.5;
  const minPath = spec.minPath ?? 4;
  const near = spec.near;
  const limit = HALF - 10;
  for (let i = 0; i < 200; i++) {
    let x;
    let z;
    if (near && rnd() < 0.8) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * near[2];
      x = near[0] + Math.cos(a) * r;
      z = near[1] + Math.sin(a) * r;
    } else {
      x = (rnd() * 2 - 1) * limit;
      z = (rnd() * 2 - 1) * limit;
    }
    if (Math.abs(x) > limit || Math.abs(z) > limit) continue;
    if (Math.hypot(x - SPAWN[0], z - SPAWN[1]) < minPlayer) continue;
    const y = terrainHeight(x, z);
    if (y < height[0] || y > height[1]) continue;
    if (nearestPath(x, z).dist < minPath) continue;
    if (slopeAt(x, z) > maxSlope) continue;
    return { x, z, y };
  }
  return { x: 18, z: -22, y: terrainHeight(18, -22) };
}
