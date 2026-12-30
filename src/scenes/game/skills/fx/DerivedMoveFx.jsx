import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { world } from '../../stores/combatStore';
import { moveProgress } from '../../../../lib/animation/combatMoves';
import { terrainHeight } from '../../maps/ground';

/**
 * 派生招式专属纯视觉光效（零音效）：
 * 1) 派生窗口武器亮边提示：崩击/回旋斩收招后的 0.45s 派生窗口内，角色周身亮起一圈青金环光，越接近结束越细越淡，提示可按普攻接派生；
 * 2) 裂地追击（liedi）：金色宽横斩弧光 + 脚下裂地金环向外扩散；
 * 3) 追魂突刺（zhuichong）：青白狭长剑气芒沿突进方向拖出 + 收点星芒；
 * 4) 横断斩（hengslash）：亮金新月横斩弧；
 * 5) 升风旋（updraft）：青白双旋风环盘旋上升。
 */

export default function DerivedMoveFx() {
  const groupRef = useRef(null);
  const hintRef = useRef(null);
  const arcARef = useRef(null);
  const arcBRef = useRef(null);
  const lanceRef = useRef(null);
  const ringRef = useRef(null);
  const swirlARef = useRef(null);
  const swirlBRef = useRef(null);

  const localT = useRef(9);
  const activeId = useRef('');
  const lastMoveRef = useRef('');

  const geos = useMemo(() => ({
    hintRing: new THREE.RingGeometry(0.72, 0.85, 40),
    // 宽弧（半环片状）
    wideArc: new THREE.RingGeometry(1.5, 2.75, 40, 1, -Math.PI * 0.62, Math.PI * 1.24),
    arcThin: new THREE.RingGeometry(1.0, 2.5, 40, 1, -Math.PI * 0.55, Math.PI * 1.1),
    lance: new THREE.ConeGeometry(0.34, 3.8, 10, 1, true),
    ring: new THREE.RingGeometry(0.85, 1.0, 48),
    swirl: new THREE.TorusGeometry(1.2, 0.045, 8, 48),
  }), []);

  const mats = useMemo(() => ({
    hint: new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    gold: new THREE.MeshBasicMaterial({ color: '#ffd15c', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    cyan: new THREE.MeshBasicMaterial({ color: '#8cf2ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    cyanRing: new THREE.MeshBasicMaterial({ color: '#9ff6ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  }), []);

  useEffect(() => () => {
    for (const g of Object.values(geos)) g.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }, [geos, mats]);

  useFrame((_, dt) => {
    const step = world.paused ? 0 : Math.min(dt, 0.06);
    const y0 = terrainHeight(world.x, world.z);
    if (groupRef.current) groupRef.current.position.set(world.x, y0, world.z);

    // 派生窗口亮边提示环（头顶脚下浅金环 + 围绕武器的亮环，这里用双圈细环作亮边提示）
    const inDeriveWindow = (world.deriveWindow || 0) > 0.01 && world.swing <= 0 && world.heavy <= 0 && !world.lock;
    if (hintRef.current) {
      hintRef.current.visible = inDeriveWindow;
      if (inDeriveWindow) {
        const k = world.deriveWindow / 0.45;
        hintRef.current.rotation.set(-Math.PI / 2, 0, 0);
        hintRef.current.position.set(0, 0.95, 0);
        hintRef.current.scale.setScalar(1.15 + Math.sin(performance.now() * 0.02) * 0.06 + (1 - k) * 0.25);
        mats.hint.opacity = 0.35 + 0.45 * k;
      }
    }

    // 新招识别：world.move 切到新的派生招时重置本地时钟
    if (world.move !== lastMoveRef.current) {
      lastMoveRef.current = world.move;
      if (world.move && moveIsDerived(world.move)) {
        activeId.current = world.move;
        localT.current = 0;
      }
    }

    if (activeId.current && localT.current < 1.2) {
      localT.current += step;
    } else if (localT.current >= 1.2) {
      activeId.current = '';
    }

    const id = activeId.current;
    const t = localT.current;

    // 重置所有层可见性，再按当前派生招点亮
    for (const r of [arcARef, arcBRef, lanceRef, ringRef, swirlARef, swirlBRef]) {
      if (r.current) r.current.visible = false;
    }

    if (id === 'liedi') {
      const u = Math.min(1, t / 0.56);
      if (arcARef.current) {
        arcARef.current.visible = u < 1;
        arcARef.current.position.set(Math.sin(world.yaw) * 1.1, 1.2, Math.cos(world.yaw) * 1.1);
        arcARef.current.rotation.set(-0.25, world.yaw, -1.0 + u * 2.0, 'YXZ');
        arcARef.current.scale.setScalar(0.95 + u * 0.5);
        mats.gold.opacity = 0.95 * (1 - u * u);
      }
      if (ringRef.current) {
        ringRef.current.visible = u < 1;
        ringRef.current.position.set(Math.sin(world.yaw) * 1.2, 0.12, Math.cos(world.yaw) * 1.2);
        ringRef.current.rotation.set(-Math.PI / 2, 0, 0);
        ringRef.current.scale.setScalar(0.6 + u * 3.1);
        mats.cyanRing.color.set('#ffd05a');
        mats.cyanRing.opacity = 0.65 * (1 - u);
      }
    } else if (id === 'zhuichong') {
      const u = Math.min(1, t / 0.34);
      if (lanceRef.current) {
        lanceRef.current.visible = u < 1;
        const dist = 1.1 + u * 2.4;
        lanceRef.current.position.set(Math.sin(world.yaw) * dist, 1.2, Math.cos(world.yaw) * dist);
        // Cone 默认 +Y 尖；Euler 'YXZ' 先 Rx(90°) 使尖端朝 +Z，再 Ry(yaw) 对准面朝方向
        lanceRef.current.rotation.set(Math.PI / 2, world.yaw, 0, 'YXZ');
        lanceRef.current.scale.set(1.2 - u * 0.5, 1.1 - u * 0.35, 1.2 - u * 0.5);
        mats.cyan.opacity = 0.85 * (1 - u);
      }
    } else if (id === 'hengslash') {
      const u = Math.min(1, t / 0.38);
      if (arcBRef.current) {
        arcBRef.current.visible = u < 1;
        arcBRef.current.position.set(0, 1.1, 0.3);
        arcBRef.current.rotation.set(Math.PI * 0.12, world.yaw, 0);
        arcBRef.current.scale.setScalar(0.9 + u * 0.6);
        mats.gold.opacity = 0.9 * (1 - u);
      }
    } else if (id === 'updraft') {
      const u = Math.min(1, t / 0.5);
      for (const [ref, phase] of [[swirlARef, 0], [swirlBRef, 0.35]]) {
        if (!ref.current) continue;
        const k = (u + phase) % 1;
        ref.current.visible = u < 0.95;
        ref.current.position.set(0, 0.3 + k * 2.0, 0);
        ref.current.rotation.set(Math.PI / 2 + 0.18, 0, k * 5 + phase);
        ref.current.scale.setScalar(0.75 + k * 0.85);
        mats.cyan.opacity = 0.65 * (1 - k);
      }
    }
  });

  return (
    <group ref={groupRef} position={[world.x, 0, world.z]}>
      <mesh ref={hintRef} geometry={geos.hintRing} material={mats.hint} visible={false} renderOrder={5} />
      <mesh ref={arcARef} geometry={geos.wideArc} material={mats.gold} visible={false} renderOrder={5} />
      <mesh ref={arcBRef} geometry={geos.arcThin} material={mats.gold} visible={false} renderOrder={5} />
      <mesh ref={lanceRef} geometry={geos.lance} material={mats.cyan} visible={false} renderOrder={5} />
      <mesh ref={ringRef} geometry={geos.ring} material={mats.cyanRing} visible={false} renderOrder={5} />
      <mesh ref={swirlARef} geometry={geos.swirl} material={mats.cyan} visible={false} renderOrder={5} />
      <mesh ref={swirlBRef} geometry={geos.swirl} material={mats.cyan} visible={false} renderOrder={5} />
    </group>
  );
}

function moveIsDerived(id) {
  return id === 'liedi' || id === 'zhuichong' || id === 'hengslash' || id === 'updraft';
}
