import { useTexture } from '@react-three/drei';
import { standTextureUrl } from '../../story/thumbAssetUrls';
import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { publicUrl } from '../../../../lib/publicUrl';
import { FxLight } from '../../fx/FxLight';
import { CH7_MODELS } from './ch7Models';
import { boxPart, cylPart, ballPart, beamBetween, mergeParts } from './ch7Geometry';

/**
 * 第七章静态景物合批：同一个 GLB 的同一色调合成一组 InstancedMesh。
 * 几十个店铺、上百个箱罐陶罐和石头总共只有几十个 draw call。
 */

const MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  metalness: 0,
  flatShading: true,
  side: THREE.DoubleSide,
});

const templatePromises = new Map();
const resolvedTemplates = new Map();
// 原始 glTF 按文件 URL 只下载解析一次：同一模型换 tint 只重新烘焙顶点色，不再重复 loadAsync 解析整份 GLB
const rawGltfPromises = new Map();
const BUCKET_SIZE = 32;

function tplCacheKey(model, tint, models) {
  return `${(models && models[model]) || model}|${tint ?? 1}`;
}

function loadRawGltf(url) {
  if (!rawGltfPromises.has(url)) rawGltfPromises.set(url, new GLTFLoader().loadAsync(url));
  return rawGltfPromises.get(url);
}

