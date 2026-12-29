import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  coloredGeo, mergeParts, boxPart, cylPart, ballPart, beamBetween, localBox,
  buildBowl, buildAbacusLedger, buildFirewood,
} from './ch7Geometry';
import { routeFrameAt, routeFrameAtZ, routeSdf, shapeSdf, placeOnRoute } from './ch5Network';
import { mulberry32 } from '../../../../lib/math/random';

/**
 * 第五章建模升级 · 纯几何合批构件模块（无 React / 无 DOM / 无音频依赖，可直接进 vitest）。
 *
 * 每个 builder 返回：
 * - solid：顶点色合批网格（交给 StandardMaterial vertexColors flatShading）
 * - lit：自发光合批网格（交给 MeshBasicMaterial vertexColors toneMapped=false，如灯罩/炭火芯）
 * - signs：交给 TextAtlasBatch 的汉字面片数据（{ text, x, y, z, yaw, rx, w, h, bg, fg, vertical }）
 * - glowPoints：呼吸暖光点数据（{ x, y, z, r, color, phase }，由统一 InstancedMesh 渲染）
 * - 其它少量专用数据（如卷轴柜台件、画轴面片等）
 */

export const COUNTER_TOP = 0.8625; // buildStall 柜台面高度（0.83 + 0.065/2）

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

function localMatrix(origin, yaw, sc, lx, ly, lz, rx = 0, ry = 0, rz = 0) {
  const lm = new THREE.Matrix4().makeRotationFromEuler(_e.set(rx, ry, rz));
  lm.setPosition(lx, ly, lz);
  const om = new THREE.Matrix4().compose(
    new THREE.Vector3(origin.x, origin.y, origin.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
    new THREE.Vector3(sc, sc, sc),
  );
  return om.multiply(lm);
}

/** 世界坐标：摊位/木架局部 (lx, lz) 转世界 (x, z)。 */
export function localXZ(ox, oz, yaw, lx, lz) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: ox + c * lx + s * lz, z: oz - s * lx + c * lz };
}

function pushPart(list, geom, color, matrix) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (g !== geom) geom.dispose();
  g.applyMatrix4(matrix);
  list.push(coloredGeo(g, color));
}

function pBox(list, origin, yaw, sc, lx, ly, lz, w, h, d, color, rx = 0, ry = 0, rz = 0) {
  const m = localMatrix(origin, yaw, sc, lx, ly, lz, rx, ry, rz);
  pushPart(list, new THREE.BoxGeometry(w, h, d), color, m);
}

function pCyl(list, origin, yaw, sc, lx, ly, lz, rTop, rBot, h, seg, color, rx = 0, ry = 0, rz = 0) {
  const m = localMatrix(origin, yaw, sc, lx, ly, lz, rx, ry, rz);
  pushPart(list, new THREE.CylinderGeometry(rTop, rBot, h, seg), color, m);
}

function pBall(list, origin, yaw, sc, lx, ly, lz, r, color, scale = [1, 1, 1], detail = 0) {
  const m = localMatrix(origin, yaw, sc, lx, ly, lz);
  const g = new THREE.IcosahedronGeometry(r, detail);
  g.scale(scale[0], scale[1], scale[2]);
  pushPart(list, g, color, m);
}

/** 生成面向局部 +Z 的文字牌面片（世界坐标与朝向），需要背面也读时调用方另加 yaw+PI。 */
function frontSign(signs, origin, yaw, sc, lx, ly, lz, w, h, text, opts = {}) {
  const wp = localXZ(origin.x, origin.z, yaw, lx * sc, lz * sc);
  signs.push({
    text,
    x: wp.x,
    y: origin.y + ly * sc,
    z: wp.z,
    yaw: yaw + (opts.back ? Math.PI : 0),
    rx: opts.rx || 0,
    w: w * sc,
    h: h * sc,
    bg: opts.bg ?? '#3b2a1d',
    fg: opts.fg ?? '#ecd8b0',
    edge: opts.edge ?? '#84633e',
    vertical: Boolean(opts.vertical),
  });
}

function mergeLocalGeos(parts) {
  if (!parts.length) return new THREE.BufferGeometry();
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingSphere();
  return merged;
}

/* ==================== 1. 土院青石板铺装 ==================== */

/**
 * 街坊土院不再是大土光板：铺错缝青石板 + 苔缝。
 * 只铺在土院内部（离院边 0.8m）且让开木栈板（离所有路线木板区 routeSdf > -0.05），
 * 石板顶仅高出 BASE 约 2.4cm，纯视觉贴地、不需要碰撞也不改地形。
 */
export function buildCourtyardStones({ pads = [], plazas = [], routes = {}, edgeOver, yAt, base, seed = 1, exclude = null }) {
  const list = [];
  const rnd = mulberry32(seed);
  const routeList = Object.values(routes || {});
  const palette = ['#4d5051', '#555857', '#494d50', '#5c5d58', '#4a4f52', '#62615a'];
  const step = 1.08;

  for (const pad of pads) {
    if (pad.skipPaving) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    if (pad.poly) {
      for (const [px, pz] of pad.poly) {
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minZ = Math.min(minZ, pz); maxZ = Math.max(maxZ, pz);
      }
    } else if (pad.x != null) {
      minX = pad.x - pad.rx; maxX = pad.x + pad.rx;
      minZ = pad.z - pad.rz; maxZ = pad.z + pad.rz;
    } else continue;

    for (let z = Math.floor(minZ / step) * step; z <= maxZ; z += step) {
      const rowOff = (Math.round(z / step) % 2) * (step * 0.5);
      for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) {
        const jx = x + rowOff + (rnd() - 0.5) * 0.04;
        const jz = z + (rnd() - 0.5) * 0.04;
        if (shapeSdf(pad, jx, jz) > -0.85) continue;
        if (edgeOver(jx, jz) > -0.35) continue;
        // 让开所有木栈道板（routeSdf < 0 是路面内，留 0.1m 边）
        let onDeck = false;
        for (const r of routeList) {
          if (routeSdf(r, jx, jz) < 0.08) { onDeck = true; break; }
        }
        if (onDeck) continue;
        if (exclude && exclude(jx, jz)) continue;
        const w = step - 0.07 - rnd() * 0.04;
        const d = step - 0.075 - rnd() * 0.04;
        const c = palette[Math.floor(rnd() * palette.length)];
        const y0 = Math.abs(yAt(jx, jz) - base) < 0.05 ? base : yAt(jx, jz);
        boxPart(list, w, 0.04, d, c, jx, y0 + 0.004, jz, [0, (rnd() - 0.5) * 0.04, 0]);
        if (rnd() > 0.91) {
          boxPart(list, w * 0.28, 0.012, d * 0.22, '#344735', jx + w * 0.28, y0 + 0.03, jz - d * 0.25);
        }
      }
    }
  }
  void plazas;
  return mergeParts(list);
}

/* ==================== 2. 摊位高挑布幌子 ==================== */

/**
 * 布幌子：挂在摊位后架外侧的挑杆（杆底与挑杆在摊位 OBB footprint 内，不占地面、无需新碰撞）。
 * 每根幌子给正、反两块文字面片（TextAtlasBatch FrontSide），两面读字都不镜像。
 */
