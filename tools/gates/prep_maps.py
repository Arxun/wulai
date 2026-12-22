"""从参考图抽出石门各面的高度、颜色和鸱尾遮罩。"""
import os

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "maps")
FRONT = os.path.join(ROOT, "ref-front.jpg")
VIEWS = os.path.join(ROOT, "ref-views.jpg")


def gauss(a, sigma):
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(radius=sigma))).astype(np.float32)


def fg_mask(rgb, bg_cut=155):
    """从画面边缘灌水，避免把石面上的高光抠成洞。"""
    gray = rgb.mean(2)
    cand = (
        (np.abs(rgb[:, :, 0] - rgb[:, :, 1]) < 18)
        & (np.abs(rgb[:, :, 1] - rgb[:, :, 2]) < 18)
        & (gray > bg_cut)
    )
    cand |= gray > 200
    flooded = flood_from_border(cand)
    return ~flooded


def flood_from_border(bg):
    h, w = bg.shape
    seen = np.zeros_like(bg, dtype=bool)
    stack = []
    for x in range(w):
        if bg[0, x]:
            stack.append((0, x))
        if bg[h - 1, x]:
            stack.append((h - 1, x))
    for y in range(h):
        if bg[y, 0]:
            stack.append((y, 0))
        if bg[y, w - 1]:
            stack.append((y, w - 1))
    while stack:
        y, x = stack.pop()
        if seen[y, x]:
            continue
        seen[y, x] = True
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and bg[ny, nx] and not seen[ny, nx]:
                stack.append((ny, nx))
    return seen


def largest_component(mask):
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    best = []
    for y in range(h):
        for x in range(w):
            if not mask[y, x] or seen[y, x]:
                continue
            stack = [(y, x)]
            seen[y, x] = True
            cells = []
            while stack:
                cy, cx = stack.pop()
                cells.append((cy, cx))
                for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
            if len(cells) > len(best):
                best = cells
    out = np.zeros_like(mask)
    for y, x in best:
        out[y, x] = True
    return out


def chiwen_mask(rgb, cut=186):
    """鸱尾贴着浅灰背景，按亮度从边缘灌水，保住卷曲外轮廓。"""
    gray = rgb.mean(2)
    flooded = flood_from_border(gray > cut)
    stone = largest_component(~flooded)
    im = Image.fromarray((stone.astype(np.uint8) * 255))
    im = im.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    stone = np.asarray(im) > 127
    return largest_component(stone)


def norm_masked(h, mask, p=(2, 98)):
    vals = h[mask] if mask.any() else h.ravel()
    lo, hi = np.percentile(vals, p)
    out = np.clip((h - lo) / (hi - lo + 1e-6), 0, 1)
    if mask.any():
        out = np.where(mask, out, 0.0)
    return out.astype(np.float32)


def height_maps(gray, mask, sigma_struct=10.0, sigma_carve=6.5):
    low = gauss(gray, sigma_struct)
    mid = gray - gauss(gray, sigma_carve)
    grit = gray - gauss(gray, 1.6)
    structure = norm_masked(low, mask)
    carve = norm_masked(mid * 0.96 + grit * 0.28, mask)
    combined = np.clip(structure * 0.36 + carve * 0.76, 0, 1)
    combined = gauss(combined * 255.0, 0.78) / 255.0
    combined = np.where(mask, combined, 0.0)
    return structure, carve, combined


def save_gray(path, h, scale=4, blur=0.35):
    im = Image.fromarray((np.clip(h, 0, 1) * 255).astype(np.uint8))
    if scale > 1:
        im = im.resize((im.width * scale, im.height * scale), Image.Resampling.LANCZOS)
        if blur > 0:
            im = im.filter(ImageFilter.GaussianBlur(radius=blur))
    im.save(path)


def save_rgb(path, rgb, mask=None, scale=4):
    out = rgb.copy()
    if mask is not None:
        fill = np.median(rgb[mask], axis=0) if mask.any() else np.array([120, 118, 112])
        out = np.where(mask[..., None], rgb, fill)
    im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    if scale > 1:
        im = im.resize((im.width * scale, im.height * scale), Image.Resampling.LANCZOS)
    im.save(path)


