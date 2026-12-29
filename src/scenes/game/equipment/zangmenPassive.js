/**
 * 终极魔剑「血狱·葬门」专属被动「血煞狂潮」纯逻辑（不依赖 Three/React，可在 vitest 直接驱动）。
 *
 * 规则：
 * 1. 连击叠层增伤：每挥出一刀（0.16s 内一次横扫同时命中多个怪只算同一刀）叠 1 层狂潮，每层 +6% 伤害，最多 5 层（+30%）；
 *    4 秒内没有再命中敌人则层数清零重新计。叠层越高剑身猩红气场与脚下血环越亮。
 * 2. 暴击爆血刺：每次挥砍若发生暴击，在刀口目标处引爆一圈暗红血刺，对周围 splashRadius 米内其它未死敌人造成溅射伤害
 *    （每次挥砍最多引爆一次，横扫多目标暴击不会连环爆炸滚雪球；溅射伤害同样尊重目标 hpLock 锁血线）。
 * 3. 攻击吸血：挥砍对主目标实际造成伤害的 3% 回复自身生命（每次挥砍累计回血上限为最大生命的 3.5%，防止一刀扫十怪直接满血无敌）。
 *
 * 纯运行时不存档；换武器或死亡不额外惩罚，断档 4 秒自然清零。
 */

export const ZANGMEN_PASSIVE = Object.freeze({
  maxStacks: 5,
  damagePerStack: 0.06,
  stackWindowSec: 4.0,
  swingGroupSec: 0.16,
  lifestealRatio: 0.03,
  maxHealPerSwingRatio: 0.035,
  splashRadius: 3.6,
  splashRatio: 0.55,
});

export function createZangmenPassive() {
  const state = {
    stacks: 0,
    lastHitAt: -999,
    swingStartAt: -999,
    swingHeal: 0,
    swingBurstDone: false,
    bursts: [], // 供 3D 特效消费的一次性血刺爆发事件 { x, y, z, t }
  };

  function reset() {
    state.stacks = 0;
    state.lastHitAt = -999;
    state.swingStartAt = -999;
    state.swingHeal = 0;
    state.swingBurstDone = false;
    state.bursts.length = 0;
  }

  /** 当前有效狂潮层数（超过 4s 窗口自动视为 0，不改变内部计数直到下一刀）。 */
  function getStacks(nowSec) {
    if (state.stacks <= 0) return 0;
    if (nowSec - state.lastHitAt > ZANGMEN_PASSIVE.stackWindowSec) return 0;
    return state.stacks;
  }

  /** 主刀结算前调用：推进连击层数并返回加成后的主刀伤害。 */
  function boostMainDamage(baseDmg, nowSec) {
    const sameSwing = nowSec - state.swingStartAt <= ZANGMEN_PASSIVE.swingGroupSec;
    if (!sameSwing) {
      // 新的一刀：若距上一刀超过连击窗口则重新从 1 层起算，否则叠 1 层
      const withinCombo = nowSec - state.lastHitAt <= ZANGMEN_PASSIVE.stackWindowSec;
      state.stacks = withinCombo ? Math.min(ZANGMEN_PASSIVE.maxStacks, state.stacks + 1) : 1;
      state.swingStartAt = nowSec;
      state.swingHeal = 0;
      state.swingBurstDone = false;
    }
    state.lastHitAt = nowSec;
    const mult = 1 + state.stacks * ZANGMEN_PASSIVE.damagePerStack;
    return { dmg: Math.max(1, Math.round(baseDmg * mult)), stacks: state.stacks };
  }

  /**
   * 主刀按最终实际伤害扣血后调用：计算吸血与暴击血刺溅射（不修改主目标 hp）。
   * candidates 为附近怪物数组（元素需含 x, z, hp, dead? 等字段），返回的 splashes 由调用方扣血并走既有击杀结算。
   */
  function settleHit({ target, candidates = [], dealtDmg, crit, nowSec, currentHp, maxHp }) {
    const healCap = Math.max(0, maxHp * ZANGMEN_PASSIVE.maxHealPerSwingRatio - state.swingHeal);
    let heal = Math.min(healCap, Math.round(Math.max(0, dealtDmg) * ZANGMEN_PASSIVE.lifestealRatio));
    // 不超过当前生命与上限之间缺口
    heal = Math.min(heal, Math.max(0, maxHp - currentHp));
    state.swingHeal += heal;

    const splashes = [];
    let burstPos = null;
    if (crit && !state.swingBurstDone) {
      state.swingBurstDone = true;
      const burstDmg = Math.max(1, Math.round(dealtDmg * ZANGMEN_PASSIVE.splashRatio));
      for (const t of candidates) {
        if (!t || t === target || t.dead || t.hp <= 0) continue;
        if (Math.hypot(t.x - target.x, t.z - target.z) > ZANGMEN_PASSIVE.splashRadius) continue;
        let d = burstDmg;
        if (t.hpLock != null && t.hp - d < t.hpLock) d = Math.max(0, t.hp - t.hpLock);
        if (d <= 0) continue;
        splashes.push({ target: t, dmg: d });
      }
      burstPos = { x: target.x, y: target.y || 0, z: target.z, t: nowSec };
      state.bursts.push(burstPos);
    }
    return { heal, splashes, burstPos };
  }

  /** 3D 特效每帧调用：取出并清空待播放血刺爆发队列。 */
  function drainBursts() {
    if (!state.bursts.length) return [];
    const out = state.bursts.slice();
    state.bursts.length = 0;
    return out;
  }

  return { state, reset, getStacks, boostMainDamage, settleHit, drainBursts };
}

/** 全局唯一运行时实例（供 sim.js 扣血与 3D 特效/手持模型共用）。 */
export const zangmenPassive = createZangmenPassive();
