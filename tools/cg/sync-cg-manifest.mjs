#!/usr/bin/env node
/**
 * 扫描 public/cg/ 下的图片文件，重写 src/scenes/game/story/cgManifest.js。
 * 用法：node tools/cg/sync-cg-manifest.mjs
 * 用户把生好的 CG 图按约定文件名放进 public/cg/<章节>/<场次>/xx.jpg 后跑一次即可接入剧情。
 */
import { readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cgDir = join(root, 'public', 'cg');
const outFile = join(root, 'src', 'scenes', 'game', 'story', 'cgManifest.js');

const EXT = /\.(jpe?g|png|webp|gif)$/i;

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && EXT.test(entry.name)) {
      out.push(relative(cgDir, full).split(sep).join('/'));
    }
  }
  return out;
}

const files = walk(cgDir).sort();
const listText = files.length
  ? `[\n${files.map((f) => `  ${JSON.stringify(f)}`).join(',\n')}\n]`
  : '[]';
const body = [
  '/**',
  ' * 已落盘的 CG 图片清单（由 `node tools/cg/sync-cg-manifest.mjs` 扫描 `public/cg/` 自动生成）。',
  ' * 正常剧情只播放「整套槽位图都在这份清单里」的 CG；图没齐时自动走原 3D 技能特效 + 剧本对白，绝不黑屏或 404。',
  ' */',
  `export const PRESENT_CG_FILES = ${listText};`,
  '',
].join('\n');

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, body, 'utf-8');
console.log(`[cg-manifest] 已同步 ${files.length} 张 CG 图片到 ${relative(root, outFile)}`);
if (files.length) console.log(files.map((f) => '  - ' + f).join('\n'));
