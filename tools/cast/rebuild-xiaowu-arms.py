"""Offline mesh repair for xiaowu.glb; see requirements-rig.txt."""
import argparse
import json
import struct
from collections import defaultdict, deque
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, JpegImagePlugin
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.signal import fftconvolve
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes


WRIST_RISE = .062


def smooth(lo, hi, x):
    a = np.clip((x - lo) / (hi - lo), 0, 1)
    return a * a * (3 - 2 * a)


def read(path):
    data = path.read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + size])
    start = 28 + size
    iv, pv, tv, uv = doc['bufferViews'][:4]

    def array(view, dtype, n):
        begin = start + view['byteOffset']
        return np.frombuffer(data[begin:begin + view['byteLength']], dtype).reshape(-1, n)

    jpg = data[start + tv['byteOffset']:start + tv['byteOffset'] + tv['byteLength']]
    return doc, array(pv, '<f4', 3), array(iv, '<u4', 3), array(uv, '<f4', 2), jpg


def fit_arm(sign):
    # Relaxed arm, palm facing the outer trouser seam; thumb towards the front.
    # Entries are center x, height, depth, cross-section X and Z radii.
    points = np.array([
        [.093, .277, -.071, .012, .023],
        [.103, .258, -.069, .026, .038],
        [.110, .235, -.067, .033, .045],
        [.119, .207, -.064, .034, .044],
        [.128, .170, -.065, .030, .038],
        [.135, .126, -.062, .028, .034],
        [.137, .091, -.053, .030, .036],
        [.139, .060, -.045, .031, .035],
        [.142, .037, -.039, .026, .032],
        [.143, .024, -.036, .021, .025],
        [.144, .018, -.035, .018, .020],
        [.144, .010, -.034, .017, .0185],
        [.144, -.056 + WRIST_RISE, -.034, .016, .0175],
    ])
    points[:, 0] *= sign
    return points


def sleeve_profile(sign, height):
    keys = fit_arm(sign)[::-1]
    return np.moveaxis(PchipInterpolator(keys[:, 1], keys[:, [0, 2, 3, 4]])(height), -1, 0)


def sleeve_height(t):
    profile = fit_arm(1)
    return profile[0, 1] + t*(profile[-1, 1] - profile[0, 1])


def shoulder_seam(theta):
    # The armhole is high over the shoulder and lower toward the armpit.
    return .103 + .094*(1 - np.cos(theta)) + .013*np.sin(theta)


def cloth_folds(theta, t):
    # Broad, non-repeating gathers where the fabric pools over the elastic.
    front, back = np.maximum(0, np.sin(theta)), np.maximum(0, -np.sin(theta))
    upper = t - (.33 + .095*np.sin(theta-.65))
    elbow = t - (.57 + .079*np.sin(theta))
    gather = t - (.80 + .081*np.sin(theta + .35))
    cuff = t - (.89 - .025*np.sin(theta))
    return ((.026 + .024*back)*np.exp(-(upper/.056)**2)
            - (.012 + .020*back)*np.exp(-((upper+.048)/.035)**2)
            + (.031 + .061*front)*np.exp(-(elbow/.064)**2)
            - (.020 + .046*front)*np.exp(-((elbow+.049)/.031)**2)
            + (.036 + .054*back)*np.exp(-(gather/.044)**2)
            - .041*np.exp(-((gather+.043)/.031)**2)
            + (.026 + .057*front)*np.exp(-(cuff/.030)**2))


