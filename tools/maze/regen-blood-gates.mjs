#!/usr/bin/env node
/**
 * 重新离线计算 ch8-stele-maze 的 BLOOD_GATES 静态血门坐标并写回 src 常量块。
 * 用法：
 *   node tools/maze/regen-blood-gates.mjs          # 重算并更新 bloodGates.js（带 mtime CAS 防并发覆盖）
 *   node tools/maze/regen-blood-gates.mjs --check  # 只校验不改文件；不一致时退出码 1
 */
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TARGET = path.join(ROOT, 'src/scenes/game/maps/ch8-stele-maze/bloodGates.js');
const GEN_ENTRY = path.join(ROOT, 'tools/maze/bloodGatesOffline.mjs');

async function main() {
  const tmp = path.join(os.tmpdir(), `wulai-blood-gates-${process.pid}-${Date.now()}.mjs`);
  try {
    const wrapper = path.join(os.tmpdir(), `wulai-blood-gates-entry-${process.pid}-${Date.now()}.mjs`);
    const layoutAbs = path.join(ROOT, 'src/scenes/game/maps/ch8-stele-maze/layout.js');
    const pureAbs = path.join(ROOT, 'tools/maze/bloodGatesOffline.mjs');
    fs.writeFileSync(wrapper, `import { OBSTACLES, walkSdf, SPAWN } from ${JSON.stringify(layoutAbs)};\nimport { computeBloodGates } from ${JSON.stringify(pureAbs)};\nexport const run = () => computeBloodGates({ walkSdf, boxes: OBSTACLES.boxes, spawn: SPAWN });\n`, 'utf8');
    try {
      await build({
        entryPoints: [wrapper],
        bundle: true,
        format: 'esm',
        platform: 'node',
        outfile: tmp,
        logLevel: 'silent',
      });
    } finally {
      try { fs.unlinkSync(wrapper); } catch (_) {}
    }
    const t0 = performance.now();
    const mod = await import(`${pathToFileURL(tmp).href}?t=${Date.now()}`);
    const gates = mod.run();
    const ms = performance.now() - t0;
    console.log(`[regen-blood-gates] computed ${gates.length} gates in ${ms.toFixed(1)}ms`);

    const src = fs.readFileSync(TARGET, 'utf8');
    const mtimeBefore = fs.statSync(TARGET).st_mtimeMs;
    const re = /\/\* BLOOD_GATES_BAKED_START \*\/[\s\S]*?\/\* BLOOD_GATES_BAKED_END \*\//;
    const m = src.match(re);
    if (!m) throw new Error('BLOOD_GATES_BAKED markers not found in target file');

    if (process.argv.includes('--check')) {
      const curMatch = m[0].match(/export const BLOOD_GATES = (\[[\s\S]*\]);/);
      const cur = curMatch ? JSON.parse(curMatch[1]) : null;
      const same = JSON.stringify(cur) === JSON.stringify(gates);
      if (!same) {
        console.error('[regen-blood-gates] CHECK FAILED: baked BLOOD_GATES differs from offline layout result');
        process.exit(1);
      }
      console.log('[regen-blood-gates] CHECK OK: baked coordinates match current maze layout');
      return;
    }

    const block = `/* BLOOD_GATES_BAKED_START */\nexport const BLOOD_GATES = ${JSON.stringify(gates, null, 2)};\n/* BLOOD_GATES_BAKED_END */`;
    const next = src.replace(re, block);
    if (fs.statSync(TARGET).st_mtimeMs !== mtimeBefore) throw new Error('target file changed concurrently, abort write');
    fs.writeFileSync(TARGET, next, 'utf8');
    console.log('[regen-blood-gates] updated', path.relative(ROOT, TARGET));
  } finally {
    try { fs.unlinkSync(tmp); } catch (_) {}
  }
}

main().catch((err) => { console.error(err); process.exit(2); });
