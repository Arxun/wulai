"""第八程 · 血海专属精细骨骼怪（溺名游魂 / 赤潮魍魉 / 冥灯鬼火 / 血魔）。

做法与第 4~5 程 legion 怪一致：独立分件雕刻、分区顶点色、人工权重偏好绑定、
蒙皮并烘焙 Idle / Walk / Attack 三段动作（Attack 第 14 帧出手对齐游戏判定）。
本文件为纯程序化自建，不使用外部模型素材。

用法：
  "$HOME/Applications/Blender.app/Contents/MacOS/Blender" -b -P tools/monsters/build_bloodsea.py -- soulDrowned crimsonGhoul soulLantern bloodFiend
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import bind_manual, fbm, key_loc, key_rot, loft, make_armature, ring  # noqa: E402
from legionkit import (  # noqa: E402
    Assembly,
    add_blade,
    add_box,
    add_box_between,
    add_oval,
    add_polyline_tube,
    add_ring_loft,
    add_rock,
    add_sheet,
    anim_action,
    clamp,
    finish_export,
    lin,
    mixc,
    mulc,
    render_shots,
    vary,
)

MODELS = os.path.join(os.path.dirname(os.path.dirname(ROOT)), "public", "models", "monsters")
PREVIEWS = os.path.join(ROOT, "bloodsea_preview")


def nb(co, scale, seed):
    return fbm(Vector((co.x * scale + seed, co.y * scale, co.z * scale)))




def point_bone(arm, bname, f, target_vec, loc=None):
    """按骨架空间绝对目标方向摆骨骼（Blender 坐标：Z 上、-Y 正前），并 keyframe 四元数，避免局部欧拉轴歧义。"""
    pb = arm.pose.bones.get(bname)
    if not pb:
        return
    pb.rotation_mode = "QUATERNION"
    bpy.context.view_layer.update()
    M = pb.matrix.copy()
    pos = M.to_translation()
    cur_y = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    tgt = Vector(target_vec).normalized()
    q = cur_y.rotation_difference(tgt)
    new_m = (q.to_matrix().to_4x4() @ M)
    new_m.translation = pos
    pb.matrix = new_m
    bpy.context.view_layer.update()
    pb.keyframe_insert(data_path="rotation_quaternion", frame=f)
    if loc is not None:
        pb.location = Vector(loc)
        pb.keyframe_insert(data_path="location", frame=f)
    bpy.context.view_layer.update()


def reset_pose_quat(arm, f):
    # 确保未显式指定的骨骼在该帧不残留上一关键帧的旋转（对动作只改部分骨骼的情况很重要）
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.keyframe_insert(data_path="rotation_quaternion", frame=f)


def lock_bone(ranked, name):
    """100% 硬绑到单一骨骼（后两名放极大距离让权重趋近 0，供 bind_manual 取前 3 归一）。"""
    rest = [(1e6, n) for _, n in ranked if n != name][:2]
    return [(0.001, name)] + rest


def prefer_by_regions(co, ranked, rules, fallback_names=("Hips", "Spine", "Chest")):
    for cond, bone_name in rules:
        if cond:
            return lock_bone(ranked, bone_name)
    for d, name in ranked:
        if name in fallback_names:
            return lock_bone(ranked, name)
    return ranked


def out_of(kind):
    return os.environ.get("LEGION_OUT_DIR") and os.path.join(os.environ["LEGION_OUT_DIR"], f"{kind}.glb") or os.path.join(MODELS, f"{kind}.glb")


def preview_shots(height):
    mid = height * 0.52
    d = height * 1.9 + 0.5
    ad = d * 1.12
    return [
        ("front", (0, -d, mid), (0, 0, mid), "Idle", 1),
        ("three_quarter", (d * 0.62, -d * 0.78, mid + height * 0.08), (0, 0, mid), "Idle", 20),
        ("side", (d, 0, mid), (0, 0, mid), "Idle", 1),
        ("back", (0, d, mid + 0.05), (0, 0, mid), "Idle", 1),
        ("walk", (d * 0.7, -d * 0.72, mid + 0.05), (0, 0, mid), "Walk", 9),
        ("attack_windup", (ad * 0.62, -ad * 0.78, mid + height * 0.1), (0, -0.2, mid), "Attack", 8),
        ("attack_hit", (ad * 0.62, -ad * 0.78, mid + height * 0.1), (0, -0.2, mid), "Attack", 14),
    ]


def export_monster(kind, obj_name, A, bones, prefer, idle, walk, attack, height):
    global arm_obj
    mesh = A.join(obj_name)
    arm_obj = make_armature(f"{obj_name}Rig", bones)
    bind_manual(mesh, arm_obj, prefer)
    acts = [anim_action(arm_obj, "Idle", idle), anim_action(arm_obj, "Walk", walk), anim_action(arm_obj, "Attack", attack)]
    finish_export(mesh, arm_obj, acts, out_of(kind))
    if not os.environ.get("LEGION_NO_RENDER"):
        pdir = os.path.join(PREVIEWS, kind)
        if os.path.isdir(pdir):
            for fn in os.listdir(pdir):
                if fn.endswith(".png"):
                    os.remove(os.path.join(pdir, fn))
        render_shots(mesh, arm_obj, pdir, preview_shots(height))


def humanoid_bones(z_scale=1.0):
    z = lambda v: v * z_scale
    bones = [
        ("Root", (0, 0.02, z(0.02)), (0, 0.02, z(0.22)), None),
        ("Hips", (0, 0.02, z(0.44)), (0, 0.03, z(0.62)), "Root"),
        ("Spine", (0, 0.03, z(0.62)), (0, 0.04, z(0.85)), "Hips"),
        ("Chest", (0, 0.04, z(0.85)), (0, 0.0, z(1.08)), "Spine"),
        ("Neck", (0, -0.02, z(1.10)), (0, -0.11, z(1.18)), "Chest"),
        ("Head", (0, -0.12, z(1.20)), (0, -0.20, z(1.38)), "Neck"),
        ("Jaw", (0, -0.22, z(1.17)), (0, -0.31, z(1.11)), "Head"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"UpperArm.{tag}", (0.39 * sx, 0.02, z(0.99)), (0.52 * sx, -0.04, z(0.63)), "Chest"),
            (f"Forearm.{tag}", (0.52 * sx, -0.04, z(0.63)), (0.55 * sx, -0.22, z(0.28)), f"UpperArm.{tag}"),
            (f"Hand.{tag}", (0.55 * sx, -0.22, z(0.28)), (0.55 * sx, -0.34, z(0.07)), f"Forearm.{tag}"),
            (f"Leg.{tag}", (0.17 * sx, 0.0, z(0.42)), (0.21 * sx, -0.11, z(0.03)), "Hips"),
        ]
    return bones


# ===========================================================================
# 1. 溺名游魂 · soulDrowned（被血海泡掉名字的人形幽魂：湿破长袍、遮脸乱发、碎裂名籍牌、枯爪）
# ===========================================================================
def build_soul_drowned():
    A = Assembly()
    skin_dk = lin("#6d727b")
    skin = lin("#a9b0b8")
    skin_cold = lin("#c6cdd4")
    robe_dk = lin("#1e232c")
    robe = lin("#333b49")
    robe_wet = lin("#252b36")
    blood_soak = lin("#561a26")
    hair = lin("#121318")
    wood = lin("#4d3e32")
    wood_lt = lin("#75614d")
    ink = lin("#1c1613")
    eye_cold = lin("#b8e4e8")

    def p_skin(co):
        n = nb(co, 6, 3)
        return mixc(skin_dk, skin_cold, clamp(0.45 + 0.4 * n + co.z * 0.12))

    def p_robe(co):
        n = nb(co, 5.5, 7)
        # 下摆被暗红潮血浸染（高度越低越红，边缘参差）
        soak = clamp((0.82 - co.z + 0.12 * n) * 1.35)
        base = mixc(robe_dk, robe, 0.35 + 0.4 * n)
        c = mixc(base, blood_soak, soak * 0.78)
        return vary(c, co, 0.12, 9.0, 2.3)

    def p_hair(co):
        return vary(hair, co, 0.25, 8, 4)

    def p_wood(co):
        n = nb(co, 10, 2)
        return mixc(wood, wood_lt, 0.35 + 0.4 * n)

    # 1) 枯瘦身躯（内衬，不外露太多）
    def body_fn(bm):
        add_oval(bm, (0, 0.03, 0.86), (0.22, 0.17, 0.28), rot=(0.16, 0, 0), segs=12, rings_n=6, jag=0.05)
        add_oval(bm, (0, -0.08, 1.12), (0.13, 0.12, 0.15), rot=(0.25, 0, 0), segs=10, rings_n=5, jag=0.04)
        add_oval(bm, (0, -0.18, 1.30), (0.145, 0.16, 0.185), rot=(0.3, 0, 0), segs=12, rings_n=6, jag=0.04)  # 深低头颅
        add_oval(bm, (0, -0.25, 1.17), (0.085, 0.08, 0.06), rot=(0.3, 0, 0), segs=10, rings_n=4, jag=0.05)  # 松垂下巴
        # 腿（从破袍缝隙里露出的细白腿）
        for sx in (-1, 1):
            add_oval(bm, (0.11 * sx, 0.0, 0.24), (0.06, 0.06, 0.24), rot=(-0.08, 0, 0.03 * sx), segs=10, rings_n=5, jag=0.04)
    A.part("body", p_skin, body_fn, smooth=True)

    # 2) 湿破多层长袍（交叠前襟、外披、碎布条下摆）
    def robe_fn(bm):
        # 主袍身圆筒微喇
        rows = [
            (0, 0.04, 1.12, 0.24, 0.19),
            (0, 0.03, 0.92, 0.25, 0.20),
            (0, 0.02, 0.68, 0.27, 0.22),
            (0, 0.01, 0.42, 0.31, 0.25),
            (0, 0.0, 0.20, 0.34, 0.28),
        ]
        add_ring_loft(bm, rows, segs=18, jag=0.05, seed=16)
        # 交叠前襟斜布片（左压右）
        add_sheet(bm, [
            [(-0.20, -0.20, 1.08), (-0.04, -0.23, 1.10), (0.12, -0.21, 1.06)],
            [(-0.14, -0.24, 0.78), (0.04, -0.27, 0.80), (0.20, -0.23, 0.76)],
            [(-0.18, -0.27, 0.46), (0.0, -0.30, 0.44), (0.22, -0.26, 0.42)],
            [(-0.22, -0.28, 0.22), (-0.02, -0.31, 0.16), (0.20, -0.28, 0.25)],
        ], thick=(0, 0.014, 0))
        # 肩背厚披领
        add_oval(bm, (0, 0.05, 1.10), (0.32, 0.24, 0.11), rot=(0.12, 0, 0), segs=14, rings_n=4, jag=0.12)
        # 12 条被水泡烂垂下的破布条（长度参差，围一圈）
        for i in range(14):
            a = (i / 14) * math.tau
            r = 0.27
            x = math.cos(a) * r
            y = math.sin(a) * (r * 0.82)
            top = 0.66 - 0.06 * (i % 3)
            bot = 0.03 + 0.12 * ((i * 7) % 5) / 5.0
            tipx = x * 1.2 + math.sin(i * 2.3) * 0.04
            tipy = y * 1.2
            w = 0.055 + 0.015 * (i % 3)
            add_blade(bm, [(x, y, top), ((x + tipx) * 0.5, (y + tipy) * 0.5, (top + bot) * 0.5), (tipx, tipy, bot)],
                      [w, w * 0.85, w * 0.25], normal=(math.cos(a), math.sin(a), 0), thick=0.012)
    A.part("robe", p_robe, robe_fn, smooth=False)

    # 3) 遮脸湿长发（全包顶发帽 + 整圈垂到下颌以下的湿发束，正面只见发丝不见白脸）
    def hair_fn(bm):
        add_oval(bm, (0, -0.15, 1.39), (0.185, 0.19, 0.135), rot=(0.22, 0, 0), segs=14, rings_n=6, jag=0.08)
        for i in range(36):
            a = (i / 36) * math.tau
            rx = math.cos(a) * 0.165
            ry = -0.16 + math.sin(a) * 0.175
            frontness = max(0.0, -math.sin(a))
            bot_z = 1.18 - frontness * 0.15 - 0.06 * ((i * 3) % 4) / 4.0
            mid_z = (1.44 + bot_z) * 0.5
            out_x = rx * 1.16
            out_y = ry - frontness * 0.05
            add_blade(bm, [(rx * 0.82, ry + 0.02, 1.46), (rx * 1.06, ry, mid_z), (out_x, out_y, bot_z)],
                      [0.032, 0.036, 0.008], normal=(math.cos(a), math.sin(a), 0), thick=0.01)
    A.part("hair", p_hair, hair_fn, smooth=False)

    # 4) 胸前断裂「名籍牌」
    def plaque_fn(bm):
        add_box(bm, (-0.015, -0.268, 0.83), (0.065, 0.016, 0.13), rot=(0.12, 0.28, 0), bevel=0.004)
        add_box(bm, (0.065, -0.272, 0.80), (0.058, 0.016, 0.10), rot=(-0.1, -0.36, 0), bevel=0.004)
    A.part("plaque", p_wood, plaque_fn, smooth=False)

    def ink_fn(bm):
        for dz in (0.035, 0.0, -0.03):
            add_box(bm, (-0.017, -0.280, 0.83 + dz), (0.03, 0.005, 0.006), rot=(0.12, 0.28, 0))
            add_box(bm, (0.066, -0.282, 0.80 + dz * 0.8), (0.026, 0.005, 0.005), rot=(-0.1, -0.36, 0))
    A.part("ink", lambda co: ink, ink_fn, smooth=False)

    # 5) 袖子与手：严格沿骨骼线段画，关节球衔接，硬绑对应骨，绝不撕裂或缩进袍子
    def sleeves_fn(bm):
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0.36 * sx, 0.02, 1.04), (0.52 * sx, -0.04, 0.65)], [0.125, 0.105], 10, wobble=0.05)
            add_polyline_tube(bm, [(0.52 * sx, -0.04, 0.66), (0.55 * sx, -0.18, 0.36)], [0.10, 0.082], 10, wobble=0.06)
            add_oval(bm, (0.39 * sx, 0.02, 1.0), (0.12, 0.12, 0.12), segs=8, rings_n=4)
            add_oval(bm, (0.52 * sx, -0.04, 0.64), (0.10, 0.10, 0.10), segs=8, rings_n=4)
    A.part("sleeves", p_robe, sleeves_fn, smooth=True)

    def hands_fn(bm):
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0.55 * sx, -0.20, 0.32), (0.55 * sx, -0.28, 0.19)], [0.035, 0.034], 8)
            add_oval(bm, (0.55 * sx, -0.29, 0.17), (0.034, 0.042, 0.048), segs=8, rings_n=4)
            for k in range(4):
                fx = 0.55 * sx + (k - 1.5) * 0.016 * sx
                add_polyline_tube(bm, [(fx, -0.32, 0.15), (fx, -0.41, 0.11), (fx, -0.46, 0.07)], [0.011, 0.009, 0.0035], 5)
            add_polyline_tube(bm, [(0.52 * sx, -0.30, 0.19), (0.49 * sx, -0.36, 0.15)], [0.011, 0.006], 5)
    A.part("hands", p_skin, hands_fn, smooth=True)

    def eyes_fn(bm):
        for sx in (-1, 1):
            add_oval(bm, (0.046 * sx, -0.325, 1.28), (0.011, 0.008, 0.008), segs=6, rings_n=3, jag=0.02)
    A.part("eyes", lambda co: eye_cold, eyes_fn, smooth=True)

    bones = humanoid_bones(1.02)

    def prefer(co, ranked):
        if abs(co.x) > 0.47 and co.z < 0.36:
            return lock_bone(ranked, "Hand.L" if co.x < 0 else "Hand.R")
        if abs(co.x) > 0.46 and co.z < 0.65:
            return lock_bone(ranked, "Forearm.L" if co.x < 0 else "Forearm.R")
        if abs(co.x) > 0.34 and 0.65 <= co.z < 1.14:
            return lock_bone(ranked, "UpperArm.L" if co.x < 0 else "UpperArm.R")
        if co.z > 1.14 and abs(co.x) < 0.24 and co.y < -0.02:
            return lock_bone(ranked, "Head")
        if co.z < 0.50 and 0.04 < abs(co.x) < 0.22:
            return lock_bone(ranked, "Leg.L" if co.x < 0 else "Leg.R")
        return prefer_by_regions(co, ranked, [], ("Hips", "Spine", "Chest"))

    def reset_idle_frame(f):
        reset_pose_quat(arm_obj, f)

    def idle():
        for f, b, sway in ((1, 0, 0), (20, 1, 0.06), (40, 0, 0), (60, -0.7, -0.05), (72, 0, 0)):
            reset_pose_quat(arm_obj, f)
            key_loc(arm_obj, "Root", f, (0, 0, 0.03 + 0.014 * b))
            point_bone(arm_obj, "Spine", f, (0.03 * sway, -0.14 - 0.02 * b, 1.0))
            point_bone(arm_obj, "Chest", f, (0.02 * sway, -0.16, 1.0))
            point_bone(arm_obj, "Neck", f, (0, -0.3, 0.95))
            point_bone(arm_obj, "Head", f, (sway * 0.4, -0.42, 0.9))  # 深低头
            point_bone(arm_obj, "UpperArm.L", f, (-0.2, -0.12, -1.0))
            point_bone(arm_obj, "UpperArm.R", f, (0.2, -0.12, -1.0))
            point_bone(arm_obj, "Forearm.L", f, (-0.08, -0.42 - 0.04 * b, -0.9))
            point_bone(arm_obj, "Forearm.R", f, (0.08, -0.42 - 0.04 * b, -0.9))
            point_bone(arm_obj, "Hand.L", f, (0, -0.5, -0.85))
            point_bone(arm_obj, "Hand.R", f, (0, -0.5, -0.85))

    def walk():
        for f, a, bob in ((1, 1, 0), (9, 0, 0.04), (18, -1, 0), (27, 0, 0.04), (36, 1, 0)):
            reset_pose_quat(arm_obj, f)
            key_loc(arm_obj, "Root", f, (0, 0, 0.06 + bob * a * a))
            point_bone(arm_obj, "Spine", f, (0, -0.24, 1.0))
            point_bone(arm_obj, "Head", f, (0.06 * a, -0.4, 0.9))
            point_bone(arm_obj, "Leg.L", f, (-0.05, -0.25 * a, -1.0))
            point_bone(arm_obj, "Leg.R", f, (0.05, 0.25 * a, -1.0))
            point_bone(arm_obj, "UpperArm.L", f, (-0.24, -0.2 + 0.15 * a, -1.0))
            point_bone(arm_obj, "UpperArm.R", f, (0.24, -0.2 - 0.15 * a, -1.0))
            point_bone(arm_obj, "Forearm.L", f, (-0.1, -0.55, -0.8))
            point_bone(arm_obj, "Forearm.R", f, (0.1, -0.55, -0.8))
            point_bone(arm_obj, "Hand.L", f, (0, -0.6, -0.7))
            point_bone(arm_obj, "Hand.R", f, (0, -0.6, -0.7))

    def attack():
        # 双爪阴森前抓：前摇手收到肩侧微举，第 14 帧双臂水平向正前方（-Y）直插抓出
        for f, reach, spread, down in ((1, 0.15, 0.2, -0.3), (8, -0.3, 0.38, -0.15), (11, -0.35, 0.42, -0.12), (14, 1.0, 0.08, -0.06), (18, 0.9, 0.1, -0.08), (24, 0.3, 0.2, -0.2), (28, 0.15, 0.2, -0.3)):
            reset_pose_quat(arm_obj, f)
            key_loc(arm_obj, "Root", f, (0, -0.32 * reach, 0.06))
            point_bone(arm_obj, "Spine", f, (0, -0.1 - 0.12 * max(0, reach), 1.0))
            point_bone(arm_obj, "Chest", f, (0, -0.12 - 0.1 * max(0, reach), 1.0))
            point_bone(arm_obj, "Head", f, (0, -0.42, 0.9))  # 始终低头阴森，不趴地
            point_bone(arm_obj, "UpperArm.L", f, (-spread, -0.45 - 0.55 * max(0, reach), -0.55 + down + 0.3 * max(0, reach)))
            point_bone(arm_obj, "UpperArm.R", f, (spread, -0.45 - 0.55 * max(0, reach), -0.55 + down + 0.3 * max(0, reach)))
            point_bone(arm_obj, "Forearm.L", f, (-0.06, -0.92, -0.18 if reach > 0.5 else -0.4))
            point_bone(arm_obj, "Forearm.R", f, (0.06, -0.92, -0.18 if reach > 0.5 else -0.4))
            point_bone(arm_obj, "Hand.L", f, (0, -0.98, -0.15))
            point_bone(arm_obj, "Hand.R", f, (0, -0.98, -0.15))

    export_monster("soulDrowned", "SoulDrowned", A, bones, prefer, idle, walk, attack, 1.95)
    return idle, walk, attack


# ===========================================================================
# 2. 赤潮魍魉 · crimsonGhoul（夜叉恶鬼：铁锈暗红裂岩躯体、墨黑骨刺甲、獠牙面、断碑石刀）
# ===========================================================================
def build_crimson_ghoul():
    A = Assembly()
    skin_dk = lin("#3b1118")
    skin = lin("#7a242d")
    skin_lt = lin("#9c3538")
    armor_dk = lin("#1e1d24")
    armor = lin("#35323c")
    armor_edge = lin("#5d5868")
    horn = lin("#241b20")
    horn_tip = lin("#8a7f80")
    bone = lin("#c7b89e")
    blade = lin("#5c5866")
    blade_dk = lin("#33303b")
    chain = lin("#5b5650")
    eye = lin("#ff8b4a")

    def p_skin(co):
        n = nb(co, 6, 4)
        c = mixc(skin_dk, skin, clamp(0.4 + 0.5 * n))
        # 细裂纹微亮棱
        if n > 0.32:
            c = mixc(c, skin_lt, 0.5)
        return c

    def p_armor(co):
        n = nb(co, 8, 8)
        return mixc(armor_dk, armor, clamp(0.3 + 0.5 * n))

    def p_horn(co):
        t = clamp((co.z - 1.4) * 1.5)
        return mixc(horn, horn_tip, t * 0.55)

    def p_blade(co):
        # 断碑石刀：中间凿槽暗、两侧刃口亮
        n = nb(co, 7, 12)
        c = mixc(blade_dk, blade, 0.4 + 0.4 * n)
        if abs(co.x - 0.66) > 0.08:
            c = mixc(c, armor_edge, 0.35)
        return c

    # 躯干
    def torso_fn(bm):
        add_rock(bm, (0, 0.03, 0.48), (0.28, 0.24, 0.2), segs=9, rings_n=5, jag=0.12, seed=1)
        add_rock(bm, (0, 0.02, 0.76), (0.40, 0.29, 0.28), segs=10, rings_n=6, jag=0.12, seed=2)
        add_rock(bm, (0, 0.10, 0.98), (0.38, 0.28, 0.24), rot=(0.15, 0, 0), segs=10, rings_n=5, jag=0.12, seed=3)
        # 腹甲横纹肌块
        for k in range(3):
            for sx in (-1, 1):
                add_oval(bm, (0.10 * sx, -0.23, 0.56 + k * 0.1), (0.095, 0.05, 0.045), segs=8, rings_n=4)
    A.part("torso", p_skin, torso_fn, smooth=True)

    # 头与夜叉面具獠牙
    def head_fn(bm):
        add_oval(bm, (0, -0.16, 1.28), (0.19, 0.18, 0.18), segs=12, rings_n=6, jag=0.05)
        add_oval(bm, (0, -0.29, 1.20), (0.13, 0.08, 0.09), segs=10, rings_n=4, jag=0.05)  # 下颌
        for sx in (-1, 1):
            # 倒竖浓眉骨
            add_blade(bm, [(0.02 * sx, -0.33, 1.32), (0.09 * sx, -0.34, 1.34), (0.16 * sx, -0.29, 1.30)], [0.03, 0.04, 0.015], normal=(0, 1, 0), thick=0.015)
            # 短粗外弯角
            add_polyline_tube(bm, [(0.11 * sx, -0.15, 1.40), (0.19 * sx, -0.12, 1.53), (0.23 * sx, -0.06, 1.62), (0.20 * sx, 0.0, 1.67)], [0.06, 0.048, 0.03, 0.008], 8, wobble=0.05)
    A.part("head", p_skin, head_fn, smooth=True)

    def face_dark_fn(bm):
        # 鼻吻与獠牙底座暗面
        add_oval(bm, (0, -0.335, 1.25), (0.055, 0.03, 0.04), segs=8, rings_n=4)
    A.part("nose", lambda co: skin_dk, face_dark_fn, smooth=True)

    def teeth_fn(bm):
        for sx in (-1, 1):
            # 上犬齿向下长獠牙、下犬齿向上交错
            add_polyline_tube(bm, [(0.08 * sx, -0.36, 1.23), (0.085 * sx, -0.375, 1.15), (0.075 * sx, -0.38, 1.10)], [0.028, 0.018, 0.003], 6)
            add_polyline_tube(bm, [(0.06 * sx, -0.365, 1.14), (0.065 * sx, -0.38, 1.21), (0.06 * sx, -0.38, 1.25)], [0.024, 0.015, 0.003], 6)
    A.part("teeth", lambda co: bone, teeth_fn, smooth=True)

    def eye_fn(bm):
        for sx in (-1, 1):
            add_oval(bm, (0.072 * sx, -0.34, 1.285), (0.026, 0.018, 0.018), segs=8, rings_n=3)
    A.part("eyes", lambda co: eye, eye_fn, smooth=True)

    # 骨刺肩甲与背刺
    def armor_fn(bm):
        for sx in (-1, 1):
            # 三层叠甲肩
            add_box(bm, (0.40 * sx, 0.02, 1.05), (0.28, 0.34, 0.10), rot=(0, 0.28 * sx, 0), bevel=0.025)
            add_box(bm, (0.44 * sx, 0.02, 0.98), (0.26, 0.32, 0.08), rot=(0, 0.36 * sx, 0), bevel=0.02)
            # 肩背骨刺三根
            for k in range(3):
                z0 = 1.08 - k * 0.08
                add_polyline_tube(bm, [(0.42 * sx, 0.10 + k * 0.03, z0), (0.56 * sx, 0.22 + k * 0.05, z0 + 0.14), (0.64 * sx, 0.30 + k * 0.06, z0 + 0.24)], [0.05, 0.03, 0.006], 7)
        # 胸前甲片
        add_box(bm, (0, -0.24, 0.92), (0.42, 0.06, 0.30), rot=(-0.1, 0, 0), bevel=0.02)
        # 背脊骨刺纵列
        for k in range(4):
            z0 = 1.08 - k * 0.13
            add_polyline_tube(bm, [(0, 0.28, z0), (0, 0.42, z0 + 0.10), (0, 0.50, z0 + 0.14)], [0.045, 0.028, 0.005], 6)
    A.part("armor", p_armor, armor_fn, smooth=False)

    # 铁锈交叉锁链（胸前 X 交叉）
    def chain_fn(bm):
        for k in range(11):
            t = k / 10
            for s in (-1, 1):
                x = (-0.22 + 0.44 * t) * s
                z = 1.10 - 0.46 * t
                y = -0.285 - 0.03 * math.sin(t * math.pi)
                add_oval(bm, (x, y, z), (0.028, 0.016, 0.038), rot=(0, (0.8 if k % 2 else -0.8), 0), segs=8, rings_n=4, jag=0.02)
    A.part("chain", lambda co: chain, chain_fn, smooth=True)

    def arms_fn(bm):
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0.38 * sx, 0.02, 1.0), (0.52 * sx, -0.04, 0.63)], [0.145, 0.115], 10, wobble=0.05)
            add_polyline_tube(bm, [(0.52 * sx, -0.04, 0.64), (0.55 * sx, -0.21, 0.29)], [0.115, 0.095], 10, wobble=0.04)
            add_oval(bm, (0.52 * sx, -0.04, 0.63), (0.12, 0.12, 0.12), segs=8, rings_n=4)
    A.part("arms", p_skin, arms_fn, smooth=True)

    def bracer_fn(bm):
        for sx in (-1, 1):
            add_oval(bm, (0.535 * sx, -0.13, 0.45), (0.135, 0.135, 0.11), segs=10, rings_n=3, jag=0.04)
        for i in range(8):
            a = (i / 8) * math.tau
            x = math.cos(a) * 0.30
            y = math.sin(a) * 0.24
            add_box(bm, (x, y, 0.42), (0.15, 0.04, 0.24), rot=(0, 0, a + math.pi / 2), bevel=0.01)
    A.part("bracer", p_armor, bracer_fn, smooth=False)

    def fists_fn(bm):
        for sx in (-1, 1):
            add_oval(bm, (0.55 * sx, -0.27, 0.19), (0.095, 0.105, 0.11), segs=10, rings_n=5, jag=0.06)
            for k in range(4):
                kx = 0.55 * sx + (k - 1.5) * 0.036 * sx
                add_oval(bm, (kx, -0.355, 0.21), (0.022, 0.022, 0.028), segs=6, rings_n=3)
    A.part("fists", p_skin, fists_fn, smooth=True)

    def legs_fn(bm):
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0.17 * sx, 0.0, 0.43), (0.20 * sx, -0.08, 0.05)], [0.12, 0.09], 9, wobble=0.06)
            add_oval(bm, (0.20 * sx, -0.12, 0.05), (0.11, 0.14, 0.06), segs=10, rings_n=3, jag=0.05)
    A.part("legs", p_skin, legs_fn, smooth=True)

    def sword_blade_fn(bm):
        add_polyline_tube(bm, [(0.55, -0.20, 0.25), (0.55, -0.27, 0.19), (0.55, -0.35, 0.15)], [0.032, 0.034, 0.032], 8)
        add_box(bm, (0.55, -0.36, 0.145), (0.26, 0.06, 0.07), rot=(-0.35, 0, 0), bevel=0.012)
        add_box_between(bm, (0.55, -0.38, 0.14), (0.55, -1.38, -0.16), 0.24, 0.055, bevel=0.012, twist=0.0)
        add_blade(bm, [(0.43, -1.36, -0.14), (0.55, -1.54, -0.22), (0.65, -1.30, -0.10)], [0.10, 0.05, 0.09], normal=(0, 0.3, 1), thick=0.028)
    A.part("blade", p_blade, sword_blade_fn, smooth=False)

    def groove_fn(bm):
        add_box_between(bm, (0.55, -0.48, 0.11), (0.55, -1.24, -0.08), 0.05, 0.064, bevel=0.0)
    A.part("groove", lambda co: blade_dk, groove_fn, smooth=False)

    bones = humanoid_bones(1.0)

    def prefer(co, ranked):
        if co.x > 0.40 and co.y < -0.33 and co.z < 0.34:
            return lock_bone(ranked, "Hand.R")
        if abs(co.x) > 0.46 and co.z < 0.33:
            return lock_bone(ranked, "Hand.L" if co.x < 0 else "Hand.R")
        if abs(co.x) > 0.44 and co.z < 0.64:
            return lock_bone(ranked, "Forearm.L" if co.x < 0 else "Forearm.R")
        if abs(co.x) > 0.32 and 0.64 <= co.z < 1.1:
            return lock_bone(ranked, "UpperArm.L" if co.x < 0 else "UpperArm.R")
        if co.z < 0.5 and abs(co.x) < 0.32 and co.z > 0.02:
            return lock_bone(ranked, "Leg.L" if co.x < 0 else "Leg.R")
        if co.z > 1.12 and abs(co.x) < 0.28:
            return lock_bone(ranked, "Jaw" if co.z < 1.2 and co.y < -0.24 else "Head")
        return prefer_by_regions(co, ranked, [], ("Hips", "Spine", "Chest"))

    def idle():
        for f, b, s in ((1, 0, 0), (18, 1, 0.05), (36, 0, 0), (54, -0.8, -0.05), (72, 0, 0)):
            reset_pose_quat(arm_obj, f)
            point_bone(arm_obj, "Spine", f, (0, -0.14, 1.0))
            point_bone(arm_obj, "Chest", f, (0, -0.12, 1.0))
            point_bone(arm_obj, "Head", f, (0, -0.15, 1.0))
            # 右手持刀斜指前方地面（前臂向前下，手骨朝前下使刀尖前指下斜）
            point_bone(arm_obj, "UpperArm.R", f, (0.32, -0.18, -1.0))
            point_bone(arm_obj, "Forearm.R", f, (0.18, -0.65 - 0.04 * b, -0.75))
            point_bone(arm_obj, "Hand.R", f, (0.05, -0.9, -0.42))
            point_bone(arm_obj, "UpperArm.L", f, (-0.28, -0.15, -1.0))
            point_bone(arm_obj, "Forearm.L", f, (-0.1, -0.45, -0.85))

    def walk():
        for f, a in ((1, 1), (8, 0), (15, -1), (22, 0), (29, 1)):
            reset_pose_quat(arm_obj, f)
            point_bone(arm_obj, "Spine", f, (0, -0.2, 1.0))
            point_bone(arm_obj, "Leg.L", f, (0, -0.4 * a, -1.0))
            point_bone(arm_obj, "Leg.R", f, (0, 0.4 * a, -1.0))
            point_bone(arm_obj, "UpperArm.L", f, (-0.28, -0.25 * a, -1.0))
            point_bone(arm_obj, "Forearm.L", f, (-0.1, -0.5, -0.8))
            point_bone(arm_obj, "UpperArm.R", f, (0.3, 0.12 * a, -1.0))
            point_bone(arm_obj, "Forearm.R", f, (0.15, -0.65, -0.7))
            point_bone(arm_obj, "Hand.R", f, (0.05, -0.9, -0.35))

    def attack():
        # 举刀过头前上方蓄力（手腕指向上前方让刀朝天前举，绝不翻到脑后）→ 第 14 帧劈到身前下方
        # 参数：arm_dir(上臂), fore_dir(前臂), hand_dir(手/刀向)
        keys = [
            (1,  (0.32, -0.18, -1), (0.18, -0.65, -0.75), (0.05, -0.9, -0.42)),
            (8,  (0.48, 0.05, 0.45), (0.25, -0.45, 0.85), (0.1, -0.55, 0.85)),
            (11, (0.50, -0.05, 0.5), (0.2, -0.55, 0.8), (0.08, -0.65, 0.78)),
            (14, (0.2, -0.8, -0.45), (0.05, -0.96, -0.28), (0, -0.98, -0.2)),
            (18, (0.22, -0.76, -0.5), (0.05, -0.94, -0.32), (0, -0.96, -0.24)),
            (24, (0.28, -0.4, -0.85), (0.1, -0.7, -0.65), (0.04, -0.92, -0.35)),
            (28, (0.32, -0.18, -1), (0.18, -0.65, -0.75), (0.05, -0.9, -0.42)),
        ]
        for f, ud, fd, hd in keys:
            reset_pose_quat(arm_obj, f)
            key_loc(arm_obj, "Root", f, (0, -0.22 if f in (14, 18) else 0, 0.02))
            sp = -0.12 if f in (8, 11) else (0.28 if f in (14, 18) else 0.14)
            point_bone(arm_obj, "Spine", f, (0, sp, 1.0))
            point_bone(arm_obj, "Head", f, (0, -0.2, 1.0))
            point_bone(arm_obj, "UpperArm.R", f, ud)
            point_bone(arm_obj, "Forearm.R", f, fd)
            point_bone(arm_obj, "Hand.R", f, hd)
            point_bone(arm_obj, "UpperArm.L", f, (-0.4, -0.35 if f in (8, 11) else -0.7, -0.6))
            point_bone(arm_obj, "Forearm.L", f, (-0.15, -0.75, -0.45))

    export_monster("crimsonGhoul", "CrimsonGhoul", A, bones, prefer, idle, walk, attack, 1.88)


# ===========================================================================
# 3. 冥灯鬼火 · soulLantern（中式瓜棱旧招魂纸灯笼，竹篾骨架、下浸暗红血潮、裂口青冷鬼火、符纸流苏）
# ===========================================================================
def build_soul_lantern():
    A = Assembly()
    paper_top = lin("#cfc8bc")
    paper_mid = lin("#a69f94")
    blood = lin("#651923")
    blood_dk = lin("#380d14")
    bamboo = lin("#3c2c22")
    frame = lin("#232228")
    tassel = lin("#7c1d29")
    charm_paper = lin("#cbb078")
    glow_core = lin("#b8f4ff")
    glow_inner = lin("#5bc4d8")

    # 灯笼中心在 z = 1.18，高 0.96（z 从 0.70 到 1.66）
    def profile_rx(z):
        # z 归一化 t ∈ [0,1]，瓜形鼓腹
        t = (z - 0.70) / 0.96
        return 0.22 + 0.25 * math.sin(math.pi * clamp(t)) ** 0.85

    def p_paper(co):
        # 从下到上的血潮浸染（边缘不齐）
        n = nb(co, 8, 5)
        h_level = 1.03 + 0.12 * n + 0.04 * math.sin(co.x * 22 + co.y * 17)
        if co.z < h_level:
            depth = clamp((h_level - co.z) * 2.2)
            return mixc(blood, blood_dk, depth * 0.65)
        return mixc(paper_mid, paper_top, clamp(0.4 + 0.5 * n))

    def paper_fn(bm):
        rows = []
        for k in range(11):
            z = 0.70 + (0.96 * k) / 10
            rx = profile_rx(z)
            rows.append((0, 0, z, rx, rx * 0.94))
        add_ring_loft(bm, rows, segs=32, jag=0.0, seed=41)
    A.part("paper", p_paper, paper_fn, smooth=True)

    # 16 道纵向竹篾骨架 + 5 道横箍细环
    def rib_fn(bm):
        for i in range(16):
            a = (i / 16) * math.tau
            pts = []
            for k in range(9):
                z = 0.70 + (0.96 * k) / 8
                r = profile_rx(z) + 0.012
                pts.append((math.cos(a) * r, math.sin(a) * r * 0.94, z))
            add_polyline_tube(bm, pts, [0.011] * len(pts), 5, wobble=0.0)
        for z in (0.74, 0.94, 1.18, 1.42, 1.62):
            r = profile_rx(z) + 0.015
            ring_pts = [(math.cos(k / 24 * math.tau) * r, math.sin(k / 24 * math.tau) * r * 0.94, z) for k in range(25)]
            add_polyline_tube(bm, ring_pts, [0.012] * 25, 5, wobble=0.0)
    A.part("ribs", lambda co: bamboo, rib_fn, smooth=True)

    # 顶部黑铁挑檐灯盖与提环、底部底盘
    def cap_fn(bm):
        # 上盖两层八角檐盘
        add_ring_loft(bm, [(0, 0, 1.63, 0.30, 0.29), (0, 0, 1.70, 0.36, 0.35), (0, 0, 1.77, 0.16, 0.16), (0, 0, 1.82, 0.10, 0.10)], segs=8, jag=0.0, seed=50)
        # 顶珠与铁提环
        add_oval(bm, (0, 0, 1.85), (0.05, 0.05, 0.05), segs=8, rings_n=4)
        ring_pts = [(math.cos(k / 12 * math.tau) * 0.055, 0, 1.93 + math.sin(k / 12 * math.tau) * 0.065) for k in range(13)]
        add_polyline_tube(bm, ring_pts, [0.01] * 13, 5)
        # 断掉的半截黑色弯挑杆（向右上方伸出）
        add_polyline_tube(bm, [(0.0, 0, 1.97), (0.10, -0.02, 2.08), (0.32, -0.06, 2.14), (0.52, -0.08, 2.08)], [0.018, 0.016, 0.013, 0.008], 6)
        # 下底盘
        add_ring_loft(bm, [(0, 0, 0.68, 0.25, 0.24), (0, 0, 0.62, 0.22, 0.21)], segs=12, jag=0.0, seed=54)
    A.part("cap", lambda co: frame, cap_fn, smooth=False)

    # 灯笼正面裂口内透出的青冷鬼火光核（在灯笼内部略靠前，透过裂口与外圈青气）
    def core_fn(bm):
        # 半嵌在灯笼破洞里的青白鬼火团（前端凸出纸面外，不被封闭纸壳挡住）
        add_oval(bm, (0, -0.40, 1.16), (0.095, 0.085, 0.155), segs=12, rings_n=6, jag=0.1)
    A.part("core", lambda co: glow_core, core_fn, smooth=True)

    # 破开的纸皮外卷裂片（垂在光核前两侧，让光核从破口露出来）
    def charred_rim_fn(bm):
        # 破洞四周焦黑外翻纸边环
        for i in range(10):
            a0 = (i / 10) * math.tau
            x = math.cos(a0) * 0.105
            z = 1.16 + math.sin(a0) * 0.168
            add_blade(bm, [(x * 1.25, -0.44, z * 1.0 + 0.002), (x * 0.92, -0.465, z)], [0.028, 0.016], normal=(math.cos(a0), -0.6, math.sin(a0)), thick=0.01)
    A.part("charred", lambda co: blood_dk, charred_rim_fn, smooth=False)

    def flap_fn(bm):
        add_sheet(bm, [
            [(-0.10, -0.43, 1.48), (-0.18, -0.40, 1.46)],
            [(-0.08, -0.49, 1.28), (-0.21, -0.45, 1.26)],
            [(-0.06, -0.46, 1.06), (-0.19, -0.43, 1.02)],
            [(-0.05, -0.36, 0.86), (-0.14, -0.35, 0.84)],
        ], thick=(0, 0.012, 0))
        add_sheet(bm, [
            [(0.10, -0.43, 1.46), (0.17, -0.41, 1.47)],
            [(0.08, -0.49, 1.30), (0.20, -0.45, 1.24)],
            [(0.06, -0.46, 1.08), (0.18, -0.44, 1.10)],
            [(0.05, -0.36, 0.88), (0.13, -0.35, 0.85)],
        ], thick=(0, 0.012, 0))
    A.part("flap", p_paper, flap_fn, smooth=False)

    # 外圈悬浮青火小团（绕在灯笼周围像被吸引的游火）
    def wisp_fn(bm):
        for i in range(5):
            a = i * (math.tau / 5) + 0.4
            r = 0.58
            x, y = math.cos(a) * r, math.sin(a) * r
            z = 1.05 + 0.22 * math.sin(i * 2.1)
            add_oval(bm, (x, y, z), (0.045, 0.045, 0.075), segs=8, rings_n=4, jag=0.1)
            add_polyline_tube(bm, [(x, y, z + 0.04), (x * 1.05, y * 1.05, z + 0.14)], [0.028, 0.004], 6)
    A.part("wisps", lambda co: glow_inner, wisp_fn, smooth=True)

    # 底部 5 条红穗流苏与两侧残旧黄符纸
    def tassel_fn(bm):
        for i in range(7):
            a = (i / 7) * math.tau
            r = 0.12 if i < 6 else 0
            x, y = math.cos(a) * r, math.sin(a) * r
            drop = 0.42 + 0.08 * (i % 2)
            add_polyline_tube(bm, [(x, y, 0.62), (x * 1.1, y * 1.1, 0.62 - drop * 0.5), (x * 1.3, y * 1.3, 0.62 - drop)], [0.024, 0.018, 0.005], 6)
            # 流苏结
            add_oval(bm, (x, y, 0.60), (0.032, 0.032, 0.028), segs=8, rings_n=3)
    A.part("tassel", lambda co: tassel, tassel_fn, smooth=True)

    def charm_fn(bm):
        # 灯笼两侧贴着微微卷起的黄符纸
        add_sheet(bm, [
            [(0.36, -0.30, 1.42), (0.42, -0.33, 1.41), (0.48, -0.35, 1.38)],
            [(0.35, -0.32, 1.26), (0.42, -0.35, 1.25), (0.50, -0.37, 1.22)],
            [(0.33, -0.34, 1.10), (0.40, -0.37, 1.08), (0.49, -0.40, 1.06)],
        ], thick=(0, 0.006, 0))
        add_sheet(bm, [
            [(-0.36, -0.28, 1.38), (-0.43, -0.30, 1.37)],
            [(-0.37, -0.30, 1.22), (-0.45, -0.33, 1.20)],
            [(-0.38, -0.32, 1.06), (-0.48, -0.35, 1.03)],
        ], thick=(0, 0.006, 0))
    A.part("charm", lambda co: charm_paper, charm_fn, smooth=False)

    bones = [
        ("Root", (0, 0, 0.02), (0, 0, 0.2), None),
        ("Float", (0, 0, 0.6), (0, 0, 1.0), "Root"),
        ("Body", (0, 0, 1.0), (0, 0, 1.5), "Float"),
        ("Cap", (0, 0, 1.6), (0, 0, 2.05), "Body"),
        ("Tassel", (0, 0, 0.65), (0, 0, 0.2), "Float"),
    ]

    def prefer(co, ranked):
        def key(item):
            d, name = item
            if co.z < 0.62:
                return (0 if name == "Tassel" else 3, d)
            if co.z > 1.66:
                return (0 if name == "Cap" else 2, d)
            if math.hypot(co.x, co.y) > 0.56 and 0.95 < co.z < 1.38:
                return (0 if name == "Float" else 2, d)
            return (0 if name == "Body" else 2, d)
        return sorted(ranked, key=key)

    def idle():
        for f, b, s in ((1, 0, 0), (18, 1, 0.06), (36, 0, 0), (54, -1, -0.06), (72, 0, 0)):
            key_loc(arm_obj, "Float", f, (0.02 * s * 4, 0, 0.04 * b))
            key_rot(arm_obj, "Float", f, (0.05 * b, 0.07 * s, 0))
            key_rot(arm_obj, "Body", f, (-0.04 * b, 0.05 * s, 0.03 * s))
            key_rot(arm_obj, "Tassel", f, (-0.12 * b, -0.18 * s, 0))
            key_rot(arm_obj, "Cap", f, (0.04 * b, 0, 0))

    def walk():
        for f, s in ((1, 1), (9, 0), (18, -1), (27, 0), (36, 1)):
            key_loc(arm_obj, "Float", f, (0.05 * s, -0.02, 0.07 * abs(s)))
            key_rot(arm_obj, "Float", f, (0.16 * (1 if f in (1, 36) else 0.5), 0.22 * s, 0))
            key_rot(arm_obj, "Body", f, (-0.08, 0.1 * s, 0))
            key_rot(arm_obj, "Tassel", f, (-0.3, -0.35 * s, 0))
            key_rot(arm_obj, "Cap", f, (0.08, 0, 0))

    def attack():
        # 后仰蓄鬼火 → 前冲撞灯甩出青火
        def p(f, dz, dy, rx, trx):
            key_loc(arm_obj, "Float", f, (0, dy, 0.05 + dz))
            key_rot(arm_obj, "Float", f, (rx, 0, 0))
            key_rot(arm_obj, "Body", f, (trx, 0, 0))
            key_rot(arm_obj, "Cap", f, (trx * 0.5, 0, 0))
            key_rot(arm_obj, "Tassel", f, (-0.5 + rx * 0.8, 0, 0))
        p(1, 0, 0, 0.05, 0)
        p(8, 0.22, 0.32, -0.38, -0.2)
        p(11, 0.26, 0.38, -0.45, -0.24)
        p(14, -0.10, -0.75, 0.55, 0.32)
        p(18, -0.06, -0.62, 0.42, 0.24)
        p(24, 0.05, -0.15, 0.1, 0.05)
        p(28, 0, 0, 0.05, 0)

    export_monster("soulLantern", "SoulLantern", A, bones, prefer, idle, walk, attack, 2.0)


# ===========================================================================
# 4. 血魔 · bloodFiend（暗红潮血凝成的瘦长魔物：反关节长爪腿、背脊刺列、肩刺扇、流线竖冠魔颅）
# ===========================================================================
def build_blood_fiend():
    A = Assembly()
    blood_dk = lin("#26040a")
    blood = lin("#6c1220")
    blood_lt = lin("#a82433")
    obsidian = lin("#171219")
    claw = lin("#4a2530")
    claw_edge = lin("#b26a76")
    core_eye = lin("#ff4d5e")

    def p_flesh(co):
        # 波纹流动感色带
        w = math.sin(co.z * 16 + co.x * 9 - co.y * 5) * 0.5 + 0.5
        n = nb(co, 6, 9)
        c = mixc(blood_dk, blood, clamp(0.25 + 0.5 * w + 0.3 * n))
        return mixc(c, blood_lt, clamp((n - 0.25) * 1.4) * 0.4)

    def p_spine(co):
        t = clamp(co.z * 0.3 + (co.z - 0.8) * 0.5)
        return mixc(obsidian, blood, clamp(0.3 + 0.4 * math.sin(co.z * 12)))

    # 流线躯干（扭转水波状，腰细胸宽背耸）
    def torso_fn(bm):
        rows = [
            (0, 0.18, 0.78, 0.16, 0.15),
            (0, 0.12, 0.98, 0.21, 0.18),
            (0, 0.04, 1.22, 0.33, 0.25),
            (0, -0.04, 1.45, 0.38, 0.27),
            (0, -0.10, 1.64, 0.25, 0.20),
        ]
        add_ring_loft(bm, rows, segs=14, jag=0.05, seed=66)
        # 颈与流线魔颅
        add_polyline_tube(bm, [(0, -0.10, 1.62), (0, -0.24, 1.76), (0, -0.38, 1.86)], [0.15, 0.13, 0.11], 10, wobble=0.03)
        add_oval(bm, (0, -0.52, 1.86), (0.15, 0.25, 0.16), rot=(0.25, 0, 0), segs=12, rings_n=6, jag=0.06)
        # 下颌裂口
        add_oval(bm, (0, -0.62, 1.73), (0.11, 0.16, 0.06), rot=(0.35, 0, 0), segs=10, rings_n=4)
        # 头顶后弯独角（骨刺质感）
        add_polyline_tube(bm, [(0, -0.42, 1.98), (0, -0.32, 2.18), (0, -0.15, 2.32), (0, 0.0, 2.36)], [0.06, 0.045, 0.028, 0.006], 8)
    A.part("torso", p_flesh, torso_fn, smooth=True)

    # 面部暗红细目缝
    def eye_fn(bm):
        for sx in (-1, 1):
            add_blade(bm, [(0.04 * sx, -0.72, 1.90), (0.09 * sx, -0.69, 1.92), (0.11 * sx, -0.62, 1.93)], [0.012, 0.016, 0.004], normal=(0, -1, 0.3), thick=0.01)
    A.part("eyes", lambda co: core_eye, eye_fn, smooth=False)

    # 背脊刺列与双肩刺扇（暗红晶骨）
    def spine_fn(bm):
        for k in range(8):
            t = k / 7
            z = 1.72 - t * 0.85
            y = -0.02 + t * 0.22
            size = 0.34 - 0.13 * t
            add_polyline_tube(bm, [(0, y, z), (0, y + size * 0.8, z + size * 0.5), (0, y + size * 1.2, z + size * 0.7)], [0.058 * (1 - 0.4 * t), 0.032, 0.005], 6)
        for sx in (-1, 1):
            add_oval(bm, (0.38 * sx, 0.0, 1.52), (0.14, 0.14, 0.14), segs=8, rings_n=4, jag=0.12)
            for k in range(5):
                tipx = (0.62 + 0.07 * k) * sx
                tipy = 0.12 + 0.10 * k
                tipz = 1.76 + 0.11 * k - 0.03 * k * k
                p0 = (0.36 * sx, 0.02, 1.52)
                p1 = ((p0[0] + tipx) * 0.5, (p0[1] + tipy) * 0.5 + 0.03, (p0[2] + tipz) * 0.5 + 0.04)
                add_polyline_tube(bm, [p0, p1, (tipx, tipy, tipz)], [0.058, 0.032, 0.006], 6)
    A.part("spines", p_spine, spine_fn, smooth=False)

    # 反关节细长腿（胯 → 膝向上前凸 → 胫向下后收 → 三趾利爪）与液态尾须
    def legs_fn(bm):
        for sx in (-1, 1):
            # 大腿向前上方抬
            add_polyline_tube(bm, [(0.20 * sx, 0.12, 0.86), (0.32 * sx, -0.16, 0.62)], [0.11, 0.085], 8, wobble=0.08)
            # 反关节小腿向后下方落
            add_polyline_tube(bm, [(0.32 * sx, -0.16, 0.62), (0.28 * sx, 0.04, 0.32), (0.24 * sx, -0.06, 0.10)], [0.075, 0.052, 0.042], 8, wobble=0.06)
            # 三趾利爪
            for k in (-1, 0, 1):
                tx = 0.24 * sx + k * 0.055
                add_polyline_tube(bm, [(tx, -0.06, 0.10), (tx + k * 0.02, -0.20, 0.04), (tx + k * 0.025, -0.27, 0.01)], [0.024, 0.016, 0.004], 5)
    A.part("legs", p_flesh, legs_fn, smooth=True)

    # 腰后液态血潮飘带（没有固定腿尾的流动感，随 Hips/Root 轻摆）
    def tail_fn(bm):
        for i in range(6):
            a = (i / 6) * math.tau
            x0 = math.cos(a) * 0.16
            y0 = 0.18 + math.sin(a) * 0.12
            add_blade(bm, [(x0, y0, 0.85), (x0 * 1.4, y0 + 0.18, 0.56), (x0 * 1.6, y0 + 0.38, 0.25 - 0.06 * (i % 3))],
                      [0.07, 0.055, 0.008], normal=(math.cos(a), math.sin(a), 0.3), thick=0.018)
    A.part("tail", p_flesh, tail_fn, smooth=False)

    # 长臂与三刃弯爪
    def arms_fn(bm):
        for sx in (-1, 1):
            # 上臂细长下斜
            add_polyline_tube(bm, [(0.40 * sx, 0.0, 1.48), (0.58 * sx, -0.08, 1.08)], [0.085, 0.062], 8, wobble=0.06)
            # 前臂更长，略前伸
            add_polyline_tube(bm, [(0.58 * sx, -0.08, 1.08), (0.62 * sx, -0.30, 0.66)], [0.06, 0.044], 8, wobble=0.05)
            # 掌
            add_oval(bm, (0.62 * sx, -0.34, 0.62), (0.065, 0.075, 0.06), segs=8, rings_n=4)
    A.part("arms", p_flesh, arms_fn, smooth=True)

    def claw_fn(bm):
        for sx in (-1, 1):
            for k in range(3):
                cx = 0.62 * sx + (k - 1) * 0.045 * sx
                # 弯月镰刀爪向前下方弯
                add_polyline_tube(bm, [(cx, -0.38, 0.61), (cx, -0.54, 0.50), (cx, -0.62, 0.33), (cx, -0.62, 0.22)], [0.022, 0.019, 0.012, 0.003], 6)
            # 肘后一根倒刺
            add_polyline_tube(bm, [(0.58 * sx, 0.0, 1.06), (0.66 * sx, 0.14, 1.02)], [0.026, 0.004], 5)
    A.part("claws", lambda co: claw_edge if co.y < -0.52 else claw, claw_fn, smooth=True)

    bones = humanoid_bones(1.28)  # 比例放大适配 2.3m 身长
    # 调整骨名对应的粗略高度与体型位置匹配（直接重定义贴合本模型的骨骼坐标）
    bones = [
        ("Root", (0, 0.06, 0.02), (0, 0.06, 0.3), None),
        ("Hips", (0, 0.12, 0.84), (0, 0.12, 1.0), "Root"),
        ("Spine", (0, 0.08, 1.0), (0, 0.0, 1.26), "Hips"),
        ("Chest", (0, 0.0, 1.26), (0, -0.08, 1.58), "Spine"),
        ("Neck", (0, -0.1, 1.6), (0, -0.3, 1.76), "Chest"),
        ("Head", (0, -0.34, 1.78), (0, -0.62, 1.92), "Neck"),
        ("Jaw", (0, -0.52, 1.75), (0, -0.72, 1.68), "Head"),
        ("UpperArm.L", (-0.40, 0.0, 1.48), (-0.58, -0.08, 1.08), "Chest"),
        ("Forearm.L", (-0.58, -0.08, 1.08), (-0.62, -0.30, 0.66), "UpperArm.L"),
        ("Hand.L", (-0.62, -0.30, 0.66), (-0.62, -0.42, 0.48), "Forearm.L"),
        ("UpperArm.R", (0.40, 0.0, 1.48), (0.58, -0.08, 1.08), "Chest"),
        ("Forearm.R", (0.58, -0.08, 1.08), (0.62, -0.30, 0.66), "UpperArm.R"),
        ("Hand.R", (0.62, -0.30, 0.66), (0.62, -0.42, 0.48), "Forearm.R"),
        ("Leg.L", (-0.20, 0.12, 0.86), (-0.32, -0.16, 0.62), "Hips"),
        ("Shin.L", (-0.32, -0.16, 0.62), (-0.24, -0.06, 0.10), "Leg.L"),
        ("Leg.R", (0.20, 0.12, 0.86), (0.32, -0.16, 0.62), "Hips"),
        ("Shin.R", (0.32, -0.16, 0.62), (0.24, -0.06, 0.10), "Leg.R"),
    ]

    def prefer(co, ranked):
        if abs(co.x) > 0.52 and co.z < 0.70:
            return lock_bone(ranked, "Hand.L" if co.x < 0 else "Hand.R")
        if abs(co.x) > 0.52 and co.z < 1.15:
            return lock_bone(ranked, "Forearm.L" if co.x < 0 else "Forearm.R")
        if abs(co.x) > 0.42 and co.z < 1.56:
            return lock_bone(ranked, "UpperArm.L" if co.x < 0 else "UpperArm.R")
        if co.z < 0.42 and abs(co.x) < 0.38:
            return lock_bone(ranked, "Shin.L" if co.x < 0 else "Shin.R")
        if 0.42 <= co.z < 0.90 and abs(co.x) < 0.38 and co.y < 0.12:
            return lock_bone(ranked, "Leg.L" if co.x < 0 else "Leg.R")
        if co.z > 1.68 and abs(co.x) < 0.24 and co.y < -0.2:
            return lock_bone(ranked, "Jaw" if co.z < 1.78 and co.y < -0.45 else "Head")
        return prefer_by_regions(co, ranked, [], ("Hips", "Spine", "Chest"))

    def idle():
        for f, b, sway in ((1, 0, 0), (20, 1, 0.08), (40, 0, 0), (60, -0.8, -0.08), (72, 0, 0)):
            reset_pose_quat(arm_obj, f)
            point_bone(arm_obj, "Spine", f, (0, -0.25 - 0.04 * b, 1.0))
            point_bone(arm_obj, "Chest", f, (0, -0.3 - 0.04 * b, 1.0))
            point_bone(arm_obj, "Neck", f, (0, -0.6, 0.8))
            point_bone(arm_obj, "Head", f, (sway * 0.4, -0.85, 0.3))
            # 反关节腿：大腿向前下，小腿向后下
            for tag, sx in (("L", -1), ("R", 1)):
                point_bone(arm_obj, f"Leg.{tag}", f, (0.12 * sx, -0.65, -0.75))
                point_bone(arm_obj, f"Shin.{tag}", f, (-0.08 * sx, 0.45, -1.0))
                point_bone(arm_obj, f"UpperArm.{tag}", f, (0.25 * sx, -0.15, -1.0))
                point_bone(arm_obj, f"Forearm.{tag}", f, (0.08 * sx, -0.55 - 0.05 * b, -0.8))
                point_bone(arm_obj, f"Hand.{tag}", f, (0.05 * sx, -0.75, -0.65))

    def walk():
        for f, a in ((1, 1), (9, 0), (18, -1), (27, 0), (36, 1)):
            reset_pose_quat(arm_obj, f)
            point_bone(arm_obj, "Spine", f, (0, -0.32, 1.0))
            point_bone(arm_obj, "Head", f, (0, -0.85, 0.35))
            point_bone(arm_obj, "Leg.L", f, (-0.12, -0.6 - 0.25 * a, -0.8))
            point_bone(arm_obj, "Leg.R", f, (0.12, -0.6 + 0.25 * a, -0.8))
            point_bone(arm_obj, "Shin.L", f, (0, 0.4, -1.0))
            point_bone(arm_obj, "Shin.R", f, (0, 0.4, -1.0))
            point_bone(arm_obj, "UpperArm.L", f, (-0.28, -0.2 - 0.2 * a, -1.0))
            point_bone(arm_obj, "UpperArm.R", f, (0.28, -0.2 + 0.2 * a, -1.0))
            point_bone(arm_obj, "Forearm.L", f, (-0.05, -0.6, -0.75))
            point_bone(arm_obj, "Forearm.R", f, (0.05, -0.6, -0.75))

    def attack():
        # 伏低后引爪 → 第 14 帧向前扑抓双爪交错：保持头部在肩前上方（y 高度 > 1.4m），爪尖刺到正前方（-Y）胸口高度
        keys = [
            (1,  (0, -0.25, 1), (0, -0.85, 0.35), (-0.25, -0.15, -1), (0.25, -0.15, -1), (-0.05, -0.55, -0.8), (0.05, -0.55, -0.8), (0, -0.75, -0.65), (0, -0.75, -0.65)),
            (8,  (0, -0.18, 1), (0, -0.8, 0.4), (-0.42, 0.2, -0.4), (0.42, -0.1, -0.3), (-0.2, -0.65, 0.6), (0.1, -0.75, 0.55), (0, -0.9, 0.2), (0, -0.9, 0.3)),
            (11, (0, -0.15, 1), (0, -0.78, 0.45), (-0.45, 0.25, -0.35), (0.46, -0.05, -0.25), (-0.2, -0.65, 0.65), (0.15, -0.8, 0.6), (0, -0.9, 0.3), (0, -0.9, 0.4)),
            (14, (0, -0.38, 1), (0, -0.85, 0.5), (0.15, -0.9, -0.3), (0.35, -0.85, -0.35), (-0.05, -0.98, -0.1), (0.05, -0.98, -0.12), (0, -0.99, -0.1), (0, -0.99, -0.1)),
            (18, (0, -0.36, 1), (0, -0.85, 0.5), (0.15, -0.88, -0.35), (0.35, -0.8, -0.38), (-0.05, -0.98, -0.12), (0.05, -0.98, -0.14), (0, -0.99, -0.1), (0, -0.99, -0.1)),
            (24, (0, -0.3, 1), (0, -0.85, 0.4), (-0.2, -0.5, -0.6), (0.28, -0.2, -1), (-0.05, -0.65, -0.65), (0.05, -0.55, -0.8), (0, -0.8, -0.5), (0, -0.75, -0.65)),
            (28, (0, -0.25, 1), (0, -0.85, 0.35), (-0.25, -0.15, -1), (0.25, -0.15, -1), (-0.05, -0.55, -0.8), (0.05, -0.55, -0.8), (0, -0.75, -0.65), (0, -0.75, -0.65)),
        ]
        for f, sp, hd, ul, ur, fl, fr, hl, hr in keys:
            reset_pose_quat(arm_obj, f)
            key_loc(arm_obj, "Root", f, (0, -0.38 if f in (14, 18) else 0, 0.04))
            point_bone(arm_obj, "Spine", f, sp)
            point_bone(arm_obj, "Chest", f, (0, sp[1] * 0.9, 1))
            point_bone(arm_obj, "Head", f, hd)
            point_bone(arm_obj, "UpperArm.L", f, ul)
            point_bone(arm_obj, "UpperArm.R", f, ur)
            point_bone(arm_obj, "Forearm.L", f, fl)
            point_bone(arm_obj, "Forearm.R", f, fr)
            point_bone(arm_obj, "Hand.L", f, hl)
            point_bone(arm_obj, "Hand.R", f, hr)
            point_bone(arm_obj, "Leg.L", f, (-0.12, -0.65, -0.75))
            point_bone(arm_obj, "Leg.R", f, (0.12, -0.55, -0.8))
            point_bone(arm_obj, "Shin.L", f, (0, 0.45, -1))
            point_bone(arm_obj, "Shin.R", f, (0, 0.45, -1))

    export_monster("bloodFiend", "BloodFiend", A, bones, prefer, idle, walk, attack, 2.3)


BUILDERS = {
    "soulDrowned": build_soul_drowned,
    "crimsonGhoul": build_crimson_ghoul,
    "soulLantern": build_soul_lantern,
    "bloodFiend": build_blood_fiend,
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(BUILDERS.keys())
    targets = argv or list(BUILDERS.keys())
    for kind in targets:
        if kind not in BUILDERS:
            print("unknown kind:", kind)
            continue
        print("building bloodsea monster:", kind)
        # 清理默认场景残留对象，避免多只串在同一个场景
        bpy.ops.object.select_all(action="SELECT")
        bpy.ops.object.delete(use_global=False)
        for block_list in (bpy.data.actions, bpy.data.meshes, bpy.data.armatures, bpy.data.materials):
            for block in list(block_list):
                try:
                    block_list.remove(block)
                except Exception:
                    pass
        BUILDERS[kind]()
    print("all bloodsea monsters done")


if __name__ == "__main__":
    main()
