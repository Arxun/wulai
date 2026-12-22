"""前三章怪物：苔缠、雾虱、雨绊魂、旧客、松风残魂、雾缠枝、夜行蠹、畜形残影。带骨骼和 Idle / Walk / Attack。"""
import math
import os
import sys

from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from kit import (  # noqa: E402
    add_blob,
    add_hand,
    add_ribbon,
    add_tube,
    anim_humanoid_attack,
    anim_humanoid_idle,
    anim_humanoid_walk,
    bind_manual,
    clamp,
    clear_scene,
    export_glb,
    fbm,
    finish,
    humanoid_bones,
    join_meshes,
    key_loc,
    key_rot,
    loft,
    make_action,
    make_armature,
    mix,
    new_mesh,
    paint_mesh,
    prefer_humanoid,
    push_nla,
    render_previews,
    ring,
    ring_yz,
)

MODELS = os.path.join(ROOT, "../../public/models/monsters")


def env_out(kind):
    return os.environ.get("MONSTER_OUT", os.path.join(MODELS, f"{kind}.glb"))


def preview_dir(kind):
    return os.environ.get("MONSTER_PREVIEW_DIR", os.path.join(ROOT, kind, "preview"))


def shots_for(height, reach=1.0):
    mid = height * 0.52
    dist = max(1.6, height * 2.15)
    # 一轮预览摊开：正面、四分之三、攻击。其余角度留给改完后的复查。
    return [
        ("front", (0.0, -dist, mid), (0.0, 0.0, mid), "Idle", 1),
        ("three_quarter", (dist * 0.62, -dist * 0.78, mid + 0.08), (0.0, 0.0, mid), "Idle", 20),
        ("attack", (dist * 0.48, -dist * 0.82, mid + 0.06), (0.0, -0.18 * reach, mid), "Attack", 16),
    ]


def cloth_tatters(bm, strips):
    for i, (x, y, z, length, w) in enumerate(strips):
        sway = 0.05 * math.sin(i * 1.9)
        pts = [
            Vector((x, y, z)),
            Vector((x + sway * 0.4, y + 0.02, z - length * 0.35)),
            Vector((x + sway, y + 0.035, z - length * 0.7)),
            Vector((x + sway * 1.5, y + 0.05, z - length)),
        ]
        add_ribbon(bm, pts, [w, w * 0.85, w * 0.55, 0.006])


