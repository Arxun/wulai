"""
sculptkit：用距离场（SDF）雕人物，切成网格，写成 three.js 能直接读的 GLB。

三层东西：
  1. 基础：圆台 / 椭球 / 平滑并交、沿曲线的管子、找表面。
  2. 部件：Revolved（裙摆、罩衫这类绕身一圈的布）、Sleeve（袖子）、Hand（手）、FacePainter（画脸）。
  3. Sculpt：把一个个形体登记进去，自动算包围盒、切网格、减面、算法线、分材质、写 GLB。

约定：Y 朝上，人面朝 +Z，+X 是她的左手，单位是米。
带 mirror=True 的形体只需要定义 +X 那一侧。
"""
from __future__ import annotations

import io
import json
import struct
import time
from pathlib import Path

import numpy as np
from PIL import Image
from skimage import measure

try:
    import fast_simplification
except ImportError:  # 没有就不减面，文件会大很多
    fast_simplification = None


# ================================================================ 颜色
def rgb(c):
    """0~255 的 sRGB → 0~1。"""
    return np.asarray(c, dtype=np.float64) / 255.0


def srgb_to_linear(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(c0, c1, k):
    """按 k（每个点一个 0~1）在两种颜色之间过渡。返回 [N,3]。"""
    k = np.clip(np.asarray(k, dtype=np.float64), 0.0, 1.0)
    return rgb(c0)[None, :] * (1 - k)[:, None] + rgb(c1)[None, :] * k[:, None]


# ================================================================ 基础
def V(*a):
    return np.array(a, dtype=np.float64)


def unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / np.sqrt((v * v).sum())


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sd_ellipsoid(p, c, r):
    qx = p[:, 0] - c[0]
    qy = p[:, 1] - c[1]
    qz = p[:, 2] - c[2]
    k0 = np.sqrt((qx / r[0]) ** 2 + (qy / r[1]) ** 2 + (qz / r[2]) ** 2)
    k1 = np.sqrt((qx / r[0] ** 2) ** 2 + (qy / r[1] ** 2) ** 2 + (qz / r[2] ** 2) ** 2)
    d = k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)
    return np.where(k1 < 1e-6, -min(r), d)


def sd_cone(p, a, b, ra, rb, flat_n=None, flat=1.0):
    """a→b 的圆头圆台。flat_n 给了就沿这个方向压扁（flat 越大越薄）。"""
    bax, bay, baz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    pax = p[:, 0] - a[0]
    pay = p[:, 1] - a[1]
    paz = p[:, 2] - a[2]
    h = np.clip((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0.0, 1.0)
    dx = pax - h * bax
    dy = pay - h * bay
    dz = paz - h * baz
    if flat_n is not None:
        dn = dx * flat_n[0] + dy * flat_n[1] + dz * flat_n[2]
        k = flat - 1.0
        dx = dx + k * dn * flat_n[0]
        dy = dy + k * dn * flat_n[1]
        dz = dz + k * dn * flat_n[2]
    return np.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h)


def sd_torus(p, c, axis, R, r):
    """圆环：圆心 c，轴向 axis，大半径 R，管半径 r。"""
    axis = unit(axis)
    qx, qy, qz = p[:, 0] - c[0], p[:, 1] - c[1], p[:, 2] - c[2]
    h = qx * axis[0] + qy * axis[1] + qz * axis[2]
    rx, ry, rz = qx - h * axis[0], qy - h * axis[1], qz - h * axis[2]
    rad = np.sqrt(rx * rx + ry * ry + rz * rz) - R
    return np.sqrt(rad * rad + h * h) - r


def culled(p, lo, hi, fn, far):
    m = (
        (p[:, 0] > lo[0]) & (p[:, 0] < hi[0])
        & (p[:, 1] > lo[1]) & (p[:, 1] < hi[1])
        & (p[:, 2] > lo[2]) & (p[:, 2] < hi[2])
    )
    out = np.full(len(p), far, dtype=np.float64)
    if m.any():
        out[m] = np.minimum(fn(p[m]), far)
    return out


def spline(pts, n):
    """Catmull-Rom，过每个点。"""
    pts = np.asarray(pts, dtype=np.float64)
    ext = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    out = []
    segs = len(pts) - 1
    for i in range(n):
        u = i / (n - 1) * segs
        k = min(int(u), segs - 1)
        t = u - k
        p0, p1, p2, p3 = ext[k], ext[k + 1], ext[k + 2], ext[k + 3]
        out.append(
            0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
        )
    return np.asarray(out)


def resample_radii(radii, n):
    radii = np.asarray(radii, dtype=np.float64)
    return np.interp(np.linspace(0, len(radii) - 1, n), np.arange(len(radii)), radii)


def tube(pts, radii, n=None, flat_n=None, flat=1.0, margin=0.03):
    """沿一串点的管子（发丝、带子、绣线都用它）。radii 可以是一个数。返回 sdf。"""
    pts = np.asarray(pts, dtype=np.float64)
    if np.isscalar(radii):
        radii = [float(radii)] * len(pts)
    if n:
        radii = resample_radii(radii, n)
        pts = spline(pts, n)
    radii = np.asarray(radii, dtype=np.float64)
    pad = float(radii.max()) + margin
    lo = pts.min(0) - pad
    hi = pts.max(0) + pad

    def fn(q):
        d = None
        for i in range(len(pts) - 1):
            di = sd_cone(q, pts[i], pts[i + 1], radii[i], radii[i + 1], flat_n, flat)
            d = di if d is None else np.minimum(d, di)
        return d

    # 包围盒外面返回一个够大的数：别的代码拿它当「离得远」
    return lambda p: culled(p, lo, hi, fn, max(margin, 0.05))


def union(fns, k=0.0):
    """把几个 sdf 并起来；k>0 时接缝是圆的。"""
    fns = list(fns)

    def f(p):
        d = fns[0](p)
        for g in fns[1:]:
            d = smin(d, g(p), k) if k > 0 else np.minimum(d, g(p))
        return d

    return f


