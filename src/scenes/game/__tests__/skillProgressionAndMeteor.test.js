import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  combat, world, resetCombat, rollPlayerHit, playerCritRateBonus, dualInnerResonanceActive, DUAL_INNER_CRIT_BONUS,
} from '../stores/combatStore';
import { MOVES } from '../../../lib/animation/combatMoves';
import { trySkill, tryWhirl, setAttackRestraint } from '../skills';
import {
  giveRelic, giveMat, giveMeteorTokens, hasRelic, resetRelics, matCount, applyMats,
  canCraftMeteorToken, craftMeteorToken, RECIPES, tryCraft, MATS,
  METEOR_TOKEN_CAP, METEOR_TOKEN_BAG_CAP, METEOR_IRON_COST,
} from '../story/relics';
import { chapter, resetChapterForTests, interact, spots, snapshotChapter } from '../story/chapter1';
import { story, resetStory, closeTalkForce, advanceTalk } from '../story/storyStore';
import { vehicle } from '../vehicles/runtime';
import { INNER_BUFF_BY_ID } from '../skills/buff/buffSkillDefs';
import { ETERU_SKILL_BY_KEY } from '../skills/eteru/eteruSkillDefs';
import { requestEteruSkill, getEteruCd, clearAllEteruRuntime } from '../skills/eteru/eteruSkillRuntime';
import { requestInnerBuff, resetInnerBuffRuntimeForTest } from '../skills/buff/buffSkillRuntime';
import { physicalUnlockStatus, innerUnlockStatus, eteruUnlockStatus } from '../skills/skillUnlocks';
import { tickSkillProgression, resetSkillProgressionRuntime, buildYinxingLearnLines, buildRuijinLearnLines, buildXieWhirlLearnLines } from '../skills/skillProgression';
import { rollMeteorIronDrop, meteorIronChanceForMap } from '../monsters/meteorDrop';
import { QI_CHEST } from '../maps/huangshan/layout';

function cleanWorldAndFlags() {
  closeTalkForce();
  resetStory();
  resetCombat();
  resetRelics();
  applyMats({});
  resetInnerBuffRuntimeForTest();
  resetSkillProgressionRuntime();
  clearAllEteruRuntime();
  setAttackRestraint(null);
  resetChapterForTests();
  world.paused = false;
  world.lock = false;
  world.move = '';
  world.swing = 0;
  world.heavy = 0;
  world.queued = false;
  vehicle.inCar = false;
  combat.dead = false;
}

beforeEach(cleanWorldAndFlags);
afterEach(cleanWorldAndFlags);

