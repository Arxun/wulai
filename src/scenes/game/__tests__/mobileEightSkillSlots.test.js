import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { resetCombat, combat } from '../stores/combatStore';
import { resetStory } from '../story/storyStore';
import { giveRelic, resetRelics } from '../story/relics';
import {
  DEFAULT_MOBILE_SLOTS,
  MOBILE_SKILL_BY_POOL_ID,
  getMobileSkillSlots,
  resetMobileSkillSlots,
  assignSkillToSlot,
  swapMobileSkillSlots,
  computeMobileDockLayout,
} from '../mobile/mobileSkillSlots';
import MobileRightPanel from '../mobile/MobileRightPanel';
import MobileSkillDock from '../mobile/MobileSkillDock';
import MobileSlotPicker from '../ui/MobileSlotPicker';

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function countOccurrences(str, sub) {
  return str.split(sub).length - 1;
}

describe('移动端 8 技能按键常驻、默认格点亮与自定义摆放契约', () => {
  beforeEach(() => {
    globalThis.localStorage = makeMemoryStorage();
    resetCombat();
    resetStory();
    resetRelics();
    resetMobileSkillSlots();
    combat.level = 1;
    combat.pots = { hp: 3, mp: 2 };
  });

  afterEach(() => {
    resetMobileSkillSlots();
    resetCombat();
    resetRelics();
    delete globalThis.localStorage;
  });

  it('开局渲染老版「4 个技能键 + 弧顶 1-4/5-8 切换键」，不再 8 键摊开刷屏，也不刷「未」字占位角标', () => {
    const html = renderToString(React.createElement(MobileRightPanel));
    expect(countOccurrences(html, 'data-slot="')).toBe(4);
    for (let i = 0; i < 4; i++) {
      expect(html).toContain(`data-slot="${i}"`);
      expect(html).toContain(`data-visible-slot="${i}"`);
    }
    expect(html).not.toContain('data-slot="4"'); // 5～8 在第 2 页，按切换键才出现
    expect(html).toContain('skill-switch-btn');
    expect(html).toContain('1-4');
    expect(html).toContain('aria-label="切换到技能 5 至 8"');
    expect(html).not.toContain('is-unlearned-tag');
    // 普攻大圆钮、跳跃、闪、两瓶药全部都在
    expect(html).toContain('aria-label="普攻"');
    expect(html).toContain('aria-label="跳跃"');
    expect(html).toContain('aria-label="闪避"');
    expect(countOccurrences(html, 'dock-arc-pot__btn')).toBe(2);
  });

  it('学会默认技能后无需手动调整即在原默认槽自动点亮（data-learned=true，去掉「未」占位标）', () => {
    combat.level = 6;
    giveRelic('skillBeng'); // 崩击默认在槽 1（index 0）
    giveRelic('skillWhirl'); // 回旋斩默认在槽 2（index 1）
    const html = renderToString(React.createElement(MobileSkillDock));
    expect(html).toMatch(/<button[^>]*data-slot="0"[^>]*data-learned="true"/);
    expect(html).toMatch(/<button[^>]*data-slot="1"[^>]*data-learned="true"/);
    // 槽 0 按钮自身片段里不再含「未」角标
    const btn0 = html.match(/<button[^>]*data-slot="0"[^>]*>[\s\S]*?<\/button>/)[0];
    expect(btn0).not.toContain('>未<');
    expect(btn0).toContain('崩击');
  });

  it('自定义技能按键：已学技能可指定到技能 1～8 任意槽（自动互换）、可两槽互换、可一键恢复默认，选择器渲染 8 格与当前槽技能名', () => {
    // 把内功 springRenew 放到第 1 格（index 0），若原有技能在别处则交换
    const r1 = assignSkillToSlot(0, 'springRenew');
    expect(r1.ok).toBe(true);
    expect(getMobileSkillSlots()[0]).toBe('springRenew');
    // 把已在别格的技能指定到另一格 → 两格互换不丢配置
    const r2 = assignSkillToSlot(7, 'springRenew');
    expect(r2.ok).toBe(true);
    expect(getMobileSkillSlots()[7]).toBe('springRenew');
    expect(getMobileSkillSlots()[0]).toBe(DEFAULT_MOBILE_SLOTS[7]);

    expect(swapMobileSkillSlots(1, 6).ok).toBe(true);
    const afterSwap = getMobileSkillSlots();
    expect(afterSwap.length).toBe(8);
    // 持久化读取一致
    expect(getMobileSkillSlots()).toEqual(afterSwap);

    // MobileSlotPicker SSR：8 个按钮 + 每格显示当前技能名 + 恢复默认按钮 + 无分页提示文案
    const pickerHtml = renderToString(React.createElement(MobileSlotPicker, { kind: 'skill', poolId: 'whirl' }));
    expect(countOccurrences(pickerHtml, 'paper-place-btn')).toBeGreaterThanOrEqual(8);
    expect(pickerHtml.replace(/<!--[\s\S]*?-->/g, '')).toContain('技能 8');
    expect(pickerHtml).toContain('恢复默认摆放');
    expect(pickerHtml).toContain('切换键'); // 提示弧顶 1-4/5-8 切换键翻页
    // 第 2 格当前的技能名展示出来（方便看懂每格现在放的是什么）
    const s2Name = MOBILE_SKILL_BY_POOL_ID[getMobileSkillSlots()[1]].name;
    expect(pickerHtml).toContain(s2Name);

    resetMobileSkillSlots();
    expect(getMobileSkillSlots()).toEqual([...DEFAULT_MOBILE_SLOTS]);
  });

  it('布局恢复 1–4 环绕 4 键 + 弧顶切换键：适配手机横屏矮高度（≤305px），所有圆钮互不重叠不越界、药瓶字不压切换键', () => {
    const cgap = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy) - (a.size + b.size) / 2;
    for (const compact of [false, true]) {
      const L = computeMobileDockLayout(compact);
      expect(L.orbit).toHaveLength(4);
      expect(L.switchPos).toBeTruthy();
      expect(L.container.height).toBeLessThanOrEqual(305); // 手机横屏 390px 高也放得下
      const { width: W, height: H } = L.container;
      const allCircles = [L.attack, L.jump, L.backstep, ...L.orbit, L.switchPos, ...L.pots];
      for (const b of allCircles) {
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.top).toBeGreaterThanOrEqual(0);
        expect(b.left + b.size).toBeLessThanOrEqual(W);
        expect(b.top + b.size).toBeLessThanOrEqual(H);
      }
      for (let i = 0; i < allCircles.length; i++) {
        for (let j = i + 1; j < allCircles.length; j++) {
          expect(cgap(allCircles[i], allCircles[j])).toBeGreaterThanOrEqual(4);
        }
      }
      // 药瓶下方文字不压切换键
      const lowestPotBottomWithLabel = Math.max(...L.pots.map((p) => p.top + p.size + 15));
      expect(lowestPotBottomWithLabel).toBeLessThan(L.switchPos.top);
      // 跳跃/闪方框与技能/切换方框也不相交
      for (const extra of [L.jump, L.backstep]) {
        for (const o of [...L.orbit, L.switchPos]) {
          const overlap = !(extra.left + extra.size <= o.left || extra.left >= o.left + o.size || extra.top + extra.size <= o.top || extra.top >= o.top + o.size);
          expect(overlap).toBe(false);
        }
      }
    }
  });
});

describe('圆形技能钮触摸命中区契约（防方框角误触相邻钮）', () => {
  it('skill-arc 技能钮与普攻钮均带 clip-path: circle(50%)，命中区严格为圆', () => {
    const css = fs.readFileSync('src/scenes/game/ui/gameUi.css', 'utf8');
    expect(css).toContain('clip-path: circle(50%)');
    expect(css).toMatch(/\.skill-arc-btn\.mobile-skills__btn\s*\{[^}]*clip-path:\s*circle\(50%\)/);
  });
});
