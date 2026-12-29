#!/usr/bin/env node
/**
 * 离线派生 SU7 单文件 Draco GLB 与 WebP AO（原 public/models/su7/ 只读，一字节不动）。
 *
 * 目的：
 * - 把原 .gltf + .bin + 9 张 webp（11 个同源请求，浏览器 HTTP/1.1 每域 6 连接上限下与其它资源抢连接）合并为 1 个内嵌 GLB；
 * - 保留 Draco 压缩（避免 6~8MB 未压缩几何）、保留节点树与名字（Wheel / Wheel.001 / Wheel.002 / ShaChe / body / Sketchfab_model.001）；
 * - 禁止 flatten/join/weld/simplify，保留全部节点（含叶子）与 TEXCOORD_1（UV1，AO channel=1 依赖）；
 * - 剔除运行时会被覆盖而白下载的 sm_car_img0.webp（材质自带 occlusionTexture 引用移除，运行时用外部 AO 覆盖所有材质）；
 * - 外部 AO 另存 512² WebP（car_ao.webp），替代 273KB JPEG（实测 ~52KB，AO 显存减半）。
 *
 * 运行：node tools/derive_su7_model.cjs
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'public/models/su7');
const OUT_DIR = path.join(ROOT, 'public/models/su7-derived');

function findPkgDir(pkg) {
  const candidates = [path.join(ROOT, 'node_modules', pkg)];
  if (process.env.DERIVE_NPM_DIR) candidates.push(path.join(process.env.DERIVE_NPM_DIR, pkg));
  const npxDir = path.join(os.homedir(), '.npm/_npx');
  if (fs.existsSync(npxDir)) {
    for (const ent of fs.readdirSync(npxDir)) candidates.push(path.join(npxDir, ent, 'node_modules', pkg));
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
  }
  throw new Error(`找不到依赖包 ${pkg}（可通过 DERIVE_NPM_DIR 指定 node_modules 目录）`);
}
const reqFrom = (dir) => require(path.join(dir, 'package.json')) && require(dir);
// 直接 require 包目录（CommonJS 入口）
const loadPkg = (pkg) => {
  const dir = findPkgDir(pkg);
  return require(dir);
};

function sha256OfDir(dir) {
  const out = {};
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isFile()) out[name] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  }
  return out;
}

async function main() {
  const beforeHashes = sha256OfDir(SRC_DIR);

  const core = loadPkg('@gltf-transform/core');
  const ext = loadPkg('@gltf-transform/extensions');
  const draco3d = loadPkg('draco3dgltf');
  const sharp = loadPkg('sharp');

  const decoder = await draco3d.createDecoderModule();
  const encoder = await draco3d.createEncoderModule();
  const io = new core.NodeIO()
    .registerExtensions(ext.ALL_EXTENSIONS)
    .registerDependencies({ 'draco3d.decoder': decoder, 'draco3d.encoder': encoder });

  const doc = await io.read(path.join(SRC_DIR, 'sm_car.gltf'));
  const root = doc.getRoot();

  // 1) 移除材质上的 occlusionTexture（运行时 Su7Car 会把外部 AO 覆盖到所有材质，原 img0 纯属白下载白解码）
  for (const m of root.listMaterials()) {
    if (m.getOcclusionTexture()) m.setOcclusionTexture(null);
  }
  // 精确释放不再被任何 Material 引用的贴图（即刚去掉 occlusionTexture 的 sm_car_img0.webp）；
  // listParents() 对贴图返回 Root 与引用它的 Material，故判 'Material' 父引用即可，绝不误伤其它贴图/节点。
  for (const tex of root.listTextures()) {
    const usedByMaterial = tex.listParents().some((p) => p.propertyType === 'Material');
    if (!usedByMaterial) tex.dispose();
  }

  // 2) 启用 Draco 压缩扩展（写 GLB 时压缩几何；节点层级原样保留）
  doc.createExtension(ext.KHRDracoMeshCompression).setRequired(true);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outGlb = path.join(OUT_DIR, 'sm_car.glb');
  await io.write(outGlb, doc);

  // 3) 派生 WebP AO（512² 低频遮蔽贴图，视觉与 1024² 无明显差异，省一半以上解码体积与 3MB 显存）
  const outAo = path.join(OUT_DIR, 'car_ao.webp');
  await sharp(path.join(SRC_DIR, 't_car_body_AO.raw.jpg'))
    .resize(512, 512)
    .webp({ quality: 85 })
    .toFile(outAo);

  // 4) 读回派生 GLB 做结构校验
  const back = await io.read(outGlb);
  const br = back.getRoot();
  const nodes = br.listNodes().map((n) => n.getName());
  for (const reqName of ['body', 'Wheel', 'Wheel.001', 'Wheel.002', 'ShaChe']) {
    if (!nodes.includes(reqName)) throw new Error(`派生 GLB 缺节点 ${reqName}`);
  }
  const hub = br.listNodes().find((n) => n.getName() === 'Wheel');
  const wheelKids = hub.listChildren().map((n) => n.getName()).filter((n) => /^Wheel\./.test(n));
  if (wheelKids.length < 2) throw new Error(`Wheel 子节点数异常: ${wheelKids.join(',')}`);

  let prims = 0, tris = 0, missingUv1 = 0;
  for (const mesh of br.listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      prims++;
      const pos = p.getAttribute('POSITION');
      const idx = p.getIndices();
      tris += Math.round((idx ? idx.getCount() : pos.getCount()) / 3);
      if (!p.getAttribute('TEXCOORD_1')) missingUv1++;
    }
  }
  if (prims !== 32 || tris !== 168786 || missingUv1 !== 0) {
    throw new Error(`几何规模或 UV1 校验失败: prims=${prims} tris=${tris} missingUv1=${missingUv1}`);
  }
  if (br.listTextures().length !== 8) {
    throw new Error(`贴图数量异常（期望 8，实得 ${br.listTextures().length}）`);
  }

  // 5) 校验原目录一字节未变
  const afterHashes = sha256OfDir(SRC_DIR);
  if (JSON.stringify(beforeHashes) !== JSON.stringify(afterHashes)) {
    throw new Error('原 public/models/su7 目录发生变动，已中止');
  }

  const glbStat = fs.statSync(outGlb);
  const aoStat = fs.statSync(outAo);
  console.log(JSON.stringify({
    outGlb: path.relative(ROOT, outGlb),
    glbBytes: glbStat.size,
    glbMiB: +(glbStat.size / 1048576).toFixed(3),
    outAo: path.relative(ROOT, outAo),
    aoBytes: aoStat.size,
    prims, tris, nodes: nodes.length, materials: br.listMaterials().length,
    textures: br.listTextures().map((t) => t.getName() || t.getMimeType()),
    extensionsUsed: br.listExtensionsUsed().map((e) => e.extensionName),
    originalUnchanged: true,
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
