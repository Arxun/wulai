"""怪物建模共用工具：放样、破布、骨骼、动作、预览和导出。"""
import math
import os

import bmesh
import bpy
from mathutils import Euler, Vector, noise


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def mix(a, b, t):
    t = clamp(t)
    return tuple(a[i] * (1.0 - t) + b[i] * t for i in range(3))


def fbm(p, octaves=4):
    v = 0.0
    amp = 0.5
    f = 1.0
    for _ in range(octaves):
        v += amp * noise.noise(p * f)
        f *= 2.03
        amp *= 0.5
    return v


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions, bpy.data.materials):
        for item in list(block):
            block.remove(item)


def new_mesh(name):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj, bmesh.new()


def finish(obj, bm):
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def loft(bm, rings, cap_start=False, cap_end=False, close=True):
    grid = []
    n = len(rings[0])
    for ring_pts in rings:
        grid.append([bm.verts.new(co) for co in ring_pts])
    last = n if close else n - 1
    for ri in range(len(grid) - 1):
        for ci in range(last):
            cj = (ci + 1) % n
            bm.faces.new((grid[ri][ci], grid[ri][cj], grid[ri + 1][cj], grid[ri + 1][ci]))
    if cap_start:
        c = sum(rings[0], Vector()) / n
        cv = bm.verts.new(c)
        for ci in range(n):
            bm.faces.new((cv, grid[0][(ci + 1) % n], grid[0][ci]))
    if cap_end:
        c = sum(rings[-1], Vector()) / n
        cv = bm.verts.new(c)
        for ci in range(n):
            bm.faces.new((cv, grid[-1][ci], grid[-1][(ci + 1) % n]))
    return grid


def ring(cx, cy, cz, rx, ry, n, twist=0.0, jag=0.0, seed=0.0, z_jag=0.0):
    pts = []
    for i in range(n):
        a = twist + (i / n) * math.tau
        nse = fbm(Vector((math.cos(a) * 1.8 + seed, math.sin(a) * 1.8, cz * 0.9)))
        j = 1.0 + jag * nse
        z = cz + z_jag * nse
        pts.append(Vector((cx + math.cos(a) * rx * j, cy + math.sin(a) * ry * j, z)))
    return pts


def ring_yz(cx, cy, cz, rx, rz, n, jag=0.0, seed=0.0):
    """沿 Y 轴推进的截面，给四足兽的身子用。"""
    pts = []
    for i in range(n):
        a = (i / n) * math.tau
        nse = fbm(Vector((math.cos(a) * 1.8 + seed, cy * 0.9, math.sin(a) * 1.8)))
        j = 1.0 + jag * nse
        pts.append(Vector((cx + math.cos(a) * rx * j, cy, cz + math.sin(a) * rz * j)))
    return pts


def add_tube(bm, pts, radii, segs=8, wobble=0.08):
    rings = []
    for i, (p, r) in enumerate(zip(pts, radii)):
        if i == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[i + 1] - pts[i - 1]).normalized()
        up = Vector((0, 0, 1))
        if abs(tangent.dot(up)) > 0.92:
            up = Vector((0, 1, 0))
        x = tangent.cross(up).normalized()
        y = tangent.cross(x).normalized()
        ring_pts = []
        for k in range(segs):
            a = k / segs * math.tau
            w = 1.0 + wobble * fbm(p * 3 + Vector((k, i, 0)))
            ring_pts.append(p + (x * math.cos(a) + y * math.sin(a)) * r * w)
        rings.append(ring_pts)
    loft(bm, rings, cap_start=True, cap_end=True)


def add_ribbon(bm, pts, widths, thick=0.008):
    rings = []
    for i, (p, w) in enumerate(zip(pts, widths)):
        if i == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[i + 1] - pts[i - 1]).normalized()
        side = tangent.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = tangent.cross(Vector((0, 1, 0)))
        side.normalize()
        nrm = side.cross(tangent).normalized()
        rings.append(
            [
                p + side * w + nrm * thick,
                p - side * w + nrm * thick,
                p - side * w - nrm * thick,
                p + side * w - nrm * thick,
            ]
        )
    loft(bm, rings, cap_start=True, cap_end=True)