def build_humanoid_mesh(cfg):
    s = cfg["scale"]
    hunch = cfg.get("hunch", 0.0)
    hy = -0.08 * hunch
    segs = 22
    obj, bm = new_mesh("body")

    inner = []
    for z, rx, ry in (
        (0.22, 0.14, 0.11),
        (0.42, 0.17, 0.13),
        (0.64, 0.19, 0.14),
        (0.86, 0.20, 0.14),
        (1.08, 0.22, 0.14),
        (1.26, 0.19, 0.12),
    ):
        inner.append(ring(0, 0.01 * s + hy * (z / 1.26), z * s, rx * s, ry * s, segs, jag=0.04, seed=1.1))
    loft(bm, inner, cap_start=True)

    outer = []
    specs = (
        (0.12, 0.27, 0.21, 0.24, 0.13),
        (0.32, 0.26, 0.20, 0.16, 0.07),
        (0.54, 0.26, 0.19, 0.10, 0.03),
        (0.74, 0.25, 0.18, 0.08, 0.02),
        (0.94, 0.26, 0.17, 0.07, 0.02),
        (1.12, 0.29, 0.17, 0.08, 0.02),
        (1.26, 0.23, 0.14, 0.06, 0.01),
    )
    for i, (z, rx, ry, jag, zj) in enumerate(specs):
        outer.append(
            ring(0, 0.02 * s + hy * (z / 1.26), z * s, rx * s * cfg.get("wide", 1.0), ry * s, segs, twist=0.05, jag=jag, seed=3.2 + i, z_jag=zj * s)
        )
    loft(bm, outer)

    collar = []
    for z, rx, ry in ((1.34, 0.15, 0.12), (1.28, 0.20, 0.15), (1.22, 0.22, 0.16)):
        collar.append(ring(0, hy - 0.01, z * s, rx * s, ry * s, 16, jag=0.06, seed=7.5, z_jag=0.015 * s))
    loft(bm, collar, cap_start=True)
    for i in range(10):
        a = i / 10 * math.tau + 0.2
        x = math.cos(a) * 0.20 * s
        y = math.sin(a) * 0.15 * s + hy
        length = (0.26 + 0.08 * (i % 3)) * s
        pts = [
            Vector((x * 0.7, y * 0.7, 1.26 * s)),
            Vector((x, y, 1.26 * s - length * 0.45)),
            Vector((x * 1.08, y * 1.08, 1.26 * s - length)),
        ]
        add_ribbon(bm, pts, [0.052 * s, 0.044 * s, 0.016 * s], thick=0.01 * s)

    neck_y = hy - 0.03 - 0.05 * hunch
    add_tube(
        bm,
        [Vector((0, hy - 0.01, 1.24 * s)), Vector((0, neck_y, 1.34 * s)), Vector((0, neck_y, 1.42 * s))],
        [0.07 * s, 0.06 * s, 0.055 * s],
        12,
        wobble=0.04,
    )

    head_z = cfg.get("head_z", 1.40)
    head = []
    for z, r in ((head_z, 0.062), (head_z + 0.07, 0.10), (head_z + 0.16, 0.118), (head_z + 0.26, 0.10), (head_z + 0.34, 0.055), (head_z + 0.39, 0.018)):
        head.append(ring(0, neck_y, z * s, r * s, r * 0.90 * s, 16, jag=0.02, seed=12))
    loft(bm, head, cap_start=True, cap_end=True)

    if cfg.get("hood", True):
        hood = []
        for z, rx, ry in ((head_z + 0.08, 0.12, 0.11), (head_z + 0.01, 0.15, 0.13), (head_z - 0.08, 0.17, 0.15)):
            hood.append(ring(0, neck_y - 0.01, z * s, rx * s, ry * s, 16, jag=0.07, seed=16, z_jag=0.012 * s))
        loft(bm, hood)

    body = finish(obj, bm)

    arms, bm = new_mesh("arms")
    for side in (-1.0, 1.0):
        sx = 0.24 * s * side
        if cfg.get("hold_bowl"):
            pts = [
                Vector((sx, hy - 0.01, 1.22 * s)),
                Vector((sx * 0.72, hy - 0.10, 1.04 * s)),
                Vector((0.14 * s * side, hy - 0.20, 0.90 * s)),
                Vector((0.10 * s * side, hy - 0.26, 0.80 * s)),
                Vector((0.08 * s * side, hy - 0.28, 0.74 * s)),
            ]
        else:
            pts = [
                Vector((sx, hy - 0.01, 1.22 * s)),
                Vector((sx + 0.08 * s * side, hy - 0.05, 1.06 * s)),
                Vector((sx + 0.13 * s * side, hy - 0.09, 0.90 * s)),
                Vector((sx + 0.15 * s * side, hy - 0.13, 0.74 * s)),
                Vector((sx + 0.14 * s * side, hy - 0.16, 0.62 * s)),
            ]
        add_tube(bm, pts, [0.068 * s, 0.062 * s, 0.054 * s, 0.046 * s, 0.038 * s], 10)
        for k in range(5):
            ox = (k - 2) * 0.015 * s
            hang = [
                pts[2] + Vector((ox * side, 0.015, 0.01)),
                pts[3] + Vector((ox * 1.3 * side, 0.03, -0.05 * s)),
                pts[4] + Vector((ox * 1.6 * side, 0.05, -0.16 * s - 0.02 * (k % 3))),
            ]
            add_ribbon(bm, hang, [0.015 * s, 0.011 * s, 0.004 * s])
        palm = pts[-1] + Vector((0.005 * s * side, -0.025 * s, -0.035 * s))
        add_hand(bm, palm, side, scale=s)
    arms = finish(arms, bm)

    tatters, bm = new_mesh("tatters")
    strips = []
    for x, y, z, length, w in (
        (-0.28, 0.08, 1.16, 0.52, 0.034),
        (-0.20, 0.16, 1.02, 0.64, 0.030),
        (-0.10, 0.20, 0.88, 0.56, 0.028),
        (0.10, 0.20, 0.90, 0.58, 0.028),
        (0.20, 0.15, 1.04, 0.62, 0.030),
        (0.28, 0.07, 1.18, 0.50, 0.034),
        (-0.26, -0.14, 1.10, 0.54, 0.030),
        (0.26, -0.14, 1.12, 0.52, 0.030),
        (-0.16, -0.20, 0.86, 0.44, 0.026),
        (0.16, -0.20, 0.84, 0.46, 0.026),
        (-0.06, 0.22, 0.68, 0.42, 0.024),
        (0.08, 0.22, 0.66, 0.40, 0.024),
        (-0.30, 0.00, 0.56, 0.48, 0.028),
        (0.30, -0.02, 0.54, 0.50, 0.028),
        (0.00, 0.24, 0.48, 0.44, 0.026),
        (0.00, -0.22, 0.60, 0.38, 0.024),
        (-0.14, 0.10, 1.22, 0.28, 0.022),
        (0.14, 0.10, 1.22, 0.28, 0.022),
        (-0.22, 0.04, 0.74, 0.36, 0.022),
        (0.22, 0.02, 0.72, 0.38, 0.022),
    ):
        strips.append((x * s, y * s + hy * 0.4, z * s, length * s, w * s))
    cloth_tatters(bm, strips)
    tatters = finish(tatters, bm)

    extras = []
    if cfg.get("mist", True):
        mist, bm = new_mesh("mist")
        blobs = [
            ((0.00, 0.00, 0.16), (0.17, 0.14, 0.15), 0.2),
            ((0.10, 0.05, 0.13), (0.10, 0.09, 0.12), 1.1),
            ((-0.11, 0.04, 0.13), (0.10, 0.09, 0.12), 2.0),
            ((0.07, -0.10, 0.12), (0.09, 0.08, 0.11), 2.8),
            ((-0.07, -0.10, 0.12), (0.09, 0.08, 0.11), 3.4),
            ((0.00, 0.14, 0.11), (0.09, 0.08, 0.10), 4.1),
            ((0.04, 0.02, 0.26), (0.13, 0.11, 0.11), 6.8),
            ((-0.05, 0.07, 0.24), (0.10, 0.09, 0.10), 7.3),
        ]
        for center, radii, seed in blobs:
            add_blob(bm, Vector((center[0] * s, center[1] * s, center[2] * s)), (radii[0] * s, radii[1] * s, radii[2] * s), seed=seed)
        extras.append(finish(mist, bm))

    if cfg.get("branch"):
        branch, bm = new_mesh("branch")
        pts = [
            Vector((0.34 * s, hy - 0.20 * s, 0.56 * s)),
            Vector((0.38 * s, hy - 0.24 * s, 0.88 * s)),
            Vector((0.36 * s, hy - 0.18 * s, 1.18 * s)),
            Vector((0.42 * s, hy - 0.12 * s, 1.42 * s)),
        ]
        add_tube(bm, pts, [0.020 * s, 0.024 * s, 0.018 * s, 0.010 * s], 8, wobble=0.12)
        add_tube(
            bm,
            [pts[1], Vector((0.50 * s, hy - 0.30 * s, 1.02 * s)), Vector((0.56 * s, hy - 0.32 * s, 1.12 * s))],
            [0.012 * s, 0.008 * s, 0.004 * s],
            6,
        )
        add_tube(
            bm,
            [pts[2], Vector((0.24 * s, hy - 0.24 * s, 1.30 * s)), Vector((0.18 * s, hy - 0.26 * s, 1.38 * s))],
            [0.010 * s, 0.007 * s, 0.003 * s],
            6,
        )
        extras.append(finish(branch, bm))

    if cfg.get("bowl"):
        bowl, bm = new_mesh("bowl")
        rings = []
        for z, r in ((0.72, 0.02), (0.74, 0.07), (0.78, 0.095), (0.82, 0.09), (0.85, 0.07)):
            rings.append(ring(0.0, hy - 0.30 * s, z * s, r * s, r * 0.92 * s, 16, jag=0.025, seed=4.4))
        loft(bm, rings, cap_start=True)
        rim = []
        for z, r in ((0.845, 0.072), (0.86, 0.078)):
            rim.append(ring(0.0, hy - 0.30 * s, z * s, r * s, r * 0.92 * s, 16, jag=0.02, seed=4.8))
        loft(bm, rim)
        extras.append(finish(bowl, bm))

    if cfg.get("moss_shoulder"):
        moss, bm = new_mesh("moss")
        add_blob(bm, Vector((0.18 * s, hy + 0.02, 1.28 * s)), (0.13 * s, 0.10 * s, 0.07 * s), seed=9.1, jag=0.30)
        add_blob(bm, Vector((0.10 * s, hy - 0.05, 1.24 * s)), (0.09 * s, 0.07 * s, 0.05 * s), seed=9.8, jag=0.26)
        add_blob(bm, Vector((0.20 * s, hy - 0.02, 1.22 * s)), (0.07 * s, 0.06 * s, 0.04 * s), seed=10.4, jag=0.24)
        extras.append(finish(moss, bm))

    if cfg.get("needles"):
        needles, bm = new_mesh("needles")
        for i, (x, y, z) in enumerate(((-0.16, 0.12, 1.16), (0.14, 0.14, 1.08), (-0.10, -0.14, 1.00), (0.18, -0.10, 0.90), (0.02, 0.16, 0.82), (-0.18, 0.02, 0.94), (0.16, 0.04, 1.20))):
            base = Vector((x * s, y * s + hy, z * s))
            tip = base + Vector((0.05 * s * (1 if i % 2 == 0 else -1), 0.04 * s, -0.14 * s))
            add_tube(bm, [base, (base + tip) * 0.5, tip], [0.010 * s, 0.006 * s, 0.002 * s], 5, wobble=0.02)
        extras.append(finish(needles, bm))

    mesh = join_meshes([body, arms, tatters, *extras], cfg["name"])
    paint_mesh(mesh, cfg["paint"])
    return mesh