export function buildStallBanners(items, base) {
  const list = [];
  const signs = [];
  for (const it of items) {
    const origin = { x: it.x, y: it.y ?? base, z: it.z };
    const yaw = it.yaw || 0;
    const sc = it.scale ?? 1;
    const cloth = it.cloth || '#6e2f26';
    // 立杆在摊位后架后侧（lz = -0.88，避开后架 -0.83 且收在摊位 hd = 1.0 内）
    pCyl(list, origin, yaw, sc, 0.95, 1.85, -0.88, 0.032, 0.038, 3.7, 6, '#4b3524');
    pBox(list, origin, yaw, sc, 0.95, 3.62, -0.5, 0.055, 0.05, 0.86, '#3b291c');
    // 斜撑
    pBox(list, origin, yaw, sc, 0.95, 3.4, -0.72, 0.035, 0.4, 0.035, '#5a3f2b', -0.62, 0, 0);
    // 竖幅布身（三段微折，底边离地约 1.75m 高悬不占视线下方）
    const clothH = it.h ?? 1.45;
    const clothY = 3.56 - clothH / 2;
    const c = localXZ(origin.x, origin.z, yaw, 0.95 * sc, (-0.12) * sc);
    pBox(list, origin, yaw, sc, 0.95, clothY, -0.12, 0.64, clothH, 0.018, cloth, 0, 0, 0.02);
    pBox(list, origin, yaw, sc, 0.95, clothY - clothH / 2 + 0.04, -0.115, 0.66, 0.05, 0.024, '#cbb282');
    // 正面与背面文字
    const txt = it.text || '岁';
    const wp1 = localXZ(origin.x, origin.z, yaw, 0.95 * sc, (-0.106) * sc);
    const wp2 = localXZ(origin.x, origin.z, yaw, 0.95 * sc, (-0.134) * sc);
    void c;
    signs.push({
      text: txt, x: wp1.x, y: origin.y + clothY * sc, z: wp1.z, yaw,
      w: 0.52 * sc, h: (clothH - 0.16) * sc, vertical: txt.length > 1,
      bg: cloth, fg: '#f3e3bc', edge: '#cbb282',
    });
    signs.push({
      text: txt, x: wp2.x, y: origin.y + clothY * sc, z: wp2.z, yaw: yaw + Math.PI,
      w: 0.52 * sc, h: (clothH - 0.16) * sc, vertical: txt.length > 1,
      bg: cloth, fg: '#f3e3bc', edge: '#cbb282',
    });
  }
  return { geometry: mergeParts(list), signs };
}

/* ==================== 3. 岁街：岁牌、岁光与半边影 ==================== */

export const SUI_WORDS = ['三岁', '七岁', '半年', '一月', '一刻'];

/**
 * 大纲第 6 节：摊上一个个小木牌写「三岁 / 七岁 / 半年 / 一月 / 一刻」，
 * 有的木牌后面挂着人的影子，有的只有一小团微弱光点。
 */
export function buildSuiDressing(stallPlaces, base, seed = 1) {
  const list = [];
  const glowCore = [];
  const signs = [];
  const glowPoints = [];
  const veils = [];
  const rnd = mulberry32(seed);

  stallPlaces.forEach((s, si) => {
    const origin = { x: s.x, y: s.y ?? base, z: s.z };
    const yaw = s.yaw || 0;
    const sc = s.scale ?? 1;

    // 柜台前排列 5 块小木牌（牌身深木，底部斜撑）
    for (let i = 0; i < 5; i++) {
      const lx = -1.06 + i * 0.52 + (rnd() - 0.5) * 0.04;
      const h = 0.3 + (i % 3) * 0.03;
      const lz = 0.74 + (i % 2) * 0.04;
      const lean = (i - 2) * 0.018;
      const dark = i % 2 === 0 ? '#4c3320' : '#5d4029';
      pBox(list, origin, yaw, sc, lx, COUNTER_TOP + h / 2, lz, 0.25, h, 0.026, dark, -0.05, 0, lean);
      pBox(list, origin, yaw, sc, lx, COUNTER_TOP + 0.012, lz - 0.03, 0.27, 0.024, 0.12, '#3b2819');
      frontSign(signs, origin, yaw, sc, lx + 0.002, COUNTER_TOP + h / 2, lz + 0.017, 0.2, h - 0.06, SUI_WORDS[i], {
        vertical: true,
        bg: dark,
        fg: '#ecd7aa',
        edge: '#7f5e3c',
      });
      // 背面小木牌也给牌底托边
      pBox(list, origin, yaw, sc, lx, COUNTER_TOP + h - 0.012, lz + 0.013, 0.25, 0.02, 0.01, '#7a5a38');
    }

    // 摊后横杆上挂 2 块大些的木牌（「七岁」「三月」）与岁月微光
    pBox(list, origin, yaw, sc, -0.45, 2.02, -0.58, 0.34, 0.42, 0.03, '#4a311f', 0.03, 0, 0.04);
    frontSign(signs, origin, yaw, sc, -0.45, 2.02, -0.56, 0.27, 0.34, '七岁', { vertical: true, bg: '#4a311f', fg: '#f0dcae' });
    pBox(list, origin, yaw, sc, 0.42, 1.98, -0.58, 0.34, 0.4, 0.03, '#4f3522', -0.02, 0, -0.03);
    frontSign(signs, origin, yaw, sc, 0.42, 1.98, -0.56, 0.27, 0.32, '一月', { vertical: true, bg: '#4f3522', fg: '#e8d4a6' });

    // 摊后挂的微弱岁光点（2–3 粒，淡暖金不刺眼）
    for (let k = 0; k < 3; k++) {
      const lx = -0.95 + k * 0.85 + (rnd() - 0.5) * 0.2;
      const ly = 1.58 + (k % 2) * 0.2;
      const wp = localXZ(origin.x, origin.z, yaw, lx * sc, -0.46 * sc);
      glowPoints.push({
        x: wp.x, y: origin.y + ly * sc, z: wp.z,
        r: 0.075 + rnd() * 0.03, color: '#ffd184', phase: si * 1.7 + k * 2.1, amp: 0.05,
      });
    }

    // 每三张岁摊有一张挂着「没散干净的半边人影」薄纱
    if (si % 3 === 1) {
      const vx = 0.42;
      const vz = -0.42;
      // 半边身体（一肩一臂一头，轮廓故意不完整）
      const body = new THREE.BoxGeometry(0.24, 0.62, 0.012);
      body.applyMatrix4(localMatrix(origin, yaw, sc, vx - 0.05, 1.35, vz, 0, 0, 0.06));
      veils.push(coloredGeo(body, '#222933'));
      const shoulder = new THREE.BoxGeometry(0.34, 0.14, 0.014);
      shoulder.applyMatrix4(localMatrix(origin, yaw, sc, vx - 0.02, 1.63, vz, 0, 0, 0.08));
      veils.push(coloredGeo(shoulder, '#262e39'));
      const head = new THREE.SphereGeometry(0.11, 8, 6);
      head.scale(0.86, 1.12, 0.5);
      head.applyMatrix4(localMatrix(origin, yaw, sc, vx - 0.07, 1.83, vz));
      veils.push(coloredGeo(head, '#262e39'));
      // 悬挂细线
      const cord = new THREE.BoxGeometry(0.008, 0.24, 0.008);
      cord.applyMatrix4(localMatrix(origin, yaw, sc, vx - 0.06, 2.0, vz));
      veils.push(coloredGeo(cord, '#4b4033'));
      void glowCore;
    }
  });

  return {
    geometry: mergeParts(list),
    signs,
    glowPoints,
    veilGeometry: veils.length ? mergeGeometries(veils, false) : null,
  };
}

