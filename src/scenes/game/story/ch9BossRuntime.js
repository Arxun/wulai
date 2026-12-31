/**
 * 第九程《抉择》门前「双局定命」Boss 战纯逻辑核心（无 React / 无 three，可在 vitest 直接驱动与单测）。
 *
 * 两只独立 Boss（血量均高于血海魔主 28000）：
 * - index 1：幽都之主（thresholdSovereign）HP 36000 / def 55 —— 黑红魔躯魔冕（只写幽都之主名号，不写死魔界尊主身份），门缝法阵与扇形绝学
 * - index 2：执律雷尊（thunderAvatar）HP 48000 / def 65 —— 仙界雷部正神，白玉鎏金人形武神，四雷钉破甲 + 雷池领域 + 天罚光罩绝学
 *
 * 规则口径：
 * - 玩家在 Boss 战中 HP 归零不 Game Over：触发 lethal 回调进入 'defeatChoice'（由外层保留 1 血），玩家点：
 *   'retry' 原地满状态重打本局 | 'yield' 认命（回调 'yield' 交给 chapter9 走被迫分支） | 'quit' 退出回夜坐（回调 'abort'）。
 * - 血条打空立即锁胜进 'victory' 动画，结束后回调 'win'。本模块不写任何持久化旗标、不自己发经验（由 chapter9 统一结算）。
 * - 玩家用崩击（heavy>0 / move==='skill'）或武来（move==='wulai'）在 Boss 吟唱期间贴身打中它，可打断带 interruptible 的技能/大招。
 */
import { combat, liveStats, world, takeHit } from '../stores/combatStore';
import { canGroundAoeDodge, isPlayerInvulnerable } from '../stores/dodgeStore';

export const SOVEREIGN_CONFIG = {
  index: 1,
  kind: 'thresholdSovereign',
  name: '幽都之主',
  subtitle: '幽都之主 · 主事魔界此局',
  maxHp: 36000,
  def: 55,
  xp: 15000,
  arena: { cx: 3.5, cz: 1.0, r: 12.5 },
  homeX: 4.0,
  homeZ: -3.0,
  speed: 3.3,
  defeatSeconds: 2.5,
  introSeconds: 1.8,
};

export const AVATAR_CONFIG = {
  index: 2,
  kind: 'thunderAvatar',
  name: '执律雷尊',
  subtitle: '仙界雷部正神 · 奉律执刑',
  maxHp: 48000,
  def: 65,
  xp: 20000,
  arena: { cx: 3.5, cz: 1.0, r: 12.5 },
  homeX: 4.5,
  homeZ: -3.5,
  speed: 3.0,
  defeatSeconds: 2.8,
  introSeconds: 2.0,
};

export const CH9_BOSS_CONFIGS = { 1: SOVEREIGN_CONFIG, 2: AVATAR_CONFIG };

// ---------------------------------------------------------------------------
// 招式与技能表（clip 全部使用 monsterRig.js ANIM_ONCE_CLIPS 已支持的动作名）
// shape.kind: 'circle'（圆） | 'sector'（扇形，yaw 朝前） | 'lane'（前向矩形长条） | 'ring'（内外径环带）
// 每个 move.events 在 moveT 达到 at 时触发一次（type: 'zone' 生成延时预警圈/扇/条/环 | 'field' 持续雷池/黑雾 | 'summon' 召唤阴潮 | 'ultBlast' 大招爆发 | 'lightning' 定点天雷）
// ---------------------------------------------------------------------------
export const SOVEREIGN_MOVES = {
  claw: {
    label: '门爪撕扯', skill: '', clip: 'Attack', dur: 1.05, cool: 0.65, interruptible: false,
    events: [{ at: 0.48, type: 'strike', shape: { kind: 'lane', len: 5.2, halfW: 1.5 }, dmg: 235, warn: '利爪前撕：横闪出正前方！' }],
  },
  sweep: {
    label: '石门横扫', skill: '', clip: 'Combo2', dur: 1.25, cool: 0.75, interruptible: false,
    events: [{ at: 0.62, type: 'strike', shape: { kind: 'sector', r: 6.6, halfAngle: Math.PI * 0.55 }, dmg: 255, warn: '巨门横扫：按「闪」或往侧翼闪出扇形！' }],
  },
  nameHands: {
    label: '万手抓名', skill: '万手抓名', clip: 'Roar', dur: 2.7, cool: 1.4, interruptible: true,
    castText: '幽都之主「万手抓名」——地面连续掌阵，保持移动！',
    events: [
      { at: 0.15, type: 'patternZones', pattern: 'graspHands', count: 5 },
    ],
  },
  ringQuake: {
    label: '门环震狱', skill: '门环震狱', clip: 'Slam', dur: 3.1, cool: 1.6, interruptible: false,
    castText: '幽都之主 施放「门环震狱」——三道冲击环外带黑雾，贴身翻滚进内圈！',
    events: [
      { at: 0.85, type: 'ringWave', delay0: 0.0, r0: 2.2, r1: 5.2, width: 1.6, dmg: 265 },
      { at: 0.85, type: 'ringWave', delay0: 0.45, r0: 4.8, r1: 8.2, width: 1.6, dmg: 285 },
      { at: 0.85, type: 'ringWave', delay0: 0.9, r0: 7.8, r1: 11.5, width: 1.8, dmg: 305 },
      { at: 1.0, type: 'outerMist', r: 10.8, dur: 3.4, dmg: 55 },
    ],
  },
  summonTide: {
    label: '阈下阴潮召', skill: '阈下阴潮召', clip: 'TideSpray', dur: 2.4, cool: 2.0, interruptible: true,
    castText: '幽都之主 施放「阈下阴潮召」——召唤阴潮助战（清理小怪可回血回蓝）',
    events: [
      { at: 0.95, type: 'summon', count: 2 },
      { at: 1.1, type: 'zone', shape: { kind: 'sector', r: 10.0, halfAngle: Math.PI * 0.28 }, delay: 0.75, dmg: 240 },
    ],
  },
  skyGate: {
    label: '夹缝吞天', skill: '夹缝吞天', ult: true, clip: 'Roar', dur: 4.1, cool: 3.0, interruptible: true,
    castText: '【绝学】幽都之主「夹缝吞天」！跑进引魂灯光罩，或用崩击贴身打断！',
    events: [
      { at: 0.05, type: 'setupSafe3' },
      { at: 0.05, type: 'zone', shape: { kind: 'sector', r: 20.0, halfAngle: Math.PI * 0.52 }, delay: 3.2, dmg: 0, isUltZone: true },
      { at: 3.25, type: 'ultBlastSovereign', dmg: 560 },
    ],
  },
};

