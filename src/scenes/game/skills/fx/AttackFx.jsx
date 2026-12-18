import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useSkillFxWarmupRoot } from '../../debug/useSkillFxWarmupRoot';
import { FxLight } from '../../fx/FxLight';
import { moveProgress } from '../../../../lib/animation/combatMoves';
import { combat, world } from '../../stores/combatStore';
import { BLADE_PATHS } from './bladePaths';
import {
  bladeAngles, driveSlash, easeOut, makeArcGeometry, makeLanceGeometry, makeSlashMaterial, ramp, sampleTrack,
  tintSlash, weaponPalette,
} from './fxKit';
import { spawnImpactAhead } from './impacts';

/**
 * 连招刀光。挂在玩家身上，跟着身体转。
 * 每一招的刀光都沿着刃真正走过的那条路铺开，亮头压在刃上，尾巴碎成光屑散掉：
 *   刺    一杆往前捅出去的光枪，枪尖炸开一圈气环
 *   劈    从头顶到地面的竖月牙，落地留下裂纹
 *   砍    齐腰的横月牙，从右后扫到左前
 *   旋    绕身一圈的环形刀光
 *   下砸  更大的竖月牙，落地一整圈冲击
 */

const RAD = Math.PI / 180;

// 竖劈的刀光绕着身前这一点转（离地高度、往前多远，米）：
// 刃从头顶落到身前的地面，走的差不多是绕它的一段圆弧。
const PIVOT = [1.0, 0.15];
// 刃在各招里转到了哪个角度（度），从烘焙好的动作里量出来，不手抄。
const CLEAVE = bladeAngles(BLADE_PATHS.cleave, 'tall', PIVOT[0], PIVOT[1]);
const PLUNGE = bladeAngles(BLADE_PATHS.plunge, 'tall', PIVOT[0], PIVOT[1]);
const SLASH = bladeAngles(BLADE_PATHS.slash, 'flat', 0, 0);
const SPIN = bladeAngles(BLADE_PATHS.spin, 'flat', 0, 0);

// 每道弧的起止角。旋身那道往回多铺了 300°，留给拖在刃后面的尾巴。
const ARC = {
  cleave: [118, -58],
  slash: [-128, 118],
  spin: [-420, 112],
  plunge: [118, -60],
};

function along(range, degrees) {
  return (degrees - range[0]) / (range[1] - range[0]);
}