def paint_wraith(co):
    n = fbm(Vector((co.x * 3.4, co.y * 3.4, co.z * 2.6)))
    rain = (0.14, 0.17, 0.19)
    rain_dk = (0.06, 0.075, 0.085)
    rain_lt = (0.26, 0.30, 0.32)
    mist = (0.30, 0.33, 0.34)
    wood = (0.10, 0.07, 0.045)
    col = mix(rain_dk, rain_lt, 0.38 + 0.42 * n)
    if co.z > 1.38:
        col = mix((0.32, 0.35, 0.36), rain, 0.12 + 0.08 * n)
    if co.z < 0.34:
        col = mix(col, mist, clamp((0.34 - co.z) / 0.26))
    if co.x > 0.28 and 0.55 < co.z < 1.50:
        col = mix(col, wood, 0.72)
    if n < -0.18 and co.z > 0.28:
        col = mix(col, rain_dk, 0.55)
    return col


def paint_guest(co):
    n = fbm(Vector((co.x * 3.2, co.y * 3.2, co.z * 2.4)))
    robe = (0.15, 0.155, 0.16)
    robe_dk = (0.07, 0.072, 0.075)
    robe_lt = (0.26, 0.265, 0.26)
    moss = (0.08, 0.13, 0.06)
    clay = (0.28, 0.24, 0.18)
    col = mix(robe_dk, robe_lt, 0.36 + 0.40 * n)
    if co.z > 1.55:
        col = mix((0.22, 0.23, 0.22), robe, 0.18)
    if co.x > 0.08 and co.z > 1.18 and co.y > -0.05:
        col = mix(col, moss, 0.55 + 0.2 * n)
        if abs(co.x) < 0.14 and -0.42 < co.y < -0.16 and 0.72 < co.z < 0.95:
            col = clay
    if n < -0.16 and co.z > 0.3:
        col = mix(col, robe_dk, 0.5)
    return col


def paint_pine(co):
    n = fbm(Vector((co.x * 3.3, co.y * 3.3, co.z * 2.5)))
    cloak = (0.12, 0.15, 0.12)
    cloak_dk = (0.05, 0.07, 0.05)
    cloak_lt = (0.22, 0.26, 0.21)
    needle = (0.07, 0.12, 0.05)
    col = mix(cloak_dk, cloak_lt, 0.38 + 0.40 * n)
    if co.z > 1.38:
        col = mix((0.28, 0.30, 0.27), cloak, 0.16)
    if co.z < 0.32:
        col = mix(col, (0.24, 0.26, 0.23), clamp((0.32 - co.z) / 0.24))
    if 0.78 < co.z < 1.22 and abs(co.x) < 0.18 and abs(co.y) > 0.08 and n > 0.12:
        col = mix(col, needle, 0.45)
    if n < -0.18 and co.z > 0.28:
        col = mix(col, cloak_dk, 0.5)
    return col


def build_humanoid(kind, cfg):
    mesh = build_humanoid_mesh(cfg)
    bones = humanoid_bones(cfg["scale"], cfg.get("hunch", 0.0))
    if cfg.get("hold_bowl"):
        s = cfg["scale"]
        hy = -0.08 * cfg.get("hunch", 0.0)
        held = []
        for name, head, tail, parent in bones:
            if name.startswith("UpperArm"):
                side = -1 if name.endswith("L") else 1
                held.append((name, (0.24 * s * side, hy - 0.01, 1.22 * s), (0.14 * s * side, hy - 0.20, 0.90 * s), parent))
            elif name.startswith("Forearm"):
                side = -1 if name.endswith("L") else 1
                held.append((name, (0.14 * s * side, hy - 0.20, 0.90 * s), (0.08 * s * side, hy - 0.28, 0.74 * s), parent))
            elif name.startswith("Hand"):
                side = -1 if name.endswith("L") else 1
                held.append((name, (0.08 * s * side, hy - 0.28, 0.74 * s), (0.06 * s * side, hy - 0.32, 0.66 * s), parent))
            else:
                held.append((name, head, tail, parent))
        bones = held
    arm_obj = make_armature(cfg["name"] + "Rig", bones)
    bind_manual(mesh, arm_obj, lambda co, ranked: prefer_humanoid(co, ranked, cfg["scale"]))
    idle = anim_humanoid_idle(arm_obj, cfg["scale"])
    walk = anim_humanoid_walk(arm_obj, cfg["scale"])
    attack = anim_humanoid_attack(arm_obj, cfg["scale"], sweep=cfg.get("sweep", False))
    push_nla(arm_obj, (idle, walk, attack))
    render_previews(mesh, arm_obj, preview_dir(kind), shots_for(cfg["height"]))
    export_glb(mesh, arm_obj, env_out(kind))


