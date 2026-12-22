"""界外游魂：灰白无脸人形、破袍、雾脚、暗红脚底。带骨骼，含 Idle / Walk / Attack。"""
import math
import os

import bmesh
import bpy
from mathutils import Euler, Vector, noise

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("BRINK_OUT", os.path.join(ROOT, "../../../public/models/monsters/brink.glb"))
PREVIEW_DIR = os.environ.get("BRINK_PREVIEW_DIR", os.path.join(ROOT, "preview"))

# Blender FLOAT_COLOR 和 glTF COLOR_0 都是线性值。按显示灰去写会发白。
ASH = (0.16, 0.155, 0.145)
ASH_DK = (0.07, 0.068, 0.062)
ASH_LT = (0.28, 0.27, 0.25)
MIST = (0.34, 0.335, 0.32)
BLOOD = (0.16, 0.018, 0.014)
HEAD = (0.38, 0.37, 0.35)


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


def add_tube(bm, pts, radii, segs=8):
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
            wobble = 1.0 + 0.08 * fbm(p * 3 + Vector((k, i, 0)))
            ring_pts.append(p + (x * math.cos(a) + y * math.sin(a)) * r * wobble)
        rings.append(ring_pts)
    loft(bm, rings, cap_start=True, cap_end=True)


def add_ribbon(bm, pts, widths, thick=0.008):
    """一条有厚度的破布，不是圆锥。"""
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


def add_blob(bm, center, radii, seed=0.0, segs=8, rings_n=6):
    rings = []
    for i in range(rings_n):
        v = i / (rings_n - 1)
        z = math.cos(v * math.pi)
        r = math.sin(v * math.pi)
        ring_pts = []
        for k in range(segs):
            a = k / segs * math.tau
            nse = 1.0 + 0.18 * fbm(Vector((math.cos(a) + seed, math.sin(a), z + seed)))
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


def build_body():
    obj, bm = new_mesh("body")
    segs = 20

    # 内袍
    inner = []
    for z, rx, ry in (
        (0.22, 0.15, 0.12),
        (0.42, 0.18, 0.14),
        (0.64, 0.20, 0.15),
        (0.86, 0.21, 0.15),
        (1.08, 0.23, 0.15),
        (1.26, 0.20, 0.13),
    ):
        inner.append(ring(0, 0.01, z, rx, ry, segs, jag=0.04, seed=1.1))
    loft(bm, inner, cap_start=True)

    # 外袍：下摆撕开，底边高低不齐
    outer = []
    specs = (
        (0.14, 0.28, 0.22, 0.22, 0.12),
        (0.34, 0.27, 0.21, 0.16, 0.07),
        (0.56, 0.27, 0.20, 0.10, 0.03),
        (0.76, 0.26, 0.19, 0.08, 0.02),
        (0.96, 0.27, 0.18, 0.07, 0.02),
        (1.14, 0.30, 0.18, 0.08, 0.02),
        (1.28, 0.24, 0.15, 0.06, 0.01),
    )
    for i, (z, rx, ry, jag, zj) in enumerate(specs):
        outer.append(ring(0, 0.02, z, rx, ry, segs, twist=0.05, jag=jag, seed=3.2 + i, z_jag=zj))
    loft(bm, outer)

    # 肩上只留一圈领，披风改成往下垂的布片，避免做成平板
    collar = []
    for z, rx, ry in ((1.34, 0.15, 0.12), (1.28, 0.20, 0.15), (1.22, 0.22, 0.16)):
        collar.append(ring(0, -0.01, z, rx, ry, 16, jag=0.06, seed=7.5, z_jag=0.015))
    loft(bm, collar, cap_start=True)
    for i in range(10):
        a = i / 10 * math.tau + 0.2
        x = math.cos(a) * 0.20
        y = math.sin(a) * 0.15
        length = 0.28 + 0.08 * (i % 3)
        pts = [
            Vector((x * 0.7, y * 0.7, 1.26)),
            Vector((x, y, 1.26 - length * 0.45)),
            Vector((x * 1.08, y * 1.08, 1.26 - length)),
        ]
        add_ribbon(bm, pts, [0.055, 0.048, 0.018], thick=0.01)

    # 头
    head = []
    for z, r in ((1.42, 0.055), (1.50, 0.10), (1.60, 0.118), (1.70, 0.10), (1.78, 0.055), (1.83, 0.018)):
        head.append(ring(0, -0.015, z, r, r * 0.90, 14, jag=0.015, seed=12))
    loft(bm, head, cap_start=True, cap_end=True)

    # 兜帽外沿，贴着头，不要一个圆桶
    hood = []
    for z, rx, ry in ((1.46, 0.09, 0.08), (1.40, 0.13, 0.11), (1.32, 0.15, 0.13)):
        hood.append(ring(0, -0.02, z, rx, ry, 14, jag=0.07, seed=16, z_jag=0.01))
    loft(bm, hood)

    return finish(obj, bm)


