#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""程序化建模「听风铁令」3D 掉落模型（替代原先误用的 Silver Coin 银币模型）。

设计贴第 4 章听风台与请山台正典：
- 八角倒角冷铁牌身，正面阳刻浮雕「听风」二字与卷云风纹；
- 左上角一枚暗金「山印余温」小方印（请山落金印时沾上的余温）；
- 顶部铁穿环 + 朱红绳结与双束流苏（红穗从牌背垂下，不挡正面阳刻字）。

输出：public/models/items/acc-windIronToken.glb（含 POSITION / NORMAL / COLOR_0 顶点色）。
用法：python3 tools/items/build_wind_iron_token.py
"""
import json
import math
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_items as bi  # noqa: E402

OUT = os.path.join(HERE, "../../public/models/items/acc-windIronToken.glb")

# 调色板（sRGB 字符串 -> 线性 RGB）
C_IRON_FACE = "#3e4958"
C_IRON_SIDE = "#29313c"
C_IRON_BEVEL = "#8696aa"
C_IRON_FRAME = "#9baac0"
C_IRON_RING = "#b3c1d3"
C_CHAR = "#e4eefb"
C_CLOUD = "#8ea7bf"
C_GOLD = "#c99b4c"
C_GOLD_DARK = "#9c7231"
C_RED = "#c62d2a"
C_RED_DARK = "#931d1f"
C_RED_HI = "#e0483e"

for _k in list(globals()):
    if _k.startswith('C_') and isinstance(globals()[_k], str):
        globals()[_k] = bi.s2l(globals()[_k])

METAL = 0
CLOTH = 1


class Group:
    def __init__(self):
        self.pos = []
        self.nrm = []
        self.col = []
        self.idx = []

    def vertex(self, p, n, c):
        self.pos.extend(p)
        self.nrm.extend(n)
        self.col.extend(c)
        return len(self.pos) // 3 - 1

    def tri(self, a, b, c, col, na=None, nb=None, nc=None):
        if na is None:
            ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
            vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
            nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
            L = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            na = nb = nc = (nx / L, ny / L, nz / L)
        else:
            nb = nb or na
            nc = nc or na
        i0 = self.vertex(a, na, col)
        i1 = self.vertex(b, nb, col)
        i2 = self.vertex(c, nc, col)
        self.idx.extend([i0, i1, i2])

    def quad(self, a, b, c, d, col):
        self.tri(a, b, c, col)
        self.tri(a, c, d, col)


G = {METAL: Group(), CLOTH: Group()}


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def norm(v):
    L = math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2) or 1.0
    return (v[0] / L, v[1] / L, v[2] / L)


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def loft_sections(sections, col_side, mat=METAL, cap_front_col=None, cap_back_col=None, close=True):
    """sections: 沿 Z 排列的 [(z, [(x,y), ...]), ...]，每个多边形顶点数一致。
    相邻截面间生成侧壁（分段计算平面法线形成硬棱高光），首尾端盖扇形封口。
    """
    n = len(sections[0][1])
    for s in range(len(sections) - 1):
        z0, ring0 = sections[s]
        z1, ring1 = sections[s + 1]
        m = n if close else n - 1
        for i in range(m):
            j = (i + 1) % n
            a = (ring0[i][0], ring0[i][1], z0)
            b = (ring0[j][0], ring0[j][1], z0)
            c = (ring1[j][0], ring1[j][1], z1)
            d = (ring1[i][0], ring1[i][1], z1)
            G[mat].quad(a, d, c, b, col_side)
    z0, ring0 = sections[0]
    z1, ring1 = sections[-1]
    if cap_back_col is not None:
        c0 = (0.0, 0.0, z0)
        # 端盖中心用平均中心
        cx = sum(p[0] for p in ring0) / n
        cy = sum(p[1] for p in ring0) / n
        c0 = (cx, cy, z0)
        for i in range(n):
            j = (i + 1) % n
            G[mat].tri(c0, (ring0[j][0], ring0[j][1], z0), (ring0[i][0], ring0[i][1], z0), cap_back_col, (0, 0, -1), (0, 0, -1), (0, 0, -1))
    if cap_front_col is not None:
        cx = sum(p[0] for p in ring1) / n
        cy = sum(p[1] for p in ring1) / n
        c1 = (cx, cy, z1)
        for i in range(n):
            j = (i + 1) % n
            G[mat].tri(c1, (ring1[i][0], ring1[i][1], z1), (ring1[j][0], ring1[j][1], z1), cap_front_col, (0, 0, 1), (0, 0, 1), (0, 0, 1))


def octagon_pts(w, h, cut):
    hw, hh = w * 0.5, h * 0.5
    return [
        (-hw + cut, -hh), (hw - cut, -hh),
        (hw, -hh + cut), (hw, hh - cut),
        (hw - cut, hh), (-hw + cut, hh),
        (-hw, hh - cut), (-hw, -hh + cut),
    ]


def scale_poly(poly, k, cx=0.0, cy=0.0):
    return [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in poly]


def extrude_poly(poly, z0, z1, col_top, col_side=None, mat=METAL, zsign=1):
    """zsign=1 表示向 +Z 挤出可见正面；zsign=-1 表示向 -Z 挤出可见背面。"""
    col_side = col_side or col_top
    n = len(poly)
    for i in range(n):
        j = (i + 1) % n
        a = (poly[i][0], poly[i][1], z0)
        b = (poly[j][0], poly[j][1], z0)
        c = (poly[j][0], poly[j][1], z1)
        d = (poly[i][0], poly[i][1], z1)
        if zsign > 0:
            G[mat].quad(a, b, c, d, col_side)
        else:
            G[mat].quad(b, a, d, c, col_side)
    # 顶面：以平均中心扇形三角化（凸多边形精确）
    cx = sum(p[0] for p in poly) / n
    cy = sum(p[1] for p in poly) / n
    for i in range(n):
        j = (i + 1) % n
        if zsign > 0:
            G[mat].tri((cx, cy, z1), (poly[i][0], poly[i][1], z1), (poly[j][0], poly[j][1], z1), col_top, (0, 0, 1), (0, 0, 1), (0, 0, 1))
        else:
            G[mat].tri((cx, cy, z0), (poly[j][0], poly[j][1], z0), (poly[i][0], poly[i][1], z0), col_top, (0, 0, -1), (0, 0, -1), (0, 0, -1))


def stroke(p1, p2, w, z0, z1, col=C_CHAR, mat=METAL, zsign=1):
    """两点间矩形笔画。"""
    dx, dy = p2[0] - p1[0], p2[1] - p1[1]
    L = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / L * w * 0.5, dx / L * w * 0.5
    poly = [
        (p1[0] + nx, p1[1] + ny), (p1[0] - nx, p1[1] - ny),
        (p2[0] - nx, p2[1] - ny), (p2[0] + nx, p2[1] + ny),
    ]
    extrude_poly(poly, z0, z1, col, col, mat, zsign)


def taper_stroke(p1, p2, w1, w2, z0, z1, col=C_CHAR, mat=METAL, zsign=1):
    """起笔粗收笔细的撇捺笔画。"""
    dx, dy = p2[0] - p1[0], p2[1] - p1[1]
    L = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / L, dx / L
    poly = [
        (p1[0] + nx * w1 * 0.5, p1[1] + ny * w1 * 0.5),
        (p1[0] - nx * w1 * 0.5, p1[1] - ny * w1 * 0.5),
        (p2[0] - nx * w2 * 0.5, p2[1] - ny * w2 * 0.5),
        (p2[0] + nx * w2 * 0.5, p2[1] + ny * w2 * 0.5),
    ]
    extrude_poly(poly, z0, z1, col, col, mat, zsign)


def add_tube(points, radii, color, mat=CLOTH, segs=10, caps=True):
    """沿 3D 折线放样圆管（平行标架平滑法线）。"""
    n = len(points)
    rings = []
    prev_u = None
    for i in range(n):
        if i == 0:
            t = norm(sub(points[1], points[0]))
        elif i == n - 1:
            t = norm(sub(points[-1], points[-2]))
        else:
            t = norm(sub(points[i + 1], points[i - 1]))
        ref = (0, 1, 0) if abs(t[1]) < 0.9 else (1, 0, 0)
        u = cross(t, ref)
        u = norm(u)
        if prev_u is not None:
            # 与上一标架同向，防止扭转跳变
            dot = u[0] * prev_u[0] + u[1] * prev_u[1] + u[2] * prev_u[2]
            if dot < 0:
                u = (-u[0], -u[1], -u[2])
        prev_u = u
        v = norm(cross(t, u))
        ring = []
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        for k in range(segs):
            ang = 2 * math.pi * k / segs
            ca, sa = math.cos(ang), math.sin(ang)
            nx, ny, nz = u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa
            p = (points[i][0] + nx * r, points[i][1] + ny * r, points[i][2] + nz * r)
            ring.append((p, (nx, ny, nz)))
        rings.append(ring)
    for i in range(n - 1):
        for k in range(segs):
            j = (k + 1) % segs
            a, na = rings[i][k]
            b, nb = rings[i][j]
            c, nc = rings[i + 1][j]
            d, nd = rings[i + 1][k]
            # 四边形拆两个三角形保留各自平滑法线
            for tri_pts, tri_n in [((a, b, c), (na, nb, nc)), ((a, c, d), (na, nc, nd))]:
                (pa, pb, pc) = tri_pts
                (n1, n2, n3) = tri_n
                # 检查绕序与外法线一致
                cr = cross(sub(pb, pa), sub(pc, pa))
                if cr[0] * n1[0] + cr[1] * n1[1] + cr[2] * n1[2] < 0:
                    G[mat].tri(pa, pc, pb, color, n1, n3, n2)
                else:
                    G[mat].tri(pa, pb, pc, color, n1, n2, n3)
    if caps:
        for end_i, sgn in [(0, -1), (n - 1, 1)]:
            ctr = points[end_i]
            for k in range(segs):
                j = (k + 1) % segs
                p1 = rings[end_i][k][0]
                p2 = rings[end_i][j][0]
                if sgn > 0:
                    G[mat].tri(ctr, p1, p2, color)
                else:
                    G[mat].tri(ctr, p2, p1, color)


def add_torus(center, R, r, color, mat=METAL, plane='XY', n1=36, n2=12):
    pts = []
    rads = []
    for i in range(n1 + 1):
        a = 2 * math.pi * i / n1
        if plane == 'XY':
            pts.append((center[0] + R * math.cos(a), center[1] + R * math.sin(a), center[2]))
        else:
            pts.append((center[0] + R * math.cos(a), center[1], center[2] + R * math.sin(a)))
        rads.append(r)
    # 直接构造圆环网格以获得准确环面法线
    g = G[mat]
    for i in range(n1):
        a0 = 2 * math.pi * i / n1
        a1 = 2 * math.pi * (i + 1) / n1
        for j in range(n2):
            b0 = 2 * math.pi * j / n2
            b1 = 2 * math.pi * (j + 1) / n2

            def pt_n(a, b):
                ca, sa = math.cos(a), math.sin(a)
                cb, sb = math.cos(b), math.sin(b)
                if plane == 'XY':
                    p = (center[0] + (R + r * cb) * ca, center[1] + (R + r * cb) * sa, center[2] + r * sb)
                    n = (cb * ca, cb * sa, sb)
                else:
                    p = (center[0] + (R + r * cb) * ca, center[1] + r * sb, center[2] + (R + r * cb) * sa)
                    n = (cb * ca, sb, cb * sa)
                return p, n

            p00, n00 = pt_n(a0, b0)
            p10, n10 = pt_n(a1, b0)
            p11, n11 = pt_n(a1, b1)
            p01, n01 = pt_n(a0, b1)
            for pts3, ns3 in [((p00, p10, p11), (n00, n10, n11)), ((p00, p11, p01), (n00, n11, n01))]:
                cr = cross(sub(pts3[1], pts3[0]), sub(pts3[2], pts3[0]))
                nn = ns3[0]
                if cr[0] * nn[0] + cr[1] * nn[1] + cr[2] * nn[2] < 0:
                    g.tri(pts3[0], pts3[2], pts3[1], color, ns3[0], ns3[2], ns3[1])
                else:
                    g.tri(*pts3, color, *ns3)


# ---------------- 1. 铁牌主体：三层截面放样出真倒角 ----------------
base_poly = octagon_pts(0.94, 1.48, 0.13)
outer_poly = scale_poly(base_poly, 1.0)
bev_poly = scale_poly(base_poly, 0.945)
loft_sections(
    [(-0.075, bev_poly), (-0.055, outer_poly), (0.055, outer_poly), (0.075, bev_poly)],
    col_side=C_IRON_BEVEL, mat=METAL,
    cap_front_col=C_IRON_FACE, cap_back_col=C_IRON_FACE,
)

# 侧壁中间段单独加深铁色（把 z=-0.055..0.055 的侧面再包一层略薄棱条呈现深铁）
side_outer = scale_poly(base_poly, 1.002)
loft_sections(
    [(-0.055, side_outer), (0.055, side_outer)],
    col_side=C_IRON_SIDE, mat=METAL, cap_front_col=None, cap_back_col=None,
)

# ---------------- 2. 正面边框阳刻棱线（八边形细管包边） ----------------
frame_pts3 = [(x, y, 0.082) for x, y in scale_poly(base_poly, 0.875)] + [(scale_poly(base_poly, 0.875)[0][0], scale_poly(base_poly, 0.875)[0][1], 0.082)]
add_tube(frame_pts3, 0.014, C_IRON_FRAME, mat=METAL, segs=8)

# 背面外圈细框
back_frame = [(x, y, -0.082) for x, y in scale_poly(base_poly, 0.86)] + [(scale_poly(base_poly, 0.86)[0][0], scale_poly(base_poly, 0.86)[0][1], -0.082)]
add_tube(back_frame, 0.012, C_IRON_FRAME, mat=METAL, segs=8)

# ---------------- 3. 正面阳刻「听风」二字（z 从 0.075 凸起到 0.098） ----------------
Z0, Z1 = 0.074, 0.099
# 「听」：左口右斤
# 口（左 x=-0.24..-0.10，y=0.22..0.40）
stroke((-0.235, 0.39), (-0.105, 0.39), 0.028, Z0, Z1)
stroke((-0.235, 0.23), (-0.105, 0.23), 0.028, Z0, Z1)
stroke((-0.235, 0.395), (-0.235, 0.225), 0.028, Z0, Z1)
stroke((-0.105, 0.395), (-0.105, 0.225), 0.028, Z0, Z1)
# 斤（右 x=-0.05..0.23）
taper_stroke((-0.015, 0.445), (-0.075, 0.405), 0.03, 0.018, Z0, Z1)   # 顶撇
stroke((-0.055, 0.395), (0.235, 0.395), 0.028, Z0, Z1)                  # 上横
stroke((-0.052, 0.29), (0.23, 0.29), 0.026, Z0, Z1)                     # 中横
stroke((0.135, 0.40), (0.135, 0.145), 0.032, Z0, Z1)                    # 悬针中竖
taper_stroke((-0.052, 0.398), (-0.085, 0.155), 0.03, 0.018, Z0, Z1)    # 左竖撇

# 「风」：外框几 + 内部交叉撇点（y = 0.04 .. -0.24）
taper_stroke((-0.20, 0.055), (-0.245, -0.235), 0.032, 0.02, Z0, Z1)    # 左外撇
stroke((-0.20, 0.05), (0.19, 0.05), 0.03, Z0, Z1)                      # 顶横
# 右侧横折弯钩（分段顺滑过渡）
stroke((0.19, 0.055), (0.205, -0.11), 0.03, Z0, Z1)
taper_stroke((0.205, -0.10), (0.25, -0.205), 0.03, 0.024, Z0, Z1)
taper_stroke((0.25, -0.205), (0.20, -0.175), 0.026, 0.014, Z0, Z1)     # 上钩
# 内部风纹交叉（乂）
taper_stroke((0.075, -0.035), (-0.095, -0.175), 0.034, 0.022, Z0, Z1)
taper_stroke((-0.08, -0.035), (0.115, -0.175), 0.03, 0.024, Z0, Z1)

# ---------------- 4. 牌面上下流云纹与山形纹浮雕 ----------------
# 上部舒展横向流云纹（y≈0.53，左右两道平滑流线夹一朵中云头）
for sgn in (-1, 1):
    pts = []
    for t in range(22):
        u = t / 21.0
        x = sgn * (0.012 + u * 0.27)
        y = 0.525 + math.sin(u * math.pi) * 0.028 - u * 0.012
        pts.append((x, y, 0.086))
    add_tube(pts, [0.012 * (1 - 0.45 * (i / 21.0)) for i in range(22)], C_CLOUD, mat=METAL, segs=8)

# 下部连绵山形纹（三座山尖，中间主峰高，两侧次峰低，呼应请山与山印）
mount_pts = [
    (-0.28, -0.40, 0.082), (-0.19, -0.345, 0.082), (-0.12, -0.385, 0.082),
    (0.0, -0.315, 0.082), (0.12, -0.385, 0.082), (0.19, -0.345, 0.082), (0.28, -0.40, 0.082),
]
add_tube(mount_pts, 0.013, C_CLOUD, mat=METAL, segs=8)
# 山形纹下压一道底线
stroke((-0.26, -0.435), (0.26, -0.435), 0.018, 0.074, 0.088, col=C_CLOUD)

# 左上角「山印余温」古金小方印（阳刻方框 + 内「山」形三竖纹）
sx0, sy0, sw, sh = -0.315, 0.525, 0.12, 0.11
rect_outer = octagon_pts(sw, sh, 0.015)
# 边框用小 strokes 画在牌正面
cxp, cyp = sx0, sy0
stroke((cxp - sw / 2, cyp + sh / 2), (cxp + sw / 2, cyp + sh / 2), 0.016, Z0, Z1 + 0.004, col=C_GOLD)
stroke((cxp - sw / 2, cyp - sh / 2), (cxp + sw / 2, cyp - sh / 2), 0.016, Z0, Z1 + 0.004, col=C_GOLD)
stroke((cxp - sw / 2, cyp + sh / 2), (cxp - sw / 2, cyp - sh / 2), 0.016, Z0, Z1 + 0.004, col=C_GOLD)
stroke((cxp + sw / 2, cyp + sh / 2), (cxp + sw / 2, cyp - sh / 2), 0.016, Z0, Z1 + 0.004, col=C_GOLD)
stroke((cxp, cyp + 0.03), (cxp, cyp - 0.03), 0.015, Z0, Z1 + 0.004, col=C_GOLD)
stroke((cxp - 0.026, cyp + 0.016), (cxp - 0.026, cyp - 0.022), 0.013, Z0, Z1 + 0.004, col=C_GOLD)
stroke((cxp + 0.026, cyp + 0.016), (cxp + 0.026, cyp - 0.022), 0.013, Z0, Z1 + 0.004, col=C_GOLD)
stroke((cxp - 0.028, cyp - 0.022), (cxp + 0.028, cyp - 0.022), 0.013, Z0, Z1 + 0.004, col=C_GOLD)

# 背面古金圆形山纹章
add_torus((0, 0.05, -0.08), 0.19, 0.013, C_GOLD_DARK, mat=METAL, plane='XY', n1=32, n2=8)
stroke((-0.09, 0.12), (0.09, 0.12), 0.018, -0.092, -0.074, col=C_GOLD_DARK, zsign=-1)
stroke((0, 0.17), (0, -0.03), 0.02, -0.092, -0.074, col=C_GOLD_DARK, zsign=-1)

# ---------------- 5. 牌首铁穿环 + 朱红绳结 + 双流苏（布绳材质，垂在牌背后不遮字） ----------------
# 顶部小铁座凸台
neck_poly = [(-0.13, 0.70), (0.13, 0.70), (0.10, 0.81), (-0.10, 0.81)]
extrude_poly(neck_poly, -0.055, 0.055, C_IRON_FRAME, C_IRON_BEVEL, METAL, 1)

# 大铁环（立在 XY 平面）
add_torus((0, 0.90, 0), 0.105, 0.024, C_IRON_RING, mat=METAL, plane='XY', n1=36, n2=12)

# 红绳穿环一圈
add_torus((0, 0.975, 0.0), 0.048, 0.019, C_RED, mat=CLOTH, plane='XZ', n1=20, n2=8)

# 右侧外沿垂挂红流苏（先沿右上外沿垂一根红绳，再在 (0.55, 0.56) 处系双环蝴蝶结，两束红穗顺牌右外侧垂到 y≈0.08）
add_tube([
    (0.02, 0.99, -0.01), (0.18, 0.93, 0.02), (0.34, 0.81, 0.05),
    (0.47, 0.68, 0.06), (0.54, 0.58, 0.06),
], [0.016, 0.016, 0.015, 0.015, 0.016], C_RED, mat=CLOTH, segs=10)

# 蝴蝶结左右双环
add_tube([(0.54, 0.58, 0.06), (0.63, 0.64, 0.07), (0.65, 0.57, 0.07), (0.58, 0.55, 0.06), (0.54, 0.58, 0.06)], 0.017, C_RED_HI, mat=CLOTH, segs=10)
add_tube([(0.54, 0.58, 0.06), (0.47, 0.63, 0.07), (0.45, 0.56, 0.07), (0.50, 0.54, 0.06), (0.54, 0.58, 0.06)], 0.017, C_RED_HI, mat=CLOTH, segs=10)
# 结心小球
add_tube([(0.52, 0.58, 0.06), (0.54, 0.58, 0.09), (0.56, 0.58, 0.06)], 0.026, C_RED, mat=CLOTH, segs=10)

# 饱满红流苏束（18 根红绳自然下垂，右侧外轮廓清晰露出）
for k in range(18):
    f = (k - 8.5) / 8.5  # -1..1
    x_top = 0.54 + f * 0.028
    x_mid = 0.55 + f * 0.055
    x_end = 0.56 + f * 0.085
    y_end = 0.11 + abs(f) * 0.045
    z_off = 0.065 + (1 - abs(f)) * 0.015
    p0 = (0.54 + f * 0.012, 0.55, z_off)
    p1 = (x_top, 0.42, z_off)
    p2 = (x_mid, 0.27, z_off)
    p3 = (x_end, y_end, z_off)
    col = C_RED if k % 3 == 0 else (C_RED_DARK if k % 3 == 1 else C_RED_HI)
    add_tube([p0, p1, p2, p3], [0.011, 0.010, 0.009, 0.0075], col, mat=CLOTH, segs=6)
# 束腰小绳箍
add_torus((0.542, 0.515, 0.072), 0.03, 0.011, C_GOLD, mat=METAL, plane='XZ', n1=16, n2=6)

# ---------------- 打包 GLB（两个 primitive：0 金属铁牌，1 布料红绳） ----------------
def build_primitive(g, mat_idx, byte_offset, pos_min_max):
    # 对齐 4 字节
    while byte_offset % 4 != 0:
        byte_offset += 1
    buf = bytearray()
    while len(buf) % 4 != 0:
        buf.append(0)
    # 直接重新计算绝对偏移：外部传 bin_buf 追加更简单，这里返回二进制段与描述

    pos_bytes = struct.pack('<' + 'f' * len(g.pos), *g.pos)
    nrm_bytes = struct.pack('<' + 'f' * len(g.nrm), *g.nrm)
    col_bytes = struct.pack('<' + 'f' * len(g.col), *g.col)
    idx_bytes = struct.pack('<' + 'I' * len(g.idx), *g.idx)
    return [pos_bytes, nrm_bytes, col_bytes, idx_bytes]


bin_buf = bytearray()
buffer_views = []
accessors = []
primitives = []


def push_data(data_bytes, target):
    while len(bin_buf) % 4 != 0:
        bin_buf.append(0)
    off = len(bin_buf)
    bin_buf.extend(data_bytes)
    bv_idx = len(buffer_views)
    buffer_views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(data_bytes), 'target': target})
    return bv_idx


for mat_i in (METAL, CLOTH):
    g = G[mat_i]
    npos = len(g.pos) // 3
    xs = g.pos[0::3]
    ys = g.pos[1::3]
    zs = g.pos[2::3]
    bv_p = push_data(struct.pack('<' + 'f' * len(g.pos), *g.pos), 34962)
    acc_p = len(accessors)
    accessors.append({'bufferView': bv_p, 'componentType': 5126, 'count': npos, 'type': 'VEC3', 'min': [min(xs), min(ys), min(zs)], 'max': [max(xs), max(ys), max(zs)]})

    bv_n = push_data(struct.pack('<' + 'f' * len(g.nrm), *g.nrm), 34962)
    acc_n = len(accessors)
    accessors.append({'bufferView': bv_n, 'componentType': 5126, 'count': npos, 'type': 'VEC3'})

    bv_c = push_data(struct.pack('<' + 'f' * len(g.col), *g.col), 34962)
    acc_c = len(accessors)
    accessors.append({'bufferView': bv_c, 'componentType': 5126, 'count': npos, 'type': 'VEC3'})

    bv_i = push_data(struct.pack('<' + 'I' * len(g.idx), *g.idx), 34963)
    acc_i = len(accessors)
    accessors.append({'bufferView': bv_i, 'componentType': 5125, 'count': len(g.idx), 'type': 'SCALAR'})

    primitives.append({
        'attributes': {'POSITION': acc_p, 'NORMAL': acc_n, 'COLOR_0': acc_c},
        'material': mat_i,
        'indices': acc_i,
        'mode': 4,
    })

doc = {
    'asset': {'version': '2.0', 'generator': 'wulai procedural windIronToken (听风铁令)'},
    'scene': 0,
    'scenes': [{'nodes': [0]}],
    'nodes': [{'mesh': 0, 'name': 'WindIronToken'}],
    'meshes': [{'name': 'WindIronTokenMesh', 'primitives': primitives}],
    'materials': [
        {
            'name': 'AgedColdIron',
            'pbrMetallicRoughness': {
                'baseColorFactor': [1.0, 1.0, 1.0, 1.0],
                'metallicFactor': 0.42,
                'roughnessFactor': 0.36,
            },
        },
        {
            'name': 'CrimsonCord',
            'pbrMetallicRoughness': {
                'baseColorFactor': [1.0, 1.0, 1.0, 1.0],
                'metallicFactor': 0.0,
                'roughnessFactor': 0.72,
            },
        },
    ],
    'bufferViews': buffer_views,
    'accessors': accessors,
    'buffers': [{'byteLength': len(bin_buf)}],
}

while len(bin_buf) % 4 != 0:
    bin_buf.append(0)
doc['buffers'][0]['byteLength'] = len(bin_buf)

chunks = [[0x4E4F534A, bytearray(b'')], [0x004E4942, bytearray(bin_buf)]]
bi.save_glb(OUT, doc, bin_buf, chunks)
print('built', OUT, 'size KB =', os.path.getsize(OUT) // 1024, 'tris =', sum(len(G[m].idx) // 3 for m in (METAL, CLOTH)))

# 自检：重新读 JSON 头确认 POSITION/NORMAL/COLOR_0 齐全
rb = open(OUT, 'rb').read()
jlen = struct.unpack_from('<I', rb, 12)[0]
j = json.loads(rb[20:20 + jlen].decode('utf-8'))
for p in j['meshes'][0]['primitives']:
    assert 'POSITION' in p['attributes'] and 'NORMAL' in p['attributes'] and 'COLOR_0' in p['attributes']
print('self-check OK, materials =', len(j['materials']))
