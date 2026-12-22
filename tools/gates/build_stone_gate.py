"""按参考图还原石牌坊：须弥座、浅龛柱身、成片云纹枋、石雕鸱尾。正面朝 Blender -Y。"""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise
from mathutils.geometry import tessellate_polygon

ROOT = os.path.dirname(os.path.abspath(__file__))
MAPS = os.path.join(ROOT, "maps")
OUT = os.environ.get("GATE_OUT", "public/models/gates/stone-gate.glb")
PREVIEW = os.environ.get("GATE_PREVIEW", "/tmp/stone-gate-preview.png")
PREVIEW_DIR = os.environ.get("GATE_PREVIEW_DIR", "/tmp/stone-gate-views")
# 出入口会在多张图里重复出现。石块用 DETAIL，浮雕面和鸱尾用 CARVE，导出后再 Draco，目标大约 500KB。
DETAIL = float(os.environ.get("GATE_DETAIL", "0.16"))
CARVE = float(os.environ.get("GATE_CARVE", "0.32"))


def dens(n, floor, scale=None):
    return max(floor, int(round(n * (DETAIL if scale is None else scale))))

# 门洞留够人走，柱和枋按参考图的厚重比例。
OPEN = 1.52
PW = 0.68
PD = 0.54
CX = OPEN * 0.5 + PW * 0.5
BASE_W = 0.98
BASE_D = 0.94
LINTEL_W = CX * 2.0 + PW + 0.22
LINTEL_D = 0.78
CHI_THICK = 0.46
Z_BASE = 0.94
Z_SHAFT0 = 0.94
Z_BAND = 2.22
Z_CAP = 2.50
Z_LINTEL0 = 2.64
Z_LINTEL1 = 3.30
Z_CHI0 = 3.26
Z_CHI1 = 3.80


def mix(a, b, t):
    t = 0.0 if t < 0.0 else 1.0 if t > 1.0 else t
    return tuple(a[i] * (1.0 - t) + b[i] * t for i in range(3))


def rgb(h):
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def fbm(p, octaves=5):
    total = 0.0
    amp = 0.5
    freq = 1.0
    for _ in range(octaves):
        total += noise.noise(p * freq) * amp
        freq *= 2.07
        amp *= 0.5
    return total


def chaikin(pts, rounds=3):
    for _ in range(rounds):
        nxt = []
        n = len(pts)
        for i in range(n):
            p = pts[i]
            q = pts[(i + 1) % n]
            nxt.append((0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]))
            nxt.append((0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]))
        pts = nxt
    return pts


def trace_mask(arr):
    m = arr[:, :, 0] > 0.45 if arr.ndim == 3 else arr > 0.45
    h, w = m.shape
    ys, xs = np.where(m)
    if len(xs) == 0:
        return []
    start = None
    for y in range(h):
        for x in range(w):
            if m[y, x] and (x == 0 or y == 0 or not m[y, x - 1] or not m[y - 1, x]):
                start = (x, y)
                break
        if start:
            break
    if start is None:
        start = (int(xs[0]), int(ys[0]))
    nbrs = [(-1, 0), (-1, -1), (0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1)]
    contour = []
    x, y = start
    prev = 0
    for _ in range(w * h * 2):
        contour.append((x, y))
        found = False
        for k in range(8):
            idx = (prev + k) % 8
            dx, dy = nbrs[idx]
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and m[ny, nx]:
                x, y = nx, ny
                prev = (idx + 6) % 8
                found = True
                break
        if not found:
            break
        if (x, y) == start and len(contour) > 8:
            break
    step = max(1, len(contour) // 220)
    slim = contour[::step]
    if len(slim) > 3 and slim[0] != slim[-1]:
        slim.append(slim[0])
    return slim[:-1] if len(slim) > 3 else slim


def load_png(name):
    path = os.path.join(MAPS, name)
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    ch = img.channels
    pix = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, ch)
    arr = pix[::-1].copy()
    bpy.data.images.remove(img)
    return arr


class Maps:
    def __init__(self):
        self.cache = {}

    def get(self, name):
        if name not in self.cache:
            self.cache[name] = load_png(name)
        return self.cache[name]

    def sample(self, name, u, v, nearest=False):
        arr = self.get(name)
        h, w = arr.shape[:2]
        u = clamp(u)
        v = clamp(v)
        x = u * (w - 1)
        y = (1.0 - v) * (h - 1)
        if nearest:
            return arr[int(round(y)), int(round(x))]
        x0, y0 = int(math.floor(x)), int(math.floor(y))
        x1, y1 = min(w - 1, x0 + 1), min(h - 1, y0 + 1)
        fx, fy = x - x0, y - y0
        a = arr[y0, x0] * (1 - fx) + arr[y0, x1] * fx
        b = arr[y1, x0] * (1 - fx) + arr[y1, x1] * fx
        return a * (1 - fy) + b * fy

    def height(self, name, u, v):
        s = self.sample(name, u, v)
        return float(s[0] if np.ndim(s) else s)

    def mask(self, name, u, v):
        return self.height(name, u, v) > 0.45

    def color(self, name, u, v):
        s = self.sample(name, u, v)
        if np.ndim(s) == 0:
            g = float(s)
            return (g, g, g)
        return (float(s[0]), float(s[1]), float(s[2]))


