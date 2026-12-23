"""玄甲天魁（titan）与岁签小妖 / 大岁签。"""
import math
import os
import sys

import bpy
from mathutils import Euler, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import bind_manual, fbm, key_loc, key_rot, loft, make_armature  # noqa: E402
from legionkit import (  # noqa: E402
    Assembly, add_blade, add_box, add_box_between, add_oval, add_polyline_tube, add_rock, add_sheet,
    anim_action, clamp, finish_export, lin, mixc, render_shots, vary,
)
from build_legion import out_of, run_previews  # noqa: E402


def nb(co, scale, seed):
    return fbm(Vector((co.x * scale + seed, co.y * scale, co.z * scale)))


# ===========================================================================
# 玄甲天魁 · titan
# ===========================================================================
def build_titan():
    A = Assembly()
    steel_dk = lin("#0e141d")
    steel = lin("#283547")
    steel_lt = lin("#4b5d76")
    steel_hi = lin("#8194ae")
    black = lin("#080b10")
    gold_dk = lin("#6d5324")
    gold = lin("#c39a45")
    gold_hi = lin("#f2d689")
    cloth_dk = lin("#1e1418")
    cloth = lin("#3d2027")
    horn_dk = lin("#463a2a")
    horn = lin("#c4ad78")
    eye = lin("#ffb42e")
    eye_hi = lin("#fff0a8")
    wing_dk = lin("#0b0e15")
    wing = lin("#1e2433")
    wing_hi = lin("#482f45")

    def p_steel(co):
        n = nb(co, 4.8, 1.7)
        c = mixc(steel_dk, steel_lt, 0.42 + 0.36 * n)
        if co.z > 1.2:
            c = mixc(c, steel_hi, 0.12 + 0.10 * n)
        if n < -0.16:
            c = mixc(c, steel_dk, 0.6)
        return c

    def p_steel_dark(co):
        n = nb(co, 5.5, 3.1)
        return mixc(steel_dk, steel, 0.38 + 0.34 * n)

    def p_gold(co):
        n = nb(co, 9.0, 2.2)
        c = mixc(gold_dk, gold_hi, 0.42 + 0.35 * n)
        if n < -0.1:
            c = mixc(c, gold, 0.6)
        return c

    def p_cloth(co):
        n = nb(co, 8.0, 5.0)
        return mixc(cloth_dk, cloth, 0.36 + 0.4 * n)

    def p_horn(co):
        n = nb(co, 7.0, 2.0)
        return mixc(horn_dk, horn, clamp(0.25 + co.z * 0.26 + 0.22 * n))

    def p_eyes(co):
        return eye_hi if abs(co.x) < 0.071 and co.z > 1.565 else eye

    def p_wing(co):
        n = nb(co, 4.2, 6.0)
        c = mixc(wing_dk, wing, 0.36 + 0.4 * n)
        if abs(co.x) < 0.55:
            c = mixc(c, wing_hi, 0.25)
        if n > 0.12:
            c = mixc(c, wing_hi, 0.35)
        return c

    # 胸甲、腹甲、腰裙
    def torso_fn(bm):
        # 躯干内衬
        add_oval(bm, (0, 0.00, 1.00), (0.32, 0.23, 0.33), segs=12, rings_n=6, jag=0.04, seed=1.0)
        add_oval(bm, (0, -0.02, 0.76), (0.26, 0.19, 0.21), segs=12, rings_n=5, jag=0.04, seed=2.0)
        add_oval(bm, (0, 0.00, 0.54), (0.25, 0.19, 0.16), segs=12, rings_n=5, jag=0.04, seed=3.0)
        # 胸甲片：中间菱形 + 两片胸板
        add_box(bm, (0, -0.235, 1.05), (0.24, 0.10, 0.28), rot=(0.08, 0, math.pi / 4), bevel=0.028)
        add_box(bm, (-0.205, -0.215, 1.10), (0.20, 0.10, 0.25), rot=(0.06, 0.08, 0.20), bevel=0.028)
        add_box(bm, (0.205, -0.215, 1.10), (0.20, 0.10, 0.25), rot=(0.06, -0.08, -0.20), bevel=0.028)
        # 上胸领甲
        add_box(bm, (0, -0.16, 1.29), (0.46, 0.24, 0.12), rot=(0.22, 0, 0), bevel=0.035)
        # 腹甲三层
        for z, w in ((0.89, 0.42), (0.79, 0.38), (0.69, 0.34)):
            add_oval(bm, (0, -0.12, z), (w * 0.5, 0.13, 0.075), segs=10, rings_n=4, jag=0.04, seed=z * 5)
        # 腰带
        add_oval(bm, (0, 0.00, 0.60), (0.29, 0.23, 0.075), segs=12, rings_n=4, jag=0.03, seed=8.0)
        # 腰裙板：前四 + 侧二 + 后二
        for sx in (-1, 1):
            add_box(bm, (0.145 * sx, -0.205, 0.43), (0.20, 0.055, 0.32), rot=(-0.18, 0.06 * sx, 0.08 * sx), bevel=0.022)
            add_box(bm, (0.34 * sx, -0.04, 0.45), (0.060, 0.25, 0.30), rot=(0.04, 0, 0.10 * sx), bevel=0.022)
            add_box(bm, (0.16 * sx, 0.19, 0.42), (0.21, 0.055, 0.31), rot=(0.20, -0.06 * sx, -0.06 * sx), bevel=0.022)
        # 背甲脊刺
        for i, (z, y, h) in enumerate(((1.02, 0.23, 0.32), (1.18, 0.22, 0.38), (1.36, 0.17, 0.29), (1.30, 0.25, 0.20))):
            add_polyline_tube(bm, [(0, y, z), (0, y + 0.08, z + h * 0.55), (0, y + 0.14, z + h)], [0.08, 0.045, 0.006], 6, wobble=0.05)
    A.part("torso", p_steel, torso_fn, smooth=False)

    # 头盔、面甲、角
    def head_fn(bm):
        add_oval(bm, (0, -0.02, 1.585), (0.185, 0.195, 0.18), segs=12, rings_n=6, jag=0.035, seed=10.0)
        # 盔顶脊
        add_box(bm, (0, -0.01, 1.77), (0.055, 0.28, 0.10), rot=(0.1, 0, 0), bevel=0.02)
        # 面罩
        add_box(bm, (0, -0.175, 1.53), (0.235, 0.10, 0.16), rot=(0.12, 0, 0), bevel=0.032)
        # 颊甲
        for sx in (-1, 1):
            add_box(bm, (0.155 * sx, -0.105, 1.50), (0.09, 0.17, 0.19), rot=(0.05, 0, 0.25 * sx), bevel=0.024)
        # 盔沿金边
        add_box(bm, (0, -0.15, 1.655), (0.30, 0.11, 0.045), rot=(0.22, 0, 0), bevel=0.018)
    A.part("head", p_steel, head_fn, smooth=False)

    def visor_fn(bm):
        add_oval(bm, (0, -0.215, 1.535), (0.12, 0.065, 0.105), rot=(0.12, 0, 0), segs=10, rings_n=5, jag=0.05, seed=12.0)
    A.part("visor", lambda co: mixc(black, steel_dk, 0.3 + 0.2 * nb(co, 8, 1)), visor_fn, smooth=True)

    def eyes_fn(bm):
        for sx in (-1, 1):
            add_box(bm, (0.072 * sx, -0.268, 1.575), (0.068, 0.025, 0.026), rot=(0.12, 0, -0.16 * sx), bevel=0.008)
    A.part("eyes", p_eyes, eyes_fn, smooth=False)

    # 双角
    def horns_fn(bm):
        for sx in (-1, 1):
            pts = [(0.12 * sx, -0.03, 1.70), (0.20 * sx, 0.00, 1.86), (0.29 * sx, 0.06, 2.02), (0.35 * sx, 0.15, 2.17), (0.29 * sx, 0.23, 2.29), (0.20 * sx, 0.27, 2.34)]
            add_polyline_tube(bm, pts, [0.062, 0.055, 0.045, 0.033, 0.020, 0.004], 9, wobble=0.04)
            # 角上环棱
            for k, (p, r) in enumerate(((pts[1], 0.060), (pts[2], 0.050), (pts[3], 0.038))):
                add_oval(bm, p, (r, r, r * 0.35), rot=(0, 0, 0.4 * sx), segs=8, rings_n=3, jag=0.1, seed=k)
            # 侧小角
            add_polyline_tube(bm, [(0.135 * sx, 0.01, 1.66), (0.22 * sx, 0.08, 1.72), (0.24 * sx, 0.14, 1.82)], [0.035, 0.026, 0.005], 7)
    A.part("horns", p_horn, horns_fn, smooth=True)

    # 巨大肩甲 + 臂甲 + 拳套 + 腿
    def arms_fn(bm):
        for sx in (-1, 1):
            # 肩甲两层
            add_oval(bm, (0.45 * sx, 0.00, 1.28), (0.27, 0.25, 0.19), rot=(0, 0.15 * sx, 0), segs=10, rings_n=5, jag=0.05, seed=20.0 + sx)
            add_oval(bm, (0.47 * sx, -0.03, 1.16), (0.23, 0.22, 0.14), rot=(0, 0.12 * sx, 0), segs=10, rings_n=4, jag=0.05, seed=21.0 + sx)
            # 肩刺
            add_polyline_tube(bm, [(0.58 * sx, 0.02, 1.36), (0.70 * sx, 0.04, 1.52), (0.76 * sx, 0.06, 1.68)], [0.065, 0.042, 0.006], 7)
            add_polyline_tube(bm, [(0.63 * sx, -0.05, 1.30), (0.78 * sx, -0.08, 1.42), (0.86 * sx, -0.10, 1.52)], [0.055, 0.035, 0.005], 7)
            # 上臂
            add_oval(bm, (0.52 * sx, 0.00, 1.02), (0.135, 0.145, 0.20), segs=10, rings_n=5, jag=0.04, seed=22.0 + sx)
            # 肘甲
            add_oval(bm, (0.56 * sx, -0.02, 0.86), (0.145, 0.15, 0.13), segs=10, rings_n=4, jag=0.05, seed=23.0 + sx)
            add_polyline_tube(bm, [(0.65 * sx, 0.03, 0.88), (0.79 * sx, 0.10, 0.96)], [0.06, 0.006], 6)
            # 前臂护甲
            add_oval(bm, (0.57 * sx, -0.07, 0.68), (0.155, 0.16, 0.19), segs=10, rings_n=5, jag=0.04, seed=24.0 + sx)
            add_box(bm, (0.61 * sx, -0.10, 0.68), (0.22, 0.29, 0.30), rot=(0.16, 0, 0.06 * sx), bevel=0.032)
            # 拳套
            add_oval(bm, (0.58 * sx, -0.17, 0.43), (0.17, 0.18, 0.17), segs=10, rings_n=5, jag=0.04, seed=25.0 + sx)
            add_box(bm, (0.58 * sx, -0.19, 0.39), (0.27, 0.25, 0.22), rot=(0.15, 0, 0.04 * sx), bevel=0.035)
            for k in (-1, 0, 1):
                add_box(bm, (0.58 * sx + 0.08 * k, -0.33, 0.40 - 0.01 * abs(k)), (0.065, 0.055, 0.13), rot=(0.15, 0, 0), bevel=0.018)
            # 腿甲
            add_oval(bm, (0.19 * sx, 0.00, 0.47), (0.155, 0.17, 0.21), segs=10, rings_n=5, jag=0.04, seed=26.0 + sx)
            add_oval(bm, (0.20 * sx, -0.06, 0.32), (0.145, 0.16, 0.13), segs=9, rings_n=4, jag=0.05, seed=27.0 + sx)
            add_polyline_tube(bm, [(0.20 * sx, -0.16, 0.33), (0.20 * sx, -0.27, 0.38)], [0.055, 0.006], 6)
            add_oval(bm, (0.20 * sx, 0.00, 0.19), (0.13, 0.14, 0.16), segs=9, rings_n=4, jag=0.04, seed=28.0 + sx)
            add_box(bm, (0.20 * sx, -0.035, 0.06), (0.25, 0.35, 0.13), rot=(0.08, 0, 0), bevel=0.028)
            add_box(bm, (0.20 * sx, -0.19, 0.055), (0.22, 0.11, 0.10), rot=(0.15, 0, 0), bevel=0.025)
    A.part("arms", p_steel_dark, arms_fn, smooth=False)

    # 鎏金边饰与铆钉
    def gold_fn(bm):
        # 胸口纵带与 V 领
        add_box(bm, (0, -0.30, 1.07), (0.035, 0.03, 0.33), rot=(0.10, 0, 0), bevel=0.009)
        add_box(bm, (-0.13, -0.275, 1.265), (0.22, 0.035, 0.035), rot=(0.16, 0, -0.52), bevel=0.01)
        add_box(bm, (0.13, -0.275, 1.265), (0.22, 0.035, 0.035), rot=(0.16, 0, 0.52), bevel=0.01)
        # 胸甲下缘与腰带
        add_box(bm, (0, -0.22, 0.94), (0.30, 0.035, 0.032), rot=(0.10, 0, 0), bevel=0.009)
        add_box(bm, (0, -0.255, 0.60), (0.42, 0.045, 0.065), bevel=0.014)
        add_box(bm, (0, -0.285, 0.60), (0.11, 0.04, 0.11), rot=(0, 0, math.pi / 4), bevel=0.016)
        # 肩甲金边
        for sx in (-1, 1):
            add_box(bm, (0.45 * sx, -0.185, 1.33), (0.30, 0.045, 0.045), rot=(0.2, 0, 0.08 * sx), bevel=0.01)
            add_box(bm, (0.47 * sx, -0.135, 1.15), (0.27, 0.04, 0.035), rot=(0.05, 0, 0.08 * sx), bevel=0.009)
            # 护腕金线
            add_box(bm, (0.61 * sx, -0.255, 0.70), (0.045, 0.03, 0.25), rot=(0.16, 0, 0), bevel=0.009)
            add_box(bm, (0.61 * sx, -0.245, 0.56), (0.21, 0.035, 0.032), rot=(0.16, 0, 0), bevel=0.009)
            # 拳背金钉
            for k in (-1, 0, 1):
                add_box(bm, (0.58 * sx + 0.08 * k, -0.35, 0.46), (0.05, 0.035, 0.05), rot=(0.15, 0, 0), bevel=0.012)
            # 膝甲金边与胫甲线
            add_box(bm, (0.20 * sx, -0.185, 0.33), (0.16, 0.035, 0.035), rot=(0.2, 0, 0), bevel=0.009)
            add_box(bm, (0.20 * sx, -0.125, 0.19), (0.04, 0.03, 0.22), bevel=0.009)
            # 裙甲下缘金边
            add_box(bm, (0.145 * sx, -0.245, 0.285), (0.20, 0.035, 0.028), rot=(-0.18, 0, 0.08 * sx), bevel=0.008)
            add_box(bm, (0.34 * sx, -0.155, 0.31), (0.03, 0.24, 0.028), bevel=0.008)
        # 头盔金冠
        add_box(bm, (0, -0.255, 1.645), (0.28, 0.045, 0.032), rot=(0.22, 0, 0), bevel=0.009)
        add_box(bm, (0, -0.04, 1.82), (0.04, 0.19, 0.09), rot=(0.15, 0, 0), bevel=0.012)
        add_box(bm, (0, -0.32, 1.49), (0.03, 0.03, 0.14), bevel=0.008)
    A.part("gold", p_gold, gold_fn, smooth=False)

    # 腰间垂布
    def cloth_fn(bm):
        add_blade(bm, [(0.0, -0.285, 0.56), (0.0, -0.31, 0.36), (-0.02, -0.29, 0.12)], [0.11, 0.10, 0.055], normal=(0, 1, 0), thick=0.015)
        add_blade(bm, [(-0.11, -0.255, 0.56), (-0.13, -0.27, 0.38), (-0.16, -0.25, 0.20)], [0.06, 0.055, 0.02], normal=(0, 1, 0), thick=0.012)
        add_blade(bm, [(0.11, -0.255, 0.56), (0.13, -0.27, 0.38), (0.16, -0.25, 0.20)], [0.06, 0.055, 0.02], normal=(0, 1, 0), thick=0.012)
        add_blade(bm, [(0.0, 0.265, 0.56), (0.0, 0.30, 0.35), (0.02, 0.29, 0.10)], [0.14, 0.13, 0.06], normal=(0, -1, 0), thick=0.016)
    A.part("cloth", p_cloth, cloth_fn, smooth=True)

    # 铁翼：两片翼膜 + 翼骨与翼爪
    def wings_fn(bm):
        for sx in (-1, 1):
            root = Vector((0.18 * sx, 0.20, 1.22))
            el = Vector((0.47 * sx, 0.28, 1.48))
            wr = Vector((0.82 * sx, 0.34, 1.42))
            tip = Vector((1.18 * sx, 0.42, 1.10))
            # 翼骨
            add_polyline_tube(bm, [root, el, wr, tip], [0.075, 0.062, 0.045, 0.012], 8, wobble=0.04)
            add_polyline_tube(bm, [el, (0.58 * sx, 0.54, 1.20), (0.64 * sx, 0.56, 0.92), (0.58 * sx, 0.48, 0.72)], [0.040, 0.030, 0.018, 0.005], 7)
            add_polyline_tube(bm, [wr, (0.82 * sx, 0.60, 1.14), (0.90 * sx, 0.58, 0.86), (0.86 * sx, 0.48, 0.66)], [0.034, 0.024, 0.015, 0.004], 7)
            add_polyline_tube(bm, [tip, (1.14 * sx, 0.58, 0.92), (1.10 * sx, 0.54, 0.72)], [0.026, 0.016, 0.004], 6)
            # 翼爪
            add_polyline_tube(bm, [wr, (0.80 * sx, 0.28, 1.56), (0.76 * sx, 0.22, 1.68)], [0.045, 0.028, 0.004], 6)
            # 翼膜：三行网格
            rows = []
            leading = [root, el, wr, tip]
            trailing = [Vector((0.16 * sx, 0.46, 0.96)), Vector((0.50 * sx, 0.58, 0.90)), Vector((0.90 * sx, 0.60, 0.80)), Vector((1.20 * sx, 0.54, 0.96))]
            for i in range(4):
                a = leading[i]
                b = trailing[i]
                rows.append([a.lerp(b, t) + Vector((0, 0.025 * math.sin(t * math.pi), 0)) for t in (0.0, 0.32, 0.66, 1.0)])
            add_sheet(bm, rows, thick=(0, 0.022, 0))
            # 翼膜上的硬羽片
            for i in range(4):
                p0 = rows[i][1]
                p1 = rows[i][2]
                add_blade(bm, [p0.lerp(p1, 0.05), p0.lerp(p1, 0.55), p1], [0.035, 0.048, 0.010], normal=(0, 0.5, 0.4), thick=0.01)
    A.part("wings", p_wing, wings_fn, smooth=True)

    mesh = A.join("Titan")
    bones = [
        ("Root", (0, 0, 0.02), (0, 0, 0.22), None),
        ("Hips", (0, 0, 0.48), (0, 0, 0.68), "Root"),
        ("Spine", (0, 0, 0.68), (0, 0, 0.94), "Hips"),
        ("Chest", (0, 0, 0.94), (0, 0, 1.28), "Spine"),
        ("Neck", (0, -0.02, 1.28), (0, -0.04, 1.46), "Chest"),
        ("Head", (0, -0.04, 1.46), (0, -0.06, 1.76), "Neck"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"UpperArm.{tag}", (0.46 * sx, 0.00, 1.24), (0.55 * sx, -0.03, 0.86), "Chest"),
            (f"Forearm.{tag}", (0.55 * sx, -0.03, 0.86), (0.58 * sx, -0.12, 0.54), f"UpperArm.{tag}"),
            (f"Hand.{tag}", (0.58 * sx, -0.12, 0.54), (0.58 * sx, -0.26, 0.31), f"Forearm.{tag}"),
            (f"Leg.{tag}", (0.19 * sx, 0.00, 0.54), (0.20 * sx, -0.04, 0.02), "Hips"),
            (f"Wing1.{tag}", (0.18 * sx, 0.20, 1.22), (0.47 * sx, 0.28, 1.48), "Chest"),
            (f"Wing2.{tag}", (0.47 * sx, 0.28, 1.48), (0.82 * sx, 0.34, 1.42), f"Wing1.{tag}"),
            (f"WingTip.{tag}", (0.82 * sx, 0.34, 1.42), (1.18 * sx, 0.42, 1.10), f"Wing2.{tag}"),
        ]
    arm_obj = make_armature("TitanRig", bones)

    def prefer(co, ranked):
        def key(item):
            d, name = item
            # 翅膀（背侧，带 y 坐标）
            if co.y > 0.13 and co.z > 0.62 and (abs(co.x) > 0.30 or co.z > 1.18) and not (co.z > 1.20 and abs(co.x) < 0.34 and co.y < 0.32):
                if name.startswith("Wing"):
                    if abs(co.x) > 0.84:
                        rank = 0 if name.startswith("WingTip") else 1
                    elif abs(co.x) > 0.47:
                        rank = 0 if name.startswith("Wing2") else 1
                    else:
                        rank = 0 if name.startswith("Wing1") else 1
                    return (rank, d)
            # 肩甲归胸
            if co.z > 1.15 and abs(co.x) > 0.28 and co.y < 0.2:
                if name == "Chest" and abs(co.x) < 0.36:
                    return (0, d)
                if name.startswith("Wing"):
                    return (3, d)
                if name.startswith("UpperArm") and co.z < 1.15:
                    return (0, d)
                return (1 if name == "Chest" else 2, d)
            # 手臂
            if abs(co.x) > 0.37 and 0.20 < co.z < 1.14:
                if name.startswith("Hand") and co.z < 0.60:
                    return (0 if co.z < 0.50 else 1, d)
                if name.startswith("Forearm") and co.z < 0.88:
                    return (0 if co.z < 0.82 else 1, d)
                if name.startswith("UpperArm"):
                    return (0 if co.z > 0.80 else 1, d)
                if name in ("UpperArm", "Forearm", "Hand"):
                    return (1, d)
            # 腿
            if co.z < 0.62 and abs(co.x) < 0.36 and abs(co.y) < 0.29:
                return (0 if name.startswith("Leg") else 2, d)
            # 头和角
            if co.z > 1.44:
                if name == "Head":
                    return (0, d)
                if name == "Neck":
                    return (1, d)
                return (2, d)
            # 裙甲与腰
            if co.z < 0.64:
                return (0 if name in ("Hips", "Root") else 2, d)
            return (0 if name in ("Spine", "Chest") else 2, d)
        return sorted(ranked, key=key)

    bind_manual(mesh, arm_obj, prefer)

    def wing_pose(f, spread, sweep, tip):
        for sx, tag in ((-1, "L"), (1, "R")):
            key_rot(arm_obj, f"Wing1.{tag}", f, (0.02 * spread, 0.18 * spread, sx * (-0.10 - 0.26 * spread)))
            key_rot(arm_obj, f"Wing2.{tag}", f, (0.0, 0.10 * spread, sx * (-0.08 - 0.20 * spread)))
            key_rot(arm_obj, f"WingTip.{tag}", f, (0.0, 0.08 * tip, sx * (-0.06 - 0.18 * tip)))

    def idle():
        for f, b, sway in ((1, 0.0, 0.0), (26, 0.45, 0.025), (52, 0.0, 0.0), (78, -0.40, -0.02), (104, 0.0, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.02, 0, sway * 0.3))
            key_rot(arm_obj, "Spine", f, (0.03 + 0.015 * b, 0, sway))
            key_rot(arm_obj, "Chest", f, (0.03 + 0.02 * b, 0, -sway * 0.7))
            key_rot(arm_obj, "Neck", f, (0.02, 0, 0))
            key_rot(arm_obj, "Head", f, (0.02 + 0.02 * b, 0, sway * 0.6))
            key_rot(arm_obj, "UpperArm.L", f, (0.05 + 0.025 * b, 0.06, 0.10 + sway))
            key_rot(arm_obj, "UpperArm.R", f, (0.05 - 0.025 * b, -0.06, -0.10 + sway))
            key_rot(arm_obj, "Forearm.L", f, (0.16, 0, 0.04))
            key_rot(arm_obj, "Forearm.R", f, (0.16, 0, -0.04))
            key_rot(arm_obj, "Hand.L", f, (0.10, 0, 0))
            key_rot(arm_obj, "Hand.R", f, (0.10, 0, 0))
            wing_pose(f, 0.35 + 0.10 * b, 0.0, 0.35 + 0.10 * b)
            key_loc(arm_obj, "Root", f, (0, 0, 0.012 + 0.010 * abs(b)))

    def walk():
        for f, a, b, bob in ((1, 0.42, -0.34, 0.0), (10, -0.18, 0.18, 0.032), (19, -0.34, 0.42, 0.0), (28, 0.18, -0.18, 0.032), (37, 0.42, -0.34, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.04, 0, 0.04 * (a - b)))
            key_rot(arm_obj, "Spine", f, (0.06, 0, -0.06 * (a - b)))
            key_rot(arm_obj, "Chest", f, (0.03, 0, 0.04 * (a - b)))
            key_rot(arm_obj, "Head", f, (0.03, 0, -0.03 * (a - b)))
            key_rot(arm_obj, "Leg.L", f, (a, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (b, 0, 0))
            key_rot(arm_obj, "UpperArm.L", f, (-0.34 * b, 0.08, 0.12))
            key_rot(arm_obj, "UpperArm.R", f, (-0.34 * a, -0.08, -0.12))
            key_rot(arm_obj, "Forearm.L", f, (0.26 + 0.10 * b, 0, 0.04))
            key_rot(arm_obj, "Forearm.R", f, (0.26 + 0.10 * a, 0, -0.04))
            wing_pose(f, 0.42 + 0.06 * bob * 18, 0.0, 0.42)
            key_loc(arm_obj, "Root", f, (0.025 * (a - b), 0, 0.012 + bob))

    def attack():
        # 玄甲震拳：展翼、抬右拳、砸落
        def pose(f, back, lift, spine_x, twist, ua_r, fa_r, hand_r, ua_l, fa_l, head, wings, tip):
            key_loc(arm_obj, "Root", f, (0, back, 0.012 + lift))
            key_rot(arm_obj, "Hips", f, (spine_x * 0.25, 0, twist * 0.35))
            key_rot(arm_obj, "Spine", f, (spine_x, 0, twist))
            key_rot(arm_obj, "Chest", f, (spine_x * 0.55, 0, twist * 0.55))
            key_rot(arm_obj, "Head", f, (head, 0, -twist * 0.4))
            key_rot(arm_obj, "UpperArm.R", f, ua_r)
            key_rot(arm_obj, "Forearm.R", f, fa_r)
            key_rot(arm_obj, "Hand.R", f, hand_r)
            key_rot(arm_obj, "UpperArm.L", f, ua_l)
            key_rot(arm_obj, "Forearm.L", f, fa_l)
            key_rot(arm_obj, "Leg.L", f, (-spine_x * 0.55, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (-spine_x * 0.55, 0, 0))
            wing_pose(f, wings, 0.0, tip)

        pose(1, 0.0, 0.0, 0.03, 0.0, (0.05, -0.06, -0.10), (0.16, 0, -0.04), (0.10, 0, 0), (0.05, 0.06, 0.10), (0.16, 0, 0.04), 0.02, 0.35, 0.35)
        pose(8, 0.12, 0.06, -0.24, 0.32, (-1.10, -0.16, -0.24), (-0.55, 0, -0.14), (-0.25, 0, 0), (0.27, 0.10, 0.16), (0.30, 0, 0.06), -0.10, 1.0, 0.9)
        pose(11, 0.08, 0.09, -0.32, 0.42, (-1.38, -0.20, -0.22), (-0.72, 0, -0.14), (-0.30, 0, 0), (0.33, 0.10, 0.18), (0.34, 0, 0.06), -0.14, 1.25, 1.2)
        pose(14, -0.24, -0.055, 0.48, -0.34, (1.05, 0.14, 0.24), (0.28, 0, 0.05), (0.22, 0, 0), (-0.27, -0.08, -0.12), (0.18, 0, 0.04), 0.22, 0.55, 0.25)
        pose(18, -0.18, -0.02, 0.32, -0.20, (0.73, 0.09, 0.16), (0.22, 0, 0.04), (0.12, 0, 0), (-0.16, -0.06, -0.08), (0.15, 0, 0.04), 0.14, 0.60, 0.35)
        pose(23, -0.04, 0.012, 0.10, -0.04, (0.17, 0, 0.0), (0.14, 0, -0.04), (0.04, 0, 0), (0.02, 0.04, 0.05), (0.12, 0, 0.04), 0.05, 0.42, 0.35)
        pose(28, 0.0, 0.0, 0.03, 0.0, (0.05, -0.06, -0.10), (0.16, 0, -0.04), (0.10, 0, 0), (0.05, 0.06, 0.10), (0.16, 0, 0.04), 0.02, 0.35, 0.35)

    acts = [anim_action(arm_obj, "Idle", idle), anim_action(arm_obj, "Walk", walk), anim_action(arm_obj, "Attack", attack)]
    finish_export(mesh, arm_obj, acts, out_of("titan"))
    run_previews("titan", mesh, arm_obj, 2.34, 1.2, 2.5)


# ===========================================================================
# 岁签小妖 / 大岁签
# ===========================================================================
def build_talisman_impl(elder=False):
    A = Assembly()
    scale = 1.58 if elder else 1.0
    wood_dk = lin("#2b1b12")
    wood = lin("#5a3a22")
    wood_lt = lin("#8c6137")
    paper_dk = lin("#9a845f")
    paper = lin("#d9c79f")
    paper_lt = lin("#f0e2be")
    ink = lin("#14100d")
    red = lin("#7c1f1a")
    red_lt = lin("#b43c2c")
    gold = lin("#b98a3f")
    ember = lin("#ff9a2e")
    ember_hi = lin("#ffe29a")

    def p_wood(co):
        n = nb(co, 7.0, 1.3)
        c = mixc(wood_dk, wood_lt, 0.36 + 0.40 * n)
        if co.z > 0.9 * scale:
            c = mixc(c, wood, 0.3)
        if n < -0.14:
            c = mixc(c, wood_dk, 0.55)
        return c

    def p_paper(co):
        n = nb(co, 8.0, 2.4)
        c = mixc(paper_dk, paper_lt, 0.44 + 0.38 * n)
        if co.z < 0.35 * scale:
            c = mixc(c, paper_dk, 0.35)
        return c

    def p_ink(co):
        return ink

    def p_red(co):
        n = nb(co, 9.0, 4.0)
        return mixc(red, red_lt, 0.35 + 0.35 * n)

    def p_eye(co):
        return ember_hi if abs(co.x) < 0.045 * scale and co.z > 0.97 * scale else ember

    def p_gold(co):
        return mixc(gold, gold * 0.6, 0.2 + 0.2 * nb(co, 8, 3))

    S = scale

    # 主体木牌叠
    def body_fn(bm):
        if not elder:
            add_box(bm, (0, 0.00, 0.57 * S), (0.32 * S, 0.085 * S, 0.70 * S), rot=(0.04, 0, 0.02), bevel=0.02 * S)
            add_box(bm, (0.03 * S, 0.055 * S, 0.55 * S), (0.26 * S, 0.07 * S, 0.58 * S), rot=(-0.03, 0.02, -0.05), bevel=0.018 * S)
            add_box(bm, (-0.02 * S, -0.05 * S, 0.95 * S), (0.25 * S, 0.09 * S, 0.23 * S), rot=(0.08, 0.02, 0.04), bevel=0.018 * S)
        else:
            # 大岁签：多块旧牌扇形叠成
            for i, (x, y, z, w, h, ang) in enumerate((
                (0.0, 0.03, 0.84, 0.46, 1.18, 0.02),
                (-0.25, 0.06, 0.78, 0.30, 0.98, -0.16),
                (0.25, 0.06, 0.78, 0.30, 0.98, 0.16),
                (-0.42, 0.11, 0.68, 0.22, 0.78, -0.34),
                (0.42, 0.11, 0.68, 0.22, 0.78, 0.34),
                (0.0, 0.12, 1.22, 0.34, 0.48, 0.03),
                (-1.05 + 0.52, -0.04, 1.34, 0.22, 0.36, -0.28),
            )):
                add_box(bm, (x * S, y * S, z * S), (w * S, 0.095 * S, h * S), rot=(0.04, 0.03 * (i - 3), ang), bevel=0.02 * S)
        # 短木腿
        for sx in (-1, 1):
            add_box_between(bm, (0.11 * sx * S, 0.0, 0.26 * S), (0.12 * sx * S, -0.02 * S, 0.045 * S), 0.11 * S, 0.10 * S, bevel=0.016 * S)
            add_box(bm, (0.12 * sx * S, -0.06 * S, 0.035 * S), (0.18 * S, 0.22 * S, 0.07 * S), rot=(0.02, 0, 0), bevel=0.015 * S)
    A.part("wood", p_wood, body_fn, smooth=False)

    # 纸上包条 / 符纸
    def paper_fn(bm):
        # 横竖缠纸带
        for z, h in ((0.40, 0.10), (0.65, 0.13), (0.84, 0.09)):
            add_box(bm, (0.0, -0.04 * S, z * S), (0.36 * S, 0.075 * S, h * S), rot=(0.04, 0, 0.02), bevel=0.012 * S)
        if elder:
            add_box(bm, (0.0, -0.035 * S, 0.98 * S), (0.48 * S, 0.075 * S, 0.16 * S), rot=(0.04, 0, 0.02), bevel=0.014 * S)
            add_box(bm, (-0.16 * S, -0.02 * S, 1.16 * S), (0.34 * S, 0.055 * S, 0.12 * S), rot=(0.05, 0, 0.16), bevel=0.012 * S)
        # 头顶/额前垂下的符纸
        add_blade(bm, [(0.0, -0.075 * S, 1.15 * S), (0.025 * S, -0.115 * S, 0.98 * S), (0.015 * S, -0.11 * S, 0.78 * S)], [0.075 * S, 0.085 * S, 0.045 * S], normal=(0, 1, 0), thick=0.012 * S)
        # 背后长纸尾
        for sx, off in ((-1, 0.05), (1, -0.03)):
            add_blade(bm, [(0.10 * sx * S, 0.09 * S, 0.72 * S), (0.22 * sx * S, 0.16 * S, 0.48 * S), (0.28 * sx * S + off, 0.20 * S, 0.20 * S)], [0.07 * S, 0.075 * S, 0.025 * S], normal=(0, 1, 0.2), thick=0.012 * S)
    A.part("paper", p_paper, paper_fn, smooth=False)

    # 墨字“岁”的几何笔画
    def ink_fn(bm):
        y = -0.083 * S
        # 上横、中横、竖折、斜撇（写到符纸面上）
        add_box(bm, (0.0, y, 0.75 * S), (0.19 * S, 0.014 * S, 0.024 * S), rot=(0.04, 0, 0.02), bevel=0.004 * S)
        add_box(bm, (-0.005 * S, y, 0.66 * S), (0.17 * S, 0.014 * S, 0.022 * S), rot=(0.04, 0, 0.03), bevel=0.004 * S)
        add_box(bm, (0.065 * S, y, 0.58 * S), (0.024 * S, 0.014 * S, 0.15 * S), rot=(0.04, 0, 0.08), bevel=0.004 * S)
        add_box(bm, (0.01 * S, y, 0.57 * S), (0.13 * S, 0.014 * S, 0.022 * S), rot=(0.04, 0, -0.10), bevel=0.004 * S)
        add_box(bm, (-0.01 * S, y, 0.50 * S), (0.022 * S, 0.014 * S, 0.17 * S), rot=(0.04, 0, 0.38), bevel=0.004 * S)
        add_box(bm, (-0.075 * S, y, 0.52 * S), (0.022 * S, 0.014 * S, 0.13 * S), rot=(0.04, 0, -0.42), bevel=0.004 * S)
        # 大岁签正面更大的一枚“岁”
        if elder:
            yy = -0.085 * S
            for x, z, w, h, a in ((0.0, 0.73 * S, 0.26 * S, 0.032 * S, 0.02), (0.0, 0.63 * S, 0.22 * S, 0.03 * S, 0.03), (0.085 * S, 0.54 * S, 0.03 * S, 0.19 * S, 0.08), (0.01 * S, 0.53 * S, 0.18 * S, 0.03 * S, -0.08), (-0.02 * S, 0.46 * S, 0.032 * S, 0.20 * S, 0.36), (-0.10 * S, 0.48 * S, 0.032 * S, 0.16 * S, -0.4)):
                add_box(bm, (x, yy, z), (w, 0.016 * S, h), rot=(0.04, 0, a), bevel=0.005 * S)
    A.part("ink", p_ink, ink_fn, smooth=False)

    # 手臂：木签 + 纸袖
    def arms_fn(bm):
        for sx in (-1, 1):
            if not elder:
                sh = (0.18 * sx * S, -0.01 * S, 0.80 * S)
                el = (0.33 * sx * S, -0.06 * S, 0.72 * S)
                wr = (0.37 * sx * S, -0.15 * S, 0.56 * S)
            else:
                sh = (0.38 * sx * S, 0.00, 1.10 * S)
                el = (0.60 * sx * S, -0.06 * S, 0.95 * S)
                wr = (0.64 * sx * S, -0.17 * S, 0.72 * S)
            add_polyline_tube(bm, [sh, el, wr], [0.045 * S, 0.040 * S, 0.032 * S], 7, wobble=0.06)
            # 小木手
            add_box(bm, (wr[0], wr[1] - 0.03 * S, wr[2] - 0.05 * S), (0.085 * S, 0.08 * S, 0.11 * S), rot=(0.2, 0, 0.08 * sx), bevel=0.016 * S)
            # 腕上纸袖
            add_blade(bm, [(wr[0], wr[1] + 0.01 * S, wr[2] + 0.06 * S), (wr[0] + 0.04 * sx * S, wr[1] + 0.05 * S, wr[2] - 0.06 * S), (wr[0] + 0.02 * sx * S, wr[1] + 0.03 * S, wr[2] - 0.22 * S)], [0.055 * S, 0.070 * S, 0.022 * S], normal=(0, 1, 0.2), thick=0.011 * S)
    A.part("arms", p_wood, arms_fn, smooth=True)

    # 红绳、结与铜钱
    def red_fn(bm):
        # 腰绳
        for z, r in ((0.48, 0.205), (0.51, 0.21)):
            pts = [(r * S * math.cos(a), r * S * 0.55 * math.sin(a) - 0.02 * S, z * S + 0.012 * S * math.sin(a * 2)) for a in [i / 14 * math.tau for i in range(15)]]
            add_polyline_tube(bm, pts, [0.022 * S] * 15, 6, wobble=0.04)
        # 垂下的绳结
        add_oval(bm, (0.03 * S, -0.135 * S, 0.48 * S), (0.055 * S, 0.045 * S, 0.05 * S), segs=7, rings_n=4, jag=0.12)
        add_polyline_tube(bm, [(0.03 * S, -0.15 * S, 0.45 * S), (0.05 * S, -0.16 * S, 0.32 * S), (0.02 * S, -0.15 * S, 0.24 * S)], [0.018 * S, 0.013 * S, 0.006 * S], 6)
        if elder:
            # 身上缠的旧绳与挂着的旧铜钱
            for i in range(5):
                x = (-0.27 + 0.135 * i) * S
                add_polyline_tube(bm, [(x, -0.105 * S, 1.02 * S), (x + 0.025 * S, -0.16 * S, 0.94 * S), (x + 0.012 * S, -0.155 * S, 0.86 * S)], [0.014 * S, 0.011 * S, 0.005 * S], 5)
                add_oval(bm, (x + 0.012 * S, -0.155 * S, 0.84 * S), (0.036 * S, 0.016 * S, 0.036 * S), segs=8, rings_n=3, jag=0.04)
    A.part("red", p_red, red_fn, smooth=True)

    # 眼睛（灼一点火）
    def eyes_fn(bm):
        for sx in (-1, 1):
            add_oval(bm, (0.070 * sx * S, -0.10 * S, 0.985 * S), (0.040 * S, 0.030 * S, 0.036 * S), segs=8, rings_n=4, jag=0.04)
    A.part("eyes", p_eye, eyes_fn, smooth=True)

    mesh = A.join("TalismanElder" if elder else "Talisman")

    def P(x, y, z):
        return (x * S, y * S, z * S)

    bones = [
        ("Root", P(0, 0, 0.02), P(0, 0, 0.18), None),
        ("Hips", P(0, 0, 0.26), P(0, 0, 0.50), "Root"),
        ("Body", P(0, 0, 0.50), P(0, 0, 0.88), "Hips"),
        ("Head", P(0, 0, 0.88), P(0, -0.02, 1.12), "Body"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        if not elder:
            bones += [
                (f"UpperArm.{tag}", P(0.18 * sx, -0.01, 0.80), P(0.33 * sx, -0.06, 0.72), "Body"),
                (f"Hand.{tag}", P(0.33 * sx, -0.06, 0.72), P(0.37 * sx, -0.15, 0.56), f"UpperArm.{tag}"),
                (f"Leg.{tag}", P(0.11 * sx, 0, 0.27), P(0.12 * sx, -0.06, 0.03), "Hips"),
                (f"Paper.{tag}", P(0.10 * sx, 0.09, 0.72), P(0.28 * sx, 0.20, 0.20), "Body"),
            ]
        else:
            bones += [
                (f"UpperArm.{tag}", P(0.38 * sx, 0, 1.10), P(0.60 * sx, -0.06, 0.95), "Body"),
                (f"Hand.{tag}", P(0.60 * sx, -0.06, 0.95), P(0.64 * sx, -0.17, 0.72), f"UpperArm.{tag}"),
                (f"Leg.{tag}", P(0.11 * sx, 0, 0.27), P(0.12 * sx, -0.06, 0.03), "Hips"),
                (f"Paper.{tag}", P(0.10 * sx, 0.09, 0.72), P(0.28 * sx, 0.20, 0.20), "Body"),
                (f"Fan.{tag}", P(0.24 * sx, 0.08, 0.86), P(0.42 * sx, 0.14, 0.70), "Body"),
            ]
    arm_obj = make_armature("TalismanElderRig" if elder else "TalismanRig", bones)

    def prefer(co, ranked):
        def key(item):
            d, name = item
            if co.z < 0.28 * S and abs(co.x) < 0.20 * S and abs(co.y) < 0.22 * S:
                return (0 if name.startswith("Leg") else 2, d)
            if abs(co.x) > 0.15 * S and 0.40 * S < co.z < 1.16 * S and co.y < 0.04 * S:
                if name.startswith("Hand") and co.z < 0.68 * S:
                    return (0, d)
                if name.startswith("UpperArm") and co.z >= 0.62 * S:
                    return (0, d)
                if name in ("UpperArm", "Hand"):
                    return (1, d)
            if co.y > 0.10 * S and co.z < 0.76 * S and 0.04 * S < abs(co.x) < 0.38 * S:
                if name.startswith("Paper"):
                    return (0, d)
            if co.z > 0.88 * S and abs(co.x) < 0.22 * S and co.y < 0.02 * S:
                return (0 if name == "Head" else 1, d)
            return (0 if name in ("Hips", "Body") else 2, d)
        return sorted(ranked, key=key)

    bind_manual(mesh, arm_obj, prefer)

    def idle():
        for f, b, sway in ((1, 0.0, 0.0), (14, 0.6, 0.05), (28, 0.0, 0.0), (42, -0.5, -0.04), (56, 0.0, 0.0)):
            key_rot(arm_obj, "Hips", f, (0.04, 0, sway * 0.5))
            key_rot(arm_obj, "Body", f, (0.06 + 0.03 * b, 0, sway))
            key_rot(arm_obj, "Head", f, (0.04 + 0.03 * b, 0, sway * 0.6))
            key_rot(arm_obj, "UpperArm.L", f, (0.08 + 0.05 * b, 0.08, 0.12 + sway))
            key_rot(arm_obj, "UpperArm.R", f, (0.08 - 0.05 * b, -0.08, -0.12 + sway))
            key_rot(arm_obj, "Hand.L", f, (0.10, 0, 0))
            key_rot(arm_obj, "Hand.R", f, (0.10, 0, 0))
            key_rot(arm_obj, "Paper.L", f, (0.12 + 0.2 * sway, 0, 0.2 * sway))
            key_rot(arm_obj, "Paper.R", f, (0.12 - 0.2 * sway, 0, -0.2 * sway))
            if elder:
                key_rot(arm_obj, "Fan.L", f, (0.08 + 0.12 * b, 0, 0.14 + 0.1 * sway))
                key_rot(arm_obj, "Fan.R", f, (0.08 - 0.12 * b, 0, -0.14 - 0.1 * sway))
            key_loc(arm_obj, "Root", f, (0, 0, 0.010 + 0.020 * abs(b)))

    def walk():
        for f, a, b, hop in ((1, 0.32, -0.22, 0.0), (5, -0.10, 0.12, 0.045), (9, -0.22, 0.32, 0.0), (13, 0.12, -0.10, 0.045), (17, 0.32, -0.22, 0.0)):
            key_loc(arm_obj, "Root", f, (0.025 * (a - b), 0, 0.012 + hop))
            key_rot(arm_obj, "Hips", f, (0.08, 0, 0.04 * (a - b)))
            key_rot(arm_obj, "Body", f, (0.12 - hop * 1.5, 0, -0.05 * (a - b)))
            key_rot(arm_obj, "Head", f, (-0.08 + hop * 1.6, 0, 0.04 * (a - b)))
            key_rot(arm_obj, "Leg.L", f, (a, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (b, 0, 0))
            key_rot(arm_obj, "UpperArm.L", f, (-0.35 * b, 0.06, 0.12))
            key_rot(arm_obj, "UpperArm.R", f, (-0.35 * a, -0.06, -0.12))
            key_rot(arm_obj, "Paper.L", f, (0.25 + 0.2 * a, 0, 0.15))
            key_rot(arm_obj, "Paper.R", f, (0.25 - 0.2 * b, 0, -0.15))
            if elder:
                key_rot(arm_obj, "Fan.L", f, (0.14, 0, 0.2 + 0.12 * a))
                key_rot(arm_obj, "Fan.R", f, (0.14, 0, -0.2 - 0.12 * b))

    def attack():
        # 岁签小妖：后仰蓄势，整块木牌前撞，双臂前推
        def pose(f, back, lift, body_x, twist, arm_l, arm_r, paper, leg, head):
            key_loc(arm_obj, "Root", f, (0, back * S, 0.012 * S + lift * S))
            key_rot(arm_obj, "Hips", f, (body_x * 0.25, 0, twist * 0.35))
            key_rot(arm_obj, "Body", f, (body_x, 0, twist))
            key_rot(arm_obj, "Head", f, (head, 0, -twist * 0.4))
            key_rot(arm_obj, "UpperArm.L", f, (arm_l[0], arm_l[1], arm_l[2]))
            key_rot(arm_obj, "UpperArm.R", f, (arm_r[0], arm_r[1], arm_r[2]))
            key_rot(arm_obj, "Hand.L", f, (arm_l[0] * 0.2, 0, 0))
            key_rot(arm_obj, "Hand.R", f, (arm_r[0] * 0.2, 0, 0))
            key_rot(arm_obj, "Paper.L", f, (paper, 0, paper * 0.7))
            key_rot(arm_obj, "Paper.R", f, (paper, 0, -paper * 0.7))
            key_rot(arm_obj, "Leg.L", f, (leg, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (leg, 0, 0))
            if elder:
                key_rot(arm_obj, "Fan.L", f, (paper * 0.3, 0, 0.16 + paper * 0.4))
                key_rot(arm_obj, "Fan.R", f, (paper * 0.3, 0, -0.16 - paper * 0.4))

        pose(1, 0.0, 0.0, 0.06, 0.0, (0.08, 0.08, 0.12), (0.08, -0.08, -0.12), 0.12, 0.0, 0.04)
        pose(8, 0.14, 0.08, -0.32, 0.30, (-0.72, 0.10, 0.30), (-0.70, -0.10, -0.30), 0.85, 0.16, -0.20)
        pose(11, 0.12, 0.10, -0.40, 0.38, (-0.86, 0.12, 0.36), (-0.84, -0.12, -0.36), 1.10, 0.22, -0.26)
        pose(14, -0.30, 0.03, 0.46, -0.30, (0.86, 0.10, 0.18), (0.84, -0.10, -0.18), -0.25, -0.28, 0.24)
        pose(18, -0.24, 0.02, 0.34, -0.18, (0.60, 0.08, 0.14), (0.58, -0.08, -0.14), 0.15, -0.16, 0.16)
        pose(22, -0.05, 0.015, 0.14, -0.04, (0.20, 0.06, 0.10), (0.20, -0.06, -0.10), 0.18, -0.04, 0.06)
        pose(28, 0.0, 0.0, 0.06, 0.0, (0.08, 0.08, 0.12), (0.08, -0.08, -0.12), 0.12, 0.0, 0.04)

    acts = [anim_action(arm_obj, "Idle", idle), anim_action(arm_obj, "Walk", walk), anim_action(arm_obj, "Attack", attack)]
    kind = "talismanElder" if elder else "talisman"
    finish_export(mesh, arm_obj, acts, out_of(kind))
    height = 1.78 if elder else 1.12
    run_previews(kind, mesh, arm_obj, height, 0.55, 1.25 if not elder else 1.9)


def build_talisman():
    build_talisman_impl(False)


def build_talisman_elder():
    build_talisman_impl(True)


BUILDERS = {
    "titan": build_titan,
    "talisman": build_talisman,
    "talismanElder": build_talisman_elder,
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
