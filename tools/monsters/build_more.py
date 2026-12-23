"""第四~五程其余新怪：岩灵、山魈、玄甲天魁、裂石精、岁签小妖、大岁签。

每个模型都是独立分件雕刻、分区顶点色、蒙皮并带 Idle / Walk / Attack。
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import bind_manual, fbm, key_loc, key_rot, loft, make_armature, new_mesh, ring, ring_yz  # noqa: E402
from legionkit import (  # noqa: E402
    Assembly,
    add_blade,
    add_box,
    add_box_between,
    add_oval,
    add_polyline_tube,
    add_rock,
    add_sheet,
    anim_action,
    bind_to,
    clamp,
    finish_export,
    hex_shots,
    lin,
    mixc,
    mulc,
    render_shots,
    vary,
)
from build_legion import pdir, out_of, run_previews  # noqa: E402


def nb(co, scale, seed):
    return fbm(Vector((co.x * scale + seed, co.y * scale, co.z * scale)))


# ===========================================================================
# 岩灵 · golem
# ===========================================================================
def build_golem(seed=11):
    A = Assembly()
    rock_dk = lin("#3a3b38")
    rock = lin("#66645c")
    rock_lt = lin("#8b877a")
    warm = lin("#8a7358")
    moss_dk = lin("#263a22")
    moss = lin("#4d6b38")
    glow = lin("#ff9a3c")
    glow_hi = lin("#ffd27a")

    def rock_paint(co):
        n = nb(co, 4.0, 1.1 + seed)
        c = mixc(rock_dk, rock_lt, 0.46 + 0.38 * n)
        if co.z > 0.92:
            c = mixc(c, warm, 0.18 + 0.18 * n)
        if n < -0.15:
            c = mixc(c, rock_dk, 0.55)
        if n > 0.18:
            c = mixc(c, rock, 0.35)
        return c

    def moss_paint(co):
        n = nb(co, 7.0, 4.2)
        return mixc(moss_dk, moss, 0.42 + 0.48 * n)

    def glow_paint(co):
        n = nb(co, 9.0, 2.0)
        return glow_hi if n > 0.05 else glow

    def rocks_fn(bm):
        # 腹、胸、背主岩块
        add_rock(bm, (0, 0.00, 0.45), (0.29, 0.23, 0.22), seed=1.0, segs=8, rings_n=5, jag=0.20)
        add_rock(bm, (0, 0.02, 0.76), (0.40, 0.28, 0.28), seed=2.3, segs=9, rings_n=5, jag=0.19)
        add_rock(bm, (0, 0.10, 0.92), (0.34, 0.24, 0.20), rot=(0.2, 0, 0), seed=3.1, segs=8, rings_n=4, jag=0.2)
        # 左右胸岩与肩巨岩
        add_rock(bm, (-0.19, -0.10, 0.82), (0.20, 0.17, 0.20), rot=(0.1, 0.25, 0.1), seed=4.0, segs=7, rings_n=4, jag=0.2)
        add_rock(bm, (0.19, -0.10, 0.82), (0.20, 0.17, 0.20), rot=(0.1, -0.25, -0.1), seed=4.7, segs=7, rings_n=4, jag=0.2)
        add_rock(bm, (-0.42, 0.00, 1.01), (0.23, 0.23, 0.19), rot=(0, 0.2, 0.1), seed=5.2, segs=8, rings_n=4, jag=0.22)
        add_rock(bm, (0.42, 0.00, 1.01), (0.23, 0.23, 0.19), rot=(0, -0.2, -0.1), seed=5.9, segs=8, rings_n=4, jag=0.22)
        # 头：小块岩，低头
        add_rock(bm, (0, -0.07, 1.12), (0.18, 0.17, 0.15), rot=(0.2, 0, 0), seed=6.3, segs=8, rings_n=4, jag=0.16)
        add_rock(bm, (0, -0.17, 1.06), (0.13, 0.10, 0.075), seed=6.9, segs=7, rings_n=3, jag=0.16)
        # 眉骨
        add_rock(bm, (-0.08, -0.155, 1.18), (0.085, 0.075, 0.045), rot=(0.1, 0.2, 0.1), seed=7.2, segs=6, rings_n=3, jag=0.14)
        add_rock(bm, (0.08, -0.155, 1.18), (0.085, 0.075, 0.045), rot=(0.1, -0.2, -0.1), seed=7.6, segs=6, rings_n=3, jag=0.14)
        # 手臂：粗岩柱与大拳
        for sx in (-1, 1):
            add_rock(bm, (0.47 * sx, -0.04, 0.79), (0.16, 0.16, 0.18), rot=(0, 0.15 * sx, 0), seed=8.0 + sx, segs=7, rings_n=4, jag=0.20)
            add_rock(bm, (0.53 * sx, -0.10, 0.57), (0.15, 0.15, 0.17), rot=(0.1, 0.08 * sx, 0), seed=8.7 + sx, segs=7, rings_n=4, jag=0.20)
            add_rock(bm, (0.55 * sx, -0.16, 0.34), (0.19, 0.19, 0.18), rot=(0.15, 0, 0), seed=9.3 + sx, segs=8, rings_n=5, jag=0.17)
            # 拳上的指节块
            for k in (-1, 0, 1):
                add_rock(bm, (0.55 * sx + 0.075 * k, -0.29, 0.28 - 0.015 * abs(k)), (0.065, 0.075, 0.075), seed=10.0 + k + sx, segs=6, rings_n=3, jag=0.18)
            # 臂肩碎石片
            add_rock(bm, (0.62 * sx, 0.02, 0.96), (0.11, 0.10, 0.14), rot=(0.2, 0.4 * sx, 0.2), seed=11.0 + sx, segs=6, rings_n=3, jag=0.26)
            # 腿
            add_rock(bm, (0.19 * sx, 0.00, 0.30), (0.14, 0.14, 0.16), seed=12.0 + sx, segs=7, rings_n=4, jag=0.18)
            add_rock(bm, (0.20 * sx, -0.02, 0.12), (0.15, 0.19, 0.10), seed=12.6 + sx, segs=7, rings_n=3, jag=0.16)
        # 背脊岩刺
        for i, (z, y, h) in enumerate(((0.86, 0.25, 0.26), (1.02, 0.19, 0.30), (1.14, 0.10, 0.20))):
            add_rock(bm, (0.0, y, z), (0.10, 0.12, h * 0.55), rot=(-0.42 - i * 0.08, 0, 0), seed=13.0 + i, segs=6, rings_n=3, jag=0.28)

    A.part("rocks", rock_paint, rocks_fn, smooth=False)

    # 肩头/背上的苔藓与枯藤
    def moss_fn(bm):
        for (x, y, z, rx, ry, rz, sd) in (
            (-0.40, 0.03, 1.13, 0.16, 0.14, 0.07, 1.1),
            (-0.29, 0.10, 1.09, 0.10, 0.09, 0.05, 2.2),
            (0.37, 0.05, 1.10, 0.13, 0.12, 0.06, 3.1),
            (0.25, 0.18, 1.02, 0.12, 0.10, 0.05, 4.0),
            (-0.12, 0.23, 1.00, 0.11, 0.09, 0.05, 5.0),
            (0.06, 0.28, 0.88, 0.10, 0.08, 0.04, 6.0),
            (-0.28, 0.12, 0.47, 0.08, 0.09, 0.04, 7.0),
        ):
            add_oval(bm, (x, y, z), (rx, ry, rz), segs=8, rings_n=4, jag=0.30, seed=sd)
        for pts in (
            [(-0.34, 0.10, 1.12), (-0.39, 0.22, 1.04), (-0.42, 0.25, 0.92)],
            [(0.32, 0.12, 1.10), (0.37, 0.25, 1.02), (0.36, 0.30, 0.88)],
            [(-0.06, 0.26, 1.00), (-0.02, 0.34, 0.90), (-0.08, 0.37, 0.78)],
        ):
            add_polyline_tube(bm, pts, [0.022, 0.016, 0.006], 6, wobble=0.12)
    A.part("moss", moss_paint, moss_fn, smooth=False)

    # 眼睛与胸口裂隙的金色石髓
    def glow_fn(bm):
        for sx in (-1, 1):
            add_oval(bm, (0.075 * sx, -0.225, 1.115), (0.042, 0.030, 0.030), segs=8, rings_n=4, jag=0.04)
        # 胸口与腹部的发光裂纹
        for pts, r in (
            ([(0.03, -0.30, 0.92), (-0.04, -0.34, 0.85), (0.02, -0.33, 0.76), (-0.01, -0.28, 0.68)], [0.024, 0.020, 0.016, 0.008]),
            ([(-0.21, -0.23, 0.82), (-0.28, -0.24, 0.75), (-0.25, -0.23, 0.67)], [0.016, 0.012, 0.005]),
            ([(0.24, -0.22, 0.85), (0.30, -0.22, 0.78), (0.28, -0.20, 0.70)], [0.016, 0.012, 0.005]),
            ([(-0.42, -0.14, 0.58), (-0.40, -0.20, 0.52), (-0.43, -0.17, 0.44)], [0.015, 0.010, 0.004]),
        ):
            add_polyline_tube(bm, pts, r, 5, wobble=0.08)
    A.part("glow", glow_paint, glow_fn, smooth=True)

    mesh = A.join("Golem")
    bones = [
        ("Root", (0, 0, 0.02), (0, 0, 0.20), None),
        ("Hips", (0, 0.02, 0.34), (0, 0.02, 0.55), "Root"),
        ("Spine", (0, 0.02, 0.55), (0, 0.02, 0.80), "Hips"),
        ("Chest", (0, 0.02, 0.80), (0, 0.00, 1.00), "Spine"),
        ("Head", (0, 0.00, 1.00), (0, -0.06, 1.22), "Chest"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"UpperArm.{tag}", (0.41 * sx, 0.00, 1.00), (0.49 * sx, -0.04, 0.76), "Chest"),
            (f"Forearm.{tag}", (0.49 * sx, -0.04, 0.76), (0.54 * sx, -0.11, 0.48), f"UpperArm.{tag}"),
            (f"Hand.{tag}", (0.54 * sx, -0.11, 0.48), (0.55 * sx, -0.20, 0.20), f"Forearm.{tag}"),
            (f"Leg.{tag}", (0.19 * sx, 0.00, 0.36), (0.20 * sx, -0.02, 0.02), "Hips"),
        ]
    arm_obj = make_armature("GolemRig", bones)

    def prefer(co, ranked):
        def key(item):
            d, name = item
            if abs(co.x) > 0.34 and 0.16 < co.z < 1.10:
                if name.startswith("Hand") and co.z < 0.48:
                    return (0, d)
                if name.startswith("Forearm") and co.z < 0.76:
                    return (0, d)
                if name.startswith("UpperArm") and co.z >= 0.68:
                    return (0, d)
                if name in ("UpperArm", "Forearm", "Hand"):
                    return (1, d)
            if co.z < 0.45 and 0.05 < abs(co.x) < 0.36 and abs(co.y) < 0.28:
                return (0 if name.startswith("Leg") else 2, d)
            if co.z > 1.00 and abs(co.x) < 0.24 and co.y < 0.10:
                return (0 if name == "Head" else 2, d)
            if co.z > 0.93 and abs(co.x) > 0.22:
                return (0 if name == "Chest" else 1, d)
            return (0 if name in ("Hips", "Spine", "Chest") else 2, d)
        return sorted(ranked, key=key)

    bind_manual(mesh, arm_obj, prefer)

    def idle():
        for f, b, sway in ((1, 0.0, 0.0), (22, 0.45, 0.04), (44, 0.0, 0.0), (66, -0.40, -0.035), (88, 0.0, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.02, 0, sway * 0.4))
            key_rot(arm_obj, "Spine", f, (0.025 + 0.02 * b, 0, sway))
            key_rot(arm_obj, "Chest", f, (0.02 + 0.025 * b, 0, -sway * 0.6))
            key_rot(arm_obj, "Head", f, (0.04 + 0.03 * b, 0, sway * 0.6))
            key_rot(arm_obj, "UpperArm.L", f, (0.05 + 0.03 * b, 0.05, 0.08 + sway))
            key_rot(arm_obj, "UpperArm.R", f, (0.05 - 0.03 * b, -0.05, -0.08 + sway))
            key_rot(arm_obj, "Forearm.L", f, (0.08, 0, 0.03))
            key_rot(arm_obj, "Forearm.R", f, (0.08, 0, -0.03))
            key_loc(arm_obj, "Root", f, (0, 0, 0.008 + 0.009 * abs(b)))

    def walk():
        for f, a, b, bob in ((1, 0.42, -0.34, 0.0), (9, -0.18, 0.18, 0.025), (17, -0.34, 0.42, 0.0), (25, 0.18, -0.18, 0.025), (33, 0.42, -0.34, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.035, 0, 0.06 * (a - b)))
            key_rot(arm_obj, "Spine", f, (0.08, 0, -0.07 * (a - b)))
            key_rot(arm_obj, "Chest", f, (0.03, 0, 0.04 * (a - b)))
            key_rot(arm_obj, "Head", f, (0.05, 0, -0.02 * (a - b)))
            key_rot(arm_obj, "Leg.L", f, (a, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (b, 0, 0))
            key_rot(arm_obj, "UpperArm.L", f, (-0.40 * b, 0.08, 0.10))
            key_rot(arm_obj, "UpperArm.R", f, (-0.40 * a, -0.08, -0.10))
            key_rot(arm_obj, "Forearm.L", f, (0.22, 0, 0.03))
            key_rot(arm_obj, "Forearm.R", f, (0.22, 0, -0.03))
            key_loc(arm_obj, "Root", f, (0.035 * (a - b), 0, 0.008 + bob))

    def attack():
        # 岩灵抬右拳砸地
        def pose(f, back, lift, hip_x, spine_x, twist, ua_r, fa_r, hand_r, ua_l, fa_l, head):
            key_loc(arm_obj, "Root", f, (0, back, 0.008 + lift))
            key_rot(arm_obj, "Hips", f, (hip_x, 0, twist * 0.35))
            key_rot(arm_obj, "Spine", f, (spine_x, 0, twist))
            key_rot(arm_obj, "Chest", f, (spine_x * 0.55, 0, twist * 0.6))
            key_rot(arm_obj, "Head", f, (head, 0, -twist * 0.4))
            key_rot(arm_obj, "UpperArm.R", f, ua_r)
            key_rot(arm_obj, "Forearm.R", f, fa_r)
            key_rot(arm_obj, "Hand.R", f, hand_r)
            key_rot(arm_obj, "UpperArm.L", f, ua_l)
            key_rot(arm_obj, "Forearm.L", f, fa_l)
            key_rot(arm_obj, "Leg.L", f, (-hip_x * 0.8, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (-hip_x * 0.8, 0, 0))

        pose(1, 0.0, 0.0, 0.02, 0.03, 0.0, (0.05, -0.05, -0.08), (0.08, 0, -0.03), (0, 0, 0), (0.05, 0.05, 0.08), (0.08, 0, 0.03), 0.04)
        pose(8, 0.10, 0.05, -0.05, -0.20, 0.34, (-1.05, -0.16, -0.24), (-0.55, 0, -0.14), (-0.25, 0, 0), (0.36, 0.10, 0.18), (0.30, 0, 0.06), -0.10)
        pose(11, 0.06, 0.075, -0.10, -0.28, 0.42, (-1.32, -0.20, -0.22), (-0.72, 0, -0.14), (-0.35, 0, 0), (0.44, 0.10, 0.20), (0.35, 0, 0.06), -0.12)
        pose(14, -0.22, -0.025, 0.16, 0.46, -0.34, (1.08, 0.12, 0.22), (0.28, 0, 0.05), (0.18, 0, 0), (-0.28, -0.08, -0.12), (0.18, 0, 0.04), 0.22)
        pose(18, -0.17, -0.01, 0.10, 0.32, -0.20, (0.78, 0.08, 0.16), (0.22, 0, 0.04), (0.10, 0, 0), (-0.16, -0.06, -0.08), (0.15, 0, 0.04), 0.14)
        pose(23, -0.03, 0.012, 0.025, 0.08, -0.04, (0.18, 0, 0.0), (0.10, 0, -0.03), (0, 0, 0), (0.02, 0.04, 0.05), (0.10, 0, 0.03), 0.05)
        pose(28, 0.0, 0.0, 0.02, 0.03, 0.0, (0.05, -0.05, -0.08), (0.08, 0, -0.03), (0, 0, 0), (0.05, 0.05, 0.08), (0.08, 0, 0.03), 0.04)

    acts = [anim_action(arm_obj, "Idle", idle), anim_action(arm_obj, "Walk", walk), anim_action(arm_obj, "Attack", attack)]
    finish_export(mesh, arm_obj, acts, out_of("golem"))
    run_previews("golem", mesh, arm_obj, 1.34, 0.65, 1.30)


# ===========================================================================
# 山魈 · oni
# ===========================================================================
def build_oni():
    A = Assembly()
    fur_dk = lin("#2a1012")
    fur = lin("#5a1d20")
    fur_lt = lin("#8a322a")
    muscle = lin("#732a28")
    mask_c = lin("#161112")
    mask_rim = lin("#2a2426")
    horn_dk = lin("#76623a")
    horn = lin("#d8c48a")
    horn_lt = lin("#f0e0ad")
    tooth = lin("#efe6d2")
    sash_c = lin("#241715")
    sash_lt = lin("#4a2a24")
    eye = lin("#ffb43a")
    eye_hi = lin("#ffe6a0")

    def p_fur(co):
        n = nb(co, 5.0, 0.7)
        c = mixc(fur_dk, fur_lt, 0.38 + 0.40 * n)
        if co.z > 1.20:
            c = mixc(c, fur, 0.3)
        if co.z < 0.55:
            c = mixc(c, fur_dk, 0.35)
        if n < -0.16:
            c = mixc(c, fur_dk, 0.55)
        return c

    def p_skin(co):
        n = nb(co, 6.5, 2.1)
        c = mixc(fur_dk, muscle, 0.42 + 0.38 * n)
        if co.y < -0.10 and 0.65 < co.z < 1.15:
            c = mixc(c, fur_lt, 0.25 + 0.2 * n)
        return c

    def p_mask(co):
        n = nb(co, 8.0, 3.0)
        c = mixc(mask_c, mask_rim, 0.32 + 0.38 * n)
        if co.y < -0.30:
            c = mixc(c, lin("#0a0809"), 0.5)
        return c

    def p_horn(co):
        n = nb(co, 7.0, 5.0)
        c = mixc(horn_dk, horn, clamp(0.25 + co.z * 0.42 + 0.2 * n))
        if co.z > 1.58:
            c = mixc(c, horn_lt, clamp((co.z - 1.58) * 2.4) * 0.7)
        return c

    def p_teeth(co):
        return mixc(lin("#b7a78e"), tooth, 0.6 + 0.3 * nb(co, 9, 1))

    def p_eye(co):
        return eye_hi if abs(co.x) < 0.052 and co.z > 1.255 else eye

    def p_sash(co):
        n = nb(co, 8.0, 4.0)
        return mixc(sash_c, sash_lt, 0.35 + 0.35 * n)

    def p_mane(co):
        n = nb(co, 7.0, 6.0)
        return mixc(fur_dk, lin("#8f5b3a"), 0.18 + 0.35 * n)

    # 身躯（厚胸驼背）
    def torso_fn(bm):
        add_oval(bm, (0, 0.02, 0.86), (0.34, 0.26, 0.35), rot=(0.08, 0, 0), segs=14, rings_n=7, jag=0.07, seed=1.0)
        add_oval(bm, (0, 0.12, 0.98), (0.30, 0.25, 0.24), rot=(0.15, 0, 0), segs=12, rings_n=6, jag=0.08, seed=2.0)
        add_oval(bm, (0, -0.05, 0.60), (0.25, 0.22, 0.22), segs=12, rings_n=6, jag=0.06, seed=3.0)
        add_oval(bm, (0, -0.04, 0.44), (0.23, 0.19, 0.14), segs=12, rings_n=5, jag=0.05, seed=4.0)
        # 颈
        add_oval(bm, (0, -0.10, 1.12), (0.18, 0.16, 0.15), segs=12, rings_n=5, jag=0.05, seed=5.0)
    A.part("torso", p_fur, torso_fn, smooth=True)

    # 头、面具、下颌
    def head_fn(bm):
        add_oval(bm, (0, -0.16, 1.27), (0.195, 0.185, 0.185), segs=14, rings_n=7, jag=0.05, seed=6.0)
        # 耳
        for sx in (-1, 1):
            add_blade(bm, [(0.17 * sx, -0.13, 1.28), (0.25 * sx, -0.08, 1.38), (0.23 * sx, -0.03, 1.48)], [0.055, 0.045, 0.006], normal=(0, 0.3, 1), thick=0.012)
        # 下颌
        add_oval(bm, (0, -0.235, 1.13), (0.13, 0.12, 0.085), segs=10, rings_n=5, jag=0.05, seed=7.0)
    A.part("head", p_fur, head_fn, smooth=True)

    def mask_fn(bm):
        add_oval(bm, (0, -0.305, 1.25), (0.155, 0.06, 0.145), segs=12, rings_n=6, jag=0.035, seed=8.0)
        add_oval(bm, (0, -0.33, 1.175), (0.11, 0.07, 0.078), segs=10, rings_n=5, jag=0.04, seed=8.7)
        # 眉骨
        for sx in (-1, 1):
            add_blade(bm, [(0.015 * sx, -0.365, 1.305), (0.09 * sx, -0.35, 1.345), (0.165 * sx, -0.30, 1.32)], [0.024, 0.032, 0.008], normal=(0, 1, 0.2), thick=0.01)
    A.part("mask", p_mask, mask_fn, smooth=True)

    def teeth_fn(bm):
        for sx in (-1, 1):
            # 长獠牙，向上
            add_polyline_tube(bm, [(0.068 * sx, -0.365, 1.125), (0.075 * sx, -0.385, 1.19), (0.068 * sx, -0.37, 1.275)], [0.032, 0.022, 0.004], 7, wobble=0.02)
            # 侧小牙
            add_polyline_tube(bm, [(0.112 * sx, -0.34, 1.14), (0.12 * sx, -0.35, 1.185)], [0.018, 0.003], 6)
            add_polyline_tube(bm, [(0.02 * sx, -0.345, 1.175), (0.022 * sx, -0.35, 1.13)], [0.017, 0.003], 6)
        # 下排小齿
        for k in (-0.045, 0.0, 0.045):
            add_polyline_tube(bm, [(k, -0.35, 1.10), (k, -0.355, 1.135)], [0.014, 0.003], 5)
    A.part("teeth", p_teeth, teeth_fn, smooth=True)

    def eyes_fn(bm):
        for sx in (-1, 1):
            add_oval(bm, (0.072 * sx, -0.365, 1.265), (0.032, 0.026, 0.026), segs=8, rings_n=4, jag=0.03)
    A.part("eyes", p_eye, eyes_fn, smooth=True)

    # 弯角
    def horns_fn(bm):
        for sx in (-1, 1):
            pts = [(0.11 * sx, -0.16, 1.38), (0.17 * sx, -0.13, 1.53), (0.23 * sx, -0.07, 1.66), (0.25 * sx, 0.01, 1.76), (0.22 * sx, 0.08, 1.82)]
            add_polyline_tube(bm, pts, [0.055, 0.046, 0.035, 0.022, 0.005], 9, wobble=0.05)
            # 角根环
            add_oval(bm, (0.115 * sx, -0.155, 1.41), (0.06, 0.055, 0.038), rot=(0.2, 0.2 * sx, 0), segs=8, rings_n=4, jag=0.12)
    A.part("horns", p_horn, horns_fn, smooth=True)

    # 肩背黑鬃
    def mane_fn(bm):
        for i in range(9):
            t = i / 8
            x = (-0.30 + 0.60 * t)
            base = (x, 0.10 + 0.10 * math.sin(t * 3.1), 1.12 - 0.08 * abs(t - 0.5))
            tip = (x * 1.18, 0.28 + 0.10 * math.sin(t * 3.1), 0.93 - 0.07 * abs(t - 0.5))
            mid = tuple((base[j] + tip[j]) * 0.5 + (0.0, 0.04, 0.05)[j] for j in range(3))
            add_blade(bm, [base, mid, tip], [0.065, 0.078, 0.008], normal=(0, 0.6, 0.5), thick=0.014)
        # 胸前鬃毛
        for sx, y in ((-1, 0), (1, 0)):
            for k in range(3):
                add_blade(bm, [(0.11 * sx, -0.25, 1.06 - 0.08 * k), (0.2 * sx, -0.3, 0.95 - 0.08 * k), (0.23 * sx, -0.25, 0.80 - 0.08 * k)], [0.05, 0.06, 0.008], normal=(0, 1, 0.2), thick=0.012)
    A.part("mane", p_mane, mane_fn, smooth=False)

    # 长臂与巨拳
    def arms_fn(bm):
        for sx in (-1, 1):
            # 肩
            add_oval(bm, (0.38 * sx, 0.02, 1.00), (0.19, 0.18, 0.18), segs=12, rings_n=6, jag=0.06, seed=9.0 + sx)
            # 上臂
            add_oval(bm, (0.47 * sx, 0.00, 0.82), (0.14, 0.15, 0.20), rot=(0.10, 0, 0.16 * sx), segs=12, rings_n=6, jag=0.06, seed=10.0 + sx)
            add_oval(bm, (0.53 * sx, -0.06, 0.64), (0.12, 0.13, 0.17), rot=(0.18, 0, 0.08 * sx), segs=12, rings_n=6, jag=0.05, seed=11.0 + sx)
            # 前臂更粗
            add_oval(bm, (0.55 * sx, -0.14, 0.46), (0.145, 0.15, 0.19), rot=(0.24, 0, 0.02 * sx), segs=12, rings_n=6, jag=0.05, seed=12.0 + sx)
            add_oval(bm, (0.55 * sx, -0.22, 0.28), (0.125, 0.13, 0.15), rot=(0.28, 0, 0), segs=12, rings_n=6, jag=0.05, seed=13.0 + sx)
            # 拳
            add_oval(bm, (0.55 * sx, -0.29, 0.13), (0.165, 0.18, 0.155), rot=(0.2, 0, 0), segs=12, rings_n=6, jag=0.06, seed=14.0 + sx)
            for k in (-1, 0, 1):
                add_oval(bm, (0.55 * sx + 0.075 * k, -0.42, 0.11 + 0.01 * abs(k)), (0.055, 0.065, 0.065), segs=8, rings_n=4, jag=0.05, seed=15.0 + k + sx)
            # 臂上的毛
            for k in range(4):
                add_blade(bm, [(0.58 * sx, 0.02, 0.92 - 0.13 * k), (0.67 * sx, 0.12, 0.88 - 0.13 * k), (0.70 * sx, 0.20, 0.74 - 0.13 * k)], [0.045, 0.058, 0.008], normal=(0, 0.5, 0.6), thick=0.011)
        # 腿与脚
        for sx in (-1, 1):
            add_oval(bm, (0.16 * sx, 0.00, 0.38), (0.17, 0.17, 0.20), rot=(0.1, 0, 0), segs=10, rings_n=5, jag=0.05, seed=16.0 + sx)
            add_oval(bm, (0.20 * sx, -0.06, 0.21), (0.135, 0.15, 0.13), rot=(0.25, 0, 0), segs=10, rings_n=5, jag=0.05, seed=17.0 + sx)
            add_oval(bm, (0.21 * sx, -0.11, 0.075), (0.145, 0.21, 0.075), segs=10, rings_n=5, jag=0.05, seed=18.0 + sx)
            for k in (-1, 0, 1):
                add_oval(bm, (0.21 * sx + 0.075 * k, -0.30, 0.055), (0.045, 0.065, 0.045), segs=7, rings_n=4, jag=0.05, seed=19.0 + k + sx)
    A.part("arms", p_skin, arms_fn, smooth=True)

    # 腰带与垂布
    def sash_fn(bm):
        # 腰带
        rings = []
        for z, rx, ry, cy in ((0.53, 0.275, 0.235, -0.01), (0.55, 0.30, 0.255, -0.01), (0.60, 0.295, 0.25, -0.01)):
            rings.append(ring(0, cy, z, rx, ry, 16, jag=0.04, seed=20 + z))
        loft(bm, rings)
        # 前垂布
        add_blade(bm, [(0.04, -0.255, 0.58), (0.02, -0.30, 0.38), (0.0, -0.29, 0.14)], [0.11, 0.10, 0.035], normal=(0, 1, 0), thick=0.015)
        add_blade(bm, [(-0.12, -0.21, 0.58), (-0.15, -0.24, 0.40), (-0.16, -0.22, 0.22)], [0.075, 0.07, 0.025], normal=(0, 1, 0), thick=0.013)
        add_blade(bm, [(0.13, -0.20, 0.58), (0.16, -0.22, 0.43), (0.17, -0.19, 0.28)], [0.07, 0.065, 0.025], normal=(0, 1, 0), thick=0.012)
        # 背后垂布
        add_blade(bm, [(-0.04, 0.24, 0.58), (-0.02, 0.29, 0.38), (0.0, 0.27, 0.18)], [0.12, 0.11, 0.04], normal=(0, -1, 0), thick=0.014)
        # 破绳结
        add_oval(bm, (0.0, -0.275, 0.56), (0.055, 0.045, 0.045), segs=8, rings_n=4, jag=0.12)
    A.part("sash", p_sash, sash_fn, smooth=False)

    mesh = A.join("Oni")
    bones = [
        ("Root", (0, 0.02, 0.02), (0, 0.02, 0.22), None),
        ("Hips", (0, 0.02, 0.44), (0, 0.03, 0.62), "Root"),
        ("Spine", (0, 0.03, 0.62), (0, 0.04, 0.85), "Hips"),
        ("Chest", (0, 0.04, 0.85), (0, 0.00, 1.08), "Spine"),
        ("Neck", (0, -0.02, 1.10), (0, -0.11, 1.18), "Chest"),
        ("Head", (0, -0.12, 1.20), (0, -0.20, 1.38), "Neck"),
        ("Jaw", (0, -0.22, 1.17), (0, -0.31, 1.11), "Head"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"UpperArm.{tag}", (0.39 * sx, 0.02, 0.99), (0.52 * sx, -0.04, 0.63), "Chest"),
            (f"Forearm.{tag}", (0.52 * sx, -0.04, 0.63), (0.55 * sx, -0.22, 0.28), f"UpperArm.{tag}"),
            (f"Hand.{tag}", (0.55 * sx, -0.22, 0.28), (0.55 * sx, -0.34, 0.07), f"Forearm.{tag}"),
            (f"Leg.{tag}", (0.17 * sx, 0.00, 0.42), (0.21 * sx, -0.11, 0.03), "Hips"),
        ]
    arm_obj = make_armature("OniRig", bones)

    def prefer(co, ranked):
        def key(item):
            d, name = item
            if abs(co.x) > 0.31 and co.z < 1.18:
                if name.startswith("Hand") and co.z < 0.30:
                    return (0, d)
                if name.startswith("Forearm") and co.z < 0.68:
                    return (0 if co.z < 0.62 else 1, d)
                if name.startswith("UpperArm") and co.z >= 0.60:
                    return (0, d)
                if name in ("UpperArm", "Forearm", "Hand"):
                    return (1, d)
            if co.z < 0.52 and 0.02 < abs(co.x) < 0.34 and abs(co.y) < 0.36:
                return (0 if name.startswith("Leg") else 2, d)
            if co.z > 1.12 and abs(co.x) < 0.28:
                if name == "Jaw" and co.z < 1.19 and co.y < -0.20:
                    return (0, d)
                if name == "Head":
                    return (0, d)
                if name in ("Neck", "Chest"):
                    return (1, d)
                return (2, d)
            return (0 if name in ("Hips", "Spine", "Chest") else 2, d)
        return sorted(ranked, key=key)

    bind_manual(mesh, arm_obj, prefer)

    def idle():
        for f, b, sway in ((1, 0.0, 0.0), (18, 0.55, 0.05), (36, 0.0, 0.0), (54, -0.50, -0.04), (72, 0.0, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.03, 0, sway * 0.4))
            key_rot(arm_obj, "Spine", f, (0.08 + 0.035 * b, 0, sway))
            key_rot(arm_obj, "Chest", f, (0.05 + 0.03 * b, 0, -sway * 0.7))
            key_rot(arm_obj, "Neck", f, (-0.04, 0, sway * 0.3))
            key_rot(arm_obj, "Head", f, (0.02 + 0.03 * b, 0, sway * 0.6))
            key_rot(arm_obj, "UpperArm.L", f, (0.04 + 0.035 * b, 0.08, 0.10 + sway * 0.8))
            key_rot(arm_obj, "UpperArm.R", f, (0.04 - 0.035 * b, -0.08, -0.10 + sway * 0.8))
            key_rot(arm_obj, "Forearm.L", f, (0.16, 0, 0.04))
            key_rot(arm_obj, "Forearm.R", f, (0.16, 0, -0.04))
            key_rot(arm_obj, "Jaw", f, (0.06 + 0.04 * b, 0, 0))
            key_loc(arm_obj, "Root", f, (0, 0, 0.010 + 0.010 * abs(b)))

    def walk():
        # 半猿半人：脚掌重踏，长臂反向甩动
        for f, a, b, bob in ((1, 0.42, -0.32, 0.0), (8, -0.16, 0.16, 0.03), (15, -0.32, 0.42, 0.0), (22, 0.16, -0.16, 0.03), (29, 0.42, -0.32, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.05, 0, 0.05 * (a - b)))
            key_rot(arm_obj, "Spine", f, (0.14, 0, -0.07 * (a - b)))
            key_rot(arm_obj, "Chest", f, (0.06, 0, 0.05 * (a - b)))
            key_rot(arm_obj, "Head", f, (-0.05, 0, -0.03 * (a - b)))
            key_rot(arm_obj, "Leg.L", f, (a, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (b, 0, 0))
            key_rot(arm_obj, "UpperArm.L", f, (-0.44 * b, 0.10, 0.14))
            key_rot(arm_obj, "UpperArm.R", f, (-0.44 * a, -0.10, -0.14))
            key_rot(arm_obj, "Forearm.L", f, (0.28 + 0.12 * b, 0, 0.06))
            key_rot(arm_obj, "Forearm.R", f, (0.28 + 0.12 * a, 0, -0.06))
            key_loc(arm_obj, "Root", f, (0.03 * (a - b), 0, 0.010 + bob))

    def attack():
        # 双臂高举砸地，带獠牙张口
        def pose(f, back, lift, spine_x, twist, ua_r, fa_r, hand_r, ua_l, fa_l, head, jaw):
            key_loc(arm_obj, "Root", f, (0, back, 0.010 + lift))
            key_rot(arm_obj, "Hips", f, (spine_x * 0.25, 0, twist * 0.35))
            key_rot(arm_obj, "Spine", f, (spine_x, 0, twist))
            key_rot(arm_obj, "Chest", f, (spine_x * 0.6, 0, twist * 0.55))
            key_rot(arm_obj, "Head", f, (head, 0, -twist * 0.4))
            key_rot(arm_obj, "Jaw", f, (jaw, 0, 0))
            key_rot(arm_obj, "UpperArm.R", f, ua_r)
            key_rot(arm_obj, "Forearm.R", f, fa_r)
            key_rot(arm_obj, "Hand.R", f, hand_r)
            key_rot(arm_obj, "UpperArm.L", f, ua_l)
            key_rot(arm_obj, "Forearm.L", f, fa_l)
            key_rot(arm_obj, "Leg.L", f, (-spine_x * 0.55, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (-spine_x * 0.55, 0, 0))

        pose(1, 0.0, 0.0, 0.08, 0.0, (0.04, -0.08, -0.10), (0.16, 0, -0.04), (0, 0, 0), (0.04, 0.08, 0.10), (0.16, 0, 0.04), 0.02, 0.06)
        pose(8, 0.12, 0.07, -0.30, 0.20, (-1.15, -0.16, -0.26), (-0.55, 0, -0.15), (-0.22, 0, 0), (-1.10, 0.16, 0.26), (-0.50, 0, 0.15), -0.22, 0.42)
        pose(11, 0.08, 0.10, -0.38, 0.12, (-1.42, -0.18, -0.22), (-0.72, 0, -0.14), (-0.28, 0, 0), (-1.36, 0.18, 0.22), (-0.68, 0, 0.14), -0.28, 0.48)
        pose(14, -0.26, -0.04, 0.48, -0.10, (0.92, 0.14, 0.24), (0.26, 0, 0.05), (0.24, 0, 0), (0.88, -0.14, -0.24), (0.24, 0, -0.05), 0.24, -0.10)
        pose(18, -0.20, -0.015, 0.34, -0.06, (0.64, 0.09, 0.17), (0.22, 0, 0.04), (0.14, 0, 0), (0.60, -0.09, -0.17), (0.20, 0, -0.04), 0.16, 0.0)
        pose(23, -0.04, 0.015, 0.14, -0.02, (0.16, 0, 0.0), (0.14, 0, -0.04), (0.03, 0, 0), (0.14, 0, 0.0), (0.14, 0, 0.04), 0.06, 0.04)
        pose(28, 0.0, 0.0, 0.08, 0.0, (0.04, -0.08, -0.10), (0.16, 0, -0.04), (0, 0, 0), (0.04, 0.08, 0.10), (0.16, 0, 0.04), 0.02, 0.06)

    acts = [anim_action(arm_obj, "Idle", idle), anim_action(arm_obj, "Walk", walk), anim_action(arm_obj, "Attack", attack)]
    finish_export(mesh, arm_obj, acts, out_of("oni"))
    run_previews("oni", mesh, arm_obj, 1.86, 0.85, 1.55)


# ===========================================================================
# 裂石精 · stone（请山台石缝里的小石怪）
# ===========================================================================
def build_stone():
    A = Assembly()
    r_dk = lin("#35322f")
    r_mid = lin("#625c54")
    r_lt = lin("#8f8878")
    warm = lin("#8a7760")
    amber = lin("#ff8a2a")
    amber_hi = lin("#ffe08a")
    moss_dk = lin("#2e3d1f")
    moss = lin("#6b7a3a")
    gold = lin("#c99a3e")

    def p_r(co):
        n = nb(co, 6.0, 2.0)
        c = mixc(r_dk, r_lt, 0.44 + 0.38 * n)
        if co.z > 0.88:
            c = mixc(c, warm, 0.25)
        if n < -0.14:
            c = mixc(c, r_dk, 0.55)
        return c

    def p_amber(co):
        n = nb(co, 10.0, 1.0)
        return amber_hi if n > 0.0 else amber

    def p_moss(co):
        n = nb(co, 8.0, 3.0)
        return mixc(moss_dk, moss, 0.4 + 0.5 * n)

    def p_rune(co):
        return gold

    def rocks_fn(bm):
        # 主体是一圈崩开的碎石，核心留缝
        add_rock(bm, (0, 0.02, 0.56), (0.25, 0.20, 0.25), rot=(0.1, 0, 0), seed=1.0, segs=8, rings_n=4, jag=0.24)
        add_rock(bm, (0, 0.00, 0.82), (0.20, 0.16, 0.15), rot=(0.1, 0, 0), seed=2.0, segs=7, rings_n=4, jag=0.22)
        # 头（略尖的石块）
        add_rock(bm, (0, -0.08, 1.02), (0.16, 0.15, 0.15), rot=(-0.1, 0, 0), seed=3.0, segs=7, rings_n=4, jag=0.20)
        add_rock(bm, (0, -0.15, 0.94), (0.10, 0.09, 0.065), seed=3.6, segs=6, rings_n=3, jag=0.18)
        # 头顶石冠三片
        for x, y, z, h, sd in ((-0.08, 0.02, 1.16, 0.16, 4.1), (0.0, 0.06, 1.22, 0.22, 4.5), (0.09, 0.03, 1.15, 0.15, 4.9)):
            add_rock(bm, (x, y, z), (0.065, 0.07, h * 0.55), rot=(-0.15, 0.2 if x > 0 else -0.2, 0.1), seed=sd, segs=5, rings_n=3, jag=0.3)
        # 肩与手臂：块与块之间留出崩裂感
        for sx in (-1, 1):
            add_rock(bm, (0.31 * sx, 0.00, 0.93), (0.14, 0.14, 0.13), rot=(0, 0.2 * sx, 0), seed=5.0 + sx, segs=7, rings_n=4, jag=0.24)
            add_rock(bm, (0.41 * sx, -0.03, 0.76), (0.11, 0.12, 0.13), rot=(0, 0.18 * sx, 0), seed=5.6 + sx, segs=6, rings_n=4, jag=0.24)
            add_rock(bm, (0.45 * sx, -0.08, 0.57), (0.105, 0.11, 0.12), rot=(0.1, 0, 0), seed=6.2 + sx, segs=6, rings_n=4, jag=0.22)
            add_rock(bm, (0.46 * sx, -0.12, 0.39), (0.135, 0.13, 0.13), rot=(0.2, 0, 0), seed=6.8 + sx, segs=7, rings_n=4, jag=0.20)
            # 拳头碎块
            for k in (-1, 0, 1):
                add_rock(bm, (0.46 * sx + 0.07 * k, -0.22, 0.32 + 0.01 * abs(k)), (0.055, 0.06, 0.065), seed=7.4 + k + sx, segs=5, rings_n=3, jag=0.22)
            # 腿：短碎石
            add_rock(bm, (0.15 * sx, 0.01, 0.32), (0.10, 0.11, 0.14), seed=8.0 + sx, segs=6, rings_n=3, jag=0.22)
            add_rock(bm, (0.15 * sx, -0.01, 0.10), (0.11, 0.15, 0.085), seed=8.5 + sx, segs=6, rings_n=3, jag=0.20)
        # 背与肩外侧悬浮的碎石块
        for x, y, z, rx, ry, rz, sd in ((-0.27, 0.15, 0.76, 0.07, 0.08, 0.09, 9.1), (0.24, 0.18, 0.72, 0.08, 0.07, 0.075, 9.6), (0.0, 0.23, 0.62, 0.07, 0.08, 0.09, 10.2), (-0.34, 0.12, 0.62, 0.055, 0.06, 0.07, 10.8)):
            add_rock(bm, (x, y, z), (rx, ry, rz), rot=(0.2, 0.3, 0.1), seed=sd, segs=5, rings_n=3, jag=0.30)
    A.part("rocks", p_r, rocks_fn, smooth=False)

    def moss_fn(bm):
        for x, y, z, rx, ry, rz, sd in ((-0.18, 0.10, 0.80, 0.11, 0.10, 0.05, 1.0), (0.16, 0.12, 0.76, 0.10, 0.08, 0.04, 2.0), (-0.05, 0.12, 1.05, 0.07, 0.06, 0.035, 3.0), (0.30, 0.08, 0.98, 0.07, 0.06, 0.035, 4.0)):
            add_oval(bm, (x, y, z), (rx, ry, rz), segs=7, rings_n=4, jag=0.3, seed=sd)
        for pts in ([[-0.2, 0.14, 0.79], [-0.29, 0.22, 0.70], [-0.32, 0.22, 0.58]], [[0.14, 0.14, 0.76], [0.2, 0.22, 0.68], [0.17, 0.26, 0.58]]):
            add_polyline_tube(bm, pts, [0.018, 0.012, 0.005], 5)
    A.part("moss", p_moss, moss_fn, smooth=False)

    def glow_fn(bm):
        # 眼睛
        for sx in (-1, 1):
            add_oval(bm, (0.065 * sx, -0.225, 1.01), (0.036, 0.026, 0.028), segs=7, rings_n=4, jag=0.04)
        # 核心裂隙：纵向发光缝
        for pts, r in (
            ([(0.0, -0.215, 0.80), (0.025, -0.26, 0.68), (-0.01, -0.25, 0.55), (0.02, -0.20, 0.42)], [0.030, 0.028, 0.022, 0.010]),
            ([(-0.22, -0.12, 0.82), (-0.29, -0.17, 0.75), (-0.26, -0.19, 0.66)], [0.016, 0.012, 0.004]),
            ([(0.25, -0.12, 0.62), (0.32, -0.17, 0.55), (0.29, -0.20, 0.46)], [0.016, 0.012, 0.004]),
            ([(-0.33, -0.04, 0.56), (-0.35, -0.10, 0.48), (-0.32, -0.13, 0.39)], [0.014, 0.010, 0.004]),
            ([(0.42, -0.05, 0.90), (0.45, -0.10, 0.84)], [0.013, 0.005]),
        ):
            add_polyline_tube(bm, pts, r, 5, wobble=0.08)
    A.part("glow", p_amber, glow_fn, smooth=True)

    def rune_fn(bm):
        # 胸口古符三笔
        add_box(bm, (0, -0.265, 0.68), (0.14, 0.022, 0.024), rot=(0.04, 0, 0), bevel=0.006)
        add_box(bm, (0.01, -0.268, 0.57), (0.11, 0.022, 0.022), rot=(0.04, 0, 0.06), bevel=0.006)
        add_box(bm, (-0.025, -0.261, 0.63), (0.024, 0.02, 0.11), rot=(0.04, 0.06, 0.25), bevel=0.006)
    A.part("rune", p_rune, rune_fn, smooth=False)

    mesh = A.join("Stone")

    bones = [
        ("Root", (0, 0, 0.02), (0, 0, 0.20), None),
        ("Hips", (0, 0.02, 0.30), (0, 0.02, 0.48), "Root"),
        ("Spine", (0, 0.02, 0.48), (0, 0.02, 0.72), "Hips"),
        ("Chest", (0, 0.02, 0.72), (0, 0.00, 0.90), "Spine"),
        ("Head", (0, 0.00, 0.92), (0, -0.05, 1.18), "Chest"),
        ("Shard.L", (-0.26, 0.12, 0.78), (-0.34, 0.18, 0.62), "Chest"),
        ("Shard.R", (0.23, 0.15, 0.74), (0.32, 0.22, 0.58), "Chest"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"UpperArm.{tag}", (0.30 * sx, 0.00, 0.93), (0.41 * sx, -0.04, 0.73), "Chest"),
            (f"Forearm.{tag}", (0.41 * sx, -0.04, 0.73), (0.46 * sx, -0.11, 0.44), f"UpperArm.{tag}"),
            (f"Hand.{tag}", (0.46 * sx, -0.11, 0.44), (0.46 * sx, -0.22, 0.24), f"Forearm.{tag}"),
            (f"Leg.{tag}", (0.15 * sx, 0.01, 0.34), (0.15 * sx, -0.04, 0.02), "Hips"),
        ]
    arm_obj = make_armature("StoneRig", bones)

    def prefer(co, ranked):
        def key(item):
            d, name = item
            if 0.15 < abs(co.x) < 0.28 and co.z < 0.86 and co.y > 0.02 and abs(co.y - 0.15) < 0.18:
                if name.startswith("Shard"):
                    return (0, d)
            if abs(co.x) > 0.28 and 0.22 < co.z < 1.10:
                if name.startswith("Hand") and co.z < 0.42:
                    return (0, d)
                if name.startswith("Forearm") and 0.38 < co.z < 0.70:
                    return (0, d)
                if name.startswith("UpperArm") and co.z > 0.66:
                    return (0, d)
                if name in ("UpperArm", "Forearm", "Hand"):
                    return (1, d)
            if co.z < 0.36 and 0.02 < abs(co.x) < 0.26:
                return (0 if name.startswith("Leg") else 2, d)
            if co.z > 0.90 and abs(co.x) < 0.25:
                return (0 if name == "Head" else 2, d)
            return (0 if name in ("Hips", "Spine", "Chest") else 2, d)
        return sorted(ranked, key=key)

    bind_manual(mesh, arm_obj, prefer)

    def idle():
        for f, b, sway in ((1, 0.0, 0.0), (18, 0.6, 0.05), (36, 0.0, 0.0), (54, -0.5, -0.04), (72, 0.0, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.02, 0, sway * 0.4))
            key_rot(arm_obj, "Spine", f, (0.04 + 0.03 * b, 0, sway))
            key_rot(arm_obj, "Chest", f, (0.03 + 0.025 * b, 0, -sway * 0.5))
            key_rot(arm_obj, "Head", f, (0.03 + 0.03 * b, 0, sway * 0.6))
            key_rot(arm_obj, "UpperArm.L", f, (0.04 + 0.04 * b, 0.05, 0.08 + sway))
            key_rot(arm_obj, "UpperArm.R", f, (0.04 - 0.04 * b, -0.05, -0.08 + sway))
            key_rot(arm_obj, "Forearm.L", f, (0.12, 0, 0.03))
            key_rot(arm_obj, "Forearm.R", f, (0.12, 0, -0.03))
            key_rot(arm_obj, "Shard.L", f, (0.12 + 0.10 * b, 0, 0.12 * b))
            key_rot(arm_obj, "Shard.R", f, (-0.09 - 0.10 * b, 0, -0.13 * b))
            key_loc(arm_obj, "Root", f, (0, 0, 0.015 + 0.014 * abs(b)))

    def walk():
        # 碎石悬空跳动，小短腿交替
        for f, a, b, bob in ((1, 0.38, -0.30, 0.0), (7, -0.14, 0.16, 0.035), (13, -0.30, 0.38, 0.0), (19, 0.16, -0.14, 0.035), (25, 0.38, -0.30, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.04, 0, 0.04 * (a - b)))
            key_rot(arm_obj, "Spine", f, (0.09, 0, -0.06 * (a - b)))
            key_rot(arm_obj, "Head", f, (-0.02, 0, 0.03 * (a - b)))
            key_rot(arm_obj, "Leg.L", f, (a, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (b, 0, 0))
            key_rot(arm_obj, "UpperArm.L", f, (-0.38 * b, 0.06, 0.08))
            key_rot(arm_obj, "UpperArm.R", f, (-0.38 * a, -0.06, -0.08))
            key_rot(arm_obj, "Forearm.L", f, (0.22, 0, 0.03))
            key_rot(arm_obj, "Forearm.R", f, (0.22, 0, -0.03))
            key_rot(arm_obj, "Shard.L", f, (0.15 + 0.2 * a, 0, 0.3))
            key_rot(arm_obj, "Shard.R", f, (0.15 - 0.2 * b, 0, -0.3))
            key_loc(arm_obj, "Root", f, (0.03 * (a - b), 0, 0.015 + bob))

    def attack():
        # 双拳碎石前冲
        def pose(f, back, lift, spine_x, twist, ua_r, fa_r, hand_r, ua_l, fa_l, head, shards):
            key_loc(arm_obj, "Root", f, (0, back, 0.015 + lift))
            key_rot(arm_obj, "Hips", f, (spine_x * 0.25, 0, twist * 0.35))
            key_rot(arm_obj, "Spine", f, (spine_x, 0, twist))
            key_rot(arm_obj, "Chest", f, (spine_x * 0.6, 0, twist * 0.55))
            key_rot(arm_obj, "Head", f, (head, 0, -twist * 0.4))
            key_rot(arm_obj, "UpperArm.R", f, ua_r)
            key_rot(arm_obj, "Forearm.R", f, fa_r)
            key_rot(arm_obj, "Hand.R", f, hand_r)
            key_rot(arm_obj, "UpperArm.L", f, ua_l)
            key_rot(arm_obj, "Forearm.L", f, fa_l)
            key_rot(arm_obj, "Leg.L", f, (-spine_x * 0.6, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (-spine_x * 0.6, 0, 0))
            key_rot(arm_obj, "Shard.L", f, (shards, 0, shards * 1.4))
            key_rot(arm_obj, "Shard.R", f, (shards, 0, -shards * 1.4))

        pose(1, 0.0, 0.0, 0.04, 0.0, (0.04, -0.05, -0.08), (0.12, 0, -0.03), (0, 0, 0), (0.04, 0.05, 0.08), (0.12, 0, 0.03), 0.03, 0.0)
        pose(8, 0.12, 0.09, -0.26, 0.28, (-1.0, -0.12, -0.2), (-0.55, 0, -0.1), (-0.25, 0, 0), (-0.9, 0.12, 0.2), (-0.5, 0, 0.1), -0.10, 0.8)
        pose(11, 0.10, 0.12, -0.32, 0.22, (-1.15, -0.14, -0.18), (-0.6, 0, -0.1), (-0.3, 0, 0), (-1.05, 0.14, 0.18), (-0.55, 0, 0.1), -0.14, 1.2)
        pose(14, -0.28, 0.015, 0.42, -0.24, (0.85, 0.1, 0.22), (0.2, 0, 0.04), (0.22, 0, 0), (0.8, -0.1, -0.22), (0.18, 0, -0.04), 0.2, -0.7)
        pose(18, -0.22, 0.02, 0.30, -0.14, (0.58, 0.06, 0.15), (0.16, 0, 0.03), (0.12, 0, 0), (0.55, -0.06, -0.15), (0.14, 0, -0.03), 0.12, -0.2)
        pose(23, -0.04, 0.02, 0.10, -0.03, (0.14, 0, 0), (0.12, 0, -0.03), (0.03, 0, 0), (0.12, 0, 0), (0.12, 0, 0.03), 0.04, 0.15)
        pose(28, 0.0, 0.0, 0.04, 0.0, (0.04, -0.05, -0.08), (0.12, 0, -0.03), (0, 0, 0), (0.04, 0.05, 0.08), (0.12, 0, 0.03), 0.03, 0.0)

    acts = [anim_action(arm_obj, "Idle", idle), anim_action(arm_obj, "Walk", walk), anim_action(arm_obj, "Attack", attack)]
    finish_export(mesh, arm_obj, acts, out_of("stone"))
    run_previews("stone", mesh, arm_obj, 1.35, 0.55, 1.25)


BUILDERS = {
    "golem": build_golem,
    "oni": build_oni,
    "stone": build_stone,
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    kinds = argv or list(BUILDERS)
    for kind in kinds:
        print("====", kind)
        bpy.ops.object.select_all(action="SELECT")
        bpy.ops.object.delete(use_global=False)
        for block in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions, bpy.data.materials):
            for item in list(block):
                block.remove(item)
        BUILDERS[kind]()


if __name__ == "__main__":
    main()
