import { describe, expect, it, vi } from 'vitest';

describe('第一程 · 半山夜雨', () => {
  it('道谢、喝汤、拿信，然后才能出门', async () => {
    const { resetStory, advanceTalk, choose, currentLine, story } = await import('../story/storyStore');
    const { startInn, interact, chapter, leaveInn } = await import('../story/chapter1');
    const { getMapId, loadedMap, loadMap } = await import('../maps/registry');
    resetStory();
    startInn();
    while (story.talkId && !currentLine().text.includes('本店本不接待')) advanceTalk();
    expect(currentLine().text).toContain('本店本不接待');
    expect(currentLine().choices.map((c) => c.id)).toEqual(['thanks', 'ask']);
    choose('thanks');
    while (story.talkId && !currentLine().text.includes('不是特意')) advanceTalk();
    expect(currentLine().text).toContain('这不是特意给你做的');
    while (story.talkId) advanceTalk();
    expect(chapter.beat).toBe('look');
    interact('earring');
    expect(chapter.earring).toBe(true);
    const { hasRelic } = await import('../story/relics');
    expect(hasRelic('earring')).toBe(false);
    while (story.talkId) advanceTalk();
    interact('soup');
    expect(chapter.soup).toBe(true);
    // 喝汤为独立短剧情，播完关闭回自由态后，再找晚宁说话进入姐姐长谈与同行抉择
    while (story.talkId) advanceTalk();
    interact('wanning');
    while (story.talkId && !currentLine().text.includes('晚姝')) advanceTalk();
    expect(currentLine().text).toContain('晚姝');
    while (story.talkId && !currentLine().choices) advanceTalk();
    choose('together');
    while (story.talkId) advanceTalk();
    expect(chapter.beat).toBe('pack');
    expect(chapter.fork).toBe('together');
    interact('letter');
    while (story.talkId && !currentLine().choices) advanceTalk();
    expect(currentLine().choices.map((c) => c.id)).toEqual(['keep', 'put']);
    choose('keep');
    expect(chapter.letter).toBe(true);
    expect(hasRelic('letter')).toBe(true);
    while (story.talkId) advanceTalk();
    interact('wait');
    while (story.talkId) advanceTalk();
    expect(chapter.beat).toBe('ready');
    await leaveInn();
    expect(getMapId()).toBe('yudao');
    expect(loadedMap().MAP_ENV.label).toBe('门前山道');
    const roadKinds = new Set(loadedMap().buildMonsters().map((m) => m.kind));
    expect(roadKinds).toEqual(new Set(['moss', 'mite', 'wraith', 'guest']));
    resetStory();
    const inn = await loadMap('banshan');
    expect(inn.buildMonsters()).toEqual([]);
  });

  it('出过门再回半山居，南门还开着', async () => {
    const { resetStory } = await import('../story/storyStore');
    const { chapter, canLeaveInn, returnInn, leaveInn } = await import('../story/chapter1');
    const { getMapId, loadMap } = await import('../maps/registry');
    resetStory();
    chapter.started = true;
    chapter.where = 'yudao';
    chapter.beat = 'road';
    await loadMap('yudao');
    await returnInn();
    expect(getMapId()).toBe('banshan');
    expect(canLeaveInn()).toBe(true);
    await leaveInn();
    expect(getMapId()).toBe('yudao');
    chapter.where = 'banshan';
    for (const beat of ['pine', 'clear', 'song', 'village', 'hearth', 'rite', 'envoy']) {
      chapter.beat = beat;
      expect(canLeaveInn(), beat).toBe(true);
    }
    chapter.beat = 'pack';
    expect(canLeaveInn()).toBe(false);
    resetStory();
  });

  it('试招页不播开场对白，人可以直接动，6 把武器都在背包里', async () => {
    const { prepareDrill, chapter } = await import('../story/chapter1');
    const { story, resetStory } = await import('../story/storyStore');
    const { combat, resetCombat, WEAPON_ORDER } = await import('../stores/combatStore');
    resetStory();
    resetCombat();
    prepareDrill();
    expect(chapter.started).toBe(true);
    expect(chapter.beat).toBe('road');
    expect(story.talkId).toBe('');
    for (const id of WEAPON_ORDER) expect(combat.owned[id], id).toBe(true);
    resetCombat();
    resetStory();
  });

  it('试招进不见村，北口开着，能走上乱石坡', async () => {
    const { prepareDrill, chapter, leaveVillage, leaveHuangshan } = await import('../story/chapter1');
    const { resetStory, story, advanceTalk } = await import('../story/storyStore');
    const { getMapId, loadMap } = await import('../maps/registry');
    resetStory();
    prepareDrill('bujian');
    expect(chapter.beat).toBe('envoy');
    expect(chapter.seals).toBe(3);
    await vi.waitFor(() => expect(getMapId()).toBe('bujian'));
    await leaveVillage();
    expect(getMapId()).toBe('huangshan');
    while (story.talkId) advanceTalk();
    await leaveHuangshan();
    expect(getMapId()).toBe('ch4-luanshi');
    resetStory();
    await loadMap('banshan');
  });

  it('读档还没落定，客店先不开场', async () => {
    const { resetStory } = await import('../story/storyStore');
    const { startInn, chapter, noteLoadedPlace } = await import('../story/chapter1');
    const { armLoad, armNewGame, bootHoldsInn, releaseInn } = await import('../stores/boot');
    const { getMapId, setMapId } = await import('../maps/registry');
    resetStory();
    armLoad(3, 'yudao');
    try {
      expect(bootHoldsInn()).toBe(true);
      expect(getMapId()).toBe('yudao');
      startInn();
      expect(chapter.started).toBe(false);
      noteLoadedPlace('yudao');
      expect(chapter.where).toBe('yudao');
      expect(chapter.beat).toBe('road');
    } finally {
      releaseInn();
      armNewGame();
      setMapId('banshan');
      resetStory();
    }
  });

  it('山道东的车前草、山道西的雨蘑菇，点一下就进包', async () => {
    const { resetStory, advanceTalk, story } = await import('../story/storyStore');
    const { interact, chapter, leaveToEast, returnFromEast, leaveToWest, returnFromWest } = await import('../story/chapter1');
    const { getMapId } = await import('../maps/registry');
    const { hasRelic } = await import('../story/relics');
    const { combat } = await import('../stores/combatStore');
    resetStory();
    chapter.where = 'yudao';
    await leaveToEast();
    expect(getMapId()).toBe('yudao-east');
    expect(chapter.where).toBe('yudao-east');
    interact('plantain');
    expect(hasRelic('plantain')).toBe(true);
    expect(story.talkId).toBeTruthy();
    while (story.talkId) advanceTalk();
    const { spots } = await import('../story/chapter1');
    expect(spots().some((s) => s.id === 'plantain')).toBe(false);
    interact('plantain');
    expect(story.talkId).toBeFalsy();
    await returnFromEast();
    expect(getMapId()).toBe('yudao');
    await leaveToWest();
    expect(getMapId()).toBe('yudao-west');
    interact('mushroom');
    expect(hasRelic('mushroom')).toBe(true);
    while (story.talkId) advanceTalk();
    expect(spots().some((s) => s.id === 'mushroom')).toBe(false);
    interact('mushroom');
    expect(story.talkId).toBeFalsy();
    interact('westMoss');
    expect(spots().some((s) => s.id === 'westMoss')).toBe(false);
    combat.toast = '';
    interact('westMoss');
    expect(combat.toast).toBe('');
    await returnFromWest();
    expect(getMapId()).toBe('yudao');
    resetStory();
  });

  it('不见村先见青芜和门槛，仙使才来接人', async () => {
    const { resetStory, advanceTalk, currentLine, story } = await import('../story/storyStore');
    const { interact, chapter, chapterView, leaveSong } = await import('../story/chapter1');
    const { getMapId, loadMap } = await import('../maps/registry');
    resetStory();
    chapter.where = 'songjie';
    chapter.beat = 'song';
    chapter.fork = 'together';
    chapter.cleared = true;
    chapter.woke = true;
    const { giveRelic } = await import('../story/relics');
    giveRelic('creed');
    await leaveSong();
    expect(getMapId()).toBe('bujian');
    expect(currentLine().text).toContain('门槛');
    while (story.talkId) advanceTalk();
    expect(chapter.beat).toBe('hearth');
    interact('qingwu');
    while (story.talkId) advanceTalk();
    expect(chapter.metQing).toBe(true);
    interact('threshold');
    while (story.talkId) advanceTalk();
    expect(chapter.metDoor).toBe(true);
    expect(chapterView().envoy).toBe(true);
    expect(chapterView().xiePose).toBeNull();
    interact('envoy');
    while (story.talkId && currentLine()?.name !== '仙使') advanceTalk();
    expect(currentLine().text).toContain('补山本源');
    expect(chapterView().envoy).toBe(true);
    expect(chapterView().xiePose).toBeNull();
    while (story.talkId) advanceTalk();
    expect(chapter.beat).toBe('rite');
    expect(chapterView().envoy).toBe(true);
    expect(chapterView().xiePose).toBeNull();
    const { hasRelic } = await import('../story/relics');
    expect(hasRelic('jade')).toBe(false);
    const { breakSeal, enterEdge, returnFromEdge, noteEnvoyReturnWatch } = await import('../story/chapter1');
    await enterEdge();
    expect(getMapId()).toBe('bujian-edge');
    breakSeal('seal-gate');
    while (story.talkId) advanceTalk();
    breakSeal('seal-road');
    while (story.talkId) advanceTalk();
    const afterSeals = breakSeal('seal-slope');
    while (story.talkId) advanceTalk();
    await afterSeals;
    // 拆完第 3 枚留在村外提示回村；走回不见村后走近仙使与谢孤鸿才触发冲突
    expect(getMapId()).toBe('bujian-edge');
    expect(chapter.seals).toBe(3);
    expect(chapter.beat).toBe('rite');
    await returnFromEdge();
    expect(getMapId()).toBe('bujian');
    expect(noteEnvoyReturnWatch(-2, -20)).toBe(false);
    expect(noteEnvoyReturnWatch(0, 2.5)).toBe(true);
    while (story.talkId && !currentLine()?.text.includes('谢孤鸿挡在中间')) advanceTalk();
    const block = chapterView().xiePose;
    expect(block?.key).toBe('block');
    const { VILLAGE } = await import('../maps/bujian/layout');
    expect(Math.hypot(block.x - VILLAGE.envoy.x, block.z - VILLAGE.envoy.z)).toBeLessThan(2);
    while (story.talkId && !currentLine()?.text.includes('仙法印')) advanceTalk();
    expect(chapterView().xiePose?.key).toBe('hurt');
    while (story.talkId) advanceTalk();
    const hurt = chapterView().xiePose;
    expect(hurt?.key).toBe('hurt');
    expect(Math.hypot(hurt.x - VILLAGE.stele.x, hurt.z - VILLAGE.stele.z)).toBeLessThan(2.6);
    expect(chapter.beat).toBe('envoy');
    expect(chapter.seals).toBe(3);
    expect(hasRelic('needle')).toBe(false);
    expect(hasRelic('jade')).toBe(true);
    resetStory();
    await loadMap('banshan');
  });

  it('仙使说过之后，村北接上黄山步道', async () => {
    const { resetStory, advanceTalk, currentLine, story } = await import('../story/storyStore');
    const { chapter, leaveVillage, leaveHuangshan, returnVillage, returnFromLuanshi } = await import('../story/chapter1');
    const { getMapId, loadMap } = await import('../maps/registry');
    const { LINKS } = await import('../maps/links');
    resetStory();
    chapter.where = 'bujian';
    chapter.beat = 'hearth';
    await loadMap('bujian');
    expect(leaveVillage()).toBeUndefined();
    expect(getMapId()).toBe('bujian');
    while (story.talkId) advanceTalk();
    chapter.beat = 'rite';
    await leaveVillage();
    expect(getMapId()).toBe('bujian');
    while (story.talkId) advanceTalk();
    chapter.beat = 'envoy';
    chapter.seals = 3;
    await leaveVillage();
    expect(getMapId()).toBe('huangshan');
    expect(chapter.where).toBe('huangshan');
    expect(currentLine()?.text || '', '首次进黄山步道应播 ch4-trail-intro').toContain('不见村');
    while (story.talkId) advanceTalk();
    await leaveHuangshan();
    expect(getMapId()).toBe('ch4-luanshi');
    expect(LINKS['ch4-luanshi'].land.south.z).toBeGreaterThan(100);
    expect(currentLine().text).toContain('不见村');
    while (story.talkId) advanceTalk();
    await returnFromLuanshi();
    expect(getMapId()).toBe('huangshan');
    await returnVillage();
    expect(getMapId()).toBe('bujian');
    expect(LINKS.bujian.land.trail.z).toBeLessThan(0);
    resetStory();
    await loadMap('banshan');
  });

  it('第四程能从山脊走到请山台，山应之后失去归途方向', async () => {
    const { resetStory, advanceTalk, currentLine, story } = await import('../story/storyStore');
    const { canUseWulai, chapter, interact, leaveLuanshi, leaveTingfeng, noteAskFight, spots, lookPeak } = await import('../story/chapter1');
    const { hasRelic } = await import('../story/relics');
    const { getMapId, loadMap } = await import('../maps/registry');
    const { rite, tickRite } = await import('../story/askRite');
    const { combat, resetCombat, world } = await import('../stores/combatStore');
    const done = () => {
      let guard = 0;
      while (story.talkId && guard++ < 80) advanceTalk();
      expect(story.talkId).toBe('');
    };
    resetStory();
    chapter.where = 'ch4-luanshi';
    chapter.beat = 'envoy';
    chapter.climbed = true;
    await loadMap('ch4-luanshi');
    interact('lookStone');
    expect(currentLine().text).toContain('不见村');
    done();
    interact('ridgeSign');
    expect(currentLine().text).toContain('下山');
    done();
    await leaveLuanshi();
    expect(getMapId()).toBe('ch4-tingfeng');
    interact('windDeck');
    expect(currentLine().text).toContain('听风台');
    done();
    await leaveTingfeng();
    expect(getMapId()).toBe('ch4-qingshan');
    expect(spots().some((s) => s.id === 'askFront')).toBe(true);
    lookPeak();
    expect(currentLine().text).toContain('请山台');
    done();
    expect(chapter.askFront).toBe(true);
    chapter.wulaiAwake = false;
    expect(canUseWulai()).toBe(false);
    interact('askCenter');
    while (story.talkId && !currentLine()?.text.includes('群山在上')) advanceTalk();
    expect(currentLine().text).toContain('群山在上');
    done();
    expect(chapter.wulaiAwake).toBe(true);
    expect(canUseWulai()).toBe(true);
    expect(rite.on).toBe(true);
    resetCombat();
    world.paused = false;
    world.x = -2.1;
    world.z = -28;
    for (let i = 0; i < 1600 && rite.on; i++) {
      tickRite(0.1);
      if (combat.dead) noteAskFight();
      combat.hp = Math.max(combat.hp, 80);
    }
    expect(rite.on).toBe(false);
    expect(chapter.askHeard).toBe(true);
    done();
    expect(hasRelic('mark')).toBe(true);
    expect(chapter.askCost).toBe(true);
    // 祈请后不再自动传去听风台：留在请山台，玩家自己走南口回听风台
    expect(getMapId()).toBe('ch4-qingshan');
    expect(chapter.askDown).toBe(false);
    const { returnTingfeng, noteTingfengStoryWatch } = await import('../story/chapter1');
    chapter.where = 'ch4-qingshan';
    await returnTingfeng();
    expect(getMapId()).toBe('ch4-tingfeng');
    expect(chapter.askDown).toBe(false);
    expect(noteTingfengStoryWatch(0, -88)).toBe(false); // 北口落点离观景台远，不触发
    expect(noteTingfengStoryWatch(-9.5, -34)).toBe(true); // 走到 DECK 附近自动触发呼应
    expect(story.talkId).toBeTruthy();
    while (story.talkId && !currentLine()?.text.includes('跟着我')) advanceTalk();
    expect(currentLine().text).toContain('跟着我');
    done();
    expect(chapter.askDown).toBe(true);
    resetStory();
    await loadMap('banshan');
  });

  it('不见村三条支线能接能交，对话菜单不会卡住', async () => {
    const { resetStory, advanceTalk, story } = await import('../story/storyStore');
    const { chapter, interact, spots } = await import('../story/chapter1');
    const { hasRelic } = await import('../story/relics');
    const { loadMap } = await import('../maps/registry');
    const done = () => {
      let guard = 0;
      while (story.talkId && guard++ < 80) advanceTalk();
      expect(story.talkId).toBe('');
    };
    resetStory();
    chapter.where = 'bujian';
    chapter.beat = 'hearth';
    chapter.fork = 'together';
    await loadMap('bujian');

    interact('threshold');
    done();
    expect(chapter.metDoor).toBe(true);
    expect(chapter.sideDoors).toBe('open');

    interact('asang');
    done();
    expect(chapter.metAsang).toBe(true);
    expect(chapter.sideShoes).toBe('open');

    interact('xiaoman');
    done();
    expect(chapter.metXiaoman).toBe(true);
    expect(chapter.sideKite).toBe('open');

    interact('shaichang');
    done(); // 门牌·陈
    interact('yard');
    done(); // 竹篾
    interact('yard');
    done(); // 门牌·满
    interact('shaichang');
    done(); // 旧纸
    interact('citang');
    done(); // 门牌·周
    interact('alley');
    done(); // 落针
    interact('well');
    done(); // 线轴

    expect(spots().some((s) => s.id === 'bench')).toBe(true);
    interact('bench');
    done();

    interact('threshold');
    done();
    expect(chapter.sideDoors).toBe('done');

    interact('asang');
    done();
    expect(chapter.sideShoes).toBe('done');
    expect(hasRelic('oldSewingKit')).toBe(true);

    interact('xiaoman');
    done();
    expect(chapter.sideKite).toBe('done');
    resetStory();
    await loadMap('banshan');
  });

  it('不见村仙使战后：可拾缝针、与谢孤鸿道别，再离村', async () => {
    const { resetStory, advanceTalk, currentLine, story } = await import('../story/storyStore');
    const { chapter, interact, spots, leaveVillage } = await import('../story/chapter1');
    const { hasRelic } = await import('../story/relics');
    const { loadMap, getMapId } = await import('../maps/registry');
    const done = () => {
      let guard = 0;
      while (story.talkId && guard++ < 200) advanceTalk();
      expect(story.talkId).toBe('');
    };
    resetStory();
    chapter.where = 'bujian';
    chapter.beat = 'hearth';
    chapter.fork = 'together';
    chapter.metQing = true;
    chapter.metDoor = true;
    await loadMap('bujian');

    interact('envoy');
    done();
    expect(chapter.beat).toBe('rite');
    expect(hasRelic('jade')).toBe(false);
    const { breakSeal, enterEdge, returnFromEdge, noteEnvoyReturnWatch } = await import('../story/chapter1');
    await enterEdge();
    breakSeal('seal-gate');
    done();
    breakSeal('seal-road');
    done();
    const afterSeals = breakSeal('seal-slope');
    while (story.talkId) advanceTalk();
    await afterSeals;
    expect(getMapId()).toBe('bujian-edge');
    await returnFromEdge();
    expect(getMapId()).toBe('bujian');
    expect(noteEnvoyReturnWatch(0, 2.5)).toBe(true);
    done();
    expect(chapter.beat).toBe('envoy');
    expect(hasRelic('jade')).toBe(true);
    expect(hasRelic('needle')).toBe(false);
    expect(spots().some((s) => s.id === 'needlePickup')).toBe(true);

    interact('needlePickup');
    done();
    expect(chapter.needleTaken).toBe(true);
    expect(hasRelic('needle')).toBe(true);
    expect(spots().some((s) => s.id === 'needlePickup')).toBe(false);

    interact('xie');
    expect(currentLine().text).toContain('不见村');
    done();
    resetStory();
    await loadMap('banshan');
  });
});

