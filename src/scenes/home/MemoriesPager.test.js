import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  MEMORY_PAGE_SIZE,
  MEMORY_PAGE_COUNT,
  memoryPageOfIndex,
  pickInitialMemorySelection,
  firstFilledIndexOnPage,
} from './loadMemorySlots.js';

describe('首页「旧的回忆」分页读档契约', () => {
  it('分页常量与游戏内 saveStore 完全一致（10 页 × 10 格 = 100 档）', async () => {
    const sv = await import('../game/stores/saveStore.js');
    expect(MEMORY_PAGE_SIZE).toBe(sv.SAVE_PAGE_SIZE);
    expect(MEMORY_PAGE_COUNT).toBe(sv.SAVE_PAGES);
    expect(MEMORY_PAGE_SIZE * MEMORY_PAGE_COUNT).toBe(sv.SAVE_SLOTS);
  });

  it('打开默认定位到最近存档所在页并选中它；翻页自动选中该页首个有效档', () => {
    const rows = [
      { index: 0, row: { savedAt: 100, place: '半山居' } },
      { index: 33, row: { savedAt: 9999, place: '松间石阶' } },
      { index: 15, row: { savedAt: 500, place: '黄山' } },
    ];
    expect(pickInitialMemorySelection(rows)).toEqual({ page: 3, selIndex: 33 });
    expect(memoryPageOfIndex(0)).toBe(0);
    expect(memoryPageOfIndex(9)).toBe(0);
    expect(memoryPageOfIndex(10)).toBe(1);
    expect(memoryPageOfIndex(99)).toBe(9);
    expect(firstFilledIndexOnPage(rows, 3)).toBe(33);
    expect(firstFilledIndexOnPage(rows, 1)).toBe(15);
    expect(firstFilledIndexOnPage(rows, 2)).toBeNull();
    expect(pickInitialMemorySelection([])).toEqual({ page: 0, selIndex: null });
  });

  it('Memories 渲染每页固定 10 格（含空档禁用卡）+ 10 页页码 + 上一页/下一页，且保持零静态 saveStore', () => {
    const src = fs.readFileSync('src/scenes/home/HomeScreen.jsx', 'utf8');
    expect(src).toContain('Array.from({ length: MEMORY_PAGE_SIZE }');
    expect(src).toContain('Array.from({ length: MEMORY_PAGE_COUNT }');
    expect(src).toContain('disabled={!row}');
    expect(src).toContain('读取此回忆');
    expect(src).toContain('aria-label="上一页"');
    expect(src).toContain('aria-label="下一页"');
    const staticSaveImport = /^\s*import\b(?!\s*\()[\s\S]*?from\s*['"][^'"]*saveStore/m;
    expect(src).not.toMatch(staticSaveImport);
  });
});