describe('三轨技能习得表（等级自动 / 宝箱秘籍 / 剧情推进）', () => {
  it('各轨道技能分配与拍板等级/秘籍/剧情条件完全一致', () => {
    expect(physicalUnlockStatus('attack').ok).toBe(true);
    expect(physicalUnlockStatus('whirl').ok).toBe(false);
    expect(physicalUnlockStatus('whirl').shortTag).toBe('剧情');
    combat.level = 5;
    expect(physicalUnlockStatus('whirl').ok).toBe(false); // 不再是等级自动，改为谢孤鸿传授
    giveRelic('skillWhirl');
    expect(physicalUnlockStatus('whirl').ok).toBe(true);
    expect(innerUnlockStatus('sharpEdge').shortTag).toBe('剧情');
    expect(eteruUnlockStatus('6').shortTag).toBe('剧情');

    expect(physicalUnlockStatus('heavy').ok).toBe(false);
    giveRelic('skillBeng');
    expect(physicalUnlockStatus('heavy').ok).toBe(true);

    expect(ETERU_SKILL_BY_KEY['1'].unlock).toMatchObject({ type: 'level', level: 2 });
    expect(ETERU_SKILL_BY_KEY['2'].unlock).toMatchObject({ type: 'level', level: 7 });
    expect(ETERU_SKILL_BY_KEY['3'].unlock).toMatchObject({ type: 'level', level: 12 });
    expect(ETERU_SKILL_BY_KEY['4'].unlock).toMatchObject({ type: 'relic', relic: 'skillLie' });
    expect(ETERU_SKILL_BY_KEY['5'].unlock).toMatchObject({ type: 'relic', relic: 'skillShuang' });
    expect(ETERU_SKILL_BY_KEY['6'].unlock).toMatchObject({ type: 'relic', relic: 'skillYinxing' });

    expect(INNER_BUFF_BY_ID.ironBody.unlock).toMatchObject({ type: 'level', level: 10 });
    expect(INNER_BUFF_BY_ID.springRenew.unlock).toMatchObject({ type: 'level', level: 15 });
    expect(INNER_BUFF_BY_ID.qiFlow.unlock).toMatchObject({ type: 'relic', relic: 'skillJuqi' });
    expect(INNER_BUFF_BY_ID.sharpEdge.unlock).toMatchObject({ type: 'relic', relic: 'skillRuijin' });
  });

  it('外功回旋斩/崩击未习得时真实放不出且不扣资源，习得后立即可放', () => {
    combat.level = 1; combat.mp = 100;
    expect(tryWhirl(world)).toBe(false);
    expect(world.move).toBe('');
    expect(combat.mp).toBe(100);
    giveRelic('skillWhirl'); // 谢孤鸿亲授后才放得出
    expect(tryWhirl(world)).toBe(true);
    expect(world.move).toBe('whirl');

    world.move = ''; world.swing = 0; world.heavy = 0; world.lock = false;
    expect(trySkill(world)).toBe(false);
    giveRelic('skillBeng');
    expect(trySkill(world)).toBe(true);
    expect(world.move).toBe('skill');
  });

  it('宝箱武功秘籍走真实开箱：崩击在山道东箱、聚气诀在黄山旧木匣，且旧档已开箱也补发秘籍', () => {
    // 1) 山道东侧宝箱 eastChest -> 崩击《崩山诀》
    expect(physicalUnlockStatus('heavy').ok).toBe(false);
    interact('eastChest');
    expect(hasRelic('skillBeng')).toBe(true);
    expect(physicalUnlockStatus('heavy').ok).toBe(true);

    // 旧档兼容：picked 已 true 但背包无秘籍时，再次互动补发
    deleteRelicForOldSaveTest('skillBeng');
    expect(hasRelic('skillBeng')).toBe(false);
    interact('eastChest');
    expect(hasRelic('skillBeng')).toBe(true);

    // 2) 黄山隐藏旧木匣 -> 聚气诀《聚气归元诀》
    chapter.where = 'huangshan';
    expect(spots().some((s) => s.id === 'huangshanQiChest' && s.x === QI_CHEST.x)).toBe(true);
    expect(innerUnlockStatus('qiFlow').ok).toBe(false);
    interact('huangshanQiChest');
    expect(hasRelic('skillJuqi')).toBe(true);
    expect(innerUnlockStatus('qiFlow').ok).toBe(true);
    expect(spots().some((s) => s.id === 'huangshanQiChest')).toBe(false); // 开过后热点消失

    // 旧档已开过 huangshanQiChest 也能补发
    chapter.picked.huangshanQiChest = true;
    applyRelicsWithoutJuqi();
    interact('huangshanQiChest');
    expect(hasRelic('skillJuqi')).toBe(true);
  });

  it('第 7 章旧更铺小柜给《裂天剑诀》解锁裂天斩；第 8 章迷宫石函通道包含《霜岚双诀》发放', () => {
    chapter.ch7ShiliuLast = true;
    chapter.where = 'ch7-street';
    expect(eteruUnlockStatus('4').ok).toBe(false);
    interact('ch7WatchChest');
    expect(hasRelic('skillLie')).toBe(true);
    expect(eteruUnlockStatus('4').ok).toBe(true);

    // 旧档已领过厚土膏但无秘籍
    applyRelicsFilter((id) => id !== 'skillLie');
    interact('ch7WatchChest');
    expect(hasRelic('skillLie')).toBe(true);

    const mazeSrc = readFileSync('src/scenes/game/maps/ch8-stele-maze/MazeDirector.jsx', 'utf8');
    expect(mazeSrc).toContain("giveRelic('skillShuang')");
    giveRelic('skillShuang');
    expect(eteruUnlockStatus('5').ok).toBe(true);
  });

  it('内功未习得时点击/快捷键均拦截并给出明确解锁提示，不扣蓝不进 CD', () => {
    combat.level = 4; combat.mp = 100;
    const r1 = requestInnerBuff('ironBody', { verbose: true, skipVisuals: true });
    expect(r1.ok).toBe(false);
    expect(r1.reason).toBe('locked');
    expect(combat.toast).toContain('Lv.10');
    expect(combat.mp).toBe(100);
    expect(combat.innerBuffCds.ironBody || 0).toBe(0);

    const r2 = requestInnerBuff('sharpEdge', { verbose: true, skipVisuals: true });
    expect(r2.ok).toBe(false);
    expect(combat.toast).toContain('谢孤鸿');
  });
});

