"""山中旧宝箱：木身、铁箍、锁扣。盖子单独一块，铰链在背面。正面朝 Blender -Y。"""
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("CHEST_OUT", os.path.join(ROOT, "..", "..", "public", "models", "props", "chest.glb"))
PREVIEW_DIR = os.environ.get("CHEST_PREVIEW_DIR", os.path.join(ROOT, "preview"))

W, D, H = 0.72, 0.46, 0.34
LID_H = 0.13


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
        freq *= 2.11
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


def weather_box(name, sx, sy, sz, loc, seed, cuts=8, chips=()):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    bm.normal_update()
    for v in bm.verts:
        p = v.co
        n = fbm(Vector((p.x * 7.0 + seed, p.y * 7.0, p.z * 7.0)), 5)
        grain = fbm(Vector((p.x * 18.0, p.y * 4.5 + seed, p.z * 18.0)), 3)
        push = (n - 0.5) * 0.012 + (grain - 0.5) * 0.006
        v.co += v.normal * push
        for cx, cy, cz, r, bite in chips:
            dist = (p - Vector((cx, cy, cz))).length
            if dist < r:
                k = (1.0 - dist / r) ** 1.3
                v.co -= v.normal * bite * k
    bm.to_mesh(obj.data)
    bm.free()
    obj.location = loc
    apply_transform(obj)
    return obj


def band(name, sx, sy, sz, loc):
    return weather_box(name, sx, sy, sz, loc, 2.2, cuts=3)


