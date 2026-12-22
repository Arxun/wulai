/**
 * 剧情过场的画面遮罩。不配乐，只靠黑场、雾白和一行字把夜和寅时、散雾接上。
 */

const listeners = new Set();

export const storyFade = {
  kind: '',
  text: '',
  age: 0,
  dur: 1.8,
  hold: 0.35,
};

function emit() {
  for (const fn of listeners) fn();
}

export function subscribeStoryFade(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function playStoryFade(kind, text = '', dur = 1.8) {
  storyFade.kind = kind || 'night';
  storyFade.text = text;
  storyFade.age = 0;
  storyFade.dur = dur;
  storyFade.hold = 0.35;
  emit();
}

export function clearStoryFade() {
  storyFade.kind = '';
  storyFade.text = '';
  storyFade.age = 0;
  emit();
}

export function tickStoryFade(dt) {
  if (!storyFade.kind) return;
  storyFade.age += dt;
  if (storyFade.age >= storyFade.dur) clearStoryFade();
  else emit();
}

/** 0 到 1 再到 0 的遮罩强度。 */
export function storyFadeAmount() {
  if (!storyFade.kind) return 0;
  const t = storyFade.age / Math.max(0.2, storyFade.dur);
  if (t < 0.28) return t / 0.28;
  if (t > 0.72) return Math.max(0, (1 - t) / 0.28);
  return 1;
}
