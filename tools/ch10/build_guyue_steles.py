"""第十章自建中式圆首阴刻古碑（无西式十字架、无 AI 假字，全部 Blender 真 Boolean 阴刻宋体）。
- guyue-stele.glb：古约总纲主碑，右起竖排阴刻「山不自持借人相持／山伤既合凡约自息」，碑额「约」字；
- ch10-stele.glb：天都观旧章副碑，竖排阴刻「不得私改祭名」，碑额「观」字（呼应结局四陆沉磨平「不得私改祭名」）。
正面朝 Blender -Y（glTF 导出 +Y up 后为 +Z，面向 +Z 观者时右列在画面右侧 +X）。
"""
import importlib.util
import math
import os

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("CH10_STELE_OUT", os.path.join(ROOT, "..", "..", "public", "models", "ch10"))
PREVIEW_DIR = os.environ.get("CH10_STELE_PREVIEW", "/tmp/ch10_steles")

spec = importlib.util.spec_from_file_location("base_steles", os.path.join(ROOT, "..", "steles", "build_steles.py"))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def build_arched_body(name, w, body_h, d, z0, seed_off):
    """底中在 (0,0,z0)，圆首碑身，正面在 y=-d/2 保持平整便于阴刻。"""
    stone = base.new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=30, use_grid_fill=True)
    for v in bm.verts:
        v.co.x *= w
        v.co.y *= d
        v.co.z = z0 + (v.co.z + 0.5) * body_h
    bm.normal_update()
    z_sh = z0 + body_h - w * 0.48
    r = w * 0.5
    for v in bm.verts:
        p = v.co
        # 圆首拱顶裁形
        if p.z > z_sh:
            u = max(0.0, 1.0 - (p.x / r) ** 2) ** 0.5
            zcap = z_sh + (z0 + body_h - z_sh) * u
            if p.z > zcap:
                p.z = zcap
        # 风化石面微起伏（正面凹字区压低噪波幅度，保证阴刻利落）
        n = base.fbm(Vector((p.x * 3.2 + seed_off, p.y * 3.2, p.z * 3.2)), 4)
        grain = base.fbm(Vector((p.x * 16.0, p.y * 16.0 + seed_off, p.z * 16.0)), 2)
        push = (n - 0.5) * 0.02 + (grain - 0.5) * 0.007
        on_front = abs(p.y + d * 0.5) < 0.03
        if on_front:
            push *= 0.12
        v.co += v.normal * push
    bm.normal_update()
    bm.to_mesh(stone.data)
    bm.free()
    return stone


def make_cutter(ch, size, x, y_face, z, font, depth=0.032):
    curve = bpy.data.curves.new(f"cut-{ch}", "FONT")
    curve.body = ch
    curve.size = size
    curve.extrude = depth
    curve.bevel_depth = 0.0
    curve.resolution_u = 3
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    if font:
        curve.font = font
    obj = bpy.data.objects.new(f"cut-{ch}", curve)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = (x, y_face, z)
    obj.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    obj.select_set(False)
    base.apply_transform(obj)
    return obj


