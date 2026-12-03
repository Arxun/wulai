# 把真人照片处理成水墨参考图，给 image-01 当 subject_reference 用。
#
#   python3.12 tools/portrait/inkify.py public/reference.jpg /tmp/ink-ref.jpg
#
# 为什么要这一步：image-01 的 subject_reference 会把参考图的画风一起带进结果，
# 拿真人照片当参考，出来的一定是照片级写实，压不住画风提示词。
# 先把照片转成墨线加淡彩的风格，再拿它去锁人，出来的才是水墨。
#
# 做法：Sobel 提墨线，原图降明度降饱和当淡彩底，宣纸色打底，墨线压暗。

import os
import sys

import numpy as np
from PIL import Image, ImageFilter

PAPER = np.array([0.93, 0.90, 0.81])  # 宣纸色
INK_GAIN = 60.0  # 梯度多大算满墨
INK_STRENGTH = 0.9  # 墨线压暗的上限
SMOOTH = 1.4  # 提线前先平滑，压掉松针这类碎噪点


def inkify(src, dst):
    im = Image.open(src).convert('RGB')
    a = np.asarray(im).astype(np.float32) / 255.0

    # 墨线：平滑后取 Sobel 梯度
    g = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(SMOOTH))).astype(np.float32)
    gx = np.zeros_like(g)
    gy = np.zeros_like(g)
    gx[:, 1:-1] = g[:, 2:] - g[:, :-2]
    gy[1:-1, :] = g[2:, :] - g[:-2, :]
    mag = np.sqrt(gx * gx + gy * gy)
    ink = np.clip(mag / INK_GAIN, 0.0, 1.0)

    # 淡彩底：取亮度压暗压灰，乘宣纸色，再掺一点原色度（红衣仍是朱红）
    lum = (0.3 * a[:, :, 0] + 0.59 * a[:, :, 1] + 0.11 * a[:, :, 2])[:, :, None]
    wash = lum * 0.5 + 0.5
    chroma = a - a.mean(axis=2, keepdims=True)
    base = wash * PAPER[None, None, :] + chroma * 0.32

    # 合成：墨线越重压得越暗
    out = base * (1.0 - ink[:, :, None] * INK_STRENGTH)

    # 纸纹：细噪声 + 轻微模糊，让底子像纸
    rng = np.random.default_rng(7)
    grain = rng.normal(0.0, 0.012, out.shape[:2])[:, :, None]
    out = out + grain
    out = Image.fromarray(np.clip(out * 255, 0, 255).astype(np.uint8))
    out = out.filter(ImageFilter.GaussianBlur(0.6))
    out.save(dst, quality=94)
    print(f'{src} → {dst}  {out.size[0]}×{out.size[1]}')


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    if not os.path.isabs(src):
        src = os.path.join(os.getcwd(), src)
    if not os.path.isabs(dst):
        dst = os.path.join(os.getcwd(), dst)
    inkify(src, dst)
