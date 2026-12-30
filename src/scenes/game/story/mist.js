import { combat, liveStats, world } from '../stores/combatStore';
import { hasRelic, matCount, takeMat, takeRelic } from './relics';
import { getMapId } from '../maps/registry';

/** 松间石阶深雾。驱雾散按下之后，这一小段时间不再迷向、不再磨血。 */
/** 当前不可撒雾的原因（无则返回空串）：只允许在松间石阶深雾使用，且当前清雾仍在生效时不重复扣包。 */
export function sprinkleBlockReason(source) {
  if (source !== 'mistPack' && source !== 'resin' && source !== 'phosphor') return '此物不能用来驱雾';
  if (getMapId() !== 'songjie') return '这里没有浓雾，留到松间石阶深雾再用';
  if ((world.mistClear || 0) > 2) return '雾已经退开中，等这阵药力散了再用';
  return '';
}

export function sprinkle(source) {
  if (sprinkleBlockReason(source)) {
    combat.toast = sprinkleBlockReason(source);
    combat.toastAge = 2.2;
    return false;
  }
  const baseSeconds = source === 'mistPack' ? 28 : source === 'resin' ? 14 : 12;
  const seconds = baseSeconds * (1 + (liveStats().fogBoost || 0));
  const spent = source === 'phosphor' ? takeMat('phosphor') : takeRelic(source);
  if (!spent) return false;
  world.mistClear = Math.max(world.mistClear || 0, seconds);
  world.mistClearTotal = world.mistClear;
  world.mistSourceName = source === 'mistPack' ? '驱雾散' : source === 'resin' ? '松脂块' : '磷粉';
  world.mistLost = false;
  combat.slow = 0;
  combat.poison = 0;
  combat.poisonTick = 0;
  combat.toast = source === 'mistPack' ? '驱雾散散开了，雾退开一圈' : '潮气压下去一点';
  combat.toastAge = 2.2;
  return true;
}

export function drinkCraft(recipe) {
  if (!recipe?.heal || combat.dead) return false;
  const max = liveStats().maxHp;
  combat.hp = Math.min(max, combat.hp + recipe.heal);
  if (recipe.clearSlow) { combat.slow = 0; combat.poison = 0; combat.poisonTick = 0; }
  combat.toast = recipe.heal >= 15 ? '干粮垫上了' : '清苔水喝下去，腿脚轻一点';
  combat.toastAge = 1.8;
  return true;
}

export function canSprinkle(source) {
  if (sprinkleBlockReason(source)) return false;
  if (source === 'phosphor') return matCount('phosphor') > 0;
  return hasRelic(source);
}
