import { LINKS } from './links';

/**
 * 模型正脸朝 +Z。镜头摆在 `camYaw` 那一侧时，身体再转半圈才是背对屏幕。
 * 这样约定角 0 仍是面朝 -Z，按前进就顺着脸往前走。
 */
export function yawFacingAway(camYaw) {
  return camYaw + Math.PI;
}

/**
 * 这一张图的落点。`place: true` 走出生点，`place: 'north'` 走 LINKS 里这张图的 land。
 * 名字对不上就喊一声，别悄悄把人丢回出生点。
 */
export function resolveLand(mapId, place) {
  if (place === true || place == null) return null;
  const land = LINKS[mapId]?.land?.[place];
  if (!land) {
    console.warn(`[maps] ${mapId} 没有落点「${place}」，改用出生点`);
    return null;
  }
  return land;
}