def hand_joints(sign):
    x = sign * .144
    wrist = [x, -.054, -.034]
    specs = [
        ('Thumb', [[x - sign * .004, -.075, -.020], [x - sign * .007, -.092, -.005],
                   [x - sign * .010, -.103, -.005], [x - sign * .012, -.116, -.008]], [.0071, .0063, .0054, .0037]),
        ('Index', [[x, -.099, -.020], [x - sign * .001, -.118, -.019],
                   [x - sign * .006, -.134, -.020], [x - sign * .011, -.143, -.022]], [.0056, .0049, .0045, .0030]),
        ('Middle', [[x, -.101, -.032], [x - sign * .001, -.121, -.032],
                    [x - sign * .007, -.138, -.033], [x - sign * .012, -.148, -.034]], [.0058, .0051, .0045, .0032]),
        ('Ring', [[x, -.100, -.044], [x - sign * .002, -.118, -.045],
                  [x - sign * .008, -.133, -.045], [x - sign * .013, -.142, -.046]], [.0054, .0048, .0042, .0030]),
        ('Little', [[x - sign * .001, -.095, -.054], [x - sign * .004, -.111, -.056],
                    [x - sign * .009, -.123, -.056], [x - sign * .013, -.134, -.055]], [.0048, .0043, .0038, .0028]),
    ]
    wrist[1] += WRIST_RISE
    for _, points, _ in specs:
        for point in points:
            point[1] += WRIST_RISE
    return wrist, specs


def cut_field(verts, sign):
    x, y, z = verts.T
    # Move the blade above the shoulder and below the pockets, where the source
    # mesh is preserved. Its envelope follows the side of the jacket in between.
    limit = np.interp(y, [-.15, -.113, -.076, -.038, .025, .125, .171, .196, .215, .239],
                      [.30, .30, .105, .093, .087, .085, .087, .096, .112, .30])
    limit += .011 * np.clip((z + .076) / .064, -.8, 1.0) ** 2
    if sign < 0:
        # The source right hand penetrates farther into the front pocket.
        # Remove that strip before closing the seam, not just its skin color.
        limit -= .026 * (smooth(-.071,-.046,y)*(1-smooth(-.013,.009,y))
                         * smooth(-.056,-.033,z)*(1-smooth(.004,.023,z)))
    return sign * x - limit


def ear_clip(points):
    """Triangulate the (y,z)-projection of a cut loop, including concavities."""
    p = np.asarray(points, dtype=np.float64)
    valid = list(range(len(p)))
    cross = lambda x, y: x[..., 0] * y[..., 1] - x[..., 1] * y[..., 0]
    if np.sum(cross(p, np.roll(p, -1, axis=0))) < 0:
        valid.reverse()
    tris = []
    while len(valid) > 3:
        ids = np.asarray(valid)
        q = p[ids]
        a = np.roll(q, 1, axis=0)
        c = np.roll(q, -1, axis=0)
        z = cross(q - a, c - a)
        ears = np.flatnonzero(z > 1e-13)
        # Clip larger ears first so tiny collinear mesh edges don't stall it.
        ears = ears[np.argsort(-z[ears])]
        for i in ears:
            hit = ((cross(q[i] - a[i], q - a[i]) > 1e-13)
                   & (cross(c[i] - q[i], q - q[i]) > 1e-13)
                   & (cross(a[i] - c[i], q - c[i]) > 1e-13))
            if not np.any(hit):
                tris.append((valid[(i - 1) % len(valid)], valid[i], valid[(i + 1) % len(valid)]))
                valid.pop(i)
                break
        else:
            # Thin collinear slivers on a textured seam have negligible area.
            i = int(np.argmin(np.abs(z)))
            if abs(z[i]) > 2e-8:
                raise ValueError('Non-simple sleeve cut contour')
            valid.pop(i)
    if len(valid) == 3:
        tris.append(tuple(valid))
    return np.asarray(tris, dtype=np.uint32)


