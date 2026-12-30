import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { isAlchemyUnlocked, visibleBagRecipes, bindAlchemyUnlock } from '../story/relics';
import { resetCombat } from '../stores/combatStore';

/**
 * 剧情对话硬伤精修回归锁（2026-12-30 全章精读审计后固化）：
 * 只锁结构与事实口径契约，不锁死全部散文措辞，避免误伤后续正常润色。
 */
describe('剧情对话硬伤修复永久契约锁', () => {
  beforeEach(() => {
    resetCombat();
  });

  afterEach(() => {
    bindAlchemyUnlock(() => false);
  });

  it('炼丹秘方解锁在正式入口 chapter1 模块初始化已绑定（无需测试或玩家手动 bindAlchemyUnlock 才生效）', async () => {
    // 故意不在本测试开头调 bindAlchemyUnlock：若 chapter1 未在加载时绑定，isAlchemyUnlocked 恒 false 会当场失败
    const ch1 = await import('../story/chapter1');
    const prev = ch1.chapter.ch6AlchemyLearned;
    try {
      ch1.chapter.ch6AlchemyLearned = false;
      expect(isAlchemyUnlocked()).toBe(false);
      ch1.chapter.ch6AlchemyLearned = true;
      expect(isAlchemyUnlocked()).toBe(true);
      const recipes = visibleBagRecipes(ch1.chapter, 'ch6-inner').filter((r) => r.requiresAlchemy);
      expect(recipes.length).toBe(3);
      const src = fs.readFileSync('src/scenes/game/story/chapter1.js', 'utf8');
      expect(src).toContain('bindAlchemyUnlock(');
    } finally {
      ch1.chapter.ch6AlchemyLearned = prev;
      bindAlchemyUnlock(() => Boolean(ch1.chapter.ch6AlchemyLearned));
    }
  });

  it('条件挂载与跨章事实硬伤不回退：ch4 主线答句不被 sideDoors/sideWind 吞掉、时长五十年一致、问答顺序连贯', async () => {
    const ch4 = JSON.parse(fs.readFileSync('src/scenes/game/story/lines/ch4.json', 'utf8'));
    const ch6 = JSON.parse(fs.readFileSync('src/scenes/game/story/lines/ch6.json', 'utf8'));
    const ch7 = JSON.parse(fs.readFileSync('src/scenes/game/story/lines/ch7.json', 'utf8'));
    const b4 = Object.fromEntries(ch4.lines.map((l) => [l.id, l]));
    expect(b4['ch4-look-7'].when).toBeUndefined(); // 晚宁问「不肯应呢」小武必答
    expect(b4['ch4-down-vents'].when).toBeUndefined(); // 晚宁「它凭什么」提问不被吞
    expect(b4['fix2-ch4-vow-price'].text).not.toContain('一甲子');

    const b6 = Object.fromEntries(ch6.lines.map((l) => [l.id, l]));
    expect(b6['ch6-well-song-4'].speaker).toBe('qingwu'); // 先问谁唱的
    expect(b6['ch6-well-song-5'].speaker).toBe('wanning'); // 晚宁再认出姐姐
    expect(b6['ch6-well-song-6'].text).not.toContain('没有回答');

    const b7 = Object.fromEntries(ch7.lines.map((l) => [l.id, l]));
    expect(b7['ch7-shiliu-intro-2'].text).not.toContain('老人等走到');
    expect(b7['ch7-wanshu-watch-years-7'].text).not.toContain('你押出去的那半缕');
  });

  it('世界 NPC 文案常识与类型契约不回退：赠礼菜单不复读、石六年龄称呼统一、旁白动词不穿帮', async () => {
    const wn = JSON.parse(fs.readFileSync('src/scenes/game/story/lines/worldNpcs.json', 'utf8'));
    const by = Object.fromEntries(wn.lines.map((l) => [l.id, l]));
    expect(by['wnp_wnNpc026-t2-0'].text).not.toContain('石六那孩子');
    expect(by['wn_mktLanternKid-menu'].text).not.toContain('我问的问题你怕了吗');
    expect(by['wn_mktLanternKid-again-0'].text).not.toContain('：');
  });
});

