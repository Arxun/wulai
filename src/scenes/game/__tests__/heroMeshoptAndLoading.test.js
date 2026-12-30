import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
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

/** 按规范从非压缩 bufferView 读取 accessor 紧凑字节 */
function readUncompressedAcc(json, bin, ai) {
  const a = json.accessors[ai];
  const bv = json.bufferViews[a.bufferView];
  const stride = COMP_SIZE[a.componentType] * NUM_COMP[a.type];
  const srcStride = bv.byteStride || stride;
  const base = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Uint8Array(a.count * stride);
  for (let i = 0; i < a.count; i++) out.set(bin.subarray(base + i * srcStride, base + i * srcStride + stride), i * stride);
  return out;
}

async function readPackedAcc(json, bin, ai, decoder) {
  const a = json.accessors[ai];
  const bv = json.bufferViews[a.bufferView];
  const ext = bv.extensions?.EXT_meshopt_compression;
  if (!ext) throw new Error(`accessor ${ai} bufferView missing EXT_meshopt_compression`);
  const src = new Uint8Array(bin.buffer, bin.byteOffset + (ext.byteOffset || 0), ext.byteLength);
  const out = new Uint8Array(ext.count * ext.byteStride);
  await decoder.decodeGltfBuffer(out, ext.count, ext.byteStride, src, ext.mode, ext.filter);
  return out;
}

describe('首屏与加载性能优化契约：零失真压缩与防主线程炸弹回归', () => {
  it('主角 Meshopt 压缩模型与原 xiaowu-rig.glb 全部顶点/UV/骨骼/索引/26段动作曲线逐字节 100% 一致（零建模失真）', async () => {
    await MeshoptDecoder.ready;
    const orig = parseGlb(fs.readFileSync('public/models/hero/xiaowu-rig.glb'));
    const packed = parseGlb(fs.readFileSync('public/models/hero/xiaowu-rig.meshopt.glb'));

    // 非数据配置结构完全不变（网格、节点、蒙皮、材质、贴图引用、动画轨道目标）
    expect(packed.json.meshes).toEqual(orig.json.meshes);
    expect(packed.json.nodes).toEqual(orig.json.nodes);
    expect(packed.json.skins).toEqual(orig.json.skins);
    expect(packed.json.materials).toEqual(orig.json.materials);
    expect(packed.json.animations.map((a) => ({ name: a.name, channels: a.channels })))
      .toEqual(orig.json.animations.map((a) => ({ name: a.name, channels: a.channels })));
    expect(packed.json.animations.length).toBe(26);

    // 全部 1284 个 accessor 数据逐字节一致
    expect(orig.json.accessors.length).toBe(1284);
    for (let ai = 0; ai < orig.json.accessors.length; ai++) {
      const oa = orig.json.accessors[ai];
      const pa = packed.json.accessors[ai];
      expect(pa.count).toBe(oa.count);
      expect(pa.type).toBe(oa.type);
      expect(pa.componentType).toBe(oa.componentType);
      const raw = readUncompressedAcc(orig.json, orig.bin, ai);
      const dec = await readPackedAcc(packed.json, packed.bin, ai, MeshoptDecoder);
      expect(dec.length).toBe(raw.length);
      expect(Buffer.compare(Buffer.from(dec), Buffer.from(raw))).toBe(0);
    }

    // 内嵌贴图字节一致
    for (let i = 0; i < orig.json.images.length; i++) {
      const ob = orig.json.bufferViews[orig.json.images[i].bufferView];
      const pb = packed.json.bufferViews[packed.json.images[i].bufferView];
      const oImg = orig.bin.subarray(ob.byteOffset || 0, (ob.byteOffset || 0) + ob.byteLength);
      const pImg = packed.bin.subarray(pb.byteOffset || 0, (pb.byteOffset || 0) + pb.byteLength);
      expect(Buffer.compare(Buffer.from(pImg), Buffer.from(oImg))).toBe(0);
    }

    // 所有加载处统一共用 HERO_RIG_MODEL（同一 URL 共享下载缓存），且裸 GLTFLoader 显式挂 MeshoptDecoder
    const assets = fs.readFileSync('src/config/assets.js', 'utf8');
    expect(assets).toContain('HERO_RIG_MODEL');
    expect(assets).toContain('xiaowu-rig.meshopt.glb');
    const rigSrc = fs.readFileSync('src/scenes/game/hero/RiggedXiaowu.jsx', 'utf8');
    expect(rigSrc).toContain('const MODEL = HERO_RIG_MODEL;');
    expect(rigSrc).not.toMatch(/Object\.fromEntries\(gltf\.animations\.map\(\(clip\) => \[clip\.name, mixer\.clipAction/);
    const rigHeroSrc = fs.readFileSync('src/scenes/lowpoly/RigHero.jsx', 'utf8');
    expect(rigHeroSrc).toContain('const MODEL = HERO_RIG_MODEL;');
    const itemPrevSrc = fs.readFileSync('src/scenes/game/ui/ItemPreview3D.jsx', 'utf8');
    // 纸娃娃改用与主场景共享缓存的 useGLTF(HERO_RIG_MODEL, false, true)：第 3 参 useMeshopt=true 由 drei 自动挂 MeshoptDecoder，不再另起裸 loader 重复下载
    expect(itemPrevSrc).toContain('useGLTF(HERO_RIG_MODEL, false, true)');
    expect(itemPrevSrc).not.toContain('new GLTFLoader()');
  });

  it('Player 给 RiggedXiaowu 独立局部 Suspense，主角模型下载不再挂起整张地图与 IdleDeferredLoad', () => {
    const player = fs.readFileSync('src/scenes/game/hero/Player.jsx', 'utf8');
    expect(player).toMatch(/<Suspense fallback=\{null\}>\s*<RiggedXiaowu \/>\s*<\/Suspense>/);
    const wulaiUlt = fs.readFileSync('src/scenes/game/skills/fx/WulaiUlt.jsx', 'utf8');
    expect(wulaiUlt).toMatch(/<Suspense fallback=\{null\}>\s*<RiggedXiaowu ghost \/>\s*<\/Suspense>/);
  });

  it('bloodGates 不再在模块顶层跑全图 BFS 或静态引入迷宫 layout（防 3.6s 主线程长任务回归）', () => {
    const bg = fs.readFileSync('src/scenes/game/maps/ch8-stele-maze/bloodGates.js', 'utf8');
    expect(bg).not.toContain("from './layout'");
    expect(bg).not.toContain('walkSdf(');
    expect(bg).not.toContain('= computeBloodGates()');
    expect(bg).toContain('/* BLOOD_GATES_BAKED_START */');
    expect(fs.existsSync('tools/maze/regen-blood-gates.mjs')).toBe(true);
    expect(fs.existsSync('tools/maze/bloodGatesOffline.mjs')).toBe(true);
  });

  it('IdleDeferredLoad 进图立即启动 SU7 预取（不排在 500ms rIC 后面），并保留闲时分档挂载', () => {
    const src = fs.readFileSync('src/scenes/game/IdleDeferredLoad.jsx', 'utf8');
    expect(src).toContain('try { prefetchSu7(); }');
    expect(src).not.toContain('runWhenIdle(() => prefetchSu7()');
    expect(src).toContain('setTier(1)');
    expect(src).toContain('setTier(2)');
  });
});
