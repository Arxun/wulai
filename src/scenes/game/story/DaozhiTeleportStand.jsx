import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { publicUrl } from '../../../lib/publicUrl';
import { chapterViewForFrame } from './castViewFrame';
import { standTextureUrl } from './thumbAssetUrls';
import { terrainHeight } from '../maps/ground';
import { FxLight } from '../fx/FxLight';
import { TELE_BEAM_VERT, TELE_BEAM_FRAG } from '../fx/TeleportMagicCircle';

/**
 * 听风台道人「法阵传送显形」立绘组件（纯画面零音效）：
 * 替换原先生硬「立牌直接冒出 + 聊天框马上弹出」的出场方式——
 * - 0~0.45s：立牌尚未显形（opacity=0），先有一座青白符文传送法阵在石台上旋开点亮，柔光柱升起；
 * - 0.4~1.5s：道人身影从法阵青光里由透明一点点凝实（从微浮 0.42m 缓缓落回地面），颜色从青白剪影渐复真色；
 * - 1.5~1.8s：完全凝成常人立绘（opacity=1、原色白、depthWrite 恢复），光柱收束，脚下留一层淡淡道纹余光直到对话结束；
 * - 剧情首二句均为旁白铺陈法阵显形，道人本人在第 5 句才开口——开口时立牌早已 100% 凝实站在原地，绝不突兀。
 */

const TEX_CACHE = new Map();
function getSharedTexture(url) {
  if (TEX_CACHE.has(url)) return TEX_CACHE.get(url);
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  TEX_CACHE.set(url, tex);
  return tex;
}

const smooth = (x) => {
  const v = Math.max(0, Math.min(1, x));
  return v * v * (3 - 2 * v);
};

export const DAOZHI_REVEAL_DUR = 1.8;

/** 纯函数：道人传送显形第 t 秒的状态包络（供 Node 单测直接断言节奏与终态） */
export function daozhiRevealState(t) {
  const tt = Math.max(0, t);
  const circleScale = 0.25 + 0.75 * smooth(tt / 0.45);
  const circleOpacity = Math.min(1, tt / 0.35) * (tt > 1.8 ? 0.45 : 0.95);
  const bodyOpacity = smooth((tt - 0.4) / 1.1); // 0.4s 前完全透明，1.5s 完全实体
  const lift = 0.42 * (1 - smooth((tt - 0.4) / 1.15)); // 1.55s 落回地面
  const tintK = 1 - smooth((tt - 0.45) / 1.2); // 1.65s 后 tintK=0 完全恢复原色
  const beamOpacity = tt < 0.6 ? (tt / 0.6) * 0.55 : Math.max(0.06, 0.55 * (1 - smooth((tt - 0.9) / 1.6)));
  return { circleScale, circleOpacity, bodyOpacity, lift, tintK, beamOpacity };
}

const _tintCyan = new THREE.Color('#9cf8ec');
const _tintWhite = new THREE.Color('#ffffff');