describe('跨图分身独立身份、世界 NPC 旗标持久化与第七章门隙职责契约（2026-12-30 用户拍板项）', () => {
  afterEach(async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const boss = await import('../story/ch7BossRuntime');
    ss.closeTalkForce();
    ss.resetStory();
    boss.abortHanshuBossRuntime();
    ch1.resetChapterForTests();
  });

  function drainToMenu(ss, max = 60) {
    let n = 0;
    while (ss.story.talkId && !ss.story.choices && n++ < max) ss.advanceTalk();
    expect(n).toBeLessThan(max);
    return ss.story.choices ? ss.story.choices.map((c) => c.id) : null;
  }

  it('岁街 5 人与灯街 5 位新分身共用立绘但姓名/speaker/旗标/首复聊完全独立，封市前后均可正常开菜单退出', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const { WORLD_EXTRA_NPCS, WORLD_NPC_CHARACTERS } = await import('../maps/worldExtraNpcData');
    const { SPEAKERS, checkScript } = await import('../story/script');
    const { world } = await import('../stores/combatStore');
    expect(checkScript()).toEqual([]);
    world.paused = false;

    const pairs = [
      ['wnNpc003', 'wnNpc008'],
      ['wnNpc001', 'wnNpc009'],
      ['wnNpc002', 'wnNpc010'],
      ['wnNpc006', 'wnNpc012'],
      ['wnNpc007', 'wnNpc013'],
    ];
    for (const [aId, bId] of pairs) {
      const a = WORLD_EXTRA_NPCS.find((n) => n.spotId === aId);
      const b = WORLD_EXTRA_NPCS.find((n) => n.spotId === bId);
      expect(a.assetId).toBe(b.assetId); // 立绘资源复用不变
      expect(b.name).not.toBe(a.name);
      expect(b.speakerId).not.toBe(WORLD_NPC_CHARACTERS[b.assetId].speakerId);
      expect(b.metFlag).not.toBe(WORLD_NPC_CHARACTERS[b.assetId].metFlag);
      expect(SPEAKERS[b.speakerId]?.name).toBe(b.speakerName);

      // 先跟岁街原型完整聊过（metFlag 已落），再进灯街点分身
      ss.closeTalkForce(); ch1.resetChapterForTests();
      ch1.chapter.where = a.mapId;
      ch1.interact(a.spotId);
      drainToMenu(ss);
      const aMet = a.metFlag || WORLD_NPC_CHARACTERS[a.assetId].metFlag;
      expect(ch1.chapter[aMet], `${a.spotId} 岁街原型 metFlag`).toBe(true);
      ss.closeTalkForce();

      ch1.chapter.where = b.mapId;
      ch1.chapter.CH05_market_closed = false;
      ch1.interact(b.spotId);
      expect(ss.story.scriptId).toBe(`${b.speakerId}-first-0`);
      expect(ss.story.speaker).toBe(b.speakerName);
      const m1 = drainToMenu(ss);
      expect(m1).toContain('bye');
      expect(ch1.chapter[b.metFlag]).toBe(true);
      expect(ch1.chapter[aMet]).toBe(true); // 不覆盖岁街原型的 metFlag
      ss.choose('bye');
      drainToMenu(ss);
      expect(ss.story.talkId).toBe('');

      // 复聊走自己的 again-0，说话人仍是自己
      ch1.interact(b.spotId);
      expect(ss.story.scriptId).toBe(`${b.speakerId}-again-0`);
      expect(ss.story.speaker).toBe(b.speakerName);
      drainToMenu(ss);
      ss.closeTalkForce();

      // 封市后首次交互：first-1-alt 分支照常到达菜单并正常告辞
      ch1.resetChapterForTests();
      ch1.chapter.where = b.mapId;
      ch1.chapter.CH05_market_closed = true;
      ch1.interact(b.spotId);
      const seen = [];
      let guard = 0;
      while (ss.story.talkId && !ss.story.choices && guard++ < 60) {
        seen.push(ss.story.scriptId);
        ss.advanceTalk();
      }
      expect(seen).toContain(`${b.speakerId}-first-1-alt`);
      expect(ss.story.choices.map((c) => c.id)).toContain('bye');
      ss.choose('bye');
      drainToMenu(ss);
      expect(ss.story.talkId).toBe('');
      ch1.chapter.CH05_market_closed = false;
    }
  });

  it('世界 NPC wnMet_/wnGift_ 小旗标随快照入档恢复、跨档读档不残留、重新开局全部清零', async () => {
    const ch1 = await import('../story/chapter1');
    const { WORLD_NPC_FLAG_KEYS } = await import('../story/worldNpcFlags');
    ch1.resetChapterForTests();
    expect(WORLD_NPC_FLAG_KEYS.every((k) => !ch1.chapter[k])).toBe(true);

    ch1.chapter.wnMet_mktShopLad = true;
    ch1.chapter.wnMet_mktShopLadLamp = true;
    ch1.chapter.wnGift_mktSoupMama = true;
    const snap = JSON.parse(JSON.stringify(ch1.snapshotChapter()));
    expect(snap.wnMet_mktShopLad).toBe(true);
    expect(snap.wnMet_mktShopLadLamp).toBe(true);
    expect(snap.wnGift_mktSoupMama).toBe(true);

    ch1.chapter.wnMet_mktShopLad = false;
    ch1.chapter.wnMet_mktShopLadLamp = false;
    ch1.applyChapter(snap, 'ch5-market-a', {});
    expect(ch1.chapter.wnMet_mktShopLad).toBe(true);
    expect(ch1.chapter.wnMet_mktShopLadLamp).toBe(true);
    expect(ch1.chapter.wnGift_mktSoupMama).toBe(true);

    // 同进程读另一张「没聊过这些 NPC」的档：旧档残留的 wnMet_/wnGift_ 不得保留
    const cleanSnap = { ...snap };
    delete cleanSnap.wnMet_mktShopLad;
    delete cleanSnap.wnMet_mktShopLadLamp;
    delete cleanSnap.wnGift_mktSoupMama;
    ch1.applyChapter(cleanSnap, 'ch5-market-a', {});
    expect(ch1.chapter.wnMet_mktShopLad).toBe(false);
    expect(ch1.chapter.wnMet_mktShopLadLamp).toBe(false);
    expect(ch1.chapter.wnGift_mktSoupMama).toBe(false);

    ch1.chapter.wnMet_mktShopLadLamp = true;
    ch1.resetChapterForTests();
    expect(ch1.chapter.wnMet_mktShopLadLamp).toBe(false);
  });

  it('第七章旧城门查看与 Boss 主线热点分工明确：ch7RiftSurge 对已补魂备好刀玩家仍立即开打', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const boss = await import('../story/ch7BossRuntime');
    const { grantWeapon, equipWeapon, resetCombat } = await import('../stores/combatStore');
    const { bindMonsterPack } = await import('../monsters/pack');

    resetCombat();
    grantWeapon('storm');
    equipWeapon('storm');
    ch1.resetChapterForTests();
    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7MetWanshu = true;
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.CH07_soul_restored = true;
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';
    bindMonsterPack([boss.makeHanshuEntity()]);

    ch1.interact('ch7RiftSurge');
    expect(ss.story.talkId).toBe('');
    expect(boss.isCh7HanshuFightActiveFlag()).toBe(true);

    boss.abortHanshuBossRuntime();
    ss.closeTalkForce();
  });
});

