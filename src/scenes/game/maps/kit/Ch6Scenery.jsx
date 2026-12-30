import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FxLight } from '../../fx/FxLight';
import { chapter } from '../../story/chapter1';
import { ch6WellFx } from '../../story/ch6WellFx';
import { boxPart } from './ch7Geometry';
import { textTexture } from './inscriptionTexture';

/**
 * 第六章专用轻量场景组件：合批字牌、井水与晚姝倒影、可滑动石门扇与嵌合玉片、侧门灯焰、井缝黑雾。
 * 全部只演画面，不加任何声音。
 */

/** 批量渲染 texts（来自 ch6Detail 各 builder），共享一个单位平面几何与按纹理缓存的材质。 */
export function InscriptionBatch({ texts = [] }) {
  const unitPlane = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  useEffect(() => () => unitPlane.dispose(), [unitPlane]);
  const matCache = useRef(new Map());
  useEffect(() => () => {
    for (const m of matCache.current.values()) m.dispose();
    matCache.current.clear();
  }, []);

  return (
    <group>
      {texts.map((t, i) => {
        const key = JSON.stringify([t.lines, t.options, t.w, t.h]);
        let mat = matCache.current.get(key);
        if (!mat) {
          // textTexture 为共享缓存贴图（CanvasTexture 创建时已自动标记 needsUpdate）；此处不再重复置 true，避免每次挂载把共享字牌贴图重传 GPU
          const map = textTexture({ ...(t.options || {}), lines: t.lines, aspect: t.w / t.h });
          const transp = !!t.options?.transparentBg;
          mat = new THREE.MeshBasicMaterial({
            map, toneMapped: false, side: THREE.DoubleSide,
            transparent: transp, depthWrite: !transp,
            polygonOffset: transp, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
          });
          matCache.current.set(key, mat);
        }
        if (t.flat) {
          return (
            <group key={i} position={[t.x, t.y, t.z]} rotation={[0, t.yaw || 0, 0]}>
              <mesh geometry={unitPlane} material={mat} renderOrder={3} rotation={[-Math.PI / 2, 0, 0]} scale={[t.w, t.h, 1]} />
            </group>
          );
        }
        return (
          <group key={i} position={[t.x, t.y, t.z]} rotation={[0, t.yaw || 0, 0]}>
            <mesh geometry={unitPlane} material={mat} renderOrder={3} rotation={[t.pitch || 0, 0, 0]} scale={[t.w, t.h, 1]} />
          </group>
        );
      })}
    </group>
  );
}

/** 章节旗标订阅：只在指定 key 值变化时触发一次 React 更新（与第七章 StoryActors 同一模式）。 */
export function useChapterFlags(keys) {
  const [vals, setVals] = useState(() => keys.map((k) => chapter[k]));
  useFrame(() => {
    let dirty = false;
    const next = keys.map((k) => chapter[k]);
    for (let i = 0; i < keys.length; i++) {
      if (next[i] !== vals[i]) { dirty = true; break; }
    }
    if (dirty) setVals(next);
  });
  return vals;
}

/* ---------------- 星盘地面纹样 ---------------- */
let starTexCache = null;
function starChartTexture() {
  if (starTexCache) return starTexCache;
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#5d666b';
  g.fillRect(0, 0, S, S);
  const cx = S / 2;
  const cy = S / 2;
  // 细石纹
  for (let i = 0; i < 2200; i++) {
    const x = (i * 73.13) % S;
    const y = (i * 191.7) % S;
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    g.fillRect(x, y, 3, 3);
  }
  g.strokeStyle = '#363e43';
  for (const r of [470, 430, 320, 250, 165, 72]) {
    g.lineWidth = r > 400 ? 6 : 3;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }
  // 二十八宿星点与连线
  let seed = 421;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let m = 0; m < 28; m++) {
    const a0 = (m / 28) * Math.PI * 2 - Math.PI / 2;
    let prev = null;
    const nStars = 3 + (m % 4);
    for (let k = 0; k < nStars; k++) {
      const rr = 110 + rnd() * 270;
      const a = a0 + (k - nStars / 2) * 0.022 + (rnd() - 0.5) * 0.015;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      g.fillStyle = '#d9ddd6';
      g.beginPath();
      g.arc(x, y, 3.2 + (k % 3), 0, Math.PI * 2);
      g.fill();
      if (prev) {
        g.strokeStyle = 'rgba(210,218,214,0.42)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(prev[0], prev[1]);
        g.lineTo(x, y);
        g.stroke();
      }
      prev = [x, y];
    }
  }
  // 方位十二支刻度字
  const dirs = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  g.fillStyle = '#2b3236';
  g.font = '700 34px "Songti SC", "STSong", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  dirs.forEach((ch, i) => {
    const a = (i / 12) * Math.PI * 2;
    g.fillText(ch, cx + Math.cos(a) * 382, cy + Math.sin(a) * 382);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  starTexCache = tex;
  return tex;
}

