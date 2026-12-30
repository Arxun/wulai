import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import ch1 from '../story/lines/ch1.json';
import ch2 from '../story/lines/ch2.json';
import ch3 from '../story/lines/ch3.json';

const CH123 = [
  ...ch1.lines.map((l) => ({ ...l, _file: 'ch1' })),
  ...ch2.lines.map((l) => ({ ...l, _file: 'ch2' })),
  ...ch3.lines.map((l) => ({ ...l, _file: 'ch3' })),
];
const BY_ID = Object.fromEntries(CH123.map((l) => [l.id, l]));

// 施工前实测 ch1=3、ch2=6、ch3=0，合计 9；全剧本 ch1~ch7 合计 20（menuChoiceCap 的 staticBigMenus 锁）。
const BASE_BIG_IDS_CH123 = [
  'inn-wan-look', 'inn-wan-look-again', 'inn-sister-hub',
  'qin-hub', 'song-xie-chat', 'song-xie-after-hub', 'song-wan-hub', 'song-wan-hub-alone', 'song-wan-more',
];
const BANNED = ['方向感', '失向', '风是从哪边', '风不说了', '手抖'];

async function clean() {
  const ss = await import('../story/storyStore');
  const ch = await import('../story/chapter1');
  const { resetRelics } = await import('../story/relics');
  ss.closeTalkForce();
  ss.resetStory();
  resetRelics();
  ch.resetChapterForTests();
}

afterEach(clean);

async function playLinearAndDrain(startId, maxSteps = 200) {
  const ss = await import('../story/storyStore');
  const { playScript } = await import('../story/script');
  playScript(startId);
  const out = [];
  let guard = 0;
  while (ss.story.talkId && guard++ < maxSteps) {
    out.push({
      scriptId: ss.story.scriptId,
      text: ss.story.text || '',
      choices: ss.story.choices,
    });
    ss.advanceTalk();
  }
  expect(guard, `${startId} 不应卡菜单或死循环`).toBeLessThan(maxSteps);
  expect(ss.story.talkId).toBeFalsy();
  for (const l of out) expect(l.choices, `${l.scriptId} 中途不应弹新菜单`).toBeFalsy();
  return out;
}

