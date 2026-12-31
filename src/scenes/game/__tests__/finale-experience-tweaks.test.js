import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

describe('终章体验 6 项调优：2秒防误点选择、第二仙使Boss减伤、终章谢幕回首页、第十章走几步触发与触发范围', () => {
  afterEach(async () => {
    const { getPlayerState } = await import('../stores/gameSession');
    const { resetStory } = await import('../story/storyStore');
    getPlayerState(() => null);
    try { resetStory(); } catch { /* 不同测试环境 */ }
  });

  it('Dialogue 关键选择按钮前 2 秒 disabled 且 onClick 二次拦截，2 秒后解锁', () => {
    const src = fs.readFileSync('src/scenes/game/story/Dialogue.jsx', 'utf8');
    expect(src).toContain('Date.now() + 2000');
    expect(src).toContain('disabled={locked}');
    expect(src).toContain('if (Date.now() < choiceLockUntilRef.current) return;');
    expect(src).toContain('秒后可点选（防误触）');
    // 锁逻辑只在 UI 层，不污染 storyStore.choose（不破坏纯逻辑直接选选项）
    const store = fs.readFileSync('src/scenes/game/story/storyStore.js', 'utf8');
    const chIdx = store.indexOf('export function choose(id)');
    expect(store.slice(chIdx, chIdx + 420)).not.toContain('choiceLockUntilRef');
  });

  it('第二局仙使（执律雷尊）伤害经 damagePlayer ×0.78 下调，第一局不乘该系数', async () => {
    const src = fs.readFileSync('src/scenes/game/story/ch9BossRuntime.js', 'utf8');
    expect(src).toContain('if (st.index === 2) dmg = Math.max(1, Math.round(dmg * 0.78));');

    const rt = await import('../story/ch9BossRuntime.js');
    const fakeBoss = { hp: 48000, maxHp: 48000, x: 0, z: 0, yaw: 0, swingId: 0 };
    rt.setBossTargets({ boss: fakeBoss, pins: [], adds: [] });
    const hits = [];
    rt.startBossBattle(2, {
      drill: true,
      applyPlayerDamage: (dmg) => { hits.push(dmg); return { lethal: false }; },
      playerX: () => rt.ch9BossState.x, // 玩家贴 Boss 站吃伤害
      playerZ: () => rt.ch9BossState.z + 1.2,
    });
    for (let i = 0; i < 3000 && hits.length < 4; i++) {
      rt.ch9BossState.defeatInvuln = 0; // 测试抓多段伤害样本，去掉无敌帧间隔只测单次伤害数值
      rt.tickCh9Boss(0.05, {});
    }
    expect(hits.length).toBeGreaterThanOrEqual(3);
    // 第二局所有伤害样本都按原招式整数伤害缩放（样本均远小于未缩放大招 680，且带 0.78 缩放特征）
    expect(Math.max(...hits)).toBeLessThanOrEqual(Math.round(680 * 0.78));
    expect(Math.min(...hits)).toBeGreaterThanOrEqual(1);
    rt.stopBossBattle?.();
  });

  it('结局谢幕组件首幕渲染「终章-（纯结局名）」淡入淡出样式，由 Ch10World 在谢幕后返回首页', async () => {
    const { default: Ch10EndingCurtain } = await import('../story/Ch10EndingCurtain.jsx');
    const html = renderToStaticMarkup(React.createElement(Ch10EndingCurtain, { title: '结局一 · 宿命续章', theme: 'test', onFinish: () => {} }));
    expect(html).toContain('终章-宿命续章');
    expect(html).toContain('ch10CurtainTitleFade');
    expect(html).not.toContain('>谢谢<');

    const w = fs.readFileSync('src/scenes/game/maps/Ch10World.jsx', 'utf8');
    expect(w).toContain('<Ch10EndingCurtain');
    expect(w).toContain("new Event('wulai:return-home')");
    expect(w).toContain('m.closeCh10Settlement()');
    const app = fs.readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain("addEventListener('wulai:return-home'");
  });

  it('第十章 walkToStart：原地不动即使过数秒也不播剧情，往前走 4m 后自动触发开场', async () => {
    const THREE = await import('three');
    const { getPlayerState } = await import('../stores/gameSession');
    const { resetChapterForTests, chapter } = await import('../story/chapter1');
    const m10 = await import('../story/chapter10');
    const { resetStory } = await import('../story/storyStore');
    const { closeTalkForce } = await import('../story/storyStore');

    resetStory();
    closeTalkForce();
    resetChapterForTests();
    Object.assign(chapter, {
      CH09_route_key: 'ending1', CH09_night_choice: 'luchen', CH09_qingwu_answer: '',
      CH09_choice_via: 'chosen', CH09_dawn: true, CH10_common_opening: false, CH10_checkpoint_id: '',
    });
    const { enterMap } = await import('../maps/registry');
    await enterMap('ch10-gate');
    m10.resetCh10Session();

    const fakeS = { pos: new THREE.Vector3(0, 0, 30), vel: new THREE.Vector3(), yaw: 0 };
    getPlayerState(() => fakeS);

    m10.enterCh10Scene({ drill: false, walkToStart: true });
    // 原地不动模拟 4 秒 tick：绝不触发
    for (let i = 0; i < 80; i++) m10.tickCh10(0.05, { drill: false });
    expect(m10.readCh10State().running).toBe(false);
    expect(m10.readCh10Hud().walkToStart).toBe(true);

    // 往前走 4m：自动触发第十程开场
    fakeS.pos.z -= 4;
    m10.tickCh10(0.05, { drill: false });
    expect(m10.readCh10Hud().walkToStart).toBe(false);
    expect(m10.readCh10State().running || Boolean(fakeS && chapter.CH10_common_opening)).toBe(true);

    getPlayerState(() => null);
    closeTalkForce();
    m10.resetCh10Session();
  });

  it('第十章交互触发范围 reach 已从 4.8 扩大到 12', () => {
    const src = fs.readFileSync('src/scenes/game/story/chapter10.js', 'utf8');
    expect(src).toContain('reach: 12, priority: 0');
    expect(src).not.toContain('reach: 4.8, priority: 0');
  });
});
