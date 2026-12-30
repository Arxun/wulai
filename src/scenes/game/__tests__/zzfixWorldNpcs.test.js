import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import worldNpcs from '../story/lines/worldNpcs.json';
import { checkScript, playScript, scriptChainIds, SPEAKERS } from '../story/script';
import { story, advanceTalk, choose, closeTalkForce, resetStory } from '../story/storyStore';
import {
  WORLD_EXTRA_NPCS, WORLD_NPC_CHARACTERS, WORLD_NPC_EXTRA_SPEAKERS,
} from '../maps/worldExtraNpcData';
import { WORLD_NPC_FLAG_KEYS } from '../story/worldNpcFlags';

const ROOT = process.cwd();
const LINES = worldNpcs.lines;
const BY_ID = Object.fromEntries(LINES.map((l) => [l.id, l]));

async function cleanSession() {
  closeTalkForce();
  resetStory();
  const { chapter } = await import('../story/chapter1'); // 确保 bindScriptState(() => chapter) 已执行
  const { world } = await import('../stores/combatStore');
  world.paused = false;
  return chapter;
}

afterEach(async () => {
  const chapter = await cleanSession();
  for (const k of ['CH05_market_closed', 'ch6WellOpened', 'ch7SistersTalked', 'CH07_soul_restored']) {
    chapter[k] = false;
  }
});

/** 从所有立牌实际入口（含 npc.xxx || ch.xxx 回退）出发遍历 next / choices.next 的静态可达集合。 */
function computeSpotReachableIds() {
  const starts = [];
  for (const n of WORLD_EXTRA_NPCS) {
    const ch = WORLD_NPC_CHARACTERS[n.assetId] || {};
    starts.push(n.firstStart || ch.firstStart, n.repeatStart || ch.repeatStart);
  }
  const seen = new Set();
  const stack = [...starts];
  while (stack.length) {
    const id = stack.pop();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const l = BY_ID[id];
    if (!l) throw new Error(`入口/链接指向不存在的剧本节点: ${id}`);
    if (l.next) stack.push(l.next);
    for (const c of l.choices || []) {
      if (c.next) stack.push(c.next);
    }
  }
  return seen;
}

/** 真实 playScript 播放并把途中台词（scriptId/text/speaker）记录下来，直到菜单出现或对话关闭。 */
function playAndRecord(startId, maxSteps = 80) {
  playScript(startId);
  const spoken = [];
  let n = 0;
  while (story.talkId && !story.choices && n++ < maxSteps) {
    spoken.push({ scriptId: story.scriptId, text: story.text, speaker: story.speaker });
    advanceTalk();
  }
  return {
    spoken,
    ids: spoken.map((s) => s.scriptId),
    texts: spoken.map((s) => s.text),
    menuIds: story.choices ? story.choices.map((c) => c.id) : null,
  };
}

function drainUntilClosed() {
  let n = 0;
  while (story.talkId && !story.choices && n++ < 80) advanceTalk();
}

const WHEN_PAIRS_EXPECTED = [
  ['wn_mktClothSeller-first-1', 'CH05_market_closed'],
  ['wn_mktClothSeller-t1-0', 'CH05_market_closed'],
  ['wn_mktClothSeller-t1-sub-0-0', 'CH05_market_closed'],
  ['wn_mktClothSeller-t1-sub-0-1', 'CH05_market_closed'],
  ['wn_mktSoupMama-first-1', 'CH05_market_closed'],
  ['wn_mktLanternKid-first-1', 'CH05_market_closed'],
  ['wn_tghostSweeper-t1-1', 'ch6WellOpened'],
  ['wn_tghostSweeper-t1-sub-0-1', 'ch6WellOpened'],
  ['wn_tghostGateDao-t2-1', 'ch6WellOpened'],
  ['wn_tghostGateDao-t2-2', 'ch6WellOpened'],
  ['wn_tghostWaterBoy-t1-sub-1-0', 'ch6WellOpened'],
  ['wnp_wnNpc022-t1-2', 'CH07_soul_restored'],
  ['wnp_wnNpc014-t1-1', 'ch7SistersTalked'],
  ['wnp_wnNpc030-t1-1', 'ch7SistersTalked'],
  ['wnp_wnNpc017-t1-1', 'CH07_soul_restored'],
];

