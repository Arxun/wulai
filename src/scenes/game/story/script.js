import { publicUrl } from '../../../lib/publicUrl';
import { STORY_FX } from '../fx/storyFxCatalog';
import { STORY_ANCHOR_NAMES } from '../maps/anchors';
import { giveRelic, hasRelic, RELICS, takeRelic } from './relics';
import ch1 from './lines/ch1.json';
import ch2 from './lines/ch2.json';
import ch3 from './lines/ch3.json';
import ch4 from './lines/ch4.json';
import ch7 from './lines/ch7.json';
import { playLines, story } from './storyStore';

/**
 * 台词按场记在 story/lines/chN.json，不挂在人物身上。
 * 一句上的 speaker 只说明这句是谁的嘴。旁白的 speaker 是 narr。
 *
 * 会生效的字段：next、when、choices、set、give、beat、marks、aside、fx。
 * camera、present、once 先记在句上，播放器先不演。
 * set / give 在这一串开始时落下。没有选项时，beat 等这一串说完再生效；
 * 停在选项上的那一串，beat 在开口时就生效。
 * fx 在这一句开口的那一刻生效：先按 at 找到落点。有 from 时，那是光从哪儿来。
 */

const SPEAKERS = {
  narr: { id: 'narr', name: '', portrait: '' },
  wanning: { id: 'wanning', name: '晚宁', portrait: publicUrl('/portraits/wanning/wanning.jpg') },
  qingwu: { id: 'qingwu', name: '青芜', portrait: publicUrl('/portraits/qingwu/qingwu.jpg') },
  envoy: { id: 'envoy', name: '仙使', portrait: publicUrl('/portraits/envoy/envoy.jpg') },
  elder: { id: 'elder', name: '老村长', portrait: publicUrl('/portraits/villager/elder.jpg') },
  villager: { id: 'villager', name: '门里的人', portrait: '' },
  asang: { id: 'asang', name: '阿桑', portrait: publicUrl('/portraits/asang/asang.jpg') },
  xiaoman: { id: 'xiaoman', name: '小满', portrait: publicUrl('/portraits/xiaoman/xiaoman.jpg') },
  beanwife: { id: 'beanwife', name: '剥豆的老妇', portrait: publicUrl('/portraits/beanwife/beanwife.jpg') },
  stoneAlley: { id: 'stoneAlley', name: '石脚村民', portrait: publicUrl('/portraits/stonealley/stonealley.jpg') },
  stoneSlope: { id: 'stoneSlope', name: '石脚村民', portrait: publicUrl('/portraits/stoneslope/stoneslope.jpg') },
  guest: { id: 'guest', name: '石阶滞影·旧客', portrait: publicUrl('/portraits/guest/guest.jpg') },
  spirit: { id: 'spirit', name: '旧客', portrait: publicUrl('/portraits/guest/guest.jpg') },
  xie: { id: 'xie', name: '谢孤鸿', portrait: publicUrl('/portraits/xie/xie.jpg') },
  zhou: { id: 'zhou', name: '货郎老周', portrait: publicUrl('/portraits/zhou/zhou.jpg') },
  qin: { id: 'qin', name: '守松人老秦', portrait: publicUrl('/portraits/qin/qin.jpg') },
  xiaowu: { id: 'xiaowu', name: '小武', portrait: '' },
  wanshu: { id: 'wanshu', name: '晚姝', portrait: publicUrl('/portraits/wanshu/wanshu.jpg') },
  shiliu: { id: 'shiliu', name: '石六', portrait: publicUrl('/portraits/stonealley/stonealley.jpg') },
  laozao: { id: 'laozao', name: '老灶', portrait: publicUrl('/portraits/villager/elder.jpg') },
};