// 测试辅助：模拟「旧档只记了开箱 flag，没有新秘籍 relic」的状态
import { applyRelics, relicSnapshot } from '../story/relics';
function deleteRelicForOldSaveTest(id) {
  applyRelicsFilter((k) => k !== id);
}
function applyRelicsFilter(keepFn) {
  const snap = relicSnapshot();
  for (const k of Object.keys(snap)) if (!keepFn(k)) delete snap[k];
  applyRelics(snap);
}
function applyRelicsWithoutJuqi() {
  applyRelicsFilter((k) => k !== 'skillJuqi');
}

describe('武来下调、陨石上调与陨星令道具闭环', () => {
  it('数值拍板：武来主段 6.5×/火坑 0.3 每跳，陨石主段 16×/灼烧 1.0 每秒共约 20×、CD 60s、耗蓝 12', () => {
    expect(MOVES.wulai.mult).toBe(6.5);
    expect(MOVES.wulai.craterMult).toBe(0.3);
    const meteor = ETERU_SKILL_BY_KEY['6'];
    expect(meteor.waves[0].mult).toBe(16);
    expect(meteor.waves[0].dot.dpsMult).toBe(1.0);
    expect(meteor.cd).toBe(60);
    expect(meteor.mp).toBe(12);
    expect(meteor.costMat).toBe('meteorToken');
    const meteorTotal = meteor.waves[0].mult + meteor.waves[0].dot.dpsMult * meteor.waves[0].dot.duration;
    const wulaiTotal = MOVES.wulai.mult + MOVES.wulai.craterMult * (MOVES.wulai.craterLife / MOVES.wulai.craterTick);
    expect(meteorTotal).toBe(20);
    expect(wulaiTotal).toBeCloseTo(9.5, 5);
    expect(meteorTotal).toBeGreaterThan(wulaiTotal * 2);
  });

  it('陨石释放必须消耗 1 枚陨星令：无令拦截不扣蓝不进 CD，有令释放扣令扣蓝进 60s CD', () => {
    combat.level = 20;
    giveRelic('skillYinxing');
    combat.mp = 100;
    world.x = 0; world.z = 0; world.yaw = 0;

    const noToken = requestEteruSkill('6', { skipVisuals: true, checkRestraint: false });
    expect(noToken.ok).toBe(false);
    expect(noToken.noToken).toBe(true);
    expect(combat.toast).toContain('陨星残铁');
    expect(combat.mp).toBe(100);
    expect(getEteruCd('6')).toBe(0);

    giveMat('meteorToken', 2);
    const ok = requestEteruSkill('6', { skipVisuals: true, checkRestraint: false });
    expect(ok.ok).toBe(true);
    expect(matCount('meteorToken')).toBe(1); // 烧掉 1 枚
    expect(combat.mp).toBe(88); // 耗蓝 12
    expect(getEteruCd('6')).toBeCloseTo(60, 5);
  });

  it('双上限：背包合成上限 10 枚（满 10 禁合不吞料），全局游戏最大上限 15 枚（特殊赠礼可破 10 不破 15）', () => {
    expect(METEOR_TOKEN_BAG_CAP).toBe(10);
    expect(METEOR_TOKEN_CAP).toBe(15);
    expect(METEOR_IRON_COST).toBe(2);

    // 1) 日常合成从 0 合到 10 即达背包上限，第 11 枚合不出且不扣残铁
    giveMat('meteorIron', 40);
    expect(craftMeteorToken()).toBe(true); // 1 枚
    expect(matCount('meteorIron')).toBe(38);
    expect(matCount('meteorToken')).toBe(1);
    giveMeteorTokens(8); // 赠礼到 9 枚（未超背包线）
    expect(matCount('meteorToken')).toBe(9);
    expect(craftMeteorToken()).toBe(true); // 第 10 枚可合
    expect(matCount('meteorToken')).toBe(10);

    const ironAtTen = matCount('meteorIron');
    expect(canCraftMeteorToken().ok).toBe(false);
    expect(canCraftMeteorToken().reason).toContain('10');
    expect(craftMeteorToken()).toBe(false);
    expect(tryCraft('meteor-token')).toBe(false); // RECIPES 通用合成同样卡 10
    expect(matCount('meteorIron')).toBe(ironAtTen);
    expect(matCount('meteorToken')).toBe(10);

    // 2) 特殊赠礼可突破背包 10 这条线，但绝不能超过全局最大 15
    expect(giveMeteorTokens(2)).toBe(2); // 10 -> 12
    expect(matCount('meteorToken')).toBe(12);
    expect(canCraftMeteorToken().ok).toBe(false); // 12 > 10 依然不让合成
    expect(craftMeteorToken()).toBe(false);
    expect(matCount('meteorIron')).toBe(ironAtTen);
    expect(giveMeteorTokens(10)).toBe(3); // 12 -> 15 封顶（只进 3 枚）
    expect(matCount('meteorToken')).toBe(15);
    expect(giveMeteorTokens(1)).toBe(0);
    giveMat('meteorToken', 10);
    expect(matCount('meteorToken')).toBe(15);

    // 3) 读档恢复夹在全局最大 15 以内
    applyMats({ meteorToken: 999, meteorIron: 5 });
    expect(matCount('meteorToken')).toBe(15);

    // 4) 残铁不够 2 枚不可合（背包未满时）
    applyMats({ meteorIron: 1, meteorToken: 3 });
    expect(canCraftMeteorToken().ok).toBe(false);
    expect(craftMeteorToken()).toBe(false);
    expect(matCount('meteorIron')).toBe(1);

    // 5) 配方走纯残铁、不依赖前期松针，配方容量即背包上限 10
    const recipe = RECIPES.find((r) => r.id === 'meteor-token');
    expect(recipe.mats).toEqual({ meteorIron: 2 });
    expect(recipe.outCap).toBe(10);
    expect(recipe.mats.pineNeedle).toBeUndefined();
    expect(MATS.meteorIron.name).toBe('陨星残铁');
    expect(MATS.meteorToken.name).toBe('陨星令');
    expect(MATS.meteorToken.cap).toBe(15);
  });

  it('陨星残铁掉率压低（黄山 15%、普通图 8%），全图可掉但 Boss 不掉，直接进材料背包', () => {
    expect(meteorIronChanceForMap('huangshan')).toBe(0.15);
    expect(meteorIronChanceForMap('ch7-street')).toBe(0.08);
    applyMats({});
    const gotCommon = rollMeteorIronDrop({ kind: 'pebble' }, { boss: false }, () => 0.05, 'ch6-outer');
    expect(gotCommon).toBe(true);
    expect(matCount('meteorIron')).toBe(1);

    const gotBoss = rollMeteorIronDrop({ kind: 'lord', bossAi: 'ch8Lord' }, { boss: true }, () => 0, 'huangshan');
    expect(gotBoss).toBe(false);
    expect(matCount('meteorIron')).toBe(1);

    // 黄山 15% 在随机数 0.10 时中，普通图 8% 在 0.10 时不中
    applyMats({});
    expect(rollMeteorIronDrop({ kind: 'fox' }, {}, () => 0.1, 'huangshan')).toBe(true);
    expect(rollMeteorIronDrop({ kind: 'fox' }, {}, () => 0.1, 'songjie')).toBe(false);
    expect(matCount('meteorIron')).toBe(1);
  });
});

