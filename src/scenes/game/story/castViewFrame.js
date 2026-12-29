import { chapterView } from './chapter1';

let lastToken = null;
let lastView = null;

/**
 * R3F 同一渲染帧内的 chapterView 共享快照。
 * 用法：只在 useFrame(({ clock }) => ...) 内传 clock.elapsedTime 当 token；
 * 同一帧内多个立牌/People/WanNing 共享一次 chapterView 计算。
 *
 * 边界说明：
 * - 不传 token（token == null）时直接调用原 chapterView()，绝不返回旧快照；
 * - 导出的原 chapterView() 不做任何跨帧缓存，单测/剧情事件直调仍每次 fresh 计算并触发 castStage 收尾。
 */
/** tickCastStage 等会推进舞台站位的帧内驱动执行后调用，确保同帧后续立牌读到最新站位。 */
export function invalidateChapterViewFrame() {
  lastToken = null;
  lastView = null;
}

export function chapterViewForFrame(token) {
  if (token == null) return chapterView();
  if (token !== lastToken || !lastView) {
    lastToken = token;
    lastView = chapterView();
  }
  return lastView;
}
