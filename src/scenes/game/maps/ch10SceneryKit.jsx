/**
 * 第十章专用 3D 模型与程序化材质工具（不改共享 kit 文件，不影响其它章节）。
 * - GLB 全部来自 public/models/ch10（Polyfork 顶点色 GLB + 本章 Blender 阴刻古碑），GLTFLoader 缓存只拉一次；
 * - Ch10Pack：同模型合并为单 InstancedMesh（保留顶点色，per-instance tint 经 instanceColor 相乘），draw call 极少；
 * - GlbObject：独立克隆实例、克隆材质，供魔门 ember 门缝、古碑 glyphInlay 金字芯等做逐帧发光/形变演出；
 * - ChainRun：真实 chain-segment 链环沿悬链线扣合成鎏金仙锁链，支持按金锁比例崩断坠落。
 */
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { publicUrl } from '../../../lib/publicUrl';
import { FxLight } from '../fx/FxLight';
import { CH10_MODELS } from './ch10SceneData';
import { ch10Rt } from '../story/ch10RuntimeData';

const rawGltfCache = new Map();
function loadRawGltf(modelKey) {
  if (!rawGltfCache.has(modelKey)) {
    const url = publicUrl(CH10_MODELS[modelKey]);
    rawGltfCache.set(modelKey, new GLTFLoader().loadAsync(url).catch((err) => {
      rawGltfCache.delete(modelKey);
      throw err;
    }));
  }
  return rawGltfCache.get(modelKey);
}

// ───────────────────────── 合批模板（单材质合并几何，底中归零，保留 COLOR_0） ─────────────────────────
const mergedTplCache = new Map();
const mergedTplResolved = new Map();

function bakeMergedGeometry(gltf, desat = 0) {
  gltf.scene.updateMatrixWorld(true);
  const geos = [];
  gltf.scene.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    let g = node.geometry.clone();
    if (g.index) {
      const ni = g.toNonIndexed();
      g.dispose();
      g = ni;
    }
    // 保存原 COLOR_0（toNonIndexed 已展开 color 属性）
    const srcCol = g.getAttribute('color');
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'color') g.deleteAttribute(key);
    }
    g.applyMatrix4(node.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if (srcCol) {
        col[i * 3] = srcCol.getX(i);
        col[i * 3 + 1] = srcCol.getY(i);
        col[i * 3 + 2] = srcCol.getZ(i);
      } else {
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1;
      }
    }
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    const mc = mats.find((m) => m && m.color)?.color;
    if (mc) {
      // GLTFLoader 已将 baseColorFactor 转到线性空间，乘进顶点色
      for (let i = 0; i < n; i++) {
        col[i * 3] *= mc.r;
        col[i * 3 + 1] *= mc.g;
        col[i * 3 + 2] *= mc.b;
      }
    }
    if (desat > 0) {
      for (let i = 0; i < n; i++) {
        const r = col[i * 3], gg = col[i * 3 + 1], b = col[i * 3 + 2];
        const lum = r * 0.2126 + gg * 0.7152 + b * 0.0722;
        col[i * 3] = lum + (r - lum) * (1 - desat);
        col[i * 3 + 1] = lum + (gg - lum) * (1 - desat);
        col[i * 3 + 2] = lum + (b - lum) * (1 - desat);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  });
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (geos.length > 1) geos.forEach((g) => g.dispose());
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  merged.translate(-cx, -box.min.y, -cz);
  merged.computeBoundingSphere();
  return merged;
}

function getMergedTemplate(modelKey, desat = 0) {
  const cacheKey = desat ? `${modelKey}|d${desat}` : modelKey;
  if (!mergedTplCache.has(cacheKey)) {
    mergedTplCache.set(cacheKey, loadRawGltf(modelKey).then((gltf) => {
      const geometry = bakeMergedGeometry(gltf, desat);
      mergedTplResolved.set(cacheKey, geometry);
      return geometry;
    }));
  }
  return mergedTplCache.get(cacheKey);
}

const PACK_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.88,
  metalness: 0.03,
  flatShading: true,
});

