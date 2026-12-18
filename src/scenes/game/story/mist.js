import { combat, liveStats, world } from '../stores/combatStore';
import { hasRelic, matCount, takeMat, takeRelic } from './relics';

/** 松间石阶深雾。驱雾散按下之后，这一小段时间不再迷向、不再磨血。 */
export function sprinkle(source) {
  const baseSeconds = source === 'mistPack' ? 28 : source === 'resin' ? 14 : 12;
  const seconds = baseSeconds * (1 + (liveStats().fogBoost || 0));
  const spent = source === 'phosphor' ? takeMat('phosphor') : takeRelic(source);
  if (!spent) return false;
  world.mistClear = Math.max(world.mistClear || 0, seconds);
  world.mistLost = false;
  combat.slow = 0;
  combat.toast = source === 'mistPack' ? '驱雾散散开了，雾退开一圈' : '潮气压下去一点';
  combat.toastAge = 2.2;
  return true;
}

export function drinkCraft(recipe) {
  if (!recipe?.heal || combat.dead) return false;
  const max = liveStats().maxHp;
  combat.hp = Math.min(max, combat.hp + recipe.heal);
  if (recipe.clearSlow) combat.slow = 0;
  combat.toast = recipe.heal >= 15 ? '干粮垫上了' : '清苔水喝下去，腿脚轻一点';
  combat.toastAge = 1.8;
  return true;
}

export function canSprinkle(source) {
  if (source === 'phosphor') return matCount('phosphor') > 0;
  return hasRelic(source);
}
