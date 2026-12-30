import { publicUrl } from '../../../lib/publicUrl';
import { STORY_FX } from '../fx/storyFxCatalog';
import { STORY_ANCHOR_NAMES } from '../maps/anchors';
import { giveRelic, hasRelic, RELICS, takeRelic } from './relics';
import { combat, POTIONS, BUFF_ITEMS, PERMANENT_ITEMS, setQuickPotion, grantPermanentItem, grantBuffItem } from '../stores/combatStore';
import { syncProgressAccessories, holdAccessoryToastForDialogue } from './accessoryRewards';
import ch1 from './lines/ch1.json';
import ch2 from './lines/ch2.json';
import ch3 from './lines/ch3.json';
import ch4 from './lines/ch4.json';
import ch5 from './lines/ch5.json';
import ch6 from './lines/ch6.json';
import ch7 from './lines/ch7.json';
import worldNpcs from './lines/worldNpcs.json';
import ch6Alchemy from './lines/ch6Alchemy.json';
import { WORLD_NPC_FLAG_KEYS } from './worldNpcFlags';
import { WORLD_NPC_CHARACTERS, WORLD_NPC_EXTRA_SPEAKERS } from '../maps/worldExtraNpcData';
import { playLines, story } from './storyStore';
import { analyzeChoiceForMerge, mergedChatLabel, partitionVisibleChoices } from './menuChatMerge';
import { CH5_BOOL_FLAGS, CH5_SCRIPT_FLAG_KEYS, CH5_STR_FLAGS, CH5_STR_FLAG_VALUES } from './ch5Flags';
import { CUTSCENES, cgPlaybackRel, cutsceneReady } from './cutscenes';
import { startCutscene } from './cutsceneStore';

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

