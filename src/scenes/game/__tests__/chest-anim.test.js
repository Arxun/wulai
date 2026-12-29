import { describe, expect, it } from 'vitest';
import {
  WOOD_CHEST_OPEN_X, MAZE_CHEST_OPEN_X, WOOD_CHEST_DURATION, MAZE_CHEST_DURATION, CHEST_BURST_DURATION,
  chestProgressAfter, chestOpenEased, chestBodyPulseScale, chestLidLiftY, chestFxEnvelope,
} from '../maps/kit/chestAnim';

describe('全局宝箱开盖动画（纯函数契约，防再次失效）', () => {
  it('开盖进度按真实时间推进：到点必到 1，卡 3 秒帧也绝不停在半途', () => {
    for (let t = 0; t <= WOOD_CHEST_DURATION + 0.05; t += 0.03) {
      expect(chestProgressAfter(t, WOOD_CHEST_DURATION)).toBeGreaterThanOrEqual(0);
    }
    expect(chestProgressAfter(WOOD_CHEST_DURATION, WOOD_CHEST_DURATION)).toBe(1);
    expect(chestProgressAfter(3.2, WOOD_CHEST_DURATION)).toBe(1); // 3.2s 大卡顿恢复后立刻到 1
    expect(chestProgressAfter(0, WOOD_CHEST_DURATION)).toBe(0);
  });

  it('缓动首帧立即弹起（前 10% 时间就开超过 20% 角度，不像 smoothstep 前 0.25s 几乎不动），终点精确为 1', () => {
    expect(chestOpenEased(0)).toBe(0);
    expect(chestOpenEased(1)).toBe(1);
    expect(chestOpenEased(0.1)).toBeGreaterThan(0.2);
    expect(chestOpenEased(0.2)).toBeGreaterThan(0.5);
    // 末端准确收敛到 1（过冲后落回 1）
    expect(Math.abs(chestOpenEased(0.99) - 1)).toBeLessThan(0.02);
  });

  it('两种宝箱的开盖角都让盖前沿向上升起（不会往箱子里砸），且箱体微震缩放围绕 1 正常回弹', () => {
    expect(chestLidLiftY(WOOD_CHEST_OPEN_X, 0.47)).toBeGreaterThan(0.35);
    expect(chestLidLiftY(MAZE_CHEST_OPEN_X, 0.27)).toBeGreaterThan(0.2);
    for (let k = 0.05; k <= 1; k += 0.05) {
      expect(chestLidLiftY(WOOD_CHEST_OPEN_X * chestOpenEased(k), 0.47)).toBeGreaterThan(0);
      expect(chestLidLiftY(MAZE_CHEST_OPEN_X * chestOpenEased(k), 0.27)).toBeGreaterThan(0);
    }
    expect(chestBodyPulseScale(0)).toBe(1);
    expect(chestBodyPulseScale(1)).toBe(1);
    expect(chestBodyPulseScale(0.5)).toBeGreaterThan(1.05);
  });

  it('开盖光效包络：关盖全 0；刚开盖闪光/光柱/火星全亮；1.2s 后点光归 0 不占光槽；箱口常亮余光持久保持', () => {
    const closed = chestFxEnvelope(0, 0.2);
    expect(closed.innerGlow).toBe(0);
    expect(closed.lightFlash).toBe(0);

    const justOpened = chestFxEnvelope(1, 0.02);
    expect(justOpened.lightFlash).toBeGreaterThan(0.8);
    expect(justOpened.beamAlpha).toBeGreaterThan(0.1);
    expect(justOpened.moteAlpha).toBeGreaterThan(0.9);
    expect(justOpened.innerGlow).toBe(1);

    const later = chestFxEnvelope(1, 2.0);
    expect(later.lightFlash).toBe(0);
    expect(later.beamAlpha).toBe(0);
    expect(later.moteAlpha).toBe(0);
    expect(later.innerGlow).toBe(1); // 已开的宝箱一直有余光可辨
    expect(MAZE_CHEST_DURATION).toBeGreaterThan(0.2);
    expect(CHEST_BURST_DURATION).toBeGreaterThan(1);
  });
});
