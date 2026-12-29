import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import Stand from './Stand';
import { publicUrl } from '../../../lib/publicUrl';
import { FxLight } from '../fx/FxLight';
import { terrainHeight } from '../maps/ground';
import { peekPlayerState } from '../stores/gameSession';
import { avatarThumb } from './thumbAssetUrls';
import {
  ch7Cinema, cinemaPose, subscribeCh7Cinema, tickCh7Cinema,
  advanceCh7Cinema, skipCh7Cinema, ch7CinemaView, bindCh7CinemaDeps,
  BLOOD_PIT_POS, GATE_TRI,
} from './ch7CinemaStore';

bindCh7CinemaDeps({ peekPlayerState });

const WAN_STAND = publicUrl('/portraits/wanning/wanning-stand.png');
const QING_STAND = publicUrl('/portraits/qingwu/qingwu-stand.png');
const WSH_STAND = publicUrl('/portraits/wanshu/wanshu-stand.png');

function useCh7CinemaRev() {
  const [rev, setRev] = useState(() => ch7Cinema.rev);
  useEffect(() => subscribeCh7Cinema(() => setRev(ch7Cinema.rev)), []);
  return rev;
}

/** 确定性伪随机（保证每次打开画面布局稳定、测试可复现）。 */
function seeded(i, salt = 1) {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** 软边雾团贴图：径向渐变（中心浓、边缘透明），血雾与阴风鬼雾看起来是雾而不是硬壳球。 */
function makeSoftFogTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.42)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** 锯齿状带孔坑沿几何：外圈碎石轮廓 -> 内圈裂口轮廓（真洞，不做实心红圆盘）。 */
function makeRaggedRingGeo(rxOut, rzOut, rxIn, rzIn, seed, liftInner = 0) {
  const sh = new THREE.Shape();
  const n = 24;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const j = 0.88 + 0.2 * seeded(i, seed);
    const x = Math.cos(a) * rxOut * j;
    const y = Math.sin(a) * rzOut * j;
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  sh.closePath();
  const hole = new THREE.Path();
  for (let i = n - 1; i >= 0; i--) {
    const a = (i / n) * Math.PI * 2;
    const j = 0.9 + 0.18 * seeded(i, seed + 9);
    const x = Math.cos(a) * rxIn * j;
    const y = Math.sin(a) * rzIn * j;
    if (i === n - 1) hole.moveTo(x, y); else hole.lineTo(x, y);
  }
  hole.closePath();
  sh.holes.push(hole);
  const g = new THREE.ShapeGeometry(sh);
  // ShapeGeometry 在 XY 平面，旋转 -90° 落到 XZ（y_local 对应 -z_world）
  g.rotateX(-Math.PI / 2);
  if (liftInner !== 0) {
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k), pz = pos.getZ(k);
      const r = Math.hypot(px / rxOut, pz / rzOut);
      if (r < 0.86) pos.setY(k, liftInner);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

function makeIrregularBloodDisc(rx, rz, seed) {
  const sh = new THREE.Shape();
  const n = 28;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const j = 0.94 + 0.09 * seeded(i, seed);
    const x = Math.cos(a) * rx * j;
    const y = Math.sin(a) * rz * j;
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  sh.closePath();
  const g = new THREE.ShapeGeometry(sh);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** 崩裂碎石浮块几何（Dodecahedron 做非均匀压扁与顶点微扰，像从地底整块崩起来的石板/岩石）。 */
function makeFloatingRockGeo(seed) {
  const g = new THREE.DodecahedronGeometry(1, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.86 + 0.28 * seeded(i, seed);
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

const WSH0 = GATE_TRI.wanshu;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const RX_OUT = 4.75, RZ_OUT = 3.55;   // 血坑外沿约 9.5m × 7.1m（比之前 2.8m 小裂口放大 3 倍以上）
const RX_LIQ = 4.15, RZ_LIQ = 3.05;   // 血池液面

export function Ch7CinemaWorld() {
  useCh7CinemaRev();
  const wanRef = useRef();
  const qingRef = useRef();
  const wshRef = useRef();
  const wispRef = useRef();
  const wispMat = useRef();
  const clothRef = useRef();
  const bloodGroupRef = useRef();
  const liquidRef = useRef();
  const liquidMat = useRef();
  const ripplesRef = useRef();
  const rippleMats = useRef([]);
  const rocksGroupRef = useRef();
  const fogGroupRef = useRef();
  const bloodRainRef = useRef();
  const ghostFireGroupRef = useRef();
  const bloodLightRef = useRef();
  const coldLightRef = useRef();
  const stairsRef = useRef();
  const chainsGroupRef = useRef();

  const chainCylRefs = [useRef(), useRef(), useRef(), useRef()];
  const chainKaRefs = [useRef(), useRef(), useRef(), useRef()];
  const chainKbRefs = [useRef(), useRef(), useRef(), useRef()];
  const beadsRef = useRef();
  const BEADS_PER = 24;
  const beadDummy = useMemo(() => new THREE.Object3D(), []);

  const dropDummy = useMemo(() => new THREE.Object3D(), []);

  // 预建几何与材质（零每帧重建）
  const assets = useMemo(() => {
    const rimGeo = makeRaggedRingGeo(RX_OUT, RZ_OUT, RX_LIQ * 0.97, RZ_LIQ * 0.97, 3.1, 0.34);
    const charGeo = makeRaggedRingGeo(RX_OUT * 0.88, RZ_OUT * 0.88, RX_LIQ * 0.94, RZ_LIQ * 0.94, 7.7, 0.0);
    const liqGeo = makeIrregularBloodDisc(RX_LIQ, RZ_LIQ, 5.3);
    const rockGeos = [0, 1, 2, 3].map((k) => makeFloatingRockGeo(40 + k * 13));
    const fogTex = makeSoftFogTexture();

    // 16 块厚重青黑岩墩浮块：外圈环绕 + 北侧后方高处悬浮，刻意让开正南朝镜头方向，保证晚宁回头脸部完全无遮挡
    const rockSeeds = Array.from({ length: 16 }, (_, i) => {
      let x, z, baseY;
      if (i < 12) {
        // 外圈 12 块：角度均布但把正南（ang≈π/2）附近两块挪向东南/西南偏外，不落在视线轴线上
        const ang = (i / 12) * Math.PI * 2 + 0.12;
        const r = (i === 0 || i === 1 ? 6.8 : 4.6 + seeded(i, 11) * 1.7);
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r * 0.72;
        baseY = 0.6 + seeded(i, 13) * 1.9;
      } else {
        // 4 块放在血坑后侧/东西两侧高空中（ang 在 -π 到 -0.4 即北侧半圆），悬浮在晚宁身后像悬空的残石穹顶
        const angs = [-0.5, -1.3, -2.1, -2.75];
        const ang = angs[i - 12];
        const r = 2.4 + (i - 12) * 0.45;
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r * 0.85;
        baseY = 1.9 + (i % 3) * 0.55;
      }
      return {
        x, z, baseY,
        sx: 0.52 + seeded(i, 14) * 0.56,
        sy: 0.36 + seeded(i, 15) * 0.28, // 厚实岩墩厚度 0.7~1.3m
        sz: 0.52 + seeded(i, 16) * 0.5,
        rot0: seeded(i, 17) * Math.PI * 2,
        spin: (seeded(i, 18) - 0.5) * 0.32,
        bobSpeed: 0.7 + seeded(i, 19) * 0.9,
        phase: seeded(i, 20) * Math.PI * 2,
        geoIdx: i % 4,
      };
    });

    // 坑沿 24 块立体焦黑崩石（环绕坑口，高低错落向外翻倒，缝隙透暗红地光，不做平面圆饼）
    const rimRocks = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      const j = 0.96 + 0.12 * seeded(i, 71);
      return {
        x: Math.cos(a) * RX_OUT * 0.92 * j,
        z: Math.sin(a) * RZ_OUT * 0.92 * j,
        rx: a,
        sx: 0.55 + seeded(i, 72) * 0.45,
        sy: 0.32 + seeded(i, 73) * 0.34,
        sz: 0.5 + seeded(i, 74) * 0.4,
        rotY: a + seeded(i, 75) * 0.8,
        tilt: (seeded(i, 76) - 0.5) * 0.7,
        geoIdx: i % 4,
      };
    });
    const rimRockMat = new THREE.MeshStandardMaterial({ color: '#2b2428', roughness: 0.94, metalness: 0.08, emissive: '#1f0508', emissiveIntensity: 0.4 });
    const charRockMat = new THREE.MeshStandardMaterial({ color: '#3f4a56', roughness: 0.92, metalness: 0.08, emissive: '#26070a', emissiveIntensity: 0.5 });
    

    const fogParams = Array.from({ length: 22 }, (_, i) => ({
      ang: seeded(i, 31) * Math.PI * 2,
      rad: 0.4 + seeded(i, 32) * 3.4,
      speed: 0.09 + seeded(i, 33) * 0.1,
      phase: seeded(i, 34),
      baseScale: 3.2 + seeded(i, 35) * 3.5,
      black: i % 3 === 0, // 1/3 为浓黑阴风鬼雾，2/3 为暗红血雾
    }));

    const dropSeeds = Array.from({ length: 96 }, (_, i) => ({
      ang: seeded(i, 41) * Math.PI * 2,
      vx: 0.5 + seeded(i, 42) * 1.6,
      vy: 2.4 + seeded(i, 43) * 2.8,
      phase: seeded(i, 44),
      size: 0.03 + seeded(i, 45) * 0.042,
    }));

    return {
      rimGeo, charGeo, liqGeo, rockGeos, rimRocks, rimRockMat, charRockMat, fogTex, rockSeeds, fogParams, dropSeeds,
      rippleGeo: new THREE.RingGeometry(0.88, 1.0, 48).rotateX(-Math.PI / 2),
    };
  }, []);

  // 石阶参数：从血坑东南侧岸边斜向伸向血海深处（前高后低没入血水，不是往天上爬楼）
  const stairs = useMemo(() => Array.from({ length: 12 }, (_, i) => ({
    x: BLOOD_PIT_POS.x + 1.6 - i * 0.06,
    z: BLOOD_PIT_POS.z + 4.6 - i * 0.6,  // 从南岸上方一路架向血池中心
    dy: 2.3 - i * 0.2,                   // 整体抬在血面上方 2.1m -> 0.1m 斜向落下，12 级全露不被地面埋
  })), []);

  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const tmpA = useMemo(() => new THREE.Vector3(), []);
  const tmpB = useMemo(() => new THREE.Vector3(), []);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);
  const wasActive = useRef(false);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 0.016, 0.1);
    const now = performance.now() * 0.001;

    const hideAll = () => {
      for (const r of [wanRef, qingRef, wshRef, wispRef, clothRef, bloodGroupRef, rocksGroupRef, fogGroupRef, bloodRainRef, ghostFireGroupRef, stairsRef, chainsGroupRef]) {
        if (r?.current) r.current.visible = false;
      }
    };

    if (!ch7Cinema.active) {
      if (wasActive.current) {
        wasActive.current = false;
        const ps = peekPlayerState();
        if (ps) ps.camSnap = true;
      }
      hideAll();
      state.gl.render(state.scene, state.camera);
      return;
    }
    tickCh7Cinema(dt);
    if (!ch7Cinema.active) {
      hideAll();
      state.gl.render(state.scene, state.camera);
      return;
    }
    wasActive.current = true;

    const s = peekPlayerState();
    if (s) {
      const px = cinemaPose.player.x, pz = cinemaPose.player.z;
      s.pos.x += (px - s.pos.x) * Math.min(1, dt * 7);
      s.pos.z += (pz - s.pos.z) * Math.min(1, dt * 7);
      s.pos.y = terrainHeight(s.pos.x, s.pos.z);
      // 过场期间小武面朝血坑/晚宁方向（扑过去抓衣角时身体朝向裂口）
      s.yaw = Math.atan2(BLOOD_PIT_POS.x - s.pos.x, BLOOD_PIT_POS.z - s.pos.z);
    }

    const cam = cinemaPose.cam;
    const shakeX = cam.shake > 0.0005 ? Math.sin(now * 53) * cam.shake : 0;
    const shakeY = cam.shake > 0.0005 ? Math.cos(now * 67) * cam.shake : 0;
    state.camera.position.set(cam.px + shakeX, cam.py + shakeY, cam.pz);
    state.camera.lookAt(cam.lx + shakeX, cam.ly + shakeY, cam.lz);

    const setStand = (ref, p) => {
      const g = ref.current;
      if (!g) return;
      g.visible = !!p.visible;
      if (!p.visible) return;
      g.position.set(p.x, terrainHeight(p.x, p.z) + (p.y || 0), p.z);
      g.rotation.x = p.tiltX || 0;
      g.rotation.z = p.tiltZ || 0;
    };
    setStand(wanRef, cinemaPose.wanning);
    setStand(qingRef, cinemaPose.qingwu);
    setStand(wshRef, cinemaPose.wanshu);
    if (wshRef.current && cinemaPose.wanshu.tremble) {
      wshRef.current.position.x += Math.sin(now * 60) * cinemaPose.wanshu.tremble;
    }

    if (wispRef.current) {
      const w = cinemaPose.wisp;
      wispRef.current.visible = !!w.visible;
      if (w.visible) {
        wispRef.current.position.set(w.x, terrainHeight(w.x, w.z) + w.y, w.z);
        wispRef.current.scale.setScalar((w.scale || 1) * 0.55);
        wispMat.current?.color.set(w.kind === 'soul' ? '#ffd873' : '#d92b2b');
      }
    }
    if (clothRef.current) {
      const c = cinemaPose.cloth;
      clothRef.current.visible = !!c.visible;
      if (c.visible) {
        clothRef.current.position.set(c.x, terrainHeight(c.x, c.z) + c.y, c.z);
        clothRef.current.rotation.set(c.rot * 0.55, c.rot, Math.sin(c.rot) * 0.5);
      }
    }

    // —— 大血坑主体 ——
    const bp = cinemaPose.bloodPit || 0;
    const erupt = cinemaPose.bloodErupt || 0;
    const basePitY = terrainHeight(BLOOD_PIT_POS.x, BLOOD_PIT_POS.z);
    if (bloodGroupRef.current) {
      bloodGroupRef.current.visible = bp > 0.01;
      if (bp > 0.01) {
        bloodGroupRef.current.position.set(BLOOD_PIT_POS.x, basePitY, BLOOD_PIT_POS.z);
        // 张开时横向纵向扩张，不缩小 Y（液面与坑沿都留真实高度差）
        const sxz = Math.max(0.04, bp);
        bloodGroupRef.current.scale.set(sxz, Math.min(1.25, 0.4 + bp), sxz);
      }
    }
    if (liquidMat.current && bp > 0.01) {
      const churn = 0.48 + Math.sin(now * 2.6) * 0.08 + Math.min(1.5, erupt) * 0.22;
      liquidMat.current.emissiveIntensity = churn;
      liquidRef.current?.position.set(0, 0.055 + Math.sin(now * 2.3) * 0.018 * (1 + erupt), 0);
      // 血浪波圈向外翻扩
      if (ripplesRef.current) {
        for (let k = 0; k < 3; k++) {
          const ring = ripplesRef.current.children[k];
          if (!ring) continue;
          const life = (now * (0.35 + erupt * 0.22) + k / 3) % 1;
          const rs = 0.3 + life * 0.95;
          ring.scale.set(RX_LIQ * rs, 1, RZ_LIQ * rs);
          ring.position.y = 0.085 + k * 0.012 + erupt * 0.04 * Math.sin(life * Math.PI);
          const rm = rippleMats.current[k];
          if (rm) rm.opacity = (1 - life) * Math.min(0.45, 0.14 + erupt * 0.18);
        }
      }
    }
    if (bloodLightRef.current) {
      bloodLightRef.current.intensity = bp > 0.01 ? (1.8 + Math.min(1.6, erupt) * 1.9) * bp : 0;
    }

    // —— 大浮块：先轰然崩起 -> 失重悬停在血池上方浮沉自转，血浪冲击时上托震动 ——
    const rocksGroup = rocksGroupRef.current;
    const rocksOn = (cinemaPose.rocksUp || 0) > 0.01;
    if (rocksGroup) {
      rocksGroup.visible = rocksOn;
      rocksGroup.position.set(BLOOD_PIT_POS.x, basePitY, BLOOD_PIT_POS.z);
      if (rocksOn) {
        const riseK = cinemaPose.rocksUp;
        for (let i = 0; i < 16; i++) {
          const holder = rocksGroup.children[i];
          if (!holder) continue;
          const rs = assets.rockSeeds[i];
          const appear = clamp01(rocksGroup.visible ? Math.min(1, riseK * 2.4 - (i % 5) * 0.08) : 0);
          holder.visible = appear > 0.02;
          const burstHop = Math.sin(clamp01(riseK) * Math.PI) * 2.2; // 崩起抛物线跃起再回落悬浮
          const surgeLift = Math.max(0, erupt - 1.0) * 0.9;
          const bob = Math.sin(now * rs.bobSpeed + rs.phase) * 0.2;
          holder.position.set(
            rs.x + Math.sin(now * 0.6 + rs.phase) * 0.12,
            (rs.baseY + burstHop + bob + surgeLift) * appear,
            rs.z + Math.cos(now * 0.5 + rs.phase) * 0.12,
          );
          holder.rotation.set(
            Math.sin(now * 0.7 + rs.phase) * 0.22,
            rs.rot0 + now * rs.spin,
            Math.cos(now * 0.6 + rs.phase) * 0.2,
          );
          holder.scale.setScalar(appear);
          holder.updateMatrix();
        }
      }
    }

    // —— 软边血雾 / 黑雾 ——
    const fogGroup = fogGroupRef.current;
    if (fogGroup) {
      fogGroup.visible = bp > 0.05;
      fogGroup.position.set(BLOOD_PIT_POS.x, basePitY, BLOOD_PIT_POS.z);
      if (bp > 0.05) {
        for (let i = 0; i < assets.fogParams.length; i++) {
          const sp = fogGroup.children[i];
          const fp = assets.fogParams[i];
          if (!sp) continue;
          const life = (now * fp.speed + fp.phase) % 1;
          const spread = 0.5 + life * 1.2;
          sp.position.set(
            Math.cos(fp.ang + life * 0.7) * fp.rad * spread,
            0.2 + life * (3.8 + erupt * 1.2),
            Math.sin(fp.ang + life * 0.7) * fp.rad * spread * 0.78,
          );
          const sc = fp.baseScale * (0.7 + life * 0.9) * Math.max(0.2, bp);
          sp.scale.set(sc, sc * 0.85, 1);
          if (sp.material) sp.material.opacity = Math.sin(life * Math.PI) * (fp.black ? 0.3 : 0.24) * Math.min(1.2, 0.55 + erupt * 0.4);
        }
      }
    }

    // —— 血沫血雨粒子（抛物线飞溅 + 红雨砸落） ——
    if (bloodRainRef.current) {
      bloodRainRef.current.visible = bp > 0.1 && erupt > 0.25;
      bloodRainRef.current.position.set(BLOOD_PIT_POS.x, basePitY + 0.05, BLOOD_PIT_POS.z);
      if (bloodRainRef.current.visible) {
        for (let i = 0; i < assets.dropSeeds.length; i++) {
          const ds = assets.dropSeeds[i];
          const life = (now * (0.6 + ds.phase * 0.5) + ds.phase) % 1;
          const power = Math.min(1.6, erupt);
          const px = Math.cos(ds.ang) * ds.vx * life * (1.5 + power);
          const pz = Math.sin(ds.ang) * ds.vx * life * (1.5 + power) * 0.8;
          const py = (ds.vy * power * life - 3.6 * life * life) * 1.15;
          dropDummy.position.set(px, Math.max(-0.4, py), pz);
          const sc = py < -0.1 ? 0.001 : ds.size * (0.7 + power * 0.5);
          dropDummy.scale.set(sc, sc * 1.65, sc); // 拉长水滴状，下落血雨感而非圆珠
          dropDummy.updateMatrix();
          bloodRainRef.current.setMatrixAt(i, dropDummy.matrix);
        }
        bloodRainRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // —— 幽青鬼火环绕（红青对冲阴森感） ——
    if (ghostFireGroupRef.current) {
      ghostFireGroupRef.current.visible = false;
      ghostFireGroupRef.current.position.set(BLOOD_PIT_POS.x, basePitY, BLOOD_PIT_POS.z);
      if (ghostFireGroupRef.current.visible) {
        for (let i = 0; i < 6; i++) {
          const g = ghostFireGroupRef.current.children[i];
          if (!g) continue;
          const a = now * 0.25 * (i % 2 ? 1 : -1) + (i * Math.PI) / 3;
          const r = 3.2 + (i % 3) * 0.9;
          g.position.set(Math.cos(a) * r, 1.3 + Math.sin(now * 1.7 + i) * 0.45, Math.sin(a) * r * 0.8);
        }
      }
    }
    if (coldLightRef.current) {
      coldLightRef.current.intensity = 0;
    }

    // —— 晚姝金链（珠链 + 粗金锁柱 + 锁扣球） ——
    const shotId = ch7Cinema.shots[ch7Cinema.shotIndex]?.id || '';
    const showChains = shotId === 'sisterAnchored' || shotId === 'stairOpen';
    if (chainsGroupRef.current) chainsGroupRef.current.visible = showChains;
    if (beadsRef.current) {
      beadsRef.current.visible = showChains;
      if (showChains) {
        const wx = cinemaPose.wanshu.x, wz = cinemaPose.wanshu.z;
        const gy = terrainHeight(wx, wz) + (cinemaPose.wanshu.y || 0);
        const anchors = [
          { x: WSH0.x - 2.0, z: WSH0.z + 1.3, tx: -0.38, ty: 1.0, tz: 0.14 },
          { x: WSH0.x + 1.9, z: WSH0.z + 1.2, tx: 0.38, ty: 1.0, tz: 0.14 },
          { x: WSH0.x - 1.8, z: WSH0.z - 1.2, tx: -0.2, ty: 0.22, tz: 0.16 },
          { x: WSH0.x + 1.8, z: WSH0.z - 1.2, tx: 0.2, ty: 0.22, tz: 0.16 },
        ];
        for (let i = 0; i < 4; i++) {
          const a = anchors[i];
          const ax = a.x, az = a.z, ay = terrainHeight(ax, az) + 0.1;
          const bx = wx + a.tx, bz = wz + a.tz, by = gy + a.ty;
          tmpA.set(ax, ay, az); tmpB.set(bx, by, bz);
          tmpDir.subVectors(tmpB, tmpA);
          const len = Math.max(0.05, tmpDir.length());
          tmpDir.normalize();
          const mc = chainCylRefs[i].current, ka = chainKaRefs[i].current, kb = chainKbRefs[i].current;
          if (mc && ka && kb) {
            mc.visible = ka.visible = kb.visible = true;
            mc.position.copy(tmpA).add(tmpB).multiplyScalar(0.5);
            mc.quaternion.setFromUnitVectors(upVec, tmpDir);
            mc.scale.set(1, len, 1);
            ka.position.copy(tmpA); kb.position.copy(tmpB);
          }
          for (let k = 0; k < BEADS_PER; k++) {
            const u = k / (BEADS_PER - 1);
            beadDummy.position.set(ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u);
            beadDummy.scale.setScalar(k === 0 || k === BEADS_PER - 1 ? 1.35 : 0.85);
            beadDummy.updateMatrix();
            beadsRef.current.setMatrixAt(i * BEADS_PER + k, beadDummy.matrix);
          }
        }
        beadsRef.current.instanceMatrix.needsUpdate = true;
      } else {
        chainCylRefs.forEach((r) => { if (r.current) r.current.visible = false; });
        chainKaRefs.forEach((r) => { if (r.current) r.current.visible = false; });
        chainKbRefs.forEach((r) => { if (r.current) r.current.visible = false; });
      }
    }

    // —— 旧门阶斜插入血海 ——
    if (stairsRef.current) {
      const open = cinemaPose.stairOpen || 0;
      stairsRef.current.visible = open > 0.01;
      if (open > 0.01) {
        stairs.forEach((st, i) => {
          const m = stairsRef.current.children[i];
          if (!m) return;
          const localK = clamp01(open * 1.45 - i * 0.045);
          const startH = terrainHeight(stairs[0].x, stairs[0].z);
          m.position.set(st.x, startH + st.dy * localK - (1 - localK) * 2.0, st.z);
          m.rotation.y = 0;
        });
      }
    }

    state.gl.render(state.scene, state.camera);
  }, 1);

  return (
    <group>
      <group ref={wanRef} visible={false}>
        <Stand url={WAN_STAND} position={[0, 0, 0]} height={1.68} />
      </group>
      <group ref={qingRef} visible={false}>
        <Stand url={QING_STAND} position={[0, 0, 0]} height={1.64} />
      </group>
      <group ref={wshRef} visible={false}>
        <Stand url={WSH_STAND} position={[0, 0, 0]} height={1.7} />
      </group>

      <group ref={wispRef} visible={false}>
        <mesh>
          <sphereGeometry args={[0.16, 12, 10]} />
          <meshBasicMaterial ref={wispMat} color="#d92b2b" transparent opacity={0.85} toneMapped={false} />
        </mesh>
        <FxLight position={[0, 0, 0]} color="#ff2e2e" intensity={2.4} distance={5} decay={2} />
      </group>

      <mesh ref={clothRef} visible={false}>
        <planeGeometry args={[0.24, 0.34]} />
        <meshBasicMaterial color="#ece6d8" side={THREE.DoubleSide} transparent opacity={0.96} />
      </mesh>

      {/* 大血坑：焦黑坑沿 + 暗红发光内缘 + 深度遮挡的血池液面 + 翻涌血环 */}
      <group ref={bloodGroupRef} visible={false}>
        {/* 立体焦黑岩石坑沿：24 块岩石围成地裂深渊口 */}
        {assets.rimRocks.map((rr, i) => (
          <mesh
            key={`rr${i}`}
            geometry={assets.rockGeos[rr.geoIdx]}
            material={assets.rimRockMat}
            position={[rr.x, rr.sy * 0.35, rr.z]}
            rotation={[rr.tilt, rr.rotY, rr.tilt * 0.5]}
            scale={[rr.sx, rr.sy, rr.sz]}
          />
        ))}
        {/* 地裂缝隙暗红底光 */}
        <mesh geometry={assets.charGeo} position={[0, 0.02, 0]}>
          <meshBasicMaterial color="#59060c" toneMapped={false} />
        </mesh>
        {/* 深黑红浓稠血池液面：深度遮挡沉人 */}
        <mesh ref={liquidRef} geometry={assets.liqGeo} position={[0, 0.055, 0]} renderOrder={1}>
          <meshStandardMaterial ref={liquidMat} color="#120103" emissive="#45050b" emissiveIntensity={0.55} roughness={0.36} metalness={0.12} depthWrite />
        </mesh>
        <group ref={ripplesRef}>
          {[0, 1, 2].map((k) => (
            <mesh key={k} geometry={assets.rippleGeo} renderOrder={2}>
              <meshBasicMaterial
                ref={(el) => { if (el) rippleMats.current[k] = el; }}
                color={k === 1 ? '#b0151e' : '#7e0b13'}
                transparent
                opacity={0.4}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
        {/* 血泡鼓包（随血浪起伏） */}
        <BloodBubbles eruptRef={() => cinemaPose.bloodErupt || 0} />
        <FxLight ref={bloodLightRef} position={[0, 1.5, 0]} color="#d91420" intensity={3.0} distance={20} decay={2} />
      </group>

      {/* 16 块大石浮块：React 平铺 <group> 直接引用（浮顶面青灰石 + 底部血红透光层） */}
      <group ref={rocksGroupRef} visible={false}>
        {assets.rockSeeds.map((rs, i) => (
          <group key={i}>
            <mesh geometry={assets.rockGeos[rs.geoIdx]} material={assets.charRockMat} scale={[rs.sx, rs.sy, rs.sz]} />
          </group>
        ))}
      </group>

      {/* 软边血雾与黑雾 */}
      <group ref={fogGroupRef} visible={false}>
        {assets.fogParams.map((fp, i) => (
          <sprite key={i}>
            <spriteMaterial
              map={assets.fogTex || null}
              color={fp.black ? '#0c0609' : '#7d0a13'}
              transparent
              opacity={0.18}
              depthWrite={false}
            />
          </sprite>
        ))}
      </group>

      {/* 血沫红雨实例粒子 */}
      <instancedMesh ref={bloodRainRef} args={[undefined, undefined, 96]} frustumCulled={false} visible={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color="#b80e1a" toneMapped={false} />
      </instancedMesh>

      {/* 幽青鬼火 + 冷光 */}
      <group ref={ghostFireGroupRef} visible={false}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.075, 10, 8]} />
            <meshBasicMaterial color={i % 2 ? '#5fffd0' : '#6ad8ff'} toneMapped={false} />
          </mesh>
        ))}
        <FxLight ref={coldLightRef} position={[0, 1.8, 0]} color="#4de8c8" intensity={1.5} distance={14} decay={2} />
      </group>

      {/* 旧门阶（12 级斜插血海） */}
      <group ref={stairsRef} visible={false}>
        {stairs.map((_, i) => (
          <mesh key={i}>
            <boxGeometry args={[2.7, 0.12, 0.68]} />
            <meshStandardMaterial color={i % 2 ? '#4b5561' : '#5a6673'} emissive="#3d0b12" emissiveIntensity={0.45} roughness={0.88} />
          </mesh>
        ))}
      </group>

      {/* 晚姝金链：粗锁柱 + 锁扣球 + 细珠链 */}
      <group ref={chainsGroupRef} visible={false}>
        {chainCylRefs.map((r, i) => (
          <group key={`c${i}`}>
            <mesh ref={r} visible={false}>
              <cylinderGeometry args={[0.05, 0.05, 1, 8]} />
              <meshBasicMaterial color="#f7c948" toneMapped={false} transparent opacity={0.85} depthWrite={false} />
            </mesh>
            <mesh ref={chainKaRefs[i]} visible={false}>
              <sphereGeometry args={[0.11, 10, 8]} />
              <meshBasicMaterial color="#ffe58a" toneMapped={false} />
            </mesh>
            <mesh ref={chainKbRefs[i]} visible={false}>
              <sphereGeometry args={[0.11, 10, 8]} />
              <meshBasicMaterial color="#ffe58a" toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
      <instancedMesh ref={beadsRef} args={[undefined, undefined, 96]} frustumCulled={false} visible={false}>
        <sphereGeometry args={[0.048, 8, 8]} />
        <meshBasicMaterial color="#f7c948" toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** 血池表面血泡鼓包（小半球呼吸涨破循环）。 */
function BloodBubbles({ eruptRef }) {
  const ref = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    if (!ref.current || !ref.current.parent?.visible) return;
    const now = performance.now() * 0.001;
    const e = eruptRef();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + i * 1.7;
      const r = 0.5 + ((i * 37) % 10) / 10 * 2.6;
      const life = (now * (0.7 + (i % 5) * 0.12) + i * 0.13) % 1;
      const s = Math.sin(life * Math.PI) * (0.14 + (i % 4) * 0.05) * (1 + e * 0.35);
      dummy.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r * 0.72);
      dummy.scale.set(s, s * 0.8, s);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 14]} frustumCulled={false} renderOrder={2}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial color="#8e0913" toneMapped={false} />
    </instancedMesh>
  );
}

