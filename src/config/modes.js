import { LOWPOLY_CAMERA, LOWPOLY_TARGET } from './assets';
import { GAME_TITLE, HERO_NAME, ULT_SKILL_NAME } from './lore';

/**
 * 应用入口启用的模式。新增模式在这里注册，并在 App.jsx 挂上场景。
 */
export const MODES = {
  lowpoly: {
    label: '低多边形',
    tag: '低多边形',
    hint: '拖动旋转 · 滚轮缩放 · 右键平移',
    camera: LOWPOLY_CAMERA,
    target: LOWPOLY_TARGET,
  },
  game: {
    label: GAME_TITLE,
    tag: `${GAME_TITLE} · ${HERO_NAME} · 黄山步道`,
    hint: `连按 J 刺/劈/砍/旋 · 指向怪物左键攻击 · 空中 J 下砸 · E 回旋斩 · K 崩击 · R ${ULT_SKILL_NAME}（大招） · Q 喝药 · 得到 SU7 之后按 V 召到身边，靠近按 F 上下车 · Esc 或点头像打开系统菜单，里面可以存档`,
    camera: { fov: 55, position: [6, 6, 76], near: 0.1, far: 1100 },
  },
};

/** 默认进入武来游戏 */
export const DEFAULT_MODE = 'game';

/** 低多边形默认展示可动小武；保留显式回退入口。 */
export function resolveLowPolyHero(hero) {
  return hero === 'glb' || hero === 'lowpoly' ? hero : 'rig';
}

/*
 * —— 已下线（代码保留在 src/scenes/_legacy/，恢复时在 MODES 中取消注释并改 App.jsx）——
 *
 * import { distanceToFitSphere } from '../lib/camera';
 * import { PHOTO_PARALLAX } from './assets';
 * const FULL_FOV = 35;
 *
 * full: {
 *   label: '360° 模型',
 *   tag: '360° 完整模型',
 *   hint: '拖动旋转 · 滚轮缩放 · 右键平移',
 *   camera: { fov: FULL_FOV, position: [0, 1.0, distanceToFitSphere(1.1, FULL_FOV)], near: 0.05, far: 100 },
 * },
 * parallax: {
 *   label: '照片视差',
 *   tag: '照片 3D（2.5D 视差）',
 *   hint: '移动鼠标 / 手指改变视角（仅小角度）',
 *   camera: { fov: PHOTO_PARALLAX.fov, position: [0, 0, PHOTO_PARALLAX.camDistance], near: 0.1, far: 50 },
 * },
 */
