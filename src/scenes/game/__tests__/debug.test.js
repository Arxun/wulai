import { describe, expect, it, vi } from 'vitest';
import { guardFrame, logWulaiBootChecks } from '../debug/reportError';
import { markSkillFxWarmupRoot } from '../debug/warmupShaders';
import { plateForMap } from '../story/chapterPlates';
import {
  beginGameLoad,
  completeGameLoadWarmup,
  getGameLoadingState,
  markGameLoadCriticalReady,
  releaseChapterPlate,
  resetGameLoad,
  showChapterPlate,
  updateGameLoadAssets,
} from '../stores/gameLoadingStore';
import { combat, world } from '../stores/combatStore';
import { vehicle as vehicleRuntime } from '../vehicles/runtime';
import * as THREE from 'three';

describe('诊断 debug/（自检）', () => {
  it('vehicles/runtime 独立加载且 inCar 为布尔', () => {
    expect(vehicleRuntime).toBeTruthy();
    expect(typeof vehicleRuntime.inCar).toBe('boolean');
    expect(typeof vehicleRuntime.vehicleId).toBe('string');
  });

  it('logWulaiBootChecks 在完整 store 下不抛错', () => {
    expect(() => logWulaiBootChecks({ vehicle: vehicleRuntime, world, combat })).not.toThrow();
  });

  it('gameLoadingStore 进图与进度', () => {
    resetGameLoad();
    beginGameLoad();
    expect(getGameLoadingState().show).toBe(true);
    expect(getGameLoadingState().phase).toBe('loading');
    updateGameLoadAssets({ active: false, progress: 100, loaded: 2, total: 2 });
    expect(getGameLoadingState().progress).toBe(100);
    expect(getGameLoadingState().assetsReady).toBe(true);
    markGameLoadCriticalReady();
    expect(getGameLoadingState().criticalReady).toBe(true);
    completeGameLoadWarmup();
    expect(getGameLoadingState().warmupDone).toBe(true);
    resetGameLoad();
    expect(getGameLoadingState().phase).toBe('hidden');
  });

  it('换一程才盖章节图，同一程的几张图不重复盖', () => {
    expect(plateForMap('banshan').id).toBe(plateForMap('yudao-west').id);
    expect(plateForMap('songjie').title).toBe('松间石阶');
    expect(plateForMap('bujian').src).toContain('3bujiancun');
    expect(plateForMap('ch4-qingshan').src).toContain('4qingshan');
    expect(plateForMap('ch4-luanshi').id).toBe(plateForMap('ch4-tingfeng').id);
    expect(plateForMap('missing')).toBeNull();

    vi.useFakeTimers();
    resetGameLoad();
    beginGameLoad();
    const first = showChapterPlate(plateForMap('banshan'));
    expect(first).toBeGreaterThan(0);
    expect(showChapterPlate(plateForMap('yudao'))).toBe(0);
    markGameLoadCriticalReady();
    vi.advanceTimersByTime(2600); // PLATE_MIN_MS=1800 + 退场淡出，需超过 2000ms
    expect(getGameLoadingState().phase).toBe('hidden');
    expect(getGameLoadingState().plateTitle).toBe('半山夜雨');

    const next = showChapterPlate(plateForMap('songjie'));
    expect(next).toBeGreaterThan(0);
    expect(getGameLoadingState().show).toBe(true);
    expect(getGameLoadingState().plateTitle).toBe('松间石阶');
    releaseChapterPlate(next);
    vi.advanceTimersByTime(2600); // PLATE_MIN_MS=1800 + 退场淡出，需超过 2000ms
    expect(getGameLoadingState().phase).toBe('hidden');
    expect(showChapterPlate(plateForMap('songjie'))).toBe(0);

    const back = showChapterPlate(plateForMap('banshan'));
    expect(back).toBeGreaterThan(0);
    expect(getGameLoadingState().plateTitle).toBe('半山夜雨');
    resetGameLoad();
    vi.useRealTimers();
  });

  it('probeWebGLGpu 在无 document 时安全降级', async () => {
    const { probeWebGLGpu } = await import('../lib/gpuAccel');
    const p = probeWebGLGpu();
    expect(p.software).toBe(true);
    expect(p.preferHighPerformance).toBe(false);
  });

  it('markSkillFxWarmupRoot 标记特效根节点', () => {
    const g = new THREE.Group();
    markSkillFxWarmupRoot(g);
    expect(g.userData.wulaiSkillFxWarmup).toBe(true);
    markSkillFxWarmupRoot(g, { tier: 'ult' });
    expect(g.userData.wulaiSkillFxWarmupTier).toBe('ult');
  });

  it('guardFrame 吞掉 useFrame 内异常', () => {
    let calls = 0;
    const wrapped = guardFrame('test', () => {
      calls += 1;
      throw new Error('自检用例');
    });
    expect(() => wrapped()).not.toThrow();
    expect(calls).toBe(1);
  });
});
