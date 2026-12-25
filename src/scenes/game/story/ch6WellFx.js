/**
 * 第六章井边黑雾演出共享瞬时状态（纯视觉，不落存档、不弹系统提示、无音效）。
 * 用 Date.now() 计时，Scene 的 useFrame 直接读取，避免 React 重渲染。
 */
export const ch6WellFx = {
  mistStart: -1e9,
  mistDur: 4.8,
};

export function triggerWellBlackMist(dur = 4.8) {
  ch6WellFx.mistStart = Date.now() / 1000;
  ch6WellFx.mistDur = dur;
}