def build_arms():
    obj, bm = new_mesh("arms")
    for side in (-1.0, 1.0):
        sx = 0.24 * side
        pts = [
            Vector((sx, -0.01, 1.22)),
            Vector((sx + 0.08 * side, -0.05, 1.06)),
            Vector((sx + 0.13 * side, -0.09, 0.90)),
            Vector((sx + 0.15 * side, -0.13, 0.74)),
            Vector((sx + 0.14 * side, -0.16, 0.62)),
        ]
        add_tube(bm, pts, [0.070, 0.064, 0.056, 0.048, 0.040], 10)
        for k in range(5):
            ox = (k - 2) * 0.016
            hang = [
                pts[2] + Vector((ox * side, 0.015, 0.01)),
                pts[3] + Vector((ox * 1.3 * side, 0.03, -0.05)),
                pts[4] + Vector((ox * 1.6 * side, 0.05, -0.18 - 0.025 * (k % 3))),
            ]
            add_ribbon(bm, hang, [0.016, 0.012, 0.004])
        palm = pts[-1] + Vector((0.005 * side, -0.025, -0.035))
        add_tube(bm, [pts[-1], palm], [0.036, 0.030], 8)
        for fi, ang in enumerate((-0.62, -0.22, 0.18, 0.58)):
            base = palm + Vector((math.sin(ang) * 0.028 * side, -0.012, -0.028))
            mid = base + Vector((math.sin(ang) * 0.03 * side, -0.02, -0.045))
            tip = mid + Vector((math.sin(ang) * 0.02 * side, -0.012, -0.04))
            add_tube(bm, [base, mid, tip], [0.011, 0.008, 0.004], 5)
        thumb_b = palm + Vector((-0.02 * side, -0.01, -0.01))
        thumb_t = thumb_b + Vector((-0.03 * side, -0.02, -0.03))
        add_tube(bm, [thumb_b, thumb_t], [0.010, 0.005], 5)
    return finish(obj, bm)


def build_tatters():
    obj, bm = new_mesh("tatters")
    strips = [
        (-0.28, 0.08, 1.16, 0.50, 0.034),
        (-0.20, 0.16, 1.02, 0.62, 0.030),
        (-0.10, 0.20, 0.88, 0.54, 0.028),
        (0.10, 0.20, 0.90, 0.56, 0.028),
        (0.20, 0.15, 1.04, 0.60, 0.030),
        (0.28, 0.07, 1.18, 0.48, 0.034),
        (-0.26, -0.14, 1.10, 0.52, 0.030),
        (0.26, -0.14, 1.12, 0.50, 0.030),
        (-0.16, -0.20, 0.86, 0.42, 0.026),
        (0.16, -0.20, 0.84, 0.44, 0.026),
        (-0.06, 0.22, 0.68, 0.40, 0.024),
        (0.08, 0.22, 0.66, 0.38, 0.024),
        (-0.30, 0.00, 0.56, 0.46, 0.028),
        (0.30, -0.02, 0.54, 0.48, 0.028),
        (0.00, 0.24, 0.48, 0.42, 0.026),
        (0.00, -0.22, 0.60, 0.36, 0.024),
        (-0.14, 0.10, 1.22, 0.28, 0.022),
        (0.14, 0.10, 1.22, 0.28, 0.022),
        (-0.22, 0.04, 0.74, 0.34, 0.022),
        (0.22, 0.02, 0.72, 0.36, 0.022),
    ]
    for i, (x, y, z, length, w) in enumerate(strips):
        sway = 0.05 * math.sin(i * 1.9)
        pts = [
            Vector((x, y, z)),
            Vector((x + sway * 0.4, y + 0.02, z - length * 0.35)),
            Vector((x + sway, y + 0.035, z - length * 0.7)),
            Vector((x + sway * 1.5, y + 0.05, z - length)),
        ]
        add_ribbon(bm, pts, [w, w * 0.85, w * 0.55, 0.006])
    return finish(obj, bm)


