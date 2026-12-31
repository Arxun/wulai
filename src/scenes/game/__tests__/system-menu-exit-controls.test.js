import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import SystemMenu, { performQuitGame, returnHomeToTitle, setFullscreenMode } from '../SystemMenu';
import ControlsGuideScreen from '../ui/ControlsGuideScreen';

describe('系统菜单：退出全屏 / 返回主界面 / 退出游戏', () => {
  it('桌面壳暴露退出游戏 IPC，主进程支持退出全屏菜单项与 Mac Ctrl+Cmd+F 快捷键', () => {
    const pre = fs.readFileSync('desktop/preload.cjs', 'utf8');
    expect(pre).toContain('quitGame:');
    expect(pre).toContain('wulai:quit-app');
    const main = fs.readFileSync('desktop/main.mjs', 'utf8');
    expect(main).toContain("ipcMain.handle('wulai:quit-app'");
    expect(main).toContain('app.quit()');
    expect(main).toContain("label: '退出全屏'");
    expect(main).toContain('退出游戏');
    expect(main).toContain('isMacFsKey');
    expect(main).toContain('input.control && input.meta');
    // 原有打包契约断言保留
    expect(main).toContain("input.key === 'F11'");
  });

  it('setFullscreenMode 在桌面壳优先调 setFullscreen，在网页回退 Fullscreen API / 平台桥', () => {
    const setDesktopFs = vi.fn();
    const winDesktop = { wulaiDesktop: { isDesktop: true, setFullscreen: setDesktopFs } };
    setFullscreenMode(false, winDesktop, {});
    expect(setDesktopFs).toHaveBeenCalledWith(false);

    const exitFullscreen = vi.fn(() => Promise.resolve());
    const requestFullscreen = vi.fn(() => Promise.resolve());
    const doc = { exitFullscreen, documentElement: { requestFullscreen } };
    setFullscreenMode(false, {}, doc);
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    setFullscreenMode(true, {}, doc);
    expect(requestFullscreen).toHaveBeenCalledTimes(1);

    const bridgeFs = vi.fn();
    setFullscreenMode(false, { WulaiPlatform: { setFullscreen: bridgeFs } }, doc);
    expect(bridgeFs).toHaveBeenCalledWith(false);
  });

  it('returnHomeToTitle 派发 wulai:return-home 事件并关闭菜单；App 监听该事件切回 HomeScreen', () => {
    const events = [];
    const win = {
      CustomEvent: class CustomEvent {
        constructor(type) { this.type = type; }
      },
      dispatchEvent: (ev) => { events.push(ev.type); return true; },
    };
    const onClose = vi.fn();
    returnHomeToTitle(win, onClose);
    expect(events).toEqual(['wulai:return-home']);
    expect(onClose).toHaveBeenCalledTimes(1);

    const appSrc = fs.readFileSync('src/App.jsx', 'utf8');
    expect(appSrc).toContain("window.addEventListener('wulai:return-home', onReturnHome)");
    expect(appSrc).toContain('const onReturnHome = () => setPlaying(false);');
  });

  it('performQuitGame 桌面壳调 quitGame 关闭应用；网页端退全屏并尝试关标签页，被拦时返回 false 供界面提示', () => {
    const quitGame = vi.fn();
    const closeDesktop = vi.fn();
    const r1 = performQuitGame({ wulaiDesktop: { isDesktop: true, quitGame }, close: closeDesktop }, {});
    expect(r1).toBe(true);
    expect(quitGame).toHaveBeenCalledTimes(1);
    expect(closeDesktop).not.toHaveBeenCalled();

    const exitFullscreen = vi.fn(() => Promise.resolve());
    const closeWeb = vi.fn();
    const r2 = performQuitGame({ close: closeWeb }, { exitFullscreen, documentElement: {} });
    expect(r2).toBe(false);
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(closeWeb).toHaveBeenCalledTimes(1);
  });

  it('PC / 桌面渲染底部退出栏（退出全屏切换、返回主界面、退出游戏），纯移动端非全屏不渲染不占高度', () => {
    const htmlPc = renderToStaticMarkup(React.createElement(SystemMenu, { pc: true, onClose: () => {} }));
    expect(htmlPc).toContain('sysmenu-exitbar');
    expect(htmlPc).toContain('进入全屏');
    expect(htmlPc).toContain('返回主界面');
    expect(htmlPc).toContain('退出游戏');

    const htmlMobile = renderToStaticMarkup(React.createElement(SystemMenu, { pc: false, onClose: () => {} }));
    expect(htmlMobile).not.toContain('sysmenu-exitbar');

    const guideHtml = renderToStaticMarkup(React.createElement(ControlsGuideScreen));
    expect(guideHtml).toContain('Control + Command + F');
    expect(guideHtml).toContain('退出全屏');
  });
});