export const FLAG_KEYS = ['fork', 'greet', 'soup', 'earring', 'letter', 'letterPut', 'riceOnGround', 'metQing', 'metDoor', 'metYard', 'metTruth', 'metAsang', 'metXiaoman', 'sideDoors', 'sideShoes', 'sideKite', 'needleTaken', 'coldRice', 'caught', 'woke', 'zhouMet', 'zhouSalt', 'zhouOil', 'zhouDone', 'zhouPass', 'qinMet', 'qinStele', 'qinDone', 'steleSeen', 'songFog', 'mistUsed', 'songWraith', 'songVine', 'songBug', 'songGuestMet', 'songAfterXie', 'songWanAfter', 'songNorth', 'xieGone', 'xieSpar', 'innAskAlone', 'innAskWindow', 'innAskMountain', 'songWanAskTog', 'songWanAskAlone', 'songWanAskFog', 'songWanAskWraith', 'songWanAskQin', 'songWanAskGuest', 'askLook', 'askWind1', 'askWind2', 'askWind3', 'sideWind', 'askStele', 'askStone', 'askDeck', 'askFront', 'askVow', 'askHeard', 'askCost', 'askDown', 'ch7Entered', 'ch7SawStreet', 'ch7MetWanshu', 'ch7SistersTalked', 'ch7FoodRested', 'ch7RiceSentOff', 'ch7GateWarned', 'ch7GotScore', 'ch7StoveOpen', 'ch7StoveWood', 'ch7StoveFire', 'ch7StoveDone', 'ch7ShiliuOpen', 'ch7ShiliuLamp', 'ch7ShiliuP1', 'ch7ShiliuP2', 'ch7ShiliuLast'];

const book = { lines: [...ch1.lines, ...ch2.lines, ...ch3.lines, ...ch4.lines, ...ch7.lines] };
const KINDS = new Set(['say', 'narr', 'aside']);
const MARK_TYPES = new Set(['name', 'item', 'key']);

const LINES = Object.fromEntries(book.lines.map((line) => [line.id, line]));

let stateOf = () => ({});

export function bindScriptState(getState) {
  stateOf = getState;
}

function allowed(line) {
  const when = line.when;
  if (!when) return true;
  const state = stateOf();
  if (when.fork != null && state.fork !== when.fork) return false;
  if (when.forkNot != null && state.fork === when.forkNot) return false;
  if (when.flag != null && !state[when.flag]) return false;
  if (when.flagNot != null && state[when.flagNot]) return false;
  if (when.relic != null && !hasRelic(when.relic)) return false;
  if (when.relicNot != null && hasRelic(when.relicNot)) return false;
  return true;
}

function collect(startId) {
  const out = [];
  const seen = new Set();
  let id = startId;
  while (id && !seen.has(id)) {
    seen.add(id);
    const line = LINES[id];
    if (!line) break;
    if (!allowed(line)) {
      id = line.next;
      continue;
    }
    out.push(line);
    if (line.choices) break;
    id = line.next;
  }
  return out;
}

function applyEffects(chain) {
  const state = stateOf();
  for (const line of chain) {
    if (line.set) {
      for (const key of FLAG_KEYS) {
        if (Object.prototype.hasOwnProperty.call(line.set, key)) state[key] = line.set[key];
      }
    }
    if (line.take) {
      for (const id of line.take) takeRelic(id);
    }
    if (line.give) {
      for (const id of line.give) giveRelic(id);
    }
  }
}

function applyBeat(chain, when) {
  const beat = [...chain].reverse().find((line) => line.beat)?.beat;
  if (!beat) return;
  const choice = !!chain[chain.length - 1].choices;
  if ((when === 'start' && choice) || (when === 'end' && !choice)) stateOf().beat = beat;
}

function toBubble(line) {
  const speaker = SPEAKERS[line.speaker] || SPEAKERS.narr;
  const bubble = {
    id: speaker.id,
    name: speaker.name,
    portrait: speaker.portrait,
    text: line.text,
    marks: line.marks || null,
    aside: line.aside || '',
    scriptId: line.id,
    fx: line.fx || null,
  };
  if (line.choices) {
    bubble.choices = line.choices
      .filter((choice) => allowed({ when: choice.when }))
      .map((choice) => ({ id: choice.id, label: choice.label }));
  }
  return bubble;
}

export function playScript(startId, after) {
  const chain = collect(startId);
  if (!chain.length) {
    after?.();
    return;
  }
  applyEffects(chain);
  applyBeat(chain, 'start');
  playLines(chain.map(toBubble), () => {
    applyBeat(chain, 'end');
    after?.();
  });
}

