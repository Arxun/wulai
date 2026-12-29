import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  MERGED_CHAT_LABELS,
  analyzeChoiceForMerge,
  isLeaveLabel,
  partitionVisibleChoices,
} from '../story/menuChatMerge';
import { FLAG_KEYS, playScript, previewMenuChoices } from '../story/script';
import { advanceTalk, choose, closeTalkForce, story } from '../story/storyStore';

const RAW_FILES = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7'].map((n) =>
  JSON.parse(fs.readFileSync(`src/scenes/game/story/lines/${n}.json`, 'utf8')).lines);
const ALL_RAW = RAW_FILES.flat();
const RAW_BY_ID = Object.fromEntries(ALL_RAW.map((l) => [l.id, l]));

function collectStatic(nextId) {
  const out = [];
  const seen = new Set();
  let cur = nextId;
  while (cur && !seen.has(cur) && RAW_BY_ID[cur]) {
    seen.add(cur);
    out.push(RAW_BY_ID[cur]);
    if (RAW_BY_ID[cur].choices) break;
    cur = RAW_BY_ID[cur].next;
  }
  return out;
}

async function cleanState() {
  closeTalkForce();
  const { chapter, applyChapter } = await import('../story/chapter1');
  const { resetRelics } = await import('../story/relics');
  const { CH5_FLAG_DEFAULTS } = await import('../story/ch5Flags');
  const patch = { ...CH5_FLAG_DEFAULTS };
  for (const k of FLAG_KEYS) {
    if (patch[k] === undefined) patch[k] = typeof k === 'string' && k.startsWith('CH0') ? false : undefined;
  }
  applyChapter({}, chapter.where, { fork: 'together' });
  for (const k of Object.keys(CH5_FLAG_DEFAULTS)) chapter[k] = CH5_FLAG_DEFAULTS[k];
  resetRelics();
}

afterEach(async () => {
  await cleanState();
});

/** 把当前对话一路推进到选项菜单或自然结束；返回途中出现的所有正文与遇到的菜单按钮快照。 */
function drainToMenuOrEnd(maxSteps = 400) {
  const texts = [];
  const menusSeen = [];
  let n = 0;
  while (story.talkId && n++ < maxSteps) {
    if (story.choices) {
      menusSeen.push(story.choices.map((c) => ({ ...c })));
      break;
    }
    texts.push(story.text);
    advanceTalk();
  }
  return { texts, menusSeen, ended: !story.talkId };
}

