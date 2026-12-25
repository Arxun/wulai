/**
 * 剧情特效表。
 *
 * id 对应 `story/lines/chN.json` 里一句台词上的 `fx.id`。
 * duration 是这一段自己演完要几秒；hold 为真则演完也不消，等换图才清。
 *
 * 文件名别跟 `StoryFx.jsx` 只差大小写 —— macOS 的盘认不出大小写，
 * 解析 `./StoryFx` 会先撞上 `storyFx.js`。
 */
export const STORY_FX = {
  'envoy-arrival': { duration: 5.6, label: '接引光柱' },
  'envoy-reach': { duration: 2.6, label: '金光探喉' },
  'envoy-seal': { duration: 2.2, label: '法印撞胸' },
  'guest-mist': { duration: 2.8, label: '残影散雾' },
  'sword-qi-slash': { duration: 1.6, label: '剑气连斩（素材库刀光+落地裂纹）' },
  'golden-tethers': { duration: 3.4, label: '接引光丝锁灵' },
  'seal-shatter': { duration: 2.4, label: '仙符崩碎金光' },
  'sword-ward': { duration: 3.4, label: '护剑青幕' },
  'heavenly-stamp': { duration: 2.8, label: '仙界重印压顶' },
  'wulai-charge': { duration: 2.8, label: '武来法阵蓄势' },
  'wulai-cleave': { duration: 3.4, label: '武来万剑破印（素材库金剑）' },
  'mountain-pulse': { duration: 2.8, label: '三声山震回响' },
  'mountain-answer': { duration: 5.4, label: '群山回应·允' },
};

export function storyFxSpec(id) {
  return STORY_FX[id] || null;
}