export const SPEAKERS = {
  narr: { id: 'narr', name: '', portrait: '' },
  wanning: { id: 'wanning', name: '晚宁', portrait: publicUrl('/portraits/wanning/wanning.jpg') },
  qingwu: { id: 'qingwu', name: '青芜', portrait: publicUrl('/portraits/qingwu/qingwu.jpg') },
  envoy: { id: 'envoy', name: '仙使', portrait: publicUrl('/portraits/envoy/envoy.jpg') },
  elder: { id: 'elder', name: '老村长', portrait: publicUrl('/portraits/villager/elder.jpg') },
  villager: { id: 'villager', name: '门里的人', portrait: publicUrl('/portraits/villager/villager.jpg') },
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
  shiliu: { id: 'shiliu', name: '石六', portrait: publicUrl('/portraits/shiliu/shiliu.jpg') },
  laozao: { id: 'laozao', name: '老灶', portrait: publicUrl('/portraits/laozao/laozao.jpg') },
  luchen: { id: 'luchen', name: '陆沉', portrait: publicUrl('/portraits/luchan/luchan.jpg') },
  qinghe: { id: 'qinghe', name: '清和', portrait: publicUrl('/portraits/qinghe/qinghe.jpg') },
  patrolSenior: { id: 'patrolSenior', name: '巡院师兄', portrait: publicUrl('/portraits/patrolSenior/patrolSenior.jpg') },
  archiveAttendant: { id: 'archiveAttendant', name: '管库弟子', portrait: publicUrl('/portraits/archiveAttendant/archiveAttendant.jpg') },
  registryDeacon: { id: 'registryDeacon', name: '核档执事', portrait: publicUrl('/portraits/registryDeacon/registryDeacon.jpg') },
  xuanyi: { id: 'xuanyi', name: '玄一', portrait: publicUrl('/portraits/xuanyi/xuanyi.jpg') },
  daotong: { id: 'daotong', name: '观门道童影', portrait: publicUrl('/portraits/daotong/daotong.jpg') },
  daozhi: { id: 'daozhi', name: '天都观执事道人', portrait: publicUrl('/portraits/daozhi/daozhi.jpg') },
  suiChild: { id: 'suiChild', name: '卖岁的孩子', portrait: publicUrl('/portraits/suiChild/suiChild.jpg') },
  lampGranny: { id: 'lampGranny', name: '掌灯婆婆', portrait: publicUrl('/portraits/lampGranny/lampGranny.jpg') },
  greedGuest: { id: 'greedGuest', name: '贪寿客', portrait: publicUrl('/portraits/greedGuest/greedGuest.jpg') },
  greedGuestCalm: { id: 'greedGuestCalm', name: '贪寿客', portrait: publicUrl('/portraits/greedGuestCalm/greedGuestCalm.jpg') },
  suiVendor: { id: 'suiVendor', name: '岁摊摊主', portrait: publicUrl('/portraits/suiVendor/suiVendor.jpg') },
  soupVendor: { id: 'soupVendor', name: '热汤摊主', portrait: publicUrl('/portraits/soupVendor/soupVendor.jpg') },
  paperVendor: { id: 'paperVendor', name: '纸摊摊主', portrait: publicUrl('/portraits/paperVendor/paperVendor.jpg') },
  // 第五章深化新增说话人（专属立绘头像到货并落盘后，把 portrait 替换为对应 /portraits/<key>/<key>.jpg 即可）
  nightTeaKeeper: { id: 'nightTeaKeeper', name: '守茶秦伯', portrait: publicUrl('/portraits/nightTeaKeeper/nightTeaKeeper.jpg') },
  lampMother: { id: 'lampMother', name: '芸娘', portrait: publicUrl('/portraits/lampMother/lampMother.jpg') },
  roadPorter: { id: 'roadPorter', name: '脚夫老邱', portrait: publicUrl('/portraits/roadPorter/roadPorter.jpg') },
  pactScribe: { id: 'pactScribe', name: '账房贺先生', portrait: publicUrl('/portraits/pactScribe/pactScribe.jpg') },
  teaGrannyA: { id: 'teaGrannyA', name: '卖茶三嫂', portrait: publicUrl('/portraits/teaGrannyA/teaGrannyA.jpg') },
  suiWanderer: { id: 'suiWanderer', name: '拾岁老蒲', portrait: publicUrl('/portraits/suiWanderer/suiWanderer.jpg') },
  lanternWeaver: { id: 'lanternWeaver', name: '扎灯阿篾', portrait: publicUrl('/portraits/lanternWeaver/lanternWeaver.jpg') },
  emptyStallLady: { id: 'emptyStallLady', name: '守摊阿葵', portrait: publicUrl('/portraits/emptyStallLady/emptyStallLady.jpg') },
  lampMender: { id: 'lampMender', name: '守火鲁伯', portrait: publicUrl('/portraits/lampMender/lampMender.jpg') },
  paperKiteMan: { id: 'paperKiteMan', name: '抄愿文先生', portrait: publicUrl('/portraits/paperKiteMan/paperKiteMan.jpg') },
  marketWatchman: { id: 'marketWatchman', name: '执铃更伯', portrait: publicUrl('/portraits/marketWatchman/marketWatchman.jpg') },
  roadSeller: { id: 'roadSeller', name: '卖路石伯', portrait: publicUrl('/portraits/roadSeller/roadSeller.jpg') },
  foodElder: { id: 'foodElder', name: '温伯', portrait: publicUrl('/portraits/foodElder/foodElder.jpg') },
  suiQuarter: { id: 'suiQuarter', name: '卖“一刻”的摊主', portrait: publicUrl('/portraits/suiVendor/suiVendor.jpg') },
  suiHalfYearV: { id: 'suiHalfYearV', name: '卖“半年”的摊主', portrait: publicUrl('/portraits/suiVendor/suiVendor.jpg') },
  hotSoupBoss: { id: 'hotSoupBoss', name: '食街汤摊老板', portrait: publicUrl('/portraits/soupVendor/soupVendor.jpg') },
  ...Object.fromEntries(
    Object.values(WORLD_NPC_CHARACTERS).map((c) => [
      c.speakerId,
      { id: c.speakerId, name: c.name, portrait: c.portrait },
    ]),
  ),
  ...WORLD_NPC_EXTRA_SPEAKERS,
};