class Gate:
    def __init__(self, maps):
        self.bm = bmesh.new()
        self.maps = maps
        self.slabs = []

    def stone(self, cx, cy, cz, sx, sy, sz, cuts=8, grain=0.016, chip=0.028, wear=0.012):
        cuts = dens(cuts, 3)
        geom = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = list(geom["verts"])
        for v in verts:
            v.co = Vector((cx + v.co.x * sx, cy + v.co.y * sy, cz + v.co.z * sz))
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.subdivide_edges(self.bm, edges=edges, cuts=cuts, use_grid_fill=True)
        hx, hy, hz = sx * 0.52, sy * 0.52, sz * 0.52
        fresh = [
            v
            for v in self.bm.verts
            if abs(v.co.x - cx) <= hx and abs(v.co.y - cy) <= hy and abs(v.co.z - cz) <= hz
        ]
        self.bm.normal_update()
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        for v in fresh:
            nrm = v.normal.copy()
            if nrm.length < 1e-6:
                continue
            nrm.normalize()
            p = v.co.copy()
            undulate = fbm(p * 2.4)
            pit = fbm(p * 8.4 + Vector((1.7, 0.3, 2.1)))
            grit = fbm(p * 26.0 + Vector((0.4, 2.8, 1.1)))
            v.co += nrm * (undulate * grain + pit * wear + grit * grain * 0.55)
            ax = abs(p.x - cx) / max(hx, 1e-4)
            ay = abs(p.y - cy) / max(hy, 1e-4)
            az = abs(p.z - cz) / max(hz, 1e-4)
            chip_n = fbm(p * 2.0 + Vector((4.2, 1.1, 0.6)))
            if ax > 0.78 and ay > 0.78 and az > 0.78 and chip_n > -0.08:
                v.co -= nrm * chip * (0.85 + 0.55 * max(chip_n, 0.0))
            elif ((ax > 0.86 and ay > 0.86) or (ax > 0.86 and az > 0.86) or (ay > 0.86 and az > 0.86)) and chip_n > 0.05:
                v.co -= nrm * chip * 0.62

    def photo_slab(
        self,
        cx,
        y_face,
        cz,
        sx,
        sz,
        thick,
        cols,
        rows,
        height_name,
        color_name,
        mask_name,
        amp,
        outward=-1.0,
        axis="y",
        u0=0.0,
        u1=1.0,
        v0=0.0,
        v1=1.0,
        scale=None,
    ):
        """把参考图高度贴到一块石面上。axis='y' 正面，axis='x' 侧面。"""
        use = CARVE if scale is None else scale
        cols = dens(cols, 12, use)
        rows = dens(rows, 10, use)
        front, back = [], []
        for j in range(rows + 1):
            frow, brow = [], []
            v = j / rows
            z = cz - sz * 0.5 + sz * v
            for i in range(cols + 1):
                u = i / cols
                su = u0 + (u1 - u0) * u
                sv = v0 + (v1 - v0) * v
                if axis == "y":
                    x = cx - sx * 0.5 + sx * u
                    yb = y_face - outward * thick
                else:
                    x = y_face
                    y = cx - sx * 0.5 + sx * u
                h = 0.0
                if mask_name is None or self.maps.mask(mask_name, su, sv):
                    h = self.maps.height(height_name, su, sv) * amp
                grit = fbm(Vector((cx + u * 3.1, 0.2, z)) * 18.0) * 0.0016
                h = max(0.0, h + grit)
                edge = min(u, 1.0 - u, v, 1.0 - v)
                if edge < 0.008:
                    h *= edge / 0.008
                if axis == "y":
                    frow.append(self.bm.verts.new((x, y_face + outward * h, z)))
                    brow.append(self.bm.verts.new((x, yb, z)))
                else:
                    frow.append(self.bm.verts.new((y_face + outward * h, y, z)))
                    brow.append(self.bm.verts.new((y_face - outward * thick, y, z)))
            front.append(frow)
            back.append(brow)
        for j in range(rows):
            for i in range(cols):
                if (axis == "y" and outward < 0) or (axis == "x" and outward > 0):
                    self.bm.faces.new((front[j][i], front[j][i + 1], front[j + 1][i + 1], front[j + 1][i]))
                    self.bm.faces.new((back[j][i], back[j + 1][i], back[j + 1][i + 1], back[j][i + 1]))
                else:
                    self.bm.faces.new((front[j][i], front[j + 1][i], front[j + 1][i + 1], front[j][i + 1]))
                    self.bm.faces.new((back[j][i], back[j][i + 1], back[j + 1][i + 1], back[j + 1][i]))
        for i in range(cols):
            self.bm.faces.new((front[0][i], back[0][i], back[0][i + 1], front[0][i + 1]))
            self.bm.faces.new((front[rows][i + 1], back[rows][i + 1], back[rows][i], front[rows][i]))
        for j in range(rows):
            self.bm.faces.new((front[j][0], front[j + 1][0], back[j + 1][0], back[j][0]))
            self.bm.faces.new((front[j + 1][cols], front[j][cols], back[j][cols], back[j + 1][cols]))
        self.slabs.append(
            {
                "axis": axis,
                "cx": cx,
                "face": y_face,
                "cz": cz,
                "sx": sx,
                "sz": sz,
                "outward": outward,
                "color": color_name,
                "mask": mask_name,
                "u0": u0,
                "u1": u1,
                "v0": v0,
                "v1": v1,
            }
        )

    def carve_x_face(
        self,
        x_face,
        outward,
        y0,
        y1,
        z0,
        z1,
        height_name,
        color_name,
        amp,
        v0=0.0,
        v1=1.0,
        tol=0.04,
    ):
        """把侧面高度刻进已有石面上，不再另贴一块会露边的板。"""
        self.bm.normal_update()
        span_y = max(y1 - y0, 1e-6)
        span_z = max(z1 - z0, 1e-6)
        for vert in self.bm.verts:
            if abs(vert.co.x - x_face) > tol:
                continue
            if vert.co.y < y0 - 0.012 or vert.co.y > y1 + 0.012:
                continue
            if vert.co.z < z0 - 0.012 or vert.co.z > z1 + 0.012:
                continue
            if vert.normal.x * outward < 0.12:
                continue
            u = clamp((vert.co.y - y0) / span_y)
            vv = v0 + (v1 - v0) * clamp((vert.co.z - z0) / span_z)
            h = self.maps.height(height_name, u, vv) * amp
            h += fbm(vert.co * 15.0) * 0.0014
            vert.co.x += outward * max(0.0, h)
        self.slabs.append(
            {
                "axis": "x",
                "cx": (y0 + y1) * 0.5,
                "face": x_face,
                "cz": (z0 + z1) * 0.5,
                "sx": span_y,
                "sz": span_z,
                "outward": outward,
                "color": color_name,
                "mask": None,
                "u0": 0.0,
                "u1": 1.0,
                "v0": v0,
                "v1": v1,
            }
        )

    def solid_mask(self, mask_at, x0, x1, z0, z1, y0, y1, nx, nz, carve):
        xs = [x0 + (x1 - x0) * i / nx for i in range(nx + 1)]
        zs = [z0 + (z1 - z0) * j / nz for j in range(nz + 1)]
        inside = [[mask_at(xs[i], zs[j]) for i in range(nx + 1)] for j in range(nz + 1)]
        front = {}
        back = {}
        for j in range(nz + 1):
            for i in range(nx + 1):
                if not inside[j][i]:
                    continue
                h = carve(xs[i], zs[j])
                front[(i, j)] = self.bm.verts.new((xs[i], y0 - h, zs[j]))
                back[(i, j)] = self.bm.verts.new((xs[i], y1 + h * 0.12, zs[j]))

        def cell_on(i, j):
            return (
                inside[j][i]
                and inside[j][i + 1]
                and inside[j + 1][i]
                and inside[j + 1][i + 1]
            )

        for j in range(nz):
            for i in range(nx):
                if not cell_on(i, j):
                    continue
                self.bm.faces.new((front[(i, j)], front[(i + 1, j)], front[(i + 1, j + 1)], front[(i, j + 1)]))
                self.bm.faces.new((back[(i, j)], back[(i, j + 1)], back[(i + 1, j + 1)], back[(i + 1, j)]))
                if i == 0 or not cell_on(i - 1, j):
                    self.bm.faces.new((front[(i, j)], front[(i, j + 1)], back[(i, j + 1)], back[(i, j)]))
                if i == nx - 1 or not cell_on(i + 1, j):
                    self.bm.faces.new((front[(i + 1, j + 1)], front[(i + 1, j)], back[(i + 1, j)], back[(i + 1, j + 1)]))
                if j == 0 or not cell_on(i, j - 1):
                    self.bm.faces.new((front[(i + 1, j)], front[(i, j)], back[(i, j)], back[(i + 1, j)]))
                if j == nz - 1 or not cell_on(i, j + 1):
                    self.bm.faces.new((front[(i, j + 1)], front[(i + 1, j + 1)], back[(i + 1, j + 1)], back[(i, j + 1)]))

    def chiwen(self, x_center, sil_name, height_name, color_name, mask_name, flip=1.0):
        thick = CHI_THICK
        y0, y1 = -thick * 0.5, thick * 0.5
        width = 0.62
        height = Z_CHI1 - Z_CHI0
        x0 = x_center - width * 0.5
        z0 = Z_CHI0
        nx, nz = dens(132, 36, CARVE), dens(116, 32, CARVE)

        def mask_at(x, z):
            u = clamp((x - x0) / width)
            v = clamp((z - z0) / height)
            return self.maps.height(sil_name, u, v) > 0.42

        def carve(x, z):
            u = clamp((x - x0) / width)
            v = clamp((z - z0) / height)
            sil = self.maps.height(sil_name, u, v)
            if sil <= 0.42:
                return 0.0
            h = self.maps.height(height_name, u, v) * 0.078
            h += fbm(Vector((x, 0.2, z)) * 13.0) * 0.0014
            edge = clamp((sil - 0.42) / 0.22)
            return max(0.0, h * edge)

        before = set(self.bm.verts)
        self.solid_mask(mask_at, x0, x0 + width, z0, z0 + height, y0, y1, nx, nz, carve)
        fresh = [v for v in self.bm.verts if v not in before]
        self.bm.normal_update()
        outer = 1.0 if x_center >= 0.0 else -1.0
        # 侧面是有厚度的石壁，按参考图侧面把云纹刻进去。
        for v in fresh:
            edge_x = x0 + width if outer > 0 else x0
            if abs(v.co.x - edge_x) > 0.08 and v.normal.x * outer < 0.35:
                continue
            if abs(v.co.x - edge_x) > 0.12:
                continue
            u = clamp((v.co.y - y0) / max(thick, 1e-6))
            vv = clamp((v.co.z - z0) / max(height, 1e-6))
            h = self.maps.height("side_chiwen_height.png", u, clamp(0.06 + vv * 0.82)) * 0.070
            h += fbm(Vector((v.co.x, v.co.y, v.co.z)) * 16.0) * 0.0016
            v.co.x += outer * max(0.0, h)
        self.slabs.append(
            {
                "axis": "y",
                "cx": x_center,
                "face": y0,
                "cz": z0 + height * 0.5,
                "sx": width,
                "sz": height,
                "outward": -1.0,
                "color": color_name,
                "mask": sil_name,
            }
        )
        self.slabs.append(
            {
                "axis": "y",
                "cx": x_center,
                "face": y1,
                "cz": z0 + height * 0.5,
                "sx": width,
                "sz": height,
                "outward": 1.0,
                "color": color_name,
                "mask": sil_name,
            }
        )
        self.slabs.append(
            {
                "axis": "x",
                "cx": 0.0,
                "face": x_center + outer * width * 0.48,
                "cz": z0 + height * 0.5,
                "sx": thick,
                "sz": height,
                "outward": outer,
                "color": "side_chiwen_color.png",
                "mask": None,
            }
        )
        self.stone(
            x_center,
            0.0,
            Z_CHI0 + 0.02,
            width * 0.78,
            thick * 0.92,
            0.06,
            cuts=5,
            grain=0.012,
            chip=0.016,
            wear=0.008,
        )

    def finish(self):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=0.0002)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        chi = [f for f in self.bm.faces if f.calc_center_median().z > 3.28]
        if chi:
            zs = [f.calc_center_median().z for f in chi]
            xs = [f.calc_center_median().x for f in chi]
            print("chiwen faces", len(chi), "z", min(zs), max(zs), "x", min(xs), max(xs))
            side_n = sum(1 for f in chi if abs(f.normal.x) > 0.2)
            print("chiwen side faces", side_n)
        col = self.bm.loops.layers.color.new("Color")
        for f in self.bm.faces:
            f.smooth = True
            for loop in f.loops:
                loop[col] = (*self.color(loop.vert.co, f.normal), 1.0)
        mesh = bpy.data.meshes.new("gate")
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new("gate", mesh)
        bpy.context.scene.collection.objects.link(obj)
        try:
            mesh.set_sharp_from_angle(angle=math.radians(38))
        except Exception:
            pass
        return obj

    def sample_slab_color(self, p, normal):
        best = None
        best_d = 1e9
        for s in self.slabs:
            if s["axis"] == "y":
                if s["outward"] < 0 and normal.y > -0.22:
                    continue
                if s["outward"] > 0 and normal.y < 0.22:
                    continue
                u = (p.x - (s["cx"] - s["sx"] * 0.5)) / max(s["sx"], 1e-6)
                v = (p.z - (s["cz"] - s["sz"] * 0.5)) / max(s["sz"], 1e-6)
                d = abs(p.y - s["face"])
            else:
                if s["outward"] > 0 and normal.x < 0.22:
                    continue
                if s["outward"] < 0 and normal.x > -0.22:
                    continue
                u = (p.y - (s["cx"] - s["sx"] * 0.5)) / max(s["sx"], 1e-6)
                v = (p.z - (s["cz"] - s["sz"] * 0.5)) / max(s["sz"], 1e-6)
                d = abs(p.x - s["face"])
            if u < -0.02 or u > 1.02 or v < -0.02 or v > 1.02:
                continue
            su = s.get("u0", 0.0) + (s.get("u1", 1.0) - s.get("u0", 0.0)) * clamp(u)
            sv = s.get("v0", 0.0) + (s.get("v1", 1.0) - s.get("v0", 0.0)) * clamp(v)
            limit = 0.16 if s["axis"] == "x" else (0.18 if s["sz"] > 0.7 else 0.14)
            if d < best_d and d < limit:
                if s["mask"] and not self.maps.mask(s["mask"], su, sv):
                    continue
                best = (s, su, sv)
                best_d = d
        if not best:
            return None
        s, u, v = best
        c = self.maps.color(s["color"], u, v)
        return tuple(clamp(ch) for ch in c)

    def color(self, p, normal):
        photo = self.sample_slab_color(p, normal)
        if p.z > 3.24:
            side = -1.0 if p.x < 0 else 1.0
            cx = side * (CX - 0.02)
            u = (p.x - (cx - 0.31)) / 0.62
            v = (p.z - Z_CHI0) / max(Z_CHI1 - Z_CHI0, 1e-6)
            name = "chiwen_l" if side < 0 else "chiwen_r"
            in_chiwen = p.z >= Z_CHI0 - 0.01 and abs(p.x - cx) <= 0.40 and abs(p.y) <= CHI_THICK * 0.72
            if in_chiwen and abs(normal.x) >= abs(normal.y) and abs(normal.x) > 0.22:
                su = clamp((p.y + CHI_THICK * 0.5) / max(CHI_THICK, 1e-6))
                photo = self.maps.color("side_chiwen_color.png", su, clamp(0.06 + clamp(v) * 0.82))
            elif in_chiwen and 0.0 <= u <= 1.0 and 0.0 <= v <= 1.0 and self.maps.height(f"{name}_sil.png", u, v) > 0.30:
                photo = self.maps.color(f"{name}_color.png", u, v)
        n = fbm(p * 2.8) * 0.5 + 0.5
        grain = fbm(p * 20.0)
        pit = fbm(p * 9.5 + Vector((2.2, 0.7, 1.4)))
        speckle = fbm(p * 42.0 + Vector((3.1, 1.4, 0.8)))
        c = mix(rgb("5c5850"), rgb("8d877c"), n)
        c = tuple(max(0.0, min(1.0, ch * (0.86 + grain * 0.18 + speckle * 0.10))) for ch in c)
        if pit < -0.08:
            c = mix(c, rgb("3a3732"), 0.42)
        if photo:
            c = mix(photo, c, 0.05)
            c = tuple(clamp(ch * 0.96) for ch in c)
        moss_n = fbm(p * 1.8 + Vector((1.4, 0.2, 2.2))) * 0.5 + 0.5
        moss = 0.0
        if normal.z > 0.48:
            moss = 0.16 + 0.28 * moss_n
        if p.z > 3.16 and moss_n > 0.46:
            moss = max(moss, 0.22)
        if 3.18 < p.z < 3.34 and normal.z > 0.25:
            moss = max(moss, 0.14 + 0.18 * moss_n)
        if pit < -0.05 and moss_n > 0.50:
            moss = max(moss, 0.24)
        if photo:
            moss *= 0.38
        c = mix(c, rgb("3d542c"), min(0.58, moss))
        if p.z < 0.16:
            c = mix(c, rgb("454038"), 0.30)
        return c