/** 柜面上给「晚……」那块木牌摊单独加的一块雾半遮小木牌（放在 paper 摊柜台上，不占地面）。 */
export function buildWanTagDetail(stallPlace, base) {
  const list = [];
  const signs = [];
  const origin = { x: stallPlace.x, y: base, z: stallPlace.z };
  const yaw = stallPlace.yaw || 0;
  const sc = stallPlace.scale ?? 1;
  const lx0 = 0.42; // 避开左侧原生纸堆（lx<=0.05）与右侧陶罐（lx=0.92）的空档

  // 一块特别的旧木牌「晚……」（立在柜台中右干净位，孩子伸手按住的位置）
  pBox(list, origin, yaw, sc, lx0, COUNTER_TOP + 0.19, 0.64, 0.38, 0.36, 0.032, '#5b3f27', -0.08, 0.05, 0.02);
  pBox(list, origin, yaw, sc, lx0, COUNTER_TOP + 0.015, 0.62, 0.42, 0.03, 0.14, '#3c291a');
  frontSign(signs, origin, yaw, sc, lx0, COUNTER_TOP + 0.19, 0.662, 0.32, 0.28, '晚…', {
    bg: '#5b3f27', fg: '#f2dfb4', edge: '#9a7750',
  });
  // 木牌边一根红绳头、两枚旧铜钱（放在牌右 0.72/0.78 处）
  pBox(list, origin, yaw, sc, 0.72, COUNTER_TOP + 0.01, 0.72, 0.16, 0.012, 0.014, '#8c2c24', 0, 0.4, 0);
  for (const [cx, cz] of [[0.71, 0.58], [0.79, 0.64]]) {
    const wp = localXZ(origin.x, origin.z, yaw, cx * sc, cz * sc);
    cylPart(list, 0.04, 0.04, 0.012, 10, '#9a7a40', wp.x, origin.y + 0.012 + COUNTER_TOP * sc, wp.z);
  }
  // 半遮薄雾片（单独走 veil 半透明材质）
  const veilGeo = new THREE.PlaneGeometry(0.48, 0.4);
  veilGeo.applyMatrix4(localMatrix(origin, yaw, sc, lx0 + 0.1, COUNTER_TOP + 0.23, 0.71, -0.1, 0.2, -0.18));
  const veil = coloredGeo(veilGeo, '#cfd8de');
  return { geometry: mergeParts(list), signs, veilGeometry: veil };
}

/* ==================== 4. 无名巷：木牌堆、罐盖、等字牌与铜钱、散岁 ==================== */

/** 断掉的红绳：一条折线弯弯曲曲躺在地上 + 毛糙散开的绳头。 */
function addRedString(list, x, y, z, yaw, scale = 1) {
  const ptsLocal = [
    [-0.34, 0], [-0.2, 0.06], [-0.06, -0.03], [0.08, 0.05], [0.22, 0.0], [0.34, 0.04],
  ];
  const wpts = ptsLocal.map(([lx, lz]) => {
    const p = localXZ(x, z, yaw, lx * scale, lz * scale);
    return [p.x, y + 0.012, p.z];
  });
  for (let i = 0; i < wpts.length - 1; i++) {
    beamBetween(list, wpts[i], wpts[i + 1], 0.016 * scale, 0.014 * scale, i % 2 ? '#962822' : '#87211c');
  }
  // 断口散开的细绳头
  for (const dir of [-0.06, 0.02, 0.07]) {
    const a = wpts[wpts.length - 1];
    const b = localXZ(a[0], a[2], yaw, dir * scale, 0.09 * scale);
    beamBetween(list, a, [b.x, y + 0.01, b.z], 0.006 * scale, 0.006 * scale, '#a8382c');
  }
}

/** 旧铜钱：扁圆铜片 + 中间深色小方孔贴片（俯视就像方孔钱）。 */
function addCoin(list, x, y, z, yaw = 0, scale = 1) {
  cylPart(list, 0.046 * scale, 0.046 * scale, 0.012 * scale, 10, '#9e7d42', x, y + 0.006 * scale, z);
  boxPart(list, 0.022 * scale, 0.004 * scale, 0.022 * scale, '#2b2117', x, y + 0.013 * scale, z, [0, yaw, 0]);
}

