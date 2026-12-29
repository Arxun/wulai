import { canGroundAoeDodge, isPlayerInvulnerable } from '../stores/dodgeStore';

/**
 * 第八程 · 主线镇守 Boss「血海魔主」战斗纯逻辑（不 import three、不碰 React；闪避/跳跃豁免读取纯规则 dodgeStore）。
 *
 * 故事位置：晚宁「本能剑」三阶段守完 → 小武想拉晚宁离开 → 血海潮浪偷袭小武 → 晚宁本能撞开他、一剑劈散潮浪
 * （她护的就是小武本人）→「你为什么不走 / 因为你在下面」对白 → 血海魔主破海升起拦住去路不让带人走 →
 * 玩家拔刀打魔主（真正可伤害、可击杀打退、有血条的 Boss；攻击不拦截）→ 魔躯打散退回血海深处 →
 * 触发石台崩裂与血潮奔涌剧情（晚宁是活人真身，血海泡记忆不泡命她不会有事；小武等人是肉身必须撤）→
 * 小武不舍、青芜劝并拉着走 → 进 ch8-steps 大逃亡。
 *
 * 模型与动作由 tools/monsters/build_bloodsea_lord.py 生成（30fps）：
 *  - 动作片段时长（秒）：Idle 2.433 / Walk 1.433 / Attack 0.933 / Combo2 1.133 / Slam 1.6 /
 *    TideLash 1.333 / TideSpray 1.467 / Charge 1.267 / Roar 1.467 / Defeat 2.2
 *  - 命中帧换算（第 1 帧在 t=0）：第 16 帧 = 15/30 = 0.50s，第 18 帧 = 17/30 ≈ 0.567s，第 30 帧 = 29/30 ≈ 0.967s。
 */

export const BLOOD_LORD_NAME = '血海魔主';

export const BLOOD_LORD_CONFIG = {
  maxHp: 28000,
  def: 45,
  xp: 12000,
  // 竞技场约束：Boss 不追出主石脊/观察台战区外缘，也不踩深水（isWalkable 由外部注入 walkSdf < 阈值）
  arena: { cx: 0, cz: 2.5, r: 23.5 },
  speed: { 1: 3.3, 2: 3.8, 3: 4.25 },
  coolAfter: { 1: 0.55, 2: 0.42, 3: 0.3 },
  approachRange: 5.4, // 小于该距离优先原地起招，大于则继续逼近
  leashStopDist: 2.1, // 距玩家多近不再往前贴（防止模型重叠）
  wipeSeconds: 1.7,
  teaseSeconds: 2.85,
  teaseSlashAt: 1.2,
  roarSeconds: 2.1,
  defeatSeconds: 2.2,
  wanSafe: { x: -4.6, z: -8.5 }, // Boss 战中晚宁退在浅滩西侧安全处（不可锁、不受伤害、远离 Boss 刀口）
  spawnWater: { x: 0, z: -12.6 }, // 从北面血海浅滩升起的位置
  homeStone: { x: 0, z: -3.4 },   // 升到主石脊上的站位
};

/**
 * 招式表。所有时间均为原速（animSpeed=1）秒数；三阶段整体提速时 dur 与 hitTimes/dash/lockTime 统一除以 animSpeed，
 * 保证动画挥刀帧与伤害判定帧始终一致。
 * shape.kind：'rect'（前向矩形）、'sector'（扇形）、'circle'（自身圆）、'lane'（直线长条潮索/冲撞道）。
 */
