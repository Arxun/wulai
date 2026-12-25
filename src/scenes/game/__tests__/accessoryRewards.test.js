import { afterEach, describe, expect, it } from 'vitest';
import { ARMORS, ARMOR_ORDER, ACCESSORIES } from '../stores/itemDefs';
import {
  combat,
  equipAccessory,
  equipArmor,
  grantAccessory,
  liveStats,
  resetCombat,
  rollDamage,
} from '../stores/combatStore';
import { normalizeSlot } from '../stores/saveStore';
import { bindScriptState, playScript, syncStoryRewards } from '../story/script';
import { PROGRESS_ACCESSORY_RULES, syncProgressAccessories } from '../story/accessoryRewards';
import { chapter } from '../story/chapter1';
import { resetStory } from '../story/storyStore';
import { applyRelics } from '../story/relics';

function cleanAll() {
  resetCombat();
  resetStory();
  applyRelics({});
  bindScriptState(() => chapter);
}

afterEach(cleanAll);

describe('防具加强（7 件现有衣甲）', () => {
  it('防与生命加成按品阶严格递增，高阶衣甲明显减伤', () => {
    for (let i = 1; i < ARMOR_ORDER.length; i++) {
      const prev = ARMORS[ARMOR_ORDER[i - 1]], cur = ARMORS[ARMOR_ORDER[i]];
      expect(cur.def, `${cur.id} def > ${prev.id}`).toBeGreaterThan(prev.def);
      expect(cur.maxHp, `${cur.id} maxHp > ${prev.id}`).toBeGreaterThan(prev.maxHp);
    }
    // 关键档位比旧值有实质提升（旧 bloodVest 只有 def 16 / maxHp 80）：
    expect(ARMORS.cloth.def).toBeGreaterThan(2);
    expect(ARMORS.bloodVest.def).toBeGreaterThanOrEqual(40);
    expect(ARMORS.bloodVest.maxHp).toBeGreaterThanOrEqual(140);

    // 同等级同随机种子下，换上高阶甲受伤更低、生命上限更高：
    resetCombat();
    const rnd = Math.random;
    Math.random = () => 0.5;
    try {
      const enemyAtk = 90; // 后期 Boss 级攻击
      const hurtWith = (armorId) => {
        combat.ownedArmor[armorId] = true;
        expect(equipArmor(armorId)).toBe(true);
        const s = liveStats();
        const avgHits = 100;
        let total = 0;
        for (let i = 0; i < avgHits; i++) total += rollDamage(enemyAtk, s.def);
        return { avgDmg: total / avgHits, maxHp: s.maxHp, def: s.def };
      };
      const c = hurtWith('cloth'), l = hurtWith('leather'), m = hurtWith('cityMail'), b = hurtWith('bloodVest');
      expect(l.avgDmg).toBeLessThan(c.avgDmg);
      expect(m.avgDmg).toBeLessThan(l.avgDmg);
      expect(b.avgDmg).toBeLessThan(m.avgDmg);
      expect(b.maxHp).toBeGreaterThan(c.maxHp + 100);
    } finally {
      Math.random = rnd;
    }
  });
});

describe('支线配饰发放与装备（饰品槽）', () => {
  it('未完成支线不发配饰；flag 刚做完/半完成状态区分正确', () => {
    const partial = {
      zhouMet: true, zhouDone: false,
      sideShoes: 'open', sideKite: 'open',
      ch6SideLamp: 'lit', ch6SideLampDone: false,
      ch6SideWell: 'open', ch6WellLeavesDone: false,
    };
    expect(syncProgressAccessories(partial)).toEqual([]);
    expect(Object.keys(combat.ownedAccessory)).toEqual([]);
    expect(combat.accessory).toBe('');
    expect(combat.toast).toBe('');
  });

  it('5 条支线各自发放对应配饰，可穿戴且对应属性/被动真实生效', () => {
    const flags = {
      zhouDone: true,
      sideShoes: 'done',
      sideKite: 'done',
      ch6SideLampDone: true,
      ch6WellLeavesDone: true,
    };
    const base = liveStats();
    const granted = syncProgressAccessories(flags);
    expect(granted.sort()).toEqual(PROGRESS_ACCESSORY_RULES.map((r) => r.id).sort());
    expect(combat.toast).toContain('可穿戴');

    // 老周平安结 +最大生命
    expect(equipAccessory('zhouKnot')).toBe(true);
    expect(liveStats().maxHp).toBe(base.maxHp + ACCESSORIES.zhouKnot.maxHp);
    // 玄一旧叶 +最大法力
    expect(equipAccessory('xuanyiLeaf')).toBe(true);
    expect(liveStats().maxMp).toBe(base.maxMp + ACCESSORIES.xuanyiLeaf.maxMp);
    // 针线包 +恢复效果 / 线轴 +减速抗性 / 旧梦灯 +清雾时间
    expect(equipAccessory('asangKit')).toBe(true);
    expect(liveStats().healBoost).toBeGreaterThan(0);
    expect(equipAccessory('xiaomanSpool')).toBe(true);
    expect(liveStats().slowResist).toBeGreaterThan(0);
    expect(equipAccessory('oldDreamLamp')).toBe(true);
    expect(liveStats().fogBoost).toBeGreaterThan(0);
    expect(combat.accessory).toBe('oldDreamLamp');
  });

  it('幂等补发：重复同步不重复发放，也不覆盖玩家自己换好的装备', () => {
    expect(syncProgressAccessories({ zhouDone: true, sideKite: 'done' })).toEqual(['zhouKnot', 'xiaomanSpool']);
    expect(equipAccessory('xiaomanSpool')).toBe(true);
    combat.toast = '手动提示';
    expect(syncProgressAccessories({ zhouDone: true, sideKite: 'done' })).toEqual([]);
    expect(combat.accessory).toBe('xiaomanSpool');
    expect(combat.toast).toBe('手动提示');
  });

  it('剧情脚本 applyEffects 落到支线 flag 时同步发放可装备配饰，且不顶替原剧情信物', () => {
    cleanAll();
    const state = { sideShoes: '', sideKite: '' };
    bindScriptState(() => state);
    try {
      playScript('asang-reward-1'); // set: { sideShoes: 'done' }
      expect(state.sideShoes).toBe('done');
      expect(combat.ownedAccessory.asangKit).toBe(true);
      expect(equipAccessory('asangKit')).toBe(true);
      expect(combat.accessory).toBe('asangKit');

      playScript('zhou-one-2'); // give mistPack relic + set zhouDone
      expect(state.zhouDone).toBe(true);
      expect(combat.ownedAccessory.zhouKnot).toBe(true);

      // 老存档已做完支线（还没新对话），syncStoryRewards 也能一次补齐且防重：
      expect(syncStoryRewards()).toEqual([]);
    } finally {
      cleanAll();
    }
  });

  it('存档保留已装备配饰，未拥有配饰的坏档会被清掉', () => {
    grantAccessory('zhouKnot');
    const ok = normalizeSlot({ level: 3, accessory: 'zhouKnot', ownedAccessory: { zhouKnot: true } });
    expect(ok.accessory).toBe('zhouKnot');
    expect(ok.ownedAccessory.zhouKnot).toBe(true);
    expect(normalizeSlot({ level: 3, accessory: 'zhouKnot', ownedAccessory: {} }).accessory).toBe('');
  });
});
