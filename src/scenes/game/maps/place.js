import { LINKS } from './links';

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