def build_moss():
    obj, bm = new_mesh("moss")
    clumps = [
        ((0.00, 0.00, 0.22), (0.40, 0.34, 0.18), 1.2),
        ((0.16, 0.10, 0.18), (0.20, 0.18, 0.13), 2.1),
        ((-0.17, 0.07, 0.17), (0.19, 0.17, 0.13), 3.0),
        ((0.07, -0.16, 0.17), (0.18, 0.16, 0.12), 3.8),
        ((-0.09, -0.14, 0.18), (0.17, 0.15, 0.12), 4.4),
        ((0.20, -0.04, 0.16), (0.14, 0.13, 0.10), 5.1),
        ((-0.20, -0.02, 0.16), (0.14, 0.13, 0.10), 5.8),
        ((0.02, 0.18, 0.17), (0.15, 0.14, 0.10), 6.4),
        ((-0.02, 0.02, 0.30), (0.18, 0.16, 0.11), 7.0),
        ((0.12, -0.07, 0.27), (0.12, 0.11, 0.08), 7.6),
        ((-0.12, 0.05, 0.27), (0.12, 0.11, 0.08), 8.2),
    ]
    for center, radii, seed in clumps:
        add_blob(bm, Vector(center), radii, seed=seed, segs=12, rings_n=8, jag=0.32)
    vines = [
        [(0.18, 0.10, 0.18), (0.32, 0.16, 0.12), (0.44, 0.08, 0.07), (0.52, 0.00, 0.03)],
        [(-0.18, 0.12, 0.17), (-0.32, 0.18, 0.11), (-0.44, 0.06, 0.06), (-0.50, -0.04, 0.03)],
        [(0.07, -0.18, 0.16), (0.14, -0.32, 0.10), (0.09, -0.44, 0.05), (0.02, -0.50, 0.02)],
        [(-0.09, -0.16, 0.16), (-0.18, -0.30, 0.09), (-0.12, -0.42, 0.03)],
        [(0.22, -0.02, 0.17), (0.36, -0.10, 0.10), (0.46, -0.18, 0.03)],
        [(-0.22, 0.00, 0.17), (-0.36, -0.07, 0.09), (-0.44, -0.16, 0.03)],
        [(0.00, 0.18, 0.18), (0.04, 0.32, 0.11), (0.00, 0.44, 0.04)],
        [(0.12, 0.14, 0.20), (0.20, 0.26, 0.12), (0.16, 0.34, 0.05)],
    ]
    for pts in vines:
        add_tube(bm, [Vector(p) for p in pts], [0.028, 0.022, 0.014, 0.006][: len(pts)], 8, wobble=0.18)
    mesh = finish(obj, bm)

    def paint(co):
        n = fbm(Vector((co.x * 4.2, co.y * 4.2, co.z * 3.4)))
        moss = mix((0.04, 0.08, 0.03), (0.12, 0.20, 0.08), 0.4 + 0.45 * n)
        if n > 0.18:
            moss = mix(moss, (0.16, 0.26, 0.10), 0.45)
        if co.z < 0.08:
            moss = mix(moss, (0.05, 0.06, 0.03), 0.4)
        return moss

    paint_mesh(mesh, paint)
    bones = [
        ("Root", (0, 0, 0.04), (0, 0, 0.16), None),
        ("Body", (0, 0, 0.18), (0, 0, 0.38), "Root"),
        ("Vine.F", (0.10, -0.12, 0.20), (0.12, -0.46, 0.06), "Body"),
        ("Vine.B", (0.00, 0.18, 0.22), (0.00, 0.46, 0.06), "Body"),
        ("Vine.L", (-0.18, 0.08, 0.20), (-0.50, 0.00, 0.04), "Body"),
        ("Vine.R", (0.20, 0.06, 0.20), (0.52, 0.02, 0.04), "Body"),
    ]
    arm_obj = make_armature("MossRig", bones)
    bind_manual(mesh, arm_obj)

    def idle():
        for f, b in ((1, 0.0), (20, 0.04), (40, 0.0), (60, -0.03), (80, 0.0)):
            key_rot(arm_obj, "Body", f, (0.04 + b, 0, b))
            key_rot(arm_obj, "Vine.F", f, (0.08, 0, 0.10 + b))
            key_rot(arm_obj, "Vine.L", f, (0.06, 0.08, b))
            key_rot(arm_obj, "Vine.R", f, (0.06, -0.08, -b))
            key_loc(arm_obj, "Root", f, (0, 0, 0.01 + b * 0.2))

    def walk():
        for f, lean in ((1, 0.10), (12, -0.08), (24, 0.10)):
            key_rot(arm_obj, "Body", f, (0.08, 0, lean))
            key_rot(arm_obj, "Vine.F", f, (0.16, 0, lean))
            key_rot(arm_obj, "Vine.B", f, (-0.10, 0, -lean))
            key_rot(arm_obj, "Vine.L", f, (0.10, 0.12, lean))
            key_rot(arm_obj, "Vine.R", f, (0.10, -0.12, -lean))
            key_loc(arm_obj, "Root", f, (0, 0.02, 0.02))

    def attack():
        def pose(f, body, vine, y):
            key_rot(arm_obj, "Body", f, (body, 0, 0))
            key_rot(arm_obj, "Vine.F", f, (vine, 0, 0))
            key_rot(arm_obj, "Vine.L", f, (vine * 0.6, 0.2, 0.15))
            key_rot(arm_obj, "Vine.R", f, (vine * 0.6, -0.2, -0.15))
            key_loc(arm_obj, "Root", f, (0, y, 0.01))

        pose(1, 0.04, 0.08, 0.00)
        pose(8, -0.12, -0.55, 0.03)
        pose(16, 0.18, 0.85, -0.08)
        pose(28, 0.04, 0.08, 0.00)

    idle_a = make_action(arm_obj, "Idle", idle)
    walk_a = make_action(arm_obj, "Walk", walk)
    atk_a = make_action(arm_obj, "Attack", attack)
    push_nla(arm_obj, (idle_a, walk_a, atk_a))
    render_previews(mesh, arm_obj, preview_dir("moss"), shots_for(0.62, reach=1.2))
    export_glb(mesh, arm_obj, env_out("moss"))


