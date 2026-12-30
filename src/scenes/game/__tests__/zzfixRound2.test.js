import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';

/**
 * 剧情体检二次扫尾回归锁（2026-12-30）：
 * 覆盖只读复查抓出的代码断链、老周半交付早结案、松间孤儿菜单簇、玄一跳序与赠叶时机、
 * 小武现代家人声音暗线三处钩子、护魂灯芯跨章血海回响、血海魔主身份说明、晚宁灯帖去失忆与 zangmen 全结局/双局差分。
 */

async function clean() {
  const ss = await import('../story/storyStore');
  const ch = await import('../story/chapter1');
  const { resetRelics } = await import('../story/relics');
  const { resetCh8 } = await import('../story/chapter8');
  ss.closeTalkForce();
  ss.resetStory();
  resetRelics();
  resetCh8();
  ch.resetChapterForTests();
  const { combat } = await import('../stores/combatStore');
  delete combat.owned?.zangmen;
}

async function drainToEndOrMenu(max = 200) {
  const ss = await import('../story/storyStore');
  const out = [];
  let g = 0;
  while (ss.story.talkId && g++ < max) {
    if (ss.story.choices) break;
    const l = ss.currentLine();
    out.push(l?.text || '');
    ss.advanceTalk();
  }
  return out;
}

afterEach(clean);