const NEW_TREE_SPECS = [
  { spotId: 'wnNpc004', key: 'wn_mktClothNorth', name: '北巷布贩', met: 'wnMet_mktClothNorth' },
  { spotId: 'wnNpc005', key: 'wn_mktSoupCross', name: '十字街汤饼婶', met: 'wnMet_mktSoupCross' },
  { spotId: 'wnNpc011', key: 'wn_mktLampCloth', name: '灯街布贩', met: 'wnMet_mktLampCloth' },
  { spotId: 'wnNpc056', key: 'wn_tcloudSweeper', name: '山门扫径道童', met: 'wnMet_tcloudSweeper' },
  { spotId: 'wnNpc057', key: 'wn_tcloudTeaCarry', name: '长路茶担老翁', met: 'wnMet_tcloudTeaCarry' },
  { spotId: 'wnNpc058', key: 'wn_tcloudWaterPorter', name: '山道担水道童', met: 'wnMet_tcloudWaterPorter' },
  { spotId: 'wnNpc061', key: 'wn_touterCorridorTea', name: '外院北廊茶叟', met: 'wnMet_touterCorridorTea' },
  { spotId: 'wnNpc063', key: 'wn_tinnerSweeper', name: '内院洒扫道童', met: 'wnMet_tinnerSweeper' },
  { spotId: 'wnNpc064', key: 'wn_tinnerCorridorDao', name: '内院值岗道人', met: 'wnMet_tinnerCorridorDao' },
  { spotId: 'wnNpc066', key: 'wn_tinnerWaterBoy', name: '内院担水道童', met: 'wnMet_tinnerWaterBoy' },
  { spotId: 'wnNpc067', key: 'wn_twellFenceDao', name: '祖井守栏道人', met: 'wnMet_twellFenceDao' },
  { spotId: 'wnNpc068', key: 'wn_twellLeafServant', name: '井台扫叶杂役', met: 'wnMet_twellLeafServant' },
  { spotId: 'wnNpc069', key: 'wn_twellPatrolElder', name: '井道巡符老道', met: 'wnMet_twellPatrolElder' },
];