export function buildNamelessDressing({ base, tagPiles = [], jarLid, emptyStall, scatterPoints = [], route }) {
  const list = [];
  const signs = [];
  const glowPoints = [];
  const rnd = mulberry32(77);

  // 木牌堆（写了一半没人再写的木牌，堆在巷内小院）
  tagPiles.forEach((tp, pi) => {
    const origin = { x: tp.x, y: base, z: tp.z };
    const yaw = tp.yaw || 0;
    // 两块垫底木托
    pBox(list, origin, yaw, 1, 0, 0.06, 0, 1.5, 0.12, 0.16, '#4b3523');
    pBox(list, origin, yaw, 1, 0, 0.06, 0.42, 1.5, 0.12, 0.16, '#4b3523');
    // 错落斜靠的木牌（平叠 + 斜立两排）
    for (let i = 0; i < 16; i++) {
      const lx = (rnd() - 0.5) * 0.95;
      const lz = (rnd() - 0.5) * 0.7 + 0.15;
      const layer = Math.floor(i / 6);
      const col = ['#5d432c', '#6c4e35', '#513a27', '#75563a'][i % 4];
      pBox(list, origin, yaw, 1, lx, 0.16 + layer * 0.055, lz, 0.24 + rnd() * 0.06, 0.04, 0.56 + rnd() * 0.16, col, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.1);
    }
    for (let i = 0; i < 7; i++) {
      const lx = -0.55 + i * 0.18;
      pBox(list, origin, yaw, 1, lx, 0.44 + (i % 2) * 0.04, -0.26, 0.18, 0.72 + (i % 3) * 0.08, 0.03, i % 2 ? '#5c412b' : '#684b32', -0.38 - (i % 3) * 0.05, (rnd() - 0.5) * 0.2, (i - 3) * 0.04);
      // 牌面刻痕（一道横线或半字刻痕）
      pBox(list, origin, yaw, 1, lx, 0.54, -0.245, 0.11, 0.014, 0.012, '#221913');
      if (i % 3 === 0) pBox(list, origin, yaw, 1, lx, 0.6, -0.23, 0.012, 0.12, 0.012, '#221913');
    }
    // 最上面一张写着残字的木牌
    pBox(list, origin, yaw, 1, 0.12, 0.58, 0.18, 0.32, 0.36, 0.028, '#4c3422', -0.45, 0, 0.1);
    const fp = localXZ(origin.x, origin.z, yaw, 0.12, 0.2);
    signs.push({
      text: pi === 0 ? '无名' : '等…', x: fp.x, y: origin.y + 0.58, z: fp.z, yaw, rx: -0.45,
      w: 0.26, h: 0.28, bg: '#4c3422', fg: '#e8d4ab',
    });
    // 牌堆旁一点微弱散岁
    for (let k = 0; k < 3; k++) {
      const wp = localXZ(origin.x, origin.z, yaw, (rnd() - 0.5) * 1.6, 0.7 + rnd() * 0.6);
      glowPoints.push({ x: wp.x, y: base + 0.18 + rnd() * 0.2, z: wp.z, r: 0.06, color: '#f7c779', phase: k * 2 + pi, amp: 0.04 });
    }
  });

  // 线索 C：巷口砖缝里的陶罐盖（盖内侧歪歪扭扭小人 + 「七」）与碎岁签
  if (jarLid) {
    const jx = jarLid.x, jz = jarLid.z;
    const jy = yAtOr(base, jarLid.y);
    const jYaw = jarLid.yaw ?? 0.5;
    // 斜靠半砖的圆罐盖（外圈陶边 + 内面）
    cylPart(list, 0.165, 0.175, 0.04, 14, '#6d4a35', jx, jy + 0.04, jz, [0.22, jYaw, 0.08]);
    cylPart(list, 0.135, 0.135, 0.012, 14, '#b79672', jx - 0.004, jy + 0.066, jz - 0.004, [0.22, jYaw, 0.08]);
    // 歪扭小人（头 + 躯干 + 手脚细黑条，用短方条拼，带一点点斜度）
    const figC = localXZ(jx, jz, jYaw, -0.042, -0.01);
    const top = jy + 0.076;
    boxPart(list, 0.032, 0.006, 0.032, '#2c231c', figC.x, top, figC.z - 0.028, [0.22, jYaw + 0.1, 0]);
    boxPart(list, 0.01, 0.006, 0.048, '#2c231c', figC.x, top, figC.z + 0.01, [0.22, jYaw + 0.15, 0]);
    boxPart(list, 0.046, 0.006, 0.008, '#2c231c', figC.x, top, figC.z - 0.002, [0.22, jYaw + 0.2, 0]);
    boxPart(list, 0.008, 0.006, 0.034, '#2c231c', figC.x - 0.012, top, figC.z + 0.042, [0.22, jYaw + 0.5, 0]);
    boxPart(list, 0.008, 0.006, 0.034, '#2c231c', figC.x + 0.014, top, figC.z + 0.044, [0.22, jYaw - 0.3, 0]);
    // 旁边写「七」的小木签（平放地上紧贴罐盖）
    const sx = jx + Math.cos(jYaw) * 0.2, sz = jz - Math.sin(jYaw) * 0.2;
    pBox(list, { x: sx, y: jy, z: sz }, jYaw, 1, 0, 0.008, 0, 0.12, 0.014, 0.24, '#d6c39c', 0, 0, 0);
    signs.push({
      text: '七', x: sx, y: jy + 0.017, z: sz, yaw: jYaw, rx: -Math.PI / 2,
      w: 0.1, h: 0.2, bg: '#d6c39c', fg: '#2a211a', edge: '#b39d74',
    });
    // 散落碎岁签纸 + 其中一片写着「我还想再看她一眼」
    const paperTexts = [
      { lx: -0.35, lz: 0.28, text: '我还想\n再看她一眼', w: 0.46, h: 0.34 },
      { lx: 0.42, lz: -0.3, text: '…一眼', w: 0.22, h: 0.18 },
      { lx: 0.1, lz: 0.48, text: '七', w: 0.14, h: 0.2 },
    ];
    paperTexts.forEach((p, i) => {
      const wp = localXZ(jx, jz, jYaw, p.lx, p.lz);
      const ry = jYaw + (i - 1) * 0.4;
      boxPart(list, p.w + 0.01, 0.008, p.h + 0.01, i === 0 ? '#e2d5b6' : '#cfc09d', wp.x, jy + 0.008, wp.z, [0, ry, 0]);
      signs.push({
        text: p.text, x: wp.x, y: jy + 0.014, z: wp.z, yaw: ry, rx: -Math.PI / 2,
        w: p.w - 0.03, h: p.h - 0.03, bg: i === 0 ? '#e2d5b6' : '#cfc09d', fg: '#3b3028', edge: i === 0 ? '#d4c6a6' : '#b9a984',
      });
    });
    // 四片小碎纸边
    for (let i = 0; i < 6; i++) {
      const wp = localXZ(jx, jz, jYaw, (rnd() - 0.5) * 1.1, (rnd() - 0.5) * 1.0);
      boxPart(list, 0.11, 0.006, 0.07, i % 2 ? '#d8cba9' : '#c7b792', wp.x, jy + 0.006, wp.z, [0, rnd() * 3, 0]);
    }
  }

  // 空摊「等」字牌与没人要的旧铜钱（4.4 节原文）
  if (emptyStall) {
    const origin = { x: emptyStall.x, y: base, z: emptyStall.z };
    const yaw = emptyStall.yaw || 0;
    pBox(list, origin, yaw, 1, -0.35, COUNTER_TOP + 0.21, 0.64, 0.36, 0.4, 0.032, '#533924', -0.06, 0.08, 0);
    pBox(list, origin, yaw, 1, -0.35, COUNTER_TOP + 0.014, 0.62, 0.4, 0.028, 0.12, '#3a2819');
    frontSign(signs, origin, yaw, 1, -0.35, COUNTER_TOP + 0.21, 0.66, 0.29, 0.33, '等', {
      bg: '#533924', fg: '#efe0bc', edge: '#8c6a44',
    });
    for (const [lx, lz] of [[0.08, 0.62], [0.2, 0.71], [0.3, 0.6], [0.16, 0.52]]) {
      const wp = localXZ(origin.x, origin.z, yaw, lx, lz);
      addCoin(list, wp.x, origin.y + COUNTER_TOP, wp.z, lx * 4, 1);
    }
    // 摊后也掉两枚在地上
    const f1 = localXZ(origin.x, origin.z, yaw, -0.6, 1.22);
    const f2 = localXZ(origin.x, origin.z, yaw, -0.45, 1.32);
    addCoin(list, f1.x, base + 0.002, f1.z, 0.5, 1);
    addCoin(list, f2.x, base + 0.002, f2.z, 1.2, 1);
  }

  // 无名巷地面缝里散落的岁光点（第 9 节：像谁家没扫干净的萤火）
  for (let i = 0; i < scatterPoints.length; i++) {
    const p = scatterPoints[i];
    glowPoints.push({
      x: p.x, y: (p.y ?? base) + (p.lift ?? 0.14), z: p.z,
      r: p.r ?? 0.055, color: '#f4c87a', phase: i * 1.37, amp: 0.035,
    });
  }

  return { geometry: mergeParts(list), signs, glowPoints };
}

function yAtOr(a, b) {
  return b != null ? b : a;
}

/* ==================== 5. 灯街掌灯婆婆旧梦灯摊 ==================== */

/**
 * 旧梦灯：六角/圆筒纸灯罩，点亮版进 lit（自发光米黄纸色），空纸壳版进 solid（暗灰黄）。
 * 底座、顶盖、挂线、流苏全在 solid。
 */
