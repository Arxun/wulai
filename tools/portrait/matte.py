# 把白底立绘抠成透明 PNG。
#
#   python3.12 tools/portrait/matte.py public/portraits/wanshu/wanshu-stand.jpg
#
# 输出同名 .png：去掉背景、按人物范围裁切，边缘留几像素羽化。
# 依赖 numpy + Pillow。
#
# 做法分两步：
#   1. 严阈值从画面四边往里漫延，得到纯背景；
#   2. 松阈值再从第一步的结果往外长，把贴着人物的背景光晕也吃掉，
#      遇到人物轮廓的墨线就停下，所以白袍不会被打穿。

import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

# 严阈值：与背景色的最大通道差小于这个值才算纯背景
STRICT_TOL = 12
# 松阈值：光晕、投影也吃进背景用
LOOSE_TOL = 26
# 边缘羽化：与背景色的差落在这段之间，按比例给透明度
EDGE_LO = 4
EDGE_HI = 18


def ring_median(a):
    """四边一圈像素的中位数，当作背景色。"""
    ring = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]], axis=0)
    return np.median(ring, axis=0)


def dilate(mask):
    out = mask.copy()
    out[1:, :] |= mask[:-1, :]
    out[:-1, :] |= mask[1:, :]
    out[:, 1:] |= mask[:, :-1]
    out[:, :-1] |= mask[:, 1:]
    return out


def grow(seed, allowed):
    """从 seed 出发，只经过 allowed 的像素往外长，长到不再变化。"""
    cur = seed & allowed
    while True:
        nxt = dilate(cur) & allowed
        if nxt.sum() == cur.sum():
            return cur
        cur = nxt


def matte(src, dst, loose_tol=LOOSE_TOL):
    im = Image.open(src).convert('RGB')
    a = np.asarray(im).astype(np.float32)
    h, w, _ = a.shape

    bg = ring_median(a)
    dist = np.abs(a - bg).max(axis=2)

    border = np.zeros((h, w), dtype=bool)
    border[0, :] = border[-1, :] = True
    border[:, 0] = border[:, -1] = True

    strict = grow(border, dist <= STRICT_TOL)
    loose = grow(strict, dist <= loose_tol)
    bgmask = loose

    subj = ~bgmask

    # 只保留最大的连通域：题跋、印章、远处墨点都是散的，连不到人物身上
    labels, n = ndimage.label(subj, structure=np.ones((3, 3)))
    if n > 1:
        sizes = ndimage.sum(subj, labels, range(1, n + 1))
        subj = labels == (int(np.argmax(sizes)) + 1)

    alpha = subj.astype(np.float32)
    edge = subj & dilate(bgmask)
    # 边缘一圈：离背景越近越透明
    ramp = np.clip((dist - EDGE_LO) / (EDGE_HI - EDGE_LO), 0.0, 1.0)
    alpha[edge] = ramp[edge]

    ys, xs = np.nonzero(alpha > 0.35)
    if not len(ys):
        raise SystemExit(f'{src}: 没找到人物')
    y0, y1 = ys.min(), ys.max() + 1
    x0, x1 = xs.min(), xs.max() + 1
    pad = 2
    y0, x0 = max(y0 - pad, 0), max(x0 - pad, 0)
    y1, x1 = min(y1 + pad, h), min(x1 + pad, w)

    rgb = np.clip(a[y0:y1, x0:x1], 0, 255)
    out = np.dstack([rgb, alpha[y0:y1, x0:x1] * 255])
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')
    img.save(dst)
    print(f'{src} → {dst}  {img.size[0]}×{img.size[1]}  背景色 {tuple(int(v) for v in bg)}  背景占比 {100 * bgmask.mean():.1f}%')


if __name__ == '__main__':
    args = sys.argv[1:]
    tol = next((int(a.split('=')[1]) for a in args if a.startswith('--tol=')), LOOSE_TOL)
    for arg in args:
        if arg.startswith('--'):
            continue
        src = arg if os.path.isabs(arg) else os.path.join(os.getcwd(), arg)
        dst = os.path.splitext(src)[0] + '.png'
        matte(src, dst, tol)
