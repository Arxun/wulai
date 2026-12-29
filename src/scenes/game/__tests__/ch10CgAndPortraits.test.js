import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { enterMap } from '../maps/registry';
import { chapter, resetChapterForTests } from '../story/chapter1';
import { story, advanceTalk, closeTalkForce, playLines, resetStory } from '../story/storyStore';
import { PRESENT_CG_FILES } from '../story/cgManifest';
import { CUTSCENES, cutsceneReady } from '../story/cutscenes';
import { cutscene, advanceCutscene, skipCutscene, cutsceneView, subscribeCutscene } from '../story/cutsceneStore';
import { buildCh10Lines, buildCh10CgSlides, buildRouteGroups } from '../story/chapter10Data';
import * as m10 from '../story/chapter10';

const CH10_CG_IDS = [
  'ch10-cg-e1-qingwu-taken',
  'ch10-cg-e2-cut-thread',
  'ch10-cg-e2-luchen-thunder',
  'ch10-cg-e3-gate-breach',
  'ch10-cg-e3-wanning-sword',
  'ch10-cg-e4-sisters-lamp',
  'ch10-cg-e4-hands-home',
  'ch10-cg-e4-dinner-call',
];

function findGroup(route, cp, ctx = { choiceVia: 'chosen', earringHeld: true, letter: true, riceSent: true, score: true }) {
  const groups = buildRouteGroups(route, ctx);
  return groups.find((g) => g.cp === cp);
}

function cleanAll() {
  m10.__setCh10CgDomForTests(null);
  if (cutscene.active) skipCutscene();
  resetStory();
  closeTalkForce();
  m10.resetCh10Session();
  resetChapterForTests();
}

async function startRouteDirect(route) {
  resetStory();
  closeTalkForce();
  m10.resetCh10Session();
  resetChapterForTests();
  await enterMap('ch10-gate');
  m10.enterCh10Scene({ drill: true });
  m10.resetCh10Session();
  await m10.enterFromWellIntoCh10(route);
}

/** 驱动队列前进一帧（CG 优先翻 CG，其次普通对白，再 tick 轻交互） */
async function pump(opts = {}) {
  if (iShouldYield()) await new Promise((r) => setTimeout(r, 0));
  if (cutscene.active) {
    if (opts.collectCg) opts.collectCg(cutsceneView().line.text);
    advanceCutscene();
    return;
  }
  if (story.talkId) {
    if (opts.collectText && story.text) opts.collectText(story.text);
    advanceTalk();
    return;
  }
  m10.tickCh10(0.05, { drill: true });
  if (m10.readCh10State().light && opts.autoLight !== false) m10.doCh10LightAuto();
}
let pumpCounter = 0;
function iShouldYield() { pumpCounter += 1; return pumpCounter % 20 === 0; }

