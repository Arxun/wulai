/**
 * 快捷药「鼠标点击直接喝」统一入口（左上角药瓶与底部快捷药格共用）。
 * 键盘按 Q 仍走 usePotion() 原路径；鼠标点击若喝不了（满血满蓝/没药）给出明确提示，不再静默无反应。
 */
import { combat, liveStats, usePotion, POTIONS } from '../stores/combatStore';

export function drinkQuickPotionWithFeedback() {
  const id = combat.quickPot;
  const pot = POTIONS[id];
  if (combat.dead || !pot) return false;
  if ((combat.pots[id] || 0) <= 0) {
    combat.toast = `${pot.name}喝完了 · 去背包换一瓶药，或刷山道怪补给`;
    combat.toastAge = 2.4;
    return false;
  }
  const ok = usePotion(id);
  if (!ok) {
    const isMp = (pot.kind || 'hp') === 'mp';
    const s = liveStats();
    const full = isMp ? combat.mp >= s.maxMp - 0.5 : combat.hp >= s.maxHp - 0.5;
    combat.toast = full ? `${isMp ? '真元' : '气血'}正满着，先留着${pot.name}应急吧` : `${pot.name}暂时喝不了`;
    combat.toastAge = 2.0;
  }
  return ok;
}