describe('ch1/ch2/ch3 JSON 精修自检与跨组口径回归', () => {
  it('checkScript 零错误、静态 >3 菜单原样保留（ch1~3 基准 9、全剧本 20）、marks/禁词/旗标合规', async () => {
    const { checkScript, FLAG_KEYS, SPEAKERS } = await import('../story/script');
    expect(checkScript()).toEqual([]);

    const all7 = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7']
      .flatMap((n) => JSON.parse(fs.readFileSync(`src/scenes/game/story/lines/${n}.json`, 'utf8')).lines);
    expect(all7.filter((l) => (l.choices || []).length > 3)).toHaveLength(20);
    const big123 = CH123.filter((l) => (l.choices || []).length > 3);
    expect(big123.map((l) => l.id)).toEqual(BASE_BIG_IDS_CH123);
    expect(big123).toHaveLength(9);

    const worldIds = new Set(all7.map((l) => l.id));
    for (const l of CH123) {
      expect(worldIds.has(l.id)).toBe(true);
      expect(l.scene).toBeTruthy();
      expect(['say', 'narr', 'aside']).toContain(l.kind);
      expect(SPEAKERS[l.speaker], `${l.id} speaker`).toBeTruthy();
      for (const b of BANNED) expect(l.text, `${l.id} 禁词 ${b}`).not.toContain(b);
      expect(l.text, `${l.id} 元词`).not.toMatch(/第[一二三四五六七八九十百0-9]+[章程]/);
      for (const m of l.marks || []) expect(l.text, `${l.id} mark ${m.text}`).toContain(m.text);
      if (l.id.startsWith('fix1-')) expect(l.choices, `${l.id} 新增行不带菜单`).toBeUndefined();
      const w = l.when || {};
      for (const k of [w.flag, w.flagNot, ...Object.keys(w.flagEq || {}), ...Object.keys(w.flagNe || {}), ...Object.keys(l.set || {})]) {
        if (k) expect(FLAG_KEYS, `${l.id} 旗标 ${k}`).toContain(k);
      }
    }

    // envoy-9 原句与三处 marks 原样保留
    expect(BY_ID['envoy-9'].text).toContain('旧银针落在界碑内侧的尘土里，一点神光也没有。');
    expect((BY_ID['envoy-9'].marks || []).map((m) => m.text)).toEqual(expect.arrayContaining(['旧银针', '山纹玉片', '请山台']));
    // 第二章不提前点出「武来」；孤儿 envoy-7b~7k 的 id 仍保留不删
    for (const l of ch2.lines) expect(l.text).not.toContain('武来');
    for (let i = 2; i <= 11; i += 1) {
      const c = String.fromCharCode(96 + i); // b..k
      expect(BY_ID[`envoy-7${c}`]).toBeTruthy();
    }
  });

  it('秦阿婆（周秦氏）与青芜身世、山妃/补山本源、名册释义可从 threshold 首见链 playScript 直达', async () => {
    await clean();
    const { chapter } = await import('../story/chapter1');
    const out = await playLinearAndDrain('door-1');
    const ids = out.map((l) => l.scriptId);
    const joined = out.map((l) => l.text).join('\n');

    expect(ids[0]).toBe('door-1');
    expect(ids.indexOf('fix1-ch3-qinapo-1')).toBeGreaterThan(ids.indexOf('door-5b'));
    expect(ids.indexOf('fix1-ch3-qinapo-8')).toBeLessThan(ids.indexOf('door-6'));
    for (const kw of ['秦阿婆', '周秦氏', '补山石', '山妃', '补山本源', '守灯户', '个子照长', '灯油耗尽']) {
      expect(joined, `缺少 ${kw}`).toContain(kw);
    }
    // 原门槛/门牌支线 set 与链尾均未破坏
    expect(chapter.metDoor).toBe(true);
    expect(chapter.sideDoors).toBe('open');
    expect(ids[ids.length - 1]).toBe('door-7');

    // 门牌点位与真实奖励一致，不再许诺不存在「后山雷裂青石」
    expect(BY_ID['door-6'].text).toContain('村西篱笆院');
    expect(BY_ID['door-6'].text).not.toContain('沟渠');
    expect(BY_ID['door-plates-wait'].text).toContain('村西篱笆院');
    expect(BY_ID['quest-plate-man'].text).toContain('村西篱笆院');
    expect(BY_ID['door-plates-done-2'].text).toContain('驱雾散');
    expect(BY_ID['door-plates-done-2'].text).not.toContain('雷裂青石');
  });

  it('白岑退走规矩、西麓黄山步道侧道、名册追问与仙光余影可从 envoy-12 链完整走到', async () => {
    await clean();
    const out = await playLinearAndDrain('envoy-12');
    const ids = out.map((l) => l.scriptId);
    const joined = out.map((l) => l.text).join('\n');

    for (const kw of ['接引时辰已误', '正口仙规不得强摄生人', '仙印不落，谁也上不得山脊', '西麓', '黄山步道', '名册递的是守灯户的名', '晚姝']) {
      expect(joined, `envoy-12 链缺少 ${kw}`).toContain(kw);
    }
    const order = [
      'envoy-seal-road-3',
      'fix1-ch3-envoy-retreat-1',
      'fix1-ch3-envoy-retreat-2',
      'fix1-ch3-envoy-retreat-3',
      'fix1-ch3-envoy-retreat-4',
      'envoy-13',
    ];
    const pos = order.map((id) => ids.indexOf(id));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect(pos).toEqual([...pos].sort((a, b) => a - b));
    expect(BY_ID['envoy-13'].text).not.toContain('仙箓');
    expect(BY_ID['envoy-13'].text).toContain('仙光余影');

    // 孤儿金句改写后接入真实可达的拆符准备主线（envoy-rite-5 → 新句 → envoy-rite-6）
    await clean();
    const riteOut = await playLinearAndDrain('envoy-1');
    const riteIds = riteOut.map((l) => l.scriptId);
    const riteText = riteOut.map((l) => l.text).join('');
    expect(riteIds).toEqual(expect.arrayContaining([
      'fix1-ch3-seal-vow-1', 'fix1-ch3-seal-vow-2', 'fix1-ch3-seal-vow-3',
    ]));
    expect(riteIds.indexOf('envoy-rite-5')).toBeLessThan(riteIds.indexOf('fix1-ch3-seal-vow-1'));
    expect(riteIds.indexOf('fix1-ch3-seal-vow-3')).toBeLessThan(riteIds.indexOf('envoy-rite-6'));
    expect(riteText).toContain('我是来拆的');
    expect(riteText).toContain('凡人也能拆');
    // 核验 envoy-7b 在 JSON 中确无入边（chapter1 所有静态 playScript 字面量入口无断链由 inlineScriptContract.test.js 全量锁死）
    const incoming7b = CH123.some((l) => l.next === 'envoy-7b' || (l.choices || []).some((c) => c.next === 'envoy-7b'));
    expect(incoming7b).toBe(false);
  });

  it('同行/独行分叉按 fork 分流：老周不对空气喊晚宁、松间不再错说昨晚', async () => {
    await clean();
    const { chapter } = await import('../story/chapter1');
    const { scriptChainIds } = await import('../story/script');

    chapter.fork = 'alone';
    const zAlone = scriptChainIds('zhou-1');
    expect(zAlone).not.toContain('zhou-4');
    expect(zAlone).not.toContain('zhou-5');
    expect(zAlone).toContain('zhou-alone-1');
    expect(zAlone.map((id) => BY_ID[id].text).join('')).not.toContain('跟她上山');

    chapter.fork = 'together';
    const zTog = scriptChainIds('zhou-1');
    expect(zTog).toContain('zhou-4');
    expect(zTog).toContain('zhou-tog-1');
    expect(zTog).not.toContain('zhou-alone-1');

    chapter.fork = 'together';
    const sTog = scriptChainIds('song-enter-1').map((id) => BY_ID[id].text).join('');
    expect(sTog).toContain('今早');
    expect(sTog).not.toContain('昨晚');

    chapter.fork = 'alone';
    const sAloneIds = scriptChainIds('song-enter-1');
    const sAlone = sAloneIds.map((id) => BY_ID[id].text).join('');
    expect(sAloneIds).not.toContain('song-enter-5');
    expect(sAloneIds).toContain('fix1-ch2-song-enter-5-alone');
    expect(sAlone).not.toContain('昨晚');
    expect(sAlone).not.toContain('今早');

    // 实播一遍独行老周线，验证真实播放与菜单落点（终点是 zhou-ask 双选菜单）
    await clean();
    chapter.fork = 'alone';
    const ss = await import('../story/storyStore');
    const { playScript } = await import('../story/script');
    playScript('zhou-1');
    const texts = [];
    let guard = 0;
    while (ss.story.talkId && !ss.story.choices && guard++ < 50) {
      texts.push(ss.story.text);
      ss.advanceTalk();
    }
    expect(ss.story.choices?.map((c) => c.id)).toEqual(['help', 'pass']);
    expect(ss.story.choices?.find((c) => c.id === 'pass')?.label).toBe('我先上山找人，回头再来帮你。');
    expect(texts.join('')).not.toContain('跟她上山');
    expect(texts.join('')).toContain('你一个人？晚宁那丫头呢？');
  });

  it('密信、银耳环、凉饭、旧银针、线轴与碑文细节口径交叉一致', async () => {
    // 密信：脚夫核档口径、私藏动机、放回/再拿 choices 与 set/give 不变
    expect(BY_ID['inn-letter-2'].text).toContain('脚夫');
    expect(BY_ID['inn-letter-2'].text).toContain('旧库档');
    expect(BY_ID['inn-letter-keep'].text).toContain('仙家换名');
    expect(BY_ID['inn-letter-keep'].text).toContain('明早');
    expect(BY_ID['inn-letter-3'].choices.map((c) => [c.id, c.next])).toEqual([
      ['keep', 'inn-letter-keep'], ['put', 'inn-letter-put'],
    ]);
    expect(BY_ID['inn-letter-keep'].give).toEqual(['letter']);
    expect(BY_ID['inn-letter-put'].set).toEqual({ letterPut: true });

    // 银耳环：晚宁一只随身、姐姐一只留木匣，不再一对全带走
    expect(BY_ID['inn-earring'].text).toContain('木匣');
    expect(BY_ID['inn-pack-together-0'].text).toContain('木匣');
    expect(BY_ID['inn-pack-together-0'].text).not.toContain('一对耳环都在她身上');
    expect(BY_ID['inn-pack-together-0'].text).not.toContain('把托架上那只也收进衣襟');

    // 旧银针：金线扯针而非针有神力；纸鸢障与线轴归属、竹篾口径一致
    expect(BY_ID['envoy-6'].text).toContain('金线');
    expect(BY_ID['envoy-6'].text).toContain('一点神光也没有');
    expect(BY_ID['envoy-6'].text).not.toContain('轻轻一震');
    expect(BY_ID['kite-fly-10'].text).toContain('小武');
    expect(BY_ID['kite-fly-10'].text).toContain('念想');
    expect(BY_ID['xiaoman-7'].text).not.toContain('我有竹篾，可是没有纸');

    // 碑文：重播链读全「山门有归」，旧客凉饭不生硬绝对化且无凉饭分支保留「那碗饭呢」
    expect(BY_ID['qin-2'].text).not.toContain('倒木下');
    expect(BY_ID['song-stele-done'].text).toContain('山门有归');
    expect(BY_ID['song-wake-rice-11'].text).toContain('不是咒');
    expect(BY_ID['song-pass-norice-6'].text).toContain('那碗饭呢');
    for (const l of ch2.lines) {
      if (l.when?.relicNot === 'rice') expect(l.text).not.toContain('凉饭还在');
    }
  });
});