function addDreamLantern(solid, lit, origin, yaw, sc, lx, ly, lz, radius, height, isLit, withFlowers = false, seed = 1) {
  const shadeColor = isLit ? (seed % 2 ? '#f7d699' : '#f2c98a') : '#847b6a';
  const ribColor = isLit ? '#6e4b2c' : '#463c30';
  // 灯身六棱纸罩
  pCyl(isLit ? lit : solid, origin, yaw, sc, lx, ly, lz, radius * 0.92, radius, height, 6, shadeColor);
  // 上下木盖圈
  pCyl(solid, origin, yaw, sc, lx, ly + height / 2 + 0.018, lz, radius * 0.96, radius * 1.02, 0.036, 6, '#3b2718');
  pCyl(solid, origin, yaw, sc, lx, ly - height / 2 - 0.015, lz, radius * 1.02, radius * 0.96, 0.03, 6, '#3b2718');
  // 六根骨架棱条（罩外细棱，空纸壳也有纸骨感）
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    const px = lx + Math.cos(a) * radius * 0.97;
    const pz = lz + Math.sin(a) * radius * 0.97;
    pBox(solid, origin, yaw, sc, px, ly, pz, 0.012, height, 0.012, ribColor, 0, -a + Math.PI / 2, 0);
  }
  // 红流苏
  pCyl(solid, origin, yaw, sc, lx, ly - height / 2 - 0.1, lz, 0.012, 0.028, 0.13, 5, '#8e2b22');
  // 褪色纸花（小旧梦灯灯罩上贴几片褪色纸花：大纲 1.1 细节）
  if (withFlowers) {
    const petals = [[0, 0.04, 0], [-0.07, -0.02, 1], [0.06, -0.03, 2]];
    for (const [px, py] of petals) {
      for (let t = 0; t < 5; t++) {
        const ang = (t / 5) * Math.PI * 2;
        pBox(solid, origin, yaw, sc, lx + px + Math.cos(ang) * 0.022, ly + py + Math.sin(ang) * 0.022, lz + radius * 0.96, 0.022, 0.014, 0.006, t % 2 ? '#c58d80' : '#b87468', 0, 0, ang);
      }
      pBox(solid, origin, yaw, sc, lx + px, ly + py, lz + radius * 0.98, 0.016, 0.016, 0.008, '#d8b36a');
    }
  }
}

export function buildDreamLampDressing(stallPlace, base) {
  const solid = [];
  const lit = [];
  const signs = [];
  const glowPoints = [];
  const ox = stallPlace.x, oz = stallPlace.z, yaw = stallPlace.yaw || 0;
  const origin = { x: ox, y: base, z: oz };
  const sc = stallPlace.scale ?? 1;

  // 摊后双层灯架（放在摊位后架位置 lz = -0.62，收在摊位 OBB 内）
  for (const lx of [-1.32, 1.32]) {
    pBox(solid, origin, yaw, sc, lx, 1.5, -0.7, 0.08, 3.0, 0.08, '#4b3422');
  }
  for (const yy of [1.65, 2.38, 2.95]) {
    pBox(solid, origin, yaw, sc, 0, yy, -0.7, 2.76, 0.06, 0.07, '#5a3f29');
  }
  // 灯架顶横梁下吊一块「旧梦灯」老木招牌
  for (const lx of [-0.32, 0.32]) {
    pCyl(solid, origin, yaw, sc, lx, 2.9, -0.66, 0.004, 0.004, 0.14, 4, '#3b2c20');
  }
  pBox(solid, origin, yaw, sc, 0, 2.68, -0.66, 1.06, 0.34, 0.032, '#3f2b1c');
  frontSign(signs, origin, yaw, sc, 0, 2.68, -0.64, 0.96, 0.27, '旧梦灯', {
    bg: '#3f2b1c', fg: '#f3dcaa', edge: '#947045',
  });
  // 第一层（2.38m 横梁下挂 5 盏，4 亮 1 壳）
  for (let i = 0; i < 5; i++) {
    const lx = -1.05 + i * 0.52;
    const h = 0.28 + (i % 2) * 0.05;
    const ly = 2.36 - 0.12 - h / 2;
    pCyl(solid, origin, yaw, sc, lx, ly + h / 2 + 0.06, -0.7, 0.005, 0.005, 0.14, 4, '#3b2c20');
    addDreamLantern(solid, lit, origin, yaw, sc, lx, ly, -0.7, 0.135, h, i !== 2, false, i);
    if (i !== 2) {
      const wp = localXZ(ox, oz, yaw, lx * sc, -0.66 * sc);
      glowPoints.push({ x: wp.x, y: origin.y + (ly) * sc, z: wp.z, r: 0.06, color: '#ffe0a0', phase: i * 1.4, amp: 0.01, haloOnly: true });
    }
  }
  // 第二层（1.65m 矮架摆 7 盏小梦灯，有的亮有的空纸壳）
  for (let i = 0; i < 7; i++) {
    const lx = -1.12 + i * 0.37;
    const isLit = i % 3 !== 1;
    addDreamLantern(solid, lit, origin, yaw, sc, lx, 1.68 + 0.12, -0.66, 0.085, 0.2, isLit, false, i + 3);
  }

  // 柜台正中央婆婆手边那盏最小的旧梦灯（贴褪色纸花、豆大暖光）
  addDreamLantern(solid, lit, origin, yaw, sc, -0.12, COUNTER_TOP + 0.14, 0.66, 0.115, 0.24, true, true, 1);
  // 柜台边小算盘（婆婆算账用的，ch7Geometry 原构件）
  const abPos = localXZ(ox, oz, yaw, 0.55 * sc, 0.62 * sc);
  buildAbacusLedger(solid, { x: abPos.x, y: base + COUNTER_TOP * sc, z: abPos.z, yaw });

  // 摊位两侧高脚大灯杆（也在摊位 footprint 内）
  for (const lx of [-1.58, 1.58]) {
    pCyl(solid, origin, yaw, sc, lx, 1.75, 0.62, 0.045, 0.055, 3.5, 6, '#3b281b');
    pBox(solid, origin, yaw, sc, lx, 3.46, 0.74, 0.05, 0.05, 0.32, '#3b281b');
    addDreamLantern(solid, lit, origin, yaw, sc, lx, 3.02, 0.85, 0.2, 0.42, true, false, 2);
    const wp = localXZ(ox, oz, yaw, lx * sc, 0.85 * sc);
    glowPoints.push({ x: wp.x, y: origin.y + 3.02 * sc, z: wp.z, r: 0.14, color: '#ffd591', phase: lx, amp: 0.02, haloOnly: true });
  }

  // 脚边小陶罐（一只罐口空着系断绳，另一只半满；在摊位前侧 footprint 内）
  const jarSpecs = [[-1.22, 0.82, 0.22, false], [-0.92, 0.95, 0.19, true]];
  for (const [lx, lz, r, openEmpty] of jarSpecs) {
    pCyl(solid, origin, yaw, sc, lx, 0.2, lz, r * 0.92, r * 0.72, 0.36, 10, '#654936');
    pCyl(solid, origin, yaw, sc, lx, 0.41, lz, r * 0.62, r * 0.88, 0.08, 10, '#5b4030');
    // 罐口（空罐用深色内口，满罐封布）
    pCyl(solid, origin, yaw, sc, lx, 0.455, lz, r * 0.56, r * 0.56, 0.012, 10, openEmpty ? '#221913' : '#9b8060');
    if (openEmpty) {
      const wp = localXZ(ox, oz, yaw, lx * sc, lz * sc);
      addRedString(solid, wp.x + 0.08, origin.y + 0.36 * sc, wp.z + 0.12, yaw + 1.2, 0.6);
    }
  }

  // 线索 A：摊前地面被扯断的旧红绳（靠近玩家站位，灯光下清晰可见）
  const rsPos = localXZ(ox, oz, yaw, 0.15 * sc, 2.15 * sc);
  const rsWorld = { x: rsPos.x, z: rsPos.z };
  addRedString(solid, rsWorld.x, base + 0.01, rsWorld.z, yaw + 0.55, 1.35);
  // 红绳旁多掉一截绒线头
  pBox(solid, { x: rsWorld.x + 0.35, y: base, z: rsWorld.z + 0.18 }, yaw, 1, 0, 0.012, 0, 0.16, 0.012, 0.014, '#a33228', 0, 0.7, 0);

  return { solid: mergeParts(solid), lit: mergeParts(lit), signs, glowPoints, redStringWorld: rsWorld };
}

