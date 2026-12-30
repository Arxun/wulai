import { POSTURE_SPEC } from '../monsters/postureRules';
import { combat, world, takeHit, liveStats, rollDamage, gainXp } from '../stores/combatStore';
import { canGroundAoeDodge, isPlayerInvulnerable } from '../stores/dodgeStore';
import { getMonsterPack, bumpMonsterPack, makeMonsterState } from '../monsters/pack';
import { MONSTER_KINDS } from '../monsters/kinds';
import { terrainHeight } from '../maps/ground';
import { story } from './storyStore';

/**
 * 第七程旧城门守门 Boss「镇门校尉·韩戍」真 Boss 战纯逻辑状态机。
 *
 * 设计要点：
 * - 玩家必须亲手把韩戍打死（实体 hp 由 sim.js 公共近战/武来受击段与术法运行时扣除），不再用动画直接带过。
 * - 纯逻辑无 Three/React 依赖，可在 vitest 直接 tick 驱动；3D 精模、招式地面预警、大号血条由 Ch7HanshuBoss.jsx 读取渲染。
 * - 战败保护：绝不走普通 3 秒回出生点，更绝不触发任何剧情坏结局；进入 wipe 面板由玩家选「原地满状态再战」或「先撤去练级」。
 * - 胜利幂等：一旦 hp<=0 进入 victory，发一次首通经验（flag 防重），播完短暂跪地崩解后只触发一次后段坠血海过场。
 */

export const HANSHU_ARENA = { x: 0, z: -38.0, x0: -12.5, x1: 12.5, z0: -43.2, z1: -24.0 };
export const HANSHU_HOME = { x: 0, z: -38.5 };
export const HANSHU_PLAYER_SAFE = { x: 0, z: -26.0 };
export const HANSHU_RETREAT_POS = { x: 0, z: -22.5 };

const specOf = () => MONSTER_KINDS.hanshuGeneral || { hp: 22000, def: 28 };

export const HANSHU_MOVES = {
  stab: {
    id: 'stab', label: '寒戈突刺', clip: 'Attack', dur: 2.2, cool: 1.2,
    kind: 'strip', len: 6.4, halfW: 1.05, aimLockFrac: 0.25,
    hits: [0.40, 0.64, 0.86], dmg: 54, stepFwd: 0.85,
  },
  sweep: {
    id: 'sweep', label: '玄铁横扫', clip: 'Combo2', dur: 2.35, cool: 1.3,
    kind: 'sector', r: 6.3, halfAngle: 1.2, aimLockFrac: 0.36,
    hits: [0.55], dmg: 96,
  },
  slam: {
    id: 'slam', label: '镇门顿戈·军煞震', clip: 'Slam', dur: 2.85, cool: 1.55,
    kind: 'circle', r: 7.4, aimLockFrac: 0,
    hits: [0.60], dmg: 128, ringFx: true,
  },
  charge: {
    id: 'charge', label: '破阵冲戈', clip: 'Charge', dur: 2.55, cool: 1.75,
    kind: 'strip', len: 14.0, halfW: 1.6, aimLockFrac: 0.34,
    hits: [0.56], dmg: 114, dash: { t0: 0.34, t1: 0.56, dist: 9.2 }, contactR: 2.7,
  },
  soulFire: {
    id: 'soulFire', label: '门隙阴火·三连追魂', clip: 'Slam', dur: 2.7, cool: 1.5,
    kind: 'none', aimLockFrac: 0,
    hits: [], dmg: 80, soulFire: true,
  },
};

const P1_POOL = ['stab', 'sweep', 'slam', 'charge', 'stab', 'sweep'];
const P2_POOL = ['soulFire', 'stab', 'sweep', 'charge', 'slam', 'soulFire', 'sweep'];

