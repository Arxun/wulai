/**
 * 第九程门前「双局定命」Boss 战场景导演、3D 预警与纯 DOM 战斗 HUD（仅挂在 ch9-pine/Scene.jsx 懒加载分包内）。
 * - 绑定 ch9-pine layout 里的隐藏 Boss/雷钉/阴潮小怪实体给 ch9BossRuntime；
 * - 玩家 HP 归零由 runtime 进入 defeatChoice（外层留 1 血、dead 置位防战败菜单期间偷砍 Boss），弹「认命/再战/退出」；
 * - 不往 GameHud.jsx 写代码、不加音效、不用原生 pointLight。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { story } from '../story/storyStore';
import { combat } from '../stores/combatStore';
import { battleSay, clearBattleSay } from '../stores/battleSayStore';
import { setAttackRestraint } from '../skills';
import { FxLight } from '../fx/FxLight';
import { getMonsterPack } from '../monsters/pack';
import { loadMonsterRig } from '../monsters/monsterRig';
import { registerCh9BossBridge, resetCh9BossBridge, setCh9BossFightActiveFlag } from '../story/ch9BossBridge';
import * as rt from '../story/ch9BossRuntime';
import { terrainHeight } from './ch9-pine/heightfield';

// 预生成单位扇形几何（local XZ 平面，方向朝 +Z，与 telegraphHits 的 yaw 约定 atan2(dx,dz) 完全一致）
function makeSectorGeo() {
  const positions = new Float32Array(32 * 9);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 80);
  return g;
}

function makeRingGeo() {
  const positions = new Float32Array(48 * 6 * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 80);
  return g;
}

function writeRingPositions(geo, rInner, rOuter) {
  const attr = geo.getAttribute('position');
  const arr = attr.array;
  const segs = arr.length / 18;
  const ri = Math.max(0.05, rInner || 0.05);
  const ro = Math.max(ri + 0.05, rOuter || 1);
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const o = i * 18;
    arr[o] = c0 * ri; arr[o + 1] = 0; arr[o + 2] = s0 * ri;
    arr[o + 3] = c0 * ro; arr[o + 4] = 0; arr[o + 5] = s0 * ro;
    arr[o + 6] = c1 * ro; arr[o + 7] = 0; arr[o + 8] = s1 * ro;
    arr[o + 9] = c0 * ri; arr[o + 10] = 0; arr[o + 11] = s0 * ri;
    arr[o + 12] = c1 * ro; arr[o + 13] = 0; arr[o + 14] = s1 * ro;
    arr[o + 15] = c1 * ri; arr[o + 16] = 0; arr[o + 17] = s1 * ri;
  }
  attr.needsUpdate = true;
}

function writeSectorPositions(geo, halfAngle, r) {
  const attr = geo.getAttribute('position');
  const arr = attr.array;
  const segs = arr.length / 9;
  const ox = 0, oz = 0;
  for (let i = 0; i < segs; i++) {
    const a0 = -halfAngle + (2 * halfAngle * i) / segs;
    const a1 = -halfAngle + (2 * halfAngle * (i + 1)) / segs;
    const o = i * 9;
    arr[o] = ox; arr[o + 1] = 0; arr[o + 2] = oz;
    arr[o + 3] = Math.sin(a0) * r; arr[o + 4] = 0; arr[o + 5] = Math.cos(a0) * r;
    arr[o + 6] = Math.sin(a1) * r; arr[o + 7] = 0; arr[o + 8] = Math.cos(a1) * r;
  }
  attr.needsUpdate = true;
}

function PinCrystal({ index }) {
  const g = useRef();
  const body = useRef();
  useFrame(({ clock }) => {
    if (!g.current || !body.current) return;
    const pin = rt.ch9BossState.pins[index];
    const pack = getMonsterPack();
    const pt = pack.find((m) => m.id === 9411 + index);
    const alive = pin.alive || (pt && pt.spawned && !pt.dissolved && !pt.dead);
    g.current.visible = Boolean(alive);
    if (!alive || !pt) return;
    const x = pt.x, z = pt.z;
    g.current.position.set(x, terrainHeight(x, z), z);
    const ratio = Math.max(0.2, (pin.hp || pt.hp || 3600) / 3600);
    body.current.scale.set(1, 0.55 + 0.45 * ratio, 1);
    body.current.rotation.y = clock.elapsedTime * 0.35 + index;
  });
  return (
    <group ref={g} visible={false}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.75, 0.9, 0.24, 8]} />
        <meshStandardMaterial color="#4b5668" roughness={0.65} />
      </mesh>
      <group ref={body}>
        <mesh position={[0, 1.3, 0]}>
          <cylinderGeometry args={[0.36, 0.52, 2.1, 6]} />
          <meshStandardMaterial color="#e6f0ff" emissive="#7fb8ff" emissiveIntensity={0.32} roughness={0.32} metalness={0.1} />
        </mesh>
        <mesh position={[0, 2.55, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.36, 0.6, 6]} />
          <meshStandardMaterial color="#f2f7ff" emissive="#9ad4ff" emissiveIntensity={0.45} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.28, 0]}>
          <cylinderGeometry args={[0.56, 0.56, 0.12, 6]} />
          <meshStandardMaterial color="#d8b25c" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

export default function Ch9BossBattle() {
  const sectorGeoTemplate = useMemo(() => makeSectorGeo(), []);
  const ringGeoTemplate = useMemo(() => makeRingGeo(), []);
  const teleRefs = useRef([]);
  const fieldRefs = useRef([]);
  const safeRefs = useRef([]);
  const pulseRefs = useRef([]);
  const channelRef = useRef();
  const bindGroupRef = useRef();
  const bindInnerRef = useRef();
  const assistFlyRefs = useRef([]);
  const assistBurstRefs = useRef([]);
  const assistFxRef = useRef(Array.from({ length: 6 }, () => ({ on: false, kind: 'sword', t: 0, dur: 1.3, fromX: 0, fromZ: 0, bx: 0, bz: 0, color: '#9ff0c8' })));

  useEffect(() => {
    // 注册运行时到懒加载桥（chapter9 表态菜单的 startCh9BossBattle 立即同步可用）
    registerCh9BossBridge(rt);
    // 挂载即预热两只本尊 Boss 的 GLB（loadMonsterRig 内部按 kind 缓存去重），避免首次开打还在等整包 Promise.all
    loadMonsterRig('thresholdSovereign').catch((e) => console.warn('[ch9-boss] 预热魔尊模型失败', e));
    loadMonsterRig('thunderAvatar').catch((e) => console.warn('[ch9-boss] 预热雷尊模型失败', e));
    const unsubAssist = rt.onCh9BossEvent((evName, data) => {
      if (evName !== 'assist' || !data) return;
      const pool = assistFxRef.current;
      const slot = pool.find((s) => !s.on) || pool[0];
      slot.on = true; slot.kind = data.effect || 'sword'; slot.t = 0; slot.dur = 1.25;
      slot.fromX = data.fromX; slot.fromZ = data.fromZ; slot.bx = data.bx; slot.bz = data.bz;
      slot.color = data.color || '#9ff0c8';
      // 助战角色台词改走底部非阻塞窄字幕（原左下「侠义助战」气泡已移除，不压摇杆不挡画面）
      if (data.line) {
        battleSay(data.who || '', data.line, {
          priority: 2,
          duration: 4.2,
          key: `ch9-assist-${data.id ?? `${data.who}-${data.line}`}`,
          blocked: Boolean(story.talkId) || combat.dead,
        });
      }
    });
    setAttackRestraint(() => {
      const s = rt.ch9BossState.stage;
      return s === 'intro' || s === 'defeatChoice' || s === 'victory';
    });
    return () => {
      unsubAssist();
      clearBattleSay();
      setCh9BossFightActiveFlag(false);
      setAttackRestraint(null);
      resetCh9BossBridge(); // 内部已隐藏 targetM 并清空引用
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const host = document.createElement('div');
    host.id = 'ch9-boss-hud-host';
    // 挂进游戏显示容器（移动端在 MobileViewRotator 旋转框内），使 HUD 与摇杆/技能/对话框同坐标系
    const parent = document.querySelector('.mobile-game-frame') || document.querySelector('.page .frame') || document.body;
    const inFrame = parent !== document.body;
    Object.assign(host.style, {
      position: inFrame ? 'absolute' : 'fixed',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '45',
      overflow: 'hidden',
    });
    parent.appendChild(host);
    const root = createRoot(host);
    // 血条只画常态细条/出招吟唱/雷钉/紧急状态；助战预告原文带实时血量百分比会导致计时不断重置常挂，已彻底移出血条
    const renderNow = () => {
      const h = rt.readCh9BossHud();
      root.render(<Ch9BossHudView hud={h} posMode={inFrame ? 'absolute' : 'fixed'} />);
    };
    renderNow();
    const id = setInterval(renderNow, 60);
    return () => {
      clearInterval(id);
      // 延迟卸载避免 React 18 在 commit 中同步 unmount 警告
      setTimeout(() => { root.unmount(); host.remove(); }, 0);
    };
  }, []);

  useFrame((_, dtRaw) => {
    const st0 = rt.ch9BossState;
    setCh9BossFightActiveFlag(st0.stage !== 'idle' && st0.stage !== 'done');
    const pack = getMonsterPack();
    const dt = Math.min(dtRaw, 0.1);
    let boss1 = null, boss2 = null;
    const pins = [], adds = [];
    for (const m of pack) {
      if (m.kind === 'thresholdSovereign') boss1 = m;
      else if (m.kind === 'thunderAvatar') boss2 = m;
      else if (m.bossAi === 'ch9Pin') pins.push(m);
      else if (m.bossAi === 'ch9Add') adds.push(m);
    }
    pins.sort((a, b) => a.id - b.id);
    adds.sort((a, b) => a.id - b.id);
    const st = rt.ch9BossState;
    const activeTarget = st.index === 2 ? boss2 : st.index === 1 ? boss1 : null;
    if (activeTarget && pack.length > 0) {
      rt.setBossTargets({ boss: activeTarget, pins, adds });
    }
    // 未上场的那位 Boss 确保隐藏不可砍
    for (const b of [boss1, boss2]) {
      if (!b) continue;
      const isCurrent = b === activeTarget && st.stage !== 'idle' && st.stage !== 'done';
      if (!isCurrent && b.spawned && !b.dissolved) {
        b.spawned = false;
        b.dead = true;
        b.dissolved = true;
      }
    }

    rt.tickCh9Boss(dt, {
      paused: Boolean(story.talkId) && st.stage !== 'defeatChoice',
    });

    const { telegraphs, fields, safeZones, pulses } = rt.readCh9BossPools();

    // 预警图形
    for (let i = 0; i < teleRefs.current.length; i++) {
      const grp = teleRefs.current[i];
      if (!grp) continue;
      const p = telegraphs[i];
      if (!p || !p.on) { grp.visible = false; continue; }
      grp.visible = true;
      const y = terrainHeight(p.x, p.z) + 0.06;
      grp.position.set(p.x, y, p.z);
      grp.rotation.set(0, p.kind === 'lane' || p.kind === 'sector' ? p.yaw : 0, 0);
      const cCircle = grp.children[0], cRing = grp.children[1], cSec = grp.children[2], cLane = grp.children[3];
      cCircle.visible = p.kind === 'circle';
      cRing.visible = p.kind === 'ring';
      cSec.visible = p.kind === 'sector';
      cLane.visible = p.kind === 'lane';
      const prog = p.fired ? 1 : Math.min(1, p.t / Math.max(p.delay, 0.05));
      const alpha = p.fired ? Math.max(0, (p.fadeLeft / p.fadeDur) * 0.55) : (0.2 + prog * 0.32);
      const mats = [cCircle.material, cRing.material, cSec.material, cLane.material];
      for (const m of mats) { m.opacity = alpha; m.color.set(p.color); }
      cCircle.scale.set(p.r, p.r, 1);
      writeRingPositions(cRing.geometry, p.rInner || p.r * 0.8, p.r || 1);
      // 扇形每帧写顶点（16~24 段足够，零分配数组就地覆写）
      writeSectorPositions(cSec.geometry, p.halfAngle || Math.PI * 0.3, p.r || 6);
      cLane.position.set(0, 0, (p.len || 10) * 0.5);
      cLane.scale.set((p.halfW || 1) * 2, p.len || 10, 1);
    }

    // 持续领域
    for (let i = 0; i < fieldRefs.current.length; i++) {
      const m = fieldRefs.current[i];
      if (!m) continue;
      const f = fields[i];
      if (!f || !f.on) { m.visible = false; continue; }
      m.visible = true;
      m.position.set(f.x, terrainHeight(f.x, f.z) + 0.05, f.z);
      m.scale.set(f.r, f.r, 1);
      m.material.color.set(f.color);
      m.material.opacity = 0.26 + Math.sin(performance.now() * 0.01) * 0.06;
    }

    // 安全光罩（灯罩/雷盾）
    for (let i = 0; i < safeRefs.current.length; i++) {
      const grp = safeRefs.current[i];
      if (!grp) continue;
      const s = safeZones[i];
      if (!s || !s.on) { grp.visible = false; continue; }
      grp.visible = true;
      grp.position.set(s.x, terrainHeight(s.x, s.z), s.z);
      const isShield = s.kind === 'shield';
      const activeColor = isShield ? '#8ef6ff' : '#ffe08a';
      const dimColor = '#4d5a6a';
      const ring = grp.children[0], dome = grp.children[1], orb = grp.children[2];
      ring.scale.set(s.r, s.r, 1);
      dome.scale.set(s.r, 1, s.r);
      ring.material.color.set(s.active ? activeColor : dimColor);
      dome.material.color.set(s.active ? activeColor : dimColor);
      orb.material.color.set(s.active ? activeColor : dimColor);
      ring.material.opacity = s.active ? 0.92 : 0.4;
      dome.material.opacity = s.active ? 0.22 : 0.04;
      orb.material.opacity = s.active ? 0.95 : 0.3;
    }

    // 爆发光环
    for (let i = 0; i < pulseRefs.current.length; i++) {
      const m = pulseRefs.current[i];
      if (!m) continue;
      const p = pulses[i];
      if (!p || !p.on) { m.visible = false; continue; }
      m.visible = true;
      const u = Math.min(1, p.t / p.dur);
      m.position.set(p.x, terrainHeight(p.x, p.z) + 0.1, p.z);
      const s = Math.max(0.2, u * p.r);
      m.scale.set(s, s, 1);
      m.material.color.set(p.color);
      m.material.opacity = (1 - u) * 0.65;
    }

    // 助战飞行剑气/金丸与命中爆环（池化更新，不分配对象）
    const poolFx = assistFxRef.current;
    for (let i = 0; i < assistFlyRefs.current.length; i++) {
      const fly = assistFlyRefs.current[i];
      const burst = assistBurstRefs.current[i];
      const fx = poolFx[i];
      if (!fx || !fly || !burst) continue;
      if (!fx.on) { fly.visible = false; burst.visible = false; continue; }
      fx.t += dt;
      if (fx.t >= fx.dur) {
        fx.on = false; fly.visible = false; burst.visible = false;
        continue;
      }
      const travelT = 0.42;
      if (fx.t < travelT) {
        fly.visible = true; burst.visible = false;
        const u = fx.t / travelT;
        const x = fx.fromX + (fx.bx - fx.fromX) * u;
        const z = fx.fromZ + (fx.bz - fx.fromZ) * u;
        const y = terrainHeight(fx.bx, fx.bz) + 1.5 + Math.sin(u * Math.PI) * 2.2;
        fly.position.set(x, y, z);
        fly.rotation.z += dt * 18;
        fly.rotation.y = Math.atan2(fx.bx - fx.fromX, fx.bz - fx.fromZ);
        const s = fx.kind === 'seal' ? 0.45 : 0.95;
        fly.scale.set(s, s, s);
      } else {
        fly.visible = false; burst.visible = true;
        const u = Math.min(1, (fx.t - travelT) / (fx.dur - travelT));
        const by = terrainHeight(fx.bx, fx.bz) + 2.0;
        burst.position.set(fx.bx, by, fx.bz);
        const s = (0.6 + u * 3.6) * (fx.kind === 'seal' ? 0.9 : 1.15);
        burst.scale.set(s, s, s);
        burst.children[0].material.opacity = (1 - u) * 0.9;
        burst.children[1].material.opacity = (1 - u) * 0.85;
        burst.children[2].material.opacity = (1 - u) * 0.85;
      }
    }

    // 青芜定身法阵：freezeT 持续期间一直围绕 Boss 展示
    if (bindGroupRef.current) {
      const on = st.stage === 'fight' && st.freezeT > 0;
      bindGroupRef.current.visible = on;
      if (on) {
        const bx = st.x, bz = st.z;
        bindGroupRef.current.position.set(bx, terrainHeight(bx, bz) + 0.08, bz);
        const tNow = performance.now() * 0.001;
        bindGroupRef.current.children[0].rotation.z = tNow * 1.8;
        bindGroupRef.current.rotation.y = tNow * 0.9;
        if (bindInnerRef.current) bindInnerRef.current.rotation.z = -tNow * 3.0;
        const alpha = 0.65 + Math.sin(tNow * 14) * 0.2;
        bindGroupRef.current.children[0].material.opacity = alpha;
      }
    }

    // Boss 吟唱脚底法环
    if (channelRef.current) {
      const on = st.stage === 'fight' && Boolean(st.skillName);
      channelRef.current.visible = on;
      if (on) {
        const tNow = performance.now() * 0.001;
        channelRef.current.position.set(st.x, terrainHeight(st.x, st.z) + 0.08, st.z);
        const r = (st.index === 2 ? 3.6 : 2.8) + Math.sin(tNow * 9) * 0.2;
        channelRef.current.scale.set(r, r, 1);
        channelRef.current.material.color.set(st.freezeT > 0 ? '#6ef4ff' : (st.index === 2 ? '#6fd8ff' : '#b03a78'));
        channelRef.current.material.opacity = 0.55;
      }
    }
  });

  return (
    <group>
      {/* 技能场地环境微光（FxLight 池，不开原生点光） */}
      <FxLight color="#8c6cff" intensity={1.2} distance={22} decay={2} position={[3.5, terrainHeight(3.5, 1) + 4.5, 1]} />

      {Array.from({ length: 32 }, (_, i) => (
        <group key={`tg-${i}`} ref={(el) => { teleRefs.current[i] = el; }} visible={false}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
            <circleGeometry args={[1, 40]} />
            <meshBasicMaterial color="#b8233b" transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} fog={false} />
          </mesh>
          <mesh geometry={ringGeoTemplate.clone()} renderOrder={5}>
            <meshBasicMaterial color="#b8233b" transparent opacity={0.4} depthWrite={false} side={THREE.DoubleSide} fog={false} />
          </mesh>
          <mesh geometry={sectorGeoTemplate.clone()} renderOrder={5}>
            <meshBasicMaterial color="#b8233b" transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} fog={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial color="#b8233b" transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} fog={false} />
          </mesh>
        </group>
      ))}

      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={`fld-${i}`} ref={(el) => { fieldRefs.current[i] = el; }} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={4}>
          <circleGeometry args={[1, 48]} />
          <meshBasicMaterial color="#5c1c38" transparent opacity={0.28} depthWrite={false} side={THREE.DoubleSide} fog={false} />
        </mesh>
      ))}

      {Array.from({ length: 6 }, (_, i) => (
        <group key={`sf-${i}`} ref={(el) => { safeRefs.current[i] = el; }} visible={false}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.09, 0]} renderOrder={6}>
            <ringGeometry args={[0.88, 1, 40]} />
            <meshBasicMaterial color="#ffe08a" transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} fog={false} />
          </mesh>
          <mesh position={[0, 1.6, 0]} renderOrder={6}>
            <cylinderGeometry args={[1, 1, 3.2, 24, 1, true]} />
            <meshBasicMaterial color="#ffe08a" transparent opacity={0.2} depthWrite={false} side={THREE.DoubleSide} fog={false} />
          </mesh>
          <mesh position={[0, 0.45, 0]}>
            <sphereGeometry args={[0.22, 12, 10]} />
            <meshBasicMaterial color="#ffe08a" transparent opacity={0.95} toneMapped={false} fog={false} />
          </mesh>
        </group>
      ))}

      {Array.from({ length: 24 }, (_, i) => (
        <mesh key={`ps-${i}`} ref={(el) => { pulseRefs.current[i] = el; }} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={7}>
          <ringGeometry args={[0.82, 1, 40]} />
          <meshBasicMaterial color="#c43c52" transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} fog={false} />
        </mesh>
      ))}

      {[0, 1, 2, 3].map((i) => <PinCrystal key={`pin-${i}`} index={i} />)}

      {/* 轻助战：6 槽池化飞行剑气/雷丸 + 命中爆环 */}
      {Array.from({ length: 6 }, (_, i) => {
        const col = i === 0 ? '#9ff0c8' : i === 2 ? '#ffd98a' : '#9ff4ff';
        return (
          <group key={`afx-${i}`}>
            <mesh ref={(el) => { assistFlyRefs.current[i] = el; }} visible={false}>
              <ringGeometry args={[0.45, 1.0, 20, 1, 0, Math.PI * 1.15]} />
              <meshBasicMaterial color={col} transparent opacity={0.92} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
            </mesh>
            <group ref={(el) => { assistBurstRefs.current[i] = el; }} visible={false}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.78, 1.0, 36]} />
                <meshBasicMaterial color={col} transparent opacity={0.9} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
              </mesh>
              <mesh rotation={[0, 0, 0.6]}>
                <boxGeometry args={[2.2, 0.09, 0.09]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.85} toneMapped={false} depthWrite={false} />
              </mesh>
              <mesh rotation={[0, 0, -0.6]}>
                <boxGeometry args={[2.2, 0.09, 0.09]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.85} toneMapped={false} depthWrite={false} />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* 青芜定身法阵：双层旋转青金法环 + 四道交叉镇身光柱 */}
      <group ref={bindGroupRef} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={8}>
          <ringGeometry args={[2.2, 2.65, 48]} />
          <meshBasicMaterial color="#6ef4ff" transparent opacity={0.8} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
        </mesh>
        <mesh ref={bindInnerRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} renderOrder={8}>
          <ringGeometry args={[1.35, 1.6, 8]} />
          <meshBasicMaterial color="#ffe6a3" transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
        </mesh>
        {[0, 1, 2, 3].map((k) => {
          const ang = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
          return (
            <mesh key={`chain-${k}`} position={[Math.sin(ang) * 1.2, 1.45, Math.cos(ang) * 1.2]} rotation={[Math.cos(ang) * 0.55, 0, -Math.sin(ang) * 0.55]}>
              <cylinderGeometry args={[0.045, 0.09, 2.9, 6]} />
              <meshBasicMaterial color="#9ff8ff" transparent opacity={0.72} toneMapped={false} depthWrite={false} />
            </mesh>
          );
        })}
      </group>

      <mesh ref={channelRef} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={6}>
        <ringGeometry args={[0.86, 1, 48]} />
        <meshBasicMaterial color="#b03a78" transparent opacity={0.55} depthWrite={false} side={THREE.DoubleSide} fog={false} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 纯 DOM Boss HUD（独立 createRoot，返回 null 由 Ch9BossBattle 的 useEffect 挂载）
// ---------------------------------------------------------------------------
export function Ch9BossHudView({ hud, posMode = 'fixed' }) {
  if (!hud || !hud.active) return null;
  const serif = '"Songti SC", "STSong", serif';
  const accent = hud.index === 1 ? '#d98ca8' : '#9fd8ff';
  const hpColor = hud.index === 1 ? 'linear-gradient(90deg,#5c1328,#a82646,#d44862)' : 'linear-gradient(90deg,#2a4d78,#467fc4,#8cc8ff)';

  if (hud.stage === 'defeatChoice') {
    const isSov = hud.index === 1;
    return (
      <div style={{
        position: posMode, left: '50%', top: '50%', transform: 'translate(-50%,-50%)',
        width: 'min(430px, 70%)', maxHeight: '88%', overflowY: 'auto', boxSizing: 'border-box', zIndex: 80, pointerEvents: 'auto',
        background: 'rgba(20,15,24,0.96)', border: '1px solid rgba(220,182,112,0.7)',
        borderRadius: 11, padding: '12px 16px', color: '#f4ecdc', fontFamily: serif,
        boxShadow: '0 12px 32px rgba(0,0,0,0.6)',
      }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#e9c37a', marginBottom: 5 }}>
          {isSov ? '魔相威压 · 这一局你没能拗过幽都之主' : '雷律加身 · 这一局你没能压过执律雷尊'}
        </div>
        <div style={{ fontSize: 12.5, lineHeight: 1.5, color: '#ddd2c2', marginBottom: 6 }}>{hud.defeatLine}</div>
        <div style={{ fontSize: 11.5, lineHeight: 1.45, color: '#b9ad9b', marginBottom: 10 }}>
          认命后，此败将按「{isSov ? '魔界方案（今夜开门破锁，黄泉阴潮可能一并放出）' : '陆沉方案（青芜本源归位，陆沉守门）'}」记入今夜路线（不会卡关）；再战则原地满状态重打本局。
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button
            type="button"
            onClick={() => rt.chooseBossDefeat('retry')}
            style={{
              cursor: 'pointer', padding: '8px 12px', borderRadius: 7, fontFamily: serif, fontSize: 14, fontWeight: 700,
              border: '1px solid #f0c978', background: 'rgba(212,160,70,0.24)', color: '#ffe4a3',
            }}
          >
            再战一场 · 满状态重打本局
          </button>
          <button
            type="button"
            onClick={() => rt.chooseBossDefeat('yield')}
            style={{
              cursor: 'pointer', padding: '7px 12px', borderRadius: 7, fontFamily: serif, fontSize: 13,
              border: '1px solid rgba(210,92,110,0.65)', background: 'rgba(110,24,40,0.4)', color: '#f6c9cf',
            }}
          >
            {isSov ? '认命 · 此败后按魔界方案入夜' : '认命 · 此败后按陆沉方案入夜'}
          </button>
          <button
            type="button"
            onClick={() => rt.chooseBossDefeat('quit')}
            style={{
              cursor: 'pointer', padding: '4px', border: 'none', background: 'transparent', color: '#a99f91', fontFamily: serif, fontSize: 11.5,
            }}
          >
            先退出回夜坐，找同伴商量一下
          </button>
        </div>
      </div>
    );
  }

  const hpW = `${(hud.hpPct * 100).toFixed(2)}%`;
  const statusLine = hud.freezeT > 0
    ? `青玉镇身中 ${hud.freezeT.toFixed(1)}s——全力输出！`
    : hud.staggerT > 0
      ? `破甲虚弱 ${hud.staggerT.toFixed(1)}s——全力输出！`
      : hud.interruptFlashT > 0
        ? '破招成功！敌方被打断'
        : hud.moveLabel && !hud.skillName
          ? `招式 · ${hud.moveLabel}`
          : hud.weakenT > 0
            ? `敌方攻势受挫（-10%，剩 ${Math.ceil(hud.weakenT)}s）`
            : '';
  const lineStyle = {
    marginTop: 3, fontSize: 11, lineHeight: 1.3, color: '#c8d8dc',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  };
  const urgentColor = hud.freezeT > 0 || hud.staggerT > 0 || hud.interruptFlashT > 0 ? '#8ef7c0' : '#ffb0b8';

  return (
    <>
      {/* 贴顶细血条：常态仅 40px 左右高，不遮挡中央视野 */}
      <div style={{
        position: posMode, top: 8, left: '50%', transform: 'translateX(-50%)',
        width: 'min(500px, 54%)', zIndex: 46, pointerEvents: 'none',
        fontFamily: serif, color: '#f6efe2', textAlign: 'center', boxSizing: 'border-box',
      }}>
        <div style={{
          background: 'rgba(12, 10, 18, 0.76)', border: `1px solid ${accent}55`, borderRadius: 8,
          padding: '5px 11px 6px', boxSizing: 'border-box', boxShadow: '0 3px 12px rgba(0,0,0,0.32)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
            <div style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: hud.index === 1 ? '#f0c2d4' : '#d6ecff', letterSpacing: 1.5 }}>{hud.name}</span>
              {hud.subtitle ? <span style={{ fontSize: 10.5, color: '#a99f92', marginLeft: 6 }}>{hud.subtitle}</span> : null}
            </div>
            <span style={{ fontSize: 11, color: '#d8ccb8', flex: 'none', fontVariantNumeric: 'tabular-nums' }}>
              第 {hud.phase} 段 · {hud.hp} / {hud.maxHp}
            </span>
          </div>
          <div style={{ position: 'relative', height: 8, borderRadius: 4, background: '#191420', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.14)' }}>
            <div style={{ width: hpW, height: '100%', background: hpColor, transition: 'width 0.12s linear' }} />
            {/* 70% 轻助战刻度参考线 */}
            <div style={{ position: 'absolute', left: '30%', top: 0, bottom: 0, width: 1, background: 'rgba(184,232,212,0.45)' }} />
          </div>

          {hud.skillName ? (
            <div style={{ marginTop: 4, textAlign: 'left', background: hud.isUlt ? 'rgba(110,12,32,0.42)' : 'rgba(48,34,80,0.42)', borderRadius: 5, padding: '4px 7px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: hud.isUlt ? '#ff8da0' : '#ffe09c' }}>
                  {hud.isUlt ? '【绝学】' : '【招式】'}{hud.skillName}
                </span>
                {hud.interruptible ? <span style={{ fontSize: 10.5, color: '#9ff0ff', flex: 'none' }}>崩击K / 武来R 可破招</span> : null}
              </div>
              <div style={{ height: 4, background: '#1d1826', borderRadius: 2, margin: '3px 0 2px', overflow: 'hidden' }}>
                <div style={{ width: `${(hud.castProgress * 100).toFixed(1)}%`, height: '100%', background: hud.isUlt ? '#ff5470' : '#ffd166' }} />
              </div>
              {hud.castText ? <div style={{ ...lineStyle, marginTop: 1, fontSize: 10.5, color: '#f2e2d2' }}>{hud.castText}</div> : null}
            </div>
          ) : null}

          {hud.pinShield ? (
            <div style={{ marginTop: 4, display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 10.5, color: '#ffd98a', flex: 'none' }}>雷钉护体·先破钉</span>
              {hud.pins.map((p, i) => (
                <div key={i} style={{ flex: 1, height: 5, background: '#241e2c', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ width: `${p.alive ? Math.max(0, (p.hp / p.maxHp) * 100) : 0}%`, height: '100%', background: '#d9b35e' }} />
                </div>
              ))}
            </div>
          ) : null}

          {statusLine ? (
            <div style={{ ...lineStyle, color: statusLine.includes('输出') || statusLine.includes('破招') ? '#8ef7c0' : urgentColor }}>{statusLine}</div>
          ) : null}
        </div>
      </div>

      {/* 左下「侠义助战」旧气泡已移除：谢孤鸿/青芜助战台词统一在底部 BattleSay 窄字幕播出（assistant 数据保留在 hud 供逻辑读取） */}

      {(hud.stage === 'fight' || hud.stage === 'intro') ? (
        <button
          type="button"
          onClick={() => rt.chooseBossDefeat('quit')}
          style={{
            position: posMode, top: 46, right: 10, zIndex: 47, pointerEvents: 'auto', cursor: 'pointer',
            background: 'rgba(22,18,28,0.78)', color: '#d8ccb8', border: '1px solid rgba(216,204,184,0.35)',
            borderRadius: 6, padding: '3px 8px', fontFamily: serif, fontSize: 11,
          }}
        >
          退出本场回夜坐
        </button>
      ) : null}

      {hud.drill && hud.stage === 'fight' ? (
        <button
          type="button"
          onClick={() => rt.forceCh9DrillDefeatChoice()}
          style={{
            position: posMode, top: 72, right: 10, zIndex: 47, pointerEvents: 'auto', cursor: 'pointer',
            background: 'rgba(60,24,40,0.8)', color: '#ffd1da', border: '1px solid rgba(255,140,165,0.4)',
            borderRadius: 6, padding: '3px 7px', fontFamily: serif, fontSize: 10.5,
          }}
        >
          【试玩】看认命面板
        </button>
      ) : null}

      {hud.ultFlashT > 0.02 ? (
        <div style={{
          position: posMode, inset: 0, zIndex: 60, pointerEvents: 'none',
          background: hud.index === 2 ? '#dff6ff' : '#4d0a1e',
          opacity: Math.min(0.5, hud.ultFlashT * 0.5),
        }} />
      ) : null}
    </>
  );
}

void combat;
