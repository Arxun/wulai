import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { showMobileCombatControls } from '../GameHud';
import Dialogue from '../story/Dialogue';
import { Ch9BossHudView } from '../maps/Ch9BossBattle';
import { closeTalkForce, playLines, resetStory, story } from '../story/storyStore';

afterEach(() => {
  closeTalkForce();
  resetStory();
});

describe('HUD 界面防遮挡契约（底部 Dock 对话 + 对话隐藏战斗按键 + 细 Boss 血条）', () => {
  it('移动端只在非对话状态显示摇杆与技能键；桌面端恒不显示手机组件', () => {
    expect(showMobileCombatControls(true, false)).toBe(true);
    expect(showMobileCombatControls(true, true)).toBe(false); // 对话弹出时隐藏走路/技能按键
    expect(showMobileCombatControls(false, false)).toBe(false);
    expect(showMobileCombatControls(false, true)).toBe(false);
  });

  it('Dialogue 移动端渲染底部 Dock 类名、紧凑提示与网格选项容器，不产生旧 28% 居中样式依赖', () => {
    playLines([
      { id: 'a', name: '测试', portrait: '', text: '第一句旁白或台词' },
      { id: 'b', name: '测试', portrait: '', text: '选哪个？', choices: [{ id: '1', label: '选项一' }, { id: '2', label: '选项二' }, { id: '3', label: '选项三' }, { id: '4', label: '选项四' }] },
    ]);
    story.queue = [
      { id: 'b', name: '测试', portrait: '', text: '选哪个？', choices: [{ id: '1', label: '选项一' }, { id: '2', label: '选项二' }, { id: '3', label: '选项三' }, { id: '4', label: '选项四' }] },
    ];
    // 推进到选项句
    story.text = '选哪个？';
    story.choices = [{ id: '1', label: '选项一' }, { id: '2', label: '选项二' }, { id: '3', label: '选项三' }, { id: '4', label: '选项四' }];
    const html = renderToStaticMarkup(React.createElement(Dialogue, { mobile: true }));
    expect(html).toContain('talk talk--mobile');
    expect(html).toContain('talk__choices');
    expect(html).toContain('talk__choice');
    expect(html).not.toContain('talk__hint'); // 出选项时隐藏底部提示行省高度

    story.choices = null;
    story.text = '普通一句台词';
    const htmlText = renderToStaticMarkup(React.createElement(Dialogue, { mobile: true }));
    expect(htmlText).toContain('轻点继续 ›');
  });

  it('CSS 底部 Dock 与移动端安全区定位生效，旧居中遮挡样式已移除；旋转小钮移出顶部正中', () => {
    const css = fs.readFileSync('src/App.css', 'utf8');
    const talkIdx = css.indexOf('.talk,\n.talk-prompt {');
    const cgIdx = css.indexOf('/* PPT 式剧情 CG 过场');
    const block = css.slice(talkIdx, cgIdx);
    expect(block).toContain('bottom: calc(22px + var(--safe-b, 0px))');
    expect(block).toContain('.talk--mobile');
    expect(block).toContain('left: calc(14px + var(--safe-l, 0px))');
    // 选项网格存在即可：列数规则允许并行会话做「全局上下竖排」调整，这里只锁底部 Dock 不居中遮挡、不越安全区
    expect(block).toContain('grid-template-columns:');
    expect(block).not.toContain('bottom: 22%;');
    expect(block).not.toContain('bottom: 28%;');
    expect(css).toContain('html.talk-open .mobile-rotate-fab');
    // 旋转按钮不再固定在顶部正中
    const fabIdx = css.indexOf('\n.mobile-rotate-fab {') + 1;
    const fabBlock = css.slice(fabIdx, fabIdx + 420);
    expect(fabBlock).not.toContain('left: 50%;');
    expect(fabBlock).toContain('top: 43%;');
  });

  it('第九章双局 Boss 血条瘦身为贴顶细条：血条高 8px、名字单行 14px、无常驻废话提示，挂载进游戏容器', () => {
    const mockHud = {
      active: true, index: 1, stage: 'fight', hpPct: 1, hp: 36000, maxHp: 36000,
      name: '幽都之主', subtitle: '主事魔界此局', phase: 1, skillName: '', castProgress: 0, castText: '',
      isUlt: false, interruptible: false, pinShield: false, pins: [], transientAssist: '', assistHint: '',
      freezeT: 0, staggerT: 0, interruptFlashT: 0, moveLabel: '', weakenT: 0, assistBubbles: [], drill: true, ultFlashT: 0,
    };
    const html = renderToStaticMarkup(React.createElement(Ch9BossHudView, { hud: mockHud, posMode: 'absolute' }));
    expect(html).toContain('幽都之主');
    expect(html).toContain('height:8px');
    expect(html).toContain('width:min(500px, 54%)');
    expect(html).not.toContain('躲开地面红区预警；Boss 战失败可认命也可无限重试');
    expect(html).not.toContain('轻助战预告');
    // 源码挂载位置：优先挂进旋转框内 .mobile-game-frame，而不是裸 body fixed 坐标
    const src = fs.readFileSync('src/scenes/game/maps/Ch9BossBattle.jsx', 'utf8');
    expect(src).toContain("document.querySelector('.mobile-game-frame')");
  });

  it('韩戍与血海 Boss 血条同样瘦身且落在游戏容器坐标系', () => {
    const h7 = fs.readFileSync('src/scenes/game/story/Ch7HanshuBoss.jsx', 'utf8');
    expect(h7).toContain("document.querySelector('.mobile-game-frame')");
    expect(h7).toContain("height: 8, background: '#1a1418'");
    expect(h7).not.toContain('J 普攻 · K 崩击 · Q 喝药');
    const b8 = fs.readFileSync('src/scenes/game/story/BloodseaHud.jsx', 'utf8');
    expect(b8).toContain("width: 'min(480px, 52%)'");
    expect(b8).toContain('height: 8, borderRadius: 4');
    expect(b8).not.toContain('拔刀打空它的魔躯');
  });
});