/** 挂载在 GameHud（Canvas 外的 DOM 树）里的电影字幕与跳过条。 */
export default function Ch7CinemaOverlay() {
  useCh7CinemaRev();

  useEffect(() => {
    if (!ch7Cinema.active) return undefined;
    const onKey = (e) => {
      if (e.code === 'KeyF' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        advanceCh7Cinema();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        skipCh7Cinema();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [ch7Cinema.active]);

  if (!ch7Cinema.active || typeof document === 'undefined') return null;
  const v = ch7CinemaView();

  return createPortal(
    <div
      onClick={() => advanceCh7Cinema()}
      style={{
        position: 'fixed', inset: 0, zIndex: 9800, pointerEvents: 'auto',
        background: 'linear-gradient(180deg, rgba(0,0,0,0.26) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 70%, rgba(0,0,0,0.46) 100%)',
      }}
    >
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); skipCh7Cinema(); }}
        style={{
          position: 'absolute', top: 14, right: 22, padding: '6px 14px', borderRadius: 6,
          background: 'rgba(16,18,24,0.72)', border: '1px solid rgba(235,214,160,0.45)',
          color: '#f1dfb0', fontSize: 13, cursor: 'pointer', letterSpacing: 1,
        }}
      >
        跳过过场（Esc）
      </button>
      <div
        style={{
          position: 'absolute', bottom: 26, left: '50%', transform: 'translateX(-50%)',
          width: 'min(940px, 90vw)', background: 'rgba(10, 12, 18, 0.85)',
          border: '1px solid rgba(230, 206, 150, 0.32)', borderRadius: 10,
          padding: '14px 20px', display: 'flex', gap: 16, alignItems: 'center',
          boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
        }}
      >
        {v.line.portrait ? (
          <img src={avatarThumb(v.line.portrait)} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8, border: '1px solid rgba(230,206,150,0.35)', flexShrink: 0 }} />
        ) : null}
        <div style={{ flex: 1, minWidth: 0 }}>
          {v.line.name ? (
            <div style={{ color: '#f3d68e', fontSize: 15, fontWeight: 600, marginBottom: 5, letterSpacing: 1 }}>{v.line.name}</div>
          ) : null}
          <div style={{ color: '#f4efe6', fontSize: 18, lineHeight: 1.58 }}>{v.line.text}</div>
        </div>
        <div style={{ color: 'rgba(230,220,198,0.55)', fontSize: 12, flexShrink: 0, alignSelf: 'flex-end' }}>
          F / 点击继续
        </div>
      </div>
    </div>,
    document.body,
  );
}