export default function AttackFx() {
  const root = useRef();
  useSkillFxWarmupRoot(root);
  const lance = useRef();
  const puff = useRef();
  const cleave = useRef();
  const slash = useRef();
  const spin = useRef();
  const plunge = useRef();
  const light = useRef();
  const seen = useRef({ move: '', t: 0, hit: false });

  const geo = useMemo(
    () => ({
      lance: makeLanceGeometry(2.7, 0.17),
      puff: makeArcGeometry({ inner: 0.2, outer: 0.62, from: 0, to: Math.PI * 2, segs: 32, plane: 'face' }),
      cleave: makeArcGeometry({ inner: 0.65, outer: 2.0, from: ARC.cleave[0] * RAD, to: ARC.cleave[1] * RAD, segs: 36, plane: 'tall' }),
      slash: makeArcGeometry({ inner: 0.85, outer: 2.75, from: ARC.slash[0] * RAD, to: ARC.slash[1] * RAD, segs: 44 }),
      spin: makeArcGeometry({ inner: 0.85, outer: 2.75, from: ARC.spin[0] * RAD, to: ARC.spin[1] * RAD, segs: 84 }),
      plunge: makeArcGeometry({ inner: 0.65, outer: 2.2, from: ARC.plunge[0] * RAD, to: ARC.plunge[1] * RAD, segs: 36, plane: 'tall' }),
    }),
    [],
  );
  const mat = useMemo(
    () => ({
      lance: makeSlashMaterial({ core: 0.5, flow: 9 }),
      puff: makeSlashMaterial({ core: 0.7, flow: 2 }),
      cleave: makeSlashMaterial({ flow: 5 }),
      slash: makeSlashMaterial({ flow: 5 }),
      spin: makeSlashMaterial({ flow: 6 }),
      plunge: makeSlashMaterial({ flow: 5 }),
    }),
    [],
  );

  useEffect(() => () => {
    Object.values(geo).forEach((g) => g.dispose());
    Object.values(mat).forEach((m) => m.dispose());
  }, [geo, mat]);

  useFrame((state) => {
    const id = world.move;
    const busy = world.swing > 0 && (id === 'stab' || id === 'cleave' || id === 'slash' || id === 'spin' || id === 'plunge');
    if (root.current) root.current.visible = busy;
    const mark = seen.current;
    if (!busy) {
      if (light.current) light.current.intensity = 0;
      mark.move = '';
      return;
    }

    const t = moveProgress(world);
    // 同一招重新起手时进度会掉回去一大截；差一两帧的抖动不算
    if (mark.move !== id || t < mark.t - 0.2) mark.hit = false;
    mark.move = id;
    mark.t = t;
    const clock = state.clock.elapsedTime;
    const weapon = combat.weapon || '';
    const palette = weaponPalette(weapon);
    let glow = 0;
    let lx = 0;
    let ly = 1.1;
    let lz = 0.9;

    const show = (ref, on) => {
      if (ref.current) ref.current.visible = on;
      return on;
    };

    if (show(lance, id === 'stab' && t > 0.2)) {
      const reach = easeOut(ramp(t, 0.2, 0.46));
      tintSlash(mat.lance, palette);
      driveSlash(mat.lance, reach * 1.02, 1.5, ramp(t, 0.52, 1) ** 1.2, ramp(t, 0.2, 0.28), clock);
      lance.current.scale.set(1, 1, 0.55 + 0.45 * reach);
      glow = reach * (1 - ramp(t, 0.6, 1));
      lx = 0.08;
      ly = 1.03;
      lz = 1.6;
    }
    if (show(puff, id === 'stab' && t > 0.4 && t < 0.92)) {
      const k = ramp(t, 0.4, 0.92);
      tintSlash(mat.puff, palette);
      driveSlash(mat.puff, 1.02, 1.6, k * 0.9, (1 - k) ** 1.5, clock);
      puff.current.scale.setScalar(0.5 + 1.9 * easeOut(k));
      puff.current.position.z = 1.75 + k * 0.9;
    }

    if (show(cleave, id === 'cleave' && t > 0.3)) {
      tintSlash(mat.cleave, palette);
      driveSlash(mat.cleave, along(ARC.cleave, sampleTrack(CLEAVE, t)), 0.62, ramp(t, 0.54, 0.96), ramp(t, 0.3, 0.35), clock);
      glow = ramp(t, 0.3, 0.5) * (1 - ramp(t, 0.55, 1));
      ly = 1.6 - 1.4 * ramp(t, 0.36, 0.5);
      lz = 1.1;
      if (t >= 0.5 && !mark.hit) {
        mark.hit = true;
        spawnImpactAhead(world, 1.0, { kind: 'chop', weapon });
      }
    }

    if (show(slash, id === 'slash' && t > 0.27)) {
      tintSlash(mat.slash, palette);
      driveSlash(mat.slash, along(ARC.slash, sampleTrack(SLASH, t)), 0.66, ramp(t, 0.64, 1), ramp(t, 0.27, 0.32), clock);
      glow = ramp(t, 0.27, 0.46) * (1 - ramp(t, 0.62, 1));
      const angle = sampleTrack(SLASH, t) * RAD;
      lx = Math.sin(angle) * 1.5;
      ly = 0.9;
      lz = Math.cos(angle) * 1.5;
    }

    if (show(spin, id === 'spin' && t > 0.18)) {
      tintSlash(mat.spin, palette);
      // 人在转，刃在身前又多甩过去两百多度：尾巴按两样加起来的角度铺
      const swept = ramp(t, 0.18, 0.62) * 300;
      driveSlash(mat.spin, along(ARC.spin, sampleTrack(SPIN, t)), Math.max(0.04, swept / 540), ramp(t, 0.84, 1), ramp(t, 0.18, 0.24), clock);
      glow = ramp(t, 0.18, 0.4) * (1 - ramp(t, 0.82, 1));
      const angle = sampleTrack(SPIN, t) * RAD;
      lx = Math.sin(angle) * 1.4;
      ly = 0.9;
      lz = Math.cos(angle) * 1.4;
      if (t >= 0.3 && !mark.hit) {
        mark.hit = true;
        spawnImpactAhead(world, 0, { kind: 'gust', weapon });
      }
    }

    if (show(plunge, id === 'plunge' && t > 0.28)) {
      tintSlash(mat.plunge, palette);
      driveSlash(mat.plunge, along(ARC.plunge, sampleTrack(PLUNGE, t)), 0.7, ramp(t, 0.56, 0.98), ramp(t, 0.28, 0.33), clock);
      glow = ramp(t, 0.28, 0.5) * (1 - ramp(t, 0.6, 1));
      ly = 1.7 - 1.5 * ramp(t, 0.34, 0.5);
      lz = 1.0;
      // 还在半空就先不落地，等脚着地或者这一招快收完
      if (t >= 0.5 && !mark.hit && (!world.air || t >= 0.72)) {
        mark.hit = true;
        spawnImpactAhead(world, 0.95, { kind: 'slam', weapon });
      }
    }

    if (light.current) {
      light.current.color.copy(palette.tint);
      light.current.intensity = 2 + glow * 11;
      light.current.position.set(lx, ly, lz);
    }
  });

  return (
    <group ref={root} visible={false}>
      <mesh ref={lance} geometry={geo.lance} material={mat.lance} position={[0.08, 1.03, 0.45]} visible={false} />
      <mesh ref={puff} geometry={geo.puff} material={mat.puff} position={[0.08, 1.03, 1.75]} visible={false} />
      <mesh ref={cleave} geometry={geo.cleave} material={mat.cleave} position={[-0.03, PIVOT[0], PIVOT[1]]} visible={false} />
      <mesh ref={slash} geometry={geo.slash} material={mat.slash} position={[0, 0.88, 0]} rotation={[0, 0, -0.09]} visible={false} />
      <mesh ref={spin} geometry={geo.spin} material={mat.spin} position={[0, 0.9, 0]} rotation={[0, 0, -0.08]} visible={false} />
      <mesh ref={plunge} geometry={geo.plunge} material={mat.plunge} position={[-0.05, PIVOT[0], PIVOT[1]]} visible={false} />
      <FxLight ref={light} color="#fff4d2" intensity={0} distance={6} decay={2} />
    </group>
  );
}
