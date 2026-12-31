/** 武来进图加载态（DOM  overlay，与 Canvas 内 useProgress 同步） */

import { GAME_PERF } from '../config/perf';

/** 遮罩最短展示（不阻塞玩，只防闪一下）。画面出来之后只短暂停一下再揭开 */
const MIN_VISIBLE_MS = 180;
const ENTER_HOLD_MS = 80;
/** 换一程时章节图最短停留（正常路径等新图首帧信号 markGameLoadCriticalReady 触发，最短满 PLATE_MIN_MS 即收） */
const PLATE_MIN_MS = 1800; // 章节过场图最短停留 1.8 秒，避免本地加载太快一闪而过看不清；局中点跳过仍可立即关闭
const PLATE_HOLD_MS = 200;
/** 切图章节图兜底硬上限：极端首帧不来时按时收盖防黑屏（仍小于旧硬等 1380ms） */
const PLATE_RELEASE_FALLBACK_MS = 950;

/** 首屏阶段进度：只涨不降，不等 SU7 */
const BOOT_PROGRESS = { boot: 8, chunk: 46, canvas: 72 };

let state = {
  /** 是否显示遮罩（由 App 在进入 game 模式时打开） */
  show: false,
  /** drei 是否仍在拉资源 */
  assetsActive: true,
  progress: 0,
  loaded: 0,
  total: 0,
  /** loading | enter | hidden */
  phase: 'hidden',
  /** 资源已 100%（后台，不挡进图） */
  assetsReady: false,
  /** 人/地/怪等核心可玩 */
  criticalReady: false,
  /** 技能着色器预热完成（SkillFxWarmup 上报） */
  warmupDone: false,
  /** 遮罩副文案：预热中等 */
  statusHint: '',
  /** 当前盖着的章节图。同一程不重复盖 */
  plateId: '',
  plateTitle: '',
  plateIndex: '',
  plateSrc: '',
};

const listeners = new Set();
let startedAt = 0;
let finishTimer = null;
let hideTimer = null;
let warmupFallbackTimer = null;
let criticalFallbackTimer = null;
let plateTimer = null;
let plateToken = 0;
/** 第一帧已经画出来过。之后换地图不再等画布，章节图自己收 */
let painted = false;

/** 第一帧一直不来时的兜底，避免遮罩卡死；正常路径是画面出来就关 */
const CRITICAL_FALLBACK_MS = 8000;

function paintBootSplash() {
  if (typeof document === 'undefined') return;
  const root = document.getElementById('boot-splash');
  if (!root) return;
  if (!state.show || state.phase === 'hidden') {
    // 首页背景大图尚未加载完成时由 HomeScreen 暂时 hold 住开屏，避免首页先闪一片黑底
    if (!root.dataset.homeHold) root.remove();
    return;
  }
  const fill = root.querySelector('[data-fill]');
  const text = root.querySelector('[data-text]');
  if (fill) fill.style.width = `${state.progress}%`;
  if (text) {
    text.textContent = state.plateTitle
      || (state.phase === 'enter' ? '进入山中…' : '正在加载场景…');
  }
}

function emit() {
  paintBootSplash();
  listeners.forEach((fn) => fn());
}

function clearTimers() {
  if (finishTimer) clearTimeout(finishTimer);
  if (hideTimer) clearTimeout(hideTimer);
  if (warmupFallbackTimer) clearTimeout(warmupFallbackTimer);
  if (criticalFallbackTimer) clearTimeout(criticalFallbackTimer);
  finishTimer = null;
  hideTimer = null;
  warmupFallbackTimer = null;
  criticalFallbackTimer = null;
}

function clearPlateTimer() {
  if (plateTimer) clearTimeout(plateTimer);
  plateTimer = null;
}

function armCriticalFallback() {
  if (criticalFallbackTimer) return;
  criticalFallbackTimer = setTimeout(() => {
    criticalFallbackTimer = null;
    if (painted || state.criticalReady) {
      markGameLoadCriticalReady();
      return;
    }
    // 首帧一直没画出来（微信弱网下地图/人物模型没下完）：绝不撤遮罩露出黑屏，继续等待 ReportFirstFrame
    state = {
      ...state,
      statusHint: '网络较慢，模型仍在下载中（画面出来自动进入）…',
      progress: Math.max(state.progress, 92),
    };
    emit();
    armCriticalFallback();
  }, CRITICAL_FALLBACK_MS);
}

export function getGameLoadingState() {
  return state;
}