export const AVATAR_MOVES = {
  spear1: {
    label: '雷矛突刺', skill: '', clip: 'Attack', dur: 1.1, cool: 0.6, interruptible: false,
    events: [{ at: 0.5, type: 'strike', shape: { kind: 'lane', len: 7.2, halfW: 1.45 }, dmg: 275, warn: '雷矛突刺：离开直线红轨！' }],
  },
  sweep: {
    label: '玉笏横扫', skill: '', clip: 'Combo2', dur: 1.3, cool: 0.7, interruptible: false,
    events: [{ at: 0.65, type: 'strike', shape: { kind: 'sector', r: 8.2, halfAngle: Math.PI * 0.5 }, dmg: 290, warn: '横扫大范围扇区：向外滚！' }],
  },
  sealSlam: {
    label: '雷印镇地', skill: '雷印镇地', clip: 'Slam', dur: 1.5, cool: 0.8, interruptible: false,
    events: [{ at: 0.8, type: 'strike', shape: { kind: 'circle', r: 6.4 }, dmg: 310, warn: '雷印砸地：跳出脚下大圆！' }],
  },
  fiveThunder: {
    label: '敕令 · 五雷轰顶', skill: '敕令 · 五雷轰顶', clip: 'TideLash', dur: 2.8, cool: 1.5, interruptible: true,
    castText: '执律雷尊「五雷轰顶」——雷点追着你脚下落，别停步！',
    events: [
      { at: 0.2, type: 'followLightning', count: 5, every: 0.38, dmg: 275 },
    ],
  },
  thunderPool: {
    label: '雷池锁仙', skill: '雷池锁仙', clip: 'Slam', dur: 2.9, cool: 2.0, interruptible: false,
    castText: '执律雷尊 施放「雷池锁仙」——雷池铺开，边游走边躲直线雷剑！',
    events: [
      { at: 0.9, type: 'fieldAtPlayer', r: 8.8, dur: 5.8, tickDmg: 150 },
      { at: 1.0, type: 'laneVolley', count: 3, every: 0.55, dmg: 255 },
    ],
  },
  thunderBind: {
    label: '雷索缚仙', skill: '雷索缚仙', clip: 'TideSpray', dur: 2.3, cool: 1.7, interruptible: true,
    castText: '执律雷尊 施放「雷索缚仙」——锁定圈接连落下，持续横移！',
    events: [
      { at: 0.15, type: 'bindLocks', count: 4 },
    ],
  },
  judgement: {
    label: '万剑天罚 · 旧约雷狱', skill: '万剑天罚 · 旧约雷狱', ult: true, clip: 'Roar', dur: 4.7, cool: 4.0, interruptible: true,
    castText: '【绝学】执律雷尊「万剑天罚」！站进亮青光的雷盾光罩，或用崩击/武来打断！',
    events: [
      { at: 0.05, type: 'setupSafe4' },
      { at: 4.05, type: 'ultBlastAvatar', dmg: 680 },
    ],
  },
};

const MOVES_BY_INDEX = { 1: SOVEREIGN_MOVES, 2: AVATAR_MOVES };

// ---------------------------------------------------------------------------
// 预分配池（零每帧分配）
// ---------------------------------------------------------------------------
const TELEGRAPH_MAX = 32;
const FIELD_MAX = 10;
const SAFE_MAX = 6;
const FX_POOL_MAX = 24;

function makeTelegraph() {
  return { on: false, kind: 'circle', x: 0, z: 0, r: 0, rInner: 0, halfAngle: 0, len: 0, halfW: 0, yaw: 0, t: 0, delay: 1, dmg: 100, fired: false, fadeLeft: 0, fadeDur: 0.35, color: '#b82038', isUlt: false, pull: 0 };
}
function makeField() {
  return { on: false, x: 0, z: 0, r: 8, tLeft: 0, dur: 5, tickEvery: 0.8, tickT: 0, dmg: 120, color: '#6e2248' };
}
function makeSafe() {
  return { on: false, x: 0, z: 0, r: 2.7, group: 0, active: true, kind: 'lamp' };
}
function makeFxPulse() {
  return { on: false, kind: 'blast', x: 0, z: 0, r: 2, t: 0, dur: 0.6, yaw: 0, color: '#c43c52' };
}

const telegraphs = Array.from({ length: TELEGRAPH_MAX }, makeTelegraph);
const fields = Array.from({ length: FIELD_MAX }, makeField);
const safeZones = Array.from({ length: SAFE_MAX }, makeSafe);
const pulses = Array.from({ length: FX_POOL_MAX }, makeFxPulse);

export const ch9BossState = {
  stage: 'idle', // idle | intro | fight | defeatChoice | victory | done
  index: 0,
  name: '',
  subtitle: '',
  drill: false,
  hp: 0,
  maxHp: 1,
  phase: 1,
  t: 0,
  moveKey: '',
  moveT: 0,
  moveDur: 0,
  skillName: '', // 非空表示正在吟唱具名技能
  moveLabel: '', // 当前招式中文名（含普攻）
  castText: '',
  skillProgress: 0, // 0..1 吟唱进度
  inWindup: false,
  cool: 0.5,
  cursor: 0,
  ultCool: 9,
  pinShield: false,
  pinsUsed: false,
  pins: [
    { alive: false, hp: 0, maxHp: 3600, x: 0, z: 0 },
    { alive: false, hp: 0, maxHp: 3600, x: 0, z: 0 },
    { alive: false, hp: 0, maxHp: 3600, x: 0, z: 0 },
    { alive: false, hp: 0, maxHp: 3600, x: 0, z: 0 },
  ],
  pinsAliveCount: 0,
  staggerT: 0,
  interruptFlashT: 0,
  ultFlashT: 0,
  shakeT: 0,
  breakHits: 0,
  x: 4.0,
  z: -3.0,
  yaw: 0,
  animClip: 'Idle',
  swingId: 0,
  moving: false,
  spawnTidePulse: 0,
  summonUsedCount: 0,
  eventIdx: 0,
  defeatInvuln: 0,
  defeatLine: '',
  onResultPending: false,
  assistMask: 0, // 位掩码：1=第1局谢孤鸿, 2=第1局青芜, 4=第2局谢孤鸿, 8=第2局青芜
  freezeT: 0, // 青芜定身剩余秒数（期间 Boss 招式/冷却/预警计时冻结，玩家可自由输出）
  weakenT: 0, // 降攻持续剩余秒数
  weakenRatio: 0.9, // 降攻比例（0.9 = Boss 伤害降低 10%）
};

let targetM = null;
let pinTargets = [];
let addTargets = [];
let hooksRef = {};
let resultCb = null;
let patternCursor = 0;
let bindCursor = 0;
let heavyLock = 0;
let assistUid = 1;
const assistBubbles = []; // 非阻塞助战台词气泡（最多保留最近 2 条，由 tick 自动倒计时消隐，绝不进 story.talkId）

export const CH9_ASSIST_META = {
  s1_xie: { key: 's1_xie', bit: 1, who: '谢孤鸿', skill: '借风一剑', color: '#9ff0c8', from: { x: -8.2, z: -0.2 }, line: '腰挺直，剑递出去！老谢借你一剑！' },
  s1_qing: { key: 's1_qing', bit: 2, who: '青芜', skill: '古器镇秽', color: '#9ff4ff', from: { x: -3.5, z: 5.5 }, line: '借山土定他手脚！小武，别停手！' },
  s2_xie: { key: 's2_xie', bit: 4, who: '谢孤鸿', skill: '弹剑指雷', color: '#ffd98a', from: { x: -8.2, z: -0.2 }, line: '雷部的排场不小。这点雷火，看我替你拨开！' },
  s2_qing: { key: 's2_qing', bit: 8, who: '青芜', skill: '厚土锁仙', color: '#9ff4ff', from: { x: -3.5, z: 5.5 }, line: '雷律大过天，可你也踩着山土！借山土一用，定！' },
};

function triggerAssist(key, extraText = '') {
  const m = CH9_ASSIST_META[key];
  if (!m) return;
  const st = ch9BossState;
  st.assistMask |= m.bit;
  st.weakenT = 15;
  st.weakenRatio = 0.9;
  const bubbles = {
    id: assistUid++,
    key: m.key,
    who: m.who,
    skill: m.skill,
    color: m.color,
    fromX: m.from.x,
    fromZ: m.from.z,
    line: extraText ? `${m.line}${extraText}` : m.line,
    tLeft: 4.5,
  };
  assistBubbles.push(bubbles);
  while (assistBubbles.length > 2) assistBubbles.shift();
  emit('assist', { ...bubbles, effect: key.includes('qing') ? 'seal' : (key === 's2_xie' ? 'bolt' : 'sword'), bx: st.x, bz: st.z });
}

