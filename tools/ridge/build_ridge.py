"""对照 ref/ 里的云海、黄山峰、花岗岩崖建模。顶点色，正面朝 Blender -Y。"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("RIDGE_OUT", os.path.join(ROOT, "..", "..", "public", "models", "ridge"))
PREVIEW_DIR = os.environ.get("RIDGE_PREVIEW_DIR", os.path.join(ROOT, "preview"))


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
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.metaballs):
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


def ensure_color(obj):
    mesh = obj.data
    if "Color" not in mesh.color_attributes:
        mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    return mesh.color_attributes["Color"]


def paint_cliff(obj):
    attr = ensure_color(obj)
    rock, dark, moss, wet = rgb("8d8680"), rgb("4a4742"), rgb("5a6a32"), rgb("3f4542")
    for i, v in enumerate(obj.data.vertices):
        n = fbm(v.co * 2.4 + Vector((1.1, 0.3, 2.0)), 5)
        strata = 0.5 + 0.5 * math.sin(v.co.z * 3.6 + n * 1.4)
        col = mix(rock, dark, 0.22 + n * 0.5)
        col = mix(col, dark, strata * 0.28)
        if v.co.z < 2.4:
            col = mix(col, moss, 0.35 + 0.35 * n)
        if n > 0.62 and v.co.y < 0:
            col = mix(col, wet, 0.22)
        attr.data[i].color = (*col, 1.0)


def paint_peak(obj, height):
    attr = ensure_color(obj)
    rock, dark, moss = rgb("7d868c"), rgb("3d474e"), rgb("3f5234")
    for i, v in enumerate(obj.data.vertices):
        n = fbm(v.co * 0.22, 4)
        t = max(0.0, min(1.0, v.co.z / height))
        col = mix(dark, rock, 0.3 + n * 0.55)
        if 0.18 < t < 0.72 and n > 0.58:
            col = mix(col, moss, 0.28)
        attr.data[i].color = (*col, 1.0)


def paint_cloud(obj):
    attr = ensure_color(obj)
    low, high = rgb("b7c4cc"), rgb("f4f7f8")
    zs = [v.co.z for v in obj.data.vertices]
    z0, z1 = min(zs), max(zs)
    span = max(0.2, z1 - z0)
    for i, v in enumerate(obj.data.vertices):
        t = (v.co.z - z0) / span
        n = fbm(v.co * 0.35, 3)
        attr.data[i].color = (*mix(low, high, 0.25 + t * 0.65 + n * 0.1), 1.0)


def add_box(bm, sx, sy, sz, loc, rot_z=0.0, seed=1.0):
    geom = bmesh.ops.create_cube(bm, size=1.0)
    verts = list(geom["verts"])
    c, s = math.cos(rot_z), math.sin(rot_z)
    for v in verts:
        x, y, z = v.co.x * sx, v.co.y * sy, v.co.z * sz
        n = fbm(Vector((x, y, z)) * 3.4 + Vector((seed, 0.2, 0.7)), 3)
        x += (n - 0.5) * 0.05 * sx
        y += (n - 0.48) * 0.06 * sy
        z += (n - 0.5) * 0.04 * sz
        v.co.x = loc[0] + x * c - y * s
        v.co.y = loc[1] + x * s + y * c
        v.co.z = loc[2] + z


def build_cliff():
    """一整面花岗岩崖：层理、裂缝、缺角都做进同一块网格，不摆砖缝。"""
    obj = new_mesh("cliff")
    bm = bmesh.new()
    nx, nz = 36, 48
    width, height, depth = 10.8, 14.6, 2.4
    front = []
    back = []
    for j in range(nz):
        frow, brow = [], []
        z = height * j / (nz - 1)
        for i in range(nx):
            x = -width * 0.5 + width * i / (nx - 1)
            n = fbm(Vector((x * 0.55, z * 0.42, 1.7)), 5)
            strata = math.sin(z * 4.2 + n * 1.6)
            crack = 0.0
            for cx in (-2.3, 1.7):
                crack += max(0.0, 0.28 - abs(x - cx)) * 1.6
            y = -0.15 - n * 0.55 - max(0.0, strata) * 0.18 + crack
            if z < 0.35:
                y -= 0.12
            frow.append(bm.verts.new((x, y, z)))
            brow.append(bm.verts.new((x, y + depth, z)))
        front.append(frow)
        back.append(brow)
    bm.verts.ensure_lookup_table()
    for j in range(nz - 1):
        for i in range(nx - 1):
            bm.faces.new((front[j][i], front[j][i + 1], front[j + 1][i + 1], front[j + 1][i]))
            bm.faces.new((back[j][i], back[j + 1][i], back[j + 1][i + 1], back[j][i + 1]))
    for j in range(nz - 1):
        bm.faces.new((front[j][0], front[j + 1][0], back[j + 1][0], back[j][0]))
        bm.faces.new((front[j][-1], back[j][-1], back[j + 1][-1], front[j + 1][-1]))
    for i in range(nx - 1):
        bm.faces.new((front[0][i], back[0][i], back[0][i + 1], front[0][i + 1]))
        bm.faces.new((front[-1][i], front[-1][i + 1], back[-1][i + 1], back[-1][i]))
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    paint_cliff(obj)
    return obj


def peak_height(x, y, seed):
    r = math.hypot(x * 0.92, y * 1.05)
    envelope = max(0.0, 1.0 - (r / 16.5) ** 1.35)
    ridge = abs(fbm(Vector((x * 0.11, y * 0.11, seed)), 5) - 0.5) * 2.0
    n = fbm(Vector((x * 0.18, y * 0.18, seed + 2.0)), 5)
    crack = abs(math.sin(x * 0.55 + n * 2.0)) * 0.35
    h = envelope * (16.0 + n * 11.0 + ridge * 10.0) - crack * envelope * 4.2
    # 主峰和一座侧峰，轮廓不要对称
    h += envelope * max(0.0, 1.0 - math.hypot(x - 1.8, y + 0.6) / 6.8) * 11.0
    h += envelope * max(0.0, 1.0 - math.hypot(x + 5.2, y - 2.4) / 5.4) * 6.5
    # 竖向石缝
    h -= envelope * max(0.0, 0.22 - abs(math.sin(x * 0.9 + y * 0.25))) * 5.5
    return max(0.0, h)


def build_peak():
    obj = new_mesh("peak")
    bm = bmesh.new()
    res = 42
    span = 34.0
    grid = []
    for j in range(res):
        row = []
        for i in range(res):
            x = -span * 0.5 + span * i / (res - 1)
            y = -span * 0.5 + span * j / (res - 1)
            z = peak_height(x, y, 3.2)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    bm.verts.ensure_lookup_table()
    for j in range(res - 1):
        for i in range(res - 1):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    paint_peak(obj, 36.0)
    return obj


def build_cloud(seed=4, wide=36.0, deep=22.0, tall=6.2, balls=22):
    mball = bpy.data.metaballs.new("cloud")
    mball.resolution = 0.55
    mball.render_resolution = 0.55
    obj = bpy.data.objects.new("cloud", mball)
    bpy.context.scene.collection.objects.link(obj)
    rng = random.Random(seed)
    for i in range(balls):
        el = mball.elements.new()
        el.co = (
            (rng.random() - 0.5) * wide,
            (rng.random() - 0.5) * deep,
            rng.random() * tall * 0.55,
        )
        el.radius = 3.6 + rng.random() * 3.8
        el.stiffness = 2.0
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    mesh = bpy.context.view_layer.objects.active
    # 压扁，顶上再鼓一点
    for v in mesh.data.vertices:
        v.co.z *= 0.72
        n = fbm(v.co * 0.18 + Vector((seed, 0.4, 1.1)), 3)
        v.co.z += (n - 0.45) * 0.55
    paint_cloud(mesh)
    return mesh


def join_if_needed(obj):
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if len(meshes) <= 1:
        return obj
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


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
    bsdf.inputs["Roughness"].default_value = 0.92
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
    cam.data.lens = 50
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
    obj = join_if_needed(obj)
    export_glb(obj, os.path.join(OUT_DIR, filename))
    preview(obj, shots)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    emit(build_cliff, "cliff-face.glb", [
        ("cliff-front", (0.0, -18.5, 7.2), (0.0, -0.4, 6.8)),
        ("cliff-three", (12.5, -14.0, 8.0), (0.0, -0.3, 6.4)),
        ("cliff-side", (16.5, -0.2, 7.0), (0.0, -0.2, 6.4)),
    ])
    emit(build_peak, "far-peak.glb", [
        ("peak-front", (0.0, -62.0, 16.0), (0.0, 0.0, 12.0)),
        ("peak-three", (40.0, -46.0, 18.0), (0.0, 0.0, 12.0)),
    ])
    emit(lambda: build_cloud(4, 28.0, 18.0, 6.4, 36), "cloud-bank.glb", [
        ("cloud-front", (0.0, -38.0, 7.0), (0.0, 0.0, 2.0)),
    ])
    emit(lambda: build_cloud(9, 12.0, 9.0, 4.4, 16), "cloud-puff.glb", [])


if __name__ == "__main__":
    main()
