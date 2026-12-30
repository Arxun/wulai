import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { combat, world, debuffBursts } from '../stores/combatStore';
import { applyBuffTransparency } from '../skills/buff/buffSkillRuntime';
import { createIceSharedUniforms, createFrostCrystalMaterial, createFrostFloorMaterial, createUprightCrystalGeometry } from '../fx/glacialIceMaterials';

/**
 * 玩家中毒/冰封持续动效（纯画面零音效）：
 * 1) 冰封（移植自 GitHub MIT 开源冰川材质库 achrefelouafi/HandCastAbilityThreeJS 的冰晶/霜冻材质体系）：
 *    - 贴合人体轮廓的通透冰膜（菲涅尔冰蓝边缘 + 内部霜纹 + 冰面高光星点，透明可见冰中人物）；
 *    - 冻结瞬间霜线自下而上爬升包裹全身（uFreezeLine 前沿泛亮白霜），脚边簇生小冰晶破土冒出；
 *    - 脚下真冰面霜冻层（Voronoi 视差冰裂纹发光 + 霜羽边 + 冰晶微光闪烁 + 冻结前沿向外蔓延）；
 *    - 细小钻石冰星微光缓慢升散（取代旧版大尖锥与旋转灰壳）。
 * 2) 中毒：保留 Eteru 98002 循环瘴气流（懒加载，不污染内功原预设色）+ 双交叉反向毒瘴环 + 上升毒珠 + 命中毒雾爆发。
 * 注：DEBUFF_PRESET_IDS 与 ensureDebuffPresetTemplates 保留导出供预设注册与兼容测试。
 */

export const DEBUFF_PRESET_IDS = { freeze: 98001, poison: 98002 };

/**
 * 把两个 debuff preset 克隆注册到 eteruBuffs 模块的 PRESETS（只写新高位 key，绝不覆盖原有内功 key）。
 * 返回实际使用的 id 映射。抽成纯函数便于 Node 测试隔离性。
 */
export function ensureDebuffPresetTemplates(moduleObj) {
  if (!moduleObj || !moduleObj.PRESETS) throw new Error('eteruBuffs module missing PRESETS');
  const P = moduleObj.PRESETS;
  if (!P[98001]) {
    const src = P[828] || {};
    P[98001] = {
      ...src,
      id: 98001,
      seed: 98001,
      short: 'Debuff · Frostbound Shell',
      name: 'Cold azure frost shell encasing the wearer.',
      colors: ['#0d5c8c', '#38ccff', '#ecfcff'],
      loop: true,
      repeat: true,
    };
  }
  if (!P[98002]) {
    const src = P[920] || {};
    P[98002] = {
      ...src,
      id: 98002,
      seed: 98002,
      short: 'Debuff · Venom Rising Mist',
      name: 'Sickly emerald venom miasma rising from the ground around the victim.',
      colors: ['#164f14', '#52e02e', '#d8ff75'],
      loop: true,
      repeat: true,
    };
  }
  return DEBUFF_PRESET_IDS;
}

const BURST_POOL = 64;
const ORBIT_BEADS = 10;
const _dummy = new THREE.Object3D();
const _axisY = new THREE.Vector3(0, 1, 0);
const _qTilt = new THREE.Quaternion();
const _qRot = new THREE.Quaternion();

// 脚边 5 簇小冰晶的固定摆放（半径、方位角、外倾角、宽高缩放）
const BASE_CRYSTALS = [
  { r: 0.42, ang: 0.55, lean: 0.34, sx: 0.13, sy: 0.58, yaw: 0.2 },
  { r: 0.46, ang: 1.65, lean: 0.28, sx: 0.11, sy: 0.46, yaw: 1.1 },
  { r: 0.40, ang: 2.85, lean: 0.36, sx: 0.14, sy: 0.68, yaw: 2.4 },
  { r: 0.45, ang: 4.10, lean: 0.26, sx: 0.10, sy: 0.42, yaw: 0.7 },
  { r: 0.41, ang: 5.15, lean: 0.32, sx: 0.12, sy: 0.52, yaw: 1.9 },
];

