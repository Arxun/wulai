"""第九程门前两位重量级人物（幽都魔尊 / 执律雷尊）由 CC BY 4.0 开源高模转换生成。

源模型：
  - "Horned Demon" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 → tools/monsters/source_ch9/horned-demon.glb
  - "Gargoyle" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 → tools/monsters/source_ch9/gargoyle.glb

改动：减面至约 3 万面、贴图缩至 1024、去 COLOR_0（保留贴图与自发光材质）、明度映射重上色、
骨绑王冠/雷鼓环装饰件（100% 绑定 Chest 骨），6 段原生动作重编为游戏通用 10 段动作并保留贴图材质。
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import push_nla, setup_preview, look  # noqa: E402

SRC_DIR = os.path.join(ROOT, "source_ch9")
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(ROOT)), "public", "models", "monsters")
PREVIEW_DIR = os.path.join(ROOT, "ch9_boss_preview_final")


def lin(h):
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return np.array(out, dtype=np.float32)


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions, bpy.data.materials, bpy.data.images):
        for item in list(block):
            try:
                block.remove(item)
            except Exception:
                pass


def eval_bounds(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        if o.type != "MESH":
            continue
        eo = o.evaluated_get(dg)
        me = eo.to_mesh()
        if not me:
            continue
        mw = o.matrix_world
        for v in me.vertices:
            w = mw @ v.co
            mn.x, mn.y, mn.z = min(mn.x, w.x), min(mn.y, w.y), min(mn.z, w.z)
            mx.x, mx.y, mx.z = max(mx.x, w.x), max(mx.y, w.y), max(mx.z, w.z)
        eo.to_mesh_clear()
    return mn, mx


def slice_retime(src, new_name, n_frames, a=0.0, b=1.0, hold_last=0.0):
    """clone_retime（Blender 5 layered actions 兼容）+ 首尾比例截取 + 末帧停顿保持。"""
    act = src.copy()
    act.name = new_name + "_tmp"
    f0, f1 = src.frame_range
    start = f0 + (f1 - f0) * a
    end = f0 + (f1 - f0) * b
    span = max(end - start, 1e-4)
    move_span = max(1.0, n_frames * (1.0 - hold_last))
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                for fc in cb.fcurves:
                    for kp in fc.keyframe_points:
                        t = (kp.co.x - start) / span * move_span
                        kp.co.x = min(float(n_frames), max(0.0, t))
                        kp.interpolation = "LINEAR"
                    fc.update()
    act.use_frame_range = True
    act.frame_start = 0.0
    act.frame_end = float(n_frames)
    act.use_fake_user = True
    return act


def export_glb(arm, meshes, actions, out):
    # 去掉所有网格 COLOR_0，让 monsterRig.js 走外部贴图材质分支（保留贴图与自发光）
    for m in meshes:
        for attr in list(m.data.color_attributes):
            m.data.color_attributes.remove(attr)
    push_nla(arm, actions)
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_skins=True,
        export_def_bones=True,
        export_yup=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_apply=False,
    )
    print("EXPORTED", out, os.path.getsize(out), "clips", [a.name for a in actions], flush=True)


def retint_base_image(mat, c_dark, c_mid, c_light, contrast=1.0):
    if not mat or not mat.use_nodes:
        return
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return
    # 找出 Base Color 上游或全节点里属于 sRGB 颜色的贴图节点（排除法线/金属粗糙等非彩色贴图与自发光贴图）
    base_tex = None
    # 优先沿 Base Color 上游链路递归找
    seen = set()
    def find_tex_from_socket(sock):
        nonlocal base_tex
        for lk in mat.node_tree.links:
            if lk.to_socket == sock and lk.from_node not in seen:
                seen.add(lk.from_node)
                if lk.from_node.type == "TEX_IMAGE" and lk.from_node.image:
                    if lk.from_node.image.colorspace_settings.name != "Non-Color":
                        base_tex = lk.from_node
                        return True
                if find_tex_from_socket(lk.from_node.outputs[0] if lk.from_node.outputs else sock):
                    return True
        return False
    find_tex_from_socket(bsdf.inputs["Base Color"])
    if base_tex is None:
        for n in mat.node_tree.nodes:
            if n.type == "TEX_IMAGE" and n.image and n.image.colorspace_settings.name != "Non-Color":
                # 排除接到 Emission 的贴图
                linked_em = any(lk.to_socket.name.startswith("Emission") for lk in mat.node_tree.links if lk.from_node == n)
                if not linked_em:
                    base_tex = n
                    break

    cd, cm, cl = lin(c_dark), lin(c_mid), lin(c_light)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.78
    # 断开 Base Color 上的所有旧连线（含中间 Multiply/Mix 暗系数）
    for lk in list(mat.node_tree.links):
        if lk.to_socket == bsdf.inputs["Base Color"]:
            mat.node_tree.links.remove(lk)

    if base_tex and base_tex.image:
        img = base_tex.image.copy()
        img.name = f"{mat.name}_recol"
        img.colorspace_settings.name = "sRGB"
        w, h = img.size
        arr = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(arr)
        arr = arr.reshape((-1, 4))
        lum = arr[:, 0] * 0.299 + arr[:, 1] * 0.587 + arr[:, 2] * 0.114
        lo, hi = np.percentile(lum, 5), np.percentile(lum, 95)
        t = np.clip((lum - lo) / max(hi - lo, 1e-4), 0.0, 1.0)
        t = np.power(t, contrast)
        out = np.ones_like(arr)
        low_mask = t < 0.5
        t1 = (t[low_mask] * 2.0)[:, None]
        out[low_mask, :3] = cd * (1 - t1) + cm * t1
        t2 = ((t[~low_mask] - 0.5) * 2.0)[:, None]
        out[~low_mask, :3] = cm * (1 - t2) + cl * t2
        img.pixels.foreach_set(out.reshape(-1))
        img.update()
        img.pack()
        new_node = mat.node_tree.nodes.new("ShaderNodeTexImage")
        new_node.image = img
        mat.node_tree.links.new(new_node.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (float(cm[0]), float(cm[1]), float(cm[2]), 1.0)


def set_emission(mat, hex_color, strength):
    if not mat or not mat.use_nodes:
        return
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return
    c = lin(hex_color)
    for lk in list(mat.node_tree.links):
        if lk.to_socket.name.startswith("Emission"):
            mat.node_tree.links.remove(lk)
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (float(c[0]), float(c[1]), float(c[2]), 1.0)
    elif "Emission" in bsdf.inputs:
        bsdf.inputs["Emission"].default_value = (float(c[0]), float(c[1]), float(c[2]), 1.0)
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = strength


def add_skinned_ornament(name, arm, build_fn, bone_name, mat):
    """在世界空间按 build_fn(bm) 建装饰网格，硬绑 bone_name（100% 权重），父绑 arm 与主网格同空间。"""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    build_fn(bm)
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    # 世界坐标 -> arm 局部空间（保持 mesh parent=arm 与 identity parent_inverse 下精确重合）
    inv_mw = arm.matrix_world.inverted()
    for v in bm.verts:
        v.co = inv_mw @ v.co
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    obj.parent = arm
    obj.matrix_parent_inverse = Matrix.Identity(4)
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(me.vertices))), 1.0, "REPLACE")
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    me.materials.clear()
    me.materials.append(mat)
    mat.use_backface_culling = False
    return obj


def simple_mat(name, hex_color, rough=0.6, emission=None, estr=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = lin(hex_color)
    bsdf.inputs["Base Color"].default_value = (float(c[0]), float(c[1]), float(c[2]), 1.0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = rough
    if emission:
        set_emission(m, emission, estr)
    return m


def add_torus(bm, center, R, r, n=32, m=8, rot=(0, 0, 0)):
    M = Euler(rot, "XYZ").to_matrix()
    c = Vector(center)
    rings = []
    for i in range(n):
        a = (i / n) * math.pi * 2
        ring = []
        for j in range(m):
            b = (j / m) * math.pi * 2
            local = Vector(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
            ring.append(bm.verts.new(c + M @ local))
        rings.append(ring)
    for i in range(n):
        r1, r2 = rings[i], rings[(i + 1) % n]
        for j in range(m):
            j2 = (j + 1) % m
            bm.faces.new((r1[j], r2[j], r2[j2], r1[j2]))


def add_cyl_between(bm, a, b, r0, r1=None, segs=10):
    if r1 is None:
        r1 = r0
    a, b = Vector(a), Vector(b)
    d = (b - a)
    L = max(d.length, 1e-4)
    z = d.normalized()
    up = Vector((0, 0, 1)) if abs(z.z) < 0.95 else Vector((1, 0, 0))
    x = up.cross(z).normalized()
    y = z.cross(x).normalized()
    ra, rb = [], []
    for i in range(segs):
        ang = (i / segs) * math.pi * 2
        off = x * math.cos(ang) + y * math.sin(ang)
        ra.append(bm.verts.new(a + off * r0))
        rb.append(bm.verts.new(b + off * r1))
    for i in range(segs):
        i2 = (i + 1) % segs
        bm.faces.new((ra[i], ra[i2], rb[i2], rb[i]))
    bm.faces.new(ra[::-1])
    bm.faces.new(rb)


def bone_rest_world(arm, bname):
    b = arm.data.bones[bname]
    h = arm.matrix_world @ b.head_local
    t = arm.matrix_world @ b.tail_local
    return h, t


def build_10_actions(src_map):
    idle = src_map["Idle"]
    walk = src_map["Walk"]
    run = src_map["Run"]
    atk = src_map["Attack"]
    roar = src_map["Roar"]
    die = src_map["Die"]
    out = [
        slice_retime(idle, "Idle", 64, 0.0, 1.0),
        slice_retime(walk, "Walk", 36, 0.0, 1.0),
        slice_retime(atk, "Attack", 28, 0.0, 1.0),
        slice_retime(roar, "Combo2", 28, 0.05, 0.55, hold_last=0.12),
        slice_retime(atk, "Slam", 38, 0.2, 0.95, hold_last=0.32),
        slice_retime(atk, "TideLash", 24, 0.0, 0.72),
        slice_retime(roar, "TideSpray", 38, 0.3, 0.92, hold_last=0.22),
        slice_retime(run, "Charge", 24, 0.0, 1.0),
        slice_retime(roar, "Roar", 46, 0.0, 1.0),
        slice_retime(die, "Defeat", 56, 0.0, 1.0, hold_last=0.25),
    ]
    out_set = set(out)
    for a in list(bpy.data.actions):
        if a not in out_set:
            bpy.data.actions.remove(a)
    names = ["Idle", "Walk", "Attack", "Combo2", "Slam", "TideLash", "TideSpray", "Charge", "Roar", "Defeat"]
    for a, n in zip(out, names):
        a.name = n
    return out


def load_clean(path):
    clear()
    bpy.context.scene.render.fps = 30
    bpy.context.scene.render.fps_base = 1.0
    bpy.ops.import_scene.gltf(filepath=path)
    sc = bpy.context.scene
    arm = next(o for o in sc.objects if o.type == "ARMATURE")
    meshes = [o for o in sc.objects if o.type == "MESH" and o.find_armature() == arm and len(o.data.vertices) > 10]
    for o in list(sc.objects):
        if o.type == "MESH" and o not in meshes:
            bpy.data.objects.remove(o, do_unlink=True)
    # 减面前进 REST 姿态，保顶点组与 UV
    old_pos = arm.data.pose_position
    arm.data.pose_position = "REST"
    bpy.context.view_layer.update()
    for m in meshes:
        tot_v = len(m.data.vertices)
        # 先摘掉原 Armature 修改器（避免非首修改器应用告警），减面后按原设置重挂
        for md in list(m.modifiers):
            m.modifiers.remove(md)
        if tot_v > 20000:
            mod = m.modifiers.new("Decim", "DECIMATE")
            mod.ratio = 0.52
            bpy.ops.object.select_all(action="DESELECT")
            m.select_set(True)
            bpy.context.view_layer.objects.active = m
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception as e:
                print("decimate skip", m.name, e)
                if mod.name in m.modifiers:
                    m.modifiers.remove(m.modifiers[mod.name])
        amod = m.modifiers.new("Armature", "ARMATURE")
        amod.object = arm
    arm.data.pose_position = old_pos
    bpy.context.view_layer.update()
    # 缩贴图到 1024
    for img in bpy.data.images:
        if img.size[0] > 1024:
            img.scale(1024, 1024)
            try:
                img.pack()
            except Exception:
                pass
    # 移除原动作前先用 src 映射克隆（在 build_10_actions 里完成）
    src_map = {}
    for a in list(bpy.data.actions):
        base = a.name.split("|")[-1].split(".")[0]
        src_map[base] = a
    actions = build_10_actions(src_map)
    return arm, meshes, actions


def normalize_scale_ground(arm, meshes, target_h):
    mn, mx = eval_bounds(meshes)
    factor = target_h / max(mx.z - mn.z, 1e-4)
    arm.scale = [s * factor for s in arm.scale]
    bpy.context.view_layer.update()
    mn, mx = eval_bounds(meshes)
    arm.location.x -= (mn.x + mx.x) * 0.5
    arm.location.y -= (mn.y + mx.y) * 0.5
    arm.location.z -= mn.z
    bpy.context.view_layer.update()


def render_previews(tag, mesh_for_mat, arm, height_m):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam, vcmat = setup_preview()
    sc.render.resolution_x, sc.render.resolution_y = 700, 860
    sc.render.image_settings.file_format = "PNG"
    # 把 vcmat 只赋给无贴图补充？不要改原贴图材质！保持原材质渲染
    d = height_m * 2.0
    shots = [
        (f"{tag}_1_front", (d * 0.2, -d * 1.05, height_m * 0.52), (0, 0, height_m * 0.45), "Idle", 12),
        (f"{tag}_2_3q_skill", (d * 0.9, -d * 0.8, height_m * 0.58), (0, 0, height_m * 0.48), "Roar", 24),
        (f"{tag}_3_attack_3q", (-d * 0.85, -d * 0.8, height_m * 0.55), (0, -0.2, height_m * 0.45), "Attack", 14),
        (f"{tag}_4_back_3q", (d * 0.85, d * 0.9, height_m * 0.62), (0, 0, height_m * 0.5), "Idle", 20),
    ]
    for name, loc, tgt, act_name, frame in shots[:1]:
        arm.animation_data.action = bpy.data.actions[act_name]
        sc.frame_set(frame)
        bpy.context.view_layer.update()
        look(cam, loc, tgt)
        sc.render.filepath = os.path.join(PREVIEW_DIR, f"{name}.png")
        bpy.ops.render.render(write_still=True)


def make_sovereign():
    arm, meshes, actions = load_clean(os.path.join(SRC_DIR, "horned-demon.glb"))
    normalize_scale_ground(arm, meshes, 4.3)  # 幽都魔尊本尊魔相高 4.3m（血海魔主 4.08m）
    # 按材质名重上色：玄墨紫黑魔躯 + 暗红魔肌高光、苍白骨角骨爪、赤红发光眼
    for m in meshes:
        for mat in list(m.data.materials):
            if not mat:
                continue
            nm = mat.name.lower()
            if "skin" in nm and "horn" not in nm:
                retint_base_image(mat, "#201728", "#523356", "#a84054", contrast=1.0)
            elif "horn" in nm or "claw" in nm:
                retint_base_image(mat, "#6d665e", "#b5ad9e", "#e8e0d0", contrast=0.9)
            elif "tooth" in nm:
                retint_base_image(mat, "#8c8476", "#cfc6b4", "#f2ece0")
            elif "eye" in nm or "glow" in nm:
                set_emission(mat, "#ff2438", 4.5)
                bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf:
                    bsdf.inputs["Base Color"].default_value = (*lin("#ff3344"), 1.0)
            else:
                retint_base_image(mat, "#3a101a", "#8e1e2e", "#cf3c4c")
            mat.use_backface_culling = False
    # 背后黑铁断门框魔冕 + 放射尖铁刺 + 垂链（硬绑 Chest 骨）
    chest_h, chest_t = bone_rest_world(arm, "Chest")
    back_y = chest_h.y + 0.42  # 背后（模型面朝 -Y）
    cz = (chest_h.z + chest_t.z) * 0.5

    iron_mat = simple_mat("SovereignCrownIron", "#1f1b26", rough=0.45)
    rust_mat = simple_mat("SovereignCrownRust", "#6e1826", rough=0.5, emission="#a81428", estr=0.6)

    def build_crown(bm):
        # 残门框左右立柱（向外上方挑出）
        add_cyl_between(bm, (-0.62, back_y - 0.06, cz - 0.22), (-0.86, back_y + 0.06, cz + 0.78), 0.055, 0.04, 8)
        add_cyl_between(bm, (0.62, back_y - 0.06, cz - 0.22), (0.86, back_y + 0.06, cz + 0.78), 0.055, 0.04, 8)
        add_cyl_between(bm, (-0.87, back_y + 0.06, cz + 0.8), (-0.14, back_y + 0.08, cz + 0.98), 0.05, 0.035, 8)
        add_cyl_between(bm, (0.87, back_y + 0.06, cz + 0.8), (0.2, back_y + 0.08, cz + 0.95), 0.05, 0.035, 8)
        for i in range(5):
            a = (i - 2) * 0.36
            bx = math.sin(a) * 0.4
            bz = cz + 0.35 + math.cos(a) * 0.2
            tx = math.sin(a) * 0.95
            tz = cz + 0.35 + math.cos(a) * 0.98
            add_cyl_between(bm, (bx, back_y - 0.02, bz), (tx, back_y + 0.05, tz), 0.045, 0.006, 7)
        for sx in (-1, 1):
            for k in range(3):
                add_torus(bm, (sx * 0.72, back_y - 0.02, cz + 0.15 - k * 0.12), 0.052, 0.013, n=10, m=6, rot=(math.pi / 2, 0, k * 0.7))

    orn1 = add_skinned_ornament("SovereignCrownIron", arm, build_crown, "Chest", iron_mat)
    all_meshes = meshes + [orn1]
    for m in all_meshes:
        m.parent = arm
    out = os.path.join(OUT_DIR, "thresholdSovereign.glb")
    export_glb(arm, all_meshes, actions, out)
    render_previews("sovereign_final", meshes[0], arm, 4.3)


def make_avatar():
    arm, meshes, actions = load_clean(os.path.join(SRC_DIR, "gargoyle.glb"))
    normalize_scale_ground(arm, meshes, 6.6)  # 雷尊神相本高 6.6m（游戏 scale 1.15 后约 7.6m + 巨翼展开）
    for m in meshes:
        for mat in list(m.data.materials):
            if not mat:
                continue
            nm = mat.name.lower()
            if "membrane" in nm or "wing" in nm:
                retint_base_image(mat, "#334c68", "#7da0bc", "#c8deed", contrast=0.8)
            elif "horn" in nm or "claw" in nm:
                retint_base_image(mat, "#7d5e2a", "#c9a45a", "#f4dda0", contrast=0.9)
            elif "eye" in nm or "glow" in nm:
                set_emission(mat, "#7ef2ff", 5.5)
                bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf:
                    bsdf.inputs["Base Color"].default_value = (*lin("#a8f8ff"), 1.0)
            else:
                # 青白玉大理石肌骨
                retint_base_image(mat, "#6a8094", "#b8cbd9", "#e3eef8", contrast=0.75)
            mat.use_backface_culling = False
    # 背后雷鼓环：一圈金环 + 8 面玉面金身雷鼓（雷部正神标志！硬绑 Chest 骨）
    chest_h, chest_t = bone_rest_world(arm, "Chest")
    by = chest_h.y + 0.9
    cz = (chest_h.z + chest_t.z) * 0.52
    gold_mat = simple_mat("AvatarHaloGold", "#d8b460", rough=0.38)
    drum_mat = simple_mat("AvatarDrumJade", "#e8f0f8", rough=0.4, emission="#7fd8ff", estr=0.35)

    def build_gold_ring(bm):
        add_torus(bm, (0, by, cz), 1.35, 0.05, n=48, m=8, rot=(math.pi / 2, 0, 0))
        # 八面雷鼓的鼓身（金边圆鼓筒，朝前放）
        for i in range(8):
            a = (i / 8) * math.pi * 2
            dx = math.cos(a) * 1.35
            dz = math.sin(a) * 1.35
            add_cyl_between(bm, (dx, by - 0.13, cz + dz), (dx, by + 0.13, cz + dz), 0.24, 0.24, 14)

    def build_drum_faces(bm):
        for i in range(8):
            a = (i / 8) * math.pi * 2
            dx = math.cos(a) * 1.35
            dz = math.sin(a) * 1.35
            add_cyl_between(bm, (dx, by - 0.15, cz + dz), (dx, by + 0.15, cz + dz), 0.2, 0.2, 14)

    # 骨绑放世界坐标（by 是 arm 世界坐标系下的偏移——chest_h 已是世界坐标，drum 位置按 chest 中心偏移）
    orn_gold = add_skinned_ornament("AvatarHaloGold", arm, build_gold_ring, "Chest", gold_mat)
    orn_drum = add_skinned_ornament("AvatarDrumJade", arm, build_drum_faces, "Chest", drum_mat)
    all_meshes = meshes + [orn_gold, orn_drum]
    out = os.path.join(OUT_DIR, "thunderAvatar.glb")
    export_glb(arm, all_meshes, actions, out)
    render_previews("avatar_final", meshes[0], arm, 6.6)


def main():
    clear()
    make_sovereign()
    print("SOVEREIGN_PREPARE_DONE", flush=True)


if __name__ == "__main__":
    main()