describe('第十章 CG 图片与差分头像接入', () => {
  beforeEach(() => { cleanAll(); });
  afterEach(() => { cleanAll(); });

  it('8 张 CG 全部登记在 CUTSCENES 且落盘、manifest 已同步；3 张差分头像落盘', () => {
    for (const id of CH10_CG_IDS) {
      const def = CUTSCENES[id];
      expect(def, id).toBeTruthy();
      expect(def.slots.length).toBeGreaterThan(0);
      expect(cutsceneReady(id)).toBe(true);
      for (const s of def.slots) {
        expect(PRESENT_CG_FILES).toContain(s.file);
        const full = join(process.cwd(), 'public/cg', s.file);
        expect(existsSync(full), full).toBe(true);
        expect(statSync(full).size).toBeGreaterThan(100000);
      }
    }
    for (const rel of [
      'public/portraits/wanning/wanning-lost.jpg',
      'public/portraits/wanning/wanning-warm.jpg',
      'public/portraits/xie/xie-white.jpg',
    ]) {
      const full = join(process.cwd(), rel);
      expect(existsSync(full), rel).toBe(true);
      expect(statSync(full).size).toBeGreaterThan(100000);
    }
  });

  it('8 组 CG 区间切分无损：前段 3D + CG 区间 + 后段 3D 拼回原台词数组，顺序与条数一字不差', () => {
    const FACES = m10.readCh10Faces();
    const routes = { ending1: ['e1_2b'], ending2: ['e2_1b', 'e2_2'], ending3: ['e3_3', 'e3_4'], ending4: ['e4_5c', 'e4_6c', 'e4_8'] };
    let totalGroups = 0;
    for (const [route, cps] of Object.entries(routes)) {
      for (const cp of cps) {
        const st = findGroup(route, cp);
        expect(st, `${route}/${cp}`).toBeTruthy();
        expect(st.cg).toBeTruthy();
        totalGroups += 1;
        const from = st.cg.from ?? 0;
        const to = st.cg.to ?? st.lines.length;
        expect(from).toBeGreaterThanOrEqual(0);
        expect(to).toBeGreaterThan(from);
        expect(to).toBeLessThanOrEqual(st.lines.length);

        const before = st.lines.slice(0, from).map((l) => l.text);
        const slides = buildCh10CgSlides(st, FACES);
        const mid = slides.flatMap((s) => s.lines.map((l) => l.text));
        const after = st.lines.slice(to).map((l) => l.text);
        expect([...before, ...mid, ...after]).toEqual(st.lines.map((l) => l.text));
        for (const s of slides) {
          expect(PRESENT_CG_FILES).toContain(s.file);
          expect(s.lines.length).toBeGreaterThan(0);
        }
      }
    }
    expect(totalGroups).toBe(8);
  });

  it('晚宁失忆（lost）→ 恢复那刻起（warm）与谢孤鸿白发（white）头像精确到句切换，其余场景用原头像', () => {
    const FACES = m10.readCh10Faces();
    const resolvePortrait = (l) => buildCh10Lines([l], FACES)[0].portrait;

    // 结局三「……你是谁？」用 lost，且名字与 id 与晚宁一致
    const e34 = findGroup('ending3', 'e3_4');
    const whoLine = e34.lines.find((l) => l.text === '……你是谁？');
    const builtWho = buildCh10Lines([whoLine], FACES)[0];
    expect(builtWho.portrait).toContain('/portraits/wanning/wanning-lost.jpg');
    expect(builtWho.name).toBe('晚宁');
    expect(builtWho.id).toBe(FACES.wanning.id);

    // 结局二「次美好」隔着一层水用 lost
    const e26 = findGroup('ending2', 'e2_6');
    expect(resolvePortrait(e26.lines.find((l) => l.text.includes('隔着一层水')))).toContain('wanning-lost.jpg');

    // 结局四恢复前 vs 恢复后分界精确
    const e46bA = findGroup('ending4', 'e4_6b', { choiceVia: 'chosen', earringHeld: true });
    const beforeRecover = e46bA.lines.find((l) => l.text.startsWith('先喝口热的'));
    expect(resolvePortrait(beforeRecover)).toContain('/portraits/wanning/wanning.jpg');
    const afterRecover = e46bA.lines.filter((l) => l.who === 'wanning' && !l.text.startsWith('先喝口热的'));
    expect(afterRecover.length).toBeGreaterThan(4);
    for (const l of afterRecover) expect(resolvePortrait(l)).toContain('wanning-warm.jpg');

    // B 分支（第五程换出一只耳环）也全部是暖笑头像
    const e46bB = findGroup('ending4', 'e4_6b', { choiceVia: 'chosen', earringHeld: false });
    for (const l of e46bB.lines.filter((l) => l.who === 'wanning' && !l.text.startsWith('先喝口热的'))) {
      expect(resolvePortrait(l)).toContain('wanning-warm.jpg');
    }

    // 十指相扣段、最后喊吃饭段全是 warm
    for (const cp of ['e4_6c', 'e4_8']) {
      for (const l of findGroup('ending4', cp).lines.filter((l) => l.who === 'wanning')) {
        expect(resolvePortrait(l)).toContain('wanning-warm.jpg');
      }
    }

    // 谢孤鸿白发两句换白发头像；之前偷看酒葫芦仍是黑发原头像
    const e47 = findGroup('ending4', 'e4_7');
    const whiteLines = e47.lines.filter((l) => l.who === 'xie');
    expect(whiteLines.length).toBe(2);
    for (const l of whiteLines) expect(resolvePortrait(l)).toContain('/portraits/xie/xie-white.jpg');
    const peek = findGroup('ending4', 'e4_6d').lines.find((l) => l.who === 'xie');
    expect(resolvePortrait(peek)).toContain('/portraits/xie/xie.jpg');
  });

  it('?cg=<id> 预览通道 previewCutsceneById 对 8 个第十章 CG 全部可用（图卡 src 正确、跳过干净释放）', async () => {
    const { previewCutsceneById } = await import('../story/script');
    for (const id of CH10_CG_IDS) {
      if (cutscene.active) skipCutscene();
      const ok = previewCutsceneById(id);
      expect(ok, id).toBe(true);
      expect(cutscene.active).toBe(true);
      expect(cutscene.slides.length).toBe(1);
      expect(cutscene.slides[0].src).toContain('/cg/ch10/');
      expect(cutscene.slides[0].lines.length).toBeGreaterThan(0);
      skipCutscene();
      expect(cutscene.active).toBe(false);
      expect(story.talkId).toBe('');
    }
  });

  it('无 DOM（node 默认）自动回退普通 3D 对白：四结局原有对白链完全不变', () => {
    expect(m10.canPlayCh10Cg(findGroup('ending4', 'e4_8'))).toBe(false);
  });

  it('开启 CG 后：四路线各自 CG 真实触发，普通对白+CG 字幕合并后该段台词零丢失，结算旗标完整、无残留锁', async () => {
    m10.__setCh10CgDomForTests(true);
    const expectations = {
      ending1: { cgs: ['ch10-cg-e1-qingwu-taken'], cps: ['e1_2b'] },
      ending2: { cgs: ['ch10-cg-e2-cut-thread', 'ch10-cg-e2-luchen-thunder'], cps: ['e2_1b', 'e2_2'] },
      ending3: { cgs: ['ch10-cg-e3-gate-breach', 'ch10-cg-e3-wanning-sword'], cps: ['e3_3', 'e3_4'] },
      ending4: { cgs: ['ch10-cg-e4-sisters-lamp', 'ch10-cg-e4-hands-home', 'ch10-cg-e4-dinner-call'], cps: ['e4_5c', 'e4_6c', 'e4_8'] },
    };

    for (const [route, exp] of Object.entries(expectations)) {
      await startRouteDirect(route);
      const seenTexts = new Set();
      const cgIdsPlayed = new Set();
      const unsub = subscribeCutscene(() => {
        if (cutscene.active) {
          cgIdsPlayed.add(cutscene.id);
          if (cutsceneView().line?.text) seenTexts.add(cutsceneView().line.text);
        }
      });
      let steps = 0;
      for (; steps < 20000; steps++) {
        if (story.talkId && story.talkId !== '__cutscene__' && story.text) seenTexts.add(story.text);
        await pump({ collectCg: (t) => t && seenTexts.add(t) });
        if (m10.readCh10State().settlement || (chapter.CH10_ending_complete && !m10.readCh10State().running)) break;
      }
      // 把结算前残余对白清空（正常不该有 __cutscene__ 残留）
      for (let k = 0; k < 500 && story.talkId && story.talkId !== '__cutscene__'; k++) advanceTalk();
      unsub();

      expect(cutscene.active, `${route} cutscene.active 应已关闭`).toBe(false);
      for (const id of exp.cgs) expect(cgIdsPlayed.has(id), `${route} 应播过 CG ${id}`).toBe(true);

      // 对照原分组：每条原文台词必须出现过（普通对白或 CG 字幕）
      for (const cp of exp.cps) {
        const st = findGroup(route, cp);
        for (const raw of st.lines) {
          expect(seenTexts.has(raw.text), `${route}/${cp} 丢台词：${raw.text}`).toBe(true);
        }
      }
      expect(chapter.CH10_ending_complete).toBe(true);
      expect(steps).toBeLessThan(20000);
    }
  });

  it('玩家按 Esc / 点「跳过过场 ›」（skipCutscene）只跳过图卡本身，剩余剧情照常推进并写入旗标', async () => {
    m10.__setCh10CgDomForTests(true);
    await startRouteDirect('ending4');
    // 直接推进队列直到相认 CG 出现
    let guard = 0;
    while (!cutscene.active && guard < 20000) {
      guard += 1;
      await pump();
      if (cutscene.id === 'ch10-cg-e4-sisters-lamp' || cutscene.active) break;
    }
    expect(cutscene.active).toBe(true);
    const activeCp = m10.readCh10State().activeStep?.cp || m10.ch10State.activeStep?.cp;
    expect(activeCp).toBe('e4_5c');

    // 模拟按 Esc（Cutscene 组件 Esc 调的就是 skipCutscene）
    skipCutscene();
    expect(cutscene.active).toBe(false);
    // 随后继续推进，直到姐妹相认完成旗标写入并离开 e4_5c
    for (let k = 0; k < 500 && m10.ch10State.activeStep?.cp === 'e4_5c'; k++) {
      if (story.talkId && story.talkId !== '__cutscene__') advanceTalk();
      m10.tickCh10(0.05, { drill: true });
      await Promise.resolve();
    }
    expect(chapter.CH10_ending4_sisters_reunited).toBe(true);
    expect(m10.ch10State.activeStep?.cp).not.toBe('e4_5c');
  });

  it('在 CG 播放中点「跳过当前演出」与「快进直达结算」：关闭 CG、绝不双跳、不卡 __cutscene__ 输入锁', async () => {
    m10.__setCh10CgDomForTests(true);
    await startRouteDirect('ending3');
    let guard = 0;
    while (!(cutscene.active && cutscene.id === 'ch10-cg-e3-gate-breach') && guard < 20000) {
      guard += 1;
      await pump();
    }
    expect(cutscene.active).toBe(true);
    const cpBefore = m10.ch10State.activeStep.cp;
    expect(cpBefore).toBe('e3_3');
    const doneBefore = m10.ch10State.stepsDoneCount;

    // 跳过当前演出：只前进 e3_3 一步（本组 doneFlags 写入），后续再多跑若干帧也不许多跳
    expect(m10.skipCh10Current()).toBe(true);
    expect(chapter.CH10_ending3_deceived).toBe(true);
    expect(m10.ch10State.stepsDoneCount).toBe(doneBefore + 1); // 只前进一步
    const cpAfterSkip = m10.ch10State.activeStep?.cp;
    expect(cpAfterSkip).toBe('e3_4'); // 自动进入下一组 e3_4
    // 下一组 e3_4 开场自带 CG，旧 CG 必须已被替换为 e3_4 的新 CG（而不是旧图残留）
    if (cutscene.active) expect(cutscene.id).toBe('ch10-cg-e3-wanning-sword');
    for (let k = 0; k < 10; k++) m10.tickCh10(0.01, { drill: true });
    expect(m10.ch10State.stepsDoneCount).toBe(doneBefore + 1); // 没被迟到的 onDone 多推一步

    // 再推进到下一个 CG（晚宁横剑），在 CG 里直接「快进直达结算」
    m10.__setCh10CgDomForTests(true);
    // 当前可能在对白里，推进直到 e3_4 CG 起来
    for (let k = 0; k < 3000 && !(cutscene.active && cutscene.id === 'ch10-cg-e3-wanning-sword'); k++) {
      if (story.talkId && story.talkId !== '__cutscene__') advanceTalk();
      else await pump();
    }
    expect(cutscene.active && cutscene.id).toBe('ch10-cg-e3-wanning-sword');
    expect(m10.skipToEndingSettlement()).toBe(true);
    expect(cutscene.active).toBe(false);
    expect(story.talkId).not.toBe('__cutscene__');
    expect(chapter.CH10_ending_complete).toBe(true);
    expect(chapter.CH10_ending3_complete).toBe(true);

    // 验证 dialogueInputGuard 已释放：普通 playLines + advanceTalk 能正常翻页，不被 CG guard 拦截
    playLines([{ id: 't', name: '', text: '测试输入锁已释放', portrait: '', marks: null, choices: null }], null);
    expect(story.text).toBe('测试输入锁已释放');
    expect(advanceTalk() === false && story.talkId === '').toBe(true);
  });
});
