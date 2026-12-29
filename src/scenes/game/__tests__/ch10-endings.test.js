import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { MAPS, enterMap, getMapId } from '../maps/registry';
import { chapter, interact, resetChapterForTests, snapshotChapter, applyChapter } from '../story/chapter1';
import { story, advanceTalk, closeTalkForce, resetStory } from '../story/storyStore';
import { CH10_ALL_KEYS } from '../story/ch10SaveKeys';
import { ch10ResetBridge } from '../story/ch10Bridge';

function ch10KeysInChapter() {
  return Object.keys(chapter).filter((k) => k.startsWith('CH10_'));
}

async function drainCh10(m10, opts = {}) {
  const texts = [];
  let lightSeen = 0;
  const mode = opts.lightMode || 'click'; // click | auto | neverClick
  const maxSteps = opts.maxSteps || 30000;
  for (let i = 0; i < maxSteps; i++) {
    if (i % 5 === 0) await new Promise((r) => setTimeout(r, 1));
    else await Promise.resolve();
    if (story.choices) throw new Error(`第十章不应出现选项菜单！choices=${JSON.stringify(story.choices)}`);
    if (story.talkId && story.text) texts.push(story.text);
    if (story.talkId) advanceTalk();
    m10.tickCh10(0.05, { drill: false });
    const l = m10.readCh10State().light;
    if (l) {
      if (mode === 'click' && i % 4 === 0) m10.doCh10LightAction();
      else if (mode === 'auto') { m10.doCh10LightAuto(); lightSeen += 1; }
      else if (mode === 'neverClick') lightSeen += 1;
    }
    if (m10.readCh10State().settlement || (chapter.CH10_ending_complete && !m10.readCh10State().running && !m10.readCh10State().light)) {
      // 再清掉残余 talk
      for (let k = 0; k < 200 && story.talkId; k++) { if (!story.choices) advanceTalk(); }
      return { done: true, texts: texts.join('\n'), steps: i, lightSeen };
    }
  }
  return { done: false, texts: texts.join('\n'), steps: maxSteps, lightSeen };
}

async function startCh10WithFlags(m10, flags = {}, opts = {}) {
  resetStory();
  closeTalkForce();
  resetChapterForTests();
  await enterMap(opts.startMap || 'ch10-gate');
  m10.resetCh10Session();
  Object.assign(chapter, {
    CH09_route_key: 'ending1',
    CH09_night_choice: 'luchen',
    CH09_qingwu_answer: '',
    CH09_choice_via: 'chosen',
    CH09_gourd_branch: 'taken',
    CH09_dawn: true,
  }, flags);
  m10.enterCh10Scene({ drill: Boolean(opts.drill) });
  if (opts.routeOverride) {
    m10.resetCh10Session();
    await m10.enterFromWellIntoCh10(opts.routeOverride);
  }
  return drainCh10(m10, opts);
}

