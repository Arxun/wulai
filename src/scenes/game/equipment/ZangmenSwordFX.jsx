import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FxLight } from '../fx/FxLight';
import { world } from '../stores/combatStore';
import { makeLoftGeometry } from '../../../lib/geometry/loft';
import { makeBlobGeometry } from '../../../lib/geometry/organic';
import { fabricTextures } from '../../../lib/textures/procedural';
import { zangmenPassive } from './zangmenPassive';

const RED_EMBERS = 38;
const GOLD_EMBERS = 22;

/** 生成沿剑身流动的熔岩血纹自发光贴图（黑色不发光处衬黑曜底，亮红裂脉与鎏金节点发光） */
function makeLavaFlowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 512);

  // 3 条主裂脉 + 分叉支脉，画两组（首尾无缝衔接滚动）
  for (let rep = 0; rep < 2; rep++) {
    ctx.save();
    ctx.translate(0, rep * 256);
    const drawVein = (x0, seed, width) => {
      ctx.beginPath();
      let x = x0, y = -10;
      ctx.moveTo(x, y);
      for (let k = 0; k < 18; k++) {
        y -= 16;
        x += Math.sin(k * 1.7 + seed) * 18 + Math.cos(k * 0.9 + seed) * 8;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#ff2842';
      ctx.lineWidth = width;
      ctx.shadowColor = '#ff1636';
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.strokeStyle = '#ffb06a';
      ctx.lineWidth = Math.max(1.2, width * 0.35);
      ctx.shadowBlur = 4;
      ctx.stroke();
    };
    drawVein(76, 1.3, 7);
    drawVein(178, 4.1, 6);
    drawVein(128, 2.7, 9);
    // 鎏金符文节点菱形
    for (let k = 0; k < 6; k++) {
      const gx = 70 + ((k * 53) % 120), gy = 22 + k * 42;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffd27c';
      ctx.shadowColor = '#ffae3a';
      ctx.shadowBlur = 10;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 生成挥砍半月剑气弧的柔和渐隐贴图（外弧亮、内弧与两端渐隐） */
function makeSlashGlowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgb(0,0,0)');
  g.addColorStop(0.45, 'rgb(115,115,115)');
  g.addColorStop(0.82, 'rgb(255,255,255)');
  g.addColorStop(1, 'rgb(0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 终极魔剑「血狱·葬门」手持精模与七重光影（全面压过血棘魔剑，全程纯画面零音效）：
 * 1. 鎏金兽骨颚护手 + 弯角骨刺 + 外凸暗金锁环（高金属度反光材质）；
 * 2. 黑曜宽刃带倒锯齿廓 + 动态滚动熔岩血纹自发光贴图（血纹像岩浆一样在剑身里往上流）；
 * 3. 内外双层剑形能量鞘光（猩红内层 + 鎏金外层，呼吸脉动、连击叠层增强）；
 * 4. 3 道悬浮自旋的暗金符文环（带红玉宝珠，挥砍加速）；
 * 5. 60 粒金红双色双螺旋火星绕剑盘旋升腾流；
 * 6. 红 + 金双动态点光源 FxLight（随呼吸/挥砍/连击层数大幅增亮，真实照亮人物与周围墙地）；
 * 7. 每次挥砍甩出的暗红半月剑气弧残影。
 */
export default function ZangmenSwordFX() {
  const tex = useMemo(() => fabricTextures('obsidian'), []);
  const lavaTex = useMemo(() => makeLavaFlowTexture(), []);
  const slashTex = useMemo(() => makeSlashGlowTexture(), []);

  const g = useMemo(() => ({
    hilt: makeLoftGeometry({
      keys: [{ p: [0, -0.08, 0], a: 0.022 }, { p: [0, 0.05, 0], a: 0.024 }, { p: [0, 0.16, 0], a: 0.021 }],
      samples: 8, segments: 10, color: (t) => (Math.floor(t * 14) % 2 ? '#6e1224' : '#260f18'),
      jitter: 0.01, faceTint: 0.03, seed: 701,
    }),
    pommel: makeBlobGeometry({ radius: 0.034, detail: 1, scale: [1, 1.1, 1], jitter: 0.04, color: '#d29a42', seed: 702 }),
    guard: makeLoftGeometry({
      keys: [{ p: [0, 0.155, 0], a: 0.022, b: 0.02 }, { p: [0, 0.175, 0], a: 0.095, b: 0.034 }, { p: [0, 0.205, 0], a: 0.03, b: 0.022 }],
      samples: 8, segments: 12, color: (t, th) => (Math.cos(th) > 0.3 ? '#d9a44a' : '#8c5e24'),
      jitter: 0.02, faceTint: 0.05, seed: 703,
    }),
    hornL: makeLoftGeometry({
      keys: [{ p: [-0.055, 0.172, 0], a: 0.018, b: 0.014 }, { p: [-0.13, 0.215, 0], a: 0.014, b: 0.01 }, { p: [-0.165, 0.285, 0], a: 0.002, b: 0.002 }],
      samples: 6, segments: 8, color: '#cfa04c', seed: 704,
    }),
    hornR: makeLoftGeometry({
      keys: [{ p: [0.055, 0.172, 0], a: 0.018, b: 0.014 }, { p: [0.13, 0.215, 0], a: 0.014, b: 0.01 }, { p: [0.165, 0.285, 0], a: 0.002, b: 0.002 }],
      samples: 6, segments: 8, color: '#cfa04c', seed: 705,
    }),
    blade: makeLoftGeometry({
      keys: [
        { p: [0, 0.19, 0], a: 0.028, b: 0.018 },
        { p: [0, 0.26, 0], a: 0.062, b: 0.022 },
        { p: [0, 0.52, 0], a: 0.06, b: 0.02 },
        { p: [0, 0.82, 0], a: 0.05, b: 0.017 },
        { p: [0, 1.12, 0], a: 0.004, b: 0.003 },
      ],
      samples: 18, segments: 16, uvMeters: 0.22,
      color: (t, theta) => {
        const edge = Math.pow(Math.abs(Math.cos(theta)), 2);
        return edge > 0.62 ? '#3b3148' : '#17131f';
      },
      jitter: 0.012, faceTint: 0.05,
      profile: (t, theta) => {
        const edge = Math.pow(Math.abs(Math.cos(theta)), 4);
        const teeth = Math.sin(t * Math.PI * 12);
        return 1 + edge * Math.max(0, teeth) * 0.22;
      },
      seed: 706,
    }),
    collarA: makeLoftGeometry({
      keys: [{ p: [0, 0.29, 0], a: 0.078, b: 0.033 }, { p: [0, 0.32, 0], a: 0.078, b: 0.033 }],
      samples: 3, segments: 12, color: '#dca648', seed: 707,
    }),
    collarB: makeLoftGeometry({
      keys: [{ p: [0, 0.58, 0], a: 0.075, b: 0.032 }, { p: [0, 0.61, 0], a: 0.075, b: 0.032 }],
      samples: 3, segments: 12, color: '#dca648', seed: 708,
    }),
    barbs: Array.from({ length: 6 }, (_, i) => {
      const side = i % 2 ? -1 : 1;
      const y = 0.34 + i * 0.095;
      return makeLoftGeometry({
        keys: [
          { p: [side * 0.04, y, 0], a: 0.014, b: 0.012 },
          { p: [side * 0.095, y + 0.05, 0], a: 0.011, b: 0.009 },
          { p: [side * 0.135, y + 0.085, 0], a: 0.002, b: 0.002 },
        ],
        samples: 5, segments: 6, color: '#d7a44a', seed: 710 + i,
      });
    }),
    auraIn: makeLoftGeometry({
      keys: [{ p: [0, 0.2, 0], a: 0.045, b: 0.034 }, { p: [0, 0.5, 0], a: 0.088, b: 0.04 }, { p: [0, 0.82, 0], a: 0.082, b: 0.034 }, { p: [0, 1.18, 0], a: 0.016, b: 0.012 }],
      samples: 10, segments: 14, color: '#ff2244', seed: 720,
    }),
    auraOut: makeLoftGeometry({
      keys: [{ p: [0, 0.2, 0], a: 0.065, b: 0.05 }, { p: [0, 0.5, 0], a: 0.112, b: 0.058 }, { p: [0, 0.82, 0], a: 0.104, b: 0.05 }, { p: [0, 1.24, 0], a: 0.02, b: 0.016 }],
      samples: 10, segments: 14, color: '#ffb54d', seed: 721,
    }),
  }), []);

  const veinMatRef = useRef(null);
  const auraInRef = useRef(null);
  const auraOutRef = useRef(null);
  const ringsRef = useRef(null);
  const redEmbersRef = useRef(null);
  const goldEmbersRef = useRef(null);
  const redLightRef = useRef(null);
  const goldLightRef = useRef(null);
  const slashRef = useRef(null);
  const slashMatRef = useRef(null);
  const slashLife = useRef(1);
  const prevSwinging = useRef(false);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }, dtRaw) => {
    const t = clock.elapsedTime;
    const dt = Math.min(dtRaw || 0.016, 0.1);
    const stacks = zangmenPassive.getStacks(performance.now() / 1000);
    const swinging = world.swing > 0 || world.heavy > 0 || world.lock;
    const layerBoost = stacks * 0.16;
    const swingBoost = swinging ? 0.55 : 0;

    if (lavaTex) lavaTex.offset.y = -(t * (0.38 + stacks * 0.08)) % 1;
    if (veinMatRef.current) {
      veinMatRef.current.emissiveIntensity = 2.8 + 1.1 * Math.sin(t * 5.5) + stacks * 0.85 + swingBoost * 4.5;
    }
    if (auraInRef.current?.material) {
      auraInRef.current.material.opacity = Math.min(0.85, (0.34 + 0.1 * Math.sin(t * 6.2) + layerBoost * 0.6 + swingBoost * 0.6));
      auraInRef.current.scale.setScalar(1 + stacks * 0.025 + (swinging ? 0.06 : 0));
    }
    if (auraOutRef.current?.material) {
      auraOutRef.current.material.opacity = Math.min(0.55, 0.16 + 0.06 * Math.sin(t * 4.4 + 1) + stacks * 0.06 + swingBoost * 0.3);
      auraOutRef.current.rotation.y = t * 0.8;
    }
    if (ringsRef.current) {
      ringsRef.current.children.forEach((rg, i) => {
        rg.rotation.y = t * (1.2 + i * 0.45 + stacks * 0.25) * (i % 2 ? -1 : 1);
        rg.position.y = 0.32 + i * 0.24 + Math.sin(t * 2.4 + i * 1.7) * 0.03;
        rg.rotation.x = Math.PI * 0.38 + Math.sin(t * 1.5 + i) * 0.18;
        rg.rotation.z = Math.cos(t * 1.3 + i) * 0.16;
      });
    }

    // 螺旋升腾金红火星流（围绕剑身向外扩散螺旋上升）
    const writeEmbers = (inst, count, phaseShift) => {
      if (!inst) return;
      for (let i = 0; i < count; i++) {
        const u = (t * (0.55 + (i % 5) * 0.08) + i / count + phaseShift) % 1;
        const y = 0.2 + u * 1.15;
        const a = t * 3.6 + i * 2.399 + u * 5.0;
        const r = (0.045 + u * 0.12) * (1 + stacks * 0.08);
        const s = (0.55 + 0.65 * Math.sin(u * Math.PI)) * (1 + stacks * 0.1);
        dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        dummy.rotation.set(a, a * 0.7, 0);
        dummy.scale.setScalar(Math.max(0.05, s));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
    writeEmbers(redEmbersRef.current, RED_EMBERS, 0);
    writeEmbers(goldEmbersRef.current, GOLD_EMBERS, 0.31);

    if (redLightRef.current) redLightRef.current.intensity = 3.8 + stacks * 0.9 + (swinging ? 4.2 : 0) + 0.7 * Math.sin(t * 5.2);
    if (goldLightRef.current) goldLightRef.current.intensity = 2.3 + stacks * 0.5 + (swinging ? 3.0 : 0);

    // 挥砍剑气弧残影：每次挥砍上升沿触发 0.26s 月牙扫弧
    if (swinging && !prevSwinging.current) slashLife.current = 0;
    prevSwinging.current = swinging;
    if (slashLife.current < 1) {
      slashLife.current = Math.min(1, slashLife.current + dt / 0.26);
      if (slashRef.current) {
        const k = slashLife.current;
        slashRef.current.visible = true;
        slashRef.current.rotation.z = -1.1 + k * 2.1;
        slashRef.current.scale.setScalar(0.8 + k * 0.55);
        if (slashMatRef.current) slashMatRef.current.opacity = Math.sin(k * Math.PI) * 0.9;
      }
    } else if (slashRef.current) {
      slashRef.current.visible = false;
    }
  });

  return (
    <group>
      <mesh geometry={g.hilt} castShadow />
      <mesh geometry={g.pommel} position={[0, -0.085, 0]} castShadow>
        <meshStandardMaterial color="#d6a24a" metalness={0.88} roughness={0.24} emissive="#5a3508" emissiveIntensity={0.6} />
      </mesh>
      {/* 鎏金兽颚护手与双弯角 */}
      {[g.guard, g.hornL, g.hornR, g.collarA, g.collarB].map((geo, i) => (
        <mesh key={i} geometry={geo} castShadow>
          <meshStandardMaterial vertexColors metalness={0.86} roughness={0.24} emissive="#6e420c" emissiveIntensity={0.55} />
        </mesh>
      ))}
      {g.barbs.map((geo, i) => (
        <mesh key={`b${i}`} geometry={geo} castShadow>
          <meshStandardMaterial vertexColors metalness={0.84} roughness={0.26} emissive="#8a4a10" emissiveIntensity={0.65} />
        </mesh>
      ))}

      {/* 黑曜宽刃主体（共用黑曜布料凹凸贴图材质，发光交给动态熔岩血纹 emissiveMap） */}
      <mesh geometry={g.blade} castShadow>
        <meshStandardMaterial
          ref={veinMatRef}
          vertexColors
          metalness={0.82}
          roughness={0.22}
          map={tex.map}
          bumpMap={tex.bump}
          bumpScale={0.9}
          emissive="#ff1e3c"
          emissiveMap={lavaTex || undefined}
          emissiveIntensity={3.2}
        />
      </mesh>

      {/* 双层剑形能量鞘光（内红外金） */}
      <mesh ref={auraInRef} geometry={g.auraIn} renderOrder={4}>
        <meshBasicMaterial color="#ff1f44" transparent opacity={0.38} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={auraOutRef} geometry={g.auraOut} renderOrder={4}>
        <meshBasicMaterial color="#ffb84d" transparent opacity={0.18} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} fog={false} />
      </mesh>

      {/* 3 道悬浮自旋暗金符文环 */}
      <group ref={ringsRef}>
        {[0, 1, 2].map((k) => (
          <group key={k} position={[0, 0.32 + k * 0.24, 0]}>
            <mesh>
              <torusGeometry args={[0.11 - k * 0.01, 0.0075, 8, 28]} />
              <meshStandardMaterial color="#e2b254" metalness={0.85} roughness={0.2} emissive="#b87416" emissiveIntensity={1.3} />
            </mesh>
            {[0, 1, 2].map((j) => {
              const a = (j / 3) * Math.PI * 2;
              return (
                <mesh key={j} position={[Math.cos(a) * (0.11 - k * 0.01), Math.sin(a) * (0.11 - k * 0.01), 0]}>
                  <sphereGeometry args={[0.012, 8, 8]} />
                  <meshBasicMaterial color="#ff3852" toneMapped={false} fog={false} />
                </mesh>
              );
            })}
          </group>
        ))}
      </group>

      {/* 60 粒金红螺旋火星流 */}
      <instancedMesh ref={redEmbersRef} args={[undefined, undefined, RED_EMBERS]} frustumCulled={false} renderOrder={6}>
        <octahedronGeometry args={[0.013, 0]} />
        <meshBasicMaterial color="#ff2a48" transparent opacity={0.92} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={goldEmbersRef} args={[undefined, undefined, GOLD_EMBERS]} frustumCulled={false} renderOrder={6}>
        <octahedronGeometry args={[0.012, 0]} />
        <meshBasicMaterial color="#ffca66" transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>

      {/* 挥砍半月剑气残影弧 */}
      <mesh ref={slashRef} position={[0, 0.68, 0.03]} rotation={[0.15, 0, 0]} visible={false} renderOrder={7}>
        <ringGeometry args={[0.34, 1.18, 36, 1, 0, Math.PI * 0.9]} />
        <meshBasicMaterial ref={slashMatRef} color="#ff2a48" alphaMap={slashTex || undefined} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}

/**
 * 叠在真实手持 mesh 上的外挂能量层（通过 createPortal 挂进 RiggedXiaowu 的 mesh，也可在背包预览里按同坐标叠放）：
 * 黑曜刃心猩红鞘光 + 外焰薄晕 + 3 道斜交暗金神环（镶血珠金钻）+ 28 节螺旋攀升暗金骨锁链 + 金红螺旋火星。
 * 挥砍刀光拖尾由 weaponPreviewFx 的世界空间刀光引擎统一绘制（zangmen 档：血红主体 + 鎏金双缘细刃线 + 双层冲击环）。
 * 材质以实色高亮（toneMapped=false）勾出金属神环与锁链轮廓，避免 additive 叠成一片粉红。
 */
export function ZangmenRigAuraFX({ spacious = false } = {}) {
  const coreRef = useRef(null);
  const haloRef = useRef(null);
  const ringsRef = useRef(null);
  const chainRef = useRef(null);
  const redEmbersRef = useRef(null);
  const goldEmbersRef = useRef(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const g = useMemo(() => ({
    core: makeLoftGeometry({
      keys: [{ p: [0, 0.19, 0], a: 0.068, b: 0.026 }, { p: [0, 0.46, 0], a: 0.073, b: 0.027 }, { p: [0, 0.76, 0], a: 0.064, b: 0.023 }, { p: [0, 1.15, 0], a: 0.004, b: 0.003 }],
      samples: 8, segments: 12, color: '#ff1a08', seed: 811,
    }),
    halo: makeLoftGeometry({
      keys: [{ p: [0, 0.19, 0], a: 0.088, b: 0.04 }, { p: [0, 0.5, 0], a: 0.098, b: 0.044 }, { p: [0, 0.8, 0], a: 0.084, b: 0.038 }, { p: [0, 1.21, 0], a: 0.018, b: 0.012 }],
      samples: 8, segments: 12, color: '#ff380c', seed: 812,
    }),
  }), []);

  useEffect(() => () => { g.core.dispose(); g.halo.dispose(); }, [g]);

  const ringSpecs = useMemo(() => (spacious ? [
    // 背包展示构图：上下两道水平环绕环 + 外围一道大竖环框住整把剑，中段剑身与骨刺露出
    { y: 0.22, r: 0.23, tiltX: 1.38, tiltZ: 0.12, spd: 1.2, studs: 8, col: '#ffc244' },
    { y: 0.94, r: 0.2, tiltX: 1.32, tiltZ: -0.18, spd: -1.5, studs: 6, col: '#ffd470' },
    { y: 0.6, r: 0.33, tiltX: 0.2, tiltZ: 0.12, spd: 0.7, studs: 12, col: '#ffae2e' },
  ] : [
    { y: 0.33, r: 0.27, tiltX: 0.38, tiltZ: 0.28, spd: 1.7, studs: 8, col: '#ffc244' },
    { y: 0.63, r: 0.21, tiltX: -0.62, tiltZ: -0.38, spd: -2.3, studs: 6, col: '#ffd470' },
    { y: 0.88, r: 0.33, tiltX: 1.24, tiltZ: 0.14, spd: 1.3, studs: 10, col: '#ffae2e' },
  ]), [spacious]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const stacks = zangmenPassive.getStacks(performance.now() / 1000);
    const swinging = world.swing > 0 || world.heavy > 0 || world.lock;

    if (coreRef.current?.material) {
      coreRef.current.material.opacity = (spacious ? 0.24 : 0.42) + 0.05 * Math.sin(t * 7) + stacks * 0.06 + (swinging && !spacious ? 0.2 : 0);
    }
    if (haloRef.current?.material) {
      haloRef.current.material.opacity = Math.min(0.4, (spacious ? 0.08 : 0.13) + stacks * 0.04 + (swinging && !spacious ? 0.12 : 0));
      haloRef.current.rotation.y = t * 1.6;
      haloRef.current.scale.set(1 + 0.06 * Math.sin(t * 5), 1, 1 + 0.06 * Math.sin(t * 5));
    }
    if (ringsRef.current) {
      ringSpecs.forEach((sp, i) => {
        const rg = ringsRef.current.children[i];
        if (!rg) return;
        rg.rotation.set(sp.tiltX + Math.sin(t * 1.3 + i) * 0.18, t * sp.spd, sp.tiltZ + Math.cos(t * 1.1 + i) * 0.14);
        rg.position.y = sp.y + Math.sin(t * 2.2 + i * 1.4) * 0.03;
        rg.scale.setScalar(1 + stacks * 0.04);
      });
    }
    if (chainRef.current) {
      for (let i = 0; i < 28; i++) {
        const u = (i / 28 + t * 0.32) % 1;
        const a = u * Math.PI * 5 + t * 1.8;
        const r = 0.108 - u * 0.035;
        dummy.position.set(Math.cos(a) * r, 0.2 + u * 0.92, Math.sin(a) * r);
        dummy.rotation.set(0.5, -a + Math.PI / 2, (i % 2 ? 0.65 : -0.65));
        const fade = Math.sin(u * Math.PI);
        dummy.scale.setScalar(Math.max(0.05, 0.5 + fade * 0.65));
        dummy.updateMatrix();
        chainRef.current.setMatrixAt(i, dummy.matrix);
      }
      chainRef.current.instanceMatrix.needsUpdate = true;
    }
    const writeE = (inst, count, off, rBase) => {
      if (!inst) return;
      for (let i = 0; i < count; i++) {
        const u = (t * (0.55 + (i % 5) * 0.07) + i / count + off) % 1;
        const a = t * 3.8 + i * 2.399 + u * 4.5;
        const r = rBase + u * 0.13;
        dummy.position.set(Math.cos(a) * r, 0.16 + u * 1.12, Math.sin(a) * r);
        dummy.rotation.set(a, a * 0.6, 0);
        dummy.scale.setScalar(Math.max(0.05, Math.sin(u * Math.PI) * (1 + stacks * 0.15)));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
    writeE(redEmbersRef.current, RED_EMBERS, 0, 0.11);
    writeE(goldEmbersRef.current, GOLD_EMBERS, 0.3, 0.14);
  });

  return (
    <group>
      <mesh ref={coreRef} geometry={g.core} renderOrder={4}>
        <meshBasicMaterial color="#ff1a08" transparent opacity={0.42} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={haloRef} geometry={g.halo} renderOrder={4}>
        <meshBasicMaterial color="#ff380c" transparent opacity={0.13} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} fog={false} />
      </mesh>
      <group ref={ringsRef}>
        {ringSpecs.map((sp, k) => (
          <group key={k} position={[0, sp.y, 0]} rotation={[sp.tiltX, 0, sp.tiltZ]}>
            <mesh>
              <torusGeometry args={[sp.r, 0.0075, 8, 48]} />
              <meshBasicMaterial color={sp.col} toneMapped={false} fog={false} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[sp.r * 0.93, 0.0035, 6, 40]} />
              <meshBasicMaterial color="#ff9e24" toneMapped={false} fog={false} />
            </mesh>
            {Array.from({ length: sp.studs }, (_, j) => {
              const a = (j / sp.studs) * Math.PI * 2;
              const isGold = j % 3 === 0;
              return (
                <mesh key={j} position={[Math.cos(a) * sp.r, Math.sin(a) * sp.r, 0]} rotation={[0, 0, a]}>
                  {isGold ? <octahedronGeometry args={[0.02, 0]} /> : <sphereGeometry args={[0.015, 8, 8]} />}
                  <meshBasicMaterial color={isGold ? '#ffe08a' : '#ff2008'} toneMapped={false} fog={false} />
                </mesh>
              );
            })}
          </group>
        ))}
      </group>
      <instancedMesh ref={chainRef} args={[undefined, undefined, 28]} frustumCulled={false} renderOrder={6}>
        <boxGeometry args={[0.02, 0.034, 0.011]} />
        <meshBasicMaterial color="#ffbe45" toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={redEmbersRef} args={[undefined, undefined, RED_EMBERS]} frustumCulled={false} renderOrder={6}>
        <octahedronGeometry args={[0.016, 0]} />
        <meshBasicMaterial color="#ff220c" toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={goldEmbersRef} args={[undefined, undefined, GOLD_EMBERS]} frustumCulled={false} renderOrder={6}>
        <octahedronGeometry args={[0.014, 0]} />
        <meshBasicMaterial color="#ffd052" toneMapped={false} fog={false} />
      </instancedMesh>
    </group>
  );
}
