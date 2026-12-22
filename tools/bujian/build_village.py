"""不见村：夯土村屋和村西荒废祠堂。门朝 Blender -Y，导出后游戏里朝 +Z。"""
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("VILLAGE_OUT", os.path.join(ROOT, "..", "..", "public", "models", "bujian"))
PREVIEW_DIR = os.environ.get("VILLAGE_PREVIEW_DIR", os.path.join(ROOT, "preview"))
FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Songti.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
]


def rgb(h):
    h = h[1:] if h.startswith("#") else h
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


def mix(a, b, t):
    t = 0.0 if t < 0.0 else 1.0 if t > 1.0 else t
    return tuple(a[i] * (1.0 - t) + b[i] * t for i in range(3))


def fbm(p, octaves=4):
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


def box(name, cx, cy, cz, sx, sy, sz, cuts=1):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    if cuts:
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        v.co.x = v.co.x * sx + cx
        v.co.y = v.co.y * sy + cy
        v.co.z = v.co.z * sz + cz
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def cylinder(name, cx, cy, cz, radius, depth, segs=10):
    obj = new_mesh(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius,
        radius2=radius * 0.96,
        depth=depth,
    )
    for v in bm.verts:
        v.co.x += cx
        v.co.y += cy
        v.co.z += cz
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def weather(obj, amp, seed=0.0):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    tag = seed or (sum(ord(c) for c in obj.name) % 19) * 0.37
    for v in bm.verts:
        p = v.co
        n = v.normal
        wobble = fbm(Vector((p.x * 1.7 + tag, p.y * 1.7, p.z * 1.7)))
        chip = max(0.0, wobble - 0.18) * amp * 2.4
        v.co += n * ((wobble - 0.04) * amp - chip)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def paint(obj, base, dark=None, moss=None, grain=1.8, streak=0.0):
    mesh = obj.data
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    base_c = rgb(base) if isinstance(base, str) else base
    dark_c = rgb(dark) if isinstance(dark, str) else (dark or mix(base_c, (0.08, 0.07, 0.06), 0.45))
    moss_c = rgb(moss) if isinstance(moss, str) else moss
    zs = [v.co.z for v in mesh.vertices]
    zmin = min(zs) if zs else 0.0
    seed = (sum(ord(c) for c in obj.name) % 23) * 0.19
    for i, v in enumerate(mesh.vertices):
        p = v.co
        n = fbm(Vector((p.x * grain + seed, p.y * grain, p.z * grain)))
        col = mix(dark_c, base_c, 0.28 + n * 0.62)
        if streak:
            band = 0.5 + 0.5 * math.sin(p.z * 9.0 + p.x * 1.6 + seed)
            col = mix(col, dark_c, band * streak)
        if moss_c and p.z < zmin + 0.55:
            col = mix(col, moss_c, 0.22 + n * 0.28)
        attr.data[i].color = (*col, 1.0)
    mesh.color_attributes.active_color = attr
    if hasattr(mesh.color_attributes, "render_color_index"):
        mesh.color_attributes.render_color_index = 0
    return obj


def paint_roof_tiles(obj, base, dark):
    mesh = obj.data
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    base_c, dark_c = rgb(base), rgb(dark)
    for i, v in enumerate(mesh.vertices):
        p = v.co
        n = fbm(Vector((p.x * 3.4, p.y * 3.4, p.z * 3.4)))
        row = 0.5 + 0.5 * math.sin(p.y * 18.0)
        seam = 0.5 + 0.5 * math.sin(p.x * 14.0)
        col = mix(dark_c, base_c, 0.3 + n * 0.5)
        col = mix(col, dark_c, row * 0.38 + seam * 0.12)
        attr.data[i].color = (*col, 1.0)
    mesh.color_attributes.active_color = attr
    return obj


