import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { CH5_FLAG_DEFAULTS } from '../story/ch5Flags';
import { FLAG_KEYS, checkScript, playScript, scriptChainIds } from '../story/script';
import { CH5_STORY_SPOTS } from '../maps/ch5UpgradeData';
import { getCh5NpcStands } from '../maps/ch5NpcData';
import { LINKS } from '../maps/links';
import { gateInside } from '../maps/MapGate';
import { getMapId, loadMap } from '../maps/registry';
import { bindMonsterPack, unbindMonsterPack } from '../monsters/pack';
import { MONSTER_KINDS } from '../monsters/kinds';
import { story, advanceTalk, choose, closeTalkForce, resetStory } from '../story/storyStore';
import { combat, world } from '../stores/combatStore';

const MAP_IDS = ['ch5-nightroad', 'ch5-market-a', 'ch5-market-b'];

const cleanState = async () => {
  closeTalkForce();
  resetStory();
  unbindMonsterPack();
  const { chapter, applyChapter } = await import('../story/chapter1');
  const { resetRelics } = await import('../story/relics');
  const { resetCh5EventSession } = await import('../story/ch5Events');
  const { clearStoryFade } = await import('../story/storyFade');
  applyChapter({}, chapter.where, {});
  resetRelics();
  resetCh5EventSession();
  clearStoryFade();
  combat.dead = false;
  combat.hp = 2000;
  world.paused = false;
};

afterEach(async () => {
  await cleanState();
});

function freshPackFor(mapId) {
  const mod = mapId === 'ch5-market-a' ? '../maps/ch5-market-a/spawns' : '../maps/ch5-market-b/spawns';
  return import(mod).then(({ marketAMonsters, marketBMonsters }) => {
    const fn = mapId === 'ch5-market-a' ? marketAMonsters : marketBMonsters;
    const list = fn();
    for (const m of list) {
      const spec = MONSTER_KINDS[m.kind];
      m.dead = false;
      m.hp = spec.hp;
      m.fade = 0;
      m.hold = true;
      m.hpLock = null;
      m.noRespawn = true;
      m.ch5UnrestActive = false;
      m.ch5GreedRole = null;
      m.x = m.homeX;
      m.z = m.homeZ;
    }
    bindMonsterPack(list);
    return list;
  });
}

/** 把当前对话框一路翻到底（无选项链）。 */
function drainTalk(maxSteps = 120) {
  let n = 0;
  while (story.talkId && !story.choices && n++ < maxSteps) advanceTalk();
  return story.talkId;
}

/** 翻到最后停在选择项的菜单句。 */
function toChoices(maxSteps = 120) {
  let n = 0;
  while (story.talkId && !story.choices && n++ < maxSteps) advanceTalk();
  expect(story.choices, '预期停在选项上').toBeTruthy();
  return story.choices;
}

async function tickFor(seconds) {
  const { tickCh5Events } = await import('../story/ch5Events');
  const steps = Math.ceil(seconds / 0.1);
  for (let i = 0; i < steps; i++) tickCh5Events(0.1, { forceAuto: true });
}

