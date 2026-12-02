import { describe, expect, it } from 'vitest';
import { guardFrame, logWulaiBootChecks } from '../debug/reportError';
import { markSkillFxWarmupRoot } from '../debug/warmupShaders';
import {
  beginGameLoad,
  completeGameLoadWarmup,
  getGameLoadingState,
  markGameLoadCriticalReady,
  resetGameLoad,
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
