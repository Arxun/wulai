import * as THREE from 'three';
import { mulberry32 } from '../../../../lib/math/random';
import {
  ballPart,
  boxPart,
  coloredGeo,
  cylPart,
  mergeParts,
  slopedSheet,
  tileRoof,
} from '../kit/ch7Geometry';
import { groundHeight, roadCenterX } from './heightfield';

/**
 * 门前山道 · 南口过渡段（半山居出来 → 走一段雨雾青石板小路 → 再进打怪山弯）。
 *
 * 纯 JS 几何模块，无 React / 无音频。
 * 碰撞与防穿模规则：
 * - 路上石灯笼的视觉底座尺寸与 APPROACH_OBSTACLES 的 AABB 完全一致（1:1 碰撞，不留隐形墙、不穿模）；
 * - 半山居外观建筑群全部放在 z ≥ 46.4（玩家在 yudao 的边界钳制上限是 HALF-5 = 43，物理上走不到这里），
 *   因此纯作可回望的外观地标，不额外加碰撞也不存在穿模；
 * - 路面水洼与落叶只是贴地 1~2cm 的薄片，不参与碰撞也不影响走位。
 */

const LANTERN_SPOTS = [
  { z: 30.5, side: -1 },
  { z: 22.5, side: 1 },
];

export const APPROACH_LANTERNS = LANTERN_SPOTS.map(({ z, side }) => ({
  x: Number((roadCenterX(z) + side * 3.55).toFixed(3)),
  z,
  y: groundHeight(roadCenterX(z) + side * 3.55, z),
}));

/** 与石灯笼底座 0.68×0.68 对应的精确碰撞盒（在 yudao/obstacles.js 中叠加）。 */
export const APPROACH_OBSTACLES = APPROACH_LANTERNS.map((l) => ({
  x: l.x,
  z: l.z,
  hw: 0.34,
  hd: 0.34,
}));

function conePart(list, r, h, seg, color, x, y, z) {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  list.push(coloredGeo(g, color));
}

/** 石灯笼：底座 0.68×0.68（与碰撞盒完全一致），下半埋 0.12m 进坡地不悬空。 */
function addStoneLantern(solid, glow, x, z) {
  const g = groundHeight(x, z);
  const stone = '#5f6663';
  const dark = '#494f4d';
  boxPart(solid, 0.68, 0.26, 0.68, dark, x, g + 0.01, z); // y 从 g-0.12 到 g+0.14，0.68 底座精准对齐 hw=0.34
  boxPart(solid, 0.5, 0.1, 0.5, stone, x, g + 0.19, z);
  cylPart(solid, 0.13, 0.17, 0.72, 6, stone, x, g + 0.6, z);
  boxPart(solid, 0.48, 0.09, 0.48, dark, x, g + 0.99, z);
  // 火袋四角小石柱，中间放暖光灯芯（四面透光）
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      boxPart(solid, 0.07, 0.32, 0.07, stone, x + sx * 0.17, g + 1.2, z + sz * 0.17);
    }
  }
  boxPart(glow, 0.22, 0.24, 0.22, '#ffd184', x, g + 1.2, z);
  // 四角翘檐石盖（锥台 + 宝珠）
  conePart(solid, 0.46, 0.28, 4, dark, x, g + 1.5, z);
  ballPart(solid, 0.09, stone, x, g + 1.68, z, [1, 1.15, 1], 0);
}

function addOutLantern(solid, glow, x, y, z, scale = 1) {
  const s = scale;
  boxPart(solid, 0.02 * s, 0.3 * s, 0.02 * s, '#2b1d14', x, y + 0.27 * s, z);
  cylPart(solid, 0.13 * s, 0.18 * s, 0.06 * s, 8, '#2b1d14', x, y + 0.16 * s, z);
  cylPart(glow, 0.17 * s, 0.17 * s, 0.27 * s, 10, '#ffae54', x, y, z);
  cylPart(solid, 0.17 * s, 0.12 * s, 0.06 * s, 8, '#2b1d14', x, y - 0.16 * s, z);
  boxPart(solid, 0.03 * s, 0.2 * s, 0.03 * s, '#9a2d22', x, y - 0.27 * s, z);
}

