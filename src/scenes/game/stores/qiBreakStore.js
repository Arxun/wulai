/**
 * 「破气强闪 · 破冰震气」（纯逻辑规则模块，零 three/DOM/音效依赖，Node 可直接单测）：
 * 借鉴流星 F 键爆气解围的清晰边界，结合本作「冰封」机制落地：
 * - 平时按「闪」（L）照旧是原普通闪避（1.1s 冷却、0.32s 无敌），不受本模块影响；
 * - 仅在角色处于「冰封」状态（combat.frozen > 0）按下「闪」时触发强闪判定：
 *   1) 若强闪独立冷却中 → 返回冷却失败，不解除冰封、不扣蓝、不碰普通闪 CD；
 *   2) 若内力 < 30 → 弹「内力不足，无法冲开冰封」，不解除冰封、不扣蓝、不碰普通闪 CD；
 *   3) 成功：扣 30 内力、进独立 10s 冷却、立即解除冰封并给 2.5s 免连冻保护、0.5s 无敌、瞬移冲出并震开周围 3.5m 小怪。
 */

export const QI_BREAK_SPEC = Object.freeze({
  mpCost: 30,
  cooldown: 10,
  radius: 3.8,          // 震气外扩最大半径（米）
  pushDist: 3.2,        // 对 3.5m 内贴身小怪的推开距离（米）
  pushTargetDist: 3.5,  // 震气判定圈半径：3.5m
  stunDuration: 0.85,   // 被震开小怪停顿时间（秒，不打伤害）
  invuln: 0.5,          // 强闪过程无敌秒数
  dashDuration: 0.2,    // 强闪位移时长
  dashDistance: 5.4,    // 强闪位移距离（略远于普通闪，冲出包围）
  freezeImmuneAfter: 2.5,
});

export const qiBreakState = {
  cd: 0,          // 独立 10s 冷却剩余秒数
  serial: 0,      // 每成功触发一次 +1，供视觉特效识别新的一次强闪
  lastX: 0, lastZ: 0,
  lastDirX: 0, lastDirZ: 1,
};

export function resetQiBreak() {
  qiBreakState.cd = 0;
  qiBreakState.serial = 0;
  qiBreakState.lastX = 0;
  qiBreakState.lastZ = 0;
  qiBreakState.lastDirX = 0;
  qiBreakState.lastDirZ = 1;
}

export function tickQiBreak(dt) {
  qiBreakState.cd = Math.max(0, qiBreakState.cd - Math.max(0, Math.min(0.2, Number(dt) || 0)));
}

/**
 * 纯判定：当前按「闪」是否进入强闪通道（只有冰封时才进入；普通状态永远走原普通闪）。
 */
export function isQiBreakContext(combatLike) {
  return Boolean(combatLike && (combatLike.frozen || 0) > 0);
}

/**
 * 纯结果预检：不修改任何状态。返回 { ok, reason, mpCost, cd }。
 */
export function checkQiBreak({ frozen = 0, mp = 0, cd = qiBreakState.cd } = {}) {
  if ((frozen || 0) <= 0) return { ok: false, reason: 'not_frozen' };
  if (cd > 1e-4) return { ok: false, reason: 'cd', cdLeft: cd };
  if ((mp || 0) < QI_BREAK_SPEC.mpCost) return { ok: false, reason: 'mp' };
  return { ok: true, reason: 'ok' };
}

/**
 * 计算被震开的小怪的新位置与停顿值（纯函数，不改原数组，不碰 Boss）。
 * isBossLike(m)：Boss / 脚本驱动 Boss 不被推开（但仍被气浪闪光提示）。
 */
export function computeQiBreakShock(monsters, px, pz, { radius = QI_BREAK_SPEC.pushTargetDist, pushDist = QI_BREAK_SPEC.pushDist, isBossLike } = {}) {
  const out = [];
  for (const m of monsters || []) {
    if (!m || m.dead || m.dissolved || m.spawned === false || m.hp <= 0) continue;
    const dx = m.x - px, dz = m.z - pz;
    const dist = Math.hypot(dx, dz);
    if (dist > radius) continue;
    const boss = isBossLike ? !!isBossLike(m) : Boolean(m.bossAi);
    if (boss) {
      out.push({ m, pushed: false, nx: m.x, nz: m.z, dist });
      continue;
    }
    const ux = dist > 1e-4 ? dx / dist : 1, uz = dist > 1e-4 ? dz / dist : 0;
    // 越贴身推得越远，推到震气圈外沿附近（至少离开到 radius 附近）
    const extra = pushDist * (1 - Math.min(1, dist / radius) * 0.35) + Math.max(0, radius - dist) * 0.6;
    out.push({ m, pushed: true, nx: m.x + ux * extra, nz: m.z + uz * extra, ux, uz, dist });
  }
  return out;
}

/** 成功后提交一次强闪状态（纯状态变更，返回本帧描述供上层做位移与特效） */
export function commitQiBreakSuccess(px, pz, dirX, dirZ) {
  qiBreakState.cd = QI_BREAK_SPEC.cooldown;
  qiBreakState.serial += 1;
  qiBreakState.lastX = px;
  qiBreakState.lastZ = pz;
  const len = Math.hypot(dirX, dirZ) || 1;
  qiBreakState.lastDirX = dirX / len;
  qiBreakState.lastDirZ = dirZ / len;
  return qiBreakState.serial;
}