def build_stele(name, w, body_h, d, columns, top_char, font, tint_hex, seed_off):
    z0 = 0.37
    y_face = -d * 0.5
    body = build_arched_body(f"{name}-body", w, body_h, d, z0, seed_off)
    plinth_low = base.weather_slab(f"{name}-plinth-low", w * 1.48, 0.24, d * 2.25, chips=[], bury=0.02, cuts=10)
    # weather_slab 自带 bury 偏移，直接平移校正 z
    for v in plinth_low.data.vertices:
        v.co.z += 0.02
    plinth_high = base.weather_slab(f"{name}-plinth-high", w * 1.22, 0.22, d * 1.7, chips=[], bury=0.02, cuts=10)
    for v in plinth_high.data.vertices:
        v.co.z += 0.22

    cutters = []
    for col_x, chars in columns:
        n = len(chars)
        z_top, z_bot = z0 + body_h - 0.86, z0 + 0.42
        step = (z_top - z_bot) / max(1, n - 1)
        for i, ch in enumerate(chars):
            zc = z_top - i * step
            cutters.append(make_cutter(ch, 0.235 * (w / 1.3), col_x, y_face + 0.006, zc, font))
    if top_char:
        zt = z0 + body_h - 0.40
        cutters.append(make_cutter(top_char, 0.21 * (w / 1.3), 0.0, y_face + 0.006, zt, font))

    # 字芯嵌件：外表面位于 y_face + 0.006（比碑面 y_face 内凹 6mm），藏在字口内绝不探出碑面
    inlays = []
    for col_x, chars in columns:
        n = len(chars)
        z_top, z_bot = z0 + body_h - 0.86, z0 + 0.42
        step = (z_top - z_bot) / max(1, n - 1)
        for i, ch in enumerate(chars):
            zc = z_top - i * step
            # extrude = 0.02 -> 半厚 0.02，中心放在 y_face + 0.026 => 外侧面 y_face + 0.006
            inlays.append(make_cutter(ch, 0.235 * (w / 1.3), col_x, y_face + 0.026, zc, font, depth=0.02))
    if top_char:
        zt = z0 + body_h - 0.40
        inlays.append(make_cutter(top_char, 0.21 * (w / 1.3), 0.0, y_face + 0.026, zt, font, depth=0.02))
    inlay_obj = base.join_objects(f"{name}-glyphInlay", inlays)
    inlay_mat = bpy.data.materials.new("glyphInlay")
    inlay_mat.use_nodes = True
    nt = inlay_mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.05, 0.06, 0.08, 1)
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (1.0, 0.72, 0.28, 1)
    elif "Emission" in bsdf.inputs:
        bsdf.inputs["Emission"].default_value = (1.0, 0.72, 0.28, 1)
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 1.0
    inlay_obj.data.materials.clear()
    inlay_obj.data.materials.append(inlay_mat)

    base.carve(body, cutters)
    obj = base.join_objects(name, [plinth_low, plinth_high, body])

    # 顶点色：风化石色 + 阴刻槽内壁深青墨色（严格按正面凹入深度识别）
    mesh = obj.data
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    attr = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
    stone_hi = rgb(tint_hex)
    stone_lo = rgb("#4c545e")
    ink = rgb("#18222c")
    warm = rgb("#9a968b")
    for i, v in enumerate(mesh.vertices):
        p = v.co
        n = base.fbm(Vector((p.x * 4.5 + seed_off, p.y * 4.5, p.z * 4.5)), 4)
        col = mix(stone_lo, stone_hi, 0.45 + n * 0.55)
        col = mix(col, warm, max(0.0, (p.z / (z0 + body_h)) - 0.6) * 0.2)
        # 阴刻凹槽内壁（深度在 y_face+0.006 与 y_face+0.028 之间，且在碑身正面区域）
        in_band = (y_face + 0.008 < p.y < y_face + 0.03) and (abs(p.x) < w * 0.42) and (z0 + 0.25 < p.z < z0 + body_h - 0.2)
        if in_band:
            col = mix(col, ink, 0.88)
        # 底部潮湿阴色
        if p.z < 0.2:
            col = mix(col, stone_lo, 0.35)
        attr.data[i].color = (*col, 1.0)
    mesh.color_attributes.active_color = attr
    return obj


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    base.clear_scene()
    font = base.load_font()

    main_stele = build_stele(
        "guyue-stele", 1.32, 3.15, 0.34,
        [(0.30, "山不自持借人相持"), (-0.30, "山伤既合凡约自息")],
        "约", font, "#858f9b", 1.7,
    )
    side_stele = build_stele(
        "ch10-stele", 1.02, 2.55, 0.30,
        [(0.0, "不得私改祭名")],
        "观", font, "#808994", 7.3,
    )

    main_stele.location = (-1.6, 0, 0)
    side_stele.location = (1.4, 0, 0)
    bpy.context.view_layer.update()
    main_stele.location = (0, 0, 0)
    side_stele.location = (0, 0, 0)

    # inlay 对象名字带 glyphInlay，手动多选导出 GLB
    def export_pair(stone_obj, inlay_name, path):
        smat = bpy.data.materials.new("steleStone")
        smat.use_nodes = True
        smat.roughness = 1.0
        nt = smat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        attr_node = nt.nodes.new("ShaderNodeVertexColor")
        attr_node.layer_name = "Color"
        nt.links.new(attr_node.outputs["Color"], bsdf.inputs["Base Color"])
        stone_obj.data.materials.clear()
        stone_obj.data.materials.append(smat)
        inlay_obj = bpy.data.objects[inlay_name]
        bpy.ops.object.select_all(action="DESELECT")
        stone_obj.select_set(True)
        inlay_obj.select_set(True)
        bpy.context.view_layer.objects.active = stone_obj
        os.makedirs(os.path.dirname(path), exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
            export_texcoords=False, export_materials="EXPORT", export_vertex_color="ACTIVE",
            export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
        )
        print("wrote pair", path, os.path.getsize(path))

    export_pair(main_stele, "guyue-stele-glyphInlay", os.path.join(OUT_DIR, "guyue-stele.glb"))
    export_pair(side_stele, "ch10-stele-glyphInlay", os.path.join(OUT_DIR, "ch10-stele.glb"))

    # 预览渲染（Eevee + 顶点色材质，看清阴刻字与风化）
    sc, cam, mat = base.setup_preview()
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 700
    sc.render.resolution_y = 900
    main_stele.data.materials.clear(); main_stele.data.materials.append(mat)
    side_stele.data.materials.clear(); side_stele.data.materials.append(mat)
    for nm in ("guyue-stele-glyphInlay", "ch10-stele-glyphInlay"):
        o = bpy.data.objects.get(nm)
        if o:
            o.hide_render = True

    for tag, obj, hgt in [("guyue", main_stele, 3.57), ("side", side_stele, 2.97)]:
        main_stele.hide_render = obj != main_stele
        side_stele.hide_render = obj != side_stele
        for name, loc in [("front", (0.0, -hgt * 1.85, hgt * 0.56)), ("three", (hgt * 0.55, -hgt * 1.55, hgt * 0.66))]:
            base.look(cam, loc, (0, 0, hgt * 0.5))
            sc.render.filepath = os.path.join(PREVIEW_DIR, f"{tag}-{name}.png")
            bpy.ops.render.render(write_still=True)
    print("DONE guyue steles")


if __name__ == "__main__":
    main()
