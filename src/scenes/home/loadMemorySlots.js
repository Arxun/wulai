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
