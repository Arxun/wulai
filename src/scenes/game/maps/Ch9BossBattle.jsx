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
import { setAttackRestraint } from '../skills';
import { FxLight } from '../fx/FxLight';
import { getMonsterPack } from '../monsters/pack';
import { loadMonsterRig } from '../monsters/monsterRig';
import { registerCh9BossBridge, resetCh9BossBridge } from '../story/ch9BossBridge';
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

  useEffect(() => {
    // 注册运行时到懒加载桥（chapter9 表态菜单的 startCh9BossBattle 立即同步可用）
    registerCh9BossBridge(rt);
    // 挂载即预热两只本尊 Boss 的 GLB（loadMonsterRig 内部按 kind 缓存去重），避免首次开打还在等整包 Promise.all
    loadMonsterRig('thresholdSovereign').catch((e) => console.warn('[ch9-boss] 预热魔尊模型失败', e));
    loadMonsterRig('thunderAvatar').catch((e) => console.warn('[ch9-boss] 预热雷尊模型失败', e));
    setAttackRestraint(() => {
      const s = rt.ch9BossState.stage;
      return s === 'intro' || s === 'defeatChoice' || s === 'victory';
    });
    return () => {
      setAttackRestraint(null);
      resetCh9BossBridge(); // 内部已隐藏 targetM 并清空引用
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const host = document.createElement('div');
    host.id = 'ch9-boss-hud-host';
    document.body.appendChild(host);
    const root = createRoot(host);
    const renderNow = () => root.render(<Ch9BossHudView hud={rt.readCh9BossHud()} />);
    renderNow();
    const id = setInterval(renderNow, 60);
    return () => {
      clearInterval(id);
      // 延迟卸载避免 React 18 在 commit 中同步 unmount 警告
      setTimeout(() => { root.unmount(); host.remove(); }, 0);
    };
  }, []);

  useFrame((_, dtRaw) => {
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

    // Boss 吟唱脚底法环
    if (channelRef.current) {
      const on = st.stage === 'fight' && Boolean(st.skillName);
      channelRef.current.visible = on;
      if (on) {
        const tNow = performance.now() * 0.001;
        channelRef.current.position.set(st.x, terrainHeight(st.x, st.z) + 0.08, st.z);
        const r = (st.index === 2 ? 3.6 : 2.8) + Math.sin(tNow * 9) * 0.2;
        channelRef.current.scale.set(r, r, 1);
        channelRef.current.material.color.set(st.index === 2 ? '#6fd8ff' : '#b03a78');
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
function Ch9BossHudView({ hud }) {
  if (!hud || !hud.active) return null;
  const serif = '"Songti SC", "STSong", serif';
  const accent = hud.index === 1 ? '#d98ca8' : '#9fd8ff';
  const hpColor = hud.index === 1 ? 'linear-gradient(90deg,#5c1328,#a82646,#d44862)' : 'linear-gradient(90deg,#2a4d78,#467fc4,#8cc8ff)';

  if (hud.stage === 'defeatChoice') {
    const isSov = hud.index === 1;
    return (
      <div style={{
        position: 'fixed', left: '50%', top: '54%', transform: 'translate(-50%,-50%)',
        width: 'min(490px, 90vw)', zIndex: 80, pointerEvents: 'auto',
        background: 'rgba(20,15,24,0.96)', border: '1.5px solid rgba(220,182,112,0.7)',
        borderRadius: 14, padding: '20px 22px', color: '#f4ecdc', fontFamily: serif,
        boxShadow: '0 12px 40px rgba(0,0,0,0.65)',
      }}>
        <div style={{ fontSize: 20, fontWeight: 700, color: '#e9c37a', marginBottom: 10 }}>
          {isSov ? '魔相威压 · 这一局你没能拗过幽都魔尊' : '雷律加身 · 这一局你没能压过执律雷尊'}
        </div>
        <div style={{ fontSize: 15, lineHeight: 1.75, color: '#ddd2c2', marginBottom: 12 }}>{hud.defeatLine}</div>
        <div style={{ fontSize: 13, lineHeight: 1.65, color: '#b9ad9b', marginBottom: 16 }}>
          认命即按「{isSov ? '接受魔界的方案' : '接受陆沉的方案'}」记录今夜路线（可继续走完本程，不会卡关）；再战则原地满状态重打本局，随时能翻回来。
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            onClick={() => rt.chooseBossDefeat('retry')}
            style={{
              cursor: 'pointer', padding: '11px 14px', borderRadius: 9, fontFamily: serif, fontSize: 16, fontWeight: 700,
              border: '1px solid #f0c978', background: 'rgba(212,160,70,0.24)', color: '#ffe4a3',
            }}
          >
            再战一场 · 满状态重打本局
          </button>
          <button
            type="button"
            onClick={() => rt.chooseBossDefeat('yield')}
            style={{
              cursor: 'pointer', padding: '10px 14px', borderRadius: 9, fontFamily: serif, fontSize: 15,
              border: '1px solid rgba(210,92,110,0.65)', background: 'rgba(110,24,40,0.4)', color: '#f6c9cf',
            }}
          >
            {isSov ? '认命 · 接它的条件（接受魔界方案）' : '认命 · 退一步（接受陆沉方案）'}
          </button>
          <button
            type="button"
            onClick={() => rt.chooseBossDefeat('quit')}
            style={{
              cursor: 'pointer', padding: '6px', border: 'none', background: 'transparent', color: '#a99f91', fontFamily: serif, fontSize: 13,
            }}
          >
            先退出回夜坐，找同伴商量一下
          </button>
        </div>
      </div>
    );
  }

  const hpW = `${(hud.hpPct * 100).toFixed(2)}%`;
  return (
    <>
      <div style={{
        position: 'fixed', top: 12, left: '50%', transform: 'translateX(-50%)',
        width: 'min(510px, 80vw)', zIndex: 46, pointerEvents: 'none',
        fontFamily: serif, color: '#f6efe2', textAlign: 'center',
      }}>
        <div style={{
          background: 'rgba(15,13,22,0.86)', border: `1px solid ${accent}66`, borderRadius: 12,
          padding: '9px 14px 10px', boxShadow: '0 6px 22px rgba(0,0,0,0.45)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12, color: '#c7bcae' }}>
            <span>{hud.subtitle}</span>
            <span>第 {hud.phase} 段 · {hud.hp} / {hud.maxHp}</span>
          </div>
          <div style={{ fontSize: 19, fontWeight: 700, color: hud.index === 1 ? '#f0c2d4' : '#d6ecff', letterSpacing: 4, margin: '2px 0 6px' }}>
            {hud.name}
          </div>
          <div style={{ height: 13, borderRadius: 7, background: '#191420', border: '1px solid rgba(255,255,255,0.18)', overflow: 'hidden' }}>
            <div style={{ width: hpW, height: '100%', background: hpColor, transition: 'width 0.12s linear' }} />
          </div>

          {hud.skillName ? (
            <div style={{ marginTop: 8, textAlign: 'left', background: hud.isUlt ? 'rgba(110,12,32,0.45)' : 'rgba(48,34,80,0.45)', borderRadius: 7, padding: '5px 8px' }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: hud.isUlt ? '#ff8da0' : '#ffe09c' }}>
                {hud.isUlt ? '【绝学吟唱】' : '【技能施放】'}{hud.skillName}
              </div>
              <div style={{ height: 5, background: '#1d1826', borderRadius: 3, margin: '4px 0', overflow: 'hidden' }}>
                <div style={{ width: `${(hud.castProgress * 100).toFixed(1)}%`, height: '100%', background: hud.isUlt ? '#ff5470' : '#ffd166' }} />
              </div>
              <div style={{ fontSize: 12, color: '#f2e2d2' }}>{hud.castText}</div>
              {hud.interruptible ? (
                <div style={{ fontSize: 11, color: '#9ff0ff', marginTop: 2 }}>贴身用「崩击（K）」或「武来（R）」打中他，可以直接破招打断！</div>
              ) : null}
            </div>
          ) : null}

          {hud.pinShield ? (
            <div style={{ marginTop: 7, display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, color: '#ffd98a' }}>雷钉护体·先砍四钉：</span>
              {hud.pins.map((p, i) => (
                <div key={i} style={{ flex: 1, height: 7, background: '#241e2c', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ width: `${p.alive ? Math.max(0, (p.hp / p.maxHp) * 100) : 0}%`, height: '100%', background: '#d9b35e' }} />
                </div>
              ))}
            </div>
          ) : null}

          <div style={{ fontSize: 12, marginTop: 6, minHeight: 16, color: hud.staggerT > 0 || hud.interruptFlashT > 0 ? '#8ef7c0' : '#c2b6a6' }}>
            {hud.staggerT > 0
              ? `破甲虚弱！还剩 ${hud.staggerT.toFixed(1)} 秒——全力输出！`
              : hud.interruptFlashT > 0
                ? '破招成功！他被迫停下了施法'
                : hud.moveLabel && !hud.skillName
                  ? `招式 · ${hud.moveLabel}`
                  : hud.stage === 'intro'
                  ? '强敌本尊降临，稳住脚步……'
                  : '躲开地面红区预警；Boss 战失败可认命也可无限重试'}
          </div>
        </div>
      </div>

      {(hud.stage === 'fight' || hud.stage === 'intro') ? (
        <button
          type="button"
          onClick={() => rt.chooseBossDefeat('quit')}
          style={{
            position: 'fixed', top: 14, right: 14, zIndex: 47, pointerEvents: 'auto', cursor: 'pointer',
            background: 'rgba(22,18,28,0.8)', color: '#d8ccb8', border: '1px solid rgba(216,204,184,0.4)',
            borderRadius: 8, padding: '6px 11px', fontFamily: serif, fontSize: 12,
          }}
        >
          退出本场回夜坐
        </button>
      ) : null}

      {hud.ultFlashT > 0.02 ? (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 60, pointerEvents: 'none',
          background: hud.index === 2 ? '#dff6ff' : '#4d0a1e',
          opacity: Math.min(0.5, hud.ultFlashT * 0.5),
        }} />
      ) : null}
    </>
  );
}

void combat;
