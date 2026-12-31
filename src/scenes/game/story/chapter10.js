/**
 * 第十程《四结局》状态机（严格对齐《第十章·四结局.md》V10.3 与专节 H 白名单）。
 * - 只读 `CH09_route_key` / `CH09_choice_via` / 前序回响 flag，绝不写/改 `CH09_*`（路线重算也只写本地变量）；
 * - 本章程无路线内 Boss 血条战；黄泉回返与归源/引魂/归途均为每段约 10 秒、点 1–2 下、自动静观保底、零失败的轻交互；
 * - 跳过演出必补写当前段全部完成旗标（含结局四相认/定情、结局三 deceived 等）；
 * - 检查点 `CH10_checkpoint_id` 入 chapter 持久化，读档后接着当前段落组继续，不重头；
 * - 100 个手动槽绝不自动覆盖（不写 saveStore），完成时仅 toast 提示 Esc 手动保存；
 * - 模块加载即自注册到 `ch10Bridge`，任何 import 路径下交互同步生效。
 */
import { chapter } from './chapter1';
import { story, playLines, closeTalkForce } from './storyStore';
import { publicUrl } from '../../../lib/publicUrl';
import { enterMap, getMapId, loadedMap } from '../maps/registry';
import { LINKS } from '../maps/links';
import { combat, world } from '../stores/combatStore';
import { peekPlayerState } from '../stores/gameSession';
import { registerCh10Module } from './ch10Bridge';
import { ch10Rt, ch10ApplyStage, ch10ResetStage } from './ch10RuntimeData';
import { ch8Snapshot } from './ch8Bridge';
import {
  CH10_STR_KEYS, CH10_BOOL_KEYS, CH10_NUM_KEYS, CH10_ALL_KEYS,
} from './ch10SaveKeys';
import { ENDING_META, buildCh10Lines, buildCh10CgSlides, buildOpeningGroups, buildRouteGroups } from './chapter10Data';
import { takeRelic } from './relics';
import { PRESENT_CG_FILES } from './cgManifest';
import { startCutscene, skipCutscene, cutscene } from './cutsceneStore';
import { CUTSCENES, cutsceneReady } from './cutscenes';

const FACES = {
  narr: { id: 'ch10_narr', name: '', portrait: '' },
  xiaowu: { id: 'ch10_xiaowu', name: '小武', portrait: publicUrl('/portraits/xiaowu/expr-calm.jpg') },
  qingwu: { id: 'ch10_qingwu', name: '青芜', portrait: publicUrl('/portraits/qingwu/qingwu.jpg') },
  luchen: { id: 'ch10_luchen', name: '陆沉', portrait: publicUrl('/portraits/luchan/luchan.jpg') },
  xie: { id: 'ch10_xie', name: '谢孤鸿', portrait: publicUrl('/portraits/xie/xie.jpg') },
  mojie: { id: 'ch10_mojie', name: '魔界使者', portrait: publicUrl('/portraits/mojie/mojie.jpg') },
  wanning: { id: 'ch10_wanning', name: '晚宁', portrait: publicUrl('/portraits/wanning/wanning.jpg') },
  wanshu: { id: 'ch10_wanshu', name: '晚姝', portrait: publicUrl('/portraits/wanshu/wanshu.jpg') },
  baien: { id: 'ch10_baien', name: '仙使 · 白岑', portrait: publicUrl('/portraits/envoy/envoy.jpg') },
  envoy: { id: 'ch10_envoy', name: '仙界', portrait: '' },
  zhou: { id: 'ch10_zhou', name: '老村长周伯', portrait: publicUrl('/portraits/villager/elder.jpg') },
  xiaoman: { id: 'ch10_xiaoman', name: '小满', portrait: publicUrl('/portraits/xiaoman/xiaoman.jpg') },
  shan: { id: 'ch10_shan', name: '山', portrait: '' },
  wanningLost: { id: 'ch10_wanning', name: '晚宁', portrait: publicUrl('/portraits/wanning/wanning-lost.jpg') },
  wanningWarm: { id: 'ch10_wanning', name: '晚宁', portrait: publicUrl('/portraits/wanning/wanning-warm.jpg') },
  xieWhite: { id: 'ch10_xie', name: '谢孤鸿', portrait: publicUrl('/portraits/xie/xie-white.jpg') },
};

export const CH10_MAP_IDS = new Set(['ch10-gate', 'ch10-well']);

const CH10_GATE_TELEPORT = {
  ch10ToWellFromGate: { to: 'ch10-well', place: 'fromGate' },
  ch10ToGateFromWell: { to: 'ch10-gate', place: 'fromWell' },
};

export const ch10State = {
  inited: false,
  drill: false,
  routeKey: '',
  routeInvalid: false,
  running: false,
  waitingMap: false,
  idx: 0,
  queue: [],
  activeStep: null,
  introDelay: 0,
  autoResumeCp: '',
  light: null, // { key, label, autoLabel, tip, t, dur, clicks, maxClicks }
  settlement: null, // { routeKey, title, theme, endedAt }
  stepsDoneCount: 0,
  lockTeleportToastT: 0,
};

let internalTeleport = false;
let lastLoadedSessionKey = '';

export function ensureCh10Defaults() {
  for (const k of CH10_BOOL_KEYS) if (chapter[k] === undefined) chapter[k] = false;
  for (const k of CH10_STR_KEYS) if (chapter[k] === undefined) chapter[k] = '';
  for (const k of CH10_NUM_KEYS) if (chapter[k] === undefined) chapter[k] = 0;
  // 结局三「晚宁记忆是否恢复」恒为 false（语义安全默认）
  if (chapter.CH10_ending_key === 'ending3' || chapter.CH10_ending3_complete) chapter.CH10_ending3_wanning_memory = false;
  return chapter;
}

export function computeCh10RouteKeyFromChapter(ch) {
  if (ch && typeof ch.CH09_route_key === 'string' && ENDING_META[ch.CH09_route_key]) return ch.CH09_route_key;
  const nc = ch?.CH09_night_choice || '';
  const ans = ch?.CH09_qingwu_answer || '';
  if (nc === 'luchen') return 'ending1';
  if (nc === 'mojie') return 'ending3';
  if (nc === 'ask_qingwu' && ans === 'hold') return 'ending2';
  if (nc === 'ask_qingwu' && ans === 'let_her_ask') return 'ending4';
  return '';
}

export function readCh10Context() {
  ensureCh10Defaults();
  // 耳环「未换出」默认：优先读显式键，其次兼容 earringSold；未交易过（未持有记录）默认 true
  let earringHeld = true;
  if (typeof chapter.CH05_earring_held === 'boolean') earringHeld = chapter.CH05_earring_held;
  else if (typeof chapter.earringSold === 'boolean') earringHeld = !chapter.earringSold;
  const choiceVia = chapter.CH09_choice_via || 'chosen';
  const urlRoute = readUrlRouteOverride();
  return {
    routeKey: urlRoute || computeCh10RouteKeyFromChapter(chapter),
    choiceVia: ['chosen', 'lost1', 'lost2'].includes(choiceVia) ? choiceVia : 'chosen',
    earringHeld,
    pact: Boolean(chapter.CH05_pact),
    mazeSecret: Boolean(ch8Snapshot()?.mazeSecretDone),
    score: Boolean(chapter.ch7GotScore || chapter.CH07_got_score),
    riceSent: Boolean(chapter.ch7RiceSentOff || chapter.CH07_rice_sent_off),
    letter: Boolean(chapter.letter && chapter.letterPut !== 'gone' && chapter.letter !== false) || Boolean(chapter.CH01_letter),
  };
}

function readUrlRouteOverride() {
  return readUrlRouteAny();
}