def build_mite():
    obj, bm = new_mesh("mite")
    add_blob(bm, Vector((0.0, 0.02, 0.26)), (0.14, 0.17, 0.12), seed=1.4, segs=12, rings_n=8, jag=0.16)
    add_blob(bm, Vector((0.0, -0.13, 0.28)), (0.085, 0.085, 0.075), seed=2.2, segs=10, rings_n=7, jag=0.12)
    add_blob(bm, Vector((0.05, 0.09, 0.28)), (0.07, 0.07, 0.06), seed=2.8, jag=0.18)
    add_blob(bm, Vector((-0.05, 0.08, 0.27)), (0.065, 0.065, 0.055), seed=3.3, jag=0.18)
    for side in (-1.0, 1.0):
        wing = [
            Vector((0.06 * side, 0.00, 0.30)),
            Vector((0.16 * side, 0.03, 0.36)),
            Vector((0.28 * side, 0.00, 0.34)),
            Vector((0.32 * side, -0.07, 0.30)),
            Vector((0.18 * side, -0.09, 0.28)),
        ]
        add_ribbon(bm, wing, [0.032, 0.062, 0.054, 0.034, 0.008], thick=0.006)
        add_blob(bm, Vector((0.04 * side, -0.16, 0.29)), (0.018, 0.018, 0.016), seed=4.0 + side, segs=6, rings_n=5, jag=0.04)
        for y in (-0.06, 0.02, 0.10):
            pts = [
                Vector((0.08 * side, y, 0.20)),
                Vector((0.15 * side, y + 0.02, 0.11)),
                Vector((0.17 * side, y + 0.01, 0.03)),
            ]
            add_tube(bm, pts, [0.013, 0.010, 0.005], 6, wobble=0.06)
    mesh = finish(obj, bm)

    def paint(co):
        n = fbm(Vector((co.x * 6, co.y * 6, co.z * 6)))
        body = mix((0.28, 0.29, 0.30), (0.46, 0.47, 0.48), 0.45 + 0.3 * n)
        if abs(co.x) > 0.12 and co.z > 0.22:
            body = mix(body, (0.55, 0.56, 0.57), 0.55)
        return body

    paint_mesh(mesh, paint)
    bones = [
        ("Root", (0, 0, 0.06), (0, 0, 0.16), None),
        ("Body", (0, 0.02, 0.22), (0, -0.10, 0.28), "Root"),
        ("Head", (0, -0.10, 0.28), (0, -0.18, 0.28), "Body"),
        ("Wing.L", (-0.05, 0.00, 0.30), (-0.28, -0.02, 0.32), "Body"),
        ("Wing.R", (0.05, 0.00, 0.30), (0.28, -0.02, 0.32), "Body"),
        ("Leg.L", (-0.07, 0.02, 0.20), (-0.16, 0.02, 0.04), "Body"),
        ("Leg.R", (0.07, 0.02, 0.20), (0.16, 0.02, 0.04), "Body"),
    ]
    arm_obj = make_armature("MiteRig", bones)
    bind_manual(mesh, arm_obj)

    def idle():
        for f, flap in ((1, 0.0), (10, 0.35), (20, 0.0), (30, -0.28), (40, 0.0)):
            key_rot(arm_obj, "Wing.L", f, (0.1, 0, 0.25 + flap))
            key_rot(arm_obj, "Wing.R", f, (0.1, 0, -0.25 - flap))
            key_loc(arm_obj, "Root", f, (0, 0, 0.02 + 0.015 * abs(flap)))

    def walk():
        for f, flap in ((1, 0.4), (8, -0.35), (16, 0.4)):
            key_rot(arm_obj, "Body", f, (0.08, 0, 0))
            key_rot(arm_obj, "Wing.L", f, (0.12, 0, 0.3 + flap))
            key_rot(arm_obj, "Wing.R", f, (0.12, 0, -0.3 - flap))
            key_loc(arm_obj, "Root", f, (0, 0.02, 0.03))

    def attack():
        def pose(f, body, wing, y):
            key_rot(arm_obj, "Body", f, (body, 0, 0))
            key_rot(arm_obj, "Head", f, (body * 0.4, 0, 0))
            key_rot(arm_obj, "Wing.L", f, (0.1, 0, wing))
            key_rot(arm_obj, "Wing.R", f, (0.1, 0, -wing))
            key_loc(arm_obj, "Root", f, (0, y, 0.02))

        pose(1, 0.04, 0.28, 0.00)
        pose(8, -0.18, 0.55, 0.04)
        pose(16, 0.32, 0.12, -0.10)
        pose(28, 0.04, 0.28, 0.00)

    idle_a = make_action(arm_obj, "Idle", idle)
    walk_a = make_action(arm_obj, "Walk", walk)
    atk_a = make_action(arm_obj, "Attack", attack)
    push_nla(arm_obj, (idle_a, walk_a, atk_a))
    render_previews(mesh, arm_obj, preview_dir("mite"), shots_for(0.50, reach=1.1))
    export_glb(mesh, arm_obj, env_out("mite"))


