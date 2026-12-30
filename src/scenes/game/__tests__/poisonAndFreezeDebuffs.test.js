import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  combat, world, PLAYER_DEBUFF_CFG, applyPlayerStatusOnHit, rollMonsterOnHitStatus, tickBuffs, clearPlayerDebuffs,
  useBuffItem, liveStats, spawnFloat, floats,
} from '../stores/combatStore';
import { MONSTER_KINDS } from '../monsters/kinds';
import { tryLightAttack, trySkill, tryWhirl, tryWulai } from '../skills';
import { drinkCraft } from '../story/mist';
import ActiveBuffBar, { collectActiveBuffEntries } from '../ui/ActiveBuffBar';

afterEach(() => {
  clearPlayerDebuffs();
  combat.buffs = { atk: 0, def: 0, maxHp: 0, mpRegen: 0, speed: 0, cleanse: 0 };
  combat.dead = false;
  combat.hp = liveStats().maxHp;
  combat.mp = 100;
  world.mp = undefined;
});

describe('新增中毒与冰封负面状态（5s 温和中毒、≤1.6s 冰封、防连冻与可解性）', () => {
  it('挂接概率非 100%（冰封 30%、中毒 35%），概率判定函数未命中不挂、命中才挂', () => {
    const expectChances = { windling: 0.3, pineWraith: 0.3, wraith: 0.35, crimsonGhoul: 0.35 };
    for (const [k, ch] of Object.entries(expectChances)) {
      expect(MONSTER_KINDS[k].onHitStatus.chance).toBe(ch);
      expect(MONSTER_KINDS[k].onHitStatus.chance).toBeGreaterThan(0);
      expect(MONSTER_KINDS[k].onHitStatus.chance).toBeLessThan(1); // 非百分百必挂
      // 掷签超出概率：不挂
      clearPlayerDebuffs();
      expect(rollMonsterOnHitStatus(MONSTER_KINDS[k], () => 0.999)).toBe(false);
      expect(combat.frozen).toBe(0);
      expect(combat.poison).toBe(0);
      // 掷签在概率内：挂对应状态
      expect(rollMonsterOnHitStatus(MONSTER_KINDS[k], () => 0.05)).toBe(true);
      if (MONSTER_KINDS[k].onHitStatus.kind === 'freeze') expect(combat.frozen).toBeGreaterThan(0);
      else expect(combat.poison).toBeGreaterThan(0);
    }
    clearPlayerDebuffs();
  });

  it('挂接在设定契合的 4 种怪上：冰封不超过 2 秒，中毒恰为 5 秒；新手与血剑规则不受影响', () => {
    const freezes = Object.entries(MONSTER_KINDS).filter(([, s]) => s.onHitStatus?.kind === 'freeze').map(([k]) => k);
    const poisons = Object.entries(MONSTER_KINDS).filter(([, s]) => s.onHitStatus?.kind === 'poison').map(([k]) => k);
    expect(freezes.sort()).toEqual(['pineWraith', 'windling']);
    expect(poisons.sort()).toEqual(['crimsonGhoul', 'wraith']);
    for (const k of freezes) {
      expect(MONSTER_KINDS[k].onHitStatus).toBeDefined();
      expect(MONSTER_KINDS[k].onHitStatus.duration).toBeLessThanOrEqual(2);
    }
    for (const k of poisons) expect(MONSTER_KINDS[k].onHitStatus.duration).toBe(5);
    // 苔缠怪仍只走原有减速，不重复叠毒/冰；第一章新手怪不带新 debuff
    expect(MONSTER_KINDS.moss.onHitStatus).toBeUndefined();
    expect(MONSTER_KINDS.mistVine.onHitStatus).toBeUndefined();
    expect(MONSTER_KINDS.pebble.onHitStatus).toBeUndefined();
    expect(MONSTER_KINDS.fox.onHitStatus).toBeUndefined();
  });

  it('冰封持续 ≤1.6s：期间所有近战与武来出招被拦截且不扣蓝，解冻后进入防连冻保护', () => {
    clearPlayerDebuffs();
    combat.mp = 100;
    expect(applyPlayerStatusOnHit('freeze', MONSTER_KINDS.windling.onHitStatus.duration)).toBe(true);
    expect(combat.frozen).toBeLessThanOrEqual(2);
    expect(combat.frozen).toBeCloseTo(1.6, 5);

    expect(tryLightAttack(world)).toBe(false);
    expect(trySkill(world)).toBe(false);
    expect(tryWhirl(world)).toBe(false);
    expect(tryWulai(world)).toBe(false);
    expect(combat.mp).toBe(100); // 未扣蓝

    // 已冻期间再中冰不刷新时间
    expect(applyPlayerStatusOnHit('freeze', 1.6)).toBe(false);
    expect(combat.frozen).toBeCloseTo(1.6, 5);

    tickBuffs(0.8);
    expect(combat.frozen).toBeCloseTo(0.8, 5);
    tickBuffs(0.85); // 累计 1.65s -> 自然解冻
    expect(combat.frozen).toBe(0);
    expect(combat.freezeImmune).toBeGreaterThan(0);
    // 解冻保护期内立刻再中冰也不冻（风灵攻速 0.9s 防连控）
    expect(applyPlayerStatusOnHit('freeze', 1.6)).toBe(false);
    expect(combat.frozen).toBe(0);

    // 保护期过后能再次正常冰封
    tickBuffs(PLAYER_DEBUFF_CFG.freezeImmuneAfter + 0.05);
    expect(combat.freezeImmune).toBe(0);
    expect(applyPlayerStatusOnHit('freeze', 1.6)).toBe(true);
    clearPlayerDebuffs();
  });

  it('中毒持续 5s：每秒轻掉血（总掉血不超过最大生命约 8%）、最低留 1 血不直接毒死、可被清苔散/清苔水解', () => {
    clearPlayerDebuffs();
    const maxHp = liveStats().maxHp;
    combat.hp = maxHp;
    combat.dead = false;
    expect(applyPlayerStatusOnHit('poison', MONSTER_KINDS.wraith.onHitStatus.duration)).toBe(true);
    expect(combat.poison).toBe(5);

    const startHp = combat.hp;
    // 先跳完第一次 0.65s，再走完 5 秒
    tickBuffs(5.2);
    const lost = startHp - combat.hp;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThanOrEqual(maxHp * 0.08 + 1); // 温和掉血，最多约 6~8%
    expect(combat.poison).toBe(0); // 5 秒结束自动消退

    // 极低血量下中毒也不会被直接毒死
    combat.hp = 2;
    applyPlayerStatusOnHit('poison', 5);
    tickBuffs(4.5);
    expect(combat.hp).toBe(1);
    expect(combat.dead).toBe(false);

    // 清苔散立即解毒，且 6 秒防缠增益仍在
    combat.buffPots.cleansePowder = 1;
    expect(useBuffItem('cleansePowder')).toBe(true);
    expect(combat.poison).toBe(0);
    expect(combat.buffs.cleanse).toBe(6);

    // 清苔水立即解毒
    applyPlayerStatusOnHit('poison', 5);
    expect(combat.poison).toBeGreaterThan(0);
    expect(drinkCraft({ heal: 10, clearSlow: true })).toBe(true);
    expect(combat.poison).toBe(0);
  });

  it('冰封/中毒在左上状态条有专属倒计时与配色，冻结/解掉立即从状态卡消失；源码与视觉组件挂载齐', async () => {
    clearPlayerDebuffs();
    applyPlayerStatusOnHit('freeze', 1.6);
    applyPlayerStatusOnHit('poison', 5);
    const entries = collectActiveBuffEntries();
    expect(entries[0].key).toBe('debuff:freeze'); // 冰封置顶
    expect(entries.find((e) => e.key === 'debuff:poison')).toBeTruthy();

    const html = renderToStaticMarkup(React.createElement(ActiveBuffBar));
    expect(html).toContain('冰封定身');
    expect(html).toContain('无法移动出招');
    expect(html).toContain('瘴毒中毒');
    expect(html).toContain('abuff--freeze');
    expect(html).toContain('abuff--poison');

    clearPlayerDebuffs();
    expect(collectActiveBuffEntries().find((e) => e.key === 'debuff:freeze' || e.key === 'debuff:poison')).toBeUndefined();

    // 源码验证：后撤无敌判定在挂毒/冰之前、换图与读档与死亡清理齐全、视觉组件已挂载
    const simSrc = (await import('node:fs')).readFileSync('src/scenes/game/monsters/sim.js', 'utf8');
    const invIdx = simSrc.indexOf('if (isPlayerInvulnerable()) return;', simSrc.indexOf('function strikePlayer'));
    const debuffIdx = simSrc.indexOf('rollMonsterOnHitStatus(', invIdx);
    expect(invIdx).toBeGreaterThan(0);
    expect(debuffIdx).toBeGreaterThan(invIdx);

    const gsSrc = (await import('node:fs')).readFileSync('src/scenes/game/GameScene.jsx', 'utf8');
    expect(gsSrc).toContain('<PlayerDebuffVisuals />');
    expect(gsSrc).toContain('clearPlayerDebuffs();');
  });

  void spawnFloat; void floats;

  it('Eteru 内功同款持续环绕动效：注册冰蓝冰封/毒绿中毒两个独立 preset，真实创建并逐帧推进动画后正常释放，不污染内功原预设色', async () => {
    const m = await import('../skills/buff/eteruBuffs.js');
    const { ensureDebuffPresetTemplates, DEBUFF_PRESET_IDS } = await import('../hero/PlayerDebuffVisuals.jsx');
    const before828 = JSON.stringify(m.PRESETS[828].colors);
    const before920 = JSON.stringify(m.PRESETS[920].colors);
    const before2583 = JSON.stringify(m.PRESETS[2583].colors);
    ensureDebuffPresetTemplates(m);
    ensureDebuffPresetTemplates(m); // 幂等

    expect(JSON.stringify(m.PRESETS[828].colors)).toBe(before828);
    expect(JSON.stringify(m.PRESETS[920].colors)).toBe(before920);
    expect(JSON.stringify(m.PRESETS[2583].colors)).toBe(before2583);

    expect(m.PRESETS[DEBUFF_PRESET_IDS.freeze].loop).toBe(true);
    expect(m.PRESETS[DEBUFF_PRESET_IDS.poison].loop).toBe(true);

    for (const id of [DEBUFF_PRESET_IDS.freeze, DEBUFF_PRESET_IDS.poison]) {
      const fx = m.createEffectById(id, { lod: 1, settings: { style: 'cinematic', lod: 1 } });
      expect(fx.group).toBeTruthy();
      fx.group.scale.setScalar(0.42);
      const { applyBuffTransparency } = await import('../skills/buff/buffSkillRuntime');
      expect(() => applyBuffTransparency(fx.group, 0.42)).not.toThrow();
      for (let i = 1; i <= 20; i++) expect(() => fx.update(i * 0.08)).not.toThrow();
      expect(typeof fx.dispose).toBe('function');
      expect(() => fx.dispose()).not.toThrow();
    }

    // 组件源码验证确实挂载 primitive 并每帧驱动 update / dispose
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/scenes/game/hero/PlayerDebuffVisuals.jsx', 'utf8');
    expect(src).toContain('createEffectById(');
    expect(src).toContain('rec.fx.update(');
    expect(src).toContain('rec.fx.dispose');
    expect(src).toContain('object={auras.freeze}');
    expect(src).toContain('object={auras.poison}');
  });
});