export const FLAG_KEYS = ['fork', 'greet', 'soup', 'earring', 'letter', 'letterPut', 'riceOnGround', 'metQing', 'metDoor', 'metYard', 'metTruth', 'metAsang', 'metXiaoman', 'sideDoors', 'sideShoes', 'sideKite', 'needleTaken', 'coldRice', 'caught', 'woke', 'zhouMet', 'zhouSalt', 'zhouOil', 'zhouDone', 'zhouPass', 'qinMet', 'qinStele', 'qinDone', 'steleSeen', 'songFog', 'mistUsed', 'songWraith', 'songVine', 'songBug', 'songGuestMet', 'songAfterXie', 'songWanAfter', 'songNorth', 'xieGone', 'xieSpar', 'innAskAlone', 'innAskWindow', 'innAskMountain', 'songWanAskTog', 'songWanAskAlone', 'songWanAskFog', 'songWanAskWraith', 'songWanAskQin', 'songWanAskGuest', 'askLook', 'askWind1', 'askWind2', 'askWind3', 'sideWind', 'askStele', 'askStone', 'askDeck', 'askFront', 'askVow', 'askHeard', 'askCost', 'askDown', 'ch7Entered', 'ch7SawStreet', 'ch7MetWanshu', 'ch7SistersTalked', 'ch7FoodRested', 'ch7RiceSentOff', 'ch7GateWarned', 'ch7GotScore', 'ch7StoveOpen', 'ch7StoveWood', 'ch7StoveFire', 'ch7StoveDone', 'ch7ShiliuOpen', 'ch7ShiliuLamp', 'ch7ShiliuP1', 'ch7ShiliuP2', 'ch7ShiliuLast', 'ch6SawRoad', 'ch6SawPeakStele', 'ch6PassedGate', 'ch6GateAnswer', 'ch6MetQinghe', 'ch6SawStarTerrace', 'ch6SawArmory', 'ch6SawCommandments', 'ch6FoundRegisterPage', 'ch6SideLamp', 'ch6SideLampDone', 'ch6SideWell', 'ch6WellLeavesDone', 'ch6WellLampLit', 'ch6SongHeard', 'ch6WellOpened', 'ch6QingwuGoesDown', 'ch6BlackfogFollowed', 'ch6MetLuchen', 'ch6SawRitual', 'ch6MetPatrolSenior', 'ch6PatrolLampNoted', 'ch6MetArchiveAttendant', 'ch6MetRegistryDeacon', 'CH07_soul_restored', 'ch6AlchemyLearned', ...CH5_SCRIPT_FLAG_KEYS, ...WORLD_NPC_FLAG_KEYS];

const book = { lines: [...ch1.lines, ...ch2.lines, ...ch3.lines, ...ch4.lines, ...ch5.lines, ...ch6.lines, ...ch7.lines, ...worldNpcs.lines, ...ch6Alchemy.lines] };
const KINDS = new Set(['say', 'narr', 'aside']);
const MARK_TYPES = new Set(['name', 'item', 'key']);

const LINES = Object.fromEntries(book.lines.map((line) => [line.id, line]));

let stateOf = () => ({});

export function bindScriptState(getState) {
  stateOf = getState;
}

/** 纯函数：when 条件判定（支持布尔 flag/flagNot、字符串等任意值的 flagEq/flagNe、fork、relic）。 */
export function matchesWhen(when, state = {}) {
  if (!when) return true;
  if (when.fork != null && state.fork !== when.fork) return false;
  if (when.forkNot != null && state.fork === when.forkNot) return false;
  if (when.flag != null && !state[when.flag]) return false;
  if (when.flagNot != null && state[when.flagNot]) return false;
  if (when.flagEq && typeof when.flagEq === 'object') {
    for (const [k, v] of Object.entries(when.flagEq)) {
      if (state[k] !== v) return false;
    }
  }
  if (when.flagNe && typeof when.flagNe === 'object') {
    for (const [k, v] of Object.entries(when.flagNe)) {
      if (state[k] === v) return false;
    }
  }
  if (when.relic != null && !hasRelic(when.relic)) return false;
  if (when.relicNot != null && hasRelic(when.relicNot)) return false;
  return true;
}

function allowed(line) {
  return matchesWhen(line.when, stateOf());
}

