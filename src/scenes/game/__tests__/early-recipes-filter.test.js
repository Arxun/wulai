import { describe, expect, it } from 'vitest';
import { visibleBagRecipes, EARLY_STAGE_ONLY_RECIPES, bindAlchemyUnlock } from '../story/relics';

describe('材料页合成配方过滤：前两章专属配方只在第1~2章显示，第3章起不再占列表', () => {
  it('前两章地图（半山居/雨道/松间石阶）正常显示驱雾散、清苔水、干粮和清心露', () => {
    bindAlchemyUnlock(() => false);
    for (const mapId of ['banshan', 'yudao', 'yudao-east', 'yudao-west', 'songjie']) {
      const ids = visibleBagRecipes({}, mapId).map((r) => r.id);
      for (const earlyId of EARLY_STAGE_ONLY_RECIPES) expect(ids).toContain(earlyId);
      expect(ids).toContain('mp-dew'); // 清心露保留
      expect(ids).not.toContain('alch-hp-mid'); // 未学秘方不显示
    }
  });

  it('第3章起及后期地图不再显示驱雾散/清苔水/干粮，但保留清心露与秘方（已学时）', () => {
    for (const mapId of ['bujian', 'bujian-edge', 'huangshan', 'ch4-luanshi', 'ch5-market-a', 'ch6-inner', 'ch8-fall', 'ch9-pine']) {
      const ids = visibleBagRecipes({}, mapId).map((r) => r.id);
      for (const earlyId of EARLY_STAGE_ONLY_RECIPES) expect(ids, `${mapId} 不应显示 ${earlyId}`).not.toContain(earlyId);
      expect(ids).toContain('mp-dew');
    }
    bindAlchemyUnlock(() => true);
    const lateIds = visibleBagRecipes({}, 'ch8-fall').map((r) => r.id);
    expect(lateIds).toEqual(['mp-dew', 'alch-hp-mid', 'alch-mid-big', 'alch-mp-big']);
    bindAlchemyUnlock(() => false);
  });
});
