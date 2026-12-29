/**
 * 第八程 · 晚宁·本能剑 三阶段机制（纯逻辑，不 import three、不碰 React）。
 *
 * 铁律（剧本与战斗附录）：
 * - 晚宁不可锁定、不可伤害、无血条；这里根本没有她的 HP 字段。
 * - 回返确认值 4400（33% = 1452，50% = 2200，66% = 2904）。
 * - 攻击/武来输入在外部 `skills/index.js` 被 `setAttackRestraint` 拦截收势：不扣蓝、不进 CD、无伤害；
 *   本模块收到攻击尝试只记录时间并触发「我不能砍她。」提示，不推进确认值。
 * - 阶段编号对齐附录「六.1 关卡节点」：阶段一 = 1、阶段二 = 2、阶段三 = 3（战前对峙未开打 = 0）。
 * - 失败：小武 HP 归零由外部结算回调报 `lethal: true`，进入 0.8s 红潮盖屏后回当前阶段检查点；
 *   不触发全局 `combat.dead`、不显示 Game Over；阶段起点阈值保留，`p2EventDone` 不重演。
 */

import { isPlayerInvulnerable } from '../stores/dodgeStore';

export const BLOODSEA_CONFIG = {
  total: 4400,
  thresholds: { p1: 1452, mid: 2200, p3: 2904 },
  // 用户 2026-12-28 拍板：回返确认再加快（原 2026-12-24 ×3，现提升到 ×5；阈值仍 4400，自然速率 130/135/160 点每秒 + 5 倍闪避奖励）
  confirmSpeed: 5,
  risePerSec: { 1: 26, 2: 27, 3: 32 },
  evadeBonus: { 1: 26, 2: 30, 3: 20 },
  // 攻击尝试后多少秒内视为「还没收住势」，暂停确认推进
  attackQuietSeconds: 1.8,
  // 离晚宁小于该距离视为「逼近」，不推进确认
  minApproachDist: 1.65,
  wadeSpeed: 2.4,
  restGap: [1.05, 1.85],
  blinkCooldown: 6.2,
  hesitateDuration: 1.8,
  qingConfirmSeconds: 2.4,
  qingRetreatMeters: 0.85,
  qingFallbackSeconds: 12, // 无契 50% 玩家没主动退半步时的兜底等待由 22s 缩短到 12s，防提速后卡在 2200 干等
  failCoverSeconds: 0.8,
  yieldSeconds: 2.2,
  protectLead: 1.6,
  protectSlashAt: 2.2,
  protectRecoverAt: 3.6,
  moves: {
    thrust: { windup: 0.5, active: 0.14, recover: 1.15, reach: 4.0, halfWidth: 0.62, damage: 190 },
    sweep: { windup: 0.65, active: 0.16, recover: 1.3, reach: 3.0, halfAngle: Math.PI * 0.34, damage: 205 },
    turnSlash: { windup: 0.8, active: 0.2, recover: 1.45, reach: 2.6, fullCircle: true, damage: 230 },
  },
};

/** 晚宁三阶段的初始/阶段起始站位（均在可走湿石与浅滩内）。 */
const PHASE_HOME = {
  1: { x: 0, z: -8.35 },
  2: { x: 0.8, z: -7.9 },
  3: { x: -0.6, z: -7.4 },
};

const listeners = new Set();

function bump() {
  rite.epoch += 1;
  for (const fn of listeners) fn(rite.epoch);
}