export const LORD_MOVES = {
  slash1: {
    label: '重劈',
    clip: 'Attack',
    dur: 28 / 30, // 0.933s
    hits: [(16 - 1) / 30], // 0.50s
    lockTime: 0.2,
    shape: { kind: 'rect', len: 6.2, halfW: 2.2, frontOffset: 0.0 },
    dmg: 150,
    warn: '魔主重劈：往两侧横闪出前方红区！',
  },
  combo2: {
    label: '横扫',
    clip: 'Combo2',
    dur: 34 / 30, // 1.133s
    hits: [(18 - 1) / 30], // 0.567s
    lockTime: 0.22,
    shape: { kind: 'sector', r: 6.6, halfAngle: Math.PI * 0.52 },
    dmg: 165,
    warn: '大范围横扫：按「闪」或往两侧闪出扇形红区！',
  },
  slam: {
    label: '潮震重砸',
    clip: 'Slam',
    dur: 48 / 30, // 1.6s
    hits: [(30 - 1) / 30], // 0.967s
    lockTime: 0.4,
    shape: { kind: 'circle', r: 6.5 },
    dmg: 205,
    warn: '潮震重砸：跑出红圈或跳起躲开！',
    fx: 'shock',
  },
  lash: {
    label: '潮索',
    clip: 'TideLash',
    dur: 40 / 30, // 1.333s
    hits: [15 / 30], // 0.50s
    lockTime: 0.2,
    shape: { kind: 'lane', len: 14.5, halfW: 1.3 },
    dmg: 138,
    pull: 1.8,
    warn: '潮索卷人：侧向跨出窄红直线！',
    fx: 'lash',
  },
  spray: {
    label: '潮息喷吐',
    clip: 'TideSpray',
    dur: 44 / 30, // 1.467s
    hits: [0.6, 0.83, 1.06], // 覆盖 18~32 帧喷吐窗
    lockTime: 0.3,
    shape: { kind: 'sector', r: 11.0, halfAngle: Math.PI * 0.215 },
    dmg: 86,
    warn: '扇形潮息：横向走出扇形红雾！',
    fx: 'breath',
  },
  charge: {
    label: '潮闪突进',
    clip: 'Charge',
    dur: 38 / 30, // 1.267s
    hits: [0.52, 0.68], // 冲刺途中两次检查（受击保护只中一次）
    lockTime: 0.28,
    dash: [13 / 30, 23 / 30], // 0.433 ~ 0.767s 冲刺位移窗
    dashSpeed: 19.5,
    shape: { kind: 'lane', len: 11.5, halfW: 1.75 },
    dmg: 170,
    warn: '潮闪突进：离开直线冲锋红道！',
  },
};

const PATTERNS = {
  1: ['slash1', 'combo2', 'slam', 'lash'],
  2: ['slash1', 'charge', 'spray', 'combo2', 'slam', 'lash'],
  3: ['slash1', 'combo2', 'charge', 'slam', 'spray'],
};

/** Boss 状态（模块级单例，供场景与 HUD 只读，测试直接驱动）。 */
export const lord = {
  stage: 'idle', // idle | surgeTease | teaseDone | roar | roarDone | fight | wipe | defeat | done
  t: 0,
  on: false, // 正在玩家可操作的 Boss 战中（fight）
  sequenceActive: false, // 从潮浪护人引子开始直到撤退离开主图（禁走门牌跳图）
  phase: 1,
  moveKey: '',
  moveT: 0,
  moveDur: 0,
  animSpeed: 1,
  moveYaw: 0,
  hitFired: [false, false, false],
  cool: 0.5,
  cursor: 0,
  playerInvuln: 0,
  // 潮浪引子（可见潮浪从北面向玩家卷来，晚宁冲过来一剑劈散）
  wave: { on: false, x: 0, z: -16, r: 4.4, alpha: 0, burst: 0, dirX: 0, dirZ: 1 },
  tease: { startWX: 0, startWZ: -8.35, endWX: 0, endWZ: -10, startPX: 0, startPZ: 0, init: false, slashEmitted: false },
  // 战斗特效计时器（秒倒计时，场景按 >0 渲染对应特效网格，零分配）
  fx: { shockT: 0, shockX: 0, shockZ: 0, lashT: 0, lashX: 0, lashZ: 0, lashYaw: 0, breathT: 0, hitFlash: 0 },
};

let targetM = null;
const lordListeners = new Set();

/** 订阅 Boss 序列事件（多订阅者互不覆盖；返回退订函数，供测试或临时监听清理）。 */
export function onLordEvent(fn) {
  if (typeof fn !== 'function') return () => {};
  lordListeners.add(fn);
  return () => { lordListeners.delete(fn); };
}

function emit(name, data = null) {
  for (const fn of lordListeners) fn(name, data);
}