describe('第五章深化：剧本、交互热点与市井立牌', () => {
  it('ch5.json 全部通过引擎 checkScript，剧本字数/句数充足，关键旗标都已注册进 FLAG_KEYS', async () => {
    expect(checkScript()).toEqual([]);
    const raw = JSON.parse(fs.readFileSync('src/scenes/game/story/lines/ch5.json', 'utf8'));
    expect(raw.lines.length).toBeGreaterThanOrEqual(600);
    expect(raw.lines.reduce((acc, l) => acc + l.text.length, 0)).toBeGreaterThan(15000);
    const keys = ['CH05_unrest_started', 'CH05_unrest_cleared', 'CH05_greed_fight_active', 'CH05_soup_shared', 'CH05_leave_epilogue_played'];
    for (const k of keys) {
      expect(FLAG_KEYS).toContain(k);
      expect(CH5_FLAG_DEFAULTS[k]).toBe(false);
    }
    // 严禁第五章台词出现现代车辆
    for (const l of raw.lines) {
      expect(l.text).not.toContain('SU7');
      expect(l.text).not.toContain('汽车');
    }
    // A1 正典禁词回归：第四、五、六章台词与相关地图热点标签严禁再出现旧「失向/风向感知被收走」口径
    const A1_BAN_WORDS = ['方向感', '失向', '风是从哪边', '风不说了'];
    for (const ch of ['ch4', 'ch5', 'ch6']) {
      const bookRaw = JSON.parse(fs.readFileSync(`src/scenes/game/story/lines/${ch}.json`, 'utf8'));
      for (const l of bookRaw.lines) {
        for (const w of A1_BAN_WORDS) expect(l.text, `${ch} ${l.id} 含禁词「${w}」`).not.toContain(w);
      }
    }
    const { chapter, spots } = await import('../story/chapter1');
    const prevWhere = chapter.where;
    try {
      for (const mapId of ['ch4-tingfeng', 'ch4-qingshan', 'ch5-nightroad', 'ch6-cloudroad']) {
        chapter.where = mapId;
        for (const sp of spots()) {
          for (const w of A1_BAN_WORDS) expect(sp.label, `${mapId} 热点 ${sp.id} 含禁词「${w}」`).not.toContain(w);
        }
      }
    } finally {
      chapter.where = prevWhere;
    }
  });

  it('三图所有 CH5_STORY_SPOTS 与市井新立牌位置有效；spots() 全量在射程内可交互且不压切图门触发盒', async () => {
    const { spots } = await import('../story/chapter1');
    for (const mapId of MAP_IDS) {
      const mod = await import(
        mapId === 'ch5-nightroad' ? '../maps/ch5-nightroad/layout.js'
          : mapId === 'ch5-market-a' ? '../maps/ch5-market-a/layout.js'
            : '../maps/ch5-market-b/layout.js'
      );
      const omod = await import(
        mapId === 'ch5-nightroad' ? '../maps/ch5-nightroad/obstacles.js'
          : mapId === 'ch5-market-a' ? '../maps/ch5-market-a/obstacles.js'
            : '../maps/ch5-market-b/obstacles.js'
      );
      const resolve = omod.resolvePlayerObstacles;
      await loadMap(mapId);
      const { chapter } = await import('../story/chapter1');
      chapter.where = mapId;
      const list = spots();
      // 门牌热点必须保留
      for (const g of LINKS[mapId].leave) {
        expect(list.some((s) => s.id === g.hotspot.id)).toBe(true);
      }
      // 每个 CH5_STORY_SPOTS 都在 spots() 中，且不被 leave 触发盒包住、不卡碰撞
      const idsInList = new Set(list.map((s) => s.id));
      for (const [key, sp] of Object.entries(CH5_STORY_SPOTS[mapId])) {
        expect(idsInList.has(sp.id), `${mapId}.${key}(${sp.id}) 未进 spots()`).toBe(true);
        expect(gateInside('sign', sp.x, sp.z, 1, 1, sp.x, sp.z)).toBe(true); // 自检 gateInside 入参可用
        for (const g of LINKS[mapId].leave) {
          expect(gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, sp.x, sp.z), `${mapId}.${key} 压到门牌 ${g.hotspot.id}`).toBe(false);
        }
        const r = resolve(sp.x, sp.z);
        expect(Math.hypot(r.x - sp.x, r.z - sp.z), `${mapId}.${key} 交互站位卡碰撞`).toBeLessThan(0.05);
      }
      // 立牌 URL 全部存在（占位零 404），全部 spotId 在 spots() 里有对应交互
      for (const st of getCh5NpcStands(mapId, mod, {})) {
        const rel = st.url.split('/portraits/')[1];
        expect(fs.existsSync(`public/portraits/${rel}`), `缺立牌图 ${st.url}`).toBe(true);
        if (st.spotId) {
          const sp = Object.values(CH5_STORY_SPOTS[mapId]).find((s) => s.id === st.spotId);
          expect(sp, `立牌 spotId ${st.spotId} 在 CH5_STORY_SPOTS 中找不到`).toBeTruthy();
          expect(idsInList.has(st.spotId)).toBe(true);
        }
      }
    }
  });

  it('所有初始热点通过 interact(id) 都能打开对话（不空转、不报错）；立牌不含不见村残魂立绘', async () => {
    const { chapter, interact } = await import('../story/chapter1');
    for (const mapId of MAP_IDS) {
      await loadMap(mapId);
      chapter.where = mapId;
      for (const sp of Object.values(CH5_STORY_SPOTS[mapId])) {
        closeTalkForce();
        interact(sp.id);
        expect(story.talkId, `${mapId}.${sp.id} 交互后没有打开任何对话`).toBeTruthy();
        drainTalk();
        closeTalkForce();
      }
    }
    // 立牌素材白名单：只含外乡通用立牌与第五章专属立牌，绝不拿不见村角色充数
    const src = fs.readFileSync('src/scenes/game/maps/ch5NpcData.js', 'utf8');
    for (const forbidden of ['shiliu-stand', 'asang-stand', 'stonealley-stand', 'stoneslope-stand', 'yardwoman-stand', 'sitter-stand', 'laozao-stand']) {
      expect(src).not.toContain(forbidden);
    }
  });
});