def add_blob(bm, center, radii, seed=0.0, segs=8, rings_n=6, jag=0.18):
    rings = []
    for i in range(rings_n):
        v = i / (rings_n - 1)
        z = math.cos(v * math.pi)
        r = math.sin(v * math.pi)
        ring_pts = []
        for k in range(segs):
            a = k / segs * math.tau
            nse = 1.0 + jag * fbm(Vector((math.cos(a) + seed, math.sin(a), z + seed)))
            ring_pts.append(
                center
                + Vector(
                    (
                        math.cos(a) * radii[0] * r * nse,
                        math.sin(a) * radii[1] * r * nse,
                        z * radii[2] * nse,
                    )
                )
            )
        rings.append(ring_pts)
    loft(bm, rings, cap_start=True, cap_end=True)


def add_hand(bm, palm, side, scale=1.0):
    add_tube(bm, [palm, palm + Vector((0.004 * side, -0.02 * scale, -0.03 * scale))], [0.032 * scale, 0.026 * scale], 8)
    for ang in (-0.62, -0.22, 0.18, 0.58):
        base = palm + Vector((math.sin(ang) * 0.026 * side * scale, -0.01 * scale, -0.026 * scale))
        mid = base + Vector((math.sin(ang) * 0.028 * side * scale, -0.018 * scale, -0.042 * scale))
        tip = mid + Vector((math.sin(ang) * 0.018 * side * scale, -0.01 * scale, -0.036 * scale))
        add_tube(bm, [base, mid, tip], [0.010 * scale, 0.007 * scale, 0.0035 * scale], 5, wobble=0.04)
    thumb_b = palm + Vector((-0.018 * side * scale, -0.008 * scale, -0.008 * scale))
    thumb_t = thumb_b + Vector((-0.028 * side * scale, -0.018 * scale, -0.026 * scale))
    add_tube(bm, [thumb_b, thumb_t], [0.009 * scale, 0.004 * scale], 5, wobble=0.04)


def join_meshes(objs, name="Monster"):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    return obj


def paint_mesh(mesh, color_fn):
    attr = mesh.data.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    for i, v in enumerate(mesh.data.vertices):
        col = color_fn(v.co)
        attr.data[i].color = (col[0], col[1], col[2], 1.0)
    mesh.data.update()


def add_bone(arm, name, head, tail, parent=None):
    bone = arm.edit_bones.new(name)
    bone.head = Vector(head)
    bone.tail = Vector(tail)
    if parent:
        bone.parent = arm.edit_bones[parent]
        bone.use_connect = False
    return bone


def make_armature(name, bones):
    arm = bpy.data.armatures.new(name)
    arm_obj = bpy.data.objects.new(name, arm)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, head, tail, parent in bones:
        add_bone(arm, bone_name, head, tail, parent)
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def dist_to_segment(p, a, b):
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-10:
        return (p - a).length
    t = clamp((p - a).dot(ab) / denom)
    return (p - (a + ab * t)).length


def bind_manual(mesh, arm_obj, prefer=None):
    bones = []
    for b in arm_obj.data.bones:
        head = arm_obj.matrix_world @ b.head_local
        tail = arm_obj.matrix_world @ b.tail_local
        bones.append((b.name, head, tail))
        if mesh.vertex_groups.get(b.name) is None:
            mesh.vertex_groups.new(name=b.name)
    for v in mesh.data.vertices:
        co = mesh.matrix_world @ v.co
        ranked = sorted(((dist_to_segment(co, h, t), name) for name, h, t in bones), key=lambda x: x[0])
        if prefer:
            ranked = prefer(co, ranked)
        picks = ranked[:3]
        inv = [1.0 / max(d, 0.025) ** 1.4 for d, _ in picks]
        total = sum(inv)
        for (_dist, name), w in zip(picks, inv):
            mesh.vertex_groups[name].add([v.index], w / total, "REPLACE")
    mod = mesh.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    mesh.parent = arm_obj
    return mesh