function bakeTemplate(gltf, tint) {
  gltf.scene.updateMatrixWorld(true);
  const geos = [];
  gltf.scene.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    const onlyTransparent = mats.every((m) => m && (m.transparent || (m.opacity != null && m.opacity < 0.9)));
    if (onlyTransparent) return;
    let g = node.geometry.clone();
    if (g.index) {
      const ni = g.toNonIndexed();
      g.dispose();
      g = ni;
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    }
    g.applyMatrix4(node.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const src = node.geometry.getAttribute('color');
    for (let i = 0; i < n; i++) {
      col[i * 3] = 1;
      col[i * 3 + 1] = 1;
      col[i * 3 + 2] = 1;
    }
    // 若原网格带 COLOR_0，按三角形展开后的索引重取颜色，保留细节
    if (src && node.geometry.getIndex()) {
      const idx = node.geometry.getIndex();
      for (let i = 0; i < n && i < idx.count; i++) {
        const vi = idx.getX(i);
        col[i * 3] = src.getX(vi);
        col[i * 3 + 1] = src.getY(vi);
        col[i * 3 + 2] = src.getZ(vi);
      }
    } else if (src) {
      for (let i = 0; i < n; i++) {
        col[i * 3] = src.getX(i);
        col[i * 3 + 1] = src.getY(i);
        col[i * 3 + 2] = src.getZ(i);
      }
    }
    // 若材质本身有非白颜色，也乘进去（不覆盖 COLOR_0 的白色基底）
    const baseM = mats.find((m) => m && m.color);
    if (baseM && baseM.color) {
      for (let i = 0; i < n; i++) {
        col[i * 3] *= baseM.color.r;
        col[i * 3 + 1] *= baseM.color.g;
        col[i * 3 + 2] *= baseM.color.b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  });
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (geos.length > 1) geos.forEach((g) => g.dispose());
  if (!merged) throw new Error('第七章模型没有不透明网格');
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  merged.translate(-cx, -box.min.y, -cz);
  if (tint != null && tint !== 1) {
    let r = 1;
    let g = 1;
    let b = 1;
    if (typeof tint === 'number') r = g = b = Math.pow(tint, 2.2);
    else {
      const c = new THREE.Color(tint);
      r = c.r;
      g = c.g;
      b = c.b;
    }
    const attr = merged.getAttribute('color');
    for (let i = 0; i < attr.count; i++) {
      attr.setXYZ(i, attr.getX(i) * r, attr.getY(i) * g, attr.getZ(i) * b);
    }
    attr.needsUpdate = true;
  }
  merged.computeBoundingSphere();
  return { geometry: merged };
}

function getTemplate(model, tint, models = CH7_MODELS) {
  const key = tplCacheKey(model, tint, models);
  if (templatePromises.has(key)) return templatePromises.get(key);
  const rel = models[model];
  if (!rel) return Promise.reject(new Error(`未知第七章模型: ${model}`));
  const task = loadRawGltf(publicUrl(rel)).then((gltf) => {
    const tpl = bakeTemplate(gltf, tint);
    resolvedTemplates.set(key, tpl);
    return tpl;
  });
  templatePromises.set(key, task);
  return task;
}

function ModelBatch({ model, tint, items, yAt, models = CH7_MODELS, castShadow = true }) {
  const ref = useRef();
  const key = tplCacheKey(model, tint, models);
  const [tpl, setTpl] = useState(() => resolvedTemplates.get(key) || null);

  useEffect(() => {
    let alive = true;
    setTpl(resolvedTemplates.get(key) || null);
    getTemplate(model, tint, models).then(
      (t) => { if (alive) setTpl(t); },
      (err) => console.warn('[ch7 模型加载失败]', model, err),
    );
    return () => { alive = false; };
  }, [model, tint, key, models]);

  const matrices = useMemo(() => {
    if (!tpl) return [];
    const dummy = new THREE.Object3D();
    return items.map((it) => {
      const baseY = it.y != null ? it.y : (yAt ? yAt(it.x, it.z) : 0);
      const y = baseY + (it.yOffset || 0) + (it.lift || 0);
      const s = Array.isArray(it.scale) ? it.scale : [it.scale ?? 1, it.scale ?? 1, it.scale ?? 1];
      dummy.position.set(it.x, y, it.z);
      dummy.rotation.set(it.rx || 0, it.yaw || 0, it.rz || 0);
      dummy.scale.set(s[0], s[1], s[2]);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    });
  }, [tpl, items, yAt]);

  useLayoutEffect(() => {
    if (!ref.current || !tpl) return;
    matrices.forEach((m, i) => ref.current.setMatrixAt(i, m));
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere?.(); // 矩阵写入后同步包围球，开启视锥/阴影裁剪也不会误剔
  }, [matrices, tpl]);

  const args = useMemo(() => (tpl ? [tpl.geometry, MATERIAL, matrices.length] : null), [tpl, matrices.length]);
  if (!tpl || !matrices.length || !args) return null;
  return (
    <instancedMesh
      key={tpl.geometry.uuid}
      ref={ref}
      args={args}
      castShadow={castShadow}
      receiveShadow
      frustumCulled={true}
    />
  );
}

export function InstancedPack({ items = [], yAt, models = CH7_MODELS }) {
  // 按 32m 空间网格分桶并透传 noShadow：静态实例包围球在 28m 阴影视锥外的桶不再每帧进阴影 pass 和主 pass。
  // 维护约束：InstancedPack/ModelBatch 仅用于静态摆件（挂载时算一次包围球）；运行中会移动位移的物体勿放这里，请用单件 <Vendor>。
  const groups = useMemo(() => {
    const map = new Map();
    for (const it of items) {
      const tint = it.tint ?? 1;
      const noShadow = Boolean(it.noShadow);
      const key = `${it.model}|${tint}|${noShadow ? 1 : 0}|${Math.floor((it.x || 0) / BUCKET_SIZE)}|${Math.floor((it.z || 0) / BUCKET_SIZE)}`;
      if (!map.has(key)) map.set(key, { key, model: it.model, tint, castShadow: !noShadow, list: [] });
      map.get(key).list.push(it);
    }
    return Array.from(map.values());
  }, [items]);
  return (
    <group>
      {groups.map((g) => (
        <Suspense key={g.key} fallback={null}>
          <ModelBatch model={g.model} tint={g.tint} items={g.list} yAt={yAt} models={models} castShadow={g.castShadow} />
        </Suspense>
      ))}
    </group>
  );
}

/** 已经合并好的大几何：地面石板、拱门、屋顶、石环、城门。 */
export function StaticGeo({ geometry, roughness = 0.92, metalness = 0, castShadow = true, receiveShadow = true }) {
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow={castShadow} receiveShadow={receiveShadow}>
      <meshStandardMaterial vertexColors roughness={roughness} metalness={metalness} flatShading side={THREE.DoubleSide} />
    </mesh>
  );
}

