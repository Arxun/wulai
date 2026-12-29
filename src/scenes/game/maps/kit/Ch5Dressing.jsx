import { Suspense, useMemo, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { StaticGeo, GlowGeo } from './Ch7Scenery';
import { coloredGeo } from './ch7Geometry';
import { TextAtlasBatch } from './TextAtlasBatch';
import { useRidgeGeometry, RIDGE_URL } from './ridgeModels';
import { Ch5NpcStands } from './Ch5NpcStands';
import { VendorBatch, Steam, WarmLights } from './MarketKit';
import { routeFrameAt } from './ch5Network';
import {
  buildCourtyardStones, buildStallBanners, buildSuiDressing, buildWanTagDetail,
  buildNamelessDressing, buildDreamLampDressing, buildFoodDressing, buildPaperDressing,
  buildPalaceLanternPosts, buildSouthPassClosure, buildOrphanSui,
} from './ch5StoryDressing';
import { marketBExtra, CH5_STORY_SPOTS } from '../ch5UpgradeData';

/* ---------------- 基础小件渲染（合批 + dispose） ---------------- */

let _glowTex = null;
function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.65)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}

/** 呼吸的岁光 / 无主之岁光点：单个 InstancedMesh 1 次 draw call，面向镜头，柔和加色光晕。 */
export function GlowPoints({ points = [] }) {
  const ref = useRef();
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    map: glowTexture(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
    side: THREE.DoubleSide,
  }), []);

  useEffect(() => {
    if (!ref.current) return;
    const c = new THREE.Color();
    points.forEach((p, i) => {
      c.set(p.color || '#ffd184');
      if (!p.haloOnly) c.multiplyScalar(0.95);
      ref.current.setColorAt(i, c);
    });
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [points]);

  useFrame(({ clock, camera }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const ph = p.phase || 0;
      const breathe = 0.82 + 0.22 * Math.sin(t * 1.3 + ph);
      const y = p.y + Math.sin(t * 0.85 + ph) * (p.amp ?? 0.04);
      dummy.position.set(p.x, y, p.z);
      dummy.quaternion.copy(camera.quaternion);
      const size = (p.r || 0.07) * (p.haloOnly ? 7.5 : 6.2) * breathe;
      dummy.scale.set(size, size, 1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });

  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  if (!points.length) return null;
  return (
    <instancedMesh ref={ref} args={[geo, mat, points.length]} frustumCulled={false} renderOrder={5} />
  );
}

function VeilMesh({ geometry, opacity = 0.3 }) {
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} renderOrder={3}>
      <meshBasicMaterial vertexColors transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/**
 * 天都峰远景主峰群：复用项目 far-peak 天然山形（实测包围盒归一后放大），
 * 主峰最高、两翼次峰，按面法线预烘水墨夜色明暗与峰顶薄雪，配柔和渐隐雾团（fog=false 不受近雾截断）。
 */
function PeakMassifInner() {
  const src = useRidgeGeometry(RIDGE_URL.peak);
  const built = useMemo(() => {
    if (!src) return null;
    const clean = src.index ? src.toNonIndexed() : src.clone();
    for (const k of Object.keys(clean.attributes)) {
      if (k !== 'position' && k !== 'normal') clean.deleteAttribute(k);
    }
    clean.computeBoundingBox();
    const bb = clean.boundingBox;
    const h0 = Math.max(0.001, bb.max.y - bb.min.y);
    const sx0 = Math.max(0.001, bb.max.x - bb.min.x);
    const sz0 = Math.max(0.001, bb.max.z - bb.min.z);
    clean.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);

    const specs = [
      { x: -42, z: -248, h: 134, w: 158, rot: 0.25, baseY: -24 },
      { x: -128, z: -252, h: 66, w: 108, rot: 1.65, baseY: -24 },
      { x: 46, z: -256, h: 78, w: 118, rot: 3.35, baseY: -24 },
    ];
    const cDark = new THREE.Color('#1d2733');
    const cLit = new THREE.Color('#425262');
    const cSnow = new THREE.Color('#748596');
    const cMist = new THREE.Color('#485866');
    const moonDir = new THREE.Vector3(-0.6, 0.62, 0.5).normalize();

    const geos = specs.map((sp) => {
      const g = clean.clone();
      g.rotateY(sp.rot);
      g.scale(sp.w / sx0, sp.h / h0, (sp.w * 0.86) / sz0);
      g.translate(sp.x, sp.baseY, sp.z);
      g.computeVertexNormals();
      const pos = g.getAttribute('position');
      const nor = g.getAttribute('normal');
      const col = new Float32Array(pos.count * 3);
      const n = new THREE.Vector3();
      const tmp = new THREE.Color();
      for (let i = 0; i < pos.count; i += 3) {
        n.set(nor.getX(i), nor.getY(i), nor.getZ(i));
        const light = Math.max(0, n.dot(moonDir));
        const avgY = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
        const v = Math.max(0, Math.min(1, (avgY - sp.baseY) / sp.h));
        tmp.copy(cDark).lerp(cLit, light * 0.92);
        if (v > 0.86) tmp.lerp(cSnow, Math.min(1, (v - 0.86) / 0.12) * (0.35 + light * 0.4));
        if (v < 0.24) tmp.lerp(cMist, ((0.24 - v) / 0.24) * 0.75);
        for (let k = 0; k < 3; k++) {
          col[(i + k) * 3] = tmp.r;
          col[(i + k) * 3 + 1] = tmp.g;
          col[(i + k) * 3 + 2] = tmp.b;
        }
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g;
    });
    clean.dispose();

    // 柔和山腰雾团（面向南侧市区的竖直面片，径向 alpha 无硬边）
    const mistPlanes = [];
    const mistSpots = [
      { x: -40, y: 18, z: -234, w: 200, h: 44 },
      { x: -112, y: 14, z: -236, w: 140, h: 32 },
      { x: 36, y: 15, z: -240, w: 140, h: 34 },
      { x: -52, y: 38, z: -240, w: 110, h: 22 },
    ];
    for (const m of mistSpots) {
      const pg = new THREE.PlaneGeometry(m.w, m.h);
      pg.translate(m.x, m.y, m.z);
      mistPlanes.push(pg);
    }
    return { geos, mistPlanes };
  }, [src]);

  useEffect(() => () => {
    if (!built) return;
    built.geos.forEach((g) => g.dispose());
    built.mistPlanes.forEach((g) => g.dispose());
  }, [built]);

  if (!built) return null;
  return (
    <group>
      {built.geos.map((g, i) => (
        <mesh key={i} geometry={g} frustumCulled={false} renderOrder={-3}>
          <meshBasicMaterial vertexColors fog={false} />
        </mesh>
      ))}
      {built.mistPlanes.map((g, i) => (
        <mesh key={`m-${i}`} geometry={g} frustumCulled={false} renderOrder={-2}>
          <meshBasicMaterial map={glowTexture()} color="#4e5f6e" transparent opacity={0.46} depthWrite={false} fog={false} />
        </mesh>
      ))}
    </group>
  );
}

export function TianduPeakVista() {
  return (
    <Suspense fallback={null}>
      <PeakMassifInner />
    </Suspense>
  );
}

/* ---------------- 纸街「未画完的画」水墨立轴 ---------------- */

function inkMountains(g, ox, oy, w, h, seed) {
  // 三层淡墨远山
  const layers = [
    { base: 0.5, amp: 0.16, col: 'rgba(92,102,104,0.22)' },
    { base: 0.56, amp: 0.14, col: 'rgba(70,80,82,0.34)' },
    { base: 0.63, amp: 0.1, col: 'rgba(48,56,58,0.45)' },
  ];
  layers.forEach((ly, li) => {
    g.fillStyle = ly.col;
    g.beginPath();
    g.moveTo(ox, oy + h);
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const ridge = Math.sin(u * 7.2 + seed + li * 1.9) * 0.5 + Math.cos(u * 13 + seed * 2 - li) * 0.3;
      g.lineTo(ox + u * w, oy + h * (ly.base - ly.amp * (ridge + 0.6)));
    }
    g.lineTo(ox + w, oy + h);
    g.closePath();
    g.fill();
  });
}

