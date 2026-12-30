/**
 * 传送法阵激活脉冲（纯 JS，不依赖 three/DOM，Node 可直接测）：
 * 传送切图前后调用 triggerTeleportPulse() 记录脉冲到期时刻，新地图挂载的回程/落地法阵会立即读到剩余光柱余辉，
 * 使玩家从哪座法阵消失、落地就在另一座法阵里亮起余光，形成完整闭环。全程无音效。
 */
const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

export const TELEPORT_PULSE_DURATION_MS = 2000;

export const teleportPulse = {
  seq: 0,
  kind: '',       // 'toMarket' | 'toTingfeng' | 'daozhi'
  startMs: -1e9,  // 上次触发时刻（performance.now() 毫秒）
  untilMs: -1e9,  // 余辉结束时刻
};

export function triggerTeleportPulse(kind = 'toMarket') {
  const t = nowMs();
  teleportPulse.seq += 1;
  teleportPulse.kind = kind;
  teleportPulse.startMs = t;
  teleportPulse.untilMs = t + TELEPORT_PULSE_DURATION_MS;
  return teleportPulse.seq;
}

export function clearTeleportPulse() {
  teleportPulse.seq = 0;
  teleportPulse.kind = '';
  teleportPulse.startMs = -1e9;
  teleportPulse.untilMs = -1e9;
}

/** 当前时刻的余辉强度 0..1（未触发或已过期返回 0）；pure 计算便于单测。 */
export function teleportPulseStrength(p = teleportPulse, now = nowMs()) {
  if (p.untilMs <= p.startMs) return 0;
  if (now <= p.startMs) return 1;
  if (now >= p.untilMs) return 0;
  return (p.untilMs - now) / (p.untilMs - p.startMs);
}
