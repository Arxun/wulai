#!/usr/bin/env python3
"""
青芜：白中衣、白长裙、苔绿腰带，外罩一件敞开的青绿大袖衫；低髻，松枝簪，一条绿发带。

照着 public/portraits/qingwu/qingwu-stand.png 量的比例：图上 1px ≈ 0.00163m，脚底 y = 0，头顶 y ≈ 1.71。
工具都在 sculptkit.py，这里只写她自己的形体。

用法（在 mountain-3d 下）：
  tools/cast/build.sh qingwu [输出.glb] [只建哪几个部件...]
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

from sculptkit import (
    FacePainter, Hand, Revolved, Sculpt, Sleeve, V, flower, mix, on_front, rgb, sd_cone,
    sd_ellipsoid, sd_torus, smax, smin, smoothstep, surface_z, swirl, tube, union, unit, leaf,
)

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public/models/cast/qingwu.glb"

# ---- 颜色（sRGB 0~255），从立绘上吸的，稍微提了一点亮 ----
SKIN = (249, 219, 202)
WHITE = (241, 238, 231)
WHITE_BAND = (226, 229, 219)
SAGE = (130, 157, 122)
SAGE_LIGHT = (182, 199, 171)
TRIM = (200, 213, 186)
MOSS = (104, 130, 97)
MOSS_LIGHT = (136, 160, 124)
EMB = (236, 241, 229)
RIBBON = (206, 222, 196)
HAIR = (29, 30, 31)
HAIR_HI = (74, 74, 78)
PINE = (62, 116, 58)
PINE_HI = (132, 176, 98)
BARK = (92, 70, 50)
BERRY = (34, 40, 44)
JADE = (214, 234, 216)
SHOE = (240, 237, 230)
SOLE = (208, 202, 190)


# ---------------------------------------------------------------- 头
def _head_core(p):
    d = sd_ellipsoid(p, (0, 1.610, -0.012), (0.0645, 0.081, 0.086))
    d = smin(d, sd_ellipsoid(p, (0, 1.556, 0.010), (0.0520, 0.058, 0.062)), 0.030)
    d = smin(d, sd_ellipsoid(p, (0, 1.5125, 0.032), (0.0205, 0.0190, 0.0220)), 0.026)
    return d


EYE_X, EYE_Y = 0.0282, 1.5760
BROW_Y = 1.5945
NOSE_Y = 1.5465
MOUTH_Y = 1.5245
FACE = (-0.105, 0.105, 1.485, 1.695)  # 脸贴图盖住的范围

_nz = surface_z(_head_core, 0.0, NOSE_Y)


def _face(p):
    d = _head_core(p)
    pa = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
    # 脸上只鼓一个小鼻头。眼窝、鼻梁、嘴唇试过用形体做，面数不够时明暗会碎成一块一块的，不如画在贴图上干净
    d = smin(d, sd_ellipsoid(p, (0, NOSE_Y, _nz - 0.0020), (0.0046, 0.0042, 0.0064)), 0.008)
    ear = sd_ellipsoid(pa, (0.0620, 1.572, -0.014), (0.0075, 0.020, 0.013))
    ear = smax(ear, -sd_ellipsoid(pa, (0.0680, 1.572, -0.009), (0.0045, 0.013, 0.0075)), 0.003)
    return smin(d, ear, 0.006)


# ---------------------------------------------------------------- 大袖（只算 +X 一侧，再镜像）
SA = V(0.110, 1.378, 0.0)
SD = unit((0.120, -0.992, 0.035))
SLEEVE = Sleeve(
    SA, SA + SD * 0.80,
    r_fn=lambda s: 0.042 + 0.058 * smoothstep(0.0, 0.50, s) - 0.022 * smoothstep(0.72, 1.0, s),
    flat_fn=lambda s: 0.95 - 0.57 * smoothstep(0.0, 0.60, s),
    hang=0.80, arm_r=0.030, up=(-1.0, 0.0, 0.0),
    wall=0.011, cavity=0.16, ripple=(0.0022, 30.0, 2.0), vfold=(0.0040, 7.0), cut_round=0.010,
)
# 袖口斜着开：里沿在手腕上面一点，外沿一直垂到膝上，开口朝里朝下
SLEEVE.cut_between((0.44, 0.044), (0.80, -0.122))


def f_sleeve_in(p):
    """中衣的白袖子：同一只袖子往里收一层，袖口多露出来一截。"""
    return SLEEVE.sdf(p, inset=0.0135, cut_shift=0.014, wall=0.009, cavity=0.14, depth=0.21)


def f_sleeve_trim(p):
    return SLEEVE.band(p, -0.030, 0.0015, out=0.0026, inn=0.0050, k_end=0.003)


# ---------------------------------------------------------------- 衣身：一圈布，里外几层共用
def _fold_amp(y):
    return 0.055 * smoothstep(1.10, 0.35, y)


GOWN = Revolved(
    ys=[0.085, 0.30, 0.60, 0.90, 1.08, 1.172, 1.26, 1.34, 1.40, 1.435, 1.462, 1.478],
    a=[0.270, 0.256, 0.222, 0.170, 0.126, 0.108, 0.118, 0.124, 0.122, 0.100, 0.060, 0.034],
    bf=[0.152, 0.146, 0.130, 0.110, 0.094, 0.086, 0.094, 0.094, 0.082, 0.064, 0.048, 0.030],
    bb=[0.190, 0.180, 0.156, 0.126, 0.100, 0.086, 0.088, 0.088, 0.080, 0.064, 0.048, 0.030],
    n=2.3, folds=((11.0, 0.6), (23.0, 2.0)), fold_rel=(1.0, 0.40), fold_amp=_fold_amp,
)
WAIST_Y = 1.180


def _dress_inset(y):
    """中衣比罩衫往里收一层，腰上被腰带再勒进去一点。"""
    return 0.012 + 0.010 * np.exp(-(((y - WAIST_Y) / 0.055) ** 2))


def _dress_outer(p):
    return GOWN.outer(p, _dress_inset(p[:, 1]))


def _robe_hem(phi):
    return 0.150 + 0.012 * np.sin(5.0 * phi + 1.0)


def _dress_hem(phi):
    # 前面正中提起来一点，露出鞋尖
    return 0.090 + 0.042 * np.exp(-((phi / 0.55) ** 2)) + 0.006 * np.sin(7.0 * phi)


def _open_w(y):
    """罩衫前襟敞开的半宽。"""
    return np.interp(y, [0.14, 0.5, 0.9, 1.172, 1.30, 1.40, 1.462], [0.138, 0.126, 0.108, 0.094, 0.086, 0.062, 0.042])


# 交领：A 压在上面，从她左肩斜到右腰；B 从右肩下来，钻到 A 底下
COLLAR_NL = (0.038, 1.456)
COLLAR_NR = (-0.038, 1.456)
COLLAR_WR = (-0.074, 1.205)
_tj = 0.31
COLLAR_J = (COLLAR_NL[0] + (COLLAR_WR[0] - COLLAR_NL[0]) * _tj, COLLAR_NL[1] + (COLLAR_WR[1] - COLLAR_NL[1]) * _tj)


def _line_y(x, a, b):
    return a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0])


def _v_region(p):
    """领口的 V 字里面是负的。"""
    x, y = p[:, 0], p[:, 1]
    return np.maximum(_line_y(x, COLLAR_NL, COLLAR_WR) - y, _line_y(x, COLLAR_NR, COLLAR_J) - y)


def f_dress(p):
    y, z = p[:, 1], p[:, 2]
    d = GOWN.solid(p, _dress_hem, 1.470, inset=_dress_inset(y))
    # 领口挖掉一层，露出下面的皮肤
    cut = np.maximum(np.maximum(_v_region(p), -(_dress_outer(p) + 0.010)), -z)
    return smax(d, -cut, 0.002)


def f_robe(p):
    """罩衫和两只大袖是一个形体：肩上融在一起，没有接缝。"""
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    d = GOWN.solid(p, _robe_hem, 1.476)
    d = smin(d, SLEEVE.solid(p), 0.004 + 0.022 * smoothstep(1.24, 1.36, y))
    opening = np.maximum(np.abs(x) - _open_w(y), -z)
    d = smax(d, -opening, 0.004)
    return smax(d, -SLEEVE.hollow(p), 0.003)


def c_robe(p):
    y = p[:, 1]
    on_sleeve = smoothstep(0.012, 0.002, SLEEVE.outer(p)[0])
    k = 0.85 * smoothstep(0.80, 0.16, y) * (1 - on_sleeve) + 0.80 * smoothstep(0.95, 0.60, y) * on_sleeve
    return mix(SAGE, SAGE_LIGHT, k)


def _neck_ring(r, back, y0, rise, radius, f_surface):
    z0 = surface_z(f_surface, r, y0) or 0.03
    pts = [(r * np.cos(a), y0 + rise * np.sin(a), z0 - back * np.sin(a)) for a in np.linspace(0.0, np.pi, 14)]
    return tube(pts, radius)


_trim_ring = _neck_ring(0.050, 0.086, 1.452, 0.016, 0.0085, GOWN.outer)


def f_trim(p):
    """罩衫的缘边：沿着敞开的前襟一路到下摆，再绕后颈一圈。"""
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    o = GOWN.outer(p)
    shell = np.maximum(o - 0.0028, -(o + 0.012))
    strip = np.abs(np.abs(x) - (_open_w(y) + 0.0155)) - 0.0170
    d = smax(shell, strip, 0.002)
    d = np.maximum(d, -z)
    d = smax(d, _robe_hem(np.arctan2(x, z)) - 0.003 - y, 0.003)
    d = np.maximum(d, y - 1.458) - 0.0008
    return np.minimum(d, _trim_ring(p))


def _collar_tubes():
    n_front = unit((0.0, 0.25, 1.0))
    a_xy = [(COLLAR_NL[0] + (COLLAR_WR[0] - COLLAR_NL[0]) * t, COLLAR_NL[1] + (COLLAR_WR[1] - COLLAR_NL[1]) * t) for t in np.linspace(0, 1, 12)]
    b_xy = [(COLLAR_NR[0] + (COLLAR_J[0] - COLLAR_NR[0]) * t, COLLAR_NR[1] + (COLLAR_J[1] - COLLAR_NR[1]) * t) for t in np.linspace(0, 1, 7)]
    return [
        tube(on_front(_dress_outer, a_xy, 0.0030), 0.0118, flat_n=n_front, flat=1.9),
        tube(on_front(_dress_outer, b_xy, 0.0010), 0.0118, flat_n=n_front, flat=1.9),
        _neck_ring(0.038, 0.072, 1.456, 0.013, 0.0085, _dress_outer),
    ]


f_collar = union(_collar_tubes(), 0.003)


# ---------------------------------------------------------------- 头 + 脖子 + 领口里的皮肤
def f_head(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    d = _face(p)
    d = smin(d, sd_cone(p, (0, 1.400, -0.016), (0, 1.510, -0.006), 0.0295, 0.0258), 0.016)
    chest = GOWN.outer(p, _dress_inset(y) + 0.0065)
    chest = np.maximum(np.maximum(chest, 1.315 - y), np.maximum(np.abs(x) - 0.080, -0.02 - z))
    return smin(d, np.maximum(chest, y - 1.468), 0.016)


# ---------------------------------------------------------------- 头发
def _hairline_w(y):
    """发际线：中分，额头露一个尖朝上的三角。"""
    return np.interp(y, [1.50, 1.56, 1.595, 1.625, 1.645, 1.662], [0.056, 0.056, 0.051, 0.035, 0.017, 0.0])


def _groove(p):
    x, z = p[:, 0], p[:, 2] + 0.02
    phi = np.arctan2(x, z)
    rad = np.sqrt(x * x + z * z)
    g = 0.55 * np.cos(38.0 * phi + 2.2 * np.sin(5.0 * phi)) + 0.45 * np.cos(17.0 * phi + 1.3 + 1.5 * np.sin(3.0 * phi + 0.7))
    front_top = smoothstep(0.02, 0.07, p[:, 2]) * smoothstep(1.660, 1.695, p[:, 1])
    return g * smoothstep(0.02, 0.06, rad) * (1.0 - 0.85 * front_top)


BUN_C = (-0.080, 1.566, -0.050)


def _bun_swirl(p):
    x, y, z = p[:, 0] - BUN_C[0], p[:, 1] - BUN_C[1], p[:, 2] - BUN_C[2]
    ang = np.arctan2(y, x * 0.75 - z * 0.66)
    rad = np.sqrt(x * x + y * y + z * z)
    return np.cos(5.0 * ang + rad / 0.0075) * smoothstep(0.010, 0.030, rad)


def f_hair_cap(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    d = sd_ellipsoid(p, (0, 1.614, -0.020), (0.0760, 0.094, 0.100))
    d = smin(d, sd_ellipsoid(p, (0, 1.572, -0.060), (0.070, 0.062, 0.056)), 0.032)
    d = d + 0.0016 * _groove(p)
    ycut = 1.578 - 0.055 * smoothstep(0.0, 0.080, -z)
    d = smax(d, ycut - y, 0.012)
    opening = np.maximum(np.abs(x) - _hairline_w(y), 0.010 - z)
    d = smax(d, -opening, 0.006)
    # 低髻，偏在她右耳后
    bun = sd_ellipsoid(p, BUN_C, (0.046, 0.052, 0.046))
    bun = smin(bun, sd_ellipsoid(p, (-0.094, 1.538, -0.036), (0.030, 0.030, 0.028)), 0.014)
    bun = bun + 0.0022 * _bun_swirl(p)
    return smin(d, bun, 0.014)


def _on_head(x, y, off, fallback_z=0.035):
    z = surface_z(_head_core, x, y)
    return (x, y, (z if z is not None else fallback_z) + off)


def _hair_tubes():
    out = []
    for s, long in ((1.0, 0.0), (-1.0, 1.0)):
        # 八字刘海：从中缝往两边分，三层
        b1 = [_on_head(s * x, y, o) for x, y, o in ((0.003, 1.664, 0.001), (0.016, 1.648, 0.005), (0.031, 1.624, 0.006), (0.044, 1.598, 0.006), (0.052, 1.572, 0.006))]
        out.append(tube(b1, [0.0050, 0.0080, 0.0090, 0.0070, 0.0013], n=16))
        b2 = [_on_head(s * x, y, o) for x, y, o in ((0.006, 1.674, 0.002), (0.028, 1.660, 0.008), (0.047, 1.632, 0.009), (0.058, 1.598, 0.009))] + [(s * 0.0625, 1.560, 0.040), (s * 0.0605, 1.528, 0.040)]
        out.append(tube(b2, [0.0070, 0.0120, 0.0135, 0.0110, 0.0060, 0.0012], n=18))
        b3 = [_on_head(s * x, y, o) for x, y, o in ((0.012, 1.684, 0.002), (0.040, 1.668, 0.009), (0.060, 1.636, 0.010))] + [(s * 0.0685, 1.598, 0.034), (s * 0.0705, 1.560, 0.027)]
        out.append(tube(b3, [0.0080, 0.0130, 0.0140, 0.0110, 0.0030], n=16))
    return out


def _wisps():
    """散出来的细发丝。太细，单独一个部件，用小体素切。"""
    out = []
    for s, long in ((1.0, 0.0), (-1.0, 1.0)):
        # 鬓边垂下来的，她右边那缕长一点
        out.append(tube([(s * 0.0600, 1.588, 0.034), (s * 0.0630, 1.550, 0.036), (s * 0.0615, 1.516, 0.037), (s * 0.0560, 1.492 - 0.028 * long, 0.036)],
                        [0.0034, 0.0030, 0.0022, 0.0009], n=18, margin=0.008))
    # 她左边散在外头的两缕
    out.append(tube([(0.0700, 1.600, 0.004), (0.0770, 1.560, 0.008), (0.0760, 1.522, 0.012), (0.0700, 1.494, 0.015)], [0.0036, 0.0030, 0.0022, 0.0009], n=16, margin=0.008))
    out.append(tube([(0.0680, 1.590, -0.020), (0.0760, 1.548, -0.018), (0.0790, 1.508, -0.012), (0.0750, 1.476, -0.008)], [0.0034, 0.0028, 0.0020, 0.0009], n=16, margin=0.008))
    # 髻下面散出来的两缕
    out.append(tube([(-0.100, 1.530, -0.030), (-0.106, 1.490, -0.018), (-0.100, 1.455, -0.008)], [0.0042, 0.0030, 0.0010], n=14, margin=0.008))
    out.append(tube([(-0.078, 1.522, -0.062), (-0.082, 1.486, -0.058), (-0.076, 1.452, -0.052)], [0.0040, 0.0030, 0.0010], n=14, margin=0.008))
    return out


f_wisps = union(_wisps())
_hair_strands = union(_hair_tubes(), 0.0030)


def f_hair(p):
    return smin(f_hair_cap(p), _hair_strands(p), 0.0060)


def c_hair(p):
    g = 0.5 + 0.5 * _groove(p)
    k = (0.08 + 0.30 * g) * (0.6 + 0.4 * smoothstep(1.52, 1.66, p[:, 1]))
    return mix(HAIR, HAIR_HI, k)


# ---------------------------------------------------------------- 松枝簪、发带
PIN_ROOT = V(-0.074, 1.616, -0.034)  # 插在髻里
PIN_OUT = V(-0.103, 1.640, -0.026)  # 露出头发的地方
PIN_TIP = V(-0.166, 1.674, -0.016)
_pin_dir = unit(PIN_TIP - PIN_OUT)
_pin_e1 = unit(np.cross(_pin_dir, V(0, 0, 1)))
_pin_e2 = np.cross(_pin_dir, _pin_e1)


def _pine():
    rng = np.random.default_rng(7)
    needles = []
    for i in range(24):
        f = 0.12 + 0.88 * (i / 23.0)
        root = PIN_OUT + (PIN_TIP - PIN_OUT) * f
        ang = np.radians(rng.uniform(-62.0, 62.0))
        out_of = np.radians(rng.uniform(-34.0, 34.0))
        d = unit(_pin_dir * np.cos(ang) * np.cos(out_of) + _pin_e1 * np.sin(ang) * np.cos(out_of) + _pin_e2 * np.sin(out_of))
        tip = root + d * rng.uniform(0.032, 0.048)
        mid = (root + tip) * 0.5 + V(0, -0.0020, 0)
        needles.append(tube([root, mid, tip], [0.0021, 0.0018, 0.0010], margin=0.008))
    stem = tube([PIN_ROOT, PIN_OUT, (PIN_OUT + PIN_TIP) * 0.5 + V(0, 0.003, 0), PIN_TIP], [0.0034, 0.0032, 0.0027, 0.0020], n=10, margin=0.008)
    berries = [PIN_OUT + V(0.004, -0.003, 0.007), PIN_OUT + V(-0.006, -0.008, 0.009), PIN_OUT + V(-0.001, 0.007, 0.008)]
    f_berry = lambda p: np.minimum.reduce([sd_ellipsoid(p, b, (0.0058, 0.0058, 0.0058)) for b in berries])
    return union(needles), stem, f_berry


_needles, _stem, _berry = _pine()


def f_pine(p):
    return np.minimum(np.minimum(_needles(p), _stem(p)), _berry(p))


def c_pine(p):
    q = p - PIN_OUT[None, :]
    far = np.sqrt((q * q).sum(1))
    col = mix(PINE, PINE_HI, smoothstep(0.015, 0.075, far))
    col[_stem(p) < 0.0006] = rgb(BARK)
    col[_berry(p) < 0.0008] = rgb(BERRY)
    return col


_ribbon_n = unit((0.30, 0.0, 1.0))
# 两条发带，从簪子根上垂到肩头。薄的东西至少留 4 个体素厚，不然减面以后会起疙瘩
f_ribbon = union([
    tube([tuple(PIN_OUT + V(0.004, -0.004, 0.004)), (-0.122, 1.600, -0.012), (-0.131, 1.552, -0.006), (-0.132, 1.504, -0.001), (-0.137, 1.458, 0.004), (-0.136, 1.428, 0.006)],
         [0.0040, 0.0050, 0.0054, 0.0054, 0.0052, 0.0034], n=28, flat_n=_ribbon_n, flat=2.4, margin=0.012),
    tube([tuple(PIN_OUT + V(0.006, -0.006, 0.002)), (-0.114, 1.592, -0.028), (-0.119, 1.550, -0.031), (-0.118, 1.512, -0.029), (-0.121, 1.484, -0.027)],
         [0.0038, 0.0048, 0.0050, 0.0046, 0.0030], n=22, flat_n=_ribbon_n, flat=2.4, margin=0.012),
])


# ---------------------------------------------------------------- 手
WRIST = SA + SD * 0.515
HAND = Hand(
    WRIST, fd=(0.03, -1.0, 0.14), bd_hint=(0.25, 0.0, 1.0),
    scale=1.20, girth=0.84, finger_len=1.30, curl=0.34, spread=0.8, forearm=(SA + SD * 0.30, 0.021),
)
f_hand = HAND.sdf


# ---------------------------------------------------------------- 腰带、带子、玉坠
def _sash_ring(p):
    y = p[:, 1]
    o = _dress_outer(p) + 0.0014 * np.sin((y - WAIST_Y) / 0.0215 * 2.0 * np.pi + 0.6)
    return np.maximum(np.abs(o - 0.0035) - 0.0045, np.abs(y - WAIST_Y) - 0.031) - 0.0030


def _body_front(p):
    return np.minimum(GOWN.solid(p, _dress_hem, 1.470, inset=_dress_inset(p[:, 1])), _sash_ring(p))


KNOT_X = 0.028
_kz = surface_z(_sash_ring, KNOT_X, WAIST_Y) + 0.010


def _sash_parts():
    n_front = unit((0.0, 0.1, 1.0))
    parts = [lambda p: sd_ellipsoid(p, (KNOT_X, WAIST_Y - 0.002, _kz), (0.0150, 0.0185, 0.0115))]
    # 蝴蝶结的两个耳朵：两片叶子形的布，往两边耷拉下去
    for s, droop in ((1.0, 0.010), (-1.0, 0.022)):
        ear = [(KNOT_X + s * x, WAIST_Y + y - droop * k, _kz + dz) for x, y, dz, k in (
            (0.004, 0.002, 0.0, 0.0), (0.022, 0.010, 0.001, 0.4), (0.042, 0.006, -0.004, 0.8), (0.058, -0.006, -0.012, 1.0))]
        parts.append(tube(ear, [0.0070, 0.0135, 0.0150, 0.0080], n=14, flat_n=n_front, flat=2.3))
    # 两条长带子，贴着裙面一路垂下去
    for xy, radii in (
        ([(0.034, 1.156), (0.038, 1.04), (0.042, 0.90), (0.047, 0.76), (0.052, 0.62), (0.056, 0.47)], [0.0125, 0.0155, 0.0175, 0.0190, 0.0205, 0.0210]),
        ([(0.020, 1.156), (0.014, 1.05), (0.009, 0.92), (0.004, 0.80), (-0.002, 0.70), (-0.006, 0.635)], [0.0120, 0.0145, 0.0160, 0.0172, 0.0180, 0.0120]),
    ):
        parts.append(tube(on_front(_body_front, xy, 0.0070), radii, n=26, flat_n=n_front, flat=3.2))
    return parts


_sash_extra = union(_sash_parts(), 0.0035)


def f_sash(p):
    return smin(_sash_ring(p), _sash_extra(p), 0.0035)


def c_sash(p):
    return mix(MOSS, MOSS_LIGHT, 0.7 * smoothstep(1.05, 0.50, p[:, 1]))


PEND_X = 0.078
_pend = {y: on_front(_body_front, [(PEND_X, y)], 0.0075)[0] for y in (1.152, 1.108, 1.081, 1.055, 1.033, 0.960)}


def f_pendant(p):
    cord = tube([_pend[1.152], _pend[1.108], _pend[1.055]], 0.0021, margin=0.01)(p)
    ring = sd_torus(p, _pend[1.108], (0, 0.15, 1.0), 0.0115, 0.0036)
    bead = sd_ellipsoid(p, _pend[1.081], (0.0062, 0.0062, 0.0062))
    knot = sd_ellipsoid(p, _pend[1.055], (0.0072, 0.0090, 0.0060))
    a, b = np.asarray(_pend[1.033]), np.asarray(_pend[0.960])
    tassel = sd_cone(p, a, b, 0.0050, 0.0088)
    ang = np.arctan2(p[:, 0] - a[0], p[:, 2] - a[2])
    tassel = tassel + 0.0008 * np.cos(9.0 * ang)
    return np.minimum.reduce([cord, ring, bead, knot, tassel])


def c_pendant(p):
    y = p[:, 1]
    col = np.tile(rgb(JADE), (len(p), 1))
    col[y < 1.067] = rgb(MOSS)
    col[y < 1.039] = rgb(EMB)
    col[y > 1.123] = rgb(MOSS)
    return col


# ---------------------------------------------------------------- 绣花：罩衫下摆两侧各一枝花，两只袖子上各一朵
def _robe_emb():
    out = []
    for sgn, phi0, y0 in ((1.0, 1.02, 0.44), (-1.0, -1.06, 0.46)):
        nrm = unit((np.sin(phi0), 0.0, np.cos(phi0)))
        place = lambda uv: GOWN.arc_points(uv, phi0, y0, lift=-0.0004)
        su = lambda v: sgn * 0.020 * np.sin(v * 11.0)  # 主枝是一条弯弯的线
        out.append(tube(GOWN.arc_points([(su(v), v) for v in np.linspace(-0.20, 0.19, 24)], phi0, y0, lift=0.0010), 0.0021, margin=0.012))
        # 花：开在主枝顶上，和几根小杈的头上
        for v, side, reach, r, ph in ((0.215, 0.0, 0.0, 0.036, 0.2), (0.085, 1.0, 0.040, 0.027, 0.7), (-0.045, -1.0, 0.044, 0.031, 0.4), (-0.170, 1.0, 0.036, 0.024, 0.0)):
            cu, cv = su(v) + sgn * side * reach, v + abs(side) * 0.016
            if side:
                out.append(tube(GOWN.arc_points([(su(v), v), ((su(v) + cu) * 0.5, v + 0.012), (cu, cv)], phi0, y0, lift=0.0010), 0.0019, margin=0.012))
            for pts, radii in flower((cu, cv), r, petals=6, phase=ph):
                out.append(tube(place(pts), radii, flat_n=nrm, flat=3.6, margin=0.012))
        # 叶子：根在主枝上，左右交替
        for v, side, w in ((0.150, 1.0, 0.017), (0.118, -1.0, 0.017), (0.020, -1.0, 0.016), (-0.010, 1.0, 0.016), (-0.105, -1.0, 0.016), (-0.128, 1.0, 0.014)):
            pts, radii = leaf((su(v), v), (su(v) + sgn * side * 0.042, v + 0.024), w)
            out.append(tube(place(pts), radii, flat_n=nrm, flat=3.6, margin=0.012))
    return out


f_emb = union(_robe_emb())


def _sleeve_emb():
    """袖子正面。u 朝外、v 朝上，单位米。"""
    t0 = 0.50

    def place(uv, lift=-0.0004):
        pts = []
        for u, v in uv:
            t = t0 - v
            r = float(SLEEVE.r_fn(np.array([np.clip(t / SLEEVE.L, 0.0, 1.0)]))[0])
            pts.append(SLEEVE.point(t, -np.pi / 2 - u / r, lift))
        return pts

    nrm = V(0.0, 0.0, 1.0)
    out = [tube(place([(0.012 * np.sin(v * 16.0), v) for v in np.linspace(-0.10, 0.06, 14)], 0.0010), 0.0020, margin=0.012)]
    for cu, cv, r, ph in ((0.0, 0.085, 0.030, 0.3), (0.022, -0.030, 0.021, 0.8)):
        for pts, radii in flower((cu, cv), r, petals=6, phase=ph):
            out.append(tube(place(pts), radii, flat_n=nrm, flat=3.6, margin=0.012))
    for a, b, w in (((0.004, 0.020), (0.040, 0.040), 0.015), ((-0.004, -0.010), (-0.038, 0.008), 0.015), ((-0.002, -0.070), (-0.034, -0.086), 0.013)):
        pts, radii = leaf(a, b, w)
        out.append(tube(place(pts), radii, flat_n=nrm, flat=3.6, margin=0.012))
    return out


f_sleeve_emb = union(_sleeve_emb())


# ---------------------------------------------------------------- 鞋（只算 +X 一侧）
FX = 0.058


def _shoe_body(p):
    d = sd_ellipsoid(p, (FX, 0.036, 0.058), (0.034, 0.038, 0.098))
    return smin(d, sd_ellipsoid(p, (FX, 0.046, 0.146), (0.014, 0.014, 0.017)), 0.020)


def f_shoe(p):
    y = p[:, 1]
    d = smax(_shoe_body(p), 0.012 - y, 0.003)
    return smin(d, sd_cone(p, (FX, 0.05, 0.0), (FX, 0.20, 0.0), 0.032, 0.028), 0.02)


def f_sole(p):
    y = p[:, 1]
    pc = p.copy()
    pc[:, 1] = 0.033
    return smax(_shoe_body(pc) - 0.003, np.abs(y - 0.0075) - 0.0065, 0.003) - 0.0010


def _top_y(f, x, z, y_hi=0.12, y_lo=0.0, n=300):
    ys = np.linspace(y_hi, y_lo, n)
    d = f(np.stack([np.full(n, x), ys, np.full(n, z)], 1))
    idx = np.nonzero(d < 0)[0]
    return float(ys[idx[0]]) if len(idx) else 0.05


def _shoe_seam():
    mid = [(FX, _top_y(_shoe_body, FX, z) + 0.0012, z) for z in np.linspace(0.075, 0.155, 12)]
    cloud = []
    for u, v in swirl((0.0, 0.0), 0.012, turns=1.6, n=22):
        x, z = FX + 0.012 + u * 0.8, 0.104 + v
        cloud.append((x, _top_y(_shoe_body, x, z) + 0.0010, z))
    return union([tube(mid, 0.0020, margin=0.01), tube(cloud, 0.0017, margin=0.01)])


f_shoe_seam = _shoe_seam()


# ---------------------------------------------------------------- 脸
def paint_face():
    fp = FacePainter(FACE, SKIN, 1024)
    fp.blob(0, 1.628, 0.030, 0.018, (255, 241, 232), 0.28)  # 额头一点亮
    fp.blob(0, 1.566, 0.0026, 0.012, (255, 245, 238), 0.20)  # 鼻梁一道亮
    fp.blob(-0.0058, 1.560, 0.0022, 0.0100, (226, 176, 160), 0.26)  # 鼻梁一侧淡淡的影子
    for s in (1.0, -1.0):
        fp.blob(s * 0.0360, 1.553, 0.0190, 0.0120, (241, 160, 150), 0.30)  # 腮红
        fp.blob(s * 0.0036, NOSE_Y - 0.0050, 0.0016, 0.0010, (170, 104, 96), 0.40)  # 鼻孔
    fp.blob(0, NOSE_Y - 0.0064, 0.0052, 0.0015, (216, 152, 136), 0.32)  # 鼻底
    fp.blob(0, MOUTH_Y - 0.0088, 0.0080, 0.0018, (222, 170, 152), 0.28)  # 下唇底下一点影子
    fp.lips(MOUTH_Y, 0.0138, upper_h=0.0030, lower_h=0.0042, color=(210, 108, 100), line=(134, 56, 56))
    # 脸两侧暗一点，脸就不是一张平的
    fp.over((232, 186, 168), 0.42 * smoothstep(0.034, 0.062, np.abs(fp.X)) * smoothstep(1.62, 1.58, fp.Y))
    for s in (1.0, -1.0):
        fp.blob(s * EYE_X, EYE_Y - 0.0098, 0.0120, 0.0024, (244, 190, 176), 0.42)  # 卧蚕
        fp.eye(
            s, EYE_X, EYE_Y, 0.0144, 0.0064, tilt=0.09, upper=1.0, lower=0.84,
            iris_r=0.0080, iris=(80, 52, 40), iris_glow=(150, 102, 70), iris_dx=-0.0006, iris_dy=0.0010, pupil=0.42,
            lash_w=0.0034, lash_out=0.0026, lash_taper=0.72, low_line=0.30,
            crease=0.55, crease_gap=0.0034, shadow=((229, 150, 140), 0.40), catch=0.95,
        )
        fp.brow(s, 0.0105, 0.0480, BROW_Y - 0.0006, arch=0.0052, drop=0.0040, thick=0.0024, taper=0.80, color=(60, 48, 47), alpha=0.88, head=0.25, soft=2.0)
    return fp.image()


# ---------------------------------------------------------------- 组装
def main():
    sc = Sculpt()
    sc.rough["plant"] = 0.70

    # 名字, 形体, 颜色, 材质, 体素, 面数（单侧）, 镜像
    sc.add("hair", f_hair, c_hair, "hair", 0.0020, 22000)
    sc.add("wisps", f_wisps, HAIR, "hair", 0.0009, 3600)
    sc.add("pine", f_pine, c_pine, "plant", 0.0008, 5200)
    sc.add("ribbon", f_ribbon, RIBBON, "silk", 0.0008, 4000)
    sc.add("dress", f_dress, WHITE, "cloth", 0.0032, 9000)
    sc.add("robe", f_robe, c_robe, "cloth", 0.0030, 26000)
    sc.add("trim", f_trim, TRIM, "cloth", 0.0020, 6500)
    sc.add("collar", f_collar, WHITE_BAND, "cloth", 0.0016, 4200)
    sc.add("sleevein", f_sleeve_in, WHITE, "cloth", 0.0024, 3000, True)
    sc.add("sleevetrim", f_sleeve_trim, TRIM, "cloth", 0.0018, 2200, True)
    sc.add("sash", f_sash, c_sash, "silk", 0.0020, 8500)
    sc.add("pendant", f_pendant, c_pendant, "jade", 0.0009, 2600)
    sc.add("emb", f_emb, EMB, "cloth", 0.0012, 9000)
    sc.add("sleeveemb", f_sleeve_emb, EMB, "cloth", 0.0012, 2600, True)
    sc.add("shoe", f_shoe, SHOE, "cloth", 0.0022, 1800, True)
    sc.add("sole", f_sole, SOLE, "cloth", 0.0020, 700, True)
    sc.add("shoeseam", f_shoe_seam, (186, 200, 180), "cloth", 0.0010, 700, True)

    sc.add_skin("head", f_head, 0.0018, 15000, face=True)
    sc.add_skin("hand", f_hand, 0.0012, 3800, True)

    tex = paint_face()
    tex.save("/tmp/qingwu-face-tex.png")
    # 鼻底、唇下、下巴这些朝下的面也要贴图，不然脸上的明暗会断成一块一块的
    sc.set_face(tex, FACE, front_z=0.030, min_nz=-0.35)
    sc.build(OUT, only=set(sys.argv[2:]) or None)


if __name__ == "__main__":
    main()