function PackBatch({ modelKey, desat = 0, items, groundY }) {
  const ref = useRef();
  const cacheKey = desat ? `${modelKey}|d${desat}` : modelKey;
  const [geo, setGeo] = useState(() => mergedTplResolved.get(cacheKey) || null);
  useEffect(() => {
    let alive = true;
    getMergedTemplate(modelKey, desat).then((g) => { if (alive) setGeo(g); });
    return () => { alive = false; };
  }, [modelKey, desat]);

  const packed = useMemo(() => {
    if (!geo) return null;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const matrices = [];
    const colors = [];
    for (const it of items) {
      const y = (it.y != null ? it.y : (groundY ? groundY(it.x, it.z) : 0)) + (it.yOffset || 0);
      const s = Array.isArray(it.scale) ? it.scale : [it.scale ?? 1, it.scale ?? 1, it.scale ?? 1];
      dummy.position.set(it.x, y, it.z);
      dummy.rotation.set(it.rx || 0, it.yaw || 0, it.rz || 0);
      dummy.scale.set(s[0], s[1], s[2]);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
      colors.push(col.set(it.tint || '#ffffff').clone());
    }
    return { matrices, colors };
  }, [geo, items, groundY]);

  useLayoutEffect(() => {
    if (!ref.current || !packed) return;
    packed.matrices.forEach((m, i) => ref.current.setMatrixAt(i, m));
    packed.colors.forEach((c, i) => ref.current.setColorAt(i, c));
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere?.();
  }, [packed]);

  if (!geo || !packed || !packed.matrices.length) return null;
  return (
    <instancedMesh
      key={`${modelKey}-${geo.uuid}`}
      ref={ref}
      args={[geo, PACK_MAT, packed.matrices.length]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
}

export function Ch10Pack({ items = [], groundY }) {
  const groups = useMemo(() => {
    const m = new Map();
    for (const it of items) {
      const k = `${it.model}|${it.desat || 0}`;
      if (!m.has(k)) m.set(k, { model: it.model, desat: it.desat || 0, list: [] });
      m.get(k).list.push(it);
    }
    return Array.from(m.values());
  }, [items]);
  return (
    <group>
      {groups.map((g) => (
        <Suspense key={`${g.model}|${g.desat}`} fallback={null}>
          <PackBatch modelKey={g.model} desat={g.desat} items={g.list} groundY={groundY} />
        </Suspense>
      ))}
    </group>
  );
}

// ───────────────────────── 独立 GLB 实例（克隆材质、收集 glyphInlay / ember 等） ─────────────────────────
function GlbObjectInner({ model, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, tint = '#ffffff', onReady, groupRef }) {
  const innerRef = useRef();
  const [obj, setObj] = useState(null);

  useEffect(() => {
    let alive = true;
    loadRawGltf(model).then((gltf) => {
      if (!alive) return;
      const clone = gltf.scene.clone(true);
      const byMatName = {};
      const tintColor = new THREE.Color(tint);
      clone.traverse((n) => {
        if (!n.isMesh) return;
        n.castShadow = true;
        n.receiveShadow = true;
        const mats = Array.isArray(n.material) ? n.material : [n.material];
        const cloned = mats.map((m) => {
          const cm = m.clone();
          const isInlay = (cm.name || '').startsWith('glyphInlay');
          const isEmissive = cm.emissive && (cm.emissive.r + cm.emissive.g + cm.emissive.b > 0.01);
          if (!isInlay && !isEmissive) cm.color?.multiply(tintColor);
          if (isInlay && cm.emissiveIntensity !== undefined) cm.emissiveIntensity = 0;
          byMatName[cm.name || 'mat'] = cm;
          return cm;
        });
        n.material = Array.isArray(n.material) ? cloned : cloned[0];
      });
      setObj(clone);
      onReady?.({ object: clone, materials: byMatName });
    }).catch((err) => console.error('[ch10] GLB 加载失败', model, err));
    return () => { alive = false; };
  }, [model]);

  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  return (
    <group ref={groupRef || innerRef} position={position} rotation={rotation} scale={s}>
      {obj ? <primitive object={obj} /> : null}
    </group>
  );
}

export function GlbObject(props) {
  return (
    <Suspense fallback={null}>
      <GlbObjectInner {...props} />
    </Suspense>
  );
}

// ───────────────────────── 真实链环仙锁链（悬链线 + 崩断坠落） ─────────────────────────
const CHAIN_MAT_BASE = new THREE.MeshStandardMaterial({
  color: '#c59a3f',
  emissive: '#8a5b14',
  emissiveIntensity: 0.38,
  metalness: 0.76,
  roughness: 0.34,
  transparent: true,
  opacity: 1,
});

function ChainRunInner({ run, index, groundY }) {
  const ref = useRef();
  const [geo, setGeo] = useState(() => mergedTplResolved.get('chainSegment') || null);
  const anim = useRef({ drop: 0, op: 1 });

  useEffect(() => {
    let alive = true;
    getMergedTemplate('chainSegment').then((g) => { if (alive) setGeo(g); });
    return () => { alive = false; };
  }, []);

  const linkData = useMemo(() => {
    if (!geo) return null;
    const a = new THREE.Vector3(...run.a);
    const b = new THREE.Vector3(...run.b);
    const dist = a.distanceTo(b);
    const count = Math.max(8, Math.round(dist / 0.64));
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= run.sag * 4 * t * (1 - t);
      pts.push(p);
    }
    const xAxis = new THREE.Vector3(1, 0, 0);
    const dummy = new THREE.Object3D();
    const m4 = new THREE.Matrix4();
    const qAlign = new THREE.Quaternion();
    const qRoll = new THREE.Quaternion();
    const mats = [];
    for (let i = 0; i < count; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const dir = new THREE.Vector3().subVectors(p1, p0);
      qAlign.setFromUnitVectors(xAxis, dir.clone().normalize());
      qRoll.setFromAxisAngle(xAxis, i % 2 ? Math.PI * 0.5 : 0);
      qAlign.multiply(qRoll);
      dummy.position.copy(p0).add(p1).multiplyScalar(0.5);
      dummy.quaternion.copy(qAlign);
      dummy.scale.set(1.06, 1.12, 1.12);
      dummy.updateMatrix();
      m4.copy(dummy.matrix);
      mats.push(m4.clone());
    }
    const mat = CHAIN_MAT_BASE.clone();
    return { mats, mat };
  }, [geo, run]);

  useLayoutEffect(() => {
    if (!ref.current || !linkData) return;
    linkData.mats.forEach((m, i) => ref.current.setMatrixAt(i, m));
    ref.current.instanceMatrix.needsUpdate = true;
  }, [linkData]);

  useFrame((_, dtRaw) => {
    if (!ref.current || !linkData) return;
    const dt = Math.min(0.05, dtRaw || 0.016);
    const threshold = ((index + 0.5) / 6) * 0.86;
    const intact = ch10Rt.sealChains > threshold;
    const st = anim.current;
    if (intact) {
      st.drop = 0;
      st.op = Math.min(1, st.op + dt * 3);
    } else {
      st.drop += dt * 16;
      st.op = Math.max(0, st.op - dt * 2.2);
    }
    ref.current.visible = st.op > 0.03;
    ref.current.position.y = -st.drop * 0.4;
    ref.current.rotation.z = intact ? 0 : Math.sin(index * 2.1) * 0.12 * Math.min(1, st.drop);
    linkData.mat.opacity = st.op;
  });

  if (!geo || !linkData) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[geo, linkData.mat, linkData.mats.length]}
      castShadow={false}
      frustumCulled={false}
    />
  );
}

