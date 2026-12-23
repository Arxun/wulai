"""请山台：山脊尽头伸向云海的石台。三面落下，南头接石阶。顶点色，台心在原点，台面朝上。"""
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("PAD_OUT", os.path.join(ROOT, "..", "..", "public", "models", "ridge", "ask-pad.glb"))
PREVIEW_DIR = os.environ.get("PAD_PREVIEW_DIR", os.path.join(ROOT, "preview"))

# 和游戏里 PAD 同一尺寸。Blender +Y 是台尖，朝云海；-Y 接南头石阶。
RX = 17.5
RY = 20.5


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


def outline(theta):
    """掌形轮廓：北头收成台尖，南头留出接石阶的根，两侧有缺角。"""
    c, s = math.cos(theta), math.sin(theta)
    ex = RX * (0.88 + 0.1 * max(0.0, -s))
    ey = RY * (1.08 if s > 0 else 0.86)
    r = 1.0 / math.sqrt((c / ex) ** 2 + (s / ey) ** 2)
    if s > 0.2:
        r *= 1.0 - 0.16 * (s ** 1.25)
    if s < -0.25:
        r *= 1.06 + 0.08 * (-s)
    n = fbm(Vector((c * 3.1, s * 3.1, 0.7)), 5)
    r *= 0.9 + n * 0.16
    chips = (
        (0.42, 0.16, 0.18),
        (1.15, 0.12, 0.14),
        (2.05, 0.18, 0.2),
        (2.85, 0.11, 0.13),
        (3.7, 0.17, 0.19),
        (4.55, 0.13, 0.15),
        (5.35, 0.15, 0.17),
        (5.95, 0.1, 0.12),
    )
    for ang, width, depth in chips:
        d = abs((theta - ang + math.pi) % (2 * math.pi) - math.pi)
        if d < width:
            r *= 1.0 - depth * (1.0 - d / width) ** 1.2
    return r


def crack_cut(x, y):
    # 裂缝错开台心，不要从中间放射出去
    cuts = (
        (0.92, 0.18, 4.2, -6.5, 0.08, 5.4, 0.026),
        (-0.74, 0.42, -6.8, 3.4, 0.07, 4.6, 0.022),
        (0.55, -0.68, 7.1, 5.2, 0.07, 4.2, 0.02),
        (-0.28, -0.86, -3.6, 8.8, 0.06, 3.8, 0.018),
        (0.12, 0.88, 2.4, -9.6, 0.06, 3.4, 0.016),
    )
    cut = 0.0
    for dx, dy, ox, oy, width, length, depth in cuts:
        span = math.hypot(dx, dy) or 1.0
        dx, dy = dx / span, dy / span
        px, py = x - ox, y - oy
        along = px * dx + py * dy
        across = abs(-px * dy + py * dx)
        wobble = (fbm(Vector((x * 0.7, y * 0.7, 8.1)), 3) - 0.5) * 0.05
        if abs(along) < length and across < width + wobble:
            cut = max(cut, (1.0 - across / max(0.02, width + wobble)) ** 1.5 * depth)
    return cut


def top_z(x, y):
    """台面被风磨平，台心踩出浅凹，石面有颗粒、裂缝和缺角。"""
    r = math.hypot(x / RX, y / RY)
    grain = fbm(Vector((x * 0.85, y * 0.85, 1.3)), 5)
    broad = fbm(Vector((x * 0.16, y * 0.16, 2.4)), 4)
    z = (broad - 0.5) * 0.11 + (grain - 0.5) * 0.06
    bowl = math.hypot(x + 0.7, y - 4.0)
    if bowl < 3.5:
        z -= (1.0 - bowl / 3.5) ** 1.2 * 0.26
    elif bowl < 4.3:
        z += (1.0 - abs(bowl - 3.9) / 0.4) * 0.03
    z -= crack_cut(x, y)
    if r > 0.78:
        z -= (r - 0.78) * 0.38
        z -= max(0.0, grain - 0.55) * 0.1
    if y < -14.5:
        z -= min(0.1, (-14.5 - y) * 0.018)
    return z