def crop_pack(rgb, mask, box, name, sigma_struct=10.0, sigma_carve=6.5):
    x0, y0, x1, y1 = box
    c = rgb[y0:y1, x0:x1]
    m = mask[y0:y1, x0:x1]
    g = c.mean(2)
    structure, carve, combined = height_maps(g, m, sigma_struct, sigma_carve)
    save_rgb(os.path.join(OUT, f"{name}_color.png"), c, m)
    save_gray(os.path.join(OUT, f"{name}_mask.png"), m.astype(np.float32), blur=0.0)
    save_gray(os.path.join(OUT, f"{name}_struct.png"), structure)
    save_gray(os.path.join(OUT, f"{name}_carve.png"), carve)
    save_gray(os.path.join(OUT, f"{name}_height.png"), combined)
    print(name, c.shape[1], c.shape[0], "mask", float(m.mean()))


def main():
    os.makedirs(OUT, exist_ok=True)
    front = np.asarray(Image.open(FRONT).convert("RGB")).astype(np.float32)
    fmask = fg_mask(front)
    views = np.asarray(Image.open(VIEWS).convert("RGB")).astype(np.float32)
    vmask = fg_mask(views)

    # ref-front.jpg 757x757。柱和础只取正面，不把内侧回面裁进去。
    crops = {
        "lintel": (196, 146, 556, 232),
        "lintel_full": (148, 128, 608, 252),
        "drum_l": (143, 138, 228, 252),
        "drum_r": (528, 138, 612, 252),
        "chiwen_l": (186, 62, 276, 136),
        "chiwen_r": (482, 62, 572, 132),
        "pillar_l": (176, 226, 272, 532),
        "pillar_r": (484, 226, 582, 532),
        "base_l": (172, 528, 276, 688),
        "base_r": (482, 528, 586, 688),
        "capital_l": (174, 226, 274, 268),
        "band_l": (184, 292, 272, 348),
    }
    for name, box in crops.items():
        crop_pack(front, fmask, box, name)

    for name, box, lintel_y in (
        ("chiwen_l", crops["chiwen_l"], 135),
        ("chiwen_r", crops["chiwen_r"], 131),
    ):
        x0, y0, x1, y1 = box
        crop = front[y0:y1, x0:x1]
        m = chiwen_mask(crop)
        cut = max(0, lintel_y - y0)
        m[cut:, :] = False
        m = largest_component(m)
        save_gray(os.path.join(OUT, f"{name}_sil.png"), m.astype(np.float32), scale=8, blur=0.7)
        save_rgb(os.path.join(OUT, f"{name}_color.png"), crop, m)
        g = crop.mean(2)
        _, _, combined = height_maps(g, m, 7.0, 4.2)
        save_gray(os.path.join(OUT, f"{name}_height.png"), combined, scale=8, blur=0.3)
        save_gray(os.path.join(OUT, f"{name}_mask.png"), m.astype(np.float32), scale=8, blur=0.0)
        print(name, "sil", float(m.mean()), "box", box)

    side = {
        "side_pillar": (584, 248, 686, 542),
        "side_lintel": (562, 114, 708, 236),
        "side_chiwen": (592, 38, 670, 118),
        "side_base": (556, 528, 716, 668),
        "side_capital": (574, 228, 696, 278),
        "side_band": (580, 268, 690, 348),
    }
    for name, box in side.items():
        crop_pack(views, vmask, box, name, sigma_struct=8.0, sigma_carve=5.5)

    back = {
        "back_lintel": (860, 140, 1180, 230),
        "back_pillar": (828, 230, 950, 545),
        "back_base": (800, 530, 970, 668),
    }
    for name, box in back.items():
        crop_pack(views, vmask, box, name)

    save_rgb(os.path.join(OUT, "front_full_color.png"), front, fmask)
    save_gray(os.path.join(OUT, "front_full_mask.png"), fmask.astype(np.float32), scale=1, blur=0.0)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
