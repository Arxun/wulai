/**
 * 地图目录。这里不引进任何一张地图的模块。
 * 进哪张图，才 `import()` 哪一张，场景里也只挂这一张。
 */

import { plateForMap } from '../story/chapterPlates';
import { releaseChapterPlate, showChapterPlate } from '../stores/gameLoadingStore';

export const MAPS = {
  banshan: { id: 'banshan', label: '半山居', load: () => import('./banshan') },
  yudao: { id: 'yudao', label: '门前山道', load: () => import('./yudao') },
  'yudao-east': { id: 'yudao-east', label: '山道东', load: () => import('./yudao-east') },
  'yudao-west': { id: 'yudao-west', label: '山道西', load: () => import('./yudao-west') },
  songjie: { id: 'songjie', label: '松间石阶', load: () => import('./songjie') },
  bujian: { id: 'bujian', label: '不见村', load: () => import('./bujian') },
  'bujian-edge': { id: 'bujian-edge', label: '村界外', load: () => import('./bujian-edge') },
  huangshan: { id: 'huangshan', label: '黄山步道', load: () => import('./huangshan') },
  'ch4-luanshi': { id: 'ch4-luanshi', label: '乱石坡', load: () => import('./ch4-luanshi') },
  'ch4-tingfeng': { id: 'ch4-tingfeng', label: '听风台', load: () => import('./ch4-tingfeng') },
  'ch4-qingshan': { id: 'ch4-qingshan', label: '请山台', load: () => import('./ch4-qingshan') },
};

export const DEFAULT_MAP_ID = 'banshan';

const listeners = new Set();
let _activeId = DEFAULT_MAP_ID;
let loaded = null;
let loadedId = '';
let placeNext = false;
let enterSeq = 0;

export function getMapId() {
  return _activeId;
}

export function setMapId(id) {
  if (!MAPS[id]) throw new Error(`未知地图: ${id}`);
  _activeId = id;
}

/** 当前图已经加载完才有模块，否则 null。 */
export function loadedMap() {
  return loaded && loadedId === _activeId ? loaded : null;
}

/** @returns {object} */
export function activeMap() {
  const map = loadedMap();
  if (!map) throw new Error('地图还没加载');
  return map;
}

export function subscribeMap(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 这次进入要不要把人放到新图的出生点。读一次就清掉。 */
export function takePlaceRequest() {
  const place = placeNext;
  placeNext = false;
  return place;
}

/**
 * 加载并切到这张图。`place: true` 放到出生点，`place: 'north'` 这类名字落到该图 `maps/links.js` 里的 `land`。
 * 同一时刻只认最后一次请求。
 */
export function enterMap(id, opts = {}) {
  if (!MAPS[id]) return Promise.reject(new Error(`未知地图: ${id}`));
  const seq = ++enterSeq;
  placeNext = opts.place ?? false;
  const plateToken = showChapterPlate(plateForMap(id));
  return MAPS[id].load().then((mod) => {
    if (seq !== enterSeq) return loaded;
    _activeId = id;
    // 每张图的入口导出的是描述符。老写法没导出 default，就整个模块当描述符用。
    loaded = mod.default ?? mod;
    loadedId = id;
    for (const fn of listeners) fn(id);
    releaseChapterPlate(plateToken);
    return loaded;
  }, (err) => {
    if (seq === enterSeq) releaseChapterPlate(plateToken);
    throw err;
  });
}

export function loadMap(id) {
  return enterMap(id);
}
