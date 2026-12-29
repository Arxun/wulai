import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CombatHud from '../CombatHud';
import PcQuickPotions, { pickQuickMpPotion, drinkMpPotionWithFeedback, shouldHandleBluePotionKey } from '../ui/PcQuickPotions';
import { combat } from '../stores/combatStore';
import { setEteruKeyCode, setInnerBuffKeyCode, bindExtraKey } from '../skills/keybinds';
import { closeTalkForce, resetStory } from '../story/storyStore';

describe('PC 底部技能栏贴底摊开 + 右下角双药品快捷图标', () => {
  afterEach(() => {
    closeTalkForce();
    resetStory();
  });

  it('CSS 布局契约：术法栏贴最底部 14px、战斗喊话抬到 78px、右下角双药槽定位右下、PC 旧单药瓶隐藏且不影响手机', () => {
    const css = fs.readFileSync('src/scenes/game/ui/heroHud.css', 'utf8');
    const idx = css.indexOf('PC 底部布局拍板');
    expect(idx).toBeGreaterThan(0);
    const block = css.slice(idx);

    // 术法栏贴底
    const eb = block.slice(block.indexOf('.eteru-hotbar {'), block.indexOf('/* 非手机战斗喊话'));
    expect(eb).toContain('bottom: calc(14px + var(--safe-b, 0px))');
    expect(eb).not.toContain('bottom: calc(78px');

    // 右下角双药槽容器
    const qp = block.slice(block.indexOf('.pc-quick-potions {'), block.indexOf('.pc-quick-potion {'));
    expect(qp).toContain('right: calc(16px');
    expect(qp).toContain('bottom: calc(14px');
    expect(qp).toContain('display: flex');

    // 喊话抬高且不波及手机喊话
    expect(block).toContain('.battle-say:not(.battle-say--mobile)');
    expect(block).toContain('bottom: calc(78px + var(--safe-b, 0px))');

    // 旧左上药瓶只在非手机 PC 隐藏，手机选择器明确排除
    expect(block).toContain('.hud-left .chud:not(.chud--mobile) .chud-pots');
    expect(block).toContain('html.talk-open .pc-quick-potions');
  });

  it('老左上角 DOM 契约不破，手机端不渲染右下角 PC 药槽', () => {
    const html = renderToStaticMarkup(React.createElement(CombatHud, { mobileCompact: false, onOpenMenu: () => {} }));
    expect(html).toContain('chud-potion-btn');
    expect(html).toContain('快捷药');
    const m = renderToStaticMarkup(React.createElement(PcQuickPotions, { mobileCompact: true }));
    expect(m).toBe('');
  });

  it('蓝药快捷槽选药逻辑：优先清心露，清心露耗尽自动用凝神露，全空时回落清心露显示 0', () => {
    expect(pickQuickMpPotion({ mp: 3, mpBig: 2 })).toBe('mp');
    expect(pickQuickMpPotion({ mp: 0, mpBig: 2 })).toBe('mpBig');
    expect(pickQuickMpPotion({ mp: 0, mpBig: 0 })).toBe('mp');
  });

  it('蓝药快捷键 X 判定：避开对话/菜单/CG/车内/死亡/输入框/修饰键与连发', () => {
    const base = { code: 'KeyX', repeat: false, metaKey: false, ctrlKey: false, altKey: false, target: { tagName: 'DIV' } };
    expect(shouldHandleBluePotionKey(base, {})).toBe(true);
    expect(shouldHandleBluePotionKey(base, { paused: true })).toBe(false);
    expect(shouldHandleBluePotionKey(base, { talkId: 'x' })).toBe(false);
    expect(shouldHandleBluePotionKey(base, { choices: [] })).toBe(false);
    expect(shouldHandleBluePotionKey(base, { cutscene: true })).toBe(false);
    expect(shouldHandleBluePotionKey(base, { inCar: true })).toBe(false);
    expect(shouldHandleBluePotionKey(base, { dead: true })).toBe(false);
    expect(shouldHandleBluePotionKey({ ...base, repeat: true }, {})).toBe(false);
    expect(shouldHandleBluePotionKey({ ...base, target: { tagName: 'INPUT' } }, {})).toBe(false);
    expect(shouldHandleBluePotionKey({ ...base, code: 'KeyQ' }, {})).toBe(false);
  });

  it('X 键已被加入键位保护：不能绑定给术法、内功或额外技能键（且不改动原绑定）', () => {
    expect(setEteruKeyCode(0, 'KeyX').ok).toBe(false);
    expect(setInnerBuffKeyCode(0, 'KeyX').ok).toBe(false);
    expect(bindExtraKey('attack', 'KeyX').ok).toBe(false);
  });

  it('一键喝蓝药逻辑：喝对应蓝药加内力，蓝药全空给提示；Q 血药快捷位不被干扰', () => {
    const oldPots = { ...combat.pots }, oldMp = combat.mp, oldHp = combat.hp, oldQ = combat.quickPot, oldDead = combat.dead;
    try {
      combat.dead = false;
      combat.mp = 10;
      combat.pots.mp = 0;
      combat.pots.mpBig = 0;
      expect(drinkMpPotionWithFeedback()).toBe(false);
      expect(combat.toast).toContain('蓝药');

      combat.pots.mp = 2;
      combat.pots.mpBig = 1;
      combat.quickPot = 'hp';
      combat.pots.hp = 5;
      expect(drinkMpPotionWithFeedback()).toBe(true);
      expect(combat.pots.mp).toBe(1);
      expect(combat.pots.mpBig).toBe(1); // 优先用 mp，不动大蓝
      expect(combat.mp).toBeGreaterThan(10);
      expect(combat.quickPot).toBe('hp'); // Q 槽保持不变

      // 喝完最后的小蓝后，下一次自动用大蓝
      combat.pots.mp = 1; combat.mp = 10;
      expect(drinkMpPotionWithFeedback()).toBe(true);
      combat.pots.mpBig = 1;
      combat.mp = 20;
      expect(drinkMpPotionWithFeedback()).toBe(true);
      expect(combat.pots.mpBig).toBe(0);
    } finally {
      combat.pots = oldPots; combat.mp = oldMp; combat.hp = oldHp; combat.quickPot = oldQ; combat.dead = oldDead;
    }
  });
});