/** 半山居外观（南头雾里回望的地标）：台基嵌进山坡不悬空，悬山大瓦顶、木格暖窗、院门楼与红灯笼。 */
function buildInnExterior(solid, glow) {
  // 主屋中心在 z=53.2（z 范围 48.8~57.6，院门在 z=46.6；全部 > 玩家钳制上限 43 至少 3.4m）
  const cz = 53.2;
  const hw = 6.0;
  const hd = 4.4;
  // 台基标高只取门前路心地坪（不能取两侧外圈山壁高程，否则山壁会把台基抬成几米高的灰台子）；
  // 底部深深埋到地形最低谷以下，沿山坡自然落地不悬空。
  let minG = Infinity;
  for (let x = -hw - 1; x <= hw + 1; x += 1.5) {
    for (let z = 45.5; z <= cz + hd + 1; z += 1.5) {
      const h = groundHeight(x, z);
      if (h < minG) minG = h;
    }
  }
  const y0 = groundHeight(0, 49.2) + 0.14; // 台基面标高（路心地面 -1.28 起 +0.14 ≈ -1.14）
  const terraceFrontZ = 47.9;
  const terraceBackZ = cz + hd + 0.6;
  const terraceCenterZ = (terraceFrontZ + terraceBackZ) * 0.5;
  const terraceDepth = terraceBackZ - terraceFrontZ;
  const baseBottom = Math.min(minG - 2.5, y0 - 1.5);
  boxPart(solid, hw * 2 + 1.6, y0 - baseBottom, terraceDepth, '#464d4b', 0, (y0 + baseBottom) * 0.5, terraceCenterZ);
  // 台基立面石块错缝压条（贴近台基顶沿 3 层，高处也整齐）
  for (let row = 0; row < 3; row++) {
    const yy = y0 - 0.1 - row * 0.16;
    boxPart(solid, hw * 2 + 1.64, 0.05, 0.06, '#363c3a', 0, yy, terraceFrontZ - 0.01);
  }

  // 台基前沿到院门之间的一步青石阶（贴地不悬空）
  const gGate = groundHeight(0, 46.6);
  for (let s = 0; s < 3; s++) {
    const t = (s + 1) / 3;
    const ty = y0 + (gGate - y0) * t;
    const zStep = terraceFrontZ - 0.25 - s * 0.32;
    boxPart(solid, 3.0, 0.6, 0.36, '#596260', 0, ty - 0.3, zStep); // 下沿埋入土中 0.3~0.6m，上沿 ty
  }

  // 正屋墙身（高 3.2m）：木裙板 + 粉墙 + 转角木柱 + 前廊檐柱
  const wallY = y0;
  const bodyH = 3.2;
  boxPart(solid, hw * 2, 0.9, hd * 2, '#3b2b21', 0, wallY + 0.45, cz);
  boxPart(solid, hw * 2, bodyH - 0.9, hd * 2, '#9d9482', 0, wallY + 0.9 + (bodyH - 0.9) * 0.5, cz);
  // 前廊外挑（檐柱站在台基前沿内）
  const porchZ = cz - hd - 0.55;
  for (const x of [-5.5, -3.4, -1.5, 1.5, 3.4, 5.5]) {
    cylPart(solid, 0.13, 0.15, bodyH, 8, '#33241a', x, wallY + bodyH * 0.5, cz - hd - 0.05);
    if (Math.abs(x) > 1.4) cylPart(solid, 0.12, 0.14, bodyH, 8, '#3b2a1f', x, wallY + bodyH * 0.5, porchZ);
  }
  boxPart(solid, hw * 2 + 0.6, 0.24, 0.26, '#2d2018', 0, wallY + bodyH - 0.05, porchZ);

  // 南门与前廊门扇（关着、透出一线暖光，因为玩家是从侧门/院门出来上山）
  boxPart(solid, 1.9, 2.15, 0.12, '#3d291d', 0, wallY + 1.075, cz - hd - 0.04);
  boxPart(glow, 0.06, 2.0, 0.04, '#ffbf69', 0, wallY + 1.05, cz - hd - 0.11);

  // 木格暖窗（发光窗纸 + 深色窗棂格，雾里一眼看到半山居的灯火）
  for (const wx of [-4.35, -2.5, 2.5, 4.35]) {
    const wz = cz - hd - 0.03;
    boxPart(glow, 1.12, 0.98, 0.05, '#ffc471', wx, wallY + 1.62, wz);
    boxPart(solid, 1.28, 0.1, 0.14, '#2e2017', wx, wallY + 2.14, wz - 0.03);
    boxPart(solid, 1.28, 0.1, 0.16, '#2e2017', wx, wallY + 1.1, wz - 0.03);
    for (let k = -2; k <= 2; k++) {
      boxPart(solid, 0.04, 1.02, 0.08, '#33231a', wx + k * 0.24, wallY + 1.62, wz - 0.03);
    }
    boxPart(solid, 1.14, 0.04, 0.08, '#33231a', wx, wallY + 1.62, wz - 0.03);
  }

  // 双坡大瓦屋顶（沿 X 脊梁）
  tileRoof(solid, {
    cx: 0,
    cz,
    yEave: wallY + bodyH - 0.05,
    yTop: wallY + 5.4,
    halfSpan: 5.85,
    length: 13.6,
    along: 'x',
    dark: '#232a32',
    mid: '#313a44',
  });
  // 东西山墙封板（阶梯三角木山花，贴屋身两端，做出清晰的双坡悬山轮廓）
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const spanZ = (5.85 - k * 0.95) * 2;
      boxPart(solid, 0.2, 0.32, spanZ, k % 2 ? '#4d3c2f' : '#584638', sx * (hw - 0.02), wallY + 3.15 + 0.16 + k * 0.31, cz);
    }
  }

  // 檐下两盏红灯笼
  addOutLantern(solid, glow, -1.75, wallY + 2.35, cz - hd - 0.55, 1.2);
  addOutLantern(solid, glow, 1.75, wallY + 2.35, cz - hd - 0.55, 1.2);

  // 前院矮墙（z=46.6，院门居中 x∈[-1.2,1.2]）与小门楼
  const wallZ = 46.6;
  const yWallBase = groundHeight(0, wallZ) - 0.35;
  for (const sx of [-1, 1]) {
    const cx = sx * 4.7;
    boxPart(solid, 7.0, 1.35, 0.34, '#767162', cx, yWallBase + 0.675, wallZ);
    slopedSheet(solid, [cx, yWallBase + 1.55, wallZ], [cx, yWallBase + 1.34, wallZ - 0.24], [1, 0, 0], 7.1, 0.06, '#252c34');
    slopedSheet(solid, [cx, yWallBase + 1.55, wallZ], [cx, yWallBase + 1.34, wallZ + 0.24], [1, 0, 0], 7.1, 0.06, '#252c34');
    // 门垛
    boxPart(solid, 0.44, 2.1, 0.46, '#545c5a', sx * 1.42, yWallBase + 1.05, wallZ);
  }
  boxPart(solid, 3.6, 0.24, 0.38, '#2e2118', 0, yWallBase + 2.05, wallZ);
  tileRoof(solid, {
    cx: 0,
    cz: wallZ,
    yEave: yWallBase + 2.15,
    yTop: yWallBase + 2.85,
    halfSpan: 0.82,
    length: 4.4,
    along: 'x',
    dark: '#232a32',
    mid: '#313a44',
  });
  addOutLantern(solid, glow, -1.05, yWallBase + 1.72, wallZ - 0.32, 1.05);
  addOutLantern(solid, glow, 1.05, yWallBase + 1.72, wallZ - 0.32, 1.05);

  // 屋两侧陪衬老松（z≥47.5 全在玩家可达范围外）
  const trees = [[-8.8, 49.5, 1.2], [9.2, 50.5, 1.3], [-10.5, 55, 1.4], [10.8, 56, 1.35], [-7.6, 58, 1.1], [7.8, 58.5, 1.15]];
  for (const [x, z, s] of trees) {
    const gy = groundHeight(x, z);
    cylPart(solid, 0.14 * s, 0.24 * s, 3.4 * s, 6, '#2a231c', x, gy + 1.6 * s, z);
    for (let l = 0; l < 4; l++) {
      conePart(solid, (2.1 - l * 0.4) * s, 1.7 * s, 7, l % 2 ? '#2b3b38' : '#334541', x, gy + (1.8 + l * 1.05) * s, z);
    }
  }
}