def build_mist_vine():
    obj, bm = new_mesh("vine")
    add_blob(bm, Vector((0.0, 0.0, 0.10)), (0.30, 0.26, 0.11), seed=1.1, segs=14, rings_n=8, jag=0.26)
    add_blob(bm, Vector((0.12, 0.08, 0.09)), (0.16, 0.14, 0.08), seed=2.0, jag=0.22)
    add_blob(bm, Vector((-0.13, 0.05, 0.09)), (0.15, 0.13, 0.08), seed=2.8, jag=0.22)
    add_blob(bm, Vector((0.04, -0.12, 0.08)), (0.14, 0.12, 0.07), seed=3.4, jag=0.2)
    roots = [
        [(0.10, 0.06, 0.10), (0.22, 0.12, 0.06), (0.32, 0.08, 0.03)],
        [(-0.10, 0.08, 0.10), (-0.22, 0.14, 0.05), (-0.30, 0.06, 0.02)],
        [(0.06, -0.12, 0.09), (0.12, -0.24, 0.05), (0.08, -0.32, 0.02)],
        [(-0.08, -0.10, 0.09), (-0.16, -0.22, 0.04), (-0.12, -0.30, 0.02)],
    ]
    for pts in roots:
        add_tube(bm, [Vector(p) for p in pts], [0.04, 0.028, 0.012], 7, wobble=0.16)
    stem = [
        Vector((0.00, 0.00, 0.14)),
        Vector((0.03, -0.02, 0.38)),
        Vector((0.08, -0.05, 0.62)),
        Vector((0.12, -0.08, 0.86)),
        Vector((0.08, -0.12, 1.06)),
    ]
    add_tube(bm, stem, [0.075, 0.058, 0.044, 0.032, 0.016], 10, wobble=0.14)
    vines = [
        [stem[2], Vector((0.20, -0.14, 0.58)), Vector((0.32, -0.20, 0.46)), Vector((0.38, -0.16, 0.30)), Vector((0.34, -0.10, 0.16))],
        [stem[2], Vector((-0.16, 0.08, 0.56)), Vector((-0.28, 0.14, 0.42)), Vector((-0.34, 0.06, 0.26)), Vector((-0.30, -0.04, 0.14))],
        [stem[3], Vector((0.24, 0.06, 0.80)), Vector((0.32, 0.12, 0.68)), Vector((0.28, 0.08, 0.54))],
        [stem[3], Vector((-0.10, -0.16, 0.78)), Vector((-0.20, -0.24, 0.64)), Vector((-0.22, -0.28, 0.48))],
        [stem[4], Vector((0.18, -0.18, 0.98)), Vector((0.24, -0.22, 0.86)), Vector((0.20, -0.24, 0.74))],
        [stem[1], Vector((0.16, 0.10, 0.34)), Vector((0.26, 0.16, 0.24)), Vector((0.22, 0.12, 0.12))],
    ]
    for pts in vines:
        add_tube(bm, pts, [0.030, 0.022, 0.014, 0.008, 0.004][: len(pts)], 8, wobble=0.16)
    for i, p in enumerate((Vector((0.22, -0.16, 0.50)), Vector((-0.26, 0.10, 0.40)), Vector((0.28, 0.10, 0.66)), Vector((-0.18, -0.22, 0.60)), Vector((0.20, -0.20, 0.90)))):
        tip = p + Vector((0.07 if i % 2 == 0 else -0.06, 0.04, 0.07))
        add_ribbon(bm, [p, (p + tip) * 0.5 + Vector((0, 0, 0.02)), tip], [0.028, 0.036, 0.006], thick=0.004)
    mesh = finish(obj, bm)

    def paint(co):
        n = fbm(Vector((co.x * 3.6, co.y * 3.6, co.z * 2.8)))
        if co.z < 0.20:
            return mix((0.08, 0.06, 0.04), (0.16, 0.12, 0.08), 0.4 + 0.4 * n)
        col = mix((0.14, 0.16, 0.13), (0.28, 0.30, 0.24), 0.4 + 0.4 * n)
        if n > 0.2 and co.z > 0.4:
            col = mix(col, (0.10, 0.16, 0.08), 0.4)
        return col

    paint_mesh(mesh, paint)
    bones = [
        ("Root", (0, 0, 0.04), (0, 0, 0.16), None),
        ("Stem", (0, 0, 0.16), (0.08, -0.06, 0.62), "Root"),
        ("Tip", (0.08, -0.06, 0.62), (0.12, -0.14, 1.08), "Stem"),
        ("Vine.L", (-0.06, 0.02, 0.46), (-0.38, -0.04, 0.14), "Stem"),
        ("Vine.R", (0.08, -0.04, 0.50), (0.40, -0.18, 0.18), "Stem"),
        ("Vine.F", (-0.04, -0.08, 0.62), (-0.20, -0.28, 0.34), "Stem"),
    ]
    arm_obj = make_armature("MistVineRig", bones)
    bind_manual(mesh, arm_obj)

    def idle():
        for f, s in ((1, 0.0), (20, 0.08), (40, 0.0), (60, -0.07), (80, 0.0)):
            key_rot(arm_obj, "Stem", f, (0.04, 0, s))
            key_rot(arm_obj, "Tip", f, (0.06, 0, -s))
            key_rot(arm_obj, "Vine.L", f, (0.08, 0.1, s))
            key_rot(arm_obj, "Vine.R", f, (0.08, -0.1, -s))

    def walk():
        for f, s in ((1, 0.10), (12, -0.08), (24, 0.10)):
            key_rot(arm_obj, "Stem", f, (0.06, 0, s))
            key_rot(arm_obj, "Tip", f, (0.08, 0, -s * 0.6))
            key_rot(arm_obj, "Vine.F", f, (0.12, 0, s))

    def attack():
        def pose(f, stem, vine, tip):
            key_rot(arm_obj, "Stem", f, (stem, 0, 0))
            key_rot(arm_obj, "Tip", f, (tip, 0, 0))
            key_rot(arm_obj, "Vine.R", f, (vine, -0.2, 0))
            key_rot(arm_obj, "Vine.L", f, (vine * 0.5, 0.25, 0.1))
            key_rot(arm_obj, "Vine.F", f, (vine * 0.8, 0, 0))

        pose(1, 0.04, 0.08, 0.06)
        pose(8, -0.16, -0.55, -0.20)
        pose(16, 0.28, 0.95, 0.35)
        pose(28, 0.04, 0.08, 0.06)

    idle_a = make_action(arm_obj, "Idle", idle)
    walk_a = make_action(arm_obj, "Walk", walk)
    atk_a = make_action(arm_obj, "Attack", attack)
    push_nla(arm_obj, (idle_a, walk_a, atk_a))
    render_previews(mesh, arm_obj, preview_dir("mistVine"), shots_for(1.12, reach=1.3))
    export_glb(mesh, arm_obj, env_out("mistVine"))