export const hanshu = {
  stage: 'idle', // idle | intro | fight | wipe | victory | aftermath
  hp: specOf().hp || 22000,
  maxHp: specOf().hp || 22000,
  phase: 1,
  x: HANSHU_HOME.x, z: HANSHU_HOME.z, yOffset: 0, yaw: 0,
  moveId: '', moveT: 0, moveDur: 0, cursor: 0,
  warnKind: '', warnX: 0, warnZ: 0, warnYaw: 0, warnR: 0, warnLen: 0, warnHalfW: 0, warnHalfAngle: 0, warnProgress: 0,
  dashStartX: 0, dashStartZ: 0,
  animClip: 'Idle', swingId: 0,
  cool: 1.0, invuln: 0,
  introT: 0, deathT: 0,
  followZones: [], // { x, z, r, delay, t, dmg, fired }
  shockRings: [], // { x, z, t, dur, maxR }
  fallbackTimer: 0, // victory 下兜底计时（无对话时累计）
  cinemaStarted: false,
  postureBrokenT: 0,
};

let targetM = null;
let packOn = false;
const deps = {
  peekPlayerState: null,
  resolvePlayerObstacles: null,
  onBossKilled: null, // chapter1 注入：写持久击杀旗标、发一次首通经验
  onStartFallCinema: null, // chapter1 注入：进入后段坠血海过场
  onRetreat: null, // chapter1 注入：撤退提示
};

export function bindCh7BossDeps(next) {
  Object.assign(deps, next || {});
}

export function isHanshuPackEnabled() { return packOn; }

/** 战斗是否处于占用玩家控制/拦截门牌与热点的阶段（wipe 面板期间也拦截踩门与热点）。 */
export function isCh7HanshuFightActiveFlag() {
  return hanshu.stage === 'intro' || hanshu.stage === 'fight' || hanshu.stage === 'wipe' || hanshu.stage === 'victory';
}

export function isHanshuBattleEngaged() {
  return hanshu.stage === 'fight' || hanshu.stage === 'intro';
}

function findPackEntity() {
  try {
    return getMonsterPack().find((m) => m && (m.bossAi === 'ch7Boss' || m.kind === 'hanshuGeneral')) || null;
  } catch {
    return null;
  }
}

export function setHanshuBossTarget(m) {
  if (!m) { targetM = null; return; }
  const changed = targetM !== m;
  targetM = m;
  m.bossAi = 'ch7Boss';
  m.noRespawn = true;
  m.maxHp = hanshu.maxHp;
  if (changed && hanshu.stage !== 'idle') syncEntityFromState();
}

export function makeHanshuEntity() {
  const m = makeMonsterState('ch7-hanshu', 'hanshuGeneral', HANSHU_HOME.x, HANSHU_HOME.z, 0);
  m.bossAi = 'ch7Boss';
  m.spawned = false;
  m.dead = true;
  m.dissolved = true;
  m.hp = 0;
  m.noRespawn = true;
  m.hold = false;
  m.yOffset = 0;
  m.maxHp = hanshu.maxHp;
  return m;
}

function syncEntityFromState() {
  if (!targetM) return;
  const alivePhase = hanshu.stage === 'intro' || hanshu.stage === 'fight';
  targetM.spawned = true;
  targetM.dissolved = false;
  targetM.dead = hanshu.stage === 'victory' || hanshu.stage === 'aftermath' ? true : false;
  targetM.hp = Math.max(0, Math.round(hanshu.hp));
  targetM.x = hanshu.x;
  targetM.z = hanshu.z;
  targetM.yOffset = hanshu.yOffset || 0;
  targetM.yaw = hanshu.yaw;
  targetM.moving = hanshu.animClip === 'Walk';
  targetM.animClip = hanshu.animClip;
  targetM.swingId = hanshu.swingId;
  targetM.noRespawn = true;
  targetM.fade = 3;
  void alivePhase;
}

function pullEntityHpFromSim() {
  if (!targetM) return;
  // 存活交战时实体 hp 为唯一血量真源（近战、武来火坑、术法全写它）
  if (hanshu.stage === 'fight') {
    // 注意：sim.js / 术法在致命一击时会先把 targetM.dead 置 true，m.hp<=0 但 m.dead 已为 true；这里必须照读 hp 才能感知击杀
    hanshu.hp = Math.max(0, Math.min(hanshu.maxHp, targetM.hp));
  }
}

