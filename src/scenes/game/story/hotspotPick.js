export const HOTSPOT_REACH = 1.85;
export const HOTSPOT_FOCUS = 0.9;

/**
 * 选当前最近的可交互对象。
 * 地面拾取物（priority > 0）在近身范围内优先于旁边的 NPC，避免被 NPC 抢走提示。
 */
export function pickHotspot(list, x, z) {
  let best = null;
  let bestD = Infinity;
  let focus = null;
  let focusD = Infinity;
  for (const spot of list) {
    const d = Math.hypot(x - spot.x, z - spot.z);
    if (d > (spot.reach ?? HOTSPOT_REACH)) continue;
    if (spot.priority > 0 && d <= (spot.focusReach ?? HOTSPOT_FOCUS) && d < focusD) {
      focus = spot;
      focusD = d;
    }
    if (d < bestD) {
      best = spot;
      bestD = d;
    }
  }
  return focus || best;
}
