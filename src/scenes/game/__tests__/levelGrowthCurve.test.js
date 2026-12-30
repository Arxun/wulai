import { describe, expect, it } from 'vitest';
import { statsAt, combat, gainXp, resetCombat, liveStats, xpToNext, BASE, LEVEL_MAX } from '../stores/combatStore';

/** 调整前的旧血/攻公式（用于对照“血量变多、30 级前攻不变”） */
function oldHp(L) { const n = L - 1; return BASE.hp + n * 8 + Math.floor(n * n * 0.04); }
function oldAtk(L) { const n = L - 1; return BASE.atk + n * 2 + Math.floor(n / 10); }

describe('等级成长曲线调整：血量垫高、30 级后攻击每级 +3', () => {
  it('1 级底板与防御不变，所有等级血量高于旧曲线', () => {
    expect(statsAt(1).maxHp).toBe(120);
    expect(statsAt(1).atk).toBe(10);
    expect(statsAt(1).def).toBe(5);
    for (let lv = 1; lv <= LEVEL_MAX; lv++) {
      expect(statsAt(lv).maxHp).toBeGreaterThanOrEqual(oldHp(lv));
      if (lv > 1) expect(statsAt(lv).maxHp).toBeGreaterThan(oldHp(lv));
    }
    expect(statsAt(20).maxHp).toBe(328);
    expect(statsAt(30).maxHp).toBe(452);
    expect(statsAt(50).maxHp).toBe(730);
  });

  it('1~30 级攻击成长与旧公式完全一致；30 级之后每升一级攻击固定 +3', () => {
    for (let lv = 1; lv <= 30; lv++) expect(statsAt(lv).atk).toBe(oldAtk(lv));
    expect(statsAt(30).atk).toBe(70);
    for (let lv = 30; lv < LEVEL_MAX; lv++) {
      expect(statsAt(lv + 1).atk - statsAt(lv).atk, `${lv}→${lv + 1} 攻增量`).toBe(3);
    }
  });

  it('真实 gainXp 升级结算使用新曲线并当场回满血', () => {
    resetCombat();
    combat.level = 30;
    combat.hp = 50;
    const hp30 = liveStats().maxHp;
    gainXp(xpToNext(30) + xpToNext(31));
    expect(combat.level).toBe(32);
    const s = liveStats();
    expect(s.atk - s.weaponAtk).toBe(76); // 白板攻：30 级 70 → 31 级 73 → 32 级 76（面板攻另含武器）
    expect(s.maxHp).toBeGreaterThan(hp30);
    expect(combat.hp).toBe(s.maxHp); // 升级回满
    resetCombat();
  });
});
