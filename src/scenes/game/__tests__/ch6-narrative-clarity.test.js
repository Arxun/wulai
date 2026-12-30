import { afterEach, describe, expect, it } from 'vitest';
import { checkScript } from '../story/script';

const A1_FORBIDDEN = ['方向感', '失向', '风是从哪边', '风不说了'];

function runAllTalk(storyStore) {
  const texts = [];
  let guard = 0;
  while (storyStore.story.talkId && guard < 500) {
    guard += 1;
    texts.push(storyStore.story.text || '');
    storyStore.advanceTalk();
  }
  expect(guard).toBeLessThan(500);
  return texts.join('\n');
}

afterEach(async () => {
  const ss = await import('../story/storyStore');
  const ch1 = await import('../story/chapter1');
  ss.closeTalkForce();
  ss.resetStory();
  ch1.resetChapterForTests();
});

describe('第六章主线叙事连贯：不点可选角落看板也能顺着主线看懂「为什么上山、名册写谁、为何下井、井下来城」', () => {
  it('剧本自检零错误、无 A1 禁词，新句 id 唯一', () => {
    expect(checkScript()).toEqual([]);
  });

  it('主线纯顺走：山门三问先听懂名册封关 → 只听陆沉就知道原本写晚宁与井下是来城 → 漏听井也会自动补听姐姐歌声再开门 → 下井落地点名来城', async () => {
    const ss = await import('../story/storyStore');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const { storyFade } = await import('../story/storyFade');
    const { loadMap } = reg;

    ss.resetStory();
    ss.closeTalkForce();
    ch1.resetChapterForTests();

    // 1. 山门三问：选项弹出前先把「名册 / 灯帖 / 封关仙印」讲清楚
    await loadMap('ch6-cloudroad');
    ch1.chapter.where = 'ch6-cloudroad';
    ch1.interact('ch6GateSpirit');
    const beforeChoice = [];
    let g = 0;
    while (ss.story.talkId && !ss.story.choices && g++ < 100) {
      beforeChoice.push(ss.story.text || '');
      ss.advanceTalk();
    }
    expect(ss.story.choices.map((c) => c.id)).toEqual(['still', 'see', 'refuse']);
    const preAll = beforeChoice.join('\n');
    expect(preAll).toContain('名册');
    expect(preAll).toContain('灯帖');
    expect(preAll).toContain('仙印');
    expect(preAll).toContain('原本写的是谁');
    for (const w of A1_FORBIDDEN) expect(preAll).not.toContain(w);
    ss.choose('see');
    const afterChoice = runAllTalk(ss);
    expect(ch1.chapter.ch6PassedGate).toBe(true);
    for (const w of A1_FORBIDDEN) expect(afterChoice).not.toContain(w);

    // 2. 内院完全不点纸槽暗格，只找陆沉：必须听到原本写的就是晚宁、姐姐覆名以及井下去的是来城
    await loadMap('ch6-inner');
    ch1.chapter.where = 'ch6-inner';
    expect(ch1.chapter.ch6FoundRegisterPage).toBe(false);
    ch1.interact('ch6Luchen');
    const luchenAll = runAllTalk(ss);
    expect(ch1.chapter.ch6MetLuchen).toBe(true);
    expect(luchenAll).toContain('写的就是你，晚宁');
    expect(luchenAll).toContain('来城');
    expect(luchenAll).toContain('门隙');
    expect(luchenAll).toContain('你们下井，去的也是那座来城');
    expect(luchenAll).toContain('旧纸槽');

    // 3. 古井玩家完全没点过「俯身听井」（ch6SongHeard=false）就直接开井：自动补听姐姐歌声再开井
    await loadMap('ch6-well');
    ch1.chapter.where = 'ch6-well';
    expect(ch1.chapter.ch6SongHeard).toBe(false);
    const { giveRelic } = await import('../story/relics');
    giveRelic('jade'); // 开井需山纹玉片（已按实装加入玉片门控）
    ch1.interact('ch6WellStairGate');
    const openAll = runAllTalk(ss);
    expect(ch1.chapter.ch6SongHeard).toBe(true);
    expect(ch1.chapter.ch6WellOpened).toBe(true);
    expect(openAll).toContain('我姐姐'); // 井底歌声里认出姐姐
    expect(openAll).toContain('井壁没有炸开');
    expect(ss.story.talkId).toBeFalsy();

    // 4. 点下井：同行后插入来城地理桥接与陆沉警告，黑场进第七章石阶
    ch1.interact('ch6WellStairGo');
    const descendAll = runAllTalk(ss);
    expect(ch1.chapter.ch6QingwuGoesDown).toBe(true);
    expect(ch1.chapter.ch6BlackfogFollowed).toBe(true);
    expect(descendAll).toContain('来城');
    expect(descendAll).toContain('门隙');
    expect(descendAll).toContain('下面不是洞，是城');
    expect(storyFade.kind).toBe('night');

    await ch1.finishWellDescent();
    expect(reg.getMapId()).toBe('ch7-stair');
    const arriveAll = runAllTalk(ss); // 跑完自动落地的 ch7-stair-arrive + 来城石匾点名链
    expect(arriveAll).toContain('来城');
    expect(arriveAll).toContain('石匾');
  }, 30000);

  it('热点标签把主线动作与支线/环境分开，玩家一眼看出下一步去哪，同时锁定 label 与热点 id 不变', async () => {
    const ch1 = await import('../story/chapter1');
    ch1.resetChapterForTests();
    ch1.chapter.where = 'ch6-inner';
    ch1.chapter.ch6MetLuchen = false;
    ch1.chapter.ch6FoundRegisterPage = false;
    const inner = ch1.spots();
    const find = (id) => inner.find((s) => s.id === id);
    expect(find('ch6PaperSlot').label).toContain('名册副稿');
    expect(find('ch6Luchen').label).toContain('名册真相');
    expect(find('ch6RegistryDeacon').label).toContain('仙印');
    expect(find('ch6OilRack').label).toContain('清和支线');

    ch1.chapter.where = 'ch6-well';
    ch1.chapter.ch6WellOpened = false;
    const well = ch1.spots();
    expect(well.find((s) => s.id === 'ch6WellStairGate').label).toContain('来城');
    expect(well.find((s) => s.id === 'ch6WellListen').label).toContain('井底');
    ch1.chapter.ch6WellOpened = true;
    expect(ch1.spots().find((s) => s.id === 'ch6WellStairGo').label).toContain('去来城');

    // 测试锁定的 label 原值不动
    ch1.chapter.where = 'ch6-cloudroad';
    expect(ch1.spots().find((s) => s.id === 'ch6RoadFork').label).toBe('云雾山路岔口');
    ch1.resetChapterForTests();
  });
});