def build_mist():
    obj, bm = new_mesh("mist")
    blobs = [
        ((0.00, 0.00, 0.18), (0.18, 0.15, 0.16), 0.2),
        ((0.11, 0.05, 0.14), (0.11, 0.10, 0.13), 1.1),
        ((-0.12, 0.04, 0.14), (0.11, 0.10, 0.13), 2.0),
        ((0.08, -0.11, 0.13), (0.10, 0.09, 0.12), 2.8),
        ((-0.08, -0.11, 0.13), (0.10, 0.09, 0.12), 3.4),
        ((0.00, 0.15, 0.12), (0.10, 0.09, 0.11), 4.1),
        ((0.17, 0.00, 0.12), (0.09, 0.08, 0.11), 4.8),
        ((-0.17, -0.01, 0.12), (0.09, 0.08, 0.11), 5.5),
        ((0.00, -0.16, 0.11), (0.10, 0.08, 0.10), 6.2),
        ((0.04, 0.02, 0.28), (0.14, 0.12, 0.12), 6.8),
        ((-0.06, 0.08, 0.26), (0.11, 0.10, 0.11), 7.3),
        ((0.07, -0.05, 0.30), (0.10, 0.09, 0.10), 7.9),
        ((-0.03, -0.06, 0.32), (0.09, 0.08, 0.10), 8.4),
        ((0.02, 0.09, 0.34), (0.08, 0.07, 0.09), 9.0),
        ((0.12, 0.08, 0.22), (0.08, 0.07, 0.09), 9.6),
        ((-0.13, 0.07, 0.22), (0.08, 0.07, 0.09), 10.1),
    ]
    for center, radii, seed in blobs:
        add_blob(bm, Vector(center), radii, seed=seed)
    # 几缕往上爬的雾
    for i, (x, y) in enumerate(((-0.08, 0.04), (0.09, -0.03), (0.00, 0.10), (-0.02, -0.09))):
        pts = [
            Vector((x, y, 0.08)),
            Vector((x + 0.03, y + 0.02, 0.20)),
            Vector((x - 0.02, y + 0.04, 0.34)),
        ]
        add_tube(bm, pts, [0.05, 0.04, 0.015], 7)
    stain = []
    for z, rx, ry in ((0.010, 0.20, 0.16), (0.002, 0.26, 0.20)):
        stain.append(ring(0, 0, z, rx, ry, 16, jag=0.16, seed=21))
    loft(bm, stain, cap_start=True, cap_end=True)
    return finish(obj, bm)


def join_meshes(objs, name="Brink"):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    return obj


def paint(mesh):
    attr = mesh.data.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    for i, v in enumerate(mesh.data.vertices):
        co = v.co
        n = fbm(Vector((co.x * 3.4, co.y * 3.4, co.z * 2.6)))
        col = mix(ASH_DK, ASH_LT, 0.38 + 0.42 * n)
        if co.z > 1.40:
            col = mix(HEAD, ASH, 0.10 + 0.08 * n)
        if co.z < 0.38:
            col = mix(col, MIST, clamp((0.38 - co.z) / 0.28))
        if co.z < 0.10:
            col = mix(col, BLOOD, clamp((0.10 - co.z) / 0.10) * 0.96)
        if n < -0.18 and co.z > 0.28:
            col = mix(col, ASH_DK, 0.55)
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


