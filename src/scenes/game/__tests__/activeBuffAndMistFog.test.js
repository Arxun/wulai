import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { combat, world, useBuffItem, grantBuffItem, tickBuffs } from '../stores/combatStore';
import ActiveBuffBar, { collectActiveBuffEntries } from '../ui/ActiveBuffBar';
import { giveRelic, resetRelics } from '../story/relics';
import { sprinkle, sprinkleBlockReason } from '../story/mist';
import { songMistFogRange, SONG_FOG_BASE, SONG_FOG_CLEARED } from '../maps/songjie/Scene';
import { loadMap } from '../maps/registry';

afterEach(() => {
  combat.buffs = { atk: 0, def: 0, maxHp: 0, mpRegen: 0, speed: 0, cleanse: 0 };
  combat.slow = 0;
  world.mistClear = 0;
  world.mistClearTotal = 0;
  resetRelics();
});

describe('驱雾散画面退雾与限时道具倒计时反馈', () => {
  it('驱雾散撒开后画面雾距范围真实拉大（松间石阶 scene.fog 随 mistClear 平滑插值）', async () => {
    const base = songMistFogRange(0);
    expect(base.near).toBeCloseTo(8, 5);
    expect(base.far).toBeCloseTo(34, 5);
    const clear = songMistFogRange(1);
    expect(clear.near).toBeGreaterThan(base.near * 2.5);
    expect(clear.far).toBeGreaterThan(base.far * 2);
    expect(SONG_FOG_CLEARED.far).toBeGreaterThan(SONG_FOG_BASE.far + 40);

    // 源码验证 DeepMist 每帧把插值写进 scene.fog.near / far，而不是只改数值
    const src = fs.readFileSync('src/scenes/game/maps/songjie/Scene.jsx', 'utf8');
    expect(src).toContain('scene.fog.near = range.near');
    expect(src).toContain('scene.fog.far = range.far');

    await loadMap('songjie');
    giveRelic('mistPack');
    world.mistClear = 0;
    expect(sprinkle('mistPack')).toBe(true);
    expect(world.mistClear).toBeGreaterThanOrEqual(28);
    expect(world.mistSourceName).toBe('驱雾散');
    expect(sprinkleBlockReason('mistPack')).not.toBe('');

    // HUD 上立即出现清雾倒计时条目
    const list = collectActiveBuffEntries();
    const m = list.find((x) => x.key === 'mist');
    expect(m).toBeTruthy();
    expect(m.effect).toContain('雾已退开');
    expect(m.left).toBeGreaterThan(0);
  });

  it('所有时效药瓶服用后出现在倒计时条，含具体加成与剩余秒数，随时间推进倒数并到点消失', () => {
    combat.buffs = { atk: 0, def: 0, maxHp: 0, mpRegen: 0, speed: 0, cleanse: 0 };
    expect(collectActiveBuffEntries()).toHaveLength(0);

    // 烈骨散（45s 攻击+15%）与神行散（45s 移速+20%）与清苔散（6s 免缠）
    for (const id of ['atkPowder', 'swiftPowder', 'cleansePowder']) {
      combat.buffPots[id] = 1;
      expect(useBuffItem(id)).toBe(true);
    }
    let list = collectActiveBuffEntries();
    const atk = list.find((x) => x.key === 'buff:atkPowder');
    const spd = list.find((x) => x.key === 'buff:swiftPowder');
    const cln = list.find((x) => x.key === 'buff:cleansePowder');
    expect(atk).toMatchObject({ name: '烈骨散', effect: '攻击 +15%', duration: 45 });
    expect(spd).toMatchObject({ name: '神行散', effect: '移速 +20%', duration: 45 });
    expect(cln).toMatchObject({ effect: '解缠 · 免缠绕', duration: 6 });
    expect(atk.left).toBeCloseTo(45, 5);

    // 模拟走 10 秒：倒计时必须减少 10 秒
    tickBuffs(10);
    list = collectActiveBuffEntries();
    expect(list.find((x) => x.key === 'buff:atkPowder').left).toBeCloseTo(35, 5);
    // 清苔散 6 秒已到期从列表消失
    expect(list.find((x) => x.key === 'buff:cleansePowder')).toBeUndefined();

    // SSR 渲染组件检查文本（含剩余秒数与进度条类）
    const html = renderToStaticMarkup(React.createElement(ActiveBuffBar));
    expect(html).toContain('烈骨散');
    expect(html).toContain('攻击 +15%');
    expect(html).toContain('剩余35秒');
    expect(html).toContain('abuff__bar-fill');

    // 剩余最后 8 秒进入快失效预警态
    tickBuffs(29);
    const htmlSoon = renderToStaticMarkup(React.createElement(ActiveBuffBar));
    expect(htmlSoon).toContain('is-expiring');
  });

  it('苔缠减速显示为负面倒计时，清苔散/清雾解毒后立刻消失', () => {
    combat.slow = 7;
    let list = collectActiveBuffEntries();
    expect(list.some((x) => x.key === 'debuff:slow' && x.effect.includes('移速'))).toBe(true);
    // 清苔散立即驱散
    combat.buffPots.cleansePowder = 1;
    expect(useBuffItem('cleansePowder')).toBe(true);
    list = collectActiveBuffEntries();
    expect(list.find((x) => x.key === 'debuff:slow')).toBeUndefined();
    // 清苔散的 6 秒防缠增益本身有倒计时显示
    expect(list.find((x) => x.key === 'buff:cleansePowder')).toBeTruthy();
  });

  it('样式在 heroHud.css 后加载且指针穿透不挡鼠标；CombatHud 挂载顺序正确', () => {
    const appSrc = fs.readFileSync('src/App.jsx', 'utf8');
    expect(appSrc.indexOf('activeBuffBar.css')).toBeGreaterThan(appSrc.indexOf('heroHud.css'));
    const css = fs.readFileSync('src/scenes/game/ui/activeBuffBar.css', 'utf8');
    expect(css).toContain('pointer-events: none');
    const hudSrc = fs.readFileSync('src/scenes/game/GameHud.jsx', 'utf8');
    expect(hudSrc).toContain('<ActiveBuffBar />');
    expect(hudSrc.indexOf('<ActiveBuffBar />')).toBeGreaterThan(hudSrc.indexOf('<CombatHud mobileCompact'));
  });
});