/** 纯函数：执行 line.set（只写 FLAG_KEYS 中登记的键，布尔与字符串都原值写入）。 */
export function applyLineSet(setObj, state = {}) {
  if (!setObj) return state;
  for (const key of FLAG_KEYS) {
    if (Object.prototype.hasOwnProperty.call(setObj, key)) state[key] = setObj[key];
  }
  // 剧本里直接写 set: { CH07_soul_restored: true } 时也同步断药收瓶，与 restoreHalfSoul() 保持一致
  if (setObj.CH07_soul_restored === true) takeRelic('soulPill');
  return state;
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
    if (line.set) applyLineSet(line.set, state);
    if (line.take) {
      for (const id of line.take) takeRelic(id);
    }
    if (line.give) {
      for (const id of line.give) giveRelic(id);
    }
    if (line.pots) {
      // 剧情赠药（如夜市 NPC 聊天后送的寻常药水）：写 combat.pots 并把 Q 快捷切到有药的一瓶
      const names = [];
      let firstPot = null;
      for (const [pid, n] of Object.entries(line.pots)) {
        if (!POTIONS[pid]) continue;
        combat.pots[pid] = (combat.pots[pid] || 0) + n;
        names.push(`${POTIONS[pid].name}×${n}`);
        if (!firstPot) firstPot = pid;
      }
      if (firstPot) setQuickPotion(firstPot);
      if (names.length) {
        combat.toast = `得到 ${names.join('、')}`;
        combat.toastAge = 3.0;
      }
    }
    if (line.permPots) {
      // 永久攻防成长奇物（极少量剧情赠送）：写入 combat.permanentPots，玩家在背包服用后永久加属性，自带全局 cap 保护
      const pnames = [];
      for (const [pid, n] of Object.entries(line.permPots)) {
        if (!PERMANENT_ITEMS[pid]) continue;
        if (grantPermanentItem(pid, n)) pnames.push(`${PERMANENT_ITEMS[pid].name}×${n}（在背包成长药栏服用）`);
      }
      if (pnames.length) {
        combat.toast = `获得 ${pnames.join('、')}`;
        combat.toastAge = 4.0;
      }
    }
    if (line.buffPots) {
      // 临时战斗增益药（烈骨散/厚土膏等）：写入 combat.buffPots
      const bnames = [];
      for (const [bid, n] of Object.entries(line.buffPots)) {
        if (!BUFF_ITEMS[bid]) continue;
        if (grantBuffItem(bid, n)) bnames.push(`${BUFF_ITEMS[bid].name}×${n}`);
      }
      if (bnames.length) {
        combat.toast = `获得 ${bnames.join('、')}`;
        combat.toastAge = 3.2;
      }
    }
  }
  const accGranted = syncProgressAccessories(state);
  if (accGranted.length) holdAccessoryToastForDialogue(combat.toast);
}

/** 背包打开/读档时按当前剧情 flag 补齐支线配饰（幂等）。 */
export function syncStoryRewards() {
  return syncProgressAccessories(stateOf());
}

function applyBeat(chain, when) {
  const beat = [...chain].reverse().find((line) => line.beat)?.beat;
  if (!beat) return;
  const choice = !!chain[chain.length - 1].choices;
  if ((when === 'start' && choice) || (when === 'end' && !choice)) stateOf().beat = beat;
}

/** 计算某菜单句在当前状态下的归一方案（≤3 时与原逐条映射完全一致；>3 时分桶并给出纯问答 overflow）。 */
function menuPlanForLine(line) {
  const vis = line.choices.filter((choice) => allowed({ when: choice.when }));
  const metaById = {};
  if (vis.length > 3) {
    for (const c of vis) metaById[c.id] = analyzeChoiceForMerge(line.id, c, collect(c.next));
  }
  const plan = partitionVisibleChoices(line.id, vis, metaById, (mid, sids) => mergedChatLabel(mid, sids));
  return {
    overflow: plan.overflow,
    bubbles: plan.buckets.map((b) => (b.isMerged
      ? { id: b.id, label: b.label, choiceIds: b.items.map((i) => i.id) }
      : { id: b.id, label: b.label })),
    plan,
  };
}

