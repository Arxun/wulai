import { ACCESSORIES } from '../stores/itemDefs';
import { combat, grantAccessory } from '../stores/combatStore';

/**
 * 支线纪念品 → 可装备配饰的补发规则（区别于 relics.js 里的剧情信物）。
 * 剧情里阿桑的「旧针线包」（oldSewingKit）、驱雾散等剧情道具照旧发给剧情页；
 * 这里额外把同名/同源的配饰发给「饰」槽，且只由完成的支线 flag 触发。
 *
 * 同步是幂等的：已拥有时 grantAccessory 返回 false，不会重复发、不覆盖玩家当前已装备的配饰。
 */
export const PROGRESS_ACCESSORY_RULES = [
  { id: 'zhouKnot', label: '老周盐/灯油支线（zhouDone）', when: (s) => s?.zhouDone === true },
  { id: 'asangKit', label: '阿桑补鞋支线（sideShoes=done）', when: (s) => s?.sideShoes === 'done' },
  { id: 'xiaomanSpool', label: '小满纸鸢支线（sideKite=done）', when: (s) => s?.sideKite === 'done' },
  { id: 'oldDreamLamp', label: '清和侧门点灯支线（ch6SideLampDone）', when: (s) => s?.ch6SideLampDone === true },
  { id: 'xuanyiLeaf', label: '玄一井边拾叶（ch6WellLeavesDone）', when: (s) => s?.ch6WellLeavesDone === true },
];

/**
 * 检查支线进度并发放尚未拥有的配饰。返回本次新发放的配饰 id 列表（没有新增则为空数组，不动 toast）。
 */
export function syncProgressAccessories(state) {
  const granted = [];
  for (const rule of PROGRESS_ACCESSORY_RULES) {
    if (!ACCESSORIES[rule.id]) continue;
    if (combat.ownedAccessory?.[rule.id]) continue;
    if (!rule.when(state)) continue;
    if (grantAccessory(rule.id)) granted.push(rule.id);
  }
  if (granted.length) {
    const names = granted.map((id) => ACCESSORIES[id].name).join('、');
    combat.toast = `获得 ${names} · 在背包装备页可穿戴`;
    combat.toastAge = 4.2;
  }
  return granted;
}