def surface_z(f, x, y, z_hi=0.45, z_lo=-0.05, n=600):
    """从正面往里找 f 的表面，返回 z；没碰到返回 None。"""
    zs = np.linspace(z_hi, z_lo, n)
    p = np.stack([np.full(n, x), np.full(n, y), zs], 1)
    d = f(p)
    idx = np.nonzero(d < 0)[0]
    if len(idx) == 0 or idx[0] == 0:
        return None
    i = idx[0]
    t = d[i - 1] / (d[i - 1] - d[i])
    return float(zs[i - 1] + (zs[i] - zs[i - 1]) * t)


def on_front(f, xy, lift=0.0, fallback_z=0.0):
    """把一串 (x, y) 贴到 f 的正面上，抬高 lift。"""
    out = []
    for x, y in xy:
        z = surface_z(f, x, y)
        out.append((x, y, (z if z is not None else fallback_z) + lift))
    return out


def swirl(center, radius, turns=2.5, n=34, start=0.18, sign=1.0, phase=0.0):
    """平面上的一个卷（云纹、藤蔓的卷须）。返回 [(u, v)]，再自己贴到布面上。"""
    out = []
    for tau in np.linspace(0.0, 1.0, n):
        al = phase + tau * turns * 2.0 * np.pi
        rho = radius * (start + (1 - start) * tau)
        out.append((center[0] + sign * rho * np.cos(al), center[1] + rho * np.sin(al)))
    return out


def flower(center, r, petals=6, phase=0.0):
    """
    平面上的一朵花。返回 [(点列, 半径列)]：每个花瓣一条中间宽两头窄的短线，最后一条是花心。
    拿去贴到布面上，再用 tube(..., flat_n=布面法线, flat=2.5) 压扁，就是一片片绣上去的花瓣。
    """
    out = []
    for i in range(petals):
        ang = phase + i * 2.0 * np.pi / petals
        c, s_ = np.cos(ang), np.sin(ang)
        pts = [(center[0] + r * k * c, center[1] + r * k * s_) for k in (0.26, 0.62, 1.0)]
        out.append((pts, [r * 0.17, r * 0.30, r * 0.09]))
    out.append(([(center[0] - r * 0.02, center[1]), (center[0] + r * 0.02, center[1])], [r * 0.20, r * 0.20]))
    return out


def leaf(a, b, width):
    """平面上的一片叶子：a → b，中间宽 width。返回 (点列, 半径列)。"""
    a = np.asarray(a, dtype=np.float64)
    b = np.asarray(b, dtype=np.float64)
    return [tuple(a + (b - a) * k) for k in (0.0, 0.45, 1.0)], [width * 0.25, width * 0.5, width * 0.08]


# ================================================================ 部件：绕身一圈的布
class Revolved:
    """
    裙摆、罩衫：每个高度上是一圈「方一点的椭圆」，左右半宽 a(y)，前后半厚 bf(y) / bb(y)。
    folds 是竖褶：(褶数, 相位)，褶的深浅由 fold_amp(y) 给。
    里外几层布用同一个 Revolved、只改 inset，褶子才对得上，里层不会戳出来。
    """

    def __init__(self, ys, a, bf, bb=None, n=2.4, folds=((9.0, 0.6), (17.0, 2.0)), fold_rel=(1.0, 0.35), fold_amp=None, smooth=True):
        self.ys = np.asarray(ys, dtype=np.float64)
        order = np.argsort(self.ys)
        ys0 = self.ys[order]

        def dense(vals):
            vals = np.asarray(vals, dtype=np.float64)[order]
            if not smooth or len(ys0) < 3:
                return vals
            from scipy.interpolate import PchipInterpolator

            return PchipInterpolator(ys0, vals)(self.ys)

        self.ys = np.linspace(ys0[0], ys0[-1], 480) if smooth and len(ys0) >= 3 else ys0
        self.a = dense(a)
        self.bf = dense(bf)
        self.bb = dense(bb if bb is not None else bf)
        self.n = n
        self.folds = folds
        self.fold_rel = fold_rel
        self.fold_amp = fold_amp or (lambda y: np.zeros_like(y))

    def _radii(self, y, phi, z_sign):
        f = np.zeros_like(y)
        for (cnt, ph), rel in zip(self.folds, self.fold_rel):
            f = f + rel * np.sin(cnt * phi + ph)
        k = 1.0 + self.fold_amp(y) * f
        a = np.interp(y, self.ys, self.a) * k
        b = np.where(z_sign >= 0, np.interp(y, self.ys, self.bf), np.interp(y, self.ys, self.bb)) * k
        return a, b

    def outer(self, p, inset=0.0):
        """到这圈布外表面的距离（外正内负）。inset 往里收一层。"""
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        phi = np.arctan2(x, z)
        a, b = self._radii(y, phi, z)
        a = np.maximum(a - inset, 1e-4)
        b = np.maximum(b - inset, 1e-4)
        rn = (np.abs(x / a) ** self.n + np.abs(z / b) ** self.n) ** (1.0 / self.n)
        rho = np.sqrt(x * x + z * z)
        d = rho - rho / np.maximum(rn, 1e-6)
        return np.where(rho < 1e-6, -np.minimum(a, b), d)

    def solid(self, p, hem, top, inset=0.0, hem_round=0.006):
        """实心的一层：下摆 hem（数或 phi 的函数），上沿 top。"""
        d = self.outer(p, inset)
        h = hem(np.arctan2(p[:, 0], p[:, 2])) if callable(hem) else hem
        d = smax(d, h - p[:, 1], hem_round)
        return np.maximum(d, p[:, 1] - top)

    def shell(self, p, hem, top, wall=0.010, inset=0.0, hem_round=0.004):
        """空心的一层（敞开的罩衫）。wall 别小于 4 个体素。"""
        o = self.outer(p, inset)
        d = smax(o, -(o + wall), 0.003)
        h = hem(np.arctan2(p[:, 0], p[:, 2])) if callable(hem) else hem
        d = smax(d, h - p[:, 1], hem_round)
        return np.maximum(d, p[:, 1] - top)

    def point(self, phi, y, lift=0.0):
        """布面上的一点：phi 是绕身角（0 在正前，正值朝她左边），y 是高度。"""
        ya = np.array([float(y)])
        pa = np.array([float(phi)])
        a, b = self._radii(ya, pa, np.cos(pa))
        s, c = np.sin(phi), np.cos(phi)
        rho = 1.0 / (abs(s / a[0]) ** self.n + abs(c / b[0]) ** self.n) ** (1.0 / self.n) + lift
        return (rho * s, float(y), rho * c)

    def arc_points(self, uv, phi0, y0, lift=0.0012):
        """把平面图案 [(u, v)]（米）贴到布面上：u 沿水平弧长，v 沿高度。"""
        base = self.point(phi0, y0)
        r0 = max(np.hypot(base[0], base[2]), 1e-3)
        return [self.point(phi0 + u / r0, y0 + v, lift) for u, v in uv]


