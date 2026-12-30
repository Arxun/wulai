import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CH5_BOOL_FLAGS, CH5_STR_FLAGS, CH5_FLAG_DEFAULTS, CH5_SCRIPT_FLAG_KEYS,
} from '../story/ch5Flags';
import { FLAG_KEYS, matchesWhen, applyLineSet, checkScript } from '../story/script';
import { LINKS } from '../maps/links';
import { gateInside } from '../maps/MapGate';
import { getMapId, loadedMap } from '../maps/registry';

const resetFlags = async () => {
  const { chapter, applyChapter } = await import('../story/chapter1');
  const { resetRelics } = await import('../story/relics');
  applyChapter({}, chapter.where, {});
  resetRelics();
};

afterEach(async () => {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  await resetFlags();
});

describe('第五程旗标引擎优化：字符串判等、防呆校验与自动存档', () => {
  it('所有 CH05 大纲旗标都进了 script.js FLAG_KEYS 与 chapter 默认字段', async () => {
    const { chapter } = await import('../story/chapter1');
    for (const k of CH5_SCRIPT_FLAG_KEYS) {
      expect(FLAG_KEYS).toContain(k);
      expect(Object.prototype.hasOwnProperty.call(chapter, k), `chapter 缺 ${k}`).toBe(true);
      expect(chapter[k]).toEqual(CH5_FLAG_DEFAULTS[k]);
    }
    expect(chapter.CH05_earring_held).toBe(true);
    expect(chapter.CH05_pact).toBe(false);
    expect(chapter.CH05_side_seven).toBe('');
    expect(chapter.CH05_side_greed).toBe('');
  });

  it('matchesWhen 支持 flagEq / flagNe 字符串判等，applyLineSet 原值写字符串与布尔', () => {
    const state = { CH05_side_seven: 'open', CH05_pact: false };
    expect(matchesWhen({ flagEq: { CH05_side_seven: 'open' } }, state)).toBe(true);
    expect(matchesWhen({ flagEq: { CH05_side_seven: 'done' } }, state)).toBe(false);
    expect(matchesWhen({ flagNe: { CH05_side_seven: '' } }, state)).toBe(true);
    expect(matchesWhen({ flagEq: { CH05_side_seven: 'open' }, flag: 'CH05_pact' }, state)).toBe(false);
    applyLineSet({ CH05_side_seven: 'done', CH05_pact: true, CH05_unknown_not_allowed: 1 }, state);
    expect(state.CH05_side_seven).toBe('done');
    expect(state.CH05_pact).toBe(true);
    expect(state.CH05_unknown_not_allowed).toBeUndefined();
  });

  it('checkScript 自动拦截字符串旗标真值误用、非法枚举与布尔写字符串，合法写法与 dreamLamp give 全通过', () => {
    const base = { scene: 'c5-test', kind: 'say', speaker: 'xiaowu', text: '测试' };
    // 合法：字符串 set + flagEq、布尔 set + flag、give dreamLamp、choice.when flagEq
    const good = {
      lines: [
        {
          ...base, id: 'c5-good-1',
          set: { CH05_side_seven: 'open', CH05_pact: true },
          choices: [
            { id: 'a', label: '用灯', next: 'c5-good-2', when: { flagEq: { CH05_side_seven: 'open' } } },
            { id: 'b', label: '再问', next: 'c5-good-1' },
          ],
        },
        {
          ...base, id: 'c5-good-2', next: 'c5-good-3',
          when: { flagEq: { CH05_side_seven: 'open' } },
          give: ['dreamLamp'],
        },
        { ...base, id: 'c5-good-3', set: { CH05_side_seven: 'done', CH05_side_greed: 'done' }, when: { flagNot: 'CH05_pact' } },
      ],
    };
    expect(checkScript(good)).toEqual([]);

    // 坏 1：对字符串旗标用 flag 真值判断（'done' 也会为真）
    const bad1 = { lines: [{ ...base, id: 'c5-bad-1', when: { flag: 'CH05_side_seven' } }] };
    expect(checkScript(bad1).some((e) => e.includes('flagEq'))).toBe(true);
    // 坏 2：set 写错枚举值
    const bad2 = { lines: [{ ...base, id: 'c5-bad-2', set: { CH05_side_seven: 'opne' } }] };
    expect(checkScript(bad2).some((e) => e.includes('CH05_side_seven'))).toBe(true);
    // 坏 3：布尔旗标写字符串
    const bad3 = { lines: [{ ...base, id: 'c5-bad-3', set: { CH05_pact: 'true' } }] };
    expect(checkScript(bad3).some((e) => e.includes('CH05_pact'))).toBe(true);
    // 坏 4：choice.when 里 flagEq 写了非法值
    const bad4 = {
      lines: [
        { ...base, id: 'c5-bad-4', choices: [{ id: 'x', label: '选', next: 'c5-bad-4', when: { flagEq: { CH05_side_greed: 'bad' } } }] },
      ],
    };
    expect(checkScript(bad4).some((e) => e.includes('c5-bad-4.x'))).toBe(true);
  });

  it('snapshotChapter / applyChapter 自动持久化全部 CH05 状态；旧档缺字段回落默认、耳环状态随 pact 兼容', async () => {
    const { chapter, snapshotChapter, applyChapter } = await import('../story/chapter1');
    chapter.CH05_pact = true;
    chapter.CH05_earring_held = false;
    chapter.CH05_side_seven = 'open';
    chapter.CH05_side_greed = 'done';
    chapter.CH05_clue_lid = true;
    const snap = snapshotChapter();
    expect(snap.CH05_pact).toBe(true);
    expect(snap.CH05_side_seven).toBe('open');

    // 同进程里先改成其它值再读档，必须恢复存档值
    chapter.CH05_side_seven = '';
    chapter.CH05_pact = false;
    applyChapter(snap, 'ch5-market-a', {});
    expect(chapter.CH05_side_seven).toBe('open');
    expect(chapter.CH05_side_greed).toBe('done');
    expect(chapter.CH05_pact).toBe(true);
    expect(chapter.CH05_earring_held).toBe(false);

    // 旧档没有新字段：不残留刚才的状态，布尔回默认、字符串回空、pact 为 true 时耳环保留位自动回 false
    applyChapter({ CH05_pact: true }, 'ch5-market-a', {});
    expect(chapter.CH05_side_seven).toBe('');
    expect(chapter.CH05_side_greed).toBe('');
    expect(chapter.CH05_clue_lid).toBe(false);
    expect(chapter.CH05_earring_held).toBe(false);
  });

  it('dreamLamp 信物注册后可 giveRelic、进背包剧情栏、随 relicSnapshot/applyRelics 存档且不入装备药水', async () => {
    const { RELICS, RELIC_ORDER, giveRelic, hasRelic, relicSnapshot, applyRelics, resetRelics } = await import('../story/relics');
    const { POTIONS, WEAPONS } = await import('../stores/combatStore');
    expect(RELICS.dreamLamp).toBeTruthy();
    expect(RELIC_ORDER).toContain('dreamLamp');
    expect(POTIONS.dreamLamp).toBeUndefined();
    expect(WEAPONS.dreamLamp).toBeUndefined();
    resetRelics();
    expect(giveRelic('dreamLamp')).toBe(true);
    expect(giveRelic('dreamLamp')).toBe(false);
    expect(hasRelic('dreamLamp')).toBe(true);
    const rs = relicSnapshot();
    expect(rs.dreamLamp).toBeTruthy();
    resetRelics();
    expect(hasRelic('dreamLamp')).toBe(false);
    applyRelics(rs);
    expect(hasRelic('dreamLamp')).toBe(true);
    resetRelics();
  });
});

