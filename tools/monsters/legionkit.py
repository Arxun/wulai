"""第四章以后新怪物建模工具箱。

和前三程那批近似灰模的采样不同，这里每个部件按材质分区上色，导出带
Idle / Walk / Attack 三段动作的蒙皮 GLB；颜色按 sRGB 写进顶点色。
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import (  # noqa: E402
    add_blob,
    add_ribbon,
    add_tube,
    bind_manual,
    fbm,
    key_loc,
    key_rot,
    loft,
    make_action,
    make_armature,
    new_mesh,
    push_nla,
    ring,
    ring_yz,
    setup_preview,
    look,
)


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def lin(h):
    """sRGB hex -> linear RGB tuple（glTF COLOR_0 是线性值）。"""
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def mixc(a, b, t):
    t = clamp(t)
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def mulc(c, k):
    return (c[0] * k, c[1] * k, c[2] * k)


def noise_at(co, scale=4.0, seed=0.0, octaves=3):
    return fbm(Vector((co.x * scale + seed, co.y * scale, co.z * scale)), octaves)


def vary(base, co, amount=0.12, scale=4.0, seed=0.0, lo=None, hi=None):
    n = noise_at(co, scale, seed)
    c = tuple(clamp(base[i] * (1 + amount * n)) for i in range(3))
    if lo is not None and n < -0.12:
        c = mixc(c, lo, clamp((-n - 0.12) * 2.2))
    if hi is not None and n > 0.12:
        c = mixc(c, hi, clamp((n - 0.12) * 2.2))
    return c


# ---------------------------------------------------------------------------
# 几何
# ---------------------------------------------------------------------------

def add_oval(bm, center, radii, rot=(0, 0, 0), segs=12, rings_n=7, jag=0.06, seed=0.0, twist=0.0):
    """任意旋转的椭球，带一点噪声起伏。"""
    M = Euler(rot, "XYZ").to_matrix()
    c0 = Vector(center)
    rings = []
    for i in range(rings_n):
        v = (i + 0.55) / (rings_n + 0.1)
        phi = math.pi * (v - 0.5)
        z = math.sin(phi)
        r = math.cos(phi)
        pts = []
        for k in range(segs):
            a = k / segs * math.tau + twist
            n = 1.0 + jag * fbm(Vector((math.cos(a) * 1.8 + seed, math.sin(a) * 1.8, z * 1.5 + seed)))
            local = Vector((math.cos(a) * radii[0] * r * n, math.sin(a) * radii[1] * r * n, z * radii[2] * n))
            pts.append(c0 + M @ local)
        rings.append(pts)
    loft(bm, rings, cap_start=True, cap_end=True)


def add_rock(bm, center, radii, rot=(0, 0, 0), seed=0.0, segs=7, rings_n=4, jag=0.24):
    add_oval(bm, center, radii, rot=rot, segs=segs, rings_n=rings_n, jag=jag, seed=seed)


def add_box(bm, center, size, rot=(0, 0, 0), bevel=0.0):
    M = (
        Matrix.Translation(Vector(center))
        @ Euler(rot, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal(Vector((size[0], size[1], size[2], 1.0)))
    )
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=M)
    if bevel > 0:
        edges = list({e for v in res["verts"] for e in v.link_edges})
        try:
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1, affect="EDGES")
        except TypeError:
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1)
    return res


def add_box_between(bm, a, b, width, depth=None, bevel=0.0, twist=0.0):
    """沿 a→b 的方条，用于木板、牌匾、锁链、柄。"""
    a = Vector(a)
    b = Vector(b)
    d = depth if depth is not None else width
    v = b - a
    length = v.length
    if length < 1e-5:
        return
    z = v / length
    up = Vector((0, 0, 1))
    if abs(z.dot(up)) > 0.94:
        up = Vector((0, 1, 0))
    x = z.cross(up).normalized()
    y = z.cross(x).normalized()
    M = Matrix.Identity(4)
    for i in range(3):
        M[i][0] = x[i]
        M[i][1] = y[i]
        M[i][2] = z[i]
    M.translation = (a + b) * 0.5
    if twist:
        M = M @ Euler((0, 0, twist), "XYZ").to_matrix().to_4x4()
    M = M @ Matrix.Diagonal(Vector((width, d, length, 1.0)))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=M)
    if bevel > 0:
        edges = list({e for v in res["verts"] for e in v.link_edges})
        try:
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1, affect="EDGES")
        except TypeError:
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1)
    return res


def add_blade(bm, pts, widths, normal=(0, 5, 0), thick=0.012):
    """带厚度的扁片（羽毛、鳞片、叶、尾鳍）。normal 控制宽面朝向。"""
    nrm0 = Vector(normal).normalized()
    rings = []
    pts = [Vector(p) for p in pts]
    for i, (p, w) in enumerate(zip(pts, widths)):
        if i == 0:
            tang = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tang = (pts[-1] - pts[-2]).normalized()
        else:
            tang = (pts[i + 1] - pts[i - 1]).normalized()
        side = tang.cross(nrm0)
        if side.length < 1e-4:
            side = tang.cross(Vector((0, 1, 0)))
        side.normalize()
        nrm = side.cross(tang).normalized()
        rings.append([
            p + side * w + nrm * thick,
            p - side * w + nrm * thick,
            p - side * w - nrm * thick,
            p + side * w - nrm * thick,
        ])
    loft(bm, rings, cap_start=True, cap_end=True)


def add_sheet(bm, rows, thick=(0, 0.012, 0)):
    """rows[i][j] 的网格薄膜，前后各一层。"""
    tv = Vector(thick)
    nu = len(rows)
    nv = len(rows[0])
    top = [[bm.verts.new(Vector(rows[i][j]) + tv * 0.5) for j in range(nv)] for i in range(nu)]
    bot = [[bm.verts.new(Vector(rows[i][j]) - tv * 0.5) for j in range(nv)] for i in range(nu)]
    for i in range(nu - 1):
        for j in range(nv - 1):
            bm.faces.new((top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]))
            bm.faces.new((bot[i][j], bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j]))
    for i in range(nu - 1):
        bm.faces.new((top[i][0], bot[i][0], bot[i + 1][0], top[i + 1][0]))
        bm.faces.new((top[i][nv - 1], top[i + 1][nv - 1], bot[i + 1][nv - 1], bot[i][nv - 1]))
    for j in range(nv - 1):
        bm.faces.new((top[0][j], top[0][j + 1], bot[0][j + 1], bot[0][j]))
        bm.faces.new((top[nu - 1][j], bot[nu - 1][j], bot[nu - 1][j + 1], top[nu - 1][j + 1]))


def add_ring_loft(bm, rows, segs=16, thickness=0.0, jag=0.03, seed=0.0):
    """沿 z 的一圈圈椭圆，做躯干/衣袍/木牌。rows: (cx, cy, z, rx, ry)。"""
    rings = []
    for i, (cx, cy, z, rx, ry) in enumerate(rows):
        rings.append(ring(cx, cy, z, rx, ry, segs, jag=jag, seed=seed + i * 0.7))
    loft(bm, rings, cap_start=True, cap_end=True)


def add_polyline_tube(bm, pts, radii, segs=8, wobble=0.05):
    add_tube(bm, [Vector(p) for p in pts], radii, segs, wobble=wobble)


def add_hoof_or_paw(bm, center, side, scale=1.0):
    c = Vector(center)
    add_oval(bm, c, (0.075 * scale, 0.12 * scale, 0.055 * scale), segs=10, rings_n=5, jag=0.08)


# ---------------------------------------------------------------------------
# 组装
# ---------------------------------------------------------------------------

class Assembly:
    def __init__(self):
        self.objs = []

    def part(self, name, paint, fn, smooth=True):
        obj, bm = new_mesh(name)
        fn(bm)
        bm.normal_update()
        try:
            bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        except Exception:
            pass
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
        attr = obj.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        for i, v in enumerate(obj.data.vertices):
            c = paint(v.co) if callable(paint) else paint
            attr.data[i].color = (c[0], c[1], c[2], 1.0)
        for p in obj.data.polygons:
            p.use_smooth = smooth
        self.objs.append(obj)
        return obj

    def join(self, name):
        bpy.ops.object.select_all(action="DESELECT")
        for o in self.objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = self.objs[0]
        bpy.ops.object.join()
        obj = bpy.context.view_layer.objects.active
        obj.name = name
        return obj


def bind_to(mesh, arm_obj, prefer=None):
    bind_manual(mesh, arm_obj, prefer)
    return mesh


# 常用动作节奏：1 起势；8 蓄力；14 出手（与 RIG_ATTACK.hit 对齐）；
# 20 余势；28 收回。30fps 下 28 帧动作略长于 0.93s，游戏中会自然淡回。
def pose_key(arm, bone, f, xyz):
    key_rot(arm, bone, f, xyz)


def anim_action(arm_obj, name, fn):
    return make_action(arm_obj, name, fn)


def finish_export(mesh, arm_obj, actions, out, material=None):
    push_nla(arm_obj, actions)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    if material is None:
        material = bpy.data.materials.get("monster_vc")
    if material is None:
        material = bpy.data.materials.new("monster_vc")
        material.use_nodes = True
        nt = material.node_tree
        nt.nodes.clear()
        out_node = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Roughness"].default_value = 0.92
        attr = nt.nodes.new("ShaderNodeAttribute")
        attr.attribute_name = "Color"
        nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])
    mesh.data.materials.clear()
    mesh.data.materials.append(material)
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_skins=True,
        export_def_bones=True,
        export_yup=True,
        export_texcoords=False,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_apply=False,
    )
    print("wrote", os.path.abspath(out), os.path.getsize(os.path.abspath(out)),
          "verts", len(mesh.data.vertices), "faces", len(mesh.data.polygons))


def render_shots(mesh, arm_obj, preview_dir, shots, mat=None, res=(640, 800)):
    os.makedirs(preview_dir, exist_ok=True)
    sc, cam, vcmat = setup_preview()
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.image_settings.file_format = "PNG"
    if mat is None:
        mat = vcmat
    if mesh.data.materials:
        mesh.data.materials.clear()
    mesh.data.materials.append(mat)
    for name, loc, tgt, action_name, frame in shots:
        arm_obj.animation_data.action = bpy.data.actions[action_name]
        sc.frame_set(frame)
        bpy.context.view_layer.update()
        look(cam, loc, tgt)
        sc.render.filepath = os.path.join(preview_dir, f"{name}.png")
        bpy.ops.render.render(write_still=True)


def hex_shots(height, length=0.0, span=0.0):
    """常用四视图 + 蓄力/出手 / 行走帧。"""
    mid = height * 0.52
    dist = max(height * 1.85, span * 2.05, length * 1.55) + 0.35
    atk = dist * 1.14
    return [
        ("front", (0.0, -dist, mid), (0.0, 0.0, mid), "Idle", 1),
        ("three_quarter", (dist * 0.62, -dist * 0.78, mid + height * 0.08), (0.0, 0.0, mid), "Idle", 20),
        ("side", (dist, 0.0, mid), (0.0, 0.0, mid), "Idle", 1),
        ("back", (0.0, dist, mid + 0.05), (0.0, 0.0, mid), "Idle", 1),
        ("walk", (dist * 0.7, -dist * 0.72, mid + 0.05), (0.0, 0.0, mid), "Walk", 9),
        ("attack_wind", (atk * 0.62, -atk * 0.78, mid + height * 0.1), (0.0, -height * 0.05, mid), "Attack", 8),
        ("attack", (atk * 0.55, -atk * 0.84, mid + height * 0.06), (0.0, -height * 0.12, mid), "Attack", 14),
        ("attack_side", (atk, -height * 0.2, mid + height * 0.04), (0.0, -height * 0.14, mid), "Attack", 14),
    ]
