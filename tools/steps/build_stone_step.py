"""松间石阶：几块风化青石拼成一级踏步。缺角、磨凹、缝里湿苔。宽沿 X，厚沿 Z。"""
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("STEP_OUT", os.path.join(ROOT, "..", "..", "public", "models", "songjie"))
PREVIEW_DIR = os.environ.get("STEP_PREVIEW_DIR", os.path.join(ROOT, "preview"))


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
    for block in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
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


def weather_block(name, w, d, h, seed, chips, cuts=12):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        v.co.x *= w
        v.co.y *= d
        v.co.z *= h
        v.co.z += h * 0.5
    bm.normal_update()

    for v in bm.verts:
        p = v.co.copy()
        nx = p.x / max(w * 0.5, 1e-4)
        ny = p.y / max(d * 0.5, 1e-4)
        edge = max(abs(nx), abs(ny))
        n = fbm(Vector((p.x * 3.4 + seed, p.y * 3.4, p.z * 3.4)), 5)
        grain = fbm(Vector((p.x * 13.0, p.y * 13.0 + seed, p.z * 13.0)), 4)
        pit = fbm(Vector((p.x * 22.0 + seed, p.y * 22.0, p.z * 8.0)), 3)
        push = (n - 0.5) * 0.055 + (grain - 0.5) * 0.028 + (pit - 0.5) * 0.012
        if v.normal.z > 0.5:
            wear = max(0.0, 1.0 - (nx * nx * 0.62 + ny * ny * 0.9))
            v.co.z -= 0.028 * wear
            v.co.z += (n - 0.48) * 0.022
            if pit > 0.62:
                v.co.z -= (pit - 0.62) * 0.05
            push *= 0.45
        if edge > 0.82:
            bite = (edge - 0.82) / 0.18
            wobble = fbm(Vector((p.x * 2.1 + seed, p.y * 2.4, seed)), 4) - 0.5
            v.co.x += wobble * 0.07 * bite
            v.co.y += wobble * 0.05 * bite
            if v.normal.z > 0.15:
                v.co.z -= (0.01 + abs(wobble) * 0.018) * bite
        v.co += v.normal * push
        for cx, cy, cz, r, bite in chips:
            dist = (p - Vector((cx, cy, cz))).length
            if dist < r:
                k = (1.0 - dist / r) ** 1.25
                v.co -= v.normal * bite * k
                v.co.z -= bite * 0.45 * k * max(v.normal.z, 0.0)

    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return obj


def moss_clump(name, loc, scale, seed):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in bm.verts:
        n = fbm(v.co * 2.8 + Vector((seed, seed * 0.7, seed * 1.2)), 4)
        v.co *= 0.62 + n * 0.7
        v.co.z *= 0.38
        if v.co.z < 0:
            v.co.z *= 0.2
    bm.to_mesh(obj.data)
    bm.free()
    obj.location = loc
    obj.scale = scale
    apply_transform(obj)
    return obj


def paint_moss(obj):
    mesh = obj.data
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    moss = rgb("3f6a30")
    moss_d = rgb("27461c")
    for i, v in enumerate(mesh.vertices):
        n = fbm(v.co * 7.0, 3)
        attr.data[i].color = (*mix(moss_d, moss, 0.4 + n * 0.5), 1.0)
    mesh.color_attributes.active_color = attr