function tryTriggerAssists() {
  const st = ch9BossState;
  if (st.stage !== 'fight' || st.freezeT > 0 || st.hp <= 0) return;
  const hpRatio = st.hp / Math.max(1, st.maxHp);
  const moveSpec = st.moveKey ? moves()[st.moveKey] : null;
  if (st.index === 1) {
    if (!(st.assistMask & 1) && hpRatio <= 0.70 && !(moveSpec && moveSpec.ult)) {
      // 谢孤鸿 · 借风一剑：削去最大生命 4%（最低保留 1 点血），加 12s 降攻
      const cut = Math.min(Math.max(0, st.hp - 1), Math.round(st.maxHp * 0.04));
      st.hp -= cut;
      if (targetM) { targetM.hp = st.hp; targetM.hurt = 0.5; }
      st.weakenT = 12;
      triggerAssist('s1_xie');
      st.weakenT = 12;
      pushPulse('ring', st.x, st.z, 3.2, 0.5, '#9ff0c8');
      return;
    }
    if (!(st.assistMask & 2) && (hpRatio <= 0.32 || (st.moveKey === 'skyGate' && st.moveT >= 1.2)) && st.staggerT <= 0) {
      st.freezeT = 3.5;
      triggerAssist('s1_qing');
      return;
    }
  } else if (st.index === 2) {
    if (!(st.assistMask & 4) && hpRatio <= 0.62 && st.staggerT <= 0) {
      let extra = '';
      if (st.pinShield) {
        // 雷钉盾期：四根雷钉各打掉当前生命 30%（不直接打空，留给玩家收），不加削本体血
        for (let i = 0; i < 4; i++) {
          if (!st.pins[i].alive) continue;
          const cut = Math.round(pinHp(i) * 0.30);
          st.pins[i].hp = Math.max(1, st.pins[i].hp - cut);
          const pt = pinTargets[i];
          if (pt) { pt.hp = Math.max(1, (pt.hp || st.pins[i].hp) - cut); pt.hurt = 0.4; }
        }
        extra = '（雷钉被震松，快砍！）';
      } else {
        const cut = Math.min(Math.max(0, st.hp - 1), Math.round(st.maxHp * 0.03));
        st.hp -= cut;
        if (targetM) { targetM.hp = st.hp; targetM.hurt = 0.5; }
      }
      triggerAssist('s2_xie', extra);
      st.weakenT = 15;
      pushPulse('ring', st.x, st.z, 4.0, 0.55, '#ffd98a');
      return;
    }
    if (!(st.assistMask & 8) && hpRatio <= 0.28 && st.staggerT <= 0) {
      st.freezeT = 4.0;
      triggerAssist('s2_qing');
    }
  }
}

export function onCh9BossEvent(fn) {
  // 简单单回调挂载：供导演层/场景特效订阅瞬时事件（破招/天罚闪光等）
  ch9BossListeners.add(fn);
  return () => ch9BossListeners.delete(fn);
}
const ch9BossListeners = new Set();
function emit(name, data) {
  for (const fn of ch9BossListeners) fn(name, data);
}

export function setBossTargets({ boss = null, pins = [], adds = [] } = {}) {
  const changed = (boss || null) !== targetM;
  targetM = boss || null;
  pinTargets = pins || [];
  addTargets = adds || [];
  // 修复首战隐形竞态：startBossBattle 触发时若 targetM 尚未绑定（idle 时 activeTarget 为 null），
  // 下一帧 useFrame 才把 targetM 绑到本局 Boss 实体上——绑上的瞬间若战斗已在 intro/fight 中，立即同步点亮实体。
  if (targetM && ch9BossState.hp > 0 && (ch9BossState.stage === 'intro' || ch9BossState.stage === 'fight')) {
    if (changed || !targetM.spawned || targetM.dissolved || (targetM.dead && targetM.hp > 0)) {
      syncLiveEntityFromState(false);
    }
  }
}

export function getCh9BossTarget() {
  return targetM;
}

export function isCh9BossBattleActive() {
  return ch9BossState.stage !== 'idle' && ch9BossState.stage !== 'done';
}

export function isCh9BossPlayerSafeInDialogue() {
  return ch9BossState.stage === 'intro' || ch9BossState.stage === 'victory';
}

function cfg() {
  return CH9_BOSS_CONFIGS[ch9BossState.index] || SOVEREIGN_CONFIG;
}

function moves() {
  return MOVES_BY_INDEX[ch9BossState.index] || SOVEREIGN_MOVES;
}

function clearPools() {
  for (const p of telegraphs) { p.on = false; p.fired = false; }
  for (const f of fields) f.on = false;
  for (const s of safeZones) s.on = false;
  for (const p of pulses) p.on = false;
}

function pushPulse(kind, x, z, r, dur, color, yaw = 0) {
  let slot = pulses.find((p) => !p.on) || pulses[0];
  slot.on = true;
  slot.kind = kind;
  slot.x = x; slot.z = z; slot.r = r; slot.t = 0; slot.dur = dur; slot.color = color; slot.yaw = yaw;
}

function pushField(x, z, r, dur, tickEvery, dmg, color) {
  const f = fields.find((it) => !it.on) || fields[0];
  f.on = true; f.x = x; f.z = z; f.r = r;
  f.dur = dur; f.tLeft = dur;
  f.tickEvery = tickEvery; f.tickT = 0.35;
  f.dmg = dmg; f.color = color;
  return f;
}

function pushTelegraph(kind, x, z, opts) {
  const p = telegraphs.find((t) => !t.on) || telegraphs[0];
  p.on = true;
  p.kind = kind;
  p.x = x; p.z = z;
  p.r = opts.r || 0;
  p.rInner = opts.rInner || 0;
  p.halfAngle = opts.halfAngle || 0;
  p.len = opts.len || 0;
  p.halfW = opts.halfW || 0;
  p.yaw = opts.yaw || 0;
  p.t = 0;
  p.delay = Math.max(0.05, opts.delay ?? 1.0);
  p.dmg = opts.dmg ?? 200;
  p.fired = false;
  p.fadeDur = opts.fadeDur ?? 0.38;
  p.fadeLeft = 0;
  p.color = opts.color || (p.isUlt ? '#a81c40' : '#b8233b');
  p.isUlt = Boolean(opts.isUlt);
  p.pull = opts.pull || 0;
  return p;
}

export function telegraphHits(t, px, pz) {
  if (t.kind === 'circle') return Math.hypot(px - t.x, pz - t.z) <= t.r;
  if (t.kind === 'ring') {
    const d = Math.hypot(px - t.x, pz - t.z);
    return d >= t.rInner && d <= t.r;
  }
  if (t.kind === 'sector') {
    const dx = px - t.x, dz = pz - t.z;
    const d = Math.hypot(dx, dz);
    if (d > t.r) return false;
    let diff = Math.atan2(dx, dz) - t.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) <= t.halfAngle;
  }
  // lane：以 (x,z) 为起点朝 yaw 方向延伸 len
  const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
  const dx = px - t.x, dz = pz - t.z;
  const along = dx * fx + dz * fz;
  const side = Math.abs(dx * fz - dz * fx);
  return along >= -0.4 && along <= t.len && side <= t.halfW;
}

function shapeHits(s, ox, oz, yaw, px, pz) {
  if (s.kind === 'circle') return Math.hypot(px - ox, pz - oz) <= s.r;
  if (s.kind === 'sector') {
    const dx = px - ox, dz = pz - oz;
    if (Math.hypot(dx, dz) > s.r) return false;
    let diff = Math.atan2(dx, dz) - yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) <= s.halfAngle;
  }
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const dx = px - ox, dz = pz - oz;
  const along = dx * fx + dz * fz;
  const side = Math.abs(dx * fz - dz * fx);
  return along >= -0.3 && along <= s.len && side <= s.halfW;
}

