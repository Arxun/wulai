/**
 * 第九程三图合批几何（纯 JS，无 React）。所有零件一律 coloredGeo / boxPart 归一（非索引+顶点色+去 uv）后再 mergeParts。
 */
import * as THREE from 'three';
import { coloredGeo, boxPart, cylPart, mergeParts } from './kit/ch7Geometry';

function pushC(list, geom, color) { list.push(coloredGeo(geom, color)); }

/**
 * 边界墙/石栏：尺寸严格等于 WALL_BOXES 碰撞盒 (hw*2, h, hd*2)，底座向下深埋 2.6m 防坡地悬空。
 * style: 'plaster'（天都观白粉黛瓦墙） | 'balustrade'（青石望柱石栏） | 'stonewall'（山岩灰石墙）
 */
export function buildPerimeterWallGeo(wallBoxes, terrainHeight, style = 'stonewall') {
  const parts = [];
  for (const b of wallBoxes) {
    const gy = terrainHeight(b.x, b.z);
    const h = b.h || 1.2;
    const w = b.hw * 2, d = b.hd * 2;
    if (style === 'plaster') {
      boxPart(parts, w, h + 2.6, d, '#6f7b79', b.x, gy + h * 0.5 - 1.3, b.z);
      boxPart(parts, w, 0.32, d + 0.03, '#434d4f', b.x, gy + 0.12, b.z);
      boxPart(parts, w + 0.04, 0.16, d + 0.16, '#2a3136', b.x, gy + h + 0.04, b.z);
      boxPart(parts, w + 0.02, 0.14, d + 0.08, '#353e43', b.x, gy + h - 0.06, b.z);
    } else if (style === 'balustrade') {
      boxPart(parts, w, h + 2.6, d, '#5b646b', b.x, gy + h * 0.5 - 1.3, b.z);
      boxPart(parts, w + 0.02, 0.1, d + 0.05, '#727b82', b.x, gy + h - 0.03, b.z);
      // 望柱头（顶部微凸 0.04m，不超出玩家腰线外扩太多且更立体）
      const step = 1.8;
      const n = Math.max(1, Math.floor(w / step));
      for (let i = 0; i <= n; i++) {
        const px = b.x - w / 2 + (w * i) / n;
        boxPart(parts, 0.22, h * 0.24, d + 0.04, '#79828a', px, gy + h + 0.08, b.z);
      }
    } else {
      boxPart(parts, w, h + 2.6, d, '#545e66', b.x, gy + h * 0.5 - 1.3, b.z);
      boxPart(parts, w, 0.14, d + 0.08, '#68737c', b.x, gy + h - 0.02, b.z);
    }
  }
  return mergeParts(parts);
}

export function buildStoneLampParts(terrainHeight, lamps) {
  const parts = [];
  for (const l of lamps) {
    const y = terrainHeight(l.x, l.z);
    boxPart(parts, 0.62, 0.18, 0.62, '#4c575d', l.x, y + 0.09, l.z);
    cylPart(parts, 0.1, 0.13, 0.92, 10, '#566168', l.x, y + 0.62, l.z);
    boxPart(parts, 0.4, 0.32, 0.4, '#5f6a71', l.x, y + 1.18, l.z);
    pushC(parts, (() => { const g = new THREE.ConeGeometry(0.44, 0.3, 4); g.rotateY(Math.PI / 4); g.translate(l.x, y + 1.48, l.z); return g; })(), '#363f45');
  }
  return parts;
}

