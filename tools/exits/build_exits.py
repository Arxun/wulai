"""地图出入口：木路牌、出口石碑、传送法阵、可进入的浮空标记。正面朝 Blender -Y。"""
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("EXIT_OUT", os.path.join(ROOT, "..", "..", "public", "models", "exits"))
PREVIEW_DIR = os.environ.get("EXIT_PREVIEW_DIR", os.path.join(ROOT, "preview"))


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(h):
    return tuple(srgb_to_lin(int(h[i : i + 2], 16) / 255.0) for i in (0, 2, 4))


def mix(a, b, t):
    t = 0.0 if t < 0.0 else 1.0 if t > 1.0 else t
    return tuple(a[i] * (1.0 - t) + b[i] * t for i in range(3))


def fbm(p, octaves=5):
    total = 0.0
    amp = 0.5
    freq = 1.0
    for _ in range(octaves):
        total += noise.noise(p * freq) * amp
        freq *= 2.07
        amp *= 0.5
    return total


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            block.remove(item)


def new_mesh(name):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def apply_transform(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)


def paint(obj, base, dark, moss=None, moss_z=0.12):
    mesh = obj.data
    if "Color" not in mesh.color_attributes:
        mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    attr = mesh.color_attributes["Color"]
    for i, v in enumerate(mesh.vertices):
        n = fbm(v.co * 7.4 + Vector((1.7, 0.4, 2.2)), 5)
        col = mix(base, dark, 0.25 + n * 0.7)
        if moss and v.co.z < moss_z:
            col = mix(col, moss, 0.35 + 0.4 * fbm(v.co * 11.0, 3))
        attr.data[i].color = (*col, 1.0)


def weather_box(name, sx, sy, sz, loc, chips=(), cuts=6, seed=1.0):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
        n = fbm(v.co * 4.8 + Vector((seed, seed * 0.3, 0.7)), 4)
        v.co += v.normal * ((n - 0.45) * 0.018)
    for cx, cy, cz, r, depth in chips:
        for v in bm.verts:
            d = (v.co - Vector((cx, cy, cz))).length
            if d < r:
                v.co -= v.normal * depth * (1.0 - d / r)
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.location = loc
    apply_transform(obj)
    return obj


def cylinder(name, r, h, loc, segs=14, seed=2.0):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=r * 0.92, depth=h)
    for v in bm.verts:
        n = fbm(v.co * 6.0 + Vector((seed, 0.2, 1.1)), 4)
        v.co.x += (n - 0.5) * 0.012
        v.co.y += (n - 0.48) * 0.012
    bm.to_mesh(obj.data)
    bm.free()
    obj.location = loc
    apply_transform(obj)
    return obj


def ring_band(name, outer, inner, height, loc, segs=36):
    obj = new_mesh(name)
    bm = bmesh.new()
    top_o, top_i, bot_o, bot_i = [], [], [], []
    for i in range(segs):
        a = i * math.tau / segs
        c, s = math.cos(a), math.sin(a)
        wobble = (fbm(Vector((c, s, 0.2)) * 3.0, 3) - 0.5) * 0.018
        top_o.append(bm.verts.new((c * (outer + wobble), s * (outer + wobble), height)))
        top_i.append(bm.verts.new((c * (inner + wobble * 0.4), s * (inner + wobble * 0.4), height)))
        bot_o.append(bm.verts.new((c * outer, s * outer, 0.0)))
        bot_i.append(bm.verts.new((c * inner, s * inner, 0.0)))
    bm.verts.ensure_lookup_table()
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((top_o[i], top_o[j], top_i[j], top_i[i]))
        bm.faces.new((bot_o[j], bot_o[i], bot_i[i], bot_i[j]))
        bm.faces.new((bot_o[i], bot_o[j], top_o[j], top_o[i]))
        bm.faces.new((top_i[i], top_i[j], bot_i[j], bot_i[i]))
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.location = loc
    apply_transform(obj)
    return obj


def moss_clump(name, loc, scale, seed):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in bm.verts:
        n = fbm(v.co * 2.4 + Vector((seed, 0.3, 1.1)), 3)
        v.co *= 0.82 + n * 0.28
        v.co.x *= scale[0]
        v.co.y *= scale[1]
        v.co.z *= scale[2]
        if v.co.z < 0.0:
            v.co.z *= 0.35
    bm.to_mesh(obj.data)
    bm.free()
    obj.location = loc
    apply_transform(obj)
    return obj