def apply_xform(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def join_objects(name, objs):
    for obj in objs:
        if obj.data.color_attributes.get("Color") is None:
            paint(obj, "#8a7358", "#5a4634")
        apply_xform(obj)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    out = bpy.context.view_layer.objects.active
    out.name = name
    mesh = out.data
    attr = mesh.color_attributes.get("Color")
    if attr is None:
        raise RuntimeError(f"{name} 合并后没有顶点色")
    if attr.domain != "POINT":
        acc = [(0.0, 0.0, 0.0, 0.0)] * len(mesh.vertices)
        cnt = [0] * len(mesh.vertices)
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                c = attr.data[li].color
                acc[vi] = (acc[vi][0] + c[0], acc[vi][1] + c[1], acc[vi][2] + c[2], 1.0)
                cnt[vi] += 1
        for old in list(mesh.color_attributes):
            mesh.color_attributes.remove(old)
        attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
        for i, c in enumerate(acc):
            n = max(1, cnt[i])
            attr.data[i].color = (c[0] / n, c[1] / n, c[2] / n, 1.0)
    mesh.color_attributes.active_color = mesh.color_attributes["Color"]
    if hasattr(mesh.color_attributes, "render_color_index"):
        mesh.color_attributes.render_color_index = 0
    out.data.update()
    print("joined", name, "colors", len(mesh.color_attributes), "verts", len(mesh.vertices))
    return out


def gable_roof(name, w, d, z_eave, rise, thick):
    obj = new_mesh(name)
    bm = bmesh.new()
    hw, hd = w * 0.5, d * 0.5
    outer = [
        (-hw, -hd, z_eave),
        (hw, -hd, z_eave),
        (hw, 0.0, z_eave + rise),
        (-hw, 0.0, z_eave + rise),
        (-hw, hd, z_eave),
        (hw, hd, z_eave),
    ]
    inner = [
        (-hw + 0.05, -hd + 0.1, z_eave - thick),
        (hw - 0.05, -hd + 0.1, z_eave - thick),
        (hw - 0.05, 0.0, z_eave + rise - thick),
        (-hw + 0.05, 0.0, z_eave + rise - thick),
        (-hw + 0.05, hd - 0.1, z_eave - thick),
        (hw - 0.05, hd - 0.1, z_eave - thick),
    ]
    ov = [bm.verts.new(p) for p in outer]
    iv = [bm.verts.new(p) for p in inner]
    bm.faces.new([ov[0], ov[1], ov[2], ov[3]])
    bm.faces.new([ov[3], ov[2], ov[5], ov[4]])
    bm.faces.new([iv[3], iv[2], iv[1], iv[0]])
    bm.faces.new([iv[4], iv[5], iv[2], iv[3]])
    bm.faces.new([ov[0], iv[0], iv[1], ov[1]])
    bm.faces.new([ov[5], iv[5], iv[4], ov[4]])
    bm.faces.new([ov[0], ov[3], iv[3], iv[0]])
    bm.faces.new([ov[3], ov[4], iv[4], iv[3]])
    bm.faces.new([ov[1], iv[1], iv[2], ov[2]])
    bm.faces.new([ov[2], iv[2], iv[5], ov[5]])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def gable_wall(name, x, d, z0, rise, thick):
    obj = new_mesh(name)
    bm = bmesh.new()
    hd = d * 0.5
    hx = thick * 0.5
    pts = [
        (x - hx, -hd, z0),
        (x + hx, -hd, z0),
        (x + hx, 0.0, z0 + rise),
        (x - hx, 0.0, z0 + rise),
        (x - hx, hd, z0),
        (x + hx, hd, z0),
    ]
    vs = [bm.verts.new(p) for p in pts]
    bm.faces.new([vs[0], vs[2], vs[4]])
    bm.faces.new([vs[1], vs[5], vs[3]])
    bm.faces.new([vs[0], vs[1], vs[3], vs[2]])
    bm.faces.new([vs[2], vs[3], vs[5], vs[4]])
    bm.faces.new([vs[0], vs[4], vs[5], vs[1]])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def tile_rows(parts, w, d, z_eave, rise, prefix, missing=()):
    hw, hd = w * 0.5, d * 0.5
    rows = 7
    cols = max(8, int(w / 0.38))
    for side, ysign in (("f", -1.0), ("b", 1.0)):
        for r in range(rows):
            t = (r + 0.45) / rows
            y = ysign * hd * (1.0 - t)
            z = z_eave + rise * t + 0.03
            for c in range(cols):
                if (side, r, c) in missing:
                    continue
                x = -hw + 0.22 + (w - 0.44) * (c + 0.5) / cols
                tile = box(f"{prefix}{side}{r}_{c}", x, y, z, 0.34, 0.2, 0.045, cuts=0)
                parts.append(tile)


def plank_door(parts, cx, cy, z0, door_w, door_h, leaves=2, ajar=0.0):
    frame_t = 0.09
    parts.append(box("sill", cx, cy - 0.02, z0 + 0.05, door_w + 0.18, 0.16, 0.1, cuts=0))
    parts.append(box("jamb-l", cx - door_w * 0.5, cy - 0.03, z0 + door_h * 0.5, frame_t, 0.12, door_h, cuts=0))
    parts.append(box("jamb-r", cx + door_w * 0.5, cy - 0.03, z0 + door_h * 0.5, frame_t, 0.12, door_h, cuts=0))
    parts.append(box("lintel", cx, cy - 0.04, z0 + door_h + 0.04, door_w + 0.22, 0.14, 0.12, cuts=0))
    leaf_w = (door_w - 0.08) / leaves
    for i in range(leaves):
        side = -1 if i == 0 else 1
        open_y = ajar * (0.18 if i == 0 else 0.0)
        lx = cx + (i - (leaves - 1) * 0.5) * leaf_w
        ly = cy - 0.07 - open_y
        parts.append(box(f"leaf{i}", lx, ly, z0 + door_h * 0.5, leaf_w - 0.03, 0.05, door_h - 0.1, cuts=1))
        boards = 4
        for b in range(boards):
            bx = lx - leaf_w * 0.32 + b * (leaf_w * 0.64 / max(1, boards - 1))
            parts.append(box(f"plank{i}{b}", bx, ly - 0.03, z0 + door_h * 0.5, 0.035, 0.02, door_h - 0.16, cuts=0))
        parts.append(box(f"rail-t{i}", lx, ly - 0.035, z0 + door_h * 0.78, leaf_w - 0.08, 0.025, 0.07, cuts=0))
        parts.append(box(f"rail-b{i}", lx, ly - 0.035, z0 + door_h * 0.22, leaf_w - 0.08, 0.025, 0.07, cuts=0))
        ring = cylinder(f"ring{i}", 0, 0, 0, 0.055, 0.03, segs=8)
        ring.location = (lx + side * leaf_w * 0.18, ly - 0.07, z0 + door_h * 0.48)
        ring.rotation_euler = (math.pi / 2, 0, 0)
        parts.append(ring)


def lattice_window(parts, cx, cy, cz, ww, hh, out=-1.0, axis="y"):
    if axis == "y":
        face = cy + out * 0.16
        parts.append(box("wframe", cx, face, cz, ww, 0.08, hh, cuts=0))
        parts.append(box("wpane", cx, face + out * 0.02, cz, ww - 0.1, 0.03, hh - 0.1, cuts=0))
        for i, ox in enumerate((-ww * 0.22, 0.0, ww * 0.22)):
            parts.append(box(f"wv{i}", cx + ox, face + out * 0.04, cz, 0.03, 0.03, hh - 0.12, cuts=0))
        for i, oz in enumerate((-hh * 0.22, 0.0, hh * 0.22)):
            parts.append(box(f"wh{i}", cx, face + out * 0.04, cz + oz, ww - 0.12, 0.03, 0.03, cuts=0))
        return
    face = cx + out * 0.16
    parts.append(box("wframe", face, cy, cz, 0.08, ww, hh, cuts=0))
    parts.append(box("wpane", face + out * 0.02, cy, cz, 0.03, ww - 0.1, hh - 0.1, cuts=0))
    for i, oy in enumerate((-ww * 0.22, 0.0, ww * 0.22)):
        parts.append(box(f"wv{i}", face + out * 0.04, cy + oy, cz, 0.03, 0.03, hh - 0.12, cuts=0))
    for i, oz in enumerate((-hh * 0.22, 0.0, hh * 0.22)):
        parts.append(box(f"wh{i}", face + out * 0.04, cy, cz + oz, 0.03, ww - 0.12, 0.03, cuts=0))


def wall_courses(parts, cx, cy, cz, sx, sy, sz, prefix, step=0.28):
    z = cz - sz * 0.5 + 0.22
    i = 0
    while z < cz + sz * 0.5 - 0.12:
        parts.append(box(f"{prefix}{i}", cx, cy, z, sx, sy, 0.035, cuts=0))
        z += step
        i += 1


def stone_plinth(parts, w, d, h=0.34):
    parts.append(box("plinth", 0, 0, h * 0.5, w + 0.42, d + 0.46, h, cuts=2))
    nx = max(4, int(w / 0.7))
    ny = max(3, int(d / 0.7))
    for i in range(nx):
        x = -w * 0.5 + (i + 0.5) * w / nx
        for y in (-d * 0.5 - 0.08, d * 0.5 + 0.08):
            parts.append(box(f"stone{i}{y:.1f}", x, y, h * 0.42, w / nx - 0.06, 0.18, h * 0.72, cuts=0))
    for i in range(ny):
        y = -d * 0.5 + (i + 0.5) * d / ny
        for x in (-w * 0.5 - 0.08, w * 0.5 + 0.08):
            parts.append(box(f"stonex{i}{x:.1f}", x, y, h * 0.42, 0.18, d / ny - 0.06, h * 0.72, cuts=0))


def finish_part(obj, color, dark, moss=None, amp=0.02, roof=False):
    weather(obj, amp)
    if roof:
        paint_roof_tiles(obj, color, dark)
    else:
        paint(obj, color, dark, moss)
    return obj


def make_char(text, size, loc, font):
    curve = bpy.data.curves.new("glyph", "FONT")
    curve.body = text
    curve.size = size
    curve.extrude = 0.018
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    if font:
        curve.font = font
    obj = bpy.data.objects.new("glyph", curve)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (math.pi / 2, 0, 0)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    glyph = bpy.context.view_layer.objects.active
    paint(glyph, "#3a2a1c", "#24180f")
    return glyph


def build_house(kind):
    wide = kind == "elder"
    w = 7.2 if wide else 6.5
    d = 5.5 if wide else 5.0
    wall_h = 2.55
    z0 = 0.34
    parts = []
    stone_plinth(parts, w, d, 0.34)

    door_w, door_h = 1.22, 2.05
    front_y = -d * 0.5
    side = (w - door_w) * 0.5
    win_z = 1.58
    walls = [
        ("fl", -door_w * 0.5 - side * 0.5, front_y, z0 + wall_h * 0.5, side, 0.28, wall_h, 4),
        ("fr", door_w * 0.5 + side * 0.5, front_y, z0 + wall_h * 0.5, side, 0.28, wall_h, 4),
        ("ft", 0, front_y, z0 + door_h + (wall_h - door_h) * 0.5, door_w + 0.04, 0.28, wall_h - door_h, 2),
        ("bk", 0, d * 0.5, z0 + wall_h * 0.5, w, 0.28, wall_h, 4),
        ("lf", -w * 0.5, 0, z0 + wall_h * 0.5, 0.28, d, wall_h, 4),
        ("rt", w * 0.5, 0, z0 + wall_h * 0.5, 0.28, d, wall_h, 4),
    ]
    for spec in walls:
        parts.append(box(*spec))

    plank_door(parts, 0, front_y, z0, door_w, door_h, leaves=2)
    lattice_window(parts, -w * 0.28, front_y, win_z, 0.72, 0.62, out=-1.0)
    lattice_window(parts, w * 0.28, front_y, win_z, 0.72, 0.62, out=-1.0)
    lattice_window(parts, -w * 0.5, 0.4, win_z, 0.62, 0.54, out=-1.0, axis="x")
    lattice_window(parts, w * 0.5, -0.3, win_z, 0.62, 0.54, out=1.0, axis="x")
    if wide:
        lattice_window(parts, 0, d * 0.5, win_z, 0.68, 0.56, out=1.0)
    wall_courses(parts, -door_w * 0.5 - side * 0.5, front_y - 0.15, z0 + wall_h * 0.5, side - 0.08, 0.04, wall_h, "cfl")
    wall_courses(parts, door_w * 0.5 + side * 0.5, front_y - 0.15, z0 + wall_h * 0.5, side - 0.08, 0.04, wall_h, "cfr")
    wall_courses(parts, 0, d * 0.5 + 0.15, z0 + wall_h * 0.5, w - 0.2, 0.04, wall_h, "cbk")
    wall_courses(parts, -w * 0.5 - 0.15, 0, z0 + wall_h * 0.5, 0.04, d - 0.2, wall_h, "clf")
    wall_courses(parts, w * 0.5 + 0.15, 0, z0 + wall_h * 0.5, 0.04, d - 0.2, wall_h, "crt")

    for sx in (-1, 1):
        parts.append(box("post", sx * (w * 0.5 - 0.04), front_y - 0.06, z0 + wall_h * 0.5, 0.16, 0.16, wall_h + 0.06, cuts=1))
        parts.append(box("postb", sx * (w * 0.5 - 0.04), d * 0.5 + 0.04, z0 + wall_h * 0.5, 0.14, 0.14, wall_h, cuts=1))
        parts.append(box("beam", 0, front_y - 0.08, z0 + wall_h - 0.06, w - 0.1, 0.12, 0.12, cuts=0))

    eave = 0.58
    roof_z = z0 + wall_h - 0.02
    rise = 1.38
    parts.append(gable_roof("roof", w + eave * 2, d + eave * 2, roof_z, rise, 0.16))
    parts.append(gable_wall("gable-l", -w * 0.5, d + 0.06, roof_z - 0.02, rise + 0.02, 0.26))
    parts.append(gable_wall("gable-r", w * 0.5, d + 0.06, roof_z - 0.02, rise + 0.02, 0.26))
    parts.append(box("ridge", 0, 0, roof_z + rise + 0.05, w + eave * 1.4, 0.18, 0.12, cuts=0))
    tile_rows(parts, w + eave * 1.7, d + eave * 1.7, roof_z, rise, "t")
    parts.append(box("step", 0, front_y - 0.52, 0.1, 1.5, 0.58, 0.2, cuts=1))
    parts.append(box("step2", 0, front_y - 0.28, 0.22, 1.28, 0.32, 0.16, cuts=0))

    finished = []
    for obj in parts:
        name = obj.name
        if name.startswith("roof") or name.startswith("t") or name.startswith("ridge"):
            finished.append(finish_part(obj, "#4a4036", "#2c2620", amp=0.012, roof=True))
        elif name.startswith("plinth") or name.startswith("stone") or name.startswith("step"):
            finished.append(finish_part(obj, "#6d675e", "#4a453e", moss="#3d4a32", amp=0.025))
        elif any(name.startswith(k) for k in ("leaf", "plank", "rail", "jamb", "lintel", "sill", "ring", "post", "beam", "wframe", "wv", "wh")):
            finished.append(finish_part(obj, "#4a3222", "#2a1c12", amp=0.008))
        elif name.startswith("wpane"):
            finished.append(finish_part(obj, "#cbb98a", "#8a7350", amp=0.004))
        elif name.startswith("c"):
            finished.append(finish_part(obj, "#6e4e34", "#4a3224", amp=0.006))
        elif name.startswith("gable"):
            finished.append(finish_part(obj, "#8a6a48", "#5a4030", moss="#3f4c34", amp=0.02))
        else:
            finished.append(finish_part(obj, "#9a7350", "#6a4a32", moss="#3f4c34", amp=0.028))
    return join_objects(f"house-{kind}", finished)


def build_shrine(font):
    w, d = 9.4, 7.2
    wall_h = 3.15
    z0 = 0.5
    parts = []
    parts.append(box("platform", 0, 0.1, 0.25, w + 1.7, d + 2.0, 0.5, cuts=3))
    parts.append(box("stair", 0, -d * 0.5 - 1.05, 0.16, 2.3, 1.0, 0.32, cuts=1))
    parts.append(box("stair2", 0, -d * 0.5 - 0.62, 0.32, 2.1, 0.42, 0.18, cuts=0))

    door_w, door_h = 1.9, 2.48
    front_y = -d * 0.5
    side = (w - door_w) * 0.5
    for spec in (
        ("sfl", -door_w * 0.5 - side * 0.5, front_y, z0 + wall_h * 0.5, side, 0.36, wall_h, 5),
        ("sfr", door_w * 0.5 + side * 0.5, front_y, z0 + wall_h * 0.5, side, 0.36, wall_h, 5),
        ("sft", 0, front_y, z0 + door_h + (wall_h - door_h) * 0.5, door_w + 0.06, 0.36, wall_h - door_h, 2),
        ("sb", 0, d * 0.5, z0 + wall_h * 0.5, w, 0.36, wall_h, 5),
        ("sl", -w * 0.5, 0, z0 + wall_h * 0.5, 0.36, d, wall_h, 5),
        ("sr", w * 0.5, 0, z0 + wall_h * 0.5, 0.36, d, wall_h, 5),
    ):
        parts.append(box(*spec))

    for sx in (-1.75, 1.75):
        parts.append(cylinder("col", sx, front_y - 1.08, z0 + 1.48, 0.16, 2.96, segs=10))
        parts.append(box("base", sx, front_y - 1.08, z0 + 0.12, 0.46, 0.46, 0.24, cuts=1))
        parts.append(box("cap", sx, front_y - 1.08, z0 + 2.98, 0.38, 0.38, 0.12, cuts=0))
    parts.append(box("beam", 0, front_y - 1.08, z0 + 3.12, 4.1, 0.26, 0.22, cuts=1))
    plank_door(parts, 0, front_y, z0, door_w, door_h, leaves=2, ajar=1.0)
    lattice_window(parts, -w * 0.32, front_y, 1.85, 0.7, 0.58, out=-1.0)
    lattice_window(parts, w * 0.32, front_y, 1.85, 0.58, 0.58, out=-1.0)
    wall_courses(parts, -door_w * 0.5 - side * 0.5, front_y - 0.19, z0 + wall_h * 0.5, side - 0.1, 0.04, wall_h, "csfl", 0.22)
    wall_courses(parts, door_w * 0.5 + side * 0.5, front_y - 0.19, z0 + wall_h * 0.5, side - 0.1, 0.04, wall_h, "csfr", 0.22)
    wall_courses(parts, 0, d * 0.5 + 0.19, z0 + wall_h * 0.5, w - 0.2, 0.04, wall_h, "csbk", 0.22)
    wall_courses(parts, -w * 0.5 - 0.19, 0, z0 + wall_h * 0.5, 0.04, d - 0.2, wall_h, "csl", 0.22)
    wall_courses(parts, w * 0.5 + 0.19, 0, z0 + wall_h * 0.5, 0.04, d - 0.2, wall_h, "csr", 0.22)

    roof_z = z0 + wall_h - 0.04
    rise = 1.88
    eave = 0.82
    parts.append(gable_roof("sroof", w + eave * 2, d + eave * 2.05, roof_z, rise, 0.2))
    parts.append(gable_wall("sg-l", -w * 0.5, d + 0.08, roof_z - 0.03, rise + 0.02, 0.32))
    parts.append(gable_wall("sg-r", w * 0.5, d + 0.08, roof_z - 0.03, rise + 0.02, 0.32))
    parts.append(box("sridge", 0, 0, roof_z + rise + 0.05, w + eave * 1.35, 0.22, 0.13, cuts=0))
    tile_rows(parts, w + eave * 1.7, d + eave * 1.7, roof_z, rise, "st", missing={("f", 2, 3), ("f", 4, 8), ("b", 3, 5)})

    parts.append(box("plaque", 0, front_y - 1.24, z0 + 3.28, 1.55, 0.08, 0.58, cuts=1))
    glyph = make_char("祠", 0.42, (0.0, front_y - 1.32, z0 + 3.28), font)
    parts.append(glyph)

    yard_w, yard_d = 12.2, 12.0
    for spec in (
        ("yl", -yard_w * 0.5, 0.15, 0.58, 0.28, yard_d, 0.98),
        ("yr", yard_w * 0.5, 0.15, 0.58, 0.28, yard_d, 0.98),
        ("yb", 0, yard_d * 0.5, 0.58, yard_w, 0.28, 0.98),
        ("yfl", -3.2, -yard_d * 0.5, 0.58, 5.2, 0.28, 0.98),
        ("yfr", 3.2, -yard_d * 0.5, 0.58, 5.2, 0.28, 0.98),
    ):
        parts.append(box(*spec, cuts=3))
    parts.append(box("ypost-l", -1.15, -yard_d * 0.5, 1.15, 0.2, 0.2, 2.1, cuts=0))
    parts.append(box("ypost-r", 1.15, -yard_d * 0.5, 1.15, 0.2, 0.2, 2.1, cuts=0))
    parts.append(box("ylintel", 0, -yard_d * 0.5, 2.22, 2.55, 0.18, 0.16, cuts=0))
    parts.append(box("yroof", 0, -yard_d * 0.5, 2.4, 2.9, 0.55, 0.1, cuts=0))

    parts.append(box("altar", 0, 1.45, 0.82, 2.05, 0.72, 0.58, cuts=1))
    parts.append(cylinder("censer", 0, 0.82, 1.22, 0.16, 0.26, segs=8))
    parts.append(box("tablet", 0, 1.72, 1.28, 0.28, 0.06, 0.42, cuts=0))

    finished = []
    for obj in parts:
        name = obj.name
        if name.startswith("sroof") or name.startswith("st") or name.startswith("sridge"):
            finished.append(finish_part(obj, "#3f3a34", "#26231f", amp=0.014, roof=True))
        elif name.startswith("platform") or name.startswith("stair") or name.startswith("base") or name.startswith("plinth"):
            finished.append(finish_part(obj, "#6a645c", "#47423c", moss="#354430", amp=0.03))
        elif name.startswith("col") or name.startswith("cap") or name.startswith("beam") or name.startswith("ypost") or name.startswith("ylintel") or name.startswith("yroof"):
            finished.append(finish_part(obj, "#4a3424", "#2c1e14", amp=0.01))
        elif name.startswith("cs"):
            finished.append(finish_part(obj, "#5c564c", "#3e3a34", amp=0.006))
        elif any(name.startswith(k) for k in ("leaf", "plank", "rail", "jamb", "lintel", "sill", "ring", "wframe", "wv", "wh")):
            finished.append(finish_part(obj, "#3d2a1c", "#24180f", amp=0.01))
        elif name.startswith("wpane"):
            finished.append(finish_part(obj, "#8a7a58", "#4a4030", amp=0.004))
        elif name.startswith("plaque"):
            finished.append(finish_part(obj, "#b7a57a", "#6a5a3a", moss="#3a4a32", amp=0.01))
        elif name == "glyph" or name.startswith("glyph"):
            finished.append(obj)
        elif name.startswith("altar") or name.startswith("tablet"):
            finished.append(finish_part(obj, "#5a4634", "#32261c", amp=0.012))
        elif name.startswith("censer"):
            finished.append(finish_part(obj, "#5a5348", "#2e2a26", amp=0.008))
        elif name.startswith("y"):
            finished.append(finish_part(obj, "#6e675c", "#4a453c", moss="#354430", amp=0.03))
        elif name.startswith("sg"):
            finished.append(finish_part(obj, "#7a7368", "#524c44", moss="#354430", amp=0.024))
        else:
            finished.append(finish_part(obj, "#8a8174", "#5c564c", moss="#354430", amp=0.032))
    return join_objects("shrine", finished)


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
    sc.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("w")
    sc.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.28, 0.3, 0.27, 1)
    mat = bpy.data.materials.new("vc")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 1
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    attr.attribute_type = "GEOMETRY"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.4
    sun.rotation_euler = (0.95, 0.22, 0.55)
    sc.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
    fill.data.energy = 1.1
    fill.rotation_euler = (1.2, 0.0, -2.2)
    sc.collection.objects.link(fill)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 35
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc, cam, mat


