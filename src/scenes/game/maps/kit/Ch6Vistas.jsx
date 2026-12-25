import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { InstancedPack, StaticGeo } from './Ch7Scenery';
import { boxPart, coloredGeo, mergeParts } from './ch7Geometry';
import { item, CH6_MODELS } from './ch6Assets';
import { CloudGlow } from './SceneryFx';

/**
 * 第六章四图的「门外/回望远景」（纯视觉背景：不进碰撞、不进路线撒点、玩家不可到达）。
 * - 所有远景平台起点严格在各 MapGate 切换触发盒之外；台基/栈台下沿一直落到云海深处，绝不悬空露底。
 * - 长路：南望云海里隔着雾的云海夜市灯火屋檐；北穿天都观山门见三进院落、牌坊、钟鼓亭与主殿屋脊。
 * - 外院：南白石山门外见下山石阶入云海松林；北月洞门外见内院甬道、院墙与殿阁屋脊。
 * - 内院：南月洞门外见外院殿阁与院墙；东月洞门外见观后偏院的曲折小径、院墙与小亭树影。
 * - 古井：东月洞门外见回内院的石板甬道与殿阁树影（井壁下井去来城走黑雾+黑场，不摆远景）。
 */

/* ---------------- 灯笼暖光雾晕（公告板实例，共 2 个 draw call） ---------------- */

let GLOW_TEX = null;
function glowTexture() {
  if (GLOW_TEX) return GLOW_TEX;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.24, 'rgba(255,255,255,0.98)');
  grd.addColorStop(0.36, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.68, 'rgba(255,255,255,0.14)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  GLOW_TEX = new THREE.CanvasTexture(c);
  GLOW_TEX.colorSpace = THREE.SRGBColorSpace;
  return GLOW_TEX;
}

function LanternGlowField({ points = [] }) {
  const haloRef = useRef();
  const coreRef = useRef();
  const tex = useMemo(() => glowTexture(), []);
  const haloMat = useMemo(() => new THREE.MeshBasicMaterial({
    map: tex, color: '#ff8624', transparent: true, opacity: 0.34,
    blending: THREE.NormalBlending, depthWrite: false, fog: false, toneMapped: false,
  }), [tex]);
  const coreMat = useMemo(() => new THREE.MeshBasicMaterial({
    map: tex, color: '#ff9e34', transparent: true, opacity: 0.96,
    blending: THREE.NormalBlending, depthWrite: false, fog: false, toneMapped: false,
  }), [tex]);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => () => {
    haloMat.dispose();
    coreMat.dispose();
    geo.dispose();
  }, [haloMat, coreMat, geo]);

  useFrame(({ clock, camera }) => {
    const halo = haloRef.current;
    const core = coreRef.current;
    if (!halo || !core || !points.length) return;
    haloMat.opacity = 0.34 * (0.88 + 0.12 * Math.sin(clock.elapsedTime * 1.4));
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.copy(camera.quaternion);
      const sHalo = p.s || 6.2;
      dummy.scale.set(sHalo, sHalo, 1);
      dummy.updateMatrix();
      halo.setMatrixAt(i, dummy.matrix);
      dummy.scale.set(2.6, 2.6, 1);
      dummy.updateMatrix();
      core.setMatrixAt(i, dummy.matrix);
    }
    halo.instanceMatrix.needsUpdate = true;
    core.instanceMatrix.needsUpdate = true;
  });

  if (!points.length) return null;
  return (
    <group>
      <instancedMesh ref={haloRef} args={[geo, haloMat, points.length]} frustumCulled={false} renderOrder={6} />
      <instancedMesh ref={coreRef} args={[geo, coreMat, points.length]} frustumCulled={false} renderOrder={9} />
    </group>
  );
}

/* ---------------- 面向镜头的柔雾幕（洗淡远景锐边与饱和度，1 个 draw call） ---------------- */

let MIST_TEX = null;
function mistVeilTexture() {
  if (MIST_TEX) return MIST_TEX;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.42, 'rgba(255,255,255,0.46)');
  grd.addColorStop(0.78, 'rgba(255,255,255,0.1)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  MIST_TEX = new THREE.CanvasTexture(c);
  MIST_TEX.colorSpace = THREE.SRGBColorSpace;
  return MIST_TEX;
}

