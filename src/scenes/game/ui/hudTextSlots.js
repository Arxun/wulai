/**
 * HUD 文字提示槽位规则（纯函数，供组件与单测共用，避免不同文字层叠在同一坐标）。
 *
 * 固定槽位分配（均在游戏显示容器坐标系内，跟旋转框一起转）：
 * - 底部 Dock 槽：正式对话 Dialogue（.talk）/ 交互提示（.talk-prompt）独占；对话打开时 battleSay 隐藏并暂停、普通 toast 隐藏。
 * - 顶部中央机制/Boss 条槽：Boss 细血条（top:8）或第五章 Ch5EventHud 精简机制条（top:8）。
 * - 普通系统 toast 槽（.game-toast）：平时在顶部（避开 Boss 细条高度或错开），机制条激活时自动下移到机制条下方的 .game-toast--below-event 槽。
 * - 战斗喊话槽（.battle-say）：底部左右手机键组之间的中央净空走廊（移动端 max-width 限制在 32% 内），点击穿透。
 */

export function gameToastText({ toast = '', riteOn = false, riteValue = 0 } = {}) {
  const t = typeof toast === 'string' ? toast.trim() : '';
  if (t && riteOn) return `${t} · 共鸣 ${Math.round(riteValue)}%`;
  if (t) return t;
  if (riteOn) return `祈请共鸣 ${Math.round(riteValue)}%`;
  return '';
}

export function gameToastClassName({ mobileActive = false, ch5EventOn = false } = {}) {
  return [
    'game-toast',
    mobileActive ? 'game-toast--mobile' : '',
    ch5EventOn ? 'game-toast--below-event' : '',
  ].filter(Boolean).join(' ');
}

/** 窄字幕在底部容器中的安全最大宽度占比（%），保证 844 横屏下落在摇杆右缘与最左跳跃键左缘之间 */
export const BATTLE_SAY_MOBILE_MAX_WIDTH_PCT = 32;