let paintingTexSingleton = null;
function paintingTexture() {
  if (paintingTexSingleton) return paintingTexSingleton;
  const c = document.createElement('canvas');
  c.width = 1536;
  c.height = 768;
  const g = c.getContext('2d');
  const font = '"Kaiti SC", "KaiTi", "Songti SC", serif';
  for (let i = 0; i < 3; i++) {
    const ox = i * 512;
    g.save();
    // 宣纸底与旧痕
    g.fillStyle = '#e9dfc3';
    g.fillRect(ox, 0, 512, 768);
    for (let k = 0; k < 40; k++) {
      g.fillStyle = k % 2 ? 'rgba(120,95,55,0.04)' : 'rgba(255,250,235,0.06)';
      g.fillRect(ox + ((k * 97) % 480), (k * 151) % 740, 60, 24);
    }
    // 水墨远山（只画到上半幅，下半幅留大片白）
    inkMountains(g, ox + 36, 70, 440, 360, i + 2);

    if (i === 0) {
      // 大纲原文：画上的路走到一半就断了，断口处留着一小团墨，像还没想好往哪走
      g.strokeStyle = 'rgba(42,46,48,0.72)';
      g.lineCap = 'round';
      g.lineWidth = 15;
      g.beginPath();
      g.moveTo(ox + 210, 700);
      g.bezierCurveTo(ox + 170, 590, ox + 290, 510, ox + 252, 428);
      g.bezierCurveTo(ox + 236, 395, ox + 258, 378, ox + 264, 358);
      g.stroke();
      g.lineWidth = 7;
      for (let s = 0; s < 12; s++) {
        const sy = 680 - s * 25;
        const sx = 210 + Math.sin(s * 0.7) * 24;
        g.beginPath(); g.moveTo(ox + sx - 16, sy); g.lineTo(ox + sx + 14, sy - 3); g.stroke();
      }
      // 断口那团浓墨
      g.fillStyle = 'rgba(22,26,28,0.88)';
      g.beginPath();
      g.ellipse(ox + 266, 350, 28, 22, 0.4, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(ox + 290, 340, 13, 10, -0.3, 0, Math.PI * 2);
      g.fill();
    } else if (i === 1) {
      // 没画完的小桥与归舟，桥身到河心断了
      g.strokeStyle = 'rgba(50,56,58,0.65)';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(ox + 60, 610);
      g.quadraticCurveTo(ox + 160, 520, ox + 236, 572);
      g.stroke();
      // 右侧只有几道没上墨的铅笔淡稿线
      g.strokeStyle = 'rgba(80,86,86,0.2)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(ox + 250, 570);
      g.quadraticCurveTo(ox + 340, 526, ox + 440, 605);
      g.stroke();
    } else {
      // 旧门前两道人影刚起了几笔，半句没写完
      g.strokeStyle = 'rgba(44,48,50,0.55)';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(ox + 120, 620); g.lineTo(ox + 128, 490); g.lineTo(ox + 210, 472);
      g.stroke();
      g.fillStyle = 'rgba(60,66,68,0.3)';
      g.beginPath(); g.arc(ox + 160, 560, 16, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(ox + 160, 602, 18, 38, 0.05, 0, Math.PI * 2); g.fill();
      g.font = `32px ${font}`;
      g.fillStyle = 'rgba(50,54,56,0.48)';
      g.fillText('归人……', ox + 330, 210);
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  paintingTexSingleton = tex;
  return tex;
}

function PaintingQuads({ quads = [] }) {
  const data = useMemo(() => {
    if (!quads.length) return { geometry: null, tex: null };
    const tex = paintingTexture();
    const geos = quads.map((q) => {
      const g = new THREE.PlaneGeometry(q.w, q.h).toNonIndexed();
      const uv = g.getAttribute('uv');
      const orig = Float32Array.from(uv.array);
      const u0 = (q.variant || 0) / 3;
      const u1 = ((q.variant || 0) + 1) / 3;
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, u0 + orig[k * 2] * (u1 - u0), orig[k * 2 + 1]);
      }
      const m = new THREE.Matrix4().makeRotationY(q.yaw || 0);
      m.setPosition(q.x, q.y, q.z);
      g.applyMatrix4(m);
      return g;
    });
    const geometry = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    return { geometry, tex };
  }, [quads]);
  useEffect(() => () => data.geometry?.dispose(), [data.geometry]);
  if (!data.geometry) return null;
  return (
    <mesh geometry={data.geometry} renderOrder={2}>
      <meshBasicMaterial map={data.tex} toneMapped={false} />
    </mesh>
  );
}

/* ---------------- 工具：岁摊 / 布幌配置 ---------------- */

const BANNER_BY_KIND = { sui: '岁', paper: '信', lantern: '灯', cloth: '布', soup: '汤', basic: '杂' };
const BANNER_CLOTH = ['#6b2e25', '#2f4750', '#6a5432', '#3e4c3b', '#5a3a52'];

function stallBannerItems(stallPlans, stallPlace, base, filterFn, customText = {}) {
  const out = [];
  stallPlans.forEach((p, i) => {
    const kind = p.kind || 'basic';
    if (filterFn && !filterFn(p, i)) return;
    const s = stallPlace(p);
    out.push({
      x: s.x, y: base, z: s.z, yaw: s.yaw, scale: s.scale ?? 1,
      text: customText[i] || BANNER_BY_KIND[kind] || '杂',
      cloth: BANNER_CLOTH[(p.cloth ?? i) % BANNER_CLOTH.length],
    });
  });
  return out;
}

/* ==================== 三张图各自的升级布景 ==================== */

/** 夜路 · 云海边缘 */
export function NightroadDressing({ L, H }) {
  const built = useMemo(() => {
    const base = L.BASE;
    const stones = buildCourtyardStones({
      pads: L.PADS.filter((p) => p.id !== 'pagoda-isle'),
      routes: L.ROUTES,
      edgeOver: H.edgeOver,
      yAt: H.terrainHeight,
      base,
      seed: 29,
    });
    // 南端来路塌石木栅收口（与 nightroadExtra 的 extraCircles 严格一致）
    const southCircles = [
      { x: 12.7, z: 111.15, r: 0.72 },
      { x: 15.1, z: 111.25, r: 0.8 },
      { x: 17.5, z: 111.15, r: 0.72 },
    ];
    const south = buildSouthPassClosure(base, southCircles, H.terrainHeight);

    // 茶寮挑出的「茶」字布幌 + 入口旧木牌旁高挂灯
    const banners = buildStallBanners([
      { x: -5.2, z: 58.8, y: base, yaw: 1.2, scale: 1, text: '茶', cloth: '#3c4e44' },
      { x: 8.8, z: 71.5, y: base, yaw: -0.9, scale: 1, text: '酒', cloth: '#6b3228' },
    ], base);

    // 新加落地火盆旁的暖光（限 6 个进共享光池）
    const brazierLights = L.PROPS.filter((p) => p.id === 'standingBrazier').slice(0, 6).map((p) => ({
      x: p.x, y: base + 0.95, z: p.z, color: '#ff9846', intensity: 4.0, distance: 10,
    }));
    const glowPoints = [];
    const brazierFire = [];
    for (const p of L.PROPS.filter((it) => it.id === 'standingBrazier')) {
      // 火盆火芯一点自发光橙心，让落地火盆夜里更活
      const g = new THREE.IcosahedronGeometry(0.13, 0);
      g.scale(1, 0.75, 1);
      g.translate(p.x, base + 0.52 * (p.scale ?? 0.66) + 0.15, p.z);
      brazierFire.push(coloredGeo(g, '#ff9a3c'));
      glowPoints.push({ x: p.x, y: base + 0.7, z: p.z, r: 0.1, color: '#ff9f4d', phase: p.x, amp: 0.02, haloOnly: true });
    }

    return { stones, south, banners, brazierLights, glowPoints, brazierFire: brazierFire.length ? mergeGeometries(brazierFire, false) : null };
  }, [L, H]);

  useEffect(() => () => built.brazierFire?.dispose(), [built.brazierFire]);

  return (
    <group>
      <StaticGeo geometry={built.stones} castShadow={false} />
      <StaticGeo geometry={built.south.geometry} castShadow={false} />
      <GlowGeo geometry={built.south.lit} />
      <StaticGeo geometry={built.banners.geometry} castShadow={false} />
      <TextAtlasBatch items={built.banners.signs} />
      <WarmLights points={built.brazierLights} />
      {built.brazierFire ? <GlowGeo geometry={built.brazierFire} /> : null}
      <GlowPoints points={built.glowPoints} />
      <TianduPeakVista />
      <Ch5NpcStands mapId="ch5-nightroad" L={L} yAt={H.terrainHeight} />
    </group>
  );
}

/** 岁街 · 无名巷 */
export function MarketADressing({ L, H }) {
  const data = useMemo(() => {
    const base = L.BASE;
    const stones = buildCourtyardStones({
      pads: L.PADS.filter((p) => p.id !== 'pagoda-isle'),
      routes: L.ROUTES,
      edgeOver: H.edgeOver,
      yAt: H.terrainHeight,
      base,
      seed: 37,
    });
    const suiPlaces = L.STALL_PLANS.filter((p) => p.kind === 'sui').map((p) => ({ ...L.stallPlace(p), scale: 1 }));
    const sui = buildSuiDressing(suiPlaces, base, 11);

    // 「晚……」木牌在摊位 18（z=-56 paper）柜面上摆那块特写小木牌
    const paperNear = L.STALL_PLANS.find((p) => p.route === 'main' && p.z === -56) || L.STALL_PLANS[18];
    const wanPlace = { ...L.stallPlace(paperNear), scale: 1 };
    const wan = buildWanTagDetail(wanPlace, base);

    // 无名巷：木牌堆、罐盖线索、空摊等字牌、满地萤火般的散岁
    const emptyPlan = L.STALL_PLANS.find((p) => p.x === 9.8 && p.z === -32.5);
    const emptyPlace = emptyPlan ? { ...L.stallPlace(emptyPlan), scale: 1 } : null;
    const scatterPoints = [];
    for (let i = 0; i < 30; i++) {
      const t = 0.06 + (i / 30) * 0.88;
      const f = routeFrameAt(L.ROUTES.dark, t);
      const off = (((i * 37) % 17) / 17 - 0.5) * (f.half * 1.35);
      scatterPoints.push({
        x: f.x + f.nx * off,
        z: f.z + f.nz * off,
        y: base,
        lift: 0.1 + (i % 4) * 0.05,
        r: 0.045 + (i % 3) * 0.012,
      });
    }
    // 孩子蹲身捡岁处的散岁聚拢（CH5_STORY_SPOTS childTalk 的 npcAnchor 周围）
    const childAnchor = CH5_STORY_SPOTS['ch5-market-a'].childTalk.npcAnchor;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      scatterPoints.push({
        x: childAnchor.x + Math.cos(a) * (0.45 + (i % 2) * 0.25),
        z: childAnchor.z + Math.sin(a) * (0.45 + (i % 2) * 0.25),
        y: base,
        lift: 0.08 + (i % 3) * 0.05,
        r: 0.06,
      });
    }
    const nameless = buildNamelessDressing({
      base,
      tagPiles: [{ x: 8.5, z: -43.5, yaw: 0.5 }, { x: 21.0, z: -17.0, yaw: -0.8 }],
      jarLid: { x: -2.2, z: -4.2, y: base, yaw: 0.6 },
      emptyStall: emptyPlace,
      scatterPoints,
    });

    const banners = buildStallBanners(
      stallBannerItems(L.STALL_PLANS, L.stallPlace, base, (p, i) => i % 4 === 0 || (p.kind === 'sui' && i % 2 === 0)),
      base,
    );

    // 无主之岁环境偶遇点
    const orphanSpot = CH5_STORY_SPOTS['ch5-market-a'].orphanSui;
    const orphan = buildOrphanSui(base, orphanSpot);
    const orphanGlow = [{ x: orphanSpot.x, y: base + 0.24, z: orphanSpot.z, r: 0.13, color: '#ffe0a0', phase: 0, amp: 0.02 }];

    // 月洞门（GLB 走 VendorBatch 实例化）与门柱两侧挂灯
    const gateItems = (L.MOON_GATES || []).map((g) => ({
      id: 'stoneMoonGate', x: g.x, z: g.z, y: H.terrainHeight(g.x, g.z), yaw: g.yaw, scale: g.scale, tint: g.tint,
    }));
    // 摊边油纸伞展示伞（放在摊位 OBB 内部、不占额外碰撞）
    const tableUmbrellas = [];
    [7, 10, 13, 19].forEach((idx, k) => {
      const plan = L.STALL_PLANS[idx];
      if (!plan) return;
      const s = L.stallPlace(plan);
      const lx = k % 2 ? -1.25 : 1.25;
      const wx = s.x + Math.cos(s.yaw) * lx + Math.sin(s.yaw) * (-0.15);
      const wz = s.z - Math.sin(s.yaw) * lx + Math.cos(s.yaw) * (-0.15);
      tableUmbrellas.push({
        id: 'paperUmbrella', x: wx, y: base + 0.3, z: wz, yaw: s.yaw + k * 0.8, scale: 1.55, rz: k % 2 ? -0.18 : 0.18, tint: k % 2 ? '#e0c4a0' : '#ffffff',
      });
    });

    const dressingSigns = [...sui.signs, ...wan.signs, ...nameless.signs, ...banners.signs];
    const vendorItems = [...gateItems, ...tableUmbrellas];
    return { stones, sui, wan, nameless, banners, orphan, orphanGlow, gateItems, tableUmbrellas, dressingSigns, vendorItems };
  }, [L, H]);

  return (
    <group>
      <StaticGeo geometry={data.stones} castShadow={false} />
      <StaticGeo geometry={data.sui.geometry} castShadow={false} />
      <VeilMesh geometry={data.sui.veilGeometry} opacity={0.32} />
      <StaticGeo geometry={data.wan.geometry} castShadow={false} />
      <VeilMesh geometry={data.wan.veilGeometry} opacity={0.24} />
      <StaticGeo geometry={data.nameless.geometry} castShadow={false} />
      <StaticGeo geometry={data.banners.geometry} castShadow={false} />
      <StaticGeo geometry={data.orphan.geometry} castShadow={false} />
      <GlowGeo geometry={data.orphan.lit} />
      <TextAtlasBatch items={data.dressingSigns} />
      <GlowPoints points={[
        ...data.sui.glowPoints, ...data.nameless.glowPoints, ...data.orphanGlow,
      ]} />
      <VendorBatch items={data.vendorItems} yAt={H.terrainHeight} />
      <TianduPeakVista />
      <Ch5NpcStands mapId="ch5-market-a" L={L} yAt={H.terrainHeight} />
    </group>
  );
}

/** 灯街 · 纸街 · 食街 */
export function MarketBDressing({ L, H }) {
  const data = useMemo(() => {
    const base = L.BASE;
    const stones = buildCourtyardStones({
      pads: L.PADS.filter((p) => p.id !== 'pagoda-isle' && p.id !== 'exit-landing'),
      routes: L.ROUTES,
      edgeOver: H.edgeOver,
      yAt: H.terrainHeight,
      base,
      seed: 43,
    });
    const extra = marketBExtra(L.ROUTES);
    const soupPlaces = L.STALL_PLANS.filter((p) => p.kind === 'soup').map((p) => ({ ...L.stallPlace(p), scale: 1 }));
    const cauldrons = L.PROPS.filter((p) => p.id === 'soupCauldron');
    const food = buildFoodDressing({ soupStalls: soupPlaces, greedTables: extra.greedTables, steamCauldrons: cauldrons, base });

    const paperPlans = L.STALL_PLANS.filter((p) => p.kind === 'paper');
    const paperPlaces = paperPlans.map((p) => ({ ...L.stallPlace(p), scale: 1 }));
    const paintingPlan = L.STALL_PLANS.find((p) => p.route === 'main' && p.z === 28) || paperPlans[0];
    const paintingPlace = { ...L.stallPlace(paintingPlan), scale: 1 };
    const paper = buildPaperDressing(paperPlaces.filter((_, i) => i % 2 === 0), paintingPlace, base);

    const dream = buildDreamLampDressing(L.VIEW_STALL, base);
    const posts = buildPalaceLanternPosts(extra.lanternPostSpots, base);
    const banners = buildStallBanners(
      stallBannerItems(L.STALL_PLANS, L.stallPlace, base, (p, i) => (i % 5 === 1) || p.z === 68 || p.z === 50),
      base,
    );
    const warmLights = [...food.warmLights, ...posts.warmLights].slice(0, 10);

    const dressingSigns = [...food.signs, ...paper.signs, ...dream.signs, ...banners.signs];
    return { stones, food, paper, dream, posts, banners, warmLights, dressingSigns };
  }, [L, H]);

  return (
    <group>
      <StaticGeo geometry={data.stones} castShadow={false} />
      <StaticGeo geometry={data.food.solid} castShadow={false} />
      <GlowGeo geometry={data.food.lit} />
      {data.food.steamPoints.map((s, i) => (
        <Steam key={i} x={s.x} y={s.y} z={s.z} count={s.count} rise={s.rise} spread={s.spread} size={s.size} />
      ))}
      <StaticGeo geometry={data.paper.solid} castShadow={false} />
      <PaintingQuads quads={data.paper.paintingQuads} />
      <StaticGeo geometry={data.dream.solid} castShadow={false} />
      <GlowGeo geometry={data.dream.lit} />
      <StaticGeo geometry={data.posts.solid} castShadow={false} />
      <GlowGeo geometry={data.posts.lit} />
      <StaticGeo geometry={data.banners.geometry} castShadow={false} />
      <TextAtlasBatch items={data.dressingSigns} />
      <GlowPoints points={data.dream.glowPoints} />
      <VendorBatch items={data.paper.scrollItems} yAt={H.terrainHeight} />
      <WarmLights points={data.warmLights} />
      <TianduPeakVista />
      <Ch5NpcStands mapId="ch5-market-b" L={L} yAt={H.terrainHeight} />
    </group>
  );
}
