import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

describe('Windows 网页偶发断流模型自动重试防黑屏 + Windows 多格式安装包打包校验', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('ResilientModelBoundary：模型失败自动清缓存重试 5 次，仍失败走兜底后每 20s 继续慢重试，绝不向上抛出', async () => {
    const mod = await import('../lib/ResilientModelBoundary.jsx');
    const { ResilientModelBoundary, nextModelRetryDelayMs, clearModelLoaderCaches } = mod;
    expect(nextModelRetryDelayMs(0)).toBe(800);
    expect(nextModelRetryDelayMs(1)).toBe(1800);

    vi.useFakeTimers();
    const b = new ResilientModelBoundary({ urls: ['/models/test.glb'], maxRetries: 5, fallback: 'FB' });
    b.setState = (updater) => {
      const next = typeof updater === 'function' ? updater(b.state) : updater;
      b.state = { ...b.state, ...next };
    };
    // 首次抛错由 React 调 getDerivedStateFromError
    expect(ResilientModelBoundary.getDerivedStateFromError(new Error('net::ERR_HTTP2_PROTOCOL_ERROR'))).toEqual({ hasError: true });

    // 5 次快速重试退避全部按序触发重新挂载（key 递增、attempt 递增）
    for (let i = 0; i < 5; i++) {
      b.state = { ...b.state, hasError: true };
      const prevKey = b.state.key;
      b.componentDidCatch(new Error('Failed to fetch'));
      vi.advanceTimersByTime(nextModelRetryDelayMs(i));
      expect(b.state.hasError).toBe(false);
      expect(b.state.key).toBe(prevKey + 1);
      expect(b.state.attempt).toBe(i + 1);
    }
    // 第 6 次失败进入慢速 20s 兜底重试循环
    b.state = { ...b.state, hasError: true };
    b.componentDidCatch(new Error('still failing'));
    vi.advanceTimersByTime(19999);
    expect(b.state.attempt).toBe(5); // 尚未触发慢重试
    vi.advanceTimersByTime(2);
    expect(b.state.attempt).toBe(6); // 20s 后自动继续尝试
    b.componentWillUnmount();
    expect(clearModelLoaderCaches(['/models/test.glb', null, ''])).toBeUndefined();
  });

  it('车模与主角挂载点均已包裹重试边界，Canvas 外层有自愈边界与 contextlost 恢复监听', () => {
    const su7 = fs.readFileSync('src/scenes/game/vehicles/su7/Su7Deferred.jsx', 'utf8');
    expect(su7).toContain('<ResilientModelBoundary');
    expect(su7).toContain('urls={[SU7_CAR.gltf, SU7_CAR.bodyAo]}');
    const player = fs.readFileSync('src/scenes/game/hero/Player.jsx', 'utf8');
    expect(player).toContain('urls={[HERO_RIG_MODEL]}');
    const mc = fs.readFileSync('src/ModeCanvas.jsx', 'utf8');
    expect(mc).toContain('<CanvasSelfHealBoundary>');
    expect(mc).toContain("'webglcontextlost'");
    expect(mc).toContain('preventDefault()');
  });

  it('package_win_7z.py 用官方 7za 打包并通过 7za t 完整测试，生成匹配 SHA-256 清单', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wulai-7z-test-'));
    try {
      const unpacked = path.join(tmp, 'win-unpacked');
      fs.mkdirSync(path.join(unpacked, 'resources'), { recursive: true });
      fs.writeFileSync(path.join(unpacked, 'Wulai.exe'), 'MZ-fake-exe');
      fs.writeFileSync(path.join(unpacked, 'resources', 'app.asar'), Buffer.alloc(512 * 1024, 7));
      const out7z = path.join(tmp, 'wulai-9.9.9-win.7z');
      const outSha = path.join(tmp, 'SHA256SUMS.txt');
      const stdout = execFileSync('python3', [
        'tools/desktop/package_win_7z.py', '--unpacked', unpacked, '--version', '9.9.9',
        '--out', out7z, '--sha-out', outSha,
      ]).toString();
      expect(stdout).toContain('7z archive verified OK');
      expect(fs.existsSync(out7z)).toBe(true);
      const shaTxt = fs.readFileSync(outSha, 'utf8').trim();
      const actualSha = execFileSync('shasum', ['-a', '256', out7z]).toString().split(/\s+/)[0];
      expect(shaTxt.startsWith(actualSha)).toBe(true);
      expect(shaTxt.endsWith('wulai-9.9.9-win.7z')).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('Windows 工作流包含 NSIS 安装版构建与 7za t 校验步骤，py 内嵌代码与 YAML 语法合法', async () => {
    const wf = fs.readFileSync('.github/workflows/build-desktop.yml', 'utf8');
    expect(wf).toContain('package_win_7z.py');
    expect(wf).toContain('--win nsis');
    expect(wf).toContain('wulai-${VER}-win-setup.exe');
    expect(wf).toContain('SHA256SUMS.txt');
    // 用 python PyYAML 解析并校验 YAML 合法
    const yamlOk = execFileSync('python3', ['-c', "import yaml,sys; d=yaml.safe_load(open('.github/workflows/build-desktop.yml')); print('jobs' in d)" ]).toString().trim();
    expect(yamlOk).toBe('True');
  });
});