function playerInSafeZone(px, pz) {
  for (const s of safeZones) {
    if (!s.on || !s.active) continue;
    if (Math.hypot(px - s.x, pz - s.z) <= s.r) return true;
  }
  return false;
}

function syncTargetAnim() {
  if (!targetM) return;
  targetM.x = ch9BossState.x;
  targetM.z = ch9BossState.z;
  targetM.yaw = ch9BossState.yaw;
  targetM.animClip = ch9BossState.animClip;
  targetM.moving = ch9BossState.moving;
  targetM.animSpeed = 1;
  targetM.swingId = ch9BossState.swingId;
  targetM.guarded = Boolean(ch9BossState.pinShield);
}

function syncLiveEntityFromState(healFull) {
  if (!targetM) return;
  const C = cfg();
  if (healFull) ch9BossState.hp = C.maxHp;
  ch9BossState.maxHp = C.maxHp;
  const hpToSet = healFull ? C.maxHp : Math.max(0, ch9BossState.hp);
  targetM.spawned = true;
  targetM.dead = hpToSet <= 0; // 血量为 0 时不许拉回 1 血复活（修复 Boss 锁血打不死）
  targetM.dissolved = false;
  targetM.hp = hpToSet;
  targetM.maxHp = C.maxHp;
  targetM.x = ch9BossState.x;
  targetM.z = ch9BossState.z;
  targetM.yaw = ch9BossState.yaw || 0;
  targetM.moving = Boolean(ch9BossState.moving);
  targetM.yOffset = ch9BossState.staggerT > 0 ? -0.45 : 0;
  targetM.fade = 3; // 对齐 bloodseaBoss：fade=3 保证材质完全不透明（m.dead=false 时亦作双保险）
  targetM.guarded = Boolean(ch9BossState.pinShield);
  targetM.animClip = ch9BossState.animClip || 'Idle';
  targetM.animSpeed = 1;
  targetM.noRespawn = true;
}

function resetTargetsForFight(hp) {
  const C = cfg();
  ch9BossState.hp = hp;
  ch9BossState.maxHp = C.maxHp;
  ch9BossState.x = C.homeX;
  ch9BossState.z = C.homeZ;
  ch9BossState.yaw = 0;
  ch9BossState.animClip = 'Idle';
  ch9BossState.moving = false;
  syncLiveEntityFromState(true);
  // 清掉召唤的阴潮小怪与雷钉（雷钉只在雷相盾阶段亮出）
  hideAdds();
  hidePins();
}

function hideAdds() {
  for (const a of addTargets) {
    if (!a) continue;
    a.spawned = false;
    a.dead = true;
    a.dissolved = true;
    a.moving = false;
  }
}

function hidePins() {
  for (const p of pinTargets) {
    if (!p) continue;
    p.spawned = false;
    p.dead = true;
    p.dissolved = true;
    p.guarded = false;
  }
  for (const p of ch9BossState.pins) { p.alive = false; p.hp = 0; }
  ch9BossState.pinsAliveCount = 0;
  ch9BossState.pinShield = false;
}

function activatePins() {
  const cx = cfg().arena.cx, cz = cfg().arena.cz;
  const coords = [
    [cx - 7.5, cz - 3.6],
    [cx + 7.5, cz - 3.6],
    [cx - 7.5, cz + 4.0],
    [cx + 7.5, cz + 4.0],
  ];
  ch9BossState.pinsAliveCount = 4;
  for (let i = 0; i < 4; i++) {
    const pin = ch9BossState.pins[i];
    pin.alive = true;
    pin.maxHp = 3600;
    pin.hp = 3600;
    pin.x = coords[i][0]; pin.z = coords[i][1];
    const pt = pinTargets[i];
    if (pt) {
      pt.spawned = true; pt.dead = false; pt.dissolved = false;
      pt.x = pin.x; pt.z = pin.z; pt.homeX = pin.x; pt.homeZ = pin.z;
      pt.hp = pin.maxHp; pt.maxHp = pin.maxHp;
      pt.moving = false;
    }
  }
  ch9BossState.pinShield = true;
  ch9BossState.pinsUsed = true;
  emit('pinsOn', null);
}

function activateAdds(count, px, pz) {
  let spawned = 0;
  for (let i = 0; i < addTargets.length && spawned < count; i++) {
    const a = addTargets[i];
    if (!a) continue;
    if (a.spawned && !a.dead && !a.dissolved) continue; // 场上仍活着的阴潮不重复重置，把名额留给空槽
    const side = spawned % 2 === 0 ? -1 : 1;
    const ax = ch9BossState.x + side * (3.2 + spawned * 0.8);
    const az = Math.max(ch9BossState.z - 2.0, pz + 1.5);
    a.spawned = true; a.dead = false; a.dissolved = false;
    a.x = ax; a.z = az; a.homeX = ax; a.homeZ = az;
    a.hp = a.maxHp || 1800;
    a.moving = false;
    spawned++;
  }
  emit('summonAdds', { count: spawned });
}

function startMove(key) {
  const m = moves()[key];
  if (!m) return;
  const st = ch9BossState;
  st.moveKey = key;
  st.moveT = 0;
  st.eventIdx = 0;
  st.moveDur = m.dur;
  st.skillName = m.skill || '';
  st.moveLabel = m.label || '';
  st.castText = m.castText || m.label;
  st.skillProgress = 0;
  st.breakHits = 0;
  st.animClip = m.clip;
  st.swingId += 1;
  st.moving = false;
  // 发招锁定面朝玩家方向（锁向时刻）
  const px = hooksRef.playerX ? hooksRef.playerX() : world.x;
  const pz = hooksRef.playerZ ? hooksRef.playerZ() : world.z;
  st.yaw = Math.atan2(px - st.x, pz - st.z);
  if (m.ult) st.ultCool = m.cool + 18; // 大招下一次冷却更长
  emit('moveStart', { key, skill: m.skill, ult: Boolean(m.ult) });
}

function chooseNextMove() {
  const st = ch9BossState;
  const hpRatio = st.hp / st.maxHp;
  const M = moves();
  if (st.index === 1) {
    // 幽都之主：二阶段解锁大招「夹缝吞天」
    const pool = hpRatio <= 0.5
      ? ['nameHands', 'ringQuake', 'summonTide', 'skyGate', 'sweep', 'nameHands', 'claw', 'ringQuake']
      : ['nameHands', 'claw', 'ringQuake', 'sweep', 'summonTide', 'claw', 'ringQuake', 'sweep'];
    // 大招冷却未好则顺位找非大招
    let key = pool[st.cursor % pool.length];
    let guard = 0;
    while ((M[key].ult && st.ultCool > 0) || (key === 'summonTide' && st.summonUsedCount >= 3)) {
      st.cursor += 1;
      key = pool[st.cursor % pool.length];
      if (++guard > 12) { key = 'sweep'; break; }
    }
    st.cursor += 1;
    if (key === 'summonTide') st.summonUsedCount = (st.summonUsedCount || 0) + 1;
    return key;
  }
  // 镇隙雷相：72% 血量雷钉金甲盾（主触发在 tick 血量同步处，此处仅兜底）
  if (!st.pinsUsed && hpRatio <= 0.72) {
    activatePins();
  }
  const pool = hpRatio <= 0.35
    ? ['judgement', 'fiveThunder', 'thunderPool', 'thunderBind', 'spear1', 'sweep', 'fiveThunder', 'judgement']
    : st.pinShield
      ? ['thunderBind', 'fiveThunder', 'spear1', 'thunderPool', 'thunderBind']
      : ['fiveThunder', 'thunderPool', 'spear1', 'sealSlam', 'thunderBind', 'sweep'];
  let key = pool[st.cursor % pool.length];
  let guard = 0;
  while (M[key].ult && st.ultCool > 0) {
    st.cursor += 1;
    key = pool[st.cursor % pool.length];
    if (++guard > 12) { key = 'fiveThunder'; break; }
  }
  st.cursor += 1;
  return key;
}