def build_armature():
    arm = bpy.data.armatures.new("BrinkRig")
    arm_obj = bpy.data.objects.new("BrinkRig", arm)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    add_bone(arm, "Root", (0, 0, 0.02), (0, 0, 0.18))
    add_bone(arm, "Hips", (0, 0, 0.42), (0, 0, 0.62), "Root")
    add_bone(arm, "Spine", (0, 0, 0.62), (0, 0, 0.92), "Hips")
    add_bone(arm, "Chest", (0, 0, 0.92), (0, 0, 1.22), "Spine")
    add_bone(arm, "Neck", (0, 0, 1.22), (0, -0.01, 1.40), "Chest")
    add_bone(arm, "Head", (0, -0.01, 1.40), (0, -0.01, 1.80), "Neck")
    add_bone(arm, "Mist", (0, 0, 0.18), (0, 0.02, 0.04), "Root")
    for side, tag in ((-1, "L"), (1, "R")):
        add_bone(arm, f"Shoulder.{tag}", (0.08 * side, 0, 1.22), (0.24 * side, -0.01, 1.22), "Chest")
        add_bone(arm, f"UpperArm.{tag}", (0.24 * side, -0.01, 1.22), (0.37 * side, -0.09, 0.90), f"Shoulder.{tag}")
        add_bone(arm, f"Forearm.{tag}", (0.37 * side, -0.09, 0.90), (0.38 * side, -0.15, 0.64), f"UpperArm.{tag}")
        add_bone(arm, f"Hand.{tag}", (0.38 * side, -0.15, 0.64), (0.38 * side, -0.19, 0.50), f"Forearm.{tag}")
        add_bone(arm, f"Robe.{tag}", (0.16 * side, 0.08, 1.10), (0.22 * side, 0.12, 0.58), "Chest")
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def dist_to_segment(p, a, b):
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-10:
        return (p - a).length
    t = clamp((p - a).dot(ab) / denom)
    return (p - (a + ab * t)).length


def bind_manual(mesh, arm_obj):
    """断开的破布和雾团不能靠骨热权重，按到骨头的距离刷。"""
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
        armish = "Arm" in ranked[0][1] or "Hand" in ranked[0][1] or "Shoulder" in ranked[0][1]
        # 只有真正伸到袖口外的点才跟手臂，披风和袍子跟胸口
        if abs(co.x) > 0.30 and 0.48 < co.z < 1.28:
            ranked = sorted(
                ranked,
                key=lambda item: (
                    0 if ("Arm" in item[1] or "Hand" in item[1] or "Shoulder" in item[1]) else 1,
                    item[0],
                ),
            )
        elif co.z > 0.95 and abs(co.x) < 0.30:
            ranked = sorted(
                ranked,
                key=lambda item: (
                    1 if ("Arm" in item[1] or "Hand" in item[1]) else 0,
                    item[0],
                ),
            )
        elif co.z < 0.36:
            ranked = sorted(ranked, key=lambda item: (0 if item[1] in ("Mist", "Root", "Hips") else 1, item[0]))
        _ = armish
        picks = ranked[:2]
        inv = [1.0 / max(d, 0.02) for d, _ in picks]
        total = sum(inv)
        for (dist, name), w in zip(picks, inv):
            mesh.vertex_groups[name].add([v.index], w / total, "REPLACE")
    mod = mesh.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    mesh.parent = arm_obj
    return mesh


def key_rot(arm_obj, name, frame, xyz):
    pb = arm_obj.pose.bones[name]
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = Euler(xyz)
    pb.keyframe_insert(data_path="rotation_euler", frame=frame)


def key_loc(arm_obj, name, frame, xyz):
    pb = arm_obj.pose.bones[name]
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


def anim_idle(arm_obj):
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
            key_loc(arm_obj, "Root", f, (0, 0, 0.012 + breath))

    return make_action(arm_obj, "Idle", frames)


def anim_walk(arm_obj):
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
            key_loc(arm_obj, "Root", f, (0, 0.015, 0.024 + 0.01 * abs(lean)))

    return make_action(arm_obj, "Walk", frames)