export function subscribeGameLoading(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 进入武来模式 */
export function beginGameLoad() {
  clearTimers();
  startedAt = Date.now();
  state = {
    show: true,
    assetsActive: true,
    progress: BOOT_PROGRESS.boot,
    loaded: 0,
    total: 0,
    phase: 'loading',
    assetsReady: false,
    criticalReady: false,
    warmupDone: true,
    statusHint: '',
    plateId: '',
    plateTitle: '',
    plateIndex: '',
    plateSrc: '',
  };
  armCriticalFallback();
  emit();
}

/**
 * 换到另一程时盖上章节图。同一张图不重复盖。
 * 返回的令牌交给 releaseChapterPlate；0 表示这次没有盖。
 */
export function showChapterPlate(plate) {
  if (!plate || state.plateId === plate.id) return 0;
  plateToken += 1;
  const token = plateToken;
  clearPlateTimer();
  startedAt = Date.now();
  state = {
    ...state,
    show: true,
    phase: 'loading',
    plateId: plate.id,
    plateTitle: plate.title,
    plateIndex: plate.index,
    plateSrc: plate.src,
    progress: Math.max(28, state.phase === 'loading' ? state.progress : 28),
    criticalReady: painted ? false : state.criticalReady,
    statusHint: '',
  };
  armCriticalFallback();
  emit();
  return token;
}

/** 地图模块到了。正常由 GameScene 的 ReportFirstFrame(key=mapId) 在新图首帧画完后调 markGameLoadCriticalReady 立即收；此处计时器仅作防黑屏兜底。 */
export function releaseChapterPlate(token) {
  if (!token || token !== plateToken || !painted) return;
  const minLeft = Math.max(0, PLATE_MIN_MS - (Date.now() - startedAt));
  const wait = Math.max(PLATE_RELEASE_FALLBACK_MS, minLeft);
  clearPlateTimer();
  plateTimer = setTimeout(() => {
    plateTimer = null;
    if (token !== plateToken) return;
    markGameLoadCriticalReady();
  }, wait);
}

/** 首屏阶段：脚本块 / 画布挂上。只涨不降，不代替「第一帧出来再进游戏」。 */
export function noteGameLoadStage(stage) {
  const next = BOOT_PROGRESS[stage];
  if (!next || !state.show || state.phase !== 'loading' || state.progress >= next) return;
  state = { ...state, progress: next };
  emit();
}

/** 用户点遮罩或等不及时立即进图 */
export function dismissGameLoadOverlay() {
  if (state.phase !== 'loading' || !state.show) return;
  // 首帧已经画出来过（局中切图盖章节牌）时点了就立即进；首次进图背后还是空画布时绝不撤遮罩露黑屏
  if (painted || state.criticalReady) {
    markGameLoadCriticalReady();
    return;
  }
  state = {
    ...state,
    progress: Math.max(state.progress, 88),
    statusHint: '首次进图模型较大，正在加急加载，画面一出立即进入…',
  };
  emit();
}

/** 离开武来或强制结束 */
export function resetGameLoad() {
  clearTimers();
  clearPlateTimer();
  plateToken += 1;
  painted = false;
  state = {
    ...state,
    show: false,
    phase: 'hidden',
    assetsActive: false,
    assetsReady: false,
    criticalReady: false,
    warmupDone: false,
    statusHint: '',
    plateId: '',
    plateTitle: '',
    plateIndex: '',
    plateSrc: '',
  };
  emit();
}

/** 核心场景就绪（GameCriticalReady）— 允许关遮罩进图 */
export function markGameLoadCriticalReady() {
  if (state.criticalReady) return;
  painted = true;
  state = {
    ...state,
    criticalReady: true,
    warmupDone: true,
    statusHint: '',
    progress: 100,
  };
  emit();
  tryScheduleFinish();
}

/** Canvas 内上报 useProgress */
export function updateGameLoadAssets({ active, progress, loaded, total }) {
  if (!state.show || state.phase === 'hidden') return;
  const reported = Math.min(100, Math.round(progress));
  state = {
    ...state,
    assetsActive: active,
    // 没有在拉的资源时保留首屏阶段进度，避免被 0 盖掉
    progress: total > 0 ? Math.max(state.progress, reported) : state.progress,
    loaded,
    total,
  };
  emit();
  if (!active && progress >= 100) {
    state = { ...state, assetsReady: true };
    emit();
    if (GAME_PERF.gateLoadingOnSkillWarmup) armWarmupFallback();
  }
}

/** SkillFxWarmup 开始 */
export function markGameLoadWarmupStarted() {
  if (!state.show || state.phase !== 'loading') return;
  state = { ...state, statusHint: '预热战斗特效…' };
  emit();
}

/** SkillFxWarmup 结束（成功或放弃） */
export function completeGameLoadWarmup() {
  if (state.warmupDone) return;
  state = { ...state, warmupDone: true, statusHint: '' };
  emit();
  tryScheduleFinish();
}

function armWarmupFallback() {
  if (warmupFallbackTimer) return;
  warmupFallbackTimer = setTimeout(() => {
    warmupFallbackTimer = null;
    if (!state.warmupDone && state.show && state.phase === 'loading') {
      state = { ...state, warmupDone: true, statusHint: '' };
      emit();
      tryScheduleFinish();
    }
  }, GAME_PERF.skillWarmupTimeoutMs);
}

function tryScheduleFinish() {
  if (state.phase !== 'loading') return;
  if (!state.criticalReady) return;
  if (GAME_PERF.gateLoadingOnSkillWarmup && !state.warmupDone) return;
  scheduleFinish();
}

function scheduleFinish() {
  if (state.phase !== 'loading') return;
  const elapsed = Date.now() - startedAt;
  const min = state.plateSrc ? PLATE_MIN_MS : MIN_VISIBLE_MS;
  const delay = Math.max(0, min - elapsed);
  clearTimers();
  finishTimer = setTimeout(() => {
    state = { ...state, phase: 'enter', progress: 100, statusHint: '' };
    emit();
    hideTimer = setTimeout(() => {
      state = { ...state, phase: 'hidden', show: false };
      emit();
    }, state.plateSrc ? PLATE_HOLD_MS : ENTER_HOLD_MS);
  }, delay);
}
