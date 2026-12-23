"""把外部 CC0 / CC-BY 骨骼怪资产转成游戏用的 xiaowu 怪物 GLB。

用法：
  Blender -b -P tools/monsters/convert_assets.py -- fox  <Quaternius Fox.glb>
  Blender -b -P tools/monsters/convert_assets.py -- wyrm <tarisland_dragon_high_poly.glb>

只留 Idle / Walk / Attack 三段动作，统一比例、脚底贴地、面朝 -Y（导出后 +Z）。
来源与许可见 public/models/monsters/CREDITS.md。
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import push_nla  # noqa: E402

MODELS = os.path.join(ROOT, "../../public/models/monsters")


def lin(h):
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions, bpy.data.materials):
        for item in list(block):
            block.remove(item)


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


def clone_retime(src, new_name, new_len_frames, start=None, end=None):
    """复制动作并把时间轴映射到 [0, new_len_frames]；线性插值避免手柄错位。"""
    act = src.copy()
    act.name = new_name
    f0, f1 = src.frame_range
    if start is None:
        start = f0
    if end is None:
        end = f1
    span = max(end - start, 1e-4)
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                for fc in cb.fcurves:
                    for kp in fc.keyframe_points:
                        t = (kp.co.x - start) / span * new_len_frames
                        kp.co.x = t
                        kp.interpolation = "LINEAR"
                    fc.update()
    act.use_frame_range = True
    act.frame_start = 0.0
    act.frame_end = float(new_len_frames)
    act.use_fake_user = True
    return act


def export_glb(arm, meshes, actions, out):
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
    print("WROTE", os.path.abspath(out), os.path.getsize(os.path.abspath(out)),
          "meshes", [(m.name, len(m.data.vertices)) for m in meshes],
          "actions", [a.name for a in actions])


def convert_fox(src):
    clear()
    bpy.ops.import_scene.gltf(filepath=src)
    arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.parent == arm]
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH" and o not in meshes:
            bpy.data.objects.remove(o, do_unlink=True)
    arm.name = "FoxRig"
    meshes[0].name = "Fox"

    # Quaternius 原始 armature scale=100；压到 0.30 左右（高约 0.84m，含尾长约 1.7m）
    mn, mx = eval_bounds(meshes)
    h = mx.z - mn.z
    factor = 0.86 / h
    arm.scale = [s * factor for s in arm.scale]
    bpy.context.view_layer.update()
    mn, mx = eval_bounds(meshes)
    cx, cy = (mn.x + mx.x) * 0.5, (mn.y + mx.y) * 0.5
    arm.location.x -= cx
    arm.location.y -= cy
    arm.location.z -= mn.z
    bpy.context.view_layer.update()

    # 配色：雾狸（橘褐背、浅奶油胸、深褐足、黑鼻）
    palette = {
        "Main": "#c47a3a",
        "Main_Light": "#ecd2a8",
        "Grey": "#6b4a32",
        "Black": "#1c1411",
    }
    for mat in bpy.data.materials:
        key = mat.name.split(".")[0]
        if key in palette and mat.use_nodes:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf:
                bsdf.inputs["Base Color"].default_value = (*lin(palette[key]), 1.0)
                bsdf.inputs["Metallic"].default_value = 0.0
                bsdf.inputs["Roughness"].default_value = 0.86
        mat.use_backface_culling = False

    src_actions = {a.name: a for a in bpy.data.actions}
    new_actions = [
        clone_retime(src_actions["Idle"], "Idle", 80),
        clone_retime(src_actions["Walk"], "Walk", 32),
        clone_retime(src_actions["Attack"], "Attack", 28),
    ]
    for a in list(bpy.data.actions):
        if a not in new_actions:
            bpy.data.actions.remove(a)
    for a, name in zip(new_actions, ("Idle", "Walk", "Attack")):
        a.name = name
    export_glb(arm, meshes, new_actions, os.path.join(MODELS, "fox.glb"))


def convert_wyrm(src):
    clear()
    bpy.ops.import_scene.gltf(filepath=src)
    sc = bpy.context.scene
    arm = next(o for o in sc.objects if o.type == "ARMATURE")
    meshes = [o for o in sc.objects if o.type == "MESH" and o.parent == arm and len(o.data.vertices) > 100]
    for o in list(sc.objects):
        if o.type == "MESH" and o not in meshes:
            bpy.data.objects.remove(o, do_unlink=True)
    arm.name = "WyrmRig"
    for i, m in enumerate(meshes):
        m.name = f"WyrmBody{i}"

    # 贴图缩到 1024，重打包，减小 GLB
    for img in bpy.data.images:
        if img.size[0] > 1024:
            img.scale(1024, 1024)
            try:
                img.pack()
            except Exception as exc:
                print("pack image failed", img.name, exc)

    src_actions = {a.name: a for a in bpy.data.actions}
    mn, mx = eval_bounds(meshes)
    height = mx.z - mn.z
    factor = 1.18 / height
    arm.scale = [s * factor for s in arm.scale]
    bpy.context.view_layer.update()
    mn, mx = eval_bounds(meshes)
    arm.location.x -= (mn.x + mx.x) * 0.5
    arm.location.y -= (mn.y + mx.y) * 0.5 + 0.05
    arm.location.z -= mn.z
    bpy.context.view_layer.update()

    stand = src_actions["Qishilong_stand"]
    walk = src_actions["Qishilong_walk"]
    attack = src_actions["Qishilong_attack01"]
    s0, s1 = stand.frame_range
    w0, w1 = walk.frame_range
    # 攻击截取：起势→扑咬→回收
    a0, _ = attack.frame_range
    new_actions = [
        clone_retime(stand, "Idle", round(s1 - s0), s0, s1),
        clone_retime(walk, "Walk", round(w1 - w0), w0, w1),
        clone_retime(attack, "Attack", 32, 40.0, 104.0),
    ]
    for a in list(bpy.data.actions):
        if a not in new_actions:
            bpy.data.actions.remove(a)
    for a, name in zip(new_actions, ("Idle", "Walk", "Attack")):
        a.name = name
    export_glb(arm, meshes, new_actions, os.path.join(MODELS, "wyrm.glb"))


def convert_quad(src, kind, palette, target_h, fps_actions, extra=None):
    clear()
    bpy.ops.import_scene.gltf(filepath=src)
    arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.parent == arm]
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH" and o not in meshes:
            bpy.data.objects.remove(o, do_unlink=True)
    arm.name = kind.title() + "Rig"
    meshes[0].name = kind.title()
    mn, mx = eval_bounds(meshes)
    factor = target_h / (mx.z - mn.z)
    arm.scale = [s * factor for s in arm.scale]
    bpy.context.view_layer.update()
    mn, mx = eval_bounds(meshes)
    arm.location.x -= (mn.x + mx.x) * 0.5
    arm.location.y -= (mn.y + mx.y) * 0.5
    arm.location.z -= mn.z
    bpy.context.view_layer.update()
    for mat in bpy.data.materials:
        key = mat.name.split(".")[0]
        if key in palette and mat.use_nodes:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf:
                bsdf.inputs["Base Color"].default_value = (*lin(palette[key]), 1.0)
                bsdf.inputs["Metallic"].default_value = 0.0
                bsdf.inputs["Roughness"].default_value = 0.88
        mat.use_backface_culling = False
    src_actions = {a.name: a for a in bpy.data.actions}
    new_actions = []
    for out_name, src_name, new_len in fps_actions:
        pick = next(a for name, a in src_actions.items() if name == src_name or name.endswith("|" + src_name))
        new_actions.append(clone_retime(pick, out_name, new_len))
    for a in list(bpy.data.actions):
        if a not in new_actions:
            bpy.data.actions.remove(a)
    for a, (name, _, _) in zip(new_actions, fps_actions):
        a.name = name
    export_glb(arm, meshes, new_actions, os.path.join(MODELS, kind + ".glb"))


def convert_ridgebeast(src):
    convert_quad(src, "ridgebeast", {
        "Main": "#686a64",
        "Main_Light": "#b1aa93",
        "Eyes_Black": "#ffb03a",
        "Nose": "#29241f",
    }, 1.08, [("Idle", "Idle", 80), ("Walk", "Walk", 32), ("Attack", "Attack", 28)])


def convert_windling(src):
    convert_quad(src, "windling", {
        "Hywirl_Main": "#a9ced0",
        "Eye_White": "#e8fbff",
        "Eye_Black": "#1b2d32",
    }, 1.18, [("Idle", "Flying_Idle", 60), ("Walk", "Fast_Flying", 24), ("Attack", "Punch", 28)])


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    kind, src = argv[0], argv[1]
    if kind == "fox":
        convert_fox(src)
    elif kind == "wyrm":
        convert_wyrm(src)
    elif kind == "ridgebeast":
        convert_ridgebeast(src)
    elif kind == "windling":
        convert_windling(src)
    else:
        raise SystemExit(f"unknown asset {kind}")


if __name__ == "__main__":
    main()
