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
  'ch5-nightroad': { id: 'ch5-nightroad', label: '夜路·云海边缘', load: () => import('./ch5-nightroad') },
  'ch5-market-a': { id: 'ch5-market-a', label: '云海夜市·岁街', load: () => import('./ch5-market-a') },
  'ch5-market-b': { id: 'ch5-market-b', label: '云海夜市·灯街', load: () => import('./ch5-market-b') },
  'ch6-cloudroad': { id: 'ch6-cloudroad', label: '云海长路·天都峰山门', load: () => import('./ch6-cloudroad') },
  'ch6-outer': { id: 'ch6-outer', label: '天都观外院·观星台·祭器库', load: () => import('./ch6-outer') },
  'ch6-inner': { id: 'ch6-inner', label: '天都观内院·戒律廊·茶寮', load: () => import('./ch6-inner') },
  'ch6-well': { id: 'ch6-well', label: '观后古井·祖井', load: () => import('./ch6-well') },
  'ch7-stair': { id: 'ch7-stair', label: '来城入口', load: () => import('./ch7-stair') },
  'ch7-street': { id: 'ch7-street', label: '门底街', load: () => import('./ch7-street') },
  'ch7-gate': { id: 'ch7-gate', label: '门楼·守门台', load: () => import('./ch7-gate') },
  'ch8-bloodsea': { id: 'ch8-bloodsea', label: '血海边缘·浅滩石脊', load: () => import('./ch8-bloodsea') },
  'ch8-fall': { id: 'ch8-fall', label: '门隙裂口·坠落石台', load: () => import('./ch8-fall') },
  'ch8-stele-maze': { id: 'ch8-stele-maze', label: '浅滩骨道·残碑滩', load: () => import('./ch8-stele-maze') },
  'ch8-steps': { id: 'ch8-steps', label: '旧门阶残台·退路', load: () => import('./ch8-steps') },
  'ch9-well': { id: 'ch9-well', label: '观后古井·夜井台', load: () => import('./ch9-well') },
  'ch9-night': { id: 'ch9-night', label: '观外冷茶·抉择庭院', load: () => import('./ch9-night') },
  'ch9-pine': { id: 'ch9-pine', label: '山门外·老松石阶', load: () => import('./ch9-pine') },
  'ch10-gate': { id: 'ch10-gate', label: '来城门楼·门隙前', load: () => import('./ch10-gate') },
  'ch10-well': { id: 'ch10-well', label: '观后祖井·旧碑阵（晨）', load: () => import('./ch10-well') },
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
