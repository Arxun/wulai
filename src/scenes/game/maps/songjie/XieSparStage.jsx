import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../../../lib/publicUrl';
import { standTextureUrl } from '../../story/thumbAssetUrls';
import { chapter, notifyXieSparStrike } from '../../story/chapter1';
import { story } from '../../story/storyStore';
import { combat, world, bang, fx, spawnFloat } from '../../stores/combatStore';
import { subscribeMobilePress } from '../../mobile/mobileInputStore';
import { terrainHeight } from './heightfield';
import {
  XIE_HOME_X, XIE_HOME_Z, XIE_MOVE_DEFS,
  getXieDuelState, drainXieDuelEvents, computeXieHudView, setXieVisualHold,
} from '../../story/xieSparDuel';

const XIE_STAND_PNG = publicUrl('/portraits/xie/xie-stand.png');
const MAX_PARTICLES = 220;
const RING_SLOTS = 12;
const PROJ_SLOTS = 6;

/**
 * 模块级共享几何与柔光贴图（只建一次；R3F 不会 dispose 外部 geometry prop）。
 * 三类掌风前锋在 XZ 平面圆弧居中于原点附近，保证视觉前锋与逻辑坐标 (p.x, p.z) 重合。
 */
let _shared = null;
function sharedAssets() {
  if (_shared) return _shared;

  const quad = new THREE.PlaneGeometry(1, 1);
  const groundRing = new THREE.RingGeometry(0.82, 1, 40);
  groundRing.rotateX(-Math.PI / 2);

  const waveArc = new THREE.RingGeometry(2.4, 2.95, 28, 1, -Math.PI / 2 - 0.5, 1.0);
  waveArc.rotateX(-Math.PI / 2);
  waveArc.translate(0, 0, -2.6);

  const crescentArc = new THREE.RingGeometry(2.7, 3.15, 28, 1, -Math.PI / 2 - 0.44, 0.88);
  crescentArc.rotateX(-Math.PI / 2);
  crescentArc.translate(0, 0, -2.95);

  const fanArc = new THREE.RingGeometry(4.1, 4.95, 36, 1, -Math.PI / 2 - 0.5, 1.0);
  fanArc.rotateX(-Math.PI / 2);
  fanArc.translate(0, 0, -4.5);

  const pillar = new THREE.CylinderGeometry(0.32, 0.62, 2.2, 10, 1, true);

  const gourdPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.13, 0.02),
    new THREE.Vector2(0.21, 0.15),
    new THREE.Vector2(0.18, 0.29),
    new THREE.Vector2(0.095, 0.34),
    new THREE.Vector2(0.14, 0.45),
    new THREE.Vector2(0.11, 0.54),
    new THREE.Vector2(0.045, 0.58),
    new THREE.Vector2(0, 0.59),
  ];
  const gourdGeo = new THREE.LatheGeometry(gourdPts, 18);

  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(cv);

  _shared = { quad, groundRing, waveArc, crescentArc, fanArc, pillar, gourdGeo, glowTex };
  return _shared;
}

const HUD_CSS = `
.xspar-card {
  transition: border-color .1s ease, box-shadow .1s ease;
}
.xspar-card[data-mode="window"], .xspar-card[data-mode="counter"] {
  border-color: rgba(255, 215, 112, 0.94) !important;
  box-shadow: 0 0 28px rgba(255, 198, 72, 0.38), inset 0 0 18px rgba(255, 198, 72, 0.14) !important;
}
.xspar-break-banner {
  animation: xsparBreakIn 1.6s cubic-bezier(.16,.9,.3,1) forwards;
}
@keyframes xsparBreakIn {
  0% { opacity: 0; transform: translate(-50%, 10px) scale(0.78); filter: blur(4px); }
  16% { opacity: 1; transform: translate(-50%, 0) scale(1.07); filter: blur(0); }
  30% { transform: translate(-50%, 0) scale(1); }
  76% { opacity: 1; transform: translate(-50%, -4px) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -18px) scale(0.98); }
}
`;

/**
 * 纯命令式 DOM 构建 HUD：本组件渲染在 R3F <Canvas> 内，绝不能在 R3F 树里渲染 react-dom 门户 <div>
 * （那会把 div 交给 R3F reconciler 当 Three 元素创建并报 "Div is not part of the THREE namespace"）。
 * 这里在 useEffect 中手工 createElement 挂到外层 DOM 容器、卸载时 remove，完全脱离 React reconciler；
 * 每帧只改 style/textContent，零 React 重渲染。
 */
