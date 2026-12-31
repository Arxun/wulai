/**
 * 地图切换过场图牌状态机（纯 JS，无 React / Three 依赖，可在 vitest 直接驱动）。
 *
 * 目标（用户拍板 2026-12-31）：
 * - 每次地图出入口切图（同章内小路也包含）都盖一张过场图牌：第 N 章 + 章节名 + 目的地地图名，背景沿用该章原有章节图；
 * - 新地图真正首帧画出后才进入收尾，最短展示约 1.15s 让玩家看清字，随后平滑淡出并卸载 DOM；
 * - 纯视觉 pointer-events:none，绝不拦截鼠标点击，绝不出现「透明图牌挡住玩家点不动」；
 * - 4.2s 硬兜底超时：无论模块加载慢、首帧信号丢失或任何异常，必定自动淡出并卸载，绝不卡死在过场图；
 * - 快速连续切图用 token 隔离，旧定时器全部作废，只有最后一次切图控制收尾。
 */

import { plateForMap } from '../story/chapterPlates';

export const MAP_PLATE_TIMING = Object.freeze({
  fadeInMs: 240,
  minHoldMs: 1150,     // 从亮起开始计的最短总展示时间（淡入 240ms + 稳定可读约 0.9s）
  fadeOutMs: 340,      // 淡出动画时长，过后彻底卸载 DOM
  hardTimeoutMs: 4200, // 硬兜底：任何情况超此时限必须开始淡出
});

const CN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export function chapterOrdinalLabel(plateId) {
  const m = /^ch(\d+)$/.exec(plateId || '');
  const n = m ? Number(m[1]) : 0;
  if (n >= 1 && n <= 10) return `第${CN_NUMS[n - 1]}章`;
  return '';
}

let state = {
  show: false,
  leaving: false,
  token: 0,
  mapId: '',
  chapterLabel: '',
  title: '',
  mapLabel: '',
  src: '',
};

const listeners = new Set();
let beginAt = 0;
let finishTimer = null;
let hideTimer = null;
let hardTimer = null;
let scheduledToken = 0;

function emit() {
  for (const fn of listeners) fn();
}

function clearAllTimers() {
  if (finishTimer) clearTimeout(finishTimer);
  if (hideTimer) clearTimeout(hideTimer);
  if (hardTimer) clearTimeout(hardTimer);
  finishTimer = null;
  hideTimer = null;
  hardTimer = null;
}

export function getMapPlateState() {
  return state;
}

export function subscribeMapPlate(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function startFadeOut(token) {
  if (token !== state.token || !state.show || state.leaving) return;
  if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
  if (hardTimer) { clearTimeout(hardTimer); hardTimer = null; }
  state = { ...state, leaving: true };
  emit();
  hideTimer = setTimeout(() => {
    hideTimer = null;
    if (token !== state.token) return;
    state = { ...state, show: false, leaving: false };
    emit();
  }, MAP_PLATE_TIMING.fadeOutMs + 40);
}

/** 某次 enterMap 开始时立即盖图牌（同章内切图也照常盖）。mapLabel 由调用方从 MAPS[id].label 传入，避免循环依赖。 */
export function beginMapTransition(mapId, mapLabel = '') {
  const plate = plateForMap(mapId);
  clearAllTimers();
  const token = state.token + 1;
  scheduledToken = 0;
  beginAt = Date.now();
  state = {
    show: true,
    leaving: false,
    token,
    mapId,
    chapterLabel: plate ? chapterOrdinalLabel(plate.id) : '',
    title: plate?.title || '武来·请山',
    mapLabel: mapLabel || mapId || '',
    src: plate?.src || '',
  };
  emit();

  // 硬兜底：极端情况下首帧信号不来或模块加载卡慢，4.2s 也必须开始淡出，绝不卡死在过场图
  hardTimer = setTimeout(() => {
    hardTimer = null;
    startFadeOut(token);
  }, MAP_PLATE_TIMING.hardTimeoutMs);

  // 若切到同一张图（原地刷新 enterMap 同 mapId）不需要等完整新首帧，模块就绪后同样能收（由首帧回调或兜底驱动）
  return token;
}

/** 新地图第一帧真正渲染出来时调用（GameScene 的 ReportFirstFrame 每次切图都会重新挂载并触发）。 */
export function notifyMapFirstFrameRendered() {
  if (!state.show || state.leaving) return;
  const token = state.token;
  if (scheduledToken === token) return;
  scheduledToken = token;
  const elapsed = Date.now() - beginAt;
  const delay = Math.max(0, MAP_PLATE_TIMING.minHoldMs - elapsed);
  finishTimer = setTimeout(() => {
    finishTimer = null;
    startFadeOut(token);
  }, delay);
}

/** 测试或异常强制立即收起（不走延迟）。 */
export function resetMapPlateForTests() {
  clearAllTimers();
  scheduledToken = 0;
  state = { ...state, show: false, leaving: false, token: state.token + 1 };
  emit();
}
