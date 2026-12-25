import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { FxLight } from '../../fx/FxLight';
import {
  getLordTarget, lord, readLordTelegraph,
} from '../../story/bloodseaBoss';
import { terrainHeight } from './heightfield';

/**
 * 「血海魔主」战斗可视反馈（挂在 ch8-bloodsea 懒加载分包内）：
 * - 潮浪引子：北面卷向小武的暗红潮浪与劈散后的水雾环；
 * - 招式预警：圆（潮震重砸）、宽扇（横扫）、窄扇（潮息喷吐）、前向条（重劈/潮索/冲撞）——外圈半透明红区 + 内圈进度填充；
 * - 出手反馈：砸地扩散潮波环、潮索血线闪、扇形潮息喷柱、Boss 脚下常驻 FxLight 潮光。
 * 全部网格与几何 useMemo 预建，useFrame 只改 position/rotation/scale/visible 与材质 uniform opacity，
 * 不分配新对象、不重建几何、不切换 shader 变体。
 */

const teleScratch = {
  active: false, kind: '', x: 0, z: 0, yaw: 0, r: 0, len: 0, halfW: 0, halfAngle: 0, progress: 0,
};

function flatCircle() {
  return new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
}
function flatSector(halfAngle) {
  // 本地正前方为 +Z：在 XY 平面取以 -PI/2 为中心的扇形，旋转 -PI/2 后落到 XZ 平面的 +Z 方向
  return new THREE.CircleGeometry(1, 36, -Math.PI / 2 - halfAngle, halfAngle * 2).rotateX(-Math.PI / 2);
}
function flatStrip() {
  // 沿本地 +Z 从 0 伸到 1、宽 1 的条带
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  g.translate(0, 0, 0.5);
  return g;
}