function createHudDom(onClickJ) {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_CSS;

  const host = document.createElement('div');
  const inFrame = document.querySelector('.mobile-game-frame');
  host.style.cssText = `position:${inFrame ? 'absolute' : 'fixed'};inset:0;pointer-events:none;z-index:65;overflow:hidden;font-family:inherit;`;

  const banner = document.createElement('div');
  banner.style.cssText = 'display:none;position:absolute;left:50%;top:11%;transform:translate(-50%,0);text-align:center;padding:10px 28px;border-radius:14px;background:radial-gradient(ellipse at center, rgba(56,42,14,0.82), rgba(20,18,12,0) 75%);';
  const bannerTitle = document.createElement('div');
  bannerTitle.style.cssText = 'font-size:36px;font-weight:800;color:#ffe08a;letter-spacing:4px;text-shadow:0 0 18px rgba(255,190,60,0.78),0 2px 6px rgba(0,0,0,0.85);';
  const bannerSub = document.createElement('div');
  bannerSub.style.cssText = 'margin-top:4px;font-size:15px;color:#fff3d1;letter-spacing:1.5px;text-shadow:0 1px 4px rgba(0,0,0,0.9);';
  banner.append(bannerTitle, bannerSub);

  const card = document.createElement('div');
  card.className = 'xspar-card';
  card.style.cssText = 'display:none;position:absolute;left:50%;bottom:122px;transform:translateX(-50%);width:min(480px,90vw);box-sizing:border-box;padding:10px 14px 10px;border-radius:12px;background:linear-gradient(180deg,rgba(22,32,30,0.88),rgba(14,20,19,0.91));border:1px solid rgba(142,240,226,0.42);box-shadow:0 6px 24px rgba(0,0,0,0.35);pointer-events:none;';

  const row1 = document.createElement('div');
  row1.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;';
  const title = document.createElement('span');
  title.style.cssText = 'font-size:16px;font-weight:700;color:#ffe3a0;letter-spacing:1.5px;';
  const dots = document.createElement('span');
  dots.style.cssText = 'font-size:12px;color:#9fe8dc;letter-spacing:1px;';
  row1.append(title, dots);

  const row2 = document.createElement('div');
  row2.style.cssText = 'margin-top:5px;display:flex;align-items:center;justify-content:space-between;gap:10px;';
  const status = document.createElement('span');
  status.style.cssText = 'font-size:14px;color:#dcebe7;line-height:1.35;';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'J 拆招';
  btn.style.cssText = 'pointer-events:auto;flex-shrink:0;cursor:pointer;padding:5px 13px;border-radius:8px;font-weight:800;font-size:14px;letter-spacing:1px;color:#1a1408;background:linear-gradient(180deg,#ffe28a,#e3b348);border:1px solid rgba(255,236,170,0.85);box-shadow:0 2px 8px rgba(0,0,0,0.35);';
  btn.addEventListener('click', onClickJ);
  row2.append(status, btn);

  const barOuter = document.createElement('div');
  barOuter.style.cssText = 'margin-top:7px;height:4px;border-radius:3px;background:rgba(255,255,255,0.12);overflow:hidden;';
  const bar = document.createElement('div');
  bar.style.cssText = 'height:100%;width:100%;transform-origin:left center;transform:scaleX(0.01);background:#8ef0e2;';
  barOuter.appendChild(bar);

  const foot = document.createElement('div');
  foot.style.cssText = 'margin-top:6px;font-size:11px;color:rgba(220,235,231,0.74);letter-spacing:0.3px;';
  foot.textContent = '掌风泛金按 J 一招破式 · L 闪避（带无敌帧）· Space 跳越气浪 · 也可近身 J 拆劲保底';

  card.append(row1, row2, barOuter, foot);
  host.append(styleEl, banner, card);

  const parent = inFrame || document.body;
  parent.appendChild(host);

  return {
    host, card, title, dots, status, bar, banner, bannerTitle, bannerSub,
    dispose() {
      btn.removeEventListener('click', onClickJ);
      host.remove();
    },
  };
}

function groundYAt(x, z) {
  const h = terrainHeight(x, z);
  return Number.isFinite(h) ? h : 0;
}

