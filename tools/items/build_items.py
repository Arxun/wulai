"""从 Polyfork 的 CC-BY 小道具 GLB 生成地上的药品 / 饰品 / 护具掉落模型。

源文件来自 GitHub 目录仓库 `lucas-martinic/polyfork-catalog` 的资产 CDN：
  https://polyfork.dev/cdn/<asset-id>.glb
用法：
  python3 tools/items/build_items.py [--source /tmp/pf-items]

输出：public/models/items/*.glb（保留原顶点色，只改液体 / 皮革颜色）。
"""
import argparse
import json
import math
import os
import struct
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "../../public/models/items")
CACHE = os.path.join(ROOT, ".cache")


def load_glb(path):
    raw = open(path, "rb").read()
    magic, version, length = struct.unpack_from("<III", raw, 0)
    assert magic == 0x46546C67, path
    pos = 12
    chunks = []
    while pos < length:
        clen, ctype = struct.unpack_from("<II", raw, pos)
        chunks.append([ctype, bytearray(raw[pos + 8: pos + 8 + clen])])
        pos += 8 + clen
    doc = json.loads(bytes(chunks[0][1]).decode("utf-8"))
    bin_chunk = next(c for c in chunks if c[0] == 0x004E4942)
    return doc, bin_chunk[1], chunks


def save_glb(path, doc, binary, chunks):
    j = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    j += b" " * ((4 - len(j) % 4) % 4)
    chunks[0][1] = bytearray(j)
    for c in chunks:
        if c[0] == 0x004E4942:
            c[1] = bytearray(binary)
    total = 12 + sum(8 + len(c[1]) for c in chunks)
    out = bytearray(struct.pack("<III", 0x46546C67, 2, total))
    for ctype, data in chunks:
        out += struct.pack("<II", len(data), ctype) + data
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    open(path, "wb").write(out)


def color_slots(doc, binary):
    """yield (mesh_idx, prim_idx, accessor, offset, stride, component_type, ncomp, count, fmt, scale)."""
    for mi, mesh in enumerate(doc.get("meshes", [])):
        for pi, prim in enumerate(mesh.get("primitives", [])):
            ai = prim.get("attributes", {}).get("COLOR_0")
            if ai is None:
                continue
            acc = doc["accessors"][ai]
            bv = doc["bufferViews"][acc["bufferView"]]
            ct = acc["componentType"]
            ncomp = {"VEC3": 3, "VEC4": 4}[acc["type"]]
            fmt = {5126: "f", 5123: "H", 5121: "B"}[ct]
            scale = 1.0 if ct == 5126 else (65535.0 if ct == 5123 else 255.0)
            size = struct.calcsize("<" + fmt) * ncomp
            off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
            stride = bv.get("byteStride", size)
            yield mi, pi, ai, off, stride, ct, ncomp, acc["count"], fmt, scale


def read_colors(doc, binary, slot):
    mi, pi, ai, off, stride, ct, ncomp, count, fmt, scale = slot
    cols = []
    for i in range(count):
        v = struct.unpack_from("<" + fmt * ncomp, binary, off + i * stride)
        cols.append(tuple(x / scale for x in v[:3]) + ((v[3] / scale,) if ncomp == 4 else (1.0,)))
    return cols


def write_colors(doc, binary, slot, cols):
    mi, pi, ai, off, stride, ct, ncomp, count, fmt, scale = slot
    for i, c in enumerate(cols):
        vals = [c[0], c[1], c[2]] + ([c[3]] if ncomp == 4 else [])
        if ct != 5126:
            vals = [max(0, min(scale, round(v * scale))) for v in vals]
        struct.pack_into("<" + fmt * ncomp, binary, off + i * stride, *vals)


def s2l(h):
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def near(c, d, tol=0.06):
    return all(abs(c[i] - d[i]) <= tol for i in range(3))


def add(a, b):
    return tuple(a[i] + b[i] for i in range(3))


def mul(a, k):
    return tuple(a[i] * k for i in range(3))


