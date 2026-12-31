import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

describe('PC 桌面离线包契约（窗口/全屏/拖拽自适应、离线自包含、独立标签不影响手机包）', () => {
  it('main.mjs 本地离线协议、安全隔离、F11 全屏与最小窗口配置齐全', () => {
    const src = fs.readFileSync('desktop/main.mjs', 'utf8');
    expect(src).toContain("scheme: PROTOCOL_SCHEME");
    expect(src).toContain("supportFetchAPI: true");
    expect(src).toContain("stream: true");
    expect(src).toContain("contextIsolation: true");
    expect(src).toContain("nodeIntegration: false");
    expect(src).toContain("sandbox: true");
    expect(src).toContain("backgroundThrottling: false");
    expect(src).toContain("minWidth: 800");
    expect(src).toContain("minHeight: 450");
    expect(src).toContain("input.key === 'F11'");
    // 目录穿越防护
    expect(src).toContain('fullPath.startsWith(DIST_DIR + path.sep)');
    // Range 透传保证剧情视频可拖进度
    expect(src).toContain("request.headers.get('range')");
  });

  it('preload 暴露 wulaiDesktop 全屏接口并兜底捕获 F11 / Ctrl+Cmd+F，主进程有防抖防双重翻转', () => {
    const pre = fs.readFileSync('desktop/preload.cjs', 'utf8');
    expect(pre).toContain("contextBridge.exposeInMainWorld('wulaiDesktop'");
    expect(pre).toContain("window.addEventListener('keydown'");
    expect(pre).toContain("e.key === 'F11'");
    expect(pre).toContain("e.metaKey && e.ctrlKey");
    const main = fs.readFileSync('desktop/main.mjs', 'utf8');
    expect(main).toContain('now - lastFsToggleAt < 350');
  });

  it('electron-builder 配置只打桌面壳与 dist-apk，排除 node_modules；pc-* 标签不触发安卓/iOS/PC 混跑', () => {
    const eb = fs.readFileSync('electron-builder.desktop.yml', 'utf8');
    expect(eb).toContain('"dist-apk/**/*"');
    expect(eb).toContain('"!node_modules/**/*"');
    const wf = fs.readFileSync('.github/workflows/build-desktop.yml', 'utf8');
    expect(wf).toContain("- 'pc-*'");
    expect(wf).toContain('smoke_desktop.mjs');
    expect(wf).toContain('package_win_zip.py');
    // 独立 pc-* 不以 v / apk- / ios- 开头，不会命中其它三个工作流的 tag 规则
    for (const prefix of ['v', 'apk-', 'ios-']) {
      expect('pc-v1.0.10'.startsWith(prefix)).toBe(false);
    }
  });

  it('系统菜单桌面「全屏/窗口」按钮与 F11 快捷键并存（非桌面平台不显示）', () => {
    const sm = fs.readFileSync('src/scenes/game/SystemMenu.jsx', 'utf8');
    expect(sm).toContain('sys-fullscreen-btn');
    expect(sm).toContain('window.wulaiDesktop');
    expect(sm).toContain("isFs ? '窗口' : '全屏'");
  });

  it('Windows 绿色 zip 脚本产出纯 ASCII 内部路径、含 Wulai.exe 与 UTF-8 BOM 说明文档且完整性通过', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wulai-pkg-test-'));
    try {
      const unpacked = path.join(tmp, 'win-unpacked');
      fs.mkdirSync(path.join(unpacked, 'resources'), { recursive: true });
      fs.writeFileSync(path.join(unpacked, '武来.exe'), 'MZ-fake-exe-binary');
      fs.writeFileSync(path.join(unpacked, 'resources', 'app.asar'), 'fake-asar');
      const out = path.join(tmp, 'wulai-test-win.zip');
      execFileSync('python3', ['tools/desktop/package_win_zip.py', '--unpacked', unpacked, '--version', '1.0.10', '--out', out]);
      const check = execFileSync('python3', ['-c', `
import zipfile, sys
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    names = z.namelist()
    assert 'Wulai/Wulai.exe' in names
    assert 'Wulai/README.txt' in names
    assert all(n.isascii() for n in names), names
    data = z.read('Wulai/README.txt')
    assert data.startswith(b'\\xef\\xbb\\xbf')
    assert 'Wulai.exe' in data.decode('utf-8-sig')
print('zip verified')
`, out]).toString().trim();
      expect(check).toBe('zip verified');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