/* ==================== 6. 食街（摊面碗筷蒸笼 + 贪寿客独桌 + 大汤灶广场） ==================== */

export function buildFoodDressing({ soupStalls = [], greedTables = [], steamCauldrons = [], base }) {
  const solid = [];
  const lit = [];
  const signs = [];
  const steamPoints = [];
  const warmLights = [];

  // 每个热汤摊补细节（避开原生铁锅 lx=-0.55 与原生 4 只汤碗 lx=0.35..1.01，不叠碗不穿模）
  soupStalls.forEach((s) => {
    const origin = { x: s.x, y: s.y ?? base, z: s.z };
    const yaw = s.yaw || 0;
    const sc = s.scale ?? 1;
    // 最左端空档（lx=-1.26）一只盛了热汤和青叶的粗碗
    const wp = localXZ(origin.x, origin.z, yaw, -1.26 * sc, 0.62 * sc);
    buildBowl(solid, wp.x, origin.y + COUNTER_TOP * sc, wp.z, sc, '#c2b59b', '#7e8966');
    pBox(solid, origin, yaw, sc, -1.26, COUNTER_TOP + 0.058, 0.62, 0.04, 0.006, 0.025, '#4f6d3a');
    // 锅边斜靠一把长柄木汤勺（柄从锅沿斜伸向右前）
    pBox(solid, origin, yaw, sc, -0.28, COUNTER_TOP + 0.34, 0.62, 0.03, 0.5, 0.03, '#a88254', 0, 0, -0.85);
    pBall(solid, origin, yaw, sc, -0.47, COUNTER_TOP + 0.27, 0.62, 0.055, '#8f6c43', [1, 0.55, 1]);
    // 筷子筒放在柜面右后角（避开前排碗）
    pCyl(solid, origin, yaw, sc, 1.26, COUNTER_TOP + 0.1, 0.36, 0.05, 0.045, 0.2, 8, '#7c5a39');
    for (let k = 0; k < 4; k++) {
      pBox(solid, origin, yaw, sc, 1.25 + (k % 2) * 0.02, COUNTER_TOP + 0.22, 0.35 + Math.floor(k / 2) * 0.02, 0.009, 0.22, 0.009, '#c7a876', 0.06 * (k - 1), 0, 0.05 * (k - 1));
    }
    // 摊后木架叠竹蒸笼：左架 2 屉、右架 2 屉（后架 y=1.28 顶面 1.31）
    for (const sx of [-0.85, 0.78]) {
      for (let st = 0; st < 2; st++) {
        pCyl(solid, origin, yaw, sc, sx, 1.375 + st * 0.13, -0.62, 0.2, 0.195, 0.12, 12, '#b48d56');
        pCyl(solid, origin, yaw, sc, sx, 1.44 + st * 0.13, -0.62, 0.206, 0.206, 0.016, 12, '#8c683c');
      }
      pCyl(solid, origin, yaw, sc, sx, 1.66, -0.62, 0.11, 0.21, 0.035, 12, '#a8814d');
    }
    // 摊位招牌横梁下加一行小字木牌「热汤」（放在原招牌侧旁不重叠：挂左前柱旁小挂牌）
    pBox(solid, origin, yaw, sc, -1.32, 1.78, 0.92, 0.28, 0.36, 0.024, '#4b301e');
    frontSign(signs, origin, yaw, sc, -1.32, 1.78, 0.936, 0.22, 0.3, '热汤', {
      vertical: true, bg: '#4b301e', fg: '#f0d9a8',
    });
  });

  // 新加 GLB 炭火汤锅的蒸汽与大食街暖光（锅口高度按模型高 1.672*scale 估算）
  for (const pot of steamCauldrons) {
    const topY = base + 1.25 * (pot.scale ?? 0.9);
    steamPoints.push({ x: pot.x, y: topY, z: pot.z, count: 8, rise: 2.4, spread: 0.55, size: 0.24 });
    // 锅底炭火红光（自发光薄盘，不加点光源也看得出炭火）
    cylPart(lit, 0.52 * (pot.scale ?? 0.9), 0.56 * (pot.scale ?? 0.9), 0.03, 12, '#d9682a', pot.x, base + 0.16, pot.z);
  }
  // 食街两组大汤锅各给一盏暖光（走共享 FxLightPool，不占固定光源槽）
  if (steamCauldrons.length) {
    for (const idx of [0, 2]) {
      const p = steamCauldrons[idx];
      if (p) warmLights.push({ x: p.x, y: base + 1.5, z: p.z, color: '#ff9548', intensity: 4.2, distance: 11 });
    }
  }

  // 线索 B：贪寿客的独桌（一碗没喝只冒气的热汤、散落木牌、空凳）
  for (const tb of greedTables) {
    const origin = { x: tb.x, y: base, z: tb.z };
    const yaw = tb.yaw || 0;
    // 方桌（hw 0.56, hd 0.4，收在 extraObbs hw=0.62, hd=0.46 内）
    pBox(solid, origin, yaw, 1, 0, 0.76, 0, 1.12, 0.06, 0.8, '#6a4a2f');
    for (const [lx, lz] of [[-0.5, -0.34], [0.5, -0.34], [-0.5, 0.34], [0.5, 0.34]]) {
      pBox(solid, origin, yaw, 1, lx, 0.37, lz, 0.07, 0.74, 0.07, '#4b3320');
    }
    // 桌上一碗热汤（冒白汽）+ 一双没动过的筷子
    const bowlPos = localXZ(tb.x, tb.z, yaw, -0.2, 0.05);
    buildBowl(solid, bowlPos.x, base + 0.79, bowlPos.z, 1.15, '#c3b59b', '#8c9572');
    pBox(solid, origin, yaw, 1, 0.06, 0.8, 0.1, 0.2, 0.012, 0.012, '#3b2818', 0, 0.3, 0);
    pBox(solid, origin, yaw, 1, 0.06, 0.8, 0.14, 0.2, 0.012, 0.012, '#3b2818', 0, 0.28, 0);
    steamPoints.push({ x: bowlPos.x, y: base + 0.88, z: bowlPos.z, count: 4, rise: 0.9, spread: 0.16, size: 0.1 });
    // 桌上散落三四块木牌
    for (let k = 0; k < 4; k++) {
      pBox(solid, origin, yaw, 1, 0.26 + (k % 2) * 0.1, 0.8 + k * 0.015, -0.16 + k * 0.08, 0.18, 0.02, 0.32, k % 2 ? '#5b3f28' : '#6e4d32', 0, (k - 1.5) * 0.25, 0);
    }
    // 旁边两条矮凳（一条坐人一条空着）+ 桌边一个矮蒲团
    pBox(solid, origin, yaw, 1, 0, 0.24, -0.72, 0.9, 0.06, 0.3, '#5d402a');
    for (const sx of [-0.36, 0.36]) pBox(solid, origin, yaw, 1, sx, 0.11, -0.72, 0.06, 0.22, 0.26, '#472f1e');
    pCyl(solid, origin, yaw, 1, 0.82, 0.05, 0.2, 0.22, 0.24, 0.1, 10, '#8f7a54');
  }

  return {
    solid: mergeParts(solid), lit: mergeParts(lit), signs, steamPoints, warmLights,
  };
}

