#!/usr/bin/env python3
"""
离线 Android APK（Capacitor）webDir 准备脚本：
1) 调用 Vite 以 base='/'、publicDir=False 编译纯代码包到临时目录（不含 293MB 原样 public）；
2) 按「全十章实际离线运行所需 + 剔除冗余候选副本」精选 public 资源写入 dist-apk/：
   - 模型：保留所有 .glb 与非 glb 配套文件（gltf/bin/贴图），仅剔除 4 个游戏模式绝不加载的主角对比/低模备份 GLB；
   - 立牌：只带 portrait-stands/ 全部 .webp（约 2.6MB）；剔除 46MB 的 -stand.png 原图（代码内所有立牌加载器均走 standTextureUrl 先读 webp）；
   - 头像：带 portrait-thumb/ 全部缩略图；portraits/ 下原图 .jpg 与非立牌 .png 压到 ≤1024px 作兜底；
   - 道具图：props/ 全部保留（UI PNG 由 1024² 缩到 512²，道具 JPG 缩到 ≤800px，章节封面保持原尺寸）；
   - 其余：draco/、home/、cg/、video/、vfx/、photo3d/、reference.jpg 全部带齐，确保断网跑十章不 404、不外联。
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent.parent
TMP_WEB = ROOT / 'dist-apk-web'
OUT_DIR = ROOT / 'dist-apk'

# 仅以下 4 个 GLB 是低模预览或 URL ?heroGlb=orig/opt1024/lod60 调试对比副本，游戏模式从不加载
SKIP_MODEL_GLBS = {
    'models/hero/xiaowu.glb',
    'models/hero/xiaowu-rig.glb',
    'models/hero/xiaowu-rig.opt1024.glb',
    'models/hero/xiaowu-rig.lod60.glb',
}


def ensure_node22():
    candidate = Path('/Users/dongxun/.nvm/versions/node/v22.22.1/bin')
    if candidate.exists() and os.name != 'nt':
        os.environ['PATH'] = str(candidate) + os.pathsep + os.environ.get('PATH', '')


def save_jpg(im, dst, max_side=None, quality=82):
    dst.parent.mkdir(parents=True, exist_ok=True)
    im = im.convert('RGB')
    if max_side and max(im.size) > max_side:
        w, h = im.size
        r = max_side / max(w, h)
        im = im.resize((max(1, round(w * r)), max(1, round(h * r))), Image.LANCZOS)
    im.save(dst, 'JPEG', quality=quality, optimize=True, progressive=True)


def save_png(im, dst, max_side=None):
    dst.parent.mkdir(parents=True, exist_ok=True)
    if im.mode not in ('RGBA', 'RGB'):
        im = im.convert('RGBA')
    if max_side and max(im.size) > max_side:
        w, h = im.size
        r = max_side / max(w, h)
        im = im.resize((max(1, round(w * r)), max(1, round(h * r))), Image.LANCZOS)
    im.save(dst, 'PNG', optimize=True)


def copy_tree_filtered(src_rel, pred):
    src = ROOT / 'public' / src_rel
    for p in src.rglob('*'):
        if not p.is_file():
            continue
        rel = p.relative_to(ROOT / 'public').as_posix()
        if not pred(rel, p):
            continue
        dst = OUT_DIR / rel
        if src_rel == 'portraits':
            name = p.name
            if name.endswith('-stand.png'):
                continue
            dst.parent.mkdir(parents=True, exist_ok=True)
            im = Image.open(p)
            if name.lower().endswith('.jpg'):
                save_jpg(im, dst, max_side=1024, quality=82)
            else:
                save_png(im, dst, max_side=1024)
        elif src_rel == 'props':
            dst.parent.mkdir(parents=True, exist_ok=True)
            if '/zhangjie/' in rel or rel.startswith('props/fx/'):
                shutil.copy2(p, dst)
            elif p.suffix.lower() == '.png':
                save_png(Image.open(p), dst, max_side=512 if rel.startswith('props/ui/') else 640)
            elif p.suffix.lower() == '.jpg':
                save_jpg(Image.open(p), dst, max_side=800, quality=80)
            else:
                shutil.copy2(p, dst)
        elif src_rel == 'cg' and p.suffix.lower() == '.png' and p.stat().st_size > 400_000:
            save_png(Image.open(p), OUT_DIR / rel, max_side=1280)
        elif src_rel == 'cg' and p.suffix.lower() in ('.jpg', '.jpeg') and p.stat().st_size > 400_000:
            save_jpg(Image.open(p), OUT_DIR / rel, max_side=1280, quality=84)
        else:
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dst)


def main():
    ensure_node22()
    if TMP_WEB.exists():
        shutil.rmtree(TMP_WEB)
    vite_bin = ROOT / 'node_modules' / '.bin' / ('vite.cmd' if os.name == 'nt' else 'vite')
    print('[apk] 1/4 Vite 离线构建（base=/, publicDir=false）…', flush=True)
    subprocess.run([str(vite_bin), 'build', '--config', 'vite.apk.config.mjs'], cwd=ROOT, check=True)

    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True)

    print('[apk] 2/4 复制编译产物（index.html + assets）…', flush=True)
    shutil.copy2(TMP_WEB / 'index.html', OUT_DIR / 'index.html')
    shutil.copytree(TMP_WEB / 'assets', OUT_DIR / 'assets')
    (OUT_DIR / '.nojekyll').touch()
    shutil.rmtree(TMP_WEB)

    print('[apk] 3/4 收集并精简 public 离线资源…', flush=True)
    copy_tree_filtered('models', lambda rel, p: not (p.suffix.lower() == '.glb' and rel in SKIP_MODEL_GLBS))
    for d in ['draco', 'portrait-stands', 'portrait-thumb', 'portraits', 'props', 'home', 'cg', 'video', 'vfx', 'photo3d']:
        copy_tree_filtered(d, lambda rel, p: True)
    ref_jpg = ROOT / 'public' / 'reference.jpg'
    if ref_jpg.exists():
        save_jpg(Image.open(ref_jpg), OUT_DIR / 'reference.jpg', max_side=1024, quality=82)

    # 立牌完整性断言：70 张立牌 webp 必须全部在离线包内
    stand_pngs = [p for p in (ROOT / 'public' / 'portraits').rglob('*-stand.png')]
    missing_webp = []
    for sp in stand_pngs:
        rel_webp = sp.relative_to(ROOT / 'public').as_posix().replace('portraits/', 'portrait-stands/', 1).replace('-stand.png', '-stand.webp')
        if not (OUT_DIR / rel_webp).exists():
            missing_webp.append(rel_webp)
    if missing_webp:
        raise RuntimeError(f'离线包缺少立牌 WebP：{missing_webp}')

    manifest = {
        'totalBytes': sum(p.stat().st_size for p in OUT_DIR.rglob('*') if p.is_file()),
        'totalFiles': sum(1 for p in OUT_DIR.rglob('*') if p.is_file()),
        'byDir': {},
    }
    for top in sorted(OUT_DIR.iterdir()):
        if top.is_dir():
            manifest['byDir'][top.name] = {
                'files': sum(1 for p in top.rglob('*') if p.is_file()),
                'bytes': sum(p.stat().st_size for p in top.rglob('*') if p.is_file()),
            }
        else:
            manifest['byDir'][top.name] = {'files': 1, 'bytes': top.stat().st_size}
    (ROOT / 'apk-web-manifest.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding='utf-8')

    print(f"[apk] 4/4 完成：dist-apk 共 {manifest['totalFiles']} 个文件，"
          f"{manifest['totalBytes'] / 1048576:.2f} MB", flush=True)
    for k, v in sorted(manifest['byDir'].items(), key=lambda kv: -kv[1]['bytes']):
        print(f"  {k:22s} {v['files']:5d} 个文件  {v['bytes']/1048576:8.2f} MB", flush=True)


if __name__ == '__main__':
    main()