/** overflow 里的纯问答链展开成非菜单句数组（只含可安全播放的短问答对白，不含 choices 句）。 */
function overflowSpokenLines(plan) {
  const out = [];
  for (const o of plan?.overflow || []) {
    const seg = collect(o.choice.next).filter((l) => !l.choices);
    out.push(...seg);
  }
  return out;
}

/**
 * 只读预览某菜单句当前实际渲染出的按钮数组（与 toBubble 完全同源，供契约测试遍历进度组合）。
 * @param {string} lineId 菜单句 id
 * @param {object} [stateOverride] 覆盖旗标状态（不传用引擎绑定的 stateOf()）
 * @param {string[]} [relicIds] 模拟当前持有的信物 id 列表（用于 when.relic / relicNot 判定）
 */
export function previewMenuChoices(lineId, stateOverride, relicIds) {
  const line = LINES[lineId];
  if (!line?.choices) return [];
  const hasOverride = stateOverride != null || Array.isArray(relicIds);
  const checkChoice = (choice) => {
    if (!hasOverride) return allowed({ when: choice.when });
    const w = choice.when;
    if (Array.isArray(relicIds)) {
      if (w?.relic && !relicIds.includes(w.relic)) return false;
      if (w?.relicNot && relicIds.includes(w.relicNot)) return false;
    }
    return matchesWhen(w, stateOverride || stateOf());
  };
  const vis = line.choices.filter(checkChoice);
  if (vis.length <= 3) return vis.map((c) => ({ id: c.id, label: c.label }));
  const metaById = {};
  for (const c of vis) metaById[c.id] = analyzeChoiceForMerge(line.id, c, collect(c.next));
  const plan = partitionVisibleChoices(line.id, vis, metaById, (mid, sids) => mergedChatLabel(mid, sids));
  return plan.buckets.map((b) => (b.isMerged
    ? { id: b.id, label: b.label, choiceIds: b.items.map((i) => i.id) }
    : { id: b.id, label: b.label }));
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
    if (line.choices.length <= 3) {
      bubble.choices = line.choices
        .filter((choice) => allowed({ when: choice.when }))
        .map((choice) => ({ id: choice.id, label: choice.label }));
    } else {
      bubble.choices = menuPlanForLine(line).bubbles;
    }
  }
  return bubble;
}

export function playScript(startId, after, opts) {
  const chain = collect(startId);
  if (!chain.length) {
    after?.();
    return;
  }
  // 菜单固定槽被关键分支占满时，放不下的纯问答（overflow）接进菜单前的固定聊天对白里，与菜单同一次 playLines 顺序播完；
  // 不新增回调重入，因此绝不会造成自动循环。opts.skipOverflow 用于合并桶播完回菜单时避免重复补播。
  let overflowSpoken = [];
  const lastLine = chain[chain.length - 1];
  if (!opts?.skipOverflow && lastLine.choices && lastLine.choices.length > 3) {
    overflowSpoken = overflowSpokenLines(menuPlanForLine(lastLine).plan);
  }
  const fullPlayChain = overflowSpoken.length ? [...overflowSpoken, ...chain] : chain;
  applyEffects(fullPlayChain);
  applyBeat(chain, 'start');
  playLines(fullPlayChain.map(toBubble), () => {
    applyBeat(chain, 'end');
    // 整段剧本自然播到底（非中途 closeTalkForce）才记完成标记，供剧情点站位顺序推进立绘（无头像脚本无副作用）
    const st = stateOf();
    if (st && st.picked && typeof st.picked === 'object') st.picked[`heard:${startId}`] = true;
    after?.();
  });
}