export function GlowGeo({ geometry, opacity = 1 }) {
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry || !geometry.attributes.position || geometry.attributes.position.count === 0) return null;
  return (
    <mesh geometry={geometry} renderOrder={4}>
      <meshBasicMaterial vertexColors transparent={opacity < 1} opacity={opacity} toneMapped={false} fog={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ---------------- 亡魂群像（5 种生活姿态） ---------------- */

function ghostGeo(pose) {
  const white = '#eef2f5';
  const dim = '#b8c3cc';
  const dark = '#8d99a5';
  const list = [];
  // 长袍与身体
  cylPart(list, 0.22, 0.3, 1.05, 8, white, 0, 0.66, 0);
  cylPart(list, 0.2, 0.22, 0.34, 8, white, 0, 1.18, 0);
  // 肩与颈
  ballPart(list, 0.24, white, 0, 1.24, 0, [1.2, 0.55, 0.8], 0);
  cylPart(list, 0.07, 0.08, 0.16, 6, dim, 0, 1.38, 0.01);
  // 低垂的头与发髻
  const headTilt = pose === 3 ? 0.42 : pose === 4 ? 0.3 : 0.2;
  const hx = 0;
  const hz = pose === 3 ? 0.07 : 0.03;
  ballPart(list, 0.135, dim, hx, 1.54, hz, [0.92, 1.15, 0.96], 1);
  ballPart(list, 0.11, dark, 0, 1.64 + (0.2 - headTilt) * 0.1, hz - 0.03, [1, 0.7, 1.05], 0);

  if (pose === 0) {
    // 站着等人，双手垂在身前
    for (const s of [-1, 1]) {
      beamBetween(list, [0.2 * s, 1.24, 0], [0.24 * s, 0.86, 0.04], 0.11, 0.11, white);
      beamBetween(list, [0.24 * s, 0.86, 0.04], [0.08 * s, 0.72, 0.2], 0.09, 0.09, white);
      ballPart(list, 0.055, dim, 0.08 * s, 0.7, 0.22, [1, 1, 1], 0);
    }
  } else if (pose === 1) {
    // 柜台后算账，两手停在算盘上
    for (const s of [-1, 1]) {
      beamBetween(list, [0.2 * s, 1.24, 0], [0.24 * s, 1.02, 0.18], 0.1, 0.1, white);
      beamBetween(list, [0.24 * s, 1.02, 0.18], [0.11 * s, 1.03, 0.38], 0.085, 0.085, white);
      ballPart(list, 0.052, dim, 0.1 * s, 1.02, 0.4, [1, 0.7, 1], 0);
    }
  } else if (pose === 2) {
    // 抱着一包布
    boxPartGhost(list, 0, 1.02, 0.25, 0.34, 0.28, 0.2, '#cfd8df');
    for (const s of [-1, 1]) {
      beamBetween(list, [0.2 * s, 1.24, 0], [0.28 * s, 0.96, 0.15], 0.1, 0.1, white);
      beamBetween(list, [0.28 * s, 0.96, 0.15], [0.13 * s, 1.0, 0.31], 0.085, 0.085, white);
    }
  } else if (pose === 3) {
    // 微弯着腰择菜/看篮
    beamBetween(list, [0.18, 1.24, 0], [0.28, 0.88, 0.12], 0.1, 0.1, white);
    beamBetween(list, [0.28, 0.88, 0.12], [0.22, 0.62, 0.28], 0.08, 0.08, white);
    cylPart(list, 0.2, 0.15, 0.16, 8, '#c9c1b2', 0.22, 0.5, 0.28);
    beamBetween(list, [-0.18, 1.24, 0], [-0.26, 0.95, 0.2], 0.1, 0.1, white);
    beamBetween(list, [-0.26, 0.95, 0.2], [-0.14, 0.72, 0.34], 0.08, 0.08, white);
  } else {
    // 守着铺门，双手拢在袖里
    for (const s of [-1, 1]) {
      beamBetween(list, [0.2 * s, 1.24, 0], [0.23 * s, 0.98, 0.13], 0.11, 0.11, white);
      beamBetween(list, [0.23 * s, 0.98, 0.13], [0.05 * s, 1.0, 0.25], 0.1, 0.1, white);
    }
  }
  return mergeParts(list);
}

function boxPartGhost(list, x, y, z, w, h, d, color) {
  boxPart(list, w, h, d, color, x, y, z);
}

const ghostTemplates = new Map();
function getGhostTemplate(pose) {
  if (!ghostTemplates.has(pose)) ghostTemplates.set(pose, ghostGeo(pose));
  return ghostTemplates.get(pose);
}

function GhostGroup({ pose, list, yAt }) {
  const ref = useRef();
  const geo = getGhostTemplate(pose);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#c6d1da',
    emissive: '#3d4a57',
    emissiveIntensity: 0.32,
    transparent: true,
    opacity: 0.52,
    roughness: 1,
    metalness: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  }), []);
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const ph = (it.phase ?? i * 1.71);
      const y = (yAt ? yAt(it.x, it.z) : 0) + Math.sin(t * 0.6 + ph) * 0.012;
      dummy.position.set(it.x, y, it.z);
      dummy.rotation.set(0, it.yaw + Math.sin(t * 0.45 + ph) * 0.045, Math.sin(t * 0.7 + ph) * 0.018);
      dummy.scale.setScalar(it.scale ?? 1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });

  useLayoutEffect(() => {
    if (!ref.current) return;
    const c = new THREE.Color();
    list.forEach((it, i) => {
      c.set(it.color || (i % 3 === 0 ? '#b7c0c6' : i % 3 === 1 ? '#a7b3bc' : '#c0c5c4'));
      ref.current.setColorAt(i, c);
    });
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [list]);

  return (
    <instancedMesh
      ref={ref}
      args={[geo, mat, list.length]}
      frustumCulled={false}
      renderOrder={3}
      castShadow={false}
      receiveShadow={false}
    />
  );
}

