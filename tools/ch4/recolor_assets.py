"""第四章乱石坡 / 断碑岭·听风台 GitHub 素材顶点色统一调色脚本。

素材来源：Polyfork（GitHub 目录库 lucas-martinic/polyfork-catalog，CC BY 4.0）。
做法与 tools/items/build_items.py 一致：只改 COLOR_0 顶点色，保留原始网格、法线、节点层级与非压缩 GLB 格式（兼容 InstancedPack 裸 GLTFLoader）。
"""
import json
import os
import struct

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/models/ch4')


def load_glb(path):
    raw = open(path, 'rb').read()
    magic, version, length = struct.unpack_from('<III', raw, 0)
    assert magic == 0x46546C67, path
    pos = 12
    chunks = []
    while pos < length:
        clen, ctype = struct.unpack_from('<II', raw, pos)
        chunks.append([ctype, bytearray(raw[pos + 8: pos + 8 + clen])])
        pos += 8 + clen
    doc = json.loads(bytes(chunks[0][1]).decode('utf-8'))
    binary = next(c[1] for c in chunks if c[0] == 0x004E4942)
    return doc, bytearray(binary), chunks


def save_glb(path, doc, binary, chunks):
    j = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    j += b' ' * ((4 - len(j) % 4) % 4)
    chunks[0][1] = bytearray(j)
    for c in chunks:
        if c[0] == 0x004E4942:
            c[1] = bytearray(binary)
    total = 12 + sum(8 + len(c[1]) for c in chunks)
    out = bytearray(struct.pack('<III', 0x46546C67, 2, total))
    for ctype, data in chunks:
        out += struct.pack('<II', len(data), ctype) + data
    open(path, 'wb').write(out)


def srgb_to_linear(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def hex_lin(h):
    h = h.lstrip('#')
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))


def recolor(path, fn):
    doc, binary, chunks = load_glb(path)
    changed = 0
    for mesh in doc.get('meshes', []):
        for prim in mesh.get('primitives', []):
            ai = prim.get('attributes', {}).get('COLOR_0')
            if ai is None:
                continue
            acc = doc['accessors'][ai]
            bv = doc['bufferViews'][acc['bufferView']]
            comp = acc['componentType']
            ncomp = 4 if acc['type'] == 'VEC4' else 3
            stride = bv.get('byteStride', (2 if comp == 5123 else 4) * ncomp)
            base_off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
            ctype_code = 'H' if comp == 5123 else 'B' if comp == 5121 else 'f'
            is_norm = acc.get('normalized', False) or comp in (5123, 5121)
            scale_max = 65535.0 if comp == 5123 else 255.0 if comp == 5121 else 1.0

            def read(i):
                off = base_off + i * stride
                vals = struct.unpack_from('<' + ctype_code * ncomp, binary, off)
                return tuple(v / scale_max if is_norm else v for v in vals)

            def write(i, rgba):
                off = base_off + i * stride
                vals = [max(0, min(scale_max, round(v * scale_max))) if comp in (5123, 5121) else v for v in rgba]
                struct.pack_into('<' + ctype_code * ncomp, binary, off, *vals)

            for i in range(acc['count']):
                rgba = read(i)
                out = fn(rgba[:3], i)
                if out is not None:
                    write(i, tuple(out) + (rgba[3],) if ncomp == 4 else tuple(out))
                    changed += 1
    save_glb(path, doc, binary, chunks)
    print(f'{os.path.basename(path)}: recolored {changed} verts')


def near(c, target, tol=0.07):
    return max(abs(c[i] - target[i]) for i in range(3)) <= tol


if __name__ == '__main__':
    # 1. 悬索桥：朱红桥塔/栏杆 -> 风化深栗铁木色；浅灰水泥踏板 -> 深浅交替旧木板；黑铁件保留深色
    red_old = (0.45, 0.11, 0.05)
    slab_old = (0.85, 0.81, 0.78)
    wood_a = hex_lin('#7d6248')
    wood_b = hex_lin('#5d4734')
    timber_dark = hex_lin('#4b3626')
    def bridge_fn(c, i):
        if near(c, red_old, 0.08):
            # 老栗木塔架带铁锈暖调
            return timber_dark
        if near(c, slab_old, 0.08):
            # 按顶点位置哈希让相邻木板深浅交错
            return wood_a if (i * 37 % 11) < 6 else wood_b
        return None
    recolor(os.path.join(ROOT, 'suspension-footbridge.glb'), bridge_fn)

    # 2. 雷劈枯木：亮绿藤叶压成灰褐干苔，主干保持焦黑
    def snag_fn(c, i):
        if c[1] > c[0] * 1.4 and c[1] > c[2] * 1.3 and c[1] > 0.08:
            m = hex_lin('#5c5f4a')
            return (m[0] * 0.9, m[1] * 0.9, m[2] * 0.9)
        return None
    recolor(os.path.join(ROOT, 'lightning-dead-snag.glb'), snag_fn)

    # 3. 裸根：亮橙棕树根压成风化深褐松根色
    root_target = hex_lin('#5c4635')
    def root_fn(c, i):
        lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
        if c[0] > c[2] * 1.5 and c[1] > c[2] * 1.2:
            f = 0.75 + 0.5 * min(1.0, lum * 4)
            return (root_target[0] * f, root_target[1] * f, root_target[2] * f)
        return None
    recolor(os.path.join(ROOT, 'exposed-roots.glb'), root_fn)