describe('不见村晚宁在拆仙符阶段不提前剧透谢孤鸿到场契约（2026-12-30 实机反馈）', () => {
  afterEach(async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    ss.closeTalkForce();
    ch1.resetChapterForTests();
  });

  it('beat=rite 拆符中/三符拆完未触发 envoy-7 时，晚宁不提谢孤鸿卡村口和请山台；进入 beat=envoy 后才播原句', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const { world } = await import('../stores/combatStore');
    const { checkScript } = await import('../story/script');
    expect(checkScript()).toEqual([]);
    world.paused = false;

    const askWan = () => {
      ss.closeTalkForce();
      ch1.chapter.where = 'bujian';
      ch1.interact('wanning');
      expect(ss.story.talkId).toBeTruthy();
      const texts = [];
      let n = 0;
      while (ss.story.talkId && !ss.story.choices && n++ < 20) {
        texts.push(ss.story.text);
        ss.advanceTalk();
      }
      return { ids: texts.length ? ss.story.scriptId : '', texts: texts.join('\n') };
    };

    // 1) 准备出村拆三符（seals=0，beat=rite）：谢还没来不见村
    ch1.chapter.beat = 'rite';
    ch1.chapter.seals = 0;
    ss.closeTalkForce();
    ch1.chapter.where = 'bujian';
    ch1.interact('wanning');
    expect(ss.story.scriptId).toBe('village-wan-rite');
    const r0 = askWan().texts;
    expect(r0).not.toContain('谢孤鸿');
    expect(r0).not.toContain('请山台');
    expect(r0).toContain('往村界外');

    // 2) 拆到一半（seals=2）：同样不提谢已卡村口
    ss.closeTalkForce();
    ch1.chapter.seals = 2;
    ch1.chapter.where = 'bujian';
    ch1.interact('wanning');
    const r2 = [];
    let g = 0;
    while (ss.story.talkId && g++ < 10) { r2.push(ss.story.text); ss.advanceTalk(); }
    expect(r2.join('')).not.toContain('谢孤鸿');
    expect(r2.join('')).not.toContain('请山台');

    // 3) 三符拆完已回村、尚未走近触发 envoy-7（seals=3，beat 仍为 rite）：谢仍未完成卡村口动作
    ss.closeTalkForce();
    ch1.chapter.seals = 3;
    ch1.chapter.where = 'bujian';
    ch1.interact('wanning');
    expect(ss.story.scriptId).toBe('village-wan-seals-done');
    const r3 = [];
    g = 0;
    while (ss.story.talkId && g++ < 10) { r3.push(ss.story.text); ss.advanceTalk(); }
    expect(r3.join('')).not.toContain('谢孤鸿');
    expect(r3.join('')).not.toContain('请山台');
    expect(r3.join('')).toContain('村口');

    // 4) envoy-9 后 beat=envoy：谢确实用身子卡住村口并提过请山台，原台词保留
    ss.closeTalkForce();
    ch1.chapter.beat = 'envoy';
    ch1.chapter.where = 'bujian';
    ch1.interact('wanning');
    expect(ss.story.scriptId).toBe('village-wan-envoy');
    expect(ss.story.text).toContain('谢孤鸿用身子卡住了村口');
    expect(ss.story.text).toContain('请山台');
    ss.closeTalkForce();
  });
});