export function StarDiscDecal({ x, y, z, radius = 4.2 }) {
  const tex = useMemo(() => starChartTexture(), []);
  return (
    <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[radius, 48]} />
      <meshStandardMaterial map={tex} roughness={0.88} metalness={0} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/* ---------------- 井水与晚姝倒影 ---------------- */
const wellTexCache = {};
function wellWaterTexture() {
  if (wellTexCache.water) return wellTexCache.water;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(S * 0.45, S * 0.42, S * 0.05, S * 0.5, S * 0.5, S * 0.52);
  grd.addColorStop(0, '#2d6568');
  grd.addColorStop(0.55, '#1d4a50');
  grd.addColorStop(1, '#0e2a30');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  for (let r = 40; r < 250; r += 22) {
    g.strokeStyle = `rgba(160,200,200,${0.035 + (r % 3) * 0.01})`;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(S / 2, S / 2, r, 0, Math.PI * 2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  wellTexCache.water = tex;
  return tex;
}

function wellVisionTexture() {
  if (wellTexCache.vision) return wellTexCache.vision;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  // 极淡的城中空街与紧闭大城门倒影（灰青冷色，绝不发红发亮）
  g.save();
  g.translate(S / 2, S * 0.54);
  g.fillStyle = 'rgba(120,142,148,0.22)';
  g.fillRect(-135, -40, 270, 170); // 城台
  g.fillStyle = 'rgba(150,168,172,0.24)';
  g.beginPath();
  g.moveTo(-160, -40);
  g.lineTo(-110, -105);
  g.lineTo(110, -105);
  g.lineTo(160, -40);
  g.closePath();
  g.fill(); // 城楼檐顶
  g.fillStyle = 'rgba(18,30,34,0.72)';
  g.fillRect(-62, -35, 124, 165); // 紧闭的门扇
  g.strokeStyle = 'rgba(120,140,146,0.32)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -35);
  g.lineTo(0, 130);
  g.stroke();
  // 门前长发白衣背影（只给背影，不给脸）
  g.fillStyle = 'rgba(214,224,226,0.68)';
  g.beginPath();
  g.moveTo(-11, 18);
  g.quadraticCurveTo(-16, 48, -20, 88);
  g.lineTo(20, 88);
  g.quadraticCurveTo(16, 48, 11, 18);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(26,32,36,0.88)';
  g.beginPath();
  g.arc(0, 8, 10.5, 0, Math.PI * 2);
  g.fill();
  g.fillRect(-7, 12, 14, 44); // 垂背长发
  g.restore();
  // 圆形遮罩渐隐，让倒影只在水心
  const mask = g.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S * 0.48);
  mask.addColorStop(0, 'rgba(0,0,0,0)');
  mask.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = mask;
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  wellTexCache.vision = tex;
  return tex;
}

export function WellWaterSurface({ x, y, z, radius = 0.9 }) {
  const waterTex = useMemo(() => wellWaterTexture(), []);
  const visionTex = useMemo(() => wellVisionTexture(), []);
  const visionRef = useRef();
  const ringRefs = useRef([]);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const active = !!(chapter.ch6SongHeard || chapter.ch6WellOpened);
    const target = active ? 0.86 : 0.14;
    const k = 1 - Math.exp(-2.2 * Math.min(dt || 0.016, 0.3));
    if (visionRef.current) {
      visionRef.current.material.opacity += (target - visionRef.current.material.opacity) * k;
      visionRef.current.rotation.z = Math.sin(t * 0.22) * 0.025;
    }
    ringRefs.current.forEach((m, i) => {
      if (!m) return;
      const p = ((t * 0.18 + i / 3) % 1);
      const s = radius * (0.18 + p * 0.78);
      m.scale.set(s, s, 1);
      m.material.opacity = (1 - p) * (active ? 0.24 : 0.12);
    });
  });
  return (
    <group position={[x, y, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[radius, 40]} />
        <meshStandardMaterial map={waterTex} roughness={0.14} metalness={0.22} />
      </mesh>
      <mesh ref={visionRef} position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <planeGeometry args={[radius * 1.75, radius * 1.75]} />
        <meshBasicMaterial map={visionTex} transparent opacity={0.14} depthWrite={false} toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(el) => { ringRefs.current[i] = el; }}
          position={[0, 0.01 + i * 0.001, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={4}
        >
          <ringGeometry args={[0.94, 1, 32]} />
          <meshBasicMaterial color="#a8c6c6" transparent opacity={0.12} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- 井壁滑石门扇与山纹玉片 ---------------- */
export function WellSlidingDoor({ x, y, z, yaw, closedLocal, openOffset, geometry }) {
  const groupRef = useRef();
  const jadeRef = useRef();
  const timer = useRef(chapter.ch6WellOpened ? 6 : -1);

  const jadeGeo = useMemo(() => {
    const L = [];
    boxPart(L, 0.23, 0.37, 0.034, '#86bfa5', 0, 0, 0);
    boxPart(L, 0.07, 0.09, 0.034, '#86bfa5', 0.135, 0.05, 0); // 右侧凸耳正好嵌进旧纹侧槽
    // 玉片上的山裂纹浅刻（暗青玉线，不发光）
    boxPart(L, 0.11, 0.014, 0.006, '#4d7d69', -0.02, 0.05, 0.02);
    boxPart(L, 0.12, 0.014, 0.006, '#4d7d69', 0.02, -0.04, 0.02);
    return mergeGeometries(L.map((g) => g), false);
  }, []);
  useEffect(() => () => { jadeGeo.dispose(); }, [jadeGeo]);

  const slotLocal = { lx: -2.33, ly: 1.72, lz: 0.875 };

  useFrame((_, dt) => {
    if (timer.current < 0 && chapter.ch6WellOpened) timer.current = 0;
    if (timer.current >= 0 && timer.current < 10) timer.current = Math.min(10, timer.current + dt);
    const t = timer.current;
    // 0..1.2s 玉片靠上嵌入缺纹；1.2..4.4s 封石沿槽侧移
    const jt = t < 0 ? 0 : Math.min(1, t / 1.2);
    const jEase = 1 - Math.pow(1 - jt, 3);
    const dtT = t < 1.2 ? 0 : Math.min(1, (t - 1.2) / 3.2);
    const dEase = dtT < 0.5 ? 2 * dtT * dtT : 1 - Math.pow(-2 * dtT + 2, 2) / 2;

    if (groupRef.current) {
      const lx = closedLocal.lx + dEase * openOffset;
      groupRef.current.position.set(lx, closedLocal.ly, closedLocal.lz);
      groupRef.current.visible = dEase < 0.995;
    }
    if (jadeRef.current) {
      jadeRef.current.visible = t >= 0;
      const approach = (1 - jEase) * 0.42;
      jadeRef.current.position.set(slotLocal.lx, slotLocal.ly, slotLocal.lz + approach);
    }
  });

  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <mesh ref={groupRef} geometry={geometry} castShadow receiveShadow position={[closedLocal.lx, closedLocal.ly, closedLocal.lz]}>
        <meshStandardMaterial vertexColors roughness={0.86} metalness={0} flatShading />
      </mesh>
      <mesh ref={jadeRef} geometry={jadeGeo} position={[slotLocal.lx, slotLocal.ly, slotLocal.lz + 0.42]} visible={false}>
        <meshStandardMaterial vertexColors roughness={0.55} metalness={0.05} />
      </mesh>
    </group>
  );
}

/** 石门两侧小石灯火苗：玄一「井口的最后一盏灯」完成后点亮（点亮前只有暗灯芯，不挡主线）。 */
export function WellStairLamps({ flames = [], lit }) {
  return (
    <group>
      {lit && flames.map((f, i) => (
        <group key={i}>
          <mesh position={[f.x, f.y, f.z]}>
            <sphereGeometry args={[0.045, 8, 6]} />
            <meshBasicMaterial color="#ffd58f" toneMapped={false} fog={false} />
          </mesh>
          <FxLight position={[f.x, f.y + 0.1, f.z]} color="#ffb96b" intensity={1.9} distance={7.5} decay={2} />
        </group>
      ))}
    </group>
  );
}

/** 井边灯 / 侧门灯龛通用小火焰（灯亮状态由外部 useChapterFlags 控制）。 */
export function SmallFlame({ x, y, z, intensity = 2.8, distance = 8.5 }) {
  return (
    <group position={[x, y, z]}>
      <mesh>
        <sphereGeometry args={[0.05, 8, 6]} />
        <meshBasicMaterial color="#ffd48c" toneMapped={false} fog={false} />
      </mesh>
      <mesh renderOrder={5}>
        <sphereGeometry args={[0.24, 10, 8]} />
        <meshBasicMaterial color="#ffb663" transparent opacity={0.16} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
      <FxLight position={[0, 0.06, 0.08]} color="#ffb86a" intensity={intensity} distance={distance} decay={2} />
    </group>
  );
}

/* ---------------- 井缝极淡黑雾（只顺石缝滑一寸就退回，无 UI 提示） ---------------- */
export function WellBlackMist({ x, y, z, yaw }) {
  const groupRef = useRef();
  const matsRef = useRef([]);
  useFrame(() => {
    const now = Date.now() / 1000;
    const age = now - ch6WellFx.mistStart;
    const on = age >= 0 && age < ch6WellFx.mistDur;
    if (groupRef.current) groupRef.current.visible = on;
    if (!on) return;
    const k = age / ch6WellFx.mistDur;
    for (let i = 0; i < matsRef.current.length; i++) {
      const m = matsRef.current[i];
      if (!m) continue;
      const local = Math.max(0, Math.min(1, (k * 1.4 - i * 0.06)));
      m.opacity = Math.sin(local * Math.PI) * 0.26;
    }
    // 一缕黑气顺着石阶缝往下滑一小段，再退回青苔石缝
    const slide = Math.sin(Math.min(1, k * 1.3) * Math.PI) * 0.38;
    if (groupRef.current) groupRef.current.position.set(x + Math.sin(yaw) * -slide, y - slide * 0.45, z + Math.cos(yaw) * -slide);
  });
  return (
    <group ref={groupRef} position={[x, y, z]} rotation={[0, yaw, 0]} visible={false}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} position={[(i - 2.5) * 0.42, 0.03 - i * 0.035, -i * 0.28]} rotation={[-Math.PI / 2 + 0.25, (i % 3 - 1) * 0.3, 0]}>
          <planeGeometry args={[0.55 + (i % 2) * 0.25, 0.22]} />
          <meshBasicMaterial
            ref={(el) => { if (el) matsRef.current[i] = el; }}
            color="#080c10"
            transparent
            opacity={0}
            depthWrite={false}
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}


/** 北墙根渗水细流：墙面一道湿亮水痕 + 偶发下落水珠 + 沿石缝细水膜流向泉洼（纯视觉无声音）。 */
export function WallSeepStream({ wallX, wallZ, wallTopY, baseY, path = [] }) {
  const dropRefs = useRef([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < dropRefs.current.length; i++) {
      const m = dropRefs.current[i];
      if (!m) continue;
      const p = (t * 0.55 + i * 0.27) % 1;
      m.position.y = wallTopY - (wallTopY - baseY) * p * p;
      m.position.x = wallX + (i - 1.5) * 0.045;
    }
  });
  const ribbon = useMemo(() => {
    const L = [];
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const yaw = Math.atan2(bx - ax, bz - az);
      boxPart(L, 0.16, 0.018, len + 0.06, '#5e7c7e', (ax + bx) / 2, baseY + 0.028, (az + bz) / 2, [0, yaw, 0]);
      boxPart(L, 0.035, 0.02, len * 0.9, '#b4cece', (ax + bx) / 2 + 0.02, baseY + 0.034, (az + bz) / 2, [0, yaw, 0]);
    }
    const merged = mergeGeometries(L, false);
    for (const g of L) g.dispose();
    return merged;
  }, [path.map((p) => p.join(',')).join('|'), baseY]);
  useEffect(() => () => ribbon.dispose(), [ribbon]);

  const wallH = wallTopY - baseY;
  return (
    <group>
      <mesh position={[wallX, baseY + wallH * 0.5, wallZ]} renderOrder={1}>
        <planeGeometry args={[0.36, wallH]} />
        <meshStandardMaterial color="#233031" roughness={0.2} metalness={0.15} transparent opacity={0.55} />
      </mesh>
      <mesh position={[wallX + 0.04, baseY + wallH * 0.5, wallZ + 0.006]} renderOrder={2}>
        <planeGeometry args={[0.045, wallH * 0.96]} />
        <meshBasicMaterial color="#9fbfc0" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} ref={(el) => { dropRefs.current[i] = el; }}>
          <sphereGeometry args={[0.016, 6, 4]} />
          <meshBasicMaterial color="#cde2e2" transparent opacity={0.75} />
        </mesh>
      ))}
      <mesh geometry={ribbon} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.14} metalness={0.28} transparent opacity={0.82} />
      </mesh>
    </group>
  );
}
