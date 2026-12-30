import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { publicUrl } from '../../../lib/publicUrl';
import { terrainHeight } from '../maps/ground';
import { FxLight } from './FxLight';
import { teleportPulse, teleportPulseStrength } from './teleportFxStore';

/**
 * 常驻传送法阵（纯画面零音效）：
 * - 符文法阵主贴图取自 GitHub 开源项目 neoldev/CinematicInteractions（MIT, Copyright (c) 2026 Southware），
 *   文件已离线保存于 public/props/fx/magic-circle-runes.png（许可见同目录 LICENSE-magic-circle-MIT.txt）；
 * - 双层法阵反向慢速旋转 + 菲涅尔柔光传送柱（着色器边缘光概念参考 M3-org/CharacterStudio，MIT, Atlas Foundation）
 *   + 螺旋上升微光粒子 + 光池照明 FxLight（不新增裸 pointLight）；
 * - 点热点传送后，目的地法阵借 teleportPulse 余辉继续亮柱旋转，表现「从法阵中被传送出来」的落地余光。
 */

const TEX_CACHE = new Map();
function getSharedTexture(path) {
  if (TEX_CACHE.has(path)) return TEX_CACHE.get(path);
  const tex = new THREE.TextureLoader().load(publicUrl(path));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  TEX_CACHE.set(path, tex);
  return tex;
}

export const TELE_BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const TELE_BEAM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    // 柔和中心光幕：正对视线的柱心柔亮、两侧边缘渐隐（正反两面叠加成均匀体积光感）
    float facing = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.6);
    float vert = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.3, 1.0, vUv.y));
    float bands = 0.85 + 0.15 * sin(vUv.y * 26.0 - uTime * 5.0);
    gl_FragColor = vec4(uColor, facing * vert * bands * uOpacity);
  }