export function ChainRun(props) {
  return (
    <Suspense fallback={null}>
      <ChainRunInner {...props} />
    </Suspense>
  );
}

// ───────────────────────── 程序化纹理（零外部图片依赖） ─────────────────────────
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, ctx: c.getContext('2d') };
}

const texCache = new Map();
function cachedTex(key, make) {
  if (texCache.has(key)) return texCache.get(key);
  const t = make();
  texCache.set(key, t);
  return t;
}

/** 错缝青石板地纹理（可平铺） */
export function useStoneFloorTexture(kind = 'gate') {
  return useMemo(() => cachedTex(`stoneFloor:${kind}`, () => {
    const { c, ctx } = makeCanvas(512, 512);
    const cool = kind === 'gate';
    ctx.fillStyle = cool ? '#3f4752' : '#47514e';
    ctx.fillRect(0, 0, 512, 512);
    const rows = 4, cols = 4;
    const bh = 512 / rows, bw = 512 / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * bw + off, y = r * bh;
        const k = ((Math.sin(r * 12.7 + col * 5.3) + 1) * 0.5);
        const base = cool ? 104 + k * 28 : 112 + k * 24;
        const gTint = cool ? 0 : 5;
        ctx.fillStyle = `rgb(${Math.round(base - 4)},${Math.round(base + gTint)},${Math.round(base + (cool ? 9 : 3))})`;
        ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
        // 石面内缘微亮倒角
        ctx.strokeStyle = 'rgba(225,235,245,0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 4.5, y + 4.5, bw - 9, bh - 9);
        // 砖面细斑
        for (let s = 0; s < 55; s++) {
          const px = x + 6 + Math.random() * (bw - 12), py = y + 6 + Math.random() * (bh - 12);
          ctx.fillStyle = Math.random() > 0.5 ? 'rgba(20,24,30,0.09)' : 'rgba(235,240,248,0.07)';
          ctx.fillRect(px, py, 2 + Math.random() * 3, 1.5 + Math.random() * 2);
        }
      }
    }
    // 裂纹
    ctx.strokeStyle = 'rgba(28,32,38,0.42)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 14; i++) {
      let x = Math.random() * 512, y = Math.random() * 512;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let j = 0; j < 5; j++) { x += (Math.random() - 0.4) * 22; y += (Math.random() - 0.3) * 18; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(kind === 'gate' ? 13 : 10, kind === 'gate' ? 13 : 10);
    tex.anisotropy = 8;
    return tex;
  }), [kind]);
}