# ================================================================ 部件：袖子
class Sleeve:
    """
    从 start（肩）到 end 的一只袖子，只定义 +X 一侧。
    r_fn(s) 是沿袖的半径（s: 0 肩 → 1 袖口），flat_fn(s) 是前后压扁的比例。
    hang：布垂在胳膊下面多少（0 = 胳膊在正中，1 = 胳膊贴着袖子上沿）。
    up：「上沿」朝哪。不给就是袖轴在正面看的垂直方向。
    cut=(点, 朝外的法线)：袖口斜着切；不给就是垂直袖轴切。
    """

    def __init__(self, start, end, r_fn, flat_fn, hang=0.75, arm_r=0.034, cut=None, wall=0.012, cavity=0.085,
                 ripple=(0.0020, 50.0, 2.0), vfold=(0.0, 5.0), up=None, cut_round=0.003):
        self.a = np.asarray(start, dtype=np.float64)
        self.end = np.asarray(end, dtype=np.float64)
        ax = self.end - self.a
        self.L = float(np.sqrt((ax * ax).sum()))
        self.sd = ax / self.L
        if up is None:
            self.su = unit((-self.sd[1], self.sd[0], 0.0))
        else:  # up：胳膊贴着袖子的哪一边
            u0 = np.asarray(up, dtype=np.float64)
            self.su = unit(u0 - self.sd * float((u0 * self.sd).sum()))
        self.sw = np.cross(self.sd, self.su)
        self.r_fn, self.flat_fn = r_fn, flat_fn
        self.hang, self.arm_r = hang, arm_r
        self.cut_p = np.asarray(cut[0], dtype=np.float64) if cut else self.end
        self.cut_n = unit(cut[1]) if cut else self.sd
        self.wall, self.cavity, self.cut_round = wall, cavity, cut_round
        self.ripple, self.vfold = ripple, vfold

    def cut_between(self, inner, outer):
        """
        袖口斜着开。inner、outer 是袖口线上的两个点，各写成 (t, u)：t 沿袖子走了多远，u 朝 up 偏了多少。
        大袖就是：里沿在手腕附近，外沿一直垂下去。
        """
        (t0, u0), (t1, u1) = inner, outer
        nt, nu = -(u1 - u0), (t1 - t0)
        if nt < 0:
            nt, nu = -nt, -nu
        self.cut_n = unit(self.sd * nt + self.su * nu)
        self.cut_p = self.a + self.sd * t0 + self.su * u0
        return self

    def _local(self, p):
        px = np.abs(p[:, 0]) - self.a[0]
        py = p[:, 1] - self.a[1]
        pz = p[:, 2] - self.a[2]
        t = px * self.sd[0] + py * self.sd[1] + pz * self.sd[2]
        u = px * self.su[0] + py * self.su[1] + pz * self.su[2]
        w = px * self.sw[0] + py * self.sw[1] + pz * self.sw[2]
        c = (
            (np.abs(p[:, 0]) - self.cut_p[0]) * self.cut_n[0]
            + (p[:, 1] - self.cut_p[1]) * self.cut_n[1]
            + (p[:, 2] - self.cut_p[2]) * self.cut_n[2]
        )
        return t, u, w, c

    def _shape(self, s):
        r = self.r_fn(s)
        rw = r * self.flat_fn(s)
        uc = -(r - self.arm_r) * self.hang
        return r, rw, uc

    def outer(self, p):
        """返回 (到袖面的距离, 沿袖位置 t, 越过袖口多少 c)。"""
        t, u, w, c = self._local(p)
        s = np.clip(t / self.L, 0.0, 1.0)
        r, rw, uc = self._shape(s)
        tn = np.minimum(t, 0.0)
        q = np.sqrt(((u - uc) / r) ** 2 + (w / rw) ** 2 + (tn / r) ** 2)
        do = (q - 1.0) * rw
        th = np.arctan2(w, u - uc)
        amp, freq, twist = self.ripple
        if amp:
            do = do + amp * np.sin(t * freq + twist * th) * s
        vamp, vcnt = self.vfold
        if vamp:
            do = do + vamp * np.sin(vcnt * th + 0.7) * s
        return do, t, c

    def solid(self, p, inset=0.0, cut_shift=0.0):
        """实心的袖子（没掏洞）。要和衣身融成一体时用它，再自己减去 hollow。"""
        do, t, c = self.outer(p)
        return smax(do + inset, c - cut_shift, self.cut_round)

    def hollow(self, p, inset=0.0, cut_shift=0.0, wall=None, cavity=None):
        """袖口里面掏掉的那块。"""
        do, t, c = self.outer(p)
        wall = self.wall if wall is None else wall
        cavity = self.cavity if cavity is None else cavity
        return smax(do + inset + wall, -cavity - (c - cut_shift), 0.004)

    def sdf(self, p, inset=0.0, cut_shift=0.0, wall=None, cavity=None, depth=None):
        """
        袖子本体。里面再套一层（中衣的袖子）就用同一个 Sleeve：inset 往里收，cut_shift 让袖口多伸出来一点。
        depth 给了就只保留离袖口这么深的一段（里层反正看不见，省面）。
        """
        d = smax(self.solid(p, inset, cut_shift), -self.hollow(p, inset, cut_shift, wall, cavity), 0.003)
        if depth is not None:
            d = smax(d, -depth - (self.outer(p)[2] - cut_shift), 0.003)
        return d

    def band(self, p, c0, c1, out=0.003, inn=0.010, rnd=0.0008, k_shell=0.0, k_end=0.002):
        """袖口附近凸起的一圈边：c0~c1 是离袖口的距离（负数在袖子里面）。"""
        do, t, c = self.outer(p)
        if k_shell:
            d = smax(do - out, -(do + inn), k_shell)
        else:
            d = np.maximum(do - out, -(do + inn))
        d = smax(d, np.maximum(c - c1, c0 - c), k_end)
        return d - rnd

    def point(self, t, theta, lift=0.0):
        """袖面上的一点：t 是沿袖距离，theta 是绕袖角（0 在上沿）。"""
        s = float(np.clip(t / self.L, 0.0, 1.0))
        r, rw, uc = self._shape(np.array([s]))
        u = uc[0] + (r[0] + lift) * np.cos(theta)
        w = (rw[0] + lift) * np.sin(theta)
        return self.a + self.sd * t + self.su * u + self.sw * w