describe('金刚护体 + 锐金诀同开：暴击率 +10%', () => {
  it('单开任一不加暴击，双开同时生效时 +10% 且对所有走 rollPlayerHit 的攻击生效，撤掉即恢复', () => {
    resetCombat();
    expect(dualInnerResonanceActive({})).toBe(false);
    expect(playerCritRateBonus()).toBe(0);

    const orig = Math.random;
    Math.random = () => 0.2; // 伤害浮动取 0.91，暴击掷点取 0.2（介于 16% 与 26% 之间）
    try {
      combat.innerBuffs = { ironBody: 10 };
      expect(rollPlayerHit(100, 0).crit).toBe(false);
      combat.innerBuffs = { sharpEdge: 10 };
      expect(rollPlayerHit(100, 0).crit).toBe(false);

      combat.innerBuffs = { ironBody: 10, sharpEdge: 10 };
      expect(playerCritRateBonus()).toBeCloseTo(0.1, 10);
      expect(DUAL_INNER_CRIT_BONUS).toBe(0.1);
      const hit = rollPlayerHit(100, 0);
      expect(hit.crit).toBe(true);

      combat.innerBuffs.ironBody = 0;
      expect(rollPlayerHit(100, 0).crit).toBe(false);
    } finally {
      Math.random = orig;
    }
  });
});