function fireSkillEvent(ev) {
  const st = ch9BossState;
  const px = hooksRef.playerX ? hooksRef.playerX() : world.x;
  const pz = hooksRef.playerZ ? hooksRef.playerZ() : world.z;
  const C = cfg();
  switch (ev.type) {
    case 'strike': {
      if (shapeHits(ev.shape, st.x, st.z, st.yaw, px, pz) && !(ev.shape?.kind === 'circle' && canGroundAoeDodge())) damagePlayer(ev.dmg);
      pushPulse(ev.shape.kind === 'circle' ? 'ring' : 'slash', st.x, st.z, ev.shape.r || ev.shape.len || 6, 0.4, '#c94058', st.yaw);
      break;
    }
    case 'zone': {
      const sh = ev.shape;
      pushTelegraph(sh.kind, sh.x ?? st.x, sh.z ?? st.z, {
        r: sh.r || 0, rInner: sh.rInner || 0, halfAngle: sh.halfAngle || 0, len: sh.len || 0, halfW: sh.halfW || 0,
        yaw: sh.yaw ?? st.yaw, delay: ev.delay ?? 1.0, dmg: ev.dmg, isUlt: Boolean(ev.isUltZone),
        color: ev.isUltZone ? '#a3163c' : '#b8233b',
      });
      break;
    }
    case 'patternZones': {
      // 万手抓名：5 个掌阵追踪玩家当前与预测位置错落爆出
      const offs = [[0, 0], [2.6, -1.6], [-2.4, 1.8], [1.8, 2.8], [-2.0, -2.6]];
      for (let i = 0; i < ev.count; i++) {
        const o = offs[i % offs.length];
        pushTelegraph('circle', px + o[0], pz + o[1], { r: 2.35, delay: 1.05 + i * 0.24, dmg: 270, color: '#8e2344' });
      }
      break;
    }
    case 'ringWave': {
      pushTelegraph('ring', st.x, st.z, { r: ev.r1, rInner: ev.r0, delay: 1.15 + ev.delay0, dmg: ev.dmg, color: '#a5213c', fadeDur: 0.5 });
      break;
    }
    case 'outerMist': {
      pushField(st.x, st.z, ev.r, ev.dur, 0.7, ev.dmg, '#5c1c38');
      break;
    }
    case 'fieldAtPlayer': {
      pushField(px, pz, ev.r, ev.dur, 0.75, ev.tickDmg || ev.dmg || 150, '#5540a8');
      break;
    }
    case 'summon': {
      activateAdds(ev.count, px, pz);
      break;
    }
    case 'setupSafe3': {
      // 三盏引魂灯罩，放在扇形正前方外侧与安全侧方（都可达且不在最外缘）
      for (let i = 0; i < 3; i++) {
        const ang = st.yaw + Math.PI + (i - 1) * 1.25; // Boss 背后与两侧后方（远离前方半圆喷口最安全，跑位 6~10m）
        safeZones[i].on = true;
        safeZones[i].x = st.x + Math.sin(ang) * 6.8;
        safeZones[i].z = st.z + Math.cos(ang) * 6.8;
        safeZones[i].r = 2.9;
        safeZones[i].group = i;
        safeZones[i].active = true;
        safeZones[i].kind = 'lamp';
      }
      // 保底玩家一定能进其中一个灯罩：再加两个贴近侧面位置（第 4、5 个槽位）
      safeZones[3].on = true;
      safeZones[3].x = st.x + Math.cos(st.yaw) * 8.2;
      safeZones[3].z = st.z - Math.sin(st.yaw) * 8.2;
      safeZones[3].r = 2.8; safeZones[3].group = 3; safeZones[3].active = true; safeZones[3].kind = 'lamp';
      safeZones[4].on = true;
      safeZones[4].x = st.x - Math.cos(st.yaw) * 8.2;
      safeZones[4].z = st.z + Math.sin(st.yaw) * 8.2;
      safeZones[4].r = 2.8; safeZones[4].group = 4; safeZones[4].active = true; safeZones[4].kind = 'lamp';
      // 扇形大招预警区直接画 Boss 前方大扇（调用 pushTelegraph 画视觉但不走普通伤害）
      pushTelegraph('sector', st.x, st.z, { r: 20.0, halfAngle: Math.PI * 0.52, yaw: st.yaw, delay: 3.2, dmg: 0, isUlt: true, fadeDur: 0.2 });
      break;
    }
    case 'ultBlastSovereign': {
      st.ultFlashT = 0.9;
      st.shakeT = 0.9;
      // 大招扇形中心就在 Boss 当前位置、朝当前 yaw（注意旋转角度仍以 moveStart 锁定 yaw，st.yaw 在吟唱中锁死）
      const hit = shapeHits({ kind: 'sector', r: 20.0, halfAngle: Math.PI * 0.52 }, st.x, st.z, st.yaw, px, pz);
      if (hit && !playerInSafeZone(px, pz)) damagePlayer(ev.dmg);
      pushPulse('ult', st.x, st.z, 16, 0.9, '#8a1432', st.yaw);
      emit('ultBlast', { kind: 'skyGate' });
      for (const s of safeZones) s.on = false;
      break;
    }
    case 'setupSafe4': {
      const cx = C.arena.cx, cz = C.arena.cz;
      const coords = [
        [cx - 5.8, cz - 3.8], [cx + 5.8, cz - 3.8],
        [cx - 5.8, cz + 4.2], [cx + 5.8, cz + 4.2],
      ];
      for (let i = 0; i < 4; i++) {
        safeZones[i].on = true;
        safeZones[i].x = coords[i][0]; safeZones[i].z = coords[i][1];
        safeZones[i].r = 2.75;
        safeZones[i].group = i % 2; // 0/1 两组交替发亮
        safeZones[i].active = true;
        safeZones[i].kind = 'shield';
      }
      pushTelegraph('circle', cx, cz, { r: 34, delay: 4.0, dmg: 0, isUlt: true, fadeDur: 0.2 });
      break;
    }
    case 'ultBlastAvatar': {
      st.ultFlashT = 1.0;
      st.shakeT = 1.0;
      if (!playerInSafeZone(px, pz)) damagePlayer(ev.dmg);
      pushPulse('ult', px, pz, 28, 0.9, '#dceeff', 0);
      emit('ultBlast', { kind: 'judgement' });
      for (const s of safeZones) s.on = false;
      break;
    }
    default:
      break;
  }
}

function damagePlayer(dmg) {
  const st = ch9BossState;
  if (st.stage !== 'fight' || st.defeatInvuln > 0) return;
  // 第二局仙界执律雷尊伤害稍微下调（×0.78，约降 22%），第一局幽都之主保持原难度
  if (st.index === 2) dmg = Math.max(1, Math.round(dmg * 0.78));
  if (isPlayerInvulnerable()) return; // 后撤步无敌帧：不掉血也不消耗 defeatInvuln 间隔
  if (st.weakenT > 0) dmg = Math.max(1, Math.round(dmg * st.weakenRatio));
  st.defeatInvuln = 0.35; // 防止同一帧多预警叠加瞬秒
  if (hooksRef.applyPlayerDamage) {
    const res = hooksRef.applyPlayerDamage(dmg) || {};
    if (res.lethal) enterDefeatChoice();
    return;
  }
  // 走项目标准 takeHit：恢复受击红字飘字(-xx)、受击方向角标(hitAngle)、格挡黄字与减伤、bang 震屏
  // 备份 buff 以防致命一击时 takeHit 内部死亡清理抹掉玩家磕药/内功增益；随后同帧拦死进入认命面板，不触发 Game Over
  const buffsBackup = combat.buffs ? { ...combat.buffs } : null;
  const innerBackup = combat.innerBuffs ? { ...combat.innerBuffs } : null;
  combat.dead = false;
  takeHit(dmg, { x: st.x, z: st.z });
  if ((combat.hp || 0) <= 0 || combat.dead) {
    combat.dead = false;
    combat.deathAge = 0;
    combat.deathStain = null;
    if (buffsBackup) combat.buffs = buffsBackup;
    if (innerBackup) combat.innerBuffs = innerBackup;
    combat.hp = Math.max(1, Math.round(liveStats().maxHp * 0.2));
    enterDefeatChoice();
  }
}

