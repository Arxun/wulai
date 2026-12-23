"""第四程以后的新怪物：按章节剧情与配色做专属蒙皮模型，带 Idle / Walk / Attack。

用法（Blender 后台）：
  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/monsters/build_legion.py -- pebble
可传多个 kind；默认全部重建。
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import (  # noqa: E402
    add_blob,
    add_ribbon,
    add_tube,
    bind_manual,
    fbm,
    key_loc,
    key_rot,
    loft,
    make_action,
    make_armature,
    new_mesh,
    push_nla,
    ring,
    ring_yz,
)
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

MODELS = os.path.join(ROOT, "../../public/models/monsters")
PREVIEWS = os.environ.get("LEGION_PREVIEWS", os.path.join(ROOT, "legion_preview"))


def out_of(kind):
    return os.environ.get("LEGION_OUT", os.path.join(MODELS, f"{kind}.glb"))


def pdir(kind):
    return os.path.join(PREVIEWS, kind)


def run_previews(kind, mesh, arm, height, length=0.0, span=0.0, extra=None):
    if os.environ.get("LEGION_NO_RENDER"):
        return
    shots = hex_shots(height, length, span)
    if extra:
        shots = extra(shots)
    render_shots(mesh, arm, pdir(kind), shots)


# ===========================================================================
# 青石蟹 · pebble
# ===========================================================================
def build_pebble():
    A = Assembly()
    shell_dk = lin("#4f4c45")
    shell = lin("#716b5f")
    shell_lt = lin("#969080")
    shell_warm = lin("#8b7c66")
    belly = lin("#35312c")
    claw_col = lin("#9d8e78")
    claw_tip = lin("#d3c2a3")
    joint = lin("#4a443c")
    moss_dk = lin("#31452a")
    moss = lin("#587544")
    barn = lin("#b9b2a2")
    eye_dk = lin("#0c0d0d")
    eye_glow = lin("#d99a44")

    def n_basic(co, scale, seed):
        return fbm(Vector((co.x * scale + seed, co.y * scale, co.z * scale)))

    def p_shell(co):
        n = n_basic(co, 5.0, 1.3)
        c = mixc(shell_dk, shell_lt, 0.48 + 0.34 * n)
        if co.z > 0.43:
            c = mixc(c, shell_warm, clamp((co.z - 0.43) * 2.2) * 0.5)
        if n < -0.12:
            c = mixc(c, shell_dk, 0.55)
        return c

    def p_plate(co):
        n = n_basic(co, 6.5, 4.1)
        c = mixc(shell, shell_lt, 0.42 + 0.42 * n)
        if co.z < 0.40:
            c = mixc(c, shell_dk, clamp((0.40 - co.z) * 3.5) * 0.6)
        return c

    def p_belly(co):
        n = n_basic(co, 5.0, 8.0)
        return mixc(belly, shell_dk, 0.35 + 0.3 * n)

    def p_claw(co):
        n = n_basic(co, 7.0, 2.2)
        c = mixc(shell_dk, claw_col, 0.55 + 0.35 * n)
        if co.y < -0.70:
            c = mixc(c, claw_tip, clamp((-co.y - 0.68) * 3.3) * 0.85)
        if n < -0.16:
            c = mixc(c, joint, 0.5)
        return c

    def p_leg(co):
        n = n_basic(co, 7.5, 5.2)
        c = mixc(joint, claw_col, 0.42 + 0.35 * n)
        if co.z < 0.08:
            c = mixc(c, claw_tip, 0.5)
        return c

    def p_moss(co):
        n = n_basic(co, 8.0, 7.4)
        return mixc(moss_dk, moss, 0.40 + 0.50 * n)

    def p_eye(co):
        return eye_glow if co.z < 0.552 else eye_dk

    # 底壳与腹部
    def shell_fn(bm):
        add_oval(bm, (0, 0.00, 0.345), (0.49, 0.40, 0.225), segs=12, rings_n=6, jag=0.07, seed=1.0)
        add_oval(bm, (0, -0.03, 0.25), (0.43, 0.35, 0.13), segs=10, rings_n=4, jag=0.05, seed=2.0)
    A.part("shell", p_shell, shell_fn, smooth=False)

    # 背甲的分片隆起
    def plates_fn(bm):
        add_oval(bm, (0, 0.045, 0.455), (0.30, 0.255, 0.105), segs=10, rings_n=4, jag=0.10, seed=3.0)
        add_oval(bm, (-0.255, 0.01, 0.405), (0.175, 0.235, 0.11), rot=(0, 0.18, 0.12), segs=9, rings_n=4, jag=0.11, seed=4.2)
        add_oval(bm, (0.255, 0.01, 0.405), (0.175, 0.235, 0.11), rot=(0, -0.18, -0.12), segs=9, rings_n=4, jag=0.11, seed=4.8)
        add_oval(bm, (0.0, -0.245, 0.385), (0.24, 0.14, 0.09), rot=(-0.25, 0, 0), segs=10, rings_n=4, jag=0.10, seed=5.3)
        add_oval(bm, (0.0, 0.265, 0.385), (0.22, 0.145, 0.085), rot=(0.22, 0, 0), segs=10, rings_n=4, jag=0.10, seed=5.9)
        # 甲片间的深色脊缝
        add_oval(bm, (-0.13, -0.06, 0.478), (0.022, 0.20, 0.038), rot=(0.05, 0.1, 0.1), segs=6, rings_n=3, jag=0.1)
        add_oval(bm, (0.13, -0.06, 0.478), (0.022, 0.20, 0.038), rot=(0.05, -0.1, -0.1), segs=6, rings_n=3, jag=0.1)
    A.part("plates", p_plate, plates_fn, smooth=False)

    # 腹甲/口器
    def belly_fn(bm):
        add_oval(bm, (0, -0.37, 0.295), (0.16, 0.075, 0.065), segs=8, rings_n=4, jag=0.06, seed=6.2)
        for sx in (-1, 1):
            add_oval(bm, (0.055 * sx, -0.44, 0.285), (0.045, 0.075, 0.032), rot=(0.12, 0, 0.25 * sx), segs=7, rings_n=3, jag=0.05)
            add_polyline_tube(bm, [(0.052 * sx, -0.42, 0.29), (0.07 * sx, -0.49, 0.255), (0.05 * sx, -0.53, 0.24)], [0.018, 0.013, 0.006], 6)
    A.part("belly", p_belly, belly_fn, smooth=False)

    # 眼柄
    def stalks_fn(bm):
        for sx in (-1, 1):
            pts = [(0.11 * sx, -0.35, 0.42), (0.13 * sx, -0.385, 0.515), (0.145 * sx, -0.405, 0.59)]
            add_polyline_tube(bm, pts, [0.027, 0.021, 0.018], 7, wobble=0.02)
    A.part("stalks", lambda co: mixc(shell_dk, shell, 0.45), stalks_fn, smooth=True)

    def eyes_fn(bm):
        for sx in (-1, 1):
            add_oval(bm, (0.148 * sx, -0.412, 0.61), (0.042, 0.040, 0.045), segs=8, rings_n=5, jag=0.02, seed=9)
    # 黑眼珠与底部一点金褐反光分开画
    A.part("eyes", p_eye, eyes_fn, smooth=True)

    # 双螯：臂、掌、上下钳
    def claws_fn(bm):
        for sx in (-1, 1):
            sh = (0.34 * sx, -0.24, 0.335)
            el = (0.52 * sx, -0.36, 0.40)
            wr = (0.60 * sx, -0.54, 0.365)
            add_polyline_tube(bm, [sh, el, wr], [0.070, 0.072, 0.058], 9, wobble=0.08)
            # 关节上的石瘤
            add_rock(bm, el, (0.085, 0.075, 0.070), seed=3.0 + sx, segs=7, rings_n=4, jag=0.18)
            add_rock(bm, (0.595 * sx, -0.565, 0.368), (0.115, 0.135, 0.082), rot=(0, 0, 0.25 * sx), seed=5.0 + sx, segs=8, rings_n=4, jag=0.13)
            # 固定下钳
            low = [
                (0.60 * sx, -0.655, 0.335),
                (0.585 * sx, -0.79, 0.30),
                (0.575 * sx, -0.90, 0.29),
                (0.53 * sx, -1.005, 0.325),
            ]
            add_polyline_tube(bm, low, [0.055, 0.046, 0.035, 0.011], 8, wobble=0.06)
            # 可动上钳
            up = [
                (0.60 * sx, -0.655, 0.405),
                (0.625 * sx, -0.775, 0.475),
                (0.61 * sx, -0.885, 0.495),
                (0.54 * sx, -0.975, 0.445),
            ]
            add_polyline_tube(bm, up, [0.048, 0.042, 0.032, 0.010], 8, wobble=0.06)
            # 钳上的小石刺
            for k in range(3):
                bx = (0.61 + 0.032 * k) * sx
                add_polyline_tube(bm, [(bx, -0.66 - 0.07 * k, 0.47), (bx + 0.035 * sx, -0.67 - 0.07 * k, 0.535 - 0.012 * k)], [0.022, 0.004], 6)
    A.part("claws", p_claw, claws_fn, smooth=False)

    # 六足
    def legs_fn(bm):
        for sx in (-1, 1):
            for i, y in enumerate((-0.17, 0.02, 0.21)):
                a = (0.34 * sx, y, 0.29)
                b = (0.57 * sx, y * 1.12 + (-0.03 if i == 2 else 0), 0.375 - 0.015 * i)
                c = (0.75 * sx, y * 1.25 + (0.03 if i == 0 else -0.02), 0.14 + 0.01 * i)
                tip = (0.87 * sx, y * 1.30 + (0.04 if i == 0 else -0.03 if i == 2 else 0.0), 0.018)
                add_polyline_tube(bm, [a, b, c, tip], [0.050, 0.040, 0.027, 0.008], 8, wobble=0.07)
                add_rock(bm, b, (0.055, 0.052, 0.052), seed=2.0 + i + sx, segs=6, rings_n=3, jag=0.16)
                # 腿节上的棘
                add_polyline_tube(bm, [(0.66 * sx, (b[1] + c[1]) * 0.5, 0.305), (0.70 * sx, (b[1] + c[1]) * 0.5 - 0.015, 0.365)], [0.022, 0.004], 6)
    A.part("legs", p_leg, legs_fn, smooth=False)

    # 背苔与藤壶
    def moss_fn(bm):
        for (x, y, z, rx, ry, rz, sd) in (
            (-0.23, 0.17, 0.45, 0.12, 0.09, 0.055, 1.0),
            (-0.14, 0.24, 0.47, 0.085, 0.07, 0.04, 2.0),
            (0.18, 0.20, 0.44, 0.10, 0.08, 0.04, 3.0),
            (0.05, 0.29, 0.43, 0.075, 0.06, 0.035, 4.0),
            (-0.30, 0.00, 0.42, 0.06, 0.08, 0.035, 5.0),
        ):
            add_oval(bm, (x, y, z), (rx, ry, rz), rot=(0, 0, 0.3), segs=8, rings_n=4, jag=0.28, seed=sd)
        # 细藤
        for pts in (
            [(-0.27, 0.19, 0.47), (-0.33, 0.25, 0.43), (-0.37, 0.22, 0.36)],
            [(-0.12, 0.26, 0.48), (-0.07, 0.34, 0.42), (-0.10, 0.39, 0.34)],
            [(0.15, 0.23, 0.46), (0.20, 0.31, 0.40), (0.17, 0.35, 0.32)],
        ):
            add_polyline_tube(bm, pts, [0.019, 0.013, 0.005], 6, wobble=0.12)
    A.part("moss", p_moss, moss_fn, smooth=False)

    def barn_fn(bm):
        for (x, y, z, r) in ((0.07, -0.18, 0.505, 0.032), (0.15, -0.10, 0.49, 0.024), (-0.06, -0.22, 0.485, 0.022), (0.28, 0.12, 0.455, 0.028)):
            add_polyline_tube(bm, [(x, y, z), (x + 0.01, y - 0.01, z + 0.032)], [r, r * 0.55], 7, wobble=0.1)
    A.part("barnacles", lambda co: mixc(barn, shell_lt, 0.25 + 0.3 * n_basic(co, 9, 2)), barn_fn, smooth=False)

    mesh = A.join("Pebble")

    bones = [
        ("Root", (0, 0, 0.02), (0, 0, 0.16), None),
        ("Body", (0, 0, 0.24), (0, -0.05, 0.47), "Root"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"Claw.{tag}", (0.34 * sx, -0.24, 0.335), (0.60 * sx, -0.54, 0.365), "Body"),
            (f"Pincer.{tag}", (0.60 * sx, -0.60, 0.38), (0.58 * sx, -0.96, 0.38), f"Claw.{tag}"),
        ]
        for i, y in enumerate((-0.17, 0.02, 0.21)):
            bones.append((f"Leg.{tag}{i+1}", (0.34 * sx, y, 0.29), (0.87 * sx, y * 1.3, 0.02), "Body"))
    arm_obj = make_armature("PebbleRig", bones)

    def prefer(co, ranked):
        def key(item):
            d, name = item
            if co.y < -0.60 and abs(co.x) > 0.42:
                if name.startswith("Pincer"):
                    return (0, d)
                if name.startswith("Claw"):
                    return (1, d)
                return (3, d)
            if abs(co.x) > 0.42 and co.z < 0.46 and abs(co.y) < 0.42:
                if name.startswith("Leg"):
                    return (0, d)
                return (2, d)
            return (0 if name in ("Body", "Root") else 2, d)
        return sorted(ranked, key=key)

    bind_manual(mesh, arm_obj, prefer)

    def idle():
        for f, sway, lift in ((1, 0.0, 0.0), (20, 0.045, 0.012), (40, 0.0, 0.0), (60, -0.04, 0.010), (80, 0.0, 0.0)):
            key_rot(arm_obj, "Body", f, (0.035 + lift * 2.0, 0, sway * 0.5))
            key_loc(arm_obj, "Root", f, (0, 0, 0.008 + lift))
            key_rot(arm_obj, "Claw.L", f, (0.02, 0, 0.10 + sway))
            key_rot(arm_obj, "Claw.R", f, (0.02, 0, -0.10 + sway))
            key_rot(arm_obj, "Pincer.L", f, (0.10 + sway * 1.5, 0, 0))
            key_rot(arm_obj, "Pincer.R", f, (0.10 - sway * 1.5, 0, 0))
            for i, k in enumerate((1.0, -1.1, 1.0)):
                key_rot(arm_obj, f"Leg.L{i+1}", f, (0, 0, 0.025 * sway * k))
                key_rot(arm_obj, f"Leg.R{i+1}", f, (0, 0, -0.025 * sway * k))

    def walk():
        # 蟹类横向步足：斜对角三足一组
        for f, ph, bob in ((1, 1.0, 0.0), (5, 0.0, 0.016), (9, -1.0, 0.0), (13, 0.0, 0.016), (17, 1.0, 0.0)):
            key_rot(arm_obj, "Body", f, (0.03, 0, 0.04 * ph))
            key_loc(arm_obj, "Root", f, (0.025 * ph, 0, 0.006 + bob))
            for sx, tag in ((-1, "L"), (1, "R")):
                for i in range(3):
                    sgn = -1 if (i + (0 if tag == "L" else 1)) % 2 == 0 else 1
                    key_rot(arm_obj, f"Leg.{tag}{i+1}", f, (0.10 * ph * sgn, 0, 0.24 * ph * sgn))
                key_rot(arm_obj, f"Claw.{tag}", f, (0.06, 0, (0.10 + 0.06 * ph) * sx))
                key_rot(arm_obj, f"Pincer.{tag}", f, (0.12 + 0.10 * ph, 0, 0))

    def attack():
        # 后缩张螯 → 双螯前合
        def pose(f, back, lift, body_pitch, claw_z, pincer, spread=0.0):
            key_loc(arm_obj, "Root", f, (0, back, 0.006 + lift))
            key_rot(arm_obj, "Body", f, (body_pitch, 0, 0))
            for sx, tag in ((-1, "L"), (1, "R")):
                key_rot(arm_obj, f"Claw.{tag}", f, (claw_z, 0, sx * (0.10 + spread)))
                key_rot(arm_obj, f"Pincer.{tag}", f, (pincer, 0, 0))
                key_rot(arm_obj, f"Leg.{tag}1", f, (-body_pitch * 0.5 + 0.12 * spread, 0, 0))
                key_rot(arm_obj, f"Leg.{tag}2", f, (-body_pitch * 0.4, 0, 0))
                key_rot(arm_obj, f"Leg.{tag}3", f, (body_pitch * 0.4 + 0.16 * spread, 0, 0))

        pose(1, 0.00, 0.000, 0.035, 0.02, 0.10)
        pose(8, 0.15, 0.080, -0.38, -0.62, 0.85, spread=0.35)
        pose(11, 0.12, 0.060, -0.24, -0.42, 0.65, spread=0.25)
        pose(14, -0.30, 0.020, 0.32, 0.78, -0.55, spread=-0.12)
        pose(19, -0.24, 0.000, 0.22, 0.45, -0.25, spread=-0.04)
        pose(23, -0.08, 0.005, 0.10, 0.18, 0.05)
        pose(28, 0.00, 0.000, 0.035, 0.02, 0.10)

    acts = [
        anim_action(arm_obj, "Idle", idle),
        anim_action(arm_obj, "Walk", walk),
        anim_action(arm_obj, "Attack", attack),
    ]
    finish_export(mesh, arm_obj, acts, out_of("pebble"))
    run_previews("pebble", mesh, arm_obj, 0.72, 0.4, 2.25)




# ===========================================================================
# 赤鸦 · crow
# ===========================================================================
def build_crow():
    A = Assembly()
    coal = lin("#17141a")
    maroon_dk = lin("#2c1116")
    maroon = lin("#521b20")
    crimson = lin("#8e2a25")
    ember = lin("#d4522c")
    ember_lt = lin("#f09a4a")
    beak_dk = lin("#4f2f14")
    beak = lin("#c28436")
    beak_lt = lin("#e9bd67")
    leg = lin("#a77b44")
    eye = lin("#ff5a24")
    eye_lt = lin("#ffc65e")
    eye_dk = lin("#120b0a")

    def p_body(co):
        n = fbm(Vector((co.x * 5.5 + 2.0, co.y * 5.0, co.z * 5.5)))
        c = mixc(maroon_dk, maroon, 0.42 + 0.36 * n)
        if co.y < -0.12 and co.z > 0.50:  # 胸腹亮一点
            c = mixc(c, crimson, clamp((-.12 - co.y) * 2.6) * 0.55)
        if n > 0.14:
            c = mixc(c, coal, 0.45)
        if n < -0.18:
            c = mixc(c, crimson, 0.35)
        return c

    def p_head(co):
        n = fbm(Vector((co.x * 7.0, co.y * 7.0, co.z * 7.0)))
        c = mixc(maroon_dk, maroon, 0.36 + 0.32 * n)
        if co.z > 0.97:
            c = mixc(c, coal, 0.35)
        if co.y < -0.48 and co.z > 0.80:
            c = mixc(c, coal, 0.55)
        return c

    def p_wing(co):
        n = fbm(Vector((co.x * 6.0 + 3.0, co.y * 6.0, co.z * 6.0)))
        c = mixc(coal, maroon_dk, 0.48 + 0.30 * n)
        # 飞羽末端透出赤红
        if abs(co.x) > 0.46 or co.y > 0.28:
            c = mixc(c, crimson, clamp((abs(co.x) - 0.42) * 1.3 + max(0.0, co.y - 0.25) * 1.1) * 0.75)
        if n < -0.16:
            c = mixc(c, coal, 0.5)
        return c

    def p_primary(co):
        n = fbm(Vector((co.x * 8.0 + 1.5, co.y * 8.0, co.z * 8.0)))
        c = mixc(coal, maroon, 0.36 + 0.36 * n)
        t = clamp((abs(co.x) - 0.26) * 0.8 + max(0.0, co.y - 0.16) * 0.9)
        if t > 0.12:
            c = mixc(c, crimson, t * 0.65)
        if t > 0.68:
            c = mixc(c, ember, (t - 0.68) * 1.4)
        return c

    def p_tail(co):
        n = fbm(Vector((co.x * 7.0, co.y * 5.0, co.z * 7.0)))
        c = mixc(coal, maroon_dk, 0.45 + 0.28 * n)
        if co.y > 0.62:
            c = mixc(c, crimson, clamp((co.y - 0.60) * 2.2) * 0.75)
        return c

    def p_beak(co):
        n = fbm(Vector((co.x * 9.0 + 2.0, co.y * 9.0, co.z * 9.0)))
        c = mixc(beak_dk, beak, 0.40 + 0.38 * n)
        if co.y < -0.58:
            c = mixc(c, beak_lt, clamp((-co.y - 0.57) * 2.8) * 0.65)
        return c

    def p_leg(co):
        n = fbm(Vector((co.x * 8.0, co.y * 8.0, co.z * 8.0)))
        c = mixc(beak_dk, leg, 0.48 + 0.35 * n)
        if co.z < 0.07:
            c = mixc(c, coal, 0.5)
        return c

    def p_eye(co):
        # 亮橙虹膜 + 黑瞳；顶点色只能按位置粗略分圈
        d = math.hypot(co.x - math.copysign(0.076, co.x), (co.z - 0.947) * 1.0)
        return eye_lt if d < 0.011 else eye if d < 0.024 else eye_dk

    def p_crest(co):
        n = fbm(Vector((co.x * 8.0, co.y * 7.0, co.z * 7.0)))
        return mixc(maroon_dk, ember, 0.28 + 0.35 * n)

    # 躯干
    def body_fn(bm):
        rings = []
        for y, z, rx, rz in (
            (-0.27, 0.70, 0.135, 0.135),
            (-0.17, 0.65, 0.180, 0.175),
            (-0.04, 0.61, 0.205, 0.200),
            (0.10, 0.59, 0.190, 0.190),
            (0.22, 0.57, 0.150, 0.155),
            (0.31, 0.55, 0.085, 0.090),
        ):
            rings.append(ring_yz(0, y, z, rx, rz, 14, jag=0.045, seed=4.0 + y))
        loft(bm, rings, cap_start=True, cap_end=True)
    A.part("body", p_body, body_fn, smooth=True)

    # 颈、头
    def neck_fn(bm):
        add_polyline_tube(bm, [(0, -0.18, 0.72), (0, -0.28, 0.82), (0, -0.36, 0.90)], [0.115, 0.100, 0.090], 12, wobble=0.05)
    A.part("neck", p_body, neck_fn, smooth=True)

    def head_fn(bm):
        add_oval(bm, (0, -0.40, 0.925), (0.105, 0.140, 0.110), rot=(-0.10, 0, 0), segs=12, rings_n=6, jag=0.035, seed=2.0)
        add_oval(bm, (0, -0.47, 0.895), (0.075, 0.075, 0.065), segs=10, rings_n=5, jag=0.03, seed=3.0)
        # 耳羽/脸侧小羽
        for sx in (-1, 1):
            add_blade(bm, [(0.07 * sx, -0.44, 0.95), (0.105 * sx, -0.37, 0.965), (0.10 * sx, -0.29, 0.94)], [0.028, 0.035, 0.006], normal=(0, 0.5, 1), thick=0.008)
    A.part("head", p_head, head_fn, smooth=True)

    def beak_fn(bm):
        # 上喙
        add_polyline_tube(bm, [(0, -0.47, 0.915), (0, -0.56, 0.905), (0, -0.65, 0.878), (0, -0.735, 0.835)], [0.064, 0.050, 0.030, 0.004], 10, wobble=0.04)
        # 喙脊
        add_polyline_tube(bm, [(0, -0.475, 0.952), (0, -0.57, 0.938), (0, -0.66, 0.902)], [0.024, 0.016, 0.005], 6, wobble=0.03)
    A.part("beak", p_beak, beak_fn, smooth=True)

    def jaw_fn(bm):
        add_polyline_tube(bm, [(0, -0.45, 0.872), (0, -0.54, 0.858), (0, -0.63, 0.842), (0, -0.69, 0.824)], [0.045, 0.036, 0.022, 0.004], 8, wobble=0.04)
    A.part("jaw", p_beak, jaw_fn, smooth=True)

    def eyes_fn(bm):
        for sx in (-1, 1):
            add_oval(bm, (0.078 * sx, -0.467, 0.947), (0.031, 0.031, 0.031), segs=10, rings_n=5, jag=0.0)
    A.part("eyes", p_eye, eyes_fn, smooth=True)

    # 冠羽
    def crest_fn(bm):
        for i, (x, y, z, dx, dy, dz, w) in enumerate((
            (0.0, -0.37, 1.01, 0.0, 0.16, 0.10, 0.035),
            (-0.04, -0.36, 1.00, -0.03, 0.20, 0.07, 0.030),
            (0.04, -0.36, 1.00, 0.04, 0.20, 0.06, 0.030),
            (0.0, -0.33, 0.99, 0.0, 0.26, 0.02, 0.030),
            (-0.065, -0.35, 0.97, -0.06, 0.22, -0.02, 0.026),
            (0.065, -0.35, 0.97, 0.06, 0.22, -0.02, 0.026),
        )):
            add_blade(bm, [(x * 0.8, y, z), (x + dx * 0.6, y + dy * 0.55, z + dz * 0.75), (x + dx, y + dy, z + dz)],
                      [w, w * 0.85, 0.004], normal=(0, 0.4, 1), thick=0.007)
        # 颈侧披羽
        for sx in (-1, 1):
            for k in range(3):
                add_blade(bm, [(0.09 * sx, -0.26 + 0.05 * k, 0.80 - 0.035 * k), (0.14 * sx, -0.15 + 0.06 * k, 0.72 - 0.04 * k), (0.16 * sx, -0.04 + 0.06 * k, 0.60 - 0.04 * k)],
                          [0.045, 0.052, 0.008], normal=(0, 0.2, 1), thick=0.009)
    A.part("crest", p_crest, crest_fn, smooth=False)

    # 双翼
    def wings_fn(bm):
        for sx in (-1, 1):
            sh = (0.12 * sx, -0.08, 0.72)
            el = (0.33 * sx, 0.00, 0.80)
            wr = (0.56 * sx, 0.08, 0.77)
            tip = (0.79 * sx, 0.18, 0.68)
            add_polyline_tube(bm, [sh, el, wr, tip], [0.050, 0.044, 0.034, 0.012], 8, wobble=0.05)
            # 翼肩覆羽：两层小羽片
            for k in range(5):
                t = k / 4
                base = (0.17 + 0.10 * t) * sx, -0.04 + 0.05 * t, 0.755 + 0.025 * t
                end = (0.29 + 0.15 * t) * sx, 0.22 + 0.05 * t, 0.68 - 0.03 * t
                mid = tuple((base[j] + end[j]) * 0.5 + (0.0, 0.035, 0.025)[j] for j in range(3))
                add_blade(bm, [base, mid, end], [0.055, 0.060, 0.010], normal=(0, 0.15, 1), thick=0.009)
            # 次级飞羽
            for k in range(5):
                t = k / 4
                base = ((0.29 + 0.25 * t) * sx, 0.04 + 0.07 * t, 0.80 - 0.02 * t)
                mid = ((0.34 + 0.30 * t) * sx, 0.22 + 0.08 * t, 0.76 - 0.07 * t)
                end = ((0.36 + 0.34 * t) * sx, 0.39 + 0.09 * t, 0.63 - 0.11 * t)
                add_blade(bm, [base, mid, end], [0.044, 0.058, 0.014], normal=(0.1, 0.3, 1), thick=0.010)
            # 初级飞羽
            for k in range(6):
                t = k / 5
                base = ((0.53 + 0.22 * t) * sx, 0.08 + 0.08 * t, 0.78 - 0.06 * t)
                mid = ((0.65 + 0.25 * t) * sx, 0.25 + 0.09 * t, 0.72 - 0.12 * t)
                end = ((0.72 + 0.34 * t) * sx, 0.42 + 0.08 * t, 0.54 - 0.16 * t)
                add_blade(bm, [base, mid, end], [0.036, 0.060, 0.012], normal=(0.1, 0.3, 1), thick=0.011)
    A.part("wings", p_wing, wings_fn, smooth=True)

    # 尾羽
    def tail_fn(bm):
        for k in range(7):
            t = (k - 3) / 3.0
            base = (0.04 * t, 0.28, 0.58)
            mid = (0.14 * t, 0.52, 0.50 - 0.02 * abs(t))
            end = (0.26 * t, 0.78 - 0.08 * abs(t), 0.38 + 0.03 * abs(t))
            add_blade(bm, [base, mid, end], [0.050, 0.058, 0.015], normal=(0, -0.3, 1), thick=0.011)
    A.part("tail", p_tail, tail_fn, smooth=True)

    # 腿与爪
    def legs_fn(bm):
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0.082 * sx, 0.02, 0.50), (0.088 * sx, 0.005, 0.34), (0.085 * sx, -0.02, 0.18)], [0.042, 0.028, 0.022], 8, wobble=0.04)
            # 腿上的羽
            for k in range(3):
                add_blade(bm, [(0.082 * sx, 0.02, 0.49 - 0.05 * k), (0.09 * sx, 0.08, 0.43 - 0.05 * k), (0.09 * sx, 0.11, 0.34 - 0.05 * k)],
                          [0.032, 0.036, 0.006], normal=(0, 0.2, 1), thick=0.008)
            foot = (0.085 * sx, -0.03, 0.10)
            for yi, dx in ((-0.10, 0.0), (0.07, 0.015), (0.10, -0.045)):
                end = (0.085 * sx + dx * sx, -0.20 + yi, 0.018)
                add_polyline_tube(bm, [foot, ((foot[0] + end[0]) * 0.5, (foot[1] + end[1]) * 0.5, 0.065), end], [0.024, 0.019, 0.006], 6, wobble=0.04)
            add_polyline_tube(bm, [foot, (0.085 * sx, 0.07, 0.045), (0.085 * sx, 0.12, 0.015)], [0.022, 0.016, 0.005], 6)
    A.part("legs", p_leg, legs_fn, smooth=True)

    mesh = A.join("Crow")

    bones = [
        ("Root", (0, 0.04, 0.02), (0, 0.04, 0.22), None),
        ("Body", (0, 0.10, 0.52), (0, -0.14, 0.68), "Root"),
        ("Neck", (0, -0.18, 0.72), (0, -0.34, 0.88), "Body"),
        ("Head", (0, -0.36, 0.89), (0, -0.46, 0.93), "Neck"),
        ("Jaw", (0, -0.46, 0.87), (0, -0.68, 0.83), "Head"),
        ("Tail", (0, 0.27, 0.58), (0, 0.72, 0.42), "Body"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"Wing.{tag}", (0.12 * sx, -0.08, 0.72), (0.38 * sx, 0.03, 0.79), "Body"),
            (f"WingTip.{tag}", (0.38 * sx, 0.03, 0.79), (0.79 * sx, 0.18, 0.68), f"Wing.{tag}"),
            (f"Leg.{tag}", (0.084 * sx, 0.02, 0.49), (0.085 * sx, -0.03, 0.10), "Root"),
        ]
    arm_obj = make_armature("CrowRig", bones)

    def prefer(co, ranked):
        def key(item):
            d, name = item
            if co.z < 0.51 and abs(co.x) < 0.20 and -0.28 < co.y < 0.22:
                if name.startswith("Leg"):
                    return (0, d)
            if abs(co.x) > 0.20 and co.z > 0.44 and co.y > -0.25:
                if name.startswith("Wing"):
                    return (0 if abs(co.x) > 0.42 and name.startswith("WingTip") else 1 if name.startswith("Wing") else 2, d)
            if co.y > 0.30 and abs(co.x) < 0.42 and co.z < 0.74:
                if name == "Tail":
                    return (0, d)
            if co.z > 0.80 or co.y < -0.44:
                if name == "Head":
                    return (0, d)
                if name == "Neck":
                    return (1, d)
                if name == "Jaw" and co.y < -0.46 and co.z < 0.89:
                    return (0, d)
                if name == "Body":
                    return (2, d)
            return (0 if name in ("Body", "Root") else 2, d)
        return sorted(ranked, key=key)

    bind_manual(mesh, arm_obj, prefer)

    def idle():
        for f, b, sway in ((1, 0.0, 0.0), (16, 0.5, 0.05), (32, 0.0, 0.0), (48, -0.45, -0.04), (64, 0.0, 0.0)):
            key_rot(arm_obj, "Body", f, (0.05 + 0.02 * b, 0, sway * 0.4))
            key_rot(arm_obj, "Neck", f, (-0.04 - 0.04 * b, 0, sway * 0.6))
            key_rot(arm_obj, "Head", f, (0.04 + 0.06 * b, 0, sway))
            key_rot(arm_obj, "Tail", f, (0.06, 0, sway * 1.8))
            key_rot(arm_obj, "Wing.L", f, (0.03, 0, 0.12 + sway * 0.8))
            key_rot(arm_obj, "Wing.R", f, (0.03, 0, -0.12 - sway * 0.8))
            key_rot(arm_obj, "WingTip.L", f, (0, 0, 0.10 + sway))
            key_rot(arm_obj, "WingTip.R", f, (0, 0, -0.10 - sway))
            key_loc(arm_obj, "Root", f, (0, 0, 0.012 + 0.008 * abs(b)))

    def walk():
        # 鸦类跳步：两脚交替蹦，翅膀微张保持平衡
        for f, hop, a, b in ((1, 0.00, 0.30, -0.20), (5, 0.055, -0.08, 0.12), (9, 0.00, -0.20, 0.30), (13, 0.055, 0.12, -0.08), (17, 0.00, 0.30, -0.20)):
            key_loc(arm_obj, "Root", f, (0, 0, 0.012 + hop))
            key_rot(arm_obj, "Body", f, (0.16 - hop * 1.6, 0, 0.04 * (a - b)))
            key_rot(arm_obj, "Neck", f, (-0.12, 0, 0))
            key_rot(arm_obj, "Head", f, (0.08 + hop * 2.0, 0, 0.04))
            key_rot(arm_obj, "Leg.L", f, (a, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (b, 0, 0))
            key_rot(arm_obj, "Wing.L", f, (0.06, 0, 0.26 + 0.05 * hop * 18))
            key_rot(arm_obj, "Wing.R", f, (0.06, 0, -0.26 - 0.05 * hop * 18))
            key_rot(arm_obj, "WingTip.L", f, (0.05, 0, 0.18))
            key_rot(arm_obj, "WingTip.R", f, (0.05, 0, -0.18))
            key_rot(arm_obj, "Tail", f, (0.12, 0, 0.08 * (a - b)))

    def attack():
        def pose(f, back, lift, pitch, wing_z, wingtip_z, head, neck, jaw, legs, tail):
            key_loc(arm_obj, "Root", f, (0, back, 0.012 + lift))
            key_rot(arm_obj, "Body", f, (pitch, 0, 0))
            key_rot(arm_obj, "Neck", f, (neck, 0, 0))
            key_rot(arm_obj, "Head", f, (head, 0, 0))
            key_rot(arm_obj, "Jaw", f, (jaw, 0, 0))
            key_rot(arm_obj, "Tail", f, (tail, 0, 0))
            key_rot(arm_obj, "Leg.L", f, (legs, 0, 0))
            key_rot(arm_obj, "Leg.R", f, (legs, 0, 0))
            key_rot(arm_obj, "Wing.L", f, (0.02, 0, wing_z))
            key_rot(arm_obj, "Wing.R", f, (0.02, 0, -wing_z))
            key_rot(arm_obj, "WingTip.L", f, (0.04, 0, wingtip_z))
            key_rot(arm_obj, "WingTip.R", f, (0.04, 0, -wingtip_z))

        pose(1, 0.00, 0.000, 0.05, 0.12, 0.10, 0.04, -0.04, 0.00, 0.0, 0.06)
        pose(8, 0.16, 0.075, -0.34, 0.72, 0.42, -0.22, 0.10, 0.42, 0.20, 0.10)
        pose(11, 0.10, 0.095, -0.20, 0.52, 0.28, -0.18, 0.06, 0.48, 0.28, 0.04)
        pose(14, -0.34, 0.050, 0.42, 0.24, 0.04, 0.38, -0.28, -0.30, -0.42, 0.28)
        pose(18, -0.30, 0.000, 0.30, 0.34, -0.04, 0.22, -0.18, -0.12, -0.28, 0.34)
        pose(22, -0.10, 0.012, 0.14, 0.18, 0.06, 0.10, -0.08, 0.10, -0.08, 0.14)
        pose(28, 0.00, 0.000, 0.05, 0.12, 0.10, 0.04, -0.04, 0.00, 0.0, 0.06)

    acts = [
        anim_action(arm_obj, "Idle", idle),
        anim_action(arm_obj, "Walk", walk),
        anim_action(arm_obj, "Attack", attack),
    ]
    finish_export(mesh, arm_obj, acts, out_of("crow"))
    run_previews("crow", mesh, arm_obj, 1.12, 1.35, 1.75)


BUILDERS = {
    "pebble": build_pebble,
    "crow": build_crow,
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