function MistVeilField({ veils = [] }) {
  const ref = useRef();
  const tex = useMemo(() => mistVeilTexture(), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    map: tex, color: '#a7b6c3', transparent: true, opacity: 0.24,
    blending: THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
  }), [tex]);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => () => { mat.dispose(); geo.dispose(); }, [mat, geo]);

  useFrame(({ clock, camera }) => {
    const mesh = ref.current;
    if (!mesh || !veils.length) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < veils.length; i++) {
      const v = veils[i];
      const dx = Math.sin(t * 0.09 + i * 1.7) * 2.2;
      dummy.position.set(v.x + dx, v.y, v.z);
      dummy.quaternion.copy(camera.quaternion);
      dummy.scale.set(v.w, v.h, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!veils.length) return null;
  return <instancedMesh ref={ref} args={[geo, mat, veils.length]} frustumCulled={false} renderOrder={8} />;
}

/* ---------------- 自建纯灰瓦中式殿宇几何（四坡带脊庑殿顶 / 重檐，无红柱青梁） ---------------- */

function hipRoofGeo(w, d, ridgeLen, rise, color) {
  const hw = w / 2;
  const hd = d / 2;
  const hr = Math.max(0.4, Math.min(hw * 0.92, ridgeLen / 2));
  const b0 = [-hw, 0, -hd];
  const b1 = [hw, 0, -hd];
  const b2 = [hw, 0, hd];
  const b3 = [-hw, 0, hd];
  const t0 = [-hr, rise, 0];
  const t1 = [hr, rise, 0];
  const tris = [
    [b0, t1, b1], [b0, t0, t1],       // 北坡
    [b2, t0, b3], [b2, t1, t0],       // 南坡
    [b3, b0, t0],                     // 西坡
    [b1, b2, t1],                     // 东坡
    [b0, b3, b2], [b0, b2, b1],       // 封底
  ];
  const pos = new Float32Array(tris.length * 9);
  let k = 0;
  for (const tri of tris) {
    for (const p of tri) {
      pos[k++] = p[0]; pos[k++] = p[1]; pos[k++] = p[2];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const c = coloredGeo(g, color);
  g.dispose();
  return c;
}

function addOrientedBox(P, w, h, d, color, cx, cy, cz, yaw = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (yaw) g.rotateY(yaw);
  g.translate(cx, cy, cz);
  const c = coloredGeo(g, color);
  g.dispose();
  P.push(c);
}

/* ---------------- 小工具（纯数据/纯几何构建函数） ---------------- */

class VistaSpec {
  constructor() {
    this.items = [];
    this.boxes = [];
    this.extraGeos = [];
    this.lanterns = [];
    this.mists = [];
    this.veils = [];
    this.glowY = 2.8;
    this.glowPatches = [];
  }

  /** 带顶面石板压面的实心台基（顶面 yTop，底面 yBottom） */
  platform(cx, cz, sx, sz, yTop, yBottom, bodyColor = '#556067', topColor = '#677278') {
    const h = Math.max(0.2, yTop - 0.36 - yBottom);
    this.boxes.push({ w: sx, h, d: sz, color: bodyColor, x: cx, y: yBottom + h / 2, z: cz });
    this.boxes.push({ w: sx, h: 0.36, d: sz, color: topColor, x: cx, y: yTop - 0.18, z: cz });
    return yTop;
  }

  /** 石板路面压顶（贴在平台顶或门外地面上） */
  path(ax, az, bx, bz, width, yTop, color = '#768087') {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    this.boxes.push({ w: width, h: 0.1, d: len, color, x: (ax + bx) * 0.5, y: yTop - 0.05, z: (az + bz) * 0.5, rot: [0, yaw, 0] });
  }

  put(model, x, y, z, yaw = 0, scale = 1, tint = '#b4c0cb') {
    this.items.push(item(model, x, z, yaw, scale, tint, { y }));
  }

  /** 一排 gardenWindowWall 段（每段宽 3m，沿 X 或 Z 排布，scale 1 → 高 2.95m） */
  wallRow(x0, z0, count, alongX = true, y = 21.8, tint = '#d6dee4', scale = 1, dir = 1) {
    const step = dir * 2.98 * scale;
    for (let i = 0; i < count; i++) {
      const x = alongX ? x0 + i * step : x0;
      const z = alongX ? z0 : z0 + i * step;
      this.put('gardenWindowWall', x, y, z, alongX ? 0 : Math.PI / 2, scale, tint);
    }
  }

  mist(center, rx, rz, yMin, yMax, count, color = '#bac8d4', opacity = 0.18, seed = 7) {
    this.mists.push({ center, rx, rz, yMin, yMax, count, color, opacity, seed });
  }

  veil(x, y, z, w, h) {
    this.veils.push({ x, y, z, w, h });
  }

  /** 自建重檐/单檐中式灰瓦殿宇剪影（全在 boxes/extraGeos 内合批，统一冷灰瓦色） */
  hall(cx, yGround, cz, { w = 18, d = 12, wallH = 5.2, rise = 4.4, ridgeFrac = 0.52, yaw = 0, plinthH = 0.8, doubleEave = false, wallColor = '#858d8a', tileColor = '#2d3842' } = {}) {
    // 台基（进 boxes 方便承托测试验证）
    this.boxes.push({ w: w + 2.0, h: plinthH, d: d + 2.0, color: '#8d98a2', x: cx, y: yGround + plinthH / 2, z: cz, rot: yaw ? [0, yaw, 0] : null });
    const wallBase = yGround + plinthH;
    if (doubleEave) {
      // 下檐裙墙与披檐
      addOrientedBox(this.extraGeos, w * 0.92, wallH * 0.45, d * 0.92, wallColor, cx, wallBase + wallH * 0.225, cz, yaw);
      const e1Y = wallBase + wallH * 0.45;
      const lowerRise = rise * 0.72;
      const lower = hipRoofGeo(w + 4.8, d + 4.8, w * ridgeFrac + 2, lowerRise, tileColor);
      if (yaw) lower.rotateY(yaw);
      lower.translate(cx, e1Y, cz);
      this.extraGeos.push(lower);
      // 上檐殿身（窄腰，让上下两层灰瓦屋面占主要轮廓）
      const upBase = e1Y + lowerRise * 0.62;
      const upH = wallH * 0.3 + 0.1;
      addOrientedBox(this.extraGeos, w * 0.8, upH, d * 0.8, wallColor, cx, upBase + upH / 2, cz, yaw);
      const e2Y = upBase + upH;
      const upper = hipRoofGeo(w + 4.0, d + 4.0, w * ridgeFrac, rise, tileColor);
      if (yaw) upper.rotateY(yaw);
      upper.translate(cx, e2Y, cz);
      this.extraGeos.push(upper);
      // 正脊压顶
      const ridge = new THREE.BoxGeometry(w * ridgeFrac + 0.8, 0.36, 0.55);
      if (yaw) ridge.rotateY(yaw);
      ridge.translate(cx, e2Y + rise + 0.12, cz);
      this.extraGeos.push(coloredGeo(ridge, '#222c34'));
      ridge.dispose();
    } else {
      addOrientedBox(this.extraGeos, w * 0.92, wallH, d * 0.92, wallColor, cx, wallBase + wallH / 2, cz, yaw);
      const roof = hipRoofGeo(w + 3.0, d + 3.0, w * ridgeFrac, rise, tileColor);
      if (yaw) roof.rotateY(yaw);
      roof.translate(cx, wallBase + wallH, cz);
      this.extraGeos.push(roof);
      const ridge = new THREE.BoxGeometry(w * ridgeFrac + 0.8, 0.32, 0.48);
      if (yaw) ridge.rotateY(yaw);
      ridge.translate(cx, wallBase + wallH + rise + 0.1, cz);
      this.extraGeos.push(coloredGeo(ridge, '#222c34'));
      ridge.dispose();
    }
  }

  buildBoxesGeo() {
    const P = [];
    for (const b of this.boxes) {
      // boxes 中的自建大殿屋身若与 extraGeos 重复不用：boxes 只负责台基/平台/路径
      boxPart(P, b.w, b.h, b.d, b.color, b.x, b.y, b.z, b.rot || null);
    }
    return mergeParts([...P, ...this.extraGeos]);
  }
}

/* ---------------- 长路 ch6-cloudroad 远景 ---------------- */

function buildCloudroadVista() {
  const s = new VistaSpec();
  const CLOUD = 2.2;

  // === 北：穿过天都观山门看到的三进道观建筑群 ===
  const HALL_TINT = '#a6b3bf';
  const WALL_TINT = '#d5dde4';
  const A_Y = 22.3; // 天都观山门外第一进院落地面（略低于山门门槛 22.46）
  const B_Y = 23.8;
  const C_Y = 25.6;

  s.platform(0, -118.5, 92, 39, A_Y, CLOUD - 0.2); // z ∈ [-138, -99]，紧接山门后方
  s.path(0, -99.5, 0, -134, 8.0, A_Y + 0.02);
  // 第一进两侧院墙
  s.wallRow(-43, -101, 11, false, A_Y, WALL_TINT, 1.12, -1);
  s.wallRow(43, -101, 11, false, A_Y, WALL_TINT, 1.12, -1);
  // 钟鼓亭分列两侧
  s.put('bellPavilion', -20, A_Y, -122, 0, 1.15, HALL_TINT);
  s.put('bellPavilion', 20, A_Y, -122, 0, 1.15, HALL_TINT);
  // 二门（仪门牌坊）与两侧低墙
  s.wallRow(-35.2, -134, 10, true, A_Y, WALL_TINT, 1.05); // x -35.2..-7
  s.wallRow(7, -134, 10, true, A_Y, WALL_TINT, 1.05); // x 7..35.2（左右对称）
  // 中轴开阔石板庭院直通主殿（不摆牌坊或香炉挡视线，让主殿重檐屋脊完整露出）

  // 第二进高台与主殿
  s.platform(0, -162, 100, 48, B_Y, CLOUD - 0.2); // z ∈ [-186, -138]
  s.path(0, -138, 0, -152, 9.0, B_Y + 0.02);
  s.wallRow(-48, -140, 13, false, B_Y, WALL_TINT, 1.1, -1);
  s.wallRow(48, -140, 13, false, B_Y, WALL_TINT, 1.1, -1);
  // 二进踏步（A → B）
  for (let k = 0; k < 6; k++) {
    s.boxes.push({ w: 11, h: 0.3 + k * 0.25, d: 0.68, color: '#8e98a1', x: 0, y: A_Y + (0.3 + k * 0.25) / 2, z: -134.4 - k * 0.64 });
  }
  // 左右配殿（自建冷灰单檐殿宇）
  s.hall(-28, B_Y, -156, { w: 16, d: 12, wallH: 4.8, rise: 3.8, plinthH: 0.7, doubleEave: false });
  s.hall(28, B_Y, -156, { w: 16, d: 12, wallH: 4.8, rise: 3.8, plinthH: 0.7, doubleEave: false });
  // 主殿须弥座与重檐大殿（总顶高约 y=39.5，正好落在山门门洞可视窗 y<=42 中央，屋脊完整可见）
  s.boxes.push({ w: 38, h: 0.5, d: 30, color: '#a2adb6', x: 0, y: B_Y + 0.25, z: -162 });
  for (let k = 0; k < 5; k++) {
    const h = 0.3 * (k + 1);
    s.boxes.push({ w: 11, h, d: 0.7, color: '#9ca7b1', x: 0, y: B_Y + h / 2, z: -144.5 - k * 0.68 });
  }
  s.hall(0, B_Y, -162, { w: 28, d: 21, wallH: 6.6, rise: 5.4, ridgeFrac: 0.48, plinthH: 1.2, doubleEave: true });

  // 第三进后殿、阙楼与后墙
  s.platform(0, -208, 88, 42, C_Y, CLOUD - 0.2); // z ∈ [-229, -187]
  s.hall(0, C_Y, -208, { w: 26, d: 19, wallH: 5.8, rise: 4.8, ridgeFrac: 0.48, plinthH: 1.0, doubleEave: true });
  s.put('queTower', -34, C_Y, -196, 0, 1.45, HALL_TINT);
  s.put('queTower', 34, C_Y, -196, 0, 1.45, HALL_TINT);
  s.wallRow(-39, -226, 27, true, C_Y, WALL_TINT, 1.0);
  // 门后淡雾，让殿宇一层层虚进雾里
  // 面向镜头的多层柔雾幕：让红柱与殿身洗淡成色温统一的远景剪影，屋顶曲线叠出层次
  s.veil(-22, A_Y + 5, -127, 36, 14);
  s.veil(22, A_Y + 5, -127, 36, 14);
  s.veil(0, A_Y + 2.5, -124, 40, 8);
  s.veil(-18, B_Y + 4, -147, 38, 12);
  s.veil(18, B_Y + 4, -147, 38, 12);
  s.veil(0, B_Y + 2.5, -143, 44, 9);
  s.veil(0, C_Y + 6, -188, 50, 16);
  s.veil(-28, C_Y + 8, -192, 42, 20);
  s.veil(28, C_Y + 8, -192, 42, 20);

  // === 南：回望来路，下方云海里朦胧的云海夜市（栈台 + 摊位棚屋 + 暖灯笼雾晕） ===
  const STALL_TINT = '#b8aa9c';
  const TOWN_TINT = '#96a3af';
  const D_A = 3.4;
  const D_B = 3.0;
  const D_C = 3.8;

  // 木栈台与沉入云海的木桩（云海夜市的云边栈台质感）
  const deck = (cx, cz, sx, sz, yTop) => {
    s.platform(cx, cz, sx, sz, yTop, 0.4, '#4b4037', '#5c4f43');
    // 周边栈柱，下端伸进云海
    const nx = Math.max(2, Math.round(sx / 8));
    const nz = Math.max(2, Math.round(sz / 8));
    for (let i = 0; i <= nx; i++) {
      for (let j = 0; j <= nz; j++) {
        if (i > 0 && i < nx && j > 0 && j < nz) continue;
        const px = cx - sx / 2 + 0.5 + ((sx - 1) * i) / nx;
        const pz = cz - sz / 2 + 0.5 + ((sz - 1) * j) / nz;
        s.boxes.push({ w: 0.38, h: 4.8, d: 0.38, color: '#3e342c', x: px, y: yTop - 2.4, z: pz });
      }
    }
  };
  deck(0, 172, 56, 36, D_A); // x ∈ [-28, 28], z ∈ [154, 190]
  deck(0, 198, 24, 30, D_A); // 主街栈台往南延伸，把左/右食街栈台连成一体（x ∈ [-12, 12], z ∈ [183, 213]）
  deck(-31, 194, 38, 36, D_B); // x ∈ [-50, -12], z ∈ [176, 212]
  deck(31, 198, 42, 34, D_C); // x ∈ [10, 52], z ∈ [181, 215]

  // 夜市街口牌坊（面朝北边山道）
  s.put('paifangArch', 0, D_A, 157, 0, 1.12, STALL_TINT);
  // 主街两侧摊位（留出中间灯街通道 x ∈ [-3.5, 3.5]）
  const stallZ = [163, 169, 175, 181, 187];
  stallZ.forEach((z, i) => {
    s.put('marketStall', -6.4, D_A, z, 0.12 * (i % 2 ? 1 : -1), 1.0, STALL_TINT);
    s.put('marketStall', 6.4, D_A, z + 1.4, -0.1 * (i % 2 ? 1 : -1), 1.0, STALL_TINT);
  });
  // 食街与侧巷摊位
  for (const [x, z, dY] of [[-18, 188, D_B], [-26, 192, D_B], [-34, 196, D_B], [-20, 202, D_B], [20, 192, D_C], [28, 196, D_C], [36, 200, D_C], [22, 206, D_C]]) {
    s.put('marketStall', x, dY, z, x * 0.1, 1.0, STALL_TINT);
  }

  // 大屋脊：酒楼、町屋、土藏与茶棚，让屋檐层层叠叠有轮廓
  s.put('wineInn', -15, D_A, 169, 0.15, 1.18, TOWN_TINT);
  s.put('wineInn', 25, D_C, 196, -0.25, 1.12, TOWN_TINT);
  const MT = '#4f4943';
  s.hall(-20, D_A, 159, { w: 9, d: 6, wallH: 4.2, rise: 3.0, plinthH: 0.2, wallColor: MT });
  s.hall(20, D_A, 161, { w: 9, d: 6, wallH: 4.2, rise: 3.0, plinthH: 0.2, wallColor: MT });
  s.hall(18, D_A, 180, { w: 9, d: 6, wallH: 4.4, rise: 3.2, plinthH: 0.2, wallColor: MT });
  s.hall(-17, D_A, 185, { w: 9, d: 6, wallH: 4.4, rise: 3.2, plinthH: 0.2, wallColor: MT });
  s.hall(-38, D_B, 184, { w: 9, d: 6, wallH: 4.2, rise: 3.0, plinthH: 0.2, wallColor: MT });
  s.hall(-38, D_B, 205, { w: 9, d: 6, wallH: 4.2, rise: 3.0, plinthH: 0.2, wallColor: MT });
  s.put('openTeahouse', 38, D_C, 188, 0.4, 1.1, TOWN_TINT);
  s.put('openTeahouse', 40, D_C, 209, -0.3, 1.1, TOWN_TINT);
  s.put('kuraStorehouse', -10, D_A, 185.5, 0, 1.0, TOWN_TINT);
  s.put('kuraStorehouse', -44, D_B, 196, 1.4, 1.0, TOWN_TINT);
  s.put('kuraStorehouse', 44, D_C, 203, -1.4, 1.0, TOWN_TINT);

  // 布幡与灯笼杆 + 对应位置的暖灯笼雾晕
  for (let z = 161, k = 0; z <= 203; z += 3.4, k++) {
    const side = k % 2 ? 1 : -1;
    const x = side * 3.6;
    s.put('lanternPost', x, D_A, z, side * 0.3, 1.15, STALL_TINT);
    s.lanterns.push({ x: x - side * 0.4, y: D_A + 2.55, z, s: 5.8 });
  }
  for (const [x, y, z, sz] of [
    [0, D_A + 4.2, 158, 7.5], [-6.4, D_A + 3.3, 166, 6.5], [6.4, D_A + 3.3, 172, 6.5],
    [-6.4, D_A + 3.3, 180, 6.5], [6.4, D_A + 3.3, 186, 6.5], [-15, D_A + 5.2, 167, 9.5],
    [25, D_C + 5.0, 194, 9.5], [-24, D_B + 3.2, 193, 7.5], [-33, D_B + 3.2, 199, 7.5],
    [22, D_C + 3.2, 195, 7.5], [34, D_C + 3.2, 203, 7.5], [0, D_A + 5.5, 184, 12],
    [-14, D_B + 4.6, 203, 10], [28, D_C + 5.2, 206, 10], [-28, D_B + 5.0, 188, 10],
  ]) {
    s.lanterns.push({ x, y, z, s: sz });
  }
  // 夜市街口与高处漂的柔雾（让夜市看起来朦胧、浮在云海灯火里，而不是硬摆的微缩模型）
  // 不用水平 MistDrift（平视会叠成白毯），只用下方 billboard 柔雾幕分层虚化
  s.glowY = 2.8;
  s.glowPatches = [{ x: 0, z: 184, rx: 52, rz: 36, color: '#ffab60', opacity: 0.22, phase: 1.1, speed: 0.22 }];

  // 整片夜市往更远的云海里推 20m（离山路 70–135m），自然远景雾更强，并在前、中、后叠三层柔雾幕
  // extraGeos 按生成顺序加入：把属于南侧夜市（质心 z > 150）的几何整体平移 +20z，与 items/boxes 严格同步
  for (const it of s.items) if (it.z > 150) it.z += 20;
  for (const b of s.boxes) if (b.z > 150) b.z += 20;
  for (const g of s.extraGeos) { g.computeBoundingBox(); if (g.boundingBox && (g.boundingBox.min.z + g.boundingBox.max.z) * 0.5 > 150) g.translate(0, 0, 20); }
  for (const l of s.lanterns) if (l.z > 150) { l.z += 20; l.s *= 1.25; }
  for (const m of s.mists) if (m.center[1] > 150) m.center = [m.center[0], m.center[1] + 20];
  for (const p of s.glowPatches) p.z += 20;
  // 补充夜市暖灯笼光团数量与密度（从山道回望像一团团虚焦暖光）
  const extraLanterns = [
    [0, D_A + 3.0, 166, 8], [0, D_A + 3.2, 176, 9], [0, D_A + 3.4, 186, 9], [0, D_A + 3.0, 198, 9],
    [-24, D_B + 3.2, 196, 10], [24, D_C + 3.4, 200, 10], [-36, D_B + 3.0, 204, 10], [38, D_C + 3.2, 208, 10],
    [-12, D_A + 4.0, 178, 11], [14, D_A + 4.2, 182, 11], [0, D_A + 6.0, 212, 13],
  ];
  for (const [lx, ly, lz, ls] of extraLanterns) s.lanterns.push({ x: lx, y: ly, z: lz + 20, s: ls });
  // 三层雾幕均退在牌坊之后，不挡山路本身
  s.veil(-26, D_A + 4, 177, 46, 16);
  s.veil(26, D_A + 4, 178, 46, 16);
  s.veil(0, D_A + 3.5, 180, 58, 15);
  s.veil(-24, D_B + 5, 198, 52, 20);
  s.veil(26, D_C + 5, 202, 52, 20);
  s.veil(0, D_A + 6, 206, 64, 22);
  s.veil(-18, D_B + 7, 226, 56, 22);
  s.veil(24, D_C + 7, 228, 56, 22);
  s.veil(0, D_A + 7, 222, 70, 24);

  return s;
}

/* ---------------- 外院 ch6-outer 远景 ---------------- */

function buildOuterVista() {
  const s = new VistaSpec();
  const Y = 21.8;
  const CLOUD = 7.0;
  const HALL_TINT = '#a8b5c0';
  const WALL_TINT = '#d6dee5';

  // 南：白石山门外的下山石阶与两侧苍松山石，往云海里去（回云海长路方向）
  // 触发盒 z ∈ (74.8, 77.2)，平台从 z = 77.4 起（与门外地台衔接）
  s.platform(0, 79.0, 12, 3.2, Y + 0.02, CLOUD, '#556067', '#6f7980'); // z ∈ [77.4, 80.6] 短短一段过渡台
  s.path(0, 77.4, 0, 80.5, 5.6, Y + 0.05);
  // 下山踏步缓坡入雾（0.2m/步，出门口就能看见石阶往下延伸）
  const steps = 26;
  for (let i = 0; i < steps; i++) {
    const yTop = Y - 0.2 * (i + 1);
    const z = 80.7 + i * 0.95;
    s.boxes.push({ w: 6.4, h: yTop - (CLOUD - 1), d: 1.14, color: i % 2 ? '#737d85' : '#7d878f', x: 0, y: CLOUD - 1 + (yTop - (CLOUD - 1)) / 2, z });
    // 两侧斜坡石坎肩台，松树站在石坎上绝不悬空
    for (const side of [-1, 1]) {
      const ledgeTop = yTop + 0.2;
      s.boxes.push({ w: 3.4, h: ledgeTop - (CLOUD - 1.5), d: 1.25, color: '#525d63', x: side * 4.6, y: CLOUD - 1.5 + (ledgeTop - (CLOUD - 1.5)) / 2, z });
    }
  }
  for (let i = 0; i < steps; i += 2) {
    const yLedge = Y - 0.2 * (i + 1) + 0.2;
    const z = 80.7 + i * 0.95;
    s.put('pineBlack', -4.8, yLedge, z, i * 0.7, 0.92, HALL_TINT);
    s.put(i % 2 ? 'sugi' : 'pineBlack', 4.9, yLedge, z, i * 1.1, i % 2 ? 0.42 : 0.9, HALL_TINT);
    if (i % 4 === 0) s.put('largeBoulder', i % 4 === 0 ? -5.8 : 5.8, yLedge - 0.6, z, i * 0.5, 1.0, '#b9c6d1');
  }
  // 远端山坡松影（在楼梯视线尽头雾中隐约可见）
  s.platform(4, 124, 26, 20, 15.8, CLOUD - 1, '#556067', '#6f797f');
  s.put('paifangArch', 4, 15.8, 120, 0.08, 0.95, WALL_TINT);
  s.put('pineBlack', -6, 15.8, 126, 0.4, 1.1, HALL_TINT);
  s.put('sugi', 12, 15.8, 128, 1.2, 0.48, HALL_TINT);
  s.veil(0, 16.5, 104, 26, 12);
  s.veil(-8, 17.5, 112, 26, 14);
  s.veil(8, 18.0, 116, 26, 14);

  // 北：北月洞门（去内院）外看见的内院甬道、院墙与殿阁屋脊
  // 触发盒 z ∈ (-77.2, -74.8)，平台从 z = -77.4 起
  s.platform(0, -82.7, 9.5, 10.6, Y + 0.02, CLOUD, '#465346', '#556353');
  s.path(0, -77.4, 0, -98, 3.4, Y + 0.06);
  s.platform(0, -108, 36, 40, Y, CLOUD, '#455244', '#4f5c4e'); // z ∈ [-128, -88] 苔草地台
  s.path(0, -88, 0, -108, 3.4, Y + 0.06);
  s.wallRow(-17, -94, 5, true, Y, WALL_TINT, 1.05); // x -17..-5
  s.wallRow(5, -94, 5, true, Y, WALL_TINT, 1.05); // x 5..17（对称）
  s.hall(-12, Y, -104, { w: 11, d: 7, wallH: 4.4, rise: 3.2, plinthH: 0.3, wallColor: '#8d9492' });
  s.hall(12, Y, -104, { w: 11, d: 7, wallH: 4.4, rise: 3.2, plinthH: 0.3, wallColor: '#8d9492' });
  s.hall(0, Y, -120, { w: 19, d: 11, wallH: 5.6, rise: 4.4, plinthH: 0.5, doubleEave: true, wallColor: '#9aa09e' });
  s.put('kuraStorehouse', -6.5, Y, -113, 0, 1.1, WALL_TINT);
  s.put('pineBlack', -7, Y, -98, 0.6, 0.95, HALL_TINT);
  s.put('pineBlack', 7, Y, -99, 1.8, 0.95, HALL_TINT);
  s.veil(0, Y + 4, -106, 30, 12);
  s.veil(-8, Y + 5, -114, 26, 14);

  return s;
}

/* ---------------- 内院 ch6-inner 远景 ---------------- */

function buildInnerVista() {
  const s = new VistaSpec();
  const Y = 21.8;
  const CLOUD = 7.0;
  const HALL_TINT = '#a8b5c0';
  const WALL_TINT = '#d6dee5';

  // 南：回外院的南月洞门外（触发盒 z ∈ (75.8, 78.2)，从 z = 78.4 起）
  s.platform(0, 84.2, 9.5, 11.6, Y + 0.02, CLOUD, '#465346', '#556353');
  s.path(0, 78.4, 0, 100, 3.4, Y + 0.06);
  s.platform(0, 106, 36, 32, Y, CLOUD, '#455244', '#4f5c4e');
  s.wallRow(-17, 95, 5, true, Y, WALL_TINT, 1.05);
  s.wallRow(5, 95, 5, true, Y, WALL_TINT, 1.05);
  s.hall(-11, Y, 104, { w: 10, d: 7, wallH: 4.2, rise: 3.0, plinthH: 0.3, yaw: Math.PI, wallColor: '#8d9492' });
  s.hall(2, Y, 114, { w: 18, d: 10, wallH: 5.2, rise: 4.2, plinthH: 0.5, yaw: Math.PI, wallColor: '#9aa09e' });
  s.put('kuraStorehouse', -8, Y, 109, 0, 1.0, WALL_TINT);
  s.put('pineBlack', 9, Y, 102, 0.9, 1.0, HALL_TINT);
  s.veil(0, Y + 4, 106, 28, 12);

  // 东：去观后古井的东侧月洞门外（MOON_EAST 在 x=42, z=-18，触发盒 x ∈ (40.8, 43.2)，从 x = 43.4 起）
  // 曲折往东偏北折的小径，象征观后偏院错位在东边
  s.platform(50.5, -18, 14.2, 11.4, Y + 0.02, CLOUD, '#455244', '#4f5c4e');
  s.path(43.4, -18, 57, -18, 3.4, Y + 0.06);
  s.platform(63.5, -20.5, 15.8, 14.0, Y + 0.02, CLOUD, '#455244', '#4f5c4e');
  s.path(56, -18, 70, -23.5, 3.4, Y + 0.08);
  // 两侧苔石与松（站在各自平台顶）
  s.put('taihu', 49, Y + 0.04, -22.2, 0.6, 0.9, '#d0d8de');
  s.put('pineBlack', 50, Y + 0.04, -13.2, 1.2, 0.85, HALL_TINT);
  s.put('taihu', 60, Y + 0.04, -15.2, 1.3, 0.85, '#c9d3db');
  // 偏院花园地坪（亭、墙、树全部落在实地上）
  s.platform(81, -23, 24, 32, Y, CLOUD, '#455244', '#4f5c4e');
  // 偏院院墙横在 x=73，中间留出小门洞位置
  for (const z of [-36, -33, -30, -27, -15, -12, -9]) {
    s.put('gardenWindowWall', 73, Y, z, Math.PI / 2, 1.05, WALL_TINT);
  }
  s.put('stoneMoonGate', 73, Y, -22.5, Math.PI / 2, 1.35, WALL_TINT);
  // 小六角凉亭与苍松在墙后隐约可见
  s.boxes.push({ w: 7.5, h: 0.7, d: 7.5, color: '#98a3ad', x: 82, y: Y + 0.35, z: -23 });
  s.put('hexPavilion', 82, Y + 0.7, -23, 0, 1.25, HALL_TINT);
  s.put('pineBlack', 80, Y, -33, 0.4, 1.1, HALL_TINT);
  s.put('pineBlack', 85, Y, -12, 1.6, 1.0, HALL_TINT);
  s.veil(65, Y + 3.5, -23, 24, 11);
  s.veil(78, Y + 4.5, -23, 30, 14);

  return s;
}

/* ---------------- 古井 ch6-well 远景 ---------------- */

function buildWellVista() {
  const s = new VistaSpec();
  const Y = 20.8;
  const CLOUD = 6.2;
  const HALL_TINT = '#a8b5c0';
  const WALL_TINT = '#d6dee5';

  // 东：回内院的东侧月洞门外（MOON_ENTRY 在 x=22, z=16，触发盒 x ∈ (20.8, 23.2)，从 x = 23.4 起）
  s.platform(30.4, 16, 14.0, 8.4, Y + 0.02, CLOUD, '#465346', '#556353');
  s.path(23.4, 16, 44, 16, 3.4, Y + 0.06);
  s.platform(52, 16, 30, 30, Y, CLOUD, '#455244', '#4f5c4e');
  for (const z of [4, 7, 10, 22, 25, 28]) {
    s.put('gardenWindowWall', 39, Y, z, Math.PI / 2, 1.05, WALL_TINT);
  }
  s.path(38, 16, 52, 16, 4.2, Y + 0.08);
  // 面西朝向月洞门的殿阁与树影（yaw = -π/2 让局部 +Z 朝 -X 西）
  s.hall(50, Y, 6.5, { w: 11, d: 8, wallH: 4.4, rise: 3.4, plinthH: 0.3, yaw: -Math.PI / 2, wallColor: '#8d9492' });
  s.hall(50, Y, 25.5, { w: 11, d: 8, wallH: 4.4, rise: 3.4, plinthH: 0.3, yaw: -Math.PI / 2, wallColor: '#8d9492' });
  s.hall(60, Y, 16, { w: 20, d: 13, wallH: 5.8, rise: 4.8, plinthH: 0.5, yaw: -Math.PI / 2, doubleEave: true, wallColor: '#9aa09e' });
  s.put('kuraStorehouse', 52, Y, 10.5, -Math.PI / 2, 1.05, WALL_TINT);
  s.put('pineBlack', 44, Y, 10.5, 0.5, 1.0, HALL_TINT);
  s.put('pineBlack', 44, Y, 21.5, 1.4, 1.0, HALL_TINT);
  s.veil(47, Y + 4, 16, 26, 12);
  s.veil(56, Y + 5, 16, 32, 15);

  return s;
}

const VISTA_SPECS = {
  cloudroad: buildCloudroadVista,
  outer: buildOuterVista,
  inner: buildInnerVista,
  well: buildWellVista,
};

/** 纯数据版远景规格（供测试检查不压切换触发盒、坐标有限、平台包裹建筑底脚）。 */
export function buildVistaData(variant) {
  const fn = VISTA_SPECS[variant];
  return fn ? fn() : null;
}

export default function Ch6Vistas({ variant }) {
  const spec = useMemo(() => (VISTA_SPECS[variant] ? VISTA_SPECS[variant]() : null), [variant]);
  const geo = useMemo(() => (spec ? spec.buildBoxesGeo() : null), [spec]);
  if (!spec) return null;
  return (
    <group>
      <StaticGeo geometry={geo} roughness={0.92} />
      {spec.glowPatches.length ? <CloudGlow y={spec.glowY} patches={spec.glowPatches} /> : null}
      <LanternGlowField points={spec.lanterns} />
      <MistVeilField veils={spec.veils} />
      <Suspense fallback={null}>
        <InstancedPack items={spec.items} models={CH6_MODELS} />
      </Suspense>
    </group>
  );
}