function enterDefeatChoice() {
  const st = ch9BossState;
  if (st.stage !== 'fight') return;
  st.stage = 'defeatChoice';
  st.moveKey = '';
  st.skillName = '';
  st.moveLabel = '';
  st.skillProgress = 0;
  st.pinShield = false;
  if (targetM) { targetM.guarded = false; targetM.dead = true; targetM.animClip = 'Idle'; targetM.moving = false; }
  clearPools();
  hideAdds();
  st.defeatLine = st.index === 1
    ? '你单膝跪在湿石阶上。幽都之主的声音沉沉压下来：「认了吧。点个头开门，本座今夜便让你接她回来。」'
    : '雷矛停在你身前三寸。执律雷尊俯视着你，冷声道：「归位，或再试一次本神的雷。」';
  emit('defeatChoice', { index: st.index });
}

function cleanupFightEntities() {
  clearPools();
  hideAdds();
  hidePins();
  if (targetM) {
    targetM.guarded = false;
    targetM.moving = false;
  }
}

function enterStagger(seconds) {
  const st = ch9BossState;
  st.staggerT = Math.max(st.staggerT, seconds);
  st.moveKey = '';
  st.eventIdx = 0;
  st.skillName = '';
  st.moveLabel = '';
  st.skillProgress = 0;
  st.cool = 0.6;
  st.freezeT = 0; // 破甲硬直优先于定身
  st.interruptFlashT = 1.6;
  clearPools();
  st.animClip = 'Idle';
  st.moving = false;
  if (targetM) targetM.guarded = false;
  emit('interrupt', { seconds });
}

export function startBossBattle(index, hooks = {}) {
  const C = CH9_BOSS_CONFIGS[index];
  if (!C) return false;
  hooksRef = hooks || {};
  resultCb = typeof hooks.onResult === 'function' ? hooks.onResult : null;
  // 注册玩家位置/伤害默认接口（纯测试可直接通过 hooks.applyPlayerDamage 接管）
  ch9BossState.index = index;
  ch9BossState.drill = Boolean(hooks.drill);
  ch9BossState.name = C.name;
  ch9BossState.subtitle = C.subtitle;
  ch9BossState.stage = 'intro';
  ch9BossState.t = 0;
  ch9BossState.phase = 1;
  ch9BossState.cool = 1.2;
  ch9BossState.ultCool = 10;
  ch9BossState.pinsUsed = false;
  ch9BossState.staggerT = 0;
  ch9BossState.cursor = 0;
  ch9BossState.summonUsedCount = 0;
  ch9BossState.defeatInvuln = 0;
  ch9BossState.interruptFlashT = 0;
  ch9BossState.ultFlashT = 0;
  ch9BossState.moveKey = '';
  ch9BossState.skillName = '';
  ch9BossState.onResultPending = false;
  ch9BossState.assistMask = 0;
  ch9BossState.freezeT = 0;
  ch9BossState.weakenT = 0;
  assistBubbles.length = 0;
  patternCursor = 0;
  bindCursor = 0;
  heavyLock = 0;
  resetTargetsForFight(C.maxHp);
  emit('start', { index, drill: ch9BossState.drill });
  return true;
}

/** 触发「认命 / 再战 / 退出」三动作（供 DOM 面板按钮调用，也可测试直接调用） */
export function chooseBossDefeat(action) {
  const st = ch9BossState;
  if (action === 'quit') return abortBossBattle();
  if (st.stage !== 'defeatChoice') return false;
  if (action === 'retry') {
    const C = cfg();
    st.stage = 'fight';
    st.moveKey = '';
    st.skillName = '';
    st.moveT = 0;
    st.cool = 1.2;
    st.staggerT = 0;
    st.defeatInvuln = 1.5;
    st.pinShield = false;
    st.pinsUsed = false;
    st.pinsAliveCount = 0;
    st.summonUsedCount = 0;
    st.phase = 1;
    st.moveLabel = '';
    st.moveDur = 0;
    st.assistMask = 0;
    st.freezeT = 0;
    st.weakenT = 0;
    assistBubbles.length = 0;
    st.cursor = 0;
    st.ultCool = 10;
    clearPools();
    hideAdds();
    hidePins();
    // 重打整只 Boss 满血（或保血？公平重打整局满状态：Boss 回满血，玩家回满血蓝，公平且手感清楚）
    st.hp = C.maxHp;
    st.x = C.homeX; st.z = C.homeZ; st.yaw = 0;
    st.animClip = 'Idle'; st.moving = false;
    syncLiveEntityFromState(true);
    combat.hp = liveStats().maxHp;
    combat.mp = liveStats().maxMp;
    combat.dead = false;
    combat.deathAge = 0;
    if (hooksRef.onRetryHeal) hooksRef.onRetryHeal();
    emit('retry', { index: st.index });
    return true;
  }
  if (action === 'yield') {
    const cb = resultCb;
    cleanupFightEntities();
    if (targetM) { targetM.dead = true; targetM.dissolved = true; targetM.guarded = false; }
    st.stage = 'done';
    st.onResultPending = true;
    emit('yield', { index: st.index });
    if (cb) cb('yield');
    return true;
  }
  return false;
}

export function abortBossBattle() {
  const cb = resultCb;
  cleanupFightEntities();
  if (targetM) {
    targetM.dead = true; targetM.dissolved = true; targetM.spawned = false; targetM.guarded = false;
  }
  ch9BossState.stage = 'done';
  ch9BossState.skillName = '';
  ch9BossState.moveKey = '';
  emit('abort', null);
  if (cb) cb('abort');
  return true;
}

/** 仅 drill 试玩：一键把 Boss 战切入「认命/再战/退出」面板，方便测试三键而不必站着挨打 */
export function forceCh9DrillDefeatChoice() {
  if (!ch9BossState.drill || ch9BossState.stage !== 'fight') return false;
  ch9BossState.defeatInvuln = 0;
  enterDefeatChoice();
  return true;
}

export function resetCh9BossRuntime() {
  cleanupFightEntities();
  if (targetM) { targetM.guarded = false; targetM.dead = true; targetM.dissolved = true; targetM.spawned = false; }
  targetM = null; // 清掉实体引用，确保切图/重开后重新绑定并走同步点亮流程
  pinTargets = [];
  addTargets = [];
  ch9BossState.stage = 'idle';
  ch9BossState.index = 0;
  ch9BossState.freezeT = 0;
  ch9BossState.weakenT = 0;
  assistBubbles.length = 0;
  ch9BossState.skillName = '';
  ch9BossState.moveKey = '';
  resultCb = null;
  hooksRef = {};
}

function pinHp(i) {
  const pt = pinTargets[i];
  return pt ? Math.max(0, pt.hp || 0) : ch9BossState.pins[i].hp;
}