def pillar(g, x, side):
    g.stone(x, 0.0, 0.07, BASE_W * 0.96, BASE_D * 0.96, 0.14, cuts=14, grain=0.024, chip=0.042, wear=0.016)
    g.stone(x, 0.0, 0.20, BASE_W * 0.82, BASE_D * 0.84, 0.13, cuts=12, grain=0.02, chip=0.034, wear=0.014)
    g.stone(x, 0.0, 0.34, BASE_W * 0.70, BASE_D * 0.74, 0.14, cuts=12, grain=0.018, chip=0.03, wear=0.014)
    g.stone(x, 0.0, 0.50, BASE_W * 0.80, BASE_D * 0.82, 0.16, cuts=12, grain=0.018, chip=0.03, wear=0.013)
    g.stone(x, 0.0, 0.78, PW * 0.96, PD * 0.96, 0.40, cuts=12, grain=0.018, chip=0.024, wear=0.013)
    g.stone(x, 0.0, 1.58, PW * 0.98, PD * 0.98, 1.28, cuts=18, grain=0.02, chip=0.022, wear=0.015)
    g.stone(x, 0.0, Z_BAND, PW + 0.10, PD + 0.10, 0.20, cuts=12, grain=0.015, chip=0.02, wear=0.011)
    g.stone(x, 0.0, 2.40, PW * 0.96, PD * 0.96, 0.22, cuts=10, grain=0.014, chip=0.016, wear=0.011)
    g.stone(x, 0.0, Z_CAP, PW + 0.12, PD + 0.12, 0.18, cuts=12, grain=0.015, chip=0.02, wear=0.011)
    g.stone(x, 0.0, 2.60, PW + 0.04, PD + 0.04, 0.10, cuts=10, grain=0.013, chip=0.016, wear=0.01)

    front = "pillar_l" if side < 0 else "pillar_r"
    base = "base_l" if side < 0 else "base_r"
    shaft_z = (Z_SHAFT0 + Z_LINTEL0) * 0.5
    shaft_h = Z_LINTEL0 - Z_SHAFT0 + 0.04
    g.photo_slab(
        x, -PD * 0.5 - 0.004, shaft_z, PW + 0.06, shaft_h, 0.05, 100, 196,
        f"{front}_height.png", f"{front}_color.png", f"{front}_mask.png", 0.074, -1.0,
    )
    g.photo_slab(
        x, PD * 0.5 + 0.004, shaft_z, PW + 0.06, shaft_h, 0.045, 84, 180,
        "back_pillar_height.png", "back_pillar_color.png", "back_pillar_mask.png", 0.055, 1.0,
        scale=DETAIL,
    )
    g.photo_slab(
        x, -BASE_D * 0.5 - 0.004, 0.47, BASE_W * 0.90, 0.92, 0.05, 120, 108,
        f"{base}_height.png", f"{base}_color.png", f"{base}_mask.png", 0.066, -1.0,
    )
    g.photo_slab(
        x, BASE_D * 0.5 + 0.004, 0.47, BASE_W * 0.96, 0.90, 0.04, 90, 80,
        "back_base_height.png", "back_base_color.png", "back_base_mask.png", 0.042, 1.0,
        scale=DETAIL,
    )
    outward = -1.0 if side < 0 else 1.0
    inner = -outward
    shaft_half = PW * 0.49
    band_half = (PW + 0.10) * 0.5
    cap_half = (PW + 0.12) * 0.5
    shaft_z = (Z_SHAFT0 + Z_LINTEL0) * 0.5
    shaft_h = Z_LINTEL0 - Z_SHAFT0
    g.photo_slab(
        0.0, x + outward * (shaft_half + 0.001), shaft_z, PD * 0.94, shaft_h * 0.98, 0.012, 96, 200,
        "side_pillar_height.png", "side_pillar_color.png", None, 0.050, outward, axis="x",
    )
    g.photo_slab(
        0.0, x + inner * (shaft_half + 0.001), shaft_z, PD * 0.92, shaft_h * 0.98, 0.010, 72, 160,
        "side_pillar_height.png", "side_pillar_color.png", None, 0.028, inner, axis="x",
        scale=DETAIL,
    )
    for z, half_x, half_y, zh in (
        (0.07, BASE_W * 0.48, BASE_D * 0.48, 0.15),
        (0.20, BASE_W * 0.41, BASE_D * 0.42, 0.14),
        (0.34, BASE_W * 0.35, BASE_D * 0.37, 0.15),
        (0.50, BASE_W * 0.40, BASE_D * 0.41, 0.17),
        (0.78, PW * 0.48, PD * 0.48, 0.40),
    ):
        v0 = clamp((z - zh * 0.5) / 0.94)
        v1 = clamp((z + zh * 0.5) / 0.94)
        g.photo_slab(
            0.0, x + outward * (half_x + 0.002), z, half_y * 2.00, zh * 0.94, 0.008, 80, 32,
            "side_base_height.png", "side_base_color.png", None, 0.040, outward, axis="x",
            v0=v0, v1=v1,
        )
        g.photo_slab(
            0.0, x + inner * (half_x + 0.001), z, half_y * 1.98, zh * 0.90, 0.008, 56, 24,
            "side_base_height.png", "side_base_color.png", None, 0.022, inner, axis="x",
            v0=v0, v1=v1, scale=DETAIL,
        )
    g.photo_slab(
        0.0, x + outward * (cap_half + 0.001), Z_CAP, (PD + 0.12) * 0.98, 0.16, 0.010, 56, 28,
        "side_capital_height.png", "side_capital_color.png", None, 0.032, outward, axis="x",
    )
    g.photo_slab(
        0.0, x + outward * (band_half + 0.001), Z_BAND, (PD + 0.10) * 0.98, 0.18, 0.010, 60, 30,
        "side_band_height.png", "side_band_color.png", None, 0.034, outward, axis="x",
    )
    g.photo_slab(
        0.0, x + inner * (cap_half + 0.001), Z_CAP, (PD + 0.10) * 0.92, 0.16, 0.008, 40, 20,
        "side_capital_height.png", "side_capital_color.png", None, 0.020, inner, axis="x",
        scale=DETAIL,
    )
    g.photo_slab(
        0.0, x + inner * (band_half + 0.001), Z_BAND, (PD + 0.08) * 0.92, 0.18, 0.008, 40, 20,
        "side_band_height.png", "side_band_color.png", None, 0.020, inner, axis="x",
        scale=DETAIL,
    )


