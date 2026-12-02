#!/usr/bin/env python3
"""
小禾：卡通立体人，整个人用距离场雕出来。工具都在 sculptkit.py，这里只写她自己的形体。

用法（在 mountain-3d 下）：
  tools/cast/build.sh xiaohe [输出.glb] [只建哪几个部件...]

坐标：Y 朝上，人面朝 +Z，+X 是她的左手。脚底在 y = 0.103，游戏里会再归一化。
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

from sculptkit import (
    FacePainter, Hand, Sculpt, Sleeve, V, mix, rgb, sd_cone, sd_ellipsoid,
    smax, smin, smoothstep, surface_z, tube, unit,
)

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public/models/cast/xiaohe.glb"

# ---- 颜色（sRGB 0~255） ----
SKIN = (253, 211, 188)
PEACH = (234, 153, 132)
CREAM = (243, 224, 196)
CORAL = (214, 104, 94)
SASH = (150, 100, 80)
BOOT = (142, 98, 74)
SOLE = (104, 70, 54)
LACE = (170, 124, 96)
HAIR = (38, 35, 38)
HAIR_HI = (74, 68, 72)
WOOD = (203, 156, 98)
WOOD_DARK = (150, 106, 62)


# ---------------------------------------------------------------- 头
def _head_core(p):
    d = sd_ellipsoid(p, (0, 1.262, -0.006), (0.097, 0.094, 0.106))
    d = smin(d, sd_ellipsoid(p, (0, 1.198, 0.022), (0.085, 0.071, 0.078)), 0.040)
    d = smin(d, sd_ellipsoid(p, (0, 1.152, 0.046), (0.040, 0.029, 0.034)), 0.040)
    return d


NOSE_Y = 1.196
NOSE_Z = surface_z(_head_core, 0.0, NOSE_Y) - 0.0026


def f_head(p):
    d = _head_core(p)
    d = smin(d, sd_ellipsoid(p, (0, NOSE_Y, NOSE_Z), (0.0066, 0.0056, 0.0068)), 0.007)
    pa = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
    ear = sd_ellipsoid(pa, (0.101, 1.208, -0.010), (0.011, 0.027, 0.019))
    ear = smax(ear, -sd_ellipsoid(pa, (0.110, 1.208, -0.004), (0.006, 0.017, 0.011)), 0.004)
    d = smin(d, ear, 0.008)
    d = smin(d, sd_cone(p, (0, 1.03, -0.012), (0, 1.16, -0.004), 0.033, 0.033), 0.02)
    return d


# 脸贴图窗口（模型坐标）
FACE_X0, FACE_X1 = -0.15, 0.15
FACE_Y0, FACE_Y1 = 1.07, 1.37
EYE_X, EYE_Y = 0.0475, 1.227
BROW_Y = 1.268
MOUTH_Y = 1.1675


# ---------------------------------------------------------------- 头发
def hairline_w(y):
    return np.interp(y, [1.20, 1.228, 1.262, 1.292, 1.324], [0.093, 0.091, 0.079, 0.050, 0.0])


def _groove(p):
    x, z = p[:, 0], p[:, 2] + 0.02
    phi = np.arctan2(x, z)
    rad = np.sqrt(x * x + z * z)
    g = 0.55 * np.cos(34.0 * phi + 2.2 * np.sin(5.0 * phi)) + 0.45 * np.cos(15.0 * phi + 1.3 + 1.5 * np.sin(3.0 * phi + 0.7))
    front_top = smoothstep(0.02, 0.07, p[:, 2]) * smoothstep(1.285, 1.325, p[:, 1])
    return g * smoothstep(0.02, 0.06, rad) * (1.0 - 0.85 * front_top)


def f_hair_cap(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    d = sd_ellipsoid(p, (0, 1.262, -0.02), (0.127, 0.123, 0.125))
    d = smin(d, sd_ellipsoid(p, (0, 1.205, -0.058), (0.092, 0.070, 0.066)), 0.035)
    d = d + 0.0015 * _groove(p)
    ycut = 1.226 - 0.078 * smoothstep(0.010, 0.085, -z)
    d = smax(d, ycut - y, 0.012)
    opening = np.maximum(np.abs(x) - hairline_w(y), 0.015 - z)
    d = smax(d, -opening, 0.006)
    return d


def _on_head(x, y, off, fallback_z=0.03):
    z = surface_z(_head_core, x, y)
    if z is None:
        z = fallback_z
    return (x, y, z + off)


def _hair_tubes():
    tubes = []
    for s in (1.0, -1.0):
        inner = [_on_head(s * x, y, 0.007) for x, y in ((0.007, 1.331), (0.017, 1.314), (0.030, 1.295), (0.041, 1.276))]
        tubes.append(tube(inner, [0.008, 0.0105, 0.008, 0.0014], n=14))
        mid = [_on_head(s * x, y, 0.009) for x, y in ((0.010, 1.337), (0.030, 1.320), (0.055, 1.296), (0.072, 1.268), (0.081, 1.246))]
        tubes.append(tube(mid, [0.010, 0.014, 0.013, 0.009, 0.0018], n=16))
        outer = [
            _on_head(s * 0.020, 1.343, 0.010),
            _on_head(s * 0.055, 1.326, 0.010),
            _on_head(s * 0.080, 1.297, 0.010, 0.05),
            (s * 0.094, 1.264, 0.050),
            (s * 0.097, 1.236, 0.048),
        ]
        tubes.append(tube(outer, [0.014, 0.016, 0.015, 0.012, 0.004], n=16))
        lock = [
            (s * 0.095, 1.252, 0.048),
            (s * 0.101, 1.215, 0.052),
            (s * 0.102, 1.180, 0.056),
            (s * 0.093, 1.150, 0.063),
            (s * 0.073, 1.122, 0.069),
        ]
        tubes.append(tube(lock, [0.010, 0.010, 0.0085, 0.006, 0.0011], n=18))
    return tubes


HAIR_TUBES = _hair_tubes()


def f_hair(p):
    d = f_hair_cap(p)
    strands = None
    for t in HAIR_TUBES:
        dt = t(p)
        strands = dt if strands is None else smin(strands, dt, 0.0045)
    return smin(d, strands, 0.007)


def c_hair(p):
    g = 0.5 + 0.5 * _groove(p)
    front = smoothstep(1.20, 1.30, p[:, 1])
    k = (0.10 + 0.32 * g) * (0.6 + 0.4 * front)
    return rgb(HAIR)[None, :] * (1 - k)[:, None] + rgb(HAIR_HI)[None, :] * k[:, None]


BUN_C = (0.0, 1.418, -0.018)


def _bun_groove(p):
    x, y, z = p[:, 0] - BUN_C[0], p[:, 1] - BUN_C[1], p[:, 2] - BUN_C[2]
    phi = np.arctan2(x, z)
    rad = np.sqrt(x * x + z * z)
    return np.cos(22.0 * phi + 7.0 * y / 0.04) * smoothstep(0.008, 0.035, rad)


def f_bun(p):
    d = sd_ellipsoid(p, BUN_C, (0.064, 0.041, 0.058))
    return d + 0.0021 * _bun_groove(p)


def c_bun(p):
    g = 0.5 + 0.5 * _bun_groove(p)
    k = 0.10 + 0.30 * g
    return rgb(HAIR)[None, :] * (1 - k)[:, None] + rgb(HAIR_HI)[None, :] * k[:, None]


STICK_Y, STICK_Z = 1.3745, -0.018


def f_stick(p):
    x = p[:, 0]
    shaft = sd_cone(p, (-0.110, STICK_Y, STICK_Z), (0.092, STICK_Y, STICK_Z), 0.0072, 0.0066)
    tip = sd_cone(p, (0.092, STICK_Y, STICK_Z), (0.150, STICK_Y, STICK_Z), 0.0066, 0.0012)
    knob = sd_cone(p, (-0.142, STICK_Y, STICK_Z), (-0.108, STICK_Y, STICK_Z), 0.0112, 0.0112)
    knob = knob + 0.0016 * np.cos((x + 0.143) / 0.0120 * 2.0 * np.pi) * smoothstep(-0.104, -0.110, x)
    return np.minimum(np.minimum(shaft, tip), knob)


def c_stick(p):
    x = p[:, 0]
    g = 0.5 + 0.5 * np.cos((x + 0.143) / 0.0120 * 2.0 * np.pi)
    k = np.where(x < -0.108, 0.55 * (1 - g), 0.0)
    return rgb(WOOD)[None, :] * (1 - k)[:, None] + rgb(WOOD_DARK)[None, :] * k[:, None]


# ---------------------------------------------------------------- 上身
def f_torso(p):
    d = sd_ellipsoid(p, (0, 0.975, 0.0), (0.089, 0.115, 0.070))
    d = smin(d, sd_cone(p, (-0.070, 1.058, -0.002), (0.070, 1.058, -0.002), 0.036, 0.036), 0.04)
    d = smin(d, sd_ellipsoid(p, (0, 0.89, 0.0), (0.082, 0.065, 0.066)), 0.03)
    return d


# 交领：A 压在上面，从她左肩斜到右腰；B 从右肩下来，钻到 A 底下
COLLAR_NL = (0.034, 1.092)
COLLAR_NR = (-0.034, 1.092)
COLLAR_WR = (-0.064, 0.900)
_tj = 0.36
COLLAR_J = (
    COLLAR_NL[0] + (COLLAR_WR[0] - COLLAR_NL[0]) * _tj,
    COLLAR_NL[1] + (COLLAR_WR[1] - COLLAR_NL[1]) * _tj,
)


def _line_y(x, a, b):
    return a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0])


def _lapel_x(y):
    return np.interp(y, [0.86, 1.06, 1.095], [0.084, 0.060, 0.037])


def f_robe(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    d = f_torso(p) - 0.0050
    opening = np.maximum(np.abs(x) - _lapel_x(y), 0.006 - z)
    return smax(d, -opening, 0.0035)


def c_torso(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    col = np.tile(rgb(CREAM), (len(p), 1))
    ya = _line_y(x, COLLAR_NL, COLLAR_WR)
    yb = _line_y(x, COLLAR_NR, COLLAR_J)
    skin = (z > 0.0) & (y > ya) & (y > yb) & (np.abs(x) < 0.04) & (y > 1.0)
    col[skin] = rgb(SKIN)
    return col


def _collar_tubes():
    n_front = unit((0.0, 0.25, 1.0))
    a_pts = []
    for t in np.linspace(0.0, 1.0, 10):
        x = COLLAR_NL[0] + (COLLAR_WR[0] - COLLAR_NL[0]) * t
        y = COLLAR_NL[1] + (COLLAR_WR[1] - COLLAR_NL[1]) * t
        z = surface_z(f_torso, x, y)
        a_pts.append((x, y, (z if z is not None else 0.0) + 0.0035))
    b_pts = []
    for t in np.linspace(0.0, 1.0, 6):
        x = COLLAR_NR[0] + (COLLAR_J[0] - COLLAR_NR[0]) * t
        y = COLLAR_NR[1] + (COLLAR_J[1] - COLLAR_NR[1]) * t
        z = surface_z(f_torso, x, y)
        b_pts.append((x, y, (z if z is not None else 0.0) + 0.0015))
    ring = []
    z0 = a_pts[0][2]
    for ang in np.linspace(0.0, np.pi, 12):
        # 从左肩绕到后颈再到右肩
        x = 0.034 * np.cos(ang)
        zz = z0 - 0.050 * np.sin(ang)
        y = 1.092 + 0.012 * np.sin(ang)
        ring.append((x, y, zz))
    return [
        tube(a_pts, [0.0105] * len(a_pts), flat_n=n_front, flat=2.3),
        tube(b_pts, [0.0105] * len(b_pts), flat_n=n_front, flat=2.3),
        tube(ring, [0.0085] * len(ring)),
    ]


COLLAR_TUBES = _collar_tubes()


def f_collar(p):
    d = COLLAR_TUBES[0](p)
    for t in COLLAR_TUBES[1:]:
        d = smin(d, t(p), 0.003)
    return d


# ---------------------------------------------------------------- 袖子、手（只算 +X 一侧，再镜像）
SA = V(0.089, 1.054, -0.002)
SD = unit((0.559, -0.829, 0.0))
SL = 0.347
SLEEVE = Sleeve(
    SA, SA + SD * SL,
    r_fn=lambda s: 0.037 + 0.040 * s ** 1.5,
    flat_fn=lambda s: 0.92 - 0.40 * s,
)

f_sleeve = SLEEVE.sdf


def f_cuff(p):
    return SLEEVE.band(p, -0.062, -0.006, out=0.0030, inn=0.0100)


def f_cuff_rim(p):
    return SLEEVE.band(p, -0.013, 0.0035, out=0.0052, inn=0.0145, rnd=0.0010, k_shell=0.003, k_end=0.003)


def f_cuff_line(p):
    return SLEEVE.band(p, -0.067, -0.057, out=0.0046, inn=0.006, k_end=0.003)


HAND = Hand(
    SA + SD * (SL + 0.014), fd=(0.80, -0.58, 0.12), bd_hint=(0.55, 0.75, 0.35),
    forearm=(SA + SD * (SL - 0.12), 0.018),
)
f_hand = HAND.sdf


# ---------------------------------------------------------------- 裙子（三层）
ZS = 0.86  # 前后比左右扁一点


def _rp(y):
    return np.interp(y, [0.55, 0.585, 0.64, 0.75, 0.86, 0.885], [0.199, 0.190, 0.172, 0.132, 0.090, 0.084])


def _skirt(p, inset, hem, top, pleat=0.0):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    R = np.sqrt(x * x + (z / ZS) ** 2)
    phi = np.arctan2(x, z)
    a = 0.052 * smoothstep(0.86, 0.60, y)
    rr = _rp(y) * (1.0 + a * np.sin(9.0 * phi + 0.6) + 0.35 * a * np.sin(17.0 * phi + 2.0)) - inset
    if pleat:
        rr = rr + pleat * (2.0 / np.pi) * np.arcsin(np.sin(30.0 * phi) * 0.97) * smoothstep(0.74, 0.62, y)
    outer = R - rr
    d = smax(outer, hem - y, 0.006)
    d = np.maximum(d, y - top)
    return d, phi


def f_skirt1(p):
    d, _ = _skirt(p, 0.0, 0.632, 0.875)
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    # 前襟开一个人字口，露出里面那层
    opening = np.maximum(np.abs(x + 0.012) - (0.800 - y) * 0.42, -z)
    return smax(d, -opening, 0.004)


def f_skirt2(p):
    d, _ = _skirt(p, 0.010, 0.586, 0.83)
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    opening = np.maximum(np.abs(x + 0.020) - (0.690 - y) * 0.50, -z)
    return smax(d, -opening, 0.004)


def f_skirt3(p):
    d, _ = _skirt(p, 0.022, 0.570, 0.73, pleat=0.0042)
    return d


def _skirt1_r(y, phi):
    a = 0.052 * smoothstep(0.86, 0.60, y)
    return _rp(y) * (1.0 + a * np.sin(9.0 * phi + 0.6) + 0.35 * a * np.sin(17.0 * phi + 2.0))


def _on_skirt(phi, y, lift=0.0010):
    R = float(_skirt1_r(np.array([y]), np.array([phi]))[0]) + lift
    return (R * np.sin(phi), y, R * np.cos(phi) * ZS)


def _cloud_tubes():
    out = []
    for sgn, phic in ((1.0, 0.74), (-1.0, -0.80)):
        yc = 0.676
        Rc = float(_skirt1_r(np.array([yc]), np.array([phic]))[0])
        pts = []
        # 一个往里卷的云头
        for tau in np.linspace(0.0, 1.0, 34):
            al = tau * 2.55 * np.pi
            rho = 0.0030 + 0.0165 * tau
            pts.append(_on_skirt(phic + sgn * rho * np.cos(al) / Rc, yc + rho * np.sin(al)))
        # 云尾：顺着下摆拖出去
        ex, ey = pts[-1][0], pts[-1][1]
        last_phi = phic + sgn * 0.0195 * np.cos(2.55 * np.pi) / Rc
        last_y = yc + 0.0195 * np.sin(2.55 * np.pi)
        for k in range(1, 9):
            u = k / 8.0
            pts.append(_on_skirt(last_phi - sgn * (0.050 * u) / Rc, last_y - 0.010 * np.sin(u * np.pi) - 0.004 * u))
        out.append(tube(pts, [0.0021] * len(pts), margin=0.012))
        # 旁边一个小卷
        pts2 = []
        for tau in np.linspace(0.0, 1.0, 20):
            al = np.pi + tau * 1.8 * np.pi
            rho = 0.0025 + 0.0085 * tau
            pts2.append(_on_skirt(phic + sgn * (0.034 + rho * np.cos(al)) / Rc, yc - 0.004 + rho * np.sin(al)))
        out.append(tube(pts2, [0.0019] * len(pts2), margin=0.012))
    return out


CLOUD_TUBES = _cloud_tubes()


def f_cloud(p):
    d = CLOUD_TUBES[0](p)
    for t in CLOUD_TUBES[1:]:
        d = np.minimum(d, t(p))
    return d


CUFF_WAVE_PTS = np.asarray(
    [SLEEVE.point(SL - 0.034 + 0.0115 * np.sin(8.0 * th), th, lift=0.0040) for th in np.linspace(0.0, 2.0 * np.pi, 97)]
)
f_cuff_wave = tube(CUFF_WAVE_PTS, 0.0021, margin=0.012)


def f_skirts(p):
    return np.minimum(np.minimum(f_skirt1(p), f_skirt2(p)), f_skirt3(p))


# ---------------------------------------------------------------- 腰带
def _belt_ring(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    q = np.sqrt((x / 0.0895) ** 2 + (z / 0.0725) ** 2)
    dr = (q - 1.0) * 0.078
    d = np.maximum(np.abs(dr) - 0.0055, np.abs(y - 0.8845) - 0.0265) - 0.0025
    return d + 0.0014 * np.exp(-(((y - 0.8845) / 0.0028) ** 2))


def _belt_parts():
    n_front = unit((0.0, 0.1, 1.0))
    parts = []
    kz = 0.0725 * np.sqrt(max(1 - (0.0 / 0.0895) ** 2, 0)) + 0.012
    knot_c = (0.0, 0.880, kz)
    # 两个小耳朵
    for s in (1.0, -1.0):
        pts = [(s * 0.006, 0.884, kz), (s * 0.026, 0.899, kz - 0.002), (s * 0.043, 0.896, kz - 0.010), (s * 0.030, 0.880, kz - 0.004), (s * 0.008, 0.878, kz)]
        parts.append(tube(pts, [0.0075, 0.0085, 0.0085, 0.0080, 0.0070], n=14, flat_n=n_front, flat=1.8))
    # 两条垂带，贴着裙面
    for pts_xy, radii in (
        (((-0.007, 0.872), (-0.016, 0.82), (-0.024, 0.76), (-0.029, 0.705)), [0.012, 0.014, 0.016, 0.017]),
        (((0.008, 0.872), (0.015, 0.83), (0.024, 0.78), (0.031, 0.735)), [0.012, 0.014, 0.0155, 0.0165]),
    ):
        pts = []
        for x, y in pts_xy:
            z = surface_z(lambda q: np.minimum(f_skirts(q), _belt_ring(q)), x, y)
            pts.append((x, y, (z if z is not None else 0.08) + 0.0065))
        parts.append(tube(pts, radii, n=12, flat_n=n_front, flat=3.2))
    return knot_c, parts


KNOT_C, BELT_TUBES = _belt_parts()


def f_belt(p):
    d = _belt_ring(p)
    d = smin(d, sd_ellipsoid(p, KNOT_C, (0.0165, 0.0195, 0.0125)), 0.004)
    for t in BELT_TUBES:
        d = smin(d, t(p), 0.0035)
    return d


# ---------------------------------------------------------------- 腿、靴子（只算 +X 一侧）
def f_leg(p):
    d = sd_cone(p, (0.070, 0.72, 0.0), (0.074, 0.476, 0.004), 0.046, 0.0385)
    d = smin(d, sd_cone(p, (0.074, 0.476, 0.004), (0.076, 0.28, 0.0), 0.0385, 0.032), 0.02)
    d = smin(d, sd_ellipsoid(p, (0.075, 0.415, -0.012), (0.033, 0.070, 0.035)), 0.02)
    d = smin(d, sd_ellipsoid(p, (0.074, 0.482, 0.026), (0.018, 0.022, 0.016)), 0.02)
    return d


BX = 0.078


def _boot_shaft(p):
    return sd_cone(p, (0.076, 0.15, 0.0), (0.076, 0.31, 0.0), 0.046, 0.0535)


def _boot_body(p):
    foot = sd_ellipsoid(p, (0.080, 0.137, 0.030), (0.048, 0.041, 0.084))
    return smin(_boot_shaft(p), foot, 0.035)


def f_boot(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    shaft = _boot_shaft(p)
    body = np.maximum(_boot_body(p), 0.1190 - y)
    body = smax(body, y - 0.298, 0.003)
    return smax(body, -np.maximum(shaft + 0.008, 0.283 - y), 0.003)


def f_sole(p):
    y = p[:, 1]
    pc = p.copy()
    pc[:, 1] = 0.140
    return smax(_boot_body(pc) - 0.0045, np.abs(y - 0.1125) - 0.0080, 0.004) - 0.0015


def f_boot_cuff(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    shaft = _boot_shaft(p)
    cuff = smax(shaft - 0.0075 - 0.10 * (y - 0.268), np.abs(y - 0.288) - 0.0185, 0.003)
    cuff = smax(cuff, -(shaft + 0.0015), 0.002)
    notch = np.maximum(np.abs(x - 0.076) - (y - 0.277) * 0.55, -z)
    cuff = smax(cuff, -notch, 0.003) - 0.0010
    strap = smax(shaft - 0.0060, np.abs(y - 0.2585) - 0.0066, 0.003)
    strap = np.maximum(strap, -(shaft + 0.0020)) - 0.0008
    return np.minimum(cuff, strap)


def _lace_tubes():
    out = []
    body = lambda q: np.maximum(_boot_body(q), 0.1190 - q[:, 1])
    y0 = 0.158
    step = 0.0185
    for i in range(5):
        ya, yb = y0 + i * step, y0 + (i + 1) * step
        for sa in (1.0, -1.0):
            pts = []
            for t in np.linspace(0, 1, 5):
                x = 0.076 + sa * 0.0165 * (1 - 2 * t)
                y = ya + (yb - ya) * t
                z = surface_z(body, x, y)
                pts.append((x, y, (z if z is not None else 0.05) + 0.0018))
            out.append(tube(pts, [0.0027] * 5, margin=0.01))
    return out


LACE_TUBES = _lace_tubes()


def f_laces(p):
    d = LACE_TUBES[0](p)
    for t in LACE_TUBES[1:]:
        d = np.minimum(d, t(p))
    return d


# ---------------------------------------------------------------- 脸
def paint_face():
    fp = FacePainter((FACE_X0, FACE_X1, FACE_Y0, FACE_Y1), SKIN, 1024)
    for s in (1.0, -1.0):
        fp.blob(s * 0.057, 1.188, 0.026, 0.018, (242, 132, 124), 0.46)  # 腮红
    fp.blob(0, 1.285, 0.05, 0.03, (255, 234, 218), 0.28)  # 额头一点亮
    fp.blob(0, 1.1880, 0.0060, 0.0018, (218, 140, 122), 0.36)  # 鼻底一点影子
    fp.smile(MOUTH_Y, 0.0205)
    for s in (1.0, -1.0):
        fp.blob(s * 0.0223, MOUTH_Y + 0.0036, 0.0026, 0.0026, (196, 108, 98), 0.38)  # 嘴角
        fp.eye(
            s, EYE_X, EYE_Y, 0.0236, 0.0200, tilt=0.06, iris_r=0.0176, iris_dy=0.0002, pupil=0.489,
            crease_gap=0.0092, shadow=((228, 158, 140), 0.30), low_line=0.62,
        )
        fp.brow(s, 0.0190, 0.0690, BROW_Y - 0.0022, arch=0.0082, drop=0.0048)
    return fp.image()


# ---------------------------------------------------------------- 组装
def main():
    sc = Sculpt()
    B = lambda lo, hi: (np.asarray(lo, dtype=np.float64), np.asarray(hi, dtype=np.float64))
    hand_pts = np.asarray([HAND.w, SA + SD * (SL - 0.12), HAND.th_c] + [t for _, _, t in HAND.fingers] + [b for b, _, _ in HAND.fingers])

    # 名字, 形体, 颜色, 材质, 体素, 面数（单侧）, 镜像, 包围盒（不写就自动算）
    sc.add("hair", f_hair, c_hair, "hair", 0.0024, 20000, bounds=B((-0.150, 1.095, -0.160), (0.150, 1.400, 0.130)))
    sc.add("bun", f_bun, c_bun, "hair", 0.0020, 4200, bounds=B((-0.075, 1.365, -0.085), (0.075, 1.470, 0.050)))
    sc.add("stick", f_stick, c_stick, "leather", 0.0012, 3200, bounds=B((-0.160, 1.356, -0.036), (0.158, 1.393, 0.000)))
    sc.add("torso", f_torso, c_torso, "cloth", 0.0028, 3000, bounds=B((-0.130, 0.815, -0.090), (0.130, 1.110, 0.090)))
    sc.add("robe", f_robe, PEACH, "cloth", 0.0026, 4600, bounds=B((-0.140, 0.805, -0.100), (0.140, 1.120, 0.100)))
    sc.add("collar", f_collar, CORAL, "cloth", 0.0018, 2600, bounds=B((-0.090, 0.880, -0.075), (0.060, 1.125, 0.100)))
    sc.add("sleeve", f_sleeve, PEACH, "cloth", 0.0028, 4200, True, B((0.030, 0.640, -0.075), (0.385, 1.130, 0.075)))
    sc.add("cuff", f_cuff, CREAM, "cloth", 0.0020, 2000, True, B((0.110, 0.620, -0.085), (0.400, 0.900, 0.085)))
    sc.add("cuffrim", f_cuff_rim, CORAL, "cloth", 0.0016, 1700, True, B((0.130, 0.610, -0.090), (0.405, 0.880, 0.090)))
    sc.add("cuffline", f_cuff_line, CORAL, "cloth", 0.0016, 1100, True, B((0.100, 0.630, -0.085), (0.390, 0.910, 0.085)))
    sc.add("skirt1", f_skirt1, PEACH, "cloth", 0.0026, 7000, bounds=B((-0.215, 0.610, -0.190), (0.215, 0.885, 0.190)))
    sc.add("skirt2", f_skirt2, CORAL, "cloth", 0.0026, 5000, bounds=B((-0.220, 0.570, -0.195), (0.220, 0.840, 0.195)))
    sc.add("skirt3", f_skirt3, CREAM, "cloth", 0.0022, 5600, bounds=B((-0.200, 0.560, -0.175), (0.200, 0.740, 0.175)))
    sc.add("cloud", f_cloud, (252, 222, 204), "cloth", 0.0011, 3600, bounds=B((-0.205, 0.640, -0.020), (0.205, 0.712, 0.180)))
    sc.add("cuffwave", f_cuff_wave, (224, 150, 118), "cloth", 0.0011, 2200, True, B(CUFF_WAVE_PTS.min(0) - 0.008, CUFF_WAVE_PTS.max(0) + 0.008))
    sc.add("belt", f_belt, SASH, "cloth", 0.0020, 5200, bounds=B((-0.110, 0.680, -0.090), (0.110, 0.925, 0.135)))
    sc.add("boot", f_boot, BOOT, "leather", 0.0020, 2600, True, B((0.010, 0.105, -0.070), (0.150, 0.325, 0.135)))
    sc.add("sole", f_sole, SOLE, "leather", 0.0020, 1000, True, B((0.010, 0.096, -0.075), (0.150, 0.132, 0.135)))
    sc.add("bootcuff", f_boot_cuff, BOOT, "leather", 0.0018, 3000, True, B((0.005, 0.240, -0.075), (0.150, 0.325, 0.075)))
    sc.add("laces", f_laces, LACE, "leather", 0.0010, 1200, True, B((0.050, 0.145, 0.020), (0.105, 0.262, 0.130)))

    # 脖子底、腿根是故意切开的（藏在衣服里）
    sc.add_skin("head", f_head, 0.0026, 9000, bounds=B((-0.130, 1.020, -0.125), (0.130, 1.372, 0.125)), face=True, open_edge=True)
    sc.add_skin("hand", f_hand, 0.0012, 4600, True, B(hand_pts.min(0) - 0.024, hand_pts.max(0) + 0.024))
    sc.add_skin("leg", f_leg, 0.0028, 1700, True, B((0.015, 0.270, -0.060), (0.135, 0.730, 0.060)), open_edge=True)

    tex = paint_face()
    tex.save("/tmp/xiaohe-face-tex.png")
    sc.set_face(tex, (FACE_X0, FACE_X1, FACE_Y0, FACE_Y1), front_z=0.035)
    sc.build(OUT, only=set(sys.argv[2:]) or None)


if __name__ == "__main__":
    main()
