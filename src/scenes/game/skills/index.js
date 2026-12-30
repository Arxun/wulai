/**
 * 技能：参数、姿态、连段、判定（动画实现仍在 lib/animation/combatMoves.js）。
 *
 * 出招包装层：供剧情机制战（如第八程「晚宁·本能剑」只能守不能杀）注册攻击收势钩子。
 * 未注册钩子或钩子返回 false 时，行为与原 combatMoves 导出完全一致；
 * 钩子返回 true 时视为本次攻击已被小武自己收住（返回 false，不扣蓝、不进 CD、不结算伤害）。
 * 判定表 `combatMoves.js` 不改动。
 */
import {
  tryLightAttack as rawLightAttack,
  trySkill as rawSkill,
  tryWhirl as rawWhirl,
  tryWulai as rawWulai,
} from '../../../lib/animation/combatMoves';
import { physicalUnlockStatus } from './skillUnlocks';
import { combat, WHIRL_CD } from '../stores/combatStore';
import { planPhysicalCast, startMoveDash, moveOf } from '../../../lib/animation/combatMoves';

export {
  MOVES,
  COMBO,
  COMBO_GATE,
  COMBO_CANCEL,
  moveOf,
  movePose,
  moveProgress,
  tickMoves,
  resetMoves,
  applyMove,
  hitTest,
  craterHit,
} from '../../../lib/animation/combatMoves';

let attackRestraintHook = null;

/** 注册/注销攻击收势钩子。签名：(kind: 'light'|'skill'|'whirl'|'wulai', args) => boolean（true=拦截收势）。 */
export function setAttackRestraint(fn) {
  attackRestraintHook = typeof fn === 'function' ? fn : null;
}

export function attackRestraintActive() {
  return attackRestraintHook !== null;
}

export function tryLightAttack(world, opts) {
  if ((combat.frozen || 0) > 0) return false;
  if (attackRestraintHook && attackRestraintHook('light', [world, opts])) return false;
  return rawLightAttack(world, opts);
}

export function trySkill(world) {
  if ((combat.frozen || 0) > 0) return false;
  if (attackRestraintHook && attackRestraintHook('skill', [world])) return false;
  if (!physicalUnlockStatus('heavy').ok) return false;
  return rawSkill(world);
}

export function tryWhirl(world) {
  if ((combat.frozen || 0) > 0) return false;
  if (attackRestraintHook && attackRestraintHook('whirl', [world])) return false;
  if (!physicalUnlockStatus('whirl').ok) return false;
  return rawWhirl(world);
}

export function tryWulai(world, opts) {
  if ((combat.frozen || 0) > 0) return false;
  if (attackRestraintHook && attackRestraintHook('wulai', [world])) return false;
  return rawWulai(world);
}

/** 供非近战技能（如 Eteru 1–8 术法）复用收势钩子：返回 true 表示已被小武收住（不扣蓝、不进 CD、不结算伤害）。 */
export function attackRestraintCustom(kind = 'skill', worldArg) {
  if ((combat.frozen || 0) > 0) return true;
  return attackRestraintHook ? !!attackRestraintHook(kind, [worldArg]) : false;
}

/* =====================================================================
 * 派生连招统一执行入口（供键盘 J/K/E、鼠标左键与屏幕技能按钮共用）：
 * 与上方 try* 测试兼容导出分离——这里负责 MP 预检与实际扣蓝、回旋斩 CD 管理，
 * 并遵守 attackRestraint 剧情收势钩子与冰封禁招规则。
 * ===================================================================== */
let meleeTargetFinder = null;
/** 注入软锁定目标查找（由 Player 挂载时注入怪物表查询；Node 测试可直接注入假目标） */
export function setMeleeTargetFinder(fn) {
  meleeTargetFinder = typeof fn === 'function' ? fn : null;
}

function blockedBySkillRules(kind, args) {
  if ((combat.frozen || 0) > 0) return true;
  if (attackRestraintHook && attackRestraintHook(kind, args)) return true;
  return false;
}

