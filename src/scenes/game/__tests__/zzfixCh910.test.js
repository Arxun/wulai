import { parse as babelParse } from '@babel/parser';
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { enterMap } from '../maps/registry';
import { chapter, resetChapterForTests } from '../story/chapter1';
import {
  story, advanceTalk, choose, closeTalkForce, resetStory, setCustomChoose, setDialogueInputGuard,
} from '../story/storyStore';
import { combat, resetCombat } from '../stores/combatStore';
import { cutscene, skipCutscene } from '../story/cutsceneStore';
import { giveRelic, takeRelic, hasRelic, resetRelics } from '../story/relics';
import {
  buildOpeningGroups, buildRouteGroups, buildCh10Lines,
} from '../story/chapter10Data';
import { ch10Rt, ch10ApplyStage, ch10ResetStage } from '../story/ch10RuntimeData';
import {
  GATE_OBSTACLES, WELL_OBSTACLES, ch10BridgeDeckY, ch10StageGroundY,
} from '../maps/ch10SceneData';

const NON_TOPIC_MENU_IDS = new Set(['talk_next_page', 'talk_back', 'talk_close']);

function cleanAll() {
  if (cutscene.active) skipCutscene();
  setDialogueInputGuard(null);
  closeTalkForce();
  setCustomChoose(null);
  resetStory();
  resetChapterForTests();
  resetCombat();
  resetRelics();
  ch10ResetStage();
}

beforeEach(async () => {
  const m9 = await import('../story/chapter9');
  const m10 = await import('../story/chapter10');
  m10.__setCh10CgDomForTests(false);
  m10.resetCh10Session();
  m9.resetCh9Session();
  cleanAll();
});

afterEach(async () => {
  const m9 = await import('../story/chapter9');
  const m10 = await import('../story/chapter10');
  m10.__setCh10CgDomForTests(null);
  m10.resetCh10Session();
  m9.resetCh9Session();
  cleanAll();
});

function checkTalkMenuShape() {
  expect(story.talkId).toBe('narr');
  expect(story.speaker).toBe(''); // 旁白引导句，不挂 NPC 名牌
  expect(Array.isArray(story.choices)).toBe(true);
  expect(story.choices.length).toBeGreaterThan(0);
  expect(story.choices.length).toBeLessThanOrEqual(3);
  for (const c of story.choices) expect(c.label.length, `${c.id} label 超长: ${c.label}`).toBeLessThanOrEqual(20);
}

function topicButtons() {
  return (story.choices || []).filter((c) => !NON_TOPIC_MENU_IDS.has(c.id) && !c.id.startsWith('talk_cat_'));
}