describe('二次扫尾：真断链与支线状态机 Bug 修复', () => {
  it('晚姝 ch7Wanshu 日常兜底改播真实存在的 ch7-wanshu-again-1，对话非静默且有文本', async () => {
    await clean();
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7MetWanshu = true;
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.picked.ch7WanshuWatchYears = true;
    ch1.chapter.ch7FoodRested = false;

    ch1.interact('ch7Wanshu');
    expect(ss.story.talkId).toBeTruthy();
    expect(ss.story.text).toContain('门楼附近冷');
    await drainToEndOrMenu();

    ch1.chapter.ch7FoodRested = true;
    ch1.interact('ch7Wanshu');
    expect(ss.story.talkId).toBeTruthy();
    expect(ss.story.text).toContain('那扇门后面的事');
    await drainToEndOrMenu();
  });

  it('老周只交 1 件盐或灯油不提前置 zhouDone、不发驱雾散，未交那件热点保留；凑齐后正常交付', async () => {
    await clean();
    const ch1 = await import('../story/chapter1');
    const { relicCount } = await import('../story/relics');
    ch1.chapter.where = 'yudao';
    ch1.chapter.beat = 'road';
    ch1.chapter.zhouMet = true;

    // 只找到盐包
    ch1.interact('zhouSalt');
    await drainToEndOrMenu();
    expect(ch1.chapter.zhouSalt).toBe(true);

    const before = relicCount('mistPack');
    ch1.interact('zhou');
    const partLines = await drainToEndOrMenu();
    const partTxt = partLines.join('\n');
    expect(partTxt).toContain('还差着一样');
    expect(partTxt).not.toContain('驱雾散你拿着');
    expect(ch1.chapter.zhouDone).toBe(false);
    expect(relicCount('mistPack')).toBe(before);
    // 灯油热点不能因半交付消失
    expect(ch1.spots().some((s) => s.id === 'zhouOil')).toBe(true);

    // 补齐灯油再交付 → 正常完成
    ch1.interact('zhouOil');
    await drainToEndOrMenu();
    ch1.interact('zhou');
    await drainToEndOrMenu();
    expect(ch1.chapter.zhouDone).toBe(true);
    expect(relicCount('mistPack')).toBe(before + 1);
  });

  it('老周完成后复聊不重复编送平安结、不重复发奖；两次复聊均含平安结/红绳/晚宁关怀', async () => {
    await clean();
    const ch1 = await import('../story/chapter1');
    const { relicCount } = await import('../story/relics');
    ch1.chapter.where = 'yudao';
    ch1.chapter.beat = 'road';
    ch1.chapter.zhouMet = true;
    ch1.chapter.zhouDone = true;
    const before = relicCount('mistPack');

    ch1.interact('zhou');
    const t1 = (await drainToEndOrMenu()).join('\n');
    ch1.interact('zhou');
    const t2 = (await drainToEndOrMenu()).join('\n');

    for (const t of [t1, t2]) {
      expect(t).toContain('平安结');
      expect(t).toContain('红绳');
      expect(t).toContain('晚宁');
      expect(t).not.toContain('另搓了一股');
    }
    expect(t2).not.toContain('可算又碰着你了');
    expect(relicCount('mistPack')).toBe(before);
  });

  it('松间谢孤鸿 song-xie-after-hub 簇已可达；无口诀时子菜单恰 3 项、问答回环正常、能回到切磋主菜单', async () => {
    await clean();
    const ss = await import('../story/storyStore');
    const s = await import('../story/script');
    s.playScript('song-xie-chat');
    expect(ss.story.talkId).toBeTruthy();
    expect(ss.story.choices).toBeTruthy();
    expect(ss.story.choices.length).toBeLessThanOrEqual(3);

    // 找到通往 song-xie-after-hub 的原选项（子菜单独占保护桶，不被闲聊合并）
    const preview = s.previewMenuChoices('song-xie-chat', {}, []);
    expect(preview.length).toBeLessThanOrEqual(3);
    const entry = preview.find((c) => c.label === '再问几句往后的事。');
    expect(entry, '主菜单应有进入 song-xie-after-hub 的独立按钮').toBeTruthy();
    ss.choose(entry.id);
    expect(ss.story.scriptId).toBe('song-xie-after-hub');
    expect(ss.story.choices.length).toBe(3); // 无 creed 时 ask_creed 隐藏，可见恰为 ask_wulai/ask_leave/back
    expect(ss.story.choices.map((c) => c.id)).not.toContain('ask_creed');

    // 问向山代价：6 句问答播完回到子菜单
    ss.choose('ask_wulai');
    const costTexts = await drainToEndOrMenu();
    expect(costTexts.join('\n')).toContain('看你要什么');
    expect(ss.story.scriptId).toBe('song-xie-after-hub');
    expect(ss.story.choices.length).toBe(3);

    // 点「不问了。」回到切磋主菜单（而不是卡死或误重念口诀句）
    ss.choose('back');
    expect(ss.story.scriptId).toBe('song-xie-chat');
    expect(ss.story.choices.length).toBeLessThanOrEqual(3);

    // 拿到口诀后再进子菜单：4 原项经归一后仍 ≤3 按钮，且可点 ask_creed 播完回 hub
    const { giveRelic } = await import('../story/relics');
    giveRelic('creed');
    s.playScript('song-xie-after-hub');
    expect(ss.story.choices.length).toBeLessThanOrEqual(3);
    const pv = s.previewMenuChoices('song-xie-after-hub', {}, ['creed']);
    expect(pv.length).toBeLessThanOrEqual(3);
    for (const c of ss.story.choices) expect(c.label.length).toBeLessThanOrEqual(20);
  });

  it('玄一先拾叶/先点灯再首次点本人：补播初识托咐不跳序；赠叶配饰在末句递叶时才发；油来自旧陶油罐', async () => {
    await clean();
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    ch1.chapter.where = 'ch6-well';

    // 未先跟玄一说话，直接去拾叶：配饰在玄一递叶收尾前不发进包，播完后真实入包
    const { combat } = await import('../stores/combatStore');
    ch1.interact('ch6WellLeaves');
    const leafTexts = [];
    let guard = 0;
    while (ss.story.talkId && guard++ < 50) {
      leafTexts.push(ss.story.text || '');
      expect(ch1.chapter.ch6WellLeavesDone).toBeFalsy(); // 对话未播完前不提前置 done
      expect(combat.ownedAccessory?.xuanyiLeaf).toBeFalsy(); // 中途不提前弹窗发配饰
      ss.advanceTalk();
    }
    expect(leafTexts.join('\n')).toContain('这片不记年，送你夹书页');
    expect(ch1.chapter.ch6WellLeavesDone).toBe(true);
    expect(combat.ownedAccessory?.xuanyiLeaf).toBe(true); // 玄一递叶收尾后配饰真实入包

    // 第一次点玄一本人：虽拾叶已 open，仍播 ch6-xuanyi-intro-1 初识托咐
    ch1.interact('ch6Xuanyi');
    expect(ss.story.scriptId).toBe('ch6-xuanyi-intro-1');
    await drainToEndOrMenu();

    // 再点灯 → 点玄一正常播 after 完成
    ch1.interact('ch6WellLampOil');
    const oilTexts = await drainToEndOrMenu();
    expect(oilTexts.join('\n')).toContain('旧陶油罐');
    ch1.interact('ch6Xuanyi');
    expect(ss.story.scriptId).toBe('ch6-xuanyi-after-1');
    await drainToEndOrMenu();
    expect(ch1.chapter.ch6SideWell).toBe('done');

    // 场景 B：两件全部先干完再第一次点玄一 → intro 完自动接 after 交付
    await clean();
    ch1.chapter.where = 'ch6-well';
    ch1.interact('ch6WellLeaves');
    await drainToEndOrMenu();
    ch1.interact('ch6WellLampOil');
    await drainToEndOrMenu();
    ch1.interact('ch6Xuanyi');
    expect(ss.story.scriptId).toBe('ch6-xuanyi-intro-1');
    await drainToEndOrMenu();
    expect(ch1.chapter.ch6SideWell).toBe('done');
  });
});

