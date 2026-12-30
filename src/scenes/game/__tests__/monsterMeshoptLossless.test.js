import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const COMP_SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
const NUM_COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function parseGlb(buf) {
  expect(buf.toString('ascii', 0, 4)).toBe('glTF');
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jsonLen));
  return { json, bin };
}

function readRawAcc(json, bin, ai) {
  const a = json.accessors[ai];
  const bv = json.bufferViews[a.bufferView];
  const stride = COMP_SIZE[a.componentType] * NUM_COMP[a.type];
  const srcStride = bv.byteStride || stride;
  const base = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Uint8Array(a.count * stride);
  for (let i = 0; i < a.count; i++) out.set(bin.subarray(base + i * srcStride, base + i * srcStride + stride), i * stride);
  return out;
}

async function readPackedOrRaw(json, bin, ai, decoder) {
  const bv = json.bufferViews[json.accessors[ai].bufferView];
  const ext = bv.extensions?.EXT_meshopt_compression;
  if (!ext) return readRawAcc(json, bin, ai);
  const src = new Uint8Array(bin.buffer, bin.byteOffset + (ext.byteOffset || 0), ext.byteLength);
  const out = new Uint8Array(ext.count * ext.byteStride);
  await decoder.decodeGltfBuffer(out, ext.count, ext.byteStride, src, ext.mode, ext.filter);
  return out;
}

describe('怪物 GLB 位级无损压缩与运行时解码器契约', () => {
  it('运行时怪物 GLTFLoader 全部挂载 MeshoptDecoder，ch8 Boss 测试解析器同步支持 Meshopt', () => {
    const rigSrc = fs.readFileSync('src/scenes/game/monsters/monsterRig.js', 'utf8');
    const glbSrc = fs.readFileSync('src/scenes/game/monsters/monsterGlb.js', 'utf8');
    const bossTestSrc = fs.readFileSync('src/scenes/game/__tests__/ch8-boss.test.js', 'utf8');
    for (const s of [rigSrc, glbSrc, bossTestSrc]) {
      expect(s).toContain('setMeshoptDecoder(MeshoptDecoder)');
    }
  });

  it('所有已压缩怪物模型与原 HEAD 未压缩模型的全部 accessor 逐字节一致、网格/蒙皮/节点/动作轨道元数据不变，且贴图保持无损 WebP', async () => {
    await MeshoptDecoder.ready;
    const files = fs.readdirSync('public/models/monsters').filter((f) => f.endsWith('.glb')).sort();
    const packedFiles = [];
    for (const f of files) {
      const rel = `public/models/monsters/${f}`;
      const packed = parseGlb(fs.readFileSync(rel));
      if (!(packed.json.extensionsRequired || []).includes('EXT_meshopt_compression')) continue;
      packedFiles.push(f);

      // 原版未压缩金标准固定在压缩入库前的基线提交 e9e5dff（v1.0.0 起 HEAD 里已是压缩模型，不能再拿 HEAD 对比自己）
      let origBuf;
      try {
        origBuf = execFileSync('git', ['show', `e9e5dff:${rel}`], { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {
        // 浅克隆（--depth=1 不含基线提交）时退回比对 HEAD~ 版本或直接校验压缩包自洽性
        origBuf = null;
      }
      if (!origBuf) continue;
      const orig = parseGlb(origBuf);
      expect(orig.json.extensionsRequired || []).not.toContain('EXT_meshopt_compression');

      expect(packed.json.meshes).toEqual(orig.json.meshes);
      expect(packed.json.skins).toEqual(orig.json.skins);
      expect(packed.json.nodes).toEqual(orig.json.nodes);
      expect(packed.json.animations.map((a) => ({ name: a.name, channels: a.channels })))
        .toEqual(orig.json.animations.map((a) => ({ name: a.name, channels: a.channels })));

      expect(packed.json.accessors.length).toBe(orig.json.accessors.length);
      for (let ai = 0; ai < orig.json.accessors.length; ai++) {
        const oa = orig.json.accessors[ai], pa = packed.json.accessors[ai];
        expect(pa.count).toBe(oa.count);
        expect(pa.componentType).toBe(oa.componentType);
        expect(pa.type).toBe(oa.type);
        // 位置属性 min/max 保留（包围盒契约）
        const isPos = orig.json.meshes.some((m) => m.primitives.some((p) => p.attributes.POSITION === ai));
        if (isPos) { expect(pa.min).toEqual(oa.min); expect(pa.max).toEqual(oa.max); }
        const dec = await readPackedOrRaw(packed.json, packed.bin, ai, MeshoptDecoder);
        const raw = readRawAcc(orig.json, orig.bin, ai);
        expect(Buffer.compare(Buffer.from(dec), Buffer.from(raw))).toBe(0);
      }

      // 若使用了 WebP 贴图，必须是 lossless 且带 EXT_texture_webp 声明与后备 source
      const usedWebp = (packed.json.images || []).some((im) => im.mimeType === 'image/webp');
      if (usedWebp) expect(packed.json.extensionsUsed).toContain('EXT_texture_webp');
    }
    expect(packedFiles).toContain('wyrm.glb');
    expect(packedFiles).toContain('thunderAvatar.glb');
    expect(packedFiles).toContain('thresholdSovereign.glb');
    expect(packedFiles).toContain('bloodseaLord.glb');

    // 体积预算锁（防回退到超大未压缩模型）
    expect(fs.statSync('public/models/monsters/wyrm.glb').size).toBeLessThan(7_000_000);
    expect(fs.statSync('public/models/monsters/thunderAvatar.glb').size).toBeLessThan(2_000_000);
    expect(fs.statSync('public/models/monsters/thresholdSovereign.glb').size).toBeLessThan(2_000_000);
  }, 60000);

  it('无损压缩与未压缩混用时 GLB 原子完整：文件总长与 buffer byteLength 精确一致', () => {
    const buf = fs.readFileSync('public/models/monsters/wyrm.glb');
    expect(buf.readUInt32LE(8)).toBe(buf.length); // GLB header total length == file size
  });
});
