import { setDialogueInputGuard, story } from './storyStore';

/**
 * 御剑飞行段覆盖层状态（只负责飞行段的显隐与结束通知；落地 K01/K02 交给现有 cutsceneStore，尾段交给 storyStore.playLines）。
 * 纯 JS 可单测；所有结束/跳过出口只触发一次回调，防双击或视频 onEnded/onError 并发重入。
 */

export const flightOverlay = {
  active: false,
  mode: 'montage', // 'montage' | 'video-ai' | 'video-local' | 'video'
  token: 0,
  rev: 0,
};

const listeners = new Set();
let pendingDone = null;
let finished = false;

function emit() {
  flightOverlay.rev += 1;
  for (const fn of listeners) fn();
}

export function subscribeFlightOverlay(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function holdTalk(on) {
  if (on) {
    story.talkId = '__cutscene__';
    story.text = '';
    story.speaker = '';
    story.portrait = '';
    story.choices = null;
    story.marks = null;
    story.aside = '';
    story.queue = [];
    story.after = null;
    story.promptId = '';
    story.promptLabel = '';
    story.rev += 1;
    setDialogueInputGuard(() => flightOverlay.active);
  } else {
    setDialogueInputGuard(null);
    if (story.talkId === '__cutscene__') {
      story.talkId = '';
      story.rev += 1;
    }
  }
}

export function startFlightOverlay(mode = 'montage') {
  pendingDone = null;
  finished = false;
  flightOverlay.active = true;
  flightOverlay.mode = mode;
  flightOverlay.token += 1;
  holdTalk(true);
  emit();
  return flightOverlay.token;
}

/** 结束飞行段；返回是否为本次有效结束（防重入）。 */
export function finishFlightOverlay(result = { action: 'cards' }) {
  if (!flightOverlay.active || finished) return false;
  finished = true;
  flightOverlay.active = false;
  const cb = pendingDone;
  pendingDone = null;
  holdTalk(false);
  emit();
  try { cb?.(result); } catch (err) { console.error('[escort-flight] onDone error', err); }
  return true;
}

/** 注册本次飞行结束回调（由 daozhiEscortSequence 在 startFlightOverlay 后立即调用）。 */
export function bindFlightDone(cb) {
  pendingDone = typeof cb === 'function' ? cb : null;
}

/** 视频文件缺失/解码失败时原地切换为蒙太奇播放（不重置已计时以外的状态）。 */
export function switchFlightOverlayMode(mode) {
  if (!flightOverlay.active) return false;
  flightOverlay.mode = mode;
  emit();
  return true;
}

export function forceStopFlightOverlay() {
  if (!flightOverlay.active) return;
  pendingDone = null;
  finished = true;
  flightOverlay.active = false;
  holdTalk(false);
  emit();
}