describe('对话选项 ≤3 契约（源 choices 不删，多余问答接入固定聊天）', () => {
  it('源 JSON 原 choices 保留不强制删除；全剧本预览按钮恒为 1–3 且 id 唯一、合并标签为定制口语', () => {
    const staticBigMenus = ALL_RAW.filter((l) => (l.choices || []).length > 3);
    // 原数据未删：静态 >3 的 20 处原样保留在 JSON 中
    expect(staticBigMenus.length).toBe(20);

    for (const m of ALL_RAW.filter((l) => l.choices?.length)) {
      // 收集该菜单 when 涉及的全部旗标与信物做组合穷举（含正反值）
      const boolKeys = new Set();
      const strVals = new Map();
      const relics = new Set();
      for (const c of m.choices) {
        const w = c.when || {};
        if (w.flag) boolKeys.add(w.flag);
        if (w.flagNot) boolKeys.add(w.flagNot);
        if (w.fork || w.forkNot) strVals.set('fork', ['together', 'alone']);
        for (const [k, v] of Object.entries(w.flagEq || {})) {
          if (typeof v === 'string') strVals.set(k, [...new Set([...(strVals.get(k) || []), v, '', 'done', 'open'])]);
          else boolKeys.add(k);
        }
        for (const [k, v] of Object.entries(w.flagNe || {})) {
          if (typeof v === 'string') strVals.set(k, [...new Set([...(strVals.get(k) || []), v, '', 'done', 'open'])]);
          else boolKeys.add(k);
        }
        if (w.relic) relics.add(w.relic);
        if (w.relicNot) relics.add(w.relicNot);
      }
      const bk = [...boolKeys].sort();
      const sk = [...strVals.keys()].sort();
      const rl = [...relics].sort();
      // 构造覆盖组合：全 0、全 1、单点翻转 + 字符串各档 + relic 全组合
      const states = [];
      const base = {};
      bk.forEach((k) => { base[k] = false; });
      sk.forEach((k) => { base[k] = strVals.get(k)[0]; });
      states.push({ ...base });
      const allTrue = { ...base };
      bk.forEach((k) => { allTrue[k] = true; });
      states.push(allTrue);
      for (const k of bk) {
        const a = { ...base, [k]: true };
        const b = { ...allTrue, [k]: false };
        states.push(a, b);
      }
      for (const skKey of sk) {
        for (const v of strVals.get(skKey)) {
          states.push({ ...base, [skKey]: v }, { ...allTrue, [skKey]: v });
        }
      }
      const relicCombos = [[]];
      for (const r of rl) {
        relicCombos.push([r]);
        for (const prev of [...relicCombos]) if (prev.includes(r)) continue;
      }
      // 完整 relic 子集
      const fullRelicSubsets = [];
      for (let mask = 0; mask < (1 << rl.length); mask++) fullRelicSubsets.push(rl.filter((_, i) => (mask >> i) & 1));

      for (const st of states) {
        for (const rIds of (fullRelicSubsets.length ? fullRelicSubsets : [[]])) {
          const cs = previewMenuChoices(m.id, st, rIds);
          expect(cs.length, `${m.id} 按钮数`).toBeGreaterThanOrEqual(1);
          expect(cs.length, `${m.id} 按钮数`).toBeLessThanOrEqual(3);
          expect(new Set(cs.map((c) => c.id)).size).toBe(cs.length);
          for (const c of cs) {
            expect(typeof c.label).toBe('string');
            expect(c.label.length).toBeGreaterThan(0);
            // 合并桶不允许落到通用兜底词，必须是人工配的自然口语标签
            if (c.choiceIds) {
              const key = `${m.id}|${c.choiceIds.slice().sort().join('+')}`;
              expect(c.label, `${key} 应有定制标签`).toBe(MERGED_CHAT_LABELS[key]);
            }
          }
        }
      }
    }
  });

  it('纯函数分桶：关键分支/奖励/离开不被合并进闲聊，保护桶满 3 时 overflow 只出纯问答', () => {
    const metaById = {
      a: { id: 'a', isLeave: false, canMerge: false },
      b: { id: 'b', isLeave: false, canMerge: false },
      chat1: { id: 'chat1', isLeave: false, canMerge: true },
      chat2: { id: 'chat2', isLeave: false, canMerge: true },
      bye: { id: 'bye', isLeave: true, canMerge: false },
    };
    const vis = [
      { id: 'a', label: '关键分支A', next: 'x1' },
      { id: 'b', label: '关键分支B', next: 'x2' },
      { id: 'chat1', label: '闲聊1', next: 'x3' },
      { id: 'chat2', label: '闲聊2', next: 'x4' },
      { id: 'bye', label: '不问了', next: 'x5' },
    ];
    const plan = partitionVisibleChoices('m', vis, metaById);
    expect(plan.buckets.length).toBe(3);
    expect(plan.buckets.map((b) => b.items[0].id)).toEqual(['a', 'b', 'bye']);
    expect(plan.overflow.map((o) => o.choice.id).sort()).toEqual(['chat1', 'chat2']);

    // 有 1 个保护桶 + 离开桶时，全部闲聊合并进唯一剩余桶
    const plan2 = partitionVisibleChoices('m', [vis[0], vis[2], vis[3], vis[4]], metaById, () => '一起问问这两件事');
    expect(plan2.buckets.length).toBe(3);
    expect(plan2.overflow).toEqual([]);
    expect(plan2.buckets[1].isMerged).toBe(true);
    expect(plan2.buckets[1].label).toBe('一起问问这两件事');

    expect(isLeaveLabel('不问了。')).toBe(true);
    expect(isLeaveLabel('行，先聊到这儿。')).toBe(true);
    expect(isLeaveLabel('请赐教。')).toBe(false);

    const rewardMeta = analyzeChoiceForMerge('m', { id: 'r', label: '收下', next: 'x' }, [{ id: 'x', text: '给你', give: ['rice'] }]);
    expect(rewardMeta.canMerge).toBe(false);
    const flagMeta = analyzeChoiceForMerge('m', { id: 'f', label: '聊聊魂', next: 'y' }, [{ id: 'y', text: '好', set: { CH05_refused_return: true } }]);
    expect(flagMeta.canMerge).toBe(false);
    const askMeta = analyzeChoiceForMerge('m', { id: 'q', label: '一个人？', next: 'z' }, [
      { id: 'z', text: '嗯', set: { innAskAlone: true } },
      { id: 'm2', text: '还问？', choices: [{ id: 'b', label: '走', next: 'e' }] },
    ]);
    expect(askMeta.canMerge).toBe(true);
    expect(askMeta.returnMenuId).toBe('m2');
  });

  it('实机播放：多菜单合并桶点下后，被合并问答完整串进固定聊天框依次播，再回原菜单且仍 ≤3 按钮', async () => {
    const { chapter } = await import('../story/chapter1');
    await cleanState();

    // 场景 1：客栈问话 inn-wan-look（初始 4 项可见）合并 ask_alone + ask_window
    playScript('inn-wan-look');
    let r = drainToMenuOrEnd();
    expect(r.menusSeen.length).toBe(1);
    const menu1 = r.menusSeen[0];
    expect(menu1.length).toBe(3);
    expect(menu1.some((c) => c.id === 'back')).toBe(true);
    const merged1 = menu1.find((c) => c.choiceIds);
    expect(merged1).toBeTruthy();
    expect(choose(merged1.id)).toBe(true);
    r = drainToMenuOrEnd();
    // 两段问答正文全部按顺序出现在固定聊天里
    const joined1 = r.texts.join('\n');
    expect(joined1).toContain('平时还有我姐姐');
    expect(joined1).toContain('窗料。连着下雨');
    expect(joined1.indexOf('平时还有我姐姐')).toBeLessThan(joined1.indexOf('窗料。连着下雨'));
    // 播完回到菜单（inn-wan-look-again），且按钮 ≤3、已问过的两项不再重复单独出现
    expect(r.menusSeen.length).toBe(1);
    expect(r.menusSeen[0].length).toBeLessThanOrEqual(3);
    expect(chapter.innAskAlone).toBe(true);
    expect(chapter.innAskWindow).toBe(true);

    // 场景 2：松间晚宁 song-wan-hub（tog/fog 合并进一个按钮，more 子菜单与 back 离开保留）
    await cleanState();
    playScript('song-wan-hub');
    r = drainToMenuOrEnd();
    expect(r.menusSeen[0].length).toBeLessThanOrEqual(3);
    // 兼容旧测试与外部脚本：直接按原选项 id 'tog' 点选同样有效（别名解析进合并桶）
    expect(choose('tog')).toBe(true);
    r = drainToMenuOrEnd();
    expect(r.menusSeen.length).toBe(1);
    expect(r.menusSeen[0].length).toBeLessThanOrEqual(3);
    const idsAfterTog = r.menusSeen[0].map((c) => c.id);
    expect(idsAfterTog).not.toContain('tog');
    expect(idsAfterTog).toContain('back');

    // 场景 3：孩子主菜单 ch5-child-hub 初始 4 项 -> 3 项；who1 独占原链可点，bye 干净退出
    await cleanState();
    chapter.CH05_met_child = true;
    playScript('ch5-child-hub');
    r = drainToMenuOrEnd();
    expect(r.menusSeen[0].length).toBe(3);
    const byeBtn = r.menusSeen[0].find((c) => c.label.includes('先聊到'));
    expect(byeBtn).toBeTruthy();
    expect(choose(byeBtn.id)).toBe(true);
    r = drainToMenuOrEnd();
    expect(r.ended).toBe(true);

    // 场景 4：贪寿客持旧梦灯可见 4 原项（lamp/fight/talk/bye）-> 3 按钮，talk 问答接在菜单前固定聊天里播出
    await cleanState();
    const { giveRelic } = await import('../story/relics');
    chapter.CH05_side_greed = 'open';
    giveRelic('dreamLamp');
    playScript('ch5-greed-choice');
    r = drainToMenuOrEnd();
    expect(r.menusSeen.length).toBe(1);
    const greedMenu = r.menusSeen[0];
    expect(greedMenu.length).toBe(3);
    expect(greedMenu.map((c) => c.id)).toEqual(['lamp', 'fight', 'bye']);
    // talk（问他到底怎样才能松手）的对白在出按钮前已作为普通聊天播过
    expect(r.texts.join('\n')).toContain('不拿！谁都不拿！');
  });
});
