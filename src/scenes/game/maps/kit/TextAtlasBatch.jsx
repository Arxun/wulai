import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * 带汉字木牌 / 纸签 / 布幌文字图集合批：
 * - 同一批里字样/底色/字号/宽高完全相同的牌子只画一格，UV 各自指向同一格（像素与逐块各画一格完全一致）；
 * - 全批唯一样式 ≤64 时合并为 1 个 mesh（1 draw）；超过 64 才拆下一块，材质 FrontSide 正反面由调用方给两块面片；
 * - 图集画布宽 2048，高度按实际唯一行数取 256/512/1024/2048 的 2 的幂，告别每块图都 2048²（单张 21.3MiB 显存）；
 * - textureCache 带引用计数 + 仅空闲项（refs===0）的有界 LRU，绝不 dispose 仍挂在场景上的贴图；
 * - 缓存键含 texH，跨地图回访同内容命中复用；闲置超额才 dispose 释放 GPU 纹理并解除 canvas 强引用。
 */

export const ATLAS_SIZE = 2048;
export const ATLAS_COLS = 8;
export const ATLAS_CELL = ATLAS_SIZE / ATLAS_COLS; // 256
const CHUNK_CAPACITY = ATLAS_COLS * ATLAS_COLS;
const MAX_IDLE_TEXTURES = 6;

const textureCache = new Map();
let lruClock = 0;

// 维护约束：key 必须涵盖 drawCell 用到的全部绘制参数；以后若给 drawCell 新增绘制字段（如副标题 sub/字重），必须同步加进本 key，否则只有新字段不同的字牌会误共用同一格。
function itemStyleKey(it) {
  return `${it.text}|${it.bg}|${it.fg}|${it.edge}|${it.vertical ? 1 : 0}|${it.fontSize || 0}|${it.w}|${it.h}`;
}

export function atlasChunkKey(items) {
  return items.map(itemStyleKey).join('~');
}

/** 某一块牌子在 256×256 格子里实际绘制的矩形（保持 w:h 物理比例，汉字不拉变形）。 */
export function cellRectFor(item) {
  const aspect = Math.max(0.08, (item.w || 1) / (item.h || 1));
  const maxD = ATLAS_CELL - 6;
  let dw = maxD;
  let dh = dw / aspect;
  if (dh > maxD) {
    dh = maxD;
    dw = dh * aspect;
  }
  return { dw, dh };
}

/** 按唯一格数求 2 的幂画布高度（256–2048），保证 mipmap 在所有 GPU 正常生成。 */
export function atlasHeightForCount(uniqueCount) {
  const rows = Math.max(1, Math.ceil(uniqueCount / ATLAS_COLS));
  let h = ATLAS_CELL;
  while (h < rows * ATLAS_CELL && h < ATLAS_SIZE) h *= 2;
  return h;
}

