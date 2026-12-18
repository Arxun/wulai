import { describe, expect, it } from 'vitest';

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
    expect(currentLine().text).toContain('不是特意为你烹制');
    while (story.talkId) advanceTalk();
    expect(chapter.beat).toBe('look');
    interact('earring');
    expect(chapter.earring).toBe(true);
    const { hasRelic } = await import('../story/relics');
    expect(hasRelic('earring')).toBe(false);
    while (story.talkId) advanceTalk();
    interact('soup');
    expect(chapter.soup).toBe(true);
    while (story.talkId && !currentLine().text.includes('晚姝')) advanceTalk();
    expect(currentLine().text).toContain('晚姝');
    while (story.talkId && !currentLine().choices) advanceTalk();
    choose('together');
    while (story.talkId) advanceTalk();
    expect(chapter.beat).toBe('pack');
    expect(chapter.fork).toBe('together');
    interact('letter');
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
    for (const beat of ['pine', 'clear', 'song', 'village', 'hearth', 'envoy']) {
      chapter.beat = beat;
      expect(canLeaveInn(), beat).toBe(true);
    }
    chapter.beat = 'pack';
    expect(canLeaveInn()).toBe(false);
    resetStory();
  });

  it('试招页不播开场对白，人可以直接动', async () => {
    const { prepareDrill, chapter } = await import('../story/chapter1');
    const { story, resetStory } = await import('../story/storyStore');
    resetStory();
    prepareDrill();
    expect(chapter.started).toBe(true);
    expect(chapter.beat).toBe('road');
    expect(story.talkId).toBe('');
    resetStory();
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
    resetStory();
    chapter.where = 'yudao';
    await leaveToEast();
    expect(getMapId()).toBe('yudao-east');
    expect(chapter.where).toBe('yudao-east');
    interact('plantain');
    expect(hasRelic('plantain')).toBe(true);
    expect(story.talkId).toBeTruthy();
    while (story.talkId) advanceTalk();
    await returnFromEast();
    expect(getMapId()).toBe('yudao');
    await leaveToWest();
    expect(getMapId()).toBe('yudao-west');
    interact('mushroom');
    expect(hasRelic('mushroom')).toBe(true);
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
    const { hasRelic } = await import('../story/relics');
    expect(hasRelic('needle')).toBe(false);
    expect(hasRelic('jade')).toBe(true);
    resetStory();
    await loadMap('banshan');
  });

  it('仙使说过之后，村北接上黄山步道', async () => {
    const { resetStory, advanceTalk, currentLine, story } = await import('../story/storyStore');
    const { chapter, leaveVillage, returnVillage } = await import('../story/chapter1');
    const { getMapId, loadMap } = await import('../maps/registry');
    const { LINKS } = await import('../maps/links');
    resetStory();
    chapter.where = 'bujian';
    chapter.beat = 'hearth';
    await loadMap('bujian');
    expect(leaveVillage()).toBeUndefined();
    expect(getMapId()).toBe('bujian');
    chapter.beat = 'envoy';
    await leaveVillage();
    expect(getMapId()).toBe('huangshan');
    expect(LINKS.huangshan.land.south.z).toBeGreaterThan(80);
    expect(currentLine().text).toContain('步道');
    while (story.talkId) advanceTalk();
    await returnVillage();
    expect(getMapId()).toBe('bujian');
    expect(LINKS.bujian.land.north.z).toBeLessThan(0);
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
    const { loadMap } = await import('../maps/registry');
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
    const { chapter, interact } = await import('../story/chapter1');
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
    resetStory();
  });

  it('松间石阶：老秦支线、旧客唤醒、谢孤鸿传武来', async () => {
    const { resetStory, advanceTalk, choose, currentLine, story } = await import('../story/storyStore');
    const { chapter, interact } = await import('../story/chapter1');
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

    interact('xie');
    while (story.talkId && !currentLine().choices) advanceTalk();
    expect(currentLine().choices.map((c) => c.id)).toContain('start');
    choose('start');
    while (story.talkId && !currentLine().choices) advanceTalk();
    choose('r1a');
    while (story.talkId && !currentLine().choices) advanceTalk();
    choose('r3a');
    while (story.talkId) advanceTalk();
    expect(hasRelic('creed')).toBe(true);
    expect(hasRelic('hunger')).toBe(true);

    interact('xie');
    expect(currentLine().choices.map((c) => c.id)).toEqual(['ask_wulai', 'ask_leave', 'ask_creed', 'back']);
    choose('ask_creed');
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