export default function PlayerDebuffVisuals() {
  const iceFilmRef = useRef(null);
  const baseCrystalRef = useRef(null);
  const frostFloorRef = useRef(null);
  const frostMotesRef = useRef(null);
  const poisonRingARef = useRef(null);
  const poisonRingBRef = useRef(null);
  const poisonBurstRef = useRef(null);
  const orbitBeadRef = useRef(null);

  const freezeT = useRef(9);
  const wasFrozen = useRef(false);

  // Eteru 内功同款循环动效实例（仅切换状态时增删并触发一次 React 挂载/卸载，平时每帧只改 position/update，不 setState）
  const [auras, setAuras] = useState({ freeze: null, poison: null });
  const auraRefs = useRef({ freeze: null, poison: null });
  const auraTime = useRef({ freeze: 0, poison: 0 });
  const modRef = useRef(null);
  const aliveRef = useRef(true);

  const startLoadRef = useRef(null);
  useEffect(() => {
    aliveRef.current = true;
    let cancelled = false;
    let started = false;
    startLoadRef.current = () => {
      if (started || cancelled) return;
      started = true;
      import('../skills/buff/eteruBuffs')
        .then((m) => {
          if (cancelled || !aliveRef.current) return;
          ensureDebuffPresetTemplates(m);
          modRef.current = m;
          // 模块晚于 buff 生效到达时立即补齐当前已生效的光环
          syncAurasRef.current?.();
        })
        .catch((err) => console.warn('[debuff] 循环特效包加载失败，环绕几何动效仍生效', err));
    };
    return () => {
      cancelled = true;
      aliveRef.current = false;
      for (const key of ['freeze', 'poison']) {
        const rec = auraRefs.current[key];
        if (rec) { try { rec.fx.dispose?.(); } catch { /* 忽略 */ } }
        auraRefs.current[key] = null;
      }
    };
    startLoadRef.current = null;
  }, []);

  const syncAuras = () => {
    const m = modRef.current;
    if (!m) return;
    const want = {
      freeze: false, // 冰封改由下方 GitHub 移植通透冰膜/冰面材质承担，不再叠 Eteru 灰壳
      poison: (combat.poison || 0) > 0 && !combat.dead,
    };
    let changed = false;
    for (const key of ['freeze', 'poison']) {
      const cur = auraRefs.current[key];
      if (!want[key] && cur) {
        try { cur.fx.dispose?.(); } catch { /* 忽略 */ }
        auraRefs.current[key] = null;
        changed = true;
      } else if (want[key] && !cur) {
        try {
          const isFreeze = key === 'freeze';
          const presetId = isFreeze ? DEBUFF_PRESET_IDS.freeze : DEBUFF_PRESET_IDS.poison;
          const scale = isFreeze ? 0.42 : 0.52;
          const alpha = isFreeze ? 0.4 : 0.46;
          const fx = m.createEffectById(presetId, { lod: 1, settings: { style: 'cinematic', lod: 1 } });
          fx.group.visible = true;
          fx.group.scale.setScalar(scale);
          applyBuffTransparency(fx.group, alpha);
          fx.group.position.set(world.x, world.y + (isFreeze ? 0.36 : 0.05), world.z);
          auraTime.current[key] = 0;
          auraRefs.current[key] = { fx, offsetY: isFreeze ? 0.36 : 0.05, dur: fx.duration || 2.4 };
          changed = true;
        } catch (err) {
          console.warn('[debuff] 创建 Eteru 光环失败', key, err);
        }
      }
    }
    if (changed) {
      setAuras({
        freeze: auraRefs.current.freeze ? auraRefs.current.freeze.fx.group : null,
        poison: auraRefs.current.poison ? auraRefs.current.poison.fx.group : null,
      });
    }
  };
  const syncAurasRef = useRef(syncAuras);
  syncAurasRef.current = syncAuras;

  const built = useMemo(() => {
    const shared = createIceSharedUniforms();
    // 人体轮廓平滑冰膜（LatheGeometry 圆润纺锤体轮廓，贴合人物身高不挡视线）
    const bodyPts = [
      [0.05, 0.02], [0.25, 0.08], [0.31, 0.38], [0.29, 0.72], [0.30, 0.96],
      [0.34, 1.22], [0.32, 1.42], [0.22, 1.55], [0.16, 1.67], [0.04, 1.78],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const filmGeo = new THREE.LatheGeometry(bodyPts, 40);
    filmGeo.computeVertexNormals();
    const filmMat = createFrostCrystalMaterial(shared, { opacity: 0.42, depthWrite: false, rim: 0.58, inclusions: 7.5, freezeLine: 3.0 });

    // 脚边簇生小冰晶
    const crystalGeo = createUprightCrystalGeometry({ sides: 6, jitter: 0.26, seed: 17 });
    const crystalMat = createFrostCrystalMaterial(shared, { opacity: 0.9, depthWrite: true, rim: 0.68, inclusions: 5.5, freezeLine: 3.0 });

    // 脚下霜冻冰面（Voronoi 发光冰裂 + 霜羽边）
    const floorGeo = new THREE.CircleGeometry(1, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = createFrostFloorMaterial(shared, { radius: 1.05, outer: 1.55, opacity: 0.74 });

    // 钻石星尘微光小冰粒
    const moteGeo = new THREE.OctahedronGeometry(0.02, 0);
    const moteMat = new THREE.MeshBasicMaterial({ color: '#e8fbff', transparent: true, opacity: 0.85, toneMapped: false });

    // 中毒材质（保持原有规格不变）
    const poisonRingGeoA = new THREE.TorusGeometry(0.82, 0.05, 8, 36);
    const poisonRingGeoB = new THREE.TorusGeometry(1.02, 0.042, 8, 36);
    const poisonRingMat = new THREE.MeshBasicMaterial({ color: '#7bf25d', transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false });
    const orbitBeadGeo = new THREE.IcosahedronGeometry(0.085, 0);
    const orbitBeadMat = new THREE.MeshBasicMaterial({ color: '#8bf54d', transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false });
    const poisonPuffGeo = new THREE.IcosahedronGeometry(0.3, 1);
    const poisonPuffMat = new THREE.MeshBasicMaterial({ color: '#79e66b', transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });

    return {
      shared, filmGeo, filmMat, crystalGeo, crystalMat, floorGeo, floorMat, moteGeo, moteMat,
      poisonRingGeoA, poisonRingGeoB, poisonRingMat, orbitBeadGeo, orbitBeadMat, poisonPuffGeo, poisonPuffMat,
    };
  }, []);

  useEffect(() => () => {
    for (const [k, v] of Object.entries(built)) {
      if (k === 'shared' && v?.uEnvMap?.value) continue; // 共享 env 纹理可复用，不销毁
      if (v && typeof v.dispose === 'function') v.dispose();
    }
  }, [built]);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const ref of [poisonBurstRef, orbitBeadRef, baseCrystalRef, frostMotesRef]) {
      const im = ref.current;
      if (!im) continue;
      for (let i = 0; i < 64; i++) im.setMatrixAt(i, m);
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false;
    }
  }, []);

  useFrame(({ clock }, dt) => {
    if (!modRef.current && (combat.frozen > 0 || combat.poison > 0)) startLoadRef.current?.();
    const step = world.paused ? 0 : Math.min(dt, 0.06);
    const t = clock.elapsedTime;
    const px = world.x, py = world.y, pz = world.z;

    // Eteru 内功同款光环开关与每帧驱动
    syncAurasRef.current();
    for (const key of ['freeze', 'poison']) {
      const rec = auraRefs.current[key];
      if (rec) {
        auraTime.current[key] += step;
        rec.fx.group.visible = !world.paused && (key === 'freeze' ? (combat.frozen || 0) > 0 : (combat.poison || 0) > 0) && !combat.dead;
        rec.fx.group.position.set(px, py + rec.offsetY, pz);
        rec.fx.update(auraTime.current[key] % rec.dur);
      }
    }

    // 冰封：霜线自下而上爬升 + 通透冰膜 + 脚边簇生冰晶 + 霜冻冰面 + 细冰星
    const onFreeze = (combat.frozen || 0) > 0 && !combat.dead;
    if (onFreeze && !wasFrozen.current) {
      freezeT.current = 0; // 刚被冻结：触发爬霜与冰面蔓延动画
    }
    wasFrozen.current = onFreeze;
    if (onFreeze) freezeT.current += step;
    const ft = freezeT.current;
    const climb = Math.min(1, ft / 0.36); // 0.36s 霜线从脚底爬到头顶
    const freezeLine = onFreeze ? 0.02 + climb * 2.1 : 3.0;
    built.shared.uTime.value = t;

    if (iceFilmRef.current) {
      iceFilmRef.current.visible = onFreeze;
      if (onFreeze) {
        iceFilmRef.current.position.set(px, py, pz);
        iceFilmRef.current.scale.set(1, 1, 0.88);
        built.filmMat.uniforms.uFreezeLine.value = freezeLine;
        built.filmMat.uniforms.uOpacity.value = 0.4 + Math.sin(t * 1.8) * 0.04;
      }
    }
    if (frostFloorRef.current) {
      frostFloorRef.current.visible = onFreeze;
      if (onFreeze) {
        frostFloorRef.current.position.set(px, py + 0.065, pz);
        frostFloorRef.current.rotation.set(0, t * 0.12, 0);
        const spread = 1.55 * Math.min(1, ft / 0.32);
        built.floorMat.uniforms.uFront.value = Math.max(0.04, spread);
      }
    }
    if (baseCrystalRef.current) {
      const im = baseCrystalRef.current;
      const growK = Math.max(0, Math.min(1, (ft - 0.06) / 0.3));
      const smoothGrow = growK * growK * (3 - 2 * growK);
      im.count = onFreeze ? BASE_CRYSTALS.length : 0;
      if (onFreeze) {
        for (let i = 0; i < BASE_CRYSTALS.length; i++) {
          const c = BASE_CRYSTALS[i];
          const bx = px + Math.cos(c.ang) * c.r;
          const bz = pz + Math.sin(c.ang) * c.r;
          _dummy.position.set(bx, py, bz);
          // 向外倾斜 20~35°（绕与径向垂直的水平轴倾斜）
          _qTilt.setFromAxisAngle(new THREE.Vector3(Math.sin(c.ang), 0, -Math.cos(c.ang)).normalize(), -c.lean);
          _qRot.setFromAxisAngle(_axisY, c.yaw);
          _dummy.quaternion.copy(_qTilt).multiply(_qRot);
          const sc = Math.max(0.001, smoothGrow);
          _dummy.scale.set(c.sx * sc, c.sy * sc, c.sx * sc);
          _dummy.updateMatrix();
          im.setMatrixAt(i, _dummy.matrix);
        }
      }
      im.instanceMatrix.needsUpdate = true;
    }
    if (frostMotesRef.current) {
      const im = frostMotesRef.current;
      im.count = onFreeze ? 26 : 0;
      if (onFreeze) {
        for (let i = 0; i < 26; i++) {
          const phase = (t * 0.28 + i / 26) % 1;
          const a = t * 0.7 + (i / 26) * Math.PI * 2;
          const r = 0.52 + (i % 3) * 0.16;
          const twinkle = Math.pow(Math.abs(Math.sin(t * 3.4 + i * 1.9)), 2);
          _dummy.position.set(px + Math.cos(a) * r, py + 0.12 + phase * 1.9, pz + Math.sin(a) * r);
          _dummy.rotation.set(t + i, a, 0);
          _dummy.scale.setScalar(Math.max(0.05, Math.sin(phase * Math.PI) * (0.35 + 0.85 * twinkle)));
          _dummy.updateMatrix();
          im.setMatrixAt(i, _dummy.matrix);
        }
      }
      im.instanceMatrix.needsUpdate = true;
    }

    // 中毒：双交叉环 + 上升毒珠
    const onPoison = (combat.poison || 0) > 0 && !combat.dead;
    if (poisonRingARef.current) {
      poisonRingARef.current.visible = onPoison;
      if (onPoison) {
        poisonRingARef.current.position.set(px, py + 0.75, pz);
        poisonRingARef.current.rotation.set(Math.PI / 2 + Math.sin(t * 2) * 0.3, t * 2.2, 0);
      }
    }
    if (poisonRingBRef.current) {
      poisonRingBRef.current.visible = onPoison;
      if (onPoison) {
        poisonRingBRef.current.position.set(px, py + 0.95, pz);
        poisonRingBRef.current.rotation.set(Math.PI / 2 + Math.cos(t * 1.7) * 0.35, -t * 1.8, 0);
      }
    }
    const beadsIm = orbitBeadRef.current;
    if (beadsIm) {
      let n = 0;
      if (onPoison) {
        for (let i = 0; i < ORBIT_BEADS; i++) {
          const phase = ((t * 0.55 + i / ORBIT_BEADS) % 1);
          const a = t * 2.6 + (i / ORBIT_BEADS) * Math.PI * 2;
          const r = 0.72 + Math.sin(phase * Math.PI) * 0.35;
          _dummy.position.set(px + Math.cos(a) * r, py + 0.15 + phase * 1.45, pz + Math.sin(a) * r);
          _dummy.rotation.set(0, a, 0);
          _dummy.scale.setScalar(Math.sin(phase * Math.PI) * 1.1 + 0.15);
          _dummy.updateMatrix();
          beadsIm.setMatrixAt(n++, _dummy.matrix);
        }
      }
      beadsIm.count = n;
      beadsIm.instanceMatrix.needsUpdate = true;
    }

    // 命中瞬间爆发推进与实例池
    for (let i = debuffBursts.length - 1; i >= 0; i--) {
      const b = debuffBursts[i];
      b.age += step;
      if (b.age > 0.68) debuffBursts.splice(i, 1);
    }
    let poiN = 0;
    const poiIm = poisonBurstRef.current;
    for (const b of debuffBursts) {
      if (b.kind !== 'poison') continue;
      const u = Math.min(1, b.age / 0.68);
      for (let k = 0; k < 10; k++) {
        if (poiN >= BURST_POOL || !poiIm) break;
        const ang = k * 2.39996 + b.id * 1.3;
        const spread = 0.35 + u * 2.4;
        _dummy.position.set(b.x + Math.cos(ang) * spread, b.y - 0.3 + u * 1.5 + (k % 3) * 0.18, b.z + Math.sin(ang) * spread);
        _dummy.rotation.set(0, ang, 0);
        _dummy.scale.setScalar(Math.max(0.001, (0.6 + u * 1.4) * (1 - u * 0.85)));
        _dummy.updateMatrix();
        poiIm.setMatrixAt(poiN++, _dummy.matrix);
      }
    }
    if (poiIm) {
      poiIm.count = poiN;
      poiIm.instanceMatrix.needsUpdate = true;
    }
  });



  return (
    <group name="player-debuff-visuals">
      {auras.freeze && <primitive key="aura-freeze" object={auras.freeze} />}
      {auras.poison && <primitive key="aura-poison" object={auras.poison} />}

      <mesh ref={iceFilmRef} visible={false} geometry={built.filmGeo} material={built.filmMat} castShadow={false} receiveShadow={false} renderOrder={4} />
      <mesh ref={frostFloorRef} visible={false} geometry={built.floorGeo} material={built.floorMat} castShadow={false} receiveShadow={false} renderOrder={3} />
      <instancedMesh ref={baseCrystalRef} args={[built.crystalGeo, built.crystalMat, 8]} frustumCulled={false} renderOrder={4} />
      <instancedMesh ref={frostMotesRef} args={[built.moteGeo, built.moteMat, 32]} frustumCulled={false} renderOrder={5} />
      <mesh ref={poisonRingARef} visible={false} geometry={built.poisonRingGeoA} material={built.poisonRingMat} castShadow={false} receiveShadow={false} renderOrder={4} />
      <mesh ref={poisonRingBRef} visible={false} geometry={built.poisonRingGeoB} material={built.poisonRingMat} castShadow={false} receiveShadow={false} renderOrder={4} />
      <instancedMesh ref={orbitBeadRef} args={[built.orbitBeadGeo, built.orbitBeadMat, 64]} frustumCulled={false} renderOrder={4} />
      <instancedMesh ref={poisonBurstRef} args={[built.poisonPuffGeo, built.poisonPuffMat, 64]} frustumCulled={false} renderOrder={4} />
    </group>
  );
}
