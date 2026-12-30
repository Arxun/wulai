import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';

const BANNED = ['方向感', '失向', '风是从哪边', '风不说了'];
const META_RE = /第[一二三四五六七八九十百0-9]+[章程]/;

function readLines(ch) {
  return JSON.parse(fs.readFileSync(`src/scenes/game/story/lines/${ch}.json`, 'utf8')).lines;
}

const CH4 = readLines('ch4');
const CH5 = readLines('ch5');
const CH6 = readLines('ch6');
const BY = Object.fromEntries([...CH4, ...CH5, ...CH6].map((l) => [l.id, l]));

function walkStatic(startId, by = BY) {
  const out = [];
  const seen = new Set();
  let cur = startId;
  while (cur && !seen.has(cur) && by[cur]) {
    seen.add(cur);
    const l = by[cur];
    out.push(l);
    if (l.choices) break;
    cur = l.next;
  }
  return out;
}

async function clean() {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  const ch1 = await import('../story/chapter1');
  ch1.resetChapterForTests();
  const { resetRelics } = await import('../story/relics');
  resetRelics();
  const { resetCh5EventSession } = await import('../story/ch5Events');
  resetCh5EventSession();
  const { clearStoryFade } = await import('../story/storyFade');
  clearStoryFade();
}

async function toChoices(maxSteps = 100) {
  const { story, advanceTalk } = await import('../story/storyStore');
  let n = 0;
  while (story.talkId && !story.choices && n++ < maxSteps) advanceTalk();
  expect(story.choices, '预期停在菜单选项上').toBeTruthy();
  return story.choices;
}

function drainToEndOrMenu(maxSteps = 200) {
  return import('../story/storyStore').then(({ story, advanceTalk }) => {
    const texts = [];
    let n = 0;
    while (story.talkId && !story.choices && n++ < maxSteps) {
      texts.push(story.text || '');
      advanceTalk();
    }
    expect(n).toBeLessThan(maxSteps);
    return texts;
  });
}

async function drainAll(maxSteps = 200) {
  const { story, advanceTalk } = await import('../story/storyStore');
  const texts = [];
  let n = 0;
  while (story.talkId && n++ < maxSteps) {
    if (!story.choices) texts.push(story.text || '');
    advanceTalk();
  }
  expect(n).toBeLessThan(maxSteps);
  return texts.join('\n');
}

afterEach(async () => {
  await clean();
});