function clearAttackFields() {
  hanshu.moveId = '';
  hanshu.moveT = 0;
  hanshu.moveDur = 0;
  hanshu.warnKind = '';
  hanshu.warnProgress = 0;
  hanshu.followZones = [];
  hanshu.animClip = 'Idle';
  hanshu.swingId += 1;
}

function placePlayerAt(x, z, yawToNorth = 0) {
  const s = deps.peekPlayerState ? deps.peekPlayerState() : null;
  if (s?.pos) {
    s.pos.set(x, terrainHeight(x, z), z);
    s.camYaw = yawToNorth;
    s.camPitch = 0.18;
    s.camDist = 6.8;
    s.camSnap = true;
    if ('vx' in s) s.vx = 0;
    if ('vz' in s) s.vz = 0;
    if ('vy' in s) s.vy = 0;
  }
  world.x = x;
  world.z = z;
  world.yaw = Math.PI; // 面朝北（-Z）
}

function fullHealPlayer() {
  const st = liveStats();
  combat.hp = st.maxHp;
  combat.mp = st.maxMp;
  combat.dead = false;
  combat.deathAge = 0;
  combat.deathStain = null;
  combat.hurt = 0;
}

function clampInsideArena(x, z) {
  return {
    x: Math.max(HANSHU_ARENA.x0, Math.min(HANSHU_ARENA.x1, x)),
    z: Math.max(HANSHU_ARENA.z0, Math.min(HANSHU_ARENA.z1, z)),
  };
}

function moveBossTo(nx, nz) {
  let { x, z } = clampInsideArena(nx, nz);
  if (deps.resolvePlayerObstacles) {
    try {
      const r = deps.resolvePlayerObstacles(x, z);
      if (r && Number.isFinite(r.x) && Number.isFinite(r.z)) {
        x = Math.max(HANSHU_ARENA.x0, Math.min(HANSHU_ARENA.x1, r.x));
        z = Math.max(HANSHU_ARENA.z0, Math.min(HANSHU_ARENA.z1, r.z));
      }
    } catch { /* ignore */ }
  }
  hanshu.x = x;
  hanshu.z = z;
}

/** 启动韩戍 Boss 战（若已在打则忽略）。 */
export function startHanshuBossBattle({ placePlayer = true } = {}) {
  if (isCh7HanshuFightActiveFlag()) return false;
  hanshu.maxHp = specOf().hp || 22000;
  hanshu.hp = hanshu.maxHp;
  hanshu.postureBrokenT = 0;
  if (targetM) { targetM.posture = 0; targetM.postureBrokenT = 0; targetM.postureBroken = false; targetM.postureIdleT = 0; }
  hanshu.phase = 1;
  hanshu.x = HANSHU_HOME.x;
  hanshu.z = HANSHU_HOME.z;
  hanshu.yOffset = -0.8; // 从地下玄甲阴雾里拔起
  hanshu.yaw = 0;
  hanshu.introT = 0;
  hanshu.deathT = 0;
  hanshu.cursor = 0;
  hanshu.cool = 1.2;
  hanshu.invuln = 0;
  hanshu.shockRings = [];
  hanshu.fallbackTimer = 0;
  hanshu.cinemaStarted = false;
  clearAttackFields();
  hanshu.animClip = 'Roar';
  hanshu.swingId += 1;

  if (!packOn) {
    packOn = true;
    bumpMonsterPack();
  }
  // 立即从当前 pack 找（若 pack 同步重建已生效），否则下一帧 tick 自愈绑定
  if (!targetM) targetM = findPackEntity();
  if (targetM) {
    targetM.x = hanshu.x;
    targetM.z = hanshu.z;
    targetM.hp = hanshu.hp;
    targetM.dead = false;
    targetM.spawned = true;
    targetM.dissolved = false;
  }
  fullHealPlayer();
  if (placePlayer) {
    const s = deps.peekPlayerState ? deps.peekPlayerState() : null;
    if (s?.pos && (s.pos.z < -44.5 || Math.hypot(s.pos.x - HANSHU_HOME.x, s.pos.z - HANSHU_HOME.z) > 17 || s.pos.z > -21)) {
      placePlayerAt(HANSHU_PLAYER_SAFE.x, HANSHU_PLAYER_SAFE.z, 0);
    }
  }
  hanshu.stage = 'intro';
  syncEntityFromState();
  return true;
}

