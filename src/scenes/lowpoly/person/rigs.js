/**
 * 关节世界坐标。几何按这些点生成，动作只绕关节转。
 * 数组一律 [人物右侧(-X), 人物左侧(+X)]。
 *
 * 比例遵循 anatomy.js：头高 0.24m、总高 7.4 头身、肩宽约 1.9H、腿长约 52%。
 * IDLE —— 首屏低模展示的放松站姿：重心略偏左腿，右腿微屈，右手握杖，左手抓肩带。
 * LOCO —— 游戏模式走跑：两腿并直、两臂微屈自然下垂。
 * DRIVER_RIG —— 主驾：双手前伸靠近方向盘。
 */

const A = {
  // 袖子半径：肩 → 上臂 → 肘 → 前臂 → 腕
  sleeves: [0.058, 0.055, 0.052, 0.047, 0.04],
};

export const IDLE_RIG = {
  legs: [
    {
      hip: [-0.082, 0.915, 0], knee: [-0.1, 0.505, 0.024], ankle: [-0.108, 0.12, 0.016],
      boot: [-0.113, 0, 0.048], bootRotY: -0.14, seed: 61,
    },
    {
      hip: [0.074, 0.92, 0], knee: [0.08, 0.5, 0.008], ankle: [0.084, 0.12, 0.0],
      boot: [0.088, 0, 0.035], bootRotY: 0.1, seed: 71,
    },
  ],
  arms: [
    {
      shoulder: [-0.17, 1.432, 0], elbow: [-0.215, 1.132, 0.024], wrist: [-0.232, 0.872, 0.08],
      radii: A.sleeves, handRot: [0.06, 0.22, 0.36], stick: true, swing: 0.5, seed: 31,
    },
    {
      shoulder: [0.17, 1.442, -0.004], elbow: [0.292, 1.18, 0.024], wrist: [0.12, 1.275, 0.156],
      radii: A.sleeves, handRot: [0.3, -0.45, 0.72], patch: false, seed: 41,
    },
  ],
};

/** 主驾：双手可见，不挂武器 */
export const DRIVER_RIG = {
  arms: [
    {
      shoulder: [-0.17, 1.435, 0],
      elbow: [-0.242, 1.165, 0.022],
      wrist: [-0.265, 0.925, 0.07],
      radii: A.sleeves,
      handRot: [0.22, 0.12, 0.35],
      stick: false,
      swing: 0.5,
      seed: 31,
    },
    {
      shoulder: [0.17, 1.438, -0.003],
      elbow: [0.242, 1.165, 0.018],
      wrist: [0.265, 0.925, 0.066],
      radii: A.sleeves,
      handRot: [0.2, -0.14, -0.2],
      seed: 41,
    },
  ],
};

export const LOCO_RIG = {
  legs: [
    {
      hip: [-0.08, 0.92, 0], knee: [-0.09, 0.505, 0.009], ankle: [-0.096, 0.12, 0.014],
      boot: [-0.099, 0, 0.045], bootRotY: -0.08, seed: 61,
    },
    {
      hip: [0.074, 0.92, 0], knee: [0.079, 0.505, 0.008], ankle: [0.084, 0.12, 0.012],
      boot: [0.088, 0, 0.043], bootRotY: 0.08, seed: 71,
    },
  ],
  arms: [
    {
      shoulder: [-0.17, 1.435, 0], elbow: [-0.205, 1.13, 0.02], wrist: [-0.224, 0.875, 0.062],
      radii: A.sleeves, handRot: [0.05, 0.18, 0.12], stick: true, swing: 0.55, seed: 31,
    },
    {
      shoulder: [0.17, 1.438, -0.003], elbow: [0.207, 1.133, 0.018], wrist: [0.228, 0.878, 0.056],
      radii: A.sleeves, handRot: [0.05, -0.18, -0.12], seed: 41,
    },
  ],
};