def join_objects(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    return obj


def paint(obj, iron=False):
    mesh = obj.data
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    wood = rgb("6a4a32")
    wood_d = rgb("3d2a1c")
    wood_w = rgb("8a6240")
    metal = rgb("5a564c")
    metal_d = rgb("2e2c28")
    rust = rgb("6a4030")
    for i, v in enumerate(mesh.vertices):
        p = v.co
        n = fbm(Vector((p.x * 9.0, p.y * 9.0, p.z * 9.0)), 4)
        grain = fbm(Vector((p.x * 3.0, p.y * 22.0, p.z * 3.0)), 3)
        if iron:
            col = mix(metal_d, metal, 0.4 + n * 0.5)
            if n > 0.62:
                col = mix(col, rust, 0.45)
        else:
            col = mix(wood_d, wood, 0.38 + n * 0.5)
            col = mix(col, wood_w, max(0.0, grain - 0.55) * 0.55)
        attr.data[i].color = (*col, 1.0)
    mesh.color_attributes.active_color = attr


def set_origin(obj, loc):
    bpy.context.scene.cursor.location = loc
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    obj.select_set(False)


def build_body():
    floor = weather_box("chest-floor", W - 0.02, D - 0.02, 0.045, (0.0, 0.0, 0.052), 1.0, cuts=5)
    wall_f = weather_box("wall-f", W, 0.045, H, (0.0, -D * 0.5 + 0.022, H * 0.5 + 0.03), 1.2, cuts=7, chips=[(0.30, -0.02, 0.08, 0.06, 0.014)])
    wall_b = weather_box("wall-b", W, 0.045, H, (0.0, D * 0.5 - 0.022, H * 0.5 + 0.03), 1.4, cuts=7)
    wall_l = weather_box("wall-l", 0.045, D - 0.06, H, (-W * 0.5 + 0.022, 0.0, H * 0.5 + 0.03), 1.6, cuts=6, chips=[(-0.02, 0.16, 0.28, 0.05, 0.012)])
    wall_r = weather_box("wall-r", 0.045, D - 0.06, H, (W * 0.5 - 0.022, 0.0, H * 0.5 + 0.03), 1.8, cuts=6)
    feet = [
        weather_box("foot-fl", 0.08, 0.08, 0.04, (-0.28, -0.16, 0.02), 3.0, cuts=2),
        weather_box("foot-fr", 0.08, 0.08, 0.04, (0.28, -0.16, 0.02), 3.2, cuts=2),
        weather_box("foot-bl", 0.08, 0.08, 0.04, (-0.28, 0.16, 0.02), 3.4, cuts=2),
        weather_box("foot-br", 0.08, 0.08, 0.04, (0.28, 0.16, 0.02), 3.6, cuts=2),
    ]
    bands = [
        band("band-l", 0.038, D + 0.03, H + 0.02, (-0.22, 0.0, H * 0.5 + 0.03)),
        band("band-r", 0.038, D + 0.03, H + 0.02, (0.22, 0.0, H * 0.5 + 0.03)),
        band("strap-f", W * 0.55, 0.018, 0.028, (0.0, -D * 0.5 - 0.004, 0.16)),
    ]
    lock = weather_box("lock", 0.09, 0.028, 0.11, (0.0, -D * 0.5 - 0.012, 0.30), 4.0, cuts=3)
    hasp = weather_box("hasp", 0.028, 0.02, 0.05, (0.0, -D * 0.5 - 0.022, 0.30), 4.4, cuts=2)
    for part in (floor, wall_f, wall_b, wall_l, wall_r, *feet):
        paint(part)
    for item in (*bands, lock, hasp):
        paint(item, iron=True)
    obj = join_objects("chest-body", [floor, wall_f, wall_b, wall_l, wall_r, *feet, *bands, lock, hasp])
    obj.name = "chest-body"
    print("body verts", len(obj.data.vertices))
    return obj


def build_lid():
    lid = weather_box(
        "chest-lid",
        W + 0.012,
        D + 0.012,
        LID_H,
        (0.0, 0.0, H + 0.03 + LID_H * 0.5 - 0.016),
        5.1,
        cuts=8,
        chips=[(0.32, -0.18, H + 0.12, 0.06, 0.014), (-0.30, 0.16, H + 0.10, 0.05, 0.012)],
    )
    lip = weather_box("lid-lip", W - 0.06, D - 0.06, 0.03, (0.0, 0.0, H + 0.028), 5.4, cuts=4)
    bands = [
        band("lid-band-l", 0.038, D + 0.03, LID_H + 0.012, (-0.22, 0.0, H + 0.03 + LID_H * 0.5 - 0.016)),
        band("lid-band-r", 0.038, D + 0.03, LID_H + 0.012, (0.22, 0.0, H + 0.03 + LID_H * 0.5 - 0.016)),
    ]
    hinge = weather_box("hinge", W * 0.72, 0.042, 0.032, (0.0, D * 0.5 - 0.006, H + 0.034), 6.0, cuts=2)
    plate = weather_box("lid-plate", 0.08, 0.02, 0.06, (0.0, -D * 0.5 - 0.01, H + 0.02), 6.4, cuts=2)
    paint(lid)
    paint(lip)
    for item in (*bands, hinge, plate):
        paint(item, iron=True)
    obj = join_objects("chest-lid", [lid, lip, *bands, hinge, plate])
    # 铰链在背面顶沿，开盖绕这根轴转
    set_origin(obj, (0.0, D * 0.5, H + 0.03))
    print("lid verts", len(obj.data.vertices), "origin", tuple(round(c, 3) for c in obj.location))
    return obj


def export_glb(objs, path):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        mat = bpy.data.materials.new(obj.name)
        mat.roughness = 1.0
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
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
    bg.inputs[0].default_value = (0.14, 0.15, 0.13, 1)
    mat = bpy.data.materials.new("vc")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.9
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.8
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


def preview(body, lid):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam, mat = setup_preview()
    for obj in (body, lid):
        obj.data.materials.clear()
        obj.data.materials.append(mat)
    shots = [
        ("closed-three", 0.0, (0.85, -1.05, 0.62), (0.0, 0.0, 0.24)),
        ("closed-side", 0.0, (1.25, 0.05, 0.40), (0.0, 0.0, 0.24)),
        ("open-three", math.radians(-108), (0.90, -1.10, 0.78), (0.0, 0.05, 0.32)),
    ]
    for name, rot, loc, tgt in shots:
        lid.rotation_euler = (rot, 0.0, 0.0)
        look(cam, loc, tgt)
        path = os.path.join(PREVIEW_DIR, f"{name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("preview", name, path)
    lid.rotation_euler = (0.0, 0.0, 0.0)


def main():
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    clear_scene()
    body = build_body()
    lid = build_lid()
    export_glb([body, lid], OUT)
    preview(body, lid)


if __name__ == "__main__":
    main()