describe('第一程支线与第二程主线', () => {
  it('老周的盐包、灯油壶、驱雾散和红绳线索能走完', async () => {
    const { resetStory, advanceTalk, choose, currentLine, story } = await import('../story/storyStore');
    const { chapter, interact, spots } = await import('../story/chapter1');
    const { hasRelic } = await import('../story/relics');
    resetStory();
    chapter.where = 'yudao';
    chapter.beat = 'road';
    chapter.fork = 'together';
    interact('zhou');
    while (story.talkId && !currentLine().choices) advanceTalk();
    expect(currentLine().choices.map((c) => c.id)).toEqual(['help', 'pass']);
    choose('help');
    while (story.talkId) advanceTalk();
    expect(chapter.zhouMet).toBe(true);
    interact('zhouSalt');
    while (story.talkId) advanceTalk();
    expect(chapter.zhouSalt).toBe(true);
    interact('zhouOil');
    while (story.talkId) advanceTalk();
    expect(chapter.zhouOil).toBe(true);
    interact('zhou');
    while (story.talkId && !currentLine().text.includes('驱雾散')) advanceTalk();
    expect(currentLine().text).toContain('驱雾散');
    while (story.talkId) advanceTalk();
    expect(chapter.zhouDone).toBe(true);
    expect(hasRelic('mistPack')).toBe(true);
    // 完成后老周留在原地可做后日谈，不蒸发，但奖励绝不重复发
    expect(spots().some((s) => s.id === 'zhou')).toBe(true);
    const { relicCount } = await import('../story/relics');
    const packBefore = relicCount('mistPack');
    interact('zhou');
    while (story.talkId) advanceTalk();
    expect(relicCount('mistPack')).toBe(packBefore);
    resetStory();
  });

  it('松间石阶：老秦支线、旧客唤醒、谢孤鸿传口诀与秘籍', async () => {
    const { resetStory, advanceTalk, choose, currentLine, story } = await import('../story/storyStore');
    const { chapter, interact, spots } = await import('../story/chapter1');
    const { hasRelic, giveRelic } = await import('../story/relics');
    resetStory();
    chapter.where = 'songjie';
    chapter.beat = 'song';
    chapter.fork = 'together';
    chapter.cleared = true;
    interact('qin');
    while (story.talkId && !currentLine().choices) advanceTalk();
    expect(currentLine().choices.map((c) => c.id)).toEqual(['accept', 'later']);
    choose('accept');
    while (story.talkId && !currentLine().choices) advanceTalk();
    expect(chapter.qinMet).toBe(true);
    choose('leave');
    while (story.talkId) advanceTalk();
    interact('steleHalf');
    while (story.talkId) advanceTalk();
    expect(chapter.qinStele).toBe(true);
    expect(hasRelic('steleHalf')).toBe(true);
    interact('qin');
    while (story.talkId) advanceTalk();
    expect(chapter.qinDone).toBe(true);
    expect(hasRelic('mistPack')).toBe(true);

    giveRelic('rice');
    interact('guest');
    while (story.talkId && !currentLine().choices) advanceTalk();
    choose('wake');
    while (story.talkId) advanceTalk();
    expect(chapter.woke).toBe(true);
    expect(hasRelic('rice')).toBe(false);
    expect(hasRelic('gleam')).toBe(true);

    interact('wanning');
    expect(currentLine().text).toContain('他就这样走了');
    while (story.talkId && !currentLine().choices) advanceTalk();
    expect(currentLine().choices.map((c) => c.id)).toContain('back');
    choose('back');
    while (story.talkId) advanceTalk();
    interact('wanning');
    expect(currentLine().text).toContain('雾还没散');
    expect(currentLine().text).not.toContain('他就这样走了');
    choose('tog');
    while (story.talkId && !currentLine().choices) advanceTalk();
    expect(currentLine().choices.map((c) => c.id)).not.toContain('tog');
    choose('back');
    while (story.talkId) advanceTalk();

    interact('xie');
    while (story.talkId && !currentLine().choices) advanceTalk();
    expect(currentLine().choices.map((c) => c.id)).toContain('start');
    choose('start');
    while (story.talkId) advanceTalk();
    expect(chapter.xieSpar).toBe(1);
    const { noteSong } = await import('../story/chapter1');
    const { world } = await import('../stores/combatStore');
    const spar = (hits) => {
      world.x = 3.4;
      world.z = -40;
      for (let i = 0; i < hits; i += 1) {
        world.striking = true;
        noteSong([], 0.4);
        world.striking = false;
        noteSong([], 0.4);
      }
    };
    spar(2);
    expect(currentLine().choices.map((c) => c.id)).toEqual(['r1a', 'r1b']);
    choose('r1a');
    while (story.talkId) advanceTalk();
    expect(chapter.xieSpar).toBe(2);
    spar(3);
    while (story.talkId) advanceTalk();
    expect(chapter.xieSpar).toBe(3);
    spar(2);
    expect(currentLine().choices.map((c) => c.id)).toContain('r3a');
    choose('r3a');
    while (story.talkId) advanceTalk();
    expect(hasRelic('creed')).toBe(true);
    expect(hasRelic('wulaiManual')).toBe(true);
    expect(hasRelic('hunger')).toBe(true);
    chapter.wulaiAwake = false;
    chapter.songGuestMet = true;
    chapter.xieSpar = 0; // 切磋已结束进入日常稳态
    noteSong([], 0.016);
    // 用户拍板：离场延后到教完回旋斩之后——刚得心法时谢孤鸿仍在场可见、未隐去
    expect(chapter.xieGone).toBe(false);
    expect(spots().some((s) => s.id === 'xie')).toBe(true);
    while (story.talkId) advanceTalk();
    // 学会回旋斩后再触发离场，方可隐去并播「古松下只剩酒气」道别链
    giveRelic('skillWhirl');
    chapter.picked.xieWhirlGranted = true;
    noteSong([], 0.016);
    expect(chapter.xieGone).toBe(true);
    while (story.talkId) advanceTalk();

    interact('xie');
    expect(currentLine().text).toContain('古松下只剩酒气');
    while (story.talkId) advanceTalk();
    resetStory();
  });

  it('旧客绕行会保留凉饭与山坳里的影子', async () => {
    const { resetStory, advanceTalk, choose, currentLine, story } = await import('../story/storyStore');
    const { chapter, interact } = await import('../story/chapter1');
    const { hasRelic, giveRelic } = await import('../story/relics');
    resetStory();
    chapter.where = 'songjie';
    chapter.beat = 'song';
    chapter.fork = 'alone';
    chapter.caught = true;
    chapter.cleared = true;
    giveRelic('rice');
    interact('guest');
    while (story.talkId && !currentLine().choices) advanceTalk();
    choose('pass');
    while (story.talkId) advanceTalk();
    expect(chapter.woke).toBe(false);
    expect(hasRelic('rice')).toBe(true);
    interact('wanning');
    expect(currentLine().text).toContain('刚刚那个碗');
    while (story.talkId && !currentLine().choices) advanceTalk();
    expect(currentLine().choices.map((c) => c.id)).toContain('back');
    choose('back');
    while (story.talkId) advanceTalk();
    interact('wanning');
    expect(currentLine().text).toContain('雾还没散');
    choose('back');
    while (story.talkId) advanceTalk();
    resetStory();
  });
});