def anim_attack(arm_obj):
    def frames():
        def pose(f, spine, chest, arm_x, arm_z, forearm, root_y):
            key_rot(arm_obj, "Hips", f, (spine * 0.25, 0, 0))
            key_rot(arm_obj, "Spine", f, (spine, 0, 0))
            key_rot(arm_obj, "Chest", f, (chest, 0, 0))
            key_rot(arm_obj, "Head", f, (chest * 0.4, 0, 0))
            key_rot(arm_obj, "UpperArm.L", f, (arm_x, 0.12, arm_z))
            key_rot(arm_obj, "UpperArm.R", f, (arm_x, -0.12, -arm_z))
            key_rot(arm_obj, "Forearm.L", f, (forearm, 0, 0.06))
            key_rot(arm_obj, "Forearm.R", f, (forearm, 0, -0.06))
            key_rot(arm_obj, "Hand.L", f, (forearm * 0.3, 0, 0))
            key_rot(arm_obj, "Hand.R", f, (forearm * 0.3, 0, 0))
            key_rot(arm_obj, "Robe.L", f, (0.10 + chest * 0.3, 0, 0.12))
            key_rot(arm_obj, "Robe.R", f, (0.10 + chest * 0.3, 0, -0.12))
            key_rot(arm_obj, "Mist", f, (0.10 + abs(chest) * 0.4, 0, 0))
            key_loc(arm_obj, "Root", f, (0, root_y, 0.012))

        pose(1, 0.05, 0.02, 0.14, 0.12, 0.18, 0.00)
        pose(8, -0.10, -0.14, -0.70, 0.42, -0.45, 0.03)  # 前摇收臂
        pose(16, 0.16, 0.20, 1.05, -0.22, 0.08, -0.07)  # 双手推出
        pose(28, 0.05, 0.02, 0.14, 0.12, 0.18, 0.00)

    return make_action(arm_obj, "Attack", frames)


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
    sc.render.resolution_x = 900
    sc.render.resolution_y = 1200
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


def render_previews(mesh, arm_obj):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam, mat = setup_preview()
    mesh.data.materials.clear()
    mesh.data.materials.append(mat)
    shots = [
        ("front", (0.0, -3.4, 0.95), (0.0, 0.0, 0.90), "Idle", 1),
        ("three_quarter", (2.2, -2.8, 1.05), (0.0, 0.0, 0.90), "Idle", 20),
        ("side", (3.3, 0.0, 0.95), (0.0, 0.0, 0.90), "Idle", 1),
        ("back", (0.0, 3.4, 0.95), (0.0, 0.0, 0.90), "Idle", 1),
        ("head", (0.0, -1.3, 1.58), (0.0, 0.0, 1.55), "Idle", 1),
        ("hands", (0.85, -1.5, 0.70), (0.22, -0.12, 0.68), "Idle", 1),
        ("feet", (0.55, -1.3, 0.30), (0.0, 0.0, 0.12), "Idle", 1),
        ("walk", (2.0, -2.6, 1.00), (0.0, 0.0, 0.90), "Walk", 12),
        ("attack", (1.6, -2.9, 1.12), (0.0, -0.25, 0.95), "Attack", 16),
        ("attack_side", (3.0, -0.6, 1.05), (0.0, -0.25, 0.95), "Attack", 16),
    ]
    for name, loc, tgt, action_name, frame in shots:
        arm_obj.animation_data.action = bpy.data.actions[action_name]
        sc.frame_set(frame)
        bpy.context.view_layer.update()
        look(cam, loc, tgt)
        path = os.path.join(PREVIEW_DIR, f"{name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("preview", name, path)


def export_glb(mesh, arm_obj):
    os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(OUT),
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
    print("wrote", os.path.abspath(OUT), os.path.getsize(os.path.abspath(OUT)))
    print("verts", len(mesh.data.vertices), "faces", len(mesh.data.polygons))
    print("bones", [b.name for b in arm_obj.data.bones])
    print("actions", [a.name for a in bpy.data.actions])


def main():
    clear_scene()
    mesh = join_meshes([build_body(), build_arms(), build_tatters(), build_mist()])
    paint(mesh)
    arm_obj = build_armature()
    bind_manual(mesh, arm_obj)
    idle = anim_idle(arm_obj)
    walk = anim_walk(arm_obj)
    attack = anim_attack(arm_obj)
    push_nla(arm_obj, (idle, walk, attack))
    render_previews(mesh, arm_obj)
    export_glb(mesh, arm_obj)


if __name__ == "__main__":
    main()