/** 祖井夜景补充：暗阶出口（窄石井槽 + 旋下湿阶 + 暗红水痕 + 栏石），位置在碰撞圆 BLOOD_STEP_CLEFT (r 1.15) 正中心 */
export function buildBloodStepCleftGeo(terrainHeight, cleft) {
  const parts = [];
  const red = [];
  const gy = terrainHeight(cleft.x, cleft.z);
  // 石砌暗阶外圈（贴 r=1.15 碰撞圆，外径 1.12 内径 0.78，玩家碰不到槽里黑洞）
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 0.96;
    boxPart(parts, 0.32, 0.42, 0.34, i % 2 ? '#4e5a5c' : '#586467', cleft.x + Math.cos(a) * r, gy + 0.2, cleft.z + Math.sin(a) * r, [0, -a + Math.PI / 2, 0]);
  }
  // 井槽内暗底与向下旋入的湿阶（从 gy+0.02 一路往下沉）
  const darkFloor = new THREE.CylinderGeometry(0.8, 0.8, 0.06, 24);
  darkFloor.translate(cleft.x, gy + 0.04, cleft.z);
  pushC(parts, darkFloor, '#070b0e');
  for (let k = 0; k < 7; k++) {
    const a = -0.4 + k * 0.24;
    const sx = cleft.x + Math.cos(a) * 0.42, sz = cleft.z + Math.sin(a) * 0.42;
    boxPart(parts, 0.62, 0.1, 0.36, k < 3 ? '#3b3434' : '#2c373a', sx, gy - 0.02 - k * 0.12, sz, [0, -a, 0]);
    if (k < 3) {
      // 暗红湿水痕（玩家刚爬上来留下的潮痕，克制暗红不发光）
      boxPart(red, 0.28, 0.012, 0.14, '#6e1c22', sx + 0.04, gy + 0.036 - k * 0.12, sz, [0, -a, 0]);
    }
  }
  return { stoneGeo: mergeParts(parts), traceGeo: mergeParts(red) };
}

/** 半山冷茶石桌组：1.9m 大圆石桌 + 3 圆石墩 + 放大茶具（茶壶壶嘴壶把清晰、缺口杯、竹茶席、冷灰小炭炉） */
export function buildRoundTeaTableGeo(terrainHeight, table, stools) {
  const parts = [];
  const tx = table.x, tz = table.z;
  const ty = terrainHeight(tx, tz);
  const topY = ty + table.topH;
  cylPart(parts, table.r, table.r * 1.02, 0.12, 36, '#6b737c', tx, topY - 0.06, tz);
  cylPart(parts, table.r * 0.99, table.r * 0.99, 0.025, 36, '#7a838d', tx, topY - 0.005, tz);
  cylPart(parts, 0.32, 0.46, table.topH - 0.12, 20, '#525a63', tx, ty + (table.topH - 0.12) * 0.5, tz);

  for (const s of stools) {
    const sy = terrainHeight(s.x, s.z);
    cylPart(parts, s.r, s.r * 1.08, 0.44, 18, '#535b64', s.x, sy + 0.22, s.z);
    cylPart(parts, s.r * 1.05, s.r * 1.05, 0.05, 18, '#69727b', s.x, sy + 0.46, s.z);
  }

  // 竹茶席垫
  boxPart(parts, 0.92, 0.012, 0.64, '#7d6b49', tx - 0.08, topY + 0.016, tz, [0, 0.08, 0]);
  boxPart(parts, 0.86, 0.006, 0.58, '#5e4f35', tx - 0.08, topY + 0.023, tz, [0, 0.08, 0]);

  // 放大 1.5 倍粗陶茶壶（壶身、壶嘴、壶把、壶盖钮）
  const clay = '#63483b', tea = '#241812';
  const potPts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.095, 0), new THREE.Vector2(0.15, 0.06),
    new THREE.Vector2(0.165, 0.14), new THREE.Vector2(0.12, 0.22), new THREE.Vector2(0.075, 0.24),
    new THREE.Vector2(0.085, 0.27), new THREE.Vector2(0.03, 0.285), new THREE.Vector2(0, 0.29),
  ];
  const px = tx - 0.2, pz = tz - 0.05, py = topY + 0.026;
  const pot = new THREE.LatheGeometry(potPts, 24);
  pot.translate(px, py, pz);
  pushC(parts, pot, clay);
  const knob = new THREE.SphereGeometry(0.028, 10, 8);
  knob.translate(px, py + 0.3, pz);
  pushC(parts, knob, clay);
  const spout = new THREE.CylinderGeometry(0.018, 0.032, 0.2, 12);
  spout.rotateZ(-0.72);
  spout.translate(px + 0.18, py + 0.18, pz);
  pushC(parts, spout, clay);
  const handle = new THREE.TorusGeometry(0.072, 0.016, 8, 18, Math.PI * 1.35);
  handle.rotateZ(-0.65);
  handle.translate(px - 0.165, py + 0.15, pz);
  pushC(parts, handle, clay);

  // 缺口冷茶杯（缺口一眼可见）
  const cups = [[0.28, 0.2, 0.35], [0.16, -0.28, -1.1]];
  for (const [ox, oz, chipA] of cups) {
    const bx = tx + ox, bz = tz + oz;
    for (let s = 0; s < 20; s++) {
      const a0 = (s / 20) * Math.PI * 2;
      const isChip = Math.abs(Math.atan2(Math.sin(a0 - chipA), Math.cos(a0 - chipA))) < 0.25;
      const hW = isChip ? 0.04 : 0.078;
      boxPart(parts, 0.02, hW, 0.01, clay, bx + Math.cos(a0) * 0.058, py + 0.03 + hW / 2, bz + Math.sin(a0) * 0.058, [0, -a0, 0]);
    }
    cylPart(parts, 0.054, 0.048, 0.012, 16, clay, bx, py + 0.036, bz);
    cylPart(parts, 0.053, 0.053, 0.004, 16, tea, bx, py + 0.084, bz);
  }

  // 小炭炉（冷灰无火，呼应冷茶无热气）
  const lx = tx + 0.48, lz = tz - 0.32;
  cylPart(parts, 0.14, 0.17, 0.18, 16, '#3f352f', lx, topY + 0.09, lz);
  cylPart(parts, 0.11, 0.11, 0.02, 14, '#57585a', lx, topY + 0.185, lz);

  return mergeParts(parts);
}