function startMove(id) {
  const mv = HANSHU_MOVES[id];
  const p = deps.peekPlayerState ? deps.peekPlayerState() : null;
  const px = world.x || p?.pos?.x || 0;
  const pz = world.z || p?.pos?.z || 0;
  hanshu.moveId = id;
  hanshu.moveT = 0;
  hanshu.moveDur = mv.dur;
  hanshu.animClip = mv.clip;
  hanshu.swingId += 1;
  hanshu._hitFired = {};
  hanshu._soulSpawned = false;
  hanshu.warnYaw = Math.atan2(px - hanshu.x, pz - hanshu.z);
  hanshu.dashStartX = hanshu.x;
  hanshu.dashStartZ = hanshu.z;
  hanshu.warnKind = mv.kind;
  hanshu.warnR = mv.r || 0;
  hanshu.warnLen = mv.len || 0;
  hanshu.warnHalfW = mv.halfW || 0;
  hanshu.warnHalfAngle = mv.halfAngle || 0;
  hanshu.warnProgress = 0;

  if (mv.soulFire) {
    // 阶段 2 鬼火追魂：在玩家当前位置附近布 3 个延迟爆炸圈（给足跑动时间）
    const offs = [[0, 0], [2.7, -1.4], [-2.6, 1.6]];
    hanshu.followZones = offs.map(([ox, oz], i) => ({
      x: px + ox, z: pz + oz, r: 2.85, delay: 1.15 + i * 0.38, t: 0, dmg: mv.dmg, fired: false,
    }));
  }
}

function shapeHitsPlayer(kind, cx, cz, yaw, r, len, halfW, halfAngle, px, pz, bodyR = 0.45) {
  const dx = px - cx, dz = pz - cz;
  if (kind === 'circle') {
    return Math.hypot(dx, dz) <= r + bodyR;
  }
  // 本地前向为 (sin(yaw), cos(yaw))
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const fwd = dx * fx + dz * fz;
  const side = dx * fz - dz * fx;
  if (kind === 'strip') {
    return fwd >= -bodyR && fwd <= len + bodyR && Math.abs(side) <= halfW + bodyR;
  }
  if (kind === 'sector') {
    const dist = Math.hypot(dx, dz);
    if (dist > r + bodyR) return false;
    if (dist < 0.2) return true;
    const ang = Math.abs(Math.atan2(side, fwd));
    return ang <= halfAngle + Math.asin(Math.min(1, bodyR / Math.max(0.5, dist)));
  }
  return false;
}

function dealPlayerHit(rawDmg, fromX, fromZ) {
  if (isPlayerInvulnerable()) return false; // 后撤步无敌帧免伤（返回 false 表示未命中，不触发 w/ipe 与受击段）
  const def = liveStats().def;
  const dmg = rollDamage(rawDmg, def); // Boss 招式吃玩家 def（与普通怪一致，换甲有收益！）
  const buffBak = { ...combat.buffs };
  const innerBak = { ...(combat.innerBuffs || {}) };

  // 致命预检：扣到 1 血不死，转入 wipe 保护
  if (combat.hp <= dmg || combat.dead) {
    const realTake = Math.max(0, combat.hp - 1);
    if (realTake > 0) takeHit(realTake, { x: fromX, z: fromZ });
    combat.buffs = buffBak;
    combat.innerBuffs = innerBak;
    enterWipe();
    return true;
  }
  takeHit(dmg, { x: fromX, z: fromZ });
  if (combat.dead || combat.hp <= 0) {
    combat.buffs = buffBak;
    combat.innerBuffs = innerBak;
    enterWipe();
    return true;
  }
  return false;
}

function enterWipe() {
  if (hanshu.stage !== 'fight') return;
  clearAttackFields();
  hanshu.stage = 'wipe';
  hanshu.cool = 2.0;
  hanshu.invuln = 0;
  combat.dead = false;
  combat.deathAge = 0;
  combat.deathStain = null;
  const st = liveStats();
  combat.hp = Math.max(combat.hp, Math.round(st.maxHp * 0.4));
  placePlayerAt(HANSHU_PLAYER_SAFE.x, HANSHU_PLAYER_SAFE.z, 0);
  hanshu.x = HANSHU_HOME.x;
  hanshu.z = HANSHU_HOME.z;
  hanshu.yaw = 0;
  syncEntityFromState();
}