describe('第四~六章剧本精修（zzfixJsonCh456）自检', () => {
  it('checkScript 零错误；全剧本静态 >3 菜单恒为 20；id/speaker/kind/flags/marks/禁词/元词全合规', async () => {
    const { checkScript, FLAG_KEYS, SPEAKERS } = await import('../story/script');
    expect(checkScript()).toEqual([]);

    const all7 = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7'].flatMap((c) => readLines(c));
    expect(all7.filter((l) => (l.choices || []).length > 3)).toHaveLength(20);
    // 原有 >3 菜单绝不删到 <=3（抽查 ch5-greed-choice 仍为原 choices 结构）
    expect((BY['ch5-greed-choice'].choices || []).length).toBeGreaterThan(3);
    expect(BY['ch5-child-hub'].choices).toHaveLength(14);

    const globalIds = new Set(all7.map((l) => l.id));
    expect(globalIds.size).toBe(all7.length);

    for (const l of [...CH4, ...CH5, ...CH6]) {
      expect(l.scene).toBeTruthy();
      expect(['say', 'narr', 'aside']).toContain(l.kind);
      expect(SPEAKERS[l.speaker], `${l.id} speaker ${l.speaker}`).toBeTruthy();
      if (l.next != null) expect(globalIds.has(l.next), `${l.id} next ${l.next}`).toBe(true);
      for (const w of BANNED) expect(l.text).not.toContain(w);
      expect(l.text, `${l.id} 元词`).not.toMatch(META_RE);
      for (const m of l.marks || []) expect(l.text, `${l.id} mark ${m.text}`).toContain(m.text);
      const w = l.when || {};
      for (const k of [w.flag, w.flagNot, ...Object.keys(w.flagEq || {}), ...Object.keys(w.flagNe || {}), ...Object.keys(l.set || {})]) {
        if (k) expect(FLAG_KEYS, `${l.id} 旗标 ${k}`).toContain(k);
      }
    }
  });

  it('第六章：陆沉茶叙讲清补山+守门双条件与观主身份，名册名字只在 reveal 震撼揭示一次', async () => {
    await clean();
    const teaChain = walkStatic('ch6-luchen-tea-1');
    const teaAll = teaChain.map((l) => l.text).join('\n');
    expect(teaAll).toContain('贫道陆沉，忝为天都观观主');
    expect(teaAll).toContain('补山的器物归位');
    expect(teaAll).toContain('活人站进门前');
    expect(teaAll).toContain('名册只管后一样');
    expect(teaAll).toContain('青芜名字不在册上');
    expect(teaAll).toContain('补山本源');
    expect(teaAll).toContain('所以仙使去不见村抓青芜，观里催姐姐的名帖——原是同一张旧约的两头');
    // 去重：茶叙不再提前说破名册写的是晚宁，也不提前剧透姐姐覆名走下井
    expect(teaAll).not.toContain('写的就是你，晚宁');
    expect(teaAll).not.toContain('把名字覆上去');
    expect(BY['ch6-luchen-tea-6'].speaker).toBe('wanning');
    expect(BY['ch6-luchen-tea-6'].text).toContain('那册子上今年写的，是哪个守灯人？');
    expect(BY['ch6-luchen-tea-7'].text).toContain('名字写了，笔却不在你我手里');

    // 实机经 chapter1 连播 tea → reveal：揭示句仍播且全文只出现一次，「各守一环」在
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    ch1.chapter.where = 'ch6-inner';
    await reg.loadMap('ch6-inner');
    ch1.interact('ch6Luchen');
    const all = await drainAll();
    expect(ch1.chapter.ch6MetLuchen).toBe(true);
    expect(all.split('写的就是你，晚宁').length - 1).toBe(1);
    expect(all).toContain('晚姝在门隙里以身挡潮，我在外阵替旧约压着阵眼——各守一头，谁也替不了谁');
    expect(all).toContain('你们下井，去的也是那座来城');
    expect(all).toContain('旧纸槽');
  });

  it('第六章：下井首句保留 ch6QingwuGoesDown set 且晚宁先开口、名册一角纸页/玉片/玄一/清和口径统一', async () => {
    expect(BY['ch6-well-descend-1'].set).toEqual({ ch6QingwuGoesDown: true });
    const descendChain = walkStatic('ch6-well-descend-1');
    expect(descendChain[0].speaker).toBe('wanning');
    expect(descendChain[1].speaker).toBe('xiaowu');
    expect(descendChain[1].text).toContain('我陪你');
    expect(BY['ch6-well-luchen-warn-1'].text).toContain('声音顺着井壁');
    expect(BY['ch6-well-luchen-warn-close'].next).toBeNull();

    expect(BY['ch6-paper-sheet'].give).toEqual(['page']);
    expect(BY['ch6-paper-sheet'].text).toContain('另一角她自己收着');
    expect(BY['ch6-paper-close'].text).toContain('递给小武');
    expect(BY['ch6-peak-stele-2'].text).toContain('小武从怀里取出那枚山纹玉片');
    expect(BY['ch6-peak-stele-2'].text).not.toContain('【');
    expect(BY['ch6-well-song-6'].text).toContain('小武怀里的山纹玉片');
    expect(BY['ch6-motive-gate-3'].text).toContain('姐姐信末尾');
    expect(BY['ch6-motive-gate-3'].text).toContain('莫要替谁应名');
    expect(BY['ch6-qinghe-remind-oil-1'].text).toContain('内院灶边的杂物架');
    expect(BY['ch6-side-lamp-light-4'].speaker).toBe('narr');
    expect(BY['ch6-xuanyi-intro-6'].text).not.toContain('四十多年');
    expect(BY['ch6-well-lamp-oil-4'].text).toContain('灯是点给上面等的人看的');
  });

  it('第六章接口链 ch6-fix-gensheng：6 句直线、尾 next:null、无 choices/set，可播完并对接核档执事', async () => {
    await clean();
    const { playScript, scriptChainIds } = await import('../story/script');
    const ids = scriptChainIds('ch6-fix-gensheng');
    expect(ids.length).toBeGreaterThanOrEqual(4);
    expect(ids.length).toBeLessThanOrEqual(6);
    expect(ids[0]).toBe('ch6-fix-gensheng');
    const chain = ids.map((id) => BY[id]);
    expect(chain[chain.length - 1].next).toBeNull();
    for (const l of chain) {
      expect(l.choices).toBeUndefined();
      expect(l.set).toBeUndefined();
      expect(['registryDeacon', 'xiaowu', 'wanning', 'narr']).toContain(l.speaker);
    }
    const { story } = await import('../story/storyStore');
    playScript('ch6-fix-gensheng');
    const texts = await drainToEndOrMenu();
    expect(story.talkId).toBeFalsy();
    expect(texts).toHaveLength(ids.length);
    const joined = texts.join('\n');
    expect(joined).toContain('根生');
    expect(joined).toContain('灯米');
    expect(joined).toContain('茶铺');

    // 对接 K0 在 chapter1 核档执事交互上的 picked.genshengPromise 分支
    const ch1 = await import('../story/chapter1');
    ch1.chapter.picked.genshengPromise = true;
    ch1.chapter.picked.genshengDone = false;
    ch1.chapter.ch6MetRegistryDeacon = true;
    ch1.chapter.where = 'ch6-inner';
    ch1.interact('ch6RegistryDeacon');
    const viaNpc = await drainAll();
    expect(viaNpc).toContain('小茶铺');
    expect(ch1.chapter.picked.genshengDone).toBe(true);
  });

  it('第四章：口诀与代价预期补全，CG lineIds 链原序不动，「武来」在允后正篇点题命名', async () => {
    const { scriptChainIds } = await import('../story/script');
    expect(scriptChainIds('ch4-cost')).toEqual(['ch4-cost', 'ch4-cost-2', 'ch4-cost-3', 'ch4-cost-4', 'ch4-cost-5', 'ch4-cost-6', 'ch4-cost-7']);
    expect(scriptChainIds('ch4-village')).toEqual(['ch4-village', 'ch4-village-2']);

    const vowAll = walkStatic('ch4-vow').map((l) => l.text).join('\n');
    expect(vowAll).toContain('不可令山，唯可请山；请多大，便押多重');
    expect(vowAll).toContain('人魂里拆下来的东西');

    expect(BY['ch4-beat-8'].speaker).toBe('xie');
    expect(BY['ch4-beat-8'].text).toContain('拳理不是死招式');
    expect(BY['ch4-beat-8'].text).not.toContain('武来');

    const allowAll = walkStatic('ch4-allow').map((l) => l.text).join('\n');
    expect(allowAll).toContain('仙使已不见踪影');
    expect(allowAll).toContain('师父给我的是理，名字得我自己取');
    expect(allowAll).toContain('就叫——武来');
    expect(allowAll).toContain('武来。');

    expect(BY['ch4-cost-7'].text).toContain('一日不解，你这口气便一日不全');
    expect(BY['ch4-cost-7'].text).not.toContain('要不回来');
    expect(BY['ch4-village'].text).toContain('退回门槛内半步，脚尖抵着红纹望着外头');
    expect(BY['ch4-down-xie-2'].text).toContain('老秦下山采药');
    expect(BY['ch4-down-xie-2'].text).toContain('侧崖');
    expect(BY['ch4-down-xie-2'].text).toContain('下山道');
    expect(BY['ch4-daozhi-arrive-2'].text).toContain('五十来岁');
    expect(walkStatic('ch4-daozhi-arrive-1')).toHaveLength(12);
    expect(BY['ch4-look-doors'].when).toEqual({ flagEq: { sideDoors: 'done' } });
  });

  it('第五章：岁规则统一、孩子菜单半魂战后能问且不提前收市、不撞合并表', async () => {
    await clean();
    const suiAll = walkStatic('ch5-sui-main-1').map((l) => l.text).join('\n');
    expect(suiAll).toContain('活人也能剪岁');
    expect(suiAll).toContain('明面上不收金银、不要命，收的是寿数');
    const tasteAll = walkStatic('ch5-child-taste').map((l) => l.text).join('\n');
    expect(tasteAll).toContain('人死掉剩下的叫落岁');
    expect(tasteAll).not.toContain('人死了才掉岁');

    const lastSet = BY['ch5-child-last'].set || {};
    expect(lastSet).not.toHaveProperty('CH05_market_closed');
    expect(lastSet.CH05_child_last_words).toBe(true);

    const hubIds = BY['ch5-child-hub'].choices.map((c) => c.id);
    for (const need of ['who1', 'b4', 'b5', 'b6', 'b9', 'bye']) expect(hubIds).toContain(need);

    const halfAll = walkStatic('ch5-child-halfsoul').map((l) => l.text).join('\n');
    expect(halfAll).toContain('我丢的那半条是我自己的');

    // 实机：平息后菜单里可直接点 b5 问半魂，链文无前置也通顺，播完回菜单再退出
    const { chapter } = await import('../story/chapter1');
    const { playScript, previewMenuChoices } = await import('../story/script');
    const { story, choose } = await import('../story/storyStore');
    chapter.CH05_met_child = true;
    chapter.CH05_unrest_cleared = true;
    chapter.CH05_child_last_words = true;
    playScript('ch5-child-hub');
    const hubChoices = await toChoices();
    expect(hubChoices.length).toBeLessThanOrEqual(3);
    const halfBtn = hubChoices.find((c) => c.id === 'b5' || c.id === 'b9');
    expect(halfBtn).toBeTruthy();
    choose(halfBtn.id);
    const spoken = await drainToEndOrMenu();
    expect(spoken.join('\n')).toContain('那半条魂说到底还在山里押着');
    expect(story.choices).toBeTruthy();
    choose('bye');
    expect(story.talkId).toBeTruthy();
    await drainAll();
    expect(story.talkId).toBeFalsy();

    // 多旗标组合预览菜单恒 1–3 且 id 唯一
    for (let m = 0; m < 64; m++) {
      const st = {
        CH05_child_door_talked: Boolean(m & 1),
        CH05_unrest_cleared: Boolean(m & 2),
        CH05_saw_wan_tag: Boolean(m & 4),
        CH05_pact: Boolean(m & 8),
        CH05_refused_return: Boolean(m & 16),
        CH05_child_last_words: Boolean(m & 32),
      };
      const cs = previewMenuChoices('ch5-child-hub', st, []);
      expect(cs.length).toBeGreaterThanOrEqual(1);
      expect(cs.length).toBeLessThanOrEqual(3);
      expect(new Set(cs.map((c) => c.id)).size).toBe(cs.length);
    }
  });

  it('第五章：线索差分可读、罐耳认罐、离市读信含「莫要替谁应名」、赠礼去攻略与防刷按钮契约', async () => {
    await clean();
    const { playScript } = await import('../story/script');
    const { chapter } = await import('../story/chapter1');
    const { story, closeTalkForce } = await import('../story/storyStore');

    chapter.CH05_side_seven = 'open';
    chapter.CH05_clue_string = true;
    chapter.CH05_clue_lid = true;
    playScript('ch5-granny-remind');
    const withClue = await drainToEndOrMenu();
    const withClueAll = withClue.join('\n');
    expect(withClueAll).toContain('是我封罐的那根绳');
    expect(withClueAll).toContain('沾着红绳的碎罐耳');
    expect(story.choices.length).toBe(3);
    closeTalkForce();

    chapter.CH05_clue_string = false;
    chapter.CH05_clue_lid = false;
    playScript('ch5-granny-remind');
    const noClueAll = (await drainToEndOrMenu()).join('\n');
    expect(noClueAll).not.toContain('是我封罐的那根绳');
    closeTalkForce();

    expect(BY['ch5-jar-lid'].text).toContain('碎罐耳');
    expect(BY['ch5-wan-tag'].set).not.toHaveProperty('CH05_met_child');
    expect(BY['ch5-unrest-resolve__h2'].text).not.toContain('三块');
    expect(walkStatic('ch5-unrest-start').map((l) => l.text).join('\n')).toContain('名字一动，满堆的岁全炸了');

    // 离开夜市链含「莫要替谁应名」且无第五程完字幕
    chapter.CH05_unrest_cleared = true;
    chapter.CH05_met_greed = true;
    playScript('ch5-leave-epilogue');
    const leaveAll = await drainAll();
    expect(leaveAll).toContain('莫要替谁应名');
    expect(leaveAll).not.toContain('第五程 · 云海夜市 完');

    // 芸娘大换灯帖/大年/年例区分与晚宁根生接话
    const lampMotherAll = walkStatic('ch5-lamp-mother-1').map((l) => l.text).join('\n');
    expect(lampMotherAll).toContain('五十年一遭的大换灯帖');
    expect(lampMotherAll).toContain('五十年一换叫大年，也叫大换灯帖');
    expect(lampMotherAll).toContain('年例');
    expect(lampMotherAll).toContain('我替你向核档的老执事打听打听根生');

    // 6 个赠礼菜单源 choices 均为 5 项原 id，菜单 label 无攻略数值括号；换耳环后文句自洽
    for (const mid of ['ch5-gift-tea-menu', 'ch5-gift-porter-menu', 'ch5-gift-wanderer-menu', 'ch5-gift-tea-a-menu', 'ch5-gift-lantern-menu', 'ch5-gift-lamp-menu']) {
      const cs = BY[mid].choices;
      expect(cs).toHaveLength(5);
      expect(cs.map((c) => c.id)).toEqual(['take', 'got', 'byeNew', 'byeOld', 'chat']);
      for (const c of cs) expect(c.label).not.toMatch(/永久|\+|％|%|\d+点/);
    }
    expect(BY['ch5-earring-pact__h5'].text).not.toContain('不换我也睡不着');
    expect(BY['ch5-hot-soup-daily__h2'].text).not.toContain('想不起来的小事');
  });
});
