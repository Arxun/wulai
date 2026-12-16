/**
 * 小武的人体比例参数（单位：米，Y 向上，人物面朝 +Z）。
 *
 * 以头高 H = 0.24m 为统一单位：
 *   总高 1.78 ≈ 7.42H，头宽 0.18 = 0.75H，肩宽约 0.46 ≈ 1.9H，
 *   腿长（髋 0.92 → 地 0）0.92 ≈ 总高 51.7%。
 *
 * 建模、骨骼、衣服和鞋子都引用这份表，避免各部件各自写死数字导致比例漂移。
 */
export const H = 0.24;

export const BODY = {
  total: 1.78,
  headHeight: H,
  headWidth: 0.75 * H,
  headDepth: 0.86 * H,
  headTop: 1.78,
  chin: 1.54,
  eyeY: 1.662,
  noseTipY: 1.606,
  mouthY: 1.576,
  neckTop: 1.57,
  neckBase: 1.46,
  neckHalfW: 0.052,
  neckHalfD: 0.056,
  shoulderY: 1.435,
  shoulderX: 0.17,
  chestY: 1.28,
  waistY: 1.06,
  hipY: 0.92,
  crotchY: 0.86,
  kneeY: 0.5,
  ankleY: 0.118,
  bootLength: 0.25,
  armUpper: 0.305,
  armFore: 0.255,
  handLength: 0.17,
  // 站立/动作共用的关节枢轴
  pelvisPivot: [0, 0.92, 0],
  neckPivot: [0, 1.52, 0],
};

export const FRONT = Math.PI / 2;
