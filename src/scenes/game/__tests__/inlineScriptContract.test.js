import { describe, expect, it, afterEach } from 'vitest';
import fs from 'node:fs';
import * as babelParser from '@babel/parser';

const parseModule = (code) => {
  const fn = babelParser.parse || (babelParser.default && babelParser.default.parse);
  return fn(code, { sourceType: 'module', plugins: ['jsx'] });
};

/**
 * 内联剧本统一静态契约（收敛第 8~10 章无 lines/chX.json 的双轨盲区）：
 * - 内联 playLines 不经 script.js 的 checkScript / menuChatMerge，这里用 AST 直接扫源码中的 L()/line()/ch8Line() 字面量与 choices 字面量；
 * - speaker 必须在模块 FACES / NAME 注册表内（防止运行时 `FACES[who] || FACES.narr` 静默兜底掩盖拼错 speaker 导致名牌/头像错人）；
 * - 内联 choices 数组源头恒 ≤3、label 非空且 ≤20 字（内联无合并兜底，源头必须达标）；
 * - 对话文本无开发括号、第X章程元词、【】、仿佛/某种。
 */

const TARGETS = [
  { file: 'src/scenes/game/story/chapter8.js', calls: new Set(['line', 'ch8Line']), table: 'FACES', minLines: 65 },
  { file: 'src/scenes/game/story/chapter9.js', calls: new Set(['L', 'line']), table: 'FACES', minLines: 300 },
  { file: 'src/scenes/game/story/chapter10Data.js', calls: new Set(['L', 'line']), table: 'NAME', minLines: 350 },
];

function scanFile(spec) {
  const code = fs.readFileSync(spec.file, 'utf8');
  const ast = parseModule(code);
  const tableKeys = new Set();
  const choicesArrays = [];
  const lineCalls = [];

  const propKey = (p) => (p.key?.type === 'Identifier' ? p.key.name : p.key?.type === 'StringLiteral' ? p.key.value : '');

  for (const n of ast.program.body) {
    const t = n.type === 'ExportNamedDeclaration' && n.declaration ? n.declaration : n;
    if (t.type === 'VariableDeclaration') {
      for (const d of t.declarations) {
        if (d.id?.name === spec.table && d.init?.type === 'ObjectExpression') {
          for (const p of d.init.properties) {
            const k = propKey(p);
            if (k) tableKeys.add(k);
          }
        }
      }
    }
  }

  (function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const c of node) walk(c); return; }
    if (typeof node.type !== 'string') return;
    if (node.type === 'CallExpression' && node.callee?.type === 'Identifier' && spec.calls.has(node.callee.name)) {
      const a0 = node.arguments[0];
      const a1 = node.arguments[1];
      if (a0?.type === 'StringLiteral' && a1?.type === 'StringLiteral') {
        lineCalls.push({ line: node.loc.start.line, who: a0.value, text: a1.value });
      }
    }
    if (node.type === 'ObjectProperty' && propKey(node) === 'choices' && node.value?.type === 'ArrayExpression') {
      choicesArrays.push({ line: node.loc.start.line, elements: node.value.elements });
    }
    for (const k of Object.keys(node)) {
      if (['loc', 'leadingComments', 'trailingComments', 'innerComments', 'comments'].includes(k)) continue;
      walk(node[k]);
    }
  })(ast.program);

  return { tableKeys, choicesArrays, lineCalls };
}

async function cleanState() {
  const ss = await import('../story/storyStore');
  const ch1 = await import('../story/chapter1');
  const { resetRelics } = await import('../story/relics');
  ss.closeTalkForce();
  ss.resetStory();
  resetRelics();
  ch1.resetChapterForTests();
}

afterEach(cleanState);