function readUrlRouteAny() {
  try {
    if (typeof location === 'undefined') return '';
    const r = new URLSearchParams(location.search).get('route') || '';
    return ENDING_META[r] ? r : '';
  } catch (_) { return ''; }
}

export function resolveCh10GourdBranch(routeKey) {
  return routeKey === 'ending4' ? 'returned' : 'taken';
}

export function readCh10FlagsSnapshot(ch = chapter) {
  const out = {};
  for (const k of CH10_ALL_KEYS) if (ch[k] !== undefined) out[k] = ch[k];
  return out;
}

export function resetCh10Flags(ch = chapter) {
  for (const k of CH10_ALL_KEYS) delete ch[k];
}

function applyFlags(f) {
  if (!f) return;
  for (const k of Object.keys(f)) {
    if (f[k] !== undefined && CH10_ALL_KEYS.includes(k)) chapter[k] = f[k];
  }
}

function applyGroupFx(fx) {
  if (!fx) return;
  ch10ApplyStage(fx);
}

function buildFullQueue(routeKey, ctx) {
  const gOpen = buildOpeningGroups({ ...ctx, routeKey }).map((g) => ({ ...g, kind: g.kind || 'talk' }));
  const gRoute = buildRouteGroups(routeKey, ctx).map((g) => ({ ...g, kind: g.kind || 'talk' }));
  return [...gOpen, ...gRoute];
}

export function enterCh10Scene(opts = {}) {
  ensureCh10Defaults();
  ch10State.drill = Boolean(opts.drill);
  ch10State.inited = true;
  ch10State.walkToStart = false;
  const mid = getMapId();
  ch10Rt.activeMap = mid;

  // 同一次队列内主动切图（internalTeleport）不重置队列
  if (internalTeleport) {
    internalTeleport = false;
    lastLoadedSessionKey = mid + ':' + (ch10State.routeKey || 'none');
    ch10ApplyStageForCurrentMap(mid);
    return;
  }

  const sessionKey = mid + ':' + (chapter.CH10_checkpoint_id || 'new') + ':' + (chapter.CH10_ending_complete ? 'done' : 'run');
  if (ch10State.running || lastLoadedSessionKey === sessionKey) {
    ch10ApplyStageForCurrentMap(mid);
    return;
  }

  const urlRoute = readUrlRouteAny();
  ch10State.routeKey = urlRoute || computeCh10RouteKeyFromChapter(chapter);
  lastLoadedSessionKey = sessionKey;
  ch10State.settlement = null;

  if (!ch10State.routeKey) {
    ch10State.routeInvalid = true;
    ch10State.running = false;
    ch10State.introDelay = 0.8;
    return;
  }
  ch10State.routeInvalid = false;

  if (chapter.CH10_ending_complete && chapter.CH10_ending_key === ch10State.routeKey && !urlRoute) {
    ch10State.running = false;
    applyBaselineForCompleted(ch10State.routeKey);
    ch10State.settlement = { routeKey: ch10State.routeKey, ...ENDING_META[ch10State.routeKey], restored: true };
    return;
  }

  ch10ResetStage();
  ch10ApplyStageForCurrentMap(mid);

  const urlCp = (ch10State.drill || readUrlRouteAny()) && typeof location !== 'undefined'
    ? (new URLSearchParams(location.search).get('ch10cp') || '')
    : '';
  if (urlCp) {
    ch10State.autoResumeCp = 'qa:' + urlCp;
    ch10State.introDelay = 0.4;
    return;
  }

  const cp = chapter.CH10_checkpoint_id || '';
  if (cp && cp !== 'open_1' && chapter.CH10_common_opening) {
    // 读档续局：延迟 1.2s 自动从检查点恢复（玩家也可点热点立即续上）
    ch10State.autoResumeCp = cp;
    ch10State.introDelay = opts.walkToStart ? 0 : 1.2;
  } else {
    ch10State.autoResumeCp = '';
    ch10State.introDelay = opts.walkToStart ? 0 : 1.0;
  }
  // 正式 UI 进入第十章：不落地立刻播剧情，人物先往前走约 3.5m 后再自动触发开场
  if (opts.walkToStart) {
    const s0 = peekPlayerState?.();
    ch10State.walkToStart = true;
    ch10State.walkStartX = s0?.pos ? s0.pos.x : world.x;
    ch10State.walkStartZ = s0?.pos ? s0.pos.z : world.z;
  }
}

function ch10ApplyStageForCurrentMap(mid) {
  ch10Rt.activeMap = mid;
  // 根据地图调整非主角角色所在图标记，避免立绘卡串图
  const otherMap = mid === 'ch10-well' ? 'ch10-gate' : 'ch10-well';
  for (const k of ['wanshu', 'wanning', 'xie']) {
    if (ch10Rt.positions[k].map !== mid && ch10Rt.positions[k].map !== otherMap) ch10Rt.positions[k].map = mid;
  }
  if (ch10State.activeStep?.fx) applyGroupFx(ch10State.activeStep.fx);
}

function applyBaselineForCompleted(routeKey) {
  ch10ResetStage();
  if (routeKey === 'ending1') {
    ch10ApplyStage({ qingwuOpacity: 0, wanshuBound: 0, pos: { qingwu: [-2, -8, 'ch10-gate'], wanshu: [-3, -8, 'ch10-gate'], wanning: [1, -10, 'ch10-gate'] } });
    ch10Rt.qingwuOpacity = 0;
  } else if (routeKey === 'ending2') {
    ch10ApplyStage({ wanshuBound: 0, gateRift: 0.15, dawnWarmth: 0.55, pos: { qingwu: [-3, -8, 'ch10-gate'], wanshu: [-4, -9, 'ch10-gate'], wanning: [-2, -8, 'ch10-gate'] } });
  } else if (routeKey === 'ending3') {
    ch10ApplyStage({ gateRift: 1, sealChains: 0, darkness: 0.95, bloodTideY: 0.8, lamps: [0, 0, 0, 0], pos: { wanning: [1.6, -14, 'ch10-gate'] } });
    ch10Rt.darkness = 0.95;
  } else {
    ch10ApplyStage({ wanshuBound: 0, gateRift: 0.2, dawnWarmth: 1, lamps: [1, 1, 1, 1], pos: { qingwu: [-3, 4, 'ch10-gate'], wanshu: [-1.5, -2, 'ch10-gate'], wanning: [-0.5, -2, 'ch10-gate'] } });
    ch10Rt.dawnWarmth = 1;
  }
}

export function startFreshCh10() {
  ensureCh10Defaults();
  internalTeleport = false;
  ch10State.waitingMap = false;
  closeCh10Talk();
  // 清掉旧结局旗标，保留 CH10_common_opening 重新写
  const keepVia = chapter.CH09_choice_via;
  void keepVia;
  resetCh10Flags(chapter);
  ensureCh10Defaults();
  ch10Rt.flashT = 0;
  ch10ResetStage();
  ch10State.settlement = null;
  ch10State.routeInvalid = false;
  const ctx = readCh10Context();
  ch10State.routeKey = ctx.routeKey;
  ch10State.queue = buildFullQueue(ch10State.routeKey, ctx);
  ch10State.idx = 0;
  ch10State.running = true;
  ch10State.stepsDoneCount = 0;
  runCurrentStep();
}

