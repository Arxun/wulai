#!/usr/bin/env python3
"""
程序化生成《武来》安卓 App 图标与启动屏（纯 PIL 矢量图形 + 本地宋体字渲染，不调用任何生图 API）。
视觉：墨蓝夜空渐变底 + 远山水墨层峰 + 金色双线秘籍框 + 宋体 Black 金色渐变「武」字 + 朱红「请山」印章。
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent.parent
RES = ROOT / 'android' / 'app' / 'src' / 'main' / 'res'
FONT_PATH = '/System/Library/Fonts/Supplemental/Songti.ttc'
BG_HEX = '#16202b'


def radial_bg(size, inner=(44, 60, 78), outer=(18, 26, 35)):
    im = Image.new('RGBA', (size, size), outer + (255,))
    px = im.load()
    cx = cy = size * 0.42
    maxd = size * 0.78
    for y in range(size):
        for x in range(size):
            d = min(1.0, (((x - cx) ** 2 + (y - cy) ** 2) ** 0.5) / maxd)
            # 平滑渐变
            t = d * d * (3 - 2 * d)
            r = int(inner[0] + (outer[0] - inner[0]) * t)
            g = int(inner[1] + (outer[1] - inner[1]) * t)
            b = int(inner[2] + (outer[2] - inner[2]) * t)
            px[x, y] = (r, g, b, 255)
    return im


def gold_gradient_text(text, font, stroke_w=0, top=(255, 234, 168), mid=(236, 194, 102), bot=(176, 124, 46)):
    bbox = font.getbbox(text)
    pad = 80
    tw = bbox[2] - bbox[0] + pad * 2
    th = bbox[3] - bbox[1] + pad * 2
    mask = Image.new('L', (tw, th), 0)
    d = ImageDraw.Draw(mask)
    d.text((pad - bbox[0], pad - bbox[1]), text, font=font, fill=255, stroke_width=stroke_w, stroke_fill=255)
    # 金属渐变
    grad = Image.new('RGBA', (tw, th))
    gpx = grad.load()
    h = th
    for y in range(h):
        t = y / max(1, h - 1)
        if t < 0.45:
            k = t / 0.45
            c = [int(top[i] + (mid[i] - top[i]) * k) for i in range(3)]
        else:
            k = (t - 0.45) / 0.55
            c = [int(mid[i] + (bot[i] - mid[i]) * k) for i in range(3)]
        for x in range(tw):
            gpx[x, y] = (c[0], c[1], c[2], 255)
    out = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    # 深色描边阴影提升立体对比
    shadow = Image.new('RGBA', (tw, th), (30, 18, 6, 0))
    shadow.putalpha(mask.filter(ImageFilter.MaxFilter(9)))
    out.alpha_composite(shadow, (0, 8))
    out.alpha_composite(grad, (0, 0))
    # 将 alpha 恢复为 mask（alpha_composite 叠加后 alpha 由底层决定）
    alpha = Image.new('L', (tw, th), 0)
    ad = ImageDraw.Draw(alpha)
    ad.text((pad - bbox[0], pad - bbox[1]), text, font=font, fill=255, stroke_width=stroke_w + 4, stroke_fill=255)
    out.putalpha(alpha)
    return out, (pad, pad, tw, th)


def draw_emblem(canvas_size, compact_safe=False):
    """绘制透明底徽章（compact_safe=True 用于自适应前景，内容收进中心安全圆内）。"""
    S = canvas_size
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    scale = 0.66 if compact_safe else 1.0
    layer_size = int(S * scale)
    layer = Image.new('RGBA', (layer_size, layer_size), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    u = layer_size / 1000.0  # 以 1000 坐标系设计

    # 远山剪影（在框内下方）
    peaks_far = [(90, 760), (220, 560), (310, 650), (450, 470), (590, 640), (720, 520), (910, 760)]
    peaks_near = [(90, 820), (260, 670), (390, 750), (560, 600), (700, 735), (860, 640), (910, 820)]
    far_poly = [(int(x * u), int(y * u)) for x, y in peaks_far] + [(int(910 * u), int(900 * u)), (int(90 * u), int(900 * u))]
    near_poly = [(int(x * u), int(y * u)) for x, y in peaks_near] + [(int(910 * u), int(900 * u)), (int(90 * u), int(900 * u))]
    ld.polygon(far_poly, fill=(58, 78, 100, 135))
    ld.polygon(near_poly, fill=(32, 46, 62, 205))

    # 金色双线外框（秘籍函套框）
    def L(v):
        return int(v * u)

    gold = (224, 188, 108, 235)
    gold_dim = (198, 158, 86, 165)
    w_outer = max(2, int(7 * u))
    w_inner = max(1, int(2.5 * u))
    ld.rectangle([L(100), L(90), L(900), L(900)], outline=gold, width=w_outer)
    ld.rectangle([L(118), L(108), L(882), L(882)], outline=gold_dim, width=w_inner)
    # 四角中式回纹角花（小直角折线）
    for cx, cy, sx, sy in [(100, 90, 1, 1), (900, 90, -1, 1), (100, 900, 1, -1), (900, 900, -1, -1)]:
        ld.line([(cx * u, (cy + 55 * sy) * u), (cx * u, cy * u), ((cx + 55 * sx) * u, cy * u)], fill=(255, 222, 140, 255), width=max(3, int(13 * u)))

    # 剑意斜光一道（「武」字左上划过的银色剑锋细线，增强武侠味）
    ld.line([(L(205), L(720)), (L(790), L(215))], fill=(255, 236, 186, 55), width=max(2, int(5 * u)))

    # 主字「武」（宋体 Black 金属渐变）
    font = ImageFont.truetype(FONT_PATH, int(548 * u), index=0)  # Songti SC Black
    txt_im, box = gold_gradient_text('武', font, stroke_w=1)
    bx = int((layer_size - txt_im.width) / 2 - int(56 * u))  # 略偏左，给右下角「来」落款留位
    by = int(L(392) - txt_im.height / 2 + int(38 * u))
    layer.alpha_composite(txt_im, (bx, by))

    # 右下角小「来」字落款（同款宋体 Black 金色渐变）
    font_lai = ImageFont.truetype(FONT_PATH, int(200 * u), index=0)
    lai_im, _ = gold_gradient_text('来', font_lai, stroke_w=0)
    lai_cx, lai_cy = L(756), L(682)
    layer.alpha_composite(lai_im, (int(lai_cx - lai_im.width / 2), int(lai_cy - lai_im.height / 2)))

    # 朱红印章「请山」竖排二字，落在右下角框内
    seal_x, seal_y, seal_w, seal_h = L(140), L(748), L(84), L(120)  # 移到左下角，把右下留给「来」落款
    ld.rounded_rectangle([seal_x, seal_y, seal_x + seal_w, seal_y + seal_h], radius=max(2, int(8 * u)), fill=(166, 40, 32, 242), outline=(222, 110, 88, 200), width=max(1, int(2 * u)))
    sfont = ImageFont.truetype(FONT_PATH, int(35 * u), index=1)  # Songti SC Bold
    for ch, cy_off in [('请', 0.08), ('山', 0.48)]:
        bb = sfont.getbbox(ch)
        tx = seal_x + (seal_w - (bb[2] - bb[0])) / 2 - bb[0]
        ty = seal_y + seal_h * cy_off - bb[1]
        ld.text((tx, ty), ch, font=sfont, fill=(250, 236, 214, 255))

    # 缩略雾气柔光带（压在底部让山更有水墨感）
    mist = Image.new('RGBA', (layer_size, layer_size), (0, 0, 0, 0))
    md = ImageDraw.Draw(mist)
    md.ellipse([L(60), L(760), L(940), L(900)], fill=(210, 220, 230, 34))
    mist = mist.filter(ImageFilter.GaussianBlur(max(4, int(18 * u))))
    layer.alpha_composite(mist)

    im.alpha_composite(layer, ((S - layer_size) // 2, (S - layer_size) // 2 - int((1 - scale) * 0 if not compact_safe else S * 0.012)))
    return im


def rounded_mask(size, radius):
    m = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m


def circle_mask(size):
    m = Image.new('L', (size, size), 0)
    ImageDraw.Draw(m).ellipse([0, 0, size - 1, size - 1], fill=255)
    return m


def compose_legacy(size, round_icon=False):
    SS = size * 4  # 4x 超采样抗锯齿
    bg = radial_bg(SS)
    emblem = draw_emblem(SS, compact_safe=False)
    bg.alpha_composite(emblem)
    mask = circle_mask(SS) if round_icon else rounded_mask(SS, int(SS * 0.22))
    out = Image.new('RGBA', (SS, SS), (0, 0, 0, 0))
    out.paste(bg, (0, 0), mask)
    return out.resize((size, size), Image.LANCZOS)


def compose_foreground(size):
    SS = size * 3
    fg = draw_emblem(SS, compact_safe=True)
    return fg.resize((size, size), Image.LANCZOS)


def compose_splash(w, h):
    # 启动页：竖屏/横屏按实际尺寸画墨蓝渐变 + 居中徽章圆牌 + 「武来」
    base = radial_bg(max(w, h))
    im = base.crop((0, 0, min(base.width, w), min(base.height, h))).convert('RGBA') if min(w, h) < base.width else base.copy()
    # 直接铺满
    im = Image.new('RGBA', (w, h), (18, 26, 35, 255))
    bd = ImageDraw.Draw(im)
    for y in range(0, h, 4):
        t = y / max(1, h)
        c = [int(36 + (18 - 36) * t), int(50 + (26 - 50) * t), int(66 + (35 - 66) * t), 255]
        bd.rectangle([0, y, w, min(h, y + 4)], fill=tuple(c))

    unit = int(min(w, h) * 0.56)
    badge_bg = radial_bg(unit)
    badge_emblem = draw_emblem(unit, compact_safe=False)
    badge_bg.alpha_composite(badge_emblem)
    bmask = rounded_mask(unit, int(unit * 0.24))
    badge = Image.new('RGBA', (unit, unit), (0, 0, 0, 0))
    badge.paste(badge_bg, (0, 0), bmask)
    # 金边圆角外框
    bd_round = ImageDraw.Draw(badge)
    bd_round.rounded_rectangle([2, 2, unit - 3, unit - 3], radius=int(unit * 0.24), outline=(210, 176, 104, 220), width=max(2, unit // 200))

    bx = (w - unit) // 2
    by = int(h * 0.5 - unit * 0.58)
    im.alpha_composite(badge, (bx, by))

    # 下方「武来」与副题
    tf = ImageFont.truetype(FONT_PATH, int(unit * 0.24), index=1)
    sf = ImageFont.truetype(FONT_PATH, int(unit * 0.078), index=1)
    td = ImageDraw.Draw(im)
    title = '武  来'
    tb = td.textbbox((0, 0), title, font=tf)
    td.text(((w - (tb[2] - tb[0])) / 2, by + unit + unit * 0.08), title, font=tf, fill=(244, 214, 146, 255))
    sub = '不可令山，唯可请山'
    sb = td.textbbox((0, 0), sub, font=sf)
    td.text(((w - (sb[2] - sb[0])) / 2, by + unit + unit * 0.34), sub, font=sf, fill=(198, 206, 214, 200))
    return im.convert('RGB')


def main():
    # 1) 背景色改为墨蓝
    bg_xml = RES / 'values' / 'ic_launcher_background.xml'
    bg_xml.write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">' + BG_HEX + '</color>\n</resources>\n', encoding='utf-8')

    legacy_sizes = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
    fg_sizes = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
    for d, sz in legacy_sizes.items():
        folder = RES / f'mipmap-{d}'
        folder.mkdir(parents=True, exist_ok=True)
        compose_legacy(sz, False).save(folder / 'ic_launcher.png', 'PNG', optimize=True)
        compose_legacy(sz, True).save(folder / 'ic_launcher_round.png', 'PNG', optimize=True)
    for d, sz in fg_sizes.items():
        folder = RES / f'mipmap-{d}'
        folder.mkdir(parents=True, exist_ok=True)
        compose_foreground(sz).save(folder / 'ic_launcher_foreground.png', 'PNG', optimize=True)

    # 2) 启动页 splash.png 全尺寸替换为「武来」金色徽标墨蓝页
    for folder in RES.glob('drawable*'):
        sp = folder / 'splash.png'
        if sp.exists():
            w, h = Image.open(sp).size
            compose_splash(w, h).save(sp, 'PNG', optimize=True)
            print('splash updated:', folder.name, w, h)

    # 导出一张 512 预览图供快速查看
    prev_dir = ROOT / 'tools' / 'apk' / 'out'
    prev_dir.mkdir(parents=True, exist_ok=True)
    compose_legacy(512, False).save(prev_dir / 'icon-preview.png')
    compose_foreground(432).save(prev_dir / 'icon-fg-preview.png')
    print('App icons generated OK ->', prev_dir / 'icon-preview.png')


if __name__ == '__main__':
    main()