describe('第 8~10 章内联剧本统一静态预检（补齐无 checkScript 覆盖的双轨盲区）', () => {
  it('speaker 全部在模块 FACES/NAME 白名单内，文本无开发括号/元词/方头括号/套话，句量不缩水', () => {
    for (const spec of TARGETS) {
      const { tableKeys, lineCalls } = scanFile(spec);
      expect(tableKeys.size, `${spec.file} 应提取到 ${spec.table} 键`).toBeGreaterThanOrEqual(5);
      expect(lineCalls.length, `${spec.file} 静态字面量句数`).toBeGreaterThanOrEqual(spec.minLines);

      for (const l of lineCalls) {
        expect(tableKeys.has(l.who), `${spec.file}:${l.line} 未注册 speaker '${l.who}'`).toBe(true);
        expect(l.text.length, `${spec.file}:${l.line} 空台词`).toBeGreaterThan(0);
        expect(l.text, `${spec.file}:${l.line} 元词`).not.toMatch(/第[一二三四五六七八九十百0-9]+[章程]/);
        expect(l.text, `${spec.file}:${l.line} 开发括号`).not.toMatch(/[（(][^）)]*(?:获得|系统菜单|永久加|探索状态|已记入|供后续支线|自动装备)[^）)]*[）)]/);
        expect(l.text, `${spec.file}:${l.line} 方头括号`).not.toMatch(/【|】/);
        expect(l.text, `${spec.file}:${l.line} 套话`).not.toMatch(/仿佛|某种/);
      }
    }
  });

  it('chapter1.js 全部静态 playScript/playScriptWithCg 字面量入口 id 在剧本引擎中真实存在（防写漏 -1 导致静默断链）', async () => {
    const code = fs.readFileSync('src/scenes/game/story/chapter1.js', 'utf8');
    const ast = parseModule(code);
    const ids = new Set();
    (function walk(n) {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { for (const c of n) walk(c); return; }
      if (typeof n.type !== 'string') return;
      if (n.type === 'CallExpression' && n.callee?.type === 'Identifier' && (n.callee.name === 'playScript' || n.callee.name === 'playScriptWithCg')) {
        const a0 = n.arguments[0];
        if (a0?.type === 'StringLiteral') ids.add(a0.value);
      }
      for (const k of Object.keys(n)) {
        if (['loc', 'leadingComments', 'trailingComments', 'innerComments', 'comments'].includes(k)) continue;
        walk(n[k]);
      }
    })(ast.program);
    expect(ids.size).toBeGreaterThanOrEqual(50); // 确保扫描确实覆盖了大量入口
    const { scriptChainIds } = await import('../story/script');
    const missing = [...ids].filter((id) => scriptChainIds(id).length === 0);
    expect(missing, `chapter1.js 静态剧本入口指向不存在/空链的 id：${missing.join(', ')}`).toEqual([]);
  });

  it('内联 choices 数组源头恒 ≤3 项，choice id/label 合法且 label ≤20 字（内联不走 menuChatMerge 自动兜底）', () => {
    for (const spec of TARGETS) {
      const { choicesArrays } = scanFile(spec);
      for (const arr of choicesArrays) {
        expect(arr.elements.length, `${spec.file}:${arr.line} 内联菜单 choices > 3（源头必须 ≤3）`).toBeLessThanOrEqual(3);
        const ids = new Set();
        for (const el of arr.elements) {
          if (!el || el.type !== 'ObjectExpression') continue; // 展开运算符 ...x 由运行时测试覆盖
          const get = (k) => {
            const p = el.properties.find((pp) => (pp.key?.name || pp.key?.value) === k);
            return p ? p.value : null;
          };
          const idNode = get('id');
          const labelNode = get('label');
          if (idNode?.type === 'StringLiteral') {
            expect(ids.has(idNode.value), `${spec.file}:${arr.line} choice id 重复 ${idNode.value}`).toBe(false);
            ids.add(idNode.value);
          }
          if (labelNode?.type === 'StringLiteral') {
            expect(labelNode.value.trim().length, `${spec.file}:${arr.line} 空 label`).toBeGreaterThan(0);
            expect(labelNode.value.length, `${spec.file}:${arr.line} label 超 20 字：${labelNode.value}`).toBeLessThanOrEqual(20);
          }
        }
      }
    }
  });
});

describe('chapter.qflags 自动持久化与 quests 分域转发可靠性', () => {
  it('qflags 随 snapshotChapter 深拷贝入档、applyChapter 精确恢复不串引用；旧档缺字段自动回 {}；重置清空', async () => {
    await cleanState();
    const ch1 = await import('../story/chapter1');
    ch1.chapter.qflags.myNewQuestStep = 3;
    ch1.chapter.qflags.promisedTea = true;

    const snap = ch1.snapshotChapter();
    expect(snap.qflags).toEqual({ myNewQuestStep: 3, promisedTea: true });

    // 改当前内存态不影响已生成的快照（深拷贝隔离）
    ch1.chapter.qflags.myNewQuestStep = 99;
    ch1.chapter.qflags.extraNew = 'x';
    expect(snap.qflags.myNewQuestStep).toBe(3);
    expect(snap.qflags.extraNew).toBeUndefined();

    // 读档恢复
    ch1.applyChapter(snap, 'banshan', {});
    expect(ch1.chapter.qflags).toEqual({ myNewQuestStep: 3, promisedTea: true });
    ch1.chapter.qflags.myNewQuestStep = 7;
    expect(snap.qflags.myNewQuestStep).toBe(3); // 改当前不污染快照

    // 旧存档没有 qflags 字段：读档后清成 {} 不残留上一局标记
    const legacyRaw = { ...snap };
    delete legacyRaw.qflags;
    ch1.applyChapter(legacyRaw, 'banshan', {});
    expect(ch1.chapter.qflags).toEqual({});

    ch1.chapter.qflags.again = 1;
    ch1.resetChapterForTests();
    expect(ch1.chapter.qflags).toEqual({});
  });

  it('quests 抽取域经 chapter1 门面实机调用行为一致：老周交互、玉片开井门控与下井入口可用且不抛错', async () => {
    await cleanState();
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const { hasRelic, takeRelic } = await import('../story/relics');

    // 1) villageErrands 域：talkZhou 转发（首次点老周走原委托首链 zhou-1）
    ch1.chapter.where = 'yudao';
    ch1.chapter.beat = 'road';
    ch1.interact('zhou');
    expect(ss.story.talkId).toBeTruthy();
    const zhouFirstScript = ss.story.scriptId;
    expect(['zhou-1', 'zhou-wait-1']).toContain(zhouFirstScript);
    ss.closeTalkForce();

    // 2) ch6WellDescent 域：interactCh6WellGate 门面（无玉片时不许开井、不抛错，给明确提示）
    ss.closeTalkForce();
    ch1.resetChapterForTests();
    ss.resetStory();
    ch1.chapter.where = 'ch6-well';
    ch1.chapter.ch6MetLuchen = true;
    ch1.chapter.ch6PassedGate = true;
    while (hasRelic('jade')) takeRelic('jade');
    expect(typeof ch1.startWellDescent).toBe('function');
    expect(typeof ch1.finishWellDescent).toBe('function');
    expect(typeof ch1.enterLaiChengFromWell).toBe('function');
    ch1.interact('ch6WellStairGate');
    expect(ch1.chapter.ch6WellOpened).toBe(false);
    // 非下井窗口期调 startWellDescent / finishWellDescent 不抛 ReferenceError（转发模块 deps 全绑定）
    expect(() => ch1.startWellDescent()).not.toThrow();
    ss.closeTalkForce();
  });
});
