import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight } from './heightfield';

/**
 * 第六程天都峰外 · 云海长路（入观登山道）沿路小怪（用户拍板：天都峰外适当加怪、难度适中）。
 * 配比：岁签小妖 ×3 + 风灵 ×2 + 石脊兽 ×2（混合前面见过的山路怪），单挑与局部小遭遇为主。
 * 点位与 zone 均按弯曲石阶路面逐格拟合：
 * - zone 整块落在石阶平缓路面内（不超出外沿跌落坡），且不碰任何石护栏/山石/树木碰撞，游走不坠崖；
 * - 离南北门与传送落点 ≥17.5m、离岔口/断碑/道童影/谢孤鸿/同伴等剧情点位 ≥13.8m；
 * - 山门广场、道童影问答与谢孤鸿松根周边保持干净；相邻怪间距 ≥15.9m 不扎堆。
 * 观内三张图（外院/内院/古井）不加散怪，仍归原剧情机制。guarded=true 防均衡器克隆加量，noRespawn=false + respawnAtHome=true 实现死后 16–30 秒原位定时刷新。
 */
const SPOTS = [
  ['talisman', -2.5, 81.7, { x0: -3.9, x1: -1.1, z0: 79.5, z1: 83.7 }],
  ['windling', -6.4, 66, { x0: -7.8, x1: -5, z0: 63.8, z1: 68.2 }],
  ['ridgebeast', 0, 37.8, { x0: -1.4, x1: 1.4, z0: 36, z1: 40 }],
  ['talisman', -2.3, 20.3, { x0: -3.7, x1: -0.9, z0: 18.5, z1: 22.5 }],
  ['windling', -0.5, -8.1, { x0: -1.9, x1: 0.9, z0: -10.3, z1: -5.9 }],
  ['talisman', 3.9, -23.9, { x0: 2.5, x1: 5.3, z0: -26.1, z1: -21.7 }],
  ['ridgebeast', -1.5, -38.9, { x0: -2.9, x1: -0.1, z0: -41.1, z1: -36.9 }],
];

function make(id, kind, x, z, zone) {
  const spec = MONSTER_KINDS[kind];
  return {
    id,
    kind,
    x,
    y: terrainHeight(x, z),
    z,
    homeX: x,
    homeZ: z,
    zone: { ...zone },
    yaw: 0,
    hp: spec.hp,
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
    respawnAtHome: true,
    hold: false,
    guarded: true,
  };
}

let list = null;

export function cloudroadMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z, zone], i) => make(i + 1, kind, x, z, zone));
  return list;
}
