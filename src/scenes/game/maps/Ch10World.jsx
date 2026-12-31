/**
 * 第十章两张地图共享 3D 舞台与独立 DOM 导演/HUD。
 * - 建筑、地府魔门、石栏、石灯、井亭、牌坊、古碑全部使用 Polyfork CC BY 4.0 模型与本章 Blender 阴刻古碑（不再用灰盒手搓）；
 * - 演出逻辑仍只读 `ch10Rt`（立绘卡移动/渐隐、金锁崩断、血潮涨跌、门隙撕裂、古约金字亮起等），无路线内 Boss 血条战；
 * - 立绘卡贴地走 `ch10StageGroundY`（晚宁从血海经引魂石桥回城时踩在桥面上）；
 * - DOM HUD 走独立 createRoot，不动 GameHud.jsx。
 */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { standTextureUrl } from '../story/thumbAssetUrls';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { publicUrl } from '../../../lib/publicUrl';
import { interact } from '../story/chapter1';
import { LINKS } from './links';
import MapGate from './MapGate';
import { loadCh10Module } from '../story/ch10Bridge';
import Ch10EndingCurtain from '../story/Ch10EndingCurtain';
import { ch10Rt } from '../story/ch10RuntimeData';
import { FxLight } from '../fx/FxLight';
import FarPeaks from './kit/FarPeaks';
import { Ch10Pack, GlbObject, ChainRun, Ch10Tex, HalfSewnCloth, GroundSealCircle } from './ch10SceneryKit';
import {
  GATE_PACK_ITEMS, WELL_PACK_ITEMS, GATE_LAMP_POS, WELL_LAMP_POS,
  GATE_BRIDGE, ch10BridgeDeckY, ch10StageGroundY, GATE_UNDERWORLD,
  GATE_FIRE_BRAZIERS, GATE_RUNE_PORTALS, GATE_CHAIN_RUNS, GATE_CHAIN_ANCHORS,
  WELL_MAIN_STELE, WELL_SIDE_STELES, WELL_ARRAY_CENTER, WELL_ARRAY_STELE,
} from './ch10SceneData';

function measureTrim(img) {
  if (!img || typeof document === 'undefined') return { topFrac: 0.04, bottomFrac: 0.04 };
  try {
    const c = document.createElement('canvas');
    const w = 64, h = Math.max(16, Math.round(64 * (img.height / img.width)));
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    let top = 0, bot = h - 1;
    for (let y = 0; y < h; y++) {
      let ok = false;
      for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 30) { ok = true; break; }
      if (ok) { top = y; break; }
    }
    for (let y = h - 1; y >= 0; y--) {
      let ok = false;
      for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 30) { ok = true; break; }
      if (ok) { bot = y; break; }
    }
    return { topFrac: top / h, bottomFrac: (h - 1 - bot) / h };
  } catch (_) {
    return { topFrac: 0.04, bottomFrac: 0.04 };
  }
}

function StandCard({ url, role, terrainHeight, height = 1.7, opacityFn }) {
  const map = useTexture(standTextureUrl(publicUrl(url)));
  useEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
  }, [map]);
  const trim = useMemo(() => measureTrim(map.image), [map]);
  const group = useRef();
  const card = useRef();
  const mat = useMemo(() => new THREE.MeshStandardMaterial({
    map, transparent: true, alphaTest: 0.12, roughness: 0.94, metalness: 0,
    emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.24,
    depthWrite: true, side: THREE.DoubleSide, color: '#ffffff',
  }), [map]);

  useFrame(({ camera }) => {
    if (!group.current || !card.current) return;
    const p = ch10Rt.positions[role];
    if (!p || p.hidden || p.map !== ch10Rt.activeMap) { group.current.visible = false; return; }
    const op = opacityFn ? opacityFn() : 1;
    group.current.visible = op > 0.03;
    if (!group.current.visible) return;
    p.x += (p.tx - p.x) * 0.09;
    p.z += (p.tz - p.z) * 0.09;
    const gy = ch10StageGroundY(p.x, p.z, terrainHeight);
    group.current.position.set(p.x, gy, p.z);
    const aspect = map.image?.width && map.image?.height ? map.image.width / map.image.height : 0.56;
    const visFrac = Math.max(0.4, 1 - trim.topFrac - trim.bottomFrac);
    const planeH = height / visFrac;
    card.current.scale.set(planeH * aspect, planeH, 1);
    card.current.position.y = planeH * (0.5 - trim.bottomFrac);
    // 立绘卡略微偏向玩家与镜头连线方向，避免纯侧脸纸片
    card.current.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
    mat.opacity = op;
    mat.depthWrite = op > 0.6;
    // 暗灾场景立绘随环境压暗染暗红，黎明回暖，不再像自发光贴纸
    const w = ch10Rt.dawnWarmth;
    mat.emissiveIntensity = 0.24 + w * 0.1;
  });

  return (
    <group ref={group} visible={false}>
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.38, 24]} />
        <meshBasicMaterial color="#090b12" transparent opacity={0.36} depthWrite={false} />
      </mesh>
      <mesh ref={card} material={mat}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </group>
  );
}

/** 引魂石灯（真 GLB 石灯 + 灯室魂火灯芯 + 柔光晕 + 点光，随 lampsLit 亮灭） */
function StoneLantern3D({ pos, index }) {
  const core = useRef();
  const halo = useRef();
  const light = useRef();
  const glowTex = Ch10Tex.useSoftGlowTexture();
  const matCore = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffe2a6', transparent: true, opacity: 0.95, toneMapped: false }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const k = ch10Rt.lampsLit[index] ?? 1;
    const flick = 0.9 + 0.1 * Math.sin(t * 9.3 + index * 3.1) + 0.06 * Math.sin(t * 23.1 + index);
    if (core.current) {
      core.current.material.opacity = Math.min(1, (0.05 + k * 0.95) * flick);
      const s = 0.24 + k * 0.08 * flick;
      core.current.scale.set(s, s * 1.35, s);
    }
    if (halo.current) {
      halo.current.material.opacity = k * 0.5 * flick;
      const hs = 1.7 + k * 0.9 * flick;
      halo.current.scale.set(hs, hs, 1);
    }
    if (light.current) light.current.intensity = 0.06 + k * 2.4 * flick;
  });
  // stoneLantern 原高 1.4 * scale 1.95 = 2.73，灯室中心约在高度 0.68 比例处
  const scale = 1.95;
  const coreY = 1.4 * scale * 0.66;
  return (
    <group position={pos}>
      <GlbObject model="stoneLantern" scale={scale} tint="#c4ccd8" />
      <mesh ref={core} position={[0, coreY, 0]} material={matCore}>
        <sphereGeometry args={[1, 12, 10]} />
      </mesh>
      <sprite ref={halo} position={[0, coreY, 0]}>
        <spriteMaterial map={glowTex} color="#ffcc73" transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <FxLight ref={light} color="#ffcb74" intensity={2.0} distance={11} decay={2} position={[0, coreY + 0.2, 0]} />
    </group>
  );
}

