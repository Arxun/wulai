import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MAP_SUPPLY_CHESTS, MAP_GROUND_SUPPLIES } from '../maps/kit/supplyBoostData';
import { checkScript } from '../story/script';

async function resetWorldOnMap(mapId) {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  const { resetCombat, world } = await import('../stores/combatStore');
  resetCombat();
  world.paused = false;
  world.lock = false;
  const ch1 = await import('../story/chapter1');
  const reg = await import('../maps/registry');
  await reg.enterMap(mapId);
  ch1.chapter.where = mapId;
  ch1.chapter.picked = {};
  return ch1;
}

afterEach(async () => {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  const { world } = await import('../stores/combatStore');
  world.paused = false;
  const { applyRelics } = await import('../story/relics');
  applyRelics({});
  const { resetSkillLearnToast } = await import('../ui/skillLearnToastStore');
  resetSkillLearnToast();
});

describe('中后期补给补强、秘方合药、技能只显示已习得与习得炫彩横幅', () => {
  it('新增 40 个路边宝箱与 80 处地面药品补给覆盖第 4~9 章 20 张图，点位不卡碰撞、不压门牌、含药与增益药', async () => {
    expect(MAP_SUPPLY_CHESTS).toHaveLength(40);
    expect(MAP_GROUND_SUPPLIES).toHaveLength(80);
    for (const c of MAP_SUPPLY_CHESTS) {
      expect(Object.keys(c.loot.potions || {}).length).toBeGreaterThan(0);
      expect(Object.keys(c.loot.buffs || {}).length).toBeGreaterThan(0);
    }
    expect(MAP_SUPPLY_CHESTS.filter((c) => c.perm)).toHaveLength(11); // 原 8 个奇物箱 + 6~9 章新增 3 个固元散箱

    const { LINKS } = await import('../maps/links');
    const { gateInside } = await import('../maps/MapGate');
    const reg = await import('../maps/registry');
    const ch1 = await import('../story/chapter1');

    for (const mapId of [...new Set(MAP_SUPPLY_CHESTS.map((c) => c.mapId))]) {
      await resetWorldOnMap(mapId);
      ch1.chapter.where = mapId;
      const desc = reg.loadedMap();
      const base = ch1.spots().filter((s) => !String(s.id).startsWith('msChest_') && !String(s.id).startsWith('wnNpc'));
      for (const c of MAP_SUPPLY_CHESTS.filter((x) => x.mapId === mapId)) {
        const r = desc.resolvePlayerObstacles(c.x, c.z, { ignoreSu7: true });
        expect(r.hit || Math.hypot(r.x - c.x, r.z - c.z) > 0.05, `${c.id} 卡碰撞`).toBeFalsy();
        for (const g of LINKS[mapId]?.leave || []) {
          expect(gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, c.x, c.z), `${c.id} 压门牌`).toBe(false);
        }
        for (const b of base) {
          expect(Math.hypot(c.x - b.x, c.z - b.z), `${c.id} 距主线热点 ${b.id} 太近`).toBeGreaterThanOrEqual(3.0);
        }
      }
      // 热点在 spots() 注册且优先级不抢主线
      for (const c of MAP_SUPPLY_CHESTS.filter((x) => x.mapId === mapId)) {
        expect(ch1.spots().some((s) => s.id === c.id)).toBe(true);
      }
      for (const g of MAP_GROUND_SUPPLIES.filter((x) => x.mapId === mapId)) {
        const r = desc.resolvePlayerObstacles(g.x, g.z, { ignoreSu7: true });
        expect(r.hit || Math.hypot(r.x - g.x, r.z - g.z) > 0.05, `${g.id} 地面药点卡碰撞`).toBeFalsy();
      }
    }
  }, 90000);

  it('新路边宝箱开启后发放药品/增益药/永久奇物或折算奖励，写 picked 防重复开', async () => {
    const cfg = MAP_SUPPLY_CHESTS.find((c) => c.perm) || MAP_SUPPLY_CHESTS[0];
    const ch1 = await resetWorldOnMap(cfg.mapId);
    const { combat } = await import('../stores/combatStore');
    const hpBefore = Object.values(combat.pots).reduce((a, b) => a + (b || 0), 0);
    const buffBefore = Object.values(combat.buffPots || {}).reduce((a, b) => a + (b || 0), 0);

    ch1.interact(cfg.id);
    expect(ch1.chapter.picked[cfg.flag]).toBe(true);
    expect(Object.values(combat.pots).reduce((a, b) => a + (b || 0), 0)).toBeGreaterThan(hpBefore);
    expect(Object.values(combat.buffPots || {}).reduce((a, b) => a + (b || 0), 0)).toBeGreaterThan(buffBefore);
    expect(ch1.spots().some((s) => s.id === cfg.id)).toBe(false);

    const afterPots = JSON.stringify(combat.pots);
    ch1.interact(cfg.id);
    expect(JSON.stringify(combat.pots)).toBe(afterPots);
  }, 40000);

  it('第 6 章茶寮主线自动串联老道秘方剧情：播完才解锁低升高级合成，扣丹药正确；老道处也可补学', async () => {
    const ch1 = await resetWorldOnMap('ch6-inner');
    const { combat, POTIONS } = await import('../stores/combatStore');
    const { readyRecipes, tryCraft, isAlchemyUnlocked, bindAlchemyUnlock } = await import('../story/relics');
    const { story, advanceTalk } = await import('../story/storyStore');
    bindAlchemyUnlock(() => ch1.chapter.ch6AlchemyLearned === true);

    ch1.chapter.ch6MetLuchen = false;
    ch1.chapter.ch6AlchemyLearned = false;

    // 未学秘方：不可见也不可合成
    expect(isAlchemyUnlocked()).toBe(false);
    expect(readyRecipes().some((r) => r.requiresAlchemy)).toBe(false);
    const { RECIPES: ALL_R } = await import('../story/relics');
    expect(ALL_R.filter((r) => !r.requiresAlchemy || isAlchemyUnlocked()).some((r) => r.requiresAlchemy)).toBe(false);
    combat.pots.hp = 10;
    expect(tryCraft('alch-hp-mid')).toBe(false);
    expect(combat.pots.hp).toBe(10);

    // 触发茶寮主线：先播秘方教学链
    ch1.interact('ch6Luchen');
    expect(story.talkId).toBeTruthy();
    expect(story.text).toContain('茶寮里炭炉正旺');
    // 秘方剧情未播完前不能解锁
    expect(ch1.chapter.ch6AlchemyLearned).toBe(false);

    // 翻完秘方 11 句 → 应自动接陆沉主线首句，且此时秘方旗标已 true
    let guard = 0;
    while (story.talkId && guard++ < 20 && ch1.chapter.ch6AlchemyLearned !== true) advanceTalk();
    expect(ch1.chapter.ch6AlchemyLearned).toBe(true);
    // 继续播的是陆沉主线（接下来自动接茶/名册段）
    expect(story.talkId).toBeTruthy();
    while (story.talkId && guard++ < 120) advanceTalk();
    expect(ch1.chapter.ch6MetLuchen).toBe(true);
    expect(checkScript()).toEqual([]);

    // 学会后配方展示且能低升高级
    expect(isAlchemyUnlocked()).toBe(true);
    const { RECIPES } = await import('../story/relics');
    expect(RECIPES.filter((r) => !r.requiresAlchemy || isAlchemyUnlocked()).filter((r) => r.requiresAlchemy)).toHaveLength(3);
    combat.pots.hp = 5;
    combat.pots.hpMid = 0;
    expect(tryCraft('alch-hp-mid')).toBeTruthy();
    expect(combat.pots.hp).toBe(2);
    expect(combat.pots.hpMid).toBe(1);

    // 丹药不够时不能合
    combat.pots.mp = 1;
    expect(tryCraft('alch-mp-big')).toBe(false);

    // 存档白名单往返保存恢复
    const snap = ch1.snapshotChapter();
    expect(snap.ch6AlchemyLearned).toBe(true);
    ch1.chapter.ch6AlchemyLearned = false;
    ch1.applyChapter(snap, 'ch6-inner', {});
    expect(ch1.chapter.ch6AlchemyLearned).toBe(true);

    // 老道 NPC 补学入口：清旗标后找茶寮老道任意点位交互播秘方链，播完学会
    ch1.chapter.ch6AlchemyLearned = false;
    const { WORLD_EXTRA_NPCS } = await import('../maps/worldExtraNpcData');
    const { handleWorldExtraNpcInteract } = await import('../story/worldExtraNpcRuntime');
    const elderNpc = WORLD_EXTRA_NPCS.find((n) => n.spotId === 'wnNpc065'); // 内院茶寮老道专属点位
    ch1.chapter.where = elderNpc.mapId;
    expect(handleWorldExtraNpcInteract(elderNpc.spotId, ch1.chapter)).toBe(true);
    expect(story.text).toContain('茶寮里炭炉正旺');
    guard = 0;
    while (story.talkId && guard++ < 30) advanceTalk();
    expect(ch1.chapter.ch6AlchemyLearned).toBe(true);
    void POTIONS;
  }, 40000);

  it('未习得技能在 Esc 技能页完全不渲染名称，习得后才出现', async () => {
    const SkillBindScreen = (await import('../ui/SkillBindScreen')).default;
    const { combat } = await import('../stores/combatStore');
    const { applyRelics } = await import('../story/relics');

    combat.level = 1;
    applyRelics({});
    const htmlLv1 = renderToStaticMarkup(createElement(SkillBindScreen, { pc: true }));
    expect(htmlLv1).toContain('普攻');
    expect(htmlLv1).not.toContain('崩击'); // 未开宝箱拿《崩山诀》不展示
    expect(htmlLv1).not.toContain('回旋斩');
    expect(htmlLv1).not.toContain('金刚护体'); // Lv.1 未达 Lv.10 内功不展示

    // 学会崩山诀 + 等级升到 11 后：对应技能出现
    applyRelics({ skillBeng: 1 });
    combat.level = 11;
    const htmlLv11 = renderToStaticMarkup(createElement(SkillBindScreen, { pc: true }));
    expect(htmlLv11).toContain('崩击');
    expect(htmlLv11).toContain('金刚护体');
    expect(htmlLv11).not.toContain('回旋斩'); // 仍无回旋斩秘籍，继续不展示
  });

  it('首次获得武功秘籍弹出专属鎏金习得横幅（入队连播），重复拿不弹，读档恢复不弹', async () => {
    const { giveRelic, applyRelics } = await import('../story/relics');
    const { skillLearnState, tickSkillLearnToast, resetSkillLearnToast } = await import('../ui/skillLearnToastStore');
    resetSkillLearnToast();
    applyRelics({});

    expect(giveRelic('skillBeng')).toBe(true);
    expect(skillLearnState.current?.skillName).toBe('崩击');
    expect(giveRelic('skillBeng')).toBe(false); // 已持有不再给也不再弹
    expect(skillLearnState.queue).toHaveLength(0);

    expect(giveRelic('skillWhirl')).toBe(true);
    expect(skillLearnState.queue).toHaveLength(1); // 第二个进入队列连播不互相覆盖
    // 第一个到期后自动切到第二个「回旋斩」
    tickSkillLearnToast(10);
    expect(skillLearnState.current?.skillName).toBe('回旋斩');
    resetSkillLearnToast();

    applyRelics({ skillLie: 1 });
    expect(skillLearnState.current).toBeNull(); // 读档恢复不弹
  });

  it('PC 底部快捷栏布局为武功3+内功2+术法4；外功自定义键（如武来改成 M）实时显示在快捷栏键位上', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/scenes/game/ui/PcMartialHotbar.jsx', 'utf-8');
    expect(src).toContain('resolveBottomSlot(8)'); // 9 个技能槽统一解析
    const { BOTTOM_SLOT_DEFS } = await import('../ui/bottomBarSlots');
    expect(BOTTOM_SLOT_DEFS.slice(0, 3).map((d) => d.label)).toEqual(['武功槽 1', '武功槽 2', '武功槽 3']);
    expect(BOTTOM_SLOT_DEFS.slice(3, 5).map((d) => d.label)).toEqual(['内功槽 1', '内功槽 2']);
    expect(BOTTOM_SLOT_DEFS.slice(5, 9).map((d) => d.label)).toEqual(['术法槽 1', '术法槽 2', '术法槽 3', '术法槽 4']);
    expect(BOTTOM_SLOT_DEFS.slice(9).length).toBe(2); // 外加 2 个道具快捷位

    const { outerHotbarKeyLabel, bindExtraKey, unbindExtraKey, resetExtraKeys, getExtraKeys } = await import('../skills/keybinds');
    const prevExtras = [...(getExtraKeys().wulai || [])];
    resetExtraKeys();
    try {
      expect(outerHotbarKeyLabel('wulai')).toBe('R'); // 默认显示 R
      expect(outerHotbarKeyLabel('heavy')).toBe('K'); // 崩击默认 MouseRight 副键不抢角标，显示 K
      bindExtraKey('wulai', 'KeyM'); // 给武来改成 M
      expect(outerHotbarKeyLabel('wulai')).toBe('M'); // 快捷栏立即显示 M 而非 R
      // 术法与内功键数组本身随改键更新（前 2 内功、前 4 术法直接读键数组对应下标即可）
      unbindExtraKey('wulai', 'KeyM');
      expect(outerHotbarKeyLabel('wulai')).toBe('R'); // 解绑后恢复默认
    } finally {
      resetExtraKeys();
      for (const c of prevExtras) bindExtraKey('wulai', c);
    }
  });
});
