/**
 * 全局宝箱开盖动画纯函数（普通木宝箱与迷宫石函共用，可在 vitest 直接验证，防开盖动画再次失效）。
 *
 * 设计要点：
 * - 进度按真实时钟差推进（不用被截断的 dt 按帧累加，掉帧/卡顿恢复后绝不慢成卡住不动）；
 * - 缓动用 easeOutBack：起始速度非零（首帧立即弹起，不像 smoothstep 前 0.25s 几乎不动），带一点利落回弹落位；
 * - 木宝箱铰链在后侧 z=-0.23、盖子朝 +Z 伸，开盖目标角为负值绕 X 上掀；
 * - 迷宫石函铰链在后侧 z=-0.27、盖子子件偏移 +0.27，开盖目标角同为负值绕 X 上掀（前缘 y 增量 > 0，绝不往箱子里砸）。
 */

export const WOOD_CHEST_OPEN_X = -1.86;  // 约 -106.6°
export const MAZE_CHEST_OPEN_X = -1.8;   // 约 -103°
export const WOOD_CHEST_DURATION = 0.52; // 秒：利落弹开
export const MAZE_CHEST_DURATION = 0.5;  // 秒：利落弹开
export const CHEST_BURST_DURATION = 1.6; // 秒：开盖金光与火星迸发持续时长

/** 时钟进度 0..1：elapsed 达 duration 即满，哪怕中间丢了几秒帧也会在下一帧正确到顶，不卡半途。 */
export function chestProgressAfter(elapsedSec, durationSec) {
  if (!Number.isFinite(elapsedSec) || durationSec <= 0) return 0;
  return Math.max(0, Math.min(1, elapsedSec / durationSec));
}

/** easeOutBack 缓动：首帧立即大幅起跳，末段轻微过冲后准确落回 1。 */
export function chestOpenEased(t) {
  const k = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  const c1 = 1.18;
  const c3 = c1 + 1;
  return 1 + c3 * (k - 1) * (k - 1) * (k - 1) + c1 * (k - 1) * (k - 1);
}

/** 开盖瞬间箱体本身轻微一震的回弹缩放（1 → 约 1.07 → 1），余光也能察觉箱子动了。 */
export function chestBodyPulseScale(value) {
  const k = Math.max(0, Math.min(1, value));
  return 1 + 0.075 * Math.sin(k * Math.PI);
}

/** 前缘相对铰链偏移为 frontOffsetZ（正数朝前）时，给定开盖角 angleX 前缘相对闭合时的抬升高度（>0 表示向上翻开）。 */
export function chestLidLiftY(angleX, frontOffsetZ) {
  return -frontOffsetZ * Math.sin(angleX);
}

/**
 * 开盖后的光效包络（纯视觉，无音效）：
 * - lightFlash：开盖瞬间的一闪点光强度（1.2s 内衰减到 0，不占常驻动态光槽位）；
 * - beamAlpha：冲天暖金光柱透明度（0 → 快起 → 渐隐，1.3s 后归 0）；
 * - moteAlpha：上升金火星透明度（1.6s 后归 0）；
 * - moteRise：火星上升高度进度 0..1；
 * - innerGlow：箱口常亮柔光强度（开盖后保持 1，读档已开的箱子也稳稳亮着，一眼分清开过没开过）。
 */
export function chestFxEnvelope(value, sinceOpenedSec) {
  const openK = Math.max(0, Math.min(1, value));
  if (openK <= 0.001) {
    return { lightFlash: 0, beamAlpha: 0, moteAlpha: 0, moteRise: 0, innerGlow: 0 };
  }
  const age = Number.isFinite(sinceOpenedSec) && sinceOpenedSec >= 0 ? sinceOpenedSec : 999;
  const flashK = chestProgressAfter(age, 1.2);
  const beamK = chestProgressAfter(age, 1.3);
  const moteK = chestProgressAfter(age, CHEST_BURST_DURATION);
  return {
    lightFlash: Math.pow(1 - flashK, 2),
    beamAlpha: (1 - beamK) * Math.min(1, age / 0.08 + 0.25),
    moteAlpha: 1 - moteK,
    moteRise: 1 - (1 - moteK) * (1 - moteK),
    innerGlow: openK,
  };
}
