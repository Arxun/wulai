import { VILLAGE } from './bujian/layout';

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
    stele: VILLAGE.stele,
  },
};

/** 所有图里用得上的落点名字。台词校验用。 */
export const STORY_ANCHOR_NAMES = Object.values(STORY_ANCHORS).flatMap((set) => Object.keys(set));

export function storyAnchor(mapId, name) {
  return STORY_ANCHORS[mapId]?.[name] ?? null;
}
