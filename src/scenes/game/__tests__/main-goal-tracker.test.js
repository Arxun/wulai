import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import MainGoalTracker, { readMainGoalSnapshot, shouldHideMainGoalTracker } from '../ui/MainGoalTracker';
import { resetStory, story, closeTalkForce } from '../story/storyStore';
import { chapter, resetChapterForTests } from '../story/chapter1';

afterEach(() => {
  closeTalkForce();
  resetStory();
  resetChapterForTests();
});

describe('右上角主线任务指引与移动端左上 HUD 紧凑化', () => {
  it('指引数据直接复用 buildJournal 主线目标（含标题与地点提示），组件默认紧凑渲染主线卡', () => {
    resetChapterForTests();
    const goal = readMainGoalSnapshot();
    expect(goal.title).toBeTruthy();
    const html = renderToStaticMarkup(React.createElement(MainGoalTracker));
    expect(html).toContain('aria-label="主线任务指引"');
    expect(html).toContain('主线');
    expect(html).toContain(goal.title);
    expect(html).toContain('aria-label="收起主线任务指引"');
  });

  it('对话/开车/过场中自动让位隐藏；源码具备折叠成小胶囊分支', () => {
    expect(shouldHideMainGoalTracker()).toBe(false);
    story.talkId = 'narr';
    expect(shouldHideMainGoalTracker()).toBe(true);
    story.talkId = '';
    expect(shouldHideMainGoalTracker()).toBe(false);

    const src = fs.readFileSync('src/scenes/game/ui/MainGoalTracker.jsx', 'utf8');
    expect(src).toContain('mgoal--folded');
    expect(src).toContain('sessionStorage');
    const hudSrc = fs.readFileSync('src/scenes/game/GameHud.jsx', 'utf8');
    expect(hudSrc).toContain('<MainGoalTracker />');
    // 原左侧三件套顺序契约未破坏
    expect(hudSrc.indexOf('<ActiveBuffBar />')).toBeGreaterThan(hudSrc.indexOf('<CombatHud mobileCompact'));
  });

  it('样式含右上角紧凑定位、折叠胶囊与对话隐藏规则，且左上移动端与矮横屏规则齐备', () => {
    const css = fs.readFileSync('src/scenes/game/ui/heroHud.css', 'utf8');
    expect(css).toContain('.mgoal {');
    expect(css).toContain('max-width: min(226px, 25vw)');
    expect(css).toContain('.mgoal.mgoal--folded');
    expect(css).toContain('height: 25px');
    expect(css).toContain('html.talk-open .mgoal');
    // 移动端左上头像、卡片、血条紧凑规则
    expect(css).toContain('.mobile-game .hud-left .chud--mobile .av');
    expect(css).toContain('width: 38px');
    expect(css).toContain('.mobile-game .hud-left .chud--mobile .chud-main');
    expect(css).toContain('width: 134px');
    // 矮横屏窗口（覆盖非 mobile-game 截图环境）紧凑规则
    expect(css).toContain('@media (max-height: 680px)');

    const buffCss = fs.readFileSync('src/scenes/game/ui/activeBuffBar.css', 'utf8');
    expect(buffCss).toContain('.mobile-game .hud-left .abuffs');
    expect(buffCss).toContain('width: 168px');
    // 确认没有残留空语法选择器块
    expect(buffCss).not.toContain(',\n@media');
  });
});