/** 绑定怪表里的血海魔主实例（ch8-bloodsea spawns 中的 bossAi==='ch8Lord' 实例）。 */
export function setLordTarget(m) {
  targetM = m || null;
}

export function getLordTarget() {
  return targetM;
}

function maxHp() {
  return BLOOD_LORD_CONFIG.maxHp;
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function smooth01(t) {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
}

function shortAngleLerp(from, to, k) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + d * clamp(k, 0, 1);
}

export function resetBloodseaLord() {
  lord.stage = 'idle';
  lord.t = 0;
  lord.on = false;
  lord.sequenceActive = false;
  lord.phase = 1;
  lord.moveKey = '';
  lord.moveT = 0;
  lord.moveDur = 0;
  lord.animSpeed = 1;
  lord.moveYaw = 0;
  lord.hitFired = [false, false, false];
  lord.cool = 0.5;
  lord.cursor = 0;
  lord.playerInvuln = 0;
  lord.wave.on = false;
  lord.wave.alpha = 0;
  lord.wave.burst = 0;
  lord.tease.init = false;
  lord.tease.slashEmitted = false;
  lord.fx.shockT = 0;
  lord.fx.lashT = 0;
  lord.fx.breathT = 0;
  lord.fx.hitFlash = 0;
  if (targetM) {
    targetM.spawned = false;
    targetM.dead = true;
    targetM.dissolved = false;
    targetM.hp = maxHp();
    targetM.fade = 0;
    targetM.moving = false;
    targetM.animClip = '';
    targetM.yOffset = 0;
    targetM.x = BLOOD_LORD_CONFIG.homeStone.x;
    targetM.z = BLOOD_LORD_CONFIG.homeStone.z;
  }
}

/** Boss 战期间是否允许玩家正常攻击：Boss 战完全不拦截攻击（仅晚宁本能剑才收势）。 */
export function bloodseaLordFightOn() {
  return lord.stage === 'fight' && lord.on;
}

/** 从引子到撤退期间是否禁止门牌跳图离开。 */
export function bloodseaLordSequenceActive() {
  return lord.sequenceActive;
}

/**
 * 玩家身体软碰撞圆（站在 Boss 躯干里会被温柔推开，但 Boss 的横扫依然能打到近身玩家）。
 * 返回共享对象（零每帧分配），无碰撞需求时 active=false。
 */
const bodyCircle = { active: false, x: 0, z: 0, r: 0.95 };
export function getLordBodyCircle() {
  const active = Boolean(targetM && targetM.spawned && !targetM.dead && !targetM.dissolved && (lord.stage === 'fight' || lord.stage === 'roar' || lord.stage === 'wipe'));
  bodyCircle.active = active;
  if (targetM) {
    bodyCircle.x = targetM.x;
    bodyCircle.z = targetM.z;
  }
  return bodyCircle;
}

/** 1) 启动「潮浪扑向小武、晚宁本能护人劈散」引子（本能剑停手对白后由 chapter8 调用）。 */
export function startLordSurgeTease(playerX, playerZ) {
  resetBloodseaLord();
  lord.stage = 'surgeTease';
  lord.t = 0;
  lord.sequenceActive = true;
  // 潮浪从北面血海朝玩家位置卷来
  const sx = clamp(playerX * 0.45, -4, 4);
  const sz = Math.min(-14.5, playerZ - 9.5);
  const dx = playerX - sx;
  const dz = playerZ - sz;
  const dl = Math.hypot(dx, dz) || 1;
  lord.wave.on = true;
  lord.wave.x = sx;
  lord.wave.z = sz;
  lord.wave.r = 4.3;
  lord.wave.alpha = 0;
  lord.wave.burst = 0;
  lord.wave.dirX = dx / dl;
  lord.wave.dirZ = dz / dl;
  lord.tease.startPX = playerX;
  lord.tease.startPZ = playerZ;
  lord.tease.init = false;
  emit('teaseStart', { x: sx, z: sz });
}