export function subscribeBloodsea(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 可变只读状态视图（供场景每帧读取，勿在模块外直接改字段）。 */
export const rite = {
  epoch: 0,
  present: false, // 晚宁是否已在血海浅滩站立（开场演出落位后为 true）
  on: false, // 机制战是否进行中
  finished: false,
  confirm: 0,
  phase: 0, // 0 对峙 / 1 / 2 / 3
  checkpointPhase: 1,
  pact: false,
  pactHesitated: false,
  qingwuExtraConfirm: false,
  qingwuConfirmed: false,
  p2EventDone: false,
  instinctProtect: false,
  protectDone: false,
  // 晚宁姿态
  x: 0,
  z: -8.35,
  yaw: 0, // 面朝方向（sin(yaw), cos(yaw)）
  swordPitch: 0.06, // 剑尖从下垂向前抬起的角度：0 垂水点水，1.57 水平前刺
  swordYaw: 0, // 剑相对晚宁面向的左右偏角（横斩/偏剑用）
  swordReach: 0, // 直刺出手时握柄前送距离（米）
  moveState: 'idle', // idle | telegraph | strike | recover | hesitate | protect | yield
  moveKind: null, // thrust | sweep | turnSlash | null
  moveT: 0,
  moveDur: 1,
  moveYaw: 0,
  moveMode: '', // 'pact' | 'qingwu' | ''
  telegraphProgress: 0,
  hitResolved: false,
  attackCooldown: 2.2,
  blinkCd: 3.5,
  comboCount: 0,
  failTimer: 0, // >0 表示红潮盖屏回检查点进行中
  yieldTimer: 0,
  protectTimer: 0,
  surge: 0, // 0..1 潮压水线不透明度/水位表现强度（只读输出给水面 uniform）
  surgeRadius: 24, // 潮压水线距战区中心的半径（米）：逼近时收缩，斩散后向外扩散
  warmGlow: 0, // 偏剑/护人瞬间极淡暖光强度
  rippleEpoch: 0, // 失忆步水面波纹次数
  lastAttackAttemptAt: -99,
  attackAttempts: 0,
  clock: 0,
  qing: null, // 无契多确认窗口内部状态
};

let finishCb = null;
let phaseCb = null;
let eventCb = null;
let rewardGiven = false;

export function resetBloodseaRite() {
  rite.present = false;
  rite.on = false;
  rite.finished = false;
  rite.confirm = 0;
  rite.phase = 0;
  rite.checkpointPhase = 1;
  rite.pact = false;
  rite.pactHesitated = false;
  rite.qingwuExtraConfirm = false;
  rite.qingwuConfirmed = false;
  rite.p2EventDone = false;
  rite.instinctProtect = false;
  rite.protectDone = false;
  rite.x = PHASE_HOME[1].x;
  rite.z = PHASE_HOME[1].z;
  rite.yaw = 0;
  rite.swordPitch = 0.06;
  rite.swordYaw = 0;
  rite.swordReach = 0;
  rite.moveState = 'idle';
  rite.moveKind = null;
  rite.moveT = 0;
  rite.moveDur = 1;
  rite.moveYaw = 0;
  rite.moveMode = '';
  rite.telegraphProgress = 0;
  rite.hitResolved = false;
  rite.attackCooldown = 2.2;
  rite.blinkCd = 3.5;
  rite.comboCount = 0;
  rite.failTimer = 0;
  rite.yieldTimer = 0;
  rite.protectTimer = 0;
  rite.surge = 0;
  rite.surgeRadius = 24;
  rite.warmGlow = 0;
  rite.rippleEpoch = 0;
  rite.lastAttackAttemptAt = -99;
  rite.attackAttempts = 0;
  rite.clock = 0;
  rite.qing = null;
  finishCb = null;
  phaseCb = null;
  eventCb = null;
  rewardGiven = false;
  bump();
}

/** 由外部在离开第八章或卸载时调用（默认状态不开启，避免串到别的图）。 */
export function setBloodseaPresent(present, position = null) {
  rite.present = Boolean(present);
  if (position) {
    rite.x = position.x;
    rite.z = position.z;
  }
  bump();
}

/** 外部判断是否应拦截玩家的攻击按键（仅血海机制战进行中拦截收势）。 */
export function bloodseaRestraintActive() {
  return rite.on && !rite.finished && rite.failTimer <= 0;
}

/**
 * 玩家按了攻击/技能/武来：由 skills/index.js 包装层在 `bloodseaRestraintActive()` 为 true 时调用。
 * 只记录收势时间戳与节流提示事件，不产生伤害、不扣蓝、不推进确认值。
 */
export function noteBloodseaAttackRestrained() {
  rite.lastAttackAttemptAt = rite.clock;
  rite.attackAttempts += 1;
  if (rite.clock - (noteBloodseaAttackRestrained._lastToast || -99) >= 2.2) {
    noteBloodseaAttackRestrained._lastToast = rite.clock;
    eventCb?.('restrained', { count: rite.attackAttempts });
  }
}

/** 外部把玩家摆到指定点用（纯逻辑内不直接改玩家坐标，通过 ctx 调用）。 */
function emit(name, data = {}) {
  eventCb?.(name, data);
}

/** 开启三阶段机制战。opts.pact 只读 CH05_pact；不读背包、不反写 CH05_pact。 */
export function startBloodseaRite(opts = {}) {
  resetBloodseaRite();
  rite.pact = Boolean(opts.pact);
  rite.present = true;
  rite.on = true;
  rite.finished = false;
  rite.phase = 1;
  rite.checkpointPhase = 1;
  rite.confirm = 0;
  rite.moveState = 'idle';
  rite.attackCooldown = 2.0;
  finishCb = typeof opts.onFinish === 'function' ? opts.onFinish : null;
  phaseCb = typeof opts.onPhase === 'function' ? opts.onPhase : null;
  eventCb = typeof opts.onEvent === 'function' ? opts.onEvent : null;
  noteBloodseaAttackRestrained._lastToast = -99;
  phaseCb?.(1);
  emit('start', { pact: rite.pact });
  bump();
}

/** 外部预演或检查点恢复后设置晚宁站位。 */
function placeWanning(x, z, yaw = 0) {
  rite.x = x;
  rite.z = z;
  rite.yaw = yaw;
  rite.moveYaw = yaw;
}

export function resetBloodseaToCheckpoint() {
  const p = rite.checkpointPhase || 1;
  rite.phase = p;
  const home = PHASE_HOME[p] || PHASE_HOME[1];
  placeWanning(home.x, home.z, 0);
  rite.moveState = p === 3 ? 'protect' : 'idle';
  rite.moveKind = null;
  rite.moveT = 0;
  rite.telegraphProgress = 0;
  rite.hitResolved = false;
  rite.attackCooldown = 2.3;
  rite.blinkCd = 3.2;
  rite.failTimer = 0;
  rite.qing = null;
  if (p === 1) rite.confirm = 0;
  else if (p === 2) rite.confirm = Math.max(BLOODSEA_CONFIG.thresholds.p1, rite.p2EventDone ? BLOODSEA_CONFIG.thresholds.mid + 20 : BLOODSEA_CONFIG.thresholds.p1);
  else rite.confirm = BLOODSEA_CONFIG.thresholds.p3;
  rite.surge = p === 3 ? 0.45 : 0;
  rite.surgeRadius = 16;
  rite.protectDone = false;
  if (p === 3) {
    rite.protectTimer = 0;
    rite.instinctProtect = false;
  }
  emit('checkpointReset', { phase: p, confirm: rite.confirm });
  bump();
}

function startMove(kind, player, ctx) {
  const spec = BLOODSEA_CONFIG.moves[kind];
  if (!spec) return;
  const dx = player.x - rite.x;
  const dz = player.z - rite.z;
  rite.moveYaw = Math.atan2(dx, dz);
  rite.moveKind = kind;
  rite.moveState = 'telegraph';
  rite.moveT = 0;
  rite.moveDur = spec.windup;
  rite.telegraphProgress = 0;
  rite.hitResolved = false;
  emit('telegraph', { kind, windup: spec.windup, x: rite.x, z: rite.z, yaw: rite.moveYaw });
  void ctx;
}

function inMoveRange(kind, px, pz) {
  const spec = BLOODSEA_CONFIG.moves[kind];
  const dx = px - rite.x;
  const dz = pz - rite.z;
  const dist = Math.hypot(dx, dz);
  if (spec.fullCircle) return dist <= spec.reach;
  const fx = Math.sin(rite.moveYaw);
  const fz = Math.cos(rite.moveYaw);
  const along = dx * fx + dz * fz;
  const side = Math.abs(dx * fz - dz * fx);
  if (kind === 'thrust') return along >= -0.1 && along <= spec.reach && side <= spec.halfWidth;
  if (dist > spec.reach) return false;
  const ang = Math.atan2(dx, dz);
  let diff = ang - rite.moveYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= spec.halfAngle;
}

/** 失忆步：挑一个玩家侧后方的短距落点；绝不落深水、不出战区、不穿到不可走处。 */
export function pickBloodseaBlinkSpot(px, pz, isWalkable) {
  const dx = px - rite.x;
  const dz = pz - rite.z;
  const base = Math.atan2(dx, dz);
  // 侧后方候选角度：优先两侧绕行，不直怼玩家脸
  const offsets = [1.15, -1.15, 1.65, -1.65, 0.75, -0.75, 2.05, -2.05];
  const dists = [2.6, 3.1, 2.3];
  for (const d of dists) {
    for (const off of offsets) {
      const a = base + off;
      const nx = px + Math.sin(a) * d;
      const nz = pz + Math.cos(a) * d;
      if (!isWalkable(nx, nz)) continue;
      const wb = { cx: 0, cz: -3.5, rx: 12.5, rz: 9.5 };
      if (Math.abs(nx - wb.cx) > wb.rx || nz < wb.cz - wb.rz || nz > wb.cz + wb.rz) continue;
      const dPlayer = Math.hypot(nx - px, nz - pz);
      if (dPlayer < 1.85 || dPlayer > 4.4) continue;
      return { x: nx, z: nz };
    }
  }
  return null;
}

function chooseAction(player, ctx) {
  const dist = Math.hypot(player.x - rite.x, player.z - rite.z);
  // P2 起概率失忆步绕侧
  if (rite.phase >= 2 && rite.blinkCd <= 0 && dist < 8.5 && rite.moveMode !== 'pactHold') {
    const spot = pickBloodseaBlinkSpot(player.x, player.z, ctx.isWalkable);
    if (spot) {
      placeWanning(spot.x, spot.z, Math.atan2(player.x - spot.x, player.z - spot.z));
      rite.blinkCd = BLOODSEA_CONFIG.blinkCooldown * (0.85 + (rite.comboCount % 3) * 0.12);
      rite.rippleEpoch += 1;
      emit('blink', { x: spot.x, z: spot.z, ripple: rite.rippleEpoch });
      // 失忆步后立即接一招，前摇仍完整可读
      const kind = dist < 2.8 && rite.phase >= 2 ? 'turnSlash' : 'sweep';
      startMove(kind, player, ctx);
      return;
    }
    rite.blinkCd = 1.2;
  }
  if (dist > 4.6) {
    rite.attackCooldown = 0.35;
    return;
  }
  rite.comboCount += 1;
  let kind;
  if (rite.phase === 1) {
    kind = rite.comboCount % 3 === 0 ? 'sweep' : rite.comboCount % 2 === 0 ? 'sweep' : 'thrust';
    if (dist > 3.1) kind = 'thrust';
  } else if (rite.phase === 2) {
    kind = dist < 2.6 && rite.comboCount % 2 === 1 ? 'turnSlash' : rite.comboCount % 2 === 0 ? 'sweep' : 'thrust';
  } else {
    kind = dist < 2.8 || rite.comboCount % 2 === 1 ? 'turnSlash' : 'sweep';
  }
  startMove(kind, player, ctx);
}

function advancePhases(player, ctx) {
  const C = BLOODSEA_CONFIG;
  if (rite.phase === 1 && rite.confirm >= C.thresholds.p1) {
    rite.phase = 2;
    rite.checkpointPhase = 2;
    rite.confirm = Math.max(rite.confirm, C.thresholds.p1);
    rite.moveState = 'idle';
    rite.moveKind = null;
    rite.attackCooldown = 2.2;
    emit('phase', { phase: 2, confirm: rite.confirm });
    phaseCb?.(2);
  } else if (rite.phase === 2 && rite.confirm >= C.thresholds.p3 && rite.p2EventDone) {
    rite.phase = 3;
    rite.checkpointPhase = 3;
    rite.confirm = Math.max(rite.confirm, C.thresholds.p3);
    rite.moveState = 'protect';
    rite.moveKind = null;
    rite.protectTimer = 0;
    rite.protectDone = false;
    // 潮压起：晚宁横身挡到玩家与潮头之间（落点选在玩家靠深水一侧的湿石，且不逼近重叠）
    placeWanning(player.x, Math.max(-10.2, player.z - 2.4), 0);
    if (!ctx.isWalkable(rite.x, rite.z)) placeWanning(0, -7.6, 0);
    emit('phase', { phase: 3, confirm: rite.confirm });
    phaseCb?.(3);
  } else if (rite.phase === 3 && rite.confirm >= C.total && rite.protectDone && !rite.finished && rite.moveState !== 'yield') {
    rite.moveState = 'yield';
    rite.moveKind = null;
    rite.moveT = 0;
    rite.yieldTimer = C.yieldSeconds;
    emit('yield', {});
  }
}

/**
 * 每帧推进。ctx 形状：
 *   player: { x, z }
 *   playerSafe: boolean            （玩家在可走湿石上，不在深水推回区）
 *   isWalkable: (x, z) => boolean  （晚宁落点可走且非深水）
 *   applyPlayerDamage: (rawDmg, fromPos) => { dealt: number, lethal: boolean }
 *   movePlayer: (x, z) => void      （可选：护人撞开半步）
 */
export function tickBloodsea(dt, ctx) {
  if (!rite.present) return;
  const step = Math.min(Math.max(dt, 0), 0.1);
  rite.clock += step;
  const C = BLOODSEA_CONFIG;
  const player = ctx.player || { x: 0, z: 0 };

  // 暖光缓退
  if (rite.warmGlow > 0) rite.warmGlow = Math.max(0, rite.warmGlow - step * 0.7);

  // 未开打（对峙）：晚宁垂剑站在浅滩，缓慢转向玩家方向
  if (!rite.on) {
    const dx = player.x - rite.x;
    const dz = player.z - rite.z;
    if (Math.hypot(dx, dz) > 1e-3) {
      let diff = Math.atan2(dx, dz) - rite.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rite.yaw += diff * Math.min(1, step * 2.2);
    }
    rite.swordPitch += (0.06 - rite.swordPitch) * Math.min(1, step * 5);
    rite.swordYaw *= Math.max(0, 1 - step * 5);
    rite.swordReach *= Math.max(0, 1 - step * 5);
    return;
  }
  if (rite.finished) {
    rite.swordPitch += (0.06 - rite.swordPitch) * Math.min(1, step * 3);
    rite.swordYaw *= Math.max(0, 1 - step * 3);
    rite.swordReach *= Math.max(0, 1 - step * 3);
    return;
  }

  // 失败红潮盖屏：晚宁停手等，0.8s 后回检查点
  if (rite.failTimer > 0) {
    rite.failTimer -= step;
    rite.swordPitch += (0.1 - rite.swordPitch) * Math.min(1, step * 8);
    rite.swordYaw *= Math.max(0, 1 - step * 8);
    if (rite.failTimer <= 0) {
      resetBloodseaToCheckpoint();
    }
    return;
  }

  const distPlayer = Math.hypot(player.x - rite.x, player.z - rite.z);

  // ---- 三阶段特定分支：P2 50% 有契偏剑 / 无契多确认 ----
  if (rite.phase === 2 && !rite.p2EventDone && rite.confirm >= C.thresholds.mid) {
    rite.confirm = C.thresholds.mid;
    rite.p2EventDone = true;
    rite.moveKind = null;
    rite.hitResolved = true;
    if (rite.pact) {
      rite.pactHesitated = true;
      rite.moveState = 'hesitate';
      rite.moveT = 0;
      rite.moveDur = C.hesitateDuration;
      // 剑锋偏开斜划进旁边暗红水里
      rite.moveYaw = rite.yaw + 0.55;
      rite.warmGlow = 0.55;
      emit('pactHesitate', { duration: C.hesitateDuration });
    } else {
      rite.qingwuExtraConfirm = true;
      rite.moveState = 'recover';
      rite.moveT = 0;
      rite.moveDur = 1.4;
      rite.attackCooldown = 3.2;
      rite.qing = {
        active: true,
        elapsed: 0,
        retreatFromX: player.x,
        retreatFromZ: player.z,
        retreatAccum: 0,
        stillTime: 0,
        done: false,
        lastX: player.x,
        lastZ: player.z,
      };
      emit('qingwuConfirmStart', {});
    }
    bump();
    return;
  }

  // 无契青芜多确认窗口进度（与晚宁普通招式并行不冲突，但窗口内晚宁放缓出剑）
  if (rite.qing && rite.qing.active && !rite.qing.done) {
    const q = rite.qing;
    q.elapsed += step;
    const moveStep = Math.hypot(player.x - q.lastX, player.z - q.lastZ);
    q.lastX = player.x;
    q.lastZ = player.z;
    // 远离晚宁方向的位移累计为退半步
    const toQingBefore = Math.hypot(q.retreatFromX - rite.x, q.retreatFromZ - rite.z);
    const toQingNow = distPlayer;
    if (toQingNow > toQingBefore || moveStep > 0.02) {
      const away = ((player.x - rite.x) / (distPlayer || 1)) * (player.x - q.lastX) + ((player.z - rite.z) / (distPlayer || 1)) * (player.z - q.lastZ);
      if (away > 0) q.retreatAccum += away;
    }
    const quiet = rite.clock - rite.lastAttackAttemptAt >= C.attackQuietSeconds;
    const backed = q.retreatAccum >= C.qingRetreatMeters || distPlayer >= toQingBefore + C.qingRetreatMeters;
    if (backed && quiet) q.stillTime += step;
    else q.stillTime = Math.max(0, q.stillTime - step * 0.5);

    if ((backed && q.stillTime >= C.qingConfirmSeconds) || q.elapsed >= C.qingFallbackSeconds) {
      q.done = true;
      q.active = false;
      rite.qingwuConfirmed = true;
      emit('qingwuConfirmed', { automatic: q.elapsed >= C.qingFallbackSeconds });
    }
  }

  // ---- 晚宁招式/移动状态机 ----
  let wantPitch = 0.14; // 垂剑点水（微向前倾）
  let wantYaw = 0;
  let wantReach = 0;
  if (rite.moveState === 'hesitate') {
    rite.moveT += step;
    wantPitch = 0.58; // 剑尖偏开斜划进旁边暗红水里
    wantYaw = 0.95;
    rite.yaw = rite.moveYaw;
    if (rite.moveT >= rite.moveDur) {
      rite.moveState = 'recover';
      rite.moveT = 0;
      rite.moveDur = 1.1;
      rite.attackCooldown = 1.4;
      rite.confirm = Math.max(rite.confirm, C.thresholds.mid + 18);
      emit('pactHesitateEnd', {});
    }
  } else if (rite.moveState === 'protect') {
    rite.protectTimer += step;
    const t = rite.protectTimer;
    if (t < C.protectLead) {
      // 潮头涌起，从外海逼近石脊；晚宁猛地抬剑转身朝潮头方向
      wantPitch = 1.52;
      wantYaw = -0.55;
      rite.yaw = Math.PI;
      rite.surge = Math.min(1, t / C.protectLead);
      rite.surgeRadius = 24 - (24 - 6.2) * (t / C.protectLead);
    } else if (t < C.protectRecoverAt) {
      wantPitch = 1.46;
      wantYaw = 1.3;
      if (!rite.instinctProtect) {
        rite.instinctProtect = true;
        rite.warmGlow = 0.65;
        rite.surge = 1.0;
        // 晚宁把玩家从石脊边撞开半步（朝石脊内侧安全方向，由 ctx 决定是否位移）
        ctx.movePlayer?.(player.x + (player.x >= 0 ? 0.9 : -0.9), player.z + 1.2);
        emit('protectSlash', {});
      }
      // 一剑斩散：潮头散成向外回落的暗红水圈
      rite.surge = Math.max(0.15, 1 - (t - C.protectLead) * 0.9);
      rite.surgeRadius = 6.2 + (t - C.protectLead) * 7.5;
    } else {
      wantPitch = 0.42;
      rite.surge = Math.max(0, rite.surge - step * 0.2);
      if (!rite.protectDone) {
        rite.protectDone = true;
        emit('protectDone', {});
      }
    }
  } else if (rite.moveState === 'yield') {
    rite.moveT += step;
    rite.yieldTimer -= step;
    wantPitch = 0.05; // 剑尖慢慢垂回水面
    if (rite.yieldTimer <= 0 && !rite.finished) {
      rite.finished = true;
      rite.on = false;
      rite.confirm = C.total;
      rite.moveState = 'idle';
      rite.surge = 0;
      rite.surgeRadius = 24;
      rite.rippleEpoch += 1; // 剑尖点水轻响的一圈涟漪
      if (!rewardGiven) {
        rewardGiven = true;
        finishCb?.({ confirm: C.total, pact: rite.pact });
      }
      emit('done', { confirm: C.total });
      bump();
      return;
    }
  } else if (rite.moveState === 'telegraph') {
    const spec = C.moves[rite.moveKind];
    rite.moveT += step;
    rite.telegraphProgress = Math.min(1, rite.moveT / spec.windup);
    if (rite.moveKind === 'thrust') { wantPitch = 1.32; wantYaw = -0.12; wantReach = -0.12; }
    else if (rite.moveKind === 'sweep') { wantPitch = 1.42; wantYaw = -1.05; }
    else { wantPitch = 1.78; wantYaw = 1.25; }
    if (rite.moveT >= spec.windup) {
      rite.moveState = 'strike';
      rite.moveT = 0;
      rite.moveDur = spec.active;
      rite.hitResolved = false;
    }
  } else if (rite.moveState === 'strike') {
    const spec = C.moves[rite.moveKind];
    rite.moveT += step;
    if (rite.moveKind === 'thrust') { wantPitch = 1.58; wantYaw = 0; wantReach = 0.42; }
    else if (rite.moveKind === 'sweep') { wantPitch = 1.48; wantYaw = 1.1; wantReach = 0.12; }
    else { wantPitch = 1.48; wantYaw = -2.2; wantReach = 0.1; }
    if (!rite.hitResolved) {
      rite.hitResolved = true;
      const hit = inMoveRange(rite.moveKind, player.x, player.z);
      emit('strike', { kind: rite.moveKind, hit, x: rite.x, z: rite.z, yaw: rite.moveYaw });
      if (hit && ctx.applyPlayerDamage && !isPlayerInvulnerable()) {
        const res = ctx.applyPlayerDamage(spec.damage, { x: rite.x, z: rite.z }) || {};
        if (res.lethal) {
          rite.failTimer = C.failCoverSeconds;
          rite.moveState = 'recover';
          rite.moveT = 0;
          emit('fail', { phase: rite.checkpointPhase });
          bump();
          return;
        }
      } else {
        const quiet = rite.clock - rite.lastAttackAttemptAt >= C.attackQuietSeconds;
        if (quiet && ctx.playerSafe !== false) {
          rite.confirm += (C.evadeBonus[rite.phase] || 20) * (C.confirmSpeed || 1);
          emit('evade', { kind: rite.moveKind });
        }
      }
    }
    if (rite.moveT >= rite.moveDur) {
      rite.moveState = 'recover';
      rite.moveT = 0;
      rite.moveDur = spec.recover;
    }
  } else if (rite.moveState === 'recover') {
    rite.moveT += step;
    wantPitch = 0.2;
    wantYaw = 0.08;
    if (rite.moveT >= rite.moveDur) {
      rite.moveState = 'idle';
      rite.moveKind = null;
      rite.moveT = 0;
      rite.attackCooldown = C.restGap[0] + ((rite.comboCount * 37) % 100) / 100 * (C.restGap[1] - C.restGap[0]);
      if (rite.qing?.active) rite.attackCooldown += 0.9;
    }
  } else {
    // idle：缓慢走位保持可读距离，不追进深水
    rite.moveT += step;
    wantPitch = 0.85;
    const dx = player.x - rite.x;
    const dz = player.z - rite.z;
    if (distPlayer > 1e-3) rite.yaw = Math.atan2(dx, dz);
    rite.attackCooldown -= step;
    rite.blinkCd -= step;
    // P3 护人完成后不再主动贴脸出剑，只缓慢横剑呼吸等玩家收势（剧本：她还会护人，慢慢停手）
    if (rite.phase === 3 && rite.protectDone) {
      rite.attackCooldown = Math.max(rite.attackCooldown, 1.2);
      if (distPlayer < 4.2) {
        // 玩家太近时她缓慢退半步到浅滩，不追人
        const back = Math.min(0.7, 4.2 - distPlayer) * step;
        const nx = rite.x - (dx / (distPlayer || 1)) * back * 2;
        const nz = rite.z - (dz / (distPlayer || 1)) * back * 2;
        if (ctx.isWalkable(nx, nz)) placeWanning(nx, nz, rite.yaw);
      }
    } else {
      let moveX = 0;
      let moveZ = 0;
      if (distPlayer > 4.2) {
        moveX = dx / distPlayer;
        moveZ = dz / distPlayer;
      } else if (distPlayer < 2.2) {
        // 横向滑步侧移，避免硬贴玩家
        moveX = (dz / distPlayer) * (rite.comboCount % 2 ? 1 : -1);
        moveZ = (-dx / distPlayer) * (rite.comboCount % 2 ? 1 : -1);
      }
      const speed = C.wadeSpeed * (rite.phase >= 2 ? 1.15 : 1);
      if (moveX || moveZ) {
        const nx = rite.x + moveX * speed * step;
        const nz = rite.z + moveZ * speed * step;
        if (ctx.isWalkable(nx, nz)) placeWanning(nx, nz, rite.yaw);
      }
      if (rite.attackCooldown <= 0) chooseAction(player, ctx);
    }
  }

  const snapRate = rite.moveState === 'strike' ? 32 : 11;
  rite.swordPitch += (wantPitch - rite.swordPitch) * Math.min(1, step * snapRate);
  rite.swordYaw += (wantYaw - rite.swordYaw) * Math.min(1, step * (rite.moveState === 'strike' ? 36 : 10));
  rite.swordReach += (wantReach - rite.swordReach) * Math.min(1, step * 22);

  // ---- 回返确认值自然增长（收势 + 不逼近 + 在湿石安全区）----
  if (!rite.finished && rite.moveState !== 'yield' && !(rite.phase === 3 && !rite.protectDone)) {
    const quiet = rite.clock - rite.lastAttackAttemptAt >= C.attackQuietSeconds;
    const notCrowding = distPlayer >= C.minApproachDist;
    if (quiet && notCrowding && ctx.playerSafe !== false) {
      let rate = C.risePerSec[rite.phase] || 25;
      if (rite.qing?.active && !rite.qing.done) rate *= 0.5;
      let cap = C.total;
      if (rite.phase === 1) cap = C.thresholds.p1;
      if (rite.phase === 2 && rite.qing?.active && !rite.qing.done) cap = C.thresholds.mid;
      if (rite.phase === 2 && rite.p2EventDone) cap = C.thresholds.p3;
      if (rite.phase === 3) cap = C.total; // 护人完成后继续收势即可涨满 4400 触发停手
      rite.confirm = Math.min(cap, rite.confirm + rate * (C.confirmSpeed || 1) * step);
    }
  }

  advancePhases(player, ctx);
}