export default function DaozhiTeleportStand({ url, height = 1.78, getPose }) {
  const groupRef = useRef(null);
  const bodyRef = useRef(null);
  const circleRef = useRef(null);
  const beamRef = useRef(null);
  const moteRef = useRef(null);
  const fxLightRef = useRef(null);

  const animT = useRef(0);
  const wasShown = useRef(false);

  const standUrl = useMemo(() => standTextureUrl(url), [url]);
  const bodyTex = useMemo(() => getSharedTexture(standUrl), [standUrl]);
  const runeTex = useMemo(() => getSharedTexture(publicUrl('/props/fx/magic-circle-runes.png')), []);

  const fallbackAspect = 0.5714; // daozhi-stand.webp 640px 高等比派生（原图 768×1344）
  const planeWInit = height * fallbackAspect;

  const geos = useMemo(() => ({
    body: new THREE.PlaneGeometry(planeWInit, height),
    circle: new THREE.PlaneGeometry(3.3, 3.3),
    disc: new THREE.CircleGeometry(1.68, 48),
    rim: new THREE.RingGeometry(1.56, 1.63, 56),
    beam: new THREE.CylinderGeometry(0.7, 0.95, 2.8, 28, 1, true),
    mote: new THREE.SphereGeometry(0.038, 6, 5),
  }), [planeWInit, height]);

  const mats = useMemo(() => ({
    body: new THREE.MeshBasicMaterial({ map: bodyTex, transparent: true, alphaTest: 0.06, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    circle: new THREE.MeshBasicMaterial({ map: runeTex, color: '#8df5e6', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    disc: new THREE.MeshBasicMaterial({ color: '#0b1e26', transparent: true, opacity: 0, depthWrite: false }),
    rim: new THREE.MeshBasicMaterial({ color: '#8df5e6', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    beam: new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color('#8df5e6') }, uOpacity: { value: 0 }, uTime: { value: 0 } },
      vertexShader: TELE_BEAM_VERT, fragmentShader: TELE_BEAM_FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      customProgramCacheKey: () => 'daozhi-tele-beam-v1',
    }),
    mote: new THREE.MeshBasicMaterial({ color: '#d4fff6', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  }), [bodyTex, runeTex]);

  useEffect(() => () => {
    for (const g of Object.values(geos)) g.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }, [geos, mats]);

  useFrame(({ camera, clock }, dt) => {
    const g = groupRef.current;
    if (!g) return;
    const p = getPose ? getPose(clock.elapsedTime) : chapterViewForFrame(clock.elapsedTime)?.daozhiPose || null;
    g.visible = !!p;
    if (!p) {
      wasShown.current = false;
      animT.current = 0;
      return;
    }
    if (!wasShown.current) {
      wasShown.current = true;
      animT.current = 0;
    } else {
      animT.current += Math.min(dt, 0.08);
    }

    const t = animT.current;
    const s = daozhiRevealState(t);
    g.position.set(p.x, terrainHeight(p.x, p.z), p.z);

    if (bodyRef.current) {
      bodyRef.current.position.set(0, s.lift + height * 0.5, 0);
      if (bodyTex.image?.width && bodyTex.image?.height) bodyRef.current.scale.x = (bodyTex.image.width / bodyTex.image.height) / fallbackAspect;
      bodyRef.current.rotation.set(0, Math.atan2(camera.position.x - (p.x + 0), camera.position.z - p.z), 0);
      mats.body.opacity = s.bodyOpacity;
      mats.body.depthWrite = s.bodyOpacity >= 0.99;
      mats.body.color.copy(_tintWhite).lerp(_tintCyan, s.tintK);
    }
    if (circleRef.current) {
      circleRef.current.scale.setScalar(s.circleScale);
      circleRef.current.rotation.z = t * 1.1;
      mats.circle.opacity = s.circleOpacity * 0.95;
    }
    if (beamRef.current) {
      mats.beam.uniforms.uOpacity.value = s.beamOpacity * 0.55;
      mats.beam.uniforms.uTime.value = t;
      beamRef.current.scale.set(1, 0.7 + s.beamOpacity, 1);
    }
    mats.disc.opacity = s.circleOpacity * 0.6;
    mats.rim.opacity = s.circleOpacity * 0.85;
    if (moteRef.current) {
      const showMotes = t < 3.2;
      moteRef.current.visible = showMotes;
      if (showMotes) {
        const N = 24;
        for (let i = 0; i < N; i++) {
          const u = (t * 0.65 + i / N) % 1;
          const r = 1.25 * (1 - u * 0.75);
          const a = i * 2.4 + t * 3.2;
          _moteDummy.position.set(Math.cos(a) * r, 0.15 + u * 2.1, Math.sin(a) * r);
          _moteDummy.scale.setScalar(Math.max(0.01, (1 - u * 0.5) * Math.max(0, 1 - Math.max(0, t - 1.8) / 1.4)));
          _moteDummy.updateMatrix();
          moteRef.current.setMatrixAt(i, _moteDummy.matrix);
        }
        moteRef.current.instanceMatrix.needsUpdate = true;
      }
    }
    if (fxLightRef.current) {
      fxLightRef.current.intensity = s.circleOpacity * (1.4 + s.beamOpacity * 2.5);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      {/* 脚下传送法阵余纹（只在道人引子期间存在，道人立牌撤走即一同撤走） */}
      <mesh geometry={geos.disc} material={mats.disc} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.09, 0]} renderOrder={2} />
      <mesh geometry={geos.rim} material={mats.rim} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.12, 0]} renderOrder={3} />
      <mesh ref={circleRef} geometry={geos.circle} material={mats.circle} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.13, 0]} renderOrder={3} />
      {/* 传送柔光柱（开口圆柱壳，淡青不刺眼） */}
      <mesh ref={beamRef} geometry={geos.beam} material={mats.beam} position={[0, 1.4, 0]} renderOrder={4} />
      <instancedMesh ref={moteRef} args={[geos.mote, mats.mote, 24]} frustumCulled={false} renderOrder={5} />
      <FxLight ref={fxLightRef} position={[0, 1.0, 0]} color="#8df5e6" intensity={0} distance={8} decay={2} />
      {/* 道人立牌本体：始终面向镜头 */}
      <mesh ref={bodyRef} geometry={geos.body} material={mats.body} position={[0, height * 0.5, 0]} renderOrder={6} />
    </group>
  );
}

const _moteDummy = new THREE.Object3D();