export default function BloodseaLordFx() {
  const geos = useMemo(() => ({
    circle: flatCircle(),
    sectorWide: flatSector(Math.PI * 0.52), // combo2 halfAngle
    sectorCone: flatSector(Math.PI * 0.215), // spray halfAngle
    strip: flatStrip(),
    waveWall: new THREE.CylinderGeometry(4.2, 4.8, 2.7, 28, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
    ring: new THREE.RingGeometry(0.82, 1.0, 48).rotateX(-Math.PI / 2),
    lashBox: new THREE.BoxGeometry(1, 1, 1),
    breathCone: (() => {
      // 沿 +Z 喷射的张开的圆锥薄壳（从嘴部向前喷）
      const g = new THREE.CylinderGeometry(0.45, 3.1, 10.5, 24, 1, true);
      g.rotateX(Math.PI / 2);
      g.translate(0, 0, 5.25);
      return g;
    })(),
  }), []);

  const mats = useMemo(() => ({
    outer: new THREE.MeshBasicMaterial({ color: '#ff1e36', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: true }),
    inner: new THREE.MeshBasicMaterial({ color: '#ff4458', transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide, fog: true }),
    wave: new THREE.MeshBasicMaterial({ color: '#7c0d1d', transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide, fog: true }),
    sprayRing: new THREE.MeshBasicMaterial({ color: '#d8243a', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, fog: true }),
    shock: new THREE.MeshBasicMaterial({ color: '#ff3a4e', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, fog: true }),
    lash: new THREE.MeshBasicMaterial({ color: '#ff4d62', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, fog: true }),
    breath: new THREE.MeshBasicMaterial({ color: '#b8162b', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, fog: true }),
  }), []);

  // 4 类预警外圈 + 内圈 mesh 引用
  const circleOuter = useRef(), circleInner = useRef();
  const wideOuter = useRef(), wideInner = useRef();
  const coneOuter = useRef(), coneInner = useRef();
  const stripOuter = useRef(), stripInner = useRef();
  const waveRef = useRef(), splashRingRef = useRef();
  const shockRef = useRef(), lashRef = useRef(), breathRef = useRef();
  const auraGroup = useRef();

  useFrame(() => {
    // 0) 清理全部预警显示标记，随后只打开当前招式需要的那一组
    const pairs = [
      [circleOuter, circleInner], [wideOuter, wideInner], [coneOuter, coneInner], [stripOuter, stripInner],
    ];
    for (const [o, i] of pairs) {
      if (o.current) o.current.visible = false;
      if (i.current) i.current.visible = false;
    }

    const t = readLordTelegraph(teleScratch);
    if (t.active) {
      const y = terrainHeight(t.x, t.z) + 0.15;
      let oRef = null, iRef = null;
      if (t.kind === 'circle') {
        oRef = circleOuter; iRef = circleInner;
        const sO = Math.max(0.1, t.r);
        oRef.current?.scale.set(sO, 1, sO);
        iRef.current?.scale.set(sO * t.progress, 1, sO * t.progress);
        if (oRef.current) { oRef.current.position.set(t.x, y, t.z); oRef.current.rotation.y = t.yaw; }
        if (iRef.current) { iRef.current.position.set(t.x, y + 0.02, t.z); iRef.current.rotation.y = t.yaw; }
      } else if (t.kind === 'sector') {
        const isWide = t.halfAngle > 0.8;
        oRef = isWide ? wideOuter : coneOuter;
        iRef = isWide ? wideInner : coneInner;
        const sO = Math.max(0.1, t.r);
        oRef.current?.scale.set(sO, 1, sO);
        iRef.current?.scale.set(sO * t.progress, 1, sO * t.progress);
        if (oRef.current) { oRef.current.position.set(t.x, y, t.z); oRef.current.rotation.y = t.yaw; }
        if (iRef.current) { iRef.current.position.set(t.x, y + 0.02, t.z); iRef.current.rotation.y = t.yaw; }
      } else {
        // rect / lane 共用条带
        oRef = stripOuter; iRef = stripInner;
        const w = Math.max(0.2, t.halfW * 2);
        const l = Math.max(0.2, t.len);
        oRef.current?.scale.set(w, 1, l);
        iRef.current?.scale.set(w, 1, l * t.progress);
        if (oRef.current) { oRef.current.position.set(t.x, y, t.z); oRef.current.rotation.y = t.yaw; }
        if (iRef.current) { iRef.current.position.set(t.x, y + 0.02, t.z); iRef.current.rotation.y = t.yaw; }
      }
      if (oRef?.current) oRef.current.visible = true;
      if (iRef?.current) iRef.current.visible = true;
    }

    // 1) 引子潮浪与水雾环
    if (waveRef.current) {
      const w = lord.wave;
      waveRef.current.visible = Boolean(w.on && w.alpha > 0.01);
      if (waveRef.current.visible) {
        waveRef.current.position.set(w.x, 0.15 + w.alpha * 1.05, w.z);
        // 圆柱开口弧段朝向来浪方向（圆柱默认局部 +Z 为 theta 起始侧，微调使弧壁横挡在玩家面前）
        waveRef.current.rotation.y = Math.atan2(w.dirX, w.dirZ) + Math.PI;
        waveRef.current.scale.set(w.r / 4.4, Math.max(0.2, w.alpha), w.r / 4.4);
      }
    }
    if (splashRingRef.current) {
      const w = lord.wave;
      const show = w.burst > 0 && w.burst < 1;
      splashRingRef.current.visible = show;
      if (show) {
        splashRingRef.current.position.set(w.x, 0.35, w.z);
        const s = w.r + w.burst * 4.0;
        splashRingRef.current.scale.set(s, 1, s);
      }
    }

    // 2) 砸地冲击波环
    if (shockRef.current) {
      const st = lord.fx.shockT;
      shockRef.current.visible = st > 0;
      if (st > 0) {
        const p = 1 - st / 0.75;
        const s = 1.2 + p * 6.8;
        shockRef.current.position.set(lord.fx.shockX, terrainHeight(lord.fx.shockX, lord.fx.shockZ) + 0.22, lord.fx.shockZ);
        shockRef.current.scale.set(s, 1, s);
        mats.shock.opacity = Math.max(0, (1 - p) * 0.85);
      }
    }

    // 3) 潮索血线（沿锁定方向伸出的亮红潮索残影）
    if (lashRef.current) {
      const lt = lord.fx.lashT;
      lashRef.current.visible = lt > 0;
      if (lt > 0) {
        const len = 14.5;
        lashRef.current.position.set(lord.fx.lashX, terrainHeight(lord.fx.lashX, lord.fx.lashZ) + 1.1, lord.fx.lashZ);
        lashRef.current.rotation.y = lord.fx.lashYaw;
        lashRef.current.scale.set(0.42, 0.42, len);
        // 把盒中心推到前方一半距离
        lashRef.current.translateZ(len * 0.5);
        mats.lash.opacity = (lt / 0.28) * 0.85;
      }
    }

    // 4) 扇形潮息喷柱（从 Boss 口部沿面朝方向喷出的暗红潮雾锥）
    if (breathRef.current) {
      const m = getLordTarget();
      const on = lord.fx.breathT > 0 && m && m.spawned;
      breathRef.current.visible = Boolean(on);
      if (on) {
        breathRef.current.position.set(m.x, m.y + 2.7, m.z);
        breathRef.current.rotation.set(0.12, m.yaw, 0);
        breathRef.current.scale.setScalar(1);
        mats.breath.opacity = Math.min(0.46, lord.fx.breathT * 1.4);
      }
    }

    // 5) Boss 潮光（常驻 FxLight 池）：登场后跟随 Boss，消散后隐藏
    if (auraGroup.current) {
      const m = getLordTarget();
      const show = Boolean(m && m.spawned && !m.dissolved);
      auraGroup.current.visible = show;
      if (show) auraGroup.current.position.set(m.x, m.y, m.z);
    }
  });

  return (
    <group>
      <mesh ref={circleOuter} geometry={geos.circle} material={mats.outer} visible={false} renderOrder={4} />
      <mesh ref={circleInner} geometry={geos.circle} material={mats.inner} visible={false} renderOrder={5} />
      <mesh ref={wideOuter} geometry={geos.sectorWide} material={mats.outer} visible={false} renderOrder={4} />
      <mesh ref={wideInner} geometry={geos.sectorWide} material={mats.inner} visible={false} renderOrder={5} />
      <mesh ref={coneOuter} geometry={geos.sectorCone} material={mats.outer} visible={false} renderOrder={4} />
      <mesh ref={coneInner} geometry={geos.sectorCone} material={mats.inner} visible={false} renderOrder={5} />
      <mesh ref={stripOuter} geometry={geos.strip} material={mats.outer} visible={false} renderOrder={4} />
      <mesh ref={stripInner} geometry={geos.strip} material={mats.inner} visible={false} renderOrder={5} />

      <mesh ref={waveRef} geometry={geos.waveWall} material={mats.wave} visible={false} renderOrder={3} />
      <mesh ref={splashRingRef} geometry={geos.ring} material={mats.sprayRing} visible={false} renderOrder={5} />
      <mesh ref={shockRef} geometry={geos.ring} material={mats.shock} visible={false} renderOrder={6} />
      <mesh ref={lashRef} geometry={geos.lashBox} material={mats.lash} visible={false} renderOrder={6} />
      <mesh ref={breathRef} geometry={geos.breathCone} material={mats.breath} visible={false} renderOrder={6} />

      <group ref={auraGroup} visible={false}>
        <FxLight color="#d61f35" intensity={2.4} distance={14} decay={2} position={[0, 2.8, 0]} />
      </group>
    </group>
  );
}
