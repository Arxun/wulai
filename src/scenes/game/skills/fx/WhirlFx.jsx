import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useSkillFxWarmupRoot } from '../../debug/useSkillFxWarmupRoot';
import { FxLight } from '../../fx/FxLight';
import { moveProgress } from '../../../../lib/animation/combatMoves';
import { combat, world } from '../../stores/combatStore';
import {
  aimAlong, disposeBatch, driveSlash, easeOut, hash, makeArcGeometry, makeDustBatch, makeSlashMaterial,
  makeSparkBatch, paintBatch, ramp, TAU, tintSlash, weaponPalette,
} from './fxKit';

/**
 * E 回旋斩。挂在玩家身上，跟着身体一起转，所以这里只管"相对身体"的形状：
 *   刃平举在右手边，刀光拖在它身后大半圈；对面还有一道淡一些的，转起来是两股
 *   每转一圈往外推一圈气浪；刃尖甩出火星；脚下一圈卷起来的风和尘土
 */

const RAD = Math.PI / 180;
// 刃在身体坐标里的方位（度，从正前方往左量）。身体往左转，刃后面是更小的角度。
// 动作里一圈一收一放，在 -70° 到 -96° 之间，这里取中间。刃平举在腰的高度。
const BLADE = -83;
const WAIST = 0.9;
const ARC = [-410, -50];
const HEAD = (BLADE - ARC[0]) / (ARC[1] - ARC[0]);
const SHARDS = 26;
const DRAFT = 16;
const DUST = 10;

