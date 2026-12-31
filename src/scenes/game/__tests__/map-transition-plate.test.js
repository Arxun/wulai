import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAPS } from '../maps/registry';
import { LINKS } from '../maps/links';
import { CHAPTER_PLATES, plateForMap } from '../story/chapterPlates';
import {
  beginMapTransition,
  getMapPlateState,
  notifyMapFirstFrameRendered,
  resetMapPlateForTests,
  chapterOrdinalLabel,
  MAP_PLATE_TIMING,
} from '../stores/mapPlateStore';
import MapTransitionOverlay from '../MapTransitionOverlay';

afterEach(() => {
  resetMapPlateForTests();
  vi.useRealTimers();
});

describe('地图出入口过场图牌（第 N 章 / 章节名 / 目的地地图名 + 章节背景图）', () => {
  it('全部 30 张注册地图都能查到所属章节背景图（含第 10 章两图），背景图沿用原章节图', () => {
    const ids = Object.keys(MAPS);
    expect(ids.length).toBe(30);
    for (const id of ids) {
      const p = plateForMap(id);
      expect(p, `${id} 应绑定章节过场图`).toBeTruthy();
      expect(p.src).toMatch(/^\/props\/zhangjie\/.+\.jpg$/);
    }
    expect(plateForMap('yudao').src).toContain('1yuye.jpg');
    expect(plateForMap('ch10-gate').id).toBe('ch10');
    expect(plateForMap('ch10-well').src).toContain('10zaichang.jpg');
    expect(chapterOrdinalLabel('ch1')).toBe('第一章');
    expect(chapterOrdinalLabel('ch10')).toBe('第十章');
    void CHAPTER_PLATES;
  });

  it('每次 enterMap 都会立即盖图牌（同章内切图也盖），文案格式为「第一章 / 半山夜雨 / 门前山道」并渲染组件', () => {
    vi.useFakeTimers();
    resetMapPlateForTests();
    const t1 = beginMapTransition('banshan', MAPS.banshan.label);
    expect(getMapPlateState().show).toBe(true);
    expect(getMapPlateState().chapterLabel).toBe('第一章');
    expect(getMapPlateState().title).toBe('半山夜雨');
    expect(getMapPlateState().mapLabel).toBe('半山居');
    expect(getMapPlateState().src).toContain('1yuye.jpg');

    const html = renderToStaticMarkup(React.createElement(MapTransitionOverlay));
    expect(html).toContain('map-trans');
    expect(html).toContain('第一章');
    expect(html).toContain('半山夜雨');
    expect(html).toContain('半山居');

    // 同章内从半山居去门前山道：旧 token 作废，新图牌立即更新为门前山道，同样显示第一章
    const t2 = beginMapTransition('yudao', MAPS.yudao.label);
    expect(t2).toBeGreaterThan(t1);
    expect(getMapPlateState().chapterLabel).toBe('第一章');
    expect(getMapPlateState().title).toBe('半山夜雨');
    expect(getMapPlateState().mapLabel).toBe('门前山道');

    // 模拟首帧提前画完：未满最短展示时间时不立即淡出；满最短保持后再等淡出时长才卸载 DOM
    notifyMapFirstFrameRendered();
    vi.advanceTimersByTime(MAP_PLATE_TIMING.minHoldMs - 50);
    expect(getMapPlateState().show).toBe(true);
    expect(getMapPlateState().leaving).toBe(false);

    vi.advanceTimersByTime(100);
    expect(getMapPlateState().leaving).toBe(true);
    expect(getMapPlateState().show).toBe(true); // 淡出动画中仍挂载

    vi.advanceTimersByTime(MAP_PLATE_TIMING.fadeOutMs + 80);
    expect(getMapPlateState().show).toBe(false); // 彻底卸载，无残留遮罩
  });

  it('首帧信号丢失也有 4.2s 硬兜底自动淡出卸载，绝不卡死在过场图；快速连切不串台', () => {
    vi.useFakeTimers();
    resetMapPlateForTests();
    beginMapTransition('songjie', MAPS.songjie.label);
    vi.advanceTimersByTime(200);
    // 在首次过场未结束时又触发第二次切图
    beginMapTransition('bujian', MAPS.bujian.label);
    expect(getMapPlateState().mapLabel).toBe('不见村');
    // 前一次的定时器不得把新的提前关掉
    vi.advanceTimersByTime(MAP_PLATE_TIMING.hardTimeoutMs - 300);
    // 此时距第二次 begin 已过 3.9s < 4.2s 硬超时（第一次若未清理早把新的关了）
    expect(getMapPlateState().mapLabel).toBe('不见村');

    // 永远不调用 notifyMapFirstFrameRendered，靠硬超时兜底也必定收起（分步精确推进，不跨过卸载阶段）
    vi.advanceTimersByTime(MAP_PLATE_TIMING.hardTimeoutMs - 3900 + 30);
    expect(getMapPlateState().leaving).toBe(true);
    expect(getMapPlateState().show).toBe(true);
    vi.advanceTimersByTime(MAP_PLATE_TIMING.fadeOutMs + 100);
    expect(getMapPlateState().show).toBe(false);
  });

  it('registry.enterMap 接线 beginMapTransition、GameScene 首帧上报 notifyMapFirstFrameRendered，CSS 淡入淡出且 pointer-events:none', () => {
    const regSrc = fs.readFileSync('src/scenes/game/maps/registry.js', 'utf8');
    expect(regSrc).toContain('beginMapTransition(id, MAPS[id].label || id)');
    expect(regSrc).not.toContain('showChapterPlate(');

    const gsSrc = fs.readFileSync('src/scenes/game/GameScene.jsx', 'utf8');
    expect(gsSrc).toContain('notifyMapFirstFrameRendered()');

    const appSrc = fs.readFileSync('src/App.jsx', 'utf8');
    expect(appSrc).toContain('<MapTransitionOverlay />');

    const css = fs.readFileSync('src/App.css', 'utf8');
    const idx = css.indexOf('\n.map-trans {');
    expect(idx).toBeGreaterThan(0);
    const block = css.slice(idx, idx + 300);
    expect(block).toContain('pointer-events: none');
    expect(block).toContain('map-trans-in');
    expect(css).toContain('.map-trans--leave');
    expect(css).toContain('transition: opacity 0.34s ease-in');
  });

  it('LINKS 全部门牌目的地与地图注册一致（出入口切图都走 enterMap 过场）', () => {
    for (const [from, l] of Object.entries(LINKS)) {
      expect(MAPS[from]).toBeTruthy();
      for (const g of l.leave || []) expect(MAPS[g.to]).toBeTruthy();
    }
  });
});