/** 2) 护人引子对白后：魔主破海升起（播 Roar，从潮里升上主石脊）。 */
export function startLordRoar() {
  if (!targetM) return;
  lord.stage = 'roar';
  lord.t = 0;
  lord.wave.on = false;
  const C = BLOOD_LORD_CONFIG;
  const m = targetM;
  m.spawned = true;
  m.dead = false;
  m.dissolved = false;
  m.hp = maxHp();
  m.fade = 3; // tickRigActor 中 fade=m.fade/3 -> 1 全不透明
  m.x = C.spawnWater.x;
  m.z = C.spawnWater.z;
  m.yaw = 0; // 面南朝玩家
  m.yOffset = -1.2; // 配合 Roar 动画内烘焙的 Root 升起位移，从潮面下破水而出
  m.moving = false;
  m.animClip = 'Roar';
  m.animSpeed = 1;
  m.swingId = (m.swingId || 0) + 1;
  emit('roarStart', {});
}

/** 3) Boss 出场对白后正式开打。 */
export function startLordFight() {
  if (!targetM) return;
  lord.stage = 'fight';
  lord.t = 0;
  lord.on = true;
  lord.phase = 1;
  lord.moveKey = '';
  lord.cool = 0.65;
  lord.playerInvuln = 0.8;
  targetM.yOffset = 0;
  targetM.animClip = 'Idle';
  targetM.moving = false;
  emit('fightStart', {});
}

/** 测试/排演用：在 fight 状态下立即指定一个招式播放（正常流程由 AI 根据距离与阶段选取）。 */
export function forceLordMove(key, playerX, playerZ) {
  if (!targetM || !LORD_MOVES[key]) return false;
  if (lord.stage !== 'fight') {
    lord.stage = 'fight';
    lord.on = true;
  }
  startMove(key, playerX, playerZ);
  return true;
}

/** 主动退出（离开本图/卸载清理时用）：隐藏 Boss 并清空序列。 */
export function abortBloodseaLord() {
  resetBloodseaLord();
}

function startMove(key, px, pz) {
  const spec = LORD_MOVES[key];
  const C = BLOOD_LORD_CONFIG;
  const spd = lord.phase === 3 ? 1.15 : 1.0;
  lord.moveKey = key;
  lord.moveT = 0;
  lord.moveDur = spec.dur / spd;
  lord.animSpeed = spd;
  lord.moveYaw = Math.atan2(px - targetM.x, pz - targetM.z);
  for (let i = 0; i < lord.hitFired.length; i++) lord.hitFired[i] = false;
  targetM.animClip = spec.clip;
  targetM.animSpeed = spd;
  targetM.moving = false;
  targetM.swingId = (targetM.swingId || 0) + 1;
  void C;
  emit('moveStart', { key, windup: spec.hits[0] / spd, warn: spec.warn });
}

function moveReachOk(spec, dist) {
  if (spec.shape.kind === 'lane' && spec.dash) return dist >= 4.0 && dist <= 15.5;
  if (spec.shape.kind === 'lane') return dist >= 3.2 && dist <= 13.5;
  if (spec.shape.kind === 'sector') return dist <= (spec.shape.r || 6) + 1.2;
  if (spec.shape.kind === 'circle') return dist <= (spec.shape.r || 6) + 0.6;
  return dist <= (spec.shape.len || 6) + 0.5;
}

function chooseMove(dist) {
  const pat = PATTERNS[lord.phase] || PATTERNS[1];
  const n = pat.length;
  for (let k = 0; k < n; k++) {
    const key = pat[(lord.cursor + k) % n];
    if (moveReachOk(LORD_MOVES[key], dist)) {
      lord.cursor = (lord.cursor + k + 1) % n;
      return key;
    }
  }
  lord.cursor = (lord.cursor + 1) % n;
  return 'slash1';
}