export function GhostCrowd({ ghosts = [], yAt }) {
  const groups = useMemo(() => {
    const m = new Map();
    for (const g of ghosts) {
      const p = g.pose ?? 0;
      if (!m.has(p)) m.set(p, []);
      m.get(p).push(g);
    }
    return Array.from(m.entries());
  }, [ghosts]);
  if (!ghosts.length) return null;
  return (
    <group>
      {groups.map(([pose, list]) => (
        <GhostGroup key={pose} pose={pose} list={list} yAt={yAt} />
      ))}
    </group>
  );
}

/* ---------------- 立绘人物（固定朝向，不追镜头） ---------------- */

function StoryStandInner({ url, x, y, z, height = 1.72, yaw = 0 }) {
  const map = useTexture(standTextureUrl(url));
  const ref = useRef();
  map.colorSpace = THREE.SRGBColorSpace;
  const aspect = map.image?.width && map.image?.height ? map.image.width / map.image.height : 0.36;
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.scale.y = 1 + Math.sin(t * 1.1) * 0.006;
  });
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <circleGeometry args={[0.36, 16]} />
        <meshBasicMaterial color="#080a0d" transparent opacity={0.5} depthWrite={false} />
      </mesh>
      <mesh ref={ref} position={[0, height / 2, 0]}>
        <planeGeometry args={[height * aspect, height]} />
        <meshBasicMaterial map={map} transparent alphaTest={0.2} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

export function StoryStand(props) {
  return (
    <Suspense fallback={null}>
      <StoryStandInner {...props} />
    </Suspense>
  );
}