/** 老松石阶：盘根包卧石、树下旧陶碗、贴坡横向石阶条（贴坡面不刺脚） */
export function buildPineRootsAndBowlGeo(terrainHeight, pine, xiePos) {
  const parts = [];
  const py = terrainHeight(pine.x, pine.z);
  // 大卧石（盘根抱住）
  const rock = new THREE.DodecahedronGeometry(1.5, 1);
  rock.scale(1.35, 0.62, 1.05);
  rock.translate(pine.x - 0.9, py + 0.45, pine.z - 0.7);
  pushC(parts, rock, '#515b59');
  // 放射状老树根
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.18;
    const root = new THREE.CylinderGeometry(0.07, 0.24, 1.6, 8);
    root.rotateZ(Math.PI / 2 - 0.2);
    root.rotateY(-a);
    root.translate(pine.x + Math.cos(a) * 1.15, py + 0.14, pine.z + Math.sin(a) * 1.15);
    pushC(parts, root, '#3d3229');
  }
  // 旧陶碗放在谢孤鸿右手旁树根侧（小半径不占路）
  const wx = xiePos.x - 0.85, wz = xiePos.z + 0.55;
  const wy = terrainHeight(wx, wz);
  const bowlPts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.06, 0), new THREE.Vector2(0.11, 0.035),
    new THREE.Vector2(0.125, 0.09), new THREE.Vector2(0.11, 0.092), new THREE.Vector2(0.095, 0.04), new THREE.Vector2(0, 0.015),
  ];
  const bowl = new THREE.LatheGeometry(bowlPts, 16);
  bowl.translate(wx, wy, wz);
  pushC(parts, bowl, '#6e5843');
  return mergeParts(parts);
}

