import { story } from './storyStore';
import { cutscene } from './cutsceneStore';
import { flightOverlay } from './escortFlightOverlayStore';

/**
 * 剧情演出是否进行中（普通/内联对话、CG 图卡、道人御剑飞行覆盖层）。
 * 演出期间禁止打开系统菜单与执行存档/读档，避免一次性 after/onDone 闭包跨档残留或半截链状态入档。
 * 只依赖纯 store 对象（不引 chapter1/saveStore），杜绝循环依赖。
 */
export function isStoryPresentationBusy() {
  return Boolean(story.talkId || cutscene.active || flightOverlay.active);
}