# ================================================================ 部件：手
class Hand:
    """
    +X 一侧的手。wrist 手腕，fd 手指方向，bd_hint 大拇指那一侧大致朝哪。
    scale 整体大小（1 = 小孩的手，约 8.5cm），girth 手指粗细，finger_len 手指长短，curl 手指弯多少（弧度）。
    forearm=(起点, 半径) 给了就连一截小臂。
    """

    def __init__(self, wrist, fd, bd_hint, scale=1.0, girth=1.0, curl=0.42, spread=1.0, forearm=None, finger_len=1.0):
        self.w = np.asarray(wrist, dtype=np.float64)
        self.fd = unit(fd)
        b0 = np.asarray(bd_hint, dtype=np.float64)
        self.bd = unit(b0 - self.fd * float((b0 * self.fd).sum()))
        self.nd = np.cross(self.fd, self.bd)
        self.s, self.g = scale, girth
        self.forearm = forearm
        s = scale
        self.fingers = []
        offs = (0.0188, 0.0063, -0.0062, -0.0185)
        angs = np.radians((12.0, 4.0, -4.0, -13.0)) * spread
        a_off = (0.048, 0.051, 0.050, 0.045)
        len1 = (0.017, 0.019, 0.018, 0.014)
        len2 = (0.014, 0.016, 0.015, 0.011)
        for bo, ang, ao, l1, l2 in zip(offs, angs, a_off, len1, len2):
            base = self.w + self.fd * ao * s + self.bd * bo * s
            d1 = unit(self.fd * np.cos(ang) + self.bd * np.sin(ang) + self.nd * (0.10 + 0.3 * max(curl - 0.42, 0)))
            mid = base + d1 * l1 * s * finger_len
            d2 = unit(d1 * np.cos(curl) + self.nd * np.sin(curl))
            tip = mid + d2 * l2 * s * finger_len
            self.fingers.append((base, mid, tip))
        self.th_a = self.w + self.fd * 0.020 * s + self.bd * 0.021 * s
        td = unit(self.fd * 0.60 + self.bd * 0.78 + self.nd * 0.22)
        self.th_b = self.th_a + td * 0.016 * s
        self.th_c = self.th_b + unit(td * 0.9 + self.fd * 0.4 + self.nd * 0.2) * 0.013 * s
        self.palm_c = self.w + self.fd * 0.030 * s

    def sdf(self, p):
        s, g = self.s, self.g
        if self.forearm:
            d = sd_cone(p, self.forearm[0], self.w, self.forearm[1], 0.0145 * s * g)
        else:
            d = sd_cone(p, self.w - self.fd * 0.02 * s, self.w, 0.0145 * s * g, 0.0145 * s * g)
        q = p - self.palm_c[None, :]
        loc = np.stack(
            [
                q[:, 0] * self.fd[0] + q[:, 1] * self.fd[1] + q[:, 2] * self.fd[2],
                q[:, 0] * self.bd[0] + q[:, 1] * self.bd[1] + q[:, 2] * self.bd[2],
                q[:, 0] * self.nd[0] + q[:, 1] * self.nd[1] + q[:, 2] * self.nd[2],
            ],
            1,
        )
        palm = sd_ellipsoid(loc, (0, 0, 0), (0.0275 * s, 0.0245 * s, 0.0108 * s * g))
        d = smin(d, palm, 0.008 * s)
        fingers = None
        for base, mid, tip in self.fingers:
            f1 = sd_cone(p, base - (mid - base) * 0.35, mid, 0.0068 * s * g, 0.0061 * s * g)
            f2 = sd_cone(p, mid, tip, 0.0061 * s * g, 0.0052 * s * g)
            f = smin(f1, f2, 0.002 * s)
            fingers = f if fingers is None else np.minimum(fingers, f)
        d = smin(d, fingers, 0.0045 * s)
        th = smin(
            sd_cone(p, self.th_a, self.th_b, 0.0080 * s * g, 0.0070 * s * g),
            sd_cone(p, self.th_b, self.th_c, 0.0070 * s * g, 0.0058 * s * g),
            0.002 * s,
        )
        return smin(d, th, 0.006 * s)


