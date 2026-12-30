import { fovToFitPlane } from '../lib/camera';
import { urlParam } from '../lib/hooks/useUrlParams';
import { publicUrl } from '../lib/publicUrl';

/**
 * 素材路径集中配置。
 * - 武来 / 低多边形：常用
 * - 照片视差 / 360° 模型：已下线，保留路径便于恢复 legacy 场景
 *
 * public/ 下文件须经 publicUrl，以兼容 vite.config `base: '/wulai/'`。
 */

/** 参考照片（低多边形对照、叠加层） */
export const REFERENCE_PHOTO = {
  url: publicUrl('/reference.jpg'),
  width: 576,
  height: 1024,
  aspect: 1024 / 576,
};

/** 武来 · SU7（单文件 Draco GLB + WebP AO 派生副本；原 public/models/su7/ 原资产只读不动，派生脚本 tools/derive_su7_model.cjs） */
/** 小武骨骼主角模型：Meshopt 无损压缩版（11.48MB -> 5.85MB，顶点/UV/权重/动作曲线逐字节一致）；原文件保留作离线工具与 ?heroGlb=orig 回退 */
export const HERO_RIG_MODEL = publicUrl('/models/hero/xiaowu-rig.meshopt.glb?v=meshopt-1');

export const SU7_CAR = {
  gltf: publicUrl('/models/su7-derived/sm_car.glb'),
  bodyAo: publicUrl('/models/su7-derived/car_ao.webp'),
};

/** 低多边形模式取景：竖构图 9:16 */
export const LOWPOLY_CAMERA = {
  fov: 52,
  position: urlParam.vec('cam', [0, 0.934, 1.97]),
  near: 0.05,
  far: 400,
};
export const LOWPOLY_TARGET = urlParam.vec('tgt', [0, 0.934, 0]);

/* —— legacy：照片视差 / 360° 模型（见 scenes/_legacy/）—— */

/** @deprecated 入口已隐藏 */
export const PHOTO_PARALLAX = {
  aspect: REFERENCE_PHOTO.aspect,
  camDistance: 2.2,
  get fov() {
    return fovToFitPlane(this.aspect, this.camDistance);
  },
  color: publicUrl('/photo3d/color.jpg'),
  depth: publicUrl('/photo3d/depth.png'),
  bgColor: publicUrl('/photo3d/bg-color.jpg'),
  bgDepth: publicUrl('/photo3d/bg-depth.png'),
};

/** @deprecated 入口已隐藏 */
export const FULL_MODEL = {
  glb: publicUrl('/models/person.glb'),
  meta: publicUrl('/models/person.json'),
};
