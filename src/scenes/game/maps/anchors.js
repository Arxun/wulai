import { VILLAGE } from './bujian/layout';
import { ASK, FRONT } from './ch4-qingshan/layout';

/**
 * 剧情特效的落点。台词里 fx.at 写的就是这里的名字，按图分。
 * 没有这个名字就不放特效，不猜位置。
 */
export const STORY_ANCHORS = {
  yudao: {
    guest: { x: 0.2, z: -15.5 },
  },
  songjie: {
    guest: { x: 0.2, z: -16 },
    xie: { x: 3.4, z: -40 },
  },
  banshan: {
    inn: { x: 0, z: 1.2 },
  },
  bujian: {
    envoy: VILLAGE.envoy,
    qing: VILLAGE.qing,
    wan: VILLAGE.wan,
    xie: VILLAGE.xie,
    xieDown: VILLAGE.xieDown,
    stele: VILLAGE.stele,
  },
  'bujian-edge': {
    // 与 bujian-edge/heightfield.js 的 SEALS 一致
    sealGate: { x: -6.5, z: 8 },
    sealRoad: { x: 7.2, z: 1 },
    sealSlope: { x: 0.4, z: -10 },
  },
  'ch4-qingshan': {
    ask: ASK,
    front: FRONT,
    envoy: { x: ASK.x + 8.4, z: ASK.z - 2.2 },
  },
};

/** 所有图里用得上的落点名字。台词校验用。 */
export const STORY_ANCHOR_NAMES = [...new Set(Object.values(STORY_ANCHORS).flatMap((set) => Object.keys(set)))];

export function storyAnchor(mapId, name) {
  return STORY_ANCHORS[mapId]?.[name] ?? null;
}