/** 把 items 按唯一样式上限 64 分块（相同样式跨块不拆，保证单块图集内唯一格数 ≤64）。 */
export function chunkItemsByUniqueCap(items) {
  const chunks = [];
  let cur = [];
  let keys = new Set();
  for (const it of items || []) {
    const k = itemStyleKey(it);
    if (!keys.has(k) && keys.size >= CHUNK_CAPACITY && cur.length) {
      chunks.push(cur);
      cur = [];
      keys = new Set();
    }
    cur.push(it);
    keys.add(k);
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

/**
 * 纯函数：按 items 顺序返回每块牌子面片的 UV 四角（相同字样共享同一格 UV），以及去重后的唯一绘制列表。
 * v 分母用实际画布高度 texH（宽 2048 不变），格子内部像素矩形与原版逐字一致。
 */
export function computeAtlasUVs(items, texW = ATLAS_SIZE, texH = ATLAS_SIZE) {
  const keyToSlot = new Map();
  const uniqueItems = [];
  for (const it of items) {
    const k = itemStyleKey(it);
    if (!keyToSlot.has(k)) {
      keyToSlot.set(k, uniqueItems.length);
      uniqueItems.push(it);
    }
  }
  const uvs = items.map((it) => {
    const slot = keyToSlot.get(itemStyleKey(it));
    const col = slot % ATLAS_COLS;
    const row = Math.floor(slot / ATLAS_COLS);
    const cx = col * ATLAS_CELL;
    const cy = row * ATLAS_CELL;
    const { dw, dh } = cellRectFor(it);
    const px = cx + (ATLAS_CELL - dw) / 2;
    const py = cy + (ATLAS_CELL - dh) / 2;
    const pad = 0.5;
    const u0 = (px + pad) / texW;
    const u1 = (px + dw - pad) / texW;
    const vTop = 1 - (py + pad) / texH;
    const vBot = 1 - (py + dh - pad) / texH;
    return [u0, vTop, u1, vTop, u0, vBot, u1, vBot];
  });
  return { uvs, uniqueItems };
}

/** 纯函数：兼容旧调用——按 items 顺序独占一格计算 UV（默认 2048×2048 与旧公式数值完全一致）。 */
export function computeChunkUVs(items, texW = ATLAS_SIZE, texH = ATLAS_SIZE) {
  const uvs = [];
  items.forEach((it, i) => {
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    const cx = col * ATLAS_CELL;
    const cy = row * ATLAS_CELL;
    const { dw, dh } = cellRectFor(it);
    const px = cx + (ATLAS_CELL - dw) / 2;
    const py = cy + (ATLAS_CELL - dh) / 2;
    const pad = 0.5;
    const u0 = (px + pad) / texW;
    const u1 = (px + dw - pad) / texW;
    const vTop = 1 - (py + pad) / texH;
    const vBot = 1 - (py + dh - pad) / texH;
    uvs.push([u0, vTop, u1, vTop, u0, vBot, u1, vBot]);
  });
  return uvs;
}

function drawCell(g, item, px, py, dw, dh) {
  const bg = item.bg ?? '#34261c';
  const fg = item.fg ?? '#e8d4ad';
  const edge = item.edge ?? '#7d5e3d';
  g.save();
  g.beginPath();
  g.rect(px, py, dw, dh);
  g.clip();
  g.fillStyle = bg;
  g.fillRect(px, py, dw, dh);

  // 轻木纹（横向细线）
  for (let i = 0; i < 9; i++) {
    const yy = py + ((i + 0.5) / 9) * dh;
    g.strokeStyle = i % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,235,205,0.05)';
    g.lineWidth = Math.max(1, dw * 0.008);
    g.beginPath();
    g.moveTo(px, yy);
    g.bezierCurveTo(px + dw * 0.35, yy - dh * 0.02, px + dw * 0.7, yy + dh * 0.02, px + dw, yy);
    g.stroke();
  }

  const bw = Math.max(3, Math.min(dw, dh) * 0.055);
  g.strokeStyle = edge;
  g.lineWidth = bw;
  g.strokeRect(px + bw * 0.5, py + bw * 0.5, dw - bw, dh - bw);

  const innerW = dw - bw * 4;
  const innerH = dh - bw * 4;
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const family = '"Songti SC", "STSong", "Kaiti SC", "KaiTi", serif';

  if (item.vertical) {
    const cols = String(item.text).split('\n').filter(Boolean);
    const maxChars = Math.max(1, ...cols.map((c) => [...c].length));
    const fs = item.fontSize || Math.min((innerW * 0.9) / Math.max(1, cols.length) * 0.86, (innerH * 0.94) / maxChars);
    g.font = `600 ${Math.round(fs)}px ${family}`;
    const colStep = innerW / Math.max(1, cols.length);
    cols.forEach((col, ci) => {
      const chars = [...col];
      const cx = px + dw / 2 + innerW / 2 - colStep * (ci + 0.5);
      const stepY = fs * 1.12;
      const startY = py + dh / 2 - ((chars.length - 1) * stepY) / 2;
      chars.forEach((ch, i) => {
        g.fillText(ch, cx, startY + i * stepY);
      });
    });
  } else {
    const lines = String(item.text).split('\n');
    const maxChars = Math.max(1, ...lines.map((l) => [...l].length));
    const fs = item.fontSize || Math.min((innerW * 0.9) / maxChars, (innerH * 0.9) / (lines.length * 1.24));
    g.font = `600 ${Math.round(fs)}px ${family}`;
    const stepY = fs * 1.24;
    const startY = py + dh / 2 - ((lines.length - 1) * stepY) / 2;
    lines.forEach((line, i) => {
      g.fillText(line, px + dw / 2, startY + i * stepY);
    });
  }
  g.restore();
}

/** 仅淘汰 refs===0 的空闲贴图；使用中的贴图绝不释放。 */
function evictIdleTextures() {
  const idle = [];
  for (const [key, entry] of textureCache) {
    if (entry.refs === 0) idle.push([key, entry]);
  }
  if (idle.length <= MAX_IDLE_TEXTURES) return;
  idle.sort((a, b) => a[1].lastUsed - b[1].lastUsed);
  const dropCount = idle.length - MAX_IDLE_TEXTURES;
  for (let i = 0; i < dropCount; i++) {
    const [key, entry] = idle[i];
    textureCache.delete(key);
    entry.tex.dispose();
  }
}

function buildChunkTexture(uniqueItems, texH) {
  const key = `${texH}::${atlasChunkKey(uniqueItems)}`;
  const hit = textureCache.get(key);
  if (hit) {
    hit.lastUsed = ++lruClock;
    return { cacheKey: key, entry: hit };
  }
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = texH;
  const g = canvas.getContext('2d');
  g.fillStyle = '#34261c';
  g.fillRect(0, 0, ATLAS_SIZE, texH);
  uniqueItems.forEach((it, i) => {
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    const cx = col * ATLAS_CELL;
    const cy = row * ATLAS_CELL;
    const { dw, dh } = cellRectFor(it);
    const px = cx + (ATLAS_CELL - dw) / 2;
    const py = cy + (ATLAS_CELL - dh) / 2;
    drawCell(g, it, px, py, dw, dh);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  const entry = { tex, refs: 0, lastUsed: ++lruClock };
  textureCache.set(key, entry);
  evictIdleTextures();
  return { cacheKey: key, entry };
}

function mergeItemPlanes(items, uvs) {
  const geos = [];
  items.forEach((it, i) => {
    const w = it.w ?? 1;
    const h = it.h ?? 0.4;
    const plane = new THREE.PlaneGeometry(w, h).toNonIndexed();
    const [u0, vTop, u1, , , , , vBot] = uvs[i];
    const uvAttr = plane.getAttribute('uv');
    const orig = Float32Array.from(uvAttr.array);
    for (let k = 0; k < uvAttr.count; k++) {
      const ou = orig[k * 2];
      const ov = orig[k * 2 + 1];
      uvAttr.setXY(k, u0 + ou * (u1 - u0), vBot + ov * (vTop - vBot));
    }
    for (const name of Object.keys(plane.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') plane.deleteAttribute(name);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(it.rx || 0, it.yaw || 0, it.rz || 0, 'YXZ'));
    m.compose(new THREE.Vector3(it.x || 0, it.y || 0, it.z || 0), q, new THREE.Vector3(1, 1, 1));
    plane.applyMatrix4(m);
    geos.push(plane);
  });
  if (!geos.length) return new THREE.BufferGeometry();
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  merged.computeBoundingSphere();
  return merged;
}

function AtlasChunk({ items, contentKey }) {
  // 按内容 key memo：调用方传入新数组引用但内容相同（如对话开闭重建）时不重复合并几何
  const data = useMemo(() => {
    void contentKey;
    const { uvs, uniqueItems } = computeAtlasUVs(items);
    const texH = atlasHeightForCount(uniqueItems.length);
    const built = buildChunkTexture(uniqueItems, texH);
    const geometry = mergeItemPlanes(items, uvs);
    return { cacheKey: built.cacheKey, tex: built.entry.tex, geometry };
  }, [contentKey]);

  useEffect(() => {
    const entry = textureCache.get(data.cacheKey);
    if (entry) {
      entry.refs += 1;
      entry.lastUsed = ++lruClock;
    }
    return () => {
      const cur = textureCache.get(data.cacheKey);
      if (cur) {
        cur.refs = Math.max(0, cur.refs - 1);
        cur.lastUsed = ++lruClock;
      }
      data.geometry.dispose();
      evictIdleTextures();
    };
  }, [data]);

  return (
    <mesh geometry={data.geometry} renderOrder={2}>
      <meshBasicMaterial map={data.tex} toneMapped={false} side={THREE.FrontSide} />
    </mesh>
  );
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function TextAtlasBatch({ items = [] }) {
  const contentKey = atlasChunkKey(items);
  const chunks = useMemo(() => {
    void contentKey;
    return chunkItemsByUniqueCap(items);
  }, [contentKey]);
  if (!items.length) return null;
  return (
    <group>
      {chunks.map((list, i) => (
        <AtlasChunk
          key={`${i}:${hashStr(atlasChunkKey(list))}`}
          items={list}
          contentKey={atlasChunkKey(list)}
        />
      ))}
    </group>
  );
}