describe('场景 NPC 精修自检：死树清理、旁白拆行、点位去重与主线时态差分', () => {
  it('checkScript 零错误；立牌数 69、角色数 17 不变；全立牌入口静态可达且不可达行数为 0', () => {
    expect(checkScript()).toEqual([]);
    expect(WORLD_EXTRA_NPCS).toHaveLength(69);
    expect(Object.keys(WORLD_NPC_CHARACTERS)).toHaveLength(17);

    const reach = computeSpotReachableIds();
    const unreachable = LINES.filter((l) => !reach.has(l.id)).map((l) => l.id);
    expect(unreachable).toEqual([]);
    expect(LINES.some((l) => l.id.startsWith('wn_lghost'))).toBe(false);

    // 所有静态 next / choice.next 均指向已存在节点
    for (const l of LINES) {
      if (l.next) expect(BY_ID[l.next], `${l.id} next 断链`).toBeTruthy();
      for (const c of l.choices || []) expect(BY_ID[c.next], `${l.id} choice ${c.id} 断链`).toBeTruthy();
    }
  });

  it('复聊 again-0 全部拆成前置 narr 动作（-act, speaker=narr）+ 纯对白 say（speaker 不变且非旁白）', () => {
    const agains = LINES.filter((l) => l.id.endsWith('-again-0'));
    // 51 条旧复聊 + 13 条新独立树复聊 + 5 条灯街独立分身树复聊 = 69（新分身树复聊入口均为 say 型 again-0，不增 -act 节点）
    expect(agains.length).toBe(69);
    for (const l of agains) {
      expect(l.kind, l.id).toBe('say');
      expect(l.speaker, l.id).not.toBe('narr');
      expect(l.text).toBeTruthy();
      expect(l.text.includes('：'), `${l.id} 对白中残留“旁白：”冒号结构`).toBe(false);
    }

    const acts = LINES.filter((l) => l.id.endsWith('-again-0-act'));
    expect(acts.length).toBe(51);
    const legacyAgainCount = agains.filter((l) => acts.some((a) => a.id === `${l.id}-act`)).length;
    // 直接验证每条 -act 后面紧挨着对应 again-0，且运行时复聊入口确实指向 -act（动作旁白会被真实播出）
    const spotRepeatStarts = new Set(WORLD_EXTRA_NPCS.map((n) => {
      const ch = WORLD_NPC_CHARACTERS[n.assetId];
      return n.repeatStart || ch.repeatStart;
    }));
    for (const act of acts) {
      const idx = LINES.indexOf(act);
      expect(LINES[idx + 1]?.id).toBe(act.next);
      const target = LINES[idx + 1];
      expect(target.id).toBe(act.id.replace(/-act$/, ''));
      expect(target.kind).toBe('say');
      expect(target.speaker).not.toBe('narr');
      expect(act.kind).toBe('narr');
      expect(act.speaker).toBe('narr');
      expect(act.text.length).toBeGreaterThan(4);
      expect(spotRepeatStarts.has(act.id), `${act.id} 未作为任何立牌复聊入口`).toBe(true);
    }
    expect(legacyAgainCount).toBe(51);
  });

  it('菜单纯舞台旁白已改 speaker=narr / kind=narr 且 choices 不动；纯对白菜单保留原说话人', () => {
    const samples = [
      'wn_mktClothSeller-t1-sub', 'wn_mktSoupMama-t1-sub', 'wn_tghostTeaElder-t1-sub',
      'wn_tghostSweeper-t1-sub', 'wnp_wnNpc016-menu', 'wnp_wnNpc022-menu',
      'wnp_wnNpc031-menu', 'wnp_wnNpc055-t1-sub', 'wnp_wnNpc055-menu',
    ];
    for (const id of samples) {
      const l = BY_ID[id];
      expect(l.choices.length).toBeGreaterThan(0);
      expect(l.speaker, id).toBe('narr');
      expect(l.kind, id).toBe('narr');
    }
    const totalNarrMenus = LINES.filter((l) => l.choices && l.speaker === 'narr' && l.kind === 'narr');
    expect(totalNarrMenus.length).toBe(56);
    // 纯对白菜单不能被误伤成旁白
    for (const id of ['wn_mktClothSeller-menu', 'wn_mktSoupMama-menu', 'wn_tghostSweeper-menu', 'wnp_wnNpc014-menu']) {
      expect(BY_ID[id].speaker, id).not.toBe('narr');
      expect(BY_ID[id].kind, id).toBe('say');
    }
    // 所有菜单选项数恒为 1..3，主菜单都有 bye
    for (const l of LINES.filter((x) => x.choices)) {
      expect(l.choices.length, l.id).toBeLessThanOrEqual(3);
      if (l.id.endsWith('-menu')) expect(l.choices.some((c) => c.id === 'bye'), `${l.id} 缺 bye`).toBe(true);
    }
  });

  it('13 个新点位 speaker 头像文件/缩略图在盘、metFlag 已注册、树行数与入口合规；全图立牌无同图重名', () => {
    expect(WORLD_NPC_FLAG_KEYS.length).toBe(new Set(WORLD_NPC_FLAG_KEYS).size);
    for (const spec of NEW_TREE_SPECS) {
      const n = WORLD_EXTRA_NPCS.find((x) => x.spotId === spec.spotId);
      expect(n, spec.spotId).toBeTruthy();
      expect(n.name).toBe(spec.name);
      expect(n.label).toContain(spec.name);
      expect(n.speakerId).toBe(spec.key);
      expect(n.speakerName).toBe(spec.name);
      expect(n.metFlag).toBe(spec.met);
      expect(WORLD_NPC_FLAG_KEYS).toContain(spec.met);
      expect(n.firstStart).not.toBe(n.repeatStart);

      const spk = SPEAKERS[spec.key];
      expect(spk).toBeTruthy();
      expect(spk.id).toBe(spec.key);
      expect(spk).toBe(WORLD_NPC_EXTRA_SPEAKERS[spec.key]);
      expect(spk.name).toBe(spec.name);
      const portRel = spk.portrait.split('/portraits/')[1];
      const jpgPath = path.join(ROOT, 'public/portraits', portRel);
      expect(jpgPath.endsWith('.jpg') && fs.existsSync(jpgPath), `头像不存在 ${jpgPath}`).toBe(true);
      const thumbPath = path.join(ROOT, 'public/portrait-thumb', portRel);
      expect(fs.existsSync(thumbPath), `头像缩略图不存在 ${thumbPath}`).toBe(true);

      // 树规模：7 基础节点（首 2 句 + 复聊 1 句 + 菜单 + t1 2 句 + bye 1 句）
      const ids = [
        `${spec.key}-first-0`, `${spec.key}-first-1`, `${spec.key}-again-0`,
        `${spec.key}-menu`, `${spec.key}-t1-0`, `${spec.key}-t1-1`, `${spec.key}-bye`,
      ];
      const treeNodes = LINES.filter((l) => l.id.startsWith(`${spec.key}-`));
      expect(treeNodes.length).toBe(7);
      for (const id of ids) expect(BY_ID[id], `缺新树节点 ${id}`).toBeTruthy();
      expect(BY_ID[`${spec.key}-menu`].choices.map((c) => c.id)).toEqual(['t1', 'bye']);
      // 新树 menu 不含 gift，避开 wnGift_${assetId} 硬契约
      expect(BY_ID[`${spec.key}-menu`].choices.some((c) => c.id === 'gift')).toBe(false);
      // 新树没有“名牌下念旁白”
      for (const l of treeNodes) {
        expect(l.kind).toBe('say');
        expect(l.speaker).toBe(spec.key);
      }
      // set 仅写自身 metFlag
      const sets = treeNodes.filter((l) => l.set);
      expect(sets.length).toBe(1);
      expect(sets[0].set).toEqual({ [spec.met]: true });
    }

    // 全部 9 张图内点位 name 互不重复（含同图夜市摊主与跨图改名后的来城守栅）
    const maps = [...new Set(WORLD_EXTRA_NPCS.map((n) => n.mapId))];
    expect(maps.length).toBe(9);
    for (const m of maps) {
      const names = WORLD_EXTRA_NPCS.filter((n) => n.mapId === m).map((n) => n.name);
      expect(new Set(names).size, `${m} 仍有同图重名立牌: ${names.join(',')}`).toBe(names.length);
    }

    // 祖井 3 立牌已转为井边当值查看封栏身份，树内无“茶寮/喝茶/茶桌”摆茶穿帮，且站在井边讲下井规矩
    for (const spotId of ['wnNpc067', 'wnNpc068', 'wnNpc069']) {
      const n = WORLD_EXTRA_NPCS.find((x) => x.spotId === spotId);
      const treeTexts = LINES.filter((l) => l.id.startsWith(`${n.speakerId}-`)).map((l) => l.text).join('\n');
      expect(treeTexts).toContain('井');
      expect(treeTexts).not.toContain('茶寮');
      expect(treeTexts).not.toContain('茶桌');
      expect(treeTexts).not.toContain('喝茶');
      expect(treeTexts).not.toContain('来碗茶');
    }
  });

  it('全部 15 组时态替代对在两种 flag 下均恰好播其中一句、链尾汇合到同一节点', async () => {
    const chapter = await cleanSession();
    for (const [baseId, flag] of WHEN_PAIRS_EXPECTED) {
      const altId = `${baseId}-alt`;
      expect(BY_ID[baseId]?.when).toEqual({ flagNot: flag });
      expect(BY_ID[altId]?.when).toEqual({ flag });

      chapter[flag] = false;
      const offIds = scriptChainIds(baseId);
      chapter[flag] = true;
      const onIds = scriptChainIds(baseId);

      expect(offIds.includes(baseId), `${baseId} 在 flag=false 未播原句`).toBe(true);
      expect(offIds.includes(altId), `${baseId} 在 flag=false 误播 alt`).toBe(false);
      expect(onIds.includes(altId), `${baseId} 在 flag=true 未播 alt`).toBe(true);
      expect(onIds.includes(baseId), `${baseId} 在 flag=true 误播原句`).toBe(false);
      expect(onIds[onIds.length - 1]).toBe(offIds[offIds.length - 1]);
      expect(onIds[onIds.length - 1]).toBeTruthy();
    }
  });

  it('实机 playScript 验证：布摊封市前后（含 t1 与 s0 子分支）各播各的台词、可回菜单并 bye 退出', async () => {
    const chapter = await cleanSession();
    for (const closed of [false, true]) {
      chapter.CH05_market_closed = closed;
      playScript('wn_mktClothSeller-first-0');
      let r = playAndRecordContinue();
      expect(r.menuIds).toContain('t1');
      expect(r.menuIds).toContain('bye');

      expect(choose('t1')).toBe(true);
      r = drainCurrent();
      const joined = r.texts.join('\n');
      if (closed) {
        expect(joined).toContain('市一收摊灯笼都暗了');
        expect(joined).not.toContain('这不废话嘛，货进不来');
      } else {
        expect(joined).toContain('这不废话嘛，货进不来');
        expect(joined).not.toContain('市一收摊灯笼都暗了');
      }
      expect(r.menuIds).toEqual(expect.arrayContaining(['s0', 's1']));

      expect(choose('s0')).toBe(true);
      const rSub = drainCurrent();
      const subJoined = rSub.texts.join('\n');
      if (closed) {
        expect(subJoined).toContain('七天期限那是封市前传的话了');
        expect(subJoined).toContain('还赶什么七天期限');
        expect(subJoined).not.toContain('要办事趁早');
        expect(subJoined).not.toContain('说是论七天的期限');
      } else {
        expect(subJoined).toContain('说是论七天的期限');
        expect(subJoined).toContain('要办事趁早');
        expect(subJoined).not.toContain('还赶什么七天期限');
        expect(subJoined).not.toContain('七天期限那是封市前传的话了');
      }
      expect(rSub.menuIds).toContain('bye');
      expect(choose('bye')).toBe(true);
      drainUntilClosed();
      expect(story.talkId).toBe('');
      closeTalkForce();
    }

    function playAndRecordContinue() {
      return drainCurrent();
    }
    function drainCurrent() {
      const texts = [];
      const ids = [];
      let n = 0;
      while (story.talkId && !story.choices && n++ < 80) {
        texts.push(story.text);
        ids.push(story.scriptId);
        advanceTalk();
      }
      return { texts, ids, menuIds: story.choices ? story.choices.map((c) => c.id) : null };
    }
  });

  it('实机 playScript 验证：天都观开井后与来城引魂/和解后的直线差分句真实播放', async () => {
    const chapter = await cleanSession();
    for (const opened of [false, true]) {
      chapter.ch6WellOpened = opened;
      const r = playAndRecord('wn_tghostSweeper-t1-0');
      const joined = r.texts.join('\n');
      if (opened) {
        expect(r.ids).toContain('wn_tghostSweeper-t1-1-alt');
        expect(joined).toContain('祖井那边的封都松了');
        expect(joined).not.toContain('七日为期');
      } else {
        expect(r.ids).toContain('wn_tghostSweeper-t1-1');
        expect(joined).toContain('七日为期');
        expect(r.ids).not.toContain('wn_tghostSweeper-t1-1-alt');
      }
      expect(r.menuIds).toEqual(expect.arrayContaining(['s0', 's1']));
      closeTalkForce();
    }

    // 连续两对相邻 when（tghostGateDao t2-1 -> t2-2）在两种状态下都恰好各取其一且接到同一菜单
    for (const opened of [false, true]) {
      chapter.ch6WellOpened = opened;
      const r = playAndRecord('wn_tghostGateDao-t2-0');
      if (opened) {
        expect(r.ids).toEqual(expect.arrayContaining(['wn_tghostGateDao-t2-1-alt', 'wn_tghostGateDao-t2-2-alt']));
        expect(r.ids).not.toContain('wn_tghostGateDao-t2-1');
        expect(r.ids).not.toContain('wn_tghostGateDao-t2-2');
      } else {
        expect(r.ids).toEqual(expect.arrayContaining(['wn_tghostGateDao-t2-1', 'wn_tghostGateDao-t2-2']));
        expect(r.ids).not.toContain('wn_tghostGateDao-t2-1-alt');
        expect(r.ids).not.toContain('wn_tghostGateDao-t2-2-alt');
      }
      expect(r.menuIds).toContain('bye');
      closeTalkForce();
    }

    // 来城：ch7SistersTalked 与 CH07_soul_restored 各实测一条含差分的 t1 链
    chapter.ch7SistersTalked = false;
    expect(playAndRecord('wnp_wnNpc014-t1-0').texts.join('\n')).toContain('就怕写错了');
    closeTalkForce();
    chapter.ch7SistersTalked = true;
    expect(playAndRecord('wnp_wnNpc014-t1-0').texts.join('\n')).toContain('更声像轻了一点');
    closeTalkForce();

    chapter.CH07_soul_restored = false;
    expect(playAndRecord('wnp_wnNpc022-t1-0').ids).toContain('wnp_wnNpc022-t1-2');
    closeTalkForce();
    chapter.CH07_soul_restored = true;
    const soulOn = playAndRecord('wnp_wnNpc022-t1-0');
    expect(soulOn.ids).toContain('wnp_wnNpc022-t1-2-alt');
    expect(soulOn.texts.join('\n')).toContain('门楼方向灌来的风也轻了');
    // 该替代句是 narr 旁白，不带角色名牌
    const altSpoken = soulOn.spoken.find((s) => s.scriptId === 'wnp_wnNpc022-t1-2-alt');
    expect(altSpoken.speaker).toBe(SPEAKERS.narr.name);
    closeTalkForce();
  });

  it('指定台词精修与旧禁词落点核对；重点立牌复聊真实播放顺序为 narr 动作在前、say 对白在后', async () => {
    expect(BY_ID['wn_tghostTeaElder-t1-sub'].choices.find((c) => c.id === 's0').label)
      .toBe('问他前院小道童清和是个怎样的孩子');
    expect(BY_ID['wn_tghostTeaElder-t1-1'].text).toContain('师叔');
    expect(BY_ID['wn_tghostTeaElder-t1-1'].text).toContain('如今当了观主');
    expect(BY_ID['wnp_wnNpc030-t1-0'].text).not.toContain('小满');
    expect(BY_ID['wnp_wnNpc022-t2-0'].text).toContain('晚姝');
    expect(BY_ID['wnp_wnNpc022-t2-0'].text + BY_ID['wnp_wnNpc022-t2-1'].text).not.toContain('改过一笔');
    expect(BY_ID['wnp_wnNpc055-t1-sub-0-1'].text).toContain('终究还得过他那杆戈');
    expect(BY_ID['wnp_wnNpc027-t2-1'].text).not.toContain('放你的条文');
    expect(BY_ID['wn_tghostSweeper-t2-1'].text).not.toContain('人情');
    expect(BY_ID['wn_tghostSweeper-menu'].text).toContain('闲话');
    expect(BY_ID['wn_mktBasketLady-t1-sub-1-0'].text).toContain('巷尾做豆腐的阿婆');
    expect(BY_ID['wnp_wnNpc038-t2-1'].text).toContain('上面发下仙令征人');
    expect(BY_ID['wn_mktClothSeller-menu'].choices.find((c) => c.id === 'gift').label).toContain('布和路上的药');
    expect(BY_ID['wn_mktSoupMama-menu'].choices.find((c) => c.id === 'gift').label).toBe('接过她递来的丹药');

    // 无禁词、set 白名单严格符合测试要求
    const banned = /方向感|失向|风是从哪边|风不说了/;
    for (const l of LINES) {
      expect(banned.test(l.text), l.id).toBe(false);
      if (l.set) {
        for (const k of Object.keys(l.set)) {
          expect(k.startsWith('wnMet_') || k.startsWith('wnGift_'), `${l.id} set ${k}`).toBe(true);
        }
      }
    }

    await cleanSession();
    const npc22 = WORLD_EXTRA_NPCS.find((n) => n.spotId === 'wnNpc022');
    expect(npc22.repeatStart).toBe('wnp_wnNpc022-again-0-act');
    const r = playAndRecord(npc22.repeatStart);
    expect(r.ids[0]).toBe('wnp_wnNpc022-again-0-act');
    expect(r.ids[1]).toBe('wnp_wnNpc022-again-0');
    expect(r.spoken[0].speaker).toBe(SPEAKERS.narr.name);
    expect(r.spoken[1].speaker).toBe(SPEAKERS.wnp_wnNpc022.name);
    expect(r.menuIds).toContain('bye');
  });
});