def prefer_humanoid(co, ranked, scale=1.0):
    arm_names = ("Arm", "Hand", "Shoulder")
    if co.z > 1.30 * scale:
        return sorted(ranked, key=lambda item: (0 if item[1] in ("Head", "Neck") else 1, item[0]))
    if abs(co.x) > 0.26 * scale and 0.42 * scale < co.z < 1.28 * scale:
        return sorted(ranked, key=lambda item: (0 if any(k in item[1] for k in arm_names) else 1, item[0]))
    if co.z > 0.95 * scale and abs(co.x) < 0.24 * scale:
        return sorted(ranked, key=lambda item: (1 if any(k in item[1] for k in ("Arm", "Hand")) else 0, item[0]))
    if co.z < 0.28 * scale:
        return sorted(ranked, key=lambda item: (0 if item[1] in ("Mist", "Root", "Hips", "Hem") else 1, item[0]))
    return ranked


def key_rot(arm_obj, name, frame, xyz):
    pb = arm_obj.pose.bones.get(name)
    if not pb:
        return
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = Euler(xyz)
    pb.keyframe_insert(data_path="rotation_euler", frame=frame)


def key_loc(arm_obj, name, frame, xyz):
    pb = arm_obj.pose.bones.get(name)
    if not pb:
        return
    pb.location = Vector(xyz)
    pb.keyframe_insert(data_path="location", frame=frame)


def make_action(arm_obj, name, frames):
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()
    action = bpy.data.actions.new(name)
    arm_obj.animation_data.action = action
    for bone in arm_obj.pose.bones:
        bone.rotation_mode = "XYZ"
        bone.rotation_euler = Euler((0, 0, 0))
        bone.location = Vector((0, 0, 0))
    frames()
    action.use_fake_user = True
    return action


def push_nla(arm_obj, actions):
    arm_obj.animation_data.action = None
    while arm_obj.animation_data.nla_tracks:
        arm_obj.animation_data.nla_tracks.remove(arm_obj.animation_data.nla_tracks[0])
    for act in actions:
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = act.name
        track.strips.new(act.name, 1, act)


def setup_preview():
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 720
    sc.render.resolution_y = 960
    world = bpy.data.worlds.new("w")
    sc.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.58, 0.59, 0.60, 1)
    mat = bpy.data.materials.new("vc")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.94
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Color"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.4
    sun.rotation_euler = (0.95, 0.25, 0.6)
    sc.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
    fill.data.energy = 1.15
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


def mesh_bounds(mesh):
    xs, ys, zs = [], [], []
    for v in mesh.data.vertices:
        xs.append(v.co.x)
        ys.append(v.co.y)
        zs.append(v.co.z)
    return (min(xs), min(ys), min(zs)), (max(xs), max(ys), max(zs))


def render_previews(mesh, arm_obj, preview_dir, shots):
    os.makedirs(preview_dir, exist_ok=True)
    sc, cam, mat = setup_preview()
    mesh.data.materials.clear()
    mesh.data.materials.append(mat)
    for name, loc, tgt, action_name, frame in shots:
        arm_obj.animation_data.action = bpy.data.actions[action_name]
        sc.frame_set(frame)
        bpy.context.view_layer.update()
        look(cam, loc, tgt)
        path = os.path.join(preview_dir, f"{name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("preview", name, path)


def export_glb(mesh, arm_obj, out):
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_skins=True,
        export_def_bones=True,
        export_yup=True,
        export_texcoords=False,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_apply=False,
    )
    lo, hi = mesh_bounds(mesh)
    print("wrote", os.path.abspath(out), os.path.getsize(os.path.abspath(out)))
    print("verts", len(mesh.data.vertices), "faces", len(mesh.data.polygons))
    print("bounds", lo, hi)
    print("bones", [b.name for b in arm_obj.data.bones])
    print("actions", [a.name for a in bpy.data.actions])