export default function XieSparStage() {
  const sh = sharedAssets();
  const xieTex = useTexture(standTextureUrl(XIE_STAND_PNG));
  const aspect = xieTex?.image?.width && xieTex?.image?.height ? xieTex.image.width / xieTex.image.height : 0.5625;
  const standH = 1.72;
  const planeW = standH * aspect;

  const [warmDone, setWarmDone] = useState(false);
  const domRef = useRef(null);

  const actorRoot = useRef(null);
  const actorMesh = useRef(null);
  const ghostRefs = useRef([]);
  const windRingRef = useRef(null);
  const playerRingRef = useRef(null);
  const gourdRef = useRef(null);
  const laneRefs = useRef([]);
  const projGroupRefs = useRef([]);
  const projWaveRefs = useRef([]);
  const projCrescentRefs = useRef([]);
  const projFanRefs = useRef([]);
  const projPillarRefs = useRef([]);
  const projGlowRefs = useRef([]);
  const ringRefs = useRef([]);
  const pointsRef = useRef(null);

  const mats = useMemo(() => {
    const ghost = [0.3, 0.18, 0.09].map(() => new THREE.MeshBasicMaterial({
      map: xieTex, color: '#9cf6ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    const lane = new THREE.MeshBasicMaterial({ color: '#8ef0e2', transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const windRing = new THREE.MeshBasicMaterial({ color: '#a6fff2', transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const playerRing = new THREE.MeshBasicMaterial({ color: '#ffd86b', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const proj = Array.from({ length: PROJ_SLOTS }, () => ({
      body: new THREE.MeshBasicMaterial({ color: '#8ef0e2', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
      pillar: new THREE.MeshBasicMaterial({ color: '#8ef0e2', transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
      glow: new THREE.MeshBasicMaterial({ map: sh.glowTex, color: '#8ef0e2', transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    }));
    const rings = Array.from({ length: RING_SLOTS }, () => new THREE.MeshBasicMaterial({ color: '#ffd86b', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    const pointsMat = new THREE.PointsMaterial({
      size: 0.28, map: sh.glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const gourd = new THREE.MeshBasicMaterial({ color: '#ffd670', transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    return { ghost, lane, windRing, playerRing, proj, rings, pointsMat, gourd };
  }, [xieTex, sh]);

  useEffect(() => () => {
    for (const m of mats.ghost) m.dispose();
    mats.lane.dispose(); mats.windRing.dispose(); mats.playerRing.dispose();
    for (const p of mats.proj) { p.body.dispose(); p.pillar.dispose(); p.glow.dispose(); }
    for (const m of mats.rings) m.dispose();
    mats.pointsMat.dispose();
    mats.gourd.dispose();
  }, [mats]);

  const particleGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_PARTICLES * 3);
    const col = new Float32Array(MAX_PARTICLES * 3);
    for (let i = 0; i < MAX_PARTICLES; i++) pos[i * 3 + 1] = -999;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(XIE_HOME_X, 0, XIE_HOME_Z), 80);
    return g;
  }, []);
  useEffect(() => () => particleGeo.dispose(), [particleGeo]);

  // HUD DOM 挂载与清理（严格 useEffect 生命周期）
  useEffect(() => {
    const onBtn = (e) => {
      e.stopPropagation();
      notifyXieSparStrike();
    };
    domRef.current = createHudDom(onBtn);
    const warmTimer = setTimeout(() => setWarmDone(true), 150);
    return () => {
      clearTimeout(warmTimer);
      if (domRef.current) {
        domRef.current.dispose();
        domRef.current = null;
      }
      setXieVisualHold(false);
    };
  }, []);

  const pool = useRef(null);
  if (!pool.current) {
    pool.current = {
      parts: Array.from({ length: MAX_PARTICLES }, () => ({ life: 0, maxLife: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1 })),
      partCursor: 0,
      rings: Array.from({ length: RING_SLOTS }, () => ({ active: false, t: 0, dur: 0.6, maxR: 4, flat: true, x: 0, y: 0, z: 0 })),
      ringCursor: 0,
      gourdT: -1,
      gourdDur: 1.25,
      bannerT: 0,
      holdT: 0,
      lungeT: -1, lungeYaw: 0, lungeDist: 1.5,
      recoilT: -1, recoilDur: 1.45, recoilDist: 2.2, recoilDx: 0, recoilDz: 1,
      flinchT: 0,
      spinT: -1,
      flashSparkDone: false,
      lastX: XIE_HOME_X, lastZ: XIE_HOME_Z, moveSpeed: 0,
      hist: Array.from({ length: 8 }, () => ({ x: XIE_HOME_X, y: 0, z: XIE_HOME_Z })),
      histT: 0,
      textTimer: 0,
      prevChXieSpar: 0,
      sawRoundClear: false,
      glowColorTmp: new THREE.Color(),
    };
  }

  function spawnParticles(x, y, z, count, hex, speed = 7, up = 3) {
    const p = pool.current;
    const c = p.glowColorTmp.set(hex);
    for (let i = 0; i < count; i++) {
      const s = p.parts[p.partCursor];
      p.partCursor = (p.partCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * speed;
      s.x = x + (Math.random() - 0.5) * 0.3;
      s.y = y + (Math.random() - 0.5) * 0.4;
      s.z = z + (Math.random() - 0.5) * 0.3;
      s.vx = Math.cos(a) * sp;
      s.vz = Math.sin(a) * sp;
      s.vy = up * (0.4 + Math.random() * 0.9);
      s.maxLife = 0.42 + Math.random() * 0.5;
      s.life = s.maxLife;
      s.r = c.r; s.g = c.g; s.b = c.b;
    }
  }

  function spawnRing(x, y, z, colorHex, maxR = 5, dur = 0.55, flat = true) {
    const p = pool.current;
    const idx = p.ringCursor;
    p.ringCursor = (p.ringCursor + 1) % RING_SLOTS;
    const r = p.rings[idx];
    r.active = true; r.t = 0; r.dur = dur; r.maxR = maxR; r.flat = flat;
    r.x = x; r.y = y; r.z = z;
    mats.rings[idx].color.set(colorHex);
  }

  function showBannerDom(titleText, subText) {
    const d = domRef.current;
    if (!d) return;
    d.bannerTitle.textContent = titleText;
    d.bannerSub.textContent = subText;
    const b = d.banner;
    b.style.display = 'block';
    b.classList.remove('xspar-break-banner');
    void b.offsetWidth; // 强制 reflow 重启动画
    b.classList.add('xspar-break-banner');
    pool.current.bannerT = 1.65;
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.code !== 'KeyJ' || e.repeat) return;
      notifyXieSparStrike();
    };
    window.addEventListener('keydown', onKey);
    const unsubMob = subscribeMobilePress((code) => {
      if (code === 'KeyJ') notifyXieSparStrike();
    });
    return () => {
      window.removeEventListener('keydown', onKey);
      if (unsubMob) unsubMob();
    };
  }, []);

  useFrame((r3f, dtRaw) => {
    const p = pool.current;
    const dt = Math.min(dtRaw || 0.016, 0.05);
    const simDt = world.paused ? 0 : dt;
    const st = getXieDuelState();
    const chXieSpar = Number(chapter.xieSpar || 0);

    // ---- 1) 视觉事件 ----
    p.sawRoundClear = false;
    const events = drainXieDuelEvents();
    for (const ev of events) {
      if (ev.type === 'roundClear') p.sawRoundClear = true;
      if (ev.type === 'windupStart') {
        p.flashSparkDone = false;
        spawnRing(ev.x, groundYAt(ev.x, ev.z) + 0.1, ev.z, '#8ef0e2', 3.0, 0.6, true);
      } else if (ev.type === 'aimLocked') {
        mats.lane.color.set('#ffd86b');
      } else if (ev.type === 'moveRelease' || ev.type === 'moveRelease2') {
        p.lungeT = 0;
        p.lungeYaw = ev.yaw;
        p.lungeDist = ev.round === 2 ? 1.9 : (ev.round === 3 ? 1.35 : 1.55);
        if (ev.type === 'moveRelease2') p.spinT = 0;
        const gy = groundYAt(ev.x, ev.z);
        spawnParticles(ev.x, gy + 1.1, ev.z, 14, ev.round === 3 ? '#ffcf70' : '#8ef0e2', 5.5, 1.8);
        bang({ shake: 0.08, stop: 0 });
      } else if (ev.type === 'normalStrike') {
        p.flinchT = 0.24;
        const y = groundYAt(ev.x, ev.z) + 1.25;
        spawnRing(ev.x, y, ev.z, '#ffe39a', 2.2, 0.35, false);
        spawnParticles(ev.x, y, ev.z, 18, '#ffe6a3', 6.5, 2.5);
        bang({ shake: 0.14, stop: 0.03 });
      } else if (ev.type === 'dodgeEvade') {
        spawnRing(ev.x, groundYAt(ev.x, ev.z) + 0.1, ev.z, '#9ff8ff', 2.6, 0.45, true);
        spawnParticles(ev.x, groundYAt(ev.x, ev.z) + 0.9, ev.z, 14, '#b8fbff', 4.2, 1.6);
      } else if (ev.type === 'playerHit') {
        const gy = groundYAt(ev.x, ev.z);
        spawnParticles(ev.x, gy + 1.2, ev.z, 24, '#b9efe6', 6.5, 3.2);
        spawnRing(ev.x, gy + 1.2, ev.z, '#9fe8dc', 3.4, 0.4, false);
        // 震屏与顿帧由 takeHit 标准链给，这里补气浪环与碎雾即可
      } else if (ev.type === 'shatter') {
        spawnParticles(ev.x, groundYAt(ev.x, ev.z) + 1.0, ev.z, 12, '#ffe08a', 6, 2.5);
      } else if (ev.type === 'perfectBreak') {
        p.recoilT = 0;
        p.recoilDur = 1.45;
        p.recoilDist = ev.recoilDist || 2.4;
        const dx = XIE_HOME_X - ev.x, dz = XIE_HOME_Z - ev.z;
        const len = Math.hypot(dx, dz) || 1;
        p.recoilDx = dx / len; p.recoilDz = dz / len;
        const by = groundYAt(ev.x, ev.z) + 1.25;
        const gold = ev.variant === 'normal' ? '#ffe39a' : '#ffd35c';
        spawnRing(ev.x, by, ev.z, gold, ev.big ? 6.2 : 3.6, 0.62, false);
        spawnRing(ev.x, groundYAt(ev.x, ev.z) + 0.12, ev.z, gold, ev.big ? 7.8 : 4.2, 0.7, true);
        if (ev.big) spawnRing(ev.x, by, ev.z, '#9ef7ec', 4.4, 0.5, false);
        spawnParticles(ev.x, by, ev.z, ev.big ? 64 : 26, '#ffe38a', ev.big ? 10.5 : 7, 4.2);
        spawnParticles(ev.x, by, ev.z, ev.big ? 32 : 12, '#8ef5e4', 8, 3.0);
        p.gourdT = 0;
        p.holdT = 1.65;
        setXieVisualHold(true);
        bang({ shake: ev.big ? 0.55 : 0.26, stop: ev.big ? 0.045 : 0.035 });
        fx.skill = Math.max(fx.skill || 0, ev.big ? 0.13 : 0.06);
        spawnFloat(ev.px, groundYAt(ev.px, ev.pz) + 1.95, ev.pz, ev.variant === 'normal' ? '拆' : '破', '#ffe08a', ev.big ? 1.15 : 0.9, { style: 'skill', life: 1.0 });

        if (ev.big) {
          const subMap = {
            parry: '掌风泛金，迎身拆解 —— 一招破式！',
            flash: '抢在出手一瞬贴身迎拆 —— 快人一线！',
            counter: '侧闪让过杀招，借势反打 —— 破式！',
          };
          showBannerDom(`破招 · ${ev.moveName}`, subMap[ev.variant] || '气劲崩散，谢孤鸿收势后退');
        } else {
          showBannerDom(`拆开了 · ${ev.moveName}`, '近身连拆拆劲，稳稳接住这一招');
        }
      }
    }

    // 横幅计时（即使在对话中也在上层飘完 1.6s 后隐藏，不挡底部对话框）
    if (p.bannerT > 0) {
      p.bannerT = Math.max(0, p.bannerT - dt);
      if (p.bannerT <= 0 && domRef.current) domRef.current.banner.style.display = 'none';
    }

    // 读档/外部直接清掉 xieSpar（非自然 roundClear）自愈清理
    if (p.prevChXieSpar > 0 && chXieSpar === 0 && !p.sawRoundClear) {
      p.holdT = 0; p.lungeT = -1; p.recoilT = -1; p.spinT = -1; p.gourdT = -1; p.bannerT = 0;
      p.moveSpeed = 0; p.flinchT = 0;
      for (const pt of p.parts) { pt.life = 0; pt.y = -999; }
      for (const rr of p.rings) rr.active = false;
      for (const h of p.hist) { h.x = XIE_HOME_X; h.z = XIE_HOME_Z; }
      setXieVisualHold(false);
      if (domRef.current) domRef.current.banner.style.display = 'none';
    }
    p.prevChXieSpar = chXieSpar;

    // ---- 2) 谢孤鸿立牌与残影 ----
    const visible = chXieSpar > 0 || p.holdT > 0;
    if (p.holdT > 0 && simDt > 0) {
      p.holdT = Math.max(0, p.holdT - simDt);
      if (p.holdT <= 0) setXieVisualHold(false);
    }
    if (actorRoot.current) actorRoot.current.visible = visible;

    if (visible) {
      let lx = 0, lz = 0, lungeLean = 0;
      if (p.lungeT >= 0) {
        p.lungeT += simDt;
        const u = Math.min(1, p.lungeT / 0.34);
        const pulse = Math.sin(u * Math.PI);
        lx += Math.sin(p.lungeYaw) * p.lungeDist * pulse;
        lz += Math.cos(p.lungeYaw) * p.lungeDist * pulse;
        lungeLean = 0.24 * pulse;
        if (p.lungeT >= 0.34) p.lungeT = -1;
      }
      let rx = 0, rz = 0, recoilWobble = 0, recoilLean = 0;
      if (p.recoilT >= 0) {
        p.recoilT += simDt;
        const u = Math.min(1, p.recoilT / p.recoilDur);
        const back = u < 0.16 ? (u / 0.16) : Math.max(0, 1 - (u - 0.16) / 0.84);
        rx = p.recoilDx * p.recoilDist * back;
        rz = p.recoilDz * p.recoilDist * back;
        recoilWobble = Math.sin(u * Math.PI * 6.5) * (1 - u) * 0.24;
        recoilLean = -0.25 * back;
        if (p.recoilT >= p.recoilDur) p.recoilT = -1;
      }
      let flinchPush = 0;
      if (p.flinchT > 0) {
        p.flinchT = Math.max(0, p.flinchT - simDt);
        flinchPush = (p.flinchT / 0.24) * 0.32;
      }

      if (st.activeRound && st.phase === 'windup' && st.aimLocked) {
        const defNow = XIE_MOVE_DEFS[st.activeRound];
        if (!p.flashSparkDone && (st.phaseDur - st.phaseT) <= defNow.windupParryLead) {
          p.flashSparkDone = true;
          const hx = XIE_HOME_X + Math.sin(st.aimYaw) * 0.55;
          const hz = XIE_HOME_Z + Math.cos(st.aimYaw) * 0.55;
          const hy = groundYAt(hx, hz) + 1.32;
          spawnParticles(hx, hy, hz, 16, '#ffe38a', 3.6, 1.2);
          spawnRing(hx, hy, hz, '#ffd86b', 1.3, 0.28, false);
        }
      }

      let sinkY = 0, squashY = 1, windLean = 0, swayZ = 0;
      if (st.activeRound && st.phase === 'windup') {
        const wu = Math.min(1, st.phaseT / st.phaseDur);
        sinkY = -0.07 * wu;
        squashY = 1 - 0.055 * wu;
        windLean = -0.13 * wu;
        const t = r3f.clock.elapsedTime;
        swayZ = Math.sin(t * (st.aimLocked ? 14 : 7)) * (st.aimLocked ? 0.035 : 0.05);
      }

      const wx = XIE_HOME_X + lx + rx - Math.sin(world.yaw || 0) * flinchPush;
      const wz = XIE_HOME_Z + lz + rz - Math.cos(world.yaw || 0) * flinchPush;
      const baseG = groundYAt(XIE_HOME_X, XIE_HOME_Z);
      const wy = baseG + sinkY;
      const root = actorRoot.current;

      if (root) {
        const speed = Math.hypot(wx - p.lastX, wz - p.lastZ) / Math.max(simDt, 0.001);
        p.moveSpeed = p.moveSpeed * 0.7 + speed * 0.3;
        p.lastX = wx; p.lastZ = wz;
        root.position.set(wx, wy, wz);
        root.rotation.set(0, Math.atan2(r3f.camera.position.x - wx, r3f.camera.position.z - wz), 0);
      }
      if (actorMesh.current) {
        const hNow = standH * squashY;
        actorMesh.current.position.set(0, hNow * 0.5, 0);
        actorMesh.current.scale.set(planeW, hNow, 1);
        actorMesh.current.rotation.set(windLean + lungeLean + recoilLean, 0, recoilWobble + swayZ);
      }

      p.histT += simDt;
      if (p.histT >= 0.04) {
        p.histT = 0;
        p.hist.pop();
        p.hist.unshift({ x: wx, y: wy, z: wz });
      }
      const showGhost = p.moveSpeed > 2.4 || p.recoilT >= 0;
      const gi = [2, 4, 7];
      for (let i = 0; i < 3; i++) {
        const gm = ghostRefs.current[i];
        if (!gm) continue;
        gm.visible = showGhost;
        if (showGhost) {
          const h = p.hist[gi[i]];
          gm.position.set(h.x - wx, (h.y - wy) + (standH * squashY) * 0.5, h.z - wz);
          gm.scale.set(planeW * (1 - i * 0.04), standH * squashY, 1);
          mats.ghost[i].opacity = (0.28 - i * 0.08) * Math.min(1, p.moveSpeed / 9);
        }
      }
    }

    // 蓄力收缩环
    if (windRingRef.current) {
      const showWr = visible && chXieSpar > 0 && st.phase === 'windup';
      windRingRef.current.visible = showWr;
      if (showWr) {
        const u = Math.min(1, st.phaseT / st.phaseDur);
        const rad = 3.4 - 2.25 * u;
        windRingRef.current.position.set(XIE_HOME_X, groundYAt(XIE_HOME_X, XIE_HOME_Z) + 0.12, XIE_HOME_Z);
        windRingRef.current.scale.set(rad, 1, rad);
        mats.windRing.color.set(st.aimLocked ? '#ffd86b' : '#8ef0e2');
        mats.windRing.opacity = 0.45 + 0.4 * u;
      }
    }

    // 地面出招方向引导小环
    const laneAngles = st.activeRound === 2
      ? [st.aimYaw - XIE_MOVE_DEFS[2].spread, st.aimYaw + XIE_MOVE_DEFS[2].spread, 99]
      : st.activeRound === 3
        ? [st.aimYaw - 0.34, st.aimYaw, st.aimYaw + 0.34]
        : [st.aimYaw, 99, 99];
    const showLanes = chXieSpar > 0 && (st.phase === 'windup' || st.projectiles.length > 0);
    mats.lane.color.set(st.phase === 'windup' && st.aimLocked ? '#ffd86b' : '#8ef0e2');
    mats.lane.opacity = showLanes ? (st.aimLocked ? 0.55 : 0.34) : 0;
    for (let i = 0; i < 21; i++) {
      const m = laneRefs.current[i];
      if (!m) continue;
      const laneIdx = Math.floor(i / 7);
      const step = (i % 7) + 1;
      const a = laneAngles[laneIdx];
      const ok = showLanes && a < 90;
      m.visible = ok;
      if (ok) {
        const d = 1.8 + step * 1.45;
        const x = XIE_HOME_X + Math.sin(a) * d;
        const z = XIE_HOME_Z + Math.cos(a) * d;
        m.position.set(x, groundYAt(x, z) + 0.06, z);
        m.scale.setScalar(st.phase === 'windup' && st.aimLocked ? 0.36 : 0.28);
      }
    }

    // ---- 3) 掌风 / 弧风 / 酒浪弹体池 ----
    for (let i = 0; i < PROJ_SLOTS; i++) {
      const g = projGroupRefs.current[i];
      if (g) g.visible = false;
    }
    const live = st.projectiles;
    const time = r3f.clock.elapsedTime;
    for (let i = 0; i < Math.min(PROJ_SLOTS, live.length); i++) {
      const pr = live[i];
      const g = projGroupRefs.current[i];
      if (!g) continue;
      g.visible = true;
      g.position.set(pr.x, groundYAt(pr.x, pr.z), pr.z);
      g.rotation.set(0, pr.yaw, 0);
      const wm = projWaveRefs.current[i];
      const cm = projCrescentRefs.current[i];
      const fm = projFanRefs.current[i];
      if (wm) wm.visible = pr.kind === 'wave';
      if (cm) cm.visible = pr.kind === 'crescent';
      if (fm) fm.visible = pr.kind === 'fan';
      for (let k = 0; k < 3; k++) {
        const pm = projPillarRefs.current[i * 3 + k];
        if (!pm) continue;
        pm.visible = pr.kind === 'fan';
        if (pr.kind === 'fan') {
          pm.position.set((k - 1) * 1.25, 0.95, -0.1);
          pm.rotation.set(0.14 * (k - 1), time * (k % 2 ? 7 : -7), 0); // 竖直立柱绕自身 Y 轴旋转成风旋
        }
      }
      const glow = projGlowRefs.current[i];
      if (glow) {
        glow.position.set(0, pr.kind === 'fan' ? 0.95 : 0.8, -0.25);
        glow.rotation.set(0, Math.atan2(r3f.camera.position.x - pr.x, r3f.camera.position.z - pr.z) - pr.yaw, 0);
        glow.scale.set(pr.kind === 'fan' ? 4.4 : 3.0, pr.kind === 'fan' ? 1.9 : 1.7, 1);
      }

      const pulse = pr.inWindow ? 1 + 0.1 * Math.sin(time * 32) : 1;
      const col = pr.inWindow ? '#ffd86b' : pr.color;
      const pm = mats.proj[i];
      pm.body.color.set(col);
      pm.pillar.color.set(col);
      pm.glow.color.set(col);
      pm.body.opacity = pr.inWindow ? 0.86 : 0.72;
      pm.glow.opacity = pr.inWindow ? 0.42 : 0.28;
      g.scale.set(pulse, 1, pulse);
    }

    // 主角脚下破招窗金环
    if (playerRingRef.current) {
      const ppos0 = world.player && world.player.pos ? world.player.pos : world;
      const hudV = chXieSpar > 0 && !story.talkId ? computeXieHudView(ppos0.x, ppos0.z) : null;
      const on = Boolean(hudV && (hudV.windowActive || hudV.counterActive));
      playerRingRef.current.visible = on;
      if (on) {
        playerRingRef.current.position.set(ppos0.x, groundYAt(ppos0.x, ppos0.z) + 0.09, ppos0.z);
        const s = 1.08 + 0.08 * Math.sin(time * 18);
        playerRingRef.current.scale.set(s, 1, s);
        mats.playerRing.opacity = 0.6 + 0.3 * Math.sin(time * 20);
      }
    }

    // ---- 4) 冲击环池、粒子池、酒葫芦 ----
    for (let i = 0; i < RING_SLOTS; i++) {
      const r = p.rings[i];
      const m = ringRefs.current[i];
      if (!m) continue;
      if (!r.active) { m.visible = false; continue; }
      if (simDt > 0) r.t += simDt;
      const u = Math.min(1, r.t / r.dur);
      if (u >= 1) {
        r.active = false;
        m.visible = false;
        mats.rings[i].opacity = 0;
        continue;
      }
      m.visible = true;
      const ease = 1 - Math.pow(1 - u, 3);
      const rad = 0.45 + r.maxR * ease;
      m.position.set(r.x, r.y, r.z);
      m.scale.set(rad, rad, rad);
      if (r.flat) m.rotation.set(-Math.PI / 2, 0, 0);
      else m.quaternion.copy(r3f.camera.quaternion);
      mats.rings[i].opacity = 0.85 * (1 - u) * (1 - u);
    }

    const posAttr = particleGeo.getAttribute('position');
    const colAttr = particleGeo.getAttribute('color');
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const s = p.parts[i];
      if (s.life > 0) {
        if (simDt > 0) s.life -= simDt;
        if (s.life <= 0) {
          posAttr.array[i * 3 + 1] = -999;
          colAttr.array[i * 3] = 0; colAttr.array[i * 3 + 1] = 0; colAttr.array[i * 3 + 2] = 0;
          continue;
        }
        s.vy -= 6.5 * simDt;
        s.vx *= (1 - 1.8 * simDt);
        s.vz *= (1 - 1.8 * simDt);
        s.x += s.vx * simDt;
        s.y += s.vy * simDt;
        s.z += s.vz * simDt;
        const fade = Math.min(1, (s.life / s.maxLife) * 1.4);
        posAttr.array[i * 3] = s.x;
        posAttr.array[i * 3 + 1] = s.y;
        posAttr.array[i * 3 + 2] = s.z;
        colAttr.array[i * 3] = s.r * fade;
        colAttr.array[i * 3 + 1] = s.g * fade;
        colAttr.array[i * 3 + 2] = s.b * fade;
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    if (gourdRef.current) {
      if (p.gourdT >= 0 && simDt > 0) {
        p.gourdT += simDt;
        const u = Math.min(1, p.gourdT / p.gourdDur);
        if (u >= 1) {
          p.gourdT = -1;
          gourdRef.current.visible = false;
        } else {
          gourdRef.current.visible = true;
          const arc = Math.sin(u * Math.PI);
          gourdRef.current.position.set(XIE_HOME_X + u * 0.4, groundYAt(XIE_HOME_X, XIE_HOME_Z) + 1.45 + arc * 2.3, XIE_HOME_Z);
          gourdRef.current.rotation.set(u * Math.PI * 2, u * Math.PI * 6, Math.sin(u * Math.PI * 2) * 0.6);
          mats.gourd.opacity = 0.95 * (1 - Math.pow(u, 3));
          gourdRef.current.scale.setScalar(0.95 + 0.25 * arc);
        }
      } else {
        gourdRef.current.visible = false;
      }
    }

    // ---- 5) 命令式 DOM HUD（零 React 重渲染） ----
    const dom = domRef.current;
    if (dom) {
      const ppos = world.player && world.player.pos ? world.player.pos : world;
      const hudOn = chXieSpar > 0 && !story.talkId && !world.paused && !combat.dead;
      dom.card.style.display = hudOn ? 'block' : 'none';
      if (hudOn) {
        const hv = computeXieHudView(ppos.x, ppos.z);
        if (hv) {
          if (dom.card.dataset.mode !== hv.mode) dom.card.dataset.mode = hv.mode;
          p.textTimer -= simDt;
          if (p.textTimer <= 0) {
            p.textTimer = 0.06;
            dom.title.textContent = `${hv.roundLabel} · ${hv.name}`;
            dom.status.textContent = hv.statusText;
            const hot = hv.windowActive || hv.counterActive;
            dom.status.style.color = hot ? '#ffd86b' : (hv.mode === 'aimlock' ? '#ffeec2' : '#dcebe7');
            dom.status.style.fontSize = hot ? '18px' : '14px';
            dom.status.style.fontWeight = hot ? '700' : '500';
            dom.dots.textContent = hv.need > 0 ? `普通拆劲 ${'●'.repeat(hv.hits)}${'○'.repeat(Math.max(0, hv.need - hv.hits))}` : '';
          }
          dom.bar.style.transform = `scaleX(${Math.max(0.001, Math.min(1, hv.progress)).toFixed(3)})`;
          dom.bar.style.background = (hv.windowActive || hv.counterActive) ? 'linear-gradient(90deg,#ffd86b,#fff3c4)' : 'linear-gradient(90deg,#58d8c8,#a9fff2)';
        }
      }
    }
  });

  // R3F 内只返回 Three 元素；DOM HUD 已在 useEffect 中手工挂载
  return (
    <>
      {!warmDone && (
        <group position={[XIE_HOME_X, -90, XIE_HOME_Z]}>
          <mesh geometry={sh.quad} material={mats.ghost[0]} />
          <mesh geometry={sh.groundRing} material={mats.lane} />
          <mesh geometry={sh.quad} material={mats.proj[0].body} />
          <mesh geometry={sh.gourdGeo} material={mats.gourd} />
          <mesh geometry={sh.quad} material={mats.proj[0].glow} />
          <points geometry={particleGeo} material={mats.pointsMat} />
        </group>
      )}
      <group ref={actorRoot} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <circleGeometry args={[0.42, 20]} />
          <meshBasicMaterial color="#101812" transparent opacity={0.34} depthWrite={false} />
        </mesh>
        <mesh ref={actorMesh}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={xieTex} transparent alphaTest={0.04} depthWrite side={THREE.DoubleSide} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} ref={(el) => { ghostRefs.current[i] = el; }} geometry={sh.quad} material={mats.ghost[i]} visible={false} />
        ))}
      </group>

      <mesh ref={windRingRef} geometry={sh.groundRing} material={mats.windRing} visible={false} />

      {Array.from({ length: 21 }, (_, i) => (
        <mesh key={i} ref={(el) => { laneRefs.current[i] = el; }} geometry={sh.groundRing} material={mats.lane} visible={false} />
      ))}

      {Array.from({ length: PROJ_SLOTS }, (_, i) => (
        <group key={i} ref={(el) => { projGroupRefs.current[i] = el; }} visible={false}>
          <mesh ref={(el) => { projWaveRefs.current[i] = el; }} geometry={sh.waveArc} material={mats.proj[i].body} position={[0, 0.42, 0]} />
          <mesh ref={(el) => { projCrescentRefs.current[i] = el; }} geometry={sh.crescentArc} material={mats.proj[i].body} position={[0, 0.5, 0]} />
          <mesh ref={(el) => { projFanRefs.current[i] = el; }} geometry={sh.fanArc} material={mats.proj[i].body} position={[0, 0.45, 0]} />
          {[0, 1, 2].map((k) => (
            <mesh key={k} ref={(el) => { projPillarRefs.current[i * 3 + k] = el; }} geometry={sh.pillar} material={mats.proj[i].pillar} visible={false} />
          ))}
          <mesh ref={(el) => { projGlowRefs.current[i] = el; }} geometry={sh.quad} material={mats.proj[i].glow} />
        </group>
      ))}

      <mesh ref={playerRingRef} geometry={sh.groundRing} material={mats.playerRing} visible={false} />

      {Array.from({ length: RING_SLOTS }, (_, i) => (
        <mesh key={i} ref={(el) => { ringRefs.current[i] = el; }} geometry={sh.groundRing} material={mats.rings[i]} visible={false} />
      ))}

      <points ref={pointsRef} geometry={particleGeo} material={mats.pointsMat} frustumCulled={false} />

      <mesh ref={gourdRef} geometry={sh.gourdGeo} material={mats.gourd} visible={false} />
    </>
  );
}