export function WarmLamps({ lamps = [], yAt }) {
  return (
    <group>
      {lamps.map((l, i) => {
        const y = (l.y != null ? l.y : yAt ? yAt(l.x, l.z) : 0) + (l.lift ?? 2.0);
        return (
          <group key={i}>
            <FxLight
              position={[l.x, y, l.z]}
              color={l.color || '#ffb066'}
              intensity={l.intensity ?? 3.2}
              distance={l.distance ?? 11}
              decay={l.decay ?? 2}
            />
            {l.core !== false ? (
              <mesh position={[l.x, y, l.z]}>
                <sphereGeometry args={[l.coreSize ?? 0.06, 8, 6]} />
                <meshBasicMaterial color={l.coreColor || '#ffd18c'} toneMapped={false} fog={false} />
              </mesh>
            ) : null}
            {l.halo !== false && l.intensity > 0.8 ? (
              <mesh position={[l.x, y, l.z]} renderOrder={5}>
                <sphereGeometry args={[l.haloSize ?? 0.48, 10, 8]} />
                <meshBasicMaterial color={l.color || '#ffb066'} transparent opacity={0.14} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
              </mesh>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}


const plaqueTexCache = new Map();
function plaqueTexture(lines, w, h, bg = '#2d241e', fg = '#d8c6a0') {
  const key = `${lines.join('/')}|${w}|${h}|${bg}|${fg}`;
  if (plaqueTexCache.has(key)) return plaqueTexCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.max(128, Math.min(640, Math.round(512 * (h / w))));
  const g = canvas.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = i % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,230,190,0.05)';
    g.lineWidth = 2;
    const yy = ((i + 0.5) / 14) * canvas.height;
    g.beginPath();
    g.moveTo(0, yy);
    g.bezierCurveTo(canvas.width * 0.3, yy + 5, canvas.width * 0.7, yy - 5, canvas.width, yy);
    g.stroke();
  }
  g.strokeStyle = '#19130f';
  g.lineWidth = 12;
  g.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
  g.strokeStyle = '#6e5a3e';
  g.lineWidth = 3;
  g.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const maxChars = Math.max(...lines.map((l) => [...l].length), 1);
  const fs = Math.floor(Math.min(canvas.height / (lines.length + 0.65), (canvas.width * 0.84) / maxChars));
  g.font = `600 ${fs}px "Songti SC", "STSong", "Kaiti SC", "KaiTi", serif`;
  g.fillStyle = fg;
  const lineStep = fs * 1.18;
  const startY = canvas.height * 0.5 - ((lines.length - 1) * lineStep) / 2;
  lines.forEach((line, i) => {
    g.fillText(line, canvas.width * 0.5, startY + i * lineStep);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  plaqueTexCache.set(key, tex);
  return tex;
}

/** 第七章中文门匾/木牌：字号按牌面撑满，可贴墙也可立双柱。y 为牌面中心的离地高度（相对地面 groundY）。 */
export function Ch7Plaque({ x, z, groundY = 0, lift = 1.8, lines, yaw = 0, w = 1.4, h = 0.7, posts = false, bg, fg }) {
  const tex = useMemo(() => plaqueTexture(lines, w, h, bg, fg), [lines.join('/'), w, h, bg, fg]);
  const cy = groundY + lift;
  const postTop = cy + h * 0.5 + 0.12;
  const postH = Math.max(0.2, postTop - groundY);
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      {posts ? (
        [-w * 0.36, w * 0.36].map((px, i) => (
          <mesh key={i} position={[px, groundY + postH * 0.5, -0.06]} castShadow receiveShadow>
            <boxGeometry args={[0.12, postH, 0.12]} />
            <meshStandardMaterial color="#2b211a" roughness={0.95} />
          </mesh>
        ))
      ) : null}
      <mesh position={[0, cy, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + 0.1, h + 0.1, 0.08]} />
        <meshStandardMaterial color="#261d16" roughness={0.95} />
      </mesh>
      <mesh position={[0, cy, 0.044]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0, cy, -0.044]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}