describe('第五章主线：孩子菜单、赎岁契双分支、半魂问价、青芜心愿与落幕', () => {
  it('孩子初见链自动接入恒 ≤3 项主菜单；选择“名字与魂饥”循环回菜单，“先聊到”干净退出', async () => {
    playScript('ch5-child-intro');
    const cs = toChoices();
    expect(cs.length).toBeGreaterThanOrEqual(1);
    expect(cs.length).toBeLessThanOrEqual(3);
    expect(cs.map((c) => c.label).join('')).not.toMatch(/推荐|正确|最佳/);
    expect(choose('who1')).toBe(true);
    expect(story.talkId).toBeTruthy();
    // who 链末尾接回 ch5-child-hub（菜单归一化后仍 ≤3 项）
    const cs2 = toChoices();
    expect(cs2.length).toBeGreaterThanOrEqual(1);
    expect(cs2.length).toBeLessThanOrEqual(3);
    expect(scriptChainIds('ch5-child-who').length).toBeGreaterThan(15);
    // 点告辞退出
    const bye = cs2.find((c) => c.label.includes('先聊到'));
    expect(bye).toBeTruthy();
    expect(choose(bye.id)).toBe(true);
    expect(drainTalk()).toBe('');
  });

  it('赎岁契分支 A 交出耳环入魂魄温存一岁（CH05_pact=true、earring_held=false），分支 B 保留耳环，均可先“再想想”退回', async () => {
    const { chapter } = await import('../story/chapter1');
    // 先“再想想”：不改动任何交易状态
    chapter.CH05_saw_wan_tag = true;
    chapter.CH05_met_child = true;
    playScript('ch5-pact-offer');
    let cs = toChoices();
    expect(cs.length).toBe(3);
    choose('think');
    cs = toChoices(); // 回到孩子主菜单
    expect(cs.length).toBeGreaterThanOrEqual(1);
    expect(cs.length).toBeLessThanOrEqual(3);
    choose('bye');
    drainTalk();
    expect(chapter.CH05_pact).toBe(false);

    // 分支 A：交换
    playScript('ch5-pact-offer');
    cs = toChoices();
    choose('exchange');
    expect(chapter.CH05_pact).toBe(true); // 链首 set 立即生效，哪怕跳过对话也已生效
    expect(chapter.CH05_earring_held).toBe(false);
    const textsA = [];
    while (story.talkId) {
      if (!story.choices) { textsA.push(story.text); advanceTalk(); } else break;
    }
    expect(textsA.join('\n')).toContain('温存一岁');
    // 回到孩子菜单（主菜单 hub），告辞退出
    closeTalkForce();

    // 分支 B：保留耳环（跨章读取 earringHeld=true）
    const { chapter: c2 } = await import('../story/chapter1');
    c2.CH05_pact = false;
    c2.CH05_earring_held = true;
    playScript('ch5-pact-offer');
    cs = toChoices();
    choose('keep');
    expect(c2.CH05_pact).toBe(false);
    expect(c2.CH05_earring_held).toBe(true);
    // B 链播完回到孩子主菜单（循环设计），点告辞干净退出
    const csBack = toChoices();
    choose(csBack.find((c) => c.label.includes('先聊到')).id);
    expect(drainTalk()).toBe('');
    const { readCh10Context } = await import('../story/chapter10');
    expect(readCh10Context().earringHeld).toBe(true);
    expect(readCh10Context().pact).toBe(false);
  });

  it('第 13 节半魂问价：固魂丹只箍壳、拒绝以他人之岁补魂（CH05_refused_return=true），并指往门底水声', async () => {
    const { chapter } = await import('../story/chapter1');
    chapter.CH05_met_child = true;
    chapter.CH05_soul_pill_taken = true;
    playScript('ch5-child-halfsoul');
    const texts = [];
    while (story.talkId && !story.choices) {
      texts.push(story.text);
      advanceTalk();
    }
    const joined = texts.join('\n');
    expect(joined).toContain('我丢的那半条是我自己的');
    expect(joined).toContain('别人'); // 别人的岁不要
    expect(joined).toContain('水声');
    expect(chapter.CH05_refused_return).toBe(true);
    expect(chapter.CH07_soul_restored).toBe(false); // 本章不提前补魂
    expect(chapter.CH05_pact).toBe(false); // 拒绝岁补魂不影响耳环交易
  });

  it('菜单一屏按钮在任何进度组合下归一化后都保持 1–3 项（用引擎同源 previewMenuChoices 验证）', async () => {
    const { previewMenuChoices } = await import('../story/script');
    const raw = JSON.parse(fs.readFileSync('src/scenes/game/story/lines/ch5.json', 'utf8')).lines;
    const menus = raw.filter((l) => l.choices);
    for (const m of menus) {
      const keys = new Set();
      const skeys = [];
      const relicSet = new Set();
      for (const c of m.choices) {
        const w = c.when || {};
        if (w.flag) keys.add(w.flag);
        if (w.flagNot) keys.add(w.flagNot);
        if (w.relic) relicSet.add(w.relic);
        if (w.relicNot) relicSet.add(w.relicNot);
        for (const k of Object.keys(w.flagEq || {})) {
          if (k === 'CH05_side_seven' || k === 'CH05_side_greed') skeys.push([k, ['', 'open', 'done']]);
          else keys.add(k);
        }
        for (const k of Object.keys(w.flagNe || {})) {
          if (k === 'CH05_side_seven' || k === 'CH05_side_greed') skeys.push([k, ['', 'open', 'done']]);
          else keys.add(k);
        }
      }
      const bkeys = [...keys].filter((k) => !skeys.some(([sk]) => sk === k)).sort();
      const sks = [...new Set(skeys.map(([k]) => k))].sort();
      const rlist = [...relicSet].sort();
      for (let mask = 0; mask < (1 << bkeys.length); mask++) {
        for (let sm = 0; sm < (sks.length ? Math.pow(3, sks.length) : 1); sm++) {
          const st = {};
          bkeys.forEach((k, i) => { st[k] = Boolean((mask >> i) & 1); });
          let v = sm;
          sks.forEach((k) => { const vals = ['', 'open', 'done']; st[k] = vals[v % 3]; v = Math.floor(v / 3); });
          for (let rmask = 0; rmask < (1 << rlist.length); rmask++) {
            const relicIds = rlist.filter((_, i) => Boolean((rmask >> i) & 1));
            const cs = previewMenuChoices(m.id, st, relicIds);
            expect(cs.length, `${m.id} 归一化按钮数`).toBeGreaterThanOrEqual(1);
            expect(cs.length, `${m.id} 归一化按钮数`).toBeLessThanOrEqual(3);
            expect(new Set(cs.map((c) => c.id)).size).toBe(cs.length);
          }
        }
      }
    }
  });
});

