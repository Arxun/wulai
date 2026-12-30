/**
 * 主线防死锁回归守卫（2026-12-30 十章连续实走审计后固化）：
 * 1) 第5章「街尾看云」viewCloud 二刷 ch5-view-menu 必须存在独立离开按钮且能真实退回自由态；
 * 2) 全剧本菜单死锁图扫描：任何菜单在可达条件下不得陷入「纯自指无出口菜单环」，菜单按钮恒 1–3 且非空；
 * 3) 第7章 ch7HoldDone 已完成但人仍在 ch7-gate 时，主线热点与旧城门交互必须能自愈切往 ch8-fall；
 * 4) GameHud 菜单选项态 Esc / openMenu 系统菜单自救放行契约。
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { enterMap, getMapId } from '../maps/registry';
import * as ch1 from '../story/chapter1';
import { advanceTalk, choose, closeTalkForce, resetStory, story } from '../story/storyStore';
import { previewMenuChoices } from '../story/script';
import { analyzeChoiceForMerge, partitionVisibleChoices, mergedChatLabel } from '../story/menuChatMerge';
import { resetCombat } from '../stores/combatStore';
import { resetRelics } from '../story/relics';
import { buildJournal } from '../story/journalData';

const LINES_DIR = path.resolve(__dirname, '../story/lines');

function loadAllLines() {
  const map = {};
  for (const f of fs.readdirSync(LINES_DIR).filter((x) => x.endsWith('.json'))) {
    const data = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8'));
    const arr = Array.isArray(data) ? data : data.lines || [];
    for (const l of arr) map[l.id] = l;
  }
  return map;
}

function matchesWhenSpec(when, state) {
  if (!when) return true;
  if (when.fork != null && state.fork !== when.fork) return false;
  if (when.forkNot != null && state.fork === when.forkNot) return false;
  if (when.flag != null && !state[when.flag]) return false;
  if (when.flagNot != null && state[when.flagNot]) return false;
  if (when.flagEq) for (const [k, v] of Object.entries(when.flagEq)) if (state[k] !== v) return false;
  if (when.flagNe) for (const [k, v] of Object.entries(when.flagNe)) if (state[k] === v) return false;
  // relic 维度在「持有全部 relic」与「不持任何 relic」两种基准态各测一遍，由各 state.__relicAll 控制
  if (when.relic != null && !state.__relicAll) return false;
  if (when.relicNot != null && state.__relicAll) return false;
  return true;
}

function collectChain(LINES, startId, state) {
  const out = [];
  const seen = new Set();
  let id = startId;
  while (id && !seen.has(id)) {
    seen.add(id);
    const line = LINES[id];
    if (!line) break;
    if (!matchesWhenSpec(line.when, state)) { id = line.next; continue; }
    out.push(line);
    if (line.choices) break;
    id = line.next;
  }
  return out;
}

/** 复刻 script.js 的 menuPlanForLine 分桶逻辑（供死锁图分析拿到桶内 items） */
function planButtons(LINES, line, state) {
  const vis = line.choices.filter((c) => matchesWhenSpec(c.when, state));
  if (!vis.length) return { buttons: [], empty: true };
  if (vis.length <= 3) {
    return { buttons: vis.map((c) => ({ id: c.id, items: [c], isMerged: false })), empty: false };
  }
  const metaById = {};
  for (const c of vis) metaById[c.id] = analyzeChoiceForMerge(line.id, c, collectChain(LINES, c.next, state));
  const plan = partitionVisibleChoices(line.id, vis, metaById, (mid, sids) => mergedChatLabel(mid, sids));
  return {
    buttons: plan.buckets.map((b) => ({ id: b.id, items: b.items.map((i) => i), isMerged: b.isMerged })),
    empty: false,
  };
}

function applyChainSet(chain, st) {
  const ns = { ...st };
  for (const l of chain) if (l.set) Object.assign(ns, l.set);
  return ns;
}

function nextMenuAfterButton(LINES, btn, st) {
  if (!btn.isMerged) {
    const nx = btn.items[0]?.next;
    if (!nx) return null;
    const chain = collectChain(LINES, nx, st);
    const last = chain[chain.length - 1];
    return last?.choices ? last.id : null;
  }
  const segs = [];
  let total = 0;
  for (const it of btn.items) {
    const raw = collectChain(LINES, it.next, st);
    const last = raw[raw.length - 1];
    const spoken = raw.filter((l) => !l.choices);
    if (!spoken.length) continue;
    segs.push({ returnMenuId: last?.choices ? last.id : '' });
    total += spoken.length;
  }
  if (!total) return null;
  return segs.map((s) => s.returnMenuId).find(Boolean) || null;
}