describe('第一程补上的缺口', () => {
  it('密信可以放回，放回后还能再拿', async () => {
    const { resetStory, advanceTalk, choose, currentLine, story } = await import('../story/storyStore');
    const { chapter, interact } = await import('../story/chapter1');
    const { hasRelic } = await import('../story/relics');
    resetStory();
    chapter.beat = 'pack';
    chapter.fork = 'together';
    interact('letter');
    while (story.talkId && !currentLine().choices) advanceTalk();
    choose('put');
    while (story.talkId) advanceTalk();
    expect(chapter.letter).toBe(false);
    expect(chapter.letterPut).toBe(true);
    expect(hasRelic('letter')).toBe(false);
    interact('letter');
    while (story.talkId && !currentLine().choices) advanceTalk();
    choose('keep');
    while (story.talkId) advanceTalk();
    expect(chapter.letter).toBe(true);
    expect(hasRelic('letter')).toBe(true);
    resetStory();
  });

  it('旧客散掉后凉饭留在地上，点了才进包', async () => {
    const { resetStory, advanceTalk, story } = await import('../story/storyStore');
    const { chapter, interact, noteBoss, spots } = await import('../story/chapter1');
    const { hasRelic } = await import('../story/relics');
    resetStory();
    chapter.where = 'yudao';
    chapter.beat = 'road';
    chapter.fork = 'alone';
    chapter.bossIntro = true;
    chapter.bossPhase = 1;
    const boss = { kind: 'guest', hp: 0, dead: true, hold: false, x: 0.2, z: -15.5 };
    noteBoss(boss, 1, 70, true);
    expect(chapter.cleared).toBe(true);
    expect(chapter.riceOnGround).toBe(true);
    expect(hasRelic('rice')).toBe(false);
    expect(spots().some((s) => s.id === 'coldRice')).toBe(true);
    while (story.talkId) advanceTalk();
    interact('coldRice');
    while (story.talkId) advanceTalk();
    expect(hasRelic('rice')).toBe(true);
    expect(chapter.coldRice).toBe(true);
    resetStory();
  });

  it('存档能带回同行、密信和老周支线', async () => {
    const { resetStory } = await import('../story/storyStore');
    const { chapter, snapshotChapter, applyChapter } = await import('../story/chapter1');
    resetStory();
    chapter.started = true;
    chapter.beat = 'pack';
    chapter.fork = 'together';
    chapter.letter = true;
    chapter.zhouDone = true;
    const snap = snapshotChapter();
    resetStory();
    applyChapter(snap, 'banshan', {});
    expect(chapter.beat).toBe('pack');
    expect(chapter.fork).toBe('together');
    expect(chapter.letter).toBe(true);
    expect(chapter.zhouDone).toBe(true);
    resetStory();
  });

  it('绕开旧客时没带凉饭，对白不说还在', async () => {
    const { resetStory, advanceTalk, choose, currentLine, story } = await import('../story/storyStore');
    const { chapter, interact } = await import('../story/chapter1');
    const { hasRelic } = await import('../story/relics');
    resetStory();
    chapter.where = 'songjie';
    chapter.beat = 'song';
    chapter.fork = 'together';
    chapter.cleared = true;
    interact('guest');
    while (story.talkId && !currentLine().choices) advanceTalk();
    choose('pass');
    const said = [];
    while (story.talkId) {
      said.push(currentLine().text);
      advanceTalk();
    }
    expect(hasRelic('rice')).toBe(false);
    expect(chapter.woke).toBe(false);
    expect(said.join('')).toContain('那碗饭呢');
    expect(said.join('')).not.toContain('凉饭还在');
    resetStory();
  });

  it('没见旧客、没学武来，进不了不见村', async () => {
    const { resetStory } = await import('../story/storyStore');
    const { chapter, leaveSong } = await import('../story/chapter1');
    const { giveRelic } = await import('../story/relics');
    const { getMapId } = await import('../maps/registry');
    resetStory();
    chapter.where = 'songjie';
    chapter.beat = 'song';
    chapter.cleared = true;
    leaveSong();
    expect(chapter.where).toBe('songjie');
    chapter.woke = false;
    leaveSong();
    expect(chapter.where).toBe('songjie');
    giveRelic('creed');
    await leaveSong();
    expect(getMapId()).toBe('bujian');
    resetStory();
  });

  it('第二章只给口诀和秘籍，请山台悟得后才能放武来', async () => {
    const { resetStory } = await import('../story/storyStore');
    const { canUseWulai, chapter } = await import('../story/chapter1');
    const { giveRelic } = await import('../story/relics');
    resetStory();
    chapter.where = 'songjie';
    chapter.wulaiAwake = false;
    expect(canUseWulai()).toBe(false);
    giveRelic('creed');
    giveRelic('wulaiManual');
    expect(canUseWulai()).toBe(false);
    chapter.wulaiAwake = true;
    expect(canUseWulai()).toBe(true);
    chapter.wulaiAwake = false;
    resetStory();
  });
});

