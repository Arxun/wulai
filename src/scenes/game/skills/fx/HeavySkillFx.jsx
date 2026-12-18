import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { useSkillFxWarmupRoot } from '../../debug/useSkillFxWarmupRoot';
import { FxLight } from '../../fx/FxLight';
import { combat, HEAVY_TIME, world } from '../../stores/combatStore';
import {
  aimAlong, bladeAngles, disposeBatch, driveSlash, easeOut, hash, makeArcGeometry, makeLanceGeometry, makeMoteBatch,
  makeSlashMaterial, makeSparkBatch, paintBatch, ramp, sampleBladePoint, sampleTrack, TAU, tintSlash, weaponPalette,
} from './fxKit';
import { BLADE_PATHS } from './bladePaths';
import { spawnImpactAhead } from './impacts';

/**
 * K 崩击。挂在玩家身上。
 *   蓄力  身子往右下沉，刃扛在右肩后，四周的光丝往刃上收，脚下一圈光环越收越紧
 *   抡起  一道从身后翻过头顶的大月牙，后面跟着一道慢半拍的残影
 *   砸地  落点冲起一根光柱；地裂、石刺、碎石在 ImpactFx 里，留在原地
 */

const RAD = Math.PI / 180;
const LINES = 22;
// 月牙绕着身前这一点转（离地高度、往前多远，米）
const PIVOT = [1.0, 0.15];
// 刃转到了哪个角度（度），从烘焙好的动作里量出来：扛在肩后约 140°，翻过头顶，砸到身前 -54°
const BLADE = bladeAngles(BLADE_PATHS.skill, 'tall', PIVOT[0], PIVOT[1]);
const ARC = [150, -60];
// 落点在身前多远（米）
const REACH = 1.0;

function along(degrees) {
  return (degrees - ARC[0]) / (ARC[1] - ARC[0]);
}