describe('第九章程 · 夜话两层分页菜单（恒 ≤3 按钮、聊过标注、不丢题不死循环）', () => {
  it('陆沉/青芜/谢孤鸿夜话全部题目可达、聊过有标注、每级 ≤3 按钮且最终可正常关闭', async () => {
    await enterMap('ch9-pine');
    chapter.where = 'ch9-pine';
    const m9 = await import('../story/chapter9');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: false });
    Object.assign(chapter, {
      CH09_returned_to_guan: true,
      CH09_xie_guard_seen: true,
      CH09_lu_chen_plan_heard: true,
      CH09_xian_warning_seen: true,
      CH09_mojie_offer_heard: true,
      CH09_xie_gave_gourd: true,
      CH09_route_key: '',
      CH09_night_choice: '',
      CH09_qingwu_answer: '',
      CH09_dawn: false,
    });
    closeTalkForce();
    m9.tickCh9(0.05, { drill: false });
    closeTalkForce();

    const expectedCounts = { luchen: 6, qingwu: 6, xie: 4 };
    const allTopicTexts = [];

    for (const [who, spotId] of [['luchen', 'ch9TalkLuchen'], ['qingwu', 'ch9TalkQingwu'], ['xie', 'ch9TalkXie']]) {
      expect(story.talkId).toBe('');
      expect(m9.interactCh9(spotId)).toBe(true);
      checkTalkMenuShape();

      const catBtns = story.choices.filter((c) => c.id.startsWith('talk_cat_'));
      expect(catBtns.length).toBe(2);
      expect(story.choices.some((c) => c.id === 'talk_close')).toBe(true);
      const doneIds = new Set();

      for (const cat of catBtns) {
        expect(choose(cat.id)).toBe(true);
        let guard = 0;
        while (guard++ < 60) {
          checkTalkMenuShape();
          const unDone = topicButtons().find((b) => !doneIds.has(b.id));
          if (unDone) {
            const tid = unDone.id;
            expect(choose(tid)).toBe(true);
            let g = 0;
            while (story.talkId && !story.choices && g++ < 200) {
              if (story.text) allTopicTexts.push(story.text);
              advanceTalk();
            }
            expect(story.choices, `${who}/${tid} 聊完应自动回到二级菜单`).not.toBe(null);
            checkTalkMenuShape();
            const marked = story.choices.find((c) => c.id === tid);
            expect(marked, `${who}/${tid} 聊完回到当前页应能看到该题`).toBeTruthy();
            expect(marked.label).toContain('（聊过）');
            doneIds.add(tid);
            continue;
          }
          const nextBtn = story.choices.find((c) => c.id === 'talk_next_page');
          if (nextBtn) {
            expect(choose('talk_next_page')).toBe(true);
            continue;
          }
          const backBtn = story.choices.find((c) => c.id === 'talk_back');
          expect(backBtn, '二级菜单必须有返回或翻页出口').toBeTruthy();
          expect(choose('talk_back')).toBe(true);
          break;
        }
        expect(guard).toBeLessThan(60);
        // 每聊完一个分类会回到一级菜单（talk_cat_* 与 talk_close）
        expect(story.choices.some((c) => c.id === 'talk_close')).toBe(true);
        checkTalkMenuShape();
      }

      expect(doneIds.size).toBe(expectedCounts[who]);
      expect(story.choices.some((c) => c.id === 'talk_close')).toBe(true);
      expect(choose('talk_close')).toBe(true);
      expect(story.talkId).toBe('');
      expect(story.choices).toBe(null);
    }

    const joined = allTopicTexts.join('\n');
    expect(joined).toContain('我不进血海，是替你在外头拦着天门探下来的金线');
    expect(chapter.CH09_optional_talk_luchen).toBe(true);
    expect(chapter.CH09_optional_talk_qingwu).toBe(true);
    expect(chapter.CH09_optional_talk_xie).toBe(true);
  });

  it('未交葫芦时 x_t1 不出现且菜单仍 ≤3 按钮可关闭', async () => {
    await enterMap('ch9-pine');
    chapter.where = 'ch9-pine';
    const m9 = await import('../story/chapter9');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: false });
    Object.assign(chapter, {
      CH09_returned_to_guan: true,
      CH09_xie_guard_seen: true,
      CH09_lu_chen_plan_heard: true,
      CH09_xian_warning_seen: true,
      CH09_mojie_offer_heard: true,
      CH09_xie_gave_gourd: false,
    });
    closeTalkForce();
    expect(m9.interactCh9('ch9TalkXie')).toBe(true);
    checkTalkMenuShape();
    const cats = story.choices.filter((c) => c.id.startsWith('talk_cat_'));
    expect(cats.length).toBe(2);
    for (const c of cats) {
      choose(c.id);
      checkTalkMenuShape();
      expect(story.choices.some((x) => x.id === 'x_t1')).toBe(false);
      choose('talk_back');
    }
    expect(choose('talk_close')).toBe(true);
    expect(story.talkId).toBe('');
  });
});

