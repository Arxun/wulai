#!/usr/bin/env node
/**
 * 离线派生立绘缩略图与立牌 WebP（原图只读，绝不修改 public/portraits/ 下任何文件）。
 *
 * 用途：
 * - 新增或替换 public/portraits/<角色>/*.jpg 头像后，重新生成 public/portrait-thumb/ 下同路径 .jpg（等比高 256px）；
 * - 新增或替换 public/portraits/<角色>/*-stand.png 立牌后，重新生成 public/portrait-stands/ 下同路径 -stand.webp（高 640px，保 alpha）。
 *
 * 运行：
 *   node tools/derive_portraits.cjs
 * 依赖解析顺序：项目 node_modules/sharp -> 环境变量 SHARP_PATH -> 本机 ~/.npm/_npx 缓存中的 sharp。
 * 项目运行时通过 src/scenes/game/story/thumbAssetUrls.js 把展示层请求映射到派生目录；上层 url/portrait 字段不变。
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORTRAIT_DIR = path.join(ROOT, 'public/portraits');
const THUMB_DIR = path.join(ROOT, 'public/portrait-thumb');
const STAND_DIR = path.join(ROOT, 'public/portrait-stands');

function resolveSharp() {
  const candidates = ['sharp'];
  if (process.env.SHARP_PATH) candidates.unshift(process.env.SHARP_PATH);
  const npxDir = path.join(os.homedir(), '.npm/_npx');
  if (fs.existsSync(npxDir)) {
    for (const ent of fs.readdirSync(npxDir)) {
      candidates.push(path.join(npxDir, ent, 'node_modules/sharp'));
    }
  }
  for (const c of candidates) {
    try { return require(c); } catch (_) { /* try next */ }
  }
  throw new Error('找不到 sharp，请先 npm i -D sharp 或设置 SHARP_PATH 指向已安装的 sharp 包目录');
}

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

async function main() {
  const sharp = resolveSharp();
  const all = walk(PORTRAIT_DIR);
  const jpgs = all.filter((f) => f.toLowerCase().endsWith('.jpg')).sort();
  const stands = all.filter((f) => f.endsWith('-stand.png')).sort();

  let thumbBytes = 0, standBytes = 0;
  for (const src of jpgs) {
    const rel = path.relative(PORTRAIT_DIR, src);
    const dest = path.join(THUMB_DIR, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    // 等比缩到高 256：CSS object-fit:cover + object-position 的裁切构图与原图数学等价
    await sharp(src).resize({ height: 256, withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toFile(dest);
    thumbBytes += fs.statSync(dest).size;
  }
  for (const src of stands) {
    const rel = path.relative(PORTRAIT_DIR, src).replace(/-stand\.png$/, '-stand.webp');
    const dest = path.join(STAND_DIR, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await sharp(src).resize({ height: 640, withoutEnlargement: true }).webp({ quality: 86 }).toFile(dest);
    standBytes += fs.statSync(dest).size;
  }
  console.log(`[derive-portraits] 头像缩略图 ${jpgs.length} 张 (${(thumbBytes / 1048576).toFixed(2)} MiB) -> ${path.relative(ROOT, THUMB_DIR)}`);
  console.log(`[derive-portraits] 立牌 WebP   ${stands.length} 张 (${(standBytes / 1048576).toFixed(2)} MiB) -> ${path.relative(ROOT, STAND_DIR)}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