def build_woodborer():
    obj, bm = new_mesh("borer")
    add_blob(bm, Vector((0.0, 0.10, 0.20)), (0.14, 0.22, 0.11), seed=1.3, segs=14, rings_n=8, jag=0.12)
    add_blob(bm, Vector((0.0, 0.05, 0.28)), (0.12, 0.18, 0.055), seed=2.0, segs=12, rings_n=7, jag=0.10)
    add_blob(bm, Vector((0.0, -0.14, 0.20)), (0.09, 0.085, 0.08), seed=2.7, segs=10, rings_n=7, jag=0.08)
    add_blob(bm, Vector((-0.04, -0.20, 0.22)), (0.016, 0.016, 0.014), seed=3.1, segs=7, rings_n=5, jag=0.03)
    add_blob(bm, Vector((0.04, -0.20, 0.22)), (0.016, 0.016, 0.014), seed=3.4, segs=7, rings_n=5, jag=0.03)
    add_tube(bm, [Vector((-0.03, -0.22, 0.17)), Vector((-0.05, -0.32, 0.14)), Vector((-0.035, -0.36, 0.12))], [0.014, 0.008, 0.003], 6)
    add_tube(bm, [Vector((0.03, -0.22, 0.17)), Vector((0.05, -0.32, 0.14)), Vector((0.035, -0.36, 0.12))], [0.014, 0.008, 0.003], 6)
    for side in (-1.0, 1.0):
        for y in (0.14, 0.02, -0.10):
            pts = [
                Vector((0.10 * side, y, 0.17)),
                Vector((0.18 * side, y + 0.02, 0.10)),
                Vector((0.23 * side, y + 0.01, 0.04)),
                Vector((0.24 * side, y - 0.01, 0.018)),
            ]
            add_tube(bm, pts, [0.018, 0.014, 0.009, 0.005], 6, wobble=0.06)
    mesh = finish(obj, bm)

    def paint(co):
        n = fbm(Vector((co.x * 5, co.y * 5, co.z * 5)))
        shell = mix((0.06, 0.04, 0.03), (0.14, 0.10, 0.06), 0.4 + 0.4 * n)
        if co.z > 0.20:
            shell = mix(shell, (0.16, 0.12, 0.07), 0.4)
        if abs(co.x) > 0.02 and abs(co.x) < 0.06 and co.y < -0.18 and co.z > 0.20:
            shell = (0.22, 0.32, 0.18)
        return shell

    paint_mesh(mesh, paint)
    bones = [
        ("Root", (0, 0.02, 0.04), (0, 0.02, 0.12), None),
        ("Body", (0, 0.08, 0.18), (0, -0.10, 0.20), "Root"),
        ("Head", (0, -0.14, 0.20), (0, -0.28, 0.19), "Body"),
        ("Jaw", (0, -0.26, 0.17), (0, -0.38, 0.14), "Head"),
        ("Leg.L1", (-0.10, 0.14, 0.17), (-0.24, 0.14, 0.02), "Body"),
        ("Leg.R1", (0.10, 0.14, 0.17), (0.24, 0.14, 0.02), "Body"),
        ("Leg.L2", (-0.10, 0.02, 0.17), (-0.24, 0.02, 0.02), "Body"),
        ("Leg.R2", (0.10, 0.02, 0.17), (0.24, 0.02, 0.02), "Body"),
        ("Leg.L3", (-0.10, -0.10, 0.17), (-0.24, -0.10, 0.02), "Body"),
        ("Leg.R3", (0.10, -0.10, 0.17), (0.24, -0.10, 0.02), "Body"),
    ]
    arm_obj = make_armature("WoodborerRig", bones)
    bind_manual(mesh, arm_obj)

    def idle():
        for f, t in ((1, 0.0), (16, 0.08), (32, 0.0), (48, -0.06), (64, 0.0)):
            key_rot(arm_obj, "Body", f, (0.02, 0, t * 0.3))
            key_rot(arm_obj, "Head", f, (0.04, 0, t))
            key_rot(arm_obj, "Leg.L1", f, (0.1, 0, t))
            key_rot(arm_obj, "Leg.R1", f, (0.1, 0, -t))

    def walk():
        for f, a, b in ((1, 0.25, -0.2), (8, -0.2, 0.25), (16, 0.25, -0.2)):
            key_rot(arm_obj, "Leg.L1", f, (a, 0, 0.1))
            key_rot(arm_obj, "Leg.R1", f, (b, 0, -0.1))
            key_rot(arm_obj, "Leg.L2", f, (b, 0, 0.1))
            key_rot(arm_obj, "Leg.R2", f, (a, 0, -0.1))
            key_rot(arm_obj, "Leg.L3", f, (a, 0, 0.1))
            key_rot(arm_obj, "Leg.R3", f, (b, 0, -0.1))
            key_loc(arm_obj, "Root", f, (0, 0.01, 0.01))

    def attack():
        def pose(f, head, jaw, y):
            key_rot(arm_obj, "Body", f, (head * 0.3, 0, 0))
            key_rot(arm_obj, "Head", f, (head, 0, 0))
            key_rot(arm_obj, "Jaw", f, (jaw, 0, 0))
            key_loc(arm_obj, "Root", f, (0, y, 0.01))

        pose(1, 0.04, 0.08, 0.00)
        pose(8, -0.22, 0.35, 0.03)
        pose(16, 0.38, -0.25, -0.10)
        pose(28, 0.04, 0.08, 0.00)

    idle_a = make_action(arm_obj, "Idle", idle)
    walk_a = make_action(arm_obj, "Walk", walk)
    atk_a = make_action(arm_obj, "Attack", attack)
    push_nla(arm_obj, (idle_a, walk_a, atk_a))
    render_previews(mesh, arm_obj, preview_dir("woodborer"), shots_for(0.46, reach=1.2))
    export_glb(mesh, arm_obj, env_out("woodborer"))