# ================================================================ 部件：画脸
class FacePainter:
    """
    在一张方贴图上画脸。window=(x0, x1, y0, y1) 是贴图盖住的模型范围（正面投影）。
    所有尺寸都用模型里的米，画出来自动抗锯齿。四周必须留成纯肤色。
    """

    def __init__(self, window, skin, size=1024):
        self.x0, self.x1, self.y0, self.y1 = window
        self.size = size
        xs = self.x0 + (np.arange(size) + 0.5) / size * (self.x1 - self.x0)
        ys = self.y1 - (np.arange(size) + 0.5) / size * (self.y1 - self.y0)
        self.X, self.Y = np.meshgrid(xs, ys)
        self.px = (self.x1 - self.x0) / size
        self.img = np.tile(rgb(skin), (size, size, 1))

    def aa(self, d):
        return np.clip(0.5 - d / self.px, 0.0, 1.0)

    def over(self, color, alpha):
        a = np.clip(alpha, 0, 1)[..., None]
        self.img = self.img * (1 - a) + rgb(color)[None, None, :] * a

    def blob(self, cx, cy, rx, ry, color, alpha):
        """一团柔和的颜色（腮红、眼影、阴影）。"""
        self.over(color, alpha * np.exp(-(((self.X - cx) / rx) ** 2 + ((self.Y - cy) / ry) ** 2)))

    def stroke(self, pts, widths, color, alpha=1.0):
        """沿一串点画一笔，widths 是每个点的半宽。"""
        pts = np.asarray(pts, dtype=np.float64)
        if np.isscalar(widths):
            widths = [widths] * len(pts)
        d = None
        for i in range(len(pts) - 1):
            ax, ay = pts[i]
            bx, by = pts[i + 1]
            pax, pay = self.X - ax, self.Y - ay
            bax, bay = bx - ax, by - ay
            h = np.clip((pax * bax + pay * bay) / (bax * bax + bay * bay + 1e-12), 0, 1)
            di = np.sqrt((pax - h * bax) ** 2 + (pay - h * bay) ** 2) - (widths[i] + (widths[i + 1] - widths[i]) * h)
            d = di if d is None else np.minimum(d, di)
        self.over(color, alpha * self.aa(d))

    def eye(self, side, cx, cy, a, b, tilt=0.06, upper=0.92, lower=1.0,
            iris_r=None, iris=(66, 40, 30), iris_glow=(136, 84, 52), iris_dx=-0.001, iris_dy=0.0,
            pupil=0.48, white=(253, 250, 247), lid_shadow=0.5,
            lash=(24, 17, 19), lash_w=0.0050, lash_out=0.0022, lash_taper=0.0, wing=0.0,
            low_line=0.6, crease=0.42, crease_gap=0.0090, shadow=None, catch=1.0):
        """
        一只眼睛。side: +1 是她的左眼。a / b 是半宽半高，tilt 是外眼角上挑（弧度）。
        iris_r 比 b 大时，瞳仁会被上下眼皮盖住一部分（细长眼就是这么来的）。
        lash_taper：上眼线往内眼角收细多少（0 不收，卡通大眼；0.7 左右是写实一点的眼线）。
        shadow=(颜色, 浓度) 是眼周的一圈淡影或眼影。
        """
        X, Y = self.X, self.Y
        ex = (X - side * cx) * side
        ey = Y - cy
        ca, sa = np.cos(tilt), np.sin(tilt)
        rx = ex * ca + ey * sa
        ry = -ex * sa + ey * ca
        bb = np.where(ry > 0, b * upper, b * lower)
        q = np.sqrt((rx / a) ** 2 + (ry / bb) ** 2)
        d_eye = (q - 1.0) * b
        m_eye = self.aa(d_eye)
        if shadow:
            self.over(shadow[0], shadow[1] * np.exp(-((rx / (a * 1.35)) ** 2 + ((ry - b * 0.3) / (b * 1.6 + 0.004)) ** 2) * 1.3) * (1 - m_eye))
        self.over(white, m_eye)
        self.over((168, 150, 156), lid_shadow * m_eye * smoothstep(b * 0.30, b * 0.95, ry))
        R = iris_r if iris_r else b * 0.88
        ix, iy = rx - iris_dx, ry - iris_dy
        ir = np.sqrt(ix * ix + iy * iy)
        m_iris = self.aa(ir - R) * m_eye
        self.over(iris, m_iris)
        glow = smoothstep(R * 0.98, R * 0.30, ir) * smoothstep(R * 0.22, -R * 0.75, iy)
        self.over(iris_glow, 0.62 * glow * m_iris)
        self.over((30, 18, 15), 0.92 * m_iris * smoothstep(R * 0.82, R, ir))
        self.over((26, 16, 14), 0.70 * m_iris * smoothstep(R * 0.17, R * 0.9, iy))
        self.over((12, 8, 8), self.aa(ir - R * pupil) * m_eye)
        if catch:
            hx, hy = ix - side * R * 0.32, iy - R * 0.37
            self.over((255, 255, 255), catch * self.aa(np.sqrt(hx * hx + hy * hy) - R * 0.245) * m_eye)
            hx2, hy2 = ix + side * R * 0.35, iy + R * 0.42
            self.over((255, 255, 255), 0.8 * catch * self.aa(np.sqrt(hx2 * hx2 + hy2 * hy2) - R * 0.115) * m_eye)
        # 上眼线：贴着上缘的月牙，外眼角厚一点
        lw = lash_w * (1.0 - lash_taper * smoothstep(a * 0.2, -a, rx))
        q2 = np.sqrt(((rx - lash_out) / (a + lash_out * 1.55)) ** 2 + ((ry - lw * 0.3) / (bb + lw)) ** 2)
        d_out = (q2 - 1.0) * b
        self.over(lash, self.aa(np.maximum(d_out, -d_eye)) * smoothstep(-b * 0.42, -b * 0.10, ry))
        if wing:
            w0 = (a * 0.86, b * upper * 0.42)
            w1 = (a + wing, b * upper * 0.42 + wing * 0.62)
            pax, pay = rx - w0[0], ry - w0[1]
            bax, bay = w1[0] - w0[0], w1[1] - w0[1]
            h = np.clip((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1)
            dw = np.sqrt((pax - h * bax) ** 2 + (pay - h * bay) ** 2) - (lash_w * 0.42 * (1 - h) + 0.0002)
            self.over(lash, self.aa(dw))
        if low_line:
            low = self.aa(np.abs(d_eye - 0.0004) - 0.00055) * smoothstep(b * 0.1, -b * 0.3, ry) * smoothstep(-a * 0.6, a * 0.2, rx)
            self.over((116, 66, 62), low_line * low)
        if crease:
            q3 = np.sqrt((rx / (a + 0.0034)) ** 2 + ((ry - 0.0012) / (bb + crease_gap)) ** 2)
            cr = self.aa(np.abs((q3 - 1.0) * b) - 0.00050) * smoothstep(b * 0.4, b * 0.75, ry) * smoothstep(a + 0.002, a - 0.006, np.abs(rx))
            self.over((204, 132, 116), crease * cr)

    def brow(self, side, x_in, x_out, y, arch=0.008, drop=0.005, thick=0.0038, taper=0.78, color=(36, 28, 30), peak=0.62, alpha=0.97,
             head=0.0, soft=1.0):
        """
        眉毛：x_in 眉头、x_out 眉尾（离脸中线的距离），arch 拱多高，drop 眉尾落多少。
        head > 0 时眉头也收细（占眉长的比例）；soft > 1 时边缘虚一点，像描出来的。
        """
        fx = self.X * side
        tb = (fx - x_in) / (x_out - x_in)
        tc = np.clip(tb, 0, 1)
        by = y + arch * np.sin(tc * np.pi * peak) - drop * tc ** 2.2
        th = thick * (1.0 - taper * tc ** 1.5) + 0.0004
        ends = smoothstep(-0.035, 0.035, tb) * smoothstep(1.03, 0.96, tb)
        if head > 0:
            th = th * (0.30 + 0.70 * smoothstep(0.0, head, tc))
            ends = smoothstep(-0.02, head * 0.6, tb) * smoothstep(1.03, 0.90, tb)
        cover = np.clip(0.5 - (np.abs(self.Y - by) - th) / (self.px * soft), 0.0, 1.0)
        self.over(color, alpha * cover * ends)

    def smile(self, y, half_w, lift=0.0062, line=(142, 56, 58), lip=(234, 126, 120), lip_alpha=0.55):
        """卡通的嘴：一条往上弯的线，下面一点唇色。"""
        X, Y = self.X, self.Y
        t = np.clip(X / half_w, -1.2, 1.2)
        my = y - 0.0030 + lift * t * t
        taper = np.clip(1.0 - (np.abs(X) / half_w) ** 3, 0.0, 1.0)
        self.blob(0, y - 0.0080, half_w * 0.61, 0.0042, lip, lip_alpha)
        self.blob(0, y + 0.0018, half_w * 0.58, 0.0026, lip, lip_alpha * 0.6)
        self.over(line, 0.96 * self.aa(np.abs(Y - my) - 0.00120 * taper - 0.0002) * (np.abs(X) < half_w * 1.02))

    def lips(self, y, half_w, upper_h=0.0042, lower_h=0.0052, color=(196, 84, 82), line=(120, 44, 48), bow=0.0012, corner=0.0006):
        """写实一点的嘴唇：上唇有唇峰，下唇饱满，中间一条唇线。y 是唇线高度。"""
        X, Y = self.X, self.Y
        t = np.clip(np.abs(X) / half_w, 0.0, 1.0)
        fall = np.sqrt(np.clip(1.0 - t ** 2.2, 0.0, 1.0))
        line_y = y + corner * (t ** 2) - 0.0004 * (1 - t)
        top = line_y + upper_h * fall * (1.0 - 0.30 * np.exp(-((X / (half_w * 0.16)) ** 2))) + bow * np.exp(-(((np.abs(X) - half_w * 0.26) / (half_w * 0.2)) ** 2))
        bot = line_y - lower_h * fall ** 0.8
        inside = (np.abs(X) < half_w)
        up = self.aa(np.maximum(Y - top, line_y - Y)) * inside
        lo = self.aa(np.maximum(bot - Y, Y - line_y)) * inside
        self.over(color, 0.92 * up)
        self.over(tuple(min(255, int(c * 1.06 + 8)) for c in color), 0.90 * lo)
        self.blob(0, line_y - lower_h * 0.45, half_w * 0.34, lower_h * 0.30, (255, 214, 208), 0.35)
        self.over(line, 0.85 * self.aa(np.abs(Y - line_y) - 0.00045) * smoothstep(1.0, 0.86, t))

    def image(self):
        out = (np.clip(self.img, 0, 1) * 255 + 0.5).astype(np.uint8)
        return Image.fromarray(out, "RGB")


# ================================================================ 取网格
def _grid(lo, hi, voxel):
    xs = np.arange(lo[0], hi[0] + voxel * 0.5, voxel)
    ys = np.arange(lo[1], hi[1] + voxel * 0.5, voxel)
    zs = np.arange(lo[2], hi[2] + voxel * 0.5, voxel)
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing="ij")
    return np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1), (len(xs), len(ys), len(zs))