export default function HeavySkillFx() {
  const root = useRef();
  useSkillFxWarmupRoot(root);
  const crescent = useRef();
  const echo = useRef();
  const ring = useRef();
  const pillar = useRef();
  const light = useRef();
  const seen = useRef({ t: 0, hit: false, weapon: null });
  const gather = useMemo(() => new Vector3(), []);

  const geo = useMemo(
    () => ({
      crescent: makeArcGeometry({ inner: 0.7, outer: 2.7, from: ARC[0] * RAD, to: ARC[1] * RAD, segs: 56, plane: 'tall' }),
      ring: makeArcGeometry({ inner: 0.8, outer: 1, from: 0, to: TAU, segs: 48 }),
      pillar: makeLanceGeometry(1, 0.5),
    }),
    [],
  );
  const mat = useMemo(
    () => ({
      crescent: makeSlashMaterial({ flow: 6 }),
      echo: makeSlashMaterial({ flow: 3 }),
      ring: makeSlashMaterial({ core: 0.6, flow: 4 }),
      pillar: makeSlashMaterial({ core: 0.5, flow: 7 }),
    }),
    [],
  );
  const batch = useMemo(
    () => ({
      lines: makeSparkBatch(Array.from({ length: LINES }, () => '#ffffff')),
      flare: makeMoteBatch(['#ffffff', '#ffffff']),
    }),
    [],
  );

  useEffect(() => () => {
    Object.values(geo).forEach((g) => g.dispose());
    Object.values(mat).forEach((m) => m.dispose());
    Object.values(batch).forEach(disposeBatch);
  }, [geo, mat, batch]);

  useFrame((state) => {
    const on = world.heavy > 0;
    if (root.current) root.current.visible = on;
    const mark = seen.current;
    if (!on) {
      if (light.current) light.current.intensity = 0;
      mark.t = 0;
      mark.hit = false;
      return;
    }

    const t = 1 - world.heavy / HEAVY_TIME;
    if (t < mark.t - 0.2) mark.hit = false;
    mark.t = t;
    const clock = state.clock.elapsedTime;
    const weapon = combat.weapon || '';
    const palette = weaponPalette(weapon);
    if (mark.weapon !== weapon) {
      mark.weapon = weapon;
      paintBatch(batch.lines, palette);
      paintBatch(batch.flare, palette, 1);
    }

    // 蓄到 0.32 最满，停一拍，抡起来的时候散掉
    const charge = ramp(t, 0.02, 0.32) * (1 - ramp(t, 0.42, 0.5));
    // 光丝往刃上收：刃在哪儿就收到哪儿
    sampleBladePoint(BLADE_PATHS.skill, Math.min(t, 0.44), gather);
    const swing = ramp(t, 0.33, 0.54);
    const after = ramp(t, 0.54, 1);

    // 光丝往刃上收
    const drawn = charge > 0.01 ? LINES : 0;
    for (let i = 0; i < drawn; i += 1) {
      const item = batch.lines.items[i];
      const a = hash(i * 3.1);
      const b = hash(i * 3.1 + 1);
      const c = hash(i * 3.1 + 2);
      const life = (t / 0.16 + a) % 1;
      const az = b * TAU;
      const lift = (c - 0.35) * 1.6;
      const far = (1.5 + a * 1.3) * (1 - easeOut(life));
      const dx = Math.sin(az) * Math.cos(lift);
      const dy = Math.sin(lift);
      const dz = Math.cos(az) * Math.cos(lift);
      item.position.set(gather.x + dx * far, Math.max(0.06, gather.y + dy * far), gather.z + dz * far);
      aimAlong(item, dx, dy, dz);
      const thick = 0.02 + 0.014 * b;
      item.scale.set(thick, thick, (0.28 + 0.5 * c) * (1 - life * 0.6));
      item.opacity = charge * Math.sin(life * Math.PI) ** 0.6;
    }
    batch.lines.sync(drawn);

    // 刃上的光团：蓄力时越来越亮，落地那一下再闪一次
    const flare = batch.flare.items;
    const pulse = 0.85 + 0.15 * Math.sin(clock * 34);
    flare[0].position.copy(gather);
    flare[0].quaternion.copy(state.camera.quaternion);
    flare[0].scale.setScalar((0.5 + 1.5 * charge) * pulse);
    flare[0].opacity = charge * 0.85;
    const burst = t >= 0.54 ? (1 - ramp(t, 0.54, 0.72)) ** 2 : 0;
    flare[1].position.set(0, 0.3, REACH);
    flare[1].quaternion.copy(state.camera.quaternion);
    flare[1].scale.setScalar(1.2 + 4.2 * ramp(t, 0.54, 0.72));
    flare[1].opacity = burst;
    batch.flare.sync(2);

    // 脚下的环越收越紧
    if (ring.current) {
      const show = charge > 0.02;
      ring.current.visible = show;
      if (show) {
        tintSlash(mat.ring, palette);
        driveSlash(mat.ring, 1.1, 1.6, 0, charge * 0.9, clock);
        ring.current.scale.setScalar(2.7 - 1.75 * easeOut(ramp(t, 0.02, 0.4)));
        ring.current.rotation.y = clock * 3;
      }
    }

    // 大月牙和它的残影
    const head = along(sampleTrack(BLADE, t));
    if (crescent.current) {
      const show = t > 0.33 && t < 0.98;
      crescent.current.visible = show;
      if (show) {
        tintSlash(mat.crescent, palette);
        driveSlash(mat.crescent, head, 0.6, ramp(t, 0.58, 0.96), ramp(t, 0.33, 0.38), clock);
      }
    }
    if (echo.current) {
      const show = t > 0.37 && t < 0.9;
      echo.current.visible = show;
      if (show) {
        tintSlash(mat.echo, palette);
        driveSlash(mat.echo, along(sampleTrack(BLADE, t - 0.035)), 0.42, ramp(t, 0.52, 0.88), 0.55 * ramp(t, 0.37, 0.42), clock);
      }
    }

    // 落点的光柱
    if (pillar.current) {
      const show = t >= 0.54 && t < 0.86;
      pillar.current.visible = show;
      if (show) {
        const k = ramp(t, 0.54, 0.86);
        tintSlash(mat.pillar, palette);
        driveSlash(mat.pillar, 0.25 + 1.1 * easeOut(k * 1.6), 1.2, k, (1 - k) ** 0.7, clock);
        pillar.current.scale.set(1.5 - 0.9 * k, 1.5 - 0.9 * k, 3.2 + 2.6 * easeOut(k));
      }
    }

    if (t >= 0.54 && !mark.hit) {
      mark.hit = true;
      spawnImpactAhead(world, REACH, { kind: 'burst', weapon });
    }

    if (light.current) {
      light.current.color.copy(palette.tint);
      if (t < 0.42) light.current.position.set(gather.x, gather.y + 0.3, gather.z);
      else light.current.position.set(0, 2.2 - 1.6 * swing, 0.4 + 0.8 * swing);
      light.current.intensity = 3 + charge * 9 * pulse + swing * (1 - after) * 16;
    }
  });

  return (
    <group ref={root} visible={false}>
      <mesh ref={ring} geometry={geo.ring} material={mat.ring} position={[0, 0.06, 0]} visible={false} />
      <mesh ref={crescent} geometry={geo.crescent} material={mat.crescent} position={[-0.06, PIVOT[0], PIVOT[1]]} rotation={[0, 0.2, 0]} visible={false} />
      <mesh
        ref={echo}
        geometry={geo.crescent}
        material={mat.echo}
        position={[-0.18, PIVOT[0], PIVOT[1] - 0.06]}
        rotation={[0, 0.34, 0]}
        scale={1.14}
        visible={false}
      />
      <mesh ref={pillar} geometry={geo.pillar} material={mat.pillar} position={[0, 0, REACH]} rotation={[-Math.PI / 2, 0, 0]} visible={false} />
      <primitive object={batch.lines.mesh} />
      <primitive object={batch.flare.mesh} />
      <FxLight ref={light} color="#ffd056" intensity={0} distance={9} decay={2} />
    </group>
  );
}
