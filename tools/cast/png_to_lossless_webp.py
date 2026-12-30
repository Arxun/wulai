#!/usr/bin/env python3
"""
批量将 PNG 无损转 WebP（lossless=True）：
- 若原图无透明通道（RGB 或 alpha 全 255），直接存 RGB WebP 不背多余 alpha 平面；
- 用 PIL 解码回 RGBA，与原图展开的 RGBA 逐字节比对，100% 像素一致且字节数更小才 use=true。
"""
import json
import os
import sys
from PIL import Image

def main():
    manifest_path = sys.argv[1]
    with open(manifest_path, 'r', encoding='utf-8') as f:
        items = json.load(f)['items']
    out = []
    for it in items:
        orig = Image.open(it['src'])
        rgba_ref = orig.convert('RGBA')
        opaque = True
        if orig.mode == 'RGBA':
            opaque = orig.getchannel('A').getextrema() == (255, 255)
        src_for_webp = orig.convert('RGB') if (orig.mode != 'RGB' and opaque) or orig.mode == 'RGB' else orig.convert('RGBA')
        src_for_webp.save(it['dst'], 'WEBP', lossless=True, quality=100, method=6)
        dec_rgba = Image.open(it['dst']).convert('RGBA')
        same = (rgba_ref.size == dec_rgba.size and rgba_ref.tobytes() == dec_rgba.tobytes())
        png_b = os.path.getsize(it['src'])
        webp_b = os.path.getsize(it['dst'])
        use = bool(same and webp_b < png_b)
        out.append({'src': it['src'], 'use': use, 'pngBytes': png_b, 'webpBytes': webp_b, 'pixelExact': same})
    with open(manifest_path + '.out.json', 'w', encoding='utf-8') as f:
        json.dump(out, f)

if __name__ == '__main__':
    main()
