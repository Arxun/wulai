import { castById } from './cast';
import { world } from '../stores/combatStore';

/**
 * 剧情对话。走近谁、说到哪一句，都不走 React。
 * text 有值时，是章节脚本在说话；否则沿用人物身上的 lines。
 */
export const story = {
  rev: 0,
  nearId: '',
  talkId: '',
  line: 0,
  heard: {},
  greeted: {},
  text: '',
  speaker: '',
  portrait: '',
  choices: null,
  marks: null,
  aside: '',
  scriptId: '',
  queue: [],
  after: null,
  promptId: '',
  promptLabel: '',
};

let onReset = null;
let onChoose = null;
let onFx = null;
let customChoose = null;
let inputGuard = null;

/** 外部演出（如 CG 过场）注册输入拦截：返回 true 时忽略 advanceTalk / choose / closeTalk。 */
export function setDialogueInputGuard(fn) {
  inputGuard = typeof fn === 'function' ? fn : null;
}

export function onStoryReset(fn) {
  onReset = fn;
}

export function onStoryChoose(fn) {
  onChoose = fn;
}

/** 章节自定义选项拦截（懒加载章节用，如第九程《抉择》）；返回 true 表示已消费。 */
export function setCustomChoose(fn) {
  customChoose = typeof fn === 'function' ? fn : null;
}

/** 一句台词上带着 fx 时，开口的这一刻叫一声。 */
export function onStoryFx(fn) {
  onFx = fn;
}

export function resetStory() {
  story.rev = 0;
  story.nearId = '';
  story.talkId = '';
  story.line = 0;
  story.heard = {};
  story.greeted = {};
  story.text = '';
  story.speaker = '';
  story.portrait = '';
  story.choices = null;
  story.marks = null;
  story.aside = '';
  story.scriptId = '';
  story.queue = [];
  story.after = null;
  story.promptId = '';
  story.promptLabel = '';
  world.storyCamFocus = null;
  onReset?.();
}

function showLine(line, choices) {
  story.talkId = line.id || 'narr';
  story.speaker = line.name || '';
  story.portrait = line.portrait || '';
  story.text = line.text || '';
  story.marks = line.marks || null;
  story.aside = line.aside || '';
  story.scriptId = line.scriptId || '';
  story.choices = choices;
  if (line.fx) onFx?.(line.fx, line);
}

function touch() {
  story.rev += 1;
  // 对话结束（含自然播完、Esc/closeTalk、closeTalkForce）同步清掉剧情戏台镜头焦点，立即归还玩家跟随镜头
  if (!story.talkId) world.storyCamFocus = null;
}

export function activeLines(id = story.talkId) {
  const npc = castById(id);
  if (!npc) return [];
  return story.heard[id] ? npc.again : npc.lines;
}

export function openTalk(id) {
  if (!castById(id) || story.talkId) return false;
  story.talkId = id;
  story.line = 0;
  story.text = '';
  story.choices = null;
  story.marks = null;
  story.aside = '';
  story.scriptId = '';
  story.queue = [];
  touch();
  return true;
}

export function playLines(lines, after) {
  if (!lines.length) return;
  story.queue = lines.slice(1);
  const first = lines[0];
  showLine(first, story.queue.length ? null : first.choices || null);
  story.after = after || null;
  story.line = 0;
  touch();
}

/** 下一句。这段说完就关上。选项还在时，不往下跳。 */
export function advanceTalk() {
  if (inputGuard?.()) return false;
  if (!story.talkId) return false;
  if (story.choices) return false;
  if (story.text) {
    if (story.queue.length) {
      const next = story.queue.shift();
      showLine(next, story.queue.length ? null : next.choices || null);
      touch();
      return true;
    }
    const after = story.after;
    story.talkId = '';
    story.text = '';
    story.speaker = '';
    story.portrait = '';
    story.choices = null;
    story.marks = null;
    story.aside = '';
    story.scriptId = '';
    story.after = null;
    story.queue = [];
    touch();
    after?.();
    return false;
  }
  const lines = activeLines();
  if (story.line + 1 >= lines.length) {
    story.heard[story.talkId] = true;
    story.talkId = '';
    story.line = 0;
    touch();
    return false;
  }
  story.line += 1;
  touch();
  return true;
}

export function choose(id) {
  if (inputGuard?.()) return false;
  // 合并桶按钮除自身 id 外带有 choiceIds（桶内被合并的原选项 id）：外部按原选项 id 点选时同样路由到该桶
  const hit = story.choices?.find((c) => c.id === id)
    || story.choices?.find((c) => Array.isArray(c.choiceIds) && c.choiceIds.includes(id));
  if (!hit) return false;
  const targetId = hit.id;
  if (customChoose && customChoose(targetId)) return true;
  story.choices = null;
  touch();
  onChoose?.(targetId);
  return true;
}

export function closeTalk() {
  if (inputGuard?.()) return;
  if (!story.talkId) return;
  if (story.text) return;
  story.talkId = '';
  story.line = 0;
  story.text = '';
  story.choices = null;
  story.queue = [];
  story.after = null;
  touch();
}

export function closeTalkForce() {
  story.talkId = '';
  story.text = '';
  story.line = 0;
  story.speaker = '';
  story.portrait = '';
  story.choices = null;
  story.marks = null;
  story.aside = '';
  story.queue = [];
  story.after = null;
  touch();
}

export function setPrompt(id, label) {
  if (story.promptId === id && story.promptLabel === label) return;
  story.promptId = id;
  story.promptLabel = label;
  touch();
}

export function currentLine() {
  if (!story.talkId) return null;
  if (story.text) {
    return {
      name: story.speaker,
      text: story.text,
      portrait: story.portrait,
      choices: story.choices,
      marks: story.marks,
      aside: story.aside,
    };
  }
  const npc = castById(story.talkId);
  const lines = activeLines();
  const line = lines[story.line];
  if (!npc || !line) return null;
  return { name: npc.name, text: line.text, portrait: npc.portrait || '', choices: null };
}
