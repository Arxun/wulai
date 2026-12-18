import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSkillFxWarmupRoot } from '../../debug/useSkillFxWarmupRoot';
import { FxLight } from '../../fx/FxLight';
import { surfaceHeight } from '../../maps/ground';
import { world } from '../../stores/combatStore';
import {
  aimAlong, drapeDecal, easeOut, hash, makeDecalGeometry, makeDustBatch, makeGroundMaterial,
  makeRockBatch, makeSparkBatch, ramp, TAU,
} from './fxKit';
import { IMPACT_KINDS, IMPACT_SLOTS, IMPACT_SPIKES, impacts, spikeSpot } from './impacts';

/**
 * 武器砸到地上的那一下：地裂、冲击环、溅起的火星、尘土、碎石，崩击还会顶出一排石刺。
 * 落点在世界里，人走开它也留在原地散掉。四个落点共用四个批次，一共 8 次绘制。
 */

const SPARKS = 14;
const DUST = 8;
const ROCKS = 6;
const GRAVITY = 16;
const spot = { x: 0, z: 0, delay: 0, angle: 0, row: 0 };

function fill(count, pick) {
  return Array.from({ length: count }, (_, i) => pick(i));
}

export default function ImpactFx() {
  const root = useRef();
  useSkillFxWarmupRoot(root);
  const light = useRef();

  const decals = useMemo(
    () => impacts.map(() => {
      const mesh = new THREE.Mesh(makeDecalGeometry(10), makeGroundMaterial());
      mesh.visible = false;
      mesh.renderOrder = 4;
      return mesh;
    }),
    [],
  );
  const batch = useMemo(() => {
    const cone = new THREE.ConeGeometry(1, 1, 5, 1);
    cone.translate(0, 0.5, 0);
    return {
      sparks: makeSparkBatch(fill(IMPACT_SLOTS * SPARKS, () => '#ffffff')),
      dust: makeDustBatch(fill(IMPACT_SLOTS * DUST, (i) => (i % 2 ? '#b8a88c' : '#9c8f7a'))),
      rocks: makeRockBatch(fill(IMPACT_SLOTS * ROCKS, (i) => (i % 3 ? '#8f7a62' : '#6e5c4a'))),
      spikes: makeRockBatch(fill(IMPACT_SLOTS * IMPACT_SPIKES, (i) => (i % 2 ? '#8a745c' : '#6b5a48')), cone),
    };
  }, []);

  useEffect(() => () => {
    for (const mesh of decals) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const item of Object.values(batch)) {
      item.mesh.geometry.dispose();
      item.mesh.material.dispose();
      item.mesh.dispose();
    }
  }, [decals, batch]);

  useFrame((state, raw) => {
    const dt = world.paused ? 0 : Math.min(raw, 0.05);
    const clock = state.clock.elapsedTime;
    let any = false;
    let flash = 0;
    let flashSlot = null;

    for (let s = 0; s < IMPACT_SLOTS; s += 1) {
      const slot = impacts[s];
      const decal = decals[s];
      const kind = IMPACT_KINDS[slot.kind];
      if (slot.on && !slot.fresh) slot.age += dt;
      if (slot.on && slot.age >= kind.life) slot.on = false;
      decal.visible = slot.on;
      const live = slot.on;
      if (live) any = true;

      if (live && slot.fresh) {
        slot.fresh = false;
        drapeDecal(decal.geometry, slot.x, slot.z, kind.radius * slot.power, slot.yaw, surfaceHeight);
        decal.material.uniforms.uColor.value.copy(slot.tint);
        decal.material.uniforms.uHot.value.copy(slot.hot);
        const sparks = batch.sparks.mesh;
        for (let i = 0; i < SPARKS; i += 1) sparks.setColorAt(s * SPARKS + i, i % 3 ? slot.tint : slot.hot);
        sparks.instanceColor.needsUpdate = true;
      }

      const k = live ? slot.age / kind.life : 1;
      const sin = Math.sin(slot.yaw);
      const cos = Math.cos(slot.yaw);
      const spread = Math.min(kind.fan, Math.PI);

      if (live) {
        const u = decal.material.uniforms;
        u.uTime.value = clock;
        u.uOpacity.value = 1;
        u.uRing.value.set(0.12 + 0.8 * easeOut(k * 1.5), 0.1, kind.ring * (1 - k) ** 1.3, 0.05);
        u.uRing2.value.set(0.08 + 0.62 * easeOut(k * 1.15 - 0.12), 0.06, kind.ring2 * (1 - k) ** 2, 0.04);
        const glow = k < 0.35 ? 1 : (1 - ramp(k, 0.35, 1)) ** 1.4;
        u.uCrack.value.set(0.95 * easeOut(k * 3.5), kind.cracks ? glow * 1.15 : 0, kind.fan, kind.cracks || 1);
        const burst = (1 - k) ** 2;
        if (burst * slot.power > flash) {
          flash = burst * slot.power;
          flashSlot = slot;
        }
      }

      for (let i = 0; i < SPARKS; i += 1) {
        const item = batch.sparks.items[s * SPARKS + i];
        const a = hash(s * 31 + i * 3);
        const b = hash(s * 31 + i * 3 + 1);
        const c = hash(s * 31 + i * 3 + 2);
        const life = 0.28 + b * 0.3;
        const p = live && i < kind.sparks ? slot.age / life : 2;
        if (p >= 1) {
          item.opacity = 0;
          item.scale.setScalar(0);
          continue;
        }
        const az = slot.yaw + (a - 0.5) * 2 * spread;
        const lift = 0.35 + b * 0.95;
        const speed = (3.2 + c * 4.2) * slot.power;
        const vx = Math.sin(az) * Math.cos(lift) * speed;
        const vz = Math.cos(az) * Math.cos(lift) * speed;
        const vy = Math.sin(lift) * speed;
        const t = slot.age;
        item.position.set(slot.x + vx * t, slot.y + 0.1 + vy * t - 0.5 * GRAVITY * t * t, slot.z + vz * t);
        aimAlong(item, vx, vy - GRAVITY * t, vz);
        const thick = 0.024 * (1 - p * 0.6);
        item.scale.set(thick, thick, (0.2 + c * 0.26) * (1 - p * 0.5));
        item.opacity = (1 - p) ** 0.6;
      }

      for (let i = 0; i < DUST; i += 1) {
        const item = batch.dust.items[s * DUST + i];
        if (!live || i >= kind.dust) {
          item.opacity = 0;
          item.scale.setScalar(0);
          continue;
        }
        const a = hash(s * 17 + i * 5 + 0.3);
        const b = hash(s * 17 + i * 5 + 1.3);
        const c = hash(s * 17 + i * 5 + 2.3);
        const az = slot.yaw + ((i + a) / kind.dust - 0.5) * 2 * spread;
        const out = 0.3 + easeOut(k) * kind.radius * slot.power * 0.55 * (0.5 + 0.5 * a);
        item.position.set(slot.x + Math.sin(az) * out, slot.y + 0.14 + k * 0.55 * b, slot.z + Math.cos(az) * out);
        item.quaternion.copy(state.camera.quaternion);
        item.scale.setScalar((0.55 + 1.2 * k) * (0.7 + 0.6 * c) * slot.power);
        item.opacity = 0.4 * (1 - k) ** 1.2 * ramp(k, 0, 0.1);
      }

      for (let i = 0; i < ROCKS; i += 1) {
        const item = batch.rocks.items[s * ROCKS + i];
        if (!live || i >= kind.rocks) {
          item.scale.setScalar(0);
          continue;
        }
        const a = hash(s * 13 + i * 7 + 0.6);
        const b = hash(s * 13 + i * 7 + 1.6);
        const c = hash(s * 13 + i * 7 + 2.6);
        const az = slot.yaw + (a - 0.5) * 2 * spread;
        const lift = 0.8 + b * 0.55;
        const speed = (3.4 + c * 2.6) * slot.power;
        const t = slot.age;
        const y = slot.y + 0.05 + Math.sin(lift) * speed * t - 0.5 * GRAVITY * t * t;
        item.position.set(
          slot.x + Math.sin(az) * Math.cos(lift) * speed * t,
          Math.max(slot.y + 0.04, y),
          slot.z + Math.cos(az) * Math.cos(lift) * speed * t,
        );
        item.rotation.set(t * (5 + a * 6), t * (3 + b * 5), a * TAU);
        item.scale.setScalar((0.045 + c * 0.06) * slot.power * (1 - ramp(k, 0.7, 1)));
      }

      for (let i = 0; i < IMPACT_SPIKES; i += 1) {
        const item = batch.spikes.items[s * IMPACT_SPIKES + i];
        if (!live || i >= kind.spikes) {
          item.scale.setScalar(0);
          continue;
        }
        spikeSpot(i, spot);
        const a = hash(s * 7 + i * 11 + 0.9);
        const t = slot.age - spot.delay;
        // 顶出来快，带一点过冲；停一拍；再沉回去
        const up = t <= 0 ? 0 : easeOut(t / 0.09) * (1 + 0.18 * Math.sin(ramp(t, 0.02, 0.2) * Math.PI));
        const down = 1 - ramp(slot.age, kind.life * 0.6, kind.life * 0.95);
        const height = (1.15 + 0.55 * a) * (1 - spot.row * 0.16) * slot.power * up * down;
        const width = (0.17 + 0.09 * a) * slot.power * Math.min(1, up * 1.4) * (0.4 + 0.6 * down);
        item.position.set(
          slot.x + spot.x * cos + spot.z * sin,
          slot.spikeY[i] - 0.08,
          slot.z - spot.x * sin + spot.z * cos,
        );
        // 往外往前歪一点，像是被一股力从地下顶出来
        item.rotation.set(0.3 + a * 0.2, slot.yaw + spot.angle, 0, 'YXZ');
        item.scale.set(width, height, width);
      }
    }

    const used = any ? IMPACT_SLOTS : 0;
    if (any || batch.sparks.mesh.count) {
      batch.sparks.sync(used * SPARKS);
      batch.dust.sync(used * DUST);
      batch.rocks.sync(used * ROCKS);
      batch.spikes.sync(used * IMPACT_SPIKES);
    }
    if (light.current) {
      light.current.intensity = flashSlot ? flash * 14 : 0;
      if (flashSlot) {
        light.current.position.set(flashSlot.x, flashSlot.y + 0.7, flashSlot.z);
        light.current.color.copy(flashSlot.tint);
      }
    }
  });

  return (
    <group ref={root}>
      {decals.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
      <primitive object={batch.sparks.mesh} />
      <primitive object={batch.dust.mesh} />
      <primitive object={batch.rocks.mesh} />
      <primitive object={batch.spikes.mesh} />
      <FxLight ref={light} color="#ffd27a" intensity={0} distance={9} decay={2} />
    </group>
  );
}