def clip_body(xyz, tris, uv):
    points = list(xyz)
    coords = list(uv)
    source_faces = tris.copy()
    caps = []
    for sign in (-1, 1):
        field = cut_field(np.asarray(points), sign)
        t = field[source_faces]
        fully_kept = (t <= 0).all(axis=1)
        crossing = (t <= 0).any(axis=1) & ~fully_kept
        faces = [source_faces[fully_kept]]
        fragments = []
        hit = {}
        boundary = defaultdict(set)

        def part(a, b):
            edge = tuple(sorted((a, b)))
            if edge not in hit:
                t = field[a] / (field[a] - field[b])
                hit[edge] = len(points)
                points.append(points[a] + (points[b] - points[a]) * t)
                coords.append(coords[a] + (coords[b] - coords[a]) * t)
            return hit[edge]

        vertices = {}
        make_key = lambda i: tuple(np.round(points[i], 6))
        for face in source_faces[crossing]:
            poly, border = [], []
            for a, b in zip(np.roll(face, 1), face):
                if (field[a] <= 0) != (field[b] <= 0):
                    i = part(a, b)
                    poly.append(i)
                    border.append(i)
                if field[b] <= 0:
                    poly.append(b)
            fragments.extend((poly[0], poly[j], poly[j+1]) for j in range(1, len(poly)-1))
            if len(border) == 2:
                a, b = [make_key(i) for i in border]
                if a != b:
                    vertices[a], vertices[b] = border
                    boundary[a].add(b)
                    boundary[b].add(a)
        if fragments:
            faces.append(np.asarray(fragments, dtype=np.uint32))
        source_faces = np.concatenate(faces)
        loops = []
        edges = {tuple(sorted((a, b))) for a, ns in boundary.items() for b in ns}
        while edges:
            start, nxt = min(edges)
            edges.remove((start, nxt))
            out = [start]
            while nxt != start and nxt not in out:
                out.append(nxt)
                options = sorted(a for a in boundary[nxt] if tuple(sorted((a, nxt))) in edges)
                if not options:
                    break
                dest = options[0]
                edges.remove(tuple(sorted((dest, nxt))))
                nxt = dest
            if len(out) >= 3 and nxt == start:
                border = [vertices[k] for k in out]
                loop = np.array([points[i] for i in border])
                if np.ptp(loop[:, 1]) * np.ptp(loop[:, 2]) > 3e-7:
                    loops.append((loop, np.array([coords[i] for i in border])))
        print(f'side {sign}: {len(loops)} closed cap loops')
        for loop, border_uv in loops:
            caps.append((sign, loop, border_uv))
    return np.asarray(points), source_faces, np.asarray(coords), caps


