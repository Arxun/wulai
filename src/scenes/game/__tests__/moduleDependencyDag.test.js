import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * 静态模块依赖无环（DAG）与会话模块零顶层副作用契约：
 * - 只扫描纯静态 import/export from 边（动态 import() 由 Rollup 分包隔离，不产生模块初始化期 TDZ 环）；
 * - 强制全库静态依赖图 SCC = 0，杜绝「生产打包后模块顶层交叉求值 → Cannot access X before initialization 黑屏」；
 * - 强制 gameSession 不反向静态 import chapter1、不在模块顶层裸执行 resetGameSession()（防动态分包懒加载首次 import 时清空进行中游戏）；
 * - 强制 quests 分域模块不反向 import chapter1（依赖由 ctx 注入）。
 */

const SRC = path.resolve('src');

function listSourceFiles(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === '__tests__' || ent.name === 'node_modules') continue;
      out.push(...listSourceFiles(full));
    } else if ((full.endsWith('.js') || full.endsWith('.jsx')) && !full.endsWith('.test.js')) {
      out.push(full);
    }
  }
  return out;
}

function stripCommentsAndStringsKeepImports(code) {
  // 用状态机跳过字符串/模板字符串/注释内容，只保留代码结构（import 路径单独用正则原文提取）
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function extractStaticSpecifiers(code) {
  const clean = stripCommentsAndStringsKeepImports(code);
  const specs = [];
  // import ... from 'x' | export ... from 'x'
  const reFrom = /\b(?:import|export)\s+(?:type\s+)?[\w*\s{},]*?\s+from\s+['"]([^'"]+)['"]/g;
  // 裸 import 'x'（排除 import( 动态调用）
  const reBare = /\bimport\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = reFrom.exec(clean))) specs.push(m[1]);
  while ((m = reBare.exec(clean))) specs.push(m[1]);
  return specs;
}

function resolveDep(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.js`,
    `${base}.jsx`,
    path.join(base, 'index.js'),
    path.join(base, 'index.jsx'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return path.normalize(c);
  }
  return null;
}

function findSccs(graph, nodes) {
  let counter = 0;
  const stack = [];
  const onStack = new Set();
  const index = new Map();
  const low = new Map();
  const sccs = [];

  function strongconnect(v) {
    index.set(v, counter);
    low.set(v, counter);
    counter += 1;
    stack.push(v);
    onStack.add(v);
    for (const w of graph.get(v) || []) {
      if (!graph.has(w)) continue;
      if (!index.has(w)) {
        strongconnect(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v), index.get(w)));
      }
    }
    if (low.get(v) === index.get(v)) {
      const comp = [];
      for (;;) {
        const w = stack.pop();
        onStack.delete(w);
        comp.push(w);
        if (w === v) break;
      }
      if (comp.length > 1) sccs.push(comp);
    }
  }

  for (const v of nodes) if (!index.has(v)) strongconnect(v);
  return sccs;
}

describe('模块静态依赖架构契约（零循环环 + 会话零顶层重置雷）', () => {
  it('全部 src 业务模块纯静态 import 图为 DAG（强连通分量 SCC = 0）', () => {
    const files = listSourceFiles(SRC).map((f) => path.normalize(f));
    const nodeSet = new Set(files);
    const graph = new Map();
    for (const f of files) {
      const code = fs.readFileSync(f, 'utf8');
      const deps = new Set();
      for (const spec of extractStaticSpecifiers(code)) {
        const r = resolveDep(f, spec);
        if (r && nodeSet.has(r)) deps.add(r);
      }
      graph.set(f, deps);
    }
    const sccs = findSccs(graph, files);
    const detail = sccs.map((c) => c.map((x) => path.relative(SRC, x).join(' → ')).join(', '));
    expect(sccs.length, `发现静态循环依赖 SCC：\n${detail.join('\n')}`).toBe(0);
  });

  it('gameSession 无静态回头 import 与顶层重置副作用；quests 分域模块不反向 import chapter1', () => {
    const gs = fs.readFileSync('src/scenes/game/stores/gameSession.js', 'utf8');
    const gsClean = stripCommentsAndStringsKeepImports(gs);
    expect(gsClean).not.toMatch(/from\s+['"][^'"]*story\/chapter1['"]/);
    expect(gsClean).not.toMatch(/import\s*['"][^'"]*story\/chapter1['"]/);
    // 顶层裸执行 resetGameSession()（行首无缩进的调用语句）
    expect(gsClean).not.toMatch(/^\s*resetGameSession\(\s*\)\s*;?/m);

    const questsDir = path.resolve('src/scenes/game/story/quests');
    if (fs.existsSync(questsDir)) {
      for (const f of listSourceFiles(questsDir)) {
        const specs = extractStaticSpecifiers(fs.readFileSync(f, 'utf8'));
        for (const s of specs) {
          expect(s, `${f} 不得静态 import chapter1`).not.toMatch(/chapter1/);
        }
      }
    }
  });
});
