import { afterEach, describe, expect, it } from 'vitest';
import ch7 from '../story/lines/ch7.json';

const byId = Object.fromEntries(ch7.lines.map((l) => [l.id, l]));
const FORBIDDEN = ['方向感', '失向', '风是从哪边', '风不说了'];

async function clean() {
  const ss = await import('../story/storyStore');
  const ch1 = await import('../story/chapter1');
  const { resetRelics } = await import('../story/relics');
  ss.closeTalkForce();
  ss.resetStory();
  resetRelics();
  ch1.resetChapterForTests();
}

afterEach(clean);

async function drain() {
  const ss = await import('../story/storyStore');
  const out = [];
  let guard = 0;
  while (ss.story.talkId && guard++ < 300) {
    out.push({
      scriptId: ss.story.scriptId,
      name: ss.story.speaker,
      text: ss.story.text || '',
      choices: ss.story.choices,
    });
    ss.advanceTalk();
  }
  expect(guard).toBeLessThan(300);
  expect(ss.story.talkId).toBeFalsy();
  for (const l of out) expect(l.choices).toBeFalsy();
  return out;
}

function walkChain(startId) {
  const out = [];
  let id = startId;
  const seen = new Set();
  while (id) {
    expect(seen.has(id)).toBe(false);
    seen.add(id);
    const node = byId[id];
    expect(node).toBeTruthy();
    out.push(node);
    id = node.next;
  }
  return out;
}

