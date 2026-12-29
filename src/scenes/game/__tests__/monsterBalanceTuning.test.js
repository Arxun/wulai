import { describe, expect, it } from 'vitest';
import { MONSTER_KINDS } from '../monsters/kinds';

describe('用户拍板的怪物经验与难度调优数值锁', () => {
  it('乱石坡/听风台旧怪（石脊兽、风灵）经验已削弱', () => {
    expect(MONSTER_KINDS.ridgebeast.xp).toBe(400);
    expect(MONSTER_KINDS.windling.xp).toBe(320);
  });

  it('岁签小妖难度已提升（血/攻/防/移速强化）', () => {
    expect(MONSTER_KINDS.talisman.hp).toBe(1200);
    expect(MONSTER_KINDS.talisman.atk).toBe(95);
    expect(MONSTER_KINDS.talisman.def).toBe(24);
    expect(MONSTER_KINDS.talisman.speed).toBe(3.5);
    expect(MONSTER_KINDS.talisman.xp).toBe(1600);
  });

  it('血海小怪经验已下压，血棘魔剑掉率下调、山魈不掉雷纹刀', () => {
    expect(MONSTER_KINDS.soulDrowned.xp).toBe(2400);
    expect(MONSTER_KINDS.soulLantern.xp).toBe(2500);
    expect(MONSTER_KINDS.crimsonGhoul.xp).toBe(3400);
    expect(MONSTER_KINDS.bloodFiend.xp).toBe(4200);

    expect(MONSTER_KINDS.bloodFiend.drop.blood).toBe(0.05);
    expect(MONSTER_KINDS.steleBloodFiend.drop.blood).toBe(0.15);
    expect(MONSTER_KINDS.oni.drop?.storm).toBeUndefined();
  });

  it('按「刷两轮+穿掉落护甲」定档的 9 种小怪攻击力，以及界外游魂不掉赤焰矛', () => {
    // 第3章界外：常规掉落皮甲 def42~44 下每刀约 20（5.6% 血），高配皮甲+护体膏下仍掉 15
    expect(MONSTER_KINDS.brink.atk).toBe(44);
    expect(MONSTER_KINDS.brink.drop?.ember).toBeUndefined(); // 不掉赤焰矛
    expect(MONSTER_KINDS.brink.drop?.frost).toBeCloseTo(0.14); // 霜华杖等其余掉落保留

    // 第4章黄山 Lv25~28（常规掉落山行皮甲 def49）：每刀 21/25/27/33（5.3%~8.4% 血），不再 1 血刮痧
    expect(MONSTER_KINDS.pebble.atk).toBe(48);
    expect(MONSTER_KINDS.fox.atk).toBe(52);
    expect(MONSTER_KINDS.crow.atk).toBe(54);
    expect(MONSTER_KINDS.golem.atk).toBe(60);

    // 请山仪式与乱石坡/听风台 Lv28~33（常规皮甲 def52~57）：重刀 8%~10%，快攻风灵手长克制定档
    expect(MONSTER_KINDS.stone.atk).toBe(68);
    expect(MONSTER_KINDS.oni.atk).toBe(74);
    expect(MONSTER_KINDS.ridgebeast.atk).toBe(66);
    expect(MONSTER_KINDS.windling.atk).toBe(60);
  });
});
