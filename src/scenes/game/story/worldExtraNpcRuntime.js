// 新增场景 NPC 的对话交互运行时（纯分发，不 import chapter1 以避免循环依赖）。
import { playScript } from './script';
import { getWorldExtraNpcBySpotId, WORLD_NPC_CHARACTERS } from '../maps/worldExtraNpcData';

/** 若 spotId 属于新增场景 NPC 则播放其首次/复聊多分支对话并返回 true（表示已消费交互）；否则返回 false。 */
export function handleWorldExtraNpcInteract(spotId, chapterState) {
  const npc = getWorldExtraNpcBySpotId(spotId);
  if (!npc) return false;
  const ch = WORLD_NPC_CHARACTERS[npc.assetId] || {};
  const metFlag = npc.metFlag || ch.metFlag;
  const firstStart = npc.firstStart || ch.firstStart;
  const repeatStart = npc.repeatStart || ch.repeatStart;
  // 茶寮老道人秘方便门：未习得合药秘方时，点「内院茶寮老道」优先播放秘方教学（主线陆沉处也会自动串联；此处兜底老档与漏学玩家）。
  // 注意必须按专属点位 spotId 匹配而非共用立绘 assetId：tghostTeaElder 立绘同时被长路茶担老翁/外院茶叟/井道巡符老道共用，按立绘匹配会误伤路人闲聊。
  if (npc.spotId === 'wnNpc065' && chapterState && !chapterState.ch6AlchemyLearned) {
    playScript('ch6-alchemy-learn-1', () => {
      chapterState.ch6AlchemyLearned = true;
    });
    return true;
  }
  if (!metFlag || !firstStart || !repeatStart) return false;
  const firstTime = !(chapterState && chapterState[metFlag]);
  playScript(firstTime ? firstStart : repeatStart);
  return true;
}
