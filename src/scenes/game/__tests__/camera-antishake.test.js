import { describe, expect, it } from 'vitest';
import { nextSmoothSafeDist, pushCamOutOfObbs, cameraSegmentSafeT } from '../hero/cameraBlockers';

describe('剧情触发/贴墙镜头防抖动（低通平滑安全距离 + 点级防嵌墙）', () => {
  it('rawAllowed 在相邻墙盒边缘高频来回跳变时，输出连续无跳点、不来回振荡', () => {
    let s = 1.2;
    const deltas = [];
    for (let f = 0; f < 240; f++) {
      // 模拟每帧都在 1.2 与 3.8 之间高频跳变（最极端情况）
      const raw = f % 2 === 0 ? 3.8 : 1.2;
      const next = nextSmoothSafeDist(s, raw, 1 / 60, false);
      deltas.push(Math.abs(next - s));
      s = next;
    }
    const maxDelta = Math.max(...deltas);
    // 输入跳变振幅 2.6m；滤波后单帧变化被限制在极小区间（< 0.5m），且不会来回大幅弹跳
    expect(maxDelta).toBeLessThan(0.5);
  });

  it('锯齿慢速交替（拉回→爬出→拉回）场景下，滤波后单帧变化量远小于未滤波跳变', () => {
    let prev = 1.0;
    let maxAbsStep = 0;
    for (let f = 0; f < 200; f++) {
      const raw = (f % 10) >= 5 ? 1.05 : 1.6;
      const next = nextSmoothSafeDist(prev, raw, 1 / 60, false);
      maxAbsStep = Math.max(maxAbsStep, Math.abs(next - prev));
      prev = next;
    }
    // 原始输入单帧跳 0.55m，低通后单帧步长 < 0.12m
    expect(maxAbsStep).toBeLessThan(0.12);
  });

  it('缩进躲墙比外扩恢复更快，且 camSnap / 首次初始化立即对齐', () => {
    // 从 5.0 缩向 1.0 一步走的距离，远大于从 1.0 扩向 5.0 一步走的距离
    const shrinkStep = Math.abs(1.0 - nextSmoothSafeDist(5.0, 1.0, 1 / 60, false));
    const growStep = Math.abs(nextSmoothSafeDist(1.0, 5.0, 1 / 60, false) - 1.0);
    expect(shrinkStep).toBeGreaterThan(growStep * 2);
    expect(nextSmoothSafeDist(5.0, 3.2, 1 / 60, true)).toBe(3.2);
    expect(nextSmoothSafeDist(null, 2.4, 1 / 60, false)).toBe(2.4);
  });

  it('点级防嵌墙只推真正嵌进墙内的相机点沿法线推出，不嵌墙/在墙顶上方不动', () => {
    const obb = { x: 0, z: -3, yaw: 0, hw: 3, hd: 0.5, y0: 0, y1: 4 };
    // 相机点嵌在墙内靠 +Z 侧（z=-2.9）
    const p1 = { x: 0.5, y: 1.6, z: -2.9 };
    pushCamOutOfObbs(p1, [obb], 0.22);
    expect(p1.z).toBeCloseTo(-2.5 + 0.22, 5); // 推到墙前表面 z=-2.5 外 0.22m
    expect(p1.x).toBeCloseTo(0.5, 5); // X 不变，沿墙法线平推

    // 相机在墙外前方（z=-2.0）不嵌墙，绝不被往玩家方向拽
    const p2 = { x: 0.5, y: 1.6, z: -2.0 };
    pushCamOutOfObbs(p2, [obb], 0.22);
    expect(p2.z).toBe(-2.0);

    // 相机在屋顶高度上方（y=5 > y1=4）不判定嵌墙
    const p3 = { x: 0, y: 5.0, z: -3 };
    pushCamOutOfObbs(p3, [obb], 0.22);
    expect(p3.z).toBe(-3);

    // 验证嵌墙判定与线段求交均可用
    expect(cameraSegmentSafeT({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: -6 }, [obb])).toBeLessThan(1);
  });
});