def thick_at(x, y):
    """三面悬空要有厚度；南头接到山脊，厚度收薄。"""
    south = max(0.0, min(1.0, (-y - 11.0) / 8.5))
    edge = min(1.0, math.hypot(x / RX, y / RY))
    n = fbm(Vector((x * 0.22, y * 0.22, 5.1)), 3)
    base = 2.9 + edge * 0.7 + n * 0.35
    return base * (1.0 - south * 0.74) + 0.38 * south


def build_pad():
    mesh = bpy.data.meshes.new("ask-pad")
    obj = bpy.data.objects.new("ask-pad", mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()

    rings = 36
    segs = 96
    top = []
    bot = []
    top_c = bm.verts.new((0.0, 0.0, top_z(0.0, 0.0)))
    bot_c = bm.verts.new((0.0, 0.0, top_z(0.0, 0.0) - thick_at(0.0, 0.0)))
    for i in range(1, rings + 1):
        t = i / rings
        top_row = []
        bot_row = []
        for j in range(segs):
            theta = (j / segs) * math.pi * 2.0
            rad = outline(theta) * t
            x = math.cos(theta) * rad
            y = math.sin(theta) * rad
            # 边缘再按噪声啃一点，避免光滑椭圆
            if t > 0.8:
                n = fbm(Vector((x * 0.42, y * 0.42, 2.1)), 4)
                x += (n - 0.5) * 0.55
                y += (n - 0.48) * 0.5
            z = top_z(x, y)
            if t > 0.93:
                z -= 0.06 + max(0.0, fbm(Vector((x * 0.7, y * 0.7, 6.2)), 3) - 0.5) * 0.12
            top_row.append(bm.verts.new((x, y, z)))
            drop = thick_at(x, y)
            bz = z - drop
            if t > 0.88:
                bz += (fbm(Vector((x * 0.45, y * 0.45, 4.0)), 3) - 0.5) * 0.55
            shrink = 0.97 if t > 0.9 else 0.99
            bot_row.append(bm.verts.new((x * shrink, y * shrink, bz)))
        top.append(top_row)
        bot.append(bot_row)

    bm.verts.ensure_lookup_table()
    for j in range(segs):
        j2 = (j + 1) % segs
        bm.faces.new((top_c, top[0][j], top[0][j2]))
        bm.faces.new((bot_c, bot[0][j2], bot[0][j]))
    for i in range(rings - 1):
        for j in range(segs):
            j2 = (j + 1) % segs
            bm.faces.new((top[i][j], top[i][j2], top[i + 1][j2], top[i + 1][j]))
            bm.faces.new((bot[i][j], bot[i + 1][j], bot[i + 1][j2], bot[i][j2]))

    # 立面分三段，层理、裂缝和缺角做进体积
    rim = rings - 1
    bands = []
    for band, frac in enumerate((0.28, 0.58, 0.82)):
        row = []
        for j in range(segs):
            v = top[rim][j].co
            x, y = v.x, v.y
            z = v.z - thick_at(x, y) * frac
            n = fbm(Vector((x * 0.7, y * 0.7, 3.3 + band)), 4)
            strata = math.sin(z * 4.6 + n * 2.1)
            crack = 0.0
            for ang in (0.5, 2.2, 3.9, 5.4):
                d = abs((math.atan2(y, x) - ang + math.pi) % (2 * math.pi) - math.pi)
                crack += max(0.0, 0.12 - d) * 1.1
            outward = 0.04 + n * 0.42 + max(0.0, strata) * 0.22 - crack
            if band == 1:
                outward += 0.08
            if band == 2:
                outward -= 0.22
            length = math.hypot(x, y) or 1.0
            row.append(bm.verts.new((x + x / length * outward, y + y / length * outward, z)))
        bands.append(row)
    bm.verts.ensure_lookup_table()
    prev = [top[rim][j] for j in range(segs)]
    for row in bands:
        for j in range(segs):
            j2 = (j + 1) % segs
            bm.faces.new((prev[j], row[j], row[j2], prev[j2]))
        prev = row
    for j in range(segs):
        j2 = (j + 1) % segs
        bm.faces.new((prev[j], bot[rim][j], bot[rim][j2], prev[j2]))

    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = False
    paint(obj)
    return obj


def paint(obj):
    mesh = obj.data
    if "Color" not in mesh.color_attributes:
        mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    attr = mesh.color_attributes["Color"]
    mesh.color_attributes.active_color = attr
    rock, worn, dark, moss, crack, wet = rgb("7d776e"), rgb("c2b8a8"), rgb("3f3c38"), rgb("465632"), rgb("2c2a27"), rgb("4a524c")
    for i, v in enumerate(mesh.vertices):
        n = fbm(v.co * 0.72 + Vector((1.2, 0.4, 2.2)), 5)
        grain = fbm(v.co * 2.4 + Vector((0.3, 1.1, 0.6)), 3)
        col = mix(rock, dark, 0.16 + n * 0.5)
        col = mix(col, rock, grain * 0.18)
        if v.co.z > -0.45:
            col = mix(col, worn, 0.34 + (1.0 - n) * 0.28)
            bowl = math.hypot(v.co.x + 0.7, v.co.y - 4.0)
            if bowl < 3.4:
                col = mix(col, worn, 0.42)
            if crack_cut(v.co.x, v.co.y) > 0.008:
                col = mix(col, crack, 0.38)
        if v.co.z < -0.35:
            col = mix(col, dark, 0.42)
            strata = 0.5 + 0.5 * math.sin(v.co.z * 5.2 + n * 1.7)
            col = mix(col, dark, strata * 0.28)
            if n > 0.55:
                col = mix(col, moss, 0.38)
            if n > 0.72:
                col = mix(col, wet, 0.22)
        attr.data[i].color = (*col, 1.0)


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
    print("wrote", path, os.path.getsize(path), "tris", len(obj.data.polygons))


def setup_preview():
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 1100
    sc.render.resolution_y = 800
    world = bpy.data.worlds.new("w")
    sc.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.55, 0.6, 0.64, 1)
    mat = bpy.data.materials.new("vc")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.96
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.2
    sun.rotation_euler = (0.9, 0.15, 0.6)
    sc.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
    fill.data.energy = 1.1
    fill.rotation_euler = (1.1, 0.0, -2.1)
    sc.collection.objects.link(fill)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 40
    return sc, cam, mat


def look(cam, loc, tgt):
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def preview(obj):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam, mat = setup_preview()
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    shots = [
        ("pad-approach", (0.0, -38.0, 10.0), (0.0, -4.0, -0.2)),
        ("pad-three", (28.0, -26.0, 12.0), (0.0, -2.0, -0.4)),
        ("pad-side", (36.0, 0.0, 6.0), (0.0, 0.0, -0.6)),
        ("pad-top", (0.0, -2.0, 42.0), (0.0, -2.0, 0.0)),
        ("pad-edge", (16.0, 10.0, 1.4), (12.0, 8.0, -0.8)),
        ("pad-bowl", (1.4, -1.2, 4.2), (-0.7, 4.0, -0.12)),
    ]
    for name, loc, tgt in shots:
        look(cam, loc, tgt)
        path = os.path.join(PREVIEW_DIR, f"{name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("preview", name, path)


def main():
    clear_scene()
    obj = build_pad()
    export_glb(obj, OUT)
    if os.environ.get("PAD_PREVIEW", "1") != "0":
        preview(obj)


if __name__ == "__main__":
    main()
