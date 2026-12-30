import { publicUrl } from '../../../lib/publicUrl';
import { urlParam } from '../../../lib/hooks/useUrlParams';
import {
  combat, fx, gainXp, grantArmor, grantWeapon, liveStats, rollDamage, takeHit, world,
} from '../stores/combatStore';
import { isPlayerInvulnerable } from '../stores/dodgeStore';
import { enterMap, getMapId } from '../maps/registry';
import { LINKS } from '../maps/links';
import { playLines, story } from './storyStore';
import { playStoryFade } from './storyFade';
import { chapter } from './chapter1';
import { yawFacingAway } from '../maps/place';
import {
  BLOODSEA_CONFIG, bloodseaRestraintActive, rite, resetBloodseaRite, setBloodseaPresent, startBloodseaRite, tickBloodsea,
} from './bloodseaRite';
import {
  BLOOD_LORD_CONFIG, BLOOD_LORD_NAME, LORD_MOVES, lord, bloodseaLordFightOn, bloodseaLordSequenceActive,
  getLordTarget, onLordEvent, resetBloodseaLord, setLordTarget, startLordFight, startLordRoar,
  startLordSurgeTease, tickBloodseaLord,
} from './bloodseaBoss';

/**
 * 第八程 · 血海 剧情与状态桥接。
 * - 独立持有 ch8 状态快照（由 chapter1 的 snapshotChapter/applyChapter 调用 snapshotCh8/restoreCh8），
 *   不 import chapter1，避免循环依赖，也不往 2287 行单体里塞第八章分支。
 * - 台词文本取自第八章 V10.0 剧本原句；战斗中用非阻塞字幕（不开对话框打断闪避/收势）。
 * - 不写入任何 CH09_* 或结局 flag；CH08_wanning_memory / CH08_wanning_rescued 恒为 false。
 */

export const CH8_DEFAULTS = {
  CH08_entered_bloodsea: false,
  CH08_wanning_fell: false,
  CH08_qingwu_holds_crack: false,
  CH08_wanning_fight_started: false,
  CH08_wanning_phase: 0, // 0 对峙 / 1 一阶段 / 2 二阶段 / 3 三阶段（对齐附录六.1 E/F/G）
  CH08_pact_hesitated: false,
  CH08_qingwu_extra_confirm: false,
  CH08_wanning_instinct_protect: false,
  CH08_wanning_fight_done: false, // 本能剑非击杀对峙完成（不等于 Boss 已退）
  CH08_bloodsea_boss_started: false, // 血海魔主已被惊动/开打
  CH08_bloodsea_boss_defeated: false, // 血海魔主已被打退回血海深处（正式撤退 C 石门的真正解锁条件）
  CH08_wanning_still_there: false,
  CH08_retreated_to_well: false,
  CH08_end_cliffhanger: false,
  CH08_got_blood_sword: false,
  CH08_got_blood_vest: false,
  CH08_optional_explore_done: false,
  CH08_wanning_memory: false,
  CH08_wanning_rescued: false,
  // 内部进度辅助字段
  introSeen: false,
  observeSeen: false,
  observeSaid: false,
  xpGranted: false,
  seenTakeSwordAgain: false,
  seenTakeVestAgain: false,
};

/** 纯函数规范化：旧档缺字段补 false/0；entered 但未 fell 自动补 fell=true 防卡门；非分支常量锁死。 */
export function normalizeCh8(raw) {
  // 先补全所有默认字段，同时保留本局扩展进度键（如 observeSaid），再做硬规则规范化
  const out = { ...CH8_DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) };
  if (out.CH08_entered_bloodsea && !out.CH08_wanning_fell) out.CH08_wanning_fell = true;
  if (out.CH08_wanning_fight_done) {
    out.CH08_wanning_phase = 3;
    out.CH08_wanning_fight_started = true;
  }
  out.CH08_wanning_memory = false;
  out.CH08_wanning_rescued = false;
  return out;
}

let state = defaultCh8();
function defaultCh8() {
  return { ...CH8_DEFAULTS };
}

const listeners = new Set();
function emit() {
  for (const fn of listeners) fn();
}