export default function WhirlFx() {
  const root = useRef();
  useSkillFxWarmupRoot(root);
  const main = useRef();
  const twin = useRef();
  const wind = useRef();
  const pulse = useRef();
  const light = useRef();
  const shown = useRef(null);

  const geo = useMemo(
    () => ({
      blade: makeArcGeometry({ inner: 0.8, outer: 2.95, from: ARC[0] * RAD, to: ARC[1] * RAD, segs: 96 }),
      wind: makeArcGeometry({ inner: 1.1, outer: 3.15, from: 0, to: TAU, segs: 56 }),
      pulse: makeArcGeometry({ inner: 0.86, outer: 1, from: 0, to: TAU, segs: 56 }),
    }),
    [],
  );
  const mat = useMemo(
    () => ({
      main: makeSlashMaterial({ flow: 7 }),
      twin: makeSlashMaterial({ flow: 5 }),
      wind: makeSlashMaterial({ core: 0.72, flow: 3 }),
      pulse: makeSlashMaterial({ core: 0.7, flow: 2 }),
    }),
    [],
  );
  const batch = useMemo(
    () => ({
      shards: makeSparkBatch(Array.from({ length: SHARDS + DRAFT }, () => '#ffffff')),
      dust: makeDustBatch(Array.from({ length: DUST }, (_, i) => (i % 2 ? '#c9bda6' : '#a89c88'))),
    }),
    [],
  );

  useEffect(() => () => {
    Object.values(geo).forEach((g) => g.dispose());
    Object.values(mat).forEach((m) => m.dispose());
    Object.values(batch).forEach(disposeBatch);
  }, [geo, mat, batch]);

  useFrame((state) => {
    const on = world.move === 'whirl' && world.swing > 0;
    if (root.current) root.current.visible = on;
    if (!on) {
      if (light.current) light.current.intensity = 0;
      return;
    }

    const t = moveProgress(world);
    const sec = t * 3;
    const clock = state.clock.elapsedTime;
    const fade = ramp(t, 0, 0.05) * (1 - ramp(t, 0.92, 1));
    // 每 0.3 秒一圈，前半圈快：beat 在每圈开头最大
    const rev = (sec / 0.3) % 1;
    const beat = (1 - ramp(rev, 0, 0.55)) ** 1.5;
    const weapon = combat.weapon || '';
    const palette = weaponPalette(weapon);
    if (shown.current !== weapon) {
      shown.current = weapon;
      paintBatch(batch.shards, palette);
    }

    if (main.current) {
      tintSlash(mat.main, palette);
      driveSlash(mat.main, HEAD, 0.6 + 0.26 * beat, 0, fade, clock);
    }
    if (twin.current) {
      tintSlash(mat.twin, palette);
      driveSlash(mat.twin, HEAD, 0.36 + 0.2 * beat, 0.18, fade * 0.6, clock);
    }
    if (wind.current) {
      tintSlash(mat.wind, palette);
      driveSlash(mat.wind, 1.1, 1.7, 0.3, fade * (0.3 + 0.25 * beat), clock);
      wind.current.rotation.y = -clock * 2.2;
    }
    if (pulse.current) {
      tintSlash(mat.pulse, palette);
      driveSlash(mat.pulse, 1.1, 1.7, rev * 0.8, fade * (1 - rev) ** 1.4 * 0.9, clock);
      pulse.current.scale.setScalar(1.3 + 2.0 * easeOut(rev));
    }

    // 刃尖甩出去的火星：离手之后落在刃后面，一边往外飘一边掉
    for (let i = 0; i < SHARDS; i += 1) {
      const item = batch.shards.items[i];
      const a = hash(i * 2.7);
      const b = hash(i * 2.7 + 1);
      const c = hash(i * 2.7 + 2);
      const life = (sec / (0.22 + 0.16 * a) + b) % 1;
      const angle = (BLADE - 8 - life * (70 + 80 * c)) * RAD;
      const radius = 1.3 + 1.5 * c + life * (0.5 + 0.9 * a);
      const y = WAIST + (b - 0.5) * 0.3 + life * (a - 0.35) * 0.9;
      item.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
      // 顺着切线往后，带一点往外
      aimAlong(item, -Math.cos(angle) + Math.sin(angle) * 0.3, (a - 0.35) * 0.5, Math.sin(angle) + Math.cos(angle) * 0.3);
      const thick = 0.018 + 0.016 * b;
      item.scale.set(thick, thick, (0.3 + 0.5 * c) * (1 - life * 0.5));
      item.opacity = fade * (1 - life) ** 0.8;
    }
    // 卷上去的风丝
    for (let i = 0; i < DRAFT; i += 1) {
      const item = batch.shards.items[SHARDS + i];
      const a = hash(i * 4.3 + 9);
      const b = hash(i * 4.3 + 10);
      const life = (sec / (0.5 + 0.3 * a) + b) % 1;
      const angle = a * TAU - life * 2.4;
      const radius = 1.0 + 1.7 * b - life * 0.4;
      item.position.set(Math.sin(angle) * radius, 0.1 + life * 2.5, Math.cos(angle) * radius);
      aimAlong(item, -Math.cos(angle), 0.8, Math.sin(angle));
      item.scale.set(0.014, 0.014, 0.5 + 0.4 * a);
      item.opacity = fade * 0.75 * Math.sin(life * Math.PI);
    }
    batch.shards.sync(SHARDS + DRAFT);

    for (let i = 0; i < DUST; i += 1) {
      const item = batch.dust.items[i];
      const a = hash(i * 5.9 + 20);
      const b = hash(i * 5.9 + 21);
      const life = (sec / (0.55 + 0.3 * a) + b) % 1;
      const angle = a * TAU - life * 1.6;
      const radius = 1.5 + 1.3 * b + life * 0.6;
      item.position.set(Math.sin(angle) * radius, 0.2 + life * 0.7, Math.cos(angle) * radius);
      item.quaternion.copy(state.camera.quaternion);
      item.scale.setScalar(0.6 + 1.1 * life);
      item.opacity = fade * 0.3 * Math.sin(life * Math.PI);
    }
    batch.dust.sync(DUST);

    if (light.current) {
      light.current.color.copy(palette.tint);
      light.current.intensity = (5 + beat * 9) * fade;
    }
  });

  return (
    <group ref={root} visible={false}>
      <mesh ref={wind} geometry={geo.wind} material={mat.wind} position={[0, 0.07, 0]} />
      <mesh ref={main} geometry={geo.blade} material={mat.main} position={[0, WAIST, 0]} />
      <mesh ref={twin} geometry={geo.blade} material={mat.twin} position={[0, WAIST - 0.1, 0]} rotation={[0, Math.PI, 0]} scale={0.92} />
      <mesh ref={pulse} geometry={geo.pulse} material={mat.pulse} position={[0, WAIST - 0.12, 0]} />
      <primitive object={batch.shards.mesh} />
      <primitive object={batch.dust.mesh} />
      <FxLight ref={light} color="#ffe8a0" intensity={0} distance={8} decay={2} />
    </group>
  );
}