function applyZhuihunSoftLock(world) {
  const mvReal = moveOf(world.move);
  const maxDash = mvReal.dashDist || 3.5;
  const dur = mvReal.time * (mvReal.dashDurFrac || 0.55);
  if (!meleeTargetFinder) {
    startMoveDash(world, maxDash, Math.sin(world.yaw), Math.cos(world.yaw), dur);
    return;
  }
  const t = meleeTargetFinder(world.x, world.z, world.yaw, 6.0);
  if (t && Number.isFinite(t.x) && Number.isFinite(t.z)) {
    const dx = t.x - world.x, dz = t.z - world.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.2) {
      // 吸附后停在离目标约 1.5m 处（不穿过怪身体），距离夹在 0.6~maxDash 内
      const dashD = Math.max(0.6, Math.min(maxDash, dist - 1.5));
      startMoveDash(world, dashD, dx, dz, dur);
      // 突进方向即攻击朝向（短吸附让刺击更准，不扭动过大角度：吸附锥由 targetFinder 控制）
      world.yaw = Math.atan2(dx, dz);
      return;
    }
  }
  startMoveDash(world, maxDash, Math.sin(world.yaw), Math.cos(world.yaw), dur);
}

export function performLightAttack(world, opts = {}) {
  const air = Boolean(opts?.air);
  const plan = planPhysicalCast(world, 'light');
  if (!plan.isDerive || air) return tryLightAttack(world, { air });
  if (blockedBySkillRules('light', [world, { air }])) return false;
  if ((combat.mp || 0) < plan.mpCost) {
    // 派生窗口蓝不够放裂地追击：关掉派生窗口退回普通普攻，保证乱按也有保底收招动作
    world.deriveWindow = 0;
    world.deriveFrom = '';
    return tryLightAttack(world, { air: false });
  }
  const ok = tryLightAttack(world, { air: false });
  if (ok) {
    combat.mp = Math.max(0, (combat.mp || 0) - plan.mpCost);
    if (plan.moveId === planZhui()) applyZhuihunSoftLock(world);
  }
  return ok;
}

function planZhui() { return 'zhui' + 'chong'; }

export function performSkill(world) {
  const wu = physicalUnlockStatus('heavy');
  if (!wu.ok) {
    combat.toast = wu.hint;
    combat.toastAge = 2.6;
    return false;
  }
  const plan = planPhysicalCast(world, 'skill');
  if ((combat.mp || 0) < plan.mpCost) {
    if (plan.isDerive) {
      // 连段派生横断斩蓝不够：保底退回接普通普攻下一段
      return tryLightAttack(world, {});
    }
    return false; // 与原 KeyK 行为一致：蓝不够普通崩击静默返回
  }
  if (blockedBySkillRules('skill', [world])) return false;
  const ok = trySkill(world);
  if (ok) combat.mp = Math.max(0, (combat.mp || 0) - plan.mpCost);
  return ok;
}

export function performWhirl(world) {
  const wu = physicalUnlockStatus('whirl');
  if (!wu.ok) {
    combat.toast = wu.hint;
    combat.toastAge = 2.6;
    return false;
  }
  const plan = planPhysicalCast(world, 'whirl');
  if (!plan.isDerive) {
    if (combat.whirlCd > 0) {
      combat.toast = `回旋斩冷却中 · ${Math.ceil(combat.whirlCd)}s`;
      combat.toastAge = 1.2;
      return false;
    }
    if ((combat.mp || 0) < plan.mpCost) {
      combat.toast = `蓝不够 · 回旋斩需要 ${plan.mpCost}`;
      combat.toastAge = 1.4;
      return false;
    }
    const ok = tryWhirl(world);
    if (ok) {
      combat.mp = Math.max(0, (combat.mp || 0) - plan.mpCost);
      combat.whirlCd = WHIRL_CD;
    }
    return ok;
  }
  // 派生·升风旋：轻量独立耗蓝，不占 10s 回旋斩 CD（受连段 deriveReturns 次数限制）
  if ((combat.mp || 0) < plan.mpCost) return tryLightAttack(world, {});
  if (blockedBySkillRules('whirl', [world])) return false;
  const ok = tryWhirl(world);
  if (ok) combat.mp = Math.max(0, (combat.mp || 0) - plan.mpCost);
  return ok;
}
