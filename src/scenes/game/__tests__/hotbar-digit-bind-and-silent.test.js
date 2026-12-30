import { describe, expect, it } from 'vitest';

describe('术法底部 1~4 数字槽按改键映射 + 未习得术法静默不弹提示', () => {
  it('把陨石天降（默认 Digit6）改到数字键 4，底部 4 号格映射与按键盘 4 实际释放的都是陨石，原裂天自动换到 6 不丢键', async () => {
    const kb = await import('../skills/keybinds');
    const prevCodes = kb.getEteruKeyCodes();
    try {
      kb.resetEteruKeyCodes();
      const defCodes = kb.getEteruKeyCodes();
      expect(defCodes[5]).toBe('Digit6'); // 陨石默认在 6
      // 改前 4 号格映射到 index 3（裂天斩）
      expect(defCodes.indexOf('Digit4')).toBe(3);

      // 把第 6 个术法（陨石天降，index=5）改绑到数字键 Digit4
      const r = kb.setEteruKeyCode(5, 'Digit4');
      expect(r.ok).toBe(true);

      const after = kb.getEteruKeyCodes();
      // 底部第 4 格（Digit4）映射到的术法索引 = 5（陨石天降）
      expect(after.indexOf('Digit4')).toBe(5);
      // 原占 Digit4 的裂天斩（index=3）被交换到 Digit6（或原 prevCode 即 Digit6），不丢键
      expect(after.indexOf('Digit6')).toBe(3);
      expect(new Set(after).size).toBe(6); // 6 个术法键依然互不重复

      // 验证键盘按 Digit4 经 resolveBoundSkillCode 反查到的也是 index 5（与底部栏格子完全一致）
      const hit = kb.resolveBoundSkillCode('Digit4');
      expect(hit).toBeTruthy();
      expect(hit.kind === 'eteru' || hit.kind === 'skill' || hit.index === 5).toBe(true);
      expect(hit.index).toBe(5);
    } finally {
      for (let i = 0; i < 6; i++) kb.setEteruKeyCode(i, prevCodes[i]);
      kb.resetEteruKeyCodes();
      for (let i = 0; i < 6; i++) if (prevCodes[i] !== kb.getEteruKeyCodes()[i]) kb.setEteruKeyCode(i, prevCodes[i]);
    }
  });

  it('按下未习得术法的键：evaluateEteruCast 与 requestEteruSkill 均静默返回，绝不写 combat.toast 弹解锁提示', async () => {
    const rt = await import('../skills/eteru/eteruSkillRuntime');
    const { ETERU_SKILL_DEFS } = await import('../skills/eteru/eteruSkillDefs');
    const { combat } = await import('../stores/combatStore');

    // 找一个肯定未习得的术法（构造 env 强制 unlockCtx 空，或直接挑未解锁项）
    const def = ETERU_SKILL_DEFS.find((d) => !rt.evaluateEteruCast(d).ok && rt.evaluateEteruCast(d).locked)
      || ETERU_SKILL_DEFS[3]; // 裂天斩默认未习得

    const env = { paused: false, talkActive: false, dead: false, inCar: false, cd: 0, mp: 9999, unlockCtx: {}, restrained: false };
    const ev = rt.evaluateEteruCast(def, env, false);
    expect(ev.ok).toBe(false);
    expect(ev.silent).toBe(true);
    expect(ev.reason || '').toBe(''); // 不再附带「开启xx得xx」的 reason 提示

    combat.toast = '';
    combat.toastAge = 0;
    rt.requestEteruSkill(def.key, { env });
    expect(combat.toast).toBe(''); // 按未习得术法不弹任何顶部提示条
    expect(combat.toastAge).toBe(0);
  });
});