def _eval(f, P, step=400_000):
    d = np.empty(len(P), dtype=np.float32)
    for i in range(0, len(P), step):
        d[i : i + step] = f(P[i : i + step])
    return d


def auto_bounds(f, world, coarse=0.012, mirror=False):
    """粗扫一遍，找出形体占的范围。mirror 的形体只看 +X 一侧。"""
    lo = np.asarray(world[0], dtype=np.float64).copy()
    hi = np.asarray(world[1], dtype=np.float64)
    if mirror:
        lo[0] = -coarse * 0.5
    P, _ = _grid(lo, hi, coarse)
    d = _eval(f, P)
    m = d < coarse * 0.9
    if not m.any():
        raise ValueError("粗扫没找到形体：太细，或者不在 world 范围里")
    pts = P[m]
    pad = coarse * 1.2
    return pts.min(0) - pad, pts.max(0) + pad


def extract(f, lo, hi, voxel):
    P, shape = _grid(lo, hi, voxel)
    vol = _eval(f, P).reshape(shape)
    edge = min(vol[0].min(), vol[-1].min(), vol[:, 0].min(), vol[:, -1].min(), vol[:, :, 0].min(), vol[:, :, -1].min())
    v, faces, _, _ = measure.marching_cubes(vol, 0.0, spacing=(voxel, voxel, voxel))
    v = v + np.asarray(lo, dtype=np.float64)[None, :]
    return v, faces.astype(np.int64), edge


