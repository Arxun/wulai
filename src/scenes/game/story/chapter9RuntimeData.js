/**
 * 第九程三图运行态位置与显隐纯数据表（零剧情文本、无 React、零每帧分配）。
 * 立绘卡/道具按角色所在图决定显隐，NPC 碰撞圆只返回当前 ch9Rt.activeMap 内的角色。
 */

// 谢孤鸿：ch9-pine 中腰老松石坪，坐在老松东南根前石板上（全身坐姿高 ~1.28m）
export const XIE_POS = { x: -8.2, z: -0.2 };
// 陆沉：冷茶方案位置（ch9-night 石桌西北旁）与冷钟后老松石阶侧阴影位置（ch9-pine，夜坐点 8m 内）
export const LU_PLAN_POS = { x: 9.6, z: 1.8 };
export const LU_PINE_POS = { x: -2.5, z: -7.2 };
// 青芜在三张图各自的站位（跟随小武所在图）
export const QINGWU_BY_MAP = {
  'ch9-well': { x: 2.4, z: 0.8 },
  'ch9-night': { x: 5.8, z: 5.8 },
  'ch9-pine': { x: -4.8, z: -2.8 },
};
// 葫芦放在谢孤鸿右前方石板地上（交出葫芦后），与谢孤鸿同图同场
export const GOURD_FLOOR_POS = { x: -6.4, z: 0.9 };
// 魔界黑雾：ch9-well 祖井东侧井沿石影里凝聚
export const MOJIE_POS = { x: 4.4, z: -3.2 };
// 仙界金线：从 ch9-pine 南侧山门外石阶下云海侧探向老松石坪
export const GOLD_FROM = { x: -4.0, z: 15.0 };
export const GOLD_TO = { x: -7.2, z: 1.8 };
// 夜坐抉择点：ch9-pine 老松石坪中央（与谢孤鸿、葫芦、青芜同场 2~4m 视线内）
export const NIGHT_SPOT = { x: -4.5, z: 0.8 };

export const ch9Rt = {
  activeMap: 'ch9-well',
  xieMap: 'ch9-pine',
  luchenMap: 'ch9-night',
  qingwuMap: 'ch9-well',
  gourdMap: 'ch9-pine',
  mojieMap: 'ch9-well',
  goldMap: 'ch9-pine',
  dawnMaps: ['ch9-well', 'ch9-night', 'ch9-pine'],

  xieX: XIE_POS.x,
  xieZ: XIE_POS.z,
  luchenX: LU_PLAN_POS.x,
  luchenZ: LU_PLAN_POS.z,
  qingwuX: QINGWU_BY_MAP['ch9-well'].x,
  qingwuZ: QINGWU_BY_MAP['ch9-well'].z,
  mojieX: MOJIE_POS.x,
  mojieZ: MOJIE_POS.z,
  mojieAlpha: 0,
  goldAlpha: 0,
  bellFlash: 0,
  gourdMode: 'waist',
  gourdX: GOURD_FLOOR_POS.x,
  gourdZ: GOURD_FLOOR_POS.z,
  dawnK: 0,
  qingwuSitting: false,
};

const C_XIE = { x: XIE_POS.x, z: XIE_POS.z, r: 0.42 };
const C_LU = { x: LU_PLAN_POS.x, z: LU_PLAN_POS.z, r: 0.34 };
const C_QING = { x: QINGWU_BY_MAP['ch9-well'].x, z: QINGWU_BY_MAP['ch9-well'].z, r: 0.3 };
const C_MO = { x: MOJIE_POS.x, z: MOJIE_POS.z, r: 0.26 };
const outCircles = [];

/** 只返回当前活动地图（ch9Rt.activeMap）内的角色碰撞圆（预分配对象复用，不新建对象）。 */
export function getCh9NpcColliders() {
  outCircles.length = 0;
  const am = ch9Rt.activeMap;
  if (ch9Rt.xieMap === am) {
    C_XIE.x = ch9Rt.xieX; C_XIE.z = ch9Rt.xieZ;
    outCircles.push(C_XIE);
  }
  if (ch9Rt.luchenMap === am) {
    C_LU.x = ch9Rt.luchenX; C_LU.z = ch9Rt.luchenZ;
    outCircles.push(C_LU);
  }
  if (ch9Rt.qingwuMap === am) {
    C_QING.x = ch9Rt.qingwuX; C_QING.z = ch9Rt.qingwuZ;
    outCircles.push(C_QING);
  }
  if (ch9Rt.mojieMap === am && ch9Rt.mojieAlpha > 0.2) {
    C_MO.x = ch9Rt.mojieX; C_MO.z = ch9Rt.mojieZ;
    outCircles.push(C_MO);
  }
  return outCircles;
}
