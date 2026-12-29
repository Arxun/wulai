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
  if (attackRestraintHook && attackRestraintHook('light', [world, opts])) return false;
  return rawLightAttack(world, opts);
}

export function trySkill(world) {
  if (attackRestraintHook && attackRestraintHook('skill', [world])) return false;
  if (!physicalUnlockStatus('heavy').ok) return false;
  return rawSkill(world);
}

export function tryWhirl(world) {
  if (attackRestraintHook && attackRestraintHook('whirl', [world])) return false;
  if (!physicalUnlockStatus('whirl').ok) return false;
  return rawWhirl(world);
}

export function tryWulai(world, opts) {
  if (attackRestraintHook && attackRestraintHook('wulai', [world])) return false;
  return rawWulai(world);
}

/** 供非近战技能（如 Eteru 1–8 术法）复用收势钩子：返回 true 表示已被小武收住（不扣蓝、不进 CD、不结算伤害）。 */
export function attackRestraintCustom(kind = 'skill', worldArg) {
  return attackRestraintHook ? !!attackRestraintHook(kind, [worldArg]) : false;
}