/** 合并桶点下后：把桶内各原选项可见问答链按顺序串进固定聊天框连播，播完回原回环菜单或自然结束。 */
function playMergedBucket(bucket) {
  const segs = [];
  const tailClosers = [];
  const closerIds = new Set();
  for (const item of bucket.items) {
    const raw = collect(item.next);
    const last = raw[raw.length - 1];
    const returnMenuId = last?.choices ? last.id : '';
    const spoken = raw.filter((l) => !l.choices);
    if (!spoken.length) continue;
    // 死结收尾句（如“那就走吧。雾不会等人。”）挪到整段连播末尾统一说一次；按原 line.id 去重，多题共用时只播一次且不颠倒顺序
    if (!returnMenuId && !spoken[spoken.length - 1].next) {
      const closer = spoken.pop();
      if (closer && (!closer.id || !closerIds.has(closer.id))) {
        if (closer.id) closerIds.add(closer.id);
        tailClosers.push(closer);
      }
    }
    if (spoken.length) segs.push({ item, spoken, returnMenuId });
  }
  // 合并连播全程按原 line.id 再统一去重（保留首次出现），保证正文句与收尾句都不重复
  const seenIds = new Set();
  const allSpoken = [...segs.flatMap((s) => s.spoken), ...tailClosers].filter((l) => {
    if (!l?.id) return true;
    if (seenIds.has(l.id)) return false;
    seenIds.add(l.id);
    return true;
  });
  if (!allSpoken.length) return;
  applyEffects(allSpoken);
  applyBeat(allSpoken, 'start');
  const targetMenuId = segs.map((s) => s.returnMenuId).find(Boolean) || '';
  playLines(allSpoken.map(toBubble), () => {
    applyBeat(allSpoken, 'end');
    const st = stateOf();
    if (st && st.picked && typeof st.picked === 'object') {
      for (const s of segs) st.picked[`heard:${s.item.next}`] = true;
    }
    if (targetMenuId) playScript(targetMenuId, null, { skipOverflow: true });
  });
}

/** 查询这条链实际会播的句子 id（含 when 条件过滤），供 CG 分镜覆盖校验用。 */
export function scriptChainIds(startId) {
  return collect(startId).map((l) => l.id);
}

function bubbleFromLine(line) {
  const b = toBubble(line);
  return { name: b.name, text: b.text, portrait: b.portrait, marks: b.marks };
}

function buildCgSlides(def, chain) {
  const byId = Object.fromEntries(chain.map((l) => [l.id, l]));
  const hasExplicit = def.slots.every((s) => s.lineIds || s.text || s.texts);
  let buckets;
  if (hasExplicit) {
    buckets = def.slots.map((slot) => {
      if (slot.texts) return slot.texts.map((t) => ({ name: '', text: t, portrait: '', marks: null }));
      if (slot.text) return [{ name: '', text: slot.text, portrait: '', marks: null }];
      return slot.lineIds.map((id) => byId[id]).filter(Boolean).map(bubbleFromLine);
    });
  } else {
    // 未写 lineIds 时按顺序均衡分到各图，一句不漏
    buckets = def.slots.map(() => []);
    chain.forEach((line, i) => {
      const idx = Math.min(def.slots.length - 1, Math.floor((i * def.slots.length) / chain.length));
      buckets[idx].push(bubbleFromLine(line));
    });
  }
  const out = [];
  def.slots.forEach((slot, i) => {
    if (!buckets[i].length) return;
    out.push({
      file: slot.file,
      src: publicUrl(`/cg/${cgPlaybackRel(slot.file)}`),
      motion: slot.motion || 'zoomIn',
      lines: buckets[i],
    });
  });
  return out;
}

/**
 * 带 CG 图卡模式的剧本播放：
 * - 该场 CG 全部图片都已在 public/cg 落盘时 → 播 PPT 式图卡（字幕翻句/切图，文案取自剧本链本身，一句不丢）；
 * - 图未齐（或无 DOM 的单测环境）→ 100% 回退到原 playScript（3D 技能特效 + 对话框），剧情与 flag 完全一致。
 * 返回 true 表示本次走了 CG 图卡，false 表示走了普通剧本。
 */
export function playScriptWithCg(startId, cgId, after) {
  const def = CUTSCENES[cgId];
  if (typeof document !== 'undefined' && def && cutsceneReady(cgId)) {
    const chain = collect(startId);
    if (chain.length) {
      const slides = buildCgSlides(def, chain);
      if (slides.length) {
        applyEffects(chain);
        applyBeat(chain, 'start');
        const ok = startCutscene({
          id: cgId,
          title: def.title,
          slides,
          onDone: () => {
            applyBeat(chain, 'end');
            after?.();
          },
        });
        if (ok) return true;
      }
    }
  }
  playScript(startId, after);
  return false;
}

