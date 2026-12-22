"""崖上落下的瀑布。有厚度、豁口和底下的白沫，正面朝 Blender -Y。"""
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("FALL_OUT", os.path.join(ROOT, "..", "..", "public", "models", "ridge"))
PREVIEW_DIR = os.environ.get("FALL_PREVIEW_DIR", os.path.join(ROOT, "preview"))

HEIGHT = 20.0
TOP_W = 3.6
BOT_W = 6.4


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(h):
    return tuple(srgb_to_lin(int(h[i : i + 2], 16) / 255.0) for i in (0, 2, 4))


def mix(a, b, t):
    t = 0.0 if t < 0.0 else 1.0 if t > 1.0 else t
    return tuple(a[i] * (1.0 - t) + b[i] * t for i in range(3))


def fbm(p, octaves=4):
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


def new_obj(name, bm):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def paint(obj):
    mesh = obj.data
    mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    attr = mesh.color_attributes["Color"]
    water = rgb("6aa8b8")
    deep = rgb("2f6270")
    foam = rgb("f3fafb")
    wet = rgb("d5eef2")
    for i, v in enumerate(mesh.vertices):
        t = max(0.0, min(1.0, v.co.z / HEIGHT))
        n = fbm(Vector((v.co.x * 0.55, v.co.z * 0.22, 1.7)), 4)
        streak = fbm(Vector((v.co.x * 1.8, v.co.z * 0.08, 4.2)), 3)
        band = abs(math.sin(v.co.x * 2.7 + n * 1.4))
        foam_k = 0.0
        if t < 0.16:
            foam_k = 0.7 + 0.3 * n
        elif t > 0.88:
            foam_k = 0.45 + 0.4 * streak
        else:
            foam_k = max(0.0, band - 0.55) * 1.6 + max(0.0, streak - 0.35)
        col = mix(deep, water, 0.4 + 0.3 * t)
        col = mix(col, wet, 0.3 + 0.35 * n)
        col = mix(col, foam, min(1.0, foam_k))
        attr.data[i].color = (col[0], col[1], col[2], 1.0)
    mesh.color_attributes.active_color = attr


def add_sheet(bm, width_top, width_bot, x_off, y_off, thick, seed, z0, z1, segs_z=28, segs_x=10):
    front = []
    back = []
    for iz in range(segs_z + 1):
        tz = iz / segs_z
        z = z0 + (z1 - z0) * tz
        half = (width_bot + (width_top - width_bot) * tz) * 0.5
        row_f = []
        row_b = []
        for ix in range(segs_x + 1):
            tx = ix / segs_x
            edge = abs(tx - 0.5) * 2.0
            n = fbm(Vector((tx * 2.4 + seed, tz * 3.2, seed)), 4)
            jag = (n - 0.45) * (0.12 + edge * 1.15)
            if edge > 0.72:
                jag -= 0.38 * (edge - 0.72)
            if tz > 0.94:
                jag += (n - 0.5) * 0.35
            x = x_off + (tx - 0.5) * half * 2.0 + jag
            ridge = math.sin(tx * math.pi * 7.0 + tz * 2.4 + seed) * 0.07
            y = y_off - 0.22 * math.sin(tz * math.pi) - n * 0.1 - ridge
            row_f.append(bm.verts.new((x, y, z)))
            row_b.append(bm.verts.new((x, y + thick, z)))
        front.append(row_f)
        back.append(row_b)
    for iz in range(segs_z):
        for ix in range(segs_x):
            bm.faces.new((front[iz][ix], front[iz][ix + 1], front[iz + 1][ix + 1], front[iz + 1][ix]))
            bm.faces.new((back[iz][ix + 1], back[iz][ix], back[iz + 1][ix], back[iz + 1][ix + 1]))
    for iz in range(segs_z):
        bm.faces.new((front[iz][0], back[iz][0], back[iz + 1][0], front[iz + 1][0]))
        bm.faces.new((back[iz][-1], front[iz][-1], front[iz + 1][-1], back[iz + 1][-1]))
    for ix in range(segs_x):
        bm.faces.new((back[0][ix], back[0][ix + 1], front[0][ix + 1], front[0][ix]))
        bm.faces.new((front[-1][ix], front[-1][ix + 1], back[-1][ix + 1], back[-1][ix]))


def add_splash(bm):
    segs = 28
    rings = 6
    rows = []
    for ir in range(rings + 1):
        tr = ir / rings
        row = []
        for ia in range(segs):
            ang = (ia / segs) * math.tau
            n = fbm(Vector((math.cos(ang) * 1.8, math.sin(ang) * 1.8, tr * 2.2)), 3)
            rad = (0.2 + tr * 3.1) * (0.86 + n * 0.28)
            z = 0.04 + (1.0 - tr) * (1.35 + n * 0.55)
            row.append(bm.verts.new((math.cos(ang) * rad * 1.05, -0.7 + math.sin(ang) * rad * 0.7, z)))
        rows.append(row)
    for ir in range(rings):
        for ia in range(segs):
            ib = (ia + 1) % segs
            bm.faces.new((rows[ir][ia], rows[ir][ib], rows[ir + 1][ib], rows[ir + 1][ia]))
    for i in range(9):
        ang = i * 0.7
        geom = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        cx = math.cos(ang) * (1.1 + 0.35 * (i % 3))
        cy = -0.85 + math.sin(ang) * 0.7
        for v in geom["verts"]:
            v.co.x = v.co.x * 0.55 + cx
            v.co.y = v.co.y * 0.4 + cy
            v.co.z = abs(v.co.z) * 0.38 + 0.12


def build():
    bm = bmesh.new()
    add_sheet(bm, TOP_W, BOT_W, 0.0, 0.0, 0.7, 1.2, 0.15, HEIGHT, 40, 18)
    add_splash(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_obj("waterfall", bm)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    paint(obj)
    mesh = obj.data
    mesh.uv_layers.new(name="UVMap")
    uv = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index]
            uv[li].uv = ((v.co.x + 4.0) / 8.0, v.co.z / HEIGHT)
    return obj


def export_glb(obj, path):
    bpy.ops.object.select_all(action="DESELECT")
    mat = bpy.data.materials.new("fall")
    mat.roughness = 0.35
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
        export_texcoords=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True,
    )
    print("wrote", path, os.path.getsize(path), "tris", len(obj.data.polygons))


def setup_preview():
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 900
    sc.render.resolution_y = 1200
    world = bpy.data.worlds.new("w")
    sc.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.28, 0.3, 0.32, 1)
    mat = bpy.data.materials.new("vc")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.18
    bsdf.inputs["Alpha"].default_value = 0.92
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.0
    sun.rotation_euler = (0.9, 0.2, 0.5)
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 45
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
        ("fall-front", (0.0, -28.0, 10.0), (0.0, 0.0, 9.5)),
        ("fall-three", (16.0, -22.0, 11.0), (0.0, 0.0, 9.0)),
        ("fall-side", (22.0, -2.0, 10.0), (0.0, 0.0, 9.0)),
        ("fall-base", (0.0, -10.0, 2.2), (0.0, -0.2, 1.2)),
    ]
    for name, loc, tgt in shots:
        look(cam, loc, tgt)
        path = os.path.join(PREVIEW_DIR, f"{name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("preview", name, path)


def main():
    clear_scene()
    obj = build()
    export_glb(obj, os.path.join(OUT_DIR, "waterfall.glb"))
    preview(obj)


if __name__ == "__main__":
    main()
