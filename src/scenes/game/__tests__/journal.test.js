import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildJournal, MAP_NAMES_CN } from '../story/journalData';
import { RECIPES } from '../story/relics';
import { LINKS } from '../maps/links';
import JournalScreen from '../ui/JournalScreen.jsx';

const clone = (v) => JSON.parse(JSON.stringify(v));
const byId = (list, id) => list.find((q) => q.id === id);

describe('记事日志系统（journalData + JournalScreen + SystemMenu）', () => {
  it('① 第三章各阶段主线要务准确，且第 1~10 章均给出非空要务兜底', () => {
    const m = (ch) => buildJournal(ch).mainGoal;
    const qing = m({ where: 'bujian', beat: 'hearth', seals: 0, metQing: false, metDoor: false });
    expect(qing.title).toContain('青芜');
    expect(qing.detail).toContain('周伯');

    const envoy = m({ where: 'bujian', beat: 'hearth', seals: 0, metQing: true, metDoor: true });
    expect(envoy.title).toContain('仙使');
    expect(envoy.mapHint).toContain('不见村');

    const rite0 = m({ where: 'bujian', beat: 'rite', seals: 0 });
    expect(rite0.title).toContain('拆');
    expect(rite0.detail).toContain('0/3');
    expect(rite0.detail).toContain('村口符印');

    const rite2 = m({ where: 'bujian-edge', beat: 'rite', seals: 2 });
    expect(rite2.detail).toContain('2/3');
    expect(rite2.detail).toContain('坡下符印');

    const back = m({ where: 'bujian', beat: 'rite', seals: 3 });
    expect(back.title).toContain('回不见村');
    expect(back.title).toContain('仙使');

    const leave = m({ where: 'bujian', beat: 'envoy', seals: 3 });
    expect(leave.title + leave.detail).toContain('黄山步道');
    expect(leave.title + leave.detail).toContain('请山台');

    const samples = [
      { where: 'banshan', beat: 'pack', picked: {} },
      { where: 'songjie', beat: 'song', woke: null, picked: {} },
      { where: 'ch4-qingshan', askFront: true, picked: {} },
      { where: 'ch5-market-a', CH05_found_market: true, CH05_learn_sui: true, picked: {} },
      { where: 'ch6-outer', ch6PassedGate: true, picked: {} },
      { where: 'ch7-street', ch7Entered: true, ch7SawStreet: true, picked: {} },
      { where: 'ch8-bloodsea', picked: {} },
      { where: 'ch9-pine', CH09_returned_to_guan: true, CH09_xie_guard_seen: true, picked: {} },
      { where: 'ch10-gate', CH10_ending_phase: 'route', CH09_route_key: 'ending4', CH10_checkpoint_id: 'e4_3l', picked: {} },
    ];
    for (const s of samples) {
      const g = m(s);
      expect(g.title).toBeTruthy();
      expect(g.detail).toBeTruthy();
      expect(g.mapHint).toBeTruthy();
    }
    expect(m({ where: 'ch10-gate', CH10_ending_phase: 'route', CH09_route_key: 'ending4', CH10_checkpoint_id: 'e4_3l' }).mapHint).toContain('门隙前');
  });

  it('② 门牌/补鞋/纸鸢仅在已接未办时出现，下一步随 picked 进度变化，done 后消失', () => {
    const base = { where: 'bujian', beat: 'hearth', sideDoors: 'open', sideShoes: 'open', sideKite: 'open' };
    const s0 = buildJournal({ ...base, picked: {} }).sideQuests;
    for (const id of ['ch3-door-plates', 'ch3-shoes', 'ch3-kite']) {
      const q = byId(s0, id);
      expect(q, id).toBeTruthy();
      for (const k of ['id', 'title', 'stepText', 'whereText', 'progressText']) expect(typeof q[k], `${id}.${k}`).toBe('string');
      expect(typeof q.urgent).toBe('boolean');
    }

    const sDoor1 = buildJournal({ ...base, picked: { plateChen: true, plateMan: true } }).sideQuests;
    expect(byId(sDoor1, 'ch3-door-plates').stepText).toContain('周');
    expect(byId(sDoor1, 'ch3-door-plates').stepText).not.toContain('石磨旁');
    expect(byId(sDoor1, 'ch3-door-plates').progressText).toBe('门牌 2/3');
    const sDoor3 = buildJournal({ ...base, picked: { plateChen: true, plateMan: true, plateZhou: true } }).sideQuests;
    expect(byId(sDoor3, 'ch3-door-plates').stepText).toContain('周伯');
    expect(buildJournal({ ...base, sideDoors: 'done', picked: {} }).sideQuests.some((q) => q.id === 'ch3-door-plates')).toBe(false);

    const shoes0 = byId(s0, 'ch3-shoes').stepText;
    expect(shoes0).toContain('巷口石阶');
    expect(shoes0).toContain('井台');
    const shoes1 = byId(buildJournal({ ...base, picked: { sewingNeedle: true } }).sideQuests, 'ch3-shoes');
    expect(shoes1.progressText).toBe('针线材料 1/2');
    const shoesBench = byId(buildJournal({ ...base, picked: { sewingNeedle: true, spool: true } }).sideQuests, 'ch3-shoes');
    expect(shoesBench.stepText).toContain('村口木凳');
    const shoesBack = byId(buildJournal({ ...base, picked: { sewingNeedle: true, spool: true, shoesDelivered: true } }).sideQuests, 'ch3-shoes');
    expect(shoesBack.stepText).toContain('阿桑');
    expect(buildJournal({ ...base, sideShoes: 'done', picked: {} }).sideQuests.some((q) => q.id === 'ch3-shoes')).toBe(false);

    expect(byId(s0, 'ch3-kite').stepText).toContain('旧纸');
    const kiteReady = byId(buildJournal({ ...base, picked: { kitePaper: true, kiteBamboo: true } }).sideQuests, 'ch3-kite');
    expect(kiteReady.stepText).toContain('小满');
    expect(kiteReady.stepText).toContain('放');
    expect(buildJournal({ ...base, sideKite: 'done', picked: {} }).sideQuests.some((q) => q.id === 'ch3-kite')).toBe(false);
    // 未接取不列
    expect(buildJournal({ where: 'bujian', beat: 'hearth', picked: {} }).sideQuests).toHaveLength(0);
  });

  it('③ 清和灯支线 lit 未复命时为 urgent 且井图 oneWayWarnings 非空，复命后撤下', () => {
    const r = buildJournal({ where: 'ch6-well', ch6SideLamp: 'lit', ch6SideLampDone: false, picked: {} });
    const lamp = byId(r.sideQuests, 'ch6-side-lamp');
    expect(lamp).toBeTruthy();
    expect(lamp.urgent).toBe(true);
    expect(lamp.stepText).toContain('清和');
    expect(lamp.stepText).toContain('复命');
    expect(r.oneWayWarnings.length).toBeGreaterThan(0);
    expect(r.oneWayWarnings.join('\n')).toContain('单向');

    expect(byId(buildJournal({ where: 'ch6-inner', ch6SideLamp: 'open' }).sideQuests, 'ch6-side-lamp').stepText).toContain('内院');
    expect(byId(buildJournal({ where: 'ch6-inner', ch6SideLamp: 'oil' }).sideQuests, 'ch6-side-lamp').stepText).toContain('外院');
    const done = buildJournal({ where: 'ch6-well', ch6SideLamp: 'done', ch6SideLampDone: true, picked: {} });
    expect(byId(done.sideQuests, 'ch6-side-lamp')).toBeUndefined();
    expect(done.oneWayWarnings.join('\n')).toContain('单向');
  });

  it('④ 玄一井边、老周盐油（含 zhouPass 推辞锁死）与根生委托正确追踪', () => {
    const w0 = byId(buildJournal({ where: 'ch6-well', ch6SideWell: 'open' }).sideQuests, 'ch6-side-well');
    expect(w0.urgent).toBe(true);
    expect(w0.stepText).toContain('湿落叶');
    const w1 = byId(buildJournal({ where: 'ch6-well', ch6SideWell: 'open', ch6WellLeavesDone: true }).sideQuests, 'ch6-side-well');
    expect(w1.stepText).toContain('石灯');
    const w2 = byId(buildJournal({ where: 'ch6-well', ch6SideWell: 'open', ch6WellLeavesDone: true, ch6WellLampLit: true }).sideQuests, 'ch6-side-well');
    expect(w2.stepText).toContain('玄一');
    expect(buildJournal({ where: 'ch6-well', ch6SideWell: 'done', ch6WellLeavesDone: true, ch6WellLampLit: true }).sideQuests.some((q) => q.id === 'ch6-side-well')).toBe(false);

    const z0 = byId(buildJournal({ where: 'yudao', zhouMet: true, zhouSalt: true }).sideQuests, 'zhou-salt-oil');
    expect(z0.stepText).toContain('灯油壶');
    const z1 = byId(buildJournal({ where: 'yudao', zhouMet: true, zhouSalt: true, zhouOil: true }).sideQuests, 'zhou-salt-oil');
    expect(z1.stepText).toContain('老周');
    expect(buildJournal({ where: 'yudao', zhouMet: true, zhouDone: true }).sideQuests.some((q) => q.id === 'zhou-salt-oil')).toBe(false);
    expect(buildJournal({ where: 'yudao', zhouMet: true, zhouPass: true }).sideQuests.some((q) => q.id === 'zhou-salt-oil')).toBe(true);

    const g = byId(buildJournal({ where: 'ch6-inner', picked: { genshengPromise: true } }).sideQuests, 'gensheng');
    expect(g).toBeTruthy();
    expect(g.whereText).toContain('天都观');
    expect(g.stepText).toContain('核档执事');
    expect(g.stepText).toContain('根生');
    expect(buildJournal({ picked: { genshengPromise: true, genshengDone: true } }).sideQuests.some((q) => q.id === 'gensheng')).toBe(false);
  });

  it('⑤ rumors 含 6 件实战配饰真实线索与掉率、真实配方、载具与打更/灯芯备忘', () => {
    const rumors = buildJournal({ where: 'banshan' }).rumors;
    expect(rumors.length).toBeGreaterThanOrEqual(10);
    expect(rumors.length).toBeLessThanOrEqual(14);
    for (const r of rumors) {
      expect(r.title).toBeTruthy();
      expect(r.text).toBeTruthy();
    }
    const text = rumors.map((r) => `${r.title}\n${r.text}`).join('\n');
    for (const word of ['松纹护身坠', '听风铁令', '夜市双铃', '镇岳铜佩', '镇门将令', '血纹镇魂坠', '保底', '3%', '2%', '苔缠', '雨绊魂', '松风残魂', '石脊兽', '风灵', '岁签小妖', '赤潮魍魉', '黄山步道', '车契', '清和', '玄一', '更灯', '斜巷', '门楼']) {
      expect(text, word).toContain(word);
    }
    // 掉率逐件精确核对
    expect(text).toContain('苔缠、雨绊魂、松风残魂各有 3%');
    expect(text).toContain('石脊兽、风灵有 2%');
    expect(text).toContain('岁签小妖另有 3%');
    expect(text).toContain('岁签小妖另有 2%');
    expect(text).toContain('赤潮魍魉有 2%');
    // 与 relics.js 的真实配方表逐味核对
    for (const mat of ['车前草', '雨蘑菇', '虱囊', '湿苔', '清水', '旧布片', '半片干粮', '松针', '陨星残铁']) {
      expect(RECIPES.some((rec) => rec.detail.includes(mat))).toBe(true);
      expect(text).toContain(mat);
    }
  });

  it('⑥ 纯函数不修改传入的 chapter 与 options（深拷贝前后一致、结果确定）', () => {
    const ch = {
      where: 'ch6-well',
      beat: 'envoy',
      sideShoes: 'open',
      ch6SideLamp: 'oil',
      ch7SistersTalked: false,
      picked: { plateChen: true, sewingNeedle: true, genshengPromise: true, nested: { a: [1, 2, { b: 3 }] } },
    };
    const opts = {
      relics: { rice: 1, creed: 1 },
      ch8: { rubbings: { rubEast: true }, CH08_entered_bloodsea: false },
      flags: { hasSu7: true },
    };
    const chBefore = clone(ch);
    const optsBefore = clone(opts);
    const r1 = buildJournal(ch, opts);
    const r2 = buildJournal(ch, opts);
    expect(r1).toEqual(r2);
    expect(ch).toEqual(chBefore);
    expect(opts).toEqual(optsBefore);
    // 异常/空输入不抛错
    expect(buildJournal(undefined).mainGoal.title).toBeTruthy();
    expect(buildJournal(null).sideQuests).toEqual([]);
    const withCar = buildJournal({}, { flags: { hasSu7: true } });
    expect(withCar.rumors.find((r) => r.title.includes('车辙')).text).toContain('车契');
  });

  it('MAP_NAMES_CN 完整覆盖游戏全部 30 张注册地图，名称无错别字', () => {
    expect(Object.keys(MAP_NAMES_CN)).toHaveLength(30);
    expect(Object.keys(LINKS)).toHaveLength(30);
    for (const id of Object.keys(LINKS)) {
      expect(MAP_NAMES_CN[id], id).toBeTruthy();
      expect(MAP_NAMES_CN[id]).toMatch(/[\u4e00-\u9fa5]/);
    }
    expect(MAP_NAMES_CN.banshan).toBe('半山居');
    expect(MAP_NAMES_CN.huangshan).toBe('黄山步道');
    expect(MAP_NAMES_CN['ch5-market-a']).toBe('云海夜市·岁街');
    expect(MAP_NAMES_CN['ch7-street']).toBe('门底街');
  });

  it('⑦ JournalScreen 可用 react-dom/server 直接挂载渲染，SystemMenu 页签与文本硬锁通过', () => {
    const html = renderToStaticMarkup(createElement(JournalScreen, { pc: true }));
    expect(html).toContain('主线任务');
    expect(html).toContain('支线任务');
    expect(html).not.toContain('江湖传闻');
    expect(html).not.toContain('秘方');
    expect(html).not.toContain('配饰线索');
    expect(html).toContain('街巷与角落里，或许还有没开口的人。');
    expect(html).not.toContain('未获得');
    const htmlMobile = renderToStaticMarkup(createElement(JournalScreen, {}));
    expect(htmlMobile).toContain('主线任务');
    expect(htmlMobile).not.toContain('江湖传闻');

    const sysSrc = readFileSync(new URL('../SystemMenu.jsx', import.meta.url), 'utf8');
    const screenSrc = readFileSync(new URL('../ui/JournalScreen.jsx', import.meta.url), 'utf8');
    expect(sysSrc).toContain("label: '技能'");
    expect(sysSrc).toContain("label: '记事'");
    expect(sysSrc).toContain('JournalScreen');
    expect(sysSrc).not.toMatch(/未获得/);
    expect(screenSrc).not.toMatch(/未获得/);
  });

  it('⑧ 石六打更/老灶/灯芯/三札、第五章七岁与赎岁契、第八章拓印血门均可追踪闭环', () => {
    const shiliu = (extra, picked = {}) => byId(buildJournal({ where: 'ch7-street', ch7ShiliuOpen: true, ...extra, picked }).sideQuests, 'ch7-shiliu');
    expect(shiliu({}).stepText).toContain('更灯');
    expect(shiliu({ ch7ShiliuLamp: true }).stepText).toContain('铺前');
    expect(shiliu({ ch7ShiliuLamp: true, ch7ShiliuP1: true }).stepText).toContain('斜巷');
    expect(shiliu({ ch7ShiliuLamp: true, ch7ShiliuP1: true, ch7ShiliuP2: true }).stepText).toContain('门楼');
    expect(shiliu({ ch7ShiliuLamp: true, ch7ShiliuP1: true, ch7ShiliuP2: true, ch7ShiliuLast: true }).stepText).toContain('裂天剑诀');
    expect(shiliu({ ch7ShiliuLast: true }, { ch7ShiliuReward: true })).toBeUndefined();

    expect(byId(buildJournal({ where: 'ch7-street', ch7StoveOpen: true }).sideQuests, 'ch7-stove').stepText).toContain('干柴');
    expect(byId(buildJournal({ where: 'ch7-street', ch7StoveOpen: true, ch7StoveWood: true }).sideQuests, 'ch7-stove').stepText).toContain('老灶');
    expect(buildJournal({ where: 'ch7-street', ch7StoveOpen: true, ch7StoveDone: true }).sideQuests.some((q) => q.id === 'ch7-stove')).toBe(false);

    const notes = buildJournal({ where: 'ch7-gate', ch7SistersTalked: true, picked: { ch7WanshuWatchYears: true } }).sideQuests;
    expect(byId(notes, 'ch7-wanshu-notes').progressText).toBe('旧事 1/3');
    expect(buildJournal({ where: 'ch7-gate', ch7SistersTalked: true, picked: {} }).sideQuests.some((q) => q.id === 'ch7-wanshu-notes')).toBe(false);

    const seven = buildJournal({ where: 'ch5-market-b', CH05_side_seven: 'open', CH05_seven_jar_taken: true }).sideQuests;
    expect(byId(seven, 'ch5-seven-jar').stepText).toContain('掌灯婆婆');
    const pactOpen = buildJournal({ where: 'ch5-market-a', CH05_met_child: true, CH05_saw_wan_tag: true }).sideQuests;
    expect(byId(pactOpen, 'ch5-pact').urgent).toBe(true);
    const pactClosed = buildJournal({ where: 'ch5-market-a', CH05_met_child: true, CH05_saw_wan_tag: true, CH05_unrest_cleared: true }).sideQuests;
    expect(byId(pactClosed, 'ch5-pact')).toBeUndefined();

    const c8 = buildJournal(
      { where: 'ch8-stele-maze', picked: { 'mbgOpen:bloodGateZangmen': true, mbgCores: 2 } },
      { ch8: { CH08_entered_bloodsea: true, rubbings: { rubEast: true } } },
    );
    expect(byId(c8.sideQuests, 'ch8-rubbings').progressText).toBe('拓印 1/3');
    expect(byId(c8.sideQuests, 'ch8-zangmen')).toBeTruthy();
    const c8Done = buildJournal(
      { where: 'ch8-stele-maze', picked: { 'mbgOpen:bloodGateZangmen': true, mbgCores: 2, mazeZangmenTaken: true } },
      { ch8: { CH08_entered_bloodsea: true, rubbings: { rubEast: true, rubWest: true, rubNorth: true }, mazeSecretDone: true } },
    );
    expect(byId(c8Done.sideQuests, 'ch8-rubbings')).toBeUndefined();
    expect(byId(c8Done.sideQuests, 'ch8-zangmen')).toBeUndefined();
  });
});
