"""仙界执律雷尊（人形武神法相）由开源 CC BY 4.0 人形武神 + CC BY 4.0 原创动作库重定向生成。

源模型：
  - 角色："Samurai General" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0
    tools/monsters/source_ch9/samurai-general.glb（17 骨 A-pose 东方大将甲胄，含战扇与佩刀）
  - 动作："Mannequin Man" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0
    tools/monsters/source_ch9/mannequin-man.glb（65 骨 T-pose，36 段纯代码原创动作，非 Mixamo 原文件）

改动：
  - 角色重上色为冷青白玉甲 + 鎏金镶边 + 霜蓝白披风 + 金雷纹（保留贴图明暗细节与 PBR），删除 COLOR_0。
  - 身后加一圈八面小金边雷鼓（雷部正神标志，100% 硬绑 Chest 骨）。
  - 把动作库 36 段里的格斗/施法/倒地等片段按「关节方向差值旋转 + 髋部高度位移缩放」逐帧重定向到 17 骨人形，
    烘出游戏通用 10 段动作（Idle / Walk / Attack / Combo2 / Slam / TideLash / TideSpray / Charge / Roar / Defeat）。
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import push_nla, setup_preview, look  # noqa: E402

sys.path.insert(0, ROOT)
from prepare_ch9_bosses import retint_base_image, lin, clear, slice_retime  # noqa: E402

SRC_DIR = os.path.join(ROOT, "source_ch9")
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(ROOT)), "public", "models", "monsters")
PREVIEW_DIR = os.path.join(ROOT, "ch9_avatar_preview")


# (目标骨, 源首关节, 源子关节, 目标参考子骨 or None, 模式)
MAP_SPEC = [
    ("Hips", "mixamorig:Hips", "mixamorig:Spine", "Spine", "hips"),
    ("Spine", "mixamorig:Spine1", "mixamorig:Spine2", "Chest", "dir"),
    ("Chest", "mixamorig:Spine2", "mixamorig:Neck", "Neck", "dir"),
    ("Neck", "mixamorig:Neck", "mixamorig:Head", "Head", "dir"),
    ("Head", "mixamorig:Head", "mixamorig:HeadTop_End", None, "head_delta"),
    ("UpperArm_L", "mixamorig:LeftArm", "mixamorig:LeftForeArm", "LowerArm_L", "dir"),
    ("LowerArm_L", "mixamorig:LeftForeArm", "mixamorig:LeftHand", "Hand_L", "dir"),
    ("Hand_L", "mixamorig:LeftHand", "mixamorig:LeftHandMiddle1", "LowerArm_L", "dir_from_parent"),
    ("UpperArm_R", "mixamorig:RightArm", "mixamorig:RightForeArm", "LowerArm_R", "dir"),
    ("LowerArm_R", "mixamorig:RightForeArm", "mixamorig:RightHand", "Hand_R", "dir"),
    ("Hand_R", "mixamorig:RightHand", "mixamorig:RightHandMiddle1", "LowerArm_R", "dir_from_parent"),
    ("UpperLeg_L", "mixamorig:LeftUpLeg", "mixamorig:LeftLeg", "LowerLeg_L", "dir"),
    ("LowerLeg_L", "mixamorig:LeftLeg", "mixamorig:LeftFoot", "Foot_L", "dir"),
    ("Foot_L", "mixamorig:LeftFoot", "mixamorig:LeftToeBase", None, "world_delta"),
    ("UpperLeg_R", "mixamorig:RightUpLeg", "mixamorig:RightLeg", "LowerLeg_R", "dir"),
    ("LowerLeg_R", "mixamorig:RightLeg", "mixamorig:RightFoot", "Foot_R", "dir"),
    ("Foot_R", "mixamorig:RightFoot", "mixamorig:RightToeBase", None, "world_delta"),
]


def make_retarget_action(src_arm, tgt_arm, src_act, out_name, n_frames, a=0.0, b=1.0, hold_last=0.0):
    """把 src_act 中 [a,b] 区间按 30fps 方向重定向烘成新 action。"""
    sc = bpy.context.scene
    prev_action = tgt_arm.animation_data.action if tgt_arm.animation_data else None
    new_act = bpy.data.actions.new(out_name)
    if tgt_arm.animation_data is None:
        tgt_arm.animation_data_create()
    tgt_arm.animation_data.action = new_act

    src_arm.animation_data.action = src_act
    f0, f1 = src_act.frame_range
    sf0 = f0 + (f1 - f0) * a
    sf1 = f0 + (f1 - f0) * b
    move_span = max(1.0, (n_frames - 1) * (1.0 - hold_last))

    t_rest_head = {b.name: b.head_local.copy() for b in tgt_arm.data.bones}
    t_rest_q = {b.name: b.matrix_local.to_quaternion().normalized() for b in tgt_arm.data.bones}
    s_rest_head = {b.name: b.head_local.copy() for b in src_arm.data.bones}

    hips_ratio = t_rest_head["Hips"].z / max(s_rest_head["mixamorig:Hips"].z, 1e-4)

    # 预计算每骨参考向量
    rest_refs = {}
    for tb, _sj, _sc, tcref, mode in MAP_SPEC:
        if mode == "dir":
            t_rest_dir = (t_rest_head[tcref] - t_rest_head[tb]).normalized()
        elif mode == "dir_from_parent":
            # 手参考：目标前臂方向与手偏移合成（更接近腕部自然方向）
            parent_b = tcref
            t_rest_dir = ((t_rest_head[tb] - t_rest_head[parent_b]) * 0.4 + (t_rest_head[parent_b] - t_rest_head[tb]) * -0.6).normalized()
            # 直接用 手腕-肘 方向做目标参考，保留手掌角度差由源角度差补足
            t_rest_dir = (t_rest_head[tb] - t_rest_head[parent_b]).normalized()
        else:
            t_rest_dir = None
        rest_refs[tb] = t_rest_dir

    src_names_valid = {b.name for b in src_arm.data.bones}
    for tb, sj, scj, _tc, _m in MAP_SPEC:
        if sj not in src_names_valid or scj not in src_names_valid:
            print("WARN missing src bone", sj, scj)

    for f in range(1, n_frames + 1):
        u = (f - 1) / max(move_span, 1e-4)
        u = min(1.0, max(0.0, u))
        sframe = sf0 + (sf1 - sf0) * u
        si = int(math.floor(sframe))
        sf_sub = sframe - si
        sc.frame_set(si, subframe=sf_sub)
        bpy.context.view_layer.update()

        # 第一遍先写 Hips 位移与朝向
        hips_s_cur = src_arm.pose.bones["mixamorig:Hips"].head.copy()
        hips_s_rest = s_rest_head["mixamorig:Hips"]
        pb_h = tgt_arm.pose.bones["Hips"]
        m_rest_h = pb_h.bone.matrix_local
        # 目标髋部参考：位置在 rest 基上加上源髋位移*比例；朝向用源髋世界 delta 作用于目标 rest
        pb_hips_src = src_arm.pose.bones["mixamorig:Hips"]
        R_hips_s_cur = pb_hips_src.matrix.to_3x3()
        # 源 rest 髋部 armature 矩阵
        R_hips_s_rest = src_arm.data.bones["mixamorig:Hips"].matrix_local.to_3x3()
        R_new_h = R_hips_s_cur @ R_hips_s_rest.inverted() @ m_rest_h.to_3x3()
        pos_h = t_rest_head["Hips"] + (hips_s_cur - hips_s_rest) * hips_ratio
        m_h = R_new_h.to_4x4()
        m_h.translation = pos_h
        pb_h.matrix = m_h
        bpy.context.view_layer.update()
        pb_h.keyframe_insert(data_path="location", frame=f)
        pb_h.keyframe_insert(data_path="rotation_quaternion", frame=f)

        # 其余骨按父子顺序写方向
        for tb, sj, scj, _tc, mode in MAP_SPEC:
            if tb == "Hips":
                continue
            pb_t = tgt_arm.pose.bones[tb]
            pb_s = src_arm.pose.bones[sj]
            # 当前头位置用层级算出的 pb_t.matrix 平移分量（父骨刚更新过）
            cur_pos = pb_t.matrix.to_translation().copy()
            if mode == "dir" or mode == "dir_from_parent":
                dir_s_rest = (s_rest_head[scj] - s_rest_head[sj]).normalized()
                dir_s_cur = (pb_s.head - (src_arm.pose.bones[scj].head if mode == "dir_from_parent" else pb_s.head * 0))  # placeholder below
                if mode == "dir":
                    dir_s_cur = (src_arm.pose.bones[scj].head - pb_s.head).normalized()
                    dir_t_rest = rest_refs[tb]
                    R_w = dir_s_rest.rotation_difference(dir_s_cur)
                    dir_t_new = (R_w @ dir_t_rest).normalized()
                    q_new = rest_refs[tb].rotation_difference(dir_t_new) @ t_rest_q[tb]
                else:
                    # 手部：源手相对源前臂夹角的增量，映射到目标手相对目标前臂
                    pf_s = src_arm.pose.bones[{"Hand_L": "mixamorig:LeftForeArm", "Hand_R": "mixamorig:RightForeArm"}[tb]].head
                    ch_s = src_arm.pose.bones[scj].head
                    dir_s_hand_cur = (ch_s - pb_s.head).normalized()
                    dir_s_fore_cur = (pb_s.head - pf_s).normalized()
                    # 源 rest 手与前臂
                    pf_sr = s_rest_head[{"Hand_L": "mixamorig:LeftForeArm", "Hand_R": "mixamorig:RightForeArm"}[tb]]
                    ch_sr = s_rest_head[scj]
                    dir_s_hand_rest = (ch_sr - s_rest_head[sj]).normalized()
                    dir_s_fore_rest = (s_rest_head[sj] - pf_sr).normalized()
                    # 源手方向变化应用到目标手 rest 方向（以目标前臂方向为参考基准保持夹角）
                    dir_t_hand_rest = (t_rest_head[tb] - t_rest_head[_tc]).normalized()
                    dir_t_fore_rest = (t_rest_head[tb] - t_rest_head[_tc]).normalized()
                    # 目标当前前臂朝向（从已更新的 LowerArm 骨骼矩阵取方向：取肘到腕位差更稳）
                    p_lo = tgt_arm.pose.bones[_tc].head
                    dir_t_fore_cur = (pb_t.head - p_lo).normalized()
                    # 角度偏移（手偏离前臂的向量差）：在源 cur 与源 rest 间的变化平移过来
                    delta_vec = (dir_s_hand_cur - dir_s_hand_rest)
                    dir_t_new = (dir_t_fore_cur + delta_vec).normalized()
                    q_new = dir_t_hand_rest.rotation_difference(dir_t_new) @ t_rest_q[tb]
            elif mode == "head_delta":
                R_s_cur = pb_s.matrix.to_3x3()
                R_s_rest = src_arm.data.bones[sj].matrix_local.to_3x3()
                R_new = R_s_cur @ R_s_rest.inverted() @ t_rest_q[tb].to_matrix()
                q_new = R_new.to_quaternion()
            else:  # world_delta（脚）
                R_s_cur = pb_s.matrix.to_3x3()
                R_s_rest = src_arm.data.bones[sj].matrix_local.to_3x3()
                R_new = R_s_cur @ R_s_rest.inverted() @ t_rest_q[tb].to_matrix()
                q_new = R_new.to_quaternion()

            m = q_new.to_matrix().to_4x4()
            m.translation = cur_pos
            pb_t.matrix = m
            bpy.context.view_layer.update()
            pb_t.keyframe_insert(data_path="rotation_quaternion", frame=f)

    new_act.use_fake_user = True
    new_act.frame_start = 0.0
    new_act.frame_end = float(n_frames)
    tgt_arm.animation_data.action = prev_action
    return new_act


def build_ten_from_retarget(src_arm, tgt_arm):
    S = {a.name: a for a in bpy.data.actions if a.name in [
        "Idle", "Walk", "Run", "Fight Idle", "Punch", "Kick", "Throw", "Pointing", "Death", "Block", "Jump"
    ]}
    specs = [
        ("Idle", "Fight Idle", 60, 0.0, 1.0, 0.0),          # 格斗戒备架势循环
        ("Walk", "Walk", 36, 0.0, 1.0, 0.0),
        ("Attack", "Punch", 28, 0.05, 0.85, 0.1),           # 挥拳/扇斩
        ("Combo2", "Kick", 32, 0.05, 0.95, 0.15),           # 蹬踹雷威
        ("Slam", "Throw", 38, 0.0, 0.95, 0.28),             # 抡臂下砸（托印砸地）
        ("TideLash", "Punch", 24, 0.0, 0.55, 0.0),          # 快速突刺电击
        ("TideSpray", "Pointing", 36, 0.0, 0.45, 0.45),     # 抬手剑指前方施法
        ("Charge", "Run", 24, 0.0, 1.0, 0.0),
        ("Roar", "Throw", 46, 0.0, 0.38, 0.55),             # 举臂向天蓄雷（大招吟唱）
        ("Defeat", "Death", 56, 0.0, 1.0, 0.25),            # 倒地不起
    ]
    out = []
    for new_name, s_name, n, a, b, h in specs:
        act = make_retarget_action(src_arm, tgt_arm, S[s_name], new_name, n, a, b, h)
        out.append(act)
        print("BAKED", new_name, "from", s_name, flush=True)
    return out


def add_thunder_drum_ring(arm):
    chest_b = arm.data.bones["Chest"]
    # 在 arm 局部空间构造（胸骨背后 +Y 方向是背：模型面朝 -Y? 检查 samurai 朝向：pose matrix Y 朝后，直接用骨骼局部坐标以 Chest 坐标系为参考再转到 arm 局部）
    # Chest 在 arm 局部坐标：head_local/tail_local；背后方向用 Head 骨骼朝向判定（简单取 arm 局部 Y 正半轴为背后——稍后渲染确认正反）
    ch = chest_b.head_local
    ct = chest_b.tail_local
    cz = (ch.z + ct.z) * 0.5 - 0.08
    by = ch.y + 0.17  # 背后偏移（若正反面反了渲染可见再改符号）

    gold_m = bpy.data.materials.new("AvatarGoldDrum")
    gold_m.use_nodes = True
    b1 = next(n for n in gold_m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b1.inputs["Base Color"].default_value = (*lin("#d8b25a"), 1.0)
    b1.inputs["Roughness"].default_value = 0.4
    b1.inputs["Metallic"].default_value = 0.0

    jade_m = bpy.data.materials.new("AvatarJadeDrumFace")
    jade_m.use_nodes = True
    b2 = next(n for n in jade_m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b2.inputs["Base Color"].default_value = (*lin("#eef6ff"), 1.0)
    b2.inputs["Roughness"].default_value = 0.4
    if "Emission Color" in b2.inputs:
        b2.inputs["Emission Color"].default_value = (*lin("#7fd8ff"), 1.0)
        b2.inputs["Emission Strength"].default_value = 1.2

    def cyl(bm, c, axis, r, h):
        M = Matrix.Translation(Vector(c)) @ Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized()).to_matrix().to_4x4()
        res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=16, radius1=r, radius2=r, depth=h, matrix=M)

    def make_part(name, build_fn, mat):
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        build_fn(bm)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        ob.parent = arm
        ob.matrix_parent_inverse = Matrix.Identity(4)
        vg = ob.vertex_groups.new(name="Chest")
        vg.add(list(range(len(me.vertices))), 1.0, "REPLACE")
        md = ob.modifiers.new("Armature", "ARMATURE")
        md.object = arm
        me.materials.append(mat)
        return ob

    def ring_build(bm):
        # 加厚圆环：用小圆柱连接成 32 段金圈
        for i in range(32):
            a0 = (i / 32) * math.pi * 2
            a1 = ((i + 1) / 32) * math.pi * 2
            p0 = (math.cos(a0) * 0.36, by, cz + math.sin(a0) * 0.36)
            p1 = (math.cos(a1) * 0.36, by, cz + math.sin(a1) * 0.36)
            cyl(bm, ((p0[0] + p1[0]) * 0.5, by, (p0[2] + p1[2]) * 0.5), (p1[0] - p0[0], 0, p1[2] - p0[2]), 0.015, (Vector(p1) - Vector(p0)).length)

    def drums_build(bm):
        for i in range(8):
            a = (i / 8) * math.pi * 2
            dx, dz = math.cos(a) * 0.36, math.sin(a) * 0.36
            cyl(bm, (dx, by - 0.015, cz + dz), (0, 1, 0), 0.038, 0.05)

    o1 = make_part("AvatarThunderRingGold", ring_build, gold_m)
    o2 = make_part("AvatarThunderDrumsJade", drums_build, jade_m)
    return [o1, o2]


def main():
    clear()
    bpy.context.scene.render.fps = 30
    bpy.context.scene.render.fps_base = 1.0

    # 1) 导入动作源（Mannequin Man）
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC_DIR, "mannequin-man.glb"))
    src_arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")

    # 2) 导入人形目标（Samurai General）并记录动作表引用避免删除源动作
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC_DIR, "samurai-general.glb"))
    tgt_arm = None
    for o in bpy.context.scene.objects:
        if o.type == "ARMATURE" and o != src_arm:
            tgt_arm = o
    tgt_meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.find_armature() == tgt_arm]

    # 缩放到 5.8m（仙界雷尊人形神相高于幽都魔尊 4.3m，低于血海魔主夸张感但更挺拔有神威）
    # 先在 rest 姿态求包围盒（用目标原 3 段动画中 Idle 第 1 帧）
    bpy.context.view_layer.update()
    mn = Vector((1e9, 1e9, 1e9)); mx = Vector((-1e9, -1e9, -1e9))
    for m in tgt_meshes:
        mw = m.matrix_world
        for v in m.data.vertices:
            w = mw @ v.co
            mn.x, mn.y, mn.z = min(mn.x, w.x), min(mn.y, w.y), min(mn.z, w.z)
            mx.x, mx.y, mx.z = max(mx.x, w.x), max(mx.y, w.y), max(mx.z, w.z)
    factor = 5.8 / max(mx.z - mn.z, 1e-4)
    tgt_arm.scale = [s * factor for s in tgt_arm.scale]
    bpy.context.view_layer.update()

    # 玉白鎏金上色
    for m in tgt_meshes:
        for mat in list(m.data.materials):
            if not mat:
                continue
            nm = mat.name.lower()
            # 打印材质名方便核对
            print("TGT MAT", m.name, mat.name)
            if "cape" in nm or "cloak" in nm:
                # 霜蓝白披风（仙家雪氅）
                retint_base_image(mat, "#4b6582", "#a4c2dc", "#f0f8ff", contrast=0.85)
            elif "gilt" in nm:
                # 纯鎏金镶件与金盔饰（克制、暖金不橙）
                retint_base_image(mat, "#b08a3c", "#e5c46e", "#fff0bc", contrast=0.9)
            elif "face" in nm:
                # 仙君自然俊朗人物肤色（偏冷白俊逸）
                retint_base_image(mat, "#b88464", "#e3b896", "#f8dcc2", contrast=0.9)
            elif "tabi" in nm or "sole" in nm:
                retint_base_image(mat, "#bccad8", "#eef4fa", "#ffffff", contrast=0.9)
            else:
                # 甲片/铁甲/布衣主体全部改冷青白玉与月白
                retint_base_image(mat, "#5a738c", "#b6cce0", "#f2f8ff", contrast=0.85)
    for m in tgt_meshes:
        for mat in m.data.materials:
            if mat:
                mat.use_backface_culling = False

    # 3) 重定向 10 段动作
    actions = build_ten_from_retarget(src_arm, tgt_arm)

    # 4) 删除动作源 armature 与其 mesh（只留目标模型）
    for o in list(bpy.context.scene.objects):
        if o != tgt_arm and o not in tgt_meshes:
            if o.type in ("MESH", "ARMATURE", "EMPTY"):
                bpy.data.objects.remove(o, do_unlink=True)
    # 删除不再被目标使用的源动作
    for a in list(bpy.data.actions):
        if a not in actions:
            bpy.data.actions.remove(a)
    names_fixed = ["Idle", "Walk", "Attack", "Combo2", "Slam", "TideLash", "TideSpray", "Charge", "Roar", "Defeat"]
    for act, nm in zip(actions, names_fixed):
        act.name = nm

    # 5) 骨绑雷鼓环（在 scale 后的世界/arm 局部空间取胸骨位置）
    orns = add_thunder_drum_ring(tgt_arm)
    all_meshes = tgt_meshes + orns

    # 6) 清理 COLOR_0 与落地高度对齐（取 Idle 第 5 帧最低脚点平移到 z=0）
    for m in all_meshes:
        for attr in list(m.data.color_attributes):
            m.data.color_attributes.remove(attr)
    tgt_arm.animation_data.action = actions[0]
    bpy.context.scene.frame_set(5)
    bpy.context.view_layer.update()
    mn_z = 1e9
    dg = bpy.context.evaluated_depsgraph_get()
    for m in all_meshes:
        eo = m.evaluated_get(dg)
        me = eo.to_mesh()
        for v in me.vertices:
            mn_z = min(mn_z, (m.matrix_world @ v.co).z)
        eo.to_mesh_clear()
    tgt_arm.location.z -= mn_z
    bpy.context.view_layer.update()

    out = os.path.join(OUT_DIR, "thunderAvatar.glb")
    push_nla(tgt_arm, actions)
    bpy.ops.object.select_all(action="DESELECT")
    tgt_arm.select_set(True)
    for m in all_meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = tgt_arm
    bpy.ops.export_scene.gltf(
        filepath=out,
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
    print("AVATAR_HUMANOID_EXPORTED", os.path.getsize(out), [a.name for a in actions], flush=True)

    # 渲染 6 张关键动作帧
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    sc, cam, _m = setup_preview()
    sc.render.resolution_x, sc.render.resolution_y = 700, 860
    sc.render.image_settings.file_format = "PNG"
    shots = [
        ("av_1_idle_front", (1.8, -8.5, 3.4), (0, 0, 2.7), "Idle", 5),
        ("av_2_attack", (-6.5, -6.5, 3.6), (0, -0.3, 2.7), "Attack", 14),
        ("av_3_slam_throw", (6.5, -6.5, 3.8), (0, -0.2, 2.8), "Slam", 20),
        ("av_4_point_spell", (6.2, -6.2, 3.6), (0, -0.2, 2.9), "TideSpray", 16),
        ("av_5_roar_cast", (-6.5, -5.5, 4.2), (0, 0, 3.2), "Roar", 20),
        ("av_6_defeat", (6.5, -6.0, 2.8), (0, 0, 1.4), "Defeat", 46),
    ]
    for name, loc, tgt, act_name, frame in shots[:2]:
        tgt_arm.animation_data.action = bpy.data.actions[act_name]
        sc.frame_set(frame)
        bpy.context.view_layer.update()
        look(cam, loc, tgt)
        sc.render.filepath = os.path.join(PREVIEW_DIR, f"{name}.png")
        bpy.ops.render.render(write_still=True)
    print("AVATAR_PREVIEWS_DONE", flush=True)


if __name__ == "__main__":
    main()
