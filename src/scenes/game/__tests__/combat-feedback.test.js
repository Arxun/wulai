import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moveOf } from '../../../lib/animation/combatMoves';
import { advanceBarState, damageFloatLook } from '../monsters/sim';
import {
  combat,
  floats,
  resetCombat,
  rollPlayerHit,
  spawnFloat,
  takeHit,
  world,
} from '../stores/combatStore';

describe('战斗反馈：暴击与飘字分型', () => {
  beforeEach(() => {
    resetCombat();
    floats.length = 0;
    world.x = 0;
    world.y = 0;
    world.z = 0;
    world.yaw = 0;
    world.lock = false;
    world.move = '';
    world.heavy = 0;
  });
  afterEach(() => vi.restoreAllMocks());

  it('暴击率吃加成，伤害按倍率放大', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const hit = rollPlayerHit(30, 0);
    expect(hit.crit).toBe(true);
    expect(hit.dmg).toBeGreaterThan(30);

    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const normal = rollPlayerHit(30, 0);
    expect(normal.crit).toBe(false);
    expect(normal.dmg).toBeLessThan(hit.dmg);
  });

  it('普攻 / 技能 / 暴击 / 灼烧各有自己的飘字样式', () => {
    expect(damageFloatLook(moveOf('stab'), false).style).toBe('enemy');
    expect(damageFloatLook(moveOf('skill'), false)).toMatchObject({ style: 'skill', label: '崩击' });
    expect(damageFloatLook(moveOf('whirl'), false)).toMatchObject({ style: 'skill', label: '' });
    expect(damageFloatLook(moveOf('stab'), true)).toMatchObject({ style: 'crit', crit: true });
    expect(damageFloatLook(moveOf('wulai'), true).label).toContain('暴击');
  });

  it('同一点的连续飘字会错开，样式和存活时间被保留', () => {
    spawnFloat(0, 1, 0, '12', '#fff', 1, { style: 'enemy' });
    spawnFloat(0, 1, 0, '24', '#ffd056', 1, damageFloatLook(moveOf('skill'), false));
    spawnFloat(0, 1, 0, '99', '#ffd056', 1, damageFloatLook(moveOf('stab'), true));
    expect(floats).toHaveLength(3);
    expect(floats[0].style).toBe('enemy');
    expect(floats[1].label).toBe('崩击');
    expect(floats[2]).toMatchObject({ style: 'crit', crit: true });
    expect(Math.hypot(floats[1].ox, floats[1].oz)).toBeGreaterThan(0.1);
    expect(floats[2].life).toBeGreaterThan(floats[0].life);
  });

  it('玩家挨打和打怪分型，并记下受击来向', () => {
    takeHit(12, { x: 0, z: 6 });
    expect(combat.hitAngle).toBeCloseTo(0);
    expect(combat.hitGuard).toBe(false);
    const front = floats[floats.length - 1];
    expect(front).toMatchObject({ style: 'taken', label: '受击', text: '-12' });

    takeHit(12, { x: -6, z: 0 });
    expect(combat.hitAngle).toBeCloseTo(Math.PI / 2);
  });

  it('格挡减半、换成金色格挡字', () => {
    world.lock = true;
    const before = combat.hp;
    takeHit(20, { x: 0, z: 5 });
    expect(combat.hitGuard).toBe(true);
    expect(before - combat.hp).toBe(10);
    const f = floats[floats.length - 1];
    expect(f).toMatchObject({ label: '格挡', color: '#ffc45a', text: '-10' });
  });
});

describe('战斗反馈：怪物血条延迟扣血', () => {
  it('掉血后保留浅色滞后条，停一下再追上；受击闪白会衰减', () => {
    const spec = { hp: 100 };
    const m = { hp: 100 };
    let st = advanceBarState(m, spec, 0.016);
    expect(st).toMatchObject({ hp: 1, lag: 1, flash: 0 });

    m.hp = 60;
    st = advanceBarState(m, spec, 0.016);
    expect(st.hp).toBeCloseTo(0.6);
    expect(st.lag).toBeCloseTo(1);
    expect(st.flash).toBeGreaterThan(0.8);

    st = advanceBarState(m, spec, 0.1);
    expect(st.lag).toBeCloseTo(1);

    st = advanceBarState(m, spec, 0.3);
    expect(st.lag).toBeLessThan(0.9);
    expect(st.lag).toBeGreaterThan(0.6);
    expect(st.flash).toBeLessThan(0.1);
  });

  it('回血时滞后条直接跟上，不留下残影', () => {
    const spec = { hp: 100 };
    const m = { hp: 50 };
    advanceBarState(m, spec, 0.016);
    advanceBarState(m, spec, 0.016);
    m.hp = 90;
    const st = advanceBarState(m, spec, 0.016);
    expect(st.lag).toBeCloseTo(0.9);
  });
});
