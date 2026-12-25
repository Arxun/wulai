"""第九程《抉择》门前「双局定命」两只终极 Boss Blender 自建骨骼模型。

1) thresholdSovereign「阈主」：两扇斑驳旧石门板拼成的躯干 + 胸口青铜大门环 + 半掩旧门扉黑洞头 +
   背后门框探出苍白长爪 + 右手锈铁门闩巨杖（硬绑 Weapon 子骨，掌心底座不脱手）。
2) thunderAvatar「镇隙雷相」：8m 白玉重甲无面巨神（面中竖直金裂纹、山形玉冠）+
   背悬金边白玉光轮与六枚玉笏扇屏 + 左手悬浮雷印 + 右手三尖白玉雷矛（硬绑 Weapon 子骨）。

动作 10 段（30fps）：Idle / Walk / Attack / Combo2 / Slam / TideLash / TideSpray / Charge / Roar / Defeat
全部与 monsterRig.js ANIM_ONCE_CLIPS 对齐，模型含 COLOR_0 顶点色、蒙皮与皮肤色。

用法：
  "$HOME/Applications/Blender.app/Contents/MacOS/Blender" -b -P tools/monsters/build_ch9_bosses.py
环境变量 BOSS_NO_RENDER=1 跳过预览渲染。
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import bind_manual, clear_scene, make_armature  # noqa: E402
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
    noise_at,
    render_shots,
    vary,
)

MODELS = os.path.join(os.path.dirname(os.path.dirname(ROOT)), "public", "models", "monsters")
PREVIEW_ROOT = os.path.join(ROOT, "ch9_boss_preview")


# ---------------------------------------------------------------------------
# 通用造型小工具
# ---------------------------------------------------------------------------
def torus_bmesh(bm, center, R, r, n=32, m=10, rot=(0, 0, 0)):
    """纯 bmesh 闭合圆环（默认环面在 XY 平面，法向 +Z），经 Matrix 旋转平移。"""
    from mathutils import Euler
    M = Euler(rot, 'XYZ').to_matrix()
    c = Vector(center)
    rings = []
    for i in range(n):
        a = (i / n) * math.pi * 2
        ring = []
        for j in range(m):
            b = (j / m) * math.pi * 2
            px = (R + r * math.cos(b)) * math.cos(a)
            py = (R + r * math.cos(b)) * math.sin(a)
            pz = r * math.sin(b)
            v = c + (M @ Vector((px, py, pz)))
            ring.append(bm.verts.new(v))
        rings.append(ring)
    for i in range(n):
        r1 = rings[i]
        r2 = rings[(i + 1) % n]
        for j in range(m):
            j2 = (j + 1) % m
            bm.faces.new((r1[j], r2[j], r2[j2], r1[j2]))


def lock_bone(ranked, name):
    rest = [(1e6, n) for _, n in ranked if n != name][:2]
    return [(0.001, name)] + rest


def lock_nearest(ranked, names):
    for _d, n in ranked:
        if n in names:
            return lock_bone(ranked, n)
    return lock_bone(ranked, names[0])


def base_humanoid_bones(s=1.0, weapon_tip=(0.0, -1.1, 1.9)):
    """s=1 对应身高约 3.5m；按 s 线性放大骨架（thunderAvatar s≈2.15）。"""
    P = lambda x, y, z: (x * s, y * s, z * s)
    bones = [
        ("Root", P(0, 0, 0.04), P(0, 0, 0.32), None),
        ("Hips", P(0, 0, 1.42), P(0, 0.02, 1.72), "Root"),
        ("Spine", P(0, 0.02, 1.72), P(0, 0, 2.05), "Hips"),
        ("Chest", P(0, 0, 2.05), P(0, -0.02, 2.52), "Spine"),
        ("Neck", P(0, -0.02, 2.52), P(0, -0.05, 2.72), "Chest"),
        ("Head", P(0, -0.05, 2.72), P(0, -0.10, 3.12), "Neck"),
        ("Cape", P(0, 0.28, 2.45), P(0, 0.52, 1.45), "Chest"),
        ("BackFrame", P(0, 0.30, 2.50), P(0, 0.44, 3.25), "Chest"),
        ("SkirtF", P(0, -0.26, 1.45), P(0, -0.32, 0.75), "Hips"),
        ("SkirtB", P(0, 0.26, 1.45), P(0, 0.34, 0.75), "Hips"),
        ("SkirtL", P(-0.32, 0, 1.45), P(-0.38, 0, 0.78), "Hips"),
        ("SkirtR", P(0.32, 0, 1.45), P(0.38, 0, 0.78), "Hips"),
    ]
    for sx, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"UpperArm.{tag}", P(0.80 * sx, 0, 2.44), P(1.06 * sx, -0.05, 1.90), "Chest"),
            (f"Forearm.{tag}", P(1.06 * sx, -0.05, 1.90), P(1.12 * sx, -0.24, 1.36), f"UpperArm.{tag}"),
            (f"Hand.{tag}", P(1.12 * sx, -0.24, 1.36), P(1.13 * sx, -0.38, 1.14), f"Forearm.{tag}"),
            (f"Leg.{tag}", P(0.36 * sx, 0, 1.42), P(0.40 * sx, -0.03, 0.82), "Hips"),
            (f"Shin.{tag}", P(0.40 * sx, -0.03, 0.82), P(0.42 * sx, 0.02, 0.24), f"Leg.{tag}"),
            (f"Foot.{tag}", P(0.42 * sx, 0.02, 0.24), P(0.42 * sx, -0.36, 0.10), f"Shin.{tag}"),
        ]
    wr = Vector(P(1.12, -0.32, 1.28))
    wt = wr + Vector(weapon_tip)
    bones.append(("Weapon", tuple(wr), tuple(wt), "Hand.R"))
    return bones


def make_body_prefer(s, weapon_name="Weapon"):
    def prefer(co, ranked):
        x, y, z = co.x / s, co.y / s, co.z / s
        # 武器骨附近由外部硬锁；这里优先身体部位
        if z > 2.76 and abs(x) < 0.42:
            return lock_bone(ranked, "Head")
        if 2.56 <= z <= 2.76 and abs(x) < 0.32:
            return lock_bone(ranked, "Neck")
        if x < -0.72:
            return lock_nearest(ranked, ("Hand.L", "Forearm.L", "UpperArm.L"))
        if x > 0.72:
            return lock_nearest(ranked, ("Hand.R", "Forearm.R", "UpperArm.R"))
        if z < 1.42 and x < -0.15:
            return lock_nearest(ranked, ("Foot.L", "Shin.L", "Leg.L"))
        if z < 1.42 and x > 0.15:
            return lock_nearest(ranked, ("Foot.R", "Shin.R", "Leg.R"))
        if z >= 2.10:
            return lock_bone(ranked, "Chest")
        if z >= 1.72:
            return lock_bone(ranked, "Spine")
        return lock_bone(ranked, "Hips")
    return prefer


# ---------------------------------------------------------------------------
# 动作库（aim 方向向量法；root_off 抬沉躯体；攻击出伤帧约第 16 帧）
# ---------------------------------------------------------------------------
def root_offset(arm, f, off):
    pb = arm.pose.bones["Root"]
    bpy.context.view_layer.update()
    M = pb.matrix.copy()
    M.translation = Vector(off) + Vector((0, 0, 0.04))
    pb.matrix = M
    bpy.context.view_layer.update()
    pb.keyframe_insert(data_path="location", frame=f)


def aim(arm, name, f, vec):
    pb = arm.pose.bones.get(name)
    if not pb:
        return
    pb.rotation_mode = "QUATERNION"
    bpy.context.view_layer.update()
    M = pb.matrix.copy()
    pos = M.to_translation()
    cur_y = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    q = cur_y.rotation_difference(Vector(vec).normalized())
    new_m = q.to_matrix().to_4x4() @ M
    new_m.translation = pos
    pb.matrix = new_m
    bpy.context.view_layer.update()
    pb.keyframe_insert(data_path="rotation_quaternion", frame=f)


def core(arm, f, root_off=(0, 0, 0), hips=(0, 0, 1), spine=(0, -0.06, 1), chest=(0, -0.1, 1), head=(0, -0.12, 1)):
    root_offset(arm, f, root_off)
    aim(arm, "Hips", f, hips)
    aim(arm, "Spine", f, spine)
    aim(arm, "Chest", f, chest)
    aim(arm, "Neck", f, (0, -0.1, 1))
    aim(arm, "Head", f, head)


def arms(arm, f, lu, lf, ru, rf, rh=(0, -0.8, -0.4), wdir=None):
    aim(arm, "UpperArm.L", f, lu); aim(arm, "Forearm.L", f, lf); aim(arm, "Hand.L", f, (0, -0.85, -0.3))
    aim(arm, "UpperArm.R", f, ru); aim(arm, "Forearm.R", f, rf); aim(arm, "Hand.R", f, rh)
    if wdir is not None:
        aim(arm, "Weapon", f, wdir)


def legs(arm, f, lt=(0, -0.08, -1), ls=(0, 0.05, -1), rt=(0, -0.08, -1), rs=(0, 0.05, -1)):
    aim(arm, "Leg.L", f, lt); aim(arm, "Shin.L", f, ls); aim(arm, "Foot.L", f, (0, -0.94, -0.34))
    aim(arm, "Leg.R", f, rt); aim(arm, "Shin.R", f, rs); aim(arm, "Foot.R", f, (0, -0.94, -0.34))
    aim(arm, "Cape", f, (0, 0.35, -1))
    aim(arm, "SkirtF", f, (0, -0.12, -1)); aim(arm, "SkirtB", f, (0, 0.14, -1))
    aim(arm, "SkirtL", f, (-0.1, 0, -1)); aim(arm, "SkirtR", f, (0.1, 0, -1))
    aim(arm, "BackFrame", f, (0, 0.2, 1))


def build_ten_actions(arm, s=1.0, style="gate"):
    off = lambda x, y, z: (x * s, y * s, z * s)
    # 1 Idle
    def idle():
        for f, k in [(1, 0.0), (19, 1.0), (37, 0.0), (55, -0.8), (73, 0.0)]:
            core(arm, f, root_off=off(0, 0, 0.02 * k))
            arms(arm, f, (-0.5, -0.12, -1), (-0.2, -0.65, -0.75), (0.42 + 0.05 * k, -0.15, -1), (0.12, -0.6, -0.8), wdir=(0.14, 0.14, 0.98))
            legs(arm, f)
    # 2 Walk
    def walk():
        for f, ph in [(1, 0), (7, 1), (13, 0), (19, -1), (25, 0), (31, 1), (37, 0)]:
            core(arm, f, root_off=off(0, 0, 0.04 * abs(ph)))
            arms(arm, f, (-0.5, -0.45 * ph, -0.85), (-0.2, -0.75, -0.55), (0.45, 0.35 * ph, -0.85), (0.12, -0.65, -0.75), wdir=(0.1, -0.5, 0.86))
            legs(arm, f, (0, -0.5 * ph, -1), (0, 0.2 * ph, -1), (0, 0.5 * ph, -1), (0, -0.2 * ph, -1))
    # 3 Attack（单臂门杖/雷矛前刺下劈，16 帧出手）
    def attack():
        keys = [
            (1, (-0.3, 0, 1), (0.4, 0.5, 1), (0.4, 0.9, 0.3), (0.1, -0.2, 1)),
            (8, (-0.2, 0.2, 1), (0.55, 0.75, 1), (0.4, 1.0, 0.55), (0.0, 0.1, 1)),
            (16, (0.1, -0.4, 1), (0.2, -1.0, 0.15), (0.0, -1.0, -0.2), (0.0, -0.98, 0.12)),
            (22, (0, -0.2, 1), (0.15, -0.9, 0.2), (0.05, -1, -0.3), (0.05, -0.95, -0.15)),
            (28, (0, 0, 1), (0.42, -0.15, -1), (0.12, -0.6, -0.8), (0.14, 0.14, 0.98)),
        ]
        for f, ch, ru, rf, wd in keys:
            core(arm, f, root_off=off(0, 0, -0.03 if f == 16 else 0), chest=ch)
            arms(arm, f, (-0.5, -0.15, -1), (-0.2, -0.6, -0.8), ru, rf, wdir=wd)
            legs(arm, f)
    # 4 Combo2（横扫）
    def combo2():
        keys = [
            (1, (0, 0, 1), (-0.4, 0, -1), (0, -1, 0.2)),
            (10, (-0.3, -0.4, 1), (-0.95, 0.2, -0.4), (-0.6, -0.5, 0.5)),
            (18, (0.25, 0.4, 1), (0.95, -0.5, -0.3), (1, -0.35, 0.1)),
            (28, (0, 0, 1), (0.42, -0.15, -1), (0.14, 0.14, 0.98)),
        ]
        for f, ch, ru, wd in keys:
            core(arm, f, chest=ch)
            arms(arm, f, (-0.5, -0.2, -1), (-0.2, -0.6, -0.8), ru, (ru[0] * 0.7, -0.8, 0.1), wdir=wd)
            legs(arm, f)
    # 5 Slam（高举双手/门杖重砸地）
    def slam():
        keys = [
            (1, (0, 0, -1), (0, 0, 1), (0.4, 0.2, -1)),
            (12, (0, -0.3, 1), (-0.2, -0.4, 1), (0.2, -0.2, 1)),
            (20, (0.4, 0.5, 1), (0.0, -0.5, 1.0), (0.5, 0.6, 0.5)),
            (30, (0, 0.6, 1), (0.4, -0.9, -0.2), (0.0, -0.75, -0.65)),
            (40, (0, 0.2, 1), (0.45, -0.2, -1), (0.1, -0.5, 0.86)),
        ]
        # 修正时间顺序
        keys = sorted(keys, key=lambda x: x[0])
        for f, sp, ru, wd in keys:
            core(arm, f, root_off=off(0, 0, -0.12 if f == 30 else 0), spine=sp, chest=(sp[0], sp[1] - 0.15, 1))
            arms(arm, f, (-0.25, -0.6, 0.8 if f == 20 else -0.8), (-0.1, -0.8, 0.8 if f == 20 else -0.4), ru, rf=(ru[0], -0.9, ru[2]), wdir=wd)
            legs(arm, f)
    # 6 TideLash（单臂长伸：雷索/掌阵伸出）
    def tide_lash():
        for f, rf, wd in [(1, (0.1, -0.7, -0.7), (0, -0.6, 0.8)), (12, (0.0, -0.7, 0.8), (0, -0.4, 1)), (18, (0.0, -1.0, 0.05), (0, -1, 0.05)), (28, (0.1, -0.8, -0.4), (0, -0.7, 0.4)), (36, (0.12, -0.6, -0.8), (0.14, 0.14, 0.98))]:
            core(arm, f, chest=(0.1 if f == 18 else 0, -0.2 if f == 18 else -0.05, 1))
            arms(arm, f, (-0.4, -0.2, -1), (-0.2, -0.7, -0.5), (0.25, rf[1], rf[2]), (0.1, rf[1], rf[2]), wdir=wd)
            legs(arm, f)
    # 7 TideSpray（双手前推吐息/召潮）
    def tide_spray():
        for f, sp, ly, ry in [(1, (0, 0.15, 1), -0.4, -0.4), (12, (0, 0.25, 1), -0.5, -0.5), (20, (0, -0.3, 1), -0.85, -0.85), (34, (0, -0.25, 1), -0.8, -0.8), (42, (0, -0.05, 1), -0.4, -0.4)]:
            core(arm, f, spine=sp, chest=sp)
            arms(arm, f, (-0.25, ly, -0.4), (0, -1, -0.1), (0.25, ry, -0.4), (0, -1, -0.1), wdir=(0, -0.95, 0.1))
            legs(arm, f)
    # 8 Charge（冲撞突进）
    def charge():
        for f, offy, pitch in [(1, 0, -0.05), (10, 0.3, 0.35), (16, -1.3, 0.55), (24, -1.4, 0.45), (34, 0, -0.05)]:
            core(arm, f, root_off=off(0, offy, -0.08 if 10 <= f <= 24 else 0), spine=(0, -pitch, 1), chest=(0, -pitch - 0.15, 1))
            arms(arm, f, (-0.6, 0.3, -0.7), (0.3, -0.8, -0.5), (0.0, -1, 0.1), (0.0, -1.0, 0.05), wdir=(0, -1, -0.05))
            legs(arm, f, (0, -0.7, -0.8), (0, 0.3, -1), (0, 0.5, -0.8), (0, 0.3, -1))
    # 9 Roar（登场怒吼 / 技能吟唱张开双臂仰头）
    def roar():
        for f, sp, hd, lx, rx in [(1, (0, 0, 1), (0, -0.1, 1), -0.5, 0.5), (14, (0, 0.25, 1), (0, 0.35, 1), -1.1, 1.1), (28, (0, 0.32, 1), (0, 0.45, 1), -1.2, 1.2), (44, (0, 0.28, 1), (0, 0.38, 1), -1.1, 1.1), (56, (0, 0, 1), (0, -0.12, 1), -0.5, 0.5)]:
            core(arm, f, spine=sp, chest=sp, head=hd)
            arms(arm, f, (lx, -0.35, 0.35), (-0.6, -0.8, 0.7), (rx, -0.35, 0.35), (0.5, -0.7, 0.7), wdir=(0.2, -0.3, 0.95))
            legs(arm, f)
    # 10 Defeat（跪伏倾倒下塌，末帧接近地面）
    def defeat():
        for f, drop, sp, hd in [(1, 0, (0, -0.05, 1), (0, -0.1, 1)), (14, -0.25, (0, 0.2, 1), (0, 0.1, 1)), (32, -0.65, (0, -0.65, 1), (0, -0.5, 1)), (52, -0.88, (0, -0.85, 1), (0, -0.75, 1))]:
            core(arm, f, root_off=off(0, -0.2 * abs(drop), drop * 0.8), hips=(0, -0.6, 1), spine=sp, chest=sp, head=hd)
            arms(arm, f, (-0.5, -0.5, -1), (-0.1, -0.8, -0.9), (0.3, -0.9, -0.7), (0.1, -0.9, -0.7), wdir=(0, -0.9, -0.3))
            aim(arm, "Leg.L", f, (0, -0.4, -0.6)); aim(arm, "Shin.L", f, (0, 0.8, 0.4)); aim(arm, "Foot.L", f, (0, 0.6, 0.6))
            aim(arm, "Leg.R", f, (0.1, 0.2, -1)); aim(arm, "Shin.R", f, (0, 0.1, -1))
            aim(arm, "Cape", f, (0, 0.5, -0.5))
            aim(arm, "SkirtF", f, (0, -0.4, -0.8)); aim(arm, "SkirtB", f, (0, 0.4, -0.6))

    return [
        ("Idle", idle), ("Walk", walk), ("Attack", attack), ("Combo2", combo2), ("Slam", slam),
        ("TideLash", tide_lash), ("TideSpray", tide_spray), ("Charge", charge), ("Roar", roar), ("Defeat", defeat),
    ]


def assemble_and_export(label, A, part_binds, bones_spec, prefer_fn, scale_s, out_path):
    arm_obj = make_armature(label + "Rig", bones_spec)
    for obj, bspec in part_binds:
        pf = None if (bspec is None or bspec == 'SMOOTH') else ((lambda co, r, b=bspec: lock_bone(r, b)) if isinstance(bspec, str) else bspec)
        bind_manual(obj, arm_obj, pf)
    mesh = A.join(label)
    for m in list(mesh.modifiers):
        mesh.modifiers.remove(m)
    mesh.parent = arm_obj
    mesh.matrix_parent_inverse = Matrix.Identity(4)
    mod = mesh.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    bpy.context.view_layer.update()
    acts = [anim_action(arm_obj, name, fn) for name, fn in build_ten_actions(arm_obj, scale_s)]
    finish_export(mesh, arm_obj, acts, out_path)
    print(f"{label}_STATS verts={len(mesh.data.vertices)} polys={len(mesh.data.polygons)} clips={[a.name for a in acts]}", flush=True)
    return mesh, arm_obj


# ---------------------------------------------------------------------------
# Boss 1：阈主（原生高约 3.6m）
# ---------------------------------------------------------------------------
def build_sovereign():
    s = 1.0
    bones = base_humanoid_bones(s, weapon_tip=(0.0, -1.5, 2.2))
    A = Assembly()
    pb = []

    def part(name, paint, fn, bone=None, smooth=True):
        o = A.part(name, paint, fn, smooth=smooth)
        pb.append((o, bone if bone else make_body_prefer(1.0)))
        return o

    stone_dk = lin("#353c3f")
    stone = lin("#566165")
    stone_lt = lin("#768185")
    moss = lin("#354c3c")
    bronze_dk = lin("#4d3e2a")
    bronze = lin("#7d6743")
    cloth_dk = lin("#141720")
    cloth = lin("#222633")
    void_blk = lin("#030307")
    seam_glow = lin("#6e1828")
    bone_white = lin("#b9b6aa")

    def p_stone(co):
        n = noise_at(co, 3.5, 17)
        c = mixc(stone_dk, stone, clamp(0.35 + n * 1.2))
        if n > 0.62:
            c = mixc(c, moss, clamp((n - 0.62) * 2.2))
        c = mixc(c, stone_lt, clamp((n - 0.75) * 1.5) * 0.5)
        return vary(c, co, 0.1, 6, 5)

    # 双扇门扉躯干（左扇门 -X、右扇门 +X，中间留 0.09m 黑缝）
    for sx, sname in ((-1, "doorL"), (1, "doorR")):
        cx = sx * 0.44
        part(f"{sname}_panel", p_stone,
             lambda bm, cx=cx: add_box(bm, (cx, 0, 1.78), (0.84, 0.42, 1.32), bevel=0.03), bone="Chest", smooth=False)
        # 门板上下横梁线脚与铜钉
        for z0 in (1.28, 1.76, 2.28):
            part(f"{sname}_rail_{z0}", lambda c: stone_dk,
                 lambda bm, cx=cx, z0=z0: add_box(bm, (cx, -0.23, z0), (0.8, 0.06, 0.11)), bone="Chest", smooth=False)
        for nx in (-0.24, 0.0, 0.24):
            for nz in (1.42, 2.12):
                px = cx + nx
                part(f"{sname}_stud_{nx}_{nz}", lambda c: bronze_dk,
                     lambda bm, px=px, nz=nz: add_oval(bm, (px, -0.25, nz), (0.05, 0.04, 0.05), segs=8, rings_n=4), bone="Chest")

    # 门缝内黑核（嵌在胸腔内，不溢出外表面）
    part("void_core", seam_glow,
         lambda bm: add_oval(bm, (0, 0.02, 1.85), (0.09, 0.12, 0.48), segs=12, rings_n=8), bone="Chest")
    # 肩门框石横梁（宽肩飞檐感）
    part("lintel_beam", lambda c: stone_dk,
         lambda bm: add_box(bm, (0, 0.02, 2.5), (2.15, 0.58, 0.24), bevel=0.04), bone="Chest", smooth=False)
    part("lintel_cap", lambda c: stone_lt,
         lambda bm: add_box(bm, (0, 0.02, 2.65), (2.28, 0.64, 0.1), bevel=0.03), bone="Chest", smooth=False)
    part("lintel_plaque", lambda c: bronze_dk,
         lambda bm: add_box(bm, (0, -0.29, 2.5), (0.78, 0.07, 0.2)), bone="Chest", smooth=False)
    for sx in (-1, 1):
        part(f"lintel_chain_{sx}", lambda c: bronze_dk,
             lambda bm, sx=sx: add_polyline_tube(bm, [(sx * 0.95, -0.26, 2.46), (sx * 1.02, -0.32, 2.18), (sx * 0.96, -0.3, 1.98)], [0.025, 0.025, 0.025], segs=6), bone="Chest")

    # 胸口大青铜门环与铺首兽头
    part("knocker_plate", lambda c: bronze_dk,
         lambda bm: add_oval(bm, (0.34, -0.28, 1.95), (0.2, 0.08, 0.22), segs=12, rings_n=6), bone="Chest")
    part("knocker_ring", lambda c: bronze,
         lambda bm: torus_bmesh(bm, (0.34, -0.34, 1.74), 0.24, 0.042, rot=(math.pi / 2, 0, 0)), bone="Chest")

    # 背门框与披破黑布（Cape / BackFrame 骨）
    part("back_cloak", lambda c: cloth,
         lambda bm: add_sheet(bm, [
             [(-0.78, 0.32, 2.42), (0, 0.36, 2.48), (0.78, 0.32, 2.42)],
             [(-0.88, 0.44, 1.85), (0, 0.5, 1.9), (0.88, 0.44, 1.85)],
             [(-0.95, 0.54, 1.2), (0, 0.62, 1.25), (0.95, 0.54, 1.2)],
             [(-1.0, 0.62, 0.45), (-0.2, 0.68, 0.38), (0.75, 0.64, 0.52)],
         ], thick=(0, 0.035, 0)), bone="Cape")
    # 背后虚门框（Left/Right 石框 + 上楣）
    for sx in (-1, 1):
        part(f"back_post_{sx}", p_stone,
             lambda bm, sx=sx: add_box(bm, (sx * 0.92, 0.36, 2.85), (0.16, 0.2, 1.15)), bone="BackFrame", smooth=False)
    part("back_top", p_stone,
         lambda bm: add_box(bm, (0, 0.36, 3.42), (2.05, 0.22, 0.18)), bone="BackFrame", smooth=False)
    # 背框内伸出两只苍白长鬼爪（挂 BackFrame 骨，造型醒目）
    for sx, sgn in ((-1, "L"), (1, "R")):
        pts = [(sx * 0.45, 0.38, 2.6), (sx * 1.15, 0.55, 2.95), (sx * 1.38, 0.2, 2.55), (sx * 1.32, -0.05, 2.2)]
        part(f"back_wraith_arm_{sgn}", lambda c: bone_white,
             lambda bm, pts=pts: add_polyline_tube(bm, pts, [0.11, 0.09, 0.07, 0.06], segs=8), bone="BackFrame")
        for k in range(4):
            fpts = [(sx * 1.32, -0.05, 2.2), (sx * (1.28 + (k - 1.5) * 0.07), -0.28, 2.02 - k * 0.02)]
            part(f"back_finger_{sgn}_{k}", lambda c: bone_white,
                 lambda bm, fpts=fpts: add_polyline_tube(bm, fpts, [0.026, 0.012], segs=6), bone="BackFrame")

    # 4 片裙摆破布（Skirt 骨）
    for tag, y0, ry in [("SkirtF", -0.22, -0.3), ("SkirtB", 0.22, 0.3)]:
        part(f"skirt_{tag}", lambda c: cloth_dk if tag == "SkirtF" else cloth,
             lambda bm, y0=y0, ry=ry: add_ring_loft(bm, [(0, y0 * 0.7, 1.44, 0.62, 0.2), (0, y0, 1.0, 0.72, 0.25), (0, ry * 1.3, 0.42, 0.8, 0.3)], segs=8, thickness=0.03),
             bone=tag)
    for sx, tag in ((-1, "SkirtL"), (1, "SkirtR")):
        part(f"skirt_side_{tag}", lambda c: cloth,
             lambda bm, sx=sx: add_box(bm, (sx * 0.66, 0, 0.95), (0.26, 0.52, 0.95)), bone=tag, smooth=False)

    # 半掩旧门扉头（门框 + 纯黑椭圆雾面 + 歪开 0.18rad 的门板半扇）
    part("head_frame_top", lambda c: stone_dk, lambda bm: add_box(bm, (0, -0.04, 3.34), (0.78, 0.5, 0.14)), bone="Head", smooth=False)
    for sx in (-1, 1):
        part(f"head_post_{sx}", lambda c: stone,
             lambda bm, sx=sx: add_box(bm, (sx * 0.34, -0.04, 3.0), (0.12, 0.48, 0.62)), bone="Head", smooth=False)
    part("head_void_face", lambda c: void_blk,
         lambda bm: add_oval(bm, (0, -0.14, 3.02), (0.25, 0.14, 0.3), segs=16, rings_n=10), bone="Head")
    part("head_ajar_door", lambda c: mixc(stone, stone_dk, 0.4),
         lambda bm: add_box(bm, (0.16, -0.26, 3.01), (0.36, 0.06, 0.56), rot=(0, 0, -0.35)), bone="Head", smooth=False)

    # 四肢与手爪、脚
    for sx, tag in ((-1, "L"), (1, "R")):
        part(f"uarm_{tag}", lambda c: cloth,
             lambda bm, sx=sx: add_polyline_tube(bm, [(sx * 0.8, 0, 2.44), (sx * 1.06, -0.05, 1.9)], [0.18, 0.14], segs=10), bone="SMOOTH")
        part(f"farm_{tag}", lambda c: stone_dk,
             lambda bm, sx=sx: add_polyline_tube(bm, [(sx * 1.06, -0.05, 1.9), (sx * 1.12, -0.24, 1.36)], [0.14, 0.11], segs=10), bone="SMOOTH")
        part(f"hand_{tag}", lambda c: bone_white,
             lambda bm, sx=sx: add_oval(bm, (sx * 1.13, -0.32, 1.2), (0.12, 0.16, 0.15), segs=10, rings_n=6), bone=f"Hand.{tag}")
        for k in range(4):
            px = sx * 1.13 + (k - 1.5) * 0.05
            part(f"finger_{tag}_{k}", lambda c: bone_white,
                 lambda bm, px=px, sx=sx: add_polyline_tube(bm, [(px, -0.42, 1.16), (px, -0.52, 1.0 - 0.02 * (k % 2))], [0.022, 0.012], segs=6), bone=f"Hand.{tag}")
        part(f"leg_{tag}", lambda c: cloth_dk,
             lambda bm, sx=sx: add_polyline_tube(bm, [(sx * 0.36, 0, 1.42), (sx * 0.4, -0.03, 0.82)], [0.2, 0.15], segs=10), bone="SMOOTH")
        part(f"shin_{tag}", lambda c: stone_dk,
             lambda bm, sx=sx: add_polyline_tube(bm, [(sx * 0.4, -0.03, 0.82), (sx * 0.42, 0.02, 0.24)], [0.15, 0.11], segs=10), bone="SMOOTH")
        part(f"foot_{tag}", lambda c: stone_dk,
             lambda bm, sx=sx: add_box(bm, (sx * 0.42, -0.1, 0.11), (0.26, 0.48, 0.2)), bone=f"Foot.{tag}", smooth=False)

    # 右手武器：锈铁长门闩/石门巨杵（硬锁 Weapon 骨）
    part("weapon_staff", lambda c: bronze_dk,
         lambda bm: add_polyline_tube(bm, [(1.12, 0.35, 1.02), (1.12, -0.32, 1.28), (1.12, -1.95, 2.12), (1.12, -2.45, 2.42)], [0.07, 0.065, 0.085, 0.09], segs=10), bone="Weapon")
    part("weapon_hammer", lambda c: stone,
         lambda bm: add_box(bm, (1.12, -2.2, 2.25), (0.52, 0.72, 0.36), rot=(-0.65, 0, 0)), bone="Weapon", smooth=False)
    part("weapon_ring", lambda c: bronze,
         lambda bm: torus_bmesh(bm, (1.12, -1.95, 2.12), 0.2, 0.035, rot=(math.pi / 2, 0, 0)), bone="Weapon")

    out = os.path.join(MODELS, "thresholdSovereign.glb")
    mesh, arm = assemble_and_export("ThresholdSovereign", A, pb, bones, make_body_prefer(1.0), 1.0, out)
    return mesh, arm


# ---------------------------------------------------------------------------
# Boss 2：镇隙雷相（原生高 ~7.6m，s=2.15）
# ---------------------------------------------------------------------------
def build_avatar():
    s = 2.15
    P = lambda x, y, z: (x * s, y * s, z * s)
    bones = base_humanoid_bones(s, weapon_tip=(0.0, -1.6, 2.8))
    A = Assembly()
    pb = []

    def part(name, paint, fn, bone=None, smooth=False):
        o = A.part(name, paint, fn, smooth=smooth)
        pb.append((o, bone if bone else make_body_prefer(s)))
        return o

    jade_dk = lin("#8896a6")
    jade = lin("#b8c5d3")
    jade_lt = lin("#dce6f0")
    p_jade = lambda co: vary(mixc(jade, jade_lt, clamp((noise_at(co, 2.2, 31) - 0.3) * 1.4)), co, 0.05, 5, 2)
    gold_dk = lin("#8e6d35")
    gold = lin("#d8b368")
    gold_glow = lin("#f6df9a")
    inner_dk = lin("#6e7888")

    # 躯干玉甲（鎏金腰线、胸前金裂纹）
    part("torso_core", p_jade,
         lambda bm: add_ring_loft(bm, [
             (0, 0, 1.42 * s, 0.62 * s, 0.38 * s), (0, 0, 1.88 * s, 0.78 * s, 0.46 * s), (0, 0, 2.3 * s, 0.84 * s, 0.48 * s), (0, 0, 2.52 * s, 0.72 * s, 0.42 * s),
         ], segs=16), bone="Chest", smooth=True)
    part("waist_gold_belt", lambda c: gold,
         lambda bm: add_ring_loft(bm, [(0, 0, 1.46 * s, 0.66 * s, 0.4 * s), (0, 0, 1.6 * s, 0.67 * s, 0.41 * s)], segs=16), bone="Spine", smooth=True)
    # 胸前金裂纹（竖直分叉三条金线，代表镇隙雷纹）
    for k, dx in enumerate([0.0, -0.16, 0.18]):
        z1 = 2.42 - (0.1 if k else 0)
        part(f"chest_gold_vein_{k}", lambda c: gold_glow,
             lambda bm, dx=dx, z1=z1: add_box(bm, P(dx, -0.47, 2.05), (0.045 * s, 0.03 * s, (z1 - 1.7) * s)), bone="Chest")
    # 双层大护肩（左右云肩外挑）
    for sx, tag in ((-1, "L"), (1, "R")):
        part(f"shoulder_big_{tag}", p_jade,
             lambda bm, sx=sx: add_oval(bm, P(sx * 0.88, 0, 2.48), (0.42 * s, 0.42 * s, 0.26 * s), segs=14, rings_n=7), bone="Chest", smooth=True)
        part(f"shoulder_rim_{tag}", lambda c: gold,
             lambda bm, sx=sx: add_box(bm, P(sx * 1.1, 0, 2.34), (0.16 * s, 0.72 * s, 0.1 * s)), bone="Chest")
        part(f"shoulder_spike_{tag}", lambda c: jade,
             lambda bm, sx=sx: add_box(bm, P(sx * 1.28, 0, 2.52), (0.36 * s, 0.24 * s, 0.2 * s), rot=(0, sx * -0.4, 0)), bone="Chest")

    # 背悬金边白玉大光轮 + 六枚玉笏扇屏（挂在 Cape 骨）
    part("halo_ring_gold", lambda c: gold,
         lambda bm: torus_bmesh(bm, (0, 0.62 * s, 2.62 * s), 0.88 * s, 0.045 * s, n=40, m=8, rot=(math.pi / 2, 0, 0)), bone="Cape", smooth=True)
    part("halo_ring_jade", lambda c: jade_lt,
         lambda bm: torus_bmesh(bm, (0, 0.64 * s, 2.62 * s), 0.76 * s, 0.035 * s, n=36, m=8, rot=(math.pi / 2, 0, 0)), bone="Cape", smooth=True)
    for i in range(6):
        a = i * (math.pi * 2 / 6.0) + 0.26
        rx = math.sin(a) * 0.95 * s
        rz = 2.62 * s + math.cos(a) * 0.95 * s
        part(f"back_jade_tablet_{i}", p_jade,
             lambda bm, rx=rx, rz=rz, a=a: add_box(bm, (rx, 0.70 * s, rz), (0.2 * s, 0.06 * s, 0.62 * s), rot=(0, a, 0)), bone="Cape")
        part(f"back_jade_tablet_cap_{i}", lambda c: gold,
             lambda bm, rx=rx, rz=rz, a=a: add_box(bm, (rx + math.sin(a) * 0.26 * s, 0.69 * s, rz + math.cos(a) * 0.26 * s), (0.22 * s, 0.07 * s, 0.06 * s), rot=(0, a, 0)), bone="Cape")

    # 4 片玉质裙甲（金边嵌线）
    for tag, ydir in [("SkirtF", -1), ("SkirtB", 1)]:
        part(f"skirt_plate_{tag}", p_jade,
             lambda bm, ydir=ydir: add_box(bm, P(0, ydir * 0.34, 1.0), (0.9 * s, 0.12 * s, 0.95 * s)), bone=tag)
        part(f"skirt_trim_{tag}", lambda c: gold,
             lambda bm, ydir=ydir: add_box(bm, P(0, ydir * 0.4, 0.58), (0.92 * s, 0.06 * s, 0.08 * s)), bone=tag)
    for sx, tag in ((-1, "SkirtL"), (1, "SkirtR")):
        part(f"skirt_side_plate_{tag}", lambda c: jade_dk,
             lambda bm, sx=sx: add_box(bm, P(sx * 0.68, 0, 1.05), (0.12 * s, 0.72 * s, 0.82 * s)), bone=tag)

    # 无面白玉覆面 + 金色竖裂纹 + 山形玉冠（三峰）
    part("face_jade_mask", p_jade,
         lambda bm: add_oval(bm, P(0, -0.1, 2.98), (0.28 * s, 0.26 * s, 0.35 * s), segs=20, rings_n=12), bone="Head", smooth=True)
    part("face_gold_slit", lambda c: gold_glow,
         lambda bm: add_box(bm, P(0, -0.375, 3.0), (0.06 * s, 0.03 * s, 0.48 * s)), bone="Head")
    part("face_brow_band", lambda c: gold,
         lambda bm: add_box(bm, P(0, -0.34, 3.12), (0.5 * s, 0.06 * s, 0.05 * s)), bone="Head")
    part("face_jaw_rim", lambda c: gold,
         lambda bm: add_box(bm, P(0, -0.31, 2.73), (0.34 * s, 0.05 * s, 0.045 * s)), bone="Head")
    # 发髻冠座与山形三峰
    part("crown_base", lambda c: gold,
         lambda bm: add_box(bm, P(0, -0.04, 3.28), (0.72 * s, 0.56 * s, 0.14 * s)), bone="Head")
    part("crown_center_peak", lambda c: jade,
         lambda bm: add_box(bm, P(0, -0.04, 3.62), (0.2 * s, 0.22 * s, 0.56 * s)), bone="Head")
    for sx in (-1, 1):
        part(f"crown_side_peak_{sx}", lambda c: jade_lt,
             lambda bm, sx=sx: add_box(bm, P(sx * 0.25, -0.04, 3.52), (0.16 * s, 0.2 * s, 0.38 * s)), bone="Head")

    # 四肢玉甲与战靴
    for sx, tag in ((-1, "L"), (1, "R")):
        part(f"uarm_jade_{tag}", lambda c: jade,
             lambda bm, sx=sx: add_polyline_tube(bm, [P(sx * 0.8, 0, 2.44), P(sx * 1.06, -0.05, 1.9)], [0.2 * s, 0.16 * s], segs=12), bone="SMOOTH", smooth=True)
        part(f"farm_jade_{tag}", lambda c: jade_lt,
             lambda bm, sx=sx: add_polyline_tube(bm, [P(sx * 1.06, -0.05, 1.9), P(sx * 1.12, -0.24, 1.36)], [0.17 * s, 0.13 * s], segs=12), bone="SMOOTH", smooth=True)
        part(f"hand_jade_{tag}", lambda c: jade,
             lambda bm, sx=sx: add_oval(bm, P(sx * 1.13, -0.32, 1.22), (0.13 * s, 0.15 * s, 0.14 * s), segs=12, rings_n=8), bone=f"Hand.{tag}", smooth=True)
        part(f"leg_jade_{tag}", lambda c: jade_dk,
             lambda bm, sx=sx: add_polyline_tube(bm, [P(sx * 0.36, 0, 1.42), P(sx * 0.4, -0.03, 0.82)], [0.22 * s, 0.17 * s], segs=12), bone="SMOOTH", smooth=True)
        part(f"shin_jade_{tag}", lambda c: jade,
             lambda bm, sx=sx: add_polyline_tube(bm, [P(sx * 0.4, -0.03, 0.82), P(sx * 0.42, 0.02, 0.24)], [0.19 * s, 0.14 * s], segs=12), bone="SMOOTH", smooth=True)
        part(f"boot_jade_{tag}", lambda c: jade_dk,
             lambda bm, sx=sx: add_box(bm, P(sx * 0.42, -0.1, 0.11), (0.3 * s, 0.52 * s, 0.2 * s)), bone=f"Foot.{tag}")

    # 左手悬浮「镇隙雷印」（挂在 Hand.L 骨正前方上方，随左手动作悬浮摆动）
    part("thunder_seal_cube", lambda c: jade_lt,
         lambda bm: add_box(bm, P(-1.13, -0.52, 1.62), (0.34 * s, 0.34 * s, 0.3 * s)), bone="Hand.L")
    part("thunder_seal_band", lambda c: gold,
         lambda bm: add_box(bm, P(-1.13, -0.52, 1.48), (0.36 * s, 0.36 * s, 0.05 * s)), bone="Hand.L")
    part("thunder_seal_knob", lambda c: gold,
         lambda bm: add_oval(bm, P(-1.13, -0.52, 1.8), (0.1 * s, 0.1 * s, 0.08 * s), segs=10, rings_n=5), bone="Hand.L", smooth=True)

    # 右手三尖白玉雷矛（硬绑 Weapon 骨：矛杆沿 Weapon 走向）
    p0 = P(1.12, 0.45, 0.95)
    p1 = P(1.12, -0.32, 1.28)
    p2 = P(1.12, -2.45, 2.85)
    p3 = P(1.12, -3.1, 3.42)
    part("spear_shaft", lambda c: gold_dk,
         lambda bm: add_polyline_tube(bm, [p0, p1, p2], [0.042 * s, 0.042 * s, 0.046 * s], segs=10), bone="Weapon")
    for t in (0.3, 0.7):
        bx = p0[0] + (p2[0] - p0[0]) * t
        by = p0[1] + (p2[1] - p0[1]) * t
        bz = p0[2] + (p2[2] - p0[2]) * t
        part(f"spear_gold_band_{t}", lambda c: gold,
             lambda bm, bx=bx, by=by, bz=bz: add_oval(bm, (bx, by, bz), (0.06 * s, 0.06 * s, 0.08 * s), segs=10, rings_n=4), bone="Weapon")
    # 主尖与两翼尖（三尖叉）
    part("spear_main_tip", lambda c: jade_lt,
         lambda bm: add_blade(bm, [p2, p3, (p3[0], p3[1] - 0.3 * s, p3[2] + 0.25 * s)], [0.09 * s, 0.12 * s, 0.0], normal=(1, 0, 0), thick=0.05 * s), bone="Weapon")
    for sx in (-1, 1):
        side_tip = (p3[0] + sx * 0.38 * s, p3[1] + 0.18 * s, p3[2] - 0.12 * s)
        part(f"spear_prong_{sx}", lambda c: gold if sx < 0 else jade_lt,
             lambda bm, sx=sx, side_tip=side_tip: add_polyline_tube(bm, [p2, (p2[0] + sx * 0.24 * s, p2[1] - 0.1 * s, p2[2] + 0.2 * s), side_tip], [0.035 * s, 0.028 * s, 0.008 * s], segs=8), bone="Weapon")

    out = os.path.join(MODELS, "thunderAvatar.glb")
    mesh, arm = assemble_and_export("ThunderAvatar", A, pb, bones, make_body_prefer(s), s, out)
    return mesh, arm


def render_previews(name, mesh, arm, s, height_m):
    pdir = os.path.join(PREVIEW_ROOT, name)
    os.makedirs(pdir, exist_ok=True)
    for fn in os.listdir(pdir):
        if fn.endswith(".png"):
            os.remove(os.path.join(pdir, fn))
    d = height_m * 1.9
    shots = [
        (f"{name}_01_front_idle", (d * 0.35, -d, height_m * 0.58), (0, 0, height_m * 0.48), "Idle", 10),
        (f"{name}_02_threeq_idle", (d * 0.8, -d * 0.85, height_m * 0.62), (0, 0, height_m * 0.5), "Idle", 16),
        (f"{name}_03_back", (-d * 0.4, d, height_m * 0.62), (0, 0, height_m * 0.52), "Idle", 20),
        (f"{name}_04_attack", (d * 0.75, -d * 0.8, height_m * 0.55), (0, -0.3, height_m * 0.48), "Attack", 16),
        (f"{name}_05_skill_roar", (d * 0.7, -d * 0.9, height_m * 0.65), (0, 0, height_m * 0.5), "Roar", 26),
        (f"{name}_06_defeat", (d * 0.8, -d * 0.8, height_m * 0.45), (0, 0, height_m * 0.28), "Defeat", 46),
    ]
    render_shots(mesh, arm, pdir, shots, res=(680, 820))


def main():
    clear_scene()
    bpy.context.scene.render.fps = 30
    bpy.context.scene.render.fps_base = 1.0
    m1, a1 = build_sovereign()
    if not os.environ.get("BOSS_NO_RENDER"):
        render_previews("thresholdSovereign", m1, a1, 1.0, 3.6)
    clear_scene()
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)
    m2, a2 = build_avatar()
    if not os.environ.get("BOSS_NO_RENDER"):
        render_previews("thunderAvatar", m2, a2, 2.15, 7.6)
    print("CH9_BOSSES_BUILD_DONE", flush=True)


if __name__ == "__main__":
    main()
