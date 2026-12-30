import fs from 'node:fs';
import { describe, expect, it, afterEach } from 'vitest';
import {
  BOTTOM_SLOT_DEFAULT_CODES,
  getBottomSlotCodes,
  setBottomSlotCode,
  resetBottomSlotCodes,
  resolveBottomSlot,
  resolveSkillForCode,
  bindSkillToBottomSlot,
  executeBottomSlot,
} from '../ui/bottomBarSlots';
import { applyRelics } from '../story/relics';
import { bindExtraKey, getEteruKeyCodes } from '../skills/keybinds';
import { combat } from '../stores/combatStore';

describe('底部 9 技能 + 2 道具快捷位可自定义且按「键对应技能」进栏', () => {
  afterEach(() => {
    resetBottomSlotCodes();
    applyRelics({});
  });

  it('默认 11 槽位键为 K E R T G 1 2 3 4 Q X，道具槽始终对应快捷药/回蓝药功能', () => {
    resetBottomSlotCodes();
    expect(getBottomSlotCodes()).toEqual([...BOTTOM_SLOT_DEFAULT_CODES]);
    expect(getBottomSlotCodes()).toHaveLength(11);

    applyRelics({ skillBeng: 1 });
    const s0 = resolveBottomSlot(0);
    expect(s0.keyLabel).toBe('K');
    expect(s0.skill?.name).toBe('崩击');

    const s9 = resolveBottomSlot(9);
    const s10 = resolveBottomSlot(10);
    expect(s9.isPotion && s9.potType === 'quick').toBe(true);
    expect(s10.isPotion && s10.potType === 'mp').toBe(true);
  });

  it('自定义槽位键后：槽内按「该键当前绑定的已习得技能」显示——未对应留空槽，技能改键对应上即自动进槽', () => {
    resetBottomSlotCodes();
    applyRelics({ skillBeng: 1, skillWhirl: 1 });
    // 把武功槽 1 的槽位键从 K 改成 M（崩击此时还在 K 上）
    expect(setBottomSlotCode(0, 'KeyM').ok).toBe(true);
    let s0 = resolveBottomSlot(0);
    expect(s0.keyLabel).toBe('M');
    expect(s0.skill).toBeNull(); // 没有已习得技能绑在 M 上 -> 空槽只留 M 角标

    // 改建崩击的自定义键到 M -> 与槽位键对应上 -> 槽内立刻出现崩击
    bindExtraKey('heavy', 'KeyM');
    s0 = resolveBottomSlot(0);
    expect(s0.skill?.name).toBe('崩击');
    expect(resolveSkillForCode('KeyM')?.name).toBe('崩击');

    // 一键把「回旋斩」对应到槽 1（已改到 M 的槽）：bindSkillToBottomSlot 会把回旋斩键改到 M（外功 extras 冲突自动转移）
    // 先把槽 0 改到 H 键测试术法一键入槽
    resetBottomSlotCodes();
    applyRelics({ skillYinxing: 1 });
    const meteorDef = { type: 'eteru', d: { key: '6' } };
    const res = bindSkillToBottomSlot(8, meteorDef); // 把陨石天降改到槽 8 的键 Digit4
    expect(res.ok).toBe(true);
    const s8 = resolveBottomSlot(8);
    expect(s8.keyLabel).toBe('4');
    expect(s8.skill?.name).toBe('陨石天降'); // 陨石（原默认 6）成功出现在底部 4 号槽！
    expect(getEteruKeyCodes().indexOf('Digit4')).toBe(5);
  });

  it('两个槽位键冲突自动交换不重复；执行道具槽只消耗一瓶药不重复扣', () => {
    resetBottomSlotCodes();
    // 槽 0 (K) 改成 KeyE（当前槽 1 键）-> 交换：槽 0 为 E、槽 1 为 K
    expect(setBottomSlotCode(0, 'KeyE').ok).toBe(true);
    const codes = getBottomSlotCodes();
    expect(codes[0]).toBe('KeyE');
    expect(codes[1]).toBe('KeyK');
    expect(new Set(codes).size).toBe(11);

    // 禁改移动键
    expect(setBottomSlotCode(0, 'KeyW').ok).toBe(false);

    // 执行道具槽 10（回蓝药）只扣 1 瓶
    const prevPots = { ...combat.pots };
    const prevMp = combat.mp;
    try {
      combat.pots.mp = 3; combat.pots.mpBig = 0;
      combat.mp = 0; // 法力空时可喝
      executeBottomSlot(10);
      expect(combat.pots.mp).toBe(2); // 只扣一瓶不双扣
    } finally {
      combat.pots = prevPots;
      combat.mp = prevMp;
    }
  });

  it('键盘监听统一接管已自定义/槽位键（window capture + stopImmediatePropagation 防重复释放），UI 含大 tab 与修改快捷键入口', () => {
    const src = fs.readFileSync('src/scenes/game/ui/bottomBarSlots.js', 'utf8');
    expect(src).toContain("window.addEventListener('keydown', onBottomBarKeyDown, true)");
    expect(src).toContain('e.stopImmediatePropagation()');

    const sb = fs.readFileSync('src/scenes/game/ui/SkillBindScreen.jsx', 'utf8');
    expect(sb).toContain('paper-skill-modes--lg');
    expect(sb).toContain('修改快捷键');
    expect(sb).toContain("mode === 'hotbarKeys'");

    const css = fs.readFileSync('src/scenes/game/ui/gameUi.css', 'utf8');
    expect(css).toContain('.paper-skill-modes--lg > .paper-chip');
    expect(css).toContain('font-size: 16px');

    const pq = fs.readFileSync('src/scenes/game/ui/PcQuickPotions.jsx', 'utf8');
    expect(pq).toContain('getBottomSlotCodes()');
  });
});
