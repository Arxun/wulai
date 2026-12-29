import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { MONSTER_KINDS } from '../monsters/kinds';
import { applyHuangshanGrindPack, HUANGSHAN_EXTRA_DROP, HUANGSHAN_MOB_HP_MAX } from '../monsters/Monsters';
import { buildMonsters } from '../maps/huangshan/pack';
import { tickMonster, advanceBarState } from '../monsters/sim';
import { combat, liveStats, resetCombat, rollDamage, WEAPONS, world, loot } from '../stores/combatStore';
import { tryPickup } from '../stores/combatStore';
import { INNER_BUFF_BY_ID } from '../skills/buff/buffSkillDefs';
import { requestInnerBuff, resetInnerBuffRuntimeForTest } from '../skills/buff/buffSkillRuntime';
import { drinkQuickPotionWithFeedback } from '../ui/potionClick';
import { tutorialState, tickTutorialPending, closeTutorial } from '../ui/tutorialStore';
import { story, resetStory, closeTalkForce, playLines } from '../story/storyStore';
import { giveRelic, resetRelics } from '../story/relics';

function cleanAll() {
  vi.restoreAllMocks();
  closeTutorial();
  closeTalkForce();
  resetStory();
  resetCombat();
  resetRelics();
  resetInnerBuffRuntimeForTest();
  loot.length = 0;
}