/** 魔爪火盆：GLB 火盆（含 breath-glow 材质自发光）+ 火舌 + 摇曳点光 */
function DemonBrazier({ pos, scale = 2.3, dark = 0 }) {
  const flame = useRef();
  const glow = useRef();
  const light = useRef();
  const matsRef = useRef(null);
  const glowTex = Ch10Tex.useSoftGlowTexture();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const flick = 0.86 + 0.12 * Math.sin(t * 13.7 + pos[0]) + 0.08 * Math.sin(t * 29.3);
    const emberMats = matsRef.current?.materials || {};
    for (const key of Object.keys(emberMats)) {
      const m = emberMats[key];
      if (m.emissive && m.emissive.r > 0.1) m.emissiveIntensity = (1.4 + dark * 1.2) * flick;
    }
    if (flame.current) {
      flame.current.scale.set(0.34 * scale * flick, 0.68 * scale * flick * (1 + 0.08 * Math.sin(t * 21)), 0.34 * scale * flick);
      flame.current.rotation.y = t * 2.4;
    }
    if (glow.current) glow.current.material.opacity = 0.32 * flick;
    if (light.current) light.current.intensity = (2.2 + dark * 2.0) * flick;
  });
  const bowlY = 1.12 * scale;
  return (
    <group position={pos}>
      <GlbObject
        model="fireBrazier"
        scale={scale}
        tint="#7d838e"
        onReady={(info) => { matsRef.current = info; }}
      />
      <mesh ref={flame} position={[0, bowlY + 0.25 * scale, 0]}>
        <coneGeometry args={[1, 1.8, 7]} />
        <meshBasicMaterial color="#ff7a33" transparent opacity={0.86} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <sprite ref={glow} position={[0, bowlY + 0.3 * scale, 0]} scale={[4.2, 4.2, 1]}>
        <spriteMaterial map={glowTex} color="#ff5526" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <FxLight ref={light} color="#ff6b32" intensity={2.6} distance={16 * (scale / 2.3)} decay={2} position={[0, bowlY + 1.0, 0]} />
    </group>
  );
}

/** 锯齿闪电束（每次雷闪生成新的分叉折线带，不再是圆筒） */
function LightningBolt({ position, width = 0.7, height = 28, color = '#e8f2ff' }) {
  const meshRef = useRef();
  const geoRef = useRef();
  const lastFlash = useRef(-1);
  const rebuild = () => {
    const pts = [];
    const N = 18;
    let ox = 0, oz = 0;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      if (i > 0 && i < N) { ox += (Math.random() - 0.5) * 1.9; oz += (Math.random() - 0.5) * 0.9; }
      else { ox = 0; oz = 0; }
      pts.push([ox * (1 - t * 0.4), -t * height, oz]);
    }
    const pos = [];
    for (let i = 0; i < N; i++) {
      const [x0, y0, z0] = pts[i];
      const [x1, y1, z1] = pts[i + 1];
      const w0 = width * (1 - (i / N) * 0.5);
      const w1 = width * (1 - ((i + 1) / N) * 0.5);
      pos.push(x0 - w0, y0, z0, x0 + w0, y0, z0, x1 - w1, y1, z1);
      pos.push(x0 + w0, y0, z0, x1 + w1, y1, z1, x1 - w1, y1, z1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  };
  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const vis = ch10Rt.flashT > 0.08;
    meshRef.current.visible = vis;
    if (vis) {
      const key = Math.floor(clock.elapsedTime * 24);
      if (key !== lastFlash.current) {
        lastFlash.current = key;
        const old = geoRef.current;
        geoRef.current = rebuild();
        meshRef.current.geometry = geoRef.current;
        old?.dispose();
      }
      meshRef.current.material.opacity = 0.55 + 0.4 * Math.random();
    }
  });
  useEffect(() => () => geoRef.current?.dispose(), []);
  return (
    <mesh ref={meshRef} visible={false} position={position}>
      <planeGeometry args={[0.01, 0.01]} />
      <meshBasicMaterial color={color} transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

/** 地府之门魔门主件：独立 GLB（保留 ember 红缝材质），带震动与撕裂崩裂姿态 */
function UnderworldGateMain() {
  const group = useRef();
  const matsRef = useRef({});
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (group.current) {
      const rift = ch10Rt.gateRift;
      // 门隙震荡：平时极轻微低沉震动，撕裂时剧烈震动并整体微后仰、下沉，像被地底巨力轰塌
      const shake = 0.012 + rift * 0.11;
      group.current.position.x = GATE_UNDERWORLD.x + Math.sin(t * 47) * shake;
      group.current.position.y = GATE_UNDERWORLD.y - rift * 1.35 + Math.sin(t * 61) * shake * 0.4;
      group.current.rotation.x = -rift * 0.14 + Math.sin(t * 33) * shake * 0.15;
    }
    const mats = matsRef.current || {};
    const ember = mats['ember'];
    if (ember) {
      // 纯正赤红门缝，低绿蓝比，防止高 emissive 强度经色调映射后过曝成白粉激光
      ember.emissive.setRGB(1.0, 0.07, 0.035);
      ember.emissiveIntensity = (0.85 + ch10Rt.gateRift * 1.4) * (0.88 + 0.12 * Math.sin(t * 5.3));
    }
  });
  return (
    <GlbObject
      groupRef={group}
      model="underworldGate"
      position={[GATE_UNDERWORLD.x, GATE_UNDERWORLD.y, GATE_UNDERWORLD.z]}
      rotation={[0, 0, 0]}
      scale={[GATE_UNDERWORLD.scaleXZ, GATE_UNDERWORLD.scaleY, GATE_UNDERWORLD.scaleZ]}
      onReady={(info) => { matsRef.current = info.materials; }}
    />
  );
}

/** 地面石板网格（带错缝青石板纹理 + 顶点色染潮气，支持外圈自然下陷成深渊盆地） */
const _ch10GroundCache = new WeakMap();

function buildCh10TexturedGroundGeometry(terrainHeight, half, seg) {
  let bySeg = _ch10GroundCache.get(terrainHeight);
  if (!bySeg) { bySeg = new Map(); _ch10GroundCache.set(terrainHeight, bySeg); }
  const key = `${half}:${seg}`;
  const hit = bySeg.get(key);
  if (hit) return hit;
  const g = buildCh10TexturedGroundUncached(terrainHeight, half, seg);
  bySeg.set(key, g);
  return g;
}