/** 形状内判定（与渲染层红区预警严格同源参数）。 */
export function lordShapeHits(shape, ox, oz, yaw, px, pz) {
  const dx = px - ox;
  const dz = pz - oz;
  // 前向单位向量：与 sim.js 约定一致，yaw=0 朝 +Z（南），即 (sin(yaw), cos(yaw))
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const along = dx * fx + dz * fz;
  const side = Math.abs(dx * fz - dz * fx);
  if (shape.kind === 'circle') {
    return Math.hypot(dx, dz) <= shape.r;
  }
  if (shape.kind === 'sector') {
    const r = Math.hypot(dx, dz);
    if (r > shape.r) return false;
    if (r < 0.6) return true;
    const ang = Math.atan2(dx, dz);
    let diff = ang - yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) <= shape.halfAngle;
  }
  if (shape.kind === 'lane') {
    return along >= 0 && along <= shape.len && side <= shape.halfW;
  }
  // rect：前向 0~len、左右 ±halfW（含贴近刀下一点点负余量）
  return along >= -0.4 && along <= shape.len && side <= shape.halfW;
}

function tryMoveBoss(nx, nz, isWalkable) {
  const C = BLOOD_LORD_CONFIG;
  if (!isWalkable(nx, nz)) return false;
  if (Math.hypot(nx - C.arena.cx, nz - C.arena.cz) > C.arena.r) return false;
  targetM.x = nx;
  targetM.z = nz;
  return true;
}

function trySteerBoss(dirX, dirZ, distStep, isWalkable) {
  const base = Math.atan2(dirX, dirZ);
  const offsets = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4];
  for (const off of offsets) {
    const a = base + off;
    const nx = targetM.x + Math.sin(a) * distStep;
    const nz = targetM.z + Math.cos(a) * distStep;
    if (tryMoveBoss(nx, nz, isWalkable)) return true;
  }
  return false;
}

function resolveMoveHits(ctx, px, pz) {
  const spec = LORD_MOVES[lord.moveKey];
  if (!spec) return;
  const spd = lord.animSpeed || 1;
  for (let i = 0; i < spec.hits.length; i++) {
    if (lord.hitFired[i]) continue;
    if (lord.moveT < spec.hits[i] / spd) continue;
    lord.hitFired[i] = true;
    const hit = lordShapeHits(spec.shape, targetM.x, targetM.z, lord.moveYaw, px, pz)
      && !(spec.shape.kind === 'circle' && (ctx.canGroundAoeDodge ? ctx.canGroundAoeDodge() : canGroundAoeDodge()));
    // 特效计时（无论玩家躲没躲开都放出来，玩家能看见刀砸地波/潮索闪过/潮息喷出）
    if (spec.fx === 'shock') {
      lord.fx.shockT = 0.75;
      lord.fx.shockX = targetM.x;
      lord.fx.shockZ = targetM.z;
    } else if (spec.fx === 'lash') {
      lord.fx.lashT = 0.28;
      lord.fx.lashX = targetM.x;
      lord.fx.lashZ = targetM.z;
      lord.fx.lashYaw = lord.moveYaw;
    } else if (spec.fx === 'breath') {
      lord.fx.breathT = Math.max(lord.fx.breathT, 0.24);
    }
    emit('strike', { key: lord.moveKey, index: i, hit, x: targetM.x, z: targetM.z, yaw: lord.moveYaw });
    const playerDodgeInvuln = ctx.isPlayerInvulnerable ? ctx.isPlayerInvulnerable() : isPlayerInvulnerable();
    if (hit && lord.playerInvuln <= 0 && ctx.applyPlayerDamage && !playerDodgeInvuln) {
      const res = ctx.applyPlayerDamage(spec.dmg, { x: targetM.x, z: targetM.z }) || {};
      lord.playerInvuln = 0.42; // 短暂受击间隔，防止多段判定瞬间连扣
      if (spec.pull && ctx.pullPlayer && !res.lethal) {
        ctx.pullPlayer(spec.pull, { x: targetM.x, z: targetM.z });
      }
      if (res.lethal) {
        // 玩家倒地不 Game Over：进入保护性重整（外部把玩家拉回安全台回血，Boss 回本阶段检查点）
        lord.stage = 'wipe';
        lord.t = 0;
        lord.on = false;
        lord.moveKey = '';
        lord.fx.breathT = 0;
        lord.fx.lashT = 0;
        targetM.animClip = 'Idle';
        targetM.moving = false;
        emit('wipe', { phase: lord.phase });
        return;
      }
    }
  }
}