describe('第四程听风台 ↔ 第五程夜路双向通行与门牌交互', () => {
  it('links 双向成对、新增落点安全（不压任何 leave 触发盒、不卡碰撞）', async () => {
    for (const [from, to] of [['ch4-tingfeng', 'ch5-nightroad'], ['ch5-nightroad', 'ch4-tingfeng']]) {
      const g = LINKS[from].leave.find((l) => l.to === to);
      const back = LINKS[to].leave.find((l) => l.to === from);
      expect(g, `${from}->${to} 缺 leave`).toBeTruthy();
      expect(back, `${to}->${from} 缺回头路`).toBeTruthy();
    }
    for (const [mapId, modPath] of [['ch4-tingfeng', '../maps/ch4-tingfeng/map'], ['ch5-nightroad', '../maps/ch5-nightroad/map']]) {
      const mod = await import(modPath);
      const map = mod.default || mod;
      for (const [place, land] of Object.entries(LINKS[mapId].land)) {
        const r = map.resolvePlayerObstacles(land.x, land.z);
        expect(Math.hypot(r.x - land.x, r.z - land.z), `${mapId}.${place} 落点卡碰撞`).toBeLessThan(0.15);
        for (const g of LINKS[mapId].leave) {
          expect(gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, land.x, land.z), `${mapId}.${place} 压触发盒`).toBe(false);
        }
      }
    }
  });

  it('askDown 之前听风台无去夜市的传送法阵；askDown 剧情完毕后听风台与夜路均通过传送法阵往返', async () => {
    const ch1 = await import('../story/chapter1');
    const { chapter, leaveTingfengToNightroad, leaveNightroadToTingfeng, interact, spots } = ch1;
    const { combat } = await import('../stores/combatStore');
    const { getMapId: gmid } = await import('../maps/registry');

    // askDown 之前：木路与传送法阵均不出现（若直接调函数兜底也只提示不切图）
    chapter.where = 'ch4-tingfeng';
    chapter.askDown = false;
    const tfSpots = spots();
    expect(tfSpots.some((s) => s.id === 'toNightroadDown')).toBe(false);
    interact('toNightroadDown');
    expect(gmid()).not.toBe('ch5-nightroad');
    expect(combat.toast).toContain('请山台');

    // 请山回听风台剧情完毕（askDown）：传送法阵出现并可去夜路南端
    chapter.askDown = true;
    await leaveTingfengToNightroad();
    expect(gmid()).toBe('ch5-nightroad');
    expect(chapter.where).toBe('ch5-nightroad');
    const ss = await import('../story/storyStore');
    ss.closeTalkForce(); // 关闭首次道人御剑接引过场对话后继续测试交通

    // 夜路 spots 含去岁街与回听风台两个门牌；点热点回第四程听风台
    const nrSpots = spots();
    expect(nrSpots.map((s) => s.id)).toEqual(expect.arrayContaining(['toMarketA', 'backTingfengFromRoad']));
    expect(nrSpots.find((s) => s.id === 'backTingfengFromRoad')?.label).toBe('传送法阵 · 回听风台');
    await leaveNightroadToTingfeng();
    expect(gmid()).toBe('ch4-tingfeng');
    expect(chapter.where).toBe('ch4-tingfeng');

    // 第五章三张图的 leave 热点全部可通过 interact 触发（不再只是肉身踩门）
    chapter.where = 'ch5-nightroad';
    interact('toMarketA');
    await vi.waitFor(() => expect(gmid()).toBe('ch5-market-a'), { timeout: 3000 });
    await vi.waitFor(() => expect(spots().map((s) => s.id)).toEqual(expect.arrayContaining(['toNightroad', 'toMarketB'])), { timeout: 3000 });
    void loadedMap;
  });

  it('补魂接口 CH07_soul_restored：进 FLAG_KEYS、随存档读写，restoreHalfSoul 后不再处于半魂缺失状态', async () => {
    expect(FLAG_KEYS).toContain('CH07_soul_restored');
    const ch1 = await import('../story/chapter1');
    const { chapter, snapshotChapter, applyChapter, isHalfSoulMissing, hasSoulPillProtection, restoreHalfSoul } = ch1;
    chapter.askCost = true;
    chapter.CH07_soul_restored = false;
    expect(isHalfSoulMissing()).toBe(true);
    expect(restoreHalfSoul()).toBe(true);
    expect(restoreHalfSoul()).toBe(false); // 幂等
    expect(isHalfSoulMissing()).toBe(false);
    expect(hasSoulPillProtection()).toBe(false);
    const snap = snapshotChapter();
    applyChapter(snap, 'ch7-street', {});
    expect(chapter.CH07_soul_restored).toBe(true);
    expect(isHalfSoulMissing()).toBe(false);
  });

  it('道人 B 版御剑穿云接引过场：首次从听风台进夜路落地自动播放一次，重进不重播且可持久化', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const { getMapId: gmid } = await import('../maps/registry');
    ss.resetStory();
    ss.closeTalkForce();
    ch1.chapter.where = 'ch4-tingfeng';
    ch1.chapter.askDown = true;
    ch1.chapter.CH05_escort_met = false;

    await ch1.leaveTingfengToNightroad();
    expect(gmid()).toBe('ch5-nightroad');
    expect(ch1.chapter.CH05_escort_met).toBe(true);
    expect(ss.story.talkId).toBeTruthy(); // 自动开始过场对话
    const firstTexts = [ss.currentLine().text];
    let guard = 0;
    while (ss.story.talkId && guard++ < 30) {
      ss.advanceTalk();
      if (ss.currentLine()) firstTexts.push(ss.currentLine().text);
    }
    const joined = firstTexts.join('\n');
    expect(joined).toContain('御');
    expect(joined).toContain('灯市'); // 道人 B 版暗中点拨去灯市
    expect(ss.story.talkId).toBe('');

    // 返回听风台再进一次，不重复播放
    ch1.chapter.where = 'ch4-tingfeng';
    ss.closeTalkForce();
    await ch1.leaveTingfengToNightroad();
    expect(ss.story.talkId).toBe('');
    ss.resetStory();
  });

  it('固魂丹闭环：赠丹入剧情信物与旗标（不占药水/装备栏），随存档迁移；补回半魂后自动断药收回药瓶', async () => {
    const ch1 = await import('../story/chapter1');
    const { chapter, snapshotChapter, applyChapter, grantSoulPill, hasSoulPillProtection, restoreHalfSoul } = ch1;
    const { RELICS, RELIC_ORDER, giveRelic, hasRelic, relicSnapshot, applyRelics } = await import('../story/relics');
    const { POTIONS, WEAPONS } = await import('../stores/combatStore');
    const { normalizeSlot } = await import('../stores/saveStore');

    expect(RELICS.soulPill).toBeTruthy();
    expect(RELIC_ORDER).toContain('soulPill');
    expect(POTIONS.soulPill).toBeUndefined();
    expect(WEAPONS.soulPill).toBeUndefined();
    expect(`${RELICS.soulPill.hint}${RELICS.soulPill.desc}`).not.toMatch(/第[一二三四五六七八九十\d]+[程章]/);

    expect(chapter.CH05_soul_pill_taken).toBe(false);
    expect(giveRelic('soulPill')).toBe(true);
    grantSoulPill();
    expect(hasRelic('soulPill')).toBe(true);
    expect(chapter.CH05_soul_pill_taken).toBe(true);
    chapter.askCost = true;
    expect(hasSoulPillProtection()).toBe(true);
    expect(ch1.isHalfSoulMissing()).toBe(true); // 药只压症状，半魂仍缺

    const snap = snapshotChapter();
    applyChapter(snap, 'ch6-cloudroad', {});
    expect(chapter.CH05_soul_pill_taken).toBe(true);
    expect(normalizeSlot({ relics: { soulPill: 1, nope: 1 } }).relics).toEqual({ soulPill: 1 });
    applyRelics(relicSnapshot());
    expect(hasRelic('soulPill')).toBe(true);

    restoreHalfSoul();
    expect(hasSoulPillProtection()).toBe(false);
    expect(hasRelic('soulPill')).toBe(false);
    expect(ch1.isHalfSoulMissing()).toBe(false);
  });

  it('道人过场实装检查：首次御剑送抵夜路后自动持有固魂丹并写入 CH05_soul_pill_taken', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const { hasRelic } = await import('../story/relics');
    ss.closeTalkForce();
    ss.resetStory();
    ch1.chapter.where = 'ch4-tingfeng';
    ch1.chapter.askDown = true;
    ch1.chapter.CH05_escort_met = false;
    ch1.chapter.CH05_soul_pill_taken = false;

    await ch1.leaveTingfengToNightroad();
    expect(hasRelic('soulPill')).toBe(true);
    expect(ch1.chapter.CH05_soul_pill_taken).toBe(true);
    expect(ch1.hasSoulPillProtection()).toBe(true);
    expect(ss.story.talkId).toBeTruthy();
    const texts = [];
    let guard = 0;
    while (ss.story.talkId && guard++ < 40) {
      if (ss.currentLine()?.text) texts.push(ss.currentLine().text);
      ss.advanceTalk();
    }
    const all = texts.join('\n');
    expect(all).toContain('固魂丹');
    expect(all).toContain('只固不补');
    expect(all).toContain('丹房');
    expect(all).toContain('两粒');
    expect(all).not.toContain('下山');
  });

  it('补剧情接入就绪：ch5.json 已进 book 与 checkScript，8 个新 speaker 可直接写，JSON set CH07_soul_restored 自动断药', async () => {
    const { checkScript, applyLineSet } = await import('../story/script');
    const { giveRelic, hasRelic } = await import('../story/relics');
    expect(checkScript()).toEqual([]);
    const speakers = ['suiChild', 'lampGranny', 'greedGuest', 'greedGuestCalm', 'suiVendor', 'soupVendor', 'paperVendor', 'daozhi'];
    const sample = {
      lines: speakers.map((sp, i) => ({
        id: `sample-${i}`,
        scene: 'ch5-market-a',
        kind: 'say',
        speaker: sp,
        text: '测试台词',
        next: i < speakers.length - 1 ? `sample-${i + 1}` : null,
      })),
    };
    expect(checkScript(sample)).toEqual([]);

    giveRelic('soulPill');
    const state = {};
    applyLineSet({ CH07_soul_restored: true }, state);
    expect(state.CH07_soul_restored).toBe(true);
    expect(hasRelic('soulPill')).toBe(false);
  });
});
