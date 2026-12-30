import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { combat } from '../stores/combatStore';
import { peekPlayerState } from '../stores/gameSession';
import { zangmenPassive } from './zangmenPassive';

const MAX_ACTIVE_BURSTS = 6;
const SPIKES_PER_BURST = 12;
const BURST_LIFE = 0.48;

/**
 * 生成地面古篆法阵贴图（外圈鎏金八卦符环 / 内圈八芒血星古篆阵）。
 * 关键：alphaMap 只读贴图 G 通道，因此先铺不透明纯黑底，再用不透明灰度画发光强度（绝不用 rgba 透明度画形状）。
 */
function drawSealGlyph(ctx, seed, size) {
  // 古篆风格折线字符（确定性伪随机笔画，横平竖直+折角）
  const lines = 3 + (seed % 3);
  ctx.lineWidth = size * 0.14;
  ctx.lineCap = 'square';
  for (let k = 0; k < lines; k++) {
    const h = ((seed * 13 + k * 7) % 5) - 2; // -2..2
    const y = h * size * 0.2;
    const half = size * (0.32 + ((seed + k) % 3) * 0.09);
    ctx.beginPath();
    ctx.moveTo(-half, y);
    ctx.lineTo(half, y);
    if ((seed + k) % 2 === 0) ctx.lineTo(half, y + size * 0.24);
    else { ctx.moveTo(0, y - size * 0.16); ctx.lineTo(0, y + size * 0.28); }
    ctx.stroke();
  }
  // 中竖主笔
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.48); ctx.lineTo(0, size * 0.48);
  ctx.stroke();
}

function makeMagicCircleTexture(goldMode) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const ctx = c.getContext('2d');
  // 1. 不透明纯黑底（G=0 -> 完全不可见）
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.translate(512, 512);

  // 2. 中心柔和雾光池（不透明灰阶径向渐变）
  const pool = ctx.createRadialGradient(0, 0, 30, 0, 0, goldMode ? 490 : 460);
  pool.addColorStop(0, goldMode ? 'rgb(34,34,34)' : 'rgb(46,46,46)');
  pool.addColorStop(0.45, goldMode ? 'rgb(22,22,22)' : 'rgb(30,30,30)');
  pool.addColorStop(0.8, 'rgb(10,10,10)');
  pool.addColorStop(1, 'rgb(0,0,0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.arc(0, 0, goldMode ? 492 : 462, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 9;

  const ring = (r, lw, gray = 255) => {
    ctx.strokeStyle = `rgb(${gray},${gray},${gray})`;
    ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  };

  if (goldMode) {
    // 外圈鎏金主环 + 内规环
    ring(482, 6, 255); ring(466, 2.5, 190); ring(366, 4, 240); ring(352, 2, 160);
    // 64 枚古篆符文外圈
    for (let i = 0; i < 64; i++) {
      ctx.save();
      ctx.rotate((i / 64) * Math.PI * 2);
      ctx.translate(0, -426);
      drawSealGlyph(ctx, i * 17 + 5, 34);
      ctx.restore();
    }
    // 八卦卦爻（乾兑离震巽坎艮坤：三段阳爻整条/阴爻中断）
    const TRIGRAMS = [
      [1, 1, 1], [1, 1, 0], [1, 0, 1], [1, 0, 0],
      [0, 1, 1], [0, 1, 0], [0, 0, 1], [0, 0, 0],
    ];
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 9; ctx.lineCap = 'butt';
    for (let t = 0; t < 8; t++) {
      ctx.save();
      ctx.rotate((t / 8) * Math.PI * 2);
      const bars = TRIGRAMS[t];
      for (let b = 0; b < 3; b++) {
        const y = -312 + b * 13;
        if (bars[b]) {
          ctx.beginPath(); ctx.moveTo(-26, y); ctx.lineTo(26, y); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.moveTo(-26, y); ctx.lineTo(-6, y); ctx.moveTo(6, y); ctx.lineTo(26, y); ctx.stroke();
        }
      }
      // 卦位分隔金钉
      ctx.fillStyle = '#d8d8d8';
      ctx.beginPath(); ctx.arc(0, -335, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  } else {
    // 内圈猩红八芒血星阵 + 古篆内咒环
    ring(328, 5, 255); ring(312, 2.5, 170); ring(138, 4, 245); ring(124, 2, 180);
    // 双四芒方交叠成八芒星
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
    for (const rot of [0, Math.PI / 4]) {
      ctx.save(); ctx.rotate(rot);
      const r = 308;
      ctx.beginPath();
      ctx.moveTo(-r * 0.707, -r * 0.707); ctx.lineTo(r * 0.707, -r * 0.707);
      ctx.lineTo(r * 0.707, r * 0.707); ctx.lineTo(-r * 0.707, r * 0.707);
      ctx.closePath(); ctx.stroke();
      ctx.restore();
    }
    // 八芒尖星连线
    ctx.strokeStyle = 'rgb(215,215,215)'; ctx.lineWidth = 3.5;
    for (let i = 0; i < 16; i++) {
      const a1 = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const a2 = ((i + 2) / 16) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a1) * 140, Math.sin(a1) * 140);
      ctx.lineTo(Math.cos(a2) * 140, Math.sin(a2) * 140);
      ctx.stroke();
    }
    // 内圈 24 枚血篆咒文
    for (let i = 0; i < 24; i++) {
      ctx.save();
      ctx.rotate((i / 24) * Math.PI * 2);
      ctx.translate(0, -212);
      ctx.fillStyle = '#ffffff';
      drawSealGlyph(ctx, i * 31 + 11, 36);
      ctx.restore();
    }
    // 中心剑冢封印纹
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, -105); ctx.lineTo(0, 95); ctx.moveTo(-34, -62); ctx.lineTo(34, -62); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -118); ctx.lineTo(14, -92); ctx.lineTo(-14, -92); ctx.closePath(); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 「血狱·葬门」被动纯视觉反馈（全程无音效）：
 * 1. 玩家脚下双层古篆法阵（外圈鎏金符环与内圈六芒血阵反向旋转，装备时常驻微光、连击叠层越高越亮越快）；
 * 2. 暴击爆血刺：每次暴击从目标点四周刺出 12 根黑红尖血刺再碎裂缩回，寿命 0.48s。
 */
