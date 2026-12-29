import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const readBookMock = vi.hoisted(() => vi.fn());
vi.mock('../game/stores/saveStore', () => ({ readBook: readBookMock }));

import HomeScreen, { Memories } from './HomeScreen.jsx';
import { loadMemoryRows } from './loadMemorySlots.js';

describe('首页「旧的回忆」按需动态加载存档（不拖累首屏静态包）', () => {
  it('HomeScreen 与加载器均无 saveStore 静态 import（斩断首屏静态拉 chapter1 与 7 章 JSON 的链）', () => {
    const hsSrc = fs.readFileSync(new URL('./HomeScreen.jsx', import.meta.url), 'utf8');
    const loaderSrc = fs.readFileSync(new URL('./loadMemorySlots.js', import.meta.url), 'utf8');
    const staticSaveImport = /^\s*import\b(?!\s*\()[\s\S]*?from\s*['"][^'"]*saveStore/m;
    expect(hsSrc).not.toMatch(staticSaveImport);
    expect(loaderSrc).not.toMatch(staticSaveImport);
    expect(loaderSrc).toContain("import('../game/stores/saveStore')");
  });

  it('首屏与弹窗初始渲染同步渲染不触碰 readBook，保留原弹窗 ARIA 与按钮入口', () => {
    readBookMock.mockReset();
    readBookMock.mockReturnValue({ slots: [] });
    const homeHtml = renderToStaticMarkup(React.createElement(HomeScreen, { onNew: () => {}, onLoad: () => {} }));
    expect(homeHtml).toContain('新的开始');
    expect(homeHtml).toContain('旧的回忆');
    expect(homeHtml).not.toContain('home__veil');

    const memHtml = renderToStaticMarkup(React.createElement(Memories, { onPick: () => {}, onClose: () => {} }));
    expect(memHtml).toContain('aria-label="旧的回忆"');
    expect(memHtml).toContain('role="dialog"');
    expect(memHtml).toContain('读取中…');
    // 弹窗首帧先出骨架，真正的读档在 useEffect 动态 import 后执行
    expect(readBookMock).not.toHaveBeenCalled();
  });

  it('loadMemoryRows 走真实动态 import 读取 saveStore，保留空槽跳过的原槽位编号', async () => {
    const r1 = { level: 3, place: '半山居', map: 'banshan', savedAt: 1735000000000 };
    const r2 = { level: 7, place: '松间石阶', map: 'songjie', savedAt: 1735000100000 };
    readBookMock.mockReset();
    readBookMock.mockReturnValue({ slots: [null, r1, null, r2, null, null] });
    const rows = await loadMemoryRows();
    expect(readBookMock).toHaveBeenCalledTimes(1);
    expect(rows.map((x) => x.index)).toEqual([1, 3]);
    expect(rows[0].row).toBe(r1);
    expect(rows[1].row).toBe(r2);
  });

  it('存档读取异常时优雅回退为空列表而不抛错', async () => {
    readBookMock.mockReset();
    readBookMock.mockImplementation(() => { throw new Error('storage denied'); });
    await expect(loadMemoryRows()).resolves.toEqual([]);
  });
});
