/**
 * 「旧的回忆」存档列表异步加载器（零 React、零静态 saveStore 依赖）。
 *
 * 只在玩家点开首页「旧的回忆」弹窗时才动态 import saveStore（进而拉取 chapter1 与各章台词 JSON），
 * 使首页首屏入口 chunk 不再静态背负全量剧情脚本；首页 preloadGame 仍会在 idle 阶段预热该模块。
 * 返回 [{ row, index }]，其中 index 保持原槽位下标（保证界面「存档 N」编号与读档槽位一致）。
 */
export async function loadMemoryRows() {
  try {
    const { readBook } = await import('../game/stores/saveStore');
    const slots = readBook()?.slots || [];
    return slots
      .map((row, index) => (row ? { row, index } : null))
      .filter(Boolean);
  } catch {
    return [];
  }
}

/** 与 saveStore 的 SAVE_PAGE_SIZE / SAVE_PAGES 保持一致（此处纯常量零依赖，防止首页静态拉 saveStore） */
export const MEMORY_PAGE_SIZE = 10;
export const MEMORY_PAGE_COUNT = 10;

/** 槽位下标（0 起）属于第几页（0 起） */
export function memoryPageOfIndex(index, pageSize = MEMORY_PAGE_SIZE) {
  const safeIdx = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  return Math.min(MEMORY_PAGE_COUNT - 1, Math.floor(safeIdx / pageSize));
}

/** 打开「旧的回忆」时默认定位：停在最近存档所在的那一页并选中该档；无存档回第 0 页且不选中 */
export function pickInitialMemorySelection(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return { page: 0, selIndex: null };
  let latest = rows[0];
  for (const r of rows) {
    if (!r || r.index == null) continue;
    if ((r.row?.savedAt || 0) >= (latest.row?.savedAt || 0)) latest = r;
  }
  return { page: memoryPageOfIndex(latest.index), selIndex: latest.index };
}

/** 某页第一个非空槽位下标（翻页时自动选中首个有效存档，找不到返回 null） */
export function firstFilledIndexOnPage(rows, page, pageSize = MEMORY_PAGE_SIZE) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const s0 = Math.max(0, Math.floor(page)) * pageSize;
  const inPage = rows.filter((r) => r && r.index >= s0 && r.index < s0 + pageSize).map((r) => r.index).sort((a, b) => a - b);
  return inPage.length ? inPage[0] : null;
}