/** 读档/跳组共用：把目标步之前的所有舞台 fx 与 phaseAfter.fx 顺序重放，并把平滑量与立绘坐标直接对齐到目标值（避免读档后舞台阶段穿帮）。 */
function replayCh10StageHistory(all, idx) {
  for (let i = 0; i < idx; i++) {
    const g = all[i];
    if (g.fx) applyGroupFx(g.fx);
    if (g.phaseAfter?.fx) applyGroupFx(g.phaseAfter.fx);
    if (g.doneFlags?.CH10_ending1_qingwu_gone) ch10Rt.qingwuTargetOpacity = 0;
    if (g.doneFlags?.CH10_ending2_wanshu_free || g.doneFlags?.CH10_ending4_old_pact_ended) {
      ch10Rt.wanshuTargetBound = 0;
    }
    if (g.doneFlags?.CH10_ending4_souls_peace) ch10Rt.soulsTarget = 0;
  }
  // 平滑插值变量直接对齐目标（读档进入画面即是正确状态）
  ch10Rt.qingwuOpacity = ch10Rt.qingwuTargetOpacity;
  ch10Rt.wanshuBound = ch10Rt.wanshuTargetBound;
  ch10Rt.bloodTideY = ch10Rt.bloodTideTargetY;
  ch10Rt.gateRift = ch10Rt.gateRiftTarget;
  ch10Rt.sealChains = ch10Rt.sealChainsTarget;
  ch10Rt.baienPillar = ch10Rt.baienPillarTarget;
  ch10Rt.darkness = ch10Rt.darknessTarget;
  ch10Rt.dawnWarmth = ch10Rt.dawnWarmthTarget;
  ch10Rt.ancientSteleGlow = ch10Rt.ancientSteleTarget;
  for (let i = 0; i < 4; i++) ch10Rt.lampsLit[i] = ch10Rt.lampsTarget[i];
  for (const p of Object.values(ch10Rt.positions)) {
    p.x = p.tx; p.z = p.tz;
  }
}

export function resumeFromCheckpoint(cp) {
  ensureCh10Defaults();
  internalTeleport = false;
  ch10State.waitingMap = false;
  closeCh10Talk();
  const ctx = readCh10Context();
  ch10State.routeKey = ctx.routeKey;
  if (!ch10State.routeKey) return false;
  ch10State.settlement = null;
  ch10State.routeInvalid = false;
  applyBaselineForActiveRoute(ch10State.routeKey);
  const all = buildFullQueue(ch10State.routeKey, ctx);
  let startIdx = all.findIndex((g) => g.cp === cp);
  if (startIdx < 0) startIdx = all.findIndex((g) => g.cp === 'open_1');
  startIdx = Math.max(0, startIdx);
  replayCh10StageHistory(all, startIdx);
  ch10State.queue = all.slice(startIdx);
  ch10State.idx = 0;
  ch10State.running = true;
  runCurrentStep();
  return true;
}

function applyBaselineForActiveRoute(routeKey) {
  ch10ResetStage();
  // 恢复检查点前的持久舞台基线（不闪穿帮）
  if (chapter.CH10_ending1_qingwu_gone || routeKey === 'ending1') {
    if (chapter.CH10_ending1_qingwu_gone) { ch10ApplyStage({ qingwuOpacity: 0 }); ch10Rt.qingwuOpacity = 0; }
  }
  if (chapter.CH10_ending2_wanshu_free || chapter.CH10_ending2_oldpact_broken || chapter.CH10_ending4_old_pact_ended || chapter.CH10_ending4_qingwu_returned) {
    ch10ApplyStage({ wanshuBound: 0, sealChains: 0.3 });
    ch10Rt.wanshuBound = 0;
  }
  if (routeKey === 'ending3' && chapter.CH10_ending3_gate_opened) {
    ch10ApplyStage({ gateRift: 0.8, sealChains: 0.2, bloodTideY: -0.5, darkness: 0.5 });
  }
  if (chapter.CH10_ending4_souls_peace) {
    ch10ApplyStage({ dawnWarmth: 0.8, souls: 0 });
    ch10Rt.dawnWarmth = 0.8;
  }
}

export function enterFromWellIntoCh10(routeOverride = '') {
  ensureCh10Defaults();
  if (routeOverride && ENDING_META[routeOverride]) {
    ch10State.routeKey = routeOverride;
  }
  ch10State.introDelay = 0;
  internalTeleport = true;
  return enterMap('ch10-gate', { place: 'opening' }).then(() => {
    internalTeleport = false;
    ch10Rt.activeMap = 'ch10-gate';
    if (routeOverride && ENDING_META[routeOverride]) {
      // 预览指定路线：直接用该路线开跑（不依赖 CH09_route_key）
      ch10ResetStage();
      ch10State.settlement = null;
      resetCh10Flags(chapter);
      ensureCh10Defaults();
      chapter.CH10_common_opening = true;
      const ctx = { ...readCh10Context(), routeKey: routeOverride };
      ch10State.routeKey = routeOverride;
      ch10State.queue = buildFullQueue(routeOverride, ctx).filter((g) => g.cp !== 'open_1');
      ch10State.idx = 0;
      ch10State.running = true;
      runCurrentStep();
    } else {
      startFreshCh10();
    }
    return true;
  });
}

// ───────────────────────── 小武舞台机位与说话朝向（修复「背对人看不到」） ─────────────────────────
let ch10SpeakerFocus = null; // { x, z } 当前说话对象（小武说话时也看他面对的舞台对方）
let ch10StageVerify = null; // { st, pose, left } 新组机位落点短窗口防异步落点覆盖
let ch10LastSpeakerKey = '';

function wrapAnglePi(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function rolePosOnMap(role, st, mid) {
  const fxPosMap = st?.fx?.pos;
  if (fxPosMap && role in fxPosMap) {
    const fxPos = fxPosMap[role];
    if (fxPos === null) return null;
    if (Array.isArray(fxPos) && (!fxPos[2] || fxPos[2] === mid)) return { x: fxPos[0], z: fxPos[1] };
  }
  const p = ch10Rt.positions[role];
  if (p && !p.hidden && p.map === mid) return { x: p.tx ?? p.x, z: p.tz ?? p.z };
  return null;
}

/** 计算本组舞台焦点：优先本组台词里会开口说话的非小武角色位置均值（落在当前图），否则本图出场角色均值。 */
export function ch10StageFocus(st, mid = getMapId()) {
  // 第一优先：编导本组 fx.pos 排定且在本组开口说话的角色（排除远处只插一句嘴的配角拉偏中心）
  const speakerRoles = st?.lines?.length
    ? new Set(st.lines.map((l) => l.who).filter((w) => w && w !== 'narr' && w !== 'xiaowu'))
    : new Set();
  const fxEntries = Object.entries(st?.fx?.pos || {}).filter(([r, arr]) => r !== 'xiaowu' && Array.isArray(arr) && (!arr[2] || arr[2] === mid));
  const fxSpeakers = fxEntries.filter(([r]) => speakerRoles.has(r)).map(([, a]) => ({ x: a[0], z: a[1] }));
  // 古约主碑亮起段（well 图 ancientSteleGlow > 0 或 target > 0.5）把古约主碑纳入焦点，确保金字古碑在镜头内
  if (mid === 'ch10-well' && ((st?.fx?.ancientSteleGlow ?? 0) > 0 || ch10Rt.ancientSteleTarget > 0.5)) {
    const base = fxSpeakers.length
      ? { x: fxSpeakers.reduce((s, p) => s + p.x, 0) / fxSpeakers.length, z: fxSpeakers.reduce((s, p) => s + p.z, 0) / fxSpeakers.length }
      : { x: 2.0, z: -8.5 };
    return { x: base.x * 0.35 + (-8.8) * 0.65, z: base.z * 0.35 + (-13.6) * 0.65 };
  }
  if (fxSpeakers.length) return { x: fxSpeakers.reduce((s, p) => s + p.x, 0) / fxSpeakers.length, z: fxSpeakers.reduce((s, p) => s + p.z, 0) / fxSpeakers.length };

  if (speakerRoles.size) {
    const pts = [];
    for (const r of speakerRoles) { const p = rolePosOnMap(r, st, mid); if (p) pts.push(p); }
    if (pts.length) return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, z: pts.reduce((s, p) => s + p.z, 0) / pts.length };
  }
  if (fxEntries.length) {
    return { x: fxEntries.reduce((s, [, a]) => s + a[0], 0) / fxEntries.length, z: fxEntries.reduce((s, [, a]) => s + a[1], 0) / fxEntries.length };
  }
  const allPts = Object.keys(ch10Rt.positions).map((r) => rolePosOnMap(r, null, mid)).filter(Boolean);
  if (allPts.length === 1) return allPts[0];
  if (allPts.length > 1) return { x: allPts.reduce((s, p) => s + p.x, 0) / allPts.length, z: allPts.reduce((s, p) => s + p.z, 0) / allPts.length };
  return { x: 2.0, z: -14.0 };
}