`;

const _dummy = new THREE.Object3D();

export default function TeleportMagicCircle({
  x,
  z,
  radius = 1.85,
  tint = '#7ef5e2',
  accent = '#ffe3a3',
  visibleWhen,
  intensityScale = 1,
}) {
  const groupRef = useRef(null);
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const beamMeshRef = useRef(null);
  const haloRef = useRef(null);
  const moteRef = useRef(null);
  const fxLightRef = useRef(null);

  const runeTex = useMemo(() => getSharedTexture('/props/fx/magic-circle-runes.png'), []);

  const geos = useMemo(() => ({
    outerPlane: new THREE.PlaneGeometry(radius * 2, radius * 2),
    innerPlane: new THREE.PlaneGeometry(radius * 1.42, radius * 1.42),
    disc: new THREE.CircleGeometry(radius * 1.03, 56),
    outerRim: new THREE.RingGeometry(radius * 1.0, radius * 1.055, 64),
    midRim: new THREE.RingGeometry(radius * 0.72, radius * 0.745, 56),
    stoneRing: new THREE.RingGeometry(radius * 1.08, radius * 1.18, 64),
    innerRing: new THREE.RingGeometry(radius * 0.52, radius * 0.56, 48),
    beam: new THREE.CylinderGeometry(radius * 0.82, radius * 0.96, 3.6, 36, 1, true),
    mote: new THREE.SphereGeometry(0.045, 6, 5),
  }), [radius]);

  const mats = useMemo(() => ({
    stone: new THREE.MeshStandardMaterial({ color: '#333d42', roughness: 0.9, metalness: 0.05 }),
    disc: new THREE.MeshBasicMaterial({ color: '#0b1e26', transparent: true, opacity: 0.74, depthWrite: false }),
    outerRim: new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    midRim: new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    outer: new THREE.MeshBasicMaterial({ map: runeTex, color: tint, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    inner: new THREE.MeshBasicMaterial({ map: runeTex, color: accent, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    innerRing: new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    beam: new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(tint) }, uOpacity: { value: 0.12 }, uTime: { value: 0 } },
      vertexShader: TELE_BEAM_VERT,
      fragmentShader: TELE_BEAM_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      customProgramCacheKey: () => 'teleport-fresnel-beam-v1',
    }),
    mote: new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  }), [runeTex, tint, accent]);

  useEffect(() => () => {
    for (const g of Object.values(geos)) g.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }, [geos, mats]);

  useFrame(({ clock }, dt) => {
    const visible = visibleWhen ? !!visibleWhen() : true;
    if (groupRef.current) {
      groupRef.current.visible = visible;
      const gy = terrainHeight(x, z);
      groupRef.current.position.set(x, gy, z);
    }
    if (!visible) return;

    const t = clock.elapsedTime;
    const step = Math.min(dt, 0.06);
    const pulse = teleportPulseStrength(teleportPulse); // 0..1 传送余辉强度

    if (outerRef.current) outerRef.current.rotation.z += step * (0.22 + pulse * 2.2);
    if (innerRef.current) innerRef.current.rotation.z -= step * (0.38 + pulse * 3.1);
    mats.outer.opacity = Math.min(1, (0.72 + 0.12 * Math.sin(t * 1.8)) * intensityScale + pulse * 0.25);
    mats.inner.opacity = Math.min(1, (0.52 + 0.1 * Math.sin(t * 2.3 + 1)) * intensityScale + pulse * 0.3);

    if (beamMeshRef.current) {
      const hScale = 0.72 + pulse * 1.5 + 0.06 * Math.sin(t * 2.1);
      beamMeshRef.current.scale.set(1, hScale, 1);
    }
    mats.beam.uniforms.uTime.value = t;
    mats.beam.uniforms.uOpacity.value = (0.11 + 0.04 * Math.sin(t * 2.0)) * intensityScale + pulse * 0.48;
    if (fxLightRef.current) {
      fxLightRef.current.intensity = 1.1 + pulse * 3.6;
    }

    if (moteRef.current) {
      const N = 28;
      for (let i = 0; i < N; i++) {
        const u = (t * (0.24 + pulse * 0.85) + i / N) % 1;
        const ang = i * 2.39996 + t * (0.7 + pulse * 2.5);
        const r = radius * (0.78 - 0.42 * u) * (0.85 + 0.15 * Math.sin(i * 7.3));
        _dummy.position.set(Math.cos(ang) * r, 0.12 + u * 3.2, Math.sin(ang) * r);
        _dummy.scale.setScalar(Math.max(0.05, Math.sin(u * Math.PI) * (1 + pulse * 0.8)));
        _dummy.updateMatrix();
        moteRef.current.setMatrixAt(i, _dummy.matrix);
      }
      moteRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef} position={[x, 0, z]}>
      {/* 低矮青石环边与深色阵盘底衬（白天亮石板上也能清晰托出发光符文，不加碰撞） */}
      <mesh geometry={geos.stoneRing} material={mats.stone} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} receiveShadow />
      <mesh geometry={geos.disc} material={mats.disc} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.09, 0]} renderOrder={2} />
      <mesh geometry={geos.outerRim} material={mats.outerRim} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.13, 0]} renderOrder={3} />
      <mesh geometry={geos.midRim} material={mats.midRim} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.13, 0]} renderOrder={3} />
      {/* 双层反向旋转法阵（平面法阵贴图悬浮贴地 0.15m，避开地面缓坡穿插） */}
      <group position={[0, 0.15, 0]}>
        <mesh ref={outerRef} geometry={geos.outerPlane} material={mats.outer} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3} />
        <mesh ref={innerRef} geometry={geos.innerPlane} material={mats.inner} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} renderOrder={3} />
        <mesh geometry={geos.innerRing} material={mats.innerRing} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} renderOrder={3} />
      </group>
      {/* 柔和光柱 */}
      <mesh ref={beamMeshRef} geometry={geos.beam} material={mats.beam} position={[0, 1.8, 0]} renderOrder={4} />
      {/* 上升螺旋微光 */}
      <instancedMesh ref={moteRef} args={[geos.mote, mats.mote, 28]} frustumCulled={false} renderOrder={5} />
      {/* 光池补光（不占固定点光源名额） */}
      <FxLight ref={fxLightRef} position={[0, 0.9, 0]} color={tint} intensity={1.2} distance={9} decay={2} />
    </group>
  );
}