/* ==================== 7. 纸街：卷轴柜台件与旧画摊「未画完的画」 ==================== */

export function buildPaperDressing(paperStalls = [], paintingStall = null, base) {
  const solid = [];
  const signs = [];
  const scrollItems = [];

  for (const s of paperStalls) {
    const origin = { x: s.x, y: s.y ?? base, z: s.z };
    const yaw = s.yaw || 0;
    const sc = s.scale ?? 1;
    // 柜面上散落/平放 4 个纸卷 GLB（放柜面 y = base + COUNTER_TOP，不占地面）
    for (let k = 0; k < 4; k++) {
      const lx = -0.85 + k * 0.52;
      const lz = 0.56 + (k % 2) * 0.16;
      const wp = localXZ(origin.x, origin.z, yaw, lx * sc, lz * sc);
      scrollItems.push({
        id: 'paperScroll',
        x: wp.x,
        y: origin.y + COUNTER_TOP * sc,
        z: wp.z,
        yaw: yaw + 0.4 + k * 0.7,
        scale: 0.52,
        tint: '#e8d9b8',
      });
    }
    // 成捆未寄信札（棉纸色方捆 + 麻绳十字捆扎 + 封口红点）
    for (let b = 0; b < 2; b++) {
      const lx = 0.32 + b * 0.28;
      pBox(solid, origin, yaw, sc, lx, COUNTER_TOP + 0.07, 0.42, 0.32, 0.14, 0.24, '#d8caa6');
      pBox(solid, origin, yaw, sc, lx, COUNTER_TOP + 0.075, 0.42, 0.334, 0.015, 0.02, '#6b5135');
      pBox(solid, origin, yaw, sc, lx, COUNTER_TOP + 0.075, 0.42, 0.02, 0.015, 0.254, '#6b5135');
      pBall(solid, origin, yaw, sc, lx + 0.06, COUNTER_TOP + 0.148, 0.44, 0.022, '#a53026', [1, 0.4, 1]);
    }
    // 摊后架子上立一摞信封（红封泥点）
    for (let e = 0; e < 5; e++) {
      const lx = -0.7 + e * 0.34;
      pBox(solid, origin, yaw, sc, lx, 1.53, -0.62, 0.24, 0.34, 0.016, '#e3d6b6', -0.08, 0, 0);
      pBall(solid, origin, yaw, sc, lx, 1.56, -0.6, 0.025, '#9e3026', [1, 1, 0.4]);
    }
  }

  // 纸街旧画摊：3 幅展开的立轴画卷挂在摊位侧前木架上（架脚在摊位 OBB 内）
  const paintingQuads = [];
  if (paintingStall) {
    const origin = { x: paintingStall.x, y: paintingStall.y ?? base, z: paintingStall.z };
    const yaw = paintingStall.yaw || 0;
    const sc = paintingStall.scale ?? 1;
    // 画架横杆（立在摊位右侧 lz = -0.1 到 0.4，位于摊位 hw=1.6 内）
    pBox(solid, origin, yaw, sc, 1.36, 1.25, 0.12, 0.06, 2.5, 0.06, '#4b3321');
    pBox(solid, origin, yaw, sc, 0.98, 1.25, -0.45, 0.06, 2.5, 0.06, '#4b3321');
    pBox(solid, origin, yaw, sc, 1.18, 2.42, -0.16, 0.06, 0.06, 0.82, '#4b3321', 0, 0.55, 0);

    // 3 幅立轴挂在摊位前梁下（顶边 1.94m 低于棚前梁 2.07m，底边约 1.2m 在柜台上方展示）
    for (let i = 0; i < 3; i++) {
      const lx = -0.85 + i * 0.85;
      const w = 0.52, h = 0.72;
      const cy = 1.58;
      const lz = 1.0;
      // 挂绳连到棚前梁（顶绳从 1.95 连到 2.07）
      pCyl(solid, origin, yaw, sc, lx, 2.01, lz, 0.004, 0.004, 0.14, 4, '#5d4a33');
      // 天杆、地轴木轴头
      pCyl(solid, origin, yaw, sc, lx, cy + h / 2 + 0.015, lz, 0.014, 0.014, w + 0.1, 6, '#3e2a1a', 0, 0, Math.PI / 2);
      pCyl(solid, origin, yaw, sc, lx, cy - h / 2 - 0.018, lz, 0.02, 0.02, w + 0.12, 6, '#3e2a1a', 0, 0, Math.PI / 2);
      // 绫边衬纸
      pBox(solid, origin, yaw, sc, lx, cy, lz - 0.006, w + 0.06, h + 0.05, 0.01, '#b7a682');
      const wp = localXZ(origin.x, origin.z, yaw, lx * sc, (lz + 0.003) * sc);
      paintingQuads.push({
        x: wp.x, y: origin.y + cy * sc, z: wp.z, yaw, w: w * sc, h: h * sc, variant: i,
      });
    }
    // 「未画完」小木牌
    pBox(solid, origin, yaw, sc, 1.08, 2.1, 0.96, 0.28, 0.34, 0.025, '#4d3421');
    frontSign(signs, origin, yaw, sc, 1.08, 2.1, 0.98, 0.24, 0.28, '画', { vertical: true, bg: '#4d3421', fg: '#f1dfb5' });
  }

  return { solid: mergeParts(solid), signs, scrollItems, paintingQuads };
}

/* ==================== 8. 灯街六角宫灯柱 / 路口石灯 ==================== */

export function buildPalaceLanternPosts(posts = [], base, warmLights = []) {
  const solid = [];
  const lit = [];
  posts.forEach((p, i) => {
    const origin = { x: p.x, y: base, z: p.z };
    const yaw = p.yaw || 0;
    // 石墩座 + 黑漆柱（柱 r 0.07 在 extraCircles r=0.2 内）
    pCyl(solid, origin, yaw, 1, 0, 0.14, 0, 0.2, 0.24, 0.28, 8, '#585b58');
    pCyl(solid, origin, yaw, 1, 0, 2.1, 0, 0.055, 0.075, 3.7, 8, '#2d211a');
    // 挑梁伸向来路（+Z 朝路心）
    pBox(solid, origin, yaw, 1, 0, 3.82, 0.34, 0.07, 0.07, 0.86, '#2d211a');
    pBox(solid, origin, yaw, 1, 0, 3.68, 0.2, 0.04, 0.28, 0.04, '#3b2b20', 0.5, 0, 0);
    // 六角大红宫灯：灯罩进 lit 自发光暖橘红，顶盖六角攒尖+宝顶、底托、长流苏在 solid
    const ly = 3.12, lz = 0.66;
    pCyl(lit, origin, yaw, 1, 0, ly, lz, 0.29, 0.34, 0.58, 6, i % 2 ? '#ffae5c' : '#ffb864');
    // 灯罩棱框
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      pBox(solid, origin, yaw, 1, Math.cos(a) * 0.32, ly, lz + Math.sin(a) * 0.32, 0.024, 0.58, 0.024, '#3b2416', 0, -a, 0);
    }
    // 顶盖（六角伞盖）与宝珠
    pCyl(solid, origin, yaw, 1, 0, ly + 0.38, lz, 0.06, 0.44, 0.18, 6, '#4a2e19');
    pBall(solid, origin, yaw, 1, 0, ly + 0.52, lz, 0.06, '#c79b4b');
    pCyl(solid, origin, yaw, 1, 0, ly + 0.6, lz, 0.005, 0.005, 0.24, 4, '#3b2a1c'); // 吊线
    // 底托与红流苏
    pCyl(solid, origin, yaw, 1, 0, ly - 0.32, lz, 0.32, 0.26, 0.07, 6, '#4a2e19');
    pCyl(solid, origin, yaw, 1, 0, ly - 0.52, lz, 0.025, 0.055, 0.32, 6, '#9e2b22');
    if (i % 2 === 0) {
      const wp = localXZ(p.x, p.z, yaw, 0, 0.66);
      warmLights.push({ x: wp.x, y: base + ly, z: wp.z, color: '#ff9f50', intensity: 3.6, distance: 10 });
    }
  });
  return { solid: mergeParts(solid), lit: mergeParts(lit), warmLights };
}