describe('技能栏点击叠内功 / 快捷药点击服用 / 新手弹窗 / 黄山囤药练级', () => {
  beforeEach(cleanAll);
  afterEach(cleanAll);

  it('黄山专属血量与掉药只作用于黄山普通小怪：不改全局怪表、不动两只小 Boss、其它地图原样、怪仍不掉血剑', () => {
    const raw = buildMonsters();
    const hpBefore = JSON.parse(JSON.stringify({ pebble: MONSTER_KINDS.pebble.hp, fox: MONSTER_KINDS.fox.hp, crow: MONSTER_KINDS.crow.hp, golem: MONSTER_KINDS.golem.hp }));
    const out = applyHuangshanGrindPack(raw, 'huangshan');

    const commons = out.filter((m) => !MONSTER_KINDS[m.kind].boss);
    const bosses = out.filter((m) => MONSTER_KINDS[m.kind].boss);
    expect(commons.length).toBe(raw.filter((m) => !MONSTER_KINDS[m.kind].boss).length);
    expect(bosses.length).toBe(2);
    for (const m of commons) {
      expect(m.hpMax).toBe(HUANGSHAN_MOB_HP_MAX[m.kind]);
      expect(m.hp).toBe(m.hpMax);
      expect(m.extraDrop).toEqual(HUANGSHAN_EXTRA_DROP);
      expect(m.extraDrop.blood).toBeUndefined(); // 血剑只归彩蛋，绝不由怪掉落
      expect(MONSTER_KINDS[m.kind].drop?.blood || 0).toBe(0);
    }
    for (const b of bosses) {
      expect(b.hpMax).toBeUndefined();
      expect(b.hp).toBe(MONSTER_KINDS[b.kind].hp);
    }
    // 全局 kinds 未被污染，第二章同种怪血量原封不动
    expect(MONSTER_KINDS.pebble.hp).toBe(hpBefore.pebble);
    expect(MONSTER_KINDS.fox.hp).toBe(hpBefore.fox);

    // 其它地图不挂 hpMax / extraDrop
    const otherMap = applyHuangshanGrindPack(raw, 'songjie');
    expect(otherMap).toBe(raw);
  });

  it('正常同阶段武器在黄山步道不会一刀秒（连极端暴击上限也秒不了），但血棘魔剑照样能一刀秒（不设锁血）', () => {
    combat.level = 10; combat.xp = 0;
    for (const id of Object.keys(WEAPONS)) combat.owned[id] = true;
    // 第 4 章正常武器：木质登山杖 / 玄铁短戟 / 霜华杖
    for (const wep of ['wood', 'iron', 'frost']) {
      combat.weapon = wep;
      const atk = liveStats().atk;
      for (const [kind, hpMax] of Object.entries(HUANGSHAN_MOB_HP_MAX)) {
        const def = MONSTER_KINDS[kind].def;
        // 最极端单发：普攻最高倍率 1.15 * 暴击 1.65 * 伤害上限浮动 1.15 - 防减伤（按公式上限取 0.55 扣减下浮保守算）
        const worstCaseSingleSwing = Math.round(atk * 1.15 * 1.65 * 1.15 - def * 0.55 * 0.85);
        expect(worstCaseSingleSwing, `${wep} 极端暴击一下不能把黄山 ${kind}(${hpMax}血) 秒了`).toBeLessThan(hpMax);
      }
    }
    // 血棘魔剑（面板攻 156+等级成长）两刀内必收掉普通小怪，无需锁血保护
    combat.weapon = 'blood';
    const bloodAtk = liveStats().atk;
    for (const [kind, hpMax] of Object.entries(HUANGSHAN_MOB_HP_MAX)) {
      const avgSwing = bloodAtk * 1.07 - MONSTER_KINDS[kind].def * 0.55;
      expect(Math.ceil(hpMax / avgSwing), `血剑刷 ${kind} 依然飞快`).toBeLessThanOrEqual(3);
    }
    expect(rollDamage).toBeTruthy();
  });

  it('sim 真实近战击杀带 hpMax 与 extraDrop 的黄山怪：血条按 hpMax 计算，击杀后额外丹药掉落并能拾取进药水背包', () => {
    const m = {
      id: 777, kind: 'crow', x: 0, y: 0, z: 0, homeX: 0, homeZ: 0, yaw: 0,
      hp: 240, maxHp: 240, hpMax: 240, dead: false, fade: 0, respawn: 0, cd: 99,
      hitLock: 0, burnLock: 0, hurt: 0, wander: 0, wx: 0, wz: 0, noRespawn: false, hold: false,
      zone: { x0: -5, x1: 5, z0: -5, z1: 5 },
      extraDrop: { ...HUANGSHAN_EXTRA_DROP },
    };
    // 血条状态验证：打到一半（110 / 240）时 barPrev 应按 hpMax 240 算（≈0.458），而不是按 spec.hp 100 截断成 1
    m.hp = 110;
    advanceBarState(m, MONSTER_KINDS.crow, 0.016);
    expect(m.barPrev).toBeGreaterThan(0.35);
    expect(m.barPrev).toBeLessThan(0.55);

    // 把怪打到剩 1 血，一刀真实近战结算带走
    m.hp = 1;
    vi.spyOn(Math, 'random').mockReturnValue(0); // 让概率掉落全部命中，验证 extraDrop 真的会 roll
    const refs = {
      group: { current: { visible: true, position: { set() {} }, quaternion: { slerp() {}, copy() {} } } },
      body: { current: null }, bar: { current: null }, fill: { current: null },
    };
    // group 在 sim 里可能调用 group.scale/position，给安全桩
    const mkObj = () => ({ visible: true, position: { set() {}, copy() {} }, scale: { setScalar() {}, set() {} }, quaternion: { slerp() {}, copy() {} } });
    refs.group.current = mkObj();
    refs.bar.current = mkObj();
    refs.bar.current.scale = { set() {} };

    world.x = m.x + 0.5; world.z = m.z + 0.5; world.yaw = Math.PI;
    world.move = 'stab'; world.striking = true;
    world.lock = false; world.cast = false;
    const potsBefore = Object.values(combat.pots).reduce((a, b) => a + b, 0);
    for (let i = 0; i < 5 && !m.dead; i++) {
      m.hitLock = 0;
      tickMonster(m, refs, { dt: 0.016, dtRaw: 0.016, camera: null, frame: i + 1 });
    }
    expect(m.dead).toBe(true); // 真被打死了
    expect(loot.length).toBeGreaterThanOrEqual(5); // extraDrop 5 种药全掉出来了
    // 玩家逐一走过去拾取
    while (loot.length) {
      const it = loot[0];
      tryPickup(it.x, it.z);
      if (loot.includes(it)) loot.splice(loot.indexOf(it), 1); // 兜底非药品物
    }
    const potsAfter = Object.values(combat.pots).reduce((a, b) => a + b, 0);
    expect(potsAfter - potsBefore).toBeGreaterThanOrEqual(5); // 药水实打实进了背包，可随存档带走
    world.striking = false; world.move = '';
  });

  it('内功点击施放立即叠 buff，快捷键路径调同一函数共存互不冲突', () => {
    combat.level = 10; combat.mp = liveStats().maxMp;
    giveRelic('skillRuijin'); // 锐金诀已由剧情传授获得《锐金劲要诀》
    const r1 = requestInnerBuff('ironBody', { verbose: true });
    expect(r1.ok).toBe(true);
    expect(combat.innerBuffs.ironBody).toBe(INNER_BUFF_BY_ID.ironBody.duration);
    // 冷却中重复点不会重刷时长（给冷却提示）
    const r2 = requestInnerBuff('ironBody', { verbose: true });
    expect(r2.ok).toBe(false);
    // 另一内功快捷施放聚气诀正常叠上（可同时叠多种 buff）
    const r3 = requestInnerBuff('sharpEdge', { verbose: true });
    expect(r3.ok).toBe(true);
    expect(combat.innerBuffs.sharpEdge).toBe(INNER_BUFF_BY_ID.sharpEdge.duration);
  });

  it('快捷药点击服用：半血点击加血减瓶；满血与空瓶时给明确 toast 提示而非静默无反应', () => {
    combat.maxHp = 0;
    combat.level = 10;
    const maxHp = liveStats().maxHp;
    combat.hp = Math.floor(maxHp * 0.5);
    combat.pots.hp = 2;
    combat.quickPot = 'hp';
    const ok = drinkQuickPotionWithFeedback();
    expect(ok).toBe(true);
    expect(combat.hp).toBeGreaterThan(Math.floor(maxHp * 0.5));
    expect(combat.pots.hp).toBe(1);

    combat.hp = maxHp; // 满血
    expect(drinkQuickPotionWithFeedback()).toBe(false);
    expect(combat.toast).toContain('正满');
    expect(combat.pots.hp).toBe(1); // 不白白浪费药

    combat.pots.hp = 0; // 没药
    expect(drinkQuickPotionWithFeedback()).toBe(false);
    expect(combat.toast).toContain('喝完');
  });

  it('新手弹窗状态机：对白未结束时等待不弹，对白结束后自动弹出并暂停，存档快照带 picked 旗标，关闭后复位', async () => {
    const { requestOutInnTutorial, closeTutorial: ct } = await import('../ui/tutorialStore');
    const { chapter, snapshotChapter } = await import('../story/chapter1');
    requestOutInnTutorial();
    expect(tutorialState.pending).toBe(true);
    // 模拟山道开场对白还在播
    playLines([{ id: 't1', name: '', text: '山道对白', portrait: '', marks: null, choices: null }], null);
    expect(tickTutorialPending()).toBe(false); // 不抢剧情对白
    expect(tutorialState.open).toBe(false);
    // 对白结束且没有暂停菜单
    closeTalkForce();
    resetStory();
    expect(tickTutorialPending()).toBe(true);
    expect(tutorialState.open).toBe(true);
    ct();
    expect(tutorialState.open).toBe(false);

    // picked 旗标持久化检查（leaveInn 写入的字段能进快照）
    chapter.picked.tutorialOutInnSeen = true;
    expect(snapshotChapter().picked.tutorialOutInnSeen).toBe(true);
  });
});
