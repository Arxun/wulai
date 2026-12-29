import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  combat, floats, resetCombat, spawnFloat, FLOAT_MAX_ACTIVE, newestFloats,
} from '../stores/combatStore';
import { ETERU_SKILL_BY_KEY } from '../skills/eteru/eteruSkillDefs';
import { applyDamageWave } from '../skills/eteru/eteruSkillRuntime';

describe('飘字可见性优化（只改飘字层，不改任何技能伤害数值）', () => {
  beforeEach(() => {
    resetCombat();
    floats.length = 0;
  });

  it('spawnFloat 数组长度恒 <= FLOAT_MAX_ACTIVE，超限时淘汰最老保留最新，绝不让新伤害排到池外', () => {
    for (let i = 0; i < 50; i++) {
      // 错开坐标避免计入堆叠偏移测试，专注验证容量淘汰
      spawnFloat(i * 10, 1, 0, `n${i}`, '#fff', 1, { style: 'skill' });
    }
    expect(FLOAT_MAX_ACTIVE).toBe(36);
    expect(floats).toHaveLength(36);
    // 最新 36 条是 n14..n49；最早被淘汰的是 n0
    expect(newestFloats(floats, 36).map((f) => f.text)).toEqual(Array.from({ length: 36 }, (_, i) => `n${i + 14}`));

    // FloatTexts 渲染必须走 newestFloats / 共享上限常量，不能写死只读 floats[0..35]
    const src = readFileSync(new URL('../FloatTexts.jsx', import.meta.url), 'utf8');
    expect(src).toContain('const POOL = FLOAT_MAX_ACTIVE');
    expect(src).toContain('const visible = newestFloats(floats, POOL)');
    expect(src).toContain('const f = visible[i]');
  });

  it('同一点连续飘字横向扇形错开不互相遮挡', () => {
    spawnFloat(0, 2, 0, '161', '#fff', 1, { style: 'skill', life: 2.5 });
    spawnFloat(0, 2, 0, '195', '#fff', 1, { style: 'skill', life: 2.1 });
    spawnFloat(0, 2, 0, '288', '#fff', 1, { style: 'crit', life: 1.8, crit: true });
    const [a, b, c] = floats;
    // 三道数字 x 方向位置差距应 > 0.6m（模型宽约 0.34m，标签宽约 0.55m，互不遮挡）
    expect(Math.abs(a.ox - b.ox)).toBeGreaterThan(0.6);
    expect(Math.abs(a.ox - c.ox)).toBeGreaterThan(0.6);
    expect(Math.abs(b.ox - c.ox)).toBeGreaterThan(0.6);

    // 渲染位置必须一出生就用 ox（不能乘 t 导致刚出生叠在一起）
    const src = readFileSync(new URL('../FloatTexts.jsx', import.meta.url), 'utf8');
    expect(src).toContain('f.x + ox + shake');
    expect(src).not.toContain('f.x + ox * t');
  });

  it('雷暴落顶只改飘字寿命与标签：mult/at/radius 原数值一分未动，且三道雷有足够同屏满亮重叠时间', () => {
    const d = ETERU_SKILL_BY_KEY['3'];
    expect(d.waves.map((w) => w.mult)).toEqual([1.3, 1.3, 1.3]);
    expect(d.waves.map((w) => w.at)).toEqual([0.35, 0.85, 1.35]);
    expect(d.waves.map((w) => w.radius)).toEqual([3.5, 3.5, 3.5]);
    expect(d.mp).toBe(22);
    expect(d.cd).toBe(8);

    const labels = d.waves.map((w) => w.floatLabel);
    expect(labels).toEqual(['第1道雷', '第2道雷', '第3道雷']);
    // skill 样式满亮比例 hold=0.54：所有波次在最后一波出现(1.35s)之后仍全部保持满亮 >=0.3s
    const lastSpawn = Math.max(...d.waves.map((w) => w.at));
    const holdEnds = d.waves.map((w) => w.at + 0.54 * w.floatLife);
    expect(Math.min(...holdEnds) - lastSpawn).toBeGreaterThanOrEqual(0.3);
  });

  it('applyDamageWave 把 wave 的 floatLife/floatLabel 传给飘字，且飘字数字与实际扣血严格一致', () => {
    const def = ETERU_SKILL_BY_KEY['3'];
    const m = { id: 1, kind: 'pebble', x: 0, z: 0, y: 0, hp: 5000, dead: false };
    const spec = { hp: 5000, def: 10, xp: 10, defX: 0, scale: 1, radius: 0.5 };
    const floatsArgs = [];
    let forceCrit = false;
    const deps = {
      monsters: () => [m],
      specOf: () => spec,
      atk: () => 150,
      maxMp: () => 100,
      rollHit: (atk, df) => {
        const base = Math.round(atk - df * 0.55);
        return forceCrit ? { dmg: Math.round(base * 1.65), crit: true } : { dmg: base, crit: false };
      },
      rollDot: (atk, df) => Math.round(atk - df * 0.55),
      noteHit: () => {},
      spawnFloat: (...args) => floatsArgs.push(args),
      gainXp: () => {},
      rollDrops: () => {},
      rollStoryMats: () => {},
      terrainY: () => 0,
      restrained: () => false,
    };
    const ctx = { ox: 0, oz: -2, yaw: 0, tx: 0, tz: 0 };

    applyDamageWave(def, def.waves[0], ctx, deps, { waveIdx: 0, runId: 9 });
    forceCrit = true;
    applyDamageWave(def, def.waves[1], ctx, deps, { waveIdx: 1, runId: 9 });

    expect(floatsArgs).toHaveLength(2);
    const [a, b] = floatsArgs;
    void a;
    // 核心契约：飘字文本 === 实际扣掉的血量，标签与寿命正确透传
    expect(Number(floatsArgs[0][3])).toBe(190); // 150*1.3 - 10*0.55 = 195 - 5.5 = 189.5 -> Math.round = 190
    expect(floatsArgs[0][6]).toMatchObject({ style: 'skill', label: '第1道雷', life: 2.5, crit: false });
    expect(floatsArgs[1][6]).toMatchObject({ style: 'crit', label: '第2道雷暴击', life: 2.1, crit: true });
    expect(m.hp).toBe(5000 - Number(floatsArgs[0][3]) - Number(floatsArgs[1][3]));

    // 其它没有配 floatLabel/floatLife 的波次（如冰霜新星）保持原默认行为：非暴 label 为空、life 走默认 undefined
    forceCrit = false;
    const frost = ETERU_SKILL_BY_KEY['2'];
    const m2 = { id: 2, kind: 'pebble', x: 0, z: 0, y: 0, hp: 5000, dead: false };
    const before = floatsArgs.length;
    applyDamageWave(frost, frost.waves[0], { ox: 0, oz: 0, yaw: 0, tx: 0, tz: 0 }, { ...deps, monsters: () => [m2] });
    expect(floatsArgs.length).toBe(before + 1);
    expect(floatsArgs[floatsArgs.length - 1][6].label).toBe('');
    expect(floatsArgs[floatsArgs.length - 1][6].life).toBeUndefined();
  });
});