export function buildPineStepTreadsGeo(terrainHeight) {
  const parts = [];
  const bands = [
    { zTop: 14.0, zBot: 4.0, step: 0.5, width: 6.8 },
    { zTop: -6.0, zBot: -14.0, step: 0.5, width: 6.2 },
  ];
  for (const b of bands) {
    for (let z = b.zTop - b.step * 0.5; z > b.zBot; z -= b.step) {
      const y = terrainHeight(0, z);
      // 贴在坡面上的条石（厚 0.05m，顶面贴合地形 +0.028m，前棱深暗色压出清晰踏步线）
      boxPart(parts, b.width, 0.05, b.step * 0.94, '#6f6e66', 0, y + 0.012, z);
      boxPart(parts, b.width, 0.022, 0.06, '#3e423e', 0, y + 0.04, z + b.step * 0.45);
    }
    // 两侧路缘条石（中轴线两侧）
    for (let z = b.zTop; z > b.zBot; z -= 1.0) {
      const y = terrainHeight(0, z - 0.5);
      for (const s of [-1, 1]) {
        boxPart(parts, 0.32, 0.12, 1.0, '#5e645e', s * (b.width * 0.5 + 0.2), y + 0.03, z - 0.5);
      }
    }
  }
  return mergeParts(parts);
}

/** 北平台山门紧闭木门扇（嵌在 buildWhiteStoneGate 中央门洞内，与 OBSTACLES 中央 OBB 一致） */
export function buildClosedShanmenDoorGeo(terrainHeight, gate) {
  const parts = [];
  const y = terrainHeight(gate.x, gate.z);
  boxPart(parts, 4.7, 4.3, 0.42, '#3a2e24', gate.x, y + 2.15, gate.z);
  for (let i = -4; i <= 4; i++) {
    boxPart(parts, 0.06, 4.2, 0.46, '#2b221b', gate.x + i * 0.52, y + 2.15, gate.z);
  }
  boxPart(parts, 4.7, 0.2, 0.5, '#25292c', gate.x, y + 1.2, gate.z);
  boxPart(parts, 4.7, 0.2, 0.5, '#25292c', gate.x, y + 3.1, gate.z);
  return mergeParts(parts);
}

export function buildDistantRidgeGeo(half, colorA = '#1b2832', colorB = '#22323e') {
  const parts = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = half + 10 + (i % 3) * 3.5;
    const rock = new THREE.ConeGeometry(9 + (i % 4), 18 + (i % 5) * 3, 7);
    rock.rotateY(a);
    rock.translate(Math.cos(a) * r, 2, Math.sin(a) * r);
    pushC(parts, rock, i % 2 === 0 ? colorA : colorB);
  }
  return mergeParts(parts);
}

export function buildCh9GourdGeo() {
  const parts = [];
  const pts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.055, 0.01), new THREE.Vector2(0.085, 0.055),
    new THREE.Vector2(0.082, 0.105), new THREE.Vector2(0.045, 0.135), new THREE.Vector2(0.042, 0.16),
    new THREE.Vector2(0.062, 0.19), new THREE.Vector2(0.056, 0.225), new THREE.Vector2(0.025, 0.245),
    new THREE.Vector2(0, 0.25),
  ];
  pushC(parts, new THREE.LatheGeometry(pts, 20), '#8a6438');
  cylPart(parts, 0.022, 0.026, 0.035, 10, '#3c2b22', 0, 0.26, 0);
  const cord = new THREE.TorusGeometry(0.046, 0.009, 6, 16);
  cord.rotateX(Math.PI / 2);
  cord.translate(0, 0.145, 0);
  pushC(parts, cord, '#8c2428');
  return mergeParts(parts);
}

export function buildCh9MojieGeo() {
  const pts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.42, 0.18), new THREE.Vector2(0.26, 0.55),
    new THREE.Vector2(0.24, 0.95), new THREE.Vector2(0.29, 1.28), new THREE.Vector2(0.24, 1.52),
    new THREE.Vector2(0.11, 1.64), new THREE.Vector2(0.13, 1.78), new THREE.Vector2(0.12, 1.96),
    new THREE.Vector2(0.05, 2.06), new THREE.Vector2(0, 2.08),
  ];
  return coloredGeo(new THREE.LatheGeometry(pts, 20), '#06070b');
}