describe('第九章程 · 文案称谓、关键选择代价提示与 zangmen 神兵差分', () => {
  it('runGuard 谢问「晚宁呢？」、葫芦启封一致、branchDone 青芜不再说「先听完」', async () => {
    await enterMap('ch9-pine');
    chapter.where = 'ch9-pine';
    const m9 = await import('../story/chapter9');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: false });
    chapter.CH09_returned_to_guan = true;
    closeTalkForce();

    const collect = () => {
      const out = [];
      let g = 0;
      while (story.talkId && !story.choices && g++ < 200) {
        if (story.text) out.push(story.text);
        advanceTalk();
      }
      closeTalkForce();
      return out.join('\n');
    };

    expect(m9.interactCh9('ch9MainXie')).toBe(true);
    const guardAll = collect();
    expect(guardAll).toContain('晚宁呢？');
    expect(guardAll).not.toContain('青芜呢？');

    chapter.CH09_mojie_offer_heard = true;
    closeTalkForce();
    expect(m9.interactCh9('ch9MainGourd')).toBe(true);
    const gourdAll = collect();
    expect(gourdAll).toContain('往年总舍不得开');
    expect(gourdAll).toContain('今儿陪你开了');

    chapter.CH09_route_key = 'ending2';
    chapter.CH09_night_choice = 'ask_qingwu';
    chapter.CH09_qingwu_answer = 'hold';
    expect(chapter.CH09_dawn).toBe(false);
    expect(m9.interactCh9('ch9TalkQingwu')).toBe(true);
    const qwDone = collect();
    expect(qwDone).toContain('听完了');
    expect(qwDone).not.toContain('先把大家的说法听完吧');
  });

  it('ch9Final 菜单 advance 两次即达且句数不变，label ≤20 字且菜单文本写明代价；立场菜单也写明代价', async () => {
    await enterMap('ch9-pine');
    chapter.where = 'ch9-pine';
    const m9 = await import('../story/chapter9');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: false });
    Object.assign(chapter, {
      CH09_xie_gave_gourd: true,
      CH09_sovereign_repelled: true,
      CH09_avatar_repelled: true,
      CH09_night_choice: '',
      CH09_qingwu_answer: '',
      CH09_route_key: '',
      CH09_dawn: false,
      CH09_end_cliffhanger: false,
    });
    closeTalkForce();

    expect(m9.interactCh9('ch9NightChoice')).toBe(true);
    advanceTalk();
    advanceTalk();
    expect(story.choices?.map((c) => c.id)).toEqual(['ch9FinalHold', 'ch9FinalLetHer']);
    const labels = story.choices.map((c) => c.label);
    expect(labels[0]).toBe('我替你选一次：躲到我身后');
    expect(labels[1]).toBe('跟我往山跟前去，亲口说给我听');
    for (const l of labels) expect(l.length).toBeLessThanOrEqual(20);
    expect(story.text).toContain('旧约的账往后还得熬');
    expect(story.text).toContain('风险');

    // 选项②正文含原锁句与「我不拦」完整原句；let_her_ask label 压缩到 ≤20 字
    choose('ch9FinalLetHer');
    const letTexts = [];
    for (let g = 0; story.talkId && g++ < 200;) {
      if (story.choices) break;
      letTexts.push(story.text || '');
      advanceTalk();
    }
    const letAll = letTexts.join('\n');
    expect(letAll).toContain('把腰挺直了，跟我往山跟前去');
    expect(letAll).toContain('天快亮了——往后你想要什么样的日子，亲口说给我听，我想听');
    expect(letAll).toContain('我不拦。但到时候，得是你自己走进去的。不是被谁推的。');

    const src9 = readFileSync('src/scenes/game/story/chapter9.js', 'utf8');
    // AST 结构化断言（替代脆弱的字符串子串匹配）：精确找 id === 'let_her_ask' 的 choice 对象校验 label 字段值与字数
    const ast9 = babelParse(src9, { sourceType: 'module' });
    const letChoiceLabels = [];
    (function walkAst(n) {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walkAst); return; }
      if (n.type === 'ObjectExpression') {
        const idP = n.properties.find((pp) => (pp.key?.name || pp.key?.value) === 'id');
        if (idP?.value?.type === 'StringLiteral' && idP.value.value === 'let_her_ask') {
          const lbP = n.properties.find((pp) => (pp.key?.name || pp.key?.value) === 'label');
          if (lbP?.value?.type === 'StringLiteral') letChoiceLabels.push(lbP.value.value);
        }
      }
      for (const k of Object.keys(n)) {
        if (k === 'loc' || k.startsWith('leading') || k.startsWith('trailing') || k === 'innerComments') continue;
        walkAst(n[k]);
      }
    })(ast9.program);
    expect(letChoiceLabels.length).toBeGreaterThanOrEqual(1);
    for (const lbl of letChoiceLabels) {
      expect(lbl).toBe('我不拦，但得是你自己走进去。');
      expect(lbl.length).toBeLessThanOrEqual(20);
    }

    // 表态①菜单代价
    closeTalkForce();
    Object.assign(chapter, {
      CH09_route_key: '',
      CH09_night_choice: '',
      CH09_sovereign_repelled: false,
      CH09_avatar_repelled: false,
    });
    expect(m9.interactCh9('ch9NightChoice')).toBe(true);
    for (let g = 0; story.talkId && !story.choices && g++ < 100;) advanceTalk();
    expect(story.choices?.map((c) => c.id)).toEqual(['ch9AcceptMojie', 'ch9FightSovereign']);
    expect(story.text).toContain('阴潮');
    expect(story.text).toContain('今夜这门便不再逼你');
  });

  it('持有/未持有 zangmen 时双局之间 Boss 战后旁白有/无葬门魔剑差分', async () => {
    await enterMap('ch9-pine');
    const m9 = await import('../story/chapter9');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: true });

    const runWin1 = () => {
      closeTalkForce();
      chapter.CH09_sovereign_xp_given = true; // 跳过 XP 干扰
      m9.handleBossBattleResultForTest(1, 'win');
      const texts = [];
      for (let g = 0; story.talkId && !story.choices && g++ < 100;) {
        texts.push(story.text || '');
        advanceTalk();
      }
      return texts.join('\n');
    };

    delete combat.owned.zangmen;
    const without = runWin1();
    expect(without).toContain('本座既输在你剑下');
    expect(without).not.toContain('葬门魔剑');

    combat.owned.zangmen = true;
    const withSword = runWin1();
    expect(withSword).toContain('葬门魔剑');
    expect(withSword).toContain('山应的暖意');
    delete combat.owned.zangmen;
  });
});

