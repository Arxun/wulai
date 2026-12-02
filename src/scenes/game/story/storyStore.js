import { castById } from './cast';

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
  queue: [],
  after: null,
  promptId: '',
  promptLabel: '',
};

let onReset = null;
let onChoose = null;

export function onStoryReset(fn) {
  onReset = fn;
}

export function onStoryChoose(fn) {
  onChoose = fn;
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
  story.queue = [];
  story.after = null;
  story.promptId = '';
  story.promptLabel = '';
  onReset?.();
}

function touch() {
  story.rev += 1;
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
  story.queue = [];
  touch();
  return true;
}

export function playLines(lines, after) {
  if (!lines.length) return;
  story.queue = lines.slice(1);
  const first = lines[0];
  story.talkId = first.id || 'narr';
  story.speaker = first.name || '';
  story.portrait = first.portrait || '';
  story.text = first.text;
  story.choices = story.queue.length ? null : first.choices || null;
  story.after = after || null;
  story.line = 0;
  touch();
}

/** 下一句。这段说完就关上。选项还在时，不往下跳。 */
export function advanceTalk() {
  if (!story.talkId) return false;
  if (story.choices) return false;
  if (story.text) {
    if (story.queue.length) {
      const next = story.queue.shift();
      story.talkId = next.id || story.talkId;
      story.speaker = next.name || '';
      story.portrait = next.portrait || '';
      story.text = next.text;
      story.choices = story.queue.length ? null : next.choices || null;
      touch();
      return true;
    }
    const after = story.after;
    story.talkId = '';
    story.text = '';
    story.speaker = '';
    story.portrait = '';
    story.choices = null;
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
  if (!story.choices?.some((c) => c.id === id)) return false;
  story.choices = null;
  touch();
  onChoose?.(id);
  return true;
}

export function closeTalk() {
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
    };
  }
  const npc = castById(story.talkId);
  const lines = activeLines();
  const line = lines[story.line];
  if (!npc || !line) return null;
  return { name: npc.name, text: line.text, portrait: npc.portrait || '', choices: null };
}