function buildCh10TexturedGroundUncached(terrainHeight, half, seg) {
    const pos = new Float32Array((seg + 1) * (seg + 1) * 3);
    const col = new Float32Array((seg + 1) * (seg + 1) * 3);
    const uvs = new Float32Array((seg + 1) * (seg + 1) * 2);
    let k = 0, ku = 0;
    for (let iz = 0; iz <= seg; iz++) {
      for (let ix = 0; ix <= seg; ix++) {
        const x = -half + (2 * half * ix) / seg;
        const z = -half + (2 * half * iz) / seg;
        pos[k] = x; pos[k + 1] = terrainHeight(x, z); pos[k + 2] = z;
        uvs[ku] = ix / seg; uvs[ku + 1] = iz / seg; ku += 2;
        const n = 0.5 + 0.5 * Math.sin(x * 0.31 + z * 0.17) * Math.cos(z * 0.23 - x * 0.11);
        const shade = 0.78 + n * 0.24;
        col[k] = shade; col[k + 1] = shade; col[k + 2] = shade * 1.02;
        k += 3;
      }
    }
    const idx = [];
    for (let iz = 0; iz < seg; iz++) {
      for (let ix = 0; ix < seg; ix++) {
        const i0 = iz * (seg + 1) + ix, i1 = i0 + 1, i2 = i0 + (seg + 1), i3 = i2 + 1;
        idx.push(i0, i2, i1, i1, i2, i3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

function TexturedGround({ terrainHeight, half, kind, seg = 120 }) {
  const map = Ch10Tex.useStoneFloorTexture(kind);
  const geo = useMemo(() => buildCh10TexturedGroundGeometry(terrainHeight, half, seg), [terrainHeight, half, seg]);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial map={map} vertexColors roughness={0.86} metalness={0.05} />
    </mesh>
  );
}

/** 引魂古石拱桥（桥面高度严格等于 ch10BridgeDeckY 拱曲线，两侧石栏望柱同步贴拱） */
function SoulBridge() {
  const map = Ch10Tex.useStoneFloorTexture('gate');
  const { deckGeo, segBoxes } = useMemo(() => {
    const { x0, x1, z0, z1 } = GATE_BRIDGE;
    const N = 48;
    const w = x1 - x0;
    const deckPos = [], deckUv = [], deckIdx = [];
    for (let i = 0; i <= N; i++) {
      const z = z1 + (z0 - z1) * (i / N);
      const y = ch10BridgeDeckY(z);
      deckPos.push(x0, y, z, x1, y, z);
      deckUv.push(0, i / N, 1, i / N);
      if (i < N) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        deckIdx.push(a, c, b, b, c, d);
      }
    }
    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(deckUv, 2));
    deckGeo.setIndex(deckIdx);
    deckGeo.computeVertexNormals();

    // 分段石构件：[x, yCenter, zCenter, sx, sy, sz, rx]，每段严格贴合拱面切线斜率
    const segBoxes = [];
    const pushSpan = (sideX, za, zb, height, thickness, liftY) => {
      const ya = ch10BridgeDeckY(za), yb = ch10BridgeDeckY(zb);
      const yc = (ya + yb) * 0.5 + liftY;
      const dz = za - zb; // >0
      const dy = ya - yb;
      const len = Math.hypot(dz, dy) + 0.04;
      // 绕 X 旋转使局部 Z 沿坡面（z 减小对应 y 变化 dy）：rx = atan2(dy, dz)
      const rx = Math.atan2(dy, dz);
      segBoxes.push([sideX, yc, (za + zb) * 0.5, thickness, height, len, rx]);
    };
    // 桥下拱腹连续厚板（两侧边沿与板底）
    for (let s = 0; s < 24; s++) {
      const za = z1 + (z0 - z1) * (s / 24);
      const zb = z1 + (z0 - z1) * ((s + 1) / 24);
      const ya = ch10BridgeDeckY(za), yb = ch10BridgeDeckY(zb);
      const dz = za - zb, dy = ya - yb;
      const len = Math.hypot(dz, dy) + 0.05;
      segBoxes.push([2.0, (ya + yb) * 0.5 - 0.2, (za + zb) * 0.5, w + 0.3, 0.36, len, Math.atan2(dy, dz)]);
    }
    // 两侧石栏横板与方望柱（留两处残断缺口显古桥沧桑）
    for (const sideX of [x0 - 0.12, x1 + 0.12]) {
      for (let s = 0; s < 24; s++) {
        const broken = (sideX > 2 && (s === 12 || s === 13)) || (sideX < 2 && s === 6);
        if (broken) continue;
        const za = z1 + (z0 - z1) * (s / 24);
        const zb = z1 + (z0 - z1) * ((s + 1) / 24);
        pushSpan(sideX, za, zb, 0.3, 0.2, 0.62);
      }
      for (let p = 0; p <= 16; p++) {
        if ((sideX > 2 && (p === 8 || p === 9)) || (sideX < 2 && p === 5)) continue;
        const zp = z1 + (z0 - z1) * (p / 16);
        const yp = ch10BridgeDeckY(zp);
        segBoxes.push([sideX, yp + 0.46, zp, 0.28, 0.92, 0.28, 0]);
      }
    }
    return { deckGeo, segBoxes };
  }, []);

  const floorMap = useMemo(() => {
    const t = map.clone();
    t.needsUpdate = true;
    t.repeat.set(1.2, 4);
    return t;
  }, [map]);

  return (
    <group>
      <mesh geometry={deckGeo} receiveShadow>
        <meshStandardMaterial map={floorMap} color="#e8edf5" roughness={0.82} side={THREE.DoubleSide} />
      </mesh>
      {segBoxes.map(([x, y, z, sx, sy, sz, rx], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[rx, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[sx, sy, sz]} />
          <meshStandardMaterial map={floorMap} color="#d2dae6" roughness={0.88} />
        </mesh>
      ))}
    </group>
  );
}

/** 白岑仙界金令柔光柱（顶部亮底渐隐 + 地面金色法阵） */
function BaienPillar() {
  const ref = useRef();
  const sealRef = useRef();
  const glowTex = Ch10Tex.useSoftGlowTexture();
  const sealTex = Ch10Tex.useSealCircleTexture();
  useFrame(({ clock }) => {
    const b = ch10Rt.baienPillar;
    if (ref.current) {
      ref.current.visible = b > 0.02;
      ref.current.material.opacity = b * (0.2 + 0.05 * Math.sin(clock.elapsedTime * 3));
      ref.current.rotation.y = clock.elapsedTime * 0.2;
    }
    if (sealRef.current) {
      sealRef.current.visible = b > 0.02;
      sealRef.current.material.opacity = b * 0.75;
      sealRef.current.rotation.z = clock.elapsedTime * 0.35;
    }
  });
  return (
    <group position={[-2, 0, -17]}>
      <mesh ref={ref} visible={false} position={[0, 14, 0]}>
        <cylinderGeometry args={[1.8, 4.2, 30, 32, 1, true]} />
        <meshBasicMaterial map={glowTex} color="#ffe6a3" transparent opacity={0.2} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={sealRef} visible={false} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[9, 9]} />
        <meshBasicMaterial map={sealTex} color="#ffe29a" transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** 引魂残魂（柔光渐隐人形剪影，不再是胶囊圆球） */
function useSoulTexture() {
  return useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 20, 0, 250);
    g.addColorStop(0, 'rgba(255,244,214,0.95)');
    g.addColorStop(0.45, 'rgba(255,232,190,0.72)');
    g.addColorStop(0.8, 'rgba(255,220,170,0.25)');
    g.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(64, 42, 20, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(38, 70); ctx.quadraticCurveTo(64, 58, 90, 70);
    ctx.bezierCurveTo(104, 118, 98, 182, 110, 248);
    ctx.lineTo(18, 248);
    ctx.bezierCurveTo(30, 182, 24, 118, 38, 70);
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

function SoulWisps({ terrainHeight }) {
  const tex = useSoulTexture();
  const refs = useRef([]);
  useFrame(() => {
    for (let i = 0; i < 6; i++) {
      const g = refs.current[i];
      if (!g) continue;
      const active = i < Math.round(ch10Rt.soulsTarget);
      g.visible = active && ch10Rt.soulsRise < 0.98;
      if (!g.visible) continue;
      const rise = ch10Rt.soulsRise;
      // 残魂从引魂桥列队出发向天光里走去
      const x = 2.0 + (i % 2 ? 1.1 : -1.1) * (1 + i * 0.18) + rise * 3.5;
      const z = -22.5 - i * 1.9 - rise * 8;
      const y = ch10StageGroundY(x, z, terrainHeight) + rise * 3.2;
      g.position.set(x, y, z);
      const op = 0.55 * (1 - rise) * (ch10Rt.dawnWarmth * 0.5 + 0.5);
      g.children[0].material.opacity = op;
    }
  });
  if (!tex) return null;
  return (
    <group>
      {Array.from({ length: 6 }, (_, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }} visible={false}>
          <mesh position={[0, 0.9, 0]}>
            <planeGeometry args={[0.9, 1.8]} />
            <meshBasicMaterial map={tex} transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function GateStageScenery({ terrainHeight }) {
  const tideRef = useRef();
  const tide2Ref = useRef();
  const riftRef = useRef();
  const riftGlowRef = useRef();
  const tideFallL = useRef();
  const tideFallR = useRef();
  const bindSealWrap = useRef();
  const pulseRingRef = useRef();
  const clothRef = useRef();
  const bloodTex = Ch10Tex.useBloodTexture();
  const gateFloorTex = Ch10Tex.useStoneFloorTexture('gate');
  const riftTex = Ch10Tex.useRiftSlitTexture();
  const sealTex = Ch10Tex.useSealCircleTexture();
  const glowTex = Ch10Tex.useSoftGlowTexture();

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const ease = 0.07;
    ch10Rt.qingwuOpacity += (ch10Rt.qingwuTargetOpacity - ch10Rt.qingwuOpacity) * ease;
    ch10Rt.wanshuBound += (ch10Rt.wanshuTargetBound - ch10Rt.wanshuBound) * ease;
    for (let i = 0; i < 4; i++) ch10Rt.lampsLit[i] += ((ch10Rt.lampsTarget[i] ?? 1) - ch10Rt.lampsLit[i]) * ease;
    ch10Rt.bloodTideY += (ch10Rt.bloodTideTargetY - ch10Rt.bloodTideY) * ease;
    ch10Rt.gateRift += (ch10Rt.gateRiftTarget - ch10Rt.gateRift) * ease;
    ch10Rt.sealChains += (ch10Rt.sealChainsTarget - ch10Rt.sealChains) * ease;
    ch10Rt.baienPillar += (ch10Rt.baienPillarTarget - ch10Rt.baienPillar) * ease;
    ch10Rt.darkness += (ch10Rt.darknessTarget - ch10Rt.darkness) * ease;
    ch10Rt.dawnWarmth += (ch10Rt.dawnWarmthTarget - ch10Rt.dawnWarmth) * ease;

    if (bloodTex) {
      bloodTex.offset.x = t * 0.022;
      bloodTex.offset.y = Math.sin(t * 0.2) * 0.08 - t * 0.016;
    }
    if (tideRef.current) {
      tideRef.current.position.y = ch10Rt.bloodTideY;
      tideRef.current.material.emissiveIntensity = 0.95 + ch10Rt.darkness * 0.9 + ch10Rt.gateRift * 0.5;
    }
    if (tide2Ref.current) {
      tide2Ref.current.position.y = ch10Rt.bloodTideY + 0.06;
      tide2Ref.current.rotation.z = t * 0.035;
    }
    // 梭形裂隙光幕：宽度与亮度随 gateRift 暴涨
    if (riftRef.current) {
      const r = ch10Rt.gateRift;
      const w = 2.4 + r * 14.5;
      const h = 11.5 + r * 8.2;
      riftRef.current.scale.set(w, h, 1);
      riftRef.current.material.opacity = r <= 0.45 ? r * 0.25 : 0.18 + (r - 0.45) * 1.45;
    }
    if (riftGlowRef.current) {
      const r = ch10Rt.gateRift;
      riftGlowRef.current.scale.set(18 + r * 44, 22 + r * 22, 1);
      riftGlowRef.current.material.opacity = 0.16 + r * 0.32;
    }
    // 两侧黑红潮瀑倾泻
    for (const [ref, phase] of [[tideFallL, 0], [tideFallR, 1.7]]) {
      if (ref.current) {
        const r = ch10Rt.gateRift;
        ref.current.visible = r > 0.45;
        ref.current.material.opacity = Math.max(0, (r - 0.45) * 1.3) * 0.75;
        ref.current.position.y = 6.5 - ((t * 4.5 + phase) % 1.2);
      }
    }
    if (bindSealWrap.current) {
      bindSealWrap.current.visible = ch10Rt.wanshuBound > 0.03;
      bindSealWrap.current.rotation.z = t * 0.45;
      bindSealWrap.current.material.opacity = ch10Rt.wanshuBound * 0.85;
    }
    if (pulseRingRef.current) {
      const on = ch10Rt.pulseT > 0.01 || ch10Rt.flashT > 0.05;
      pulseRingRef.current.visible = on;
      if (on) {
        const u = ch10Rt.pulseT > 0.01 ? 1 - ch10Rt.pulseT / 0.9 : 0.4;
        const s = 3 + u * 12;
        pulseRingRef.current.scale.set(s, s, 1);
        pulseRingRef.current.material.opacity = Math.max(0, (1 - u) * 0.65);
      }
    }
    if (clothRef.current) clothRef.current.visible = ch10Rt.leftClothVisible;
  });

  // 魔门高台（桥面延伸到台沿 z=-32.2，高台顶 -0.55 承托巨门底座）
  const platformCenterZ = (-32.2 + -39.5) * 0.5;
  const platformDepth = -32.2 - (-39.5);

  return (
    <group>
      {/* 深渊底盘（黑曜湿岩色） */}
      <mesh position={[2, -3.35, -31]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[90, 24]} />
        <meshStandardMaterial color="#161019" roughness={0.95} />
      </mesh>
      {/* 翻涌血海潮面（双层纹理） */}
      <mesh ref={tideRef} position={[2, -2.4, -31]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[86, 22]} />
        <meshStandardMaterial map={bloodTex} color="#c22c40" emissive="#8a1224" emissiveMap={bloodTex} emissiveIntensity={0.6} roughness={0.28} metalness={0.18} transparent opacity={0.92} />
      </mesh>
      <mesh ref={tide2Ref} position={[2, -2.34, -31]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[80, 20]} />
        <meshBasicMaterial map={bloodTex} color="#ff5a52" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>

      {/* 魔门高台（石砌厚台承托魔门，顶面高度 -0.55 与桥面北端齐平） */}
      <mesh position={[2, GATE_BRIDGE.yGate - 1.6, platformCenterZ]} receiveShadow castShadow>
        <boxGeometry args={[19, 3.2, platformDepth]} />
        <meshStandardMaterial color="#4f5663" roughness={0.9} />
      </mesh>
      <mesh position={[2, GATE_BRIDGE.yGate - 0.03, platformCenterZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[19, platformDepth]} />
        <meshStandardMaterial map={gateFloorTex} color="#8d96a3" roughness={0.86} />
      </mesh>

      {/* 引魂石桥（晚宁从血海/魔门方向走回城台的唯一窄石阶） */}
      <SoulBridge />

      {/* 荒古符文巨石阵双门框拱卫魔门 */}
      {GATE_RUNE_PORTALS.map((p, i) => (
        <GlbObject key={`rp-${i}`} model="runePortal" position={[p.x, p.y, p.z]} rotation={[0, p.yaw, 0]} scale={p.scale} tint="#7e8a99" />
      ))}

      {/* 魔门正体（黑石恶魔骸骨拱圈 + 自发光门缝） */}
      <UnderworldGateMain />

      {/* 两根黑曜石镇门锁柱（承六道上古仙锁金链） */}
      {GATE_CHAIN_ANCHORS.map((p, i) => (
        <GlbObject key={`anchor-${i}`} model="obsidianFang" position={[p.x, GATE_BRIDGE.yGate - 0.2, p.z]} scale={[2.3, 4.7, 2.6]} tint="#aeb8c8" />
      ))}

      {/* 六道鎏金仙锁链（链环实体模型，按 sealChains 逐根崩断坠落） */}
      {GATE_CHAIN_RUNS.map((run, i) => (
        <ChainRun key={`cr-${i}`} run={run} index={i} />
      ))}

      {/* 梭形分叉深渊裂隙光幕 + 外圈血光晕（叠加在魔门正上方，gateRift 暴涨成巨口） */}
      <sprite ref={riftGlowRef} position={[2, 8.5, -33.6]} scale={[20, 20, 1]}>
        <spriteMaterial map={glowTex} color="#d51f3a" transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <mesh ref={riftRef} position={[2, 7.6, -32.34]} renderOrder={5}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={riftTex} color="#ff7d64" transparent opacity={0.55} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>

      {/* 潮瀑倾泻两条（撕裂高潮时自上方裂口泻下） */}
      {[[-3.5, tideFallL], [7.5, tideFallR]].map(([x, ref], i) => (
        <mesh key={`fall-${i}`} ref={ref} visible={false} position={[x, 7, -30.8]} rotation={[0.12, 0, i ? -0.06 : 0.06]}>
          <planeGeometry args={[3.4, 16]} />
          <meshBasicMaterial map={bloodTex} color="#ff3b46" transparent opacity={0.5} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}

      {/* 四座鬼爪火盆（GLB 魔爪石座 + 动态火舌与火光） */}
      {GATE_FIRE_BRAZIERS.map((b, i) => (
        <DemonBrazier key={`fb-${i}`} pos={[b.x, b.y, b.z]} scale={b.scale} />
      ))}

      {/* 西北来城门楼前的一对静态鬼爪火盆与城台石灯 */}
      <DemonBrazier pos={[-12.9, -0.6, -22.6]} scale={1.45} />
      <DemonBrazier pos={[-24.8, -0.6, -21.8]} scale={1.45} />

      {/* 守门台：晚姝脚下贴地青石坛 + 旋转红色封印法阵（wanshuBound 归零时消散） */}
      <group position={[-15.5, 0, -19.8]}>
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[3.2, 8]} />
          <meshStandardMaterial color="#737d8a" roughness={0.88} />
        </mesh>
        <mesh ref={bindSealWrap} position={[0, 0.06, -0.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[5.4, 5.4]} />
          <meshBasicMaterial map={sealTex} color="#ff3b4f" transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      </group>

      {/* 静态摆件合批（石栏、城门楼、城墙角楼汉阙、石兽、殿宇、石灯底座外的树石魔晶战幡等） */}
      <Ch10Pack items={GATE_PACK_ITEMS} groundY={terrainHeight} />

      {/* 四盏引魂石灯（真石灯 GLB + 魂火灯芯） */}
      {GATE_LAMP_POS.map(([x, z], i) => (
        <StoneLantern3D key={`lamp-${i}`} pos={[x, terrainHeight(x, z), z]} index={i} />
      ))}

      {/* 深渊断崖唇边（深色湿润玄武岩断面，让栏外即深渊一眼可辨） */}
      {[[-26.4, -0.6], [4.6, 26.4]].map(([xa, xb], i) => (
        <mesh key={`cliff-${i}`} position={[(xa + xb) * 0.5, 0.035, -21.62]} receiveShadow>
          <boxGeometry args={[xb - xa, 0.16, 0.95]} />
          <meshStandardMaterial color="#2c323e" roughness={0.92} />
        </mesh>
      ))}

      {/* 石栏上只缝了一半的旧衣裳（栏杆顶高约 1.22m） */}
      <group ref={clothRef} visible={false}>
        <HalfSewnCloth position={[-4.6, 1.24, -20.92]} />
      </group>

      {/* 白岑光柱、雷罚锯齿闪电、引魂残魂 */}
      <BaienPillar />
      <LightningBolt position={[-1, 28, -17]} width={0.65} height={28} color="#eef4ff" />
      <LightningBolt position={[2.5, 28, -13]} width={0.45} height={28} color="#ffe6b8" />
      <SoulWisps terrainHeight={terrainHeight} />

      {/* 轻交互点击反馈光环（金色法阵环代替裸圆环） */}
      <mesh ref={pulseRingRef} visible={false} rotation={[-Math.PI / 2, 0, 0]} position={[2, 0.12, -12]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={sealTex} color="#aef4ff" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>

      {/* 环境氛围光（深渊暗红反光 + 来城暖灯 + 冷月补光） */}
      <FxLight color="#d82842" intensity={3.2} distance={42} decay={2} position={[2, 5, -28]} />
      <FxLight color="#ff8a4a" intensity={2.0} distance={26} decay={2} position={[2, 2, -22]} />
      <FxLight color="#ffd58a" intensity={1.8} distance={22} decay={2} position={[-16, 4, -18]} />

      {/* 五位角色立绘卡（小武是 3D 玩家模型，由 chapter10 站位与朝向驱动） */}
      <Suspense fallback={null}>
        <StandCard url="/portraits/qingwu/qingwu-stand.png" role="qingwu" terrainHeight={terrainHeight} height={1.62} opacityFn={() => ch10Rt.qingwuOpacity} />
        <StandCard url="/portraits/luchan/luchan-stand.png" role="luchen" terrainHeight={terrainHeight} height={1.78} />
        <StandCard url="/portraits/wanshu/wanshu-stand.png" role="wanshu" terrainHeight={terrainHeight} height={1.72} />
        <StandCard url="/portraits/wanning/wanning-stand.png" role="wanning" terrainHeight={terrainHeight} height={1.68} />
        <StandCard url="/portraits/xie/xie-stand.png" role="xie" terrainHeight={terrainHeight} height={1.76} />
      </Suspense>
    </group>
  );
}

/** 天都观山门旧阵阵眼碑（带雷罚闪光联动）与古约主碑（glyphInlay 金字亮起） */
function WellHeroSteles({ terrainHeight }) {
  const mainGlow = useRef(null);
  useFrame(({ clock }) => {
    ch10Rt.ancientSteleGlow += (ch10Rt.ancientSteleTarget - ch10Rt.ancientSteleGlow) * 0.07;
    if (mainGlow.current) {
      mainGlow.current.emissiveIntensity = ch10Rt.ancientSteleGlow * (1.8 + 0.3 * Math.sin(clock.elapsedTime * 3.2));
    }
  });
  return (
    <group>
      <GlbObject
        model="guyueStele"
        position={[WELL_MAIN_STELE.x, terrainHeight(WELL_MAIN_STELE.x, WELL_MAIN_STELE.z), WELL_MAIN_STELE.z]}
        rotation={[0, WELL_MAIN_STELE.yaw, 0]}
        scale={WELL_MAIN_STELE.scale}
        onReady={({ object, materials }) => {
          for (const [k, m] of Object.entries(materials)) {
            if (k.startsWith('glyphInlay')) {
              m.emissive?.setRGB(1.0, 0.74, 0.26);
              m.emissiveIntensity = 0;
              mainGlow.current = m;
              if (import.meta.env.DEV && typeof window !== 'undefined') window.__ch10MainSteleMat = m;
            }
          }
          void object;
        }}
      />
      {WELL_SIDE_STELES.map((s, i) => (
        <GlbObject
          key={`ss-${i}`}
          model="sideStele"
          position={[s.x, terrainHeight(s.x, s.z), s.z]}
          rotation={[0, s.yaw, 0]}
          scale={s.scale}
        />
      ))}
      {/* 山门旧阵阵眼碑：阴刻「不得私改祭名」古碑，无西式十字 */}
      <GlbObject
        model="sideStele"
        position={[WELL_ARRAY_STELE.x, terrainHeight(WELL_ARRAY_STELE.x, WELL_ARRAY_STELE.z), WELL_ARRAY_STELE.z]}
        rotation={[0, WELL_ARRAY_STELE.yaw, 0]}
        scale={WELL_ARRAY_STELE.scale}
      />
    </group>
  );
}

function WellStageScenery({ terrainHeight }) {
  const ringRef = useRef();
  const sealTex = Ch10Tex.useSealCircleTexture();
  const glowTex = Ch10Tex.useSoftGlowTexture();

  useFrame(({ clock }) => {
    ch10Rt.darkness += (ch10Rt.darknessTarget - ch10Rt.darkness) * 0.06;
    ch10Rt.dawnWarmth += (ch10Rt.dawnWarmthTarget - ch10Rt.dawnWarmth) * 0.06;
    const glow = ch10Rt.ancientSteleGlow;
    const dark = ch10Rt.darkness;
    if (ringRef.current) {
      ringRef.current.material.opacity = 0.2 + glow * 0.35 + dark * 0.45;
      ringRef.current.material.color.set(dark > 0.4 ? '#ff9a66' : '#ffe6a3');
    }
  });

  return (
    <group>
      {/* 祖井外圈青石八角坪（贴地纹理） */}
      <mesh position={[0, 0.02, -4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[2.8, 4.3, 8]} />
        <meshStandardMaterial color="#7b858f" roughness={0.9} />
      </mesh>

      {/* 静态合批：辘轳井亭、山门牌坊、宗祠主殿、石兽、观墙、铜火盆、苍松、石灯座与石祭台 */}
      <Ch10Pack items={WELL_PACK_ITEMS} groundY={terrainHeight} />

      {/* 六块古碑（主碑阴刻古约真字发光 + 副碑阴刻「不得私改祭名」） */}
      <WellHeroSteles terrainHeight={terrainHeight} />

      {/* 山门旧阵八卦法阵盘（陆沉挡雷与认错引魂处，随剧情亮起） */}
      <group position={[WELL_ARRAY_CENTER.x, 0.045, WELL_ARRAY_CENTER.z]}>
        <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[WELL_ARRAY_CENTER.r * 2, WELL_ARRAY_CENTER.r * 2]} />
          <meshBasicMaterial map={sealTex} color="#ffe6a3" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      </group>

      {/* 古约主碑前古篆法阵（古约总纲亮起时金色共鸣） */}
      <GroundSealCircle
        position={[WELL_MAIN_STELE.x + 0.6, 0.05, WELL_MAIN_STELE.z + 2.6]}
        radius={3.4}
        color="#ffd978"
        spin={0.08}
        dynamicOpacity={() => ch10Rt.ancientSteleGlow * 0.85}
      />

      {/* 四盏氛围石灯（静态暖亮灯芯） */}
      {WELL_LAMP_POS.map(([x, z], i) => (
        <group key={`wl-${i}`} position={[x, terrainHeight(x, z), z]}>
          <mesh position={[0, 1.82, 0]}>
            <boxGeometry args={[0.22, 0.2, 0.22]} />
            <meshBasicMaterial color="#ffe1a3" toneMapped={false} />
          </mesh>
          <sprite position={[0, 1.84, 0]} scale={[1.9, 1.9, 1]}>
            <spriteMaterial map={glowTex} color="#ffd88a" transparent opacity={0.32} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
      ))}
      {/* 让井亭/山门前四盏石灯也有实体石灯 GLB（补一层渲染而不加碰撞，因为 WELL_LAMP_POS 已是空旷点） */}
      <WellStoneLanternBodies groundY={terrainHeight} />

      {/* 铜火盆暖火芯 */}
      <WellFireBrazierFlames />

      {/* 雷罚闪电（结局二陆沉挡雷与切镜震屏呼应） */}
      <LightningBolt position={[4.6, 28, -10.6]} width={0.85} height={28} color="#fff0cf" />

      {/* 晨雾/阵眼暖光 */}
      <FxLight color="#8cd2ff" intensity={1.4} distance={22} decay={2} position={[0, 4, -4]} />
      <FxLight color="#ffd57a" intensity={2.2} distance={22} decay={2} position={[-8.8, 2.6, -12]} />
      <FxLight color="#ffb86a" intensity={1.8} distance={18} decay={2} position={[4.2, 2.8, -9.8]} />

      <Suspense fallback={null}>
        <StandCard url="/portraits/qingwu/qingwu-stand.png" role="qingwu" terrainHeight={terrainHeight} height={1.62} opacityFn={() => ch10Rt.qingwuOpacity} />
        <StandCard url="/portraits/luchan/luchan-stand.png" role="luchen" terrainHeight={terrainHeight} height={1.78} />
        <StandCard url="/portraits/wanshu/wanshu-stand.png" role="wanshu" terrainHeight={terrainHeight} height={1.72} />
        <StandCard url="/portraits/xie/xie-stand.png" role="xie" terrainHeight={terrainHeight} height={1.76} />
      </Suspense>
    </group>
  );
}

function WellStoneLanternBodies({ groundY }) {
  return (
    <group>
      {WELL_LAMP_POS.map(([x, z], i) => (
        <GlbObject key={`wlb-${i}`} model="stoneLantern" position={[x, groundY(x, z), z]} scale={1.95} tint="#c4ccd8" />
      ))}
    </group>
  );
}

function WellFireBrazierFlames() {
  return (
    <group>
      {[[0.2, -9.6], [7.6, -9.2]].map(([x, z], i) => (
        <mesh key={`bf-${i}`} position={[x, 1.72, z]}>
          <coneGeometry args={[0.24, 0.5, 7]} />
          <meshBasicMaterial color="#ff9a45" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function Gates({ mapId }) {
  const leaves = LINKS[mapId]?.leave || [];
  return (
    <group>
      {leaves.map((g) => (
        <MapGate
          key={g.to}
          kind={g.kind}
          x={g.x}
          z={g.z}
          yaw={g.yaw}
          label={g.label}
          halfW={g.halfW}
          halfD={g.halfD}
          showModel
          marker
          onEnter={() => interact(g.hotspot.id)}
        />
      ))}
    </group>
  );
}

function MoodLights() {
  const amb = useRef();
  const dir = useRef();
  useFrame(() => {
    if (!amb.current || !dir.current) return;
    const d = ch10Rt.darkness, w = ch10Rt.dawnWarmth;
    const s = ch10Rt.seasonK;
    const hemiCol = new THREE.Color('#d5e2ee');
    if (s === 0) hemiCol.set('#dff2df');
    else if (s === 1) hemiCol.set('#c8e8f0');
    else if (s === 2) hemiCol.set('#f5dcb4');
    else if (s === 3) hemiCol.set('#dce8fa');
    hemiCol.lerp(new THREE.Color('#ffd58c'), w * 0.55);
    hemiCol.lerp(new THREE.Color('#6e2838'), d * 0.7);
    amb.current.color.lerp(hemiCol, 0.08);
    amb.current.intensity = 0.72 + w * 0.45 - d * 0.38;
    dir.current.color.lerp(new THREE.Color(d > 0.3 ? '#ff7a6e' : '#fff1d6'), 0.08);
    dir.current.intensity = 1.65 - d * 0.95 + w * 0.45;
  });
  return (
    <>
      <hemisphereLight ref={amb} args={['#d5e2ee', '#3b3530', 0.9]} position={[0, 40, 0]} />
      <directionalLight ref={dir} position={[12, 30, -8]} intensity={1.65} color="#fff1d6" castShadow shadow-mapSize={[2048, 2048]} />
    </>
  );
}

export function Ch10Director() {
  const modRef = useRef(null);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (import.meta.env.DEV) { window.__ch10Scene = scene; window.__ch10Camera = camera; }
  }, [scene, camera]);
  useEffect(() => {
    let alive = true;
    const drill = typeof location !== 'undefined' && new URLSearchParams(location.search).get('drill') === '1';
    loadCh10Module().then((mod) => {
      if (!alive) return; // StrictMode 首次挂载已卸载则直接丢弃，绝不重复初始化
      modRef.current = mod;
      mod.enterCh10Scene({ drill, walkToStart: true });
    }).catch((err) => console.error('[ch10] 逻辑加载失败', err));
    return () => {
      // 不在卸载清理里异步 resetCh10Session（StrictMode 双挂载会误杀第二次挂载刚起的剧情）；
      // 真正离开第十章地图由 chapter10.tickCh10 按当前 mapId 同步处理。
      alive = false;
      modRef.current = null;
    };
  }, []);
  useFrame((_, dt) => {
    if (modRef.current) modRef.current.tickCh10(Math.min(dt, 0.1));
  });
  return null;
}

function HudView({ hud, mod }) {
  const serif = '"Songti SC", "STSong", serif';
  if (!hud) return null;

  const doAction = (fn) => { if (mod) fn(mod); };

  return (
    <>
      {(hud.flashT || 0) > 0.02 ? (
        <div style={{ position: 'fixed', inset: 0, zIndex: 65, pointerEvents: 'none', background: hud.flashColor, opacity: Math.min(0.55, hud.flashT * 0.85) }} />
      ) : null}

      <div style={{
        position: 'fixed', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 40, pointerEvents: 'none',
        fontFamily: serif, color: '#efe7d6', background: 'rgba(18,20,28,0.78)', border: '1px solid rgba(216,198,160,0.35)',
        padding: '5px 18px', borderRadius: 20, fontSize: 14, letterSpacing: 3,
      }}>
        第十程 · 终章
        {hud.walkToStart && !hud.talkActive ? (
          <div style={{ marginTop: 3, fontSize: 11.5, letterSpacing: 1, color: '#d8c08a' }}>
            人物往前走几步（约 4 米）再触发剧情
          </div>
        ) : null}
      </div>

      {!hud.settlement && (hud.talkActive || hud.light) ? (
        <div style={{ position: 'fixed', top: 12, right: 14, zIndex: 52, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
          <button
            type="button"
            onClick={() => doAction((m) => m.skipCh10Current())}
            style={{
              cursor: 'pointer', padding: '7px 14px', borderRadius: 8, fontFamily: serif, fontSize: 13,
              background: 'rgba(24,26,34,0.88)', color: '#f0e6d2', border: '1px solid rgba(226,208,168,0.55)',
            }}
          >
            跳过当前演出
          </button>
          <button
            type="button"
            onClick={() => doAction((m) => m.skipToEndingSettlement())}
            style={{
              cursor: 'pointer', padding: '4px 10px', borderRadius: 7, fontFamily: serif, fontSize: 11,
              background: 'rgba(24,26,34,0.72)', color: '#cbbfa8', border: '1px solid rgba(200,184,150,0.3)',
            }}
          >
            跳过演出，直看结局
          </button>
          <div style={{ fontFamily: serif, fontSize: 11, color: '#cfc3ad', textShadow: '0 1px 3px #000' }}>Esc 可随时手动存书</div>
        </div>
      ) : null}

      {hud.light ? (
        <div style={{
          position: 'fixed', bottom: 34, left: '50%', transform: 'translateX(-50%)', zIndex: 53,
          width: 'min(480px, 92vw)', background: 'rgba(18,20,28,0.92)', border: '1.5px solid rgba(156,230,240,0.55)',
          borderRadius: 14, padding: '14px 18px', color: '#f3ede1', fontFamily: serif, textAlign: 'center',
          boxShadow: '0 10px 32px rgba(0,0,0,0.5)',
        }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#c8f4ff', marginBottom: 4 }}>仪式互动 · 轻松完成即可（不会失败）</div>
          <div style={{ fontSize: 12, color: '#cfc5b2', lineHeight: 1.55, marginBottom: 8 }}>{hud.light.tip}</div>
          <div style={{ height: 8, background: '#161924', borderRadius: 4, overflow: 'hidden', marginBottom: 11 }}>
            <div style={{ width: `${(hud.light.progress * 100).toFixed(1)}%`, height: '100%', background: 'linear-gradient(90deg,#7fd8ff,#ffe29a)', transition: 'width 0.08s linear' }} />
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => doAction((m) => m.doCh10LightAction())}
              style={{
                cursor: 'pointer', padding: '10px 20px', borderRadius: 9, fontFamily: serif, fontSize: 15, fontWeight: 700,
                background: 'rgba(90,180,210,0.28)', color: '#dffaff', border: '1px solid #8fe6ff',
              }}
            >
              {hud.light.label}
            </button>
            <button
              type="button"
              onClick={() => doAction((m) => m.doCh10LightAuto())}
              style={{
                cursor: 'pointer', padding: '9px 14px', borderRadius: 9, fontFamily: serif, fontSize: 13,
                background: 'rgba(255,226,154,0.14)', color: '#ffe7ad', border: '1px solid rgba(255,226,154,0.45)',
              }}
            >
              {hud.light.autoLabel}
            </button>
          </div>
        </div>
      ) : null}

      {hud.settlement && !hud.settlement.restored ? (
        <Ch10EndingCurtain
          title={hud.settlement.title}
          theme={hud.settlement.theme}
          onFinish={() => {
            doAction((m) => m.closeCh10Settlement());
            try { window.dispatchEvent(new Event('wulai:return-home')); } catch (_) { /* ignore */ }
          }}
        />
      ) : null}

      {hud.settlement && hud.settlement.restored ? (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(8,10,16,0.72)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: serif, padding: 16,
        }}>
          <div style={{
            width: 'min(540px, 92vw)', background: 'rgba(20,21,28,0.97)', border: '1px solid rgba(218,192,136,0.6)',
            borderRadius: 16, padding: '26px 28px', color: '#efe6d2', textAlign: 'center', boxShadow: '0 18px 50px rgba(0,0,0,0.65)',
          }}>
            <div style={{ fontSize: 12, color: '#b7ab94', letterSpacing: 4, marginBottom: 10 }}>武来 · 请山</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: '#f4d999', letterSpacing: 3, marginBottom: 14 }}>{hud.settlement.title}</div>
            <div style={{ fontSize: 15, lineHeight: 1.85, color: '#ddd2bf', marginBottom: 20 }}>{hud.settlement.theme}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                onClick={() => doAction((m) => m.closeCh10Settlement())}
                style={{
                  cursor: 'pointer', padding: '11px 16px', borderRadius: 9, fontFamily: serif, fontSize: 15,
                  background: 'rgba(212,170,90,0.22)', color: '#ffe2a6', border: '1px solid #e2c078',
                }}
              >
                关闭结算，留在这一幕看看
              </button>
              <button
                type="button"
                onClick={() => { doAction((m) => m.closeCh10Settlement()); try { window.dispatchEvent(new Event('wulai:return-home')); } catch (_) {} }}
                style={{
                  cursor: 'pointer', padding: '10px 16px', borderRadius: 9, fontFamily: serif, fontSize: 14,
                  background: 'transparent', color: '#ffe2a6', border: '1px solid rgba(226,192,120,0.45)',
                }}
              >
                返回首页
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Ch10HudMount() {
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const host = document.createElement('div');
    host.id = 'ch10-hud-host';
    document.body.appendChild(host);
    const root = createRoot(host);
    let modRefLocal = null;
    const renderNow = () => {
      import('../story/chapter10').then((m) => {
        modRefLocal = m;
        root.render(<HudView hud={m.readCh10Hud()} mod={m} />);
      });
    };
    renderNow();
    const id = setInterval(() => {
      if (modRefLocal) root.render(<HudView hud={modRefLocal.readCh10Hud()} mod={modRefLocal} />);
    }, 80);
    return () => {
      clearInterval(id);
      setTimeout(() => { root.unmount(); host.remove(); }, 0);
    };
  }, []);
  return null;
}

export function GateSceneBody({ terrainHeight, gridX, gridZ }) {
  void gridX; void gridZ;
  return (
    <group>
      <TexturedGround terrainHeight={terrainHeight} half={40} kind="gate" />
      <FarPeaks half={40} border={18} y={-4} seed={91} />
      <GateStageScenery terrainHeight={terrainHeight} />
      <Gates mapId="ch10-gate" />
      <MoodLights />
      <Ch10Director />
      <Ch10HudMount />
    </group>
  );
}

export function WellSceneBody({ terrainHeight }) {
  return (
    <group>
      <TexturedGround terrainHeight={terrainHeight} half={32} kind="well" />
      <FarPeaks half={32} border={16} y={-3} seed={55} />
      <WellStageScenery terrainHeight={terrainHeight} />
      <Gates mapId="ch10-well" />
      <MoodLights />
      <Ch10Director />
      <Ch10HudMount />
    </group>
  );
}
