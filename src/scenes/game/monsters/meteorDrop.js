/**
 * 「陨星残铁」全章节通用刷取掉落（合成陨星令的唯一原料）。
 * - 直接进 relics 的材料背包（不掉落地面模型，走近拾取也不会漏捡）；
 * - 所有地图普通小怪均可掉，避免松针那种只在前期图有的材料把后期配方卡死；
 * - 稀有材料掉率低一些：黄山练级图 15%（0.15），其余地图普通怪 8%（0.08）；Boss 与 Boss 系召唤物不掉。
 */
import { giveMat } from '../story/relics';
import { getMapId } from '../maps/registry';

export const METEOR_IRON_CHANCE_DEFAULT = 0.08;
export const METEOR_IRON_CHANCE_HUANGSHAN = 0.15;

export function meteorIronChanceForMap(mapId) {
  return mapId === 'huangshan' ? METEOR_IRON_CHANCE_HUANGSHAN : METEOR_IRON_CHANCE_DEFAULT;
}

export function rollMeteorIronDrop(m, spec, rand = Math.random, mapId = null) {
  if (!m || spec?.boss || m.bossAi || m.noDrop) return false;
  let mid = mapId;
  if (mid == null) {
    try { mid = getMapId(); } catch { mid = null; }
  }
  if (rand() >= meteorIronChanceForMap(mid)) return false;
  giveMat('meteorIron', 1);
  return true;
}
