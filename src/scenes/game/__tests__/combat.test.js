import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetMoves, tickMoves } from '../../../lib/animation/combatMoves';
import { FX_LIGHT_SLOTS, pickFxLights, requestFxLight, resetFxLights } from '../fx/fxLightStore';
import { MONSTER_KINDS } from '../monsters/kinds';
import { BOOST_TIME, NITRO_MAX, drift, resetDrift, tryActivateNitro } from '../stores/driftStore';
import {
  ACCESSORIES,
  ACCESSORY_ORDER,
  ARMORS,
  ARMOR_ORDER,
  BUFF_ITEMS,
  BUFF_ORDER,
  PERMANENT_ITEMS,
  PERMANENT_ORDER,
  POTION_ORDER,
  POTIONS,
  WEAPONS,
  combat,
  equipAccessory,
  equipArmor,
  equipWeapon,
  grantAccessory,
  grantArmor,
  grantBuffItem,
  grantPermanentItem,
  grantWeapon,
  liveStats,
  loot,
  mpRegenRate,
  permanentUsed,
  resetCombat,
  setQuickPotion,
  spawnLoot,
  statsAt,
  tickBuffs,
  tryPickup,
  unequipAccessory,
  unequipArmor,
  unequipWeapon,
  useBuffItem,
  usePermanentItem,
  usePotion,
  world,
} from '../stores/combatStore';
import * as THREE from 'three';

describe('技能 tickMoves 兜底', () => {
  it('lock 与 swing 不同步时会被 tickMoves 解除', () => {
    const world = {
      move: 'wulai',
      swing: 0,
      heavy: 0,
      lock: true,
      striking: false,
      queued: false,
      combo: 0,
      comboGate: 0,
      spin: 0,
      waveR: 0,
      craterArmed: false,
      crater: { on: false },
    };
    tickMoves(world, 0.016);
    expect(world.lock).toBe(false);
    expect(world.move).toBe('');
  });

  it('resetMoves 清空招式状态', () => {
    const world = { move: 'whirl', swing: 1, heavy: 0, lock: true, crater: { on: true } };
    resetMoves(world);
    expect(world.swing).toBe(0);
    expect(world.lock).toBe(false);
    expect(world.move).toBe('');
  });
});

describe('漂移 driftStore', () => {
  it('resetDrift 恢复初始氮气', () => {
    drift.nitro = NITRO_MAX;
    drift.boost = 2;
    resetDrift();
    expect(drift.nitro).toBe(0);
    expect(drift.boost).toBe(0);
  });

  it('tryActivateNitro 消耗一瓶并进入 BOOST', () => {
    resetDrift();
    drift.nitro = 1;
    expect(tryActivateNitro()).toBe(true);
    expect(drift.nitro).toBe(0);
    expect(drift.boost).toBe(BOOST_TIME);
    expect(tryActivateNitro()).toBe(false);
  });
});

describe('共享点光池 fx/fxLightStore', () => {
  const c = new THREE.Color('#ffffff');

  it('只点亮分数最高的 FX_LIGHT_SLOTS 个请求', () => {
    resetFxLights();
    for (let i = 0; i < FX_LIGHT_SLOTS + 3; i++) requestFxLight(`k${i}`, 0, 0, 0, c, i + 1, 10, 2);
    const picked = pickFxLights(0, 0, 0);
    expect(picked.length).toBe(FX_LIGHT_SLOTS);
    expect(picked[0].intensity).toBe(FX_LIGHT_SLOTS + 3);
  });

  it('不再提交的请求在下一帧之后被清掉', () => {
    resetFxLights();
    requestFxLight('a', 0, 0, 0, c, 2, 10, 2);
    expect(pickFxLights(0, 0, 0).length).toBe(1);
    expect(pickFxLights(0, 0, 0).length).toBe(1);
    expect(pickFxLights(0, 0, 0).length).toBe(0);
  });

  it('离镜头近的请求优先于同亮度的远处请求', () => {
    requestFxLight('far', 200, 0, 0, c, 2, 3, 2);
    requestFxLight('near', 1, 0, 0, c, 2, 3, 2);
    expect(pickFxLights(0, 0, 0, 1)[0].x).toBe(1);
  });
});