/** 血海暗潮波纹纹理（双层反向 UV 滚动） */
function useBloodTexture() {
  return useMemo(() => cachedTex('bloodSea', () => {
    const { c, ctx } = makeCanvas(512, 512);
    ctx.fillStyle = '#4d0915';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 160; i++) {
      const x = Math.random() * 512, y = Math.random() * 512;
      const r = 18 + Math.random() * 68;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      const bright = i % 3 === 0;
      g.addColorStop(0, bright ? 'rgba(190,38,54,0.34)' : 'rgba(24,2,8,0.38)');
      g.addColorStop(1, 'rgba(80,10,22,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      // 画在接缝对侧保证平铺无缝
      ctx.beginPath(); ctx.arc(x - 512, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y - 512, r, 0, Math.PI * 2); ctx.fill();
    }
    // 漩涡亮筋
    ctx.strokeStyle = 'rgba(215,52,66,0.22)';
    for (let i = 0; i < 45; i++) {
      ctx.lineWidth = 1.2 + Math.random() * 2.5;
      ctx.beginPath();
      const sx = Math.random() * 512, sy = Math.random() * 512;
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(sx + 60, sy - 25, sx + 120, sy + 40, sx + 180, sy + 5);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 3);
    return tex;
  }), []);
}

/** 梭形不规则分叉空间裂隙光纹贴图（不是矩形！两端尖中间宽、锯齿毛刺与侧枝裂纹） */
function useRiftSlitTexture() {
  return useMemo(() => cachedTex('riftSlit', () => {
    const { c, ctx } = makeCanvas(512, 1024);
    ctx.clearRect(0, 0, 512, 1024);
    const left = [], right = [];
    const N = 84;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const y = 24 + t * 976;
      const env = Math.pow(Math.sin(Math.PI * t), 0.9);
      const half = env * (54 + 22 * Math.sin(t * 19.0) + 14 * Math.sin(t * 47.0));
      const jitterL = (Math.sin(i * 5.3) * 0.5 + Math.sin(i * 13.1) * 0.5) * 20 * env;
      const jitterR = (Math.cos(i * 7.1) * 0.5 + Math.sin(i * 11.7) * 0.5) * 20 * env;
      // S 形蜿蜒裂口而非笔直一条线
      const cx = 256 + Math.sin(t * 8.6) * 72 * env + Math.sin(t * 21.0) * 16 * env;
      left.push([cx - half - Math.abs(jitterL), y]);
      right.push([cx + half + Math.abs(jitterR), y]);
    }
    const poly = (ptsL, ptsR) => {
      ctx.beginPath();
      ptsL.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      [...ptsR].reverse().forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath();
    };
    const layers = [
      { k: 3.6, color: 'rgba(130,12,34,0.18)', blur: 36 },
      { k: 2.4, color: 'rgba(190,24,50,0.45)', blur: 20 },
      { k: 1.45, color: 'rgba(228,52,66,0.85)', blur: 7 },
      { k: 0.78, color: 'rgba(255,124,88,0.88)', blur: 3 },
      { k: 0.16, color: 'rgba(255,222,190,0.92)', blur: 0 },
    ];
    for (const l of layers) {
      ctx.save();
      try { ctx.filter = l.blur ? `blur(${l.blur}px)` : 'none'; } catch (_) { /* ignore */ }
      ctx.fillStyle = l.color;
      const ptsL = left.map(([x, y]) => [256 + (x - 256) * l.k, y]);
      const ptsR = right.map(([x, y]) => [256 + (x - 256) * l.k, y]);
      poly(ptsL, ptsR);
      ctx.fill();
      ctx.restore();
    }
    // 细侧枝分叉
    ctx.lineCap = 'round';
    for (let b = 0; b < 18; b++) {
      const idx = Math.floor((0.14 + Math.random() * 0.72) * N);
      const side = b % 2 ? 1 : -1;
      let [x, y] = (side < 0 ? left : right)[idx];
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += side * (14 + Math.random() * 18);
        y += (Math.random() - 0.45) * 24;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(235,64,74,0.6)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }), []);
}

