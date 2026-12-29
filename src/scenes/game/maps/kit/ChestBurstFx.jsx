import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FxLight } from '../../fx/FxLight';
import { chestFxEnvelope } from './chestAnim';

const MOTE_COUNT = 16;

function makeRadialGlowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

let sharedGlowTex = null;
let sharedBeamTex = null;
function getSharedGlowTexture() {
  if (!sharedGlowTex) sharedGlowTex = makeRadialGlowTexture();
  return sharedGlowTex;
}
function getSharedBeamTexture() {
  if (!sharedBeamTex) sharedBeamTex = makeBeamFadeTexture();
  return sharedBeamTex;
}

function makeBeamFadeTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 4; c.height = 128;
  const ctx = c.getContext('2d');
  // CylinderGeometry UV v=0 在底部，v=1 在顶部：底部亮、越往上越淡直至透明
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgb(255,255,255)');
  g.addColorStop(0.25, 'rgb(210,210,210)');
  g.addColorStop(0.65, 'rgb(70,70,70)');
  g.addColorStop(1, 'rgb(0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 开盖纯视觉反馈（全程无音效）：
 * - 瞬间暖金点光闪一下（1.2s 内衰减到 0，不占全局 4 盏常驻 FxLight 槽位）；
 * - 从箱口冲起的柔和金光柱与地面光环（叠加混合，雾里/暗迷宫里也一眼能看到）；
 * - 16 粒金色火星从箱口盘旋升腾消散（instancedMesh，仅迸发期 visible）；
 * - 开盖后箱口常亮柔光晕（由 value 驱动，不靠动态光，不占槽位）。
 *
 * animRef.current 由父组件每帧写入 { value: 0..1, age: 距离开盖秒数 }。
 */
export default function ChestBurstFx({ animRef, mouthY = 0.55, color = '#ffd16b', scale = 1 }) {
  const lightRef = useRef(null);
  const beamRef = useRef(null);
  const haloRef = useRef(null);
  const motesRef = useRef(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const glowTex = getSharedGlowTexture();
  const beamTex = getSharedBeamTexture();
  // 每粒火星的确定性相位/半径/速度（不用 Math.random 重渲染跳动）
  const seeds = useMemo(() => (
    Array.from({ length: MOTE_COUNT }, (_, i) => ({
      angle: (i / MOTE_COUNT) * Math.PI * 2 + (i % 3) * 0.37,
      radius: 0.12 + (i % 4) * 0.07,
      speed: 0.7 + (i % 5) * 0.14,
      lift: 0.55 + (i % 4) * 0.32,
      size: 0.65 + (i % 3) * 0.3,
    }))
  ), []);

  useFrame(({ clock }) => {
    const st = animRef.current || { value: 0, age: 999 };
    const env = chestFxEnvelope(st.value, st.age);
    // 让迸发动画在慢帧下也按连续相位走（用 age 直接算上升角，不用帧累加）
    const spin = Math.min(st.age, 30) * 3.2;

    if (lightRef.current) lightRef.current.intensity = env.lightFlash * 3.4;

    if (beamRef.current) {
      const on = env.beamAlpha > 0.01;
      beamRef.current.visible = on;
      if (on) {
        const rise = Math.min(1, st.age / 0.28);
        beamRef.current.scale.set(0.75 + 0.45 * rise, 0.35 + 0.85 * rise, 0.75 + 0.45 * rise);
        beamRef.current.material.opacity = 0.52 * env.beamAlpha;
      }
    }

    if (haloRef.current) {
      const on = env.innerGlow > 0.01 || env.moteAlpha > 0.01;
      haloRef.current.visible = on;
      if (on) {
        const s = 1.05 + 0.06 * Math.sin(clock.elapsedTime * 2.4) + 0.3 * env.moteAlpha;
        haloRef.current.scale.set(s * scale, s * scale, 1);
        haloRef.current.material.opacity = 0.34 * env.innerGlow + 0.35 * env.moteAlpha;
      }
    }

    if (motesRef.current) {
      const on = env.moteAlpha > 0.01;
      motesRef.current.visible = on;
      if (on) {
        motesRef.current.material.opacity = 0.9 * env.moteAlpha;
        for (let i = 0; i < MOTE_COUNT; i++) {
          const sd = seeds[i];
          const a = sd.angle + spin * sd.speed * 0.35;
          const r = sd.radius + env.moteRise * 0.42;
          const y = sd.lift * (0.4 + env.moteRise * 1.9);
          const fadeSize = sd.size * (0.4 + 0.6 * env.moteAlpha);
          dummy.position.set(Math.cos(a) * r * scale, y * scale, Math.sin(a) * r * scale);
          dummy.scale.setScalar(fadeSize);
          dummy.rotation.set(0, a, 0);
          dummy.updateMatrix();
          motesRef.current.setMatrixAt(i, dummy.matrix);
        }
        motesRef.current.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group position={[0, mouthY, 0]}>
      <FxLight ref={lightRef} position={[0, 0.4, 0]} color={color} intensity={0} distance={6.5} decay={2} />
      <mesh ref={beamRef} position={[0, 1.2, 0]} visible={false} renderOrder={5}>
        <cylinderGeometry args={[0.14, 0.44, 2.5, 20, 1, true]} />
        <meshBasicMaterial
          color={color}
          alphaMap={beamTex || undefined}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={haloRef} position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={4}>
        <planeGeometry args={[1.35, 1.35]} />
        <meshBasicMaterial
          color={color}
          map={glowTex || undefined}
          alphaMap={glowTex || undefined}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <instancedMesh ref={motesRef} args={[undefined, undefined, MOTE_COUNT]} visible={false} renderOrder={6} frustumCulled={false}>
        <sphereGeometry args={[0.038, 6, 6]} />
        <meshBasicMaterial
          color="#ffecad"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  );
}
