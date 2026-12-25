import { describe, expect, it } from 'vitest';

describe('剧情特效', () => {
  it('特效表里的每个 id 都有画法，时长也写得对', async () => {
    const { STORY_FX } = await import('../fx/storyFxCatalog');
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../fx/StoryFx.jsx', import.meta.url), 'utf8');
    expect(Object.keys(STORY_FX).length).toBeGreaterThan(0);
    for (const [id, spec] of Object.entries(STORY_FX)) {
      expect(spec.duration, id).toBeGreaterThan(0);
      expect(src, `${id} 没有画法`).toContain(`'${id}'`);
    }
  });

  it('落点按图分，认不出来就没有', async () => {
    const { storyAnchor, STORY_ANCHOR_NAMES } = await import('../maps/anchors');
    expect(STORY_ANCHOR_NAMES).toContain('envoy');
    expect(storyAnchor('bujian', 'envoy')).toBeTruthy();
    expect(storyAnchor('bujian', 'nope')).toBeNull();
    expect(storyAnchor('yudao', 'envoy')).toBeNull();
  });

  it('排上了就有一个实例，演完自己销号，换图全清', async () => {
    const { playStoryFx, storyFxList, endStoryFx, clearStoryFx } = await import('../fx/storyFxStore');
    clearStoryFx();
    expect(storyFxList()).toEqual([]);
    const inst = playStoryFx('envoy-arrival', { x: 3, z: 13 });
    expect(inst).toBeTruthy();
    expect(storyFxList()).toHaveLength(1);
    expect(playStoryFx('没这个')).toBeNull();
    endStoryFx(inst.key);
    expect(storyFxList()).toEqual([]);
    playStoryFx('envoy-arrival', { x: 1, z: 2 });
    clearStoryFx();
    expect(storyFxList()).toEqual([]);
  });

  it('台词上挂了 fx，就按落点把特效排上', async () => {
    const { resetStory, advanceTalk, story } = await import('../story/storyStore');
    const { interact, chapter } = await import('../story/chapter1');
    const { loadMap } = await import('../maps/registry');
    const { storyFxList, clearStoryFx } = await import('../fx/storyFxStore');
    const { VILLAGE } = await import('../maps/bujian/layout');
    resetStory();
    clearStoryFx();
    await loadMap('bujian');
    chapter.where = 'bujian';
    chapter.beat = 'hearth';
    chapter.metQing = true;
    chapter.metDoor = true;
    interact('envoy');
    const list = storyFxList();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('envoy-arrival');
    expect(list[0].x).toBeCloseTo(VILLAGE.envoy.x);
    expect(list[0].z).toBeCloseTo(VILLAGE.envoy.z);
    let guard = 0;
    while (story.talkId && guard++ < 200) advanceTalk();
    expect(chapter.beat).toBe('rite');
    const { breakSeal, enterEdge } = await import('../story/chapter1');
    await enterEdge();
    breakSeal('seal-gate');
    while (story.talkId) advanceTalk();
    breakSeal('seal-road');
    while (story.talkId) advanceTalk();
    const afterSeals = breakSeal('seal-slope');
    while (story.talkId) advanceTalk();
    await afterSeals;
    const { returnFromEdge, noteEnvoyReturnWatch } = await import('../story/chapter1');
    await returnFromEdge();
    expect(noteEnvoyReturnWatch(0, 2.5)).toBe(true);
    const reach = storyFxList().find((item) => item.id === 'envoy-reach');
    expect(reach, '金光探喉').toBeTruthy();
    expect(reach.x).toBeCloseTo(VILLAGE.qing.x);
    expect(reach.fromX).toBeCloseTo(VILLAGE.envoy.x);
    expect(reach.fromZ).toBeCloseTo(VILLAGE.envoy.z);
    while (story.scriptId !== 'envoy-9' && story.talkId && guard++ < 280) advanceTalk();
    const seal = storyFxList().find((item) => item.id === 'envoy-seal');
    expect(seal, '法印撞胸').toBeTruthy();
    expect(seal.x).toBeCloseTo(VILLAGE.xie.x);
    expect(seal.z).toBeCloseTo(VILLAGE.xie.z);
    while (story.talkId) advanceTalk();
    resetStory();
    await loadMap('banshan');
  });

  it('台词校验认得 fx 字段', async () => {
    const { checkScript } = await import('../story/script');
    expect(checkScript()).toEqual([]);
  });
});
