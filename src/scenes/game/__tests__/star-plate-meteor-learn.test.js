import fs from 'node:fs';
import { describe, expect, it, afterEach } from 'vitest';
import { chapter, spots } from '../story/chapter1';
import { setMapId, getMapId } from '../maps/registry';
import { applyRelics, hasRelic, matCount } from '../story/relics';
import { combat } from '../stores/combatStore';
import { closeTalkForce } from '../story/storyStore';
import { eteruUnlockStatus } from '../skills/skillUnlocks';
import { tickSkillProgression } from '../skills/skillProgression';
import {
  STAR_PLATE_POS,
  STAR_PLATE_COMPANIONS,
  STAR_PLATE_SPOT_ID,
  buildStarPlateLearnLines,
  startStarPlateEvent,
  grantStarPlateMeteor,
} from '../story/starPlateScene';

describe('观星台古星图石盘专属剧情参悟习得「陨石天降」（谢孤鸿不教陨石）', () => {
  afterEach(() => {
    closeTalkForce();
    applyRelics({});
    if (chapter.qflags) delete chapter.qflags.starPlateSceneOn;
    chapter.picked.starPlateGranted = false;
    chapter.picked.starPlateSceneStarted = false;
    chapter.picked.yinxingSceneDone = false;
    chapter.where = 'banshan';
  });

  it('石盘与两侧同伴立牌点位碰撞安全、不压观星台旧碑热点、离入口出生点很远', async () => {
    const reg = await import('../maps/registry');
    await reg.enterMap('ch6-outer');
    const g = await import('../maps/ground');
    for (const p of [STAR_PLATE_POS, STAR_PLATE_COMPANIONS.wanning, STAR_PLATE_COMPANIONS.qingwu]) {
      expect(g.resolvePlayerObstacles(p.x, p.z, { ignoreSu7: true }).hit).toBe(false);
      expect(Number.isFinite(g.terrainHeight(p.x, p.z))).toBe(true);
    }
    expect(Math.hypot(STAR_PLATE_POS.x - (-36.0), STAR_PLATE_POS.z - (-14.8))).toBeGreaterThanOrEqual(3.5);
    expect(Math.hypot(STAR_PLATE_POS.x - 0, STAR_PLATE_POS.z - 68)).toBeGreaterThan(60); // 绝不在出生点门口白捡

    // spots 注册与完成后撤下
    const prevMap = getMapId();
    try {
      setMapId('ch6-outer');
      chapter.where = 'ch6-outer';
      chapter.picked.starPlateGranted = false;
      applyRelics({});
      expect(spots().some((s) => s.id === STAR_PLATE_SPOT_ID)).toBe(true);
      chapter.picked.starPlateGranted = true;
      expect(spots().some((s) => s.id === STAR_PLATE_SPOT_ID)).toBe(false);
    } finally {
      setMapId(prevMap);
      chapter.where = 'banshan';
    }
  });

  it('专属小剧场是三人剧情（晚宁识盘/青芜护人/小武山印自悟），含一生十回古篆代价与三枚旧令来历，台词不带括号动作', () => {
    const lines = buildStarPlateLearnLines();
    expect(lines.length).toBeGreaterThanOrEqual(16);
    const names = new Set(lines.map((l) => l.name));
    expect(names.has('小武')).toBe(true);
    expect(names.has('晚宁')).toBe(true);
    expect(names.has('青芜')).toBe(true);
    const full = lines.map((l) => l.text).join('\n');
    expect(full).toContain('山印');
    expect(full).toContain('一生十回');
    expect(full).toContain('陨石天降');
    expect(full).toContain('陨星令');
    for (const l of lines) {
      expect(l.text).not.toMatch(/[（(][^）)]*[）)]/); // 遵守台词正文无括号动作契约
    }
  });

  it('主动交互触发剧情：先开播立牌在场不立即给功；剧情播完 after 才授予 skillYinxing+3令并收起立牌、写持久旗标、不重复发', () => {
    applyRelics({});
    const qflags = {};
    chapter.qflags = qflags;
    chapter.picked.starPlateGranted = false;
    chapter.picked.starPlateSceneStarted = false;
    chapter.picked.yinxingSceneDone = false;

    let capturedAfter = null;
    const fakePlay = (lines, after) => { capturedAfter = after; };
    expect(startStarPlateEvent(chapter, fakePlay, combat)).toBe(true);
    expect(typeof capturedAfter).toBe('function');
    expect(chapter.picked.starPlateSceneStarted).toBe(true);
    expect(qflags.starPlateSceneOn).toBe(true); // 剧场立牌亮起
    expect(hasRelic('skillYinxing')).toBe(false); // 播剧情期间还没学会，不是按一下直接塞

    // 播完执行 after
    capturedAfter();
    expect(hasRelic('skillYinxing')).toBe(true);
    expect(eteruUnlockStatus('6').ok).toBe(true); // 术法「陨石天降」正式解锁
    expect(matCount('meteorToken')).toBe(3); // 首赠 3 枚旧令
    expect(chapter.picked.starPlateGranted).toBe(true);
    expect(chapter.picked.yinxingSceneDone).toBe(true);
    expect(qflags.starPlateSceneOn).toBe(false); // 临时立牌收起
    expect(JSON.parse(JSON.stringify(chapter.picked)).starPlateGranted).toBe(true); // 入档

    // 再次触发被拒绝，不重复刷赠
    expect(startStarPlateEvent(chapter, fakePlay, combat)).toBe(false);
    expect(matCount('meteorToken')).toBe(3);
  });

  it('Esc 中途跳过防吞补发：starPlateSceneStarted 已记但未授予时下一 tick 自动补发并收立牌', () => {
    applyRelics({});
    chapter.qflags = chapter.qflags || {};
    chapter.picked.starPlateGranted = false;
    chapter.picked.starPlateSceneStarted = true;
    chapter.picked.yinxingSceneDone = false;
    chapter.qflags.starPlateSceneOn = true;
    closeTalkForce();

    tickSkillProgression(0.2, { mapId: 'ch6-outer', chapter, monsters: [] });
    expect(hasRelic('skillYinxing')).toBe(true);
    expect(chapter.picked.starPlateGranted).toBe(true);
    expect(chapter.qflags.starPlateSceneOn).toBe(false);
    void grantStarPlateMeteor;
  });
});