/* ==================== 9. 夜路南端来路收口（塌石+旧木栅+雾里下山石阶） ==================== */

/**
 * 大纲剧情衔接处：南端本来要接第四章下山路。在缺口处做「塌石与旧木栅挡路，石阶往下没入云海浓雾」，
 * 让玩家一眼看懂「这边下不去/来路隐在雾里」，不露硬切平头路端。
 * 所有可见塌石与 extraCircles 的坐标对应（碰撞 1:1）。
 */
export function buildSouthPassClosure(base, extraCircles = [], yAt = null) {
  const list = [];
  const lit = [];
  // 三块大塌石（中心严格对齐 extraCircles 前 3 项）
  const rockCols = ['#6b7176', '#777d82', '#62686d'];
  extraCircles.slice(0, 3).forEach((c, i) => {
    const r = c.r;
    pBall(list, { x: c.x, y: base - 0.12, z: c.z }, i * 0.7, 1, 0, r * 0.6, 0, r, rockCols[i % 3], [1.15, 0.86, 0.95], 1);
    // 碎石脚
    pBall(list, { x: c.x - 0.3, y: base - 0.05, z: c.z - 0.35 }, i, 1, 0.2, 0.14, -0.3, r * 0.38, '#5b5f63', [1.2, 0.7, 1], 0);
  });
  // 两截歪斜旧木栅横在塌石之间
  pBox(list, { x: 14.0, y: base, z: 111.25 }, 0.08, 1, 0, 0.88, 0, 3.2, 0.1, 0.1, '#523a26', 0, 0, 0.06);
  pBox(list, { x: 14.0, y: base, z: 111.25 }, -0.06, 1, 0, 0.46, 0, 3.0, 0.09, 0.09, '#4a3322');
  for (const x of [13.3, 16.3]) {
    pCyl(list, { x, y: base, z: 111.3 }, 0, 1, 0, 0.55, 0, 0.065, 0.08, 1.1, 6, '#3f2c1d', 0.05, 0, 0.08);
  }

  // 路外山道往上延伸进夜雾的旧石阶（贴合外圈山壁真实 yAt 高度，绝不埋进土崖）
  for (let i = 0; i < 8; i++) {
    const z = 112.7 + i * 0.78;
    const x = 15.1 - i * 0.1;
    const gy = yAt ? yAt(x, z) : base;
    boxPart(list, 3.8 - i * 0.06, 0.32, 0.86, i % 2 ? '#5b6064' : '#52575b', x, gy + 0.06, z);
  }
  // 塌石与土坡两侧补苔石和竹丛，把两侧土壁根接得自然不露边
  const mossRocks = [
    [11.2, 111.4, 0.85], [10.2, 112.3, 0.95], [19.0, 111.4, 0.85], [20.0, 112.4, 1.0],
    [12.0, 113.4, 0.7], [18.2, 113.6, 0.75],
  ];
  for (let i = 0; i < mossRocks.length; i++) {
    const [rx, rz, rr] = mossRocks[i];
    const gy = yAt ? yAt(rx, rz) : base;
    pBall(list, { x: rx, y: gy - 0.18, z: rz }, i * 0.9, 1, 0, rr * 0.5, 0, rr, i % 2 ? '#4d5754' : '#565e5d', [1.2, 0.8, 1], 1);
  }
  // 两侧竹叶簇（细高竹杆 + 小叶片斜片）
  for (const bx of [10.6, 19.8]) {
    for (let k = 0; k < 7; k++) {
      const ox = bx + (k - 3) * 0.16;
      const oz = 112.2 + (k % 3) * 0.2;
      const gy = yAt ? yAt(ox, oz) : base;
      const bh = 2.6 + (k % 3) * 0.5;
      cylPart(list, 0.02, 0.03, bh, 5, '#465e3e', ox, gy + bh / 2 - 0.1, oz, [0.06 * (k - 3), 0, 0.05 * (k - 3)]);
      for (let j = 0; j < 3; j++) {
        boxPart(list, 0.32, 0.012, 0.08, '#536d45', ox + (j - 1) * 0.12, gy + bh * 0.65 + j * 0.28, oz + 0.1, [0.2, j * 1.1, (j - 1) * 0.45]);
      }
    }
  }
  // 雾里石阶口一对石灯（一盏还有一点极微弱冷火，贴地取 yAt）
  for (const sx of [12.4, 17.7]) {
    const sz = 113.3;
    const sy = yAt ? yAt(sx, sz) : (base - 0.6);
    pBox(list, { x: sx, y: sy, z: sz }, 0, 1, 0, 0.15, 0, 0.5, 0.3, 0.5, '#53585c');
    pBox(list, { x: sx, y: sy, z: sz }, 0, 1, 0, 0.6, 0, 0.24, 0.6, 0.24, '#5d6266');
    pBox(list, { x: sx, y: sy, z: sz }, 0, 1, 0, 0.92, 0, 0.54, 0.4, 0.54, '#4e5357');
    pCyl(list, { x: sx, y: sy, z: sz }, 0, 1, 0, 1.22, 0, 0.06, 0.44, 0.26, 6, '#474c50');
  }
  const litSy = yAt ? yAt(12.4, 113.3) : base;
  pBox(lit, { x: 12.4, y: litSy, z: 113.3 }, 0, 1, 0, 0.92, 0, 0.28, 0.24, 0.28, '#e7a65d');

  return { geometry: mergeParts(list), lit: mergeParts(lit) };
}

/* ==================== 11. 无主之岁光团（环境偶遇，稍亮一点的烛芯光） ==================== */

export function buildOrphanSui(base, spot, signsOut = []) {
  const list = [];
  const lit = [];
  // 地面一圈极淡的旧石纹小凹圈 + 一茎小石台上方的光
  pCyl(list, { x: spot.x, y: base, z: spot.z }, 0, 1, 0, 0.025, 0, 0.34, 0.4, 0.05, 12, '#5a5c5b');
  pCyl(list, { x: spot.x, y: base, z: spot.z }, 0, 1, 0, 0.06, 0, 0.22, 0.24, 0.03, 12, '#686b69');
  // 光点用 GlowPoints 呼吸（暖金烛芯色），上面加一粒极小的自发光烛芯核
  pBall(lit, { x: spot.x, y: base, z: spot.z }, 0, 1, 0, 0.24, 0, 0.045, '#ffe6ad', [1, 1.5, 1]);
  return { geometry: mergeParts(list), lit: mergeParts(lit) };
}

/* 供道具测试引用：保留 routeFrameAtZ/placeOnRoute 导出避免 tree-shaking 误判（同时给外部方便用） */
export { routeFrameAtZ, placeOnRoute };