def join_objects(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    print("joined", name, "verts", len(obj.data.vertices), "faces", len(obj.data.polygons))
    return obj


def paint(obj):
    mesh = obj.data
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    stone = rgb("6a675c")
    wet = rgb("3f433c")
    dark = rgb("2c2b27")
    worn = rgb("7d786c")
    moss = rgb("3a5c2c")
    moss_d = rgb("243818")
    needle = rgb("3d3020")
    zs = [v.co.z for v in mesh.vertices]
    zmin, zmax = min(zs), max(zs)
    for i, v in enumerate(mesh.vertices):
        p = v.co
        n = fbm(Vector((p.x * 6.2, p.y * 6.2, p.z * 6.2)), 4)
        grain = fbm(Vector((p.x * 18.0, p.y * 18.0, p.z * 10.0)), 3)
        col = mix(dark, stone, 0.38 + n * 0.5)
        col = mix(col, wet, max(0.0, grain - 0.55) * 0.7)
        top = (p.z - zmin) / max(zmax - zmin, 1e-4)
        if top > 0.58:
            col = mix(col, worn, 0.16 + n * 0.22)
            col = mix(col, wet, 0.18)
        # 缝和底沿长苔
        near_joint = abs(abs(p.x) - 0.86) < 0.20 or abs(p.x) > 2.15
        if p.z < zmin + 0.06 or (near_joint and top < 0.92):
            moss_n = fbm(Vector((p.x * 4.0, p.y * 4.0, 2.2)), 3)
            if moss_n > 0.34:
                col = mix(col, mix(moss_d, moss, n), 0.55 + moss_n * 0.4)
        if n > 0.74 and top > 0.7:
            col = mix(col, needle, 0.32)
        attr.data[i].color = (*col, 1.0)
    mesh.color_attributes.active_color = attr


def export_glb(obj, path):
    mat = bpy.data.materials.new(obj.name)
    mat.roughness = 1.0
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    os.makedirs(os.path.dirname(os.path.abspath(path)) or ".", exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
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
    print("wrote", path, os.path.getsize(path), "verts", len(obj.data.vertices))


def setup_preview():
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 1200
    sc.render.resolution_y = 900
    world = bpy.data.worlds.new("w")
    sc.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.12, 0.13, 0.11, 1)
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
    sun.rotation_euler = (0.95, 0.18, 0.62)
    sc.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
    fill.data.energy = 0.9
    fill.rotation_euler = (1.25, 0.0, -2.05)
    sc.collection.objects.link(fill)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 48
    return sc, cam, mat


def look(cam, loc, tgt):
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def place_block(name, loc, rot_z, w, d, h, seed, chips):
    obj = weather_block(name, w, d, h, seed, chips)
    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, rot_z)
    apply_transform(obj)
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    print(name, "x", round(min(xs), 3), round(max(xs), 3), "y", round(min(ys), 3), round(max(ys), 3))
    return obj


def build_variant(name, seed, layout, mosses):
    blocks = []
    for i, spec in enumerate(layout):
        blocks.append(
            place_block(
                f"{name}-b{i}",
                spec["loc"],
                spec["rot"],
                spec["w"],
                spec["d"],
                spec["h"],
                seed + i * 1.7,
                spec["chips"],
            )
        )
    clumps = [moss_clump(f"{name}-m{i}", loc, scale, seed + 8 + i) for i, (loc, scale) in enumerate(mosses)]
    for block in blocks:
        paint(block)
    for clump in clumps:
        paint_moss(clump)
    obj = join_objects(name, [*blocks, *clumps])
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    obj.location = (0.0, 0.0, 0.0)
    apply_transform(obj)
    # 底贴地，方便游戏里按地面高度摆
    zs = [v.co.z for v in obj.data.vertices]
    zmin = min(zs)
    for v in obj.data.vertices:
        v.co.z -= zmin
    obj.data.update()
    return obj


