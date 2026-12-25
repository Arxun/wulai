"""第八程 · 血海骷髅与骸骨环境道具建模（纯程序化自建，无外部素材）。

产出（写入 public/models/ch8/，静态顶点色 GLB，供 <InstancedPack> 合批摆放）：
  skull.glb          —— 精细骷髅头（骨缝、颧骨弓、带骨环的深黑眼窝、梨形鼻孔、上下两排牙齿、半张 U 形下颌骨）
  skullPile.glb      —— 骷髅头叠堆与长短骨堆（3~4 颗不同角度骷髅头 + 带骨节的长短骨交叠）
  bonesScatter.glb   —— 地面散落骸骨条与半圈肋弓（薄片贴地，不加碰撞）
  ribRemains.glb     —— 半埋胸腔骸骨残骸（6 对弯肋骨环 + 脊骨节 + 锁骨 + 半侧骨盆）

预览：tools/skulls/preview/ 共 5 张（骷髅头正/3-4/侧 + 骨堆组合 + 肋骨残骸近景），严格低于 30 张上限，只留最终预览。
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(os.path.dirname(ROOT))
sys.path.insert(0, os.path.join(PROJ, "tools", "monsters"))

from kit import new_mesh  # noqa: E402
from legionkit import (  # noqa: E402
    Assembly,
    add_blade,
    add_box,
    add_oval,
    add_polyline_tube,
    lin,
    mixc,
    mulc,
)

import bmesh  # noqa: E402

OUT_DIR = os.path.join(PROJ, "public", "models", "ch8")
PREVIEW_DIR = os.path.join(ROOT, "preview")


def add_torus(bm, center, major_r, minor_r, rot=(0, 0, 0), segs=16, rings_n=6):
    """手写 torus 环（用于眼眶骨环与肋骨弯环）。局部环面在 XY 平面，major 轴沿 X/Y。"""
    q = Euler(rot, "XYZ").to_matrix()
    c = Vector(center)
    ring_pts = []
    for i in range(segs):
        a = (i / segs) * math.tau
        radial = Vector((math.cos(a), math.sin(a), 0))
        pts_ring = []
        for j in range(rings_n):
            b = (j / rings_n) * math.tau
            v = radial * (major_r + minor_r * math.cos(b)) + Vector((0, 0, minor_r * math.sin(b)))
            pts_ring.append(c + (q @ v))
        ring_pts.append(pts_ring)
    grid = [[bm.verts.new(p) for p in rp] for rp in ring_pts]
    for i in range(segs):
        ni = (i + 1) % segs
        for j in range(rings_n):
            nj = (j + 1) % rings_n
            bm.faces.new((grid[i][j], grid[ni][j], grid[ni][nj], grid[i][nj]))


def make_vc_material(name="bone_vc"):
    mat = bpy.data.materials.get(name)
    if mat:
        bpy.data.materials.remove(mat)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.88
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])
    return mat


BONE_HI = lin("#d8cdb6")
BONE = lin("#bfb297")
BONE_DK = lin("#8b7f68")
BONE_SOAK = lin("#6a5a52")
HOLE = lin("#0d0a0c")
TOOTH = lin("#e4dccb")
SEAM = lin("#574b3e")


def bone_paint(base_a=BONE, base_b=BONE_HI):
    def p(co):
        # 简单三频正弦伪噪声（避免依赖 random 模块不稳定）
        n = math.sin(co.x * 73.0 + co.z * 41.0) * 0.4 + math.cos(co.y * 61.0 - co.x * 37.0) * 0.3
        t = 0.5 + 0.32 * n
        c = mixc(base_a, base_b, max(0.0, min(1.0, t)))
        # 底部微浸暗潮色
        return c
    return p


def build_skull_mesh(name="Skull", jaw_drop=0.004, detail=True):
    """在局部原点 (0,0,0) 构建一个完整骷髅头，下巴尖约在 z=0.045，颅顶 z≈0.245，面朝 -Y。"""
    A = Assembly()

    # 1) 脑颅穹顶（颅顶偏椭圆，前额略斜）
    def cranium_fn(bm):
        add_oval(bm, (0, 0.008, 0.172), (0.080, 0.093, 0.074), rot=(-0.08, 0, 0), segs=20 if detail else 12, rings_n=10 if detail else 7, jag=0.025, seed=1)
        # 枕骨后部饱满
        add_oval(bm, (0, 0.03, 0.145), (0.074, 0.074, 0.062), segs=16 if detail else 10, rings_n=8 if detail else 5, jag=0.02, seed=2)
    A.part("cranium", bone_paint(BONE, BONE_HI), cranium_fn, smooth=True)

    # 2) 面颅骨块（眉弓骨脊、左右颧弓、上颌牙槽弓）—— 中间留出深眼窝
    def face_bone_fn(bm):
        # 眉弓脊（中间略凹的横梁）
        add_polyline_tube(bm, [(-0.064, -0.058, 0.158), (-0.034, -0.082, 0.162), (0, -0.085, 0.157), (0.034, -0.082, 0.162), (0.064, -0.058, 0.158)], [0.011, 0.012, 0.011, 0.012, 0.011], 8)
        # 两侧颧骨弓（外扩再收到上颌，眼窝下方框出骨棱）
        for sx in (-1, 1):
            add_polyline_tube(bm, [
                (0.068 * sx, -0.052, 0.146), (0.072 * sx, -0.072, 0.128), (0.056 * sx, -0.086, 0.116), (0.032 * sx, -0.088, 0.104),
            ], [0.01, 0.011, 0.01, 0.009], 8)
            # 外眶后缘柱（连接颅侧）
            add_polyline_tube(bm, [(0.068 * sx, -0.05, 0.146), (0.072 * sx, -0.03, 0.125)], [0.011, 0.012], 7)
        # 鼻骨小桥（两窄棱中间留给梨形鼻洞）
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0.01 * sx, -0.088, 0.152), (0.012 * sx, -0.094, 0.136), (0.014 * sx, -0.095, 0.124)], [0.0048, 0.0045, 0.004], 6)
        # 上颌牙槽弓座（弧形前突）
        for i in range(9):
            a = (i / 8 - 0.5) * math.pi * 0.92
            x = math.sin(a) * 0.044
            y = -0.048 - math.cos(a) * 0.044
            add_oval(bm, (x, y, 0.103), (0.012, 0.013, 0.012), segs=8, rings_n=4, jag=0.03)
    if detail:
        A.part("face", bone_paint(BONE, BONE_HI), face_bone_fn, smooth=True)

    # 3) 眼眶骨环 + 深黑眼腔（眼窝外圈一圈骨头，往里凹进黑腔）
    def orbit_bone_fn(bm):
        for sx in (-1, 1):
            # 略扁椭圆形眼眶骨环，立在 XZ 平面朝 -Y
            add_torus(bm, (0.034 * sx, -0.076, 0.136), 0.022, 0.0065, rot=(math.pi / 2, 0, 0), segs=10, rings_n=4)
    # 把 torus 稍微压扁成竖椭圆
    if detail:
        A.part("orbits", bone_paint(BONE_DK, BONE), orbit_bone_fn, smooth=True)

    def eye_hole_fn(bm):
        for sx in (-1, 1):
            # 深黑凹腔：椭球前端在骨环内侧略靠后 (y=-0.073)，形成深洞视觉
            add_oval(bm, (0.034 * sx, -0.070 if detail else -0.089, 0.136), (0.021, 0.022 if detail else 0.012, 0.023), segs=12 if detail else 8, rings_n=6 if detail else 4, jag=0.02)
        # 梨形鼻腔深孔（上尖下宽三角/椭圆黑腔）
        add_oval(bm, (0, -0.086, 0.119), (0.009, 0.012, 0.015), segs=8, rings_n=5, jag=0.03)
        add_oval(bm, (0, -0.087, 0.113), (0.012, 0.011, 0.009), segs=8, rings_n=4, jag=0.02)
        # 上下排牙齿之间的暗缝（让牙不是一块白板）
        add_oval(bm, (0, -0.075, 0.091), (0.042, 0.04, 0.007), segs=12, rings_n=4, jag=0.05)
    A.part("holes", lambda co: HOLE, eye_hole_fn, smooth=False)

    # 4) 下颌骨（U 形下颌弓 + 左右下颌升支到耳下关节 + 下巴颏）
    def jaw_fn(bm):
        y_off = -jaw_drop
        # U 形骨弓沿弧线
        pts = []
        for i in range(13):
            a = (i / 12 - 0.5) * math.pi * 0.98
            x = math.sin(a) * 0.052
            y = -0.012 - math.cos(a) * 0.068 + y_off
            z = 0.064 if abs(a) < 1.1 else 0.072
            pts.append((x, y, z))
        add_polyline_tube(bm, pts, [0.0105] * len(pts), 7, wobble=0.03)
        # 下颌体加厚前下巴（颏部骨块）
        add_oval(bm, (0, -0.078, 0.062 + y_off), (0.024, 0.012, 0.013), segs=10, rings_n=4, jag=0.04)
        # 两侧下颌升支（从后角斜向上到耳前颞下颌关节）
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0.052 * sx, -0.015, 0.072 + y_off), (0.064 * sx, -0.01, 0.095), (0.066 * sx, -0.022, 0.114)], [0.012, 0.011, 0.01], 7)
    A.part("jaw", bone_paint(BONE_DK, BONE), jaw_fn, smooth=True)

    # 5) 上排 14 颗牙 + 下排 12 颗独立牙齿（沿 U 弧排列，大小错落）
    def teeth_fn(bm):
        tooth_count = 14 if detail else 8
        for i in range(tooth_count):
            a = (i / (tooth_count - 1) - 0.5) * math.pi * 0.88
            x = math.sin(a) * 0.043
            y = -0.047 - math.cos(a) * 0.044
            size = 0.0075 if abs(a) < 0.35 else (0.0065 if abs(a) < 0.8 else 0.007)
            h = 0.012 if abs(a) < 0.35 else 0.010
            add_box(bm, (x, y, 0.096), (size, size * 0.95, h), rot=(0, 0, -a), )
        low_count = 12 if detail else 6
        for i in range(low_count):
            a = (i / (low_count - 1) - 0.5) * math.pi * 0.82
            x = math.sin(a) * 0.040
            y = -0.046 - math.cos(a) * 0.040 - 0.003
            add_box(bm, (x, y, 0.084 - jaw_drop * 0.6), (0.0068, 0.007, 0.010), rot=(0, 0, -a), )
    if not detail:
        A.part('jawSeat', bone_paint(BONE_DK, BONE), lambda bm: add_oval(bm, (0, -0.05, 0.085), (0.05, 0.045, 0.022), segs=8, rings_n=3), smooth=True)
    A.part("teeth", lambda co: TOOTH, teeth_fn, smooth=False)

    # 6) 颅顶骨缝细暗线（矢状缝与人字缝）
    def seam_fn(bm):
        pts = [(0, -0.078, 0.174), (0, -0.062, 0.216), (0, -0.02, 0.244), (0, 0.03, 0.242), (0, 0.068, 0.214)]
        add_polyline_tube(bm, pts, [0.0018] * len(pts), 4, wobble=0.2)
        pts2 = [(-0.065, 0.01, 0.205), (-0.03, -0.008, 0.238), (0.03, -0.008, 0.238), (0.065, 0.01, 0.205)]
        add_polyline_tube(bm, pts2, [0.0016] * len(pts2), 4, wobble=0.25)
    if detail:
        A.part("seams", lambda co: SEAM, seam_fn, smooth=False)

    return A.join(name)



def combine_with_transform(objs_spec, name):
    """用 Blender object 实例复制 + matrix 变换 + join，完整保留每颗子骷髅头的顶点色 Color attribute！"""
    objs = []
    for src_obj, loc, rot, scale in objs_spec:
        o = src_obj.copy()
        o.data = src_obj.data.copy()  # 复制网格保留顶点色
        bpy.context.collection.objects.link(o)
        o.location = loc
        o.rotation_euler = rot
        o.scale = scale
        objs.append(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    return joined




def build_skull_pile(skull_template):
    # 复用 skull_template 复制 4 颗 + 程序化长骨合并
    specs = [
        (skull_template, (-0.09, -0.06, 0.0), (0.06, -0.2, 0.35), (1.05, 1.05, 1.05)),
        (skull_template, (0.10, -0.03, 0.0), (-0.08, 0.25, -0.45), (1.02, 1.02, 1.02)),
        (skull_template, (0.0, -0.01, 0.12), (-0.22, 0.18, 0.12), (1.06, 1.06, 1.06)),
    ]
    A = Assembly()

    def bones_fn(bm):
        bone_defs = [
            ((-0.24, -0.08, 0.05), (0.18, 0.10, 0.11), 0.013),
            ((0.22, -0.14, 0.045), (-0.12, 0.16, 0.09), 0.012),
            ((-0.18, -0.22, 0.03), (0.2, -0.18, 0.045), 0.012),
            ((0.10, 0.2, 0.04), (-0.2, 0.18, 0.03), 0.012),
        ]
        for idx, (a, b, r) in enumerate(bone_defs):
            add_polyline_tube(bm, [a, ((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5), b], [r * 1.35, r * 0.85, r * 1.35], 6, wobble=0.02)
        # 几块半圆肋弓碎片搭在骨堆外圈
        for k in range(2):
            a0 = k * 2.1 + 0.3
            cx, cy = math.cos(a0) * 0.32, math.sin(a0) * 0.28
            pts = [(cx + math.cos(a0 + u * 1.4) * 0.11, cy + math.sin(a0 + u * 1.4) * 0.11, 0.05 + math.sin(u * math.pi) * 0.07) for u in (0, 0.25, 0.5, 0.75, 1.0)]
            add_polyline_tube(bm, pts, [0.009, 0.011, 0.012, 0.01, 0.007], 6)
    A.part("bones", bone_paint(BONE_DK, BONE), bones_fn, smooth=True)
    extra_obj = A.join("PileExtras")
    return combine_with_transform(
        [(skull_template, s[1], s[2], s[3]) for s in specs] + [(extra_obj, (0, 0, 0), (0, 0, 0), (1, 1, 1))],
        "SkullPile",
    )


def build_bones_scatter():
    """地面散骨片：3 根交错长短骨 + 2 片半圆肋弓，薄片贴地（原点即地面高度）。"""
    A = Assembly()

    def fn(bm):
        defs = [
            ((-0.3, -0.1, 0.016), (0.22, 0.14, 0.016), 0.013),
            ((0.25, -0.22, 0.018), (-0.08, 0.28, 0.02), 0.012),
            ((-0.25, 0.2, 0.015), (0.3, 0.24, 0.015), 0.011),
        ]
        for idx, (a, b, r) in enumerate(defs):
            add_polyline_tube(bm, [a, ((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, 0.022), b], [r, r * 0.8, r], 7, wobble=0.03)
            for p in (a, b):
                add_oval(bm, p, (r * 1.45, r * 1.3, r * 1.1), segs=7, rings_n=4, jag=0.04, seed=idx)
        # 两片肋弓弯条贴地立起一点弧度
        for side in (-1, 1):
            pts = [(side * (0.08 + k * 0.025), -0.12 + k * 0.08, 0.03 + math.sin(k * 0.5) * 0.06) for k in range(6)]
            add_polyline_tube(bm, pts, [0.009] * 6, 5)
    A.part("scatter", bone_paint(BONE_DK, BONE), fn, smooth=True)
    return A.join("BonesScatter")


def build_rib_remains():
    """半埋胸腔骸骨：6 对弯肋骨环 + 一列脊骨椎体 + 锁骨 + 半侧骨盆环，侧躺微倾半埋。"""
    A = Assembly()

    def ribs_fn(bm):
        # 沿 Z 排列 6 节胸椎椎体（在局部 z 高度 0.04~0.10，整体沿局部 X 轴铺成胸腔长度方向）
        for k in range(7):
            x = -0.22 + k * 0.075
            add_oval(bm, (x, 0, 0.07), (0.026, 0.03, 0.026), segs=8, rings_n=4, jag=0.06, seed=10 + k)
            # 椎骨棘突
            add_box(bm, (x, 0.028, 0.075), (0.016, 0.024, 0.012), bevel=0.003)
        # 6 对弯肋骨（从脊椎两侧往下弯成肋笼，底部插入地面/沙里）
        for k in range(6):
            x = -0.19 + k * 0.072
            for side in (-1, 1):
                w = 0.13 - abs(k - 2.5) * 0.012
                pts = [
                    (x, 0.01 * side, 0.07),
                    (x + 0.01, 0.06 * side, 0.13),
                    (x + 0.015, w * 0.95 * side, 0.10),
                    (x + 0.01, w * 1.15 * side, 0.035),
                    (x, w * 0.7 * side, -0.01),
                ]
                add_polyline_tube(bm, pts, [0.009, 0.011, 0.011, 0.01, 0.007], 6, wobble=0.03)
        # 锁骨与半骨盆圈
        for side in (-1, 1):
            add_polyline_tube(bm, [(0.2, 0, 0.09), (0.26, 0.07 * side, 0.11), (0.32, 0.09 * side, 0.09)], [0.01, 0.011, 0.01], 6)
        add_torus(bm, (-0.3, 0, 0.08), 0.075, 0.018, rot=(0, math.pi / 2, 0), segs=12, rings_n=5)
    A.part("ribs", bone_paint(BONE_DK, BONE_HI), ribs_fn, smooth=True)
    mesh = A.join("RibRemains")
    # 把胸腔沿 Z 稍微立起放平：整体旋转 X 让肋笼朝上、脊骨贴地（模型脚底 z=0 以上）
    mesh.rotation_euler = (math.pi * 0.5, 0, 0)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = mesh
    mesh.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    # 落地归一：平移到 min z = 0
    zs = [v.co.z for v in mesh.data.vertices]
    mz = min(zs)
    for v in mesh.data.vertices:
        v.co.z -= mz
    mesh.data.update()
    return mesh


def export_static(obj, out_path):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    zs = [v.co.z for v in obj.data.vertices]
    mz = min(zs)
    for v in obj.data.vertices:
        v.co.z -= mz
    obj.data.update()
    obj.location = (0, 0, 0)
    mat = make_vc_material()
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out_path),
        export_format="GLB",
        use_selection=True,
        export_animations=False,
        export_skins=False,
        export_yup=True,
        export_texcoords=False,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_apply=False,
    )
    print("wrote static", out_path, os.path.getsize(out_path), "verts", len(obj.data.vertices), "faces", len(obj.data.polygons))


def render_static_previews(objs_dict, scatter_obj):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 640
    sc.render.resolution_y = 640
    sc.render.image_settings.file_format = "PNG"
    world = bpy.data.worlds.new("SkullPreviewWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.13, 0.12, 0.14, 1)
    bg.inputs[1].default_value = 0.9
    sc.world = world

    # 给全部预览对象挂真顶点色材质，让眼窝黑洞、鼻洞、牙色真实可见
    mat = make_vc_material()
    all_objs = list(objs_dict.values()) + [scatter_obj]
    for o in all_objs:
        o.data.materials.clear()
        o.data.materials.append(mat)
        o.location = (0, 0, 0)
        o.rotation_euler = (0, 0, 0)

    key = bpy.data.objects.new("KeyLight", bpy.data.lights.new("KeyLight", "AREA"))
    key.data.energy = 65
    key.data.size = 1.2
    key.location = (-0.5, -0.8, 1.0)
    sc.collection.objects.link(key)
    rim = bpy.data.objects.new("RimLight", bpy.data.lights.new("RimLight", "AREA"))
    rim.data.energy = 40
    rim.data.color = (1.0, 0.45, 0.4)
    rim.location = (0.6, 0.7, 0.8)
    sc.collection.objects.link(rim)

    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam

    def look_at(loc, tgt):
        cam.location = loc
        d = Vector(tgt) - Vector(loc)
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    shots = [
        ("skull_front", (0, -0.48, 0.13), (0, 0, 0.14), [objs_dict["skull"]]),
        ("skull_three_quarter", (0.28, -0.40, 0.21), (0, 0, 0.14), [objs_dict["skull"]]),
        ("skull_side", (0.48, -0.06, 0.14), (0, 0, 0.14), [objs_dict["skull"]]),
        ("skull_pile", (0.55, -1.15, 0.52), (0, 0, 0.16), [objs_dict["skullPile"]]),
        ("rib_and_bones", (0.55, -1.05, 0.52), (0, 0, 0.10), [objs_dict["ribRemains"], scatter_obj]),
    ]
    for name, loc, tgt, show_list in shots:
        for o in all_objs:
            o.hide_render = o not in show_list
            o.location = (0, 0, 0)
            o.rotation_euler = (0, 0, 0)
        if name == "rib_and_bones":
            scatter_obj.location = (0.42, -0.1, 0)
        if name == "skull_side":
            # 侧视从 -Y 转向 +X 侧时确保拍摄角度看到侧面轮廓
            pass
        look_at(loc, tgt)
        bpy.context.view_layer.update()
        sc.render.filepath = os.path.join(PREVIEW_DIR, f"{name}.png")
        bpy.ops.render.render(write_still=True)

    # 收尾全部恢复可见与原点
    for o in all_objs:
        o.hide_render = False
        o.hide_viewport = False
        o.location = (0, 0, 0)
        o.rotation_euler = (0, 0, 0)
    for o in (key, rim, cam):
        bpy.data.objects.remove(o, do_unlink=True)


def main():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)

    skull = build_skull_mesh("SkullBase", jaw_drop=0.003, detail=True)
    lite_skull = build_skull_mesh("SkullLite", jaw_drop=0.003, detail=False)
    pile = build_skull_pile(lite_skull)
    bpy.data.objects.remove(lite_skull, do_unlink=True)
    scatter = build_bones_scatter()
    ribs = build_rib_remains()

    scatter_preview = scatter.copy()
    scatter_preview.data = scatter.data.copy()
    bpy.context.collection.objects.link(scatter_preview)
    objs = {"skull": skull, "skullPile": pile, "bonesScatter": scatter, "ribRemains": ribs}
    render_static_previews(objs, scatter_preview)
    bpy.data.objects.remove(scatter_preview, do_unlink=True)
    skull.name = "Skull"
    skull.location = (0, 0, 0)
    bpy.context.view_layer.objects.active = skull

    export_static(skull, os.path.join(OUT_DIR, "skull.glb"))
    export_static(pile, os.path.join(OUT_DIR, "skull-pile.glb"))
    export_static(scatter, os.path.join(OUT_DIR, "bones-scatter.glb"))
    export_static(ribs, os.path.join(OUT_DIR, "rib-remains.glb"))
    print("all skull & bone props exported")


if __name__ == "__main__":
    main()