/** 调试预览：`?cg=<cgId>` 预览过场版式（缺图的槽位显示分镜提示占位卡，不影响正式剧情流程）。 */
export function previewCutsceneById(cgId) {
  const def = CUTSCENES[cgId];
  if (!def) return false;
  const chain = collect(def.startId);
  const slides = def.slots.map((slot, idx) => {
    let lines;
    if (slot.texts) lines = slot.texts.map((t) => ({ name: '', text: t, portrait: '', marks: null }));
    else if (slot.text) lines = [{ name: '', text: slot.text, portrait: '', marks: null }];
    else if (slot.lineIds) {
      const map = Object.fromEntries(chain.map((l) => [l.id, l]));
      lines = slot.lineIds.map((id) => map[id]).filter(Boolean).map(bubbleFromLine);
    } else {
      lines = chain.length ? [bubbleFromLine(chain[Math.min(chain.length - 1, Math.floor((idx * chain.length) / def.slots.length))])] : [];
    }
    return {
      file: slot.file,
      src: publicUrl(`/cg/${cgPlaybackRel(slot.file)}`),
      motion: slot.motion || 'zoomIn',
      prompt: slot.prompt || '',
      lines: lines.length ? lines : [{ name: '', text: def.title, portrait: '', marks: null }],
    };
  });
  return startCutscene({ id: cgId, title: def.title, slides, force: true, onDone: null });
}

export function playChoice(choiceId) {
  const line = LINES[story.scriptId];
  const choice = line?.choices?.find((item) => item.id === choiceId);
  if (line?.choices?.length > 3) {
    const info = menuPlanForLine(line);
    const buckets = info.plan.buckets;
    const bucket = buckets.find((b) => b.id === choiceId) || buckets.find((b) => b.items.some((i) => i.id === choiceId));
    if (bucket) {
      if (bucket.isMerged) {
        playMergedBucket(bucket);
        return true;
      }
      const single = bucket.items[0];
      if (!single?.next) return false;
      playScript(single.next);
      return true;
    }
  }
  if (!choice?.next) return false;
  playScript(choice.next);
  return true;
}

const CH5_STR_FLAG_SET = new Set(CH5_STR_FLAGS);