describe('第十章程 · open_1 分流、立牌 pos:null 显隐机制与舞台安全', () => {
  it('open_1 对结局三与结局四内容分流，且保留 cp/doneFlags 结构', () => {
    const g3 = buildOpeningGroups({ routeKey: 'ending3', choiceVia: 'chosen' })[0];
    const g4 = buildOpeningGroups({ routeKey: 'ending4', choiceVia: 'chosen' })[0];
    for (const g of [g3, g4]) {
      expect(g.cp).toBe('open_1');
      expect(g.map).toBe('ch10-gate');
      expect(g.doneFlags).toEqual({ CH10_common_opening: true });
      expect(g.fx.pos.wanning).toBe(null); // 「宁宁还在下面」立牌隐藏
    }
    const t3 = g3.lines.map((l) => l.text).join('\n');
    expect(t3).toContain('后山暗径');
    expect(t3).toContain('魔界使者');
    expect(t3).not.toContain('顺着祖井的石阶');
    expect(t3).not.toContain('你们来了');

    const t4 = g4.lines.map((l) => l.text).join('\n');
    expect(t4).toContain('顺着祖井的石阶');
    expect(t4).toContain('宁宁还在底下');
  });

  it('结局三真实流程 open_1 → e3_1 衔接无矛盾句，晚宁立牌在 e3_2 上岸前再出现', async () => {
    const m10 = await import('../story/chapter10');
    await enterMap('ch10-gate');
    m10.resetCh10Session();
    Object.assign(chapter, {
      CH09_route_key: 'ending3', CH09_night_choice: 'mojie', CH09_qingwu_answer: '',
      CH09_choice_via: 'chosen', CH09_dawn: true,
    });
    m10.startFreshCh10();
    expect(m10.readCh10State().activeCp).toBe('open_1');
    expect(ch10Rt.positions.wanning.hidden).toBe(true);

    const texts = [];
    let g = 0;
    while (m10.ch10State.activeStep && m10.ch10State.activeStep.cp !== 'e3_2' && g++ < 200) {
      if (story.talkId && story.text) texts.push(story.text);
      if (story.talkId && !story.choices) advanceTalk();
      m10.tickCh10(0.05, { drill: false });
    }
    expect(m10.readCh10State().activeCp).toBe('e3_2');
    const joined = texts.join('\n');
    expect(joined).toContain('后山暗径');
    expect(joined).toContain('门隙前的冷风迎面扑来');
    expect(joined).toContain('别开口！');
    expect(joined).not.toContain('小武和青芜顺着祖井');
    expect(joined).not.toContain('先一步到了门隙');
    expect(ch10Rt.positions.wanning.hidden).toBe(false);
    expect(ch10Rt.positions.wanning.tx).toBeCloseTo(2.2, 3);
  });

  it('pos:null 隐藏与坐标恢复、leftCloth:false 生效、谢孤鸿后日谈/下山显隐与读档重放正确', async () => {
    const m10 = await import('../story/chapter10');
    await enterMap('ch10-gate');

    // 直接状态转换
    ch10ApplyStage({ pos: { xie: [-5, -3, 'ch10-gate'] } });
    expect(ch10Rt.positions.xie.hidden).toBe(false);
    ch10ApplyStage({ pos: { xie: null } });
    expect(ch10Rt.positions.xie.hidden).toBe(true);
    ch10ApplyStage({ pos: { xie: [-4.2, -2.5, 'ch10-gate'] } });
    expect(ch10Rt.positions.xie.hidden).toBe(false);
    expect(ch10Rt.positions.xie.x).toBeCloseTo(-4.2, 5); // 从隐藏恢复直接就位不滑行穿场
    expect(ch10Rt.positions.xie.z).toBeCloseTo(-2.5, 5);

    ch10ApplyStage({ leftCloth: true });
    expect(ch10Rt.leftClothVisible).toBe(true);
    ch10ApplyStage({ leftCloth: false });
    expect(ch10Rt.leftClothVisible).toBe(false);

    // e3_5b 演完下山离开即隐藏，e3_6 与跳组重放后仍隐藏
    const g3 = buildRouteGroups('ending3', { routeKey: 'ending3', choiceVia: 'chosen' });
    const s35b = g3.find((g) => g.cp === 'e3_5b');
    ch10ApplyStage(s35b.fx);
    expect(ch10Rt.positions.xie.hidden).toBe(false); // 冲锋被掀飞段仍可见
    ch10ApplyStage(s35b.phaseAfter.fx);
    expect(ch10Rt.positions.xie.hidden).toBe(true); // 转身下山离开即消失

    m10.jumpCh10QaCp('e4_6b', 'ending4');
    expect(ch10Rt.positions.xie.hidden).toBe(true);
    m10.jumpCh10QaCp('e4_6c', 'ending4');
    expect(ch10Rt.positions.xie.hidden).toBe(true);
    m10.jumpCh10QaCp('e4_6d', 'ending4'); // 酒葫芦磕门框步骤才落位出现
    expect(ch10Rt.positions.xie.hidden).toBe(false);
    m10.jumpCh10QaCp('e3_6', 'ending3');
    expect(ch10Rt.positions.xie.hidden).toBe(true);
    m10.jumpCh10QaCp('e4_3', 'ending4');
    expect(ch10Rt.positions.wanning.hidden).toBe(false);

    // ch10StageFocus 对含 null 的所有步骤均不抛错且返回有限坐标
    for (const rk of ['ending1', 'ending2', 'ending3', 'ending4']) {
      const ctx = { routeKey: rk, choiceVia: 'chosen', earringHeld: true };
      const all = [...buildOpeningGroups(ctx), ...buildRouteGroups(rk, ctx)];
      for (const st of all) {
        const f = m10.ch10StageFocus(st, st.map || 'ch10-gate');
        expect(Number.isFinite(f.x)).toBe(true);
        expect(Number.isFinite(f.z)).toBe(true);
      }
    }
  });

  it('所有非 null 站位均不压碰撞圆且桥面高度合法（兼容 pos:null 的完整校验）', () => {
    for (const route of ['ending1', 'ending2', 'ending3', 'ending4']) {
      const ctx = { routeKey: route, choiceVia: 'chosen', earringHeld: true, letter: true, riceSent: true, score: true };
      const groups = [...buildOpeningGroups(ctx), ...buildRouteGroups(route, ctx)];
      let curMap = 'ch10-gate';
      for (const g of groups) {
        if (g.map) curMap = g.map;
        expect(['ch10-gate', 'ch10-well']).toContain(curMap);
        if (g.map) expect(['ch10-gate', 'ch10-well']).toContain(g.map);
        for (const pos of [g.fx?.pos, g.phaseAfter?.fx?.pos].filter(Boolean)) {
          for (const [role, arr] of Object.entries(pos)) {
            if (arr === null || arr === undefined) continue;
            const targetMap = arr[2] || curMap;
            const obs = targetMap === 'ch10-well' ? WELL_OBSTACLES : GATE_OBSTACLES;
            const [x, z] = arr;
            const hits = obs.circles.filter((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.15);
            expect(hits, `${route}/${g.cp} ${role}(${x},${z}) 压碰撞圆`).toEqual([]);
            if (targetMap === 'ch10-gate' && z < -20.5 && Math.abs(x - 2) < 2.6) {
              expect(ch10StageGroundY(x, z, () => -3.2)).toBeCloseTo(ch10BridgeDeckY(z), 5);
            }
          }
        }
      }
    }
  });
});

describe('第十章程 · 分支愧意差分、结局代价补笔、后日谈文案修正与跳过收针', () => {
  it('认命 lost1/lost2 差分含愧意，主动 chosen 不含；结局一/二代价留白补笔齐全', () => {
    const baseCtx = { earringHeld: true, letter: true, riceSent: true, score: true };
    const e1Lost = buildRouteGroups('ending1', { ...baseCtx, choiceVia: 'lost2' });
    const e1Chosen = buildRouteGroups('ending1', { ...baseCtx, choiceVia: 'chosen' });
    const e1LostTxt = e1Lost.find((g) => g.cp === 'e1_2').lines.map((l) => l.text).join('\n');
    const e1ChosenTxt = e1Chosen.find((g) => g.cp === 'e1_2').lines.map((l) => l.text).join('\n');
    expect(e1LostTxt).toContain('这一局我输了');
    expect(e1LostTxt).toContain('我认');
    expect(e1ChosenTxt).not.toContain('这一局我输了');

    const e2Lost = buildRouteGroups('ending2', { ...baseCtx, choiceVia: 'lost2' });
    const e2Chosen = buildRouteGroups('ending2', { ...baseCtx, choiceVia: 'chosen' });
    expect(e2Lost.find((g) => g.cp === 'e2_1').lines.map((l) => l.text).join('\n')).toContain('昨夜是我输了');
    expect(e2Chosen.find((g) => g.cp === 'e2_1').lines.map((l) => l.text).join('\n')).not.toContain('昨夜是我输了');

    const e1All = e1Chosen.flatMap((g) => g.lines).map((l) => l.text).join('\n');
    expect(e1All).toContain('灯帖照旧送进了天都观');
    expect(e1All).toContain('照阿桑教的针法补的');
    expect(e1All).not.toContain('今早刚替阿桑补的');

    const e2All = e2Chosen.flatMap((g) => g.lines).map((l) => l.text).join('\n');
    expect(e2All).toContain('随断契散进了山隙深处');
    expect(e2All).toContain('种茶扫阶');
    expect(e2All).toContain('半条魂魄离体的滋味');
    expect(e2All).toContain('笑意却比从前慢半拍');
  });

  it('e4_5c 深化和解保留 cp 与锁句；阿桑/门牌/老周/小满/现代告别/zhou 头像/seasonK 全部修正', () => {
    const m10Faces = buildCh10Lines([{ who: 'zhou', text: '后生……这回，真看到了。' }], {
      zhou: { id: 'ch10_zhou', name: '老村长周伯', portrait: '/portraits/villager/elder.jpg' },
      narr: { id: 'narr', name: '', portrait: '' },
    });
    expect(m10Faces[0].name).toBe('老村长周伯');

    const ctx = { routeKey: 'ending4', choiceVia: 'chosen', earringHeld: true, letter: true, riceSent: true, score: true };
    const g4 = buildRouteGroups('ending4', ctx);
    const e45c = g4.find((g) => g.cp === 'e4_5c');
    expect(e45c.phase).toBe('epilogue_sisters');
    const e45cTxt = e45c.lines.map((l) => l.text).join('\n');
    expect(e45cTxt).toContain('可我也会疼啊');
    expect(e45cTxt).toContain('可记着，不代表那些夜就不疼了');
    expect(e45cTxt).not.toContain('第一次知道');

    const allTxt = g4.flatMap((g) => g.lines || []).map((l) => l.text).join('\n');
    expect(allTxt).not.toContain('跟阿桑学认山菜');
    expect(allTxt).not.toContain('阿桑的针线摊有时摆到半山居门口');
    expect(allTxt).not.toContain('周伯门前的三块旧门牌');
    expect(allTxt).not.toContain('姐姐没骗我');
    expect(allTxt).toContain('不见村陈家、满家、周家留下的那三块旧门牌');
    expect(allTxt).toContain('针线样子');
    expect(allTxt).toContain('货郎老周');
    expect(allTxt).toContain('云海真像海');
    expect(allTxt).toContain('我不回去了');
    // 货郎老周一句必须用 narr 旁白，不能挂 zhou（老村长周伯）speaker
    const peddlerLine = g4.flatMap((g) => g.lines || []).find((l) => l.text.includes('货郎老周'));
    expect(peddlerLine.who).toBe('narr');
    // e4_7b 标题中「老村长周伯」speaker 只用于小满看云旁的老村长
    const zhouSpoken = g4.flatMap((g) => g.lines || []).filter((l) => l.who === 'zhou');
    expect(zhouSpoken.length).toBe(1);
    expect(zhouSpoken[0].text).toContain('真看到了');

    // seasonK 随 春/夏/秋 分段推进，e4_6b 入冬 seasonK=3
    const i6 = g4.findIndex((g) => g.cp === 'e4_6');
    const i6b = g4.findIndex((g) => g.cp === 'e4_6b');
    const span = g4.slice(i6, i6b);
    expect(span.map((g) => g.fx.seasonK)).toEqual([0, 1, 2]);
    expect(span[0].lines.map((l) => l.text).join('')).toContain('春天');
    expect(span[1].lines.map((l) => l.text).join('')).toContain('夏天');
    expect(span[2].lines.map((l) => l.text).join('')).toContain('秋天');
    expect(g4[i6b].fx.seasonK).toBe(3);

    // e4_5b 人称主语明确
    const e45b = g4.find((g) => g.cp === 'e4_5b');
    expect(e45b.light.tip).toContain('晚宁');
    expect(e45b.light.tip).toContain('晚姝');

    // 所有后日谈/正戏步骤均带合法 map（除少数保持当前图的过场步骤外，关键后日谈显式带 map）
    for (const cp of ['e2_6', 'e4_5', 'e4_5b', 'e4_5c', 'e4_6', 'e4_6b', 'e4_6c', 'e4_6d', 'e4_7', 'e4_7b', 'e4_8']) {
      const st = g4.find((g) => g.cp === cp);
      if (!st) {
        expect(buildRouteGroups('ending2', ctx).find((g) => g.cp === cp)?.map).toBe('ch10-gate');
      } else {
        expect(st.map).toBe('ch10-gate');
      }
    }

    // chapter10 FACES.zhou 指向老村长头像且文件在盘
    return import('../story/chapter10').then((m10) => {
      const f = m10.readCh10Faces().zhou;
      expect(f.name).toBe('老村长周伯');
      expect(f.portrait).toContain('/portraits/villager/elder.jpg');
      expect(existsSync('public/portraits/villager/elder.jpg')).toBe(true);
    });
  });

  it('zangmen 在第十章 3 处高潮段有存在感差分（持有/未持有对比）', () => {
    const ctx = { earringHeld: true, choiceVia: 'chosen' };
    delete combat.owned.zangmen;
    const offE31 = buildRouteGroups('ending3', ctx).find((g) => g.cp === 'e3_1').lines.map((l) => l.text).join('\n');
    const offE23 = buildRouteGroups('ending2', ctx).find((g) => g.cp === 'e2_3').lines.map((l) => l.text).join('\n');
    const offE41 = buildRouteGroups('ending4', ctx).find((g) => g.cp === 'e4_1').lines.map((l) => l.text).join('\n');
    expect(offE31).not.toContain('葬门魔剑');
    expect(offE23).not.toContain('葬门凶剑');
    expect(offE41).not.toContain('葬门魔剑');

    combat.owned.zangmen = true;
    expect(buildRouteGroups('ending3', ctx).find((g) => g.cp === 'e3_1').lines.map((l) => l.text).join('\n')).toContain('葬门魔剑');
    expect(buildRouteGroups('ending2', ctx).find((g) => g.cp === 'e2_3').lines.map((l) => l.text).join('\n')).toContain('葬门凶剑');
    expect(buildRouteGroups('ending4', ctx).find((g) => g.cp === 'e4_1').lines.map((l) => l.text).join('\n')).toContain('葬门魔剑');
    delete combat.owned.zangmen;
  });

  it('skipToEndingSettlement 在结局二/四还针后收针、结局一保留针', async () => {
    const m10 = await import('../story/chapter10');
    const runSkip = async (rk, nc, qa) => {
      resetStory();
      closeTalkForce();
      resetChapterForTests();
      resetRelics();
      m10.resetCh10Session();
      await enterMap('ch10-gate');
      Object.assign(chapter, {
        CH09_route_key: rk, CH09_night_choice: nc, CH09_qingwu_answer: qa,
        CH09_choice_via: 'chosen', CH09_dawn: true,
      });
      giveRelic('needle');
      expect(hasRelic('needle')).toBe(true);
      m10.startFreshCh10();
      expect(m10.skipToEndingSettlement()).toBe(true);
      expect(chapter.CH10_ending_complete).toBe(true);
    };

    await runSkip('ending2', 'ask_qingwu', 'hold');
    expect(hasRelic('needle')).toBe(false);

    await runSkip('ending4', 'ask_qingwu', 'let_her_ask');
    expect(hasRelic('needle')).toBe(false);

    await runSkip('ending1', 'luchen', '');
    expect(hasRelic('needle')).toBe(true);
    takeRelic('needle');
  });

  it('玩家可见正文与菜单文案无禁词/元词，chapter10.js 源码约束不破', () => {
    const baseCtx = { earringHeld: true, choiceVia: 'chosen' };
    for (const rk of ['ending1', 'ending2', 'ending3', 'ending4']) {
      const ctx = { ...baseCtx, routeKey: rk };
      const all = [...buildOpeningGroups(ctx), ...buildRouteGroups(rk, ctx)];
      for (const st of all) {
        for (const l of st.lines || []) {
          expect(l.text).not.toContain('完美结局');
          expect(l.text).not.toContain('次美好');
          expect(l.text).not.toContain('方向感');
          expect(l.text).not.toContain('失向');
          expect(l.text).not.toMatch(/第[一二三四五六七八九十]+章/);
        }
      }
    }
    const src10 = readFileSync('src/scenes/game/story/chapter10.js', 'utf8');
    expect(src10).not.toMatch(/import[^\n]*saveStore/);
    expect(src10).not.toMatch(/import[^\n]*giveRelic/);
    expect(src10).not.toMatch(/chapter\.CH09_\w+\s*=/);
  });
});