function setPlayerBodyYawInstant(yaw) {
  const s = peekPlayerState();
  if (s) s.yaw = yaw;
  world.yaw = yaw;
}

function turnPlayerBodyToward(tx, tz, rate, dt) {
  const s = peekPlayerState();
  const px = s?.pos ? s.pos.x : world.x;
  const pz = s?.pos ? s.pos.z : world.z;
  const dx = tx - px, dz = tz - pz;
  if (Math.hypot(dx, dz) < 0.2) return;
  const want = Math.atan2(dx, dz);
  const cur = s ? s.yaw : world.yaw;
  const next = cur + wrapAnglePi(want - cur) * Math.min(1, rate * dt);
  if (s) s.yaw = next;
  world.yaw = next;
}

/** 把玩家摆到 (px,pz) 并让小武面朝 look 点、镜头摆在背后（camYaw = bodyYaw + PI，与 yawFacingAway 完全等价）。 */
export function poseCh10Player(px, pz, lookX, lookZ, { movePos = true, snapCam = true, camYawOffset = 0, camDist = 5.4, camPitch = 0.18 } = {}) {
  const map = loadedMap();
  let x = px, z = pz;
  if (movePos && map?.resolvePlayerObstacles) {
    const r = map.resolvePlayerObstacles(x, z);
    if (r) { x = r.x; z = r.z; }
  }
  const dx = lookX - x, dz = lookZ - z;
  const bodyYaw = (Math.hypot(dx, dz) > 0.05) ? Math.atan2(dx, dz) : world.yaw;
  const camYaw = bodyYaw + Math.PI + camYawOffset;
  const s = peekPlayerState();
  if (movePos) {
    const y = map?.terrainHeight ? map.terrainHeight(x, z) : (s?.pos?.y ?? 0);
    if (s?.pos) {
      s.pos.set(x, y, z);
      s.vel?.set?.(0, 0, 0);
      s.knock?.set?.(0, 0, 0);
      s.vy = 0; s.air = false;
      s.yaw = bodyYaw; s.camYaw = camYaw;
      s.camPitch = camPitch; s.camDist = camDist;
      if (snapCam) s.camSnap = true;
    }
    world.x = x; world.z = z; world.y = y;
  } else if (s) {
    s.yaw = bodyYaw;
    if (snapCam) { s.camYaw = camYaw; s.camPitch = camPitch; s.camDist = camDist; s.camSnap = true; }
  }
  if (!movePos || !s) { world.yaw = bodyYaw; if (snapCam) world.camYaw = camYaw; }
  return { x, z, bodyYaw };
}

/** 组开始时机位调度：小武站在舞台焦点南侧（或 st.fx.pos.xiaowu 指定点），正面看向该组说话对象群。 */
export function stageCh10PlayerForGroup(st, { force = false } = {}) {
  const mid = getMapId();
  if (!CH10_MAP_IDS.has(mid)) return;
  if (st?.map && st.map !== mid) return;
  const focus = ch10StageFocus(st, mid);
  ch10SpeakerFocus = focus;
  ch10LastSpeakerKey = '';

  const map = loadedMap();
  const resolveObs = (x, z) => (map?.resolvePlayerObstacles ? map.resolvePlayerObstacles(x, z) : { x, z });
  const maxX = mid === 'ch10-well' ? 20.5 : 23.0;
  const minZ = mid === 'ch10-well' ? -18.8 : -19.8;
  const maxZ = mid === 'ch10-well' ? 21.0 : 22.0;

  // 优先使用显式 xiaowu 舞台标记（若有）；否则搜索「过肩三分线 OTS」机位：
  // 让小武站在焦点南偏侧（偏移 18° 左右），镜头落在小武另一侧肩后，保证说话对象不被小武后脑勺挡住；
  // 同时检查「人物点与镜头落点」都不被祖井/古碑/石栏等碰撞体挤走。
  const wx = st?.fx?.pos?.xiaowu;
  let chosen = null;
  if (wx && (!wx[2] || wx[2] === mid)) {
    const r = resolveObs(wx[0], wx[1]);
    const bodyYaw = Math.atan2(focus.x - r.x, focus.z - r.z);
    chosen = { x: r.x, z: r.z, camYawOffset: -0.24, bodyYaw, dist: Math.hypot(focus.x - r.x, focus.z - r.z) };
  } else {
    const offsets = [0.58, -0.58, 0.76, -0.76, 0.44, -0.44, 0.95, -0.95, 1.15, -1.15];
    for (const a of offsets) {
      const dist = 4.5;
      const px = focus.x + Math.sin(a) * dist;
      const pz = focus.z + Math.cos(a) * dist;
      const r = resolveObs(px, pz);
      if (Math.abs(r.x) > maxX || r.z < minZ || r.z > maxZ) continue;
      const camYawOffset = a >= 0 ? -0.38 : 0.38;
      const bodyYaw = Math.atan2(focus.x - r.x, focus.z - r.z);
      const camYaw = bodyYaw + Math.PI + camYawOffset;
      const camDist = 5.2;
      const cx = r.x + Math.sin(camYaw) * camDist;
      const cz = r.z + Math.cos(camYaw) * camDist;
      if (Math.abs(cx) > maxX + 1 || cz < minZ - 4 || cz > maxZ + 2) continue;
      const rc = resolveObs(cx, cz);
      if (Math.hypot(rc.x - cx, rc.z - cz) > 0.45) continue; // 镜头会撞建筑，换下一个候选机位
      // 说话对象离小武不能太远或贴脸
      const dFocus = Math.hypot(focus.x - r.x, focus.z - r.z);
      if (dFocus < 3.2 || dFocus > 7.5) continue;
      chosen = { x: r.x, z: r.z, camYawOffset, bodyYaw, dist: dFocus };
      break;
    }
  }
  if (!chosen) {
    const r = resolveObs(focus.x + 0.6, Math.min(maxZ - 2, focus.z + 4.6));
    chosen = { x: r.x, z: r.z, camYawOffset: -0.24, bodyYaw: Math.atan2(focus.x - r.x, focus.z - r.z), dist: 4.6 };
  }

  const s = peekPlayerState();
  const curX = s?.pos ? s.pos.x : world.x;
  const curZ = s?.pos ? s.pos.z : world.z;
  const movedDist = Math.hypot(chosen.x - curX, chosen.z - curZ);
  const needMove = force || movedDist > 1.2;
  const applied = poseCh10Player(chosen.x, chosen.z, focus.x, focus.z, {
    movePos: needMove,
    snapCam: true,
    camYawOffset: chosen.camYawOffset,
    camDist: 5.2,
    camPitch: 0.19,
  });
  ch10StageVerify = {
    st,
    left: 4,
    movePos: needMove,
    ax: applied.x,
    az: applied.z,
    focus,
    camYawOffset: chosen.camYawOffset,
  };
}

