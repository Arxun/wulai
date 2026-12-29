import { isHanshuPackEnabled, makeHanshuEntity } from '../../story/ch7BossRuntime';

/**
 * 默认未开启 Boss 战（或测试态）返回空表，遵守第七章地图契约；
 * 玩家亲手挑战韩戍时 packOn=true 并重算怪表，把受管 Boss 实体放进 pack 供原生近战/武来/术法扣血。
 */
export function gateMonsters() {
  if (!isHanshuPackEnabled()) return [];
  return [makeHanshuEntity()];
}
