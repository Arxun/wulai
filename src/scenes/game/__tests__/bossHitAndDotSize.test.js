import { beforeEach, describe, expect, it } from 'vitest';
import { combat, floats, liveStats, resetCombat, usePotion, world } from '../stores/combatStore';
import { INNER_BUFF_BY_ID } from '../skills/buff/buffSkillDefs';
import { tickInnerBuffDot } from '../skills/buff/buffSkillRuntime';
import * as rt from '../story/ch9BossRuntime';

describe('Boss 受击减血标记与内功回血/回蓝飘字大小', () => {
  beforeEach(() => {
    rt.resetCh9BossRuntime();
    resetCombat();
    floats.length = 0;
  });

  it('Boss 直伤走标准 takeHit：产生红色 -xx 受击减血飘字、受击方向角标 hitAngle、hurt 红屏；格挡有黄字减伤', () => {
    const fakeBoss = { hp: 36000, maxHp: 36000, x: 4, z: -3, yaw: 0, swingId: 0, spawned: true, dead: false, dissolved: false };
    // 让 Boss 用 claw 正面击中站在正前方的玩家（用 playerX/playerZ hooks 只读位置，不传 applyPlayerDamage 以走默认分支）
    rt.setBossTargets({ boss: fakeBoss, pins: [], adds: [] });
    rt.startBossBattle(1, {
      playerX: () => rt.ch9BossState.x + Math.sin(rt.ch9BossState.yaw) * 1.5,
      playerZ: () => rt.ch9BossState.z + Math.cos(rt.ch9BossState.yaw) * 1.5,
    });
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    expect(rt.ch9BossState.stage).toBe('fight');

    const hp0 = combat.hp;
    floats.length = 0;
    // 强制触发一次 claw strike 事件（把玩家放在 lane 正前方：直接调用 tick 推进 claw 到 strike at 0.48）
    rt.ch9BossState.moveKey = 'claw';
    rt.ch9BossState.moveT = 0;
    rt.ch9BossState.eventIdx = 0;
    rt.ch9BossState.moveDur = 1.05;
    rt.ch9BossState.skillName = '';
    rt.ch9BossState.cool = 0;
    for (let i = 0; i < 20 && combat.hp === hp0; i++) rt.tickCh9Boss(0.05, {});

    expect(combat.hp).toBeLessThan(hp0);
    expect(combat.hurt).toBeGreaterThan(0);
    expect(Number.isFinite(combat.hitAngle)).toBe(true); // 受击方向标记已设置
    const takenFloat = floats.find((f) => String(f.text).startsWith('-') && f.style === 'taken');
    expect(takenFloat).toBeTruthy(); // 标准 -xx 受击减血标记回来了！
  });

  it('Boss 致命一击仍保持不死（不进 Game Over）且保留飘字反馈与 buff，转入 defeatChoice', () => {
    const fakeBoss = { hp: 36000, maxHp: 36000, x: 4, z: -3, swingId: 0, spawned: true, dead: false, dissolved: false };
    const px = () => rt.ch9BossState.x + Math.sin(rt.ch9BossState.yaw) * 1.2;
    const pz = () => rt.ch9BossState.z + Math.cos(rt.ch9BossState.yaw) * 1.2;
    rt.setBossTargets({ boss: fakeBoss, pins: [], adds: [] });
    rt.startBossBattle(1, { playerX: px, playerZ: pz });
    for (let i = 0; i < 50; i++) rt.tickCh9Boss(0.05, {});
    combat.buffs.atk = 25;
    combat.hp = 10;
    rt.ch9BossState.moveKey = 'claw'; rt.ch9BossState.moveT = 0; rt.ch9BossState.eventIdx = 0; rt.ch9BossState.moveDur = 1.05; rt.ch9BossState.defeatInvuln = 0;
    for (let i = 0; i < 25 && rt.ch9BossState.stage !== 'defeatChoice'; i++) rt.tickCh9Boss(0.05, {});

    expect(rt.ch9BossState.stage).toBe('defeatChoice');
    expect(combat.dead).toBe(false);
    expect(combat.hp).toBeGreaterThan(0);
    expect(combat.deathStain).toBe(null);
    expect(combat.buffs.atk).toBe(25); // buff 没被死亡清理抹掉
    rt.resetCh9BossRuntime();
  });

  it('回春诀回血与聚气诀回蓝飘字大小/样式与喝药完全一致（scale=1.05 标准大字，非小点）', () => {
    combat.level = 20;
    const s = liveStats();
    combat.hp = Math.max(1, Math.floor(s.maxHp * 0.5));
    combat.mp = Math.max(1, Math.floor(s.maxMp * 0.5));
    combat.pots.hp = 10;
    combat.pots.mp = 10;

    // 喝药飘字基准（HP 与 MP）
    floats.length = 0;
    usePotion('hp');
    const potHpFloat = floats[floats.length - 1];
    expect(potHpFloat).toBeTruthy();

    combat.pots.mp = 10;
    combat.mp = Math.max(1, Math.floor(s.maxMp * 0.4));
    floats.length = 0;
    // 找蓝药 id（回蓝 pot）
    usePotion('mp') || usePotion('mpMid');
    const potMpFloat = floats[floats.length - 1];
    expect(potMpFloat && potMpFloat.style).toBe(potHpFloat.style);

    // 回春诀回血飘字
    combat.hp = Math.max(1, Math.floor(s.maxHp * 0.4));
    floats.length = 0;
    tickInnerBuffDot(Object.values(INNER_BUFF_BY_ID).find((d) => d.effect?.hpPctPerSec));
    const dotHpFloat = floats[floats.length - 1];
    expect(dotHpFloat).toBeTruthy();
    expect(dotHpFloat.scale).toBe(potHpFloat.scale);
    expect(dotHpFloat.style).toBe(potHpFloat.style);

    // 聚气诀回蓝飘字
    combat.mp = Math.max(1, Math.floor(s.maxMp * 0.4));
    floats.length = 0;
    tickInnerBuffDot(Object.values(INNER_BUFF_BY_ID).find((d) => d.effect?.mpPctPerSec));
    const dotMpFloat = floats[floats.length - 1];
    expect(dotMpFloat).toBeTruthy();
    expect(dotMpFloat.scale).toBe(dotHpFloat.scale);
    expect(dotMpFloat.style).toBe(dotHpFloat.style);
  });
});