def build_shade():
    obj, bm = new_mesh("shade")
    body = []
    for y, z, rx, rz in (
        (0.30, 0.46, 0.11, 0.12),
        (0.16, 0.48, 0.17, 0.16),
        (0.00, 0.50, 0.19, 0.17),
        (-0.16, 0.50, 0.17, 0.16),
        (-0.30, 0.50, 0.13, 0.13),
        (-0.38, 0.54, 0.09, 0.10),
    ):
        body.append(ring_yz(0, y, z, rx, rz, 16, jag=0.10, seed=1.5 + y))
    loft(bm, body, cap_start=True, cap_end=True)
    neck = [
        Vector((0.00, -0.36, 0.56)),
        Vector((0.00, -0.44, 0.66)),
        Vector((0.00, -0.50, 0.76)),
    ]
    add_tube(bm, neck, [0.085, 0.072, 0.062], 12, wobble=0.08)
    head = []
    for y, z, rx, rz in (
        (-0.50, 0.78, 0.075, 0.07),
        (-0.58, 0.80, 0.095, 0.085),
        (-0.68, 0.76, 0.07, 0.06),
        (-0.76, 0.72, 0.032, 0.028),
    ):
        head.append(ring_yz(0, y, z, rx, rz, 14, jag=0.06, seed=8 + y))
    loft(bm, head, cap_start=True, cap_end=True)
    for side in (-1.0, 1.0):
        add_tube(
            bm,
            [Vector((0.045 * side, -0.54, 0.86)), Vector((0.06 * side, -0.52, 1.00)), Vector((0.05 * side, -0.50, 1.08))],
            [0.024, 0.014, 0.004],
            7,
        )
        for y in (-0.20, 0.18):
            pts = [
                Vector((0.11 * side, y, 0.42)),
                Vector((0.13 * side, y + 0.01, 0.26)),
                Vector((0.12 * side, y - 0.02, 0.12)),
                Vector((0.11 * side, y - 0.05, 0.02)),
            ]
            add_tube(bm, pts, [0.042, 0.032, 0.024, 0.016], 8, wobble=0.08)
    add_tube(
        bm,
        [Vector((0.00, 0.30, 0.48)), Vector((0.02, 0.44, 0.54)), Vector((0.00, 0.56, 0.46))],
        [0.032, 0.022, 0.008],
        8,
    )
    for i, y in enumerate((-0.14, -0.02, 0.10, 0.22)):
        add_tube(
            bm,
            [Vector((0.00, y, 0.64)), Vector((0.00, y + 0.01, 0.76 + 0.03 * (i % 2))), Vector((0.00, y + 0.02, 0.86))],
            [0.030, 0.016, 0.004],
            7,
            wobble=0.12,
        )
    mesh = finish(obj, bm)

    def paint(co):
        n = fbm(Vector((co.x * 3.8, co.y * 3.8, co.z * 3.2)))
        ink = mix((0.03, 0.05, 0.06), (0.08, 0.12, 0.13), 0.4 + 0.4 * n)
        if co.z > 0.70:
            ink = mix(ink, (0.10, 0.14, 0.15), 0.25)
        if n < -0.15:
            ink = mix(ink, (0.02, 0.03, 0.035), 0.5)
        return ink

    paint_mesh(mesh, paint)
    bones = [
        ("Root", (0, 0.04, 0.08), (0, 0.04, 0.22), None),
        ("Hips", (0, 0.16, 0.40), (0, 0.02, 0.46), "Root"),
        ("Spine", (0, 0.02, 0.46), (0, -0.16, 0.48), "Hips"),
        ("Chest", (0, -0.16, 0.48), (0, -0.28, 0.50), "Spine"),
        ("Neck", (0, -0.30, 0.52), (0, -0.50, 0.78), "Chest"),
        ("Head", (0, -0.50, 0.78), (0, -0.76, 0.72), "Neck"),
        ("Tail", (0, 0.30, 0.48), (0, 0.56, 0.46), "Hips"),
        ("Leg.FL", (-0.11, -0.20, 0.42), (-0.11, -0.25, 0.02), "Chest"),
        ("Leg.FR", (0.11, -0.20, 0.42), (0.11, -0.25, 0.02), "Chest"),
        ("Leg.BL", (-0.11, 0.18, 0.42), (-0.11, 0.13, 0.02), "Hips"),
        ("Leg.BR", (0.11, 0.18, 0.42), (0.11, 0.13, 0.02), "Hips"),
        ("Spike", (0, 0.00, 0.64), (0, 0.02, 0.86), "Spine"),
    ]
    arm_obj = make_armature("ShadeRig", bones)
    bind_manual(mesh, arm_obj)

    def idle():
        for f, b in ((1, 0.0), (20, 0.05), (40, 0.0), (60, -0.04), (80, 0.0)):
            key_rot(arm_obj, "Spine", f, (0.03, 0, b * 0.4))
            key_rot(arm_obj, "Neck", f, (0.04, 0, b))
            key_rot(arm_obj, "Head", f, (0.02, 0, b * 0.5))
            key_rot(arm_obj, "Tail", f, (0.08, 0, b))
            key_loc(arm_obj, "Root", f, (0, 0, 0.01 + 0.008 * abs(b)))

    def walk():
        for f, a, b in ((1, 0.28, -0.22), (10, -0.22, 0.28), (20, 0.28, -0.22)):
            key_rot(arm_obj, "Leg.FL", f, (a, 0, 0))
            key_rot(arm_obj, "Leg.FR", f, (b, 0, 0))
            key_rot(arm_obj, "Leg.BL", f, (b, 0, 0))
            key_rot(arm_obj, "Leg.BR", f, (a, 0, 0))
            key_rot(arm_obj, "Spine", f, (0.06, 0, 0.04 * a))
            key_loc(arm_obj, "Root", f, (0, 0.02, 0.02))

    def attack():
        def pose(f, crouch, neck, y, z):
            key_rot(arm_obj, "Hips", f, (crouch * 0.4, 0, 0))
            key_rot(arm_obj, "Spine", f, (crouch, 0, 0))
            key_rot(arm_obj, "Chest", f, (crouch * 0.5, 0, 0))
            key_rot(arm_obj, "Neck", f, (neck, 0, 0))
            key_rot(arm_obj, "Head", f, (neck * 0.4, 0, 0))
            key_rot(arm_obj, "Leg.FL", f, (-crouch * 0.8, 0, 0))
            key_rot(arm_obj, "Leg.FR", f, (-crouch * 0.8, 0, 0))
            key_loc(arm_obj, "Root", f, (0, y, z))

        pose(1, 0.04, 0.04, 0.00, 0.01)
        pose(8, 0.28, 0.22, 0.04, -0.04)
        pose(16, -0.22, -0.35, -0.16, 0.06)
        pose(28, 0.04, 0.04, 0.00, 0.01)

    idle_a = make_action(arm_obj, "Idle", idle)
    walk_a = make_action(arm_obj, "Walk", walk)
    atk_a = make_action(arm_obj, "Attack", attack)
    push_nla(arm_obj, (idle_a, walk_a, atk_a))
    render_previews(mesh, arm_obj, preview_dir("shade"), shots_for(1.05, reach=1.4))
    export_glb(mesh, arm_obj, env_out("shade"))


BUILDERS = {
    "moss": build_moss,
    "mite": build_mite,
    "wraith": lambda: build_humanoid(
        "wraith",
        {
            "name": "Wraith",
            "scale": 0.86,
            "height": 1.55,
            "hood": False,
            "branch": True,
            "sweep": True,
            "paint": paint_wraith,
        },
    ),
    "guest": lambda: build_humanoid(
        "guest",
        {
            "name": "Guest",
            "scale": 1.05,
            "height": 1.90,
            "hunch": 1.0,
            "wide": 1.08,
            "hood": True,
            "bowl": True,
            "hold_bowl": True,
            "moss_shoulder": True,
            "mist": False,
            "paint": paint_guest,
        },
    ),
    "pineWraith": lambda: build_humanoid(
        "pineWraith",
        {
            "name": "PineWraith",
            "scale": 0.86,
            "height": 1.55,
            "hood": True,
            "needles": True,
            "sweep": True,
            "paint": paint_pine,
        },
    ),
    "mistVine": build_mist_vine,
    "woodborer": build_woodborer,
    "shade": build_shade,
}


def main():
    kinds = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else list(BUILDERS)
    if not kinds:
        kinds = list(BUILDERS)
    for kind in kinds:
        print("====", kind)
        clear_scene()
        BUILDERS[kind]()


if __name__ == "__main__":
    main()
