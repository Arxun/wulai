#!/usr/bin/env python3
"""用官方 7za 打 Windows 离线版 .7z 压缩包并执行 7za t 完整解压级校验，同时生成 SHA-256 校验清单。

7z 优点：体积比 zip 更小（下载快、不容易断流），Bandizip / 7-Zip 原生直接打开。
用法：
  python3 tools/desktop/package_win_7z.py --unpacked dist-electron/win-unpacked --version 1.0.12 \
    --out out-desktop/wulai-1.0.12-win.7z --sha-out out-desktop/SHA256SUMS.txt --sha-files extra.exe extra.zip
"""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile


def find_7za():
    out = subprocess.check_output(['node', '-p', "require('7zip-bin').path7za"]).decode('utf-8').strip()
    p = Path(out)
    if p.exists() and os.name == 'posix':
        try:
            os.chmod(p, p.stat().st_mode | 0o111)
        except OSError:
            pass
    if not p.exists():
        # 退而求其次找 PATH 中的 7z / 7zz
        for name in ('7z', '7zz', '7za'):
            which = shutil.which(name)
            if which:
                return which
        raise RuntimeError(f'7za binary not found at {p} nor in PATH')
    return str(p)


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--unpacked', required=True, help='包含已改名 Wulai.exe 与 README.txt 的 win-unpacked 目录')
    ap.add_argument('--version', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--sha-out', default=None)
    ap.add_argument('--sha-files', nargs='*', default=[])
    args = ap.parse_args()

    unpacked = Path(args.unpacked)
    assert (unpacked / 'Wulai.exe').exists(), 'unpacked must contain Wulai.exe (run package_win_zip.py first)'

    seven = find_7za()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():
        out.unlink()

    # 用临时 staging 目录包一层 Wulai/ 顶层目录，保证用户解压出来先看到 Wulai 文件夹
    with tempfile.TemporaryDirectory(prefix='wulai-7z-stage-') as tmp:
        stage_root = Path(tmp)
        wdir = stage_root / 'Wulai'
        shutil.copytree(unpacked, wdir, symlinks=True)
        cmd = [seven, 'a', '-t7z', '-mx=5', '-m0=lzma2', '-ms=on', '-y', str(out.resolve()), 'Wulai']
        r = subprocess.run(cmd, cwd=str(stage_root), capture_output=True, text=True, encoding='utf-8', errors='replace')
        if r.returncode != 0:
            raise RuntimeError(f'7za create failed (rc={r.returncode}):\n{r.stdout[-2000:]}\n{r.stderr[-1000:]}')

    # 官方 7za t 测试所有块 CRC 与可解压性
    tr = subprocess.run([seven, 't', str(out.resolve())], capture_output=True, text=True, encoding='utf-8', errors='replace')
    assert tr.returncode == 0 and 'Everything is Ok' in tr.stdout, f'7za integrity test failed:\n{tr.stdout[-1500:]}'

    size_mb = out.stat().st_size / 1048576
    print(f'7z archive verified OK: {out} ({size_mb:.2f} MB) sha256={sha256_of(out)}')

    if args.sha_out:
        lines = [f'{sha256_of(out)}  {out.name}']
        for f in args.sha_files:
            fp = Path(f)
            if fp.exists():
                lines.append(f'{sha256_of(fp)}  {fp.name}')
        Path(args.sha_out).write_text('\n'.join(lines) + '\n', encoding='utf-8')
        print(f'SHA256SUMS written -> {args.sha_out}')


if __name__ == '__main__':
    main()