def chevron_bar(name, x0, z0, x1, z1, thick=0.045, depth=0.04):
    obj = new_mesh(name)
    dx, dz = x1 - x0, z1 - z0
    length = math.hypot(dx, dz) or 1.0
    nx, nz = -dz / length * thick, dx / length * thick
    bm = bmesh.new()
    corners = [
        (x0 + nx, -depth, z0 + nz),
        (x0 - nx, -depth, z0 - nz),
        (x1 - nx, -depth, z1 - nz),
        (x1 + nx, -depth, z1 + nz),
        (x0 + nx, depth, z0 + nz),
        (x0 - nx, depth, z0 - nz),
        (x1 - nx, depth, z1 - nz),
        (x1 + nx, depth, z1 + nz),
    ]
    verts = [bm.verts.new(c) for c in corners]
    faces = (
        (0, 1, 2, 3),
        (4, 7, 6, 5),
        (0, 3, 7, 4),
        (1, 5, 6, 2),
        (0, 4, 5, 1),
        (3, 2, 6, 7),
    )
    for face in faces:
        bm.faces.new([verts[i] for i in face])
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def join_objects(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def paint_moss(obj):
    paint(obj, rgb("3f4c34"), rgb("2a3324"), None, 0.0)


def build_sign():
    post = cylinder("post", 0.062, 1.55, (0.0, 0.05, 0.78), 14, 1.2)
    foot = weather_box("foot", 0.22, 0.20, 0.09, (0.0, 0.05, 0.045), chips=[(0.08, -0.07, 0.04, 0.05, 0.02)], cuts=3, seed=1.4)
    arm = weather_box("arm", 1.02, 0.08, 0.09, (0.22, 0.03, 1.36), chips=[(0.62, -0.02, 1.36, 0.07, 0.02)], cuts=5, seed=2.1)
    board = weather_box(
        "board",
        0.94,
        0.05,
        0.42,
        (0.24, -0.05, 1.10),
        chips=[(0.64, -0.06, 1.26, 0.08, 0.03), (-0.16, -0.06, 0.94, 0.07, 0.025), (0.58, -0.06, 0.96, 0.06, 0.02)],
        cuts=8,
        seed=3.3,
    )
    nail_a = cylinder("nail-a", 0.016, 0.022, (-0.10, -0.078, 1.24), 10, 4.0)
    nail_b = cylinder("nail-b", 0.016, 0.022, (0.56, -0.078, 0.96), 10, 4.2)
    band = weather_box("band", 0.11, 0.10, 0.05, (0.0, 0.02, 1.24), cuts=2, seed=4.6)
    parts = [post, foot, arm, board, nail_a, nail_b, band]
    for part in parts:
        paint(part, rgb("6a4a32"), rgb("3a281c"), rgb("3f4a32"), 0.18)
    return join_objects("exit-sign", parts)


def build_stele():
    base = weather_box(
        "base",
        0.86,
        0.46,
        0.16,
        (0.0, 0.0, 0.08),
        chips=[(0.38, -0.18, 0.10, 0.10, 0.035), (-0.36, 0.16, 0.08, 0.09, 0.03)],
        cuts=6,
        seed=5.1,
    )
    body = weather_box(
        "body",
        0.60,
        0.18,
        1.22,
        (0.0, 0.0, 0.74),
        chips=[
            (0.28, -0.08, 1.24, 0.12, 0.05),
            (-0.26, -0.07, 0.32, 0.11, 0.04),
            (0.24, 0.07, 0.98, 0.09, 0.03),
            (-0.22, -0.08, 1.10, 0.08, 0.03),
        ],
        cuts=12,
        seed=6.4,
    )
    cap = weather_box("cap", 0.68, 0.22, 0.11, (0.0, 0.0, 1.38), chips=[(-0.30, -0.09, 1.38, 0.08, 0.025)], cuts=5, seed=7.0)
    moss_a = moss_clump("moss-a", (-0.22, -0.18, 0.15), (0.28, 0.16, 0.045), 1.2)
    moss_b = moss_clump("moss-b", (0.24, -0.16, 0.14), (0.24, 0.14, 0.04), 2.4)
    moss_c = moss_clump("moss-c", (0.02, 0.18, 0.13), (0.26, 0.13, 0.038), 3.1)
    moss_d = moss_clump("moss-d", (-0.16, -0.10, 0.26), (0.18, 0.08, 0.05), 4.0)
    stone = [base, body, cap]
    mosses = [moss_a, moss_b, moss_c, moss_d]
    for part in stone:
        paint(part, rgb("8a8478"), rgb("5c584e"), rgb("3f4c34"), 0.24)
    for part in mosses:
        paint_moss(part)
    return join_objects("exit-stele", [*stone, *mosses])


def build_array():
    disc = cylinder("disc", 1.22, 0.10, (0.0, 0.0, 0.05), 36, 8.1)
    ring = ring_band("ring", 1.02, 0.86, 0.07, (0.0, 0.0, 0.10), 40)
    mid = ring_band("mid", 0.68, 0.56, 0.055, (0.0, 0.0, 0.105), 32)
    inner = ring_band("inner", 0.34, 0.22, 0.05, (0.0, 0.0, 0.11), 24)
    nodes = []
    for i in range(8):
        a = i * math.tau / 8.0 + 0.2
        node = moss_clump(
            f"node-{i}",
            (math.cos(a) * 0.94, math.sin(a) * 0.94, 0.16),
            (0.10, 0.10, 0.07),
            9.0 + i,
        )
        nodes.append(node)
    core = cylinder("core", 0.14, 0.07, (0.0, 0.0, 0.13), 14, 8.8)
    parts = [disc, ring, mid, inner, core, *nodes]
    for part in parts:
        paint(part, rgb("7a7568"), rgb("4a463c"), rgb("3a4634"), 0.12)
    return join_objects("exit-array", parts)


def build_mark():
    left = chevron_bar("left", -0.16, 0.16, 0.0, 0.0)
    right = chevron_bar("right", 0.16, 0.16, 0.0, 0.0)
    stem = chevron_bar("stem", 0.0, 0.16, 0.0, 0.30, thick=0.038)
    parts = [left, right, stem]
    for part in parts:
        paint(part, rgb("e2cc8e"), rgb("9a7a42"), None, 0.0)
    return join_objects("exit-mark", parts)


def export_glb(obj, path):
    bpy.ops.object.select_all(action="DESELECT")
    mat = bpy.data.materials.new(obj.name)
    mat.roughness = 1.0
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    os.makedirs(os.path.dirname(os.path.abspath(path)) or ".", exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_texcoords=False,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True,
    )
    print("wrote", path, os.path.getsize(path))


def setup_preview():
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 1000
    sc.render.resolution_y = 900
    world = bpy.data.worlds.new("w")
    sc.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.16, 0.17, 0.15, 1)
    mat = bpy.data.materials.new("vc")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.92
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.6
    sun.rotation_euler = (1.0, 0.2, 0.55)
    sc.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
    fill.data.energy = 1.0
    fill.rotation_euler = (1.2, 0.0, -2.0)
    sc.collection.objects.link(fill)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 55
    return sc, cam, mat