def lintel(g):
    # 侧面按参考图做成叠涩：下枋、云纹枋、束腰、上枋、风化顶。
    g.stone(0.0, 0.0, 2.70, LINTEL_W - 0.16, LINTEL_D * 0.90, 0.14, cuts=16, grain=0.014, chip=0.02, wear=0.01)
    g.stone(0.0, 0.0, 2.90, LINTEL_W - 0.10, LINTEL_D * 0.98, 0.28, cuts=16, grain=0.016, chip=0.022, wear=0.012)
    g.stone(0.0, 0.0, 3.08, LINTEL_W - 0.20, LINTEL_D * 0.86, 0.10, cuts=14, grain=0.014, chip=0.018, wear=0.01)
    g.stone(0.0, 0.0, 3.20, LINTEL_W - 0.06, LINTEL_D * 0.96, 0.14, cuts=16, grain=0.016, chip=0.022, wear=0.012)
    g.stone(0.0, 0.0, 3.30, LINTEL_W + 0.02, LINTEL_D + 0.04, 0.12, cuts=18, grain=0.028, chip=0.044, wear=0.02)
    for v in g.bm.verts:
        if v.co.z > 3.32 and abs(v.co.x) < LINTEL_W * 0.52:
            n = fbm(v.co * 3.4)
            v.co.z += n * 0.014
            if abs(v.co.x) > LINTEL_W * 0.42 and n > 0.1:
                v.co.z -= 0.02
    for x, flip in ((-CX - 0.02, -1.0), (CX + 0.02, 1.0)):
        g.stone(x, -0.01, 2.96, 0.30, LINTEL_D + 0.02, 0.58, cuts=9, grain=0.015, chip=0.022, wear=0.011)
    g.photo_slab(
        0.0, -LINTEL_D * 0.5 - 0.006, 2.98, LINTEL_W - 0.06, 0.70, 0.06, 250, 84,
        "lintel_full_height.png", "lintel_full_color.png", "lintel_full_mask.png", 0.072, -1.0,
    )
    g.photo_slab(
        0.0, LINTEL_D * 0.5 + 0.005, 2.97, LINTEL_W - 0.08, 0.62, 0.045, 200, 64,
        "back_lintel_height.png", "back_lintel_color.png", "back_lintel_mask.png", 0.034, 1.0,
        scale=DETAIL,
    )
    end_half = LINTEL_W * 0.5
    for side in (-1.0, 1.0):
        g.photo_slab(
            0.0, side * (end_half - 0.004), 2.99, LINTEL_D * 0.94, 0.66, 0.008, 120, 96,
            "side_lintel_height.png", "side_lintel_color.png", None, 0.050, side, axis="x",
        )


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    maps = Maps()
    g = Gate(maps)
    pillar(g, -CX, -1.0)
    pillar(g, CX, 1.0)
    lintel(g)
    g.chiwen(-CX + 0.02, "chiwen_l_sil.png", "chiwen_l_height.png", "chiwen_l_color.png", "chiwen_l_mask.png", -1.0)
    g.chiwen(CX - 0.02, "chiwen_r_sil.png", "chiwen_r_height.png", "chiwen_r_color.png", "chiwen_r_mask.png", 1.0)
    obj = g.finish()
    z0 = min(v.co.z for v in obj.data.vertices)
    for v in obj.data.vertices:
        v.co.z -= z0
    scale = 3.8 / max(v.co.z for v in obj.data.vertices)
    for v in obj.data.vertices:
        v.co *= scale
    print("faces", len(obj.data.polygons), "verts", len(obj.data.vertices))
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    print("bounds", min(xs), max(xs), min(ys), max(ys), min(zs), max(zs))
    print("opening", OPEN, "pillar", CX)
    return obj