/** 主推进：由场景导演每帧调用；ctx 可传 { paused }（对话时完全冻结伤害与计时） */
export function tickCh9Boss(dt, ctx = {}) {
  const st = ch9BossState;
  if (st.stage === 'idle' || st.stage === 'done') { if (assistBubbles.length) assistBubbles.length = 0; return; }
  if (ctx.paused || hooksRef.paused?.()) return;
  for (let i = assistBubbles.length - 1; i >= 0; i--) {
    assistBubbles[i].tLeft -= Math.min(0.1, Math.max(0, dt || 0));
    if (assistBubbles[i].tLeft <= 0) assistBubbles.splice(i, 1);
  }
  const step = Math.max(0, Math.min(0.1, dt || 0));
  st.t += step;

  const px = hooksRef.playerX ? hooksRef.playerX() : world.x;
  const pz = hooksRef.playerZ ? hooksRef.playerZ() : world.z;

  // 视觉衰减计时
  if (st.ultFlashT > 0) st.ultFlashT = Math.max(0, st.ultFlashT - step);
  if (st.interruptFlashT > 0) st.interruptFlashT = Math.max(0, st.interruptFlashT - step);
  if (st.shakeT > 0) st.shakeT = Math.max(0, st.shakeT - step);
  for (const p of pulses) {
    if (!p.on) continue;
    p.t += step;
    if (p.t >= p.dur) p.on = false;
  }

  if (st.stage === 'intro') {
    if (targetM) {
      if (!targetM.spawned || targetM.dead || targetM.dissolved) syncLiveEntityFromState(false);
      targetM.animClip = 'Idle'; targetM.moving = false;
    }
    if (st.t >= cfg().introSeconds) {
      st.stage = 'fight';
      st.cool = 0.8;
    }
    return;
  }

  if (st.stage === 'defeatChoice') {
    if (targetM) { targetM.animClip = 'Idle'; targetM.moving = false; }
    return; // 完全冻结等待玩家点「认命 / 再战 / 退出」
  }

  if (st.stage === 'victory') {
    if (targetM) {
      targetM.moving = false;
      targetM.animClip = 'Defeat';
      if (st.t >= 1.4) targetM.dissolved = true;
    }
    if (st.t >= cfg().defeatSeconds) {
      st.stage = 'done';
      cleanupFightEntities();
      const cb = resultCb;
      emit('victoryDone', { index: st.index });
      if (cb && !st.onResultPending) { st.onResultPending = true; cb('win'); }
    }
    return;
  }

  // ---- stage === 'fight' ----
  // 自愈：若因切图重挂载/setBossTargets 晚绑导致实体还处于隐藏态，立刻点亮，绝不出现「有血条有技能但看不见人」
  if (targetM && st.hp > 0 && (!targetM.spawned || targetM.dissolved || (targetM.dead && targetM.hp > 0))) {
    syncLiveEntityFromState(false);
  }
  // 兜底：召唤阴潮等经 sim.js takeHit 把玩家血打空/置 dead 时，同样转入「认命/再战」而绝不走 Game Over
  if (combat.dead || (combat.hp || 0) <= 0) {
    combat.dead = false;
    combat.deathAge = 0;
    combat.hp = Math.max(1, Math.round(liveStats().maxHp * 0.25));
    enterDefeatChoice();
    return;
  }
  st.defeatInvuln = Math.max(0, (st.defeatInvuln || 0) - step);
  if (st.ultCool > 0) st.ultCool = Math.max(0, st.ultCool - step);
  heavyLock = Math.max(0, heavyLock - step);

  // 读 Boss 血量：优先 targetM.hp（玩家通过 sim.js 砍它掉血），测试没绑 targetM 则用 st.hp
  if (targetM) st.hp = Math.max(0, targetM.hp);
  const hpRatioNow = st.hp / Math.max(1, st.maxHp);
  if (hpRatioNow <= 0.5 && st.phase === 1) { st.phase = 2; emit('phase2', { index: st.index }); }
  // 镇隙雷相 72% 血立即落雷钉开金甲（不等当前招式结束，不受玩家距离影响）
  if (st.index === 2 && !st.pinsUsed && hpRatioNow <= 0.72 && st.stage === 'fight') {
    activatePins();
  }

  // 雷钉同步与破钉检测
  if (st.pinShield) {
    let alive = 0;
    for (let i = 0; i < 4; i++) {
      const p = st.pins[i];
      const hp = pinHp(i);
      p.hp = hp;
      if (p.alive && hp <= 0) {
        p.alive = false;
        const pt = pinTargets[i];
        if (pt) { pt.dead = true; pt.dissolved = true; pt.moving = false; }
        pushPulse('ring', p.x, p.z, 3.0, 0.5, '#ffd978');
        emit('pinBroken', { index: i });
      }
      if (p.alive) alive++;
    }
    st.pinsAliveCount = alive;
    if (alive === 0) {
      st.pinShield = false;
      if (targetM) targetM.guarded = false;
      enterStagger(12.0); // 四雷钉全破 → 雷相跪伏 12 秒虚弱大输出窗！
    }
  }

  // Boss 死亡判定（血条打空立即锁胜）
  if (st.hp <= 0 || (targetM && targetM.hp <= 0)) {
    st.hp = 0;
    st.stage = 'victory';
    st.t = 0;
    st.moveKey = '';
    st.skillName = '';
    st.moveLabel = '';
    st.pinShield = false;
    clearPools();
    hideAdds();
    hidePins();
    st.animClip = 'Defeat';
    st.moving = false;
    if (targetM) {
      targetM.hp = 0;
      targetM.guarded = false;
      targetM.moving = false;
      targetM.animClip = 'Defeat';
      targetM.swingId += 1;
    }
    emit('bossHpZero', { index: st.index });
    return;
  }

  // 助战降攻计时递减（定身期间也递减但定身主要冻结敌方出招）
  if (st.weakenT > 0) st.weakenT = Math.max(0, st.weakenT - step);
  if (st.freezeT > 0) {
    st.freezeT = Math.max(0, st.freezeT - step);
    st.animSpeed = 1;
    st.moving = false;
    if (targetM) {
      targetM.x = st.x; targetM.z = st.z; targetM.yaw = st.yaw;
      targetM.moving = false; targetM.guarded = Boolean(st.pinShield);
      targetM.animSpeed = 1;
      // 不改 animClip / swingId，Let ANIM_ONCE 播完最后一帧自然定格或 Idle 呼吸
    }
    return; // 定身期间：Boss 招式计时、冷却、场地预警计时全部冻结；光罩保持开启；玩家可自由输出
  }

  // 触发本轮未触发过的侠义轻助战（血量阶段驱动，非弹窗、不打断操作）
  tryTriggerAssists();

  // 崩击/武来贴身破招：吟唱技能带 interruptible 时，玩家重击落在 Boss 身上触发打断
  const moveSpec = st.moveKey ? moves()[st.moveKey] : null;
  const playerHeavy = (world.heavy > 0 || world.move === 'wulai') && (world.striking || st.interruptFlashT <= 0);
  if (moveSpec && moveSpec.interruptible && st.moveT > 0.25 && st.staggerT <= 0 && heavyLock <= 0) {
    const distBoss = Math.hypot(px - st.x, pz - st.z);
    const hitNear = distBoss < 6.2;
    // world.striking 为出伤帧，或玩家在近距离连续重击命中（测试可直接设 st._testHeavyHit = true）
    if (hitNear && (world.striking || st._testHeavyHit) && playerHeavy) {
      st._testHeavyHit = false;
      heavyLock = 1.5;
      enterStagger(moveSpec.ult ? 5.5 : 4.0);
      pushPulse('ring', st.x, st.z, 5.5, 0.6, '#9ff0ff');
      return;
    }
  }

  // 场地安全限制（Boss 不越界）
  const C = cfg();

  // 破甲虚弱期间 Boss 站桩挨打，不动也不放技能
  if (st.staggerT > 0) {
    st.staggerT = Math.max(0, st.staggerT - step);
    st.animClip = 'Idle';
    st.moving = false;
    st.skillName = '';
    syncTargetAnim();
    if (targetM) targetM.yOffset = -0.45;
    return;
  }
  if (targetM) targetM.yOffset = 0;

  // 预警圈推进与触发伤害（独立于 Boss 动作时间轴，保证吟唱结束后残余法阵也按承诺时间爆出）
  for (const t of telegraphs) {
    if (!t.on) continue;
    if (!t.fired) {
      t.t += step;
      if (t.t >= t.delay) {
        t.fired = true;
        t.fadeLeft = t.fadeDur;
        const groundAoe = t.kind === 'circle' || t.kind === 'ring';
        if (t.dmg > 0 && !(groundAoe && canGroundAoeDodge()) && telegraphHits(t, px, pz)) {
          damagePlayer(t.dmg);
          if (st.stage !== 'fight') return;
        }
        pushPulse('blast', t.x, t.z, t.r || 3, 0.45, t.color, t.yaw);
      }
    } else {
      t.fadeLeft -= step;
      if (t.fadeLeft <= 0) t.on = false;
    }
  }

  // 持续雷池/黑雾领域伤害
  for (const f of fields) {
    if (!f.on) continue;
    f.tLeft -= step;
    f.tickT -= step;
    if (f.tickT <= 0) {
      f.tickT = f.tickEvery;
      if (Math.hypot(px - f.x, pz - f.z) <= f.r && !canGroundAoeDodge()) {
        damagePlayer(f.dmg);
        if (st.stage !== 'fight') return;
      }
    }
    if (f.tLeft <= 0) f.on = false;
  }

  // 所有招式（含普攻 strike 与具名技能/大招）统一推进 moveT 并触发事件
  if (st.moveKey) {
    const m = moves()[st.moveKey];
    st.moveT += step;
    st.skillProgress = Math.min(1, st.moveT / st.moveDur);
    while (st.eventIdx < m.events.length && m.events[st.eventIdx].at <= st.moveT) {
      const ev = m.events[st.eventIdx];
      st.eventIdx += 1;
      if (ev.type === 'followLightning') {
        for (let i = 0; i < ev.count; i++) {
          // 延迟队列：借用 pushTelegraph 的 delay 直接提前撒下「到指定时间点才爆」的雷圈（位置按预测玩家当前位置偏移）
          const pxNow = px, pzNow = pz;
          const ox = ((i % 3) - 1) * 1.3, oz = i < 3 ? 0 : (i === 3 ? 1.5 : -1.5);
          pushTelegraph('circle', pxNow + ox * i * 0.5, pzNow + oz, { r: 2.4, delay: 0.85 + i * ev.every, dmg: ev.dmg, color: '#7a52c8' });
        }
      } else if (ev.type === 'laneVolley') {
        for (let i = 0; i < ev.count; i++) {
          pushTelegraph('lane', st.x, st.z, { len: 18, halfW: 1.15, yaw: st.yaw + (i - 1) * 0.16, delay: 0.65 + i * ev.every, dmg: ev.dmg, color: '#5c4cc8' });
        }
      } else if (ev.type === 'bindLocks') {
        for (let i = 0; i < ev.count; i++) {
          pushTelegraph('circle', px + (i - 1.5) * 1.1, pz + ((i % 2) ? 1.1 : -1.1), { r: 1.8, delay: 0.7 + i * 0.34, dmg: 230, color: '#c8a028' });
        }
      } else {
        fireSkillEvent(ev);
      }
    }
    // 执律雷尊大招安全罩两组交替亮灯（最后 0.8s 定格，保证灯亮处必安全）
    if (m.ult && st.index === 2) {
      const activeGroup = st.moveT < 3.25 ? Math.floor(st.moveT / 1.3) % 2 : Math.floor(3.25 / 1.3) % 2;
      for (const s of safeZones) if (s.on) s.active = s.group === activeGroup;
    }
    st.animClip = m.clip;
    st.moving = false;
    if (st.moveT >= st.moveDur) {
      st.moveKey = '';
      st.skillName = '';
      st.moveLabel = '';
      st.skillProgress = 0;
      st.cool = m.cool * (st.phase === 2 ? 0.82 : 1);
      st.animClip = 'Idle';
    }
    syncTargetAnim();
    return;
  }

  // 普攻/追击阶段（无技能吟唱时，冷却外追击靠近玩家）
  if (!st.moveKey) {
    const dx = px - st.x, dz = pz - st.z;
    const dist = Math.hypot(dx, dz);
    st.yaw = Math.atan2(dx, dz);
    if (dist > 4.6 && dist < 22) {
      // 朝玩家逼近，但限制在场地圈内
      const C2 = cfg();
      const nx = st.x + (dx / dist) * C2.speed * step;
      const nz = st.z + (dz / dist) * C2.speed * step;
      const dArena = Math.hypot(nx - C2.arena.cx, nz - C2.arena.cz);
      if (dArena < C2.arena.r - 1.2) {
        st.x = nx; st.z = nz;
        st.moving = true;
        st.animClip = 'Walk';
      } else st.moving = false;
    } else st.moving = false;
    st.cool -= step;
    if (st.cool <= 0 && dist < 15.5) {
      startMove(chooseNextMove());
    }
  }
  syncTargetAnim();
}

