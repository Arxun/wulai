import fs from 'node:fs';
import { describe, expect, it, afterEach } from 'vitest';
import { chapter } from '../story/chapter1';
import { applyRelics, hasRelic, matCount } from '../story/relics';
import { combat } from '../stores/combatStore';
import { story, closeTalkForce, playLines } from '../story/storyStore';
import { tickSkillProgression } from '../skills/skillProgression';
import {
  XIE_CLOUDROAD_PNG,
  XIE_CLOUDROAD_STAND,
  XIE_CLOUDROAD_HOTSPOT_ID,
  buildXieCloudroadLearnLines,
  shouldShowXieStandOnCloudroad,
  interactXieCloudroadFarewell,
} from '../story/xieCloudroadScene';

describe('谢孤鸿第6章云海长路现身传功：立牌在场 + 来路交代 + 陨石天降与锐金诀明确习得', () => {
  afterEach(() => {
    closeTalkForce();
    applyRelics({});
    if (chapter.qflags) {
      delete chapter.qflags.xiePresentOnRoad;
      delete chapter.qflags.meteorLifeUsed;
    }
    chapter.picked.xieCloudroadSceneDone = false;
    chapter.picked.xieCloudroadGranted = false;
    chapter.picked.yinxingSceneDone = false;
    chapter.picked.ruijinSceneDone = false;
    chapter.picked.xieRoadFarewellDone = false;
    chapter.CH05_market_closed = false;
    chapter.ch5DaozhiPresent = false;
  });

  it('触发条件与立牌在场：第6章云海长路且夜市落幕、非接引人演出、安静无近身Boss时，先点亮立牌再播老谢对话', () => {
    applyRelics({});
    chapter.CH05_market_closed = true;
    chapter.ch5DaozhiPresent = false;
    chapter.qflags = chapter.qflags || {};
    delete chapter.qflags.xiePresentOnRoad;

    const ctx = { mapId: 'ch6-cloudroad', chapter, monsters: [] };
    for (let i = 0; i < 40 && !story.talkId; i++) tickSkillProgression(0.2, ctx);

    expect(story.talkId).not.toBe(''); // 传功对话已播
    expect(shouldShowXieStandOnCloudroad(chapter)).toBe(true); // 立牌在场状态已点亮
    expect(chapter.qflags.xiePresentOnRoad).toBe(true);
    expect(XIE_CLOUDROAD_PNG).toContain('xie-stand'); // 用谢孤鸿全身立牌资源

    // 来路交代：台词里明确说他从夜市一路跟来、避开接引人、不进观的原因
    const allText = [];
    // story.text 当前句 + 剩余队列文本
    allText.push(story.text || '');
    for (const q of (story.queue || [])) allText.push(q.text || '');
    // 用完整构造函数核对全台词内容更直接
    const fullText = buildXieCloudroadLearnLines(true, true).map((l) => l.text).join('\n');
    expect(fullText).toContain('跟');
    expect(fullText).toContain('接引');
    expect(fullText).toContain('观星台'); // 老谢顺口指路观星台古星盘
    expect(fullText).toContain('学不来'); // 明确老谢不教陨石天降
    expect(story.queue.some((l) => l.name === '谢孤鸿') || story.speaker === '谢孤鸿').toBe(true);
    expect(XIE_CLOUDROAD_HOTSPOT_ID).toBeTruthy();
  });

  it('老谢补传只授锐金诀不教陨石（陨石须去观星台参悟）：防吞授予锐金、不发引星诀；告别后立牌隐去', () => {
    applyRelics({});
    chapter.CH05_market_closed = true;
    chapter.qflags = chapter.qflags || {};
    chapter.qflags.xiePresentOnRoad = true;
    chapter.picked.xieCloudroadSceneDone = true;

    // 模拟 Esc 强关对话后下一 tick 防吞兜底发奖
    closeTalkForce();
    tickSkillProgression(0.2, { mapId: 'ch6-cloudroad', chapter, monsters: [] });

    expect(hasRelic('skillRuijin')).toBe(true); // 锐金诀由老谢学会
    expect(hasRelic('skillYinxing')).toBe(false); // 陨石天降不再由老谢教！
    expect(chapter.picked.ruijinSceneDone).toBe(true);
    expect(chapter.picked.yinxingSceneDone).toBeFalsy();
    expect(chapter.picked.xieCloudroadGranted).toBe(true);

    const snapshotPicked = JSON.parse(JSON.stringify(chapter.picked));
    expect(snapshotPicked.xieCloudroadGranted).toBe(true); // 随 chapter.picked 持久入档

    // 立牌此时仍在场，玩家可走到旁边点「谢孤鸿」触发告别闲聊后隐去
    expect(shouldShowXieStandOnCloudroad(chapter)).toBe(true);
    interactXieCloudroadFarewell(chapter, (lines, after) => { after(); });
    expect(shouldShowXieStandOnCloudroad(chapter)).toBe(false);
    expect(chapter.picked.xieRoadFarewellDone).toBe(true);
    void matCount; void combat; void playLines;
  });

  it('立牌站位不叠晚宁/青芜、不压门牌热点且碰撞安全；Hotspots 与 chapter1 已接线', async () => {
    const reg = await import('../maps/registry');
    await reg.enterMap('ch6-cloudroad');
    const g = await import('../maps/ground');
    const L = await import('../maps/ch6-cloudroad/layout');
    const { x, z } = XIE_CLOUDROAD_STAND;
    expect(g.resolvePlayerObstacles(x, z, { ignoreSu7: true }).hit).toBe(false);
    expect(Math.hypot(x - L.COMPANIONS.wanning.x, z - L.COMPANIONS.wanning.z)).toBeGreaterThan(5);
    expect(Math.hypot(x - L.COMPANIONS.qingwu.x, z - L.COMPANIONS.qingwu.z)).toBeGreaterThan(5);
    expect(terrainFinite(g.terrainHeight(x, z))).toBe(true);

    const hs = fs.readFileSync('src/scenes/game/story/Hotspots.jsx', 'utf8');
    expect(hs).toContain('<XieCloudroadStand />');
    const c1 = fs.readFileSync('src/scenes/game/story/chapter1.js', 'utf8');
    expect(c1).toContain('XIE_CLOUDROAD_HOTSPOT_ID');
    expect(c1).toContain('interactXieCloudroadFarewell(chapter, playLines)');
  });
});

function terrainFinite(n) { return Number.isFinite(n); }