/** 对话进行中换人说话：小武转身面向说话人（小武自己说话则保持面向舞台对方），说话人偏离镜头太远时镜头轻跟。 */
function updateCh10SpeakerFacing(dt) {
  if (!ch10State.running || !ch10State.activeStep) return;
  if (!story.talkId || !story.talkId.startsWith('ch10_') || story.talkId === '__cutscene__') return;
  const mid = getMapId();
  const st = ch10State.activeStep;
  const role = story.talkId.slice(5);
  if (role !== ch10LastSpeakerKey) {
    ch10LastSpeakerKey = role;
    if (role !== 'xiaowu' && role !== 'baien' && role !== 'envoy') {
      const p = rolePosOnMap(role, st, mid);
      if (p) ch10SpeakerFocus = p;
    } else if (role === 'baien' || role === 'envoy') {
      // 云端宣旨时望向深渊魔门上方的天际
      ch10SpeakerFocus = { x: -2, z: -34 };
    } else {
      ch10SpeakerFocus = ch10StageFocus(st, mid);
    }
  }
  if (ch10SpeakerFocus) {
    turnPlayerBodyToward(ch10SpeakerFocus.x, ch10SpeakerFocus.z, 4.5, dt);
    // 镜头轻跟：若焦点方向偏离镜头正前方超过 0.75rad（43°），缓转 camYaw 把焦点拉回画面中心偏前
    const s = peekPlayerState();
    const px = s?.pos ? s.pos.x : world.x;
    const pz = s?.pos ? s.pos.z : world.z;
    const curCamYaw = s ? s.camYaw : world.camYaw;
    const wantBodyYaw = Math.atan2(ch10SpeakerFocus.x - px, ch10SpeakerFocus.z - pz);
    const wantCamYaw = wantBodyYaw + Math.PI;
    const camFwdYaw = curCamYaw + Math.PI; // 镜头朝向与身体约定一致：-sin(camYaw)
    const diff = Math.abs(wrapAnglePi(wantBodyYaw - (-curCamYaw >= -Math.PI ? Math.atan2(-Math.sin(curCamYaw), -Math.cos(curCamYaw)) : camFwdYaw)));
    const camLookYaw = Math.atan2(-Math.sin(curCamYaw), -Math.cos(curCamYaw));
    const off = wrapAnglePi(wantBodyYaw - camLookYaw);
    if (Math.abs(off) > 0.7) {
      const adj = curCamYaw + wrapAnglePi(wantCamYaw - curCamYaw) * Math.min(1, dt * 1.8);
      if (s) s.camYaw = adj;
      world.camYaw = adj;
    }
    void diff;
  }
}

function runCurrentStep() {
  if (!ch10State.running) return;
  if (ch10State.idx >= ch10State.queue.length) {
    finishRoute();
    return;
  }
  const st = ch10State.queue[ch10State.idx];
  ch10State.activeStep = st;
  if (st.cp) {
    chapter.CH10_checkpoint_id = st.cp;
    if (ch10State.drill === false) {
      // 只有非演练模式的检查点推进才提示手动存（且永不自动写槽）
      if (st.phase === 'epilogue_sisters' || st.phase === 'epilogue_love') {
        combat.toast = '关键剧情节点 · 可按 Esc 手动保存进度';
        combat.toastAge = 4;
      }
    }
  }
  if (st.phase) chapter.CH10_ending_phase = st.phase;
  applyGroupFx(st.fx);

  if (st.map && getMapId() !== st.map) {
    ch10State.waitingMap = true;
    internalTeleport = true;
    enterMap(st.map, { place: st.place || (st.map === 'ch10-well' ? 'well' : 'fromWell') }).then(() => {
      ch10State.waitingMap = false;
      internalTeleport = false;
      ch10Rt.activeMap = st.map;
      if (ch10State.activeStep === st) {
        stageCh10PlayerForGroup(st, { force: true });
        beginStepContent(st);
      }
    }).catch((err) => {
      ch10State.waitingMap = false;
      internalTeleport = false;
      console.error('[ch10] 切图失败', err);
      if (ch10State.activeStep === st) completeCurrentStep();
    });
    return;
  }
  stageCh10PlayerForGroup(st, { force: false });
  beginStepContent(st);
}

let ch10CgDomOverride = null;
let activeCh10CgToken = null;

/** 测试用：在 node（无 document）环境下强制开启/关闭 CG 分支，测完传 null 复原 */
export function __setCh10CgDomForTests(v) {
  ch10CgDomOverride = typeof v === 'boolean' ? v : null;
}

/** 判断本组是否走 CG 图卡：有 DOM（或测试强制开启）+ 非轻交互段 + 清单里图已落盘，否则自动回退普通 3D 对白 */
export function canPlayCh10Cg(st, presentFiles = PRESENT_CG_FILES) {
  if (ch10CgDomOverride === null && ch10State.drill && typeof location !== 'undefined') {
    if (new URLSearchParams(location.search).get('ch10nocg') === '1') return false;
  }
  const hasDom = ch10CgDomOverride !== null ? ch10CgDomOverride : typeof document !== 'undefined';
  if (!hasDom || !st || st.kind === 'light' || !st.cg || !st.cg.cgId) return false;
  if (!Array.isArray(st.lines) || !st.lines.length) return false;
  return cutsceneReady(st.cg.cgId, presentFiles);
}

/** 关闭正在播放的第十章 CG（标 aborted 使 onDone 空转，绝不重复推进段落；只关 ch10-cg- 前缀的本章 CG） */
export function abortActiveCh10Cutscene() {
  if (activeCh10CgToken) activeCh10CgToken.aborted = true;
  activeCh10CgToken = null;
  if (cutscene.active && String(cutscene.id).startsWith('ch10-cg-')) {
    skipCutscene(); // 内部会释放 __cutscene__ 锁并回调 onDone（已被 aborted 拦截）
  }
}

function closeCh10Talk() {
  abortActiveCh10Cutscene();
  closeTalkForce();
}

function beginStepContent(st) {
  if (st.kind === 'light') {
    const l = st.light || {};
    const startAfter = () => {
      if (ch10State.activeStep !== st) return;
      ch10State.light = {
        key: st.lightKey || l.key || st.cp,
        label: l.label || '继续',
        autoLabel: l.autoLabel || '静观这段',
        tip: l.tip || '',
        t: 0,
        dur: l.dur || 10,
        clicks: 0,
        maxClicks: l.maxClicks || 2,
      };
    };
    if (st.lines && st.lines.length) {
      playLines(buildCh10Lines(st.lines, FACES), startAfter);
    } else {
      startAfter();
    }
    return;
  }
  const lines = st.lines || [];
  if (!lines.length) {
    completeCurrentStep();
    return;
  }

  const finishGroup = () => {
    if (ch10State.activeStep !== st) return;
    completeCurrentStep();
  };

  if (canPlayCh10Cg(st)) {
    const total = lines.length;
    const from = Math.max(0, Math.min(total, st.cg.from ?? 0));
    const to = Math.max(from, Math.min(total, st.cg.to ?? total));
    if (to - from > 0) {
      const before = lines.slice(0, from);
      const mid = lines.slice(from, to);
      const after = lines.slice(to);

      const playAfterPart = () => {
        if (ch10State.activeStep !== st) return;
        if (after.length) playLines(buildCh10Lines(after, FACES), finishGroup);
        else finishGroup();
      };

      const playCgPart = () => {
        if (ch10State.activeStep !== st) return;
        const slides = buildCh10CgSlides(st, FACES)
          .map((sl) => {
            const gif = sl.file.replace(/\.(jpe?g|png|webp)$/i, '.gif');
            const rel = PRESENT_CG_FILES.includes(gif) ? gif : sl.file;
            return { file: sl.file, src: publicUrl(`/cg/${rel}`), motion: sl.motion, prompt: '', lines: sl.lines };
          })
          .filter((sl) => sl.lines.length);
        if (!slides.length) {
          if (mid.length) playLines(buildCh10Lines(mid, FACES), playAfterPart);
          else playAfterPart();
          return;
        }
        const token = { aborted: false };
        activeCh10CgToken = token;
        const ok = startCutscene({
          id: st.cg.cgId || 'ch10-cg-group',
          title: (CUTSCENES[st.cg.cgId] && CUTSCENES[st.cg.cgId].title) || '剧情过场',
          slides,
          onDone: () => {
            if (activeCh10CgToken === token) activeCh10CgToken = null;
            if (token.aborted || ch10State.activeStep !== st) return;
            playAfterPart();
          },
        });
        if (!ok) {
          if (activeCh10CgToken === token) activeCh10CgToken = null;
          // CG 启动失败（例如有别的过场占用）：中段台词用普通 3D 对白补齐，一句不丢
          playLines(buildCh10Lines(mid, FACES), playAfterPart);
        }
      };

      if (before.length) playLines(buildCh10Lines(before, FACES), playCgPart);
      else playCgPart();
      return;
    }
  }

  playLines(buildCh10Lines(lines, FACES), finishGroup);
}