/** 道门八卦星宿法阵贴图（白色线条，材质 color 染色：红=守门封印、金=旧阵/古约） */
export function useSealCircleTexture() {
  return useMemo(() => cachedTex('sealCircle', () => {
    const { c, ctx } = makeCanvas(1024, 1024);
    const cx = 512, cy = 512;
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    const ring = (r, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); };
    ring(492, 6); ring(472, 3); ring(396, 3); ring(312, 3); ring(288, 2); ring(170, 3); ring(148, 2);
    // 72 周天刻度
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r0 = i % 3 === 0 ? 452 : 462;
      ctx.lineWidth = i % 3 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * 470, cy + Math.sin(a) * 470);
      ctx.stroke();
    }
    // 八卦卦爻（内圈 r=340，每卦三爻，阳爻连、阴爻断）
    const trigrams = [[1, 1, 1], [1, 1, 0], [1, 0, 1], [1, 0, 0], [0, 1, 1], [0, 1, 0], [0, 0, 1], [0, 0, 0]];
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2 - Math.PI / 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 352, cy + Math.sin(a) * 352);
      ctx.rotate(a + Math.PI / 2);
      const bits = trigrams[t];
      bits.forEach((solid, j) => {
        const y = (j - 1) * 11;
        if (solid) ctx.fillRect(-22, y - 3.5, 44, 7);
        else { ctx.fillRect(-22, y - 3.5, 18, 7); ctx.fillRect(4, y - 3.5, 18, 7); }
      });
      ctx.restore();
    }
    // 外圈 24 朵卷云纹（圆弧双钩）
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 430, cy + Math.sin(a) * 430);
      ctx.rotate(a + Math.PI / 2);
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(-8, 0, 10, Math.PI * 0.15, Math.PI * 1.75); ctx.stroke();
      ctx.beginPath(); ctx.arc(10, 2, 8, Math.PI * 1.1, Math.PI * 2.7); ctx.stroke();
      ctx.restore();
    }
    // 内圈八角星芒连线
    ctx.lineWidth = 3;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = (i / 4) * Math.PI * 2 + k * (Math.PI / 4) + Math.PI / 8;
        const x = cx + Math.cos(a) * 166, y = cy + Math.sin(a) * 166;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // 中央太极两仪曲线
    ctx.beginPath(); ctx.arc(cx, cy, 82, -Math.PI / 2, Math.PI / 2); ctx.arc(cx, cy + 41, 41, Math.PI / 2, -Math.PI / 2, true);
    ctx.arc(cx, cy - 41, 41, Math.PI / 2, -Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy - 41, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy + 41, 12, 0, Math.PI * 2); ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }), []);
}

function useSoftGlowTexture() {
  return useMemo(() => cachedTex('softGlow', () => {
    const { c, ctx } = makeCanvas(256, 256);
    const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  }), []);
}

function useBloodOrRiftExports() { return { useBloodTexture, useRiftSlitTexture, useSoftGlowTexture }; }
void useBloodOrRiftExports;

export const Ch10Tex = {
  useStoneFloorTexture,
  useBloodTexture,
  useRiftSlitTexture,
  useSealCircleTexture,
  useSoftGlowTexture,
};

