#!/usr/bin/env python3
"""为 6 件新实战配饰从 Polyfork（CC BY 4.0）拉取专属模型并重染/组装成掉落小模型。

源目录：https://github.com/lucas-martinic/polyfork-catalog （CC BY 4.0，署名见 public/models/items/CREDITS.md）
下载 CDN：https://polyfork.dev/cdn/<asset-id>.glb

输出（全部为新增文件名，原有 public/models/items/*.glb 与图标 PNG 一概不动）：
  acc-pineAmulet.glb        <- Talisman（松青玉符牌 + 原银挂环）
  注：acc-windIronToken.glb 已改由 build_wind_iron_token.py 原创建模（本脚本不再生成它，防覆盖）
  acc-nightTwinBell.glb     <- Hand Bell ×2 实例并排（黄铜铃身 + 红绳柄）
  acc-guardCopperPendant.glb<- Copper Coin（方孔圆铜佩，古铜带铜绿斑）
  acc-wardenIronSeal.glb    <- Lanyard And Badge 立起（暗铜鎏金令牌挂铁链环）
  acc-bloodSoulPendant.glb  <- Power Gem（血纹暗红宝石晶坠）

用法：python3 tools/items/build_accessory_items.py
"""
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT_DIR)
import build_items as bi  # noqa: E402

OUT = os.path.join(ROOT_DIR, "../../public/models/items")
CACHE = os.path.join(tempfile.gettempdir(), "wulai-pf-acc-cache")

SOURCES = {
    "pineAmulet": ("talisman-10123f", "Talisman", "Primal Future Armory kit", "https://polyfork.dev/asset/talisman-10123f"),
    "nightTwinBell": ("hand-bell-cc0a37", "Hand Bell", "School", "https://polyfork.dev/asset/hand-bell-cc0a37"),
    "guardCopperPendant": ("copper-coin-b4ebbb", "Copper Coin", "Loot & Lode kit", "https://polyfork.dev/asset/copper-coin-b4ebbb"),
    "wardenIronSeal": ("lanyard-and-badge-941f5a", "Lanyard And Badge", "Office", "https://polyfork.dev/asset/lanyard-and-badge-941f5a"),
    "bloodSoulPendant": ("power-gem-e28c25", "Power Gem", "Primal Future Armory kit", "https://polyfork.dev/asset/power-gem-e28c25"),
}


def fetch_cached(asset_id):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, f"{asset_id}.glb")
    if not os.path.exists(p) or os.path.getsize(p) < 500:
        subprocess.run(["curl", "-fSL", "-m", "40", f"https://polyfork.dev/cdn/{asset_id}.glb", "-o", p], check=True)
    return bi.load_glb(p)


def quat_euler(rx, ry, rz):
    # XYZ 内旋顺序四元数
    cx, sx = math.cos(rx * 0.5), math.sin(rx * 0.5)
    cy, sy = math.cos(ry * 0.5), math.sin(ry * 0.5)
    cz, sz = math.cos(rz * 0.5), math.sin(rz * 0.5)
    x = sx * cy * cz + cx * sy * sz
    y = cx * sy * cz - sx * cy * sz
    z = cx * cy * sz + sx * sy * cz
    w = cx * cy * cz - sx * sy * sz
    return [x, y, z, w]