/** wipe 面板选择：'retry' 原地满状态再战 | 'retreat' 先撤去练级 */
export function chooseHanshuWipe(action) {
  if (hanshu.stage !== 'wipe') return false;
  if (action === 'retry') {
    fullHealPlayer();
    placePlayerAt(HANSHU_PLAYER_SAFE.x, HANSHU_PLAYER_SAFE.z, 0);
    hanshu.x = HANSHU_HOME.x;
    hanshu.z = HANSHU_HOME.z;
    hanshu.yOffset = 0;
    hanshu.yaw = 0;
    hanshu.hp = hanshu.phase === 2 ? Math.round(hanshu.maxHp * 0.5) : hanshu.maxHp;
    clearAttackFields();
    hanshu.cool = 1.6;
    hanshu.invuln = 2.0;
    hanshu.stage = 'fight';
    syncEntityFromState();
    return true;
  }
  if (action === 'retreat') return retreatHanshuBoss();
  return false;
}

/** 主动或战败撤退去练级：清场恢复自由探索，不扣经验/钱/装备。 */
export function retreatHanshuBoss() {
  if (hanshu.stage === 'idle' || hanshu.stage === 'aftermath') return false;
  clearAttackFields();
  hanshu.shockRings = [];
  hanshu.stage = 'idle';
  hanshu.hp = hanshu.maxHp;
  hanshu.x = HANSHU_HOME.x;
  hanshu.z = HANSHU_HOME.z;
  hanshu.yOffset = 0;
  if (targetM) {
    targetM.spawned = false;
    targetM.dead = true;
    targetM.dissolved = true;
    targetM.hp = 0;
  }
  if (packOn) {
    packOn = false;
    bumpMonsterPack();
  }
  targetM = null;
  fullHealPlayer();
  placePlayerAt(HANSHU_RETREAT_POS.x, HANSHU_RETREAT_POS.z, 0);
  deps.onRetreat?.();
  return true;
}

/** 地图卸载/切图时强制清理（不碰玩家位置）。 */
export function abortHanshuBossRuntime() {
  clearAttackFields();
  hanshu.stage = 'idle';
  hanshu.shockRings = [];
  hanshu.x = HANSHU_HOME.x;
  hanshu.z = HANSHU_HOME.z;
  if (targetM) {
    targetM.spawned = false;
    targetM.dead = true;
    targetM.dissolved = true;
    targetM.hp = 0;
  }
  if (packOn) {
    packOn = false;
    bumpMonsterPack();
  }
  targetM = null;
}

function pickNextMove() {
  const pool = hanshu.phase === 2 ? P2_POOL : P1_POOL;
  for (let tries = 0; tries < pool.length; tries++) {
    const id = pool[hanshu.cursor % pool.length];
    hanshu.cursor += 1;
    const p = deps.peekPlayerState ? deps.peekPlayerState() : null;
    const px = world.x || p?.pos?.x || 0;
    const pz = world.z || p?.pos?.z || 0;
    const d = Math.hypot(px - hanshu.x, pz - hanshu.z);
    // 距离太远不空挥近战（改选冲阵；若选中近战则顺延）
    if (d > 6.2 && (id === 'sweep' || id === 'stab')) continue;
    return id;
  }
  return 'charge';
}

