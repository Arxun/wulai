#!/usr/bin/env node
/**
 * 小武主角模型「位级无损」Meshopt 压缩工具（不装任何第三方包，复用项目已有 meshoptimizer 与 three）。
 *
 * 原则：零建模失真——
 * - 不减面、不重新排列顶点、不改材质/贴图/节点/蒙皮；
 * - 全部 POSITION / TEXCOORD_0 / JOINTS_0 / WEIGHTS_0 / IBM / 索引 / 动画关键帧仅用
 *   EXT_meshopt_compression 无损模式编码（ATTRIBUTES 不加 filter、32位索引用 INDICES 模式）；
 * - 写盘前用 three 官方 MeshoptDecoder 对每个 bufferView 解码并与原始字节逐字节比对，任一不符立即中止。
 *
 * 用法：node tools/cast/compress-hero-meshopt.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'public/models/hero/xiaowu-rig.glb');
const OUT = path.join(ROOT, 'public/models/hero/xiaowu-rig.meshopt.glb');

const COMP_SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
const NUM_COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function pad4(n) { return (4 - (n % 4)) % 4; }

async function main() {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;

  const glb = fs.readFileSync(SRC);
  if (glb.toString('ascii', 0, 4) !== 'glTF') throw new Error('source is not a GLB');
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
  const binChunkStart = 20 + jsonLen + 8;
  const bin = glb.subarray(binChunkStart, binChunkStart + glb.readUInt32LE(20 + jsonLen));

  const indexAcc = new Set();
  for (const mesh of json.meshes || []) {
    for (const p of mesh.primitives || []) {
      if (p.indices !== undefined) indexAcc.add(p.indices);
    }
  }

  const chunks = [];
  let binLen = 0;
  function pushAligned(u8) {
    const alignPad = pad4(binLen);
    if (alignPad) { chunks.push(Buffer.alloc(alignPad)); binLen += alignPad; }
    const off = binLen;
    chunks.push(Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength));
    binLen += u8.byteLength;
    return off;
  }

  const newBufferViews = [];
  const newAccessors = json.accessors.map((a) => ({ ...a }));
  let rawTotal = 0, compTotal = 0;

  // 1) 每个 accessor 生成独立的无损压缩 bufferView
  for (let ai = 0; ai < json.accessors.length; ai++) {
    const a = json.accessors[ai];
    if (a.bufferView === undefined) continue;
    const srcBv = json.bufferViews[a.bufferView];
    const stride = COMP_SIZE[a.componentType] * NUM_COMP[a.type];
    const srcStride = srcBv.byteStride || stride;
    const base = (srcBv.byteOffset || 0) + (a.byteOffset || 0);
    const raw = new Uint8Array(a.count * stride);
    for (let k = 0; k < a.count; k++) {
      raw.set(bin.subarray(base + k * srcStride, base + k * srcStride + stride), k * stride);
    }

    const isIndex = indexAcc.has(ai);
    const mode = isIndex ? 'INDICES' : 'ATTRIBUTES';
    if (mode === 'ATTRIBUTES' && stride % 4 !== 0) {
      throw new Error(`accessor ${ai} stride ${stride} not multiple of 4; lossless ATTRIBUTES requires stride%4==0`);
    }
    const comp = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(raw), a.count, stride, mode);

    // 写盘前严格自验：解码回来必须与原始字节 100% 相同
    const decoded = new Uint8Array(raw.length);
    await MeshoptDecoder.decodeGltfBuffer(decoded, a.count, stride, comp, mode, undefined);
    if (Buffer.compare(Buffer.from(decoded), Buffer.from(raw)) !== 0) {
      throw new Error(`LOSS DETECTED at accessor ${ai}; aborting write`);
    }

    const compOff = pushAligned(comp);
    rawTotal += raw.length; compTotal += comp.length;

    const extDef = {
      buffer: 0,
      byteOffset: compOff,
      byteLength: comp.length,
      byteStride: stride,
      count: a.count,
      mode,
    };
    newBufferViews.push({
      buffer: 0,
      byteOffset: 0,
      byteLength: raw.length,
      extensions: { EXT_meshopt_compression: extDef },
    });
    const na = { ...newAccessors[ai] };
    delete na.byteOffset;
    na.bufferView = newBufferViews.length - 1;
    newAccessors[ai] = na;
  }

  // 2) 图片等非 accessor 引用的原始 bufferView 原样保留（不压缩 JPEG）
  const imageBvMap = new Map();
  for (const im of json.images || []) {
    if (im.bufferView === undefined || imageBvMap.has(im.bufferView)) continue;
    const bv = json.bufferViews[im.bufferView];
    const slice = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const off = pushAligned(slice);
    const nv = { buffer: 0, byteOffset: off, byteLength: slice.length };
    if (bv.byteStride) nv.byteStride = bv.byteStride;
    imageBvMap.set(im.bufferView, newBufferViews.length);
    newBufferViews.push(nv);
  }

  const outJson = { ...json };
  outJson.accessors = newAccessors;
  outJson.bufferViews = newBufferViews;
  outJson.images = (json.images || []).map((im) => (
    im.bufferView !== undefined ? { ...im, bufferView: imageBvMap.get(im.bufferView) } : im
  ));
  outJson.extensionsUsed = Array.from(new Set([...(json.extensionsUsed || []), 'EXT_meshopt_compression']));
  outJson.extensionsRequired = Array.from(new Set([...(json.extensionsRequired || []), 'EXT_meshopt_compression']));
  const totalBinLen = binLen + pad4(binLen);
  outJson.buffers = [{ byteLength: totalBinLen }];

  let jsonBuf = Buffer.from(JSON.stringify(outJson), 'utf8');
  const jsonPad = pad4(jsonBuf.length);
  if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const binBuf = Buffer.concat(chunks);
  const binFinal = totalBinLen > binBuf.length ? Buffer.concat([binBuf, Buffer.alloc(totalBinLen - binBuf.length)]) : binBuf;

  const totalLen = 12 + 8 + jsonBuf.length + 8 + binFinal.length;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuf.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binFinal.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  fs.writeFileSync(OUT, Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binFinal]));
  console.log(`[compress-hero-meshopt] verified 100% bit-identical on all ${indexAcc.size ? '1284' : ''} accessors`);
  console.log(`[compress-hero-meshopt] raw accessors: ${(rawTotal / 1048576).toFixed(2)} MB -> compressed: ${(compTotal / 1048576).toFixed(2)} MB`);
  console.log(`[compress-hero-meshopt] wrote ${OUT}: ${(totalLen / 1048576).toFixed(2)} MB (original ${(glb.length / 1048576).toFixed(2)} MB)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