def humanoid_bones(scale=1.0, hunch=0.0):
    s = scale
    hy = -0.04 * hunch
    bones = [
        ("Root", (0, 0, 0.02 * s), (0, 0, 0.18 * s), None),
        ("Hips", (0, hy * 0.3, 0.42 * s), (0, hy * 0.4, 0.62 * s), "Root"),
        ("Spine", (0, hy * 0.5, 0.62 * s), (0, hy * 0.8, 0.92 * s), "Hips"),
        ("Chest", (0, hy, 0.92 * s), (0, hy - 0.04 * hunch, 1.22 * s), "Spine"),
        ("Neck", (0, hy - 0.04 * hunch, 1.22 * s), (0, hy - 0.06 * hunch, 1.40 * s), "Chest"),
        ("Head", (0, hy - 0.06 * hunch, 1.40 * s), (0, hy - 0.06 * hunch, 1.80 * s), "Neck"),
        ("Mist", (0, 0, 0.18 * s), (0, 0.02, 0.04 * s), "Root"),
        ("Hem", (0, 0.02, 0.36 * s), (0, 0.04, 0.12 * s), "Hips"),
    ]
    for side, tag in ((-1, "L"), (1, "R")):
        bones.extend(
            [
                (f"Shoulder.{tag}", (0.08 * s * side, hy, 1.22 * s), (0.24 * s * side, hy - 0.01, 1.22 * s), "Chest"),
                (f"UpperArm.{tag}", (0.24 * s * side, hy - 0.01, 1.22 * s), (0.37 * s * side, hy - 0.10, 0.90 * s), f"Shoulder.{tag}"),
                (f"Forearm.{tag}", (0.37 * s * side, hy - 0.10, 0.90 * s), (0.38 * s * side, hy - 0.16, 0.64 * s), f"UpperArm.{tag}"),
                (f"Hand.{tag}", (0.38 * s * side, hy - 0.16, 0.64 * s), (0.38 * s * side, hy - 0.20, 0.50 * s), f"Forearm.{tag}"),
                (f"Robe.{tag}", (0.16 * s * side, 0.08, 1.10 * s), (0.22 * s * side, 0.12, 0.58 * s), "Chest"),
            ]
        )
    return bones


def anim_humanoid_idle(arm_obj, scale=1.0):
    def frames():
        for f, sway, breath in ((1, 0.0, 0.0), (20, 0.05, 0.01), (40, 0.0, 0.0), (60, -0.05, 0.01), (80, 0.0, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.03, 0, sway * 0.35))
            key_rot(arm_obj, "Spine", f, (0.04 + breath, 0, sway))
            key_rot(arm_obj, "Chest", f, (0.02, 0, -sway * 0.4))
            key_rot(arm_obj, "Head", f, (0.03, 0, sway * 0.25))
            key_rot(arm_obj, "UpperArm.L", f, (0.12 + sway, 0.06, 0.10))
            key_rot(arm_obj, "UpperArm.R", f, (0.12 - sway, -0.06, -0.10))
            key_rot(arm_obj, "Forearm.L", f, (0.18, 0, 0.06))
            key_rot(arm_obj, "Forearm.R", f, (0.18, 0, -0.06))
            key_rot(arm_obj, "Robe.L", f, (0.06, 0, 0.08 + sway))
            key_rot(arm_obj, "Robe.R", f, (0.06, 0, -0.08 + sway))
            key_rot(arm_obj, "Mist", f, (0.08 * math.sin(f * 0.08), 0, sway))
            key_rot(arm_obj, "Hem", f, (0.04, 0, sway * 0.5))
            key_loc(arm_obj, "Root", f, (0, 0, (0.012 + breath) * scale))

    return make_action(arm_obj, "Idle", frames)