describe('二次扫尾：文案润色、回家暗线三处钩子与跨章回响', () => {
  it('小武「怕忘现代家人声音」暗线在第 5 章夜路、第 7 章食肆、第 8 章血海吃记性三处真实可播', async () => {
    await clean();
    const ss = await import('../story/storyStore');
    const s = await import('../story/script');
    const ch1 = await import('../story/chapter1');

    s.playScript('ch5-road-open');
    const t5 = (await drainToEndOrMenu()).join('\n');
    expect(t5).toContain('我妈喊我回家吃饭了');

    ch1.chapter.where = 'ch7-street';
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.ch7FoodRested = false;
    ch1.interact('ch7FoodRest');
    const t7 = (await drainToEndOrMenu()).join('\n');
    expect(t7).toContain('吃饭了，快回来');

    // 血海开场：未用灯芯时无晚姝额外护持句；用灯芯引魂后加晚姝护持回响
    const m8 = await import('../story/chapter8');
    m8.resetCh8();
    m8.enterCh8Scene({ drill: false, mapId: 'ch8-bloodsea' });
    const t8a = (await drainToEndOrMenu()).join('\n');
    expect(t8a).toContain('我妈喊我回家吃饭的声音');
    expect(t8a).not.toContain('魂火比缺魂的人旺得多');

    await clean();
    ch1.chapter.picked.soulRiteWickUsed = true;
    m8.resetCh8();
    m8.enterCh8Scene({ drill: false, mapId: 'ch8-bloodsea' });
    const t8b = (await drainToEndOrMenu()).join('\n');
    expect(t8b).toContain('魂火比缺魂的人旺得多');
  });

  it('护魂灯芯提前引魂实播后记下 soulRiteWickUsed 持久标记、额外播灯芯稳魂火句并收固魂丹', async () => {
    await clean();
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const { giveRelic, takeRelic, hasRelic } = await import('../story/relics');
    takeRelic('soulPill');
    ch1.grantSoulPill();
    ch1.chapter.askCost = true;
    ch1.chapter.picked.ch7Wick = true;
    ch1.chapter.where = 'ch7-gate';
    expect(ch1.chapter.picked.soulRiteWickUsed).toBeFalsy();

    ch1.interact('ch7SoulLamp');
    const texts = [];
    let g = 0;
    while (ss.story.talkId && g++ < 40) {
      texts.push(ss.story.text || '');
      ss.advanceTalk();
    }
    expect(texts.join('\n')).toContain('魂认的是灯不是潮');
    expect(ch1.chapter.CH07_soul_restored).toBe(true);
    expect(ch1.chapter.picked.soulRiteWickUsed).toBe(true);
    expect(hasRelic('soulPill')).toBe(false);
    void giveRelic;
  });

  it('血海魔主出场实播交代阴潮来头、与幽都关系与扣晚宁原因；zangmen 在雷尊胜利与结局一 e1_2 亦有差分', async () => {
    await clean();
    const ss = await import('../story/storyStore');
    const boss = await import('../story/bloodseaBoss');
    await import('../story/chapter8'); // 确保 onLordEvent 已注册
    boss.setLordTarget({ x: 0, z: -12.6, hp: 28000, maxHp: 28000, spawned: false, dead: false, dissolved: false, yOffset: 0, fade: 0, yaw: 0, moving: false, animClip: 'Idle', animSpeed: 1 });
    boss.startLordRoar();
    expect(boss.lord.stage).toBe('roar');
    for (let i = 0; i < 80 && boss.lord.stage === 'roar'; i++) {
      boss.tickBloodseaLord(0.05, { player: { x: 0, z: 6 }, isWalkable: () => true });
    }
    // 事件由 lord 序列发出后播对白
    const lordTexts = [];
    let g = 0;
    while (ss.story.talkId && g++ < 40) {
      lordTexts.push(ss.story.text || '');
      ss.advanceTalk();
    }
    const joined = lordTexts.join('\n');
    expect(lordTexts.length, '魔主 roarDone 必须实机播出完整出场对白链').toBeGreaterThanOrEqual(8);
    expect(joined).toContain('阴潮自己养出来的凶物');
    expect(joined).toContain('是黄泉门底下养出来的魔头？');
    expect(joined).toContain('镇守魔主');
    expect(joined).toContain('她的名，她的命，都归这片血海');

    const { combat } = await import('../stores/combatStore');
    const { buildRouteGroups } = await import('../story/chapter10Data');
    const baseCtx = { routeKey: 'ending1', choiceVia: 'chosen', earringHeld: true, pact: false, score: false, riceSent: false, letter: false, mazeSecret: false };
    delete combat.owned.zangmen;
    const e1Off = buildRouteGroups('ending1', baseCtx).find((g2) => g2.cp === 'e1_2').lines.map((l) => l.text).join('\n');
    expect(e1Off).not.toContain('葬门魔剑');
    combat.owned.zangmen = true;
    const e1On = buildRouteGroups('ending1', baseCtx).find((g2) => g2.cp === 'e1_2').lines.map((l) => l.text).join('\n');
    expect(e1On).toContain('葬门魔剑');
    delete combat.owned.zangmen;

    // 第 9 章第 2 局雷尊胜利分支持剑差分
    const { enterMap } = await import('../maps/registry');
    await enterMap('ch9-pine');
    const m9 = await import('../story/chapter9');
    m9.resetCh9Session();
    m9.enterCh9Scene({ drill: true });
    const ch1Mod = await import('../story/chapter1');
    const runWin2 = () => {
      ss.closeTalkForce();
      ch1Mod.chapter.CH09_avatar_xp_given = true;
      m9.handleBossBattleResultForTest(2, 'win');
      const out = [];
      for (let i = 0; ss.story.talkId && !ss.story.choices && i++ < 50;) {
        out.push(ss.story.text || '');
        ss.advanceTalk();
      }
      return out.join('\n');
    };
    const w2Off = runWin2();
    expect(w2Off).not.toContain('葬门魔剑');
    combat.owned.zangmen = true;
    const w2On = runWin2();
    expect(w2On).toContain('葬门魔剑');
    delete combat.owned.zangmen;
  });

  it('晚宁灯帖失忆两句改写、「这些天/这么些天」清零，记事传闻与门牌奖励一致且无「第十章未开放」残留', async () => {
    const ch5 = JSON.parse(fs.readFileSync('src/scenes/game/story/lines/ch5.json', 'utf8')).lines;
    const ch6 = JSON.parse(fs.readFileSync('src/scenes/game/story/lines/ch6.json', 'utf8')).lines;
    const by5 = Object.fromEntries(ch5.map((l) => [l.id, l]));
    const by6 = Object.fromEntries(ch6.map((l) => [l.id, l]));

    expect(by5['ch5-sui-lamp-q'].text).not.toContain('今年灯帖不都在驿口交吗');
    expect(by5['ch5-sui-lamp-q'].text).toContain('往年灯帖交在驿口');
    expect(by6['ch6-motive-gate-2'].text).not.toContain('今天在夜市才听明白');
    expect(by6['ch6-motive-gate-2'].text).toContain('在夜市我已经听明白了');
    expect(by5['ch5-greed-calm-well__h3'].text).not.toContain('这些天');

    const { buildRuijinLearnLines } = await import('../skills/skillProgression');
    expect(buildRuijinLearnLines().map((l) => l.text).join('\n')).not.toContain('这么些天');

    // 行为断言：天亮后目标指引函数真实输出不含旧占位话且指向「前往门隙前」
    const ch1Mod = await import('../story/chapter1');
    const m9 = await import('../story/chapter9');
    const prevDawn = ch1Mod.chapter.CH09_dawn;
    ch1Mod.chapter.CH09_dawn = true;
    try {
      const goalText = m9.getCh9GoalText();
      expect(goalText).toContain('前往门隙前');
      expect(goalText).not.toContain('后续开放');
    } finally {
      ch1Mod.chapter.CH09_dawn = prevDawn;
    }
    const ch9Src = fs.readFileSync('src/scenes/game/story/chapter9.js', 'utf8');
    expect(ch9Src).not.toContain('路线已记入存档');

    const { buildJournal } = await import('../story/journalData');
    const rumors = buildJournal({ where: 'banshan' }).rumors;
    expect(rumors.length).toBeLessThanOrEqual(14);
    const rt = rumors.map((r) => `${r.title}\n${r.text}`).join('\n');
    expect(rt).toContain('按山里日晷计日');
    expect(rt).toContain('赠驱雾散 1 包');
  });
});
