import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CombatHud from '../CombatHud';
import MapHudHeader from '../MapHudHeader';

describe('左上角人物 HUD 重做（玄墨令牒 · 鎏金赤印）', () => {
  it('人物卡使用正式水墨胸像资源，保留点头像开菜单、折叠开关、气血/内力/经验条与快捷药完整契约', () => {
    expect(fs.existsSync('public/portraits/xiaowu/hud-avatar.jpg')).toBe(true);
    const html = renderToStaticMarkup(React.createElement(CombatHud, { mobileCompact: false, onOpenMenu: () => {} }));
    expect(html).toContain('/portraits/xiaowu/hud-avatar.jpg');
    expect(html).not.toContain('av-bg'); // 旧 SVG 卡通圆脸已移除
    expect(html).toContain('aria-label="小武 · 打开系统菜单"');
    expect(html).toContain('class="chud-fold-toggle"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('chud-seal');
    expect(html).toContain('chud-bar hp');
    expect(html).toContain('气血');
    expect(html).toContain('chud-bar mp');
    expect(html).toContain('内力');
    expect(html).toContain('chud-bar xp');
    expect(html).toContain('chud-xp-label');
    expect(html).toContain('chud-wep');
    expect(html).toContain('chud-potion-btn');
    expect(html).toContain('快捷药');
  });

  it('地图指北针保留恢复正北与地图 aria 标签，JSX 类名稳定供新样式直接接管', () => {
    const html = renderToStaticMarkup(React.createElement(MapHudHeader));
    expect(html).toContain('aria-label="地图：');
    expect(html).toContain('aria-label="恢复正北朝向"');
    expect(html).toContain('hud-compass__rose');
    expect(html).toContain('hud-map__name');
    expect(html).toContain('hud-map__coord');
  });

  it('新样式表在 App.css 与 gameUi.css 之后引入，非交互区域穿透点击、交互按钮可点、移动端紧凑规则齐备', () => {
    const appSrc = fs.readFileSync('src/App.jsx', 'utf8');
    const iApp = appSrc.indexOf("import './App.css';");
    const iUi = appSrc.indexOf("import './scenes/game/ui/gameUi.css';");
    const iHero = appSrc.indexOf("import './scenes/game/ui/heroHud.css';");
    expect(iApp).toBeGreaterThanOrEqual(0);
    expect(iUi).toBeGreaterThan(iApp);
    expect(iHero).toBeGreaterThan(iUi);

    const css = fs.readFileSync('src/scenes/game/ui/heroHud.css', 'utf8');
    expect(css).toContain('.hud-left .chud-main');
    expect(css).toContain('pointer-events: none');
    expect(css).toContain('.hud-left .av');
    expect(css).toContain('pointer-events: auto');
    expect(css).toContain('.mobile-game .chud--mobile .av');
    expect(css).toContain('clip-path: polygon(');
  });
});
