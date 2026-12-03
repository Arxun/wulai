import { setMapId } from '../maps/registry';

/**
 * 首页选完才进游戏。读档时先把地图指到那一档，客店开场先按住，
 * 等人进了场景、位置落下，再放开。
 */
let pending = null;
let holdInn = false;

export function bootHoldsInn() {
  return holdInn;
}

export function armNewGame() {
  pending = null;
  holdInn = false;
}

export function armLoad(index, mapId) {
  pending = index;
  holdInn = true;
  if (mapId) setMapId(mapId);
}

export function takeBootIndex() {
  const index = pending;
  pending = null;
  return index;
}

export function releaseInn() {
  holdInn = false;
}