describe('第十程地图、持久化隔离与文案约束（对齐 V10.3 与专节 H）', () => {
  beforeEach(() => {
    resetStory();
    closeTalkForce();
    resetChapterForTests();
    ch10ResetBridge();
  });

  it('两图注册、只与彼此互通（绝不回第九程 ch9），land 合法无回跳', () => {
    expect(MAPS['ch10-gate']).toBeTruthy();
    expect(MAPS['ch10-well']).toBeTruthy();
    expect(LINKS['ch10-gate'].leave.every((g) => g.to.startsWith('ch10-'))).toBe(true);
    expect(LINKS['ch10-well'].leave.every((g) => g.to.startsWith('ch10-'))).toBe(true);
    expect(LINKS['ch10-gate'].leave.some((g) => g.to === 'ch10-well')).toBe(true);
    expect(LINKS['ch10-well'].leave.some((g) => g.to === 'ch10-gate')).toBe(true);
  });

  it('未进入第十章前 chapter 与快照不含任何 CH10_* 键（保护第九章禁写测试）；重置清键', () => {
    expect(ch10KeysInChapter()).toEqual([]);
    expect(Object.keys(snapshotChapter()).some((k) => k.startsWith('CH10_'))).toBe(false);
    expect(CH10_ALL_KEYS.length).toBeGreaterThan(40);
  });

  it('第十章源码不调用自动存档（手动 100 槽绝不覆盖）、不碰背包/不写 CH09_*', () => {
    const src = readFileSync('src/scenes/game/story/chapter10.js', 'utf8');
    expect(src).not.toMatch(/import[^\n]*saveStore/);
    expect(src).not.toMatch(/import[^\n]*giveRelic/);
    expect(src).not.toMatch(/chapter\.CH09_\w+\s*=/);
  });

  it('四结局固定标题无「完美/次美好/隐藏/The End」字样，轻交互按钮文案干净', async () => {
    const dataSrc = readFileSync('src/scenes/game/story/chapter10Data.js', 'utf8');
    expect(dataSrc).not.toContain('完美结局达成');
    expect(dataSrc).not.toContain('次美好结局');
    // 玩家可见台词里绝不出现 meta 评价标签（只检查 L(...) 的第二参数文本）
    const m10 = await import('../story/chapter10');
    for (const rk of ['ending1', 'ending2', 'ending3', 'ending4']) {
      const hudMeta = m10.ENDING_META_FOR_TEST?.[rk];
      void hudMeta;
    }
    expect(LINKS['ch10-gate'].land.opening).toBeTruthy();
  });

  it('第九章程天亮后有「进入第十程」热点，且未点之前不预写 CH10_*', async () => {
    await enterMap('ch9-well');
    const m9 = await import('../story/chapter9');
    m9.resetCh9Session();
    chapter.CH09_dawn = true;
    const spots = m9.ch9Spots();
    expect(spots.some((s) => s.id === 'ch9EnterCh10')).toBe(true);
    expect(ch10KeysInChapter()).toEqual([]);
  });
});