export function readCh9BossPools() {
  return { telegraphs, fields, safeZones, pulses };
}

export function readCh9BossHud() {
  const st = ch9BossState;
  if (st.stage === 'idle' || st.stage === 'done') return null;
  const hp = Math.max(0, Math.round(st.hp));
  const moveSpec = st.moveKey ? moves()[st.moveKey] : null;
  return {
    active: true,
    index: st.index,
    name: st.name,
    subtitle: st.subtitle,
    stage: st.stage,
    phase: st.phase,
    hp,
    maxHp: st.maxHp,
    hpPct: Math.max(0, Math.min(1, hp / st.maxHp)),
    skillName: st.skillName,
    moveLabel: st.moveLabel || '',
    castText: st.castText,
    castProgress: st.skillProgress,
    isUlt: Boolean(moveSpec && moveSpec.ult),
    interruptible: Boolean(moveSpec && moveSpec.interruptible),
    pinShield: st.pinShield,
    pins: st.pins.map((p) => ({ alive: p.alive, hp: Math.round(p.hp), maxHp: p.maxHp })),
    pinsAliveCount: st.pinsAliveCount,
    staggerT: st.staggerT,
    interruptFlashT: st.interruptFlashT,
    freezeT: st.freezeT,
    weakenT: st.weakenT,
    assistBubbles: assistBubbles.slice(-2).map((b) => ({ id: b.id, who: b.who, skill: b.skill, color: b.color, line: b.line })),
    defeatLine: st.defeatLine,
    ultFlashT: st.ultFlashT,
    drill: Boolean(st.drill),
    assistHint: readAssistHint(st),
  };
}

function readAssistHint(st) {
  if (st.stage !== 'fight') return '';
  const pct = Math.round((st.hp / Math.max(1, st.maxHp)) * 100);
  if (st.index === 1) {
    const a1 = Boolean(st.assistMask & 1), a2 = Boolean(st.assistMask & 2);
    if (!a1) return `当前血量 ${pct}% · 轻助战预告：降到 70% 谢孤鸿飞剑削血助战`;
    if (!a2) return `当前血量 ${pct}% · 下一助战：降到 32% 青芜定身 3.5 秒`;
    return '本场轻助战已全部触发（点「再战」可重新触发）';
  }
  const b1 = Boolean(st.assistMask & 4), b2 = Boolean(st.assistMask & 8);
  if (!b1) return `当前血量 ${pct}% · 轻助战预告：降到 62% 谢孤鸿震雷助战`;
  if (!b2) return `当前血量 ${pct}% · 下一助战：降到 28% 青芜定身 4 秒`;
  return '本场轻助战已全部触发（点「再战」可重新触发）';
}
