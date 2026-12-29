/**
 * 新手出半山居弹窗教学的轻量状态机（纯 JS，不反向依赖 chapter1，避免循环引用）。
 * - chapter1.leaveInn 首次出半山居时写 chapter.picked.tutorialOutInnSeen 持久化旗标并调 requestOutInnTutorial()；
 * - 等山道开场对白和选项全部结束、且没有别的菜单占着暂停时，才自动弹出教学卡，不打断剧情；
 * - 弹窗期间置 world.paused = true（怪物与玩家都不动），关闭时恢复原暂停状态。
 */
import { story } from '../story/storyStore';
import { world } from '../stores/combatStore';

export const tutorialState = {
  pending: false,
  open: false,
  rev: 0,
};

const listeners = new Set();

function emit() {
  tutorialState.rev += 1;
  for (const fn of listeners) fn();
}

export function subscribeTutorial(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function requestOutInnTutorial() {
  tutorialState.pending = true;
  emit();
}

export function openTutorialNow() {
  tutorialState.pending = false;
  tutorialState.open = true;
  emit();
}

export function closeTutorial() {
  tutorialState.open = false;
  tutorialState.pending = false;
  emit();
}

/** 由 TutorialModal 定时调用：对白/选项/其它暂停菜单结束后自动补弹教学。 */
export function tickTutorialPending() {
  if (!tutorialState.pending || tutorialState.open) return false;
  if (story.talkId || story.choices || world.paused) return false;
  tutorialState.pending = false;
  tutorialState.open = true;
  emit();
  return true;
}