export default function ZangmenPassiveFx() {
  const outerCircleRef = useRef(null);
  const innerCircleRef = useRef(null);
  const outerMatRef = useRef(null);
  const innerMatRef = useRef(null);
  const spikeMeshRef = useRef(null);
  const active = useRef([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const outerTex = useMemo(() => makeMagicCircleTexture(true), []);
  const innerTex = useMemo(() => makeMagicCircleTexture(false), []);

  const seeds = useMemo(() => (
    Array.from({ length: MAX_ACTIVE_BURSTS * SPIKES_PER_BURST }, (_, i) => {
      const slot = Math.floor(i / SPIKES_PER_BURST);
      const k = i % SPIKES_PER_BURST;
      return {
        angle: (k / SPIKES_PER_BURST) * Math.PI * 2 + (slot % 2) * 0.26,
        tilt: 0.28 + ((k * 7 + slot) % 5) * 0.08,
        radius: 0.55 + (k % 3) * 0.32,
        height: 1.1 + (k % 4) * 0.28,
      };
    })
  ), []);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    const isZang = combat.weapon === 'zangmen';
    const stacks = isZang ? zangmenPassive.getStacks(performance.now() / 1000) : 0;

    const showCircle = isZang && !combat.dead;
    for (const g of [outerCircleRef.current, innerCircleRef.current]) {
      if (!g) continue;
      g.visible = showCircle;
      if (showCircle) {
        const p = peekPlayerState();
        if (p?.pos) g.position.set(p.pos.x, p.pos.y + 0.07 + (g === innerCircleRef.current ? 0.02 : 0), p.pos.z);
      }
    }
    if (outerCircleRef.current) outerCircleRef.current.rotation.z = now * (0.25 + stacks * 0.12);
    if (innerCircleRef.current) innerCircleRef.current.rotation.z = -now * (0.4 + stacks * 0.18);
    if (outerMatRef.current) outerMatRef.current.opacity = showCircle ? Math.min(0.95, 0.62 + stacks * 0.07) : 0;
    if (innerMatRef.current) innerMatRef.current.opacity = showCircle ? Math.min(0.95, 0.58 + stacks * 0.07) : 0;

    const newBursts = zangmenPassive.drainBursts();
    for (const b of newBursts) active.current.push({ x: b.x, y: b.y, z: b.z, start: now });
    if (active.current.length > MAX_ACTIVE_BURSTS) active.current.splice(0, active.current.length - MAX_ACTIVE_BURSTS);
    // 原地压缩存活 burst 列表，避免每帧 filter 新建数组
    let writeIdx = 0;
    for (let readIdx = 0; readIdx < active.current.length; readIdx++) {
      const b = active.current[readIdx];
      if (now - b.start < BURST_LIFE) active.current[writeIdx++] = b;
    }
    active.current.length = writeIdx;

    const im = spikeMeshRef.current;
    if (im) {
      const hasActive = active.current.length > 0;
      im.visible = hasActive;
      if (!hasActive) return; // 不可见时跳过 72 个实例矩阵写入与 GPU 缓冲重传，省每帧 CPU 与带宽
      for (let slot = 0; slot < MAX_ACTIVE_BURSTS; slot++) {
        const b = active.current[slot];
        for (let k = 0; k < SPIKES_PER_BURST; k++) {
          const idx = slot * SPIKES_PER_BURST + k;
          const sd = seeds[idx];
          if (!b) {
            dummy.position.set(0, -9999, 0);
            dummy.scale.setScalar(0.0001);
          } else {
            const t = Math.max(0, (now - b.start) / BURST_LIFE);
            const grow = t < 0.22 ? t / 0.22 : 1 - (t - 0.22) / 0.78;
            const h = sd.height * Math.max(0.01, grow);
            const a = sd.angle;
            dummy.position.set(b.x + Math.cos(a) * sd.radius, b.y + h * 0.35, b.z + Math.sin(a) * sd.radius);
            dummy.rotation.set(0, -a, -sd.tilt * Math.cos(a));
            dummy.scale.set(0.8 + 0.2 * grow, h, 0.8 + 0.2 * grow);
          }
          dummy.updateMatrix();
          im.setMatrixAt(idx, dummy.matrix);
        }
      }
      im.instanceMatrix.needsUpdate = true;
    }
  });

  useEffect(() => () => {
    outerTex?.dispose?.();
    innerTex?.dispose?.();
  }, [outerTex, innerTex]);

  return (
    <group>
      <mesh ref={outerCircleRef} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={3}>
        <planeGeometry args={[3.15, 3.15]} />
        <meshBasicMaterial ref={outerMatRef} color="#ffae24" fog={false} alphaMap={outerTex || undefined} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={innerCircleRef} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={3}>
        <planeGeometry args={[2.2, 2.2]} />
        <meshBasicMaterial ref={innerMatRef} color="#ff1424" fog={false} alphaMap={innerTex || undefined} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <instancedMesh ref={spikeMeshRef} args={[undefined, undefined, MAX_ACTIVE_BURSTS * SPIKES_PER_BURST]} visible={false} frustumCulled={false} renderOrder={6}>
        <coneGeometry args={[0.09, 1, 5]} />
        <meshBasicMaterial color="#c91f3c" transparent opacity={0.88} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
