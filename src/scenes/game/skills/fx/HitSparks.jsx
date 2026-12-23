import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useSkillFxWarmupRoot } from '../../debug/useSkillFxWarmupRoot';
import { combat, fx, world } from '../../stores/combatStore';
import { aimAlong, hash, makeMoteBatch, makeSparkBatch, weaponPalette } from './fxKit';

const HITS = 10;
const STREAKS = 7;
const CRIT_HOT = new THREE.Color('#fff3c0');
const CRIT_TINT = new THREE.Color('#ffb43a');

/**
 * 打中时从接触点溅出的火星：一团闪光，加一把顺着挥砍方向飞出去的细长火星。
 * 颜色跟手里的武器走。十次命中共用两个批次，不管同时打中几只怪都只画两次。
 */
export default function HitSparks() {
  const root = useRef();
  useSkillFxWarmupRoot(root);
  const batch = useMemo(() => ({
    streaks: makeSparkBatch(Array.from({ length: HITS * STREAKS }, () => '#ffffff')),
    flash: makeMoteBatch(Array.from({ length: HITS }, () => '#ffffff')),
  }), []);
  const shown = useRef('');
  const paletteRef = useRef(null);

  useEffect(() => () => {
    for (const item of Object.values(batch)) {
      item.mesh.geometry.dispose();
      item.mesh.material.dispose();
      item.mesh.dispose();
    }
  }, [batch]);

  useFrame((state, raw) => {
    const dt = world.paused ? 0 : raw;
    const sparks = fx.sparks;
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      sparks[i].age += dt;
      if (sparks[i].age >= sparks[i].life) sparks.splice(i, 1);
    }
    if (!sparks.length) {
      if (batch.streaks.mesh.count) {
        batch.streaks.sync(0);
        batch.flash.sync(0);
      }
      return;
    }
    const weapon = combat.weapon || '';
    if (shown.current !== weapon || !paletteRef.current) {
      shown.current = weapon;
      paletteRef.current = weaponPalette(weapon);
    }
    const palette = paletteRef.current;

    const live = Math.min(HITS, sparks.length);
    for (let h = 0; h < live; h += 1) {
      const spark = sparks[h];
      const crit = Boolean(spark.crit);
      const k = spark.age / spark.life;
      const heading = Math.atan2(spark.dx, spark.dz);
      const flash = batch.flash.items[h];
      flash.position.set(spark.x, spark.y, spark.z);
      flash.quaternion.copy(state.camera.quaternion);
      flash.scale.setScalar(crit ? 0.72 + k * 1.9 : 0.5 + k * 1.3);
      flash.opacity = (1 - k) ** 2 * (crit ? 1 : 0.9);
      batch.flash.mesh.setColorAt(h, crit ? CRIT_HOT : palette.hot);
      const reachK = crit ? 1.42 : 1;
      const thickK = crit ? 1.45 : 1;
      for (let i = 0; i < STREAKS; i += 1) {
        const idx = h * STREAKS + i;
        const item = batch.streaks.items[idx];
        // 每次命中的散布不一样：拿落点坐标当种子
        const seed = spark.x * 3.1 + spark.z * 1.7 + i * 5.3;
        const a = hash(seed);
        const b = hash(seed + 1);
        const c = hash(seed + 2);
        const az = heading + (a - 0.5) * (crit ? 2.5 : 1.9);
        const lift = (b - 0.3) * 1.2;
        const reach = (0.25 + c * 1.5) * reachK * (1 - (1 - k) ** 2);
        const vx = Math.sin(az) * Math.cos(lift);
        const vy = Math.sin(lift);
        const vz = Math.cos(az) * Math.cos(lift);
        item.position.set(spark.x + vx * reach, spark.y + vy * reach - k * k * 0.25, spark.z + vz * reach);
        aimAlong(item, vx, vy - k * 0.6, vz);
        const thick = 0.02 * thickK * (1 - k * 0.5);
        item.scale.set(thick, thick, (0.16 + c * 0.3) * thickK * (1 - k * 0.6));
        item.opacity = (1 - k) ** 0.7;
        batch.streaks.mesh.setColorAt(idx, crit ? (i % 2 ? CRIT_TINT : CRIT_HOT) : i % 3 === 0 ? palette.tint : palette.hot);
      }
    }
    batch.streaks.mesh.instanceColor.needsUpdate = true;
    batch.flash.mesh.instanceColor.needsUpdate = true;
    batch.streaks.sync(live * STREAKS);
    batch.flash.sync(live);
  });

  return (
    <group ref={root}>
      <primitive object={batch.streaks.mesh} />
      <primitive object={batch.flash.mesh} />
    </group>
  );
}
