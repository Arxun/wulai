import { setDialogueInputGuard, story } from './storyStore';

/**
 * PPT 式 CG 过场播放状态（纯 JS，可直接在 vitest 测顺序推进/跳过/回调，不依赖 DOM）。
 *
 * 播放期间用 story.talkId = '__cutscene__' 让 Player 停下走位与出招（Player 只认 story.talkId 非空），
 * 同时注册 dialogueInputGuard 拦截 advanceTalk / choose / closeTalk，防止空格与 Esc 误触原对话系统。
 * 纯画面无音频：不创建 audio，不调用任何音效接口。
 */

export const cutscene = {
  active: false,
  id: '',
  title: '',
  slides: [],
  slideIndex: 0,
  lineIndex: 0,
  rev: 0,
  onDone: null,
  force: false,
};

const listeners = new Set();
let lastEndedAt = 0;

/** 刚结束 CG 的一小段时间内忽略同一次 Esc 冒泡（防止跳过过场顺手把系统菜单打开）。 */
export function cutsceneJustEnded() {
  return Date.now() - lastEndedAt < 220;
}

function emit() {
  for (const fn of listeners) fn();
}

export function subscribeCutscene(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function holdPlayerTalk(on) {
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
  } else if (story.talkId === '__cutscene__') {
    story.talkId = '';
    story.choices = null;
  }
  story.rev += 1;
}

/**
 * 开始播放一场 CG。
 * slides: [{ src, file, motion, lines: [{ name, text, portrait, marks }] }]
 * 返回 true 表示确实进入了 CG；返回 false 表示无可用分镜（调用方应回退普通对白）。
 */
/** 当前槽位首次进入时触发可选 onEnter 钩子（用于在指定图卡出现时发道具等精确时序动作；回调须自行幂等）。 */
function fireSlideEnter() {
  const slide = cutscene.slides[cutscene.slideIndex];
  if (slide && typeof slide.onEnter === 'function') {
    try { slide.onEnter(); } catch (err) { console.error('[cutscene] slide onEnter error', err); }
  }
}

export function startCutscene({ id = 'cg', title = '', slides = [], onDone = null, force = false } = {}) {
  if (cutscene.active) return false;
  const clean = (slides || []).filter((s) => s && s.lines?.length && (force || s.src));
  if (!clean.length) return false;

  cutscene.active = true;
  cutscene.id = id;
  cutscene.title = title;
  cutscene.slides = clean;
  cutscene.slideIndex = 0;
  cutscene.lineIndex = 0;
  cutscene.onDone = onDone;
  cutscene.force = force;
  cutscene.rev += 1;

  setDialogueInputGuard(() => cutscene.active);
  holdPlayerTalk(true);
  emit();
  fireSlideEnter();
  return true;
}

export function cutsceneView() {
  if (!cutscene.active) return { active: false, rev: cutscene.rev };
  const slide = cutscene.slides[cutscene.slideIndex];
  const lines = slide?.lines || [];
  return {
    active: true,
    id: cutscene.id,
    title: cutscene.title,
    rev: cutscene.rev,
    src: slide?.src || '',
    file: slide?.file || '',
    motion: slide?.motion || 'zoomIn',
    prompt: slide?.prompt || '',
    slideIndex: cutscene.slideIndex,
    slideCount: cutscene.slides.length,
    lineIndex: cutscene.lineIndex,
    lineCount: lines.length,
    line: lines[cutscene.lineIndex] || lines[0] || { name: '', text: '', portrait: '', marks: null },
  };
}

/** 点击 / 空格：同一张图先把字幕往后翻，字幕翻完再切下一张，最后一张翻完触发结束回调。 */
export function advanceCutscene() {
  if (!cutscene.active) return false;
  const slide = cutscene.slides[cutscene.slideIndex];
  if (cutscene.lineIndex + 1 < (slide?.lines?.length || 0)) {
    cutscene.lineIndex += 1;
    cutscene.rev += 1;
    emit();
    return true;
  }
  if (cutscene.slideIndex + 1 < cutscene.slides.length) {
    cutscene.slideIndex += 1;
    cutscene.lineIndex = 0;
    cutscene.rev += 1;
    emit();
    fireSlideEnter();
    return true;
  }
  return finishCutscene();
}

/** 单张图片加载失败时跳到下一槽位（不受槽位内多句字幕影响）；已是最后一张则整场结束并触发回调。 */
export function skipCutsceneSlide() {
  if (!cutscene.active) return false;
  if (cutscene.slideIndex + 1 < cutscene.slides.length) {
    cutscene.slideIndex += 1;
    cutscene.lineIndex = 0;
    cutscene.rev += 1;
    emit();
    return true;
  }
  return finishCutscene();
}

/** 跳过整场（或读图失败兜底）：照样释放锁并执行 onDone，剧情绝不会卡住或丢后续。 */
export function skipCutscene() {
  return finishCutscene();
}

/** 静默中止当前 CG（绝不执行 onDone）：仅供读档/强制重置清场使用，防止旧档 onDone 闭包写进新档。 */
export function abortCutscene() {
  if (!cutscene.active) return false;
  lastEndedAt = Date.now();
  cutscene.active = false;
  cutscene.slides = [];
  cutscene.slideIndex = 0;
  cutscene.lineIndex = 0;
  cutscene.onDone = null;
  cutscene.rev += 1;
  setDialogueInputGuard(null);
  holdPlayerTalk(false);
  emit();
  return true;
}

export function finishCutscene() {
  if (!cutscene.active) return false;
  const done = cutscene.onDone;
  lastEndedAt = Date.now();
  cutscene.active = false;
  cutscene.slides = [];
  cutscene.slideIndex = 0;
  cutscene.lineIndex = 0;
  cutscene.onDone = null;
  cutscene.rev += 1;
  setDialogueInputGuard(null);
  holdPlayerTalk(false);
  emit();
  try {
    done?.();
  } catch (err) {
    console.error('[cutscene] onDone 执行出错', err);
  }
  return true;
}