export function subscribeCh8(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getCh8() {
  return state;
}

/** 供首屏 BloodseaHud 经桥读取的纯数据快照（不暴露模块引用，避免首屏静态依赖本模块）。 */
function confirmHintText() {
  if (!rite.on || rite.finished || lord.stage !== 'idle') return '';
  if (rite.failTimer > 0) return '红潮回卷中，稍候回到本阶段起点……';
  if (rite.phase === 2 && rite.qing && rite.qing.active && !rite.qing.done) {
    return '青芜：往后退半步，收剑站着别动，让她看清你！';
  }
  if (rite.phase === 3 && !rite.protectDone) return '潮头涌上来了！护住自己，看她替你斩这一剑';
  if (rite.clock - rite.lastAttackAttemptAt < (BLOODSEA_CONFIG.attackQuietSeconds || 1.8)) {
    return '收住剑、别再攻击——停手之后回返确认值才会涨';
  }
  if (Math.hypot(world.x - rite.x, world.z - rite.z) < (BLOODSEA_CONFIG.minApproachDist || 1.65)) {
    return '别离她太近！往后退开一步，回返确认值才会继续涨';
  }
  if (rite.phase === 3) return '剑锋慢下来了，保持两步左右距离收势，陪她走完最后这段';
  return '闪开剑锋、不逼近不还手，回返确认正在快速上涨';
}

function lordHudView() {
  if (lord.stage === 'idle' || lord.stage === 'done') return null;
  const m = getLordTarget();
  const total = BLOOD_LORD_CONFIG.maxHp;
  const hp = m && m.spawned ? Math.max(0, m.hp) : total;
  const spec = lord.moveKey ? LORD_MOVES[lord.moveKey] : null;
  const inWindup = Boolean(spec && lord.moveT <= spec.hits[0] / (lord.animSpeed || 1));
  return {
    barOn: Boolean(m && m.spawned && !m.dead && !m.dissolved && (lord.stage === 'fight' || lord.stage === 'wipe')),
    name: BLOOD_LORD_NAME,
    hpPct: Math.max(0, Math.min(1, hp / total)),
    hp,
    maxHp: total,
    phase: lord.phase,
    stage: lord.stage,
    moveWarn: lord.stage === 'fight' && inWindup ? spec.warn : '',
  };
}

export function readCh8HudView() {
  return {
    on: (rite.on || ch8Hud.showBar) && lord.stage === 'idle',
    confirm: Math.floor(rite.confirm),
    phase: rite.phase,
    pact: rite.pact,
    phaseLabel: ch8Hud.banner,
    hint: confirmHintText(),
    sub: ch8Hud.subtitle,
    speaker: ch8Hud.speaker,
    cover: ch8Hud.failCover,
    escape: escapeHudProvider ? escapeHudProvider() : null,
    boss: lordHudView(),
  };
}

export function patchCh8(patch) {
  const next = normalizeCh8({ ...state, ...patch });
  next.CH08_optional_explore_done = Boolean(
    (next.CH08_got_blood_sword || next.seenTakeSwordAgain) && (next.CH08_got_blood_vest || next.seenTakeVestAgain),
  );
  state = next;
  emit();
}

export function snapshotCh8() {
  return { ...state };
}

export function restoreCh8(raw) {
  state = normalizeCh8(raw);
  resetBloodseaRite();
  ch8Hud.failCover = 0;
  ch8Hud.subtitle = '';
  ch8Hud.speaker = '';
  ch8Hud.phaseLabel = '';
  ch8Hud.showBar = false;
  retreated = false;
  pendingRetreat = false;
  drillMode = false;
  introPlayed = false;
  emit();
}

export function resetCh8() {
  restoreCh8(null);
}

export function ch8View() {
  const st = state;
  const swordTaken = Boolean(combat.owned?.blood || st.CH08_got_blood_sword || st.seenTakeSwordAgain);
  const vestTaken = Boolean(combat.ownedArmor?.bloodVest || st.CH08_got_blood_vest || st.seenTakeVestAgain);
  return { ...st, swordTaken, vestTaken };
}

/** HUD 非阻塞显示状态（字幕 / 目标提示 / 红潮失败盖屏 0..1）。 */
export const ch8Hud = {
  speaker: '',
  subtitle: '',
  subtitleTimer: 0,
  banner: '',
  bannerTimer: 0,
  showBar: false,
  failCover: 0,
};

function showSubtitle(speaker, text, seconds = 4.4) {
  ch8Hud.speaker = speaker || '';
  ch8Hud.subtitle = text;
  ch8Hud.subtitleTimer = seconds;
}

function showBanner(text, seconds = 3.4) {
  ch8Hud.banner = text;
  ch8Hud.bannerTimer = seconds;
}

function setToast(text, seconds = 3.2) {
  combat.toast = text;
  combat.toastAge = seconds;
}

// ---- 外部依赖注入（零循环依赖：不静态 import gameSession / chapter1）----
let pactReader = null;
let playerStateGetter = null;
export function setCh8PactReader(fn) {
  pactReader = typeof fn === 'function' ? fn : null;
}
export function bindCh8Providers({ peekPlayer, readPact } = {}) {
  if (typeof peekPlayer === 'function') playerStateGetter = peekPlayer;
  if (typeof readPact === 'function') pactReader = readPact;
}
export function readCh8Pact() {
  if (pactReader) return Boolean(pactReader());
  return Boolean(urlParam.bool('pact'));
}

let runtime = null;
export function registerCh8Runtime(rt) {
  runtime = rt || null;
}

export function clearCh8Runtime() {
  runtime = null;
  drillMode = false;
  resetBloodseaLord();
  setLordTarget(null);
  resetBloodseaRite();
  ch8Hud.failCover = 0;
  ch8Hud.showBar = false;
  ch8Hud.subtitleTimer = 0;
  ch8Hud.bannerTimer = 0;
}

// ---- 台词构造与播放（走现有 storyStore.playLines，不经 script.js 的 FLAG_KEYS）----
const FACES = {
  narr: { id: 'narr', name: '', portrait: '' },
  xiaowu: { id: 'xiaowu', name: '小武', portrait: '' },
  wanning: { id: 'wanning', name: '晚宁', portrait: publicUrl('/portraits/wanning/wanning.jpg') },
  qingwu: { id: 'qingwu', name: '青芜', portrait: publicUrl('/portraits/qingwu/qingwu.jpg') },
  wanshu: { id: 'wanshu', name: '晚姝', portrait: publicUrl('/portraits/wanshu/wanshu.jpg') },
  bloodLord: { id: 'bloodLord', name: BLOOD_LORD_NAME, portrait: '' },
};

function line(who, text, marks = null, aside = '') {
  const s = FACES[who] || FACES.narr;
  return { id: s.id, name: s.name, portrait: s.portrait, text, marks, aside };
}

function say(lines, after) {
  playLines(lines, after);
}

export function ch8Line(who, text, marks = null, aside = '') {
  return line(who, text, marks, aside);
}
export function playCh8Dialog(lines, after) {
  say(lines, after);
}
export function ch8Subtitle(speaker, text, seconds = 4.4) {
  showSubtitle(speaker, text, seconds);
}
export function ch8Banner(text, seconds = 3.4) {
  showBanner(text, seconds);
}
export function ch8Toast(text, seconds = 3.2) {
  setToast(text, seconds);
}
export function moveCh8Player(x, z, faceYaw = 0, snapCam = false) {
  placePlayerAt(x, z, faceYaw, snapCam);
}

// ---- 点位（由地图 runtime 注入 layout 数据；未注册时用同值兜底纯数据方便直接单测）----
const FALLBACK_POINTS = {
  rift: { x: 0, z: 32.6 },
  qingwu: { x: -4.35, z: 11.55 },
  sword: { x: 11.1, z: -2.3 },
  vest: { x: -11.1, z: -1.3 },
  retreat: { x: 5.1, z: 14.4 },
};

function pts() {
  return runtime?.points || FALLBACK_POINTS;
}

/** 热点列表：战斗中只保留必要信息不弹交互提示；拾取点 priority=1 优先。 */
export function ch8Spots() {
  const cid = activeCh8MapId();
  if (mapHandlers[cid] && cid !== 'ch8-bloodsea') return mapHandlers[cid].spots ? mapHandlers[cid].spots() : [];
  if (story.talkId) return [];
  if (bloodseaRestraintActive() || bloodseaLordSequenceActive()) return []; // 机制战/Boss 战中不弹交互按钮，专注避让与战斗
  const p = pts();
  const v = ch8View();
  const list = [];
  if (!state.CH08_wanning_fight_done) {
    list.push({
      id: 'ch8Wanning',
      label: state.CH08_wanning_fight_started ? '晚宁' : '晚宁（叫她）',
      x: rite.x,
      z: rite.z,
      reach: 6.2,
    });
  } else {
    list.push({ id: 'ch8Wanning', label: '晚宁', x: rite.x, z: rite.z, reach: 5.5 });
  }
  list.push({ id: 'ch8Qingwu', label: '青芜', x: p.qingwu.x, z: p.qingwu.z, reach: 3.2 });
  list.push({
    id: 'ch8TakeSword',
    label: v.swordTaken ? '石缝（旧剑已不在）' : '拔起暗红旧剑',
    x: p.sword.x,
    z: p.sword.z,
    reach: 2.4,
    priority: 1,
  });
  list.push({
    id: 'ch8TakeVest',
    label: v.vestTaken ? '湿石下的空印' : '翻开湿石下的旧护心',
    x: p.vest.x,
    z: p.vest.z,
    reach: 2.4,
    priority: 1,
  });
  list.push({ id: 'ch8Rift', label: '门隙裂口', x: p.rift.x, z: p.rift.z, reach: 2.6 });
  list.push({
    id: 'ch8Retreat',
    label: state.CH08_wanning_fight_done ? '沿东北旧石阶退回古井' : (drillMode ? '旧门阶退路（试玩可直通）' : '旧门阶退路（潮封未开，先找晚宁）'),
    x: p.retreat.x,
    z: p.retreat.z,
    reach: 3.0,
  });
  // 迷宫彩蛋隐秘入口（原石门已撤，改为手动交互热点；与 Boss 战克制同一套顶部 return 守卫）
  const mazeLink = (LINKS['ch8-bloodsea']?.leave || []).find((g) => g.to === 'ch8-stele-maze');
  if (mazeLink) {
    list.push({
      id: mazeLink.hotspot.id,
      label: mazeLink.hotspot.label || '残石堆里一道窄石缝',
      x: mazeLink.x,
      z: mazeLink.z,
      reach: 3.2,
      priority: 1,
    });
  }
  return list;
}

function placePlayerAt(x, z, faceYaw = Math.PI, snapCam = false) {
  const s = playerStateGetter ? playerStateGetter() : null;
  if (!s?.pos) {
    world.x = x;
    world.z = z;
    return;
  }
  s.pos.set(x, runtime?.terrainHeight ? runtime.terrainHeight(x, z) : s.pos.y, z);
  s.vel?.set(0, 0, 0);
  s.knock?.set(0, 0, 0);
  s.vy = 0;
  s.air = false;
  if (snapCam) {
    s.camYaw = faceYaw;
    s.yaw = yawFacingAway(faceYaw);
    s.camSnap = true;
  }
}

/** 伤害结算：按项目 rollDamage(atk, def) 公式；HP 归零不触发全局死亡，回报 lethal 由 rite 走红潮回检查点。 */
function applyInstinctDamage(rawDmg, fromPos) {
  if (isPlayerInvulnerable()) return { dealt: 0, lethal: false };
  const def = liveStats().def || 0;
  const rolled = Math.max(1, Math.round(rollDamage(rawDmg, def)));
  // 预演格挡减伤（takeHit 内部对 world.lock 减半）判断是否会归零
  const guarded = Boolean(world.lock || world.move === 'wulai');
  const expected = guarded ? Math.max(1, Math.round(rolled * 0.5)) : rolled;
  if (combat.hp - expected <= 0) {
    // 不调用会置 combat.dead 的路径，留下 1 血并交给红潮检查点恢复
    takeHit(Math.max(0, combat.hp - 1), fromPos);
    if (combat.hp < 1) combat.hp = 1;
    return { dealt: expected, lethal: true };
  }
  const before = combat.hp;
  takeHit(rolled, fromPos);
  return { dealt: before - combat.hp, lethal: false };
}

// ---- 开战 / 阶段回调 / 完成与撤退 ----
let introPlayed = false;
let retreated = false;
let pendingRetreat = false;
let drillMode = false;

export function startCh8Fight() {
  if (state.CH08_wanning_fight_done || bloodseaRestraintActive() || retreated) return false;
  if (story.talkId) return false;
  // 先记下进入前的阶段进度，再 patch（避免把刚写的 1 当旧进度读回来）
  const resumePhase = Number(state.CH08_wanning_phase) || 1;
  const pact = readCh8Pact();
  patchCh8({ CH08_wanning_fight_started: true, CH08_wanning_phase: 1, CH08_entered_bloodsea: true, CH08_wanning_fell: true });
  ch8Hud.showBar = true;
  setToast('【不要伤害晚宁。让她自己停手。】', 4.0);
  startBloodseaRite({
    pact,
    onPhase: (phase) => {
      patchCh8({ CH08_wanning_phase: phase });
      if (phase === 1) showBanner('第一阶段 · 别还手', 3.6);
      else if (phase === 2) showBanner(pact ? '第二阶段 · 剑锋迟疑' : '第二阶段 · 多看一步', 3.8);
      else if (phase === 3) showBanner('第三阶段 · 她还会护人', 3.8);
    },
    onEvent: (ev, data) => {
      if (ev === 'restrained') {
        setToast('我不能砍她。', 1.8);
      } else if (ev === 'telegraph' && rite.phase === 1 && rite.comboCount === 1) {
        showSubtitle('青芜', '别抬刀！你一抬，她就更怕！', 3.2);
      } else if (ev === 'pactHesitate') {
        patchCh8({ CH08_pact_hesitated: true });
        showSubtitle('青芜', '别过去！那不是她认得你。她只是……身体记得一点暖。就一下。', 4.8);
      } else if (ev === 'qingwuConfirmStart') {
        patchCh8({ CH08_qingwu_extra_confirm: true });
        showBanner('青芜：退半步，把手放低（不要出刀）', 5.2);
        showSubtitle('青芜', '她每次抬剑前，左脚先往后撤半步——她在挡你，不是在追你！退半步，把手放低！', 6.2);
      } else if (ev === 'qingwuConfirmed') {
        showSubtitle('青芜', '我看不出来她记不记得。我只能看见她还想护人。你别问我她还在不在。', 5.2);
      } else if (ev === 'protectSlash') {
        patchCh8({ CH08_wanning_instinct_protect: true });
        showSubtitle('晚宁', '……别过来。', 3.2);
      } else if (ev === 'protectDone') {
        showSubtitle('小武', '晚宁……我不打你。', 3.8);
      } else if (ev === 'yield') {
        setToast('她停手了。', 3.2);
      } else if (ev === 'fail') {
        showBanner('红潮漫上来——稳住，回到刚才那口气', 2.4);
      }
      void data;
    },
    onFinish: () => handleFightFinish(),
  });
  // 若本局已推进到阶段二/三后中途读档续打：从已达阶段检查点继续（保留阈值，不重打前面的阶段）
  if (resumePhase > 1) {
    const th = BLOODSEA_CONFIG_THRESHOLD();
    rite.phase = Math.min(3, resumePhase);
    rite.checkpointPhase = rite.phase;
    rite.confirm = rite.phase === 2 ? th.p1 : th.p3;
    rite.p2EventDone = Boolean(state.CH08_pact_hesitated || state.CH08_qingwu_extra_confirm);
    rite.moveState = 'idle';
    rite.moveKind = null;
    rite.attackCooldown = 2.2;
    patchCh8({ CH08_wanning_phase: rite.phase });
    showBanner(rite.phase === 2 ? (pact ? '第二阶段 · 剑锋迟疑' : '第二阶段 · 多看一步') : '第三阶段 · 她还会护人', 3.4);
  } else {
    showBanner('第一阶段 · 别还手', 3.6);
  }
  return true;
}

function BLOODSEA_CONFIG_THRESHOLD() {
  return { p1: 1452, mid: 2200, p3: 2904 };
}

function bloodseaCanEscapeMain() {
  return Boolean(state.CH08_wanning_fight_done && state.CH08_bloodsea_boss_defeated);
}
export { bloodseaCanEscapeMain };

function handleFightFinish() {
  patchCh8({
    CH08_wanning_fight_done: true,
    CH08_wanning_phase: 3,
    CH08_wanning_instinct_protect: true,
    CH08_wanning_still_there: true,
    CH08_wanning_memory: false,
    CH08_wanning_rescued: false,
  });
  ch8Hud.showBar = false;
  ch8Hud.speaker = '';
  ch8Hud.subtitle = '【她停手了。】';
  ch8Hud.subtitleTimer = 3.2;
  if (!state.xpGranted) {
    gainXp(4400);
    patchCh8({ xpGranted: true });
  }
  setToast('她停手了。', 3.2);

  // 短对望后小武想带她走 → 触发血海潮浪偷袭与晚宁护人挡潮（接 Boss 战）
  say([
    line('narr', '潮水退回石边。她站在浅水处，剑尖慢慢垂下去，点了一下水面。'),
    line('wanning', '你叫我？'),
    line('xiaowu', '晚宁。'),
    line('wanning', '我不认得你。', [{ type: 'key', text: '不认得' }]),
    line('narr', '你没停下，朝她伸出手，想把她带离这片暗红的水。就在指尖快要碰到她袖口的那一刻——'),
  ], () => {
    startLordSurgeTease(world.x, world.z);
  });
}

function applyBossDamage(rawDmg, fromPos) {
  if (isPlayerInvulnerable()) return { dealt: 0, lethal: false };
  const def = liveStats().def || 0;
  const rolled = Math.max(1, Math.round(rollDamage(rawDmg, def)));
  const guarded = Boolean(world.lock || world.move === 'wulai');
  const expected = guarded ? Math.max(1, Math.round(rolled * 0.5)) : rolled;
  if (combat.hp - expected <= 0) {
    takeHit(Math.max(0, combat.hp - 1), fromPos);
    if (combat.hp < 1) combat.hp = 1;
    return { dealt: expected, lethal: true };
  }
  const before = combat.hp;
  takeHit(rolled, fromPos);
  return { dealt: before - combat.hp, lethal: false };
}

function pullPlayerTowardBoss(pullMeters, fromPos) {
  const dx = fromPos.x - world.x;
  const dz = fromPos.z - world.z;
  const d = Math.hypot(dx, dz) || 1;
  const nx = world.x + (dx / d) * pullMeters;
  const nz = world.z + (dz / d) * pullMeters;
  if (!runtime || runtime.walkSdf(nx, nz) < -0.4) {
    placePlayerAt(nx, nz, undefined, false);
  }
}

function bossIsWalkable(x, z) {
  if (!runtime) return true;
  return runtime.walkSdf(x, z) < -1.05;
}

function leaveBloodseaToEscapeSteps() {
  retreated = true;
  enterMap('ch8-steps', { place: 'fromBloodsea' }).then(() => {
    retreated = false;
    lord.sequenceActive = false;
  }).catch((err) => {
    console.error('[ch8] 撤退切往 ch8-steps 失败', err);
    retreated = false;
  });
}

// Boss 序列各阶段事件 → 串起原剧本护人对白、魔主出场对白、击败后石台崩裂与血潮大逃亡
function handleLordSequenceEvent(ev, data) {
  if (ev === 'teaseSlash') {
    fx.shake = Math.max(fx.shake, 0.36);
    return;
  }
  if (ev === 'teaseDone') {
    // 原作 P3「护人」正段：护的是小武本人——她的身体记得替他挡，脑子却不认得他
    say([
      line('narr', '暗红潮头散在湿石上，溅成一片水雾。她横着剑站在你前面，背对着你，握剑的手在抖。'),
      line('xiaowu', '……晚宁。'),
      line('wanning', '别过来。'),
      line('wanning', '……你，别过来。'),
      line('xiaowu', '我不打你。'),
      line('wanning', '你为什么不走。'),
      line('xiaowu', '我不能走。'),
      line('wanning', '……为什么。'),
      line('xiaowu', '因为你在下面。', [{ type: 'key', text: '你在下面' }]),
      line('narr', '她听不懂。剑尖往前送了半寸，停住。就在这时，整片血海忽然往下一沉。'),
    ], () => {
      startLordRoar();
    });
    return;
  }
  if (ev === 'roarDone') {
    patchCh8({ CH08_bloodsea_boss_started: true });
    say([
      line('narr', '暗红潮光从石缝里喷起来。一团比门楼石柱还要高大的魔躯从浅海深处升起，角冠挑着冷光，手里拖着一柄黑铁暗红巨刃。'),
      line('bloodLord', '闯进本座的血海，伤本座的潮——还想把人带走？'),
      line('bloodLord', '人，你带不走。命，也留下吧。'),
      line('qingwu', '它是门隙底下积了五十年的阴潮自己养出来的凶物——潮底沉着的碎名字和怨念全喂给它当养料，才凝成这副魔躯！它守着这片血海潮心，谁把人往外带，它就跟谁拼命。'),
      line('xiaowu', '是黄泉门底下养出来的魔头？'),
      line('qingwu', '它比来城这扇门的年头还老，只听潮不听人令，是这片门底血海的镇守魔主！晚宁是活人，落在潮心魂魄被泡得发空，正合了它护潮的本能——它把她当成潮心的所有物，死也不肯放！小武，这一场不用收剑，把它打退回血海深处！'),
      line('bloodLord', '她是潮里捞出来的。她的名，她的命，都归这片血海——谁也拿不走。'),
      line('xiaowu', '……好。这次，谁也别想拦我。'),
    ], () => {
      ch8Hud.showBar = false;
      showBanner('血海魔主 · 拔刀！', 3.4);
      setToast('红圈/红扇/红线亮满前躲开；把它血打空！', 4.5);
      startLordFight();
    });
    return;
  }
  if (ev === 'phase') {
    showBanner(data?.phase === 2 ? '血海魔主 · 潮势更急' : '血海魔主 · 狂潮', 2.6);
    return;
  }
  if (ev === 'strike') {
    const k = data?.key;
    fx.shake = Math.max(fx.shake, k === 'slam' ? 0.42 : k === 'charge' ? 0.3 : 0.18);
    return;
  }
  if (ev === 'wipe') {
    ch8Hud.failCover = 0.85;
    // 把玩家拉回南侧观察台安全位并回满状态，不掉装备不掉经验（不触发全局 Game Over）
    placePlayerAt(0, 14.5, 0, true);
    combat.hp = liveStats().maxHp;
    combat.mp = liveStats().maxMp;
    combat.dead = false;
    combat.deathAge = 0;
    showBanner('被血潮卷回石阶——重整旗鼓再战', 3.2);
    return;
  }
  if (ev === 'wipeEnd') {
    showBanner('魔主重回石脊——看清红区再出刀', 2.4);
    return;
  }
  if (ev === 'bossDefeated') {
    patchCh8({ CH08_bloodsea_boss_defeated: true });
    ch8Hud.showBar = false;
    setToast('魔主的魔躯开始崩散了——', 3.0);
    return;
  }
  if (ev === 'defeatDone') {
    // 用户拍板：打赢 Boss 却带不走晚宁 → 石台撑不住 + 血潮奔涌 → 她是活人真身在潮里不会有事、
    // 小武等人肉身会被泡掉记忆 → 小武不舍，青芜劝并拉着走 → 自动进 ch8-steps 血潮逃亡。
    showBanner('石台撑不住了——血潮倒灌！', 4.2);
    fx.shake = Math.max(fx.shake, 0.5);
    ch8Hud.failCover = 0.35;
    say([
      line('narr', '魔主的魔躯在暗红潮光里寸寸崩散，沉回血海深处。可下一瞬，整片血海像被捅穿的锅底，暗红潮从四面八方往石脊上猛灌！'),
      line('qingwu', '不好！他散了潮身，掀起倒灌潮了——石台要塌了，我快按不住了！', null, '双手死死按在石脊上，指节发抖'),
      line('xiaowu', '晚宁——！跟我走！'),
      line('narr', '你抬脚要往浅水里冲。她看着你，往后退了半步，横在胸前的剑没有放下。'),
      line('wanning', '……别过来。'),
      line('qingwu', '小武，你清醒点！她是活人，在这血海里泡的是记性、不是命，人不会有事！可你是肉身，再这么耗下去你先没命！'),
      line('qingwu', '你被卷下去，连她的名字都会忘掉！石台我按不住了，先跟我回古井找陆沉！'),
      line('wanshu', '先上来！石台要塌了！先保住命，再去问陆沉——！', null, '门楼上方，她的声音几乎被潮声吞没'),
      line('narr', '青芜一把扣住你的手腕，抓得死紧，拽着你往东北角旧门阶退。'),
      line('xiaowu', '晚宁！你等我——我一定会回来！'),
      line('narr', '青芜硬拉着你走。你回过头——她还站在那片暗红的水里，小小的一道白影，潮浪扑到她脚边就散开，没有跟上来。'),
    ], () => {
      leaveBloodseaToEscapeSteps();
    });
  }
}
onLordEvent(handleLordSequenceEvent);

function tryRetreat() {
  if (story.talkId) return false;
  if (bloodseaRestraintActive() || bloodseaLordSequenceActive()) {
    setToast(bloodseaLordFightOn() ? '先把血海魔主打退，别转身背对魔头。' : '先把眼前这场事扛过去，现在走不了。', 2.8);
    return false;
  }
  if (state.CH08_wanning_fight_done && !state.CH08_bloodsea_boss_defeated && !drillMode) {
    setToast('血海魔主还挡在前面——先打退它才能退！', 3.2);
    showSubtitle('青芜', '魔主不放人，你现在退它一样把你卷回来！先拔刀打回去！', 4.2);
    return false;
  }
  if (!state.CH08_wanning_fight_done) {
    // 试玩模式（?drill=1）允许未打晚宁先直通体验退路图；正式剧情必须先守到晚宁停手
    if (drillMode) {
      if (retreated || pendingRetreat) return false;
      setToast('试玩直通退路逃亡（正式剧情需先守到晚宁停手）', 3.4);
      enterMap('ch8-steps', { place: 'fromBloodsea' }).catch(() => {});
      return true;
    }
    if (state.CH08_wanning_fight_started) {
      setToast('她剑还没垂下来，现在退就是送死——先把这场对峙守完。', 3.2);
      showSubtitle('青芜', '别往退路跑！她还没停手，先撑住！', 4.2);
    } else {
      setToast('现在还不能走。她还站在主石脊前的浅滩里——先下去面对她。', 3.2);
      showSubtitle('青芜', '小武，别往东北退路跑！你还没见她一面，现在退了我们再也找不到她了。', 4.6);
    }
    return false;
  }
  if (retreated || pendingRetreat) return false;
  pendingRetreat = true;
  say([
    line('qingwu', '小武，手给我。门隙在往下塌——得沿旧门阶往古井跑！'),
    line('xiaowu', '晚宁……等我。', [{ type: 'name', text: '晚宁' }]),
    line('narr', '她没有回答。暗红的水漫过她的鞋尖，影子在水面上被拉得很长。'),
    line('wanshu', '先活着上来！', null, '门楼上方，她的声音被石壁压得很薄'),
  ], () => {
    pendingRetreat = false;
    retreated = true;
    enterMap('ch8-steps', { place: 'fromBloodsea' }).then(() => {
      retreated = false;
    }).catch(() => {
      retreated = false;
    });
  });
  return true;
}


/** 在 ch8-steps 山顶古井石门完成撤退：写旗标与一次性经验奖励，黑屏切第九章 ch9-well（place: 'fromWell'，祖井栏边），返回切图 Promise。 */
export function completeCh8RetreatToWell({ timeLeft = 0, bonusXp = 0, allowUnfinished = false } = {}) {
  if (!(state.CH08_wanning_fight_done && state.CH08_bloodsea_boss_defeated) && !allowUnfinished) {
    setToast('还不能丢下晚宁自己走——先完成对峙并打退血海魔主。', 3.0);
    return Promise.resolve(false);
  }
  const first = !state.CH08_escape_reward_given;
  if (first) {
    gainXp(2600 + bonusXp);
  }
  patchCh8({
    CH08_escape_reward_given: true,
    CH08_retreated_to_well: true,
    CH08_end_cliffhanger: true,
    CH08_wanning_fight_done: true,
    CH08_wanning_still_there: true,
    CH08_escape_completed: true,
    CH08_wanning_memory: false,
    CH08_wanning_rescued: false,
  });
  ch8Hud.showBar = false;
  resetBloodseaRite();
  playStoryFade('bloodsea', '天还没亮', 2.5);
  // 第九程《抉择》紧接古井上来：黑屏后落到第九程古井夜台 ch9-well 的祖井栏边（第九程内部闭环，不互通回第六章地图）
  return enterMap('ch9-well', { place: 'fromWell' });
}

// ---- 多图剧情 handler 路由（各新图懒加载 handler 挂载时注册，卸载注销；主图仍用内置逻辑保持测试兼容）----
const mapHandlers = {};
let escapeHudProvider = null;

export function registerCh8MapHandler(mapId, handler) {
  mapHandlers[mapId] = handler;
}

export function unregisterCh8MapHandler(mapId) {
  if (mapHandlers[mapId]) delete mapHandlers[mapId];
}

export function setEscapeHudProvider(fn) {
  escapeHudProvider = typeof fn === 'function' ? fn : null;
}

const CH8_LINK_ROUTES = {
  toBloodsea: { to: 'ch8-bloodsea', place: 'fromFall' },
  backFall: { to: 'ch8-fall', place: 'backFromBloodsea' },
  toSteleMaze: { to: 'ch8-stele-maze', place: 'fromBloodsea' },
  backBloodseaFromMaze: { to: 'ch8-bloodsea', place: 'fromMaze' },
  toEscapeSteps: { to: 'ch8-steps', place: 'fromBloodsea' },
  backBloodseaFromSteps: { to: 'ch8-bloodsea', place: 'fromSteps' },
};

export const CH8_LINK_HOTSPOT_IDS = Object.keys(CH8_LINK_ROUTES);

function goCh8Link(id) {
  const r = CH8_LINK_ROUTES[id];
  if (!r) return false;
  if (story.talkId) return false;
  // 机制战 / Boss 序列进行中不允许跳图离开
  if (bloodseaRestraintActive()) {
    setToast('先把这场对峙守完，别转身背对她。', 2.6);
    return true;
  }
  if (bloodseaLordSequenceActive()) {
    setToast(bloodseaLordFightOn() ? '血海魔主当前，先打退它再谈离开！' : '血海异变当前，现在走不了！', 2.8);
    return true;
  }
  // 退路石门（C）与退路热点统一走 tryRetreat：正式剧情战后解锁（播告别对白），drill 未战后也可直通体验
  if (id === 'toEscapeSteps') {
    tryRetreat();
    return true;
  }
  enterMap(r.to, { place: r.place });
  return true;
}

function activeCh8MapId() {
  try {
    const maps = Object.keys(mapHandlers);
    void maps;
  } catch (e) { void e; }
  return currentMapIdGetter ? currentMapIdGetter() : 'ch8-bloodsea';
}
let currentMapIdGetter = () => getMapId();
export function setCh8MapIdGetter(fn) { currentMapIdGetter = typeof fn === 'function' ? fn : () => getMapId(); }

// ---- 可选旧物与热点交互 ----
function pickSword() {
  const v = ch8View();
  const inFight = bloodseaRestraintActive();
  if (!v.swordTaken) {
    grantWeapon('blood');
    patchCh8({ CH08_got_blood_sword: true });
    setToast('【获得：血棘魔剑】', 3.4); // 覆盖 grantWeapon 默认提示，按剧本无金色长弹窗
    const txt = '石缝里插着一柄旧剑。剑身暗红，像被潮水泡过很多年；剑柄缠布早烂了，刃上却没有缺。';
    if (inFight) {
      showSubtitle('', txt, 5.0);
    } else {
      say([line('narr', txt), line('narr', '不是神兵。像曾有人走到这里，把它留下，再没能回来拿。')]);
    }
    return true;
  }
  patchCh8({ seenTakeSwordAgain: true });
  const txt = '它比你手里那把更旧，也更沉。石缝里只剩一道空印。';
  if (inFight) showSubtitle('', txt, 3.6);
  else say([line('narr', txt)]);
  return true;
}

function pickVest() {
  const v = ch8View();
  const inFight = bloodseaRestraintActive();
  if (!v.vestTaken) {
    grantArmor('bloodVest');
    patchCh8({ CH08_got_blood_vest: true });
    setToast('【获得：血海玄纹护心】', 3.4);
    const txt = '石台下压着一片旧护心。暗红的纹路沿着甲面走，像石缝里没流干的水脉。';
    if (inFight) showSubtitle('', txt, 5.0);
    else say([line('narr', txt), line('narr', '它没有名字，也没有字。只是还结实。')]);
    return true;
  }
  patchCh8({ seenTakeVestAgain: true });
  const txt = '旧甲上的纹路已经认不出主人了。';
  if (inFight) showSubtitle('', txt, 3.6);
  else say([line('narr', txt)]);
  return true;
}

export function interactCh8(id) {
  if (CH8_LINK_ROUTES[id]) return goCh8Link(id);
  const cid = activeCh8MapId();
  if (mapHandlers[cid] && cid !== 'ch8-bloodsea') return mapHandlers[cid].interact ? mapHandlers[cid].interact(id) : false;
  if (story.talkId) return false;
  if (id === 'ch8TakeSword') return pickSword();
  if (id === 'ch8TakeVest') return pickVest();

  // 战斗中只放行拾取，其余热点不触发剧情打断操作
  if (bloodseaRestraintActive() || bloodseaLordSequenceActive()) return false;

  if (id === 'ch8Wanning') {
    if (state.CH08_wanning_fight_done) {
      say([
        line('narr', '她站在不远处的水边，剑垂着。你走近时，她的手指又收紧了一点。'),
        line('wanning', '别过来。'),
        line('narr', '你停住脚，没有再往前。'),
      ]);
      return true;
    }
    // 已开始过战斗但未打完（如读档回战斗前/阶段检查点）：直接按已达阶段检查点续打，不重播战前长对白
    if (state.CH08_wanning_fight_started) {
      return startCh8Fight();
    }
    // 点她叫名字 → 观察短对白后举剑开打
    say([
      line('xiaowu', '晚宁。'),
      line('narr', '她转过头看你。那双眼睛是空的，像井里没照见天的水。'),
      line('wanning', '……别过来。', [{ type: 'key', text: '别过来' }]),
      line('xiaowu', '我不打你。'),
      line('qingwu', '小武，别抬刀。她不是要杀你。她只是怕。'),
    ], () => {
      startCh8Fight();
    });
    return true;
  }

  if (id === 'ch8Qingwu') {
    if (state.CH08_bloodsea_boss_defeated) {
      say([
        line('qingwu', '魔主退了，可石台也撑不了多久了……潮已经开始往上涨。'),
        line('qingwu', '东北角旧门阶还能走。先跟我退回古井，去找陆沉——得找一条让她自己回来的路。'),
      ]);
      return true;
    }
    if (state.CH08_wanning_fight_done) {
      say([
        line('qingwu', '她只是不砍你了……可她眼里还是空的，你硬拉她，她还会拿剑挡。'),
        line('qingwu', '先别往边上跑，这血海底下还有东西——它不会让咱们就这么把人带走。'),
      ]);
      return true;
    }
    say([
      line('qingwu', '我只能按住这些石头，让它们别继续碎。'),
      line('qingwu', '她的魂……我看不见，也捞不上来。里面泡走的是记性，不是我能伸手拽回来的东西。别下去，你下去也会被泡掉记性的！'),
      line('wanshu', '先忘名字，再忘脸……再忘回家的路。', null, '门隙上方，晚姝的声音断断续续'),
      line('qingwu', '离她远一点，看她抬剑。别让她把你逼到水边。'),
    ]);
    return true;
  }

  if (id === 'ch8Rift') {
    say([
      line('narr', '裂口底下翻着暗红色的潮光，冷灰的雾从上面压下来。你扑空时抓断的那截湿布，早已不在石头上了。'),
      line('wanshu', '它不立刻杀人。它吃记性。', null, '头顶门楼方向，晚姝被金色锚链锁在石栏旁，声音隔着石壁传下来'),
    ]);
    return true;
  }

  if (id === 'ch8Retreat') return tryRetreat();
  return false;
}

// ---- 进图生命周期与每帧导演推进 ----
let pendingLordAutoStart = 0;

export function enterCh8Scene({ drill = false, mapId = 'ch8-bloodsea' } = {}) {
  drillMode = Boolean(drill);
  if (mapHandlers[mapId] && mapId !== 'ch8-bloodsea') { mapHandlers[mapId].enter?.({ drill }); return; }
  resetBloodseaLord();
  pendingLordAutoStart = 0;
  const alreadyEntered = state.CH08_entered_bloodsea;
  const needNormalize = !alreadyEntered || state.introSeen || state.CH08_wanning_fight_done;
  void needNormalize;
  resetBloodseaRite();
  ch8Hud.showBar = false;
  ch8Hud.failCover = 0;
  retreated = false;
  pendingRetreat = false;
  observeGuard = 0;

  // 中途打过但未打完读档/重进：落回当前阶段对应的地面安全位置，晚宁在浅滩垂剑对峙，点她即续打当前阶段
  if (state.CH08_wanning_fight_started && !state.CH08_wanning_fight_done) {
    setBloodseaPresent(true, { x: 0, z: -8.35 });
    patchCh8({ CH08_entered_bloodsea: true, CH08_wanning_fell: true, CH08_qingwu_holds_crack: true });
    introPlayed = true;
    return;
  }

  // 战后读档/重进：晚宁仍在浅滩，垂剑不主动攻击
  if (state.CH08_wanning_fight_done) {
    setBloodseaPresent(true, { x: 0, z: -8.35 });
    patchCh8({ CH08_entered_bloodsea: true, CH08_wanning_fell: true, CH08_qingwu_holds_crack: true });
    introPlayed = true;
    if (!state.CH08_bloodsea_boss_defeated) {
      // 本能剑已停手但魔主尚未打退（读档/重进）：落地站稳后自动触发潮浪护人与魔主来袭，绝不卡关
      pendingLordAutoStart = 1.2;
      showBanner('血海还在翻涌——', 2.4);
    }
    return;
  }

  // 开场（剧本节点 A）：黑屏落入，短促几句后落到门隙旧石阶上口
  setBloodseaPresent(true, { x: 0, z: -8.35 });
  patchCh8({
    CH08_entered_bloodsea: true,
    CH08_wanning_fell: true,
    CH08_qingwu_holds_crack: true,
  });

  if (drill || introPlayed || alreadyEntered) {
    introPlayed = true;
    return;
  }
  introPlayed = true;
  playStoryFade('bloodsea', '', 1.5);
  say([
    line('narr', '风停了。没有别的声音，只有门缝里突然涌出来的潮声。'),
    line('wanning', '青芜——！'),
    line('narr', '她推开青芜的手还没收回来，脚下的湿石板就裂开了。你扑过去，指尖只擦过一片冰凉的衣角。'),
    line('qingwu', '别下去！你下去也一样！', [{ type: 'key', text: '别下去' }]),
    line('wanshu', '它不立刻杀人。它吃记性。先忘名字，再忘脸……再忘回家的路。'),
    line('xiaowu', '……先忘名字，再忘回家的路。'),
    line('xiaowu', '我怕哪天真把我妈喊我回家吃饭的声音也忘了。那声音要是一忘，我就连自己打哪儿来的人都认不全了。'),
    ...(chapter.picked?.soulRiteWickUsed ? [
      line('wanshu', '你先前肯花工夫找护魂灯芯、把那半条魂稳稳领回来，魂火比缺魂的人旺得多。可也别仗着魂火硬泡——把你自己最要紧的那个名字给我记死了。'),
    ] : []),
    line('qingwu', '……石头我按住。你顺着这截旧石阶下去，别碰深水。'),
  ], () => {
    // 开场后可自由下行（顺序门禁：必须沿石阶下去，深水已被碰撞挡住）
    setToast('沿旧石阶下到血海边缘', 4.0);
  });
}

/** 玩家可行走区域判断（供晚宁 AI 和失忆步落点校验）。 */
export function isCh8WalkableForWanning(x, z) {
  if (!runtime) return false;
  if (runtime.walkSdf(x, z) > -0.65) return false; // 距水缘留半米余量，不进深水
  // 晚宁不走到入口高台台阶上和青芜石台里
  if (z > 5.5 || z < -12.5) return false;
  if (Math.abs(x) > 13.8) return false;
  // 不踩青芜立石
  if (Math.hypot(x - -3.8, z - 11.15) < 1.8) return false;
  return true;
}

let observeGuard = 0;

/** 由 BloodseaDirector 每帧调用。纯副作用集中在这一个入口，测试也可直接驱动。 */
export function tickCh8Director(dt, opts = {}) {
  if (typeof opts.drill === 'boolean') drillMode = opts.drill;
  // 公共字幕与横幅倒计时先更新（所有图共享，不因子图提前 return 而失效）
  if (ch8Hud.subtitleTimer > 0) {
    ch8Hud.subtitleTimer -= dt;
    if (ch8Hud.subtitleTimer <= 0) {
      ch8Hud.subtitle = '';
      ch8Hud.speaker = '';
    }
  }
  if (ch8Hud.bannerTimer > 0) {
    ch8Hud.bannerTimer -= dt;
    if (ch8Hud.bannerTimer <= 0) ch8Hud.banner = '';
  }
  const cid = opts.mapId || activeCh8MapId();
  if (mapHandlers[cid] && cid !== 'ch8-bloodsea') { mapHandlers[cid].tick?.(dt, opts); return; }
  const inDialogue = Boolean(story.talkId);

  // 失败红潮盖屏进度：failTimer 从 0.8 递减到 0；结束后红潮渐退（回血只在重置瞬间做一次）
  if (rite.failTimer > 0) {
    ch8Hud.failCover = Math.min(1, ch8Hud.failCover + dt * 4.5);
  } else if (ch8Hud.failCover > 0) {
    ch8Hud.failCover = Math.max(0, ch8Hud.failCover - dt * 2.2);
  }

  // 推进本能剑机制（对话中暂停伤害与计时，读档/翻页不丢状态）
  if (bloodseaRestraintActive() || (rite.on && rite.failTimer > 0)) {
    const prevFail = rite.failTimer;
    tickBloodsea(inDialogue ? 0 : dt, {
      player: { x: world.x, z: world.z },
      playerSafe: runtime ? runtime.walkSdf(world.x, world.z) < 0 : true,
      isWalkable: isCh8WalkableForWanning,
      applyPlayerDamage: inDialogue ? () => ({ dealt: 0, lethal: false }) : applyInstinctDamage,
      movePlayer: (nx, nz) => {
        if (runtime && runtime.walkSdf(nx, nz) < -0.2) placePlayerAt(nx, nz, undefined, false);
      },
    });
    if (prevFail > 0 && rite.failTimer === 0) {
      // 刚重置回检查点：把人放回石脊南侧安全落点并回满血，红潮退去
      placePlayerAt(0, -0.5, Math.PI, true);
      combat.hp = liveStats().maxHp;
      ch8Hud.failCover = 0.6;
    }
  }

  // 推进血海魔主序列与 Boss 战（纯逻辑模块；对话中 paused 暂停伤害与计时）
  if (pendingLordAutoStart > 0) {
    if (!inDialogue && !bloodseaRestraintActive()) {
      pendingLordAutoStart -= dt;
      if (pendingLordAutoStart <= 0) {
        pendingLordAutoStart = 0;
        startLordSurgeTease(world.x, world.z);
      }
    }
  }
  if (lord.stage !== 'idle' && lord.stage !== 'done') {
    // Boss 战中玩家血量真归零保护由 applyBossDamage 报 lethal 交 Boss wipe 处理；让晚宁的 rite.present 保持站位不参与伤害
    tickBloodseaLord(dt, {
      paused: inDialogue,
      player: { x: world.x, z: world.z },
      isWalkable: bossIsWalkable,
      applyPlayerDamage: inDialogue ? () => ({ dealt: 0, lethal: false }) : applyBossDamage,
      pullPlayer: pullPlayerTowardBoss,
      wanning: rite,
    });
    if (lord.stage !== 'idle') return; // Boss 序列期间不再跑本能剑观察与靠近开战逻辑
  }

  // 观察触发与靠近晚宁自动触发开战（非对话、未开打、未结束）
  if (inDialogue || state.CH08_wanning_fight_done || bloodseaRestraintActive() || retreated) return;
  const px = world.x;
  const pz = world.z;

  if (pz < 17.5 && pz > 5 && Math.abs(px) < 8 && !state.observeSeen) {
    patchCh8({ observeSeen: true });
    observeGuard = 3.0;
  }
  if (observeGuard > 0) {
    observeGuard -= dt;
    if (observeGuard <= 0 && !state.observeSaid) {
      patchCh8({ observeSaid: true, introSeen: true });
      showSubtitle('', '石阶只够走到边上。再往前，是暗红色的水。她站在水里，低着头，像忘了自己为什么还站着。', 6.0);
    }
  }

  // 靠近晚宁（浅滩前缘 <4.7m）自动开战（玩家去东西两侧旧物台捡剑距她 >10m，不会误触发）
  const dWan = Math.hypot(px - rite.x, pz - rite.z);
  if (!state.CH08_wanning_fight_started && !state.observeSaid && dWan <= 4.7) {
    // 第一次直接走近也触发战前短对白再开打（或 drill 下直接开打）
    if (opts.drill) {
      startCh8Fight();
    } else {
      patchCh8({ introSeen: true, observeSaid: true });
      say([
        line('wanning', '……别过来。'),
        line('xiaowu', '晚宁。你不记得我了。'),
        line('wanning', '……你是谁？'),
        line('qingwu', '小武，别硬碰。她现在不认得你。别抬刀！'),
      ], () => startCh8Fight());
    }
  } else if (!state.CH08_wanning_fight_started && state.observeSaid && dWan <= 4.5) {
    startCh8Fight();
  }
}