def _color_span(attr):
    data = attr.data
    if not data:
        return 0.0
    step = max(1, len(data) // 400)
    cols = [data[i].color[:3] for i in range(0, len(data), step)]
    span = 0.0
    for k in range(3):
        vals = [c[k] for c in cols]
        span += max(vals) - min(vals)
    return span


def _keep_painted_color(mesh):
    attrs = list(mesh.color_attributes)
    if not attrs:
        return None
    painted = max(attrs, key=_color_span)
    domain = painted.domain
    colors = [tuple(c.color) for c in painted.data]
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    kept = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain=domain)
    for i, col in enumerate(colors):
        kept.data[i].color = col
    mesh.color_attributes.active_color = kept
    if hasattr(mesh.color_attributes, "render_color_index"):
        mesh.color_attributes.render_color_index = 0
    return kept


def export_glb(obj):
    mat = bpy.data.materials.new("gate")
    mat.roughness = 1.0
    obj.data.materials.append(mat)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    mesh = obj.data
    _keep_painted_color(mesh)
    os.makedirs(os.path.dirname(os.path.abspath(OUT)) or ".", exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=False,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True,
    )
    print("wrote", OUT, os.path.getsize(OUT))


def _setup_preview(obj):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 1100
    sc.render.resolution_y = 1200
    world = bpy.data.worlds.new("w")
    sc.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.58, 0.59, 0.60, 1)
    mat = bpy.data.materials.new("vc")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 1
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.6
    sun.rotation_euler = (1.05, 0.35, 0.55)
    sc.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
    fill.data.energy = 1.15
    fill.rotation_euler = (1.1, 0.0, -2.0)
    sc.collection.objects.link(fill)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 50
    return sc, cam