/** 针在结局 2（e2_1）与结局 4（e4_1）已演出递还青芜：收走背包 needle，避免文本已还、背包仍留。幂等。 */
function consumeReturnedNeedle() {
  takeRelic('needle');
}

function completeCurrentStep() {
  const st = ch10State.activeStep;
  if (!st) return;
  if (st.cp === 'e2_1' || st.cp === 'e4_1') consumeReturnedNeedle();
  ch10State.activeStep = null;
  ch10State.light = null;
  applyFlags(st.doneFlags);
  if (st.phaseAfter) {
    if (st.phaseAfter.end4Phase !== undefined) chapter.CH10_ending4_phase = st.phaseAfter.end4Phase;
    applyGroupFx(st.phaseAfter.fx);
  }
  // 结局三恒保持晚宁记忆未恢复
  if (chapter.CH10_ending3_complete || ch10State.routeKey === 'ending3') {
    if (chapter.CH10_ending3_deceived || st.doneFlags?.CH10_ending3_deceived) chapter.CH10_ending3_wanning_memory = false;
  }
  ch10State.stepsDoneCount += 1;
  ch10State.idx += 1;
  runCurrentStep();
}

/** 轻交互点击主动作按钮：推进进度；点满次数后加速到仅剩 1 秒收尾 */
export function doCh10LightAction() {
  const l = ch10State.light;
  if (!l || !ch10State.activeStep) return false;
  l.clicks += 1;
  ch10Rt.pulseT = 0.9;
  ch10ApplyStage({ pulse: 1, flash: l.key === 'soulguide' ? '#ffe9a8' : '#9ff4ff' });
  ch10Rt.flashT = 0.22;
  // 按点击次数点亮石灯/推进舞台小动作
  if (l.key === 'soulguide') {
    const n = Math.min(3, l.clicks);
    ch10ApplyStage({ lamps: n >= 1 ? [1, 1, 0, 0] : [0, 0, 0, 0], soulsRise: n / 3 });
    if (l.clicks === 1) { ch10ApplyStage({ lamps: [1, 0, 0, 0] }); }
    if (l.clicks === 2) { ch10ApplyStage({ lamps: [1, 1, 1, 0] }); }
    if (l.clicks >= 3) { ch10ApplyStage({ lamps: [1, 1, 1, 1] }); }
  }
  if (l.clicks >= l.maxClicks) {
    l.t = Math.max(l.t, l.dur - 1.2); // 点够次数只剩最后 1.2 秒自动收束，绝不墨迹
  } else {
    l.t = Math.min(l.dur, l.t + l.dur * 0.35);
  }
  return true;
}

export function doCh10LightAuto() {
  const l = ch10State.light;
  if (!l) return false;
  l.t = l.dur;
  return true;
}

/** 跳过当前演出：立即关掉当前对白/轻交互，并写入本步全部 doneFlags（含相认/定情/被骗等旗标），推进下一段 */
export function skipCh10Current() {
  if (!ch10State.running || !ch10State.activeStep) return false;
  closeCh10Talk();
  completeCurrentStep();
  return true;
}

/** 用户主动点「跳过整段演出」：把剩余队列每一步依次补写 doneFlags 直达结算（QA 与玩家可测，提供 UI 小按钮） */
export function skipToEndingSettlement() {
  if (!ch10State.running) return false;
  closeCh10Talk();
  ch10State.light = null;
  let guard = 0;
  while (ch10State.running && ch10State.idx < ch10State.queue.length && guard < 200) {
    guard += 1;
    const st = ch10State.queue[ch10State.idx];
    applyFlags(st.doneFlags);
    if (st.cp === 'e2_1' || st.cp === 'e4_1') consumeReturnedNeedle();
    if (st.phaseAfter) {
      if (st.phaseAfter.end4Phase !== undefined) chapter.CH10_ending4_phase = st.phaseAfter.end4Phase;
      applyGroupFx(st.phaseAfter.fx);
    }
    if (st.phase) chapter.CH10_ending_phase = st.phase;
    if (st.cp) chapter.CH10_checkpoint_id = st.cp;
    ch10State.idx += 1;
  }
  ch10State.activeStep = null;
  finishRoute();
  return true;
}

function recordEndingUnlock(routeKey) {
  try {
    if (typeof localStorage === 'undefined' || ch10State.drill || readUrlRouteAny()) return;
    const k = 'wulai.endings.unlocked.v1';
    const cur = JSON.parse(localStorage.getItem(k) || '{}');
    cur[routeKey] = { at: new Date().toISOString(), title: ENDING_META[routeKey]?.title || routeKey };
    localStorage.setItem(k, JSON.stringify(cur));
  } catch (_) { /* 隐私模式/localStorage 不可用时静默降级，不影响结局 */ }
}

export function readUnlockedEndings() {
  try {
    if (typeof localStorage === 'undefined') return {};
    return JSON.parse(localStorage.getItem('wulai.endings.unlocked.v1') || '{}');
  } catch (_) { return {}; }
}

/** QA/试玩跳组：直接定位到指定 cp 段落开始演出（自动带 routeOverride，并补齐前段站位与舞台参数到目标值）。 */
export function jumpCh10QaCp(cp, routeOverride = '') {
  const routeKey = ENDING_META[routeOverride] ? routeOverride : (ch10State.routeKey || 'ending4');
  if (routeKey === 'ending2' || routeKey === 'ending4') consumeReturnedNeedle();
  ch10State.routeKey = routeKey;
  const ctx = { ...readCh10Context(), routeKey };
  const all = buildFullQueue(routeKey, ctx);
  const idx = all.findIndex((g) => g.cp === cp);
  if (idx < 0) return false;
  // 若从「还针」之后的检查点继续：针已交予青芜
  const needleCp = routeKey === 'ending2' ? 'e2_1' : routeKey === 'ending4' ? 'e4_1' : null;
  if (needleCp) {
    const ni = all.findIndex((g) => g.cp === needleCp);
    if (ni >= 0 && idx > ni) consumeReturnedNeedle();
  }
  ch10ResetStage();
  ch10ResetFlagsOnlyKeepOpening();
  applyBaselineForActiveRoute(routeKey);
  for (let i = 0; i < idx; i++) applyFlags(all[i].doneFlags);
  replayCh10StageHistory(all, idx);
  ch10State.settlement = null;
  ch10State.routeInvalid = false;
  ch10State.introDelay = 0;
  ch10State.light = null;
  ch10State.queue = all.slice(idx);
  ch10State.idx = 0;
  ch10State.running = true;
  runCurrentStep();
  return true;
}

function ch10MoveRoleLocal(role, x, z, map) {
  const p = ch10Rt.positions[role];
  if (!p) return;
  p.map = map || p.map;
  p.hidden = false;
  p.tx = x; p.tz = z; p.x = x; p.z = z;
}

function ch10ResetFlagsOnlyKeepOpening() {
  resetCh10Flags(chapter);
  ensureCh10Defaults();
  chapter.CH10_common_opening = true;
}

