import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RELICS, RELIC_ORDER, MATS, giveRelic, hasRelic, takeRelic, giveMat, matCount, resetRelics, tryCraft, relicCount } from '../story/relics';
import { canSprinkle, sprinkle } from '../story/mist';
import { combat } from '../stores/combatStore';
import { ACCESSORIES } from '../stores/itemDefs';
import { MONSTER_KINDS } from '../monsters/kinds';
import { world } from '../stores/combatStore';
import { checkScript } from '../story/script';

const ROOT = process.cwd();

afterEach(() => {
  world.mistClear = 0;
  resetRelics();
  combat.pots.mp = 0;
});

describe('剧情道具分批优化：合成断链、重采、撒雾防误耗与死项清理', () => {
  it('30 个保留剧情道具全部有合法 prop-* PNG 图且文件真实存在；3 个纯死定义已删除', () => {
    expect(Object.keys(RELICS)).toHaveLength(30);
    expect(RELIC_ORDER).toHaveLength(30);
    for (const dead of ['blade', 'luBond', 'moBond']) {
      expect(RELICS[dead]).toBeUndefined();
    }
    expect(RELICS.page).toBeTruthy();
    // 刻意不入包的耳坠与酒葫芦保留定义供台词 marks 白名单校验
    expect(RELICS.earring).toBeTruthy();
    expect(RELICS.gourd).toBeTruthy();
    for (const item of Object.values(RELICS)) {
      expect(item.plate, item.id).toMatch(/^\/props\/ui\/prop-[\w-]+\.png$/);
      expect(fs.existsSync(path.join(ROOT, 'public', item.plate)), item.plate).toBe(true);
    }
  });

  it('5 个永远用不到的死材料从 MATS 与怪物 storyDrop 全部移除，磷粉保留掉落与撒雾', () => {
    for (const m of ['straw', 'ash', 'vine', 'core', 'shell']) {
      expect(MATS[m], m).toBeUndefined();
    }
    expect(MATS.phosphor).toBeTruthy();
    for (const spec of Object.values(MONSTER_KINDS)) {
      const drops = Object.keys(spec.storyDrop || {});
      for (const bad of ['straw', 'ash', 'vine', 'core', 'shell']) {
        expect(drops).not.toContain(bad);
      }
    }
    expect(MONSTER_KINDS.woodborer.storyDrop.phosphor).toBeGreaterThan(0);
  });

  it('mp-dew 合成真正发放清心露到 combat.pots.mp，其余普通配方正常扣料产出', () => {
    resetRelics();
    combat.pots.mp = 0;
    giveMat('pineNeedle', 1);
    giveMat('water', 1);
    const r = tryCraft('mp-dew');
    expect(r).toBeTruthy();
    expect(combat.pots.mp).toBe(1);
    expect(matCount('pineNeedle')).toBe(0);
    expect(matCount('water')).toBe(0);
    // 材料不够不扣料不发药
    expect(tryCraft('mp-dew')).toBe(false);
    expect(combat.pots.mp).toBe(1);

    giveRelic('plantain');
    giveRelic('mushroom');
    expect(tryCraft('mist-herb')).toBeTruthy();
    expect(relicCount('mistPack')).toBe(1);

    giveRelic('mushroom');
    giveMat('miteSac', 1);
    expect(tryCraft('mist-mite')).toBeTruthy();
    expect(relicCount('mistPack')).toBe(2);

    giveMat('wetMoss', 1); giveMat('water', 1);
    expect(tryCraft('moss-water')).toBeTruthy();
    expect(matCount('mossWater')).toBe(1);

    giveMat('cloth', 1); giveMat('halfRation', 1);
    expect(tryCraft('ration')).toBeTruthy();
    expect(matCount('packedRation')).toBe(1);
  });

  it('车前草与雨蘑菇用掉后可重采，不再被 chapter.picked 永久锁死（含旧档 picked=true 兼容）', async () => {
    const { chapter, spots, interact, resetChapterForTests } = await import('../story/chapter1');
    const { story, advanceTalk, closeTalkForce } = await import('../story/storyStore');
    resetChapterForTests();
    closeTalkForce();
    resetRelics();

    chapter.where = 'yudao-east';
    // 模拟旧档曾采过 picked.plantain=true，但背包里没有草：依然能采
    chapter.picked.plantain = true;
    expect(spots().some((s) => s.id === 'plantain')).toBe(true);
    interact('plantain');
    expect(hasRelic('plantain')).toBe(true);
    while (story.talkId) advanceTalk();
    // 包里有一棵草时不再重复采（热点隐藏、点击不弹对话）
    expect(spots().some((s) => s.id === 'plantain')).toBe(false);
    interact('plantain');
    expect(story.talkId).toBeFalsy();

    // 用掉草（合成驱雾散或手动 takeRelic 模拟消耗）：热点立即恢复可采
    giveRelic('mushroom');
    expect(tryCraft('mist-herb')).toBeTruthy();
    expect(hasRelic('plantain')).toBe(false);
    expect(spots().some((s) => s.id === 'plantain')).toBe(true);
    interact('plantain');
    expect(hasRelic('plantain')).toBe(true);
    while (story.talkId) advanceTalk();
    closeTalkForce();
    resetChapterForTests();
  });

  it('撒雾防误耗：非松间石阶不扣包；清雾未散重复撒不扣第二包；正常首次撒正常生效', async () => {
    const { loadMap } = await import('../maps/registry');
    resetRelics();
    world.mistClear = 0;
    giveRelic('mistPack');
    giveRelic('mistPack');
    expect(relicCount('mistPack')).toBe(2);

    await loadMap('yudao');
    expect(canSprinkle('mistPack')).toBe(false);
    expect(sprinkle('mistPack')).toBe(false);
    expect(relicCount('mistPack')).toBe(2); // 非松间石阶误点不扣包

    await loadMap('songjie');
    expect(canSprinkle('mistPack')).toBe(true);
    expect(sprinkle('mistPack')).toBe(true);
    expect(relicCount('mistPack')).toBe(1);
    expect(world.mistClear).toBeGreaterThan(0);

    // 清雾还在生效时再撒：不扣第二包
    expect(canSprinkle('mistPack')).toBe(false);
    expect(sprinkle('mistPack')).toBe(false);
    expect(relicCount('mistPack')).toBe(1);

    // 松脂块同样防误耗且能正常撒掉
    expect(takeRelic('mistPack')).toBe(true);
    giveRelic('resin');
    world.mistClear = 0;
    expect(sprinkle('resin')).toBe(true);
    expect(hasRelic('resin')).toBe(false); // 松脂被用掉
    world.mistClear = 0;
    await loadMap('yudao');
  });

  it('旧梦灯改名与配饰区分；纪念物有专属 keepsake 文案且无章节字样', () => {
    expect(RELICS.dreamLamp.name).toBe('掌灯婆婆的旧梦灯');
    expect(ACCESSORIES.oldDreamLamp.name).not.toBe(RELICS.dreamLamp.name);
    for (const id of ['gleam', 'wulaiManual', 'hunger', 'rubbing', 'mark', 'score', 'roster', 'oldSewingKit', 'soulPill']) {
      expect(RELICS[id].keepsake, id).toBeTruthy();
      expect(RELICS[id].keepsake).not.toMatch(/第[一二三四五六七八九十]+程/);
    }
  });

  it('第六程抽出名册副页剧情实际发放 page 入包，剧本 checkScript 全通过', async () => {
    const { playScript } = await import('../story/script');
    const { resetStory, advanceTalk } = await import('../story/storyStore');
    resetStory();
    resetRelics();
    expect(checkScript()).toEqual([]);
    playScript('ch6-paper-sheet');
    expect(hasRelic('page')).toBe(true);
    while (true) {
      const st = (await import('../story/storyStore')).story;
      if (!st.talkId) break;
      if (st.choices) break;
      advanceTalk();
    }
    resetStory();
  });

  it('第十程结局 2 演完还针后背包 needle 被收走；结局 1 不涉及还针则保留', async () => {
    const { story, advanceTalk, closeTalkForce, resetStory } = await import('../story/storyStore');
    const { chapter, resetChapterForTests } = await import('../story/chapter1');
    const { enterMap } = await import('../maps/registry');
    const { ch10ResetBridge } = await import('../story/ch10Bridge');
    const m10 = await import('../story/chapter10');

    async function runEnding(routeKey, nightChoice, qingAnswer) {
      resetStory();
      closeTalkForce();
      resetChapterForTests();
      resetRelics();
      ch10ResetBridge();
      m10.resetCh10Session();
      await enterMap('ch10-gate');
      Object.assign(chapter, {
        CH09_route_key: routeKey,
        CH09_night_choice: nightChoice,
        CH09_qingwu_answer: qingAnswer,
        CH09_choice_via: 'chosen',
        CH09_gourd_branch: 'taken',
        CH09_dawn: true,
      });
      giveRelic('needle');
      expect(hasRelic('needle')).toBe(true);
      m10.enterCh10Scene({ drill: false });
      for (let i = 0; i < 30000; i++) {
        if (i % 5 === 0) await new Promise((r) => setTimeout(r, 1));
        if (story.talkId) advanceTalk();
        m10.tickCh10(0.05, { drill: false });
        const l = m10.readCh10State().light;
        if (l && i % 4 === 0) m10.doCh10LightAction();
        if (m10.readCh10State().settlement || (chapter.CH10_ending_complete && !m10.readCh10State().running && !m10.readCh10State().light)) {
          for (let k = 0; k < 200 && story.talkId && !story.choices; k++) advanceTalk();
          return;
        }
      }
      throw new Error('第十章跑结局超时');
    }

    await runEnding('ending2', 'ask_qingwu', 'hold');
    expect(chapter.CH10_ending_key).toBe('ending2');
    expect(hasRelic('needle')).toBe(false); // 已还给青芜，背包不再残留

    await runEnding('ending1', 'luchen', '');
    expect(hasRelic('needle')).toBe(true); // 结局 1 未写还针，针仍收在包里

    closeTalkForce();
    resetStory();
    m10.resetCh10Session();
    resetChapterForTests();
    resetRelics();
  }, 60000);
});