describe('第五章护岁异动与贪寿客空影机制战（状态机 tick 驱动）', () => {
  it('常态夜市怪物蛰伏不可见；三件套齐自动触发异动；5 只小妖跨切图持久驱散并自动接第 15 节观后井线索', async () => {
    const { chapter } = await import('../story/chapter1');
    const { tickCh5Events, ch5EventView } = await import('../story/ch5Events');
    await loadMap('ch5-market-a');
    chapter.where = 'ch5-market-a';
    const pack = await freshPackFor('ch5-market-a');

    // 1) 常态（未触发异动）：tick 后全部小妖死灰蛰伏，不打扰玩家
    tickCh5Events(0.05, { forceAuto: true });
    expect(pack.every((m) => m.dead && m.hold)).toBe(true);
    // 刚才触发的是首次入市过场 ch5-market-first
    expect(chapter.CH05_found_market).toBe(true);
    drainTalk();

    // 2) 写齐三件套 → 自动触发岁签小妖异动开场
    chapter.CH05_learn_sui = true;
    chapter.CH05_saw_wan_tag = true;
    chapter.CH05_met_child = true;
    await tickFor(2.5);
    expect(chapter.CH05_unrest_started).toBe(true);
    drainTalk();

    // 3) 对话关闭后小妖从街口苏醒扑出
    tickCh5Events(0.05, { forceAuto: true });
    const tals = pack.filter((m) => m.kind === 'talisman');
    expect(tals.filter((m) => !m.dead && !m.hold).length).toBe(5);
    expect(ch5EventView().unrest.on).toBe(true);

    // 4) 打散前 2 只（模拟玩家砍杀）
    tals[0].hp = 0; tals[0].dead = true;
    tals[1].hp = 0; tals[1].dead = true;
    tickCh5Events(0.05, { forceAuto: true });
    expect(chapter.CH05_unrest_0).toBe(true);
    expect(chapter.CH05_unrest_1).toBe(true);
    expect(chapter.CH05_unrest_cleared).toBe(false);

    // 5) 模拟玩家切到灯街再回来（重新绑定怪表）：已驱散的 2 只不再出现
    await loadMap('ch5-market-b');
    chapter.where = 'ch5-market-b';
    await loadMap('ch5-market-a');
    chapter.where = 'ch5-market-a';
    const pack2 = await freshPackFor('ch5-market-a');
    tickCh5Events(0.05, { forceAuto: true });
    const tals2 = pack2.filter((m) => m.kind === 'talisman');
    expect(tals2[0].dead && tals2[0].hold).toBe(true);
    expect(tals2[1].dead && tals2[1].hold).toBe(true);
    expect(tals2.slice(2).filter((m) => !m.dead).length).toBe(3);

    // 6) 收拢散岁热点交互（非阻塞）
    const { interact } = await import('../story/chapter1');
    const { ch5Evt } = await import('../story/ch5Events');
    ch5Evt.unrest.spilled = 2;
    expect(story.talkId).toBeFalsy();
    interact('ch5SuiGather0');
    expect(ch5Evt.unrest.spilled).toBe(1);
    expect(story.talkId).toBeFalsy(); // 不打断战斗

    // 7) 清完剩余 3 只 → 自动平息并播放第 15 节贪寿客救场与观后井线索
    tals2[2].hp = 0; tals2[2].dead = true;
    tals2[3].hp = 0; tals2[3].dead = true;
    tals2[4].hp = 0; tals2[4].dead = true;
    tickCh5Events(0.05, { forceAuto: true });
    expect(chapter.CH05_unrest_cleared).toBe(true);
    // 时间推进后触发救场过场
    await tickFor(0.5);
    expect(story.talkId).toBeTruthy();
    expect(chapter.CH05_met_greed).toBe(true);
    const txts = [];
    while (story.talkId) { txts.push(story.text); advanceTalk(); }
    expect(txts.join('\n')).toContain('观后那口井');
    expect(pack2.every((m) => m.dead && m.hold)).toBe(true); // 战后街道恢复干净
  });

  it('掌灯婆婆借灯拿 dreamLamp → 线索 A/C 与汤摊线索 B → 贪寿客 A 用灯唤醒（立牌换清醒版）→ 交付得灯', async () => {
    const { chapter, interact } = await import('../story/chapter1');
    const { hasRelic } = await import('../story/relics');
    await loadMap('ch5-market-b');
    chapter.where = 'ch5-market-b';

    // 先找贪寿客没接任务：走 2.2 独立支线开场
    interact('greedSeat');
    expect(chapter.CH05_side_greed).toBe('open');
    const csG = toChoices();
    expect(csG.length).toBe(3); // 没灯时只显示 动手/问松手/再想想
    expect(csG.some((c) => c.id === 'lamp')).toBe(false);
    closeTalkForce();

    // 找婆婆接支线一借灯
    interact('lampGranny');
    expect(chapter.CH05_side_seven).toBe('open');
    expect(chapter.CH05_lamp_borrowed).toBe(true);
    expect(hasRelic('dreamLamp')).toBe(true);
    drainTalk();

    // 线索 A（断红绳）、线索 B（热汤摊询问）、线索 C（罐盖）
    interact('redString');
    expect(chapter.CH05_clue_string).toBe(true);
    drainTalk();
    interact('hotSoup');
    expect(chapter.CH05_clue_soup).toBe(true);
    drainTalk();

    await loadMap('ch5-market-a');
    chapter.where = 'ch5-market-a';
    interact('jarLidClue');
    expect(chapter.CH05_clue_lid).toBe(true);
    drainTalk();

    // 回食街找贪寿客：已开支线 → 直接进选择菜单，有灯显示 lamp 选项
    await loadMap('ch5-market-b');
    chapter.where = 'ch5-market-b';
    interact('greedSeat');
    const cs = toChoices();
    expect(cs.some((c) => c.id === 'lamp')).toBe(true);
    choose('lamp');
    drainTalk();
    expect(chapter.CH05_side_greed_done).toBe(true);
    expect(chapter.CH05_seven_jar_taken).toBe(true);
    expect(chapter.CH05_side_greed).toBe('done');

    // 立牌切清醒版（站位仍在锚点）
    const mod = await import('../maps/ch5-market-b/layout.js');
    const standsCalm = getCh5NpcStands('ch5-market-b', mod, { CH05_side_greed_done: true });
    const gStand = standsCalm.find((s) => s.spotId === 'greedSeat');
    expect(gStand.url).toContain('greedGuestCalm');
    expect(Math.hypot(gStand.x - CH5_STORY_SPOTS['ch5-market-b'].greedSeat.npcAnchor.x, gStand.z - CH5_STORY_SPOTS['ch5-market-b'].greedSeat.npcAnchor.z)).toBeLessThan(0.01);

    // 婆婆交付：拿永久旧梦灯、支线 done
    interact('lampGranny');
    drainTalk();
    expect(chapter.CH05_side_seven).toBe('done');
    expect(hasRelic('dreamLamp')).toBe(true);
    // 青芜云海边旧梦灯话题分支也随 side_seven=done 改变
  });

  it('空影机制战（分支 B）：锁血不被越级跳杀，3 锁链逐个断开后解锁血条，击败后自动清醒；靠近本体挥刀有反噬', async () => {
    const { chapter, interact } = await import('../story/chapter1');
    const { tickCh5Events, ch5Evt, ch5EventView } = await import('../story/ch5Events');
    await loadMap('ch5-market-b');
    chapter.where = 'ch5-market-b';
    const pack = await freshPackFor('ch5-market-b');
    chapter.CH05_side_greed = 'open';

    // 从菜单选动手
    interact('greedSeat');
    const cs = toChoices();
    choose('fight');
    expect(chapter.CH05_greed_fight_active).toBe(true);
    drainTalk();

    tickCh5Events(0.05, { forceAuto: true });
    const shadow = pack.find((m) => m.kind === 'talismanElder');
    const chains = pack.filter((m) => m.ch5GreedRole === 'chain');
    expect(ch5Evt.greed.on).toBe(true);
    expect(chains.length).toBe(3);
    expect(chains.every((c) => !c.dead && !c.hold)).toBe(true);
    expect(shadow.hpLock).toBe(Math.ceil(MONSTER_KINDS.talismanElder.hp * 0.68));

    // 模拟锁血期间外部强扣到极低 → tick 会拉回本阶段锁血线（而引擎 sim 内 m.hpLock 还会拦伤害本身）
    shadow.hp = 5;
    tickCh5Events(0.05, { forceAuto: true });
    expect(shadow.hp).toBeGreaterThanOrEqual(Math.ceil(MONSTER_KINDS.talismanElder.hp * 0.68));

    // 靠近贪寿客本体位置挥刀触发市规反噬
    const hpBefore = combat.hp;
    world.x = 15.8; world.z = -29.2;
    world.striking = true;
    tickCh5Events(0.05, { forceAuto: true });
    world.striking = false;
    expect(combat.hp).toBeLessThan(hpBefore);

    // 把玩家挪到安全空位，逐个击碎 3 道锁链
    world.x = 4; world.z = -20;
    shadow.hp = MONSTER_KINDS.talismanElder.hp;
    chains[0].hp = 0; chains[0].dead = true;
    tickCh5Events(0.05, { forceAuto: true });
    expect(shadow.hpLock).toBe(Math.ceil(MONSTER_KINDS.talismanElder.hp * 0.35));
    chains[1].hp = 0; chains[1].dead = true;
    tickCh5Events(0.05, { forceAuto: true });
    expect(shadow.hpLock).toBe(Math.ceil(MONSTER_KINDS.talismanElder.hp * 0.10));
    chains[2].hp = 0; chains[2].dead = true;
    tickCh5Events(0.05, { forceAuto: true });
    expect(shadow.hpLock).toBeNull();
    expect(ch5EventView().greed.chainsLeft).toBe(0);

    // 空影血量归零 → 胜利旗标立即写入 + 自动播放战后清醒链
    shadow.hp = 0; shadow.dead = true;
    tickCh5Events(0.05, { forceAuto: true });
    expect(chapter.CH05_side_greed_done).toBe(true);
    expect(chapter.CH05_seven_jar_taken).toBe(true);
    expect(chapter.CH05_greed_fight_active).toBe(false);
    expect(story.talkId).toBeTruthy();
    const txts = [];
    while (story.talkId) { txts.push(story.text); advanceTalk(); }
    expect(txts.join('\n')).toContain('等她回来吃饭');
    expect(pack.every((m) => m.dead && m.hold)).toBe(true);
  });

  it('空影战失败/中途离开自动无惩罚撤场（可再次挑战，不残留锁血怪）', async () => {
    const { chapter } = await import('../story/chapter1');
    const { tickCh5Events, ch5Evt, resetCh5EventSession } = await import('../story/ch5Events');
    await loadMap('ch5-market-b');
    chapter.where = 'ch5-market-b';
    const pack = await freshPackFor('ch5-market-b');
    playScript('ch5-greed-battle-start');
    drainTalk();
    tickCh5Events(0.05, { forceAuto: true });
    expect(ch5Evt.greed.on).toBe(true);

    // 切去别的图 → 立即撤场并复位 CH05_greed_fight_active=false
    await loadMap('ch5-market-a');
    tickCh5Events(0.05, { forceAuto: true });
    expect(chapter.CH05_greed_fight_active).toBe(false);
    expect(ch5Evt.greed.on).toBe(false);
    expect(chapter.CH05_side_greed_done).toBe(false);

    // 回来再战也能正常初始化
    await loadMap('ch5-market-b');
    chapter.where = 'ch5-market-b';
    const pack2 = await freshPackFor('ch5-market-b');
    resetCh5EventSession({ keepChapterFightFlag: true });
    playScript('ch5-greed-battle-start');
    drainTalk();
    tickCh5Events(0.05, { forceAuto: true });
    expect(ch5Evt.greed.on).toBe(true);
    expect(pack2.some((m) => m.kind === 'talismanElder' && !m.dead)).toBe(true);
  });

  it('半碗热汤名场面（17.1）与离开夜市上云海长路自动播第 18+19 节黑雾，且不再播放“第X程完”字幕与黑屏标题动效', async () => {
    const { chapter, interact, leaveMarketBToCloudroad } = await import('../story/chapter1');
    const { tickCh5Events } = await import('../story/ch5Events');
    const { storyFade } = await import('../story/storyFade');

    await loadMap('ch5-market-b');
    chapter.where = 'ch5-market-b';
    chapter.CH05_found_market = true;
    chapter.CH05_unrest_started = true;
    chapter.CH05_unrest_cleared = true;
    chapter.CH05_met_greed = true;

    interact('hotSoup');
    expect(chapter.CH05_soup_shared).toBe(true);
    drainTalk();

    // 走向云海长路出口 → 地图立即切过去
    await leaveMarketBToCloudroad();
    expect(getMapId()).toBe('ch6-cloudroad');
    expect(chapter.where).toBe('ch6-cloudroad');

    // tick 自动播第 18 节黑雾 + 第 19 节石碑对话
    tickCh5Events(0.05, { forceAuto: true });
    expect(chapter.CH05_leave_epilogue_played).toBe(true);
    expect(chapter.CH05_blackfog_seen).toBe(true);
    const txts = [];
    while (story.talkId) { txts.push(story.text); advanceTalk(); }
    const all = txts.join('\n');
    expect(all).not.toContain('第五程 · 云海夜市 完');
    expect(all).toContain('莫要替谁应名');

    // 不再触发“第五程完”黑屏标题遮罩
    await tickFor(1.5);
    expect(storyFade.text || '').not.toContain('第五程 · 云海夜市 完');
    expect(storyFade.kind || '').toBe('');

    // 重进 ch6-cloudroad 不会重播落幕
    tickCh5Events(0.05, { forceAuto: true });
    expect(story.talkId).toBeFalsy();
  });

  it('14 套用户专属立绘与头像已到货接线：立牌默认全用专属图（不再用占位），头像文件全部存在，道人过场立牌站位合法', async () => {
    const { CH5_CUSTOM_STAND_META } = await import('../maps/ch5NpcData');
    const { SPEAKERS } = await import('../story/script');
    const keys13 = ['nightTeaKeeper', 'lampMother', 'roadPorter', 'pactScribe', 'teaGrannyA', 'suiWanderer', 'lanternWeaver', 'emptyStallLady', 'lampMender', 'paperKiteMan', 'marketWatchman', 'roadSeller', 'foodElder'];
    for (const k of keys13) {
      expect(CH5_CUSTOM_STAND_META[k]).toBeTruthy();
      expect(fs.existsSync(`public/portraits/${k}/${k}-stand.png`)).toBe(true);
      expect(fs.existsSync(`public/portraits/${k}/${k}.jpg`)).toBe(true);
      // 立牌列表默认返回专属立牌（无 flags 覆盖即生效）
      const mod = await import(
        k === 'nightTeaKeeper' || k === 'lampMother' || k === 'roadPorter' ? '../maps/ch5-nightroad/layout.js'
          : ['lampMender', 'paperKiteMan', 'marketWatchman', 'roadSeller', 'foodElder'].includes(k) ? '../maps/ch5-market-b/layout.js'
            : '../maps/ch5-market-a/layout.js'
      );
      const mapId = k === 'nightTeaKeeper' || k === 'lampMother' || k === 'roadPorter' ? 'ch5-nightroad'
        : ['lampMender', 'paperKiteMan', 'marketWatchman', 'roadSeller', 'foodElder'].includes(k) ? 'ch5-market-b' : 'ch5-market-a';
      const stands = getCh5NpcStands(mapId, mod, {});
      const st = stands.find((x) => x.assetKey === k);
      expect(st, `${k} 立牌不存在`).toBeTruthy();
      expect(st.url).toContain(`/portraits/${k}/${k}-stand.png`);
      expect(st.portrait).toContain(`/portraits/${k}/${k}.jpg`);
      // 对话头像已切到专属 jpg
      expect(SPEAKERS[k].portrait).toContain(`/portraits/${k}/${k}.jpg`);
    }
    // 道人头像与立绘
    expect(SPEAKERS.daozhi.portrait).toContain('/portraits/daozhi/daozhi.jpg');
    expect(fs.existsSync('public/portraits/daozhi/daozhi-stand.png')).toBe(true);
    const NL = await import('../maps/ch5-nightroad/layout.js');
    const NH = await import('../maps/ch5-nightroad/heightfield.js');
    const NO = await import('../maps/ch5-nightroad/obstacles.js');
    const dStands = getCh5NpcStands('ch5-nightroad', NL, { daozhiPresent: true, daozhiPos: { x: 13.0, z: 94.5, yaw: 0 } });
    const ds = dStands.find((x) => x.assetKey === 'daozhi');
    expect(ds).toBeTruthy();
    expect(ds.url).toContain('/portraits/daozhi/daozhi-stand.png');
    const r = NO.resolvePlayerObstacles(ds.x, ds.z);
    expect(Math.hypot(r.x - ds.x, r.z - ds.z)).toBeLessThan(0.05);
    expect(NH.edgeOver(ds.x, ds.z)).toBeLessThan(-0.45);
    // 不传 daozhiPresent 时道人不常驻街上（对话结束即消失）
    const normalStands = getCh5NpcStands('ch5-nightroad', NL, {});
    expect(normalStands.some((x) => x.assetKey === 'daozhi')).toBe(false);
  });

  it('道人御剑接引完整实装：非 drill 首次进入夜路立起专属道人立牌（结束即撤），台词含七日封关定局仙印且道人头像为 daozhi.jpg', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    ss.closeTalkForce(); ss.resetStory();
    ch1.chapter.where = 'ch4-tingfeng';
    ch1.chapter.askDown = true;
    ch1.chapter.CH05_escort_met = false;
    await ch1.leaveTingfengToNightroad();
    expect(ch1.chapter.ch5DaozhiPresent).toBe(true);
    const { getCh5NpcStands: gs } = await import('../maps/ch5NpcData');
    const NL = await import('../maps/ch5-nightroad/layout.js');
    const stands = gs('ch5-nightroad', NL, { daozhiPresent: true, daozhiPos: ch1.chapter.ch5DaozhiPos });
    expect(stands.some((s) => s.assetKey === 'daozhi' && s.url.includes('daozhi-stand.png'))).toBe(true);

    const daoLines = [];
    const allTexts = [];
    let guard = 0;
    while (ss.story.talkId && guard++ < 40) {
      allTexts.push(ss.currentLine()?.text || '');
      if (ss.story.speaker === '天都观执事道人') {
        const row = ss.story.queue.length ? null : null;
        daoLines.push(ss.story.portrait);
      }
      ss.advanceTalk();
    }
    expect(ss.story.talkId).toBe(''); // 测试后已自然播完
    expect(ch1.chapter.ch5DaozhiPresent).toBe(false); // after 回调撤下立牌
    expect(allTexts.length).toBeGreaterThan(15);
    const all = allTexts.join('\n');
    for (const kw of ['御', '灯市', '定局仙印', '坐实不可更易', '封关', '固魂丹', '只固不补']) expect(all).toContain(kw);
    expect(all).not.toContain('下山');
    expect(daoLines.length).toBeGreaterThan(3);
    expect(daoLines.every((p) => p.includes('/portraits/daozhi/daozhi.jpg'))).toBe(true);
  });

  it('6 位新 NPC 聊天赠礼（新版奖励：3 份永久攻防奇物 + 高档补给，无小回血丹无驱雾散）全链防刷与属性真实生效', async () => {
    const { chapter, interact } = await import('../story/chapter1');
    const { combat, usePermanentItem } = await import('../stores/combatStore');
    const { relicCount } = await import('../story/relics');
    const { playScript, checkScript } = await import('../story/script');

    // 保存 combat 状态快照，测试后完整恢复，绝不影响其他测试
    const saved = {
      pots: { ...combat.pots },
      permanent: { ...combat.permanent },
      permanentPots: { ...combat.permanentPots },
      buffPots: { ...combat.buffPots },
      quickPot: combat.quickPot,
    };

    try {
      await loadMap('ch5-nightroad');
      chapter.where = 'ch5-nightroad';

      // —— 秦伯：固元散（永久防御 +1）。先推辞再领，领后重播零副作用 ——
      interact('nightTeaKeeper');
      let cs = toChoices();
      expect(cs.length).toBe(3);
      expect(cs.some((c) => c.id === 'take')).toBe(true);
      const beforeDef = combat.permanent.def || 0;
      const ppGuard0 = combat.permanentPots.guardPowder || 0;
      choose('byeNew'); // 推辞
      drainTalk();
      expect(chapter.CH05_gift_tea_keeper).toBe(false);
      expect(combat.permanentPots.guardPowder || 0).toBe(ppGuard0);

      interact('nightTeaKeeper');
      cs = toChoices();
      choose('take');
      expect(chapter.CH05_gift_tea_keeper).toBe(true);
      expect(combat.permanentPots.guardPowder).toBe(ppGuard0 + 1);
      drainTalk();

      // 关键：只关对话框、不调会重置旗标的 resetStory，验证引擎级幂等
      closeTalkForce();
      playScript('ch5-gift-tea-take');
      expect(story.talkId).toBeFalsy();
      expect(combat.permanentPots.guardPowder).toBe(ppGuard0 + 1);

      // 再点 NPC：不再有收下按钮
      interact('nightTeaKeeper');
      cs = toChoices();
      expect(cs.some((c) => c.id === 'take')).toBe(false);
      choose('byeOld');
      drainTalk();

      // —— 其余 5 位批量验证 ——
      const cases = [
        { id: 'roadPorter', map: 'ch5-nightroad', flag: 'CH05_gift_porter', takeId: 'ch5-gift-porter-take', kind: 'permPots', expectAdd: { edgeSand: 1 } },
        { id: 'suiWanderer', map: 'ch5-market-a', flag: 'CH05_gift_wanderer', takeId: 'ch5-gift-wanderer-take', kind: 'permPots', expectAdd: { edgeSand: 1 } },
        { id: 'teaGrannyA', map: 'ch5-market-a', flag: 'CH05_gift_tea_a', takeId: 'ch5-gift-tea-a-take', kind: 'pots', expectAdd: { mpBig: 2 } },
        { id: 'lanternWeaver', map: 'ch5-market-a', flag: 'CH05_gift_lantern_weaver', takeId: 'ch5-gift-lantern-take', kind: 'buffPots', expectAdd: { atkPowder: 1, defOintment: 1 } },
        { id: 'lampMender', map: 'ch5-market-b', flag: 'CH05_gift_lamp_mender', takeId: 'ch5-gift-lamp-take', kind: 'pots', expectAdd: { hpBig: 1 } },
      ];
      const bagKey = { permPots: 'permanentPots', pots: 'pots', buffPots: 'buffPots' };
      for (const c of cases) {
        await loadMap(c.map);
        chapter.where = c.map;
        interact(c.id);
        drainTalk(); // 首次故事聊完自动停在赠礼菜单
        const mcs = toChoices();
        expect(mcs.length).toBe(3);
        expect(mcs.some((m) => m.id === 'take')).toBe(true);

        const field = bagKey[c.kind];
        const before = { ...combat[field] };
        const hpSmallBefore = combat.pots.hp || 0; // 低档小回血丹不应被发放
        const mistBefore = relicCount('mistPack');
        choose('take');
        expect(chapter[c.flag]).toBe(true);
        for (const [pid, n] of Object.entries(c.expectAdd)) {
          expect(combat[field][pid] || 0).toBe((before[pid] || 0) + n);
        }
        expect(combat.pots.hp || 0).toBe(hpSmallBefore);
        expect(relicCount('mistPack')).toBe(mistBefore);
        drainTalk();

        // 引擎级重播幂等
        closeTalkForce();
        playScript(c.takeId);
        expect(story.talkId).toBeFalsy();
        for (const [pid, n] of Object.entries(c.expectAdd)) expect(combat[field][pid] || 0).toBe((before[pid] || 0) + n);

        // 已领后再点只播闲聊、无 take 菜单
        interact(c.id);
        let g2 = 0;
        while (story.talkId && g2++ < 40) {
          if (story.choices) { expect(story.choices.some((x) => x.id === 'take')).toBe(false); break; }
          advanceTalk();
        }
        closeTalkForce();
      }

      // —— 永久属性服用后真实生效：两包砺锋砂 +4 攻、一包固元散 +1 防（均在 cap 5 内）——
      const atkBefore = combat.permanent.atk || 0;
      expect(usePermanentItem('edgeSand')).toBe(true);
      expect(usePermanentItem('edgeSand')).toBe(true);
      expect(usePermanentItem('guardPowder')).toBe(true);
      expect(combat.permanent.atk).toBe(atkBefore + 4);
      expect(combat.permanent.def).toBe(beforeDef + 1);

      // 存档持久化旗标
      const { snapshotChapter, applyChapter } = await import('../story/chapter1');
      const snap = snapshotChapter();
      applyChapter(snap, 'ch5-market-a', {});
      expect(chapter.CH05_gift_tea_keeper).toBe(true);
      expect(chapter.CH05_gift_lamp_mender).toBe(true);

      // 校验器拦截非法发放字段
      expect(checkScript()).toEqual([]);
      expect(checkScript({ lines: [{ id: 't1', scene: 's', kind: 'say', speaker: 'xiaowu', text: 'x', permPots: { edgeSand: 5 } }] }).length).toBeGreaterThan(0);
      expect(checkScript({ lines: [{ id: 't2', scene: 's', kind: 'say', speaker: 'xiaowu', text: 'x', buffPots: { noSuch: 1 } }] }).length).toBeGreaterThan(0);
    } finally {
      combat.pots = saved.pots;
      combat.permanent = saved.permanent;
      combat.permanentPots = saved.permanentPots;
      combat.buffPots = saved.buffPots;
      combat.quickPot = saved.quickPot;
    }
  });
});