def wrap_roots(doc, root_indices, translation=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    nodes = doc.setdefault("nodes", [])
    node = {"name": "AccWrapper", "children": list(root_indices), "translation": list(translation)}
    q = quat_euler(*rot)
    if any(abs(v) > 1e-9 for v in q[:3]):
        node["rotation"] = q
    if abs(scale - 1.0) > 1e-9:
        node["scale"] = [scale, scale, scale]
    nodes.append(node)
    return len(nodes) - 1


def duplicate_all_nodes(doc):
    old = list(doc.get("nodes", []))
    mapping = {}
    for i, n in enumerate(old):
        cp = dict(n)
        if "children" in n:
            cp["children"] = list(n["children"])
        doc["nodes"].append(cp)
        mapping[i] = len(doc["nodes"]) - 1
    for orig_idx, new_idx in mapping.items():
        ch = old[orig_idx].get("children")
        if ch is not None:
            doc["nodes"][new_idx]["children"] = [mapping[c] for c in ch]
    return [mapping[r] for r in doc["scenes"][0]["nodes"]]


def recolor_with_pos(doc, binary, fn):
    for mi, mesh in enumerate(doc.get("meshes", [])):
        for pi, prim in enumerate(mesh.get("primitives", [])):
            ai = prim.get("attributes", {}).get("COLOR_0")
            if ai is None:
                continue
            p_ai = prim["attributes"]["POSITION"]
            p_acc = doc["accessors"][p_ai]
            p_bv = doc["bufferViews"][p_acc["bufferView"]]
            p_off = p_bv.get("byteOffset", 0) + p_acc.get("byteOffset", 0)
            p_stride = p_bv.get("byteStride", 12)
            positions = [struct.unpack_from("<3f", binary, p_off + k * p_stride) for k in range(p_acc["count"])]

            slot = (mi, pi, ai, 0, 0, 0, 0, 0, "", 1.0)
            for s in bi.color_slots(doc, binary):
                if s[0] == mi and s[1] == pi and s[2] == ai:
                    slot = s
                    break
            cols = bi.read_colors(doc, binary, slot)
            out = []
            for idx, c in enumerate(cols):
                pos = positions[idx] if idx < len(positions) else (0.0, 0.0, 0.0)
                nc = fn(mi, c, pos)
                out.append(nc + (c[3],) if len(nc) == 3 else nc)
            bi.write_colors(doc, binary, slot, out)


def luma_tint(c, target, ref_lum, min_k=0.25, max_k=1.5):
    k = max(min_k, min(max_k, bi.lum(c) / max(1e-5, ref_lum)))
    return bi.mul(target, k)


def build_one(key):
    aid = SOURCES[key][0]
    doc, binary, chunks = fetch_cached(aid)
    old_roots = list(doc["scenes"][0]["nodes"])

    if key == "pineAmulet":
        blue_ref = bi.lum(bi.s2l("#3364a0"))
        cyan_ref = bi.lum(bi.s2l("#5de9ff"))
        jade = bi.s2l("#35c783")
        jade_hi = bi.s2l("#9fffc8")
        metal_tint = bi.s2l("#d5dde8")

        def fn(mi, c, pos):
            if bi.near(c, bi.s2l("#3364a0"), 0.055):
                return luma_tint(c, jade, blue_ref, 0.55, 1.25)
            if bi.near(c, bi.s2l("#5de9ff"), 0.08):
                return luma_tint(c, jade_hi, cyan_ref, 0.75, 1.2)
            return c

        recolor_with_pos(doc, binary, fn)

    elif key == "nightTwinBell":
        brass = bi.s2l("#e8b948")
        handle_red = bi.s2l("#bd322b")
        ref_bell = bi.lum(bi.s2l("#b88b5a"))
        ref_handle = bi.lum(bi.s2l("#d8ccb3"))

        def fn(mi, c, pos):
            # 铃身是暖棕色系（红 > 绿 > 蓝），改染黄铜；奶白手柄改染红绳柄
            if c[0] > c[1] and c[1] > c[2] and (c[0] - c[2]) > 0.03:
                return luma_tint(c, brass, ref_bell, 0.45, 1.35)
            if bi.lum(c) > 0.3:
                return luma_tint(c, handle_red, ref_handle, 0.45, 1.3)
            return c

        recolor_with_pos(doc, binary, fn)
        # 计算原始模型局部包围盒，把两个铃紧凑对称地摆在中心两侧
        minx = miny = minz = 1e9
        maxx = maxy = maxz = -1e9
        for mesh in doc.get("meshes", []):
            for prim in mesh.get("primitives", []):
                pa = doc["accessors"][prim["attributes"]["POSITION"]]
                for mm in pa.get("min", []): pass
                mn, mx = pa.get("min"), pa.get("max")
                if mn and mx:
                    minx, miny, minz = min(minx, mn[0]), min(miny, mn[1]), min(minz, mn[2])
                    maxx, maxy, maxz = max(maxx, mx[0]), max(maxy, mx[1]), max(maxz, mx[2])
        cx, cy, cz = (minx + maxx) * 0.5, (miny + maxy) * 0.5, (minz + maxz) * 0.5
        sep = max(0.05, (maxx - minx) * 0.52)
        roots_b = duplicate_all_nodes(doc)
        p_a = wrap_roots(doc, old_roots, translation=(-sep - cx, -cy, -cz), rot=(0, 0.22, -0.1))
        p_b = wrap_roots(doc, roots_b, translation=(sep - cx, -cy, -cz), rot=(0, -0.22, 0.1))
        doc["scenes"][0]["nodes"] = [p_a, p_b]

    elif key == "guardCopperPendant":
        copper = bi.s2l("#d99a48")
        patina = bi.s2l("#67997d")
        ref_c = bi.lum(bi.s2l("#ebab8a"))

        def fn(mi, c, pos):
            # 铜绿斑（绿色分量占比高的）保留铜绿，其余古铜重染
            if c[1] > c[0] * 0.85 and c[1] > c[2]:
                return bi.mul(patina, max(0.6, min(1.2, bi.lum(c) / bi.lum(bi.s2l("#97b7a5")))))
            return luma_tint(c, copper, ref_c, 0.5, 1.2)

        recolor_with_pos(doc, binary, fn)

    elif key == "wardenIronSeal":
        plate = bi.s2l("#c58e3c")
        ref_plate = bi.lum(bi.s2l("#dddfe0"))
        gold_em = bi.s2l("#f5d16a")

        def fn(mi, c, pos):
            hex_l = bi.lum(c)
            if c[1] > c[0] and c[1] > c[2] and c[1] > 0.12:
                # 青色徽记 -> 金印纹
                return bi.mul(gold_em, max(0.7, min(1.3, hex_l / 0.25)))
            if hex_l > bi.lum(bi.s2l("#a0a8b2")):
                # 亮白牌面 -> 古铜牌面
                return luma_tint(c, plate, ref_plate, 0.5, 1.2)
            # 深色外框与铁链 -> 暗铁古铜色
            return bi.mul(c, 0.72)

        recolor_with_pos(doc, binary, fn)
        # 原挂牌平放在水平面、链环在 -X 一侧：绕 Z 转 -90° 使挂牌竖立、链环朝上
        w = wrap_roots(doc, old_roots, translation=(0, 0, 0), rot=(math.pi * 0.5, 0, 0))
        doc["scenes"][0]["nodes"] = [w]

    elif key == "bloodSoulPendant":
        ruby = bi.s2l("#cf1834")
        vein = bi.s2l("#7c0b22")
        base_l = bi.lum(bi.s2l("#9f474c"))

        def fn(mi, c, pos):
            x, y, z = pos
            wave = math.sin(y * 8.5 + x * 11.0) + 0.55 * math.sin(x * 21.0 - z * 15.0 + y * 5.0)
            if wave > 0.42:
                return vein
            k = max(0.65, min(1.35, (bi.lum(c) / max(1e-4, base_l)) * 0.9 + 0.2))
            return bi.mul(ruby, k)

        recolor_with_pos(doc, binary, fn)

    out_path = os.path.join(OUT, f"acc-{key}.glb")
    bi.save_glb(out_path, doc, binary, chunks)
    # 结构自检：meshes[0].primitives[0] 必须有 POSITION 与 COLOR_0
    rb = open(out_path, "rb").read()
    jlen = struct.unpack_from("<I", rb, 12)[0]
    import json
    j = json.loads(rb[20:20 + jlen].decode("utf-8"))
    attrs = j["meshes"][0]["primitives"][0]["attributes"]
    assert "POSITION" in attrs and "COLOR_0" in attrs, out_path
    print(f"built acc-{key}.glb ({os.path.getsize(out_path)//1024} KB)")


def main():
    for key in SOURCES:
        build_one(key)


if __name__ == "__main__":
    main()
