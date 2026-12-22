"""松间石阶：松风古道残碑、半截松风碑。风化颗粒、缺角、阴刻字、湿苔。正面朝 Blender -Y。"""
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("STELE_OUT", os.path.join(ROOT, "..", "..", "public", "models", "songjie"))
PREVIEW_DIR = os.environ.get("STELE_PREVIEW_DIR", os.path.join(ROOT, "preview"))
FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Songti.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
]


def rgb(h):
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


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
    for block in (bpy.data.meshes, bpy.data.curves, bpy.data.fonts, bpy.data.materials):
        for item in list(block):
            block.remove(item)


def load_font():
    for path in FONT_CANDIDATES:
        if os.path.isfile(path):
            return bpy.data.fonts.load(path)
    return None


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


def weather_slab(name, w, h, d, chips, bury=0.0, cuts=16):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        v.co.x *= w
        v.co.y *= d
        v.co.z *= h
        v.co.z += h * 0.5 - bury
    bm.normal_update()
    for v in bm.verts:
        p = v.co
        n = fbm(Vector((p.x * 3.4, p.y * 3.4, p.z * 3.4)), 5)
        grain = fbm(Vector((p.x * 14.0, p.y * 14.0, p.z * 14.0)), 3)
        push = (n - 0.5) * 0.042 + (grain - 0.5) * 0.016
        if abs(p.y + d * 0.5) < 0.035:
            push *= 0.55
        v.co += v.normal * push
        for cx, cy, cz, r, bite in chips:
            dist = (p - Vector((cx, cy, cz))).length
            if dist < r:
                k = (1.0 - dist / r) ** 1.35
                v.co -= v.normal * bite * k
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    print(name, "verts", len(obj.data.vertices))
    return obj


def make_char(char, size, loc, font, sink=0.012):
    curve = bpy.data.curves.new(f"glyph-{char}", "FONT")
    curve.body = char
    curve.size = size
    curve.extrude = 0.0035
    curve.bevel_depth = 0.0005
    curve.resolution_u = 3
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    if font:
        curve.font = font
    obj = bpy.data.objects.new(f"glyph-{char}", curve)
    bpy.context.scene.collection.objects.link(obj)
    # 字贴在碑面上，只鼓出很浅一层，远看像刻进去的槽
    obj.location = (loc[0], loc[1] - 0.0015, loc[2])
    obj.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    obj.select_set(False)
    apply_transform(obj)
    print("glyph", char, "verts", len(obj.data.vertices))
    return obj


