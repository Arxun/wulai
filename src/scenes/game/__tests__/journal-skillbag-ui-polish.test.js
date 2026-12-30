import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import JournalScreen from '../ui/JournalScreen.jsx';
import SkillBindScreen from '../ui/SkillBindScreen.jsx';
import GearBagScreen from '../ui/GearBagScreen.jsx';
import { buildJournal } from '../story/journalData';
import { chapter } from '../story/chapter1';
import { combat, ACCESSORIES, PLAYER_CRIT_RATE } from '../stores/combatStore';

describe('记事页只显主线与已接支线、技能页精简小提示、背包详细属性契约', () => {
  it('记事页：① 主线任务 + ② 多条已接支线同屏显示，未接支线不剧透，第三块江湖传闻/秘方彻底不显示', () => {
    const snap = { ...chapter, picked: { ...(chapter.picked || {}) }, qflags: { ...(chapter.qflags || {}) } };
    try {
      // 构造同时接下 3 条支线的状态（门牌/补鞋/纸鸢）
      Object.assign(chapter, {
        where: 'bujian', beat: 'hearth',
        sideDoors: 'open', sideShoes: 'open', sideKite: 'open',
      });
      chapter.picked = {};

      const sideTitles = buildJournal(chapter).sideQuests.map((q) => q.title);
      expect(sideTitles.length).toBe(3);

      const html = renderToStaticMarkup(createElement(JournalScreen, { pc: true }));
      expect(html).toContain('一 · 主线任务');
      expect(html).toContain('二 · 支线任务');
      expect(html).toContain('支线任务（3）');
      for (const t of sideTitles) expect(html).toContain(t); // 3 条已接支线全部显示
      expect(html).not.toContain('江湖传闻');
      expect(html).not.toContain('秘方');
      expect(html).not.toContain('配饰线索');
      expect(html).not.toContain('松纹护身坠');
      expect(html).not.toContain('听风铁令');

      // 未接取任何支线时：支线区为空态，不列支线名
      Object.assign(chapter, { sideDoors: 'open', sideShoes: undefined, sideKite: undefined, sideDoorsDone: false });
      chapter.sideDoors = undefined;
      const htmlNone = renderToStaticMarkup(createElement(JournalScreen, { pc: true }));
      expect(htmlNone).toContain('目前没有已接到还没办完的支线任务');
      for (const t of sideTitles) expect(htmlNone).not.toContain(t);
    } finally {
      for (const k of Object.keys(chapter)) delete chapter[k];
      Object.assign(chapter, snap);
    }
  });

  it('技能页：不再展示「习得方式」与「提示：WASD…保留键」小字提示，正常显示技能与改键控件', () => {
    const html = renderToStaticMarkup(createElement(SkillBindScreen, { pc: true }));
    expect(html).toContain('普攻');
    expect(html).not.toContain('习得方式');
    expect(html).not.toContain('提示：WASD');
    expect(html).not.toContain('当前已习得');

    // 切到术法/内功分支的源码同样没有残留习得方式小字
    const fs = require('node:fs');
    const src = fs.readFileSync('src/scenes/game/ui/SkillBindScreen.jsx', 'utf8');
    expect(src).not.toContain('习得方式');
    expect(src).not.toContain('提示：WASD');
  });

  it('背包人物属性区：展示经验、暴击率、暴击伤害、吸血、药疗、移速与奇物加成，且暴击率随配饰真实变化', () => {
    const saved = {
      level: combat.level, xp: combat.xp,
      permanent: { ...combat.permanent },
      accessory: combat.accessory,
      ownedAccessory: { ...(combat.ownedAccessory || {}) },
      innerBuffs: { ...(combat.innerBuffs || {}) },
    };
    try {
      combat.level = 1;
      combat.xp = 15;
      combat.permanent = { maxHp: 0, maxMp: 0, atk: 4, def: 2 };
      combat.accessory = '';
      combat.innerBuffs = { ironBody: 0, sharpEdge: 0 };
      combat.ownedAccessory = { ...(combat.ownedAccessory || {}) };

      const html0 = renderToStaticMarkup(createElement(GearBagScreen, { pc: true }));
      expect(html0).toContain('经验（Lv.1）');
      expect(html0).toContain('15 / 28'); // xpToNext(1) = 28
      expect(html0).toContain('暴击率');
      expect(html0).toContain('暴击伤害');
      expect(html0).toContain('吸血');
      expect(html0).toContain('药疗加成');
      expect(html0).toContain('移速');
      expect(html0).toContain('奇物攻/防');
      expect(html0).toContain('+4/+2');
      expect(Math.round(PLAYER_CRIT_RATE * 100)).toBe(16);
      expect(html0).toContain('16%'); // 基础暴击率 16%

      // 换上一件带暴击率加成的配饰，面板暴击率应按公式真实增加
      const critAccId = Object.keys(ACCESSORIES).find((id) => (ACCESSORIES[id].critChance || 0) > 0);
      if (critAccId) {
        combat.accessory = critAccId;
        combat.ownedAccessory[critAccId] = true;
        const expectedPct = Math.round(Math.min(0.55, PLAYER_CRIT_RATE + ACCESSORIES[critAccId].critChance) * 100);
        const html1 = renderToStaticMarkup(createElement(GearBagScreen, { pc: true }));
        expect(html1).toContain(`${expectedPct}%`);
      }
    } finally {
      combat.level = saved.level;
      combat.xp = saved.xp;
      combat.permanent = saved.permanent;
      combat.accessory = saved.accessory;
      combat.ownedAccessory = saved.ownedAccessory;
      combat.innerBuffs = saved.innerBuffs;
    }
  });

  it('物品详情预览恢复默认 3D 环绕（不被 plate 静态图挡住），原图用 contain 完整显示不裁切，带切换按钮', () => {
    const fs = require('node:fs');
    const gb = fs.readFileSync('src/scenes/game/ui/GearBagScreen.jsx', 'utf8');
    // 3D 判断优先于 plate，静态原图分支使用 contain 而非 cover
    expect(gb).toContain("const has3d = current.kind === 'weapon' || Boolean(pickupSpec(current.id));");
    expect(gb).toContain("maxHeight: '100%', width: 'auto', height: '100%', objectFit: 'contain'");
    expect(gb).toContain('查看原图');
    expect(gb).toContain('preview-mode-toggle');

    const ip = fs.readFileSync('src/scenes/game/ui/ItemPreview3D.jsx', 'utf8');
    expect(ip).toContain('SpinGroup'); // 3D 自动环绕组件仍在
    expect(ip).toContain('position: [0, 0.12, 3.05]'); // 相机拉远确保完整不裁切
  });
});