class Atlas:
    def __init__(self, uv, faces, jpeg):
        im = Image.new('L', (512, 512))
        draw = ImageDraw.Draw(im)
        for t in (uv[faces] * 511):
            draw.polygon([tuple(pt) for pt in t], fill=255)
        self.occupied = np.asarray(im.filter(ImageFilter.MaxFilter(7))) > 0
        self.rgb = np.array(jpeg.convert('RGB'))
        self.rectangles = []

    def add(self, patch):
        h, w = patch.shape[:2]
        assert h % 8 == w % 8 == 0
        # The placement is UV-aware. Reserve four extra texels inside a
        # 24-pixel guard band for bilinear sampling and coarse mip levels.
        hh, ww = h // 8 + 4, w // 8 + 4
        covered = fftconvolve(self.occupied.astype(np.float32), np.ones((hh, ww)), mode='valid')
        valid = np.argwhere(covered < .2)
        if not len(valid):
            raise ValueError(f'No unused atlas space for {w}x{h}')
        y, x = valid[0]
        self.occupied[y:y+hh, x:x+ww] = True
        py, px = 8*y + 16, 8*x + 16
        self.rgb[py:py+h, px:px+w] = np.uint8(np.clip(patch, 0, 255))
        self.rectangles.append((py, px, h, w))

        def uv(u, v):
            return np.stack(((px + 4 + u*(w-9))/4095, (py + 4 + v*(h-9))/4095), axis=-1)
        return uv

    def encode(self, jpeg, original):
        import jpeglib

        trial = BytesIO()
        Image.fromarray(self.rgb).save(trial, format='JPEG', optimize=True, qtables=jpeg.quantization,
                                        subsampling=JpegImagePlugin.get_sampling(jpeg))
        # Preserve the tuned face and all other original texture blocks exactly.
        with TemporaryDirectory(prefix='xiaowu-atlas-') as work:
            src, patch, out = [Path(work) / n for n in ('src.jpg', 'patch.jpg', 'out.jpg')]
            src.write_bytes(original)
            patch.write_bytes(trial.getvalue())
            base = jpeglib.read_dct(str(src))
            edited = jpeglib.read_dct(str(patch))
            np.testing.assert_array_equal(base.qt, edited.qt)
            np.testing.assert_array_equal(base.samp_factor, edited.samp_factor)
            for name in ('Y', 'Cb', 'Cr'):
                data = getattr(base, name)
                replacement = getattr(edited, name)
                dy, dx = [4096//n for n in data.shape[:2]]
                for y, x, h, w in self.rectangles:
                    region = (slice(y//dy, (y+h+dy-1)//dy), slice(x//dx, (x+w+dx-1)//dx))
                    data[region] = replacement[region]
            base.write_dct(str(out))
            return out.read_bytes()


def reference_cloth():
    ref = Path(__file__).with_name('xiaowu-sleeve-reference.png')
    with Image.open(ref) as image:
        lightness = np.asarray(image.convert('RGB'), dtype=np.float64) @ [.65, .25, .10]
    return lightness / np.maximum(gaussian_filter(lightness, sigma=(14, 9)), 1)


def source_sleeve(xyz, uv, rgb, grain):
    x, y, z = xyz.T
    use = (x > .104) & (y > -.023) & (y < .233)
    # Source elbow is bent towards the pocket. Decode its surface around
    # the sleeve, then remap that fabric to the new relaxed arm.
    yc = y[use]
    center_x = np.interp(yc, [-.03, .04, .13, .22], [.111, .123, .130, .106])
    center_z = np.interp(yc, [-.03, .04, .13, .22], [.007, -.014, -.052, -.072])
    angle = np.arctan2(z[use] - center_z, x[use] - center_x)
    color = np.stack([map_coordinates(rgb[:, :, i], (uv[use, 1]*4095, uv[use, 0]*4095),
                                       order=1, prefilter=False) for i in range(3)], axis=1)
    red = (color[:, 0].astype(float) > color[:, 1]*1.3) & (color[:, 0] > 44)
    u, v = np.meshgrid(np.clip((np.arange(240)-4)/231, 0, 1), np.clip((np.arange(320)-4)/311, 0, 1))
    theta = (u - .5) * 2*np.pi  # Put the UV seam on the inside of the arm.
    # Both sides of the original inner sleeve are occluded. Continue the donor
    # fabric around the inside using the nearby front/back texture and shadow.
    query = np.stack([np.cos(theta)*.14, np.sin(theta)*.14, .229 - .252*v], axis=-1)
    samples = np.stack([np.cos(angle)*.14, np.sin(angle)*.14, yc], axis=-1)
    dist, ids = cKDTree(samples[red]).query(query, k=5)
    bias = 1/(dist+.002)**2
    base = np.sum(color[red][ids]*bias[..., None], axis=2)/bias.sum(axis=2)[..., None]
    source_points = xyz[use][red]
    source_colors = color[red]
    height = sleeve_height(v)
    x0, z0, rx, rz = sleeve_profile(1, height)
    surface = np.stack((x0+rx*np.cos(theta), height, z0+rz*np.sin(theta)), axis=-1)
    dd, ii = cKDTree(source_points).query(surface, k=8)
    weight = 1 / (dd+.004)**3
    contour_color = np.sum(source_colors[ii]*weight[...,None],axis=2)/weight.sum(2)[...,None]
    shoulder = (1-smooth(.10,.36,v))[...,None]
    base = base*(1-shoulder) + contour_color*shoulder
    base = gaussian_filter(base, sigma=(2.8,1.9,0), mode=('nearest','wrap','nearest'))
    # Keep dye and folds continuous across the replacement shoulder and sleeve.
    # Tone down disconnected black patches from the old bent-arm shadow.
    hue = np.median(source_colors[(source_points[:,1]>.10)&(source_points[:,1]<.20)],axis=0)
    mix = .19 + .22*smooth(.15,.55,v)
    base = base*(1-mix[...,None]) + hue*mix[...,None]
    inside = np.maximum(0, -np.cos(theta))
    cuff = smooth(.929, .954, v)
    base *= (1 - .10*inside - .13*cuff)[..., None]
    # Borrow the actual cloth creases from the supplied side view while keeping
    # the dye and lighting of the existing jacket. Fade under the arm so the
    # photograph never wraps into a second copy of the same fold.
    photo_x = (.50 - .45*np.sin(theta))*(grain.shape[1] - 1)
    photo_y = np.interp(v, [0, .34, .68, 1], [0, .49, .69, 1])*(grain.shape[0] - 1)
    crease = map_coordinates(grain, (photo_y, photo_x), order=1, prefilter=False)
    outside = smooth(-.65, .62, np.cos(theta))
    shade = 1 + 1.10*outside*smooth(.06, .24, v)*np.clip(crease-1, -.35, .39)
    seam = v - shoulder_seam(theta)
    shade += -.095*np.exp(-(seam/.010)**2) + .035*np.exp(-((seam-.013)/.007)**2)
    shade += -.15*np.exp(-((v-.944)/.010)**2) + .070*np.exp(-((v-.969)/.012)**2)
    base *= shade[..., None]
    return base


def side_folds(y, z):
    yz = z + .064
    front_crease = (y - .025 + .68*yz)/.023
    lower_crease = (y + .028 - .38*yz)/.015
    return (.63*np.exp(-(front_crease+.65)**2) - .92*np.exp(-front_crease**2)
            + .70*np.exp(-(lower_crease-.8)**2) - .52*np.exp(-lower_crease**2))


def side_hem(z):
    return np.interp(z, [-.14, -.083, -.035, .031], [-.037, -.036, -.017, -.014])


def improve_panel_triangles(points, tris):
    """Flip interior edges to avoid long fans across the animated side panel."""
    edges = defaultdict(set)

    def tri_edges(tri):
        a, b, c = tri
        return [tuple(sorted(pair)) for pair in ((a, b), (b, c), (c, a))]

    def area(a, b, c):
        ab, ac = points[b]-points[a], points[c]-points[a]
        return ab[0]*ac[1] - ab[1]*ac[0]

    def quality(tri):
        a, b, c = tri
        return area(a, b, c) / sum(np.sum((points[j]-points[k])**2) for j,k in tri_edges(tri))

    def oriented(a, b, c):
        return [a, b, c] if area(a, b, c) > 0 else [a, c, b]

    for i, tri in enumerate(tris):
        for edge in tri_edges(tri):
            edges[edge].add(i)

    pending = deque(edges)
    while pending:
        edge = pending.popleft()
        a, b = edge
        if len(edges[edge]) != 2:
            continue
        i, j = sorted(edges[edge])
        c = next(k for k in tris[i] if k not in edge)
        d = next(k for k in tris[j] if k not in edge)
        if area(c, d, a)*area(c, d, b) >= -1e-22:
            continue
        first, second = oriented(c, d, a), oriented(c, d, b)
        if min(quality(first), quality(second)) <= min(quality(tris[i]), quality(tris[j])) + 1e-8:
            continue
        for k, tri in ((i, first), (j, second)):
            for old in tri_edges(tris[k]):
                edges[old].discard(k)
            for new in tri_edges(tri):
                edges[new].add(k)
                pending.append(new)
            tris[k] = tri


def panel_surface(sign, border, edge_uv, atlas, grain):
    # Keep every stitch on the existing cut boundary. Insert interior vertices
    # into the constrained triangulation so it can form a curved cloth panel.
    contour = border[:, 1:].astype(np.float64)
    tris = ear_clip(contour).tolist()
    lo, hi = contour.min(axis=0), contour.max(axis=0)
    points = contour.tolist()
    ys, zs = (np.arange(a+.006, b, .008) for a,b in zip(lo,hi))
    for point in np.stack(np.meshgrid(ys, zs), axis=-1).reshape(-1, 2):
        triangles = np.asarray(points)[tris]
        a = triangles[:, 1] - triangles[:, 0]
        b = triangles[:, 2] - triangles[:, 0]
        q = point - triangles[:, 0]
        det = a[:, 0]*b[:, 1] - a[:, 1]*b[:, 0]
        u = q[:, 0]*b[:, 1] - q[:, 1]*b[:, 0]
        v = a[:, 0]*q[:, 1] - a[:, 1]*q[:, 0]
        hits = np.flatnonzero((u > 1e-12) & (v > 1e-12) & (det-u-v > 1e-12))
        if len(hits):
            i = hits[0]
            i0,i1,i2 = tris[i]
            n = len(points)
            points.append(point.tolist())
            tris[i] = [i0,i1,n]
            tris.extend(([i1,i2,n], [i2,i0,n]))
    yz = np.asarray(points)
    improve_panel_triangles(yz, tris)
    y, z = yz.T
    tree = cKDTree(contour)
    distance, _ = tree.query(yz)
    rounded = smooth(0, .038, distance)
    cloth = smooth(-.009, .005, y - side_hem(z))
    contour_relief = .004*rounded + cloth*rounded*(.0065 + .0034*side_folds(y,z))
    x = sign*(-cut_field(np.column_stack((np.zeros(len(yz)), yz)), sign)
              + contour_relief)
    verts = np.column_stack((x, yz))
    verts[:len(border)] = border
    triangles = np.asarray(tris, dtype=np.uint32)
    if sign < 0:
        triangles = triangles[:, ::-1]

    # Match the actual neighboring pixels at the join; fill the center
    # with dyed, creased material and a faint vertical construction seam.
    row, col = np.clip((np.arange(248)-4)/239,0,1), np.clip((np.arange(128)-4)/119,0,1)
    uu,vv = np.meshgrid(col,row)
    grid = np.stack((lo[0]+vv*(hi[0]-lo[0]), lo[1]+uu*(hi[1]-lo[1])), axis=-1)
    d, at = tree.query(grid, k=8)
    src = np.stack([map_coordinates(atlas.rgb[:,:,i], (edge_uv[:,1]*4095,edge_uv[:,0]*4095),
                                    order=1, prefilter=False) for i in range(3)], axis=-1)
    # One original pocket contains a clipped hand. Don't extrapolate skin
    # pixels from that boundary into the new shirt or trousers.
    rgb = src.astype(float)
    pants = np.median(rgb[(contour[:,0] < -.037) & (rgb[:,0] < 65)
                          & (rgb[:,0] < 1.25*rgb[:,1])], axis=0)
    skin = (contour[:,0] < 0) & (rgb[:,0] > 108) & (rgb[:,1] > .72*rgb[:,0])
    rgb[skin] = pants
    weight = 1/(d+.0012)**2
    edge = (rgb[at]*weight[...,None]).sum(2)/weight.sum(2)[...,None]
    red = rgb[(rgb[:,0] > rgb[:,1]*1.35) & (rgb[:,0] > 45)]
    dye = np.median(red, axis=0)
    gy,gz = np.moveaxis(grid,-1,0)
    fabric = map_coordinates(grain, ((1-vv)*(grain.shape[0]-1), (.15+.70*uu)*(grain.shape[1]-1)),
                             order=1,prefilter=False)
    seam = gz + .060 + .008*np.sin(gy*13)
    hem = gy - side_hem(gz)
    jacket = smooth(-.003, .005, hem)[...,None]
    shade = (1 + .58*np.clip(fabric-1,-.28,.34) + .11*side_folds(gy,gz)
             - .105*np.exp(-(seam/.0034)**2) + .063*np.exp(-((seam-.004)/.003)**2)
             - .16*np.exp(-((hem-.006)/.004)**2))
    inner = (dye*shade[...,None] + .24*(edge-dye))*jacket + pants*(1-jacket)
    strength = smooth(.003, .026, d[...,0])[...,None]
    patch_uv = atlas.add(inner*strength + edge*(1-strength))
    py,pz = ((yz-lo)/(hi-lo)).T
    return verts, triangles, patch_uv(pz,py)


def sleeve_mesh(sign, atlas):
    t = np.r_[np.linspace(0, .90, 36, endpoint=False), .90, .928, .946, .971, .986, 1]
    y = sleeve_height(t)
    cx, cz, rx, rz = sleeve_profile(sign, y)
    # Bury the uppermost ring in the jacket. The sleeve grows outward through
    # the armhole, instead of ending in a cap that can lift off the shoulder.
    root = 1 - smooth(0, .235, t)
    cx -= sign*.037*root
    cz -= .006*root
    rx *= 1 - .34*root
    rz *= 1 - .22*root
    theta = np.linspace(-np.pi, np.pi, 33)
    fold = 1 + cloth_folds(theta[None, :], t[:, None])
    x = cx[:, None] + sign*rx[:, None]*np.cos(theta)[None, :]*fold
    z = cz[:, None] + rz[:, None]*np.sin(theta)[None, :]*fold
    points = np.stack((x, np.broadcast_to(y[:, None], x.shape), z), axis=-1).reshape(-1, 3)
    u, v = np.meshgrid(theta/(2*np.pi) + .5, t)
    uv = atlas(u.ravel(), v.ravel())
    faces = []
    for i in range(len(t)-1):
        for k in range(len(theta)-1):
            a = i*len(theta)+k
            b = a+len(theta)
            faces.extend(((a, a+1, b), (a+1, b+1, b)))
    # Fold the elastic rim inward until it is hidden inside the wrist. The
    # visible lip is cloth thickness, not a flat disc on the end of the sleeve.
    n = len(theta)
    inner_y = y[-1] + .003
    inner_ring = np.stack((cx[-1] + sign*.0105*np.cos(theta),
                           np.full(n, inner_y), cz[-1] + .0115*np.sin(theta)), axis=-1)
    inner = len(points)
    points = np.vstack((points, inner_ring, [cx[0], y[0], cz[0]], [cx[-1], inner_y, cz[-1]]))
    uv = np.vstack((uv, atlas(u[-1], np.ones(n)), atlas(np.array([.5, .5]), np.array([0., 1.]))))
    for j in range(n-1):
        a = inner-n+j
        b = inner+j
        faces.extend(((a,a+1,b), (a+1,b+1,b), (inner+n,j+1,j), (inner+n+1,b,b+1)))
    faces = np.array(faces, dtype=np.uint32)
    # At theta=0 the outside surface is on +/- X.
    if sign < 0:
        faces = faces[:, ::-1]
    return points, faces, uv


def smin(a, b, k):
    span = np.maximum(k-np.abs(a-b),0)/k
    return np.minimum(a,b)-span*span*k*.25


def capsule(x, a, b, ra, rb):
    d = b-a
    t = np.clip(np.sum((x-a)*d, axis=-1)/np.dot(d,d),0,1)
    return np.linalg.norm(x-a-t[..., None]*d,axis=-1)-ra-(rb-ra)*t


def skin_atlas():
    u, v = np.meshgrid(np.linspace(0,1,160),np.linspace(0,1,192))
    # x is front-back across the hand; subtle mottling and a warm fingertip ramp.
    f = .96 + .034*np.sin(u*19-v*15) + .026*np.sin(u*43+v*75) + .008*np.sin(755*u+340*v)
    return np.array([171, 130, 103])*f[..., None] + smooth(.60,1,v)[..., None]*np.array([7, -3, -2])


def hand_mesh(sign, atlas):
    wrist, fingers = hand_joints(sign)
    step = .00135
    low = np.array([sign*.144-.033,-.156 + WRIST_RISE,-.071])
    high = np.array([sign*.144+.033,-.036 + WRIST_RISE,.013])
    x = np.stack(np.meshgrid(*[np.arange(a,b,step) for a,b in zip(low,high)], indexing='ij'),axis=-1)
    center = np.array([sign*.143,-.083 + WRIST_RISE,-.035])
    radii = np.array([.0106,.0255,.0215])
    q = x-center
    a = np.linalg.norm(q/radii, axis=-1)
    b = np.linalg.norm(q/(radii*radii), axis=-1)
    field = a*(a-1)/np.maximum(b, .00001)
    field = smin(field, capsule(x, np.array(wrist)+[0,.0013,0], center, .0127,.0105), .0045)
    for _, points, radii in fingers:
        points = np.asarray(points)
        finger = capsule(x, points[0], points[1], radii[0], radii[1])
        for j in (1,2):
            finger = smin(finger,capsule(x,points[j],points[j+1],radii[j],radii[j+1]),.0014)
        # Blend the web above the knuckles; retain separate digits at the tips.
        field = smin(field, finger, .0032)
    vertices, faces, _, _ = marching_cubes(field,level=0, spacing=(step,)*3, gradient_direction='descent')
    vertices += low
    u = np.clip((vertices[:,2]+.066)/.072,0,1)
    v = np.clip((WRIST_RISE-vertices[:,1]-.047)/.106,0,1)
    return vertices, faces.astype(np.uint32), atlas(u,v)


def build(source, target, reuse_atlas=None):
    doc, xyz, faces, texcoords, original = read(source)
    jpeg = Image.open(BytesIO(original))
    atlas = Atlas(texcoords, faces, jpeg)
    grain = reference_cloth()
    cloth_uv = atlas.add(source_sleeve(xyz, texcoords, atlas.rgb, grain))
    hand_uv = atlas.add(skin_atlas())
    p, f, u, caps = clip_body(xyz, faces, texcoords)
    keep, inverse = np.unique(f, return_inverse=True)
    parts = [(p[keep], inverse.reshape(-1,3), u[keep])]
    for sign, border, edge_uv in caps:
        parts.append(panel_surface(sign, border, edge_uv, atlas, grain))
    offset = sum(len(p) for p,_,_ in parts)
    ranges = []
    for sign in (-1,1):
        sleeve = sleeve_mesh(sign, cloth_uv)
        hand = hand_mesh(sign, hand_uv)
        side = 'R' if sign < 0 else 'L'
        wrist, fingers = hand_joints(sign)
        ranges.append(dict(side=side, sleeve=offset, hand=offset+len(sleeve[0]),
                           end=offset+len(sleeve[0])+len(hand[0]), shoulder=[sign*.108, .275, -.083],
                           elbow=[sign*.135, .126, -.062], wrist=wrist,
                           fingers=[[name,points] for name,points,_ in fingers]))
        offset = ranges[-1]['end']
        parts.extend((sleeve, hand))
    all_p, all_f, all_uv = [], [], []
    offset = 0
    for p,f,u in parts:
        all_p.append(p)
        all_f.append(f+offset)
        all_uv.append(u)
        offset += len(p)
    p = np.vstack(all_p).astype('<f4')
    # Raise the knees by .018 in model space without moving the boots or hips.
    y = p[:, 1]
    y += .018*smooth(-.390, -.246, y)*(1-smooth(-.220, -.112, y))
    f = np.vstack(all_f).astype('<u4')
    u = np.vstack(all_uv).astype('<f4')
    if reuse_atlas is not None:
        # Mesh-only edits can keep the previously baked pixels byte-for-byte.
        _, _, _, previous_uv, jpg = read(reuse_atlas)
        np.testing.assert_array_equal(previous_uv, u)
    else:
        jpg = atlas.encode(jpeg, original)
    jpg += bytes((-len(jpg)) % 4)
    data = [f.tobytes(),p.tobytes(),jpg,u.tobytes()]
    offset = 0
    for i,b in enumerate(data):
        doc['bufferViews'][i].update(byteOffset=offset,byteLength=len(b))
        offset += len(b)
    doc['buffers'][0]['byteLength'] = offset
    doc['accessors'][0].update(count=f.size,min=[int(f.min())],max=[int(f.max())])
    doc['accessors'][1].update(count=len(p),min=p.min(axis=0).tolist(),max=p.max(axis=0).tolist())
    doc['accessors'][2].update(count=len(u),min=u.min(axis=0).tolist(),max=u.max(axis=0).tolist())
    doc['extras'] = { 'armRanges': ranges }
    js = json.dumps(doc, separators=(',',':'), ensure_ascii=False).encode()
    js += b' '*((-len(js)) % 4)
    target.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(js)+offset,len(js),0x4e4f534a)
                       +js+struct.pack('<II',offset,0x004e4942)+b''.join(data))
    print(f'{len(p)} vertices, {len(f)} triangles, {len(faces)-len(f)} fewer triangles')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('target', type=Path)
    parser.add_argument('--reuse-atlas', type=Path)
    args = parser.parse_args()
    build(args.source, args.target, args.reuse_atlas)
