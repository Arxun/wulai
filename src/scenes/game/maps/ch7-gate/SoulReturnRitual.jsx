import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FxLight } from '../../fx/FxLight';
import { chapter, interact as ch1Interact } from '../../story/chapter1';
import { story as talkStory, advanceTalk, closeTalkForce } from '../../story/storyStore';
import { playScript } from '../../story/script';
import { peekPlayerState } from '../../stores/gameSession';
import { hasRelic, takeRelic, giveRelic } from '../../story/relics';
import { world } from '../../stores/combatStore';
import { mergeParts, buildGreatStoneLamp } from '../kit/ch7Geometry';
import { soulRite, soulFlightPoint, SOUL_RITE_TIMING, computeSoulRiteStage } from '../../story/soulRiteStore';
import { terrainHeight } from './heightfield';

/**
 * 守门台引魂旧石灯 + 半魂归位实时 3D 演出（纯画面零音效；照明走 FxLight 光池，不新增固定点光源）：
 * - 平时在晚姝手边立一盏熏黑旧石灯：未引魂时灯室熄灭（只留灯芯炭托）；半魂归位后永久暖黄灯火常亮；
 * - 演出时间轴（8.4 秒）：
 *   0~1.6s   装芯点灯：灯芯亮起豆大青白火苗 → 稳稳站住 → 渐转为暖黄灯火（泪滴形火焰 + 柔光晕，无穿模球壳）；
 *   1.6~3.5s 魂自雾滩来：柔光魂团从门隙外侧聚魂雾滩方向沿弧线飘来，冷青微光渐渐被灯火暖成暖金；
 *   3.5~4.7s 绕灯盘旋：绕石灯火苗盘旋一周认路；
 *   4.7~6.3s 渡归心口：飞入小武实时心口位置轻轻没入；
 *   6.2~8.4s 归位魂纹：心口绽开面向镜头的暖金魂纹环 + 脚下暖光涟漪，屏幕边缘泛起一瞬暖光与结算字幕。
 */

const LAMP_SCALE = 0.55;
// buildGreatStoneLamp 火室底板顶面约 y = (2.27 + 0.07) * s
const FLAME_BASE_LOCAL_Y = 2.40 * LAMP_SCALE; // 火苗底部在灯室底板上，火身正好露在灯窗中央
const TRAIL_N = 24;
const _p = [0, 0, 0];
const _p2 = [0, 0, 0];
const _dummyObj = new THREE.Object3D();
const _cCyan = new THREE.Color('#57d0ff');       // 火苗外焰·青白阶段的饱和青蓝
const _cWarm = new THREE.Color('#ff962e');       // 火苗外焰·暖黄阶段的琥珀橙
const _cCyanCore = new THREE.Color('#eafcff');  // 内芯亮青白
const _cCoreWarm = new THREE.Color('#fff4d2');  // 内芯亮奶金
const _cTmp = new THREE.Color();

/** 与 chapter1 共用的舞台锚点计算（石灯、热点、晚姝、小武机位永远一致） */
export function soulLampStage() {
  const nearGate = chapter.ch7SistersTalked || chapter.picked.ch7CinemaBooted || chapter.picked.ch7FallLiveBooted || chapter.picked.ch7HanshuDefeated;
  const hotspot = chapter.ch7SistersTalked ? { x: 4.6, z: -33.4 } : { x: 1.4, z: 14.2 };
  const wanshu = nearGate
    ? { x: 3.4, z: -34.2 } // GATE_TRI.wanshu（避免循环 import ch7CinemaStore 也无妨，值同源）
    : { x: 3.1, z: 16.0 }; // C7_GATE.LORE_SPOTS.wanshu
  const st = computeSoulRiteStage(hotspot, wanshu);
  return { ...st, y: terrainHeight(st.lampX, st.lampZ) };
}

/** 兼容导出：石灯地面锚点 */
export function soulLampAnchor() {
  const s = soulLampStage();
  return { x: s.lampX, y: s.y, z: s.lampZ };
}

function makeGlowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.32)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.08)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 泪滴火苗剖面（底部圆润、上部收尖，站在底板上不碰四周石柱） */
function makeFlameGeo() {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.06),
    new THREE.Vector2(0.62, 0.2),
    new THREE.Vector2(0.66, 0.34),
    new THREE.Vector2(0.52, 0.52),
    new THREE.Vector2(0.3, 0.7),
    new THREE.Vector2(0.12, 0.86),
    new THREE.Vector2(0.0, 1.0),
  ];
  // 基础高度 0.42m、底部半径系数 0.42 → 满亮时火宽约 0.22m、高约 0.42m（灯室净宽约 0.6m，绝不穿柱）
  return new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p.x * 0.16, p.y * 0.44)), 14);
}

export default function SoulReturnRitual() {
  const groupRef = useRef(null);
  const flameOuterRef = useRef(null);
  const flameInnerRef = useRef(null);
  const flameSpriteRef = useRef(null);
  const fxLightRef = useRef(null);
  const soulCoreRef = useRef(null);
  const soulSpriteRef = useRef(null);
  const trailRef = useRef(null);
  const ringChestRef = useRef(null);
  const ringFloorRef = useRef(null);

  const animTime = useRef(0);
  const lastSeq = useRef(0);
  const domRef = useRef(null);

  const lampGeo = useMemo(() => {
    const parts = [];
    // lit=true 且 glowList 传空数组：不生成 unlit 自带的粗黑灯芯柱，也不把静态灯芯画进石灯几何（火苗由下方动态泪滴火承担）
    buildGreatStoneLamp(parts, [], 0, 0, 0, LAMP_SCALE, true);
    return mergeParts(parts);
  }, []);

  const glowTex = useMemo(() => makeGlowTexture(), []);

  const geos = useMemo(() => ({
    flame: makeFlameGeo(),
    wick: new THREE.CylinderGeometry(0.022, 0.028, 0.05, 8),
    dish: new THREE.CylinderGeometry(0.1, 0.12, 0.03, 12),
    soulCore: new THREE.SphereGeometry(0.15, 14, 12),
    trail: new THREE.SphereGeometry(0.075, 8, 6),
    ring: new THREE.RingGeometry(0.78, 1, 48),
  }), []);

  const mats = useMemo(() => ({
    flameOuter: new THREE.MeshBasicMaterial({ color: '#ffc86b', transparent: true, opacity: 0.88, toneMapped: false }),
    flameInner: new THREE.MeshBasicMaterial({ color: '#fff0c2', toneMapped: false }),
    wick: new THREE.MeshStandardMaterial({ color: '#2b2d31', roughness: 1 }),
    dish: new THREE.MeshStandardMaterial({ color: '#6e5b3a', roughness: 0.6, metalness: 0.3 }),
    halo: new THREE.SpriteMaterial({ map: glowTex, color: '#ffc86b', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    soulCore: new THREE.MeshBasicMaterial({ color: '#ffe2a8', toneMapped: false }),
    soulHalo: new THREE.SpriteMaterial({ map: glowTex, color: '#ffd27a', transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    trail: new THREE.MeshBasicMaterial({ color: '#ffd88e', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    ringChest: new THREE.MeshBasicMaterial({ color: '#ffd88a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }),
    ringFloor: new THREE.MeshBasicMaterial({ color: '#ffcf78', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }),
  }), [glowTex]);

  useEffect(() => () => {
    lampGeo.dispose();
    glowTex?.dispose();
    for (const g of Object.values(geos)) g.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }, [lampGeo, glowTex, geos, mats]);

  // 屏幕暖光与结算字幕层（Node 测试不执行 useEffect，零 DOM 依赖）
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const root = document.createElement('div');
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:55;opacity:0;';
    const glow = document.createElement('div');
    glow.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle at 50% 52%, rgba(255,214,138,0.05) 32%, rgba(255,196,105,0.30) 100%);';
    const label = document.createElement('div');
    label.textContent = '半魂归位 · 心口裂口愈合';
    label.style.cssText = 'position:absolute;left:50%;top:21%;transform:translateX(-50%);padding:9px 24px;border-radius:4px;background:linear-gradient(180deg, rgba(26,20,12,0.88), rgba(14,12,9,0.84));border:1px solid rgba(240,206,130,0.65);box-shadow:0 0 24px rgba(255,196,100,0.28), inset 0 0 0 2px rgba(240,206,130,0.12);color:#ffe6b3;font-family:"Songti SC","STSong","Noto Serif SC",serif;font-size:20px;font-weight:700;letter-spacing:4px;white-space:nowrap;';
    root.appendChild(glow);
    root.appendChild(label);
    document.body.appendChild(root);
    domRef.current = { root };
    return () => {
      root.remove();
      domRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return undefined;
    window.__soulRiteDebug = {
      soulRite, chapter, talkStory, world,
      interact: ch1Interact,
      playScript,
      advanceTalk, closeTalkForce,
      hasRelic, giveRelic, takeRelic,
      peekPlayerState, soulLampStage,
      enterMap: (id, opts) => import('../../maps/registry').then((m) => m.enterMap(id, opts)),
    };
    return () => { delete window.__soulRiteDebug; };
  }, []);

  useFrame(({ camera }, dt) => {
    if (soulRite.seq !== lastSeq.current) {
      lastSeq.current = soulRite.seq;
      animTime.current = 0;
    }
    const step = world.paused ? 0 : Math.min(dt, 0.06);
    animTime.current += step;
    if (soulRite.timeOverride != null) animTime.current = soulRite.timeOverride;
    const t = soulRite.active ? animTime.current : 999;

    const st = soulLampStage();
    if (groupRef.current) groupRef.current.position.set(st.lampX, st.y, st.lampZ);

    // 演出窗口内锁定电影机位与小武对望朝向，防止剧情舞台编排或输入把镜头甩离引魂主体
    if (soulRite.active && t < SOUL_RITE_TIMING.settleEnd) {
      const ps = peekPlayerState();
      if (ps?.pos) {
        ps.camYaw = st.camYaw;
        ps.camPitch = st.camPitch;
        ps.camDist = st.camDist;
        ps.yaw = st.bodyYaw;
        world.yaw = st.bodyYaw;
      }
    }

    const restored = !!chapter.CH07_soul_restored;
    const T = SOUL_RITE_TIMING;
    const inRite = soulRite.active && t < T.settleEnd + 0.6;
    let flameK = 0; // 0 = 熄灭, 1 = 满亮
    let warmK = 0;  // 0 = 青白, 1 = 暖黄
    if (inRite) {
      // 0~0.7s 先站住豆大青白火苗，0.7~1.8s 舒展到满火并在 0.95~1.8s 由青白转成暖黄
      flameK = t < 0.7 ? (t / 0.7) * 0.62 : Math.min(1, 0.62 + ((t - 0.7) / 1.1) * 0.38);
      warmK = Math.max(0, Math.min(1, (t - 0.95) / 0.85));
    } else if (restored) {
      flameK = 0.92;
      warmK = 1;
    }
    const flicker = 1 + Math.sin(animTime.current * 15 + t * 5) * 0.08 + Math.sin(animTime.current * 23) * 0.04;
    const fk = flameK * flicker;

    _cTmp.copy(_cCyan).lerp(_cWarm, warmK);
    if (flameOuterRef.current) {
      flameOuterRef.current.visible = fk > 0.02;
      flameOuterRef.current.material.color.copy(_cTmp);
      flameOuterRef.current.scale.set(0.9 * fk, Math.max(0.001, fk), 0.9 * fk);
    }
    if (flameInnerRef.current) {
      flameInnerRef.current.visible = fk > 0.02;
      flameInnerRef.current.material.color.copy(_cCyanCore).lerp(_cCoreWarm, warmK);
      flameInnerRef.current.scale.set(0.48 * fk, Math.max(0.001, fk * 0.78), 0.48 * fk);
    }
    if (flameSpriteRef.current) {
      flameSpriteRef.current.material.color.copy(_cTmp);
      flameSpriteRef.current.material.opacity = Math.min(0.42, fk * 0.34);
      flameSpriteRef.current.scale.setScalar(Math.max(0.01, fk * 1.25));
    }
    if (fxLightRef.current) {
      fxLightRef.current.color.copy(_cTmp);
      fxLightRef.current.intensity = fk * (warmK > 0.5 ? 1.45 : 0.95); // 压低内墙照明，避免黄墙盖掉火苗本体轮廓
      fxLightRef.current.distance = 11 + fk * 4;
    }

    // 魂团与尾迹：lamp 参数直接是火苗中心（soulFlightPoint 内部不再加偏移），从石灯后上方潮雾里低低飘来
    const flameCenterY = st.y + FLAME_BASE_LOCAL_Y + 0.2;
    const showSoul = soulRite.active && t >= T.flyLampStart - 0.4 && t < T.reachChest + 0.35;
    const from = [st.lampX - 1.2, st.y + FLAME_BASE_LOCAL_Y + 1.5, st.lampZ - 8.5];
    const lamp = [st.lampX, flameCenterY, st.lampZ];
    const chest = [world.x, world.y + 1.24, world.z];

    if (soulCoreRef.current && soulSpriteRef.current) {
      soulCoreRef.current.visible = showSoul;
      soulSpriteRef.current.visible = showSoul;
      if (showSoul) {
        soulFlightPoint(t, from, lamp, chest, _p);
        soulCoreRef.current.position.set(_p[0], _p[1], _p[2]);
        soulSpriteRef.current.position.set(_p[0], _p[1], _p[2]);
        const fadeIn = Math.max(0, Math.min(1, (t - (T.flyLampStart - 0.4)) / 0.5));
        const fadeOut = t > T.reachChest ? Math.max(0, 1 - (t - T.reachChest) / 0.35) : 1;
        const vis = fadeIn * fadeOut;
        const warmSoul = Math.max(0, Math.min(1, (t - T.flyLampStart) / (T.reachChest - T.flyLampStart)));
        _cTmp.copy(_cCyan).lerp(_cWarm, warmSoul);
        soulSpriteRef.current.material.color.copy(_cTmp).lerp(_cCoreWarm, 0.2);
        soulCoreRef.current.material.color.copy(warmSoul > 0.5 ? _cCoreWarm : _cTmp);
        soulCoreRef.current.scale.setScalar(Math.max(0.01, vis));
        soulSpriteRef.current.scale.setScalar(Math.max(0.01, vis * (1.3 + Math.sin(t * 11) * 0.12)));
        mats.soulHalo.opacity = 0.85 * vis;
      }
    }
    if (trailRef.current) {
      let n = 0;
      if (showSoul) {
        for (let k = 1; k <= TRAIL_N; k++) {
          const tk = Math.max(T.flyLampStart - 0.3, t - k * 0.019);
          soulFlightPoint(tk, from, lamp, chest, _p2);
          const s = Math.max(0.04, 1 - k / (TRAIL_N + 2));
          _dummyObj.position.set(_p2[0], _p2[1], _p2[2]);
          _dummyObj.rotation.set(0, 0, 0);
          _dummyObj.scale.setScalar(s);
          _dummyObj.updateMatrix();
          trailRef.current.setMatrixAt(n, _dummyObj.matrix);
          n++;
        }
      }
      trailRef.current.count = n;
      trailRef.current.instanceMatrix.needsUpdate = true;
      const fadeVis = showSoul ? Math.max(0, 1 - Math.max(0, t - T.reachChest) / 0.3) : 0;
      mats.trail.opacity = 0.42 * fadeVis;
    }

    // 心口魂纹环（面向镜头绽开）+ 地面暖光涟漪
    const uR = (t - 6.15) / 2.2;
    if (ringChestRef.current && ringFloorRef.current) {
      const showR = soulRite.active && uR >= 0 && uR < 1;
      ringChestRef.current.visible = showR;
      ringFloorRef.current.visible = showR;
      if (showR) {
        ringChestRef.current.position.set(chest[0], chest[1], chest[2]);
        ringChestRef.current.quaternion.copy(camera.quaternion);
        ringChestRef.current.scale.setScalar(0.22 + uR * 1.95);
        mats.ringChest.opacity = 0.8 * (1 - uR) * (1 - uR);

        ringFloorRef.current.position.set(world.x, world.y + 0.08, world.z);
        ringFloorRef.current.rotation.set(-Math.PI / 2, 0, 0);
        ringFloorRef.current.scale.setScalar(0.4 + uR * 3.0);
        mats.ringFloor.opacity = 0.55 * (1 - uR);
      }
    }

    const d = domRef.current;
    if (d) {
      const uScreen = (t - 6.15) / 2.5;
      if (soulRite.active && uScreen >= 0 && uScreen < 1) {
        const a = uScreen < 0.16 ? uScreen / 0.16 : 1 - (uScreen - 0.16) / 0.84;
        d.root.style.opacity = String(Math.max(0, Math.min(1, a)));
      } else {
        d.root.style.opacity = '0';
      }
    }
  });

  return (
    <group>
      {/* 引魂旧石灯实体（放在晚姝手边，随舞台锚点摆位） */}
      <group ref={groupRef}>
        <mesh geometry={lampGeo} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.94} metalness={0} />
        </mesh>
        {/* 灯室底板上的旧铜灯盏与小截灯芯炭托 */}
        <mesh position={[0, 2.35 * LAMP_SCALE, 0]} geometry={geos.dish} material={mats.dish} />
        <mesh position={[0, FLAME_BASE_LOCAL_Y - 0.01, 0]} geometry={geos.wick} material={mats.wick} />
        {/* 泪滴火苗：外层暖光体 + 内层亮芯（局部 y 从 0 向上长，故 group 抬到底板高度） */}
        <group position={[0, FLAME_BASE_LOCAL_Y + 0.08, 0]}>
          <mesh ref={flameOuterRef} geometry={geos.flame} material={mats.flameOuter} visible={false} renderOrder={4} />
          <mesh ref={flameInnerRef} geometry={geos.flame} material={mats.flameInner} position={[0, 0.01, 0]} visible={false} renderOrder={4} />
        </group>
        <sprite ref={flameSpriteRef} position={[0, FLAME_BASE_LOCAL_Y + 0.26, 0]} material={mats.halo} renderOrder={3} />
        {/* 光池照明（非独立 pointLight，不占固定点光源数） */}
        <FxLight ref={fxLightRef} position={[0, FLAME_BASE_LOCAL_Y + 0.3, 0]} color="#ffc86b" intensity={0} distance={12} decay={2} />
      </group>

      {/* 归来魂团与柔光壳 */}
      <mesh ref={soulCoreRef} visible={false} geometry={geos.soulCore} material={mats.soulCore} renderOrder={5} />
      <sprite ref={soulSpriteRef} visible={false} material={mats.soulHalo} renderOrder={5} />
      <instancedMesh ref={trailRef} args={[geos.trail, mats.trail, TRAIL_N]} frustumCulled={false} renderOrder={5} />

      {/* 归位心口魂纹环与地面涟漪 */}
      <mesh ref={ringChestRef} visible={false} geometry={geos.ring} material={mats.ringChest} renderOrder={5} />
      <mesh ref={ringFloorRef} visible={false} geometry={geos.ring} material={mats.ringFloor} renderOrder={4} />
    </group>
  );
}