async function drainTalk(maxSteps = 80) {
  for (let i = 0; i < maxSteps && story.talkId; i++) {
    if (story.choices) throw new Error(`不应停在未处理的菜单：${story.scriptId}`);
    advanceTalk();
    await Promise.resolve();
  }
}

describe('剧情防死锁回归守卫', () => {
  afterEach(() => {
    closeTalkForce();
    resetStory();
    ch1.resetChapterForTests();
    resetCombat();
    resetRelics();
  });

  it('第5章 viewCloud 一刷正常播完，二刷菜单始终保留独立离开按钮且点离开能真实回自由态继续交互', async () => {
    ch1.resetChapterForTests();
    resetStory();
    closeTalkForce();
    await enterMap('ch5-market-a', { place: true });
    ch1.noteLoadedPlace('ch5-market-a');

    // 第一次：播青芜望云原剧情并落 CH05_qingwu_wish
    ch1.interact('viewCloud');
    expect(story.talkId).toBeTruthy();
    await drainTalk();
    expect(ch1.chapter.CH05_qingwu_wish).toBe(true);
    expect(story.talkId).toBe('');

    // 第二次：进入 ch5-view-menu
    ch1.interact('viewCloud');
    for (let i = 0; i < 30 && !story.choices; i++) advanceTalk();
    expect(story.scriptId).toBe('ch5-view-menu');
    expect(Array.isArray(story.choices)).toBe(true);

    // 乱点两轮闲聊按钮后，离开按钮必须每次都还在（证明闲聊回环不会吞掉出口）
    for (let round = 0; round < 2; round++) {
      const leaveBtn = story.choices.find((c) => c.id === 'viewLeave');
      expect(leaveBtn, '菜单中必须直接显示独立的「先走吧，风大了。」按钮').toBeTruthy();
      expect(leaveBtn.choiceIds, '离开按钮绝不能被合并进闲聊桶').toBeUndefined();
      const nonLeave = story.choices.filter((c) => c.id !== 'viewLeave');
      for (const b of nonLeave.slice(0, 1)) {
        choose(b.id);
        for (let k = 0; k < 60 && story.talkId; k++) {
          if (story.choices) break;
          advanceTalk();
        }
        expect(story.choices?.some((c) => c.id === 'viewLeave'), '闲聊回到菜单后离开按钮必须仍在').toBe(true);
      }
    }

    // 点击离开：播完收尾旁白后必须真正关闭对话回自由态
    expect(choose('viewLeave')).toBe(true);
    for (let i = 0; i < 20 && story.talkId; i++) {
      expect(story.choices).toBeFalsy(); // 收尾旁白不再弹出菜单
      advanceTalk();
    }
    expect(story.talkId).toBe('');
    expect(story.text).toBe('');
    expect(story.choices).toBeNull();

    // 回自由态后还能正常点击其他热点（例如问路或去灯街）
    expect(() => ch1.spots()).not.toThrow();
    expect(ch1.spots().length).toBeGreaterThan(0);
  });

  it('全剧本菜单死锁扫描：所有菜单在各 when 状态下均非空可点且存在退出路径', () => {
    const LINES = loadAllLines();
    const menus = Object.values(LINES).filter((l) => Array.isArray(l.choices));
    expect(menus.length).toBeGreaterThan(100);

    const traps = [];
    for (const line of menus) {
      // 收集该菜单相关 when 键
      const keyVals = new Map();
      let hasFork = false;
      const scanW = (w) => {
        if (!w) return;
        if (w.fork != null || w.forkNot != null) hasFork = true;
        for (const f of [w.flag, w.flagNot]) if (f) keyVals.set(f, new Set([true, false]));
        for (const spec of [w.flagEq, w.flagNe]) {
          if (spec) for (const [k, v] of Object.entries(spec)) {
            if (!keyVals.has(k)) keyVals.set(k, new Set([true, false]));
            keyVals.get(k).add(v);
          }
        }
      };
      for (const c of line.choices) {
        scanW(c.when);
        for (const l of collectChain(LINES, c.next, {})) scanW(l.when);
      }
      const keys = [...keyVals.keys()];
      const baseStates = [];
      const count = keys.length <= 8 ? (1 << keys.length) : 96;
      for (let m = 0; m < count; m++) {
        const st = {};
        keys.forEach((k, idx) => {
          const vals = [...keyVals.get(k)];
          st[k] = keys.length <= 8 ? !!(m & (1 << idx)) : vals[(m + idx) % vals.length];
        });
        if (hasFork) st.fork = m % 2 === 0 ? 'together' : 'alone';
        baseStates.push(st);
        for (const k of keys) {
          for (const v of keyVals.get(k)) {
            if (typeof v === 'string') baseStates.push({ ...st, [k]: v });
          }
        }
      }

      for (const base of baseStates) {
        for (const relicAll of [false, true]) {
          const startSt = { ...base, __relicAll: relicAll };
          // 先校验 startSt 下按钮非空且 previewMenuChoices 结果 ≤3（源测试已测契约，这里重点防 choices=[] 死锁）
          const bf0 = planButtons(LINES, line, startSt);
          if (bf0.empty || !bf0.buttons.length) {
            traps.push(`菜单 ${line.id} 在状态 ${JSON.stringify(base)} 下可见选项为空（会产生空 choices 死锁）`);
            break;
          }
          // BFS（含剧本 set 状态转移）检查是否存在退出到自由态的路径；步数上限防爆
          const q = [{ menuId: line.id, st: startSt }];
          const seen = new Set([JSON.stringify([line.id, startSt])]);
          let hasExit = false;
          let steps = 0;
          while (q.length && steps < 1200) {
            steps++;
            const cur = q.shift();
            const cl = LINES[cur.menuId];
            if (!cl?.choices) { hasExit = true; break; }
            const pb = planButtons(LINES, cl, cur.st);
            if (pb.empty) break;
            for (const btn of pb.buttons) {
              let nextSt = { ...cur.st };
              if (!btn.isMerged) {
                if (btn.items[0]?.next) nextSt = applyChainSet(collectChain(LINES, btn.items[0].next, cur.st), nextSt);
              } else {
                for (const it of btn.items) if (it.next) nextSt = applyChainSet(collectChain(LINES, it.next, cur.st), nextSt);
              }
              const nm = nextMenuAfterButton(LINES, btn, cur.st);
              if (!nm || !LINES[nm]?.choices) { hasExit = true; break; }
              const key = JSON.stringify([nm, nextSt]);
              if (!seen.has(key)) { seen.add(key); q.push({ menuId: nm, st: nextSt }); }
            }
            if (hasExit) break;
          }
          if (!hasExit) {
            traps.push(`菜单 ${line.id} 在状态 ${JSON.stringify(base)} (relicAll=${relicAll}) 下陷入无出口菜单死锁环`);
            break;
          }
        }
        if (traps.some((t) => t.startsWith(`菜单 ${line.id} `))) break;
      }
    }
    expect(traps).toEqual([]);
  });

  it('第7章 ch7HoldDone=true 但人仍在 ch7-gate 时，主线按钮与旧城门交互都能自愈切到 ch8-fall', async () => {
    ch1.resetChapterForTests();
    resetStory();
    closeTalkForce();
    await enterMap('ch7-gate', { place: 'gateFront' });
    ch1.noteLoadedPlace('ch7-gate');
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.picked.ch7HoldDone = true;
    ch1.chapter.picked.ch7HanshuDefeated = true;

    // 记事文案应为引导主动点击门隙，而非误导「稍候自动切入」
    const j = buildJournal(ch1.chapter, { relics: {} });
    expect(j.mainGoal.title).not.toContain('等待坠入血海转场完成');

    // 方式一：主线按钮 ch7RiftSurge
    const sp = ch1.spots();
    expect(sp.some((s) => s.id === 'ch7RiftSurge')).toBe(true);
    ch1.interact('ch7RiftSurge');
    // 异步动态 import 目标地图模块在并发跑测高负载时可能超过 200ms，放宽轮询窗口至 1.5s（契约不变：无需玩家再操作即自动切图）
    for (let i = 0; i < 150 && getMapId() !== 'ch8-fall'; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(getMapId()).toBe('ch8-fall');

    // 方式二：退回 ch7-gate 后点旧城门 ch7OldGate
    await enterMap('ch7-gate', { place: 'gateFront' });
    ch1.noteLoadedPlace('ch7-gate');
    ch1.interact('ch7OldGate');
    // 异步动态 import 目标地图模块在并发跑测高负载时可能超过 200ms，放宽轮询窗口至 1.5s（契约不变：无需玩家再操作即自动切图）
    for (let i = 0; i < 150 && getMapId() !== 'ch8-fall'; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(getMapId()).toBe('ch8-fall');
  });

  it('GameHud 在选项菜单展示时允许 Esc / openMenu 打开系统菜单（读档自救双保险）', () => {
    const hudSrc = fs.readFileSync(path.resolve(__dirname, '../GameHud.jsx'), 'utf8');
    expect(hudSrc).toContain('inChoiceMenu');
    expect(hudSrc).toMatch(/if \(story\.talkId && !inChoiceMenu\)/);
    expect(hudSrc).toMatch(/if \(isStoryPresentationBusy\(\) && !inChoiceMenu\) return;/);
  });
});