/** 每帧推进（由场景组件调用；测试中直接调用）。 */
export function tickHanshuBoss(rawDt) {
  const dt = Math.min(Math.max(rawDt || 0, 0), 0.1);
  // 自愈绑定当前怪表里的韩戍实体（pack 异步重建后把新实体引用接上，保持当前状态与血量不重置）
  if (packOn) {
    const cur = findPackEntity();
    if (cur && cur !== targetM) {
      targetM = cur;
      cur.bossAi = 'ch7Boss';
      cur.noRespawn = true;
      cur.maxHp = hanshu.maxHp;
      syncEntityFromState();
    }
  }

  if (hanshu.stage === 'idle' || hanshu.stage === 'aftermath') {
    if (targetM && (targetM.spawned || !targetM.dissolved)) {
      targetM.spawned = false;
      targetM.dead = true;
      targetM.dissolved = true;
      targetM.hp = 0;
    }
    return;
  }

  // 冲击波视觉计时器任何非暂停态都推进
  if (!story.talkId) {
    for (const r of hanshu.shockRings) r.t += dt;
    hanshu.shockRings = hanshu.shockRings.filter((r) => r.t < r.dur);
  }

  if (hanshu.stage === 'intro') {
    hanshu.introT += dt;
    const k = Math.min(1, hanshu.introT / 2.0);
    hanshu.yOffset = -0.8 * (1 - (1 - Math.pow(k, 2)));
    hanshu.animClip = 'Roar';
    // 面向玩家
    const s = deps.peekPlayerState ? deps.peekPlayerState() : null;
    const px = world.x || s?.pos?.x || 0, pz = world.z || s?.pos?.z || 0;
    hanshu.yaw = Math.atan2(px - hanshu.x, pz - hanshu.z);
    if (hanshu.introT >= 2.0) {
      hanshu.stage = 'fight';
      hanshu.yOffset = 0;
      hanshu.animClip = 'Idle';
      hanshu.cool = 1.1;
      hanshu.invuln = 0.8;
    }
    syncEntityFromState();
    return;
  }

  if (hanshu.stage === 'wipe') {
    // 战败面板打开期间 Boss 停手站定（仍可被看见），若外部又把玩家打倒地立即回血稳住
    if (combat.dead || combat.hp <= 0) fullHealPlayer();
    hanshu.yOffset = 0;
    hanshu.animClip = 'Idle';
    syncEntityFromState();
    return;
  }

  if (hanshu.stage === 'victory') {
    // 倒地消散中：模型留在原地播 Defeat 一段时间；若无对话阻挡，累计 2.7s 后进后段过场
    hanshu.deathT += dt;
    const u = Math.min(1, hanshu.deathT / 2.5);
    hanshu.yOffset = -0.35 * u;
    hanshu.animClip = 'Defeat';
    if (targetM) {
      targetM.x = hanshu.x; targetM.z = hanshu.z; targetM.yOffset = hanshu.yOffset;
      targetM.yaw = hanshu.yaw;
    }
    if (!story.talkId) hanshu.fallbackTimer += dt;
    if (!hanshu.cinemaStarted && (hanshu.deathT >= 2.7 && !story.talkId || hanshu.fallbackTimer >= 7.5)) {
      hanshu.cinemaStarted = true;
      hanshu.stage = 'aftermath';
      if (targetM) {
        targetM.dissolved = true;
        targetM.dead = true;
        targetM.spawned = false;
      }
      packOn = false;
      bumpMonsterPack();
      deps.onStartFallCinema?.();
    }
    return;
  }

  // —— stage === 'fight' ——
  // 对话/系统菜单期间冻结战斗计时（与 Monsters 主循环一致）
  if (story.talkId || world.paused) {
    syncEntityFromState();
    return;
  }

  pullEntityHpFromSim();
  if (hanshu.hp <= 0) {
    enterVictory();
    return;
  }

  // 架势崩解（破防）：破防秒数由 sim.js 主循环递减；此处镜像到 hanshu 并令 Boss 原地跪地停招。
  // 注意上方已先执行 pullEntityHpFromSim 与死亡判定，因此破防期间玩家照样能砍掉最后一滴血正常击杀！
  const pbLeft = targetM ? (targetM.postureBrokenT || 0) : 0;
  hanshu.postureBrokenT = pbLeft;
  if (pbLeft > 0) {
    if (hanshu.moveId || hanshu.warnKind || (hanshu.followZones && hanshu.followZones.length)) clearAttackFields();
    hanshu.cool = Math.max(hanshu.cool || 0, pbLeft + 0.5);
    hanshu.animClip = 'Idle';
    hanshu.yOffset = 0;
    syncEntityFromState();
    return;
  }

  // 外部伤害（如意外来源把玩家打倒）兜底保护
  if (combat.dead || combat.hp <= 0) {
    enterWipe();
    return;
  }

  if (hanshu.phase === 1 && hanshu.hp / hanshu.maxHp <= 0.5) {
    hanshu.phase = 2;
    hanshu.shockRings.push({ x: hanshu.x, z: hanshu.z, t: 0, dur: 0.8, maxR: 8.5 });
  }

  hanshu.invuln = Math.max(0, hanshu.invuln - dt);
  const s = deps.peekPlayerState ? deps.peekPlayerState() : null;
  const px = world.x || s?.pos?.x || hanshu.x;
  const pz = world.z || s?.pos?.z || hanshu.z + 8;

  // 延迟鬼火圈推进（在 moveId 期间与收招后都生效）
  for (const z of hanshu.followZones) {
    if (z.fired) continue;
    z.t += dt;
    if (z.t >= z.delay) {
      z.fired = true;
      hanshu.shockRings.push({ x: z.x, z: z.z, t: 0, dur: 0.45, maxR: z.r * 1.5, ghost: true });
      if (Math.hypot(px - z.x, pz - z.z) <= z.r + 0.4 && !canGroundAoeDodge()) {
        if (dealPlayerHit(z.dmg, z.x, z.z)) {
          syncEntityFromState();
          return;
        }
      }
    }
  }
  hanshu.followZones = hanshu.followZones.filter((z) => !z.fired);

  if (hanshu.moveId) {
    const mv = HANSHU_MOVES[hanshu.moveId];
    hanshu.moveT += dt;
    const k = Math.min(1, hanshu.moveT / hanshu.moveDur);
    hanshu.warnProgress = Math.min(1, k / (mv.hits.length ? mv.hits[0] : 0.6));

    // 前摇未锁向时持续瞄准玩家，锁定后冻结方向给玩家横闪窗口
    if (mv.kind !== 'none' && mv.kind !== 'circle' && k < mv.aimLockFrac) {
      hanshu.warnYaw = Math.atan2(px - hanshu.x, pz - hanshu.z);
    }

    // 三段刺往前小踏步 / 冲阵高速冲刺位移
    if (mv.stepFwd && !hanshu._stepped) {
      // 每次 hit 触发时踏步（见下面 hits 处理）
    }
    if (mv.dash) {
      if (k >= mv.dash.t0 && k <= mv.dash.t1) {
        const dk = (k - mv.dash.t0) / (mv.dash.t1 - mv.dash.t0);
        moveBossTo(hanshu.dashStartX + Math.sin(hanshu.warnYaw) * mv.dash.dist * dk, hanshu.dashStartZ + Math.cos(hanshu.warnYaw) * mv.dash.dist * dk);
      } else if (k > mv.dash.t1 && !hanshu._dashLanded) {
        hanshu._dashLanded = true;
        moveBossTo(hanshu.dashStartX + Math.sin(hanshu.warnYaw) * mv.dash.dist, hanshu.dashStartZ + Math.cos(hanshu.warnYaw) * mv.dash.dist);
      }
    }

    // 伤害判定点
    const dmgScale = hanshu.phase === 2 ? 1.1 : 1.0;
    mv.hits.forEach((ht, idx) => {
      if (hanshu._hitFired[idx] || k < ht) return;
      hanshu._hitFired[idx] = true;
      if (mv.stepFwd) {
        moveBossTo(hanshu.x + Math.sin(hanshu.warnYaw) * mv.stepFwd, hanshu.z + Math.cos(hanshu.warnYaw) * mv.stepFwd);
      }
      if (mv.ringFx || mv.id === 'stab') {
        hanshu.shockRings.push({ x: mv.id === 'slam' ? hanshu.x : hanshu.x + Math.sin(hanshu.warnYaw) * 2, z: mv.id === 'slam' ? hanshu.z : hanshu.z + Math.cos(hanshu.warnYaw) * 2, t: 0, dur: 0.5, maxR: mv.id === 'slam' ? mv.r : 3.2 });
      }
      let hit = false;
      if (mv.dash) {
        hit = Math.hypot(px - hanshu.x, pz - hanshu.z) <= mv.contactR + 0.4;
      } else {
        hit = shapeHitsPlayer(mv.kind, hanshu.x, hanshu.z, hanshu.warnYaw, mv.r || 0, mv.len || 0, mv.halfW || 0, mv.halfAngle || 0, px, pz);
      }
      // 军煞震地等圆形地面范围技能：跳跃离地够高或后撤无敌时可越过
      if (mv.kind === 'circle' && canGroundAoeDodge()) hit = false;
      if (hit) {
        dealPlayerHit(mv.dmg * dmgScale, hanshu.x, hanshu.z);
        if (hanshu.stage !== 'fight') { syncEntityFromState(); return; }
      }
    });

    if (hanshu.moveT >= hanshu.moveDur) {
      hanshu.moveId = '';
      hanshu.warnKind = '';
      hanshu.warnProgress = 0;
      hanshu.animClip = 'Idle';
      hanshu.cool = (mv.cool || 1.3) * (hanshu.phase === 2 ? 0.82 : 1) + (mv.dash ? 0.7 : 0); // 冲完多停一下给反打窗口
    }
  } else {
    // 自由追击：接近玩家到 4m 内再出手
    hanshu.cool -= dt;
    const dx = px - hanshu.x, dz = pz - hanshu.z;
    const d = Math.hypot(dx, dz) || 1;
    const targetYaw = Math.atan2(dx, dz);
    let dy = targetYaw - hanshu.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    hanshu.yaw += dy * Math.min(1, dt * 7);

    const desiredRange = 3.4;
    if (d > desiredRange && d < 40) {
      const spd = hanshu.phase === 2 ? 4.2 : 3.3;
      moveBossTo(hanshu.x + (dx / d) * spd * dt, hanshu.z + (dz / d) * spd * dt);
      hanshu.animClip = 'Walk';
    } else {
      hanshu.animClip = 'Idle';
    }
    hanshu.warnKind = '';

    if (hanshu.cool <= 0) {
      startMove(pickNextMove());
    }
  }

  if (targetM) {
    targetM.x = hanshu.x;
    targetM.z = hanshu.z;
    targetM.yOffset = hanshu.yOffset || 0;
    targetM.yaw = hanshu.yaw;
  }
  syncEntityFromState();
}