/** 当前招式红区预警（填充共享 out 对象，供场景只读渲染，零每帧分配）。 */
export function readLordTelegraph(out) {
  out.active = false;
  if (lord.stage !== 'fight' || !lord.moveKey || !targetM) return out;
  const spec = LORD_MOVES[lord.moveKey];
  const spd = lord.animSpeed || 1;
  const firstHit = spec.hits[0] / spd;
  if (lord.moveT > firstHit) return out; // 第一下出手后不再画预蓄力区（扇形喷吐余段用 fx.breathT 表现）
  out.active = true;
  out.kind = spec.shape.kind;
  out.x = targetM.x;
  out.z = targetM.z;
  out.yaw = lord.moveYaw;
  out.r = spec.shape.r || 0;
  out.len = spec.shape.len || 0;
  out.halfW = spec.shape.halfW || 0;
  out.halfAngle = spec.shape.halfAngle || 0;
  out.progress = clamp(lord.moveT / firstHit, 0, 1);
  return out;
}

/** 当前阶段按血量比例换算（供测试与外部查看）。 */
export function lordPhaseForHp(hp, total = maxHp()) {
  const r = hp / total;
  return r > 0.7 ? 1 : r > 0.35 ? 2 : 3;
}

export function tickBloodseaLord(dt, ctx = {}) {
  if (ctx.paused) return;
  const step = clamp(dt, 0, 0.1);
  const px = ctx.player?.x ?? 0;
  const pz = ctx.player?.z ?? 0;
  const isWalkable = typeof ctx.isWalkable === 'function' ? ctx.isWalkable : () => true;
  const C = BLOOD_LORD_CONFIG;

  // 特效计时衰减
  if (lord.fx.shockT > 0) lord.fx.shockT = Math.max(0, lord.fx.shockT - step);
  if (lord.fx.lashT > 0) lord.fx.lashT = Math.max(0, lord.fx.lashT - step);
  if (lord.fx.breathT > 0) lord.fx.breathT = Math.max(0, lord.fx.breathT - step);
  if (lord.playerInvuln > 0) lord.playerInvuln = Math.max(0, lord.playerInvuln - step);

  if (lord.stage === 'idle' || lord.stage === 'done') return;

  if (lord.stage === 'surgeTease') {
    lord.t += step;
    const t = lord.t;
    const wan = ctx.wanning;
    if (wan && !lord.tease.init) {
      lord.tease.startWX = wan.x;
      lord.tease.startWZ = wan.z;
      lord.tease.init = true;
    }
    // 潮浪从起点沿方向朝玩家起始位置推进：1.2s 到达玩家面前被劈散
    const tx0 = lord.tease.startPX;
    const tz0 = lord.tease.startPZ;
    const u = clamp(t / C.teaseSlashAt, 0, 1);
    // 潮浪起点保持在固定偏移
    const originX = tx0 - lord.wave.dirX * 11.5;
    const originZ = tz0 - lord.wave.dirZ * 11.5;
    if (t < C.teaseSlashAt) {
      lord.wave.x = originX + (tx0 - originX) * (u * 0.92);
      lord.wave.z = originZ + (tz0 - originZ) * (u * 0.92);
      lord.wave.alpha = clamp(t / 0.35, 0, 1);
      lord.wave.burst = 0;
    } else {
      // 劈散后浪头碎成向外扩的水雾消散
      const bt = clamp((t - C.teaseSlashAt) / 0.75, 0, 1);
      lord.wave.burst = bt;
      lord.wave.r = 4.3 + bt * 3.5;
      lord.wave.alpha = (1 - bt) * 0.9;
      if (bt >= 1) lord.wave.on = false;
    }

    if (wan) {
      // 晚宁在潮浪将及前横撞挡到玩家与潮之间（护的是小武）
      const uWaveX = -lord.wave.dirX, uWaveZ = -lord.wave.dirZ; // 面向来潮方向
      const endWX = tx0 - lord.wave.dirX * 1.35;
      const endWZ = tz0 - lord.wave.dirZ * 1.35;
      lord.tease.endWX = endWX;
      lord.tease.endWZ = endWZ;
      const dashP = smooth01((t - 0.42) / 0.55);
      if (t < 0.42) {
        // 潮浪初起时剑尖先微抬
        wan.swordPitch = 0.12 + 0.3 * clamp(t / 0.42, 0, 1);
      } else if (t < C.teaseSlashAt) {
        wan.x = lord.tease.startWX + (endWX - lord.tease.startWX) * dashP;
        wan.z = lord.tease.startWZ + (endWZ - lord.tease.startWZ) * dashP;
        wan.yaw = Math.atan2(uWaveX, uWaveZ);
        wan.swordPitch = 0.4 + 1.15 * dashP; // 抡剑抬起
        wan.swordYaw = -0.75 * dashP;
      } else if (t < C.teaseSlashAt + 0.25) {
        wan.x = endWX;
        wan.z = endWZ;
        wan.yaw = Math.atan2(uWaveX, uWaveZ);
        const sp = (t - C.teaseSlashAt) / 0.25;
        wan.swordPitch = 1.55 - 1.25 * sp; // 一剑劈下/斩散潮头
        wan.swordYaw = -0.75 + 1.65 * sp; // 回身斩横弧扫过潮线
      } else {
        // 护完人背对/侧对小武站在前面，握剑的手微抖（原作：她站在他前面，握剑的手在抖）
        wan.x = endWX;
        wan.z = endWZ;
        wan.yaw = Math.atan2(uWaveX, uWaveZ);
        wan.swordPitch = 0.45 + Math.sin(t * 38) * 0.022;
        wan.swordYaw *= 0.85;
      }
    }
    if (t >= C.teaseSlashAt && !lord.tease.slashEmitted) {
      lord.tease.slashEmitted = true;
      emit('teaseSlash', { x: lord.wave.x, z: lord.wave.z });
    }
    if (t >= C.teaseSeconds) {
      lord.wave.on = false;
      lord.stage = 'teaseDone';
      emit('teaseDone', { wx: lord.tease.endWX, wz: lord.tease.endWZ });
    }
    return;
  }

  if (lord.stage === 'teaseDone') {
    return; // 等护人对白播完 chapter8 调 startLordRoar
  }

  if (lord.stage === 'roar') {
    lord.t += step;
    const m = targetM;
    if (m) {
      const rp = smooth01(lord.t / 1.35);
      m.x = C.spawnWater.x + (C.homeStone.x - C.spawnWater.x) * rp;
      m.z = C.spawnWater.z + (C.homeStone.z - C.spawnWater.z) * rp;
      m.yOffset = -1.2 * (1 - rp);
      m.yaw = shortAngleLerp(m.yaw, Math.atan2(px - m.x, pz - m.z), step * 3);
      m.animClip = 'Roar';
      m.moving = false;
    }
    if (ctx.wanning) {
      // 晚宁退到浅滩西侧安全处看着（给 Boss 战让开场地）
      const wp = smooth01(lord.t / 1.6);
      ctx.wanning.x = ctx.wanning.x + (C.wanSafe.x - ctx.wanning.x) * Math.min(1, step * 3.2);
      ctx.wanning.z = ctx.wanning.z + (C.wanSafe.z - ctx.wanning.z) * Math.min(1, step * 3.2);
      ctx.wanning.yaw = Math.atan2((m ? m.x : 0) - ctx.wanning.x, (m ? m.z : -4) - ctx.wanning.z);
      ctx.wanning.swordPitch = 0.35 + (1 - wp) * 0.2;
    }
    if (lord.t >= C.roarSeconds) {
      if (m) m.yOffset = 0;
      lord.stage = 'roarDone';
      emit('roarDone', {});
    }
    return;
  }

  if (lord.stage === 'roarDone') {
    return; // 等 Boss 出场对白后调 startLordFight
  }

  if (lord.stage === 'wipe') {
    lord.t += step;
    if (targetM) {
      targetM.moving = false;
      targetM.animClip = 'Idle';
    }
    if (lord.t >= C.wipeSeconds) {
      // Boss 回本阶段检查点血量与站位
      const cpRatio = lord.phase === 3 ? 0.35 : lord.phase === 2 ? 0.7 : 1.0;
      if (targetM) {
        targetM.hp = Math.round(maxHp() * cpRatio);
        targetM.x = C.homeStone.x;
        targetM.z = C.homeStone.z;
        targetM.moving = false;
        targetM.animClip = 'Idle';
      }
      lord.moveKey = '';
      lord.cool = 0.9;
      lord.playerInvuln = 1.0;
      lord.stage = 'fight';
      lord.on = true;
      emit('wipeEnd', { phase: lord.phase });
    }
    return;
  }

  if (lord.stage === 'defeat') {
    lord.t += step;
    if (targetM) {
      const k = smooth01((lord.t - 1.05) / (C.defeatSeconds - 1.05));
      targetM.yOffset = -0.35 * k; // Defeat 动作内已烘焙 Root 下沉，这里只做少量贴合
      targetM.moving = false;
      targetM.animClip = 'Defeat';
      targetM.animSpeed = 1;
    }
    if (lord.t >= C.defeatSeconds) {
      if (targetM) targetM.dissolved = true;
      lord.stage = 'done';
      emit('defeatDone', {});
    }
    return;
  }

  // ---- 正式交战（stage === 'fight'）----
  lord.on = true;
  if (!targetM) return;
  const m = targetM;

  if (m.hp <= 0 || m.dead) {
    m.dead = true;
    lord.stage = 'defeat';
    lord.t = 0;
    lord.on = false;
    lord.moveKey = '';
    lord.fx.breathT = 0;
    lord.fx.lashT = 0;
    m.moving = false;
    m.yOffset = 0;
    m.animClip = 'Defeat';
    m.animSpeed = 1;
    m.swingId = (m.swingId || 0) + 1;
    emit('bossDefeated', { phase: lord.phase });
    return;
  }

  const ph = lordPhaseForHp(m.hp, maxHp());
  if (ph !== lord.phase) {
    lord.phase = ph;
    emit('phase', { phase: ph });
  }

  if (!lord.moveKey) {
    // 接近玩家阶段
    const dx = px - m.x;
    const dz = pz - m.z;
    const dist = Math.hypot(dx, dz);
    m.yaw = shortAngleLerp(m.yaw, Math.atan2(dx, dz), step * 6);
    if (dist > C.approachRange) {
      const stepLen = C.speed[lord.phase] * step;
      const moved = trySteerBoss(dx / (dist || 1), dz / (dist || 1), stepLen, isWalkable);
      m.moving = moved;
      m.animClip = moved ? 'Walk' : 'Idle';
      m.animSpeed = 1;
    } else {
      m.moving = false;
      m.animClip = 'Idle';
    }
    lord.cool -= step;
    if (lord.cool <= 0 && dist < 16.5) {
      const key = chooseMove(dist);
      startMove(key, px, pz);
    }
    return;
  }

  // 正在招式时间轴上
  lord.moveT += step;
  const spec = LORD_MOVES[lord.moveKey];
  const spd = lord.animSpeed || 1;

  // 前摇前段允许缓慢跟转锁定，lockTime 后锁定方向给玩家横闪空间
  if (lord.moveT < spec.lockTime / spd) {
    lord.moveYaw = Math.atan2(px - m.x, pz - m.z);
    m.yaw = lord.moveYaw;
  } else {
    lord.moveYaw = m.yaw;
  }

  // 突进位移窗（受地形与竞技场边界约束，绝不冲进深水）
  if (spec.dash) {
    const d0 = spec.dash[0] / spd, d1 = spec.dash[1] / spd;
    if (lord.moveT >= d0 && lord.moveT <= d1) {
      const ds = spec.dashSpeed / spd * step;
      const nx = m.x + Math.sin(lord.moveYaw) * ds;
      const nz = m.z + Math.cos(lord.moveYaw) * ds;
      tryMoveBoss(nx, nz, isWalkable);
    }
  }

  resolveMoveHits(ctx, px, pz);
  if (lord.stage !== 'fight') return; // 可能因玩家 wipe 切换状态

  if (lord.moveT >= lord.moveDur) {
    lord.moveKey = '';
    lord.cool = C.coolAfter[lord.phase];
    m.animClip = 'Idle';
  }
}