export function buildApproachGeometry() {
  const solid = [];
  const glow = [];
  const rnd = mulberry32(5521);

  for (const l of APPROACH_LANTERNS) {
    addStoneLantern(solid, glow, l.x, l.z);
  }

  // 过渡段青石板路上的雨后水洼（贴地深色薄片，反光色沉，2cm 内不挡路）与路肩落叶苔斑
  for (let z = 35.5; z >= 18; z -= 2.6) {
    const rx = roadCenterX(z) + (rnd() - 0.5) * 1.6;
    const y = groundHeight(rx, z);
    boxPart(solid, 0.75 + rnd() * 0.7, 0.012, 0.45 + rnd() * 0.35, '#3b494d', rx, y + 0.016, z, [0, (rnd() - 0.5) * 0.5, 0]);
  }
  for (let i = 0; i < 55; i++) {
    const z = 16 + rnd() * 21;
    const side = rnd() < 0.5 ? -1 : 1;
    const x = roadCenterX(z) + side * (2.9 + rnd() * 2.6);
    const y = groundHeight(x, z);
    boxPart(solid, 0.3 + rnd() * 0.4, 0.01, 0.25 + rnd() * 0.35, rnd() > 0.5 ? '#464a34' : '#3a4433', x, y + 0.012, z, [0, rnd() * Math.PI, 0]);
  }

  buildInnExterior(solid, glow);

  return { solid: mergeParts(solid), glow: mergeParts(glow) };
}
