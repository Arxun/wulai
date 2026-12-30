/**
 * 架势条 / 削韧破防规则（纯 JS，不 import three / DOM / combatStore，Node 直接可测）。
 * 借鉴《流星》护架破防思路，落地为 Boss 与精英怪的架势博弈：
 * - Boss 与精英（血量较高或显式标记）拥有架势值；普通路边小怪不开启架势，保持割草手感；
 * - 普攻削少量架势，末段旋斩/派生技削中量，崩击/裂地追击/武来削大量；
 * - 一段时间未削架势（2.2s）后架势较快回升；破防期间停止回升；Boss 架势需持续压制多套连招才破，蹭刀不好触发；
 * - 架势打满触发「架势崩解」2.5s：Boss 定身无法出招（由 Boss runtime 读 postureBrokenT 暂停出招），
 *   受到近战伤害 +30%，破防结束架势清零重新累计。
 */

export const POSTURE_SPEC = Object.freeze({
  bossMax: 260,      // Boss 架势上限大幅提高（原 100 两套平A就破，现需持续压制多套连招）
  eliteMax: 120,     // 精英架势上限同步提高（原 70）
  duration: 2.5,     // 破防时长与收益保持原样：破防难得但收益高
  damageMult: 1.3,
  decayDelay: 2.2,   // 超过 2.2s 未命中架势开始回升（原 3.0s，蹭刀停手容易前功尽弃）
  decayPerSec: 18,   // 回升速度翻倍（原 9/s），不好靠零敲碎打硬磨
  eliteHpThreshold: 800,
});

/** 每招每次有效命中削去的架势点数（在 sim 命中 hitLock 门内调用，天然不会一帧多削） */
export const POSTURE_DAMAGE_BY_MOVE = Object.freeze({
  stab: 5,
  cleave: 6,
  slash: 7,
  spin: 11,
  plunge: 11,
  skill: 20,
  whirl: 6,
  wulai: 34,
  hengslash: 10,
  updraft: 13,
  liedi: 16,
  zhuichong: 10,
});

export function postureDamageForMove(moveId) {
  return POSTURE_DAMAGE_BY_MOVE[moveId] ?? 8;
}

export function postureMaxFor(m, spec = {}) {
  if (!m) return 0;
  let max;
  if (m.bossAi || spec.boss) max = POSTURE_SPEC.bossMax; // Boss 统一读最新上限，不被旧缓存值锁死
  else if (m.postureMax && Number.isFinite(m.postureMax)) max = m.postureMax;
  else max = POSTURE_SPEC.eliteMax;
  m.postureMax = max;
  return max;
}

export function supportsPosture(m, spec = {}) {
  if (!m || m.dead) return false;
  if (m.noPosture) return false;
  if (m.bossAi || spec.boss || m.isElite || spec.elite) return true;
  const hp = m.hpMax || spec.hp || m.maxHp || 0;
  return hp >= POSTURE_SPEC.eliteHpThreshold;
}

export function applyPostureOnHit(m, spec, moveId) {
  if (!supportsPosture(m, spec)) return { brokenJustNow: false, posture: 0, max: 0, broken: false };
  const max = postureMaxFor(m, spec);
  m.postureMax = max;
  if ((m.postureBrokenT || 0) > 0) {
    return { brokenJustNow: false, posture: 0, max, broken: true };
  }
  const add = postureDamageForMove(moveId);
  const next = (m.posture || 0) + add;
  m.postureIdleT = 0;
  if (next >= max) {
    m.posture = 0;
    m.postureBrokenT = POSTURE_SPEC.duration;
    m.postureBroken = true;
    return { brokenJustNow: true, posture: 0, max, broken: true };
  }
  m.posture = next;
  m.postureBroken = false;
  return { brokenJustNow: false, posture: next, max, broken: false };
}

export function tickPostureOnMonster(m, dt, frozen = false) {
  if (!m || m.dead) return;
  if (m.postureBrokenT == null && m.posture == null) return;
  if (m.postureBrokenT > 0) {
    if (!frozen) m.postureBrokenT = Math.max(0, m.postureBrokenT - dt);
    if (m.postureBrokenT <= 0) {
      m.postureBrokenT = 0;
      m.postureBroken = false;
      m.posture = 0;
      m.postureIdleT = 0;
    }
    return;
  }
  if (m.posture > 0) {
    m.postureIdleT = (m.postureIdleT || 0) + (frozen ? 0 : dt);
    if (!frozen && m.postureIdleT >= POSTURE_SPEC.decayDelay) {
      m.posture = Math.max(0, m.posture - POSTURE_SPEC.decayPerSec * dt);
    }
  }
}

export function postureDamageMult(m) {
  return m && (m.postureBrokenT || 0) > 0 ? POSTURE_SPEC.damageMult : 1;
}
