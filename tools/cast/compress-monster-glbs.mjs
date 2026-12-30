#!/usr/bin/env node
/**
 * 怪物（或任意静态 GLB）位级无损压缩工具：
 * - 几何/蒙皮/骨骼/动作/索引：EXT_meshopt_compression 无损模式（INDICES 32/16 位索引、ATTRIBUTES 不加 filter；
 *   个别 stride 非 4 倍数的小 accessor 保留未压缩 bufferView 混用，同样是逐字节零差异）；
 * - PNG 贴图：可选无损 WebP（lossless=True）并 PIL 解码回 RGBA 与原图逐像素比对完全一致才采用；
 * - 每个压缩 accessor 写盘前用 Three MeshoptDecoder 解码并逐字节比对原数据，任一字节不同立即中止；
 * - 只有整包体积比原文件缩小 ≥15% 才原子替换原路径（原名不变，URL 契约/JSON 结构字段不变）。
 *
 * 用法：
 *   node tools/cast/compress-monster-glbs.mjs            # 处理 public/models/monsters 下全部 .glb（满足条件的替换）
 *   node tools/cast/compress-monster-glbs.mjs --files public/models/monsters/wyrm.glb ...
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const COMP_SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
const NUM_COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const pad4 = (n) => (4 - (n % 4)) % 4;

function parseGlb(buf) {
  if (buf.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a GLB');
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jsonLen));
  return { json, bin };
}

function buildGlb(outJson, binBuf) {
  const totalBinLen = binBuf.length + pad4(binBuf.length);
  outJson.buffers = [{ byteLength: totalBinLen }];
  let jsonBuf = Buffer.from(JSON.stringify(outJson), 'utf8');
  const jp = pad4(jsonBuf.length);
  if (jp) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jp, 0x20)]);
  const binFinal = totalBinLen > binBuf.length ? Buffer.concat([binBuf, Buffer.alloc(totalBinLen - binBuf.length)]) : binBuf;
  const totalLen = 12 + 8 + jsonBuf.length + 8 + binFinal.length;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binFinal.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, jsonBuf, bh, binFinal]);
}

function readBaseline(abs) {
  const onDisk = fs.readFileSync(abs);
  const { json } = parseGlb(onDisk);
  if ((json.extensionsUsed || []).includes('EXT_meshopt_compression')) {
    // 幂等：已压缩过则从 git HEAD 取未压缩原版作为输入基准
    const rel = path.relative(ROOT, abs).split(path.sep).join('/');
    const gitBuf = execFileSync('git', ['show', `HEAD:${rel}`], { maxBuffer: 64 * 1024 * 1024 });
    return gitBuf;
  }
  return onDisk;
}

async function compressOne(filePath, webpDecisions) {
  const abs = path.isAbsolute(filePath) ? filePath : path.join(ROOT, filePath);
  const origBuf = readBaseline(abs);
  const { json, bin } = parseGlb(origBuf);

  const indexAcc = new Set();
  for (const mesh of json.meshes || []) {
    for (const p of mesh.primitives || []) if (p.indices !== undefined) indexAcc.add(p.indices);
  }

  const chunks = [];
  let binLen = 0;
  function pushAligned(u8) {
    const ap = pad4(binLen);
    if (ap) { chunks.push(Buffer.alloc(ap)); binLen += ap; }
    const off = binLen;
    chunks.push(Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength));
    binLen += u8.byteLength;
    return off;
  }

  const newBufferViews = [];
  // 仅 POSITION 访问器按 glTF 规范保留 min/max（供包围盒），动画/UV/权重等非 POSITION 去掉非必需 min/max 节省 JSON
  const positionAcc = new Set();
  for (const mesh of json.meshes || []) {
    for (const pr of mesh.primitives || []) if (pr.attributes?.POSITION !== undefined) positionAcc.add(pr.attributes.POSITION);
  }
  const newAccessors = json.accessors.map((a, idx) => {
    const cp = { ...a };
    if (!positionAcc.has(idx)) { delete cp.min; delete cp.max; }
    return cp;
  });
  const usedSourceBvs = new Set();

  for (let ai = 0; ai < json.accessors.length; ai++) {
    const a = json.accessors[ai];
    if (a.bufferView === undefined) continue;
    const srcBv = json.bufferViews[a.bufferView];
    usedSourceBvs.add(a.bufferView);
    const elemBytes = COMP_SIZE[a.componentType] * NUM_COMP[a.type];
    const srcStride = srcBv.byteStride || elemBytes;
    const base = (srcBv.byteOffset || 0) + (a.byteOffset || 0);
    const raw = new Uint8Array(a.count * elemBytes);
    for (let k = 0; k < a.count; k++) raw.set(bin.subarray(base + k * srcStride, base + k * srcStride + elemBytes), k * elemBytes);

    const na = { ...newAccessors[ai] };
    delete na.byteOffset;

    if (indexAcc.has(ai) && (elemBytes === 2 || elemBytes === 4)) {
      // 32/16 位索引统一走 INDICES 无损序列编码（byteStride 保持与 componentType 一致的 2 或 4）
      const comp = MeshoptEncoder.encodeGltfBuffer(raw, a.count, elemBytes, 'INDICES');
      const dec = new Uint8Array(raw.length);
      await MeshoptDecoder.decodeGltfBuffer(dec, a.count, elemBytes, comp, 'INDICES', undefined);
      if (Buffer.compare(Buffer.from(dec), Buffer.from(raw)) !== 0) throw new Error(`index loss at acc ${ai} in ${abs}`);
      const off = pushAligned(comp);
      newBufferViews.push({
        buffer: 0, byteOffset: 0, byteLength: raw.length,
        extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: off, byteLength: comp.length, byteStride: elemBytes, count: a.count, mode: 'INDICES' } },
      });
      na.bufferView = newBufferViews.length - 1;
    } else if (elemBytes % 4 === 0) {
      const comp = MeshoptEncoder.encodeGltfBuffer(raw, a.count, elemBytes, 'ATTRIBUTES');
      const dec = new Uint8Array(raw.length);
      await MeshoptDecoder.decodeGltfBuffer(dec, a.count, elemBytes, comp, 'ATTRIBUTES', undefined);
      if (Buffer.compare(Buffer.from(dec), Buffer.from(raw)) !== 0) throw new Error(`attr loss at acc ${ai} in ${abs}`);
      const off = pushAligned(comp);
      newBufferViews.push({
        buffer: 0, byteOffset: 0, byteLength: raw.length,
        extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: off, byteLength: comp.length, byteStride: elemBytes, count: a.count, mode: 'ATTRIBUTES' } },
      });
      na.bufferView = newBufferViews.length - 1;
    } else {
      // 非 4 对齐小属性：原字节原样存未压缩 bufferView（零差异）
      const off = pushAligned(raw);
      newBufferViews.push({ buffer: 0, byteOffset: off, byteLength: raw.length });
      na.bufferView = newBufferViews.length - 1;
    }
    newAccessors[ai] = na;
  }

  // 图片（已用无损 WebP 或原图字节）
  const newImages = (json.images || []).map((im) => ({ ...im }));
  const webpImageIdx = new Set();
  (json.images || []).forEach((im, idx) => {
    if (im.bufferView === undefined) return;
    usedSourceBvs.add(im.bufferView);
    const bv = json.bufferViews[im.bufferView];
    const origSlice = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    let bytes = origSlice;
    let mime = im.mimeType || 'image/png';
    const dec = webpDecisions.get(`${abs}#${idx}`);
    if (dec && dec.use) {
      bytes = fs.readFileSync(dec.dst);
      mime = 'image/webp';
      webpImageIdx.add(idx);
    }
    const off = pushAligned(bytes);
    newBufferViews.push({ buffer: 0, byteOffset: off, byteLength: bytes.length });
    newImages[idx] = { ...im, bufferView: newBufferViews.length - 1, mimeType: mime };
  });

  // 其余未引用的原始 bufferView 原样拷贝（兜底，防外部扩展引用遗漏）
  for (let bvIdx = 0; bvIdx < json.bufferViews.length; bvIdx++) {
    if (usedSourceBvs.has(bvIdx)) continue;
    const bv = json.bufferViews[bvIdx];
    const slice = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const off = pushAligned(slice);
    const nv = { buffer: 0, byteOffset: off, byteLength: slice.length };
    if (bv.byteStride) nv.byteStride = bv.byteStride;
    // 注意：若存在未识别的旧 bufferView 引用会指向旧 index，这里仅在无其它引用时忽略索引重映射；
    // 怪物模型均无此类扩展引用（前面已检查 sparse=0，无 metadata 扩展）。
    newBufferViews.push(nv);
  }

  const outJson = { ...json, accessors: newAccessors, bufferViews: newBufferViews, images: newImages };
  if (json.textures) {
    outJson.textures = json.textures.map((t) => {
      if (t.source !== undefined && webpImageIdx.has(t.source)) {
        return { ...t, extensions: { ...(t.extensions || {}), EXT_texture_webp: { source: t.source } } };
      }
      return t;
    });
  }
  outJson.extensionsUsed = Array.from(new Set([
    ...(json.extensionsUsed || []),
    'EXT_meshopt_compression',
    ...(webpImageIdx.size > 0 ? ['EXT_texture_webp'] : []),
  ]));
  outJson.extensionsRequired = Array.from(new Set([...(json.extensionsRequired || []), 'EXT_meshopt_compression']));

  const built = buildGlb(outJson, Buffer.concat(chunks));
  const ratio = built.length / origBuf.length;
  if (ratio > 0.85) {
    return { file: path.basename(abs), skipped: `gain ${(100 * (1 - ratio)).toFixed(1)}% < 15%`, before: origBuf.length, after: origBuf.length, keptOriginal: true };
  }
  const tmpOut = `${abs}.tmp-${process.pid}.glb`;
  fs.writeFileSync(tmpOut, built);
  fs.renameSync(tmpOut, abs); // 原子替换
  return {
    file: path.basename(abs),
    before: origBuf.length,
    after: built.length,
    savedPct: +(100 * (1 - ratio)).toFixed(1),
    webpImages: webpImageIdx.size,
    extWebpUsed: webpImageIdx.size > 0,
  };
}

async function main() {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const args = process.argv.slice(2);
  let files;
  if (args.includes('--files')) {
    files = args.slice(args.indexOf('--files') + 1);
  } else {
    const dir = path.join(ROOT, 'public/models/monsters');
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => path.join(dir, f));
  }

  // Phase 1: 抽出所有 PNG 贴图做一次批量无损 WebP 转换与像素比对
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wulai-glb-webp-'));
  const items = [];
  const keyToDst = new Map();
  try {
    for (const f of files) {
      const abs = path.isAbsolute(f) ? f : path.join(ROOT, f);
      const { json, bin } = parseGlb(readBaseline(abs));
      (json.images || []).forEach((im, idx) => {
        if (im.mimeType !== 'image/png' || im.bufferView === undefined) return;
        const bv = json.bufferViews[im.bufferView];
        const src = path.join(tmpDir, `im_${items.length}.png`);
        const dst = path.join(tmpDir, `im_${items.length}.webp`);
        fs.writeFileSync(src, bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength));
        items.push({ src, dst });
        keyToDst.set(`${abs}#${idx}`, dst);
      });
    }
    const webpDecisions = new Map();
    if (items.length) {
      const manifestPath = path.join(tmpDir, 'manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify({ items }));
      const py = spawnSync('python3', [path.join(ROOT, 'tools/cast/png_to_lossless_webp.py'), manifestPath], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
      if (py.status !== 0) throw new Error(`lossless WebP helper failed: ${py.stderr || py.stdout}`);
      const results = JSON.parse(fs.readFileSync(manifestPath + '.out.json', 'utf8'));
      for (const r of results) {
        // 找到对应 key
        for (const [k, dst] of keyToDst.entries()) {
          if (dst === r.src.replace(/\.png$/, '.webp')) webpDecisions.set(k, { use: r.use, dst });
        }
      }
    }

    // Phase 2: 逐个无损压缩替换
    const results = [];
    for (const f of files) {
      const r = await compressOne(f, webpDecisions);
      results.push(r);
      const mb = (n) => `${(n / 1048576).toFixed(2)}MB`;
      if (r.skipped) console.log(`SKIP ${r.file}: ${r.skipped} (${mb(r.before)})`);
      else console.log(`OK   ${r.file}: ${mb(r.before)} -> ${mb(r.after)} (-${r.savedPct}%), losslessWebP=${r.webpImages}`);
    }
    const sumBefore = results.reduce((a, r) => a + r.before, 0);
    const sumAfter = results.reduce((a, r) => a + (r.keptOriginal ? r.before : r.after), 0);
    console.log(`TOTAL: ${(sumBefore / 1048576).toFixed(2)}MB -> ${(sumAfter / 1048576).toFixed(2)}MB (saved ${(100 * (1 - sumAfter / sumBefore)).toFixed(1)}%)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