def look(cam, loc, tgt):
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def preview(obj, shots):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam, mat = setup_preview()
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for name, loc, tgt in shots:
        look(cam, loc, tgt)
        path = os.path.join(PREVIEW_DIR, f"{name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("preview", name, path)


def emit(builder, filename, shots):
    clear_scene()
    obj = builder()
    export_glb(obj, os.path.join(OUT_DIR, filename))
    preview(obj, shots)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    emit(build_sign, "exit-sign.glb", [
        ("sign-front", (0.2, -2.6, 1.0), (0.15, 0.0, 0.85)),
        ("sign-three", (1.8, -2.0, 1.3), (0.15, 0.0, 0.8)),
        ("sign-side", (2.3, 0.1, 1.0), (0.1, 0.0, 0.8)),
    ])
    emit(build_stele, "exit-stele.glb", [
        ("stele-front", (0.0, -2.6, 0.95), (0.0, 0.0, 0.75)),
        ("stele-three", (1.7, -1.9, 1.2), (0.0, 0.0, 0.7)),
        ("stele-side", (2.2, 0.05, 0.9), (0.0, 0.0, 0.7)),
        ("stele-base", (0.9, -1.3, 0.4), (0.0, 0.0, 0.12)),
    ])
    emit(build_array, "exit-array.glb", [
        ("array-top", (0.0, -0.2, 2.6), (0.0, 0.0, 0.05)),
        ("array-three", (1.8, -1.8, 1.3), (0.0, 0.0, 0.08)),
        ("array-side", (2.2, 0.1, 0.55), (0.0, 0.0, 0.08)),
    ])
    emit(build_mark, "exit-mark.glb", [
        ("mark-front", (0.0, -0.85, 0.10), (0.0, 0.0, 0.08)),
        ("mark-three", (0.45, -0.65, 0.28), (0.0, 0.0, 0.08)),
    ])


if __name__ == "__main__":
    main()
