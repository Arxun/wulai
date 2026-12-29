import { MONSTER_KINDS } from '../../monsters/kinds';
import { terrainHeight } from './heightfield';

/**
 * 第五程第一张：夜路 · 云海边缘的沿路小怪（用户拍板：只在第五程第一张图加，后面岁街/灯街两张不加）。
 * 配比：岁签小妖 ×3（近战高攻）+ 风灵 ×2、石脊兽 ×1（第四程山路旧怪，攻低皮实缓冲），单挑为主、难度适中。
 * 点位与 zone 均经全框网格校验：
 * - 全部落在院台内部平地上（edgeOver <= -1），zone 内任意点游走都不会走下栈道掉进云海；
 * - 不碰建筑/道具/护栏碰撞，离所有门牌与传送落点 ≥26m（落地绝不直接被扑脸）、离剧情交互热点 ≥20m（聊天不打断）；
 * - 相邻两只中心间距 ≥28m（仇恨半径仅 10–11m），玩家正常路过一次最多引一只，想打就打、想绕也能绕。
 * 定时刷新：设 guarded=true 不被野外均衡器随机克隆加量，同时设 noRespawn=false + respawnAtHome=true，死后 16–30 秒在原驻守点满血刷新。
 */
const SPOTS = [
  ['talisman', -13, 70, { x0: -16, x1: -10, z0: 67, z1: 73 }],
  ['windling', 24, 50, { x0: 21, x1: 27, z0: 47, z1: 53 }],
  ['ridgebeast', -24, 44, { x0: -27, x1: -21, z0: 41, z1: 47 }],
  ['talisman', 5, 27, { x0: 2, x1: 8, z0: 24, z1: 30 }],
  ['windling', -10, -10, { x0: -13, x1: -7, z0: -13, z1: -7 }],
  ['talisman', -12, -54, { x0: -15, x1: -9, z0: -57, z1: -51 }],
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

export function nightroadMonsters() {
  if (list) return list;
  list = SPOTS.map(([kind, x, z, zone], i) => make(i + 1, kind, x, z, zone));
  return list;
}
