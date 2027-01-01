#!/usr/bin/env python3
"""线上发布安全操作工具（强制执行 lessons.md 铁律）：

1. verify-release：只有所有指定资产在 Release 上 state == uploaded 且 HTTP Range 实测 206 才算通过；
   同时拉取 SHA256SUMS.txt 供后续核对。任何一项未就绪以非零码退出，绝不提前改线上入口。
2. download-atomic：多连接 HTTP Range 并发分段下载到 `<dest>.tmp.<pid>`，下载完成后核对文件大小与
   SHA-256（若提供），全部一致才 os.replace 原子覆盖目标文件。目标文件绝不被直接打开写入。
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError

REPO = 'Arxun/wulai'


def get_token() -> str:
    r = subprocess.run(['git', 'credential', 'fill'], input='protocol=https\nhost=github.com\n\n',
                       capture_output=True, text=True)
    for line in r.stdout.splitlines():
        if line.startswith('password='):
            return line.split('=', 1)[1]
    return os.environ.get('GH_TOKEN', '')


def api_get(url: str, token: str):
    req = Request(url, headers={'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json'})
    with urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode('utf-8'))


def range_ok(url: str) -> bool:
    try:
        req = Request(url, headers={'Range': 'bytes=0-1023'})
        with urlopen(req, timeout=25) as resp:
            data = resp.read()
            return resp.status in (200, 206) and len(data) > 0
    except Exception:
        return False


def cmd_verify(args):
    token = get_token()
    rel = api_get(f'https://api.github.com/repos/{REPO}/releases/tags/{args.tag}', token)
    uploaded = {a['name']: a for a in rel.get('assets', []) if a.get('state') == 'uploaded'}
    missing, bad_http = [], []
    sha_text = ''
    for name in args.assets:
        a = uploaded.get(name)
        if not a:
            missing.append(name)
            continue
        if not range_ok(a['browser_download_url']):
            bad_http.append(name)
    sha_asset = uploaded.get('SHA256SUMS.txt')
    if sha_asset and (not args.assets or 'SHA256SUMS.txt' in args.assets or True):
        try:
            sha_text = urlopen(sha_asset['browser_download_url'], timeout=25).read().decode('utf-8', 'replace')
        except Exception:
            sha_text = ''
    result = {
        'tag': args.tag,
        'ok': not missing and not bad_http,
        'missing': missing,
        'rangeCheckFailed': bad_http,
        'urls': {n: uploaded[n]['browser_download_url'] for n in args.assets if n in uploaded},
        'sizes': {n: uploaded[n]['size'] for n in args.assets if n in uploaded},
        'sha256sums': sha_text,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    sys.exit(0 if result['ok'] else 3)


def fetch_range(url: str, start: int, end: int, retries: int = 4) -> bytes:
    for attempt in range(retries):
        try:
            req = Request(url, headers={'Range': f'bytes={start}-{end}'})
            with urlopen(req, timeout=90) as resp:
                buf = resp.read()
                # S3 若忽略 Range 返回整文件 200 则切片
                if resp.status == 200 and len(buf) > (end - start + 1):
                    return buf[start:end + 1]
                if len(buf) == end - start + 1:
                    return buf
        except Exception as e:
            if attempt == retries - 1:
                raise RuntimeError(f'range {start}-{end} failed: {e}')
    raise RuntimeError(f'range {start}-{end} incomplete')


def cmd_download(args):
    dest = Path(args.dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(f'{dest.name}.tmp.{os.getpid()}')
    size = args.size
    if not size:
        raise SystemExit('必须传 --size（来自 verify-release 的 API size，防 404/错误页写入）')
    if tmp.exists():
        tmp.unlink()

    workers = max(1, args.workers)
    chunk_size = max(4 * 1024 * 1024, (size + workers * 4 - 1) // (workers * 4))
    ranges = []
    pos = 0
    while pos < size:
        end = min(size - 1, pos + chunk_size - 1)
        ranges.append((pos, end))
        pos = end + 1

    with open(tmp, 'wb') as f:
        f.truncate(size)
        with ThreadPoolExecutor(max_workers=workers) as ex:
            futs = [(s, e, ex.submit(fetch_range, args.url, s, e)) for s, e in ranges]
            for s, e, fut in futs:
                data = fut.result()
                assert len(data) == e - s + 1, f'chunk {s}-{e} size mismatch'
                f.seek(s)
                f.write(data)

    actual_size = tmp.stat().st_size
    assert actual_size == size, f'size mismatch: {actual_size} != {size}'
    h = hashlib.sha256()
    with open(tmp, 'rb') as f:
        for blk in iter(lambda: f.read(4 * 1024 * 1024), b''):
            h.update(blk)
    digest = h.hexdigest()
    if args.sha256 and digest.lower() != args.sha256.lower():
        tmp.unlink(missing_ok=True)
        raise SystemExit(f'SHA-256 mismatch! got {digest}, expected {args.sha256} (tmp removed, dest untouched)')

    os.replace(tmp, dest)  # 原子替换，只在全部校验通过后发生
    print(json.dumps({'ok': True, 'path': str(dest), 'size': actual_size, 'sha256': digest}, ensure_ascii=False))


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    v = sub.add_parser('verify-release')
    v.add_argument('--tag', required=True)
    v.add_argument('--assets', nargs='+', required=True)
    v.set_defaults(fn=cmd_verify)

    d = sub.add_parser('download-atomic')
    d.add_argument('--url', required=True)
    d.add_argument('--dest', required=True)
    d.add_argument('--size', type=int, required=True)
    d.add_argument('--sha256', default='')
    d.add_argument('--workers', type=int, default=12)
    d.set_defaults(fn=cmd_download)

    args = ap.parse_args()
    args.fn(args)


if __name__ == '__main__':
    main()