def _look(cam, loc, tgt):
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def preview(obj):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam = _setup_preview(obj)
    shots = [
        ("three_quarter", (3.4, -7.0, 2.15), (0.0, 0.0, 1.9), PREVIEW),
        ("front", (0.0, -8.2, 1.9), (0.0, 0.0, 1.9), os.path.join(PREVIEW_DIR, "front.png")),
        ("lintel", (0.0, -2.9, 2.98), (0.0, -0.32, 2.98), os.path.join(PREVIEW_DIR, "lintel.png")),
        ("chiwen", (1.95, -2.6, 3.50), (CX, 0.0, 3.48), os.path.join(PREVIEW_DIR, "chiwen.png")),
        ("side", (9.2, 0.0, 1.9), (CX, 0.0, 1.9), os.path.join(PREVIEW_DIR, "side.png")),
        ("side_top", (5.2, 0.0, 3.15), (CX + 0.35, 0.0, 3.15), os.path.join(PREVIEW_DIR, "side_top.png")),
        ("side_base", (5.0, 0.0, 0.48), (CX + 0.35, 0.0, 0.40), os.path.join(PREVIEW_DIR, "side_base.png")),
        ("side_chiwen", (4.8, 0.0, 3.52), (CX + 0.05, 0.0, 3.50), os.path.join(PREVIEW_DIR, "side_chiwen.png")),
        ("pillar", (-0.55, -2.3, 1.35), (-CX, -0.15, 1.25), os.path.join(PREVIEW_DIR, "pillar.png")),
        ("base", (-0.55, -2.1, 0.46), (-CX, -0.1, 0.34), os.path.join(PREVIEW_DIR, "base.png")),
        ("back", (0.0, 8.2, 1.9), (0.0, 0.0, 1.9), os.path.join(PREVIEW_DIR, "back.png")),
    ]
    for name, loc, tgt, path in shots:
        _look(cam, loc, tgt)
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("preview", name, path)


def ensure_maps():
    needed = os.path.join(MAPS, "lintel_full_height.png")
    if os.path.isfile(needed):
        return
    import subprocess
    import sys

    py = os.environ.get("GATE_PYTHON", "python3")
    subprocess.check_call([py, os.path.join(ROOT, "prep_maps.py")])
    if not os.path.isfile(needed):
        raise RuntimeError("prep_maps.py 没有写出石门贴图")
    _ = sys


def main():
    ensure_maps()
    obj = build()
    export_glb(obj)
    preview(obj)


if __name__ == "__main__":
    main()