describe('剧情习得演出：引星诀（第 5 程末）与谢孤鸿补传锐金诀（第 5 章后）', () => {
  const baseCalm = () => ({
    mapId: 'ch5-market-b',
    monsters: [],
    chapter,
  });

  it('夜市主线落幕后安静触发《引星诀》剧情：即学陨石天降、赠 3 令、写持久旗标，Esc 跳对话不吞也不重复发', () => {
    chapter.CH05_market_closed = true;
    // 未落幕前不会触发
    chapter.CH05_market_closed = false;
    for (let i = 0; i < 30; i++) tickSkillProgression(0.2, baseCalm());
    expect(hasRelic('skillYinxing')).toBe(false);

    chapter.CH05_market_closed = true;
    for (let i = 0; i < 20 && !story.talkId; i++) tickSkillProgression(0.2, baseCalm());
    expect(story.talkId).not.toBe(''); // 剧情已开播
    expect(hasRelic('skillYinxing')).toBe(true);
    expect(matCount('meteorToken')).toBe(3); // 附赠 3 枚
    expect(eteruUnlockStatus('6').ok).toBe(true);
    expect(chapter.picked.yinxingSceneDone).toBe(true);
    expect(snapshotChapter().picked.yinxingSceneDone).toBe(true); // 随 chapter.picked 入档

    // 模拟玩家 Esc 强关对话再继续 tick
    closeTalkForce();
    for (let i = 0; i < 40; i++) tickSkillProgression(0.2, baseCalm());
    expect(matCount('meteorToken')).toBe(3); // 绝不重复刷赠
    expect(story.talkId).toBe('');
  });

  it('锐金诀在第五章后进入第六章地界触发谢孤鸿补传剧情，台词亲口点破双开搭配；道人在场/有 Boss 时不抢戏', () => {
    chapter.CH05_market_closed = true;
    chapter.ch5DaozhiPresent = true; // 道人接引演出中
    const ch6Ctx = { mapId: 'ch6-cloudroad', monsters: [], chapter };
    for (let i = 0; i < 30; i++) tickSkillProgression(0.2, ch6Ctx);
    expect(hasRelic('skillRuijin')).toBe(false);

    chapter.ch5DaozhiPresent = false;
    // 近处有活着的 Boss 时不触发；但地图另一头 80m 外的常驻 Boss 不应把剧情永久卡死
    world.x = 0; world.z = 0;
    const withBoss = { ...ch6Ctx, monsters: [{ kind: 'boss', bossAi: 'ch6Boss', hp: 500, dead: false, x: 4, z: 3 }] };
    for (let i = 0; i < 30; i++) tickSkillProgression(0.2, withBoss);
    expect(hasRelic('skillRuijin')).toBe(false);

    const withFarBoss = { ...ch6Ctx, monsters: [{ kind: 'boss', bossAi: 'ch6Boss', hp: 500, dead: false, x: 80, z: 0 }] };
    for (let i = 0; i < 20 && !story.talkId; i++) tickSkillProgression(0.2, withFarBoss);
    expect(story.talkId).not.toBe(''); // 远处 Boss 不挡，正常触发排在前面的《引星诀》
    expect(hasRelic('skillYinxing')).toBe(true);
    expect(hasRelic('skillRuijin')).toBe(false); // 前一段没说完前绝不插第二段

    closeTalkForce();
    for (let i = 0; i < 60 && !hasRelic('skillRuijin'); i++) {
      tickSkillProgression(0.2, ch6Ctx);
    }
    expect(hasRelic('skillRuijin')).toBe(true);
    expect(innerUnlockStatus('sharpEdge').ok).toBe(true);
    expect(chapter.picked.ruijinSceneDone).toBe(true);
    expect(story.text).toContain('老松'); // 当前对话为谢孤鸿补传场（首句旁白）
    expect(story.queue.some((l) => l.name === '谢孤鸿')).toBe(true);
    closeTalkForce();
  });

  it('首次双开弹一次共鸣轻提示；跨越等级门槛时合并播报新领悟武学', () => {
    combat.level = 9;
    tickSkillProgression(0.2, { chapter, mapId: 'songjie', monsters: [] });
    combat.level = 10;
    tickSkillProgression(0.2, { chapter, mapId: 'songjie', monsters: [] });
    expect(combat.toast).toContain('金刚护体');

    combat.toast = ''; combat.toastAge = 0;
    combat.innerBuffs = { ironBody: 10, sharpEdge: 10 };
    tickSkillProgression(0.2, { chapter, mapId: 'songjie', monsters: [] });
    expect(combat.toast).toContain('暴击率 +10%');
    combat.toastAge = 0; combat.toast = '';
    tickSkillProgression(0.2, { chapter, mapId: 'songjie', monsters: [] });
    expect(combat.toast).toBe(''); // 只提示一次
  });

  it('谢孤鸿亲授回旋斩：无心法/切磋中不触发，剧情播放中未习得，最后一句说完对话关闭瞬间才授予', () => {
    world.lock = false; world.paused = false; combat.dead = false;
    const ctx = { chapter, mapId: 'songjie', monsters: [] };

    // 未从谢孤鸿处得未名心法时不触发
    for (let i = 0; i < 40; i++) tickSkillProgression(0.2, ctx);
    expect(story.talkId).toBe('');

    // 已有心法但切磋中不触发
    giveRelic('creed');
    chapter.xieSpar = 2;
    for (let i = 0; i < 40; i++) tickSkillProgression(0.2, ctx);
    expect(story.talkId).toBe('');

    // 切磋结束且安静 -> 触发剧情，但剧情还在播时绝不能提前给技能
    chapter.xieSpar = 0;
    for (let i = 0; i < 20 && !story.talkId; i++) tickSkillProgression(0.2, ctx);
    expect(story.talkId).not.toBe('');
    expect(chapter.picked.xieWhirlSceneDone).toBe(true);
    expect(hasRelic('skillWhirl')).toBe(false);

    // 一句句正常推进，直到最后一句之前都没学会
    while (story.queue.length) {
      advanceTalk();
      expect(hasRelic('skillWhirl')).toBe(false);
    }
    expect(story.talkId).not.toBe(''); // 正停在最后一句
    expect(hasRelic('skillWhirl')).toBe(false);
    advanceTalk(); // 说完最后一句 -> 对话关闭瞬间授予
    expect(story.talkId).toBe('');
    expect(hasRelic('skillWhirl')).toBe(true);
    expect(chapter.picked.xieWhirlGranted).toBe(true);
    expect(physicalUnlockStatus('whirl').ok).toBe(true);
    expect(combat.toast).toContain('回旋斩');

    // 学会后真能放出来
    world.move = ''; world.swing = 0; world.heavy = 0; world.lock = false;
    expect(tryWhirl(world)).toBe(true);
  });

  it('试招模式（drill）不自动弹任何传功小剧场打断试招', () => {
    giveRelic('creed');
    chapter.CH05_market_closed = true;
    const ctx = { chapter, mapId: 'songjie', monsters: [], drill: true };
    for (let i = 0; i < 60; i++) tickSkillProgression(0.2, ctx);
    expect(story.talkId).toBe('');
    expect(chapter.picked.xieWhirlSceneDone).toBeUndefined();
    expect(chapter.picked.yinxingSceneDone).toBeUndefined();
  });

  it('回旋斩传功若中途 Esc 强跳也会自动补发，绝不吞技能', () => {
    giveRelic('creed');
    const ctx = { chapter, mapId: 'songjie', monsters: [] };
    for (let i = 0; i < 20 && !story.talkId; i++) tickSkillProgression(0.2, ctx);
    expect(story.talkId).not.toBe('');
    expect(hasRelic('skillWhirl')).toBe(false);

    closeTalkForce(); // 模拟玩家 Esc 强制关闭
    expect(hasRelic('skillWhirl')).toBe(false);
    tickSkillProgression(0.2, ctx);
    expect(hasRelic('skillWhirl')).toBe(true);
    expect(chapter.picked.xieWhirlGranted).toBe(true);
  });

  it('新写剧情台词遵守去 AI 味口径：无元出戏词、无括号舞台说明、无心理灰字、谢孤鸿不提手抖，且明确说跟德玛西亚的盖伦学的', () => {
    const whirlLines = buildXieWhirlLearnLines();
    const whirlAll = whirlLines.map((l) => l.text).join('');
    expect(whirlAll).toContain('跟德玛西亚的盖伦学的');
    expect(whirlAll).toContain('德玛西亚');
    for (const l of whirlLines) {
      expect(l.aside).toBe('');
      expect(l.text).not.toMatch(/第[一二三四五六七八九十]+(章|程)/);
      expect(l.text).not.toMatch(/[（(][^）)]*[）)]/);
      expect(l.text).not.toContain('手抖');
    }

    const all = [...buildYinxingLearnLines(), ...buildRuijinLearnLines()];
    expect(all.length).toBeGreaterThanOrEqual(12);
    for (const l of all) {
      expect(l.aside).toBe('');
      expect(l.text).not.toMatch(/第[一二三四五六七八九十]+(章|程)/);
      expect(l.text).not.toMatch(/[（(][^）)]*[）)]/);
      expect(l.text).not.toMatch(/不是.{1,12}，?是/);
      expect(l.text).not.toContain('手抖');
      expect(l.text).not.toContain('魔尊');
    }
    const xieAll = all.filter((l) => l.name === '谢孤鸿').map((l) => l.text).join('');
    expect(xieAll).toContain('金刚护体');
    expect(xieAll).toContain('锐金');
  });
});