def look(cam, loc, tgt):
    cam.location = loc
    direction = Vector(tgt) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def preview_shots(objs):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam, mat = setup_preview()
    shots = [
        ("house-front", objs["house"], (0.0, -12.8, 3.2), (0.0, -0.3, 2.0)),
        ("house-three", objs["house"], (8.6, -10.0, 4.0), (0.0, -0.2, 1.9)),
        ("house-door", objs["house"], (0.0, -5.4, 1.7), (0.0, -2.4, 1.5)),
        ("shrine-front", objs["shrine"], (0.0, -16.2, 4.4), (0.0, -0.5, 2.4)),
        ("shrine-three", objs["shrine"], (11.6, -13.0, 5.2), (0.0, -0.3, 2.3)),
        ("shrine-door", objs["shrine"], (0.0, -9.4, 2.8), (0.0, -3.3, 2.0)),
    ]
    for name, obj, loc, tgt in shots:
        for other in objs.values():
            other.hide_render = other != obj
            other.data.materials.clear()
            other.data.materials.append(mat)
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
    house = build_house("plain")
    export_glb(house, os.path.join(OUT_DIR, "house.glb"))
    elder = build_house("elder")
    export_glb(elder, os.path.join(OUT_DIR, "house-elder.glb"))
    shrine = build_shrine(font)
    export_glb(shrine, os.path.join(OUT_DIR, "shrine.glb"))
    preview_shots({"house": house, "shrine": shrine})


if __name__ == "__main__":
    main()
