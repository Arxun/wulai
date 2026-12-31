// Electron 桌面版端到端冒烟验收（用 Node 22 内置 WebSocket/fetch 走 Chrome DevTools Protocol，零额外依赖）
// 用法：
//   node tools/desktop/smoke_desktop.mjs --bin <electron或打包后二进制> [--app-arg desktop] --dist dist-apk --out <输出目录> [--expect-version 1.0.10]
// 验收项：离线首页加载、包内模型/贴图请求 200、4 组窗口大小拖拽自适应、IPC 全屏切换、F11 键进出全屏、
//         游戏场景 WebGL 画布与 HUD 随窗口缩放、游戏内系统菜单「全屏/窗口」按钮实际点击。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import os from 'node:os';

function parseArgs(argv) {
  const out = { appArgs: [], assets: [] };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--bin') out.bin = argv[++i];
    else if (k === '--app-arg') out.appArgs.push(argv[++i]);
    else if (k === '--dist') out.dist = argv[++i];
    else if (k === '--out') out.out = argv[++i];
    else if (k === '--expect-version') out.expectVersion = argv[++i];
    else if (k === '--skip-game') out.skipGame = true;
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function pickSampleAssets(distDir) {
  const picks = [];
  const walk = (dir, relBase) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = `${relBase}/${ent.name}`.replace(/^\/+/, '');
      if (ent.isDirectory()) {
        if (picks.length < 2 && ent.name !== 'su7') walk(full, rel);
      } else if (picks.length < 2 && (ent.name.endsWith('.glb') || ent.name.endsWith('.gltf') || ent.name.endsWith('.webp'))) {
        const st = fs.statSync(full);
        if (st.size > 1000) picks.push({ urlPath: '/' + rel, bytes: st.size });
      }
    }
  };
  walk(path.join(distDir, 'models'), '/models');
  return picks.length ? picks : [{ urlPath: '/index.html', bytes: 1 }];
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.bin) throw new Error('Missing --bin');
  const dist = args.dist || 'dist-apk';
  const outDir = path.resolve(args.out || 'out-desktop-smoke');
  fs.mkdirSync(outDir, { recursive: true });

  const port = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wulai-electron-smoke-'));
  const cmdArgs = [
    ...args.appArgs,
    `--user-data-dir=${userDataDir}`,
    `--remote-debugging-port=${port}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=CalculateNativeWinOcclusion',
  ];

  const child = spawn(args.bin, cmdArgs, {
    env: { ...process.env, WULAI_SMOKE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let childLog = '';
  child.stdout.on('data', (d) => { childLog += d.toString(); });
  child.stderr.on('data', (d) => { childLog += d.toString(); });

  let ws = null;
  const report = { checks: [], screenshots: [] };
  const ok = (name, detail) => {
    report.checks.push({ name, ok: true, detail });
    console.log(`  ✓ ${name}${detail ? ' — ' + JSON.stringify(detail) : ''}`);
  };

  const assert = (cond, msg, detail) => {
    if (!cond) {
      const err = new Error(`${msg}: ${JSON.stringify(detail)}`);
      err.detail = detail;
      throw err;
    }
  };

  try {
    // 等待 CDP 可用
    let targets = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 45000) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/list`);
        if (r.ok) {
          const list = await r.json();
          const page = list.find((t) => t.type === 'page' && (t.url || '').startsWith('app://'));
          if (page) { targets = page; break; }
        }
      } catch { /* retry */ }
      await sleep(250);
    }
    assert(targets, 'Electron window CDP target not ready', childLog.slice(-1500));

    ws = new WebSocket(targets.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.onopen = () => res();
      ws.onerror = (e) => rej(new Error('WebSocket error ' + (e.message || '')));
    });
    let msgId = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error)));
        else res(msg.result);
      }
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = ++msgId;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });

    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('evaluate exception: ' + JSON.stringify(r.exceptionDetails));
      return r.result?.value;
    };
    const waitFor = async (expr, timeoutMs, label) => {
      const start = Date.now();
      let last;
      while (Date.now() - start < timeoutMs) {
        try { last = await evaluate(expr); if (last) return last; } catch (e) { last = String(e); }
        await sleep(300);
      }
      assert(false, `waitFor timeout: ${label}`, last);
    };
    const shot = async (name) => {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      const p = path.join(outDir, name);
      fs.writeFileSync(p, Buffer.from(r.data, 'base64'));
      report.screenshots.push(p);
      return p;
    };

    await send('Page.enable');
    await send('Runtime.enable');

    // 1. 首页离线加载
    await waitFor(`document.querySelector('.home__title')?.textContent?.trim() === '武来'`, 45000, 'home title 武来');
    assert(await evaluate(`location.protocol === 'app:'`), 'protocol should be app:', await evaluate('location.href'));
    ok('离线首页通过 app:// 本地协议加载成功（无需任何网络）');

    // 2. 桌面桥与版本号
    const info = await evaluate(`window.wulaiDesktop ? window.wulaiDesktop.getInfo() : null`);
    assert(info && info.isDesktop === true, 'wulaiDesktop bridge missing', info);
    if (args.expectVersion) assert(info.version === args.expectVersion, 'version mismatch', info);
    ok('桌面 preload 桥可用且版本正确', info);

    // 3. 包内模型/贴图二进制请求可达
    const samples = pickSampleAssets(dist);
    const assetResults = await evaluate(`(async () => {
      const list = ${JSON.stringify(samples)};
      const out = [];
      for (const s of list) {
        const r = await fetch(s.urlPath);
        const b = await r.arrayBuffer();
        out.push({ url: s.urlPath, status: r.status, len: b.byteLength });
      }
      return out;
    })()`);
    assert(assetResults.every((x) => x.status === 200 && x.len > 500), 'asset fetch failed', assetResults);
    ok('包内模型/贴图资源经本地协议请求全部 200 且字节完整', assetResults);

    // 3.5 剧情 MP4 分段 Range 加载检查（拖进度条依赖 206 或流式 200）
    const mp4Path = args.dist + '/video';
    let rangeSample = '/index.html';
    const findMp4 = (dir) => {
      if (!fs.existsSync(dir)) return null;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) { const r = findMp4(f); if (r) return r; }
        else if (e.name.endsWith('.mp4')) return f;
      }
      return null;
    };
    const foundMp4 = findMp4(mp4Path);
    if (foundMp4) rangeSample = '/' + path.relative(args.dist, foundMp4).replace(/\\/g, '/');
    const rangeRes = await evaluate(`(async () => {
      const r = await fetch('${rangeSample}', { headers: { Range: 'bytes=0-1023' } });
      const b = await r.arrayBuffer();
      return { url: '${rangeSample}', status: r.status, len: b.byteLength, contentRange: r.headers.get('content-range') };
    })()`);
    if (foundMp4) {
      assert(rangeRes.status === 206 && rangeRes.len === 1024, 'MP4 Range streaming failed (need 206 partial content)', rangeRes);
      ok('剧情 MP4 过场视频支持 Range 206 分段流式播放（可拖进度条）', rangeRes);
    }

    // 4. 窗口拖拽拉伸自适应（首页 + 4 组不同外框尺寸）
    const setWinBounds = async (w, h) => {
      await evaluate(`window.wulaiDesktop.smokeSetBounds({ left: 40, top: 40, width: ${w}, height: ${h} })`);
    };
    await sleep(300);
    const resizeChecks = [];
    for (const [w, h] of [[1440, 900], [1024, 640], [1600, 860], [1280, 720]]) {
      await setWinBounds(w, h)
      await sleep(650);
      const m = await evaluate(`(() => {
        const r = document.querySelector('.home').getBoundingClientRect();
        return { iw: innerWidth, ih: innerHeight, rw: Math.round(r.width), rh: Math.round(r.height) };
      })()`);
      assert(Math.abs(m.iw - w) <= 30, 'window innerWidth mismatch on resize', { requested: [w, h], actual: m });
      assert(m.rw === m.iw && m.rh === m.ih, 'page root did not adapt to window resize', m);
      resizeChecks.push({ requested: [w, h], inner: [m.iw, m.ih] });
    }
    ok('窗口自由拉伸（4 组尺寸）自适应铺满、无黑边留白', resizeChecks);
    await setWinBounds(1024, 640)
    await sleep(600);
    await shot('pc-window-1024x640.png');

    // 5. IPC 全屏与 F11 进出全屏
    await evaluate(`window.wulaiDesktop.setFullscreen(true)`);
    await waitFor(`window.wulaiDesktop.isFullscreen().then(v => v === true)`, 8000, 'IPC enter fullscreen');
    await sleep(1400);
    const fsMetrics = await evaluate(`({ iw: innerWidth, ih: innerHeight, screenW: screen.width, screenH: screen.height })`);
    assert(fsMetrics.iw >= fsMetrics.screenW - 4 && fsMetrics.ih >= fsMetrics.screenH - 80, 'fullscreen did not cover screen', fsMetrics);
    ok('全屏模式铺满整个屏幕', fsMetrics);
    await shot('pc-fullscreen.png');

    const pressF11 = async () => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'F11', code: 'F11', windowsVirtualKeyCode: 122, nativeVirtualKeyCode: 122 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F11', code: 'F11', windowsVirtualKeyCode: 122, nativeVirtualKeyCode: 122 });
    };
    await pressF11();
    await waitFor(`window.wulaiDesktop.isFullscreen().then(v => v === false)`, 8000, 'F11 leave fullscreen');
    await sleep(700);
    ok('按 F11 退出全屏恢复窗口成功');

    await pressF11();
    await waitFor(`window.wulaiDesktop.isFullscreen().then(v => v === true)`, 8000, 'F11 enter fullscreen again');
    ok('按 F11 从窗口进入全屏成功');
    await evaluate(`window.wulaiDesktop.setFullscreen(false)`);
    await waitFor(`window.wulaiDesktop.isFullscreen().then(v => v === false)`, 8000, 'restore window mode');
    await setWinBounds(1366, 820)
    await sleep(600);

    // 6. 游戏场景 WebGL 画布与窗口拖拽缩放 + 系统菜单「全屏/窗口」按钮
    if (!args.skipGame) {
      await send('Page.navigate', { url: 'app://wulai/index.html?mode=game&drill=1&mobile=0' });
      await waitFor(`(() => {
        const c = document.querySelector('.frame.wide canvas');
        if (!c) return false;
        const r = c.getBoundingClientRect();
        return r.width > 300 && r.height > 200;
      })()`, 60000, 'game WebGL canvas mounted');
      await sleep(4500);

      const gameSizes = [];
      for (const [w, h] of [[1280, 720], [1440, 860], [1024, 640]]) {
        await setWinBounds(w, h)
        await sleep(800);
        const gm = await evaluate(`(() => {
          const c = document.querySelector('.frame.wide canvas');
          const r = c.getBoundingClientRect();
          return { iw: innerWidth, ih: innerHeight, cw: Math.round(r.width), ch: Math.round(r.height), bw: c.width, bh: c.height, isMobileLayout: document.body.innerText.includes('↻ 旋转') && !!document.querySelector('.mobile-rotate-fab') };
        })()`);
        assert(Math.abs(gm.cw - gm.iw) <= 2 && Math.abs(gm.ch - gm.ih) <= 2, 'game canvas did not track window size', gm);
        assert(gm.bw >= gm.iw && gm.bh >= gm.ih, 'canvas backing buffer did not update on resize', gm);
        gameSizes.push({ inner: [gm.iw, gm.ih], canvasCss: [gm.cw, gm.ch], canvasBuffer: [gm.bw, gm.bh] });
      }
      ok('游戏内 WebGL 画布随窗口拉伸实时匹配尺寸与渲染缓冲（PC 键鼠布局不切换成手机布局）', gameSizes);
      await shot('pc-game-1024x640.png');
      await setWinBounds(1280, 720)
      await sleep(600);
      await shot('pc-game-1280x720.png');

      // Esc 打开系统菜单，检查「全屏 / 窗口」按钮并实际点击
      const pressKey = async (key, code, vk) => {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
      };
      await pressKey('Escape', 'Escape', 27);
      await waitFor(`!!document.querySelector('.sys-fullscreen-btn')`, 10000, 'SystemMenu desktop fullscreen button');
      const labelBefore = await evaluate(`document.querySelector('.sys-fullscreen-btn')?.textContent`);
      await evaluate(`document.querySelector('.sys-fullscreen-btn').click()`);
      await waitFor(`window.wulaiDesktop.isFullscreen().then(v => v === true)`, 8000, 'SystemMenu button enter fullscreen');
      await waitFor(`document.querySelector('.sys-fullscreen-btn')?.textContent === '窗口'`, 5000, 'SystemMenu button label switch to 窗口');
      await evaluate(`document.querySelector('.sys-fullscreen-btn').click()`);
      await waitFor(`window.wulaiDesktop.isFullscreen().then(v => v === false)`, 8000, 'SystemMenu button exit fullscreen');
      ok('系统菜单「全屏/窗口」按钮存在且点击切换生效', { labelBefore, afterEnterLabel: '窗口' });
      // 关闭菜单恢复
      await pressKey('Escape', 'Escape', 27);
      await shot('pc-game-clean-1280x720.png');
    }

    fs.writeFileSync(path.join(outDir, 'smoke-report.json'), JSON.stringify(report, null, 2));
    console.log('SMOKE_DESKTOP_OK all checks passed ->', path.join(outDir, 'smoke-report.json'));
  } catch (err) {
    console.error('SMOKE_DESKTOP_FAIL:', err.message);
    try { fs.writeFileSync(path.join(outDir, 'child-process.log'), childLog); } catch { /* ignore */ }
    console.error(childLog.slice(-3000));
    process.exitCode = 1;
  } finally {
    try { if (ws) ws.close(); } catch { /* ignore */ }
    try { child.kill('SIGKILL'); } catch { /* ignore */ }
    // 等子进程退出再清理临时目录
    await new Promise((r) => {
      const t = setTimeout(r, 3000);
      child.once('exit', () => { clearTimeout(t); r(); });
    });
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main();