describe('台词脚本', () => {
  it('第一章的句子互相接得上，标记都落在正文里', async () => {
    const { checkScript } = await import('../story/script');
    expect(checkScript()).toEqual([]);
  });
});

describe('剧情道具', () => {
  it('不能装备，旧档没有这一栏也读得出来', async () => {
    const { RELICS, RELIC_ORDER, giveRelic, hasRelic, resetRelics } = await import('../story/relics');
    const { POTIONS, WEAPONS, combat } = await import('../stores/combatStore');
    const { normalizeSlot } = await import('../stores/saveStore');
    resetRelics();
    const before = { ...combat.pots };
    expect(RELIC_ORDER.length).toBeGreaterThan(8);
    for (const id of RELIC_ORDER) {
      const item = RELICS[id];
      expect(item.name).toBeTruthy();
      expect(`${item.hint}${item.desc}`).not.toMatch(/第[一二三四五六七八九十\d]+[程章]/);
      if (item.plate) expect(item.plate).toMatch(/^\/props\/ui\/prop-[\w-]+\.png$/);
      expect(item.icon.startsWith('M')).toBe(true);
      expect(item.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(POTIONS[id]).toBeUndefined();
      expect(WEAPONS[id]).toBeUndefined();
    }
    expect(giveRelic('rice')).toBe(true);
    expect(giveRelic('rice')).toBe(false);
    expect(hasRelic('rice')).toBe(true);
    expect(giveRelic('nope')).toBe(false);
    expect(combat.pots).toEqual(before);
    expect(normalizeSlot({ relics: { letter: 1, rice: 0, nope: 1 } }).relics).toEqual({ letter: 1 });
    expect(normalizeSlot({ level: 1 }).relics).toEqual({});
    resetRelics();
    expect(hasRelic('rice')).toBe(false);
  });

  it('车前草和雨蘑菇能合成驱雾散，湿苔和清水能煮清苔水', async () => {
    const { giveMat, giveRelic, hasRelic, matCount, readyRecipesFor, relicCount, resetRelics, tryCraft } = await import('../story/relics');
    resetRelics();
    giveRelic('plantain');
    giveRelic('mushroom');
    expect(readyRecipesFor('plantain').map((recipe) => recipe.id)).toEqual(['mist-herb']);
    expect(readyRecipesFor('cloth')).toEqual([]);
    giveMat('wetMoss');
    expect(readyRecipesFor('wetMoss')).toEqual([]);
    expect(tryCraft('mist-herb')?.relic).toBe('mistPack');
    expect(hasRelic('plantain')).toBe(false);
    expect(hasRelic('mushroom')).toBe(false);
    expect(relicCount('mistPack')).toBe(1);
    giveRelic('mushroom');
    giveMat('miteSac');
    expect(tryCraft('mist-mite')?.relic).toBe('mistPack');
    expect(relicCount('mistPack')).toBe(2);
    giveMat('wetMoss');
    giveMat('water');
    expect(tryCraft('moss-water')?.out).toBe('mossWater');
    expect(matCount('mossWater')).toBe(1);
    expect(tryCraft('moss-water')).toBe(false);
    // 松针 + 清水 -> 清心露（产出蓝药，由使用方放进背包）
    giveMat('pineNeedle');
    giveMat('water');
    giveMat('cloth');
    giveMat('halfRation');
    expect(tryCraft('ration')?.out).toBe('packedRation');
    expect(matCount('packedRation')).toBe(1);
    expect(matCount('cloth')).toBe(0);
    expect(tryCraft('mp-dew')?.potion).toBe('mp');
    expect(tryCraft('mp-dew')).toBe(false);
    resetRelics();
  });
});

describe('松间石阶宝箱', () => {
  it('开一次得到药品，再开没有，读档后仍是开过的', async () => {
    const { resetStory } = await import('../story/storyStore');
    const { chapter, interact, spots, snapshotChapter, applyChapter, resetChapterForTests } = await import('../story/chapter1');
    const { resetRelics } = await import('../story/relics');
    const { combat, resetCombat } = await import('../stores/combatStore');
    resetStory();
    resetChapterForTests();
    resetRelics();
    resetCombat();
    chapter.where = 'songjie';
    chapter.beat = 'song';
    const hp0 = combat.pots.hp;
    expect(spots().some((s) => s.id === 'songChest')).toBe(true);
    interact('songChest');
    expect(chapter.picked.songChest).toBe(true);
    expect(combat.pots.hp).toBe(hp0 + 1);
    expect(spots().some((s) => s.id === 'songChest')).toBe(false);
    interact('songChest');
    expect(combat.pots.hp).toBe(hp0 + 1);
    const snap = snapshotChapter();
    resetChapterForTests();
    resetRelics();
    applyChapter(snap, 'songjie');
    expect(chapter.picked.songChest).toBe(true);
    expect(spots().some((s) => s.id === 'songChest')).toBe(false);
    resetStory();
    resetChapterForTests();
    resetRelics();
  });
});