describe('ch7.json 剧本精修与跨组接口自检', () => {
  it('checkScript 零错误、ch7 无超 3 选项菜单、名册链无 letter 条件、无禁词与元词', async () => {
    const { checkScript, FLAG_KEYS } = await import('../story/script');
    expect(checkScript()).toEqual([]);

    for (const l of ch7.lines) {
      expect((l.choices || []).length).toBeLessThanOrEqual(3);
      for (const w of FORBIDDEN) expect(l.text).not.toContain(w);
      expect(l.text).not.toMatch(/第[一二三四五六七八九十百0-9]+[章程]/);
      for (const k of [l.when?.flag, l.when?.flagNot, ...Object.keys(l.when?.flagEq || {}), ...Object.keys(l.when?.flagNe || {}), ...Object.keys(l.set || {})]) {
        if (k) expect(FLAG_KEYS).toContain(k);
      }
      for (const m of l.marks || []) expect(l.text).toContain(m.text);
    }

    const rosterIds = [
      'ch7-roster-b-letter', 'ch7-roster-b-letter-2', 'ch7-roster-b-took', 'ch7-roster-b-took-2', 'fix3-roster-a-reason',
      'ch7-roster-b-keep', 'ch7-roster-b-keep-2', 'ch7-roster-b-keep-3', 'ch7-roster-b-keep-4',
    ];
    for (const id of rosterIds) {
      const w = byId[id].when || {};
      expect(w.relic).toBeUndefined();
      expect(w.relicNot).toBeUndefined();
    }
    expect(byId['ch7-reunite-keep'].give).toEqual(['roster']);
  });

  it('姐妹对质严格按 ch6FoundRegisterPage 二分：真/假/旧密信 letter 均先拿纸对质再拿 roster 一次，链尾先坐下说吧', async () => {
    const { playScript } = await import('../story/script');
    const ss = await import('../story/storyStore');
    const { chapter } = await import('../story/chapter1');
    const { giveRelic, hasRelic, relicCount } = await import('../story/relics');

    const aIds = ['ch7-roster-b-letter', 'ch7-roster-b-letter-2', 'ch7-roster-b-took', 'ch7-roster-b-took-2', 'fix3-roster-a-reason'];
    const bIds = ['ch7-roster-b-keep', 'ch7-roster-b-keep-2', 'ch7-roster-b-keep-3', 'ch7-roster-b-keep-4'];

    for (const [hasPage, hasLetter] of [[true, false], [true, true], [false, false], [false, true]]) {
      for (const startId of ['ch7-wanshu-meet', 'ch7-arg-13']) {
        await clean();
        chapter.where = 'ch7-gate';
        chapter.ch6FoundRegisterPage = hasPage;
        if (hasLetter) giveRelic('letter');
        playScript(startId);
        const played = await drain();
        const ids = played.map((l) => l.scriptId);
        const texts = played.map((l) => l.text);
        const joined = texts.join('\n');

        expect(chapter.ch7SistersTalked).toBe(true);
        expect(hasRelic('roster')).toBe(true);
        expect(relicCount('roster')).toBe(1);
        expect(ids.filter((id) => id === 'ch7-reunite-keep')).toHaveLength(1);
        expect(texts[texts.length - 1]).toContain('先坐下说吧');
        expect(joined).not.toContain('名册残页');
        expect(joined).not.toContain('那一页祭名单子');
        expect(joined).not.toContain('盖着你的名字和你的印');
        expect(joined).not.toContain('没有交给任何人');

        const iArg = joined.indexOf('我宁愿和你一起想办法');
        const iGivePaper = joined.indexOf('交到小武手里让他收作凭据');
        expect(iGivePaper).toBeGreaterThan(0);
        if (startId === 'ch7-wanshu-meet') {
          expect(chapter.ch7MetWanshu).toBe(true);
          expect(iArg).toBeGreaterThan(0);
          expect(iGivePaper).toBeGreaterThan(iArg);
        }

        if (hasPage) {
          for (const id of aIds) expect(ids).toContain(id);
          for (const id of bIds) expect(ids).not.toContain(id);
          expect(joined).toContain('名册副页');
          expect(joined).toContain('她在观里旧纸槽暗格亲手拈出来');
          expect(joined).toContain('旁边压着你的手书新墨和一枚私印');
          expect(joined).not.toContain('你改的？');
          const iTakeA = texts.findIndex((t) => t.includes('小武在观里旧纸槽暗格里抽出来'));
          expect(iTakeA).toBeLessThan(texts.findIndex((t) => t.includes('交到小武手里让他收作凭据')));
        } else {
          for (const id of bIds) expect(ids).toContain(id);
          for (const id of aIds) expect(ids).not.toContain(id);
          expect(joined).toContain('名册副页');
          expect(joined).toContain('你改的？');
          expect(joined).not.toContain('小武在观里旧纸槽暗格里抽出来');
          expect(joined).not.toContain('旁边压着你的手书新墨和一枚私印');
          const iTakeB = texts.findIndex((t) => t.includes('晚姝从贴身衣襟里取出那一角名册副页'));
          expect(iTakeB).toBeGreaterThanOrEqual(0);
          expect(iTakeB).toBeLessThan(texts.findIndex((t) => t.includes('交到小武手里让他收作凭据')));
          expect(texts.findIndex((t) => t.includes('你改的？'))).toBeGreaterThan(iTakeB);
        }
      }
    }
  });

  it('接口链 ch7-watchbook-after-shiliu：全 narr、无石六开口、末尾 next null、讲更簿批注', async () => {
    const { playScript } = await import('../story/script');
    const chain = walkChain('ch7-watchbook-after-shiliu');
    expect(chain.length).toBe(3);
    expect(byId['ch7-watchbook-after-shiliu'].scene).toBe(byId['ch7-watchbook-wanshu-page'].scene);
    for (const l of chain) {
      expect(l.speaker).toBe('narr');
      expect(l.kind).toBe('narr');
      expect(l.choices).toBeUndefined();
      expect(l.when).toBeUndefined();
    }
    expect(chain[chain.length - 1].next).toBeNull();

    await clean();
    playScript('ch7-watchbook-after-shiliu');
    const played = await drain();
    expect(played).toHaveLength(3);
    expect(played.every((l) => l.scriptId === chain.find((c) => c.id === l.scriptId)?.id)).toBe(true);
    expect(played.some((l) => l.name === '石六')).toBe(false);
    const joined = played.map((l) => l.text).join('\n');
    expect(joined).toContain('更簿');
    expect(joined).toContain('更簿批注');
    expect(joined).toContain('批注');
    expect(joined).toContain('添灯油');
  });

  it('接口链 ch7-wanshu-notes-after：4~5 句指定 speaker、末尾 next null、接住留灯金句与灯意象', async () => {
    const { playScript } = await import('../story/script');
    const chain = walkChain('ch7-wanshu-notes-after');
    expect(chain.length).toBeGreaterThanOrEqual(4);
    expect(chain.length).toBeLessThanOrEqual(5);
    expect(byId['ch7-wanshu-notes-after'].scene).toBe(byId['ch7-wanshu-meet'].scene);
    for (const l of chain) {
      expect(['wanning', 'xiaowu', 'narr']).toContain(l.speaker);
      expect(['say', 'narr', 'aside']).toContain(l.kind);
      expect(l.choices).toBeUndefined();
      expect(l.when).toBeUndefined();
    }
    expect(chain[chain.length - 1].next).toBeNull();

    await clean();
    playScript('ch7-wanshu-notes-after');
    const played = await drain();
    expect(played).toHaveLength(chain.length);
    const joined = played.map((l) => l.text).join('\n');
    expect(joined).toContain('灯');
    expect(joined).toContain('若有一日我也名淡，不必寻我，留灯即可');
    expect(joined).toContain('可灯不就是给记挂的人留的吗');
    expect(joined).toContain('比什么名字都稳当');
  });

  it('两道门问答正面回应、韩戍身份战前交代且晚姝先报名字、时间尺度与串词热饭修复到位', async () => {
    const { playScript } = await import('../story/script');
    const { chapter, interact, spots } = await import('../story/chapter1');

    await clean();
    chapter.where = 'ch7-gate';
    chapter.ch7MetWanshu = true;
    chapter.ch7SistersTalked = true;
    playScript('ch7-wanshu-watch-years');
    const wy = await drain();
    expect(wy).toHaveLength(10);
    const wyText = wy.map((l) => l.text).join('\n');
    expect(wyText).toContain('不是同一扇');
    expect(wyText).toContain('拦的是还想活着走出去的阳间人');
    expect(wyText).toContain('挡从地府往上冒的阴潮');
    expect(wyText).toContain('一个朝外看，一个朝下看');
    expect(wyText).toContain('潮声是从门底下往上冒的');
    expect(wyText).toContain('一灯油熬到头算一宵');
    expect(wyText).toContain('漂到门外的雾滩上');
    expect(wyText).toContain('哄你睡的那支调子');
    expect(wyText).toContain('镇门校尉韩戍');
    expect(wyText).toContain('擅开城门者死');
    expect(wyText).toContain('五十年');
    const firstHanIdx = wy.findIndex((l) => l.text.includes('韩戍'));
    expect(byId[wy[firstHanIdx].scriptId].speaker).toBe('wanshu');
    expect(firstHanIdx).toBeLessThan(wy.findIndex((l) => l.scriptId === 'ch7-wanshu-watch-years-3'));

    await clean();
    const { isCh7HanshuFightActiveFlag } = await import('../story/ch7BossRuntime');
    chapter.where = 'ch7-gate';
    expect(spots().some((s) => s.id === 'ch7OldGate')).toBe(true);

    // 未相认时点旧城门只播环境查看短剧：晚姝不提前开口亲近、不消耗 ch7GateWarned、不触发 Boss
    interact('ch7OldGate');
    const beforeMeet = await drain();
    const beforeText = beforeMeet.map((l) => l.text).join('\n');
    expect(chapter.ch7GateWarned).toBe(false);
    expect(chapter.ch7MetWanshu).toBe(false);
    expect(beforeText).toContain('石灯那边');
    expect(beforeText).not.toContain('宁宁');
    expect(beforeText).not.toContain('阴祟');
    expect(isCh7HanshuFightActiveFlag()).toBe(false);

    // 相认后点旧城门查看门隙：播晚姝完整警告（阴祟/韩戍军令背景全部在此到达），且不直接强拉进 Boss 战
    chapter.ch7MetWanshu = true;
    chapter.ch7SistersTalked = true;
    interact('ch7OldGate');
    const gw = await drain();
    expect(chapter.ch7GateWarned).toBe(true);
    const gwText = gw.map((l) => l.text).join('\n');
    expect(gwText).toContain('阴祟');
    expect(gwText).toContain('镇门校尉');
    expect(gwText).toContain('擅开城门者死');
    expect(gwText).toContain('五十年');
    expect(gwText).toContain('认军令不认人');
    expect(isCh7HanshuFightActiveFlag()).toBe(false);

    // 相认后再次查看只给主线热点指引，不重复播长链也不强拉开打
    interact('ch7OldGate');
    expect(isCh7HanshuFightActiveFlag()).toBe(false);
    expect(byId['ch7-gate-warning-9'].text).not.toBe(byId['ch7-gate-warning'].text);
    expect(byId['ch7-gate-warning-9'].text).not.toContain('别靠近那扇门。它不是给人开的。');

    expect(byId['ch7-watchbook-wanshu-page-2'].text).not.toContain('刚守门那几年');
    expect(byId['ch7-watchbook-wanshu-page-2'].text).toContain('前些日子');
    expect(byId['ch7-laozao-wanshu-bowl-2'].text).not.toContain('早些年常来');
    expect(byId['ch7-laozao-wanshu-bowl-2'].text).toContain('前些日子常来');
    expect(byId['ch7-laozao-wanshu-bowl-3'].text).not.toContain('有年潮大');
    expect(byId['ch7-laozao-wanshu-bowl-3'].text).toContain('今年入秋');
    expect(byId['ch7-wanshu-meet-5'].text).not.toBe('你们认识？');
    expect(byId['ch7-rice-send-3'].text).toContain('在松间石阶碰见时没拦他');
    expect(byId['ch7-rice-send-3'].text).not.toContain('在山坳里没叫住他');
  });
});