export function playChoice(choiceId) {
  const line = LINES[story.scriptId];
  const choice = line?.choices?.find((item) => item.id === choiceId);
  if (!choice?.next) return false;
  playScript(choice.next);
  return true;
}

export function checkScript(source = book, relicIds = Object.keys(RELICS)) {
  const errors = [];
  const ids = new Set();
  for (const line of source.lines) {
    if (!line.id || ids.has(line.id)) errors.push(`重复或空的句号 ${line.id}`);
    ids.add(line.id);
  }
  for (const line of source.lines) {
    if (!line.scene) errors.push(`${line.id} 没有场`);
    if (!KINDS.has(line.kind)) errors.push(`${line.id} 的 kind 不认识`);
    if (!SPEAKERS[line.speaker]) errors.push(`${line.id} 的说话人不认识`);
    if (!line.text) errors.push(`${line.id} 没有正文`);
    if (line.next && !ids.has(line.next)) errors.push(`${line.id} 的下一句不在`);
    if (line.beat != null && !line.beat) errors.push(`${line.id} 的节拍是空的`);
    if (line.set) {
      for (const key of Object.keys(line.set)) {
        if (!FLAG_KEYS.includes(key)) errors.push(`${line.id} 写下了不认识的旗标 ${key}`);
      }
    }
    if (line.give) {
      for (const id of line.give) {
        if (!relicIds.includes(id)) errors.push(`${line.id} 发放了不认识的道具 ${id}`);
      }
    }
    if (line.take) {
      for (const id of line.take) {
        if (!relicIds.includes(id)) errors.push(`${line.id} 收走了不认识的道具 ${id}`);
      }
    }
    if (line.when) {
      const known = ['fork', 'forkNot', 'flag', 'flagNot', 'relic', 'relicNot'];
      for (const key of Object.keys(line.when)) {
        if (!known.includes(key)) errors.push(`${line.id} 的条件不认识`);
      }
      if (line.when.flag && !FLAG_KEYS.includes(line.when.flag)) errors.push(`${line.id} 的旗标条件不认识`);
      if (line.when.flagNot && !FLAG_KEYS.includes(line.when.flagNot)) errors.push(`${line.id} 的旗标条件不认识`);
      if (line.when.relic && !relicIds.includes(line.when.relic)) errors.push(`${line.id} 的道具条件不认识`);
      if (line.when.relicNot && !relicIds.includes(line.when.relicNot)) errors.push(`${line.id} 的道具条件不认识`);
    }
    if (line.fx) {
      const fx = line.fx;
      if (typeof fx !== 'object' || Array.isArray(fx)) {
        errors.push(`${line.id} 的 fx 不认识`);
      } else {
        if (!STORY_FX[fx.id]) errors.push(`${line.id} 的 fx 没有这个效果：${fx.id}`);
        if (!fx.at) errors.push(`${line.id} 的 fx 没写落点`);
        else if (fx.at !== 'player' && !STORY_ANCHOR_NAMES.includes(fx.at)) {
          errors.push(`${line.id} 的 fx 落点不认识：${fx.at}`);
        }
        if (fx.from && fx.from !== 'player' && !STORY_ANCHOR_NAMES.includes(fx.from)) {
          errors.push(`${line.id} 的 fx 起点不认识：${fx.from}`);
        }
        if (fx.duration != null && !(fx.duration > 0)) errors.push(`${line.id} 的 fx 时长不合法`);
      }
    }
    const seenChoice = new Set();
    for (const choice of line.choices || []) {
      if (!choice.id || seenChoice.has(choice.id)) errors.push(`${line.id} 的选项号重复`);
      seenChoice.add(choice.id);
      if (!choice.label) errors.push(`${line.id} 的选项没有字`);
      if (!ids.has(choice.next)) errors.push(`${line.id} 的选项 ${choice.id} 没有去处`);
    }
    for (const mark of line.marks || []) {
      if (!MARK_TYPES.has(mark.type)) errors.push(`${line.id} 的标记类型不认识`);
      if (!mark.text || !line.text.includes(mark.text)) errors.push(`${line.id} 的标记不在正文里`);
      if (mark.type === 'item' && mark.id && !relicIds.includes(mark.id)) errors.push(`${line.id} 的道具标记不在背包`);
    }
  }
  return errors;
}
