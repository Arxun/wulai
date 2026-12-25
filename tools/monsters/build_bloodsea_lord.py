"""第八程 · 血海主线镇守 Boss「血海魔主」（bloodseaLord）精模骨骼高模。

路线：按用户要求不走 qingwu.glb 方块积木人路线，采用 legionkit/kit 的有机放样、岩石簇、
弧形骨角、双层厚布披风战裙与六面菱形巨刃雕刻；每件部件单独指定硬权重绑定骨，
武器与刀柄 100% 硬绑 Weapon 子骨（位于掌心），任何动作下剑都不脱手。

动作（30fps 烘焙，共 10 段独立骨骼动画）：
  Idle / Walk / Attack（引擎基础三段，Attack 第 16 帧对齐 RIG_ATTACK.hit）
  Combo2（横挥大扫）/ Slam（双手举刃重砸潮震）/ TideLash（左手潮索）/
  TideSpray（扇形潮喷）/ Charge（潮闪突进）/ Roar（破海登场怒吼）/ Defeat（崩散下跪沉潮）

用法：
  "$HOME/Applications/Blender.app/Contents/MacOS/Blender" -b -P tools/monsters/build_bloodsea_lord.py
环境变量：
  LORD_NO_RENDER=1  跳过预览渲染（只导出 GLB）
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import bind_manual, clear_scene, fbm, make_armature  # noqa: E402
from legionkit import (  # noqa: E402
    Assembly,
    add_blade,
    add_box,
    add_oval,
    add_polyline_tube,
    add_ring_loft,
    add_rock,
    add_sheet,
    anim_action,
    clamp,
    lin,
    mixc,
    mulc,
    render_shots,
    vary,
)

MODELS = os.path.join(os.path.dirname(os.path.dirname(ROOT)), "public", "models", "monsters")
PREVIEWS = os.path.join(ROOT, "lord_preview")


def nb(co, scale, seed):
    return fbm(Vector((co.x * scale + seed, co.y * scale, co.z * scale)))


# ---------------------------------------------------------------------------
# 骨骼定义（Blender 坐标：-Y 正前、+Z 向上、+X 持剑侧 .R）
# ---------------------------------------------------------------------------
HIPS_P = Vector((0.0, 0.0, 1.48))
CHEST_P = Vector((0.0, -0.02, 2.12))
PALM_R = Vector((1.12, -0.33, 1.28))
BLADE_DIR0 = Vector((0.0, -0.58, 0.8145)).normalized()


def make_bones_spec():
    bones = [
        ("Root", (0, 0, 0.04), (0, 0, 0.28), None),
        ("Hips", (0, 0, 1.48), (0, 0.02, 1.78), "Root"),
        ("Spine", (0, 0.02, 1.78), (0, 0.0, 2.12), "Hips"),
        ("Chest", (0, 0.0, 2.12), (0, -0.02, 2.60), "Spine"),
        ("Neck", (0, -0.02, 2.60), (0, -0.06, 2.80), "Chest"),
        ("Head", (0, -0.06, 2.80), (0, -0.12, 3.24), "Neck"),
        ("Cape", (0, 0.28, 2.52), (0, 0.46, 1.35), "Chest"),
        ("SkirtF", (0, -0.26, 1.52), (0, -0.32, 0.80), "Hips"),
        ("SkirtL", (-0.32, -0.02, 1.52), (-0.42, -0.02, 0.82), "Hips"),
        ("SkirtR", (0.32, -0.02, 1.52), (0.42, -0.02, 0.82), "Hips"),
        ("SkirtB", (0, 0.26, 1.52), (0, 0.34, 0.85), "Hips"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"UpperArm.{tag}", (0.80 * sx, 0.0, 2.50), (1.06 * sx, -0.06, 1.92), "Chest"),
            (f"Forearm.{tag}", (1.06 * sx, -0.06, 1.92), (1.12 * sx, -0.26, 1.38), f"UpperArm.{tag}"),
            (f"Hand.{tag}", (1.12 * sx, -0.26, 1.38), (1.13 * sx, -0.40, 1.16), f"Forearm.{tag}"),
            (f"Leg.{tag}", (0.36 * sx, 0.0, 1.46), (0.40 * sx, -0.03, 0.84), "Hips"),
            (f"Shin.{tag}", (0.40 * sx, -0.03, 0.84), (0.42 * sx, 0.02, 0.24), f"Leg.{tag}"),
            (f"Foot.{tag}", (0.42 * sx, 0.02, 0.24), (0.42 * sx, -0.36, 0.10), f"Shin.{tag}"),
        ]
    wtail = PALM_R + BLADE_DIR0 * 0.62
    bones.append(("Weapon", tuple(PALM_R), tuple(wtail), "Hand.R"))
    return bones


# ---------------------------------------------------------------------------
# 权重锁定工具
# ---------------------------------------------------------------------------
def lock_bone(ranked, name):
    rest = [(1e6, n) for _, n in ranked if n != name][:2]
    return [(0.001, name)] + rest


def lock_nearest_of(ranked, names):
    for _d, n in ranked:
        if n in names:
            return lock_bone(ranked, n)
    return lock_bone(ranked, names[0])


def body_prefer(co, ranked):
    ax = abs(co.x)
    if co.z > 2.86 and ax < 0.40:
        return lock_bone(ranked, "Head")
    if 2.62 <= co.z <= 2.86 and ax < 0.30:
        return lock_bone(ranked, "Neck")
    if co.x < -0.70:
        return lock_nearest_of(ranked, ("Hand.L", "Forearm.L", "UpperArm.L"))
    if co.x > 0.70:
        return lock_nearest_of(ranked, ("Hand.R", "Forearm.R", "UpperArm.R"))
    if co.z < 1.48 and co.x < -0.15:
        return lock_nearest_of(ranked, ("Foot.L", "Shin.L", "Leg.L"))
    if co.z < 1.48 and co.x > 0.15:
        return lock_nearest_of(ranked, ("Foot.R", "Shin.R", "Leg.R"))
    if co.z >= 2.18:
        return lock_bone(ranked, "Chest")
    if co.z >= 1.78:
        return lock_bone(ranked, "Spine")
    return lock_bone(ranked, "Hips")


# ---------------------------------------------------------------------------
# 高模雕刻
# ---------------------------------------------------------------------------
def build_lord_mesh():
    A = Assembly()
    part_binds = []

    def part(name, paint, fn, bone=body_prefer, smooth=True):
        o = A.part(name, paint, fn, smooth=smooth)
        part_binds.append((o, bone))
        return o

    # 色板（sRGB hex -> linear）
    flesh_dk = lin("#3d111c")
    flesh = lin("#6e2230")
    flesh_lt = lin("#933340")
    armor_dk = lin("#17161e")
    armor = lin("#2b2936")
    armor_lt = lin("#4e4a5e")
    armor_rim = lin("#777086")
    vein_red = lin("#9e1c2e")
    ember = lin("#ff3a4c")
    eye_glow = lin("#ff5a3c")
    bone_dk = lin("#2b2228")
    bone = lin("#6e5f62")
    bone_tip = lin("#cbbbae")
    cloth_dk = lin("#1c131a")
    cloth = lin("#341822")
    cloth_soak = lin("#651624")
    leather = lin("#261a20")
    blade_dk = lin("#1d161c")
    blade_mid = lin("#3b1b25")
    blade_edge = lin("#9c2233")
    blade_rune = lin("#ff2238")
    gold_dark = lin("#6e5636")

    def p_flesh(co):
        n = nb(co, 3.2, 11)
        c = mixc(flesh_dk, flesh, clamp(0.42 + 0.55 * n))
        # 皮下暗红魔纹微亮
        v = math.sin(co.x * 17.0 + co.z * 13.0 + n * 4.0) * math.cos(co.z * 21.0 - co.y * 11.0)
        if v > 0.86:
            c = mixc(c, vein_red, 0.65)
        if n > 0.30:
            c = mixc(c, flesh_lt, 0.35)
        return vary(c, co, 0.12, 9, 3)

    def p_armor(co):
        n = nb(co, 5.5, 23)
        c = mixc(armor_dk, armor, clamp(0.30 + 0.6 * n))
        # 棱线亮铁灰边
        if n > 0.28:
            c = mixc(c, armor_lt, 0.6)
        # 极细暗红潮纹渗进甲缝
        v = math.sin(co.z * 26.0 + n * 7.0) * math.cos(co.x * 18.0 - co.y * 15.0)
        if v > 0.90:
            c = mixc(c, vein_red, 0.7)
        return vary(c, co, 0.10, 11, 5)

    def p_bone(co):
        return mixc(bone_dk, bone_tip, clamp((co.z - 1.5) * 0.28 + 0.35 + 0.2 * nb(co, 7, 3)))

    def p_horn_dark(co):
        t = clamp((co.z - 3.1) * 1.6)
        return mixc(bone_dk, bone, t * 0.75)

    def p_cloth(co):
        n = nb(co, 4.0, 31)
        c = mixc(cloth_dk, cloth, clamp(0.4 + 0.6 * n))
        # 越往袍摆下缘越被血潮浸透
        soak = clamp((1.35 - co.z) * 0.85 + 0.15 * n)
        return mixc(c, cloth_soak, soak * 0.8)

    # 1) 主体血肉（胸腹核心 + 颈 + 四肢肌肉骨架）
    def flesh_fn(bm):
        add_ring_loft(bm, [
            (0, 0.01, 1.34, 0.36, 0.25),
            (0, 0.01, 1.56, 0.42, 0.28),
            (0, 0.02, 1.80, 0.44, 0.30),
            (0, 0.02, 2.04, 0.52, 0.34),
            (0, 0.01, 2.28, 0.62, 0.39),
            (0, 0.0, 2.50, 0.67, 0.41),
            (0, 0.01, 2.64, 0.44, 0.27),
        ], segs=24, jag=0.04, seed=101)
        add_polyline_tube(bm, [(0, -0.01, 2.56), (0, -0.04, 2.90)], [0.20, 0.16], 12, wobble=0.03)
        for sx in (-1, 1):
            # 腿肌 + 关节球（弯折不撕裂）
            add_polyline_tube(bm, [(0.36 * sx, 0.0, 1.46), (0.40 * sx, -0.03, 0.84)], [0.25, 0.19], 12, wobble=0.04)
            add_polyline_tube(bm, [(0.40 * sx, -0.03, 0.86), (0.42 * sx, 0.02, 0.26)], [0.19, 0.14], 12, wobble=0.04)
            add_oval(bm, (0.40 * sx, -0.03, 0.84), (0.19, 0.19, 0.19), segs=12, rings_n=6)
            # 臂肌 + 关节球
            add_polyline_tube(bm, [(0.78 * sx, 0.0, 2.50), (1.06 * sx, -0.06, 1.92)], [0.24, 0.19], 12, wobble=0.04)
            add_polyline_tube(bm, [(1.06 * sx, -0.06, 1.92), (1.12 * sx, -0.26, 1.38)], [0.20, 0.15], 12, wobble=0.04)
            add_oval(bm, (1.06 * sx, -0.06, 1.92), (0.20, 0.20, 0.20), segs=12, rings_n=6)
            add_oval(bm, (0.80 * sx, 0.0, 2.50), (0.27, 0.26, 0.26), segs=12, rings_n=6)
    part("flesh", p_flesh, flesh_fn, body_prefer, smooth=True)

    # 2) 胸腹层叠暗铁潮甲 + 胸前赤潮骨脊 + 甲缝赤纹
    def cuirass_fn(bm):
        # 5 道层叠腹甲/肋甲环带（椭圆截面微喇叭，叠片外缘出棱）
        bands = [
            (1.66, 0.50, 0.34, 0.11),
            (1.84, 0.55, 0.37, 0.11),
            (2.03, 0.61, 0.40, 0.12),
            (2.23, 0.70, 0.44, 0.13),
            (2.43, 0.76, 0.46, 0.14),
        ]
        for i, (zc, rx, ry, hh) in enumerate(bands):
            add_ring_loft(bm, [
                (0, 0.01, zc - hh * 0.55, rx * 0.92, ry * 0.92),
                (0, 0.01, zc, rx, ry),
                (0, 0.01, zc + hh * 0.55, rx * 1.03, ry * 1.03),
            ], segs=28, jag=0.05, seed=200 + i * 13)
        # 中央隆起胸骨棱甲（双层曲面厚片）
        rows = []
        for r_i in range(7):
            t = r_i / 6.0
            zc = 2.60 - t * 0.86
            halfw = 0.10 + 0.14 * math.sin(t * math.pi)
            y_front = -0.42 - 0.07 * math.sin(t * math.pi)
            rows.append([
                (-halfw, y_front + 0.05, zc),
                (-halfw * 0.4, y_front - 0.03, zc + 0.03),
                (0, y_front - 0.07, zc + 0.04),
                (halfw * 0.4, y_front - 0.03, zc + 0.03),
                (halfw, y_front + 0.05, zc),
            ])
        add_sheet(bm, rows, thick=(0, 0.035, 0.03))
        # 腰甲宽箍
        add_ring_loft(bm, [
            (0, 0.01, 1.46, 0.50, 0.34),
            (0, 0.01, 1.56, 0.54, 0.37),
            (0, 0.01, 1.66, 0.52, 0.35),
        ], segs=26, jag=0.03, seed=251)
    part("cuirass", p_armor, cuirass_fn, body_prefer, smooth=True)

    # 3) 胸前赤潮能量裂纹（微凸起赤红棱线，暗处可读）
    def vein_fn(bm):
        add_polyline_tube(bm, [(0, -0.52, 2.52), (0, -0.55, 2.34), (0, -0.52, 2.14), (0, -0.46, 1.92)], [0.028, 0.034, 0.026, 0.016], 8, wobble=0.1)
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0, -0.52, 2.36), (0.22 * sx, -0.47, 2.40), (0.42 * sx, -0.39, 2.46)], [0.024, 0.02, 0.012], 7, wobble=0.12)
            add_polyline_tube(bm, [(0, -0.50, 2.12), (0.18 * sx, -0.45, 2.06), (0.30 * sx, -0.38, 1.98)], [0.02, 0.018, 0.01], 7, wobble=0.1)
    part("veins", lambda co: mixc(vein_red, ember, 0.45 + 0.3 * nb(co, 14, 5)), vein_fn, body_prefer, smooth=False)

    # 4) 背脊骨刺列（从后颈沿脊柱一路排到尾椎，向外后上方弯曲）
    def spine_spikes_fn(bm):
        for i in range(8):
            t = i / 7.0
            zc = 2.72 - t * 1.22
            base_y = 0.30 + 0.06 * math.sin(t * math.pi)
            length = 0.42 - 0.18 * t
            add_polyline_tube(bm, [
                (0, base_y - 0.04, zc),
                (0, base_y + length * 0.45, zc + length * 0.35),
                (0, base_y + length * 0.85, zc + length * 0.55),
                (0, base_y + length, zc + length * 0.42),
            ], [0.075 - 0.02 * t, 0.05 - 0.012 * t, 0.028, 0.006], 8, wobble=0.08)
    part("spineSpikes", p_horn_dark, spine_spikes_fn, body_prefer, smooth=True)

    # 5) 双腿铠甲与重战靴（按腿骨分段绑定）
    def leg_armor_fn(bm):
        for sx in (-1, 1):
            # 大腿三层弧甲片 + 护膝獠角
            for k in range(3):
                z0 = 1.38 - k * 0.17
                add_ring_loft(bm, [
                    (0.37 * sx, -0.01, z0 - 0.08, 0.26 - k * 0.012, 0.25 - k * 0.012),
                    (0.37 * sx, -0.01, z0 + 0.02, 0.28 - k * 0.012, 0.27 - k * 0.012),
                    (0.37 * sx, -0.01, z0 + 0.10, 0.25 - k * 0.012, 0.24 - k * 0.012),
                ], segs=16, jag=0.06, seed=300 + k)
            # 护膝尖甲（前突锋棱 + 小弯角）
            add_oval(bm, (0.40 * sx, -0.17, 0.86), (0.19, 0.14, 0.18), segs=14, rings_n=6, jag=0.08)
            add_polyline_tube(bm, [(0.40 * sx, -0.26, 0.88), (0.40 * sx, -0.44, 0.96), (0.40 * sx, -0.52, 1.08)], [0.07, 0.045, 0.01], 8)
            # 小腿胫甲与外侧刃翼
            add_polyline_tube(bm, [(0.40 * sx, -0.02, 0.80), (0.41 * sx, 0.0, 0.52), (0.42 * sx, 0.02, 0.24)], [0.21, 0.19, 0.16], 12, wobble=0.06)
            add_blade(bm, [(0.54 * sx, 0.0, 0.80), (0.62 * sx, 0.04, 0.55), (0.54 * sx, 0.02, 0.30)], [0.06, 0.08, 0.03], normal=(0, 1, 0), thick=0.025)
            # 重战靴（厚底 + 三根前爪趾）
            add_oval(bm, (0.42 * sx, -0.12, 0.15), (0.22, 0.32, 0.15), segs=14, rings_n=6, jag=0.05)
            add_box(bm, (0.42 * sx, -0.12, 0.04), (0.40, 0.56, 0.08), bevel=0.02)
            for jx in (-0.11, 0.0, 0.11):
                add_polyline_tube(bm, [(0.42 * sx + jx, -0.30, 0.14), (0.42 * sx + jx * 1.1, -0.48, 0.12), (0.42 * sx + jx * 1.15, -0.56, 0.04)], [0.045, 0.03, 0.008], 7)
    part("legArmor", p_armor, leg_armor_fn, body_prefer, smooth=True)

    # 6) 魔王战盔与面甲（绑 Head）
    def helm_fn(bm):
        # 颅盔本体（微向前俯的凶恶三角面甲）
        add_oval(bm, (0, -0.08, 3.03), (0.26, 0.29, 0.32), segs=20, rings_n=10, jag=0.05)
        # 面甲前盾（折面铠甲遮面，只露凶目）
        rows = []
        for r_i in range(5):
            t = r_i / 4.0
            zc = 3.22 - t * 0.44
            halfw = 0.25 - 0.10 * t
            yc = -0.33 - 0.05 * math.sin(t * math.pi) + 0.05 * t
            rows.append([
                (-halfw, yc + 0.08, zc),
                (-halfw * 0.45, yc - 0.01, zc - 0.01),
                (0, yc - 0.05, zc - 0.02),
                (halfw * 0.45, yc - 0.01, zc - 0.01),
                (halfw, yc + 0.08, zc),
            ])
        add_sheet(bm, rows, thick=(0, 0.04, 0.02))
        # 獠牙下颌护齿（左右两颗向上弯的骨牙）
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0.15 * sx, -0.34, 2.84), (0.18 * sx, -0.38, 2.98), (0.16 * sx, -0.40, 3.08)], [0.04, 0.026, 0.006], 7)
        # 护颈甲环
        add_ring_loft(bm, [
            (0, 0.0, 2.60, 0.30, 0.26),
            (0, -0.01, 2.70, 0.28, 0.24),
        ], segs=20, jag=0.04, seed=401)
    part("helm", p_armor, helm_fn, "Head", smooth=True)

    # 7) 魔王角冠（主双大弯角 + 次双角 + 额中独冠角 + 侧翼小角扇）绑 Head
    def horns_fn(bm):
        for sx in (-1, 1):
            # 主大弯角：从太阳穴向外后上方划出雄伟弧线
            pts = [
                (0.23 * sx, -0.06, 3.16),
                (0.38 * sx, 0.02, 3.28),
                (0.54 * sx, 0.14, 3.48),
                (0.63 * sx, 0.26, 3.72),
                (0.64 * sx, 0.33, 3.94),
                (0.60 * sx, 0.34, 4.08),
            ]
            add_polyline_tube(bm, pts, [0.115, 0.095, 0.072, 0.048, 0.026, 0.006], 12, wobble=0.05)
            # 角根环棱（3 道隆起的骨质环，像真角生长纹）
            for k in range(3):
                t0 = 0.12 + k * 0.13
                c = Vector(pts[0]).lerp(Vector(pts[3]), t0 * 1.4)
                add_oval(bm, c, (0.10 - k * 0.016, 0.10 - k * 0.016, 0.045), rot=(0.4, -0.4 * sx, 0), segs=12, rings_n=4)
            # 次双角（内侧后掠）
            add_polyline_tube(bm, [(0.12 * sx, 0.02, 3.26), (0.22 * sx, 0.16, 3.50), (0.27 * sx, 0.28, 3.78), (0.25 * sx, 0.34, 3.92)], [0.08, 0.058, 0.03, 0.006], 10, wobble=0.05)
            # 额前眉角（向前上方挑出，面甲眉骨外缘）
            add_polyline_tube(bm, [(0.19 * sx, -0.30, 3.15), (0.28 * sx, -0.42, 3.30), (0.33 * sx, -0.50, 3.48)], [0.055, 0.035, 0.007], 9, wobble=0.05)
            # 侧脸小角刺
            add_polyline_tube(bm, [(0.25 * sx, -0.16, 3.02), (0.38 * sx, -0.18, 3.12)], [0.04, 0.007], 8)
        # 额顶正中王冠主刺
        add_polyline_tube(bm, [(0, -0.24, 3.28), (0, -0.22, 3.54), (0, -0.16, 3.80), (0, -0.12, 3.92)], [0.085, 0.06, 0.03, 0.006], 10, wobble=0.05)
    part("crownHorns", p_horn_dark, horns_fn, "Head", smooth=True)

    # 8) 面甲凶目（自发光质感的亮红眼缝顶点色）绑 Head
    def eyes_fn(bm):
        for sx in (-1, 1):
            add_polyline_tube(bm, [(0.05 * sx, -0.37, 3.11), (0.11 * sx, -0.365, 3.12), (0.18 * sx, -0.34, 3.14)], [0.016, 0.022, 0.012], 6, wobble=0.0)
    part("eyes", lambda co: eye_glow, eyes_fn, "Head", smooth=False)

    # 9) 双肩不对称重甲（左：潮岩巨肩甲 + 4 根斜刺；右：叠铁肩甲 + 3 弯角）——各绑同侧 UpperArm
    def pauldron_l_fn(bm):
        for i, (cx, cy, cz, r) in enumerate([
            (-0.86, 0.0, 2.62, 0.36),
            (-1.08, 0.04, 2.66, 0.30),
            (-0.94, 0.16, 2.80, 0.28),
            (-0.94, -0.18, 2.74, 0.25),
        ]):
            add_rock(bm, (cx, cy, cz), (r * 1.15, r * 0.95, r * 0.85), rot=(0.2 * i, 0.3 * i, 0.1), seed=500 + i * 7, segs=9, rings_n=6, jag=0.26)
        for p0, p1, p2 in [
            ((-0.92, 0.05, 2.84), (-1.22, 0.12, 3.10), (-1.44, 0.18, 3.34)),
            ((-1.12, 0.02, 2.72), (-1.44, 0.04, 2.86), (-1.68, 0.08, 3.04)),
            ((-0.88, 0.20, 2.78), (-1.04, 0.44, 3.02), (-1.16, 0.62, 3.24)),
            ((-1.05, -0.16, 2.76), (-1.32, -0.30, 2.98), (-1.50, -0.38, 3.18)),
        ]:
            add_polyline_tube(bm, [p0, p1, p2], [0.11, 0.065, 0.01], 10, wobble=0.08)
    part("pauldronL", p_armor, pauldron_l_fn, "UpperArm.L", smooth=False)

    def pauldron_r_fn(bm):
        # 三层叠甲半壳环
        for k in range(3):
            z0 = 2.46 + k * 0.12
            add_ring_loft(bm, [
                (0.88, 0.0, z0 - 0.07, 0.36 - k * 0.03, 0.35 - k * 0.03),
                (0.88, 0.0, z0, 0.42 - k * 0.03, 0.40 - k * 0.03),
                (0.88, 0.0, z0 + 0.07, 0.36 - k * 0.03, 0.35 - k * 0.03),
            ], segs=20, jag=0.06, seed=550 + k)
        for p0, p1, p2 in [
            ((0.96, 0.06, 2.74), (1.26, 0.18, 3.02), (1.42, 0.28, 3.32)),
            ((1.08, 0.0, 2.60), (1.40, 0.08, 2.78), (1.62, 0.14, 2.98)),
            ((0.98, -0.16, 2.68), (1.26, -0.28, 2.88), (1.44, -0.34, 3.10)),
        ]:
            add_polyline_tube(bm, [p0, p1, p2], [0.095, 0.055, 0.01], 10, wobble=0.06)
    part("pauldronR", p_armor, pauldron_r_fn, "UpperArm.R", smooth=True)

    # 10) 手臂护甲护腕与护肩纹棱（分骨绑定避免跨关节拉扯）
    def arm_armor_fn(bm):
        for sx in (-1, 1):
            tag = "L" if sx < 0 else "R"
            # 上臂箍甲（2 环）
            for zc in (2.32, 2.14):
                c = (0.92 * sx, -0.03, zc)
                add_oval(bm, c, (0.23, 0.23, 0.065), rot=(0.0, 0.32 * sx, 0), segs=16, rings_n=4, jag=0.05)
            # 前臂重型护腕（多层筒甲 + 外侧刀锋棱）
            add_polyline_tube(bm, [(1.07 * sx, -0.09, 1.86), (1.10 * sx, -0.18, 1.64), (1.12 * sx, -0.25, 1.42)], [0.23, 0.21, 0.18], 14, wobble=0.04)
            for zc in (1.78, 1.62, 1.48):
                add_ring_loft(bm, [
                    (1.10 * sx, -0.17, zc - 0.03, 0.225, 0.22),
                    (1.10 * sx, -0.17, zc + 0.03, 0.24, 0.235),
                ], segs=16, jag=0.04, seed=600)
            add_blade(bm, [(1.28 * sx, -0.12, 1.86), (1.36 * sx, -0.14, 1.64), (1.28 * sx, -0.18, 1.44)], [0.045, 0.06, 0.03], normal=(0, 1, 0), thick=0.025)
        return None
    part("armArmor", p_armor, arm_armor_fn, body_prefer, smooth=True)

    # 11) 左手利爪（放潮索的法器手，手指张开可辨；绑 Hand.L）
    def hand_l_fn(bm):
        palm = Vector((1.12 * -1, -0.30, 1.28))
        add_oval(bm, palm, (0.13, 0.11, 0.15), segs=12, rings_n=6)
        for i, off in enumerate((-0.10, -0.035, 0.035, 0.10)):
            b = palm + Vector((off, -0.06, -0.10))
            m = b + Vector((off * 0.25, -0.14, -0.12))
            t = m + Vector((off * 0.3, -0.10, -0.10))
            add_polyline_tube(bm, [b, m, t], [0.036, 0.026, 0.006], 7)
        add_polyline_tube(bm, [palm + Vector((0.11, -0.02, 0.02)), palm + Vector((0.22, -0.10, -0.04)), palm + Vector((0.26, -0.16, -0.10))], [0.035, 0.024, 0.006], 7)
    part("handL", p_flesh, hand_l_fn, "Hand.L", smooth=True)

    # 12) 右手握柄铁拳（四指弯曲包住刀柄 + 拇指压扣；绑 Hand.R，刀柄穿在掌心内，运动全程贴合）
    def hand_r_fn(bm):
        palm = Vector((1.12, -0.33, 1.28))
        add_oval(bm, palm, (0.13, 0.12, 0.14), segs=12, rings_n=6)
        for i in range(4):
            # 指根沿柄轴排列，向前扣握
            off = (i - 1.5) * 0.052
            base = palm + Vector((off, -0.07, 0.04))
            mid = base + Vector((0, -0.10, -0.03))
            tip = mid + Vector((0, -0.03, -0.08))
            add_polyline_tube(bm, [base, mid, tip], [0.034, 0.028, 0.016], 7)
            # 指节铁甲小棱
            add_oval(bm, mid, (0.03, 0.025, 0.025), segs=8, rings_n=3)
        add_polyline_tube(bm, [palm + Vector((-0.10, 0.03, 0.05)), palm + Vector((-0.04, -0.12, 0.12)), palm + Vector((0.04, -0.14, 0.10))], [0.038, 0.03, 0.02], 7)
    part("handR", p_armor, hand_r_fn, "Hand.R", smooth=True)

    # 13) 腰间骨盔腰带与正面魔颅骨扣（绑 Hips）
    def belt_skull_fn(bm):
        # 骨盔环
        add_ring_loft(bm, [
            (0, 0.01, 1.50, 0.55, 0.38),
            (0, 0.01, 1.60, 0.56, 0.39),
        ], segs=28, jag=0.05, seed=701)
        # 正面恶魔颅骨扣（象牙色风化骨）
        c = Vector((0, -0.41, 1.55))
        add_oval(bm, c, (0.16, 0.12, 0.17), segs=14, rings_n=8, jag=0.06)
        add_oval(bm, c + Vector((0, -0.02, -0.13)), (0.10, 0.08, 0.07), segs=10, rings_n=4)
        for sx in (-1, 1):
            # 小弯角
            add_polyline_tube(bm, [c + Vector((0.12 * sx, 0.0, 0.10)), c + Vector((0.24 * sx, 0.02, 0.24)), c + Vector((0.28 * sx, 0.06, 0.34))], [0.045, 0.028, 0.006], 8)
        # 下排尖牙
        for tx in (-0.06, -0.02, 0.02, 0.06):
            add_polyline_tube(bm, [c + Vector((tx, -0.09, -0.13)), c + Vector((tx, -0.10, -0.20))], [0.016, 0.004], 6)
    part("beltSkull", lambda co: vary(bone, co, 0.18, 12, 9, lo=bone_dk, hi=bone_tip), belt_skull_fn, "Hips", smooth=True)

    def socket_fn(bm):
        c = Vector((0, -0.41, 1.55))
        for sx in (-1, 1):
            add_oval(bm, c + Vector((0.06 * sx, -0.10, 0.03)), (0.035, 0.025, 0.038), segs=8, rings_n=4)
    part("skullSockets", lambda co: armor_dk, socket_fn, "Hips", smooth=True)

    # 14) 战裙四片（前、左、右、后；各自硬绑对应单片裙骨，腰带重叠处不露缝）
    def make_skirt_panel(bm, anchor_c, out_dir, width_top, width_bot, height, folds_seed):
        c0 = Vector(anchor_c)
        od = Vector(out_dir).normalized()
        side = Vector((-od.y, od.x, 0)).normalized()
        rows = []
        for r_i in range(9):
            t = r_i / 8.0
            zc = -t * height
            w = width_top + (width_bot - width_top) * t
            flare = 0.06 + 0.14 * t
            row = []
            for j in range(7):
                u = (j / 6.0 - 0.5) * 2.0  # -1..1
                fold = math.sin(u * math.pi * 2.5 + folds_seed) * 0.028 * (0.3 + t)
                # 破布下摆锯齿参差
                z_jag = 0.0
                if r_i == 8:
                    z_jag = -0.12 * ((j * 7 + folds_seed) % 3) / 2.0 + 0.05 * (j % 2)
                p = c0 + side * (u * w) + od * (flare + fold) + Vector((0, 0, zc + z_jag))
                row.append((p.x, p.y, p.z))
            rows.append(row)
        add_sheet_cur(bm, rows, thick=od * 0.036)

    def add_sheet_cur(bm, rows, thick):
        # add_sheet 接受任意向量 thick
        add_sheet(bm, rows, thick=tuple(thick))

    part("skirtF", p_cloth, lambda bm: make_skirt_panel(bm, (0, -0.35, 1.50), (0, -1, 0), 0.22, 0.27, 0.72, 1), "SkirtF", smooth=True)
    part("skirtL", p_cloth, lambda bm: make_skirt_panel(bm, (-0.46, -0.02, 1.50), (-1, 0, 0), 0.20, 0.26, 0.68, 2), "SkirtL", smooth=True)
    part("skirtR", p_cloth, lambda bm: make_skirt_panel(bm, (0.46, -0.02, 1.50), (1, 0, 0), 0.20, 0.26, 0.68, 3), "SkirtR", smooth=True)
    part("skirtB", p_cloth, lambda bm: make_skirt_panel(bm, (0, 0.35, 1.50), (0, 1, 0), 0.24, 0.30, 0.62, 4), "SkirtB", smooth=True)

    # 15) 背后巨幅破潮披风（一整片双层厚布，多道纵向褶皱 + 下摆破碎尖角，硬绑 Cape 骨，顶端掖在肩甲里不露缝）
    def cape_fn(bm):
        rows = []
        for r_i in range(12):
            t = r_i / 11.0  # 0 顶 -> 1 下摆
            zc = 2.62 - t * 1.86
            halfw = 0.58 + 0.52 * t
            ybase = 0.32 + 0.36 * (t ** 1.2)
            row = []
            for j in range(13):
                u = (j / 12.0 - 0.5) * 2.0
                fold = math.sin(u * math.pi * 4.5 + t * 2.2) * (0.05 + 0.12 * t) + 0.04 * math.sin(u * math.pi * 2.0 - t * 3.0)
                z_jag = 0.0
                if r_i == 11:
                    z_jag = -0.28 * abs(math.sin(u * math.pi * 4.0)) - 0.08 * ((j * 5) % 3)
                row.append((u * halfw, ybase + fold, zc + z_jag))
            rows.append(row)
        add_sheet(bm, rows, thick=(0, 0.04, 0))
    part("cape", p_cloth, cape_fn, "Cape", smooth=True)

    # 16) 血海巨刃「断潮」——与 Weapon 骨 100% 硬绑！掌心在 PALM_R，刀轴沿 BLADE_DIR0
    BD = BLADE_DIR0
    U = Vector((1, 0, 0))
    V = BD.cross(U).normalized()  # 刀厚度方向

    def blade_point(t_len, lat, thick):
        # G0 护手中心沿刀轴起算；t_len 沿 BD，lat 沿 U（宽度），thick 沿 V（厚度）
        G0 = PALM_R + BD * 0.32
        return G0 + BD * t_len + U * lat + V * thick

    def p_blade(co):
        # 把顶点反投影到刀轴坐标求血纹与刃口色
        G0 = PALM_R + BD * 0.32
        rel = co - G0
        along = rel.dot(BD)
        lat = rel.dot(U)
        thick = rel.dot(V)
        # 宽面内侧 / 刃口判断：用距中线的水平距离近似（面法向受截面影响，lat 很直观）
        # 血槽：lat 中间 0.03 宽 + 沿长度的断续赤红符文带
        rune = math.sin(along * 26.0) * math.cos(along * 9.0)
        if abs(lat) < 0.036 and along < 2.1 and along > 0.12 and rune > -0.2:
            return blade_rune
        # 刀背暗、刃口亮：截面里 |lat| 大的顶点在两侧刃尖，靠近刃尖的颜色更亮
        if abs(lat) > 0.155:
            return mixc(blade_edge, blade_rune, clamp(0.15 + 0.25 * math.sin(along * 18.0)))
        n = nb(co, 8, 77)
        return mixc(blade_dk, blade_mid, clamp(0.35 + 0.55 * n + abs(thick) * 2.0))

    def hilt_fn(bm):
        # 刀柄缠绳
        add_polyline_tube(bm, [
            tuple(blade_point(-0.42, 0, 0)),
            tuple(blade_point(-0.06, 0, 0)),
            tuple(blade_point(0.28, 0, 0)),
        ], [0.075, 0.078, 0.082], 12, wobble=0.02)
        # 柄首魔骨锤（暗铁底 + 骨尖刺）
        add_rock(bm, tuple(blade_point(-0.47, 0, 0)), (0.12, 0.12, 0.14), seed=801, segs=12, rings_n=7, jag=0.18)
        # 护手弯月黑铁双角（左右上挑弧形，乌铁带暗红镶边）
        for sx in (-1, 1):
            q0 = blade_point(0.0, 0, 0)
            q1 = blade_point(0.05, 0.28 * sx, 0)
            q2 = blade_point(0.17, 0.52 * sx, 0)
            q3 = blade_point(0.32, 0.64 * sx, 0)
            add_polyline_tube(bm, [tuple(q0), tuple(q1), tuple(q2), tuple(q3)], [0.105, 0.082, 0.052, 0.012], 12, wobble=0.04)
    part("swordHilt", lambda co: vary(armor_dk, co, 0.35, 14, 4, lo=lin("#0f0e13"), hi=armor_lt), hilt_fn, "Weapon", smooth=True)

    def guard_gem_fn(bm):
        # 护手中央血色魔晶球
        add_oval(bm, tuple(blade_point(0.02, 0, 0)), (0.10, 0.10, 0.10), segs=14, rings_n=8, jag=0.05)
    part("guardGem", lambda co: mixc(vein_red, ember, 0.45), guard_gem_fn, "Weapon", smooth=True)

    def sword_fn(bm):
        # 六面菱形宽刃（深铁血红，非粉红）
        rings = []
        nsec = 26
        for i in range(nsec):
            t = i / (nsec - 1)
            along = 0.06 + t * 2.46
            taper = (1.0 - (t ** 5.0)) if t < 0.82 else (1.0 - ((t - 0.82) / 0.18) ** 1.25) * (1.0 - 0.82 ** 5.0)
            base_w = 0.185 + 0.025 * math.sin(t * math.pi)
            w_left = base_w * max(0.004, taper)
            w_right = base_w * max(0.004, taper)
            for notch_t in (0.24, 0.38, 0.53, 0.68):
                if abs(t - notch_t) < 0.022:
                    w_left *= 0.72
            th = 0.048 * (1.0 - 0.75 * t) + 0.006
            prof = [
                (-w_left, 0.0),
                (-w_left * 0.48, th * 0.85),
                (0.0, th),
                (w_right * 0.48, th * 0.85),
                (w_right, 0.0),
                (w_right * 0.48, -th * 0.85),
                (0.0, -th),
                (-w_left * 0.48, -th * 0.85),
            ]
            rings.append([blade_point(along, lat, tv) for lat, tv in prof])
        from kit import loft as _loft
        _loft(bm, rings, cap_start=True, cap_end=True)

        # 刀身中脊两侧血槽细棱（暗红，不粉）
        for sx in (-1, 1):
            add_polyline_tube(bm, [
                tuple(blade_point(0.12, 0.045 * sx, 0.053)),
                tuple(blade_point(1.1, 0.042 * sx, 0.04)),
                tuple(blade_point(2.05, 0.03 * sx, 0.022)),
            ], [0.014, 0.013, 0.006], 6, wobble=0.03)

    part("greatsword", p_blade, sword_fn, "Weapon", smooth=False)

    return A, part_binds


# ---------------------------------------------------------------------------
# 动作烘焙（30fps；每帧显式重置全部骨骼并逐骨写四元数+位移键，杜绝跨动作残留）
# ---------------------------------------------------------------------------
def begin_frame(arm, f):
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = Vector((0, 0, 0))
        pb.keyframe_insert(data_path="rotation_quaternion", frame=f)
        pb.keyframe_insert(data_path="location", frame=f)
    bpy.context.view_layer.update()


def root_offset(arm, f, off):
    pb = arm.pose.bones["Root"]
    bpy.context.view_layer.update()
    M = pb.matrix.copy()
    M.translation = Vector(off) + Vector((0, 0, 0.04))
    pb.matrix = M
    bpy.context.view_layer.update()
    pb.keyframe_insert(data_path="location", frame=f)
    pb.keyframe_insert(data_path="rotation_quaternion", frame=f)


def aim(arm, name, f, vec):
    pb = arm.pose.bones.get(name)
    if not pb:
        return
    pb.rotation_mode = "QUATERNION"
    bpy.context.view_layer.update()
    M = pb.matrix.copy()
    pos = M.to_translation()
    cur_y = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    tgt = Vector(vec).normalized()
    q = cur_y.rotation_difference(tgt)
    new_m = (q.to_matrix().to_4x4() @ M)
    new_m.translation = pos
    pb.matrix = new_m
    bpy.context.view_layer.update()
    pb.keyframe_insert(data_path="rotation_quaternion", frame=f)
    pb.keyframe_insert(data_path="location", frame=f)


def pose_core(arm, f, root_off=(0, 0, 0), hips=(0, 0, 1), spine=(0, -0.08, 1), chest=(0, -0.1, 1), neck=(0, -0.12, 1), head=(0, -0.15, 1)):
    root_offset(arm, f, root_off)
    aim(arm, "Hips", f, hips)
    aim(arm, "Spine", f, spine)
    aim(arm, "Chest", f, chest)
    aim(arm, "Neck", f, neck)
    aim(arm, "Head", f, head)


def pose_arm(arm, f, tag, ua, fa, ha=(0, -0.8, -0.5), wdir=None):
    aim(arm, f"UpperArm.{tag}", f, ua)
    aim(arm, f"Forearm.{tag}", f, fa)
    aim(arm, f"Hand.{tag}", f, ha)
    if wdir is not None:
        aim(arm, "Weapon", f, wdir)


def pose_leg(arm, f, tag, thigh, shin, foot=(0, -0.92, -0.3)):
    aim(arm, f"Leg.{tag}", f, thigh)
    aim(arm, f"Shin.{tag}", f, shin)
    aim(arm, f"Foot.{tag}", f, foot)


def pose_cloth(arm, f, cape=(0, 0.28, -1), sf=(0, -0.12, -1), sl=(-0.08, 0, -1), sr=(0.08, 0, -1), sb=(0, 0.12, -1)):
    aim(arm, "Cape", f, cape)
    aim(arm, "SkirtF", f, sf)
    aim(arm, "SkirtL", f, sl)
    aim(arm, "SkirtR", f, sr)
    aim(arm, "SkirtB", f, sb)


def build_actions(arm):
    # 1) Idle（72 帧 2.4s 循环）：沉肩压迫呼吸，右手巨刃斜向上指，左手微张垂在身侧
    def idle():
        keys = [
            (1, 0.0), (19, 1.0), (37, 0.0), (55, -0.8), (73, 0.0),
        ]
        for f, b in keys:
            begin_frame(arm, f)
            pose_core(arm, f, (0, 0, 0.02 * b), hips=(0.01 * b, 0, 1), spine=(0.02 * b, -0.10 - 0.015 * b, 1),
                      chest=(-0.02 * b, -0.12 - 0.02 * b, 1), neck=(0, -0.12, 1), head=(0.04 * b, -0.20, 1))
            pose_arm(arm, f, "R", (0.34, -0.18, -0.92), (0.06, -0.66, -0.72), (0, -0.55, -0.8), wdir=(-0.06, -0.62 + 0.03 * b, 0.78))
            pose_arm(arm, f, "L", (-0.36, -0.12, -0.92), (-0.12, -0.52 - 0.03 * b, -0.82), (-0.1, -0.5, -0.8))
            pose_leg(arm, f, "L", (-0.08, -0.12, -1), (0.02, 0.12, -1))
            pose_leg(arm, f, "R", (0.08, 0.08, -1), (-0.02, 0.10, -1))
            pose_cloth(arm, f, cape=(0, 0.28 + 0.02 * b, -1), sf=(0, -0.12 - 0.02 * b, -1), sb=(0, 0.14, -1))

    # 2) Walk（42 帧 1.4s 循环原地踏步，引擎位移驱动；大步沉重有威压）
    def walk():
        keys = [(1, 1.0), (11, 0.0), (21, -1.0), (32, 0.0), (43, 1.0)]
        for f, a in keys:
            bob = -0.035 * (1 - abs(a))
            begin_frame(arm, f)
            pose_core(arm, f, (0, 0, 0.04 + bob), hips=(0.03 * a, 0, 1), spine=(0.02 * a, -0.16, 1), chest=(-0.03 * a, -0.18, 1), head=(0, -0.12, 1))
            pose_arm(arm, f, "R", (0.30, -0.10 - 0.14 * a, -0.94), (0.05, -0.62, -0.78), wdir=(-0.05, -0.60, 0.80))
            pose_arm(arm, f, "L", (-0.34, -0.18 + 0.30 * a, -0.92), (-0.10, -0.50 + 0.18 * a, -0.85))
            pose_leg(arm, f, "L", (-0.04, -0.42 * a - 0.05, -1), (0.0, 0.16 - 0.15 * a, -1), (0, -0.92, -0.22))
            pose_leg(arm, f, "R", (0.04, 0.42 * a - 0.05, -1), (0.0, 0.16 + 0.15 * a, -1), (0, -0.92, -0.22))
            pose_cloth(arm, f, cape=(0, 0.36 + 0.05 * abs(a), -1), sf=(0, -0.20 - 0.10 * a, -1), sb=(0, 0.22, -1))

    # 3) Attack（28 帧 0.933s，第 16 帧 0.533s 命中对齐 RIG_ATTACK.hit）——高举过顶大力劈砍
    def attack():
        # (f, reach(前压量), lift(举臂高度), sword_dir)
        seq = [
            (1, 0.0, 0.2, (-0.08, -0.62, 0.78)),
            (9, -0.3, 1.0, (-0.15, 0.25, 0.96)),     # 蓄力刀举到背后上方
            (12, -0.32, 1.08, (-0.12, 0.35, 0.93)),  # 顶点顿帧
            (16, 1.0, -0.4, (0.08, -0.90, -0.42)),   # 第 16 帧劈向前方湿石面（刀尖恰切地不埋地）
            (20, 0.92, -0.55, (0.08, -0.92, -0.38)),
            (28, 0.0, 0.2, (-0.08, -0.62, 0.78)),
        ]
        for f, reach, lift, wd in seq:
            begin_frame(arm, f)
            fwd = max(0.0, reach)
            back = max(0.0, -reach)
            root_off = (0, -0.36 * fwd + 0.12 * back, -0.08 * fwd)
            pose_core(arm, f, root_off, hips=(0, -0.1 * fwd, 1),
                      spine=(0, -0.12 - 0.38 * fwd + 0.18 * back, 1),
                      chest=(0, -0.15 - 0.36 * fwd + 0.2 * back, 1), head=(0, -0.25, 1))
            # 右手：蓄力向上后方抬起，出手猛挥到前下方
            ua = (0.30 - 0.1 * fwd, -0.25 - 0.85 * fwd + 0.85 * lift, -0.45 + 0.85 * max(0.0, lift) - 0.25 * fwd)
            fa = (0.05, -0.85 - 0.1 * fwd, -0.1 - 0.75 * fwd + 0.5 * max(0.0, lift - 0.6))
            ha = (0, -0.95, -0.25)
            pose_arm(arm, f, "R", ua, fa, ha, wdir=wd)
            pose_arm(arm, f, "L", (-0.42, -0.3 - 0.6 * fwd, -0.8 + 0.3 * fwd), (-0.2, -0.6, -0.7))
            pose_leg(arm, f, "L", (-0.1, -0.35 * fwd - 0.05, -1), (0.05, 0.22 * fwd + 0.1, -1))
            pose_leg(arm, f, "R", (0.1, 0.3 * fwd + 0.12, -1), (0.0, 0.2 * fwd + 0.12, -1))
            pose_cloth(arm, f, cape=(0, 0.3 - 0.3 * fwd + 0.2 * back, -1), sf=(0, -0.15 - 0.3 * fwd, -1))

    # 4) Combo2（34 帧 1.13s，第 18 帧 0.6s 横挥大扫）——右到左大范围 100° 扇形横扫
    def combo2():
        seq = [
            (1, -0.15, (-0.2, -0.62, 0.76)),         # 起手
            (9, -0.45, (0.88, 0.28, 0.35)),          # 刀横拉到持剑侧后方蓄力（x>0 后侧）
            (13, -0.5, (0.94, 0.22, 0.26)),          # 蓄力顿点
            (18, 0.55, (-0.96, -0.25, -0.05)),       # 第 18 帧横扫过身体正前方到另一侧（x<0）
            (22, 0.7, (-0.96, -0.18, -0.04)),        # 扫过惯性延伸
            (34, 0.0, (-0.1, -0.62, 0.78)),
        ]
        for f, twist, wd in seq:
            begin_frame(arm, f)
            hit_t = max(0.0, twist)
            prep = max(0.0, -twist)
            pose_core(arm, f, (-0.12 * twist, -0.22 * hit_t, -0.06 * hit_t),
                      hips=(0.15 * twist, 0, 1),
                      spine=(0.35 * twist, -0.18, 1),
                      chest=(0.32 * twist, -0.2, 1), head=(-0.3 * twist, -0.12, 1))
            # 手臂向右后(蓄力)到向左前(横扫)甩出
            ua = (0.65 - 1.55 * hit_t, -0.25 - 0.85 * hit_t + 0.15 * prep, -0.15 - 0.25 * hit_t)
            fa = (-0.3 + 0.4 * twist, -0.9, -0.12)
            pose_arm(arm, f, "R", ua, fa, (0, -0.95, 0), wdir=wd)
            pose_arm(arm, f, "L", (-0.5 - 0.2 * prep, -0.35 + 0.3 * hit_t, -0.8), (-0.1, -0.7, -0.6))
            pose_leg(arm, f, "L", (-0.15, -0.18, -1), (0.0, 0.18, -1))
            pose_leg(arm, f, "R", (0.15, 0.1, -1), (0.0, 0.2, -1))
            pose_cloth(arm, f, cape=(-0.15 * twist, 0.35, -1), sf=(-0.1 * twist, -0.18, -1))

    # 5) Slam（48 帧 1.6s，第 30 帧 1.0s 砸地潮震）——双手把巨刃抡过头顶猛砸地面，身体深蹲下压
    def slam():
        seq = [
            (1, 0.0), (14, 0.65), (24, 1.0), (28, 1.05), (30, -1.0), (38, -0.95), (48, 0.0),
        ]
        for f, k in seq:
            begin_frame(arm, f)
            if k >= 0:
                # 蓄力：刀举高、身微仰、重心上提再下蹲蓄爆
                wd = (-0.05, 0.32 + 0.1 * k, 0.92) if k > 0.2 else (-0.08, -0.4, 0.9)
                ua_r = (0.22, -0.4 - 0.45 * k, -0.2 + 1.1 * k)
                ua_l = (-0.25, -0.4 - 0.45 * k, -0.2 + 1.05 * k)
                fa = (0.0, -0.85, 0.25)
                pose_core(arm, f, (0, 0.06 * k, 0.14 * math.sin(k * math.pi) - 0.06 * k),
                          hips=(0, 0.1 * k, 1), spine=(0, -0.15 - 0.1 * k, 1), chest=(0, -0.18 - 0.08 * k, 1), head=(0, 0.05, 1))
                pose_arm(arm, f, "R", ua_r, fa, (0, -0.5, 0.85), wdir=wd)
                pose_arm(arm, f, "L", ua_l, fa, (0, -0.5, 0.85), None)
            else:
                # 砸下冲击帧与余势：刀锋斜向前下切进石面（不埋入地下）
                impact = 1.0 if k < -0.98 else 0.92
                wd = (0.05, -0.88, -0.46)
                ua_r = (0.22, -0.90, -0.35)
                ua_l = (-0.20, -0.90, -0.35)
                fa = (0.0, -0.92, -0.35)
                pose_core(arm, f, (0, -0.32 * impact, -0.32 * impact),
                          hips=(0, -0.35 * impact, 1), spine=(0, -0.62 * impact, 1), chest=(0, -0.65 * impact, 1), head=(0, -0.45, 1))
                pose_arm(arm, f, "R", ua_r, fa, (0, -0.95, -0.2), wdir=wd)
                pose_arm(arm, f, "L", ua_l, fa, (0, -0.95, -0.2), None)
            # 深蹲屈膝腿姿：蓄力微蹲、冲击大蹲
            crouch = (0.25 + 0.25 * k) if k >= 0 else 0.85
            pose_leg(arm, f, "L", (-0.16, -0.75 * crouch, -1), (0.05, 0.85 * crouch, -1), (0, -0.95, -0.12))
            pose_leg(arm, f, "R", (0.16, -0.75 * crouch, -1), (-0.05, 0.85 * crouch, -1), (0, -0.95, -0.12))
            pose_cloth(arm, f, cape=(0, 0.25 + 0.2 * max(0, k), -1), sf=(0, -0.35 * crouch, -1), sl=(-0.2, 0, -1), sr=(0.2, 0, -1))

    # 6) TideLash（40 帧 1.33s，第 16 帧 0.53s 左手放潮索）——左手前推亮掌、右手横刀身后戒备
    def tide_lash():
        seq = [
            (1, 0.0), (8, 0.7), (16, 1.0), (28, 1.0), (34, 0.3), (40, 0.0),
        ]
        for f, t in seq:
            begin_frame(arm, f)
            pose_core(arm, f, (0, -0.18 * t, 0), hips=(-0.08 * t, 0, 1), spine=(0.14 * t, -0.16 * t, 1),
                      chest=(0.18 * t, -0.2 * t, 1), head=(-0.1 * t, -0.12, 1))
            # 左手（骨名 .L，x 负侧）前伸亮掌（掌心朝前）
            ua_l = (-0.45 + 0.15 * t, -0.25 - 0.8 * t, -0.75 + 0.68 * t)
            fa_l = (-0.08, -0.55 - 0.45 * t, -0.7 + 0.65 * t)
            pose_arm(arm, f, "L", ua_l, fa_l, (0, -0.95, 0.05 * t), None)
            # 右手横刀拉到身体右后侧（防反扑）
            pose_arm(arm, f, "R", (0.55, 0.2 + 0.1 * t, -0.75), (0.2, -0.5, -0.8), wdir=(0.4, -0.2, 0.88))
            pose_leg(arm, f, "L", (-0.1, -0.35 * t, -1), (0.0, 0.25 * t + 0.1, -1))
            pose_leg(arm, f, "R", (0.1, 0.18 * t, -1), (0.0, 0.15, -1))
            pose_cloth(arm, f, cape=(-0.05, 0.35, -1), sf=(0, -0.2, -1))

    # 7) TideSpray（44 帧 1.47s，18~32 帧喷潮窗口）——仰头聚潮后俯身扇形喷吐，头从左向右横扫
    def tide_spray():
        seq = [
            (1, 0.0, 0.0), (14, -1.0, -0.3), (18, -1.0, -0.35), (24, 1.0, 0.6), (31, 1.0, -0.1), (36, 0.0, 0.0), (44, 0.0, 0.0),
        ]
        for f, lean, sweep in seq:
            begin_frame(arm, f)
            # lean<0 蓄力后仰张嘴，lean>0 前倾喷吐，sweep 控制头颈左右扫动
            pose_core(arm, f, (0, -0.22 * max(0, lean), -0.06 * max(0, lean)),
                      hips=(0.1 * sweep, -0.05 * lean, 1),
                      spine=(0.25 * sweep, -0.08 - 0.34 * max(0, lean) + 0.2 * max(0, -lean), 1),
                      chest=(0.3 * sweep, -0.1 - 0.38 * max(0, lean) + 0.26 * max(0, -lean), 1),
                      neck=(0.35 * sweep, -0.15 - 0.35 * max(0, lean), 1),
                      head=(0.5 * sweep, -0.38 * max(0, lean) + 0.55 * max(0, -lean), 1))
            pose_arm(arm, f, "R", (0.62, -0.3 + 0.1 * lean, -0.72), (0.3, -0.55, -0.7), wdir=(0.55, -0.25, 0.8))
            pose_arm(arm, f, "L", (-0.62, -0.35 - 0.2 * max(0, lean), -0.65), (-0.3, -0.65, -0.6))
            pose_leg(arm, f, "L", (-0.12, -0.2, -1), (0.0, 0.15, -1))
            pose_leg(arm, f, "R", (0.12, 0.1, -1), (0.0, 0.15, -1))
            pose_cloth(arm, f, cape=(0, 0.4 + 0.15 * max(0, lean), -1), sf=(0, -0.18, -1))

    # 8) Charge（38 帧 1.27s，14~24 帧突进窗口）——压低重心、刀锋前指破潮突刺
    def charge():
        seq = [
            (1, 0.0), (8, 0.7), (13, 1.0), (15, 1.0), (24, 1.0), (29, 0.55), (38, 0.0),
        ]
        for f, t in seq:
            begin_frame(arm, f)
            pose_core(arm, f, (0, -0.35 * t, -0.34 * t),
                      hips=(0, -0.3 * t, 1), spine=(0, -0.15 - 0.52 * t, 1), chest=(0, -0.18 - 0.5 * t, 1), head=(0, -0.2 - 0.55 * t, 1))
            # 突进时刀直刺正前方（右肩向前送）
            ua_r = (0.30 - 0.05 * t, -0.2 - 0.95 * t, -0.85 + 0.6 * t)
            fa_r = (0.05, -0.5 - 0.5 * t, -0.6 + 0.58 * t)
            pose_arm(arm, f, "R", ua_r, fa_r, (0, -0.95, 0.05), (0.04, -0.98, -0.14 * t + 0.05))
            pose_arm(arm, f, "L", (-0.45, 0.3 * t - 0.1, -0.88), (-0.2, -0.2 + 0.2 * t, -0.9))
            # 冲刺弓步：左腿前蹬、右腿后蹬（在 13~24 帧保持弓步并在突进段交换微动）
            swap = 0.15 * math.sin((f - 14) * 0.6) if t >= 0.95 else 0.0
            pose_leg(arm, f, "L", (-0.08, -0.75 * t - swap, -1), (0.0, 0.85 * t, -1), (0, -0.95, -0.15))
            pose_leg(arm, f, "R", (0.08, 0.55 * t + swap, -1), (0.0, 0.25 * t + 0.15, -1), (0, -0.95, -0.3))
            pose_cloth(arm, f, cape=(0, 0.25 + 0.75 * t, -1), sf=(0, -0.3 - 0.3 * t, -1))

    # 9) Roar（44 帧 1.47s 登场：从血海 -1.6m 升起 → 双臂向两侧张开、仰头怒吼；21 帧升到台面）
    def roar():
        seq = [
            (1, -1.6, 0.0), (16, 0.0, 0.5), (26, 0.0, 1.0), (36, 0.0, 0.85), (44, 0.0, 0.25),
        ]
        for f, zoff, open_t in seq:
            begin_frame(arm, f)
            pose_core(arm, f, (0, 0, zoff), hips=(0, 0.05, 1),
                      spine=(0, -0.05 + 0.22 * open_t, 1), chest=(0, -0.08 + 0.28 * open_t, 1),
                      neck=(0, 0.1 * open_t, 1), head=(0, 0.18 + 0.32 * open_t, 1))
            # 双臂向两侧展开发狠
            pose_arm(arm, f, "R", (0.35 + 0.95 * open_t, -0.2 - 0.25 * open_t, -0.85 + 0.85 * open_t), (0.15, -0.55 - 0.3 * open_t, -0.4), wdir=(0.65 * open_t, -0.45, 0.72))
            pose_arm(arm, f, "L", (-0.35 - 0.8 * open_t, -0.25 - 0.15 * open_t, -0.85 + 0.55 * open_t), (-0.15, -0.65 - 0.2 * open_t, -0.4), (-0.2, -0.8, 0.4))
            pose_leg(arm, f, "L", (-0.16, -0.1, -1), (0.04, 0.14, -1))
            pose_leg(arm, f, "R", (0.16, -0.1, -1), (-0.04, 0.14, -1))
            pose_cloth(arm, f, cape=(0, 0.3 + 0.25 * open_t, -1), sf=(0, -0.25 * open_t, -1), sl=(-0.2 * open_t, 0, -1), sr=(0.2 * open_t, 0, -1))

    # 10) Defeat（66 帧 2.2s 非循环 clamp：踉跄后退 → 单膝跪地刀插地 → 魔躯前倾崩散沉入血海）
    def defeat():
        seq = [
            (1, 0.0, 0.0),     # (f, kneel 0..1, sink_m)
            (12, 0.2, 0.0),
            (28, 1.0, 0.0),
            (40, 1.0, 0.0),
            (66, 1.12, -2.6),
        ]
        for f, k, sink in seq:
            begin_frame(arm, f)
            stag = 0.25 if f <= 12 else 0.0
            kk = min(1, k)
            pose_core(arm, f, (0, 0.22 * stag - 0.15 * kk, -0.86 * kk + sink),
                      hips=(0, -0.28 * kk, 1), spine=(0, -0.3 - 0.58 * kk, 1), chest=(0, -0.32 - 0.55 * kk, 1),
                      neck=(0, -0.25, 1), head=(0, -0.45 - 0.3 * kk, 1))
            # 右手把刀插进前方地面撑着（刀尖近地不悬空）
            pose_arm(arm, f, "R", (0.3, -0.5 - 0.35 * kk, -0.85 + 0.15 * kk), (0.1, -0.8, -0.5), wdir=(0.05, -0.55, -0.83))
            pose_arm(arm, f, "L", (-0.35, -0.2 - 0.3 * k, -0.9), (-0.1, -0.3, -0.9))
            # 左腿前屈膝跪支撑、右腿后跪（膝点近地由 root 下沉 -0.52 表现）
            pose_leg(arm, f, "L", (-0.1, -0.95 * min(1, k), -0.25 - 0.75 * (1 - k)), (0.0, 0.9 * min(1, k) + 0.12, -1))
            pose_leg(arm, f, "R", (0.12, 0.3 * min(1, k), -1), (0.0, 1.15 * min(1, k) + 0.1, -1), (0, -0.95, -0.25))
            pose_cloth(arm, f, cape=(0, 0.5 + 0.3 * k, -1), sf=(0, -0.5, -1), sl=(-0.2, -0.2, -1), sr=(0.2, -0.1, -1))

    return [
        ("Idle", idle),
        ("Walk", walk),
        ("Attack", attack),
        ("Combo2", combo2),
        ("Slam", slam),
        ("TideLash", tide_lash),
        ("TideSpray", tide_spray),
        ("Charge", charge),
        ("Roar", roar),
        ("Defeat", defeat),
    ]


def main():
    clear_scene()
    bpy.context.scene.render.fps = 30
    bpy.context.scene.render.fps_base = 1.0
    A, part_binds = build_lord_mesh()

    # 先建一次临时 armature 供 action fn 使用（bind_parts_and_export 内部会建正式 arm_obj，需共用同一个！）
    arm_obj = make_armature("BloodseaLordRig", make_bones_spec())
    for obj, bspec in part_binds:
        prefer = (lambda co, r, b=bspec: lock_bone(r, b)) if isinstance(bspec, str) else bspec
        bind_manual(obj, arm_obj, prefer)
    mesh = A.join("BloodseaLord")
    for m in list(mesh.modifiers):
        mesh.modifiers.remove(m)
    mesh.parent = arm_obj
    mesh.matrix_parent_inverse = Matrix.Identity(4)
    mod = mesh.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj

    from legionkit import finish_export
    acts = []
    for name, fn in build_actions(arm_obj):
        # bind 需要的 armature 全局变量（build_bloodsea 风格本脚本自包含，直接闭包传 arm）
        acts.append(anim_action(arm_obj, name, fn))

    out = os.path.join(MODELS, "bloodseaLord.glb")
    if os.environ.get("LEGION_OUT_DIR"):
        out = os.path.join(os.environ["LEGION_OUT_DIR"], "bloodseaLord.glb")
    finish_export(mesh, arm_obj, acts, out)

    # 统计每个动作覆盖骨数与总三角面
    print("LORD_STATS verts=", len(mesh.data.vertices), "polys=", len(mesh.data.polygons), "actions=", [a.name for a in acts])

    if not os.environ.get("LORD_NO_RENDER"):
        pdir = os.path.join(PREVIEWS, "bloodseaLord")
        os.makedirs(pdir, exist_ok=True)
        for fn in os.listdir(pdir):
            if fn.endswith(".png"):
                os.remove(os.path.join(pdir, fn))
        shots = [
            ("01_idle_3q", (4.6, -6.4, 2.6), (0, -0.2, 1.95), "Idle", 12),
            ("02_front", (0, -7.8, 2.3), (0, -0.2, 2.0), "Idle", 1),
            ("03_back_cape", (3.6, 6.6, 2.7), (0, 0.2, 1.9), "Idle", 20),
            ("04_walk", (5.4, -6.0, 2.5), (0, 0, 1.8), "Walk", 11),
            ("05_attack_windup", (5.2, -6.6, 2.8), (0, -0.3, 2.1), "Attack", 9),
            ("06_attack_hit", (5.8, -7.0, 2.4), (0, -0.8, 1.6), "Attack", 16),
            ("07_combo2_sweep", (-5.5, -7.2, 2.6), (0, -0.6, 1.8), "Combo2", 18),
            ("08_slam_windup", (5.6, -6.8, 2.8), (0, -0.3, 2.2), "Slam", 20),
            ("09_slam_impact", (5.8, -6.8, 2.2), (0, -0.8, 1.3), "Slam", 30),
            ("10_tide_lash", (5.4, -6.6, 2.5), (0, -0.4, 1.8), "TideLash", 16),
            ("11_tide_spray", (5.6, -7.0, 2.6), (0, -0.6, 2.1), "TideSpray", 24),
            ("12_charge", (5.4, -6.8, 2.4), (0, -0.4, 1.7), "Charge", 18),
            ("13_roar", (5.2, -6.8, 2.8), (0, 0, 2.1), "Roar", 24),
            ("14_defeat", (5.2, -6.6, 2.0), (0, -0.2, 1.0), "Defeat", 32),
        ]
        render_shots(mesh, arm_obj, pdir, shots, res=(680, 840))


if __name__ == "__main__":
    main()