function enterVictory() {
  clearAttackFields();
  hanshu.hp = 0;
  hanshu.stage = 'victory';
  hanshu.deathT = 0;
  hanshu.fallbackTimer = 0;
  hanshu.animClip = 'Defeat';
  hanshu.swingId += 1;
  hanshu.shockRings.push({ x: hanshu.x, z: hanshu.z, t: 0, dur: 1.2, maxR: 10 });
  if (targetM) {
    targetM.hp = 0;
    targetM.dead = true;
    targetM.spawned = true;
    targetM.dissolved = false;
  }
  // 首通经验（一次性）与持久化击杀旗标由注入回调落 chapter.picked
  try {
    deps.onBossKilled?.();
  } catch { /* ignore */ }
}

export function readHanshuHud() {
  return {
    stage: hanshu.stage,
    name: '镇门校尉 · 韩戍',
    sub: hanshu.phase === 2 ? '旧军令暴走 · 门隙阴火' : '守门残魂 · 旧门死规矩',
    hp: Math.max(0, Math.round(hanshu.hp)),
    maxHp: hanshu.maxHp,
    phase: hanshu.phase,
    moveLabel: hanshu.moveId ? (HANSHU_MOVES[hanshu.moveId]?.label || '') : '',
    moveProgress: hanshu.moveDur > 0 ? Math.min(1, hanshu.moveT / hanshu.moveDur) : 0,
    posture: targetM ? Math.max(0, Math.round(targetM.posture || 0)) : 0,
    postureMax: (targetM && targetM.postureMax) || POSTURE_SPEC.bossMax,
    postureBroken: Boolean(targetM && (targetM.postureBrokenT || 0) > 0),
    postureBrokenLeft: targetM ? (targetM.postureBrokenT || 0) : 0,
  };
}