describe('门牌支线奖励霜华杖与前两章武器掉落封顶契约（2026-12-30 用户拍板）', () => {
  afterEach(async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const { resetRelics } = await import('../story/relics');
    ss.closeTalkForce();
    ch1.resetChapterForTests();
    resetRelics();
  });

  it('三块门牌奖励霜华杖（不再给驱雾散）：开播即发防跳对话丢奖、重聊不重复刷、已持有折算修为且只折算一次', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const { combat, resetCombat, grantWeapon } = await import('../stores/combatStore');
    const { resetRelics, relicCount } = await import('../story/relics');
    const { world } = await import('../stores/combatStore');
    world.paused = false;
    resetRelics();
    resetCombat();

    ch1.chapter.where = 'bujian';
    ch1.chapter.metDoor = true;
    ch1.chapter.sideDoors = 'open';
    ch1.chapter.picked.plateChen = true;
    ch1.chapter.picked.plateMan = true;
    ch1.chapter.picked.plateZhou = true;
    const mistBefore = relicCount('mistPack');

    ch1.interact('threshold');
    // 不等感谢台词播完立刻强退：武器也已到手、旗标已落、没发驱雾散
    expect(combat.owned.frost).toBe(true);
    expect(chapterOr(ch1).sideDoors).toBe('done');
    expect(relicCount('mistPack')).toBe(mistBefore);
    expect(ch1.chapter.picked.doorPlatesFrostGranted).toBe(true);
    ss.closeTalkForce();

    // 复聊多次不再发奖也不刷修为
    const xpBefore = combat.xp, lvBefore = combat.level;
    for (let k = 0; k < 3; k++) {
      ch1.interact('threshold');
      let g = 0;
      while (ss.story.talkId && g++ < 20) ss.advanceTalk();
      ss.closeTalkForce();
    }
    expect(combat.xp).toBe(xpBefore);
    expect(combat.level).toBe(lvBefore);
    expect(relicCount('mistPack')).toBe(mistBefore);

    // 已持有霜华杖的玩家交差：折算一次修为 +2400，重复交差不重复折算
    resetRelics();
    resetCombat();
    grantWeapon('frost');
    ch1.resetChapterForTests();
    ch1.chapter.where = 'bujian';
    ch1.chapter.metDoor = true;
    ch1.chapter.sideDoors = 'open';
    Object.assign(ch1.chapter.picked, { plateChen: true, plateMan: true, plateZhou: true });
    ch1.interact('threshold');
    expect(combat.toast).toContain('折算修为');
    expect(combat.toast).toContain('2400');
    ss.closeTalkForce();
    const lv1 = combat.level, xp1 = combat.xp;
    ch1.interact('threshold');
    let g = 0;
    while (ss.story.talkId && g++ < 20) ss.advanceTalk();
    expect(combat.level).toBe(lv1);
    expect(combat.xp).toBe(xp1);
  });

  function chapterOr(ch1) { return ch1.chapter; }

  it('前两章怪物掉落武器最高只到玄铁短戟（iron），药水等非武器掉落不受影响，第三章起不误伤', async () => {
    const { rollDrops, loot, resetCombat, WEAPONS, isEarlyWeaponCapMap } = await import('../stores/combatStore');
    const { MONSTER_KINDS } = await import('../monsters/kinds');
    resetCombat();

    // 前两章 5 张地图：即使塞入全 1 概率的高档武器表，也只掉出 wood/iron
    for (const mapId of ['banshan', 'yudao', 'yudao-east', 'yudao-west', 'songjie']) {
      expect(isEarlyWeaponCapMap(mapId)).toBe(true);
      loot.length = 0;
      rollDrops({ frost: 1, ember: 1, storm: 1, iron: 1, hp: 1 }, 0, 0, mapId);
      const ids = loot.map((l) => l.id);
      const weaponDrops = ids.filter((id) => WEAPONS[id]);
      expect(weaponDrops.length).toBeGreaterThan(0);
      expect(weaponDrops.every((id) => id === 'iron' || id === 'wood')).toBe(true);
      expect(ids).toContain('hp'); // 药水照常掉
    }

    // 第三章地图（不见村/界外）不触发封顶
    expect(isEarlyWeaponCapMap('bujian')).toBe(false);
    expect(isEarlyWeaponCapMap('bujian-edge')).toBe(false);
    loot.length = 0;
    rollDrops({ frost: 1 }, 0, 0, 'bujian-edge');
    expect(loot.some((l) => l.id === 'frost')).toBe(true);
    loot.length = 0;

    // 数据表本身对齐：前两章全部刷怪种类 drop 表内武器最高 iron（kinds.js 不藏超档武器）
    const earlyKinds = ['moss', 'mite', 'wraith', 'woodborer', 'pineWraith', 'mistVine'];
    for (const k of earlyKinds) {
      const table = MONSTER_KINDS[k]?.drop || {};
      const wepKeys = Object.keys(table).filter((id) => WEAPONS[id]);
      expect(wepKeys.every((id) => id === 'wood' || id === 'iron'), `${k} 掉落表含超档武器 ${wepKeys}`).toBe(true);
    }
  });
});