function finishRoute() {
  const routeKey = ch10State.routeKey;
  chapter.CH10_ending_key = routeKey;
  chapter.CH10_ending_complete = true;
  chapter.CH10_ending_phase = 'complete';
  if (routeKey === 'ending3') {
    chapter.CH10_ending3_wanning_memory = false;
    chapter.CH10_ending3_deceived = true;
  }
  // 双保险：任何路线正常或跳过到达 finishRoute 时，关键完成旗标都在（结局四两归宿旗标/结局一全部完成键等）
  const safetyByRoute = {
    ending1: { CH10_ending1_luchen_guard: true, CH10_ending1_qingwu_gone: true, CH10_ending1_wanning_back: true, CH10_ending1_old_pact_continues: true, CH10_ending1_complete: true },
    ending2: { CH10_ending2_qingwu_refused: true, CH10_ending2_qingwu_mortal: true, CH10_ending2_luchen_broken: true, CH10_ending2_oldpact_broken: true, CH10_ending2_wanshu_free: true, CH10_ending2_return_started: true, CH10_ending2_wanning_back: true, CH10_ending2_soul_half_lost: true, CH10_ending2_complete: true },
    ending3: { CH10_ending3_gate_opened: true, CH10_ending3_mojie_used: true, CH10_ending3_chaos: true, CH10_ending3_wanshu_trapped: true, CH10_ending3_wanning_temporary: true, CH10_ending3_qingwu_fails: true, CH10_ending3_deceived: true, CH10_ending3_complete: true },
    ending4: { CH10_ending4_qingwu_returned: true, CH10_ending4_qingwu_mortal: true, CH10_ending4_no_thunder: true, CH10_ending4_old_pact_ended: true, CH10_ending4_souls_peace: true, CH10_ending4_wanning_back: true, CH10_ending4_xiaowu_stays: true, CH10_ending4_price_paid: true, CH10_ending4_sisters_reunited: true, CH10_ending4_wanning_xiaowu_love: true, CH10_ending4_epilogue_done: true, CH10_ending4_complete: true },
  };
  applyFlags(safetyByRoute[routeKey]);
  if (routeKey === 'ending4' && chapter.CH10_ending4_phase < 6) chapter.CH10_ending4_phase = 6;

  ch10State.running = false;
  ch10State.light = null;
  ch10State.activeStep = null;
  closeCh10Talk();
  applyBaselineForCompleted(routeKey);
  recordEndingUnlock(routeKey);
  ch10State.settlement = { routeKey, ...ENDING_META[routeKey], endedAt: Date.now() };
  combat.toast = `${ENDING_META[routeKey]?.title || '本结局'} 完成 · 可按 Esc 手动保存到存书（不会自动覆盖手动槽）`;
  combat.toastAge = 10;
}

export function closeCh10Settlement() {
  ch10State.settlement = null;
  return true;
}

export function tickCh10(dt, opts = {}) {
  if (typeof opts.drill === 'boolean') ch10State.drill = opts.drill;
  const mid = getMapId();
  ch10Rt.activeMap = mid;
  // 平滑视觉衰减（在渲染组件也插值，这里统一推时间与闪白）
  if (ch10Rt.flashT > 0) ch10Rt.flashT = Math.max(0, ch10Rt.flashT - Math.min(0.1, dt));
  if (ch10Rt.pulseT > 0) ch10Rt.pulseT = Math.max(0, ch10Rt.pulseT - Math.min(0.1, dt));

  if (!CH10_MAP_IDS.has(mid)) {
    // 只有真正离开第十章两张图时才清临时会话（两图互切 mid 始终属于 CH10_MAP_IDS，绝不误杀）
    if (ch10State.running || ch10State.light) resetCh10Session();
    return;
  }
  if (ch10State.waitingMap) return;
  const step = Math.min(0.1, Math.max(0, dt || 0));

  if (ch10State.routeInvalid && ch10State.introDelay > 0) {
    ch10State.introDelay -= step;
    if (ch10State.introDelay <= 0 && !story.talkId) {
      playLines(buildCh10Lines([
        L_simple('narr', '这一夜的抉择还没有落定。请按 Esc 打开存书，读取第九程《抉择》做完夜坐选择后的手动存档，再来门隙。'),
      ], FACES), null);
    }
    return;
  }

  if (ch10State.walkToStart && !ch10State.running) {
    const sw = peekPlayerState?.();
    const pxw = sw?.pos ? sw.pos.x : world.x;
    const pzw = sw?.pos ? sw.pos.z : world.z;
    if (Math.hypot(pxw - ch10State.walkStartX, pzw - ch10State.walkStartZ) >= 3.5 && !story.talkId) {
      ch10State.walkToStart = false;
      if (ch10State.autoResumeCp) {
        const cpw = ch10State.autoResumeCp;
        ch10State.autoResumeCp = '';
        if (cpw.startsWith('qa:')) jumpCh10QaCp(cpw.slice(3), readUrlRouteAny() || ch10State.routeKey || 'ending4');
        else resumeFromCheckpoint(cpw);
      } else {
        startFreshCh10();
      }
    }
  }

  if (!ch10State.walkToStart && ch10State.introDelay > 0 && !ch10State.running) {
    ch10State.introDelay -= step;
    if (ch10State.introDelay <= 0 && !story.talkId) {
      if (ch10State.autoResumeCp) {
        const cp = ch10State.autoResumeCp;
        ch10State.autoResumeCp = '';
        if (cp.startsWith('qa:')) jumpCh10QaCp(cp.slice(3), readUrlRouteAny() || ch10State.routeKey || 'ending4');
        else resumeFromCheckpoint(cp);
      } else {
        startFreshCh10();
      }
    }
  }

  if (ch10StageVerify) {
    const v = ch10StageVerify;
    if (ch10State.activeStep !== v.st || v.left-- <= 0) {
      ch10StageVerify = null;
    } else {
      // 若位置被外部 placeIfAsked 拉偏了（>0.4m），摆回目标机位（朝向由后续说话转身平滑接管）
      const s0 = peekPlayerState();
      const px0 = s0?.pos ? s0.pos.x : world.x;
      const pz0 = s0?.pos ? s0.pos.z : world.z;
      if (Math.hypot(px0 - v.ax, pz0 - v.az) > 0.4) {
        poseCh10Player(v.ax, v.az, v.focus.x, v.focus.z, { movePos: true, snapCam: true, camYawOffset: v.camYawOffset, camDist: 5.2, camPitch: 0.19 });
      }
    }
  }
  updateCh10SpeakerFacing(step);

  const l = ch10State.light;
  if (l && !story.talkId) {
    l.t += step;
    if (l.t >= l.dur) completeCurrentStep();
  }
}

function L_simple(who, text) {
  return { who, text, aside: '' };
}

