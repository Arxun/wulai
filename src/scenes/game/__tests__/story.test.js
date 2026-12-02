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
    const { hasRelic } = await import('../story/relics');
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

  it('不见村先见青芜和门槛，仙使才来接人', async () => {
    const { resetStory, advanceTalk, currentLine, story } = await import('../story/storyStore');
    const { interact, chapter, leaveSong } = await import('../story/chapter1');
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
    interact('envoy');
    while (story.talkId && currentLine()?.name !== '仙使') advanceTalk();
    expect(currentLine().text).toContain('山妃');
    while (story.talkId) advanceTalk();
    expect(chapter.beat).toBe('envoy');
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
});