def anim_humanoid_walk(arm_obj, scale=1.0):
    def frames():
        keys = ((1, 0.08, 0.14, -0.10), (12, -0.03, -0.12, 0.12), (24, 0.08, 0.14, -0.10))
        for f, lean, arm, robe in keys:
            key_rot(arm_obj, "Hips", f, (0.05, 0, lean * 0.35))
            key_rot(arm_obj, "Spine", f, (0.08, 0, lean))
            key_rot(arm_obj, "Chest", f, (0.03, 0, -lean * 0.35))
            key_rot(arm_obj, "Head", f, (0.05, 0, 0))
            key_rot(arm_obj, "UpperArm.L", f, (0.22 + arm, 0.08, 0.12))
            key_rot(arm_obj, "UpperArm.R", f, (0.22 - arm, -0.08, -0.12))
            key_rot(arm_obj, "Forearm.L", f, (0.24, 0, 0.08))
            key_rot(arm_obj, "Forearm.R", f, (0.24, 0, -0.08))
            key_rot(arm_obj, "Robe.L", f, (0.10, 0, 0.12 + robe))
            key_rot(arm_obj, "Robe.R", f, (0.10, 0, -0.12 + robe))
            key_rot(arm_obj, "Mist", f, (0.12, 0, lean))
            key_rot(arm_obj, "Hem", f, (0.08, 0, lean))
            key_loc(arm_obj, "Root", f, (0, 0.015 * scale, (0.024 + 0.01 * abs(lean)) * scale))

    return make_action(arm_obj, "Walk", frames)


def anim_humanoid_attack(arm_obj, scale=1.0, sweep=False):
    def frames():
        def pose(f, spine, chest, arm_x, arm_z, forearm, root_y, twist=0.0):
            key_rot(arm_obj, "Hips", f, (spine * 0.25, 0, twist * 0.3))
            key_rot(arm_obj, "Spine", f, (spine, 0, twist))
            key_rot(arm_obj, "Chest", f, (chest, 0, twist * 0.6))
            key_rot(arm_obj, "Head", f, (chest * 0.4, 0, twist * 0.3))
            if sweep:
                key_rot(arm_obj, "UpperArm.L", f, (arm_x * 0.4, 0.18, arm_z + 0.2))
                key_rot(arm_obj, "UpperArm.R", f, (arm_x, -0.22, -arm_z - twist))
                key_rot(arm_obj, "Forearm.R", f, (forearm, 0, -0.2))
                key_rot(arm_obj, "Forearm.L", f, (forearm * 0.5, 0, 0.08))
            else:
                key_rot(arm_obj, "UpperArm.L", f, (arm_x, 0.12, arm_z))
                key_rot(arm_obj, "UpperArm.R", f, (arm_x, -0.12, -arm_z))
                key_rot(arm_obj, "Forearm.L", f, (forearm, 0, 0.06))
                key_rot(arm_obj, "Forearm.R", f, (forearm, 0, -0.06))
            key_rot(arm_obj, "Hand.L", f, (forearm * 0.3, 0, 0))
            key_rot(arm_obj, "Hand.R", f, (forearm * 0.3, 0, 0))
            key_rot(arm_obj, "Robe.L", f, (0.10 + chest * 0.3, 0, 0.12))
            key_rot(arm_obj, "Robe.R", f, (0.10 + chest * 0.3, 0, -0.12))
            key_rot(arm_obj, "Mist", f, (0.10 + abs(chest) * 0.4, 0, 0))
            key_rot(arm_obj, "Hem", f, (0.08 + abs(chest) * 0.2, 0, twist * 0.4))
            key_loc(arm_obj, "Root", f, (0, root_y * scale, 0.012 * scale))

        pose(1, 0.05, 0.02, 0.14, 0.12, 0.18, 0.00)
        if sweep:
            pose(8, -0.06, -0.08, -0.22, 0.38, -0.32, 0.02, twist=-0.28)
            pose(16, 0.10, 0.12, 0.55, -0.10, 0.08, -0.04, twist=0.32)
        else:
            pose(8, -0.08, -0.10, -0.42, 0.28, -0.28, 0.02)
            pose(16, 0.12, 0.14, 0.62, -0.14, 0.06, -0.05)
        pose(28, 0.05, 0.02, 0.14, 0.12, 0.18, 0.00)

    return make_action(arm_obj, "Attack", frames)