export function ch10Spots() {
  const mid = getMapId();
  if (!CH10_MAP_IDS.has(mid) || story.talkId) return [];
  const list = [];
  const running = ch10State.running;

  // 门牌交互热点（演出进行中不提供切图，防止打断步骤队列）
  for (const g of LINKS[mid]?.leave || []) {
    if (!running && !ch10State.waitingMap) {
      list.push({ id: g.hotspot.id, label: g.hotspot.label, x: g.x, z: g.z, reach: 12, priority: 0 });
    }
  }

  if (ch10State.routeInvalid) {
    list.push({ id: 'ch10InvalidInfo', label: '为什么现在走不了？（需先完成第九程抉择）', x: 0, z: 12, reach: 30, priority: 5 });
  }

  if (ch10State.settlement) {
    list.push({ id: 'ch10ReopenSettlement', label: '查看结局结算 / 主题', x: 0, z: 12, reach: 40, priority: 4 });
  } else if (!running && !ch10State.routeInvalid && !ch10State.light) {
    // 中途暂停/被外部关对话或自由走动时可点继续（walkToStart 时给非抢键的近距离手动入口）
    const label = ch10State.walkToStart
      ? '立即触发第十程剧情（或往前走几步自动触发）'
      : (ch10State.autoResumeCp
        ? '从上次段落继续第十程'
        : (chapter.CH10_checkpoint_id && chapter.CH10_checkpoint_id !== 'open_1' ? '从上次段落继续第十程' : '开始／推进第十程剧情'));
    list.push({ id: 'ch10ResumeStory', label, x: 0, z: 12, reach: ch10State.walkToStart ? 16 : 12, priority: 5 });
  }

  if (ch10State.light) {
    list.push({ id: 'ch10LightGo', label: `【仪式互动】${ch10State.light.label}`, x: 0, z: 12, reach: 50, priority: 8 });
  }

  // drill 试玩快捷（仅 drill=1 或 URL route 预览时出现，不写正式图鉴）
  if (ch10State.drill || readUrlRouteAny()) {
    list.push({ id: 'ch10DrillEnding4Love', label: '【试玩】直接测结局四姐妹相认与晚宁小武定情', x: 0, z: 12, reach: 60, priority: 9 });
    list.push({ id: 'ch10DrillEnding3Betray', label: '【试玩】直接测结局三被骗幻灭四拍', x: 0, z: 12, reach: 60, priority: 9 });
    list.push({ id: 'ch10DrillSkipToEnd', label: '【试玩】跳过演出，直看结局', x: 0, z: 12, reach: 60, priority: 9 });
    list.push({ id: 'ch10DrillRestart', label: '【试玩】重开本结局从头看', x: 0, z: 12, reach: 60, priority: 9 });
  }
  return list;
}

export function interactCh10(id) {
  // 门牌双向切图
  if (CH10_GATE_TELEPORT[id]) {
    if (ch10State.running || ch10State.light || ch10State.waitingMap) {
      combat.toast = '先把眼前这段剧情走完（可点右上角「跳过当前演出」）';
      combat.toastAge = 4;
      return true;
    }
    const t = CH10_GATE_TELEPORT[id];
    closeCh10Talk();
    chapter.where = t.to;
    enterMap(t.to, { place: t.place });
    return true;
  }
  if (!CH10_MAP_IDS.has(getMapId())) return false;

  switch (id) {
    case 'ch10LightGo':
      doCh10LightAction();
      return true;
    case 'ch10ResumeStory': {
      ch10State.walkToStart = false;
      closeCh10Talk();
      ch10State.autoResumeCp = '';
      if (!ch10State.running) {
        if (chapter.CH10_ending_complete) {
          ch10State.settlement = { routeKey: ch10State.routeKey, ...ENDING_META[ch10State.routeKey] };
        } else if (chapter.CH10_checkpoint_id && chapter.CH10_checkpoint_id !== 'open_1' && chapter.CH10_common_opening) {
          resumeFromCheckpoint(chapter.CH10_checkpoint_id);
        } else {
          startFreshCh10();
        }
      }
      return true;
    }
    case 'ch10InvalidInfo':
      playLines(buildCh10Lines([
        L_simple('narr', '门隙前静得出奇。这一夜你在第九程做的选择还没传到这里——请按 Esc 打开存书，读取第九程完成夜坐选择后的手动存档。'),
      ], FACES), null);
      return true;
    case 'ch10ReopenSettlement':
      if (!ch10State.settlement) ch10State.settlement = { routeKey: ch10State.routeKey, ...ENDING_META[ch10State.routeKey] };
      return true;
    case 'ch10DrillEnding4Love':
      if (!(ch10State.drill || readUrlRouteAny())) return false;
      closeCh10Talk();
      ch10State.drill = true;
      resetCh10Flags(chapter);
      ensureCh10Defaults();
      chapter.CH10_common_opening = true;
      ch10ResetStage();
      ch10State.settlement = null;
      {
        const ctx = { ...readCh10Context(), routeKey: 'ending4' };
        ch10State.routeKey = 'ending4';
        const all = buildFullQueue('ending4', ctx);
        const start = all.findIndex((g) => g.cp === 'e4_5');
        ch10State.queue = all.slice(Math.max(0, start));
        ch10State.idx = 0;
        ch10State.running = true;
        runCurrentStep();
      }
      return true;
    case 'ch10DrillEnding3Betray':
      if (!(ch10State.drill || readUrlRouteAny())) return false;
      closeCh10Talk();
      ch10State.drill = true;
      resetCh10Flags(chapter);
      ensureCh10Defaults();
      chapter.CH10_common_opening = true;
      ch10ResetStage();
      ch10State.settlement = null;
      {
        const ctx = { ...readCh10Context(), routeKey: 'ending3' };
        ch10State.routeKey = 'ending3';
        const all = buildFullQueue('ending3', ctx);
        const start = all.findIndex((g) => g.cp === 'e3_1');
        ch10State.queue = all.slice(Math.max(0, start));
        ch10State.idx = 0;
        ch10State.running = true;
        runCurrentStep();
      }
      return true;
    case 'ch10DrillSkipToEnd':
      if (!(ch10State.drill || readUrlRouteAny())) return false;
      ch10State.drill = true;
      skipToEndingSettlement();
      return true;
    case 'ch10DrillRestart':
      if (!(ch10State.drill || readUrlRouteAny())) return false;
      ch10State.drill = true;
      startFreshCh10();
      return true;
    default:
      return false;
  }
}

export function resetCh10Session() {
  abortActiveCh10Cutscene();
  internalTeleport = false;
  ch10State.routeInvalid = false;
  ch10State.routeKey = '';
  ch10State.autoResumeCp = '';
  // 切图卸载时清理未完结的临时对话与轻交互（保留持久化 chapter 检查点），队列在回到第十章图时按检查点恢复
  if (ch10State.running || ch10State.light) {
    closeCh10Talk();
    ch10State.running = false;
    ch10State.light = null;
    ch10State.activeStep = null;
  }
  ch10State.waitingMap = false;
  ch10State.introDelay = 0;
  lastLoadedSessionKey = '';
}

export function readCh10State() {
  return {
    inited: ch10State.inited,
    routeKey: ch10State.routeKey,
    routeInvalid: ch10State.routeInvalid,
    running: ch10State.running,
    activeCp: ch10State.activeStep?.cp || '',
    idx: ch10State.idx,
    queueLength: ch10State.queue.length,
    light: ch10State.light ? { ...ch10State.light } : null,
    settlement: ch10State.settlement ? { ...ch10State.settlement } : null,
  };
}

export function readCh10Hud() {
  return {
    routeKey: ch10State.routeKey,
    activeCp: ch10State.activeStep?.cp || '',
    running: ch10State.running,
    talkActive: Boolean(story.talkId),
    light: ch10State.light ? { ...ch10State.light, progress: Math.max(0, Math.min(1, ch10State.light.t / ch10State.light.dur)) } : null,
    flashT: ch10Rt.flashT || 0,
    flashColor: ch10Rt.flashColor || '#ffffff',
    settlement: ch10State.settlement ? { ...ch10State.settlement } : null,
    routeInvalid: ch10State.routeInvalid,
    checkpoint: chapter.CH10_checkpoint_id || '',
    walkToStart: Boolean(ch10State.walkToStart),
  };
}

export function readCh10Faces() { return FACES; }

// 模块加载即自注册到懒加载桥
registerCh10Module({
  enterCh10Scene, tickCh10, resetCh10Session, ch10Spots, interactCh10,
  enterFromWellIntoCh10, doCh10LightAction, doCh10LightAuto, skipCh10Current,
  skipToEndingSettlement, startFreshCh10, closeCh10Settlement, readCh10Hud, readCh10State,
});
