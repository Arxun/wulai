/**
 * 跳跃躲地面范围技能 & 「闪」（瞬移闪避）纯规则与计时状态（零 imports 独立模块）。
 *
 * 独立不 import combatStore，因此 combatStore、各 Boss runtime、UI 都可单向 import 它，绝无循环依赖。
 * Player.jsx 每帧把主角脚底离地高度写入 backstepState.playerAirHeight，所有判定直接无参读取。
 */

/** 跳跃离地达到该高度（米）即可越过地面红圈/地面冲击波/地面火圈（点按最小跳高 1.15m，起跳约 0.06s 即达线） */
export const JUMP_DODGE_MIN_HEIGHT = 0.38;

export const BACKSTEP_SPEC = Object.freeze({
  cooldown: 1.1,   // 后撤步冷却 1.1 秒
  duration: 0.2,   // 瞬移位移时长 0.2 秒（前段爆发最快，末段收稳）
  distance: 5.2,   // 单次总位移 5.2 米（受碰撞体阻挡不穿墙）
  invuln: 0.32,    // 无敌帧 0.32 秒（期间免疫一切伤害与地面范围圈）
});

export const backstepState = {
  cd: 0,                 // 剩余冷却（秒）
  t: 0,                  // 本次位移已推进时间
  dur: BACKSTEP_SPEC.duration,
  dirX: 0, dirZ: -1,     // 世界系单位位移方向
  invuln: 0,             // 剩余无敌秒数
  playerAirHeight: 0,    // 主角当前脚底离地高度（米），由 Player 每帧写入
  serial: 0,             // 发动序号，供残影特效识别新一次发动
  active: false,         // 是否正处于 0.2s 位移窗口中
};

export function isPlayerInvulnerable() {
  return backstepState.invuln > 1e-4;
}

export function canJumpDodgeGroundSkill(height = backstepState.playerAirHeight) {
  return Number.isFinite(height) && height >= JUMP_DODGE_MIN_HEIGHT;
}

/** 地面红圈/范围圈/地面火圈/地面雷池通用豁免：跳跃够高 或 后撤步无敌中 */
export function canGroundAoeDodge(height) {
  return isPlayerInvulnerable() || canJumpDodgeGroundSkill(height);
}

export function backstepProgressRatio(t, dur = BACKSTEP_SPEC.duration) {
  const tau = Math.max(0, Math.min(1, t / Math.max(0.01, dur)));
  return 1 - (1 - tau) * (1 - tau);
}

export function backstepStepDistance(prevT, nextT, distance = BACKSTEP_SPEC.distance, dur = BACKSTEP_SPEC.duration) {
  const a = backstepProgressRatio(prevT, dur);
  const b = backstepProgressRatio(Math.max(prevT, nextT), dur);
  return (b - a) * distance;
}

/** 后撤方向：有方向输入（世界系向量）时朝输入方向闪，无输入时朝角色面朝反向（正后方）后撤 */
export function computeBackstepDir(moveDirX, moveDirZ, yaw) {
  const len = Math.hypot(moveDirX || 0, moveDirZ || 0);
  if (len > 0.2) return { x: moveDirX / len, z: moveDirZ / len };
  return { x: -Math.sin(yaw) + 0, z: -Math.cos(yaw) + 0 }; // +0 把 -Math.sin(0) 产生的 -0 归一为 +0
}

export function tryStartBackstep(dirX, dirZ) {
  if (backstepState.cd > 1e-4 || backstepState.active) return false;
  const len = Math.hypot(dirX, dirZ) || 1;
  backstepState.dirX = dirX / len;
  backstepState.dirZ = dirZ / len;
  backstepState.t = 0;
  backstepState.dur = BACKSTEP_SPEC.duration;
  backstepState.invuln = Math.max(backstepState.invuln, BACKSTEP_SPEC.invuln);
  backstepState.cd = BACKSTEP_SPEC.cooldown;
  backstepState.distance = BACKSTEP_SPEC.distance;
  backstepState.active = true;
  backstepState.serial += 1;
  return true;
}

/** 每帧推进 cd / 无敌 / 位移窗口，返回本帧应位移的距离米数 */
export function tickBackstep(dt) {
  const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
  backstepState.cd = Math.max(0, backstepState.cd - step);
  backstepState.invuln = Math.max(0, backstepState.invuln - step);
  if (!backstepState.active) return 0;
  const prevT = backstepState.t;
  const nextT = prevT + step;
  const clampedNext = Math.min(backstepState.dur, nextT);
  backstepState.t = clampedNext;
  if (nextT >= backstepState.dur) backstepState.active = false;
  return backstepStepDistance(prevT, clampedNext, backstepState.distance || BACKSTEP_SPEC.distance, backstepState.dur);
}

export function cancelBackstepMotion() {
  backstepState.active = false;
  backstepState.t = backstepState.dur;
}

/** 破气强闪专用瞬移冲刺：复用 backstep 位移与无敌通道，但【不写入也不检查 backstepState.cd】（独立走强闪自己的 CD） */
export function startQiBreakDash(dirX, dirZ, { duration = 0.2, invuln = 0.5, distance = 5.4 } = {}) {
  const len = Math.hypot(dirX, dirZ) || 1;
  backstepState.dirX = dirX / len;
  backstepState.dirZ = dirZ / len;
  backstepState.t = 0;
  backstepState.dur = duration;
  backstepState.invuln = Math.max(backstepState.invuln, invuln);
  backstepState.distance = distance;
  backstepState.active = true;
  backstepState.serial += 1;
  return true;
}

export function resetBackstep() {
  backstepState.cd = 0;
  backstepState.t = 0;
  backstepState.invuln = 0;
  backstepState.active = false;
  backstepState.dirX = 0;
  backstepState.dirZ = -1;
}