def gradient(f, v, eps=0.0012):
    g = np.empty_like(v)
    for k in range(3):
        e = np.zeros(3)
        e[k] = eps
        g[:, k] = f(v + e) - f(v - e)
    return g / (2 * eps)


def build_part(name, f, lo, hi, voxel, tris, mirror=False, quiet_edge=False):
    """切网格 → 减面 → 把点吸回表面 → 用距离场的梯度当法线（所以面少也是圆的）。"""
    t0 = time.time()
    cells = float(np.prod((np.asarray(hi) - np.asarray(lo)) / voxel))
    if cells > 9e7:
        raise ValueError(f"{name}: 包围盒 {np.round(lo, 3)} ~ {np.round(hi, 3)} 按体素 {voxel} 要算 {cells / 1e6:.0f} 百万格，太大了。给它写 bounds，或者把体素调大。")
    v, faces, edge = extract(f, lo, hi, voxel)
    if edge < 0 and not quiet_edge:
        print(f"  !! {name}: 包围盒切到了形体（边上最小值 {edge:.4f}）")
    raw = len(faces)
    if fast_simplification is not None and tris and len(faces) > tris:
        ratio = 1.0 - tris / len(faces)
        v, faces = fast_simplification.simplify(v.astype(np.float32), faces.astype(np.int32), target_reduction=ratio)
        v = v.astype(np.float64)
        faces = faces.astype(np.int64)
    for _ in range(2):
        g = gradient(f, v)
        g2 = np.maximum((g * g).sum(1), 1e-6)
        stepv = np.clip(f(v) / g2, -voxel * 0.8, voxel * 0.8)
        v = v - g * stepv[:, None]
    a, b, c = v[faces[:, 0]], v[faces[:, 1]], v[faces[:, 2]]
    fn = np.cross(b - a, c - a)
    area = np.sqrt((fn * fn).sum(1))
    faces = faces[area > 1e-12]
    fn = fn[area > 1e-12]
    g = gradient(f, v)
    n = g / np.maximum(np.sqrt((g * g).sum(1)), 1e-9)[:, None]
    if (fn * n[faces].mean(1)).sum(1).mean() < 0:
        faces = faces[:, ::-1]
    if mirror:
        flip = np.array([-1.0, 1.0, 1.0])
        faces = np.vstack([faces, faces[:, ::-1] + len(v)])
        v = np.vstack([v, v * flip])
        n = np.vstack([n, n * flip])
    print(f"  {name:10s} {raw:7d} -> {len(faces):6d} 面  {time.time() - t0:.1f}s")
    return v, faces, n


