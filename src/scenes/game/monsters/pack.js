import { terrainHeight } from '../maps/ground';
import { MONSTER_KINDS } from './kinds';

/**
 * 当前这张图的怪表。
 * 谁在当前场景，谁就换绑；射线拾取和 AI 都读这一份，
 * 免得在别的图上还按黄山的怪表打人。
 */
let bound = null;
let boundOn = false;

export function bindMonsterPack(list) {
  bound = list;
  boundOn = true;
}

export function unbindMonsterPack() {
  bound = null;
  boundOn = false;
}

/** 当前场景的怪表。场景还没挂上时是空的 */
export function getMonsterPack() {
  return boundOn ? bound || [] : [];
}

/** 造一只怪。落地高度按当前图的地形算 */
export function makeMonsterState(id, kind, x, z, yaw = 0) {
  const spec = MONSTER_KINDS[kind];
  return {
    id,
    kind,
    x,
    y: terrainHeight(x, z),
    z,
    homeX: x,
    homeZ: z,
    yaw,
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
  };
}

/* 动态剧情怪表重算通知（供韩戍等只在触发后才进怪表的 Boss 使用；默认不触发，保持 buildMonsters 初始结果不变）。 */
let packRev = 0;
const packSubs = new Set();
export function bumpMonsterPack() {
  packRev += 1;
  for (const fn of packSubs) fn();
}
export function subscribeMonsterPack(fn) {
  packSubs.add(fn);
  return () => packSubs.delete(fn);
}
export function getMonsterPackRev() { return packRev; }