// ───────────────────────── 半件没缝完的衣裳（搭在栏杆上带垂坠布面 + 别针与垂线） ─────────────────────────
export function HalfSewnCloth({ position }) {
  const geo = useMemo(() => {
    // 布料横跨栏杆：前摆从栏杆顶 z=+0.2 垂到 z=+0.45，翻过顶面 z=-0.1 后后摆垂到 z=-0.42
    const g = new THREE.PlaneGeometry(1.05, 1.35, 10, 18);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const v = pos.getY(i); // -0.675..+0.675
      const u = (v + 0.675) / 1.35; // 0..1 沿布长
      // 顶面在 u∈[0.42,0.58] 跨过栏杆
      let y, z;
      if (u < 0.42) {
        const t = u / 0.42; // 后摆（北侧 z 负）
        y = -0.62 + t * 0.62;
        z = -0.34 + t * 0.3;
      } else if (u > 0.58) {
        const t = (u - 0.58) / 0.42; // 前摆（南侧朝玩家）
        y = -t * 0.56;
        z = 0.04 + t * 0.26;
      } else {
        y = 0;
        z = -0.04 + ((u - 0.42) / 0.16) * 0.08;
      }
      // 两侧领口略收、自然微皱
      const wave = Math.sin(x * 9.0 + u * 4.0) * 0.025 * (u < 0.42 ? 1 - u / 0.42 : Math.max(0, (u - 0.58) / 0.42));
      pos.setXYZ(i, x * (0.86 + 0.14 * Math.sin(u * Math.PI)), y + wave, z);
    }
    g.computeVertexNormals();
    return g;
  }, []);

  const map = useMemo(() => cachedTex('clothTex', () => {
    const { c, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#b9bcb4';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 3) {
      ctx.fillStyle = i % 6 === 0 ? 'rgba(70,72,66,0.12)' : 'rgba(240,240,232,0.08)';
      ctx.fillRect(i, 0, 1, 256);
      ctx.fillRect(0, i, 256, 1);
    }
    // 领口补丁（下半块，左半边缝了粗针脚、右半边只留针孔，直观看出「只缝了一半」！）
    ctx.fillStyle = '#a7a397';
    ctx.fillRect(58, 58, 140, 96);
    ctx.strokeStyle = '#827d70';
    ctx.lineWidth = 3;
    ctx.strokeRect(58, 58, 140, 96);
    ctx.strokeStyle = '#ece8da';
    ctx.lineWidth = 2.4;
    for (let x = 64; x <= 124; x += 12) {
      ctx.beginPath(); ctx.moveTo(x, 53); ctx.lineTo(x + 5, 63); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, 149); ctx.lineTo(x + 5, 159); ctx.stroke();
    }
    ctx.fillStyle = '#57534a';
    for (let x = 132; x <= 192; x += 12) {
      ctx.fillRect(x, 56, 2, 2); ctx.fillRect(x, 154, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }), []);

  return (
    <group position={position}>
      <mesh geometry={geo} material={new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide })} castShadow />
      {/* 别在针脚上的旧银针与垂在半空的半针线 */}
      <mesh position={[0.06, -0.24, 0.31]} rotation={[0, 0, 1.1]}>
        <cylinderGeometry args={[0.006, 0.002, 0.16, 6]} />
        <meshStandardMaterial color="#dfe6ef" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position={[0.13, -0.42, 0.315]} rotation={[0, 0, -0.18]}>
        <cylinderGeometry args={[0.003, 0.003, 0.34, 5]} />
        <meshBasicMaterial color="#e6e2d6" />
      </mesh>
    </group>
  );
}

/** 通用地面法阵贴图盘 */
export function GroundSealCircle({ position, radius = 3, color = '#ffd978', opacity = 0.6, spin = 0.1, dynamicOpacity }) {
  const tex = useSealCircleTexture();
  const ref = useRef();
  const mat = useRef();
  useFrame(({ clock }, dtRaw) => {
    if (ref.current && spin) ref.current.rotation.z += spin * Math.min(0.05, dtRaw || 0.016);
    if (mat.current && dynamicOpacity) mat.current.opacity = dynamicOpacity(clock.elapsedTime);
  });
  return (
    <mesh ref={ref} position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[radius * 2, radius * 2]} />
      <meshBasicMaterial ref={mat} map={tex} color={color} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}