def carve(stone, cutters):
    bpy.context.view_layer.objects.active = stone
    stone.select_set(True)
    for cutter in cutters:
        before = len(stone.data.vertices)
        mod = stone.modifiers.new("carve", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.object = cutter
        if hasattr(mod, "solver"):
            try:
                mod.solver = "EXACT"
            except TypeError:
                pass
        bpy.ops.object.modifier_apply(modifier=mod.name)
        after = len(stone.data.vertices)
        print("carve", cutter.name, before, "->", after)
        bpy.data.objects.remove(cutter, do_unlink=True)
        if after < before * 0.4:
            raise RuntimeError("阴刻把碑身切坏了")
    stone.select_set(False)


def moss_clump(name, loc, scale, seed):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in bm.verts:
        n = fbm(v.co * 2.4 + Vector((seed, seed * 0.7, seed * 1.3)), 4)
        v.co *= 0.70 + n * 0.62
        v.co.z *= 0.55
    bm.to_mesh(obj.data)
    bm.free()
    obj.location = loc
    obj.scale = scale
    apply_transform(obj)
    return obj


def join_objects(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    print("joined", name, "verts", len(obj.data.vertices))
    return obj


def paint(obj, moss_z=0.18):
    mesh = obj.data
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    attr = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
    stone = rgb("7f7a70")
    dark = rgb("4a463e")
    moss = rgb("3f6a32")
    moss_d = rgb("2c4a24")
    ink = rgb("3a3832")
    zs = [v.co.z for v in mesh.vertices]
    zmin = min(zs)
    for i, v in enumerate(mesh.vertices):
        p = v.co
        n = fbm(Vector((p.x * 6.0, p.y * 6.0, p.z * 6.0)), 4)
        col = mix(dark, stone, 0.42 + n * 0.52)
        if p.z < zmin + moss_z:
            t = 1.0 - (p.z - zmin) / max(moss_z, 1e-4)
            col = mix(col, mix(moss_d, moss, n), min(1.0, 0.35 + t * 0.9))
        # 阴刻字比碑面更靠里，涂深一点
        if p.y < -0.098:
            col = mix(col, ink, 0.58)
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
    sc.render.resolution_x = 1000
    sc.render.resolution_y = 1100
    world = bpy.data.worlds.new("w")
    sc.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.18, 0.19, 0.16, 1)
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
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4.2
    sun.rotation_euler = (1.05, 0.28, 0.5)
    sc.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
    fill.data.energy = 1.1
    fill.rotation_euler = (1.15, 0.0, -2.1)
    sc.collection.objects.link(fill)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 55
    return sc, cam, mat


def look(cam, loc, tgt):
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def build_standing(font):
    stone = weather_slab(
        "songfeng",
        0.78,
        1.42,
        0.20,
        chips=[
            (0.34, -0.08, 1.28, 0.16, 0.08),
            (-0.36, 0.02, 1.22, 0.13, 0.06),
            (0.30, -0.09, 0.18, 0.12, 0.04),
            (-0.28, 0.08, 0.14, 0.11, 0.04),
        ],
        bury=0.08,
    )
    base = weather_slab("base", 0.98, 0.16, 0.42, chips=[(0.42, 0.1, 0.10, 0.1, 0.025)], bury=0.02, cuts=8)
    glyphs = []
    for ch, z in (("松", 1.16), ("风", 0.94), ("古", 0.72), ("道", 0.50)):
        glyphs.append(make_char(ch, 0.20, (0.0, -0.10, z), font))
    for i, ch in enumerate("五十载"):
        glyphs.append(make_char(ch, 0.085, (-0.14 + i * 0.14, -0.10, 0.30), font))
    mosses = [
        moss_clump("m1", (-0.26, -0.12, 0.07), (0.28, 0.16, 0.13), 1.2),
        moss_clump("m2", (0.28, -0.11, 0.06), (0.26, 0.15, 0.12), 2.4),
        moss_clump("m3", (0.00, 0.12, 0.06), (0.32, 0.14, 0.12), 3.1),
        moss_clump("m4", (0.24, -0.08, 1.18), (0.20, 0.10, 0.09), 4.0),
        moss_clump("m5", (-0.32, -0.02, 0.14), (0.18, 0.12, 0.10), 5.2),
        moss_clump("m6", (0.06, -0.12, 0.09), (0.20, 0.12, 0.09), 5.8),
        moss_clump("m7", (-0.10, -0.11, 0.05), (0.16, 0.10, 0.08), 6.4),
        moss_clump("m8", (0.18, 0.08, 0.08), (0.16, 0.10, 0.08), 7.1),
    ]
    obj = join_objects("songfeng-stele", [stone, base, *glyphs, *mosses])
    paint(obj, moss_z=0.26)
    return obj


def build_half(font):
    stone = weather_slab(
        "half",
        0.56,
        0.42,
        0.11,
        chips=[
            (0.22, -0.04, 0.42, 0.13, 0.07),
            (-0.24, 0.03, 0.40, 0.12, 0.06),
            (0.18, -0.05, 0.08, 0.10, 0.035),
        ],
        bury=0.0,
        cuts=14,
    )
    bm = bmesh.new()
    bm.from_mesh(stone.data)
    for v in bm.verts:
        if v.co.z > 0.30:
            v.co.z -= max(0.0, (v.co.x + 0.10) * 0.28)
    bm.to_mesh(stone.data)
    bm.free()
    glyph = make_char("归", 0.24, (0.0, -0.055, 0.18), font)
    mosses = [
        moss_clump("h1", (-0.16, -0.06, 0.03), (0.18, 0.12, 0.08), 6.1),
        moss_clump("h2", (0.18, 0.02, 0.04), (0.16, 0.11, 0.07), 7.3),
        moss_clump("h3", (0.10, -0.04, 0.30), (0.14, 0.09, 0.06), 8.0),
    ]
    obj = join_objects("stele-half", [stone, glyph, *mosses])
    paint(obj, moss_z=0.12)
    return obj


def preview_shots(standing, half):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam, mat = setup_preview()
    standing.data.materials.clear()
    standing.data.materials.append(mat)
    half.data.materials.clear()
    half.data.materials.append(mat)
    shots = [
        ("standing-front", standing, (0.0, -2.35, 0.78), (0.0, 0.0, 0.70)),
        ("standing-three", standing, (1.45, -2.05, 0.95), (0.0, 0.0, 0.68)),
        ("standing-chars", standing, (0.0, -0.95, 0.86), (0.0, -0.10, 0.82)),
        ("standing-base", standing, (0.42, -0.95, 0.18), (0.0, -0.04, 0.08)),
        ("half-front", half, (0.0, -1.15, 0.24), (0.0, 0.0, 0.18)),
        ("half-three", half, (0.72, -0.95, 0.32), (0.0, 0.0, 0.16)),
    ]
    for name, obj, loc, tgt in shots:
        standing.hide_render = obj != standing
        half.hide_render = obj != half
        look(cam, loc, tgt)
        path = os.path.join(PREVIEW_DIR, f"{name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("preview", name, path)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    clear_scene()
    font = load_font()
    standing = build_standing(font)
    export_glb(standing, os.path.join(OUT_DIR, "songfeng-stele.glb"))
    half = build_half(font)
    export_glb(half, os.path.join(OUT_DIR, "stele-half.glb"))
    preview_shots(standing, half)


if __name__ == "__main__":
    main()