/** 校验 when 条件对象：键白名单、旗标存在、CH05 字符串/布尔旗标防误用、选项 when 同样校验。 */
function checkWhenSpec(when, label, relicIds) {
  const errors = [];
  if (!when || typeof when !== 'object' || Array.isArray(when)) return [`${label} 的 when 不是对象`];
  const known = ['fork', 'forkNot', 'flag', 'flagNot', 'flagEq', 'flagNe', 'relic', 'relicNot'];
  for (const key of Object.keys(when)) {
    if (!known.includes(key)) errors.push(`${label} 的条件不认识：${key}`);
  }
  for (const k of [when.flag, when.flagNot]) {
    if (k == null) continue;
    if (!FLAG_KEYS.includes(k)) {
      errors.push(`${label} 的旗标条件不认识：${k}`);
    } else if (CH5_STR_FLAG_SET.has(k)) {
      errors.push(`${label} 的旗标 ${k} 是字符串状态（''/'open'/'done'），不能用 flag/flagNot 真值判断，请改用 when.flagEq / flagNe`);
    }
  }
  for (const spec of [when.flagEq, when.flagNe]) {
    if (spec == null) continue;
    if (typeof spec !== 'object' || Array.isArray(spec)) {
      errors.push(`${label} 的 flagEq/flagNe 应为 { 旗标名: 目标值 }`);
      continue;
    }
    for (const [k, v] of Object.entries(spec)) {
      if (!FLAG_KEYS.includes(k)) errors.push(`${label} 的 flagEq/flagNe 旗标不认识：${k}`);
      else if (CH5_STR_FLAG_VALUES[k] && !CH5_STR_FLAG_VALUES[k].includes(v)) {
        errors.push(`${label} 的 ${k} 判等值「${v}」不在允许值里`);
      } else if (CH5_BOOL_FLAGS.includes(k) && typeof v !== 'boolean') {
        errors.push(`${label} 的布尔旗标 ${k} 判等值应为 true/false`);
      }
    }
  }
  if (when.relic && !relicIds.includes(when.relic)) errors.push(`${label} 的道具条件不认识`);
  if (when.relicNot && !relicIds.includes(when.relicNot)) errors.push(`${label} 的道具条件不认识`);
  return errors;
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
        if (!FLAG_KEYS.includes(key)) {
          errors.push(`${line.id} 写下了不认识的旗标 ${key}`);
          continue;
        }
        const val = line.set[key];
        if (CH5_BOOL_FLAGS.includes(key) && typeof val !== 'boolean') {
          errors.push(`${line.id} 给布尔旗标 ${key} 写了非布尔值（应为 true/false）`);
        }
        if (CH5_STR_FLAG_VALUES[key] && !CH5_STR_FLAG_VALUES[key].includes(val)) {
          errors.push(`${line.id} 给字符串旗标 ${key} 写了不认识的值「${val}」（可用：${CH5_STR_FLAG_VALUES[key].map((v) => `'${v}'`).join(' / ')}）`);
        }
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
    if (line.pots) {
      if (typeof line.pots !== 'object' || Array.isArray(line.pots) || !Object.keys(line.pots).length) {
        errors.push(`${line.id} 的 pots 不是非空对象`);
      } else {
        for (const [pid, n] of Object.entries(line.pots)) {
          if (!POTIONS[pid]) errors.push(`${line.id} 发放了不认识的药水 ${pid}`);
          if (!Number.isInteger(n) || n < 1 || n > 10) errors.push(`${line.id} 的药水 ${pid} 数量不合法（应为 1–10 整数）`);
        }
      }
    }
    if (line.permPots) {
      if (typeof line.permPots !== 'object' || Array.isArray(line.permPots) || !Object.keys(line.permPots).length) {
        errors.push(`${line.id} 的 permPots 不是非空对象`);
      } else {
        for (const [pid, n] of Object.entries(line.permPots)) {
          if (!PERMANENT_ITEMS[pid]) errors.push(`${line.id} 发放了不认识的永久药 ${pid}`);
          if (!Number.isInteger(n) || n < 1 || n > 2) errors.push(`${line.id} 的永久药 ${pid} 单次数量只能为 1–2`);
        }
      }
    }
    if (line.buffPots) {
      if (typeof line.buffPots !== 'object' || Array.isArray(line.buffPots) || !Object.keys(line.buffPots).length) {
        errors.push(`${line.id} 的 buffPots 不是非空对象`);
      } else {
        for (const [bid, n] of Object.entries(line.buffPots)) {
          if (!BUFF_ITEMS[bid]) errors.push(`${line.id} 发放了不认识的增益药 ${bid}`);
          if (!Number.isInteger(n) || n < 1 || n > 5) errors.push(`${line.id} 的增益药 ${bid} 数量不合法（1–5 整数）`);
        }
      }
    }
    if (line.when) errors.push(...checkWhenSpec(line.when, line.id, relicIds));
    if (line.fx) {
      const list = Array.isArray(line.fx) ? line.fx : [line.fx];
      if (!list.length) errors.push(`${line.id} 的 fx 是空数组`);
      for (const fx of list) {
        if (!fx || typeof fx !== 'object' || Array.isArray(fx)) {
          errors.push(`${line.id} 的 fx 不认识`);
          continue;
        }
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
      if (choice.when) {
        for (const err of checkWhenSpec(choice.when, `${line.id}.${choice.id}`, relicIds)) errors.push(err);
      }
    }
    for (const mark of line.marks || []) {
      if (!MARK_TYPES.has(mark.type)) errors.push(`${line.id} 的标记类型不认识`);
      if (!mark.text || !line.text.includes(mark.text)) errors.push(`${line.id} 的标记不在正文里`);
      if (mark.type === 'item' && mark.id && !relicIds.includes(mark.id)) errors.push(`${line.id} 的道具标记不在背包`);
    }
  }
  return errors;
}