# ================================================================ GLB
def write_glb(path, groups, texture_png=None, skin_emissive=(0.13, 0.10, 0.095)):
    """groups: [(名字, 粗糙度, v, n, faces, 线性色或 None, uv 或 None, 用贴图)]"""
    chunks, views, accessors = [], [], []
    cursor = 0

    def push_view(raw, target=None):
        nonlocal cursor
        pad = (4 - len(raw) % 4) % 4
        view = {"buffer": 0, "byteOffset": cursor, "byteLength": len(raw)}
        if target:
            view["target"] = target
        views.append(view)
        chunks.append(raw + b"\x00" * pad)
        cursor += len(raw) + pad
        return len(views) - 1

    def push_acc(arr, ctype, atype, target, normalized=False, minmax=False):
        acc = {"bufferView": push_view(np.ascontiguousarray(arr).tobytes(), target), "componentType": ctype, "count": int(len(arr)), "type": atype}
        if normalized:
            acc["normalized"] = True
        if minmax:
            acc["min"] = [float(x) for x in arr.min(0)]
            acc["max"] = [float(x) for x in arr.max(0)]
        accessors.append(acc)
        return len(accessors) - 1

    prims, materials = [], []
    for name, rough, v, n, faces, col, uv, textured in groups:
        attrs = {
            "POSITION": push_acc(v.astype(np.float32), 5126, "VEC3", 34962, minmax=True),
            "NORMAL": push_acc(n.astype(np.float32), 5126, "VEC3", 34962),
        }
        if col is not None:
            c8 = np.concatenate([np.clip(col, 0, 1), np.ones((len(col), 1))], 1)
            attrs["COLOR_0"] = push_acc((c8 * 255 + 0.5).astype(np.uint8), 5121, "VEC4", 34962, normalized=True)
        if uv is not None:
            attrs["TEXCOORD_0"] = push_acc(uv.astype(np.float32), 5126, "VEC2", 34962)
        if len(v) < 65535:
            idx = push_acc(faces.astype(np.uint16).reshape(-1), 5123, "SCALAR", 34963)
        else:
            idx = push_acc(faces.astype(np.uint32).reshape(-1), 5125, "SCALAR", 34963)
        pbr = {"metallicFactor": 0.0, "roughnessFactor": rough}
        mat = {"name": name, "pbrMetallicRoughness": pbr}
        if textured:
            # 自发光跟着贴图走：背光面不发灰，眼珠这些黑的地方还是黑的
            pbr["baseColorTexture"] = {"index": 0}
            mat["emissiveTexture"] = {"index": 0}
            mat["emissiveFactor"] = list(skin_emissive)
        materials.append(mat)
        prims.append({"attributes": attrs, "indices": idx, "material": len(materials) - 1, "mode": 4})

    gltf = {
        "asset": {"version": "2.0", "generator": "sculptkit"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": Path(path).stem}],
        "meshes": [{"primitives": prims}],
        "materials": materials,
    }
    if texture_png is not None:
        img_view = push_view(texture_png)
        gltf["textures"] = [{"sampler": 0, "source": 0}]
        gltf["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}]
        gltf["images"] = [{"bufferView": img_view, "mimeType": "image/png"}]
    gltf["buffers"] = [{"byteLength": cursor}]
    gltf["bufferViews"] = views
    gltf["accessors"] = accessors
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    binary = b"".join(chunks)
    total = 12 + 8 + len(js) + 8 + len(binary)
    out = struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<I4s", len(js), b"JSON") + js
    out += struct.pack("<I4s", len(binary), b"BIN\x00") + binary
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(out)
    return total


# ================================================================ 组装
class Sculpt:
    """
    一个角色。用法：
        sc = Sculpt()
        sc.add("robe", f_robe, (234, 153, 132), mat="cloth", voxel=0.0026, tris=6000)
        sc.add_skin("head", f_head, voxel=0.0026, tris=9000, face=True)
        sc.set_face(painter.image(), window, front_z=0.035)
        sc.build("public/models/cast/xxx.glb")
    颜色可以是一个 (r, g, b)，也可以是 p → [N,3] 的函数（0~1 的 sRGB）。
    不给 bounds 就自动算。
    """

    ROUGH = {"skin": 0.62, "cloth": 0.92, "silk": 0.78, "hair": 0.46, "leather": 0.62, "jade": 0.30}

    def __init__(self, world=((-0.7, -0.05, -0.5), (0.7, 2.0, 0.5))):
        self.world = world
        self.parts = []
        self.skin = []
        self.face = None
        self.rough = dict(self.ROUGH)

    def add(self, name, sdf, color, mat="cloth", voxel=0.0025, tris=4000, mirror=False, bounds=None):
        self.parts.append((name, sdf, color, mat, voxel, tris, mirror, bounds))

    def add_skin(self, name, sdf, voxel=0.0026, tris=4000, mirror=False, bounds=None, face=False, open_edge=False):
        self.skin.append((name, sdf, voxel, tris, mirror, bounds, face, open_edge))

    def set_face(self, image, window, front_z=0.035, min_nz=0.15):
        self.face = (image, window, front_z, min_nz)

    def _bounds(self, f, bounds, mirror):
        return bounds if bounds is not None else auto_bounds(f, self.world, mirror=mirror)

    def build(self, out, only=None):
        t_all = time.time()
        groups = {}
        for name, f, color, mat, voxel, tris, mirror, bounds in self.parts:
            if only and name not in only:
                continue
            lo, hi = self._bounds(f, bounds, mirror)
            v, faces, n = build_part(name, f, lo, hi, voxel, tris, mirror)
            col = srgb_to_linear(color(v) if callable(color) else np.tile(rgb(color), (len(v), 1)))
            g = groups.setdefault(mat, {"v": [], "n": [], "f": [], "c": [], "count": 0})
            g["v"].append(v)
            g["n"].append(n)
            g["c"].append(col)
            g["f"].append(faces + g["count"])
            g["count"] += len(v)

        sv, sn, sf, suv, count = [], [], [], [], 0
        corner = np.array([0.012, 0.012])
        for name, f, voxel, tris, mirror, bounds, face, open_edge in self.skin:
            if only and name not in only:
                continue
            lo, hi = self._bounds(f, bounds, mirror)
            v, faces, n = build_part(name, f, lo, hi, voxel, tris, mirror, quiet_edge=open_edge)
            if face and self.face:
                _, (x0, x1, y0, y1), front_z, min_nz = self.face
                uv = np.stack([(v[:, 0] - x0) / (x1 - x0), (y1 - v[:, 1]) / (y1 - y0)], 1)
                front = (v[faces][:, :, 2].min(1) > front_z) & (n[faces][:, :, 2].min(1) > min_nz)
                ff, fb = faces[front], faces[~front]
                # 不朝正面的那部分复制一份顶点，UV 指到贴图角上的纯肤色
                used = np.unique(fb)
                remap = -np.ones(len(v), dtype=np.int64)
                remap[used] = np.arange(len(used)) + len(v)
                v = np.vstack([v, v[used]])
                n = np.vstack([n, n[used]])
                uv = np.vstack([uv, np.tile(corner, (len(used), 1))])
                faces = np.vstack([ff, remap[fb]])
            else:
                uv = np.tile(corner, (len(v), 1))
            sv.append(v)
            sn.append(n)
            suv.append(uv)
            sf.append(faces + count)
            count += len(v)

        png = None
        if self.face:
            buf = io.BytesIO()
            self.face[0].save(buf, format="PNG", optimize=True)
            png = buf.getvalue()

        out_groups = []
        if sv:
            out_groups.append(("skin", self.rough["skin"], np.vstack(sv), np.vstack(sn), np.vstack(sf), None, np.vstack(suv), png is not None))
        for mat, g in groups.items():
            out_groups.append((mat, self.rough.get(mat, 0.9), np.vstack(g["v"]), np.vstack(g["n"]), np.vstack(g["f"]), np.vstack(g["c"]), None, False))

        size = write_glb(out, out_groups, png)
        allv = np.vstack([g[2] for g in out_groups])
        faces_n = sum(len(g[4]) for g in out_groups)
        print(f"写出 {out}  {size / 1e6:.2f} MB  {len(allv)} 点 {faces_n} 面  用时 {time.time() - t_all:.0f}s")
        print("包围盒", allv.min(0).round(3), allv.max(0).round(3))
        return allv