describe('背包 stores/combatStore：血药与换武器', () => {
  beforeEach(() => {
    resetCombat();
    world.x = 0;
    world.y = 0;
    world.z = 0;
  });
  afterEach(() => resetCombat());

  const hurtTo = (hp) => {
    combat.hp = hp;
  };

  it('恢复药按血/蓝分档，回血量逐档变大，颜色齐全', () => {
    expect(POTION_ORDER.length).toBeGreaterThanOrEqual(5);
    expect(Object.keys(POTIONS).sort()).toEqual([...POTION_ORDER].sort());
    let prevHp = 0;
    for (const id of POTION_ORDER.filter((pid) => (POTIONS[pid].kind || 'hp') !== 'mp')) {
      const p = POTIONS[id];
      expect(p.id).toBe(id);
      expect(p.name).toBeTruthy();
      expect(p.hp).toBeGreaterThan(prevHp);
      expect(p.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(p.glow).toMatch(/^#[0-9a-f]{6}$/i);
      prevHp = p.hp;
    }
    let prevMp = 0;
    for (const id of POTION_ORDER.filter((pid) => POTIONS[pid].kind === 'mp')) {
      const p = POTIONS[id];
      expect(p.mp).toBeGreaterThan(prevMp);
      prevMp = p.mp;
    }
    expect(prevMp).toBeGreaterThan(0);
  });

  it('怪物掉落表里的每一项都是已登记的装备/药品/增益或材料，概率在 (0, 1]', () => {
    const dropped = new Set();
    for (const [kind, def] of Object.entries(MONSTER_KINDS)) {
      for (const [id, p] of Object.entries(def.drop)) {
        expect(
          WEAPONS[id] || POTIONS[id] || ARMORS[id] || ACCESSORIES[id] || BUFF_ITEMS[id],
          `${kind} 掉落 ${id}`,
        ).toBeTruthy();
        expect(p).toBeGreaterThan(0);
        expect(p).toBeLessThanOrEqual(1);
        dropped.add(id);
      }
    }
    for (const id of POTION_ORDER) expect(dropped.has(id), `没有怪掉 ${id}`).toBe(true);
  });

  it('Q 默认喝回血丹：扣一瓶、按药效回血，满血不浪费', () => {
    expect(combat.quickPot).toBe('hp');
    expect(combat.pots.hp).toBe(1);
    expect(usePotion()).toBe(false);
    expect(combat.pots.hp).toBe(1);

    hurtTo(10);
    expect(usePotion()).toBe(true);
    expect(combat.hp).toBe(10 + POTIONS.hp.hp);
    expect(combat.pots.hp).toBe(0);
    expect(usePotion()).toBe(false);
  });

  it('回血不会超过生命上限', () => {
    const { maxHp } = liveStats();
    combat.pots.hpBig = 1;
    hurtTo(maxHp - 5);
    expect(usePotion('hpBig')).toBe(true);
    expect(combat.hp).toBe(maxHp);
  });

  it('背包里选了哪种药，Q 就喝哪种；没货的不能选', () => {
    expect(setQuickPotion('hpMid')).toBe(false);
    expect(setQuickPotion('nope')).toBe(false);
    expect(combat.quickPot).toBe('hp');

    combat.pots.hpMid = 2;
    expect(setQuickPotion('hpMid')).toBe(true);
    expect(combat.quickPot).toBe('hpMid');

    hurtTo(1);
    combat.level = 30;
    expect(usePotion()).toBe(true);
    expect(combat.hp).toBe(1 + POTIONS.hpMid.hp);
    expect(combat.pots.hpMid).toBe(1);
    expect(combat.pots.hp).toBe(1);
    expect(combat.quickPot).toBe('hpMid');
  });

  it('Q 槽的药喝完后换成背包里还有的最低一档；全喝完时保持原选择', () => {
    combat.level = 30;
    combat.pots.hpMid = 1;
    combat.pots.hpBig = 1;
    setQuickPotion('hpBig');

    hurtTo(1);
    expect(usePotion()).toBe(true);
    expect(combat.pots.hpBig).toBe(0);
    expect(combat.quickPot).toBe('hp');

    hurtTo(1);
    expect(usePotion()).toBe(true);
    expect(combat.quickPot).toBe('hpMid');

    hurtTo(1);
    expect(usePotion()).toBe(true);
    expect(combat.quickPot).toBe('hpMid');
    expect(POTION_ORDER.every((id) => combat.pots[id] === 0)).toBe(true);

    hurtTo(1);
    expect(usePotion()).toBe(false);
    expect(combat.hp).toBe(1);
  });

  it('捡到的药进对应的格子；Q 槽空着时捡到的药顶上，有货时不改选择', () => {
    loot.length = 0;
    spawnLoot(0, 0, 'hpMid');
    tryPickup(0, 0);
    expect(loot.length).toBe(0);
    expect(combat.pots.hpMid).toBe(1);
    expect(combat.pots.hp).toBe(1);
    expect(combat.quickPot).toBe('hp');

    combat.pots.hp = 0;
    combat.pots.hpMid = 0;
    spawnLoot(0, 0, 'hpBig');
    tryPickup(0, 0);
    expect(combat.pots.hpBig).toBe(1);
    expect(combat.quickPot).toBe('hpBig');
  });

  it('人死了不能喝药', () => {
    hurtTo(1);
    combat.dead = true;
    expect(usePotion()).toBe(false);
    expect(combat.pots.hp).toBe(1);
  });

  it('没拿到的武器装备不上；捡到后在背包里换，提示不再提数字键', () => {
    expect(equipWeapon('iron')).toBe(false);
    expect(combat.weapon).toBe('wood');

    loot.length = 0;
    spawnLoot(0, 0, 'iron');
    tryPickup(0, 0);
    expect(combat.owned.iron).toBe(true);
    expect(combat.weapon).toBe('wood');
    expect(combat.toast).toContain('背包');
    expect(combat.toast).not.toMatch(/按 \d/);

    expect(grantWeapon('iron')).toBe(false);
    expect(equipWeapon('iron')).toBe(true);
    expect(combat.weapon).toBe('iron');
  });

  it('卸下武器后是空手，攻击只剩人物底板', () => {
    expect(unequipWeapon()).toBe(true);
    expect(combat.weapon).toBe('');
    const base = statsAt(combat.level);
    expect(liveStats().atk).toBe(base.atk);
    expect(liveStats().weaponAtk).toBe(0);
    expect(liveStats().weaponName).toBe('未装备');
    expect(unequipWeapon()).toBe(false);
    expect(equipWeapon('wood')).toBe(true);
  });

  it('重置战斗会取消系统菜单的暂停', () => {
    world.paused = true;
    resetCombat();
    expect(world.paused).toBe(false);
  });

  it('技能栏分开记录电脑键盘和手机按钮，并和实际出招键一致', async () => {
    const { SKILL_BINDS } = await import('../skills/binds');
    const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
    const player = read('../hero/Player.jsx');
    const mobile = read('../mobile/MobileRightPanel.jsx');
    expect(SKILL_BINDS.map((s) => s.id)).toEqual(['attack', 'skill', 'whirl', 'wulai']);
    expect(SKILL_BINDS.map((s) => s.pc)).toEqual(['J', 'K', 'E', 'R']);
    for (const s of SKILL_BINDS) {
      expect(s.mobile, s.id).toBeTruthy();
      expect(player).toContain(`Key${s.pc}`);
    }
    expect(mobile).toContain("code: 'KeyK'");
    expect(mobile).toContain("code: 'KeyE'");
    expect(mobile).toContain("code: 'KeyR'");
    expect(mobile).toContain("emitMobilePress('KeyJ')");
    expect(read('../SystemMenu.jsx')).toContain("label: '技能'");
  });

  it('数字键不再是游戏键（换武器只在背包里）', () => {
    const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
    expect(read('../../../lib/hooks/useKeyboard.js')).not.toMatch(/Digit|Numpad/);
    expect(read('../hero/Player.jsx')).not.toMatch(/Digit|Numpad|equipWeapon/);
    expect(read('../SystemMenu.jsx')).not.toMatch(/未获得/);
    expect(read('../GameHud.jsx')).toMatch(/Escape/);
    expect(read('../hero/Player.jsx')).toMatch(/world\.paused/);
    expect(read('../monsters/Monsters.jsx')).toMatch(/world\.paused/);
  });

  it('永久成长药：极稀有数据齐全，服用后永久加属性且存档字段独立于等级', () => {
    expect(PERMANENT_ORDER).toEqual(['bodyDew', 'edgeSand', 'guardPowder', 'spiritDew']);
    for (const id of PERMANENT_ORDER) {
      const item = PERMANENT_ITEMS[id];
      expect(item.name).toBeTruthy();
      expect(item.amount).toBeGreaterThan(0);
      expect(item.cap).toBeGreaterThan(0);
      expect(item.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
    const before = liveStats();
    expect(grantPermanentItem('bodyDew')).toBe(true);
    expect(combat.permanentPots.bodyDew).toBe(1);
    expect(usePermanentItem('bodyDew')).toBe(true);
    expect(combat.permanent.maxHp).toBe(15);
    expect(liveStats().maxHp).toBe(before.maxHp + 15);
    expect(permanentUsed('bodyDew')).toBe(1);

    expect(grantPermanentItem('edgeSand')).toBe(true);
    const atkBefore = liveStats().atk;
    expect(usePermanentItem('edgeSand')).toBe(true);
    expect(liveStats().atk).toBe(atkBefore + 2);
    expect(combat.permanentPots.edgeSand).toBe(0);
    expect(combat.permanent.maxHp).toBe(15); // 等级/装备不改写永久加成
  });

  it('永久成长药不能超过全局上限，也不能无货服用', () => {
    expect(usePermanentItem('bodyDew')).toBe(false);
    for (let i = 0; i < 8; i += 1) {
      expect(grantPermanentItem('bodyDew')).toBe(true);
      expect(usePermanentItem('bodyDew')).toBe(true);
    }
    expect(permanentUsed('bodyDew')).toBe(8);
    expect(grantPermanentItem('bodyDew')).toBe(false);
    expect(usePermanentItem('bodyDew')).toBe(false);
    expect(combat.permanent.maxHp).toBe(120);

    // 服用一份加攻后，等级变化不会丢掉永久加成
    expect(grantPermanentItem('edgeSand')).toBe(true);
    expect(usePermanentItem('edgeSand')).toBe(true);
    expect(liveStats().permanentAtk).toBe(2);
    combat.level = 10;
    expect(liveStats().atk).toBe(statsAt(10).atk + WEAPONS.wood.atk + 2);
  });

  it('蓝药可用 Q/菜单服用，回蓝不超过上限', () => {
    expect(POTIONS.mp.kind).toBe('mp');
    combat.pots.mp = 1;
    combat.mp = 5;
    expect(usePotion('mp')).toBe(true);
    expect(combat.mp).toBe(5 + POTIONS.mp.mp);
    expect(combat.pots.mp).toBe(0);
    // 满蓝不浪费
    combat.pots.mpBig = 1;
    const s = liveStats();
    combat.mp = s.maxMp;
    expect(usePotion('mpBig')).toBe(false);
    expect(combat.pots.mpBig).toBe(1);
  });

  it('衣甲与配饰：默认布衣、获得装备卸下、属性合并与上限 clamp', () => {
    expect(ARMOR_ORDER.length).toBeGreaterThanOrEqual(6);
    expect(ACCESSORY_ORDER.length).toBeGreaterThanOrEqual(4);
    expect(combat.armor).toBe('cloth');
    expect(combat.ownedArmor.cloth).toBe(true);
    const base = liveStats();
    expect(base.def).toBe(statsAt(1).def + ARMORS.cloth.def);
    expect(base.maxHp).toBe(statsAt(1).maxHp + ARMORS.cloth.maxHp);

    expect(grantArmor('leather')).toBe(true);
    expect(grantArmor('leather')).toBe(false);
    expect(equipArmor('leather')).toBe(true);
    expect(liveStats().def).toBe(statsAt(1).def + ARMORS.leather.def);
    expect(unequipArmor()).toBe(true);
    expect(combat.armor).toBe('');
    expect(equipArmor('leather')).toBe(true);

    expect(grantAccessory('zhouKnot')).toBe(true);
    expect(equipAccessory('zhouKnot')).toBe(true);
    expect(liveStats().maxHp).toBe(statsAt(1).maxHp + ARMORS.leather.maxHp + ACCESSORIES.zhouKnot.maxHp);
    expect(equipAccessory('nope')).toBe(false);
    expect(unequipAccessory()).toBe(true);
    expect(combat.accessory).toBe('');
  });

  it('配饰里的针线包提高恢复效果，旧梦灯延长清雾', async () => {
    grantAccessory('asangKit');
    equipAccessory('asangKit');
    combat.pots.hp = 1;
    combat.hp = 1;
    expect(usePotion('hp')).toBe(true);
    expect(combat.hp).toBe(1 + Math.round(POTIONS.hp.hp * (1 + ACCESSORIES.asangKit.healBoost)));
    expect(liveStats().healBoost).toBeCloseTo(0.1);

    resetCombat();
    grantAccessory('oldDreamLamp');
    equipAccessory('oldDreamLamp');
    expect(liveStats().fogBoost).toBeCloseTo(0.1);
  });

  it('临时增益药：同类不叠加、计时结束失效、死亡清空', () => {
    expect(BUFF_ORDER.length).toBeGreaterThanOrEqual(4);
    expect(grantBuffItem('atkPowder', 2)).toBe(true);
    const atk0 = liveStats().atk;
    expect(useBuffItem('atkPowder')).toBe(true);
    expect(liveStats().atk).toBe(Math.round(atk0 * (1 + BUFF_ITEMS.atkPowder.amount)));
    expect(useBuffItem('atkPowder')).toBe(false); // 同类药力还在
    expect(combat.buffPots.atkPowder).toBe(1);
    // 另一类可以叠加
    expect(grantBuffItem('defOintment')).toBe(true);
    expect(useBuffItem('defOintment')).toBe(true);
    tickBuffs(BUFF_ITEMS.atkPowder.duration + 0.1);
    expect(combat.buffs.atk).toBe(0);
    expect(liveStats().atk).toBe(atk0);

    expect(grantBuffItem('focusIncense')).toBe(true);
    expect(useBuffItem('focusIncense')).toBe(true);
    expect(mpRegenRate()).toBeGreaterThan(2.2);
    combat.hp = 1;
    expect(usePotion('hp')).toBe(true);
    // 死亡清空所有临时增益
    resetCombat();
    grantBuffItem('giantSoup');
    useBuffItem('giantSoup');
    combat.hp = 1;
    return import('../stores/combatStore').then(({ takeHit }) => {
      takeHit(99999);
      expect(combat.dead).toBe(true);
      expect(combat.buffs).toEqual({ atk: 0, def: 0, maxHp: 0, mpRegen: 0 });
    });
  });
});
