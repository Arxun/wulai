import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { world } from '../../stores/combatStore';
import { qiBreakState, QI_BREAK_SPEC } from '../../stores/qiBreakStore';
import { terrainHeight } from '../../maps/ground';
import { createUprightCrystalGeometry } from '../../fx/glacialIceMaterials';

/**
 * 破气强闪 · 破冰震气视觉（纯画面零音效）：
 * 成功强闪时（qiBreakState.serial 递增）在震气起点播放约 0.85s 特效：
 * 1) 脚下冰壳碎裂：14 块冰青半透明棱晶向外上方飞散、翻转、缩小消散；
 * 2) 青白外圈气浪：冲击环迅速从 0.5m 扩到震气半径（3.8m），与逻辑击退圈大小一致；
 * 3) 金色内劲回环：内圈暖金光环稍后跟进扩散，标示内力震气外放；
 * 4) 周身金色护光余晖：玩家瞬间包裹一层柔光护盾，表现破冰后的短暂护体无敌。
 */
const _dummy = new THREE.Object3D();

export default function QiBreakFx() {
  const rootRef = useRef(null);
  const ringOutRef = useRef(null);
  const ringInRef = useRef(null);
  const shardsRef = useRef(null);

  const age = useRef(9);
  const lastSerial = useRef(qiBreakState.serial);

  const shardsMeta = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.21;
      const sp = 4.5 + (i % 4) * 1.2;
      arr.push({
        vx: Math.cos(a) * sp, vz: Math.sin(a) * sp,
        vy: 3.4 + (i % 5) * 0.75,
        rx: i * 0.7, rz: i * 1.1,
        yOff: 0.4 + (i % 4) * 0.32,
        sc: 0.1 + (i % 3) * 0.035,
      });
    }
    return arr;
  }, []);

  const geos = useMemo(() => ({
    shard: createUprightCrystalGeometry({ sides: 5, jitter: 0.32, seed: 23 }),
    ringOut: new THREE.RingGeometry(0.72, 1.0, 56),
    ringIn: new THREE.RingGeometry(0.68, 1.0, 48),
  }), []);

  const mats = useMemo(() => ({
    shard: new THREE.MeshStandardMaterial({ color: '#b5f0ff', emissive: '#1e6f9e', emissiveIntensity: 0.42, roughness: 0.12, metalness: 0.06, flatShading: true, transparent: true, opacity: 0.92, toneMapped: false }),
    ringOut: new THREE.MeshBasicMaterial({ color: '#7ef2ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    ringIn: new THREE.MeshBasicMaterial({ color: '#ffd777', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  }), []);

  useEffect(() => () => {
    for (const g of Object.values(geos)) g.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }, [geos, mats]);

  useFrame((_, dt) => {
    if (qiBreakState.serial !== lastSerial.current) {
      lastSerial.current = qiBreakState.serial;
      age.current = 0;
    }
    if (age.current < 1.2) age.current += world.paused ? 0 : Math.min(dt, 0.06);
    const t = age.current;
    const on = t < 0.85;

    if (rootRef.current) {
      rootRef.current.visible = on;
      if (on) {
        // 特效锚定在震气起点（不跟着玩家冲刺乱跑，原地气浪扩散才符合「震开周围敌人」画面逻辑）
        rootRef.current.position.set(qiBreakState.lastX, terrainHeight(qiBreakState.lastX, qiBreakState.lastZ), qiBreakState.lastZ);
      }
    }
    if (!on) return;

    if (ringOutRef.current) {
      const u = Math.min(1, t / 0.36);
      ringOutRef.current.visible = u < 1;
      ringOutRef.current.rotation.set(-Math.PI / 2, 0, 0);
      ringOutRef.current.position.set(0, 0.14, 0);
      ringOutRef.current.scale.setScalar(0.4 + u * (QI_BREAK_SPEC.radius / 0.95));
      mats.ringOut.opacity = 0.95 * (1 - u * u);
    }
    if (ringInRef.current) {
      const u = Math.min(1, Math.max(0, (t - 0.06) / 0.48));
      ringInRef.current.visible = t >= 0.06 && u < 1;
      ringInRef.current.rotation.set(-Math.PI / 2, 0, 0);
      ringInRef.current.position.set(0, 0.2, 0);
      ringInRef.current.scale.setScalar(0.3 + u * 3.2);
      mats.ringIn.opacity = 0.85 * (1 - u * u);
    }
    if (shardsRef.current) {
      const u = Math.min(1, t / 0.75);
      for (let i = 0; i < shardsMeta.length; i++) {
        const s = shardsMeta[i];
        const px = s.vx * t * 1.15;
        const pz = s.vz * t * 1.15;
        const py = Math.max(0.05, s.yOff + s.vy * t - 7.5 * t * t);
        _dummy.position.set(px, py - 0.06, pz);
        _dummy.rotation.set(s.rx + t * 9, t * 5, s.rz + t * 7);
        _dummy.scale.setScalar(s.sc * Math.max(0.01, 1 - u));
        _dummy.updateMatrix();
        shardsRef.current.setMatrixAt(i, _dummy.matrix);
      }
      shardsRef.current.instanceMatrix.needsUpdate = true;
      mats.shard.opacity = 0.92 * (1 - u);
    }
  });

  return (
    <group ref={rootRef} visible={false}>
      <mesh ref={ringOutRef} geometry={geos.ringOut} material={mats.ringOut} renderOrder={6} />
      <mesh ref={ringInRef} geometry={geos.ringIn} material={mats.ringIn} renderOrder={6} />
      <instancedMesh ref={shardsRef} args={[geos.shard, mats.shard, shardsMeta.length]} frustumCulled={false} renderOrder={6} />
    </group>
  );
}