def mix(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def lum(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def glass_tint(target, base=None):
    base = base or (0.11, 0.12, 0.14)
    return add(mul(target, 0.30), base)


def fetch(asset_id, source_dir):
    if source_dir:
        p = os.path.join(source_dir, asset_id + ".glb")
        if os.path.exists(p):
            return (load_glb(p), None)
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, asset_id + ".glb")
    if not os.path.exists(p):
        urllib.request.urlretrieve(f"https://polyfork.dev/cdn/{asset_id}.glb", p)
    return (load_glb(p), None)


def recolor_each(doc, binary, fn):
    for slot in list(color_slots(doc, binary)):
        cols = read_colors(doc, binary, slot)
        write_colors(doc, binary, slot, [fn(slot[0], c) for c in cols])


def generate(asset_id, source_dir, out_name, fn=None):
    (doc, binary, chunks), _ = fetch(asset_id, source_dir)
    if fn:
        recolor_each(doc, binary, fn)
    save_glb(os.path.join(OUT, out_name), doc, binary, chunks)
    print(out_name, os.path.getsize(os.path.join(OUT, out_name)) // 1024, "KB")


def potion_vial(asset, source_dir, out_name, liquid, seal=None):
    """corked-potion-vial: mesh0 玻璃，mesh1 里有深蓝药液 + 软木/封蜡。"""
    (doc, binary, chunks), _ = fetch(asset, source_dir)
    for slot in list(color_slots(doc, binary)):
        cols = read_colors(doc, binary, slot)
        mi = slot[0]
        new = []
        for c in cols:
            if mi == 0:
                new.append(glass_tint(liquid) + (c[3],))
            elif mi == 1 and near(c, (0.09, 0.15, 0.22)):
                new.append(liquid + (c[3],))
            else:
                new.append(c)
        write_colors(doc, binary, slot, new)
    save_glb(os.path.join(OUT, out_name), doc, binary, chunks)
    print(out_name, os.path.getsize(os.path.join(OUT, out_name)) // 1024, "KB")


def alchemy_flask(asset, source_dir, out_name, liquid):
    """alchemy-flask: mesh0 里紫色药液，mesh1 玻璃。"""
    (doc, binary, chunks), _ = fetch(asset, source_dir)
    for slot in list(color_slots(doc, binary)):
        cols = read_colors(doc, binary, slot)
        mi = slot[0]
        new = []
        for c in cols:
            if mi == 0 and near(c, (0.35, 0.09, 0.56)):
                new.append(liquid + (c[3],))
            elif mi == 1:
                new.append(glass_tint(liquid, (0.12, 0.12, 0.12)) + (c[3],))
            else:
                new.append(c)
        write_colors(doc, binary, slot, new)
    save_glb(os.path.join(OUT, out_name), doc, binary, chunks)
    print(out_name, os.path.getsize(os.path.join(OUT, out_name)) // 1024, "KB")


def tagged_bottle(asset, source_dir, out_name, liquid):
    """potion-bottle-099ad7: mesh0 玻璃，mesh1 药液，后几块是木牌/标签/软木。"""
    (doc, binary, chunks), _ = fetch(asset, source_dir)
    for slot in list(color_slots(doc, binary)):
        cols = read_colors(doc, binary, slot)
        mi = slot[0]
        new = []
        for c in cols:
            if mi == 0:
                new.append(glass_tint(liquid) + (c[3],))
            elif mi == 1:
                new.append(liquid + (c[3],))
            else:
                new.append(c)
        write_colors(doc, binary, slot, new)
    save_glb(os.path.join(OUT, out_name), doc, binary, chunks)
    print(out_name, os.path.getsize(os.path.join(OUT, out_name)) // 1024, "KB")


def round_bottle(asset, source_dir, out_name, liquid):
    """potion-bottle-b28245: 单网格，绿色药液 / 浅青玻璃 / 软木。"""
    (doc, binary, chunks), _ = fetch(asset, source_dir)

    def fn(mi, c):
        if near(c, (0.05, 0.87, 0.14), 0.08):
            return liquid + (c[3],)
        if near(c, (0.52, 0.79, 0.87), 0.08):
            return (0.36, 0.60, 0.84, c[3])
        return c

    recolor_each(doc, binary, fn)
    save_glb(os.path.join(OUT, out_name), doc, binary, chunks)
    print(out_name, os.path.getsize(os.path.join(OUT, out_name)) // 1024, "KB")


def red_rope(asset, source_dir, out_name):
    (doc, binary, chunks), _ = fetch(asset, source_dir)
    target = s2l("#b83a2d")
    hi = 0.34  # 原色最亮一组的大致亮度

    def fn(mi, c):
        k = max(0.0, min(1.55, lum(c) / hi))
        return mul(target, k) + (c[3],)

    recolor_each(doc, binary, fn)
    save_glb(os.path.join(OUT, out_name), doc, binary, chunks)
    print(out_name, os.path.getsize(os.path.join(OUT, out_name)) // 1024, "KB")


def armor_pouch(asset, source_dir, out_name, target_hex):
    (doc, binary, chunks), _ = fetch(asset, source_dir)
    target = s2l(target_hex)

    def fn(mi, c):
        # 只改皮面两组棕色；搭扣 / 缝线 / 深色阴影保留。
        if near(c, (0.36, 0.18, 0.1), 0.045):
            return mul(target, 1.05) + (c[3],)
        if near(c, (0.18, 0.1, 0.06), 0.04):
            return mul(target, 0.48) + (c[3],)
        return c

    recolor_each(doc, binary, fn)
    save_glb(os.path.join(OUT, out_name), doc, binary, chunks)
    print(out_name, os.path.getsize(os.path.join(OUT, out_name)) // 1024, "KB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default="")
    args = ap.parse_args()
    src = args.source or None
    # 五档恢复药
    potion_vial("corked-potion-vial-a6e7e9", src, "potion-hp.glb", s2l("#e2453a"))
    alchemy_flask("alchemy-flask-b1b4fb", src, "potion-hpMid.glb", s2l("#ef9a2a"))
    tagged_bottle("potion-bottle-099ad7", src, "potion-hpBig.glb", s2l("#a04ae0"))
    round_bottle("potion-bottle-b28245", src, "potion-mp.glb", s2l("#3d8adf"))
    tagged_bottle("potion-bottle-099ad7", src, "potion-mpBig.glb", s2l("#2f63c8"))
    # 临时增益药
    alchemy_flask("alchemy-flask-b1b4fb", src, "buff-atkPowder.glb", s2l("#e65c24"))
    generate("treat-jar-49b8c4", src, "buff-defOintment.glb")
    generate("cazuela-pot-79f0ee", src, "buff-giantSoup.glb")
    generate("healing-herb-bundle-4d9724", src, "buff-focusIncense.glb")
    # 饰品
    red_rope("rope-knot-f7b0d9", src, "acc-zhouKnot.glb")
    generate("leather-belt-pouch-670fca", src, "acc-asangKit.glb")
    generate("kite-spool-with-hilo-fe7e05", src, "acc-xiaomanSpool.glb")
    generate("hooded-lantern-b60021", src, "acc-oldDreamLamp.glb")
    generate("fallen-oak-leaf-5b15fe", src, "acc-xuanyiLeaf.glb")
    # 衣甲掉落：同用小皮囊，按衣甲主色染皮面
    for key, color in (
        ("cloth", "#9a8f7a"),
        ("strawCloak", "#a28a5c"),
        ("padded", "#8f7c68"),
        ("leather", "#7b5a40"),
        ("daoRobe", "#8a9799"),
        ("cityMail", "#6f7478"),
        ("bloodVest", "#7a4a58"),
    ):
        armor_pouch("leather-belt-pouch-670fca", src, f"armor-{key}.glb", color)


if __name__ == "__main__":
    main()