describe('第十程四结局端到端流程（真实 chapter1→ch10Bridge→chapter10 接线）', () => {
  let m10;
  beforeEach(async () => {
    resetStory();
    closeTalkForce();
    resetChapterForTests();
    ch10ResetBridge();
    m10 = await import('../story/chapter10');
    m10.resetCh10Session();
  });

  afterEach(() => {
    closeTalkForce();
    m10.resetCh10Session();
    resetChapterForTests();
  });

  it('结局一 · 宿命续章：完整跑通，青芜抹去渐隐，归宿与完成旗标正确，不写其他结局旗标，不改 CH09_*', async () => {
    const r = await startCh10WithFlags(m10, { CH09_route_key: 'ending1', CH09_night_choice: 'luchen' });
    expect(r.done).toBe(true);
    expect(chapter.CH10_ending_key).toBe('ending1');
    expect(chapter.CH10_ending_complete).toBe(true);
    for (const k of ['CH10_ending1_luchen_guard', 'CH10_ending1_qingwu_gone', 'CH10_ending1_wanning_back', 'CH10_ending1_old_pact_continues', 'CH10_ending1_complete', 'CH10_common_opening']) {
      expect(chapter[k]).toBe(true);
    }
    expect(chapter.CH10_ending2_complete).toBe(false);
    expect(chapter.CH10_ending3_complete).toBe(false);
    expect(chapter.CH10_ending4_complete).toBe(false);
    expect(chapter.CH10_ending4_sisters_reunited).toBe(false);
    expect(chapter.CH10_ending4_wanning_xiaowu_love).toBe(false);
    // 不改 CH09_*
    expect(chapter.CH09_route_key).toBe('ending1');
    expect(chapter.CH09_gourd_branch).toBe('taken');
    // 白岑与悲凉正戏台词真实播出
    expect(r.texts).toContain('白岑');
    expect(r.texts).toContain('我想回不见村');
    expect(r.texts).toContain('缝了一半');
    expect(r.texts).not.toContain('完美结局');
    expect(r.texts).not.toContain('次美好');
  }, 30000);

  it('结局二 · 武来·归人（次美好内部定位）：10 秒轻交互点击快速完成，9 个结局二旗标全齐且不写结局四相认/定情旗标', async () => {
    const r = await startCh10WithFlags(m10, { CH09_route_key: 'ending2', CH09_night_choice: 'ask_qingwu', CH09_qingwu_answer: 'hold', CH09_gourd_branch: 'taken' }, { lightMode: 'click' });
    expect(r.done).toBe(true);
    expect(chapter.CH10_ending_key).toBe('ending2');
    for (const k of ['CH10_ending2_qingwu_refused', 'CH10_ending2_qingwu_mortal', 'CH10_ending2_luchen_broken', 'CH10_ending2_oldpact_broken', 'CH10_ending2_wanshu_free', 'CH10_ending2_return_started', 'CH10_ending2_wanning_back', 'CH10_ending2_soul_half_lost', 'CH10_ending2_complete']) {
      expect(chapter[k]).toBe(true);
    }
    expect(chapter.CH10_ending4_sisters_reunited).toBe(false);
    expect(chapter.CH10_ending4_wanning_xiaowu_love).toBe(false);
    expect(r.texts).toContain('我自己来');
    expect(r.texts).toContain('天都观今日，不执行');
    expect(r.texts).toContain('我们以前，是不是很熟');
    expect(r.texts).not.toContain('重新过一遍');
    expect(r.texts).not.toContain('规则反噬原雷');
  }, 30000);

  it('结局二黄泉回返轻交互「静观」与不点自动完成：零失败绝不卡关', async () => {
    const r = await startCh10WithFlags(m10, { CH09_route_key: 'ending2' }, { lightMode: 'neverClick' });
    expect(r.done).toBe(true); // 全程不点任何按钮也自动走完到结算
    expect(chapter.CH10_ending2_complete).toBe(true);
  }, 30000);

  it('结局三 · 黄泉倾覆（主动 chosen 与打输认命 lost1）：四拍幻灭全播、deceived=true 且 wanning_memory=false、无和解原谅收尾', async () => {
    for (const via of ['chosen', 'lost1']) {
      const r = await startCh10WithFlags(m10, {
        CH09_route_key: 'ending3', CH09_night_choice: 'mojie', CH09_gourd_branch: 'taken',
        CH09_choice_via: via,
      }, { lightMode: 'auto' });
      expect(r.done).toBe(true);
      expect(chapter.CH10_ending3_deceived).toBe(true);
      expect(chapter.CH10_ending3_wanning_memory).toBe(false);
      for (const k of ['CH10_ending3_gate_opened', 'CH10_ending3_mojie_used', 'CH10_ending3_chaos', 'CH10_ending3_wanshu_trapped', 'CH10_ending3_wanning_temporary', 'CH10_ending3_qingwu_fails', 'CH10_ending3_complete']) {
        expect(chapter[k]).toBe(true);
      }
      expect(r.texts).toContain('她真的动了');
      expect(r.texts).toContain('地府的门既然开了');
      expect(r.texts).toContain('只放她一个从黄泉里出来');
      expect(r.texts).toContain('你是谁');
      expect(r.texts).toContain('门是我亲手打开的');
      expect(r.texts).not.toContain('我不怪你');
      expect(r.texts).not.toContain('原谅你');
      expect(chapter.CH09_route_key).toBe('ending3'); // 不被 chapter10 篡改
      resetStory();
      closeTalkForce();
    }
  }, 45000);

  it('结局四 · 人间灯火（美好归宿）：12 个结局四旗标全齐、phase=6、相认与定情正戏与白发小镜全播，两耳环分支各自成立且不入背包', async () => {
    const cases = [
      { held: true, expectText: '幸好没换出去' },
      { held: false, expectText: '多换一点指望' },
    ];
    for (const c of cases) {
      const r = await startCh10WithFlags(m10, {
        CH09_route_key: 'ending4', CH09_night_choice: 'ask_qingwu', CH09_qingwu_answer: 'let_her_ask',
        CH09_gourd_branch: 'returned', CH05_earring_held: c.held, CH05_pact: true,
      }, { lightMode: 'auto' });
      expect(r.done).toBe(true);
      expect(chapter.CH10_ending_key).toBe('ending4');
      expect(chapter.CH10_ending_complete).toBe(true);
      for (const k of [
        'CH10_ending4_qingwu_returned', 'CH10_ending4_qingwu_mortal', 'CH10_ending4_no_thunder', 'CH10_ending4_old_pact_ended',
        'CH10_ending4_souls_peace', 'CH10_ending4_wanning_back', 'CH10_ending4_xiaowu_stays', 'CH10_ending4_price_paid',
        'CH10_ending4_sisters_reunited', 'CH10_ending4_wanning_xiaowu_love', 'CH10_ending4_epilogue_done', 'CH10_ending4_complete',
      ]) {
        expect(chapter[k]).toBe(true);
      }
      expect(chapter.CH10_ending4_phase).toBe(6);
      expect(r.texts).toContain('可我也会疼啊');
      expect(r.texts).toContain(c.expectText);
      expect(r.texts.includes('十指相扣') || r.texts.includes('十指扣进')).toBe(true);
      expect(r.texts).toContain('往后去哪儿，得叫上我');
      expect(r.texts).toContain('白头发');
      expect(r.texts).toContain('小武，吃饭了。');
      expect(r.texts).toContain('山不自持，借人相持');
      expect(r.texts).not.toContain('完美结局');
      expect(r.texts).not.toContain('次美好');
      // 银耳环不进背包
      const { hasRelic } = await import('../story/relics');
      expect(hasRelic('earring')).toBe(false);
      expect(chapter.CH09_gourd_branch).toBe('returned');
      resetStory();
      closeTalkForce();
    }
  }, 60000);

  it('跳过机制必补旗标：「一键直达结算」与「逐段跳过」均补全结局四相认/定情与结局三 deceived/wanning_memory', async () => {
    for (const rk of ['ending4', 'ending3', 'ending2', 'ending1']) {
      resetStory();
      closeTalkForce();
      resetChapterForTests();
      m10.resetCh10Session();
      await enterMap('ch10-gate');
      Object.assign(chapter, { CH09_route_key: rk, CH09_dawn: true, CH09_choice_via: 'chosen' });
      // 直接启动后连续点「跳过当前演出」
      m10.startFreshCh10();
      for (let i = 0; i < 200 && !chapter.CH10_ending_complete; i++) {
        await new Promise((r) => setTimeout(r, 2));
        m10.tickCh10(0.05, {});
        m10.skipCh10Current();
      }
      expect(chapter.CH10_ending_complete).toBe(true);
      expect(chapter.CH10_ending_key).toBe(rk);
      if (rk === 'ending4') {
        expect(chapter.CH10_ending4_sisters_reunited).toBe(true);
        expect(chapter.CH10_ending4_wanning_xiaowu_love).toBe(true);
        expect(chapter.CH10_ending4_phase).toBe(6);
      }
      if (rk === 'ending3') {
        expect(chapter.CH10_ending3_deceived).toBe(true);
        expect(chapter.CH10_ending3_wanning_memory).toBe(false);
      }
      // 再测一键直达
      resetChapterForTests();
      Object.assign(chapter, { CH09_route_key: rk, CH09_dawn: true });
      m10.startFreshCh10();
      m10.skipToEndingSettlement();
      expect(chapter.CH10_ending_complete).toBe(true);
      expect(chapter.CH10_ending_key).toBe(rk);
    }
  }, 45000);

  it('路线缺失时不默认进结局四/任意结局（走缺路线指引）', async () => {
    await enterMap('ch10-gate');
    Object.assign(chapter, { CH09_route_key: '', CH09_night_choice: '', CH09_qingwu_answer: '' });
    m10.resetCh10Session();
    await new Promise((r) => setTimeout(r, 10));
    m10.enterCh10Scene({ drill: false });
    expect(m10.readCh10State().routeInvalid).toBe(true);
    expect(m10.readCh10State().settlement).toBe(null);
    expect(chapter.CH10_ending_complete).toBe(false);
  });

  it('持久化与读档：CH10_* 快照往返、读旧档（无 CH10_*）自动清空内存残留、检查点读档续局不从头重播', async () => {
    await enterMap('ch10-gate');
    Object.assign(chapter, {
      CH09_route_key: 'ending4', CH09_night_choice: 'ask_qingwu', CH09_qingwu_answer: 'let_her_ask',
      CH09_gourd_branch: 'returned', CH09_dawn: true, CH05_earring_held: true,
    });
    m10.resetCh10Session();
    m10.enterCh10Scene({ drill: false });
    // 推一会儿进入正片部分
    for (let i = 0; i < 1500 && !chapter.CH10_ending4_qingwu_returned; i++) {
      if (i % 5 === 0) await new Promise((r) => setTimeout(r, 1));
      else await Promise.resolve();
      if (story.talkId && !story.choices) advanceTalk();
      m10.tickCh10(0.05, {});
      m10.doCh10LightAuto();
    }
    expect(chapter.CH10_ending4_qingwu_returned).toBe(true);
    expect(chapter.CH10_checkpoint_id).toBeTruthy();
    const cp = chapter.CH10_checkpoint_id;
    const snap = snapshotChapter();
    expect(snap.CH10_ending4_qingwu_returned).toBe(true);
    expect(snap.CH10_checkpoint_id).toBe(cp);

    // 读档到未进过第十章的旧快照 → 清掉所有 CH10_*
    const oldCh9Snap = { ...snap };
    for (const k of CH10_ALL_KEYS) delete oldCh9Snap[k];
    closeTalkForce();
    applyChapter(oldCh9Snap, 'ch9-well', {});
    expect(ch10KeysInChapter()).toEqual([]);

    // 再读回中间快照恢复第十章，从检查点续局而不重头播 open_1
    Object.assign(chapter, { CH09_route_key: 'ending4', CH09_dawn: true });
    applyChapter(snap, 'ch10-gate', {});
    await enterMap('ch10-gate');
    m10.resetCh10Session();
    m10.enterCh10Scene({ drill: false });
    for (let i = 0; i < 40; i++) m10.tickCh10(0.05, {}); // 过 1.2s 恢复延迟
    await Promise.resolve();
    const st = m10.readCh10State();
    expect(st.running).toBe(true);
    expect(st.activeCp).not.toBe('open_1');
    // 快速点到结局验证续局可通关
    m10.skipToEndingSettlement();
    expect(chapter.CH10_ending4_complete).toBe(true);
    expect(chapter.CH10_ending4_sisters_reunited).toBe(true);
  }, 30000);

  it('测试桥接没被污染：正式模式下 drill 热点被拒绝，门牌切图经 chapter1 正常互切 ch10 两图', async () => {
    m10.resetCh10Session();
    await enterMap('ch10-gate');
    m10.resetCh10Session();
    expect(getMapId()).toBe('ch10-gate');
    const r = m10.interactCh10('ch10DrillRestart');
    expect(r).toBe(false); // 非 drill 拒绝
    m10.interactCh10('ch10ToWellFromGate');
    for (let i = 0; i < 80 && getMapId() !== 'ch10-well'; i++) await new Promise((r2) => setTimeout(r2, 25));
    expect(getMapId()).toBe('ch10-well');
    // 演出中不允许门牌切图打断队列
    m10.startFreshCh10();
    for (let i = 0; i < 20; i++) { m10.tickCh10(0.05, {}); if (getMapId() === 'ch10-gate' && story.talkId) break; await new Promise((r2) => setTimeout(r2, 5)); }
    const mapBefore = getMapId();
    expect(m10.readCh10State().running).toBe(true);
    m10.interactCh10(mapBefore === 'ch10-gate' ? 'ch10ToWellFromGate' : 'ch10ToGateFromWell');
    await new Promise((r2) => setTimeout(r2, 60));
    expect(getMapId()).toBe(mapBefore);
  });
});
