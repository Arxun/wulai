/**
 * 不见村北口「双出口」车道与可见竹栏规划（纯常量，obstacles.js 与 Scene.jsx 共用同一份尺寸）。
 *
 * 北口豁口在 z = -29.2 一线净宽约 x∈[-4.2, 4.5]、地面平坦：
 *   左车道（往村界外·三仙符）：净路面 x∈[-3.4, -0.75]，MapGate 在 (-2.1, -30.6) halfW=1.1；
 *   中央分流墩栏：x∈[-0.75, 0.85] 常驻栏柱 + 石墩，隔开两条车道不互串；
 *   右车道（直通黄山步道）：净路面 x∈[0.85, 3.65]，MapGate 在 (2.2, -30.6) halfW=1.25。
 *
 * 关门时门板碰撞与常驻栏拼成整条无缝封线（x∈[-5.6, 5.75]），门板最外沿在 z = -28.75，
 * 玩家中心被挡在 z ≥ -28.41；两条 MapGate 触发盒南界都在 z = -29.2，锁门时物理上够不到触发盒。
 * 门后 z = -33.0 有常驻乱石封路（可见岩石与倒木），任何未切图的残余走位也不会走进未建模深处。
 */

export const FENCE_Z = -29.2;

export const PERMA_FENCE_BOXES = [
  { x: -4.5, z: FENCE_Z, hw: 1.1, hd: 0.45 },
  { x: 0.05, z: FENCE_Z, hw: 0.8, hd: 0.45 },
  { x: 4.7, z: FENCE_Z, hw: 1.05, hd: 0.45 },
];

export const EDGE_DOOR_BOX = { x: -2.075, z: FENCE_Z, hw: 1.325, hd: 0.45 };
export const TRAIL_DOOR_BOX = { x: 2.25, z: FENCE_Z, hw: 1.4, hd: 0.45 };
export const BACKSTOP_BOX = { x: 0.05, z: -33.0, hw: 5.5, hd: 0.5 };

/** 村外（bujian-edge）北端尽头塌方与竹篱封界（纯边界景观碰撞，不是出口，杜绝从村外绕去黄山/第四章）。 */
export const EDGE_NORTH_FENCE_Z = -38.2;
export const EDGE_NORTH_PERMA_BOXES = [
  { x: -5.0, z: EDGE_NORTH_FENCE_Z, hw: 4.5, hd: 0.4 },
  { x: 5.0, z: EDGE_NORTH_FENCE_Z, hw: 4.5, hd: 0.4 },
  { x: 0, z: EDGE_NORTH_FENCE_Z, hw: 1.5, hd: 0.4 },
];