def preview_shots(variants):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam, mat = setup_preview()
    for obj in variants:
        obj.data.materials.clear()
        obj.data.materials.append(mat)

    a, b, c = variants
    shots = [
        ("a-three", [a], (3.6, -3.8, 2.15), (0.0, 0.0, 0.08)),
        ("a-top", [a], (0.05, -0.4, 5.4), (0.0, 0.0, 0.06)),
    ]

    run = []
    for i, src in enumerate((a, b, c, a, b)):
        dup = src.copy()
        dup.data = src.data
        bpy.context.scene.collection.objects.link(dup)
        dup.location = (math.sin(i * 0.7) * 0.16, -i * 2.58, i * 0.03)
        dup.rotation_euler = (0.0, 0.0, math.sin(i * 0.9) * 0.035)
        run.append(dup)
    shots.append(("flight", run, (5.2, -8.8, 3.8), (0.1, -5.1, 0.12)))
    shots.append(("flight-low", run, (1.8, -1.6, 1.05), (0.0, -4.6, 0.1)))

    for name, show, loc, tgt in shots:
        visible = set(show)
        for obj in list(variants) + run:
            obj.hide_render = obj not in visible
        look(cam, loc, tgt)
        path = os.path.join(PREVIEW_DIR, f"{name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("preview", name, path)

    for dup in run:
        bpy.data.objects.remove(dup, do_unlink=True)


def chips_for(w, d, h, seed):
    s = 1 if seed > 0 else -1
    return [
        (s * w * 0.46, -d * 0.42, h * 0.7, 0.22, 0.07),
        (-s * w * 0.44, d * 0.40, h * 0.55, 0.18, 0.055),
        (s * w * 0.20, d * 0.46, h * 0.8, 0.16, 0.04),
    ]


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    clear_scene()

    a = build_variant(
        "stone-step-a",
        1.2,
        [
            {"loc": (-1.68, 0.02, 0.0), "rot": 0.012, "w": 2.08, "d": 2.42, "h": 0.16, "chips": chips_for(2.08, 2.42, 0.16, 1)},
            {"loc": (0.00, -0.01, 0.0), "rot": -0.008, "w": 2.04, "d": 2.48, "h": 0.168, "chips": chips_for(2.04, 2.48, 0.168, -1)},
            {"loc": (1.70, 0.02, 0.0), "rot": 0.01, "w": 2.06, "d": 2.40, "h": 0.158, "chips": chips_for(2.06, 2.40, 0.158, 1)},
        ],
        [
            ((-0.86, -0.55, 0.09), (0.22, 0.78, 0.10)),
            ((-0.84, 0.62, 0.085), (0.20, 0.70, 0.09)),
            ((0.82, -0.48, 0.09), (0.20, 0.74, 0.10)),
            ((0.84, 0.68, 0.085), (0.20, 0.64, 0.09)),
            ((-2.48, -1.08, 0.05), (0.42, 0.26, 0.11)),
            ((2.50, 1.05, 0.05), (0.38, 0.24, 0.10)),
            ((0.05, -1.22, 0.04), (0.92, 0.20, 0.09)),
            ((-0.15, 1.22, 0.04), (0.84, 0.18, 0.08)),
        ],
    )
    export_glb(a, os.path.join(OUT_DIR, "stone-step-a.glb"))

    b = build_variant(
        "stone-step-b",
        3.8,
        [
            {"loc": (-1.58, -0.02, 0.0), "rot": -0.012, "w": 2.32, "d": 2.38, "h": 0.17, "chips": chips_for(2.32, 2.38, 0.17, -1)},
            {"loc": (0.42, 0.01, 0.0), "rot": 0.01, "w": 1.92, "d": 2.46, "h": 0.158, "chips": chips_for(1.92, 2.46, 0.158, 1)},
            {"loc": (1.88, -0.01, 0.0), "rot": -0.01, "w": 1.68, "d": 2.36, "h": 0.165, "chips": chips_for(1.68, 2.36, 0.165, -1)},
        ],
        [
            ((-0.52, -0.58, 0.09), (0.20, 0.76, 0.10)),
            ((1.18, 0.60, 0.085), (0.20, 0.68, 0.09)),
            ((-2.50, 0.98, 0.05), (0.40, 0.24, 0.10)),
            ((2.48, -1.05, 0.05), (0.36, 0.24, 0.10)),
            ((0.10, 1.20, 0.04), (0.86, 0.18, 0.08)),
        ],
    )
    export_glb(b, os.path.join(OUT_DIR, "stone-step-b.glb"))

    c = build_variant(
        "stone-step-c",
        6.4,
        [
            {"loc": (-1.78, 0.01, 0.0), "rot": 0.012, "w": 1.88, "d": 2.44, "h": 0.155, "chips": chips_for(1.88, 2.44, 0.155, 1)},
            {"loc": (-0.16, -0.01, 0.0), "rot": -0.008, "w": 1.96, "d": 2.40, "h": 0.172, "chips": chips_for(1.96, 2.40, 0.172, -1)},
            {"loc": (1.62, 0.01, 0.0), "rot": 0.01, "w": 2.16, "d": 2.46, "h": 0.16, "chips": chips_for(2.16, 2.46, 0.16, 1)},
        ],
        [
            ((-0.98, 0.58, 0.09), (0.20, 0.72, 0.10)),
            ((0.70, -0.62, 0.09), (0.20, 0.74, 0.10)),
            ((2.50, 0.22, 0.05), (0.32, 0.36, 0.10)),
            ((-2.50, -0.98, 0.05), (0.38, 0.24, 0.10)),
            ((-0.08, -1.20, 0.04), (0.88, 0.18, 0.08)),
        ],
    )
    export_glb(c, os.path.join(OUT_DIR, "stone-step-c.glb"))
    if os.environ.get("STEP_PREVIEW", "1") != "0":
        preview_shots([a, b, c])


if __name__ == "__main__":
    main()
