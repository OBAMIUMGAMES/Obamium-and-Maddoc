"""
The flora kit: trees, palms, plants, giant trees, logs and vines as alpha-cut leaf cards from real plant imagery,
written to assets/world/kits/flora.glb with its foliage atlas (foliage.webp/.json) and bark detail cells
(barkdetail-n.jpg, barkdetail-c.jpg, barkdetail.json). The contract is tools/matanui/kits/README.md plus two
materials of this kit:

  card      alpha-tested leaf cards. TEXCOORD_0: into foliage.webp (v down). COLOR_0 (sRGB): rgb tint x occlusion
            multiplying the atlas, a: wind weight (0 where a card is held, up to 1 at its free tip). NORMAL: the
            lighting normal (a crown's cards about 60 % the direction from its centre, 40 % their own; ground plants
            mostly up). Two-sided.
  scanbark  trunks, limbs, logs. TEXCOORD_0: into the part's bark cell (repeats beyond 0..1 for a tiling cell),
            TEXCOORD_1: (cell index, 1). COLOR_0: rgb occlusion/tint, a 0. Smooth normals.

A tree's or bush's lod3 is an impostor: crossed vertical quads with a picture of its own lod0 (rendered by
flora_sprites.py into the atlas). Plants have no lod3.

    python3 tools/envassets/flora_kit.py all          # alpha -> sprites -> atlas -> bark -> models -> impostors -> previews -> report
    python3 tools/envassets/flora_kit.py <stage> ...  # one stage: alpha | sprites | atlas | bark | models | impostors | previews | report

Sources (all CC0): Poly Haven models and textures in tools/envassets/cache/polyhaven (their 1K alpha maps, which the
cache lacks, are fetched to work/flora/alpha by `alpha`), OpenGameArt "60 CC0 vegetation textures". Work files go to
tools/envassets/work/flora (git-ignored), previews to tools/envassets/work/previews/flora.
"""
import json
import math
import os
import struct
import subprocess
import sys
import time
import zlib

import numpy as np
from PIL import Image
from scipy.cluster.vq import kmeans2
from scipy.ndimage import distance_transform_edt
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '../..'))
CACHE = os.path.join(HERE, 'cache')
PH = os.path.join(CACHE, 'polyhaven')
OGA = os.path.join(CACHE, 'opengameart', '60-cc0-vegetation-textures')
WORK = os.path.join(HERE, 'work', 'flora')
SPR = os.path.join(WORK, 'sprites')
MESH = os.path.join(WORK, 'mesh')
ALPHA = os.path.join(WORK, 'alpha')
PREV = os.path.join(HERE, 'work', 'previews', 'flora')
KITS = os.path.join(ROOT, 'assets', 'world', 'kits')
SPRITES_PY = os.path.join(HERE, 'flora_sprites.py')
ATLAS = 2048
PAD = 8
UP = np.array([0.0, 1.0, 0.0])


def unit(v):
    v = np.asarray(v, np.float64)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-12)


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, np.float64) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ----------------------------------------------------------------------------------------------- source models

COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def quat_matrix(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def load_gltf(asset):
    """A Poly Haven glTF as primitives with their node's transform applied: [{node, mat, pos, nrm, uv, tri}]."""
    path = os.path.join(PH, asset, f'{asset}_1k.gltf')
    d = json.load(open(path))
    base = os.path.dirname(path)
    bufs = [open(os.path.join(base, b['uri']), 'rb').read() for b in d['buffers']]

    def acc(i):
        a = d['accessors'][i]
        v = d['bufferViews'][a['bufferView']]
        w = WIDTH[a['type']]
        dt = np.dtype(COMP[a['componentType']])
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = v.get('byteStride', 0)
        buf = bufs[v['buffer']]
        if stride and stride != w * dt.itemsize:
            raw = np.frombuffer(buf, np.uint8, stride * (a['count'] - 1) + w * dt.itemsize, off)
            idx = (np.arange(a['count'])[:, None] * stride + np.arange(w * dt.itemsize)[None, :])
            return raw[idx].copy().view(dt).reshape(-1, w)
        return np.frombuffer(buf, dt, a['count'] * w, off).reshape(-1, w)

    out = []
    for n in d['nodes']:
        if 'mesh' not in n:
            continue
        R = quat_matrix(n['rotation']) if 'rotation' in n else np.eye(3)
        S = np.asarray(n.get('scale', [1, 1, 1]), np.float64)
        T = np.asarray(n.get('translation', [0, 0, 0]), np.float64)
        for p in d['meshes'][n['mesh']]['primitives']:
            at = p['attributes']
            pos = acc(at['POSITION']).astype(np.float64)
            nrm = acc(at['NORMAL']).astype(np.float64)
            pos = (pos * S) @ R.T + T
            nrm = unit((nrm / S) @ R.T)
            out.append(dict(node=n.get('name', ''), mat=d['materials'][p['material']]['name'], pos=pos, nrm=nrm,
                            uv=acc(at['TEXCOORD_0']).astype(np.float64), tri=acc(p['indices']).reshape(-1, 3).astype(np.int64)))
    return out


def tex(asset, name):
    return os.path.join(PH, asset, 'textures', f'{name}_1k.jpg')


def components(pos, tri):
    """Per-triangle label of the piece it belongs to (corners within 0.1 mm are one corner)."""
    key = np.round(pos * 1e4).astype(np.int64)
    _, weld = np.unique(key, axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]]])
    e = weld[e]
    g = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(weld.max() + 1,) * 2)
    _, lab = connected_components(g, directed=False)
    return lab[weld[tri[:, 0]]]


def tri_centres(pos, tri):
    return pos[tri].mean(1)


def tri_areas(pos, tri):
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    return np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2


def piece_centres(pos, tri, lab):
    """Area-weighted centre and area of each piece."""
    c = tri_centres(pos, tri)
    w = tri_areas(pos, tri) + 1e-12
    n = lab.max() + 1
    area = np.bincount(lab, w, n)
    cen = np.stack([np.bincount(lab, w * c[:, k], n) for k in range(3)], 1) / np.maximum(area, 1e-12)[:, None]
    return cen, area


def subset(pos, tri, mask, uv=None, nrm=None):
    """The triangles under `mask` as their own mesh."""
    t = tri[mask]
    used, inv = np.unique(t.ravel(), return_inverse=True)
    out = {'pos': pos[used].astype(np.float32), 'tri': inv.reshape(-1, 3).astype(np.int32)}
    if uv is not None:
        out['uv'] = uv[used].astype(np.float32)
    if nrm is not None:
        out['nrm'] = nrm[used].astype(np.float32)
    return out


def save_npz(path, **arrays):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    np.savez(path, **arrays)
    return path


class Source:
    """One Poly Haven plant split into what it is made of: trunk (wood kept), twigs (wood drawn only into sprites),
    leaves; each {pos, uv, tri} plus the textures to draw them with."""

    def __init__(self, asset, nodes=None):
        self.asset = asset
        self.prims = [p for p in load_gltf(asset) if nodes is None or p['node'] in nodes]
        self.parts = {}

    def take(self, role, prims, mat):
        pos = np.vstack([p['pos'] for p in prims])
        off = np.cumsum([0] + [len(p['pos']) for p in prims[:-1]])
        tri = np.vstack([p['tri'] + o for p, o in zip(prims, off)])
        self.parts[role] = {'pos': pos, 'uv': np.vstack([p['uv'] for p in prims]), 'nrm': np.vstack([p['nrm'] for p in prims]),
                            'tri': tri, 'mat': mat}
        return self.parts[role]


def source(asset):
    """The Poly Haven sources, each split by role."""
    A = lambda name: os.path.join(ALPHA, f'{name}_alpha_1k.jpg')
    if asset.startswith('island_tree'):
        s = Source(asset)
        s.take('trunk', [p for p in s.prims if p['mat'] == asset], {'kind': 'tex', 'image': tex(asset, f'{asset}_diff')})
        s.take('twigs', [p for p in s.prims if p['mat'].endswith('_branches')], {'kind': 'tex', 'image': tex(asset, f'{asset}_branches_diff')})
        s.take('leaves', [p for p in s.prims if p['mat'].endswith('_leaves')], {'kind': 'tex', 'image': tex(asset, f'{asset}_leaves_diff'), 'alpha': A(asset)})
    elif asset == 'quiver_tree_01':
        s = Source(asset)
        s.take('trunk', [p for p in s.prims if p['mat'].endswith('_trunk')], {'kind': 'tex', 'image': tex(asset, f'{asset}_trunk_diff')})
        s.take('leaves', [p for p in s.prims if p['mat'].endswith('_leaf')], {'kind': 'tex', 'image': tex(asset, f'{asset}_leaf_diff')})
    elif asset == 'quiver_tree_02':
        s = Source(asset)
        allp = s.take('all', s.prims, {'kind': 'tex', 'image': tex(asset, f'{asset}_diff')})
        # one mesh, one texture: a face is leaf where the texture under it is green, trunk where it is bark
        im = np.asarray(Image.open(tex(asset, f'{asset}_diff')).convert('RGB'), np.float64) / 255
        uvc = allp['uv'][allp['tri']].mean(1)
        px = np.clip((uvc[:, 0] % 1) * im.shape[1], 0, im.shape[1] - 1).astype(int)
        py = np.clip((uvc[:, 1] % 1) * im.shape[0], 0, im.shape[0] - 1).astype(int)
        c = im[py, px]
        leaf = (c[:, 1] > c[:, 0] * 1.02) & (c[:, 1] > c[:, 2] * 1.12)
        # majority per piece of the leaf cluster (the leaves hang together with the head)
        y = tri_centres(allp['pos'], allp['tri'])[:, 1]
        leaf &= y > 0.6
        # the trunk is the largest piece of what is not leaf: stray bark-coloured faces among the leaves are leaf
        tm = np.nonzero(~leaf)[0]
        lab = components(allp['pos'], allp['tri'][tm])
        trunk = np.zeros(len(leaf), bool)
        trunk[tm[lab == np.bincount(lab).argmax()]] = True
        leaf = ~trunk
        for role, m in (('leaves', leaf), ('trunk', trunk)):
            s.parts[role] = {'pos': allp['pos'], 'uv': allp['uv'], 'nrm': allp['nrm'], 'tri': allp['tri'][m], 'mat': allp['mat']}
    elif asset == 'fir_sapling_medium':
        s = Source(asset)
        for v in 'abc':
            node = f'fir_sapling_medium_{v}_LOD0'
            s.take(f'wood_{v}', [p for p in s.prims if p['node'] == node and p['mat'] == 'fir_sapling_medium_branches'], {'kind': 'tex', 'image': tex(asset, f'{asset}_branches_diff')})
            s.take(f'twigs_{v}', [p for p in s.prims if p['node'] == node and p['mat'] == 'fir_sapling_medium_twigs'], {'kind': 'tex', 'image': tex(asset, f'{asset}_twigs_diff'), 'alpha': A(asset)})
            s.take(f'dead_{v}', [p for p in s.prims if p['node'] == node and p['mat'] == 'fir_sapling_medium_branches_dead'], {'kind': 'tex', 'image': tex(asset, f'{asset}_branches_diff')})
    elif asset in ('fern_02', 'calathea_orbifolia_01', 'shrub_01', 'shrub_02', 'shrub_04', 'moss_01'):
        s = Source(asset)
        for p in s.prims:
            s.parts.setdefault('nodes', []).append(p['node'])
        s.take('leaves', s.prims, {'kind': 'tex', 'image': tex(asset, f'{asset}_diff'), 'alpha': A(asset)})
    else:
        raise KeyError(asset)
    return s


# ----------------------------------------------------------------------------------------------- sprite plan
#
# A sprite is rendered at twice its atlas size (flora_sprites.py) and box-filtered down when the atlas is packed.
# Each picture is framed on a known window, so its metres per pixel and the pixels of its anchors (a leaf's base, a
# branch's base and tip) are known: flora_kit sizes and places the cards from them.

def spread_by_azimuth(cands, rel, n):
    """Up to n of the candidates, as far apart round the trunk as they come."""
    az = np.arctan2(rel[:, 2], rel[:, 0])
    pick = [cands[0]] if cands else []
    while len(pick) < min(n, len(cands)):
        best, bd = None, -1
        for c in cands:
            if c in pick:
                continue
            d = min(abs((az[c] - az[p] + np.pi) % (2 * np.pi) - np.pi) for p in pick)
            if d > bd:
                best, bd = c, d
        pick.append(best)
    return pick


def horizontal(v):
    v = np.array(v, np.float64)
    v[..., 1] = 0
    return unit(v)


def analysis_path(asset):
    return os.path.join(WORK, 'analysis', f'{asset}.npz')


class Plan:
    def __init__(self):
        self.jobs, self.sprites = [], {}

    def add(self, name, kind, src, size, meshes, view, frame, anchors=None, samples=16, extra=None):
        out = os.path.join(SPR, name + '.png')
        self.jobs.append({'out': out, 'size': [size[0] * 2, size[1] * 2], 'meshes': meshes, 'view': view, 'frame': frame,
                          'anchors': {k: list(map(float, v)) for k, v in (anchors or {}).items()}, 'samples': samples})
        self.sprites[name] = dict(kind=kind, source=src, png=out, size=list(size), **(extra or {}))

    def mesh(self, name, sub, mat):
        path = save_npz(os.path.join(MESH, name + '.npz'), **sub)
        return {'npz': path, 'mat': mat}


def plan_isle(plan, asset, tag):
    """Leaf clusters from an island tree's own crown: four branch-tip clusters seen from outside and two from above."""
    s = source(asset)
    L, W, T = s.parts['leaves'], s.parts['twigs'], s.parts['trunk']
    lab = components(L['pos'], L['tri'])
    cen, area = piece_centres(L['pos'], L['tri'], lab)
    C = (cen * area[:, None]).sum(0) / area.sum()
    np.random.seed(7)
    cent0, _ = kmeans2(cen, 150, seed=1, minit='++')
    dnn = float(np.median(cKDTree(cent0).query(cent0, 2)[0][:, 1]))
    R = 1.3 * dnn
    groups, glab = kmeans2(cen, 30, seed=2, minit='++')
    counts = np.bincount(glab, minlength=len(groups))
    rel = groups - C
    rh = np.hypot(rel[:, 0], rel[:, 2])
    ylo, yhi = cen[:, 1].min(), cen[:, 1].max()
    hrel = (groups[:, 1] - ylo) / (yhi - ylo)
    big = counts > np.median(counts) * 0.6
    side = spread_by_azimuth([int(i) for i in np.argsort(-rh) if 0.25 < hrel[i] < 0.85 and big[i]][:12], rel, 4)
    top = spread_by_azimuth([int(i) for i in np.argsort(-groups[:, 1]) if big[i]][:8], rel, 2)
    wc = tri_centres(W['pos'], W['tri'])
    rng = np.random.default_rng(3)
    for kind, picks in (('s', side), ('t', top)):
        for j, gi in enumerate(picks):
            g = groups[gi]
            dist = np.linalg.norm(cen - g, axis=1)
            keep = dist < R * (0.86 + 0.14 * rng.random(len(cen)))         # a ragged edge, not a ball
            leaf = plan.mesh(f'{tag}_{kind}{j}_leaf', subset(L['pos'], L['tri'], keep[lab], L['uv']), L['mat'])
            twig = plan.mesh(f'{tag}_{kind}{j}_twig', subset(W['pos'], W['tri'], np.linalg.norm(wc - g, axis=1) < R * 0.97, W['uv']), W['mat'])
            out = horizontal(g - C)
            if kind == 's':
                view = {'dir': list(unit(-out * math.cos(0.21) - UP * math.sin(0.21))), 'up': [0, 1, 0]}
            else:
                view = {'dir': list(unit(-out * math.sin(0.5) - UP * math.cos(0.5))), 'up': list(out)}
            plan.add(f'{tag}_{kind}{j}', 'cluster', f'polyhaven:{asset}', (256, 256), [leaf, twig], view,
                     {'centre': list(g), 'width': 2 * R * 1.04, 'height': 2 * R * 1.04}, {'centre': g},
                     extra={'world': 2 * R * 1.04, 'view': 'side' if kind == 's' else 'top'}, samples=24)
    save_npz(analysis_path(asset), leaf_cen=cen, leaf_area=area, centre=C, R=np.array(R), dnn=np.array(dnn),
             trunk_pos=T['pos'], trunk_uv=T['uv'], trunk_tri=T['tri'], trunk_nrm=T['nrm'], twig_cen=wc)


def plan_quiver(plan, asset, tag, heads):
    s = source(asset)
    L, T = s.parts['leaves'], s.parts['trunk']
    tc = tri_centres(L['pos'], L['tri'])
    w = tri_areas(L['pos'], L['tri'])
    np.random.seed(5)
    hc, hl = kmeans2(tc, heads, seed=4, minit='++') if heads > 1 else (tc.mean(0)[None], np.zeros(len(tc), int))
    radii = [float(np.percentile(np.linalg.norm(tc[hl == h] - hc[h], axis=1), 97)) for h in range(heads)]
    ttc = tri_centres(T['pos'], T['tri'])
    h = int(np.argmax(np.bincount(hl)))
    g, R = hc[h], radii[h]
    leaf = plan.mesh(f'{tag}_head_leaf', subset(L['pos'], L['tri'], hl == h, L['uv']), L['mat'])
    wood = plan.mesh(f'{tag}_head_wood', subset(T['pos'], T['tri'], (np.linalg.norm(ttc - g, axis=1) < R * 1.0) & (ttc[:, 1] > g[1] - R * 0.6), T['uv']), T['mat'])
    side = horizontal(np.cross(UP, hc[1 - h] - hc[h])) if heads > 1 else np.array([0, 0, -1.0])
    fr = {'centre': list(g), 'width': 2 * R * 1.05, 'height': 2 * R * 1.05}
    plan.add(f'{tag}_side', 'cluster', f'polyhaven:{asset}', (256, 256), [leaf, wood], {'dir': list(side), 'up': [0, 1, 0]}, fr, {'centre': g},
             extra={'world': 2 * R * 1.05, 'view': 'side'})
    plan.add(f'{tag}_top', 'cluster', f'polyhaven:{asset}', (256, 256), [leaf, wood], {'dir': list(unit(-UP * math.cos(0.3) + side * math.sin(0.3))), 'up': list(-side)}, fr, {'centre': g},
             extra={'world': 2 * R * 1.05, 'view': 'top'})
    save_npz(analysis_path(asset), heads=hc, radii=np.array(radii), leaf_area=np.array([w[hl == k].sum() for k in range(heads)]),
             trunk_pos=T['pos'], trunk_uv=T['uv'], trunk_tri=T['tri'], trunk_nrm=T['nrm'])


def pca_frame(p):
    m = p.mean(0)
    _, sv, vt = np.linalg.svd(p - m, full_matrices=False)
    return m, vt, sv


# ----------------------------------------------------------------------------------------------- mature conifers
#
# The kit's conifers are mature trees (the corrective integration pass, section 6: Ko-Wahi's snow-laden spruces and the
# foothills' firs at 8-22 m - never a stretched sapling, never a cone). A tree is whorls of branches up a tall trunk,
# each branch two crossed cards: a picture of a mature branch from the side, and the same from above. The branches
# pictured are assembled from fir_sapling_medium's own (its real needles): the densest long one scaled up as the limb,
# two or three more fanned out along it as its side shoots, the whole bowed under its weight. The snow-laden twin of
# each picture carries a sheet of snow over the spray's top - its upper surface smoothed, a few centimetres thick where
# the needles are thick, broken into patches - and a frost on the needles that face the sky.

# an assembled branch: (name, length m, the limb (sapling variant, length band m), its side shoots, how far its tip bows (a
# share of its length)). Its side shoots (`shoots`): n of them from `at` [first, last] along the limb (0..1), alternately
# left and right, turned [first, last] degrees off it, each as long as [first, last] shares of the assembly; a sapling's
# densest branches, laid level. Its needles are thickened by a second layer of them, rolled about the limb and mirrored.
CON_ASSEMBLIES = [
    ('conb0', 3.0, ('a', (1.7, 2.1)), dict(n=8, at=(0.1, 0.8), turn=(52, 30), share=(0.5, 0.24)), 0.12),
    ('conb1', 2.0, ('c', (1.3, 1.7)), dict(n=6, at=(0.12, 0.78), turn=(50, 30), share=(0.52, 0.26)), 0.10),
    ('conb2', 1.25, ('b', (1.3, 1.7)), dict(n=4, at=(0.15, 0.7), turn=(48, 32), share=(0.55, 0.3)), 0.07),
]
# sRGB, on the sapling's needles: under snow a little darker and bluer (a mature spruce's: the snow stays white); bare, a
# shade darker (a fir's). (0.56, 0.7, 0.66) on both drew a bare fir's crown near-black from above - linear luminance
# 0.014 against the other crowns' 0.037 and more (props.test.mjs "... none is near-black from above")
CON_TINT = (0.74, 0.84, 0.82)
CON_TINT_BARE = (0.94, 1.0, 0.96)
CON_SNOW_RGB = [0.93, 0.95, 0.985]      # sRGB: the snow sheet
CON_SIDE_PX, CON_TOP_PX, CON_TIP_PX = (256, 112), (176, 256), (96, 256)


def rot_y(a):
    """The turn by `a` radians about the vertical: +x goes to (cos a, 0, -sin a)."""
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rot_z(a):
    """The turn by `a` radians about +z: +x rises toward +y."""
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def rot_x(a):
    """The turn by `a` radians about +x."""
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def sapling_info(s):
    """Per sapling variant: its wood pieces (the trunk, the branches with their base, tip and length) and which branch
    each twig piece belongs to (the wood piece nearest it); saves the analysis the old fir builder kept."""
    info = {}
    for v in 'abc':
        W, Tw = s.parts[f'wood_{v}'], s.parts[f'twigs_{v}']
        lab = components(W['pos'], W['tri'])
        pieces = [(k, W['pos'][np.unique(W['tri'][lab == k].ravel())]) for k in range(lab.max() + 1)]
        trunk_k = max(pieces, key=lambda kp: np.ptp(kp[1][:, 1]))[0]
        trunk_p = [p for k, p in pieces if k == trunk_k][0]
        axis_xz = trunk_p[:, [0, 2]].mean(0)
        br = []
        for k, p in pieces:
            if k == trunk_k:
                continue
            dxz = np.hypot(p[:, 0] - axis_xz[0], p[:, 2] - axis_xz[1])
            base, tip = p[np.argmin(dxz)], p[np.argmax(dxz)]
            br.append((k, base, tip, float(np.linalg.norm(tip - base))))
        tlab = components(Tw['pos'], Tw['tri'])
        tcen, tarea = piece_centres(Tw['pos'], Tw['tri'], tlab)
        vlab = np.full(len(W['pos']), -1)
        vlab[W['tri'].ravel()] = np.repeat(lab, 3)
        owner = vlab[cKDTree(W['pos']).query(tcen)[1]]
        info[v] = dict(trunk_k=trunk_k, axis_xz=axis_xz, branches=br, lab=lab, tlab=tlab, owner=owner, tcen=tcen, tarea=tarea)
        save_npz(analysis_path(f'fir_{v}'), trunk_pos=trunk_p, axis_xz=axis_xz,
                 br_base=np.array([b[1] for b in br]), br_tip=np.array([b[2] for b in br]), br_len=np.array([b[3] for b in br]),
                 br_twig=np.array([tarea[owner == b[0]].sum() for b in br]), twig_cen=tcen, twig_area=tarea, twig_owner=owner,
                 br_k=np.array([b[0] for b in br]), top=np.array(max(Tw['pos'][:, 1].max(), W['pos'][:, 1].max())))
    return info


def densest_branch(info, v, band, used):
    """The sapling branch of variant v, its length within `band`, with the most needles per metre (none used twice)."""
    I = info[v]
    best, bd = None, -1.0
    for k, base, tip, ln in I['branches']:
        if (v, k) in used or not band[0] <= ln <= band[1]:
            continue
        d = I['tarea'][I['owner'] == k].sum() / max(ln, 1e-3)
        if d > bd:
            best, bd = k, d
    if best is None:                                     # (no branch in the band: the nearest length)
        best = min((b for b in I['branches'] if (v, b[0]) not in used), key=lambda b: abs(b[3] - sum(band) / 2))[0]
    used.add((v, best))
    return best


def branch_piece(s, info, v, k):
    """Sapling `v`'s branch k (its wood and its twigs) in the branch's own frame: its base at the origin, its tip's
    horizontal direction +x. -> wood, twig ({pos, uv, nrm, tri}), its horizontal reach (m)."""
    W, Tw, I = s.parts[f'wood_{v}'], s.parts[f'twigs_{v}'], info[v]
    _, base, tip, _ = next(b for b in I['branches'] if b[0] == k)
    d = horizontal(tip - base)
    R = rot_y(math.atan2(d[2], d[0]))
    wood = subset(W['pos'], W['tri'], I['lab'] == k, W['uv'], W['nrm'])
    twig = subset(Tw['pos'], Tw['tri'], (I['owner'] == k)[I['tlab']], Tw['uv'], Tw['nrm'])
    rel = (tip - base) @ R.T
    R = rot_z(-math.atan2(rel[1], rel[0])) @ R                # (laid level: a sapling's branch rises, a mature one's does not)
    for m in (wood, twig):
        m['pos'] = ((m['pos'] - base) @ R.T).astype(np.float64)
        m['nrm'] = (m['nrm'] @ R.T).astype(np.float64)
    return wood, twig, float(np.linalg.norm(tip - base))


def moved(m, scale, R, at):
    return {'pos': m['pos'] * scale @ R.T + at, 'nrm': m['nrm'] @ R.T, 'uv': m['uv'], 'tri': m['tri']}


def merged(ms):
    off = np.cumsum([0] + [len(m['pos']) for m in ms[:-1]])
    return {'pos': np.vstack([m['pos'] for m in ms]), 'nrm': np.vstack([m['nrm'] for m in ms]), 'uv': np.vstack([m['uv'] for m in ms]),
            'tri': np.vstack([m['tri'] + o for m, o in zip(ms, off)])}


def snow_sheet(twig, length, rng, cover=0.55):
    """Snow lying on a spray: its top surface (the highest needle over each centimetre or two, smoothed, held within a
    few centimetres of its broad lie: no spike where a twig rises) raised by up to `depth` where the needles are thick,
    lumpy, and broken into patches by a value noise of about 12 cm. A mesh {pos, tri, nrm}, its faces up."""
    from scipy.ndimage import maximum_filter, gaussian_filter, zoom
    c = length / 150.0
    depth = 0.008 + 0.01 * length
    P = twig['pos'][twig['tri']].reshape(-1, 3)
    x0, z0 = P[:, 0].min() - 4 * c, P[:, 2].min() - 4 * c
    nx, nz = int((P[:, 0].max() - x0) / c) + 6, int((P[:, 2].max() - z0) / c) + 6
    ix, iz = np.clip(((P[:, 0] - x0) / c).astype(int), 0, nx - 1), np.clip(((P[:, 2] - z0) / c).astype(int), 0, nz - 1)
    top = np.full((nz, nx), -1e9)
    np.maximum.at(top, (iz, ix), P[:, 1])
    has = top > -1e8
    cov = gaussian_filter(has.astype(np.float64), 2.5)
    hmax = maximum_filter(top, size=3)
    ok = hmax > -1e8
    norm = lambda a, sg: gaussian_filter(np.where(ok, a, 0.0), sg) / np.maximum(gaussian_filter(ok.astype(np.float64), sg), 1e-6)
    hs = norm(hmax, 2.0)
    trend = norm(hs, 9.0)
    hs = np.clip(hs, trend - 0.02 - 0.01 * length, trend + 0.01 + 0.006 * length)
    noise = lambda feat: zoom(rng.random((int(nz * c / feat) + 4, int(nx * c / feat) + 4)), feat / c, order=3)[:nz, :nx]
    patch = noise(0.09)
    lumps = noise(0.045) - 0.5
    xg = x0 + (np.arange(nx) + 0.5) * c                         # (its outer quarter, light and springy, holds less)
    tipf = 1.0 - 0.7 * smoothstep(0.72, 1.0, xg / length)
    th = depth * smoothstep(0.35, 0.65, cov) * smoothstep(1 - cover - 0.08, 1 - cover + 0.08, patch * tipf[None, :])
    keep = th > depth * 0.15
    y = hs + th + lumps * depth * 0.35 * (th > 0)
    vid = np.full((nz, nx), -1)
    kk, ii = np.nonzero(keep)
    vid[kk, ii] = np.arange(len(kk))
    pos = np.stack([x0 + (ii + 0.5) * c, y[kk, ii], z0 + (kk + 0.5) * c], 1)
    q = keep[:-1, :-1] & keep[1:, :-1] & keep[:-1, 1:] & keep[1:, 1:]
    qk, qi = np.nonzero(q)
    a, b, cc, d = vid[qk, qi], vid[qk, qi + 1], vid[qk + 1, qi + 1], vid[qk + 1, qi]
    tri = np.vstack([np.stack([a, cc, b], 1), np.stack([a, d, cc], 1)])
    if not len(tri):
        return None
    fn = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    tri[fn[:, 1] < 0] = tri[fn[:, 1] < 0][:, [0, 2, 1]]
    return {'pos': pos.astype(np.float32), 'tri': tri.astype(np.int32), 'nrm': vertex_normals(pos, tri).astype(np.float32)}


def plan_conifer(plan):
    """The mature conifers' pictures: each assembled branch from the side and from above, plain and snow-laden, and the
    leader (a sapling's top) from the side, plain and frosted."""
    s = source('fir_sapling_medium')
    info = sapling_info(s)
    rng = np.random.default_rng(61)
    used = set()
    for name, length, (mv, band), sh, droop in CON_ASSEMBLIES:
        k = densest_branch(info, mv, band, used)
        wood, twig, ln = branch_piece(s, info, mv, k)
        sc = length / ln
        woods, twigs = [moved(wood, sc, np.eye(3), np.zeros(3))], [moved(twig, sc, np.eye(3), np.zeros(3))]
        limb = woods[0]['pos']
        for i in range(sh['n']):
            f = i / max(sh['n'] - 1, 1)
            v2 = 'abc'[(i + 1) % 3]
            k2 = densest_branch(info, v2, (0.9, 2.1), used)
            w2, t2, ln2 = branch_piece(s, info, v2, k2)
            x = (sh['at'][0] + (sh['at'][1] - sh['at'][0]) * f) * length
            near = limb[np.abs(limb[:, 0] - x) < 0.05 * length]
            o = np.array([x, near[:, 1].mean(), near[:, 2].mean()]) if len(near) else np.array([x, 0.0, 0.0])
            turn = (sh['turn'][0] + (sh['turn'][1] - sh['turn'][0]) * f) * (1 if i % 2 else -1) + rng.uniform(-6, 6)
            share = sh['share'][0] + (sh['share'][1] - sh['share'][0]) * f
            R = rot_y(math.radians(turn)) @ rot_z(-0.05)
            woods.append(moved(w2, share * length / ln2, R, o))
            twigs.append(moved(t2, share * length / ln2, R, o))
        twig = merged(twigs)
        # (a second layer of needles: the spray rolled about the limb and mirrored across it, a little lower)
        M = np.diag([1.0, 1.0, -1.0]) @ rot_x(0.22)
        layer = {'pos': twig['pos'] @ M.T + np.array([0.0, -0.025 * length, 0.0]), 'nrm': twig['nrm'] @ M.T, 'uv': twig['uv'], 'tri': twig['tri'][:, [0, 2, 1]]}
        wood, twig = merged(woods), merged([twig, layer])
        for m in (wood, twig):                                       # (bowed under its weight)
            m['pos'][:, 1] -= droop * length * (np.maximum(m['pos'][:, 0], 0) / length) ** 2
        frost_w = (0.7 * smoothstep(0.25, 0.75, wood['nrm'][:, 1])).astype(np.float32)
        frost_t = smoothstep(0.15, 0.7, np.abs(twig['nrm'][:, 1])).astype(np.float32)
        sheet = snow_sheet(twig, length, rng)
        allp = np.vstack([wood['pos'], twig['pos']] + ([sheet['pos']] if sheet is not None else []))
        lo, hi = allp.min(0), allp.max(0)
        mid = (lo + hi) / 2
        base, tip = np.zeros(3), np.array([length, -droop * length, 0.0])
        for snow in (0, 1):
            tag = name + ('_snow' if snow else '')
            wm = plan.mesh(f'{name}_wood', {'pos': wood['pos'].astype(np.float32), 'uv': wood['uv'].astype(np.float32), 'tri': wood['tri'].astype(np.int32), 'snow': frost_w},
                           dict(s.parts['wood_a']['mat'], snow=0.7 * snow))
            tm = plan.mesh(f'{name}_twig', {'pos': twig['pos'].astype(np.float32), 'uv': twig['uv'].astype(np.float32), 'tri': twig['tri'].astype(np.int32), 'snow': frost_t},
                           dict(s.parts['twigs_a']['mat'], snow=0.35 * snow, tint=list(CON_TINT if snow else CON_TINT_BARE)))
            meshes = [wm, tm] + ([plan.mesh(f'{name}_sheet', sheet, {'kind': 'flat', 'rgb': CON_SNOW_RGB})] if snow and sheet is not None else [])
            # from the side, a little from above: its length across the picture, base on the left
            el = math.radians(5)
            plan.add(f'{tag}_side', 'cluster', 'polyhaven:fir_sapling_medium', CON_SIDE_PX, meshes,
                     {'dir': [0.0, -math.sin(el), -math.cos(el)], 'up': [0, 1, 0]},
                     {'centre': list(mid), 'width': (hi[0] - lo[0]) * 1.05, 'height': (hi[1] - lo[1]) * 1.15 + 0.1},
                     {'base': base, 'tip': tip}, extra={'view': 'side', 'length': length}, samples=24)
            # from above: its length up the picture, base at the bottom
            plan.add(f'{tag}_top', 'cluster', 'polyhaven:fir_sapling_medium', CON_TOP_PX, meshes,
                     {'dir': list(unit([0.0, -math.cos(0.1), math.sin(0.1)])), 'up': [1, 0, 0]},
                     {'centre': list(mid), 'width': (hi[2] - lo[2]) * 1.05, 'height': (hi[0] - lo[0]) * 1.05},
                     {'base': base, 'tip': tip}, extra={'view': 'top', 'length': length}, samples=24)
    # the leader: the top of sapling a, from the side
    W, Tw = s.parts['wood_a'], s.parts['twigs_a']
    top = max(Tw['pos'][:, 1].max(), W['pos'][:, 1].max())
    wc, tc = tri_centres(W['pos'], W['tri']), tri_centres(Tw['pos'], Tw['tri'])
    hgt = 1.6
    wood = subset(W['pos'], W['tri'], wc[:, 1] > top - hgt, W['uv'], W['nrm'])
    twig = subset(Tw['pos'], Tw['tri'], tc[:, 1] > top - hgt, Tw['uv'], Tw['nrm'])
    wood['snow'] = (0.7 * smoothstep(0.25, 0.75, wood.pop('nrm')[:, 1])).astype(np.float32)
    twig['snow'] = (0.8 * smoothstep(0.3, 0.8, twig.pop('nrm')[:, 1])).astype(np.float32)
    tp = np.vstack([wood['pos'], twig['pos']])
    c = np.array([np.median(tp[:, 0]), top - hgt / 2, np.median(tp[:, 2])])
    for snow in (0, 1):
        plan.add('con_tip' + ('_snow' if snow else ''), 'cluster', 'polyhaven:fir_sapling_medium', CON_TIP_PX,
                 [plan.mesh('con_tip_wood', wood, dict(W['mat'], snow=snow)), plan.mesh('con_tip_twig', twig, dict(Tw['mat'], snow=snow, tint=list(CON_TINT if snow else CON_TINT_BARE)))],
                 {'dir': [0, -0.08, -1], 'up': [0, 1, 0]}, {'centre': list(c), 'width': hgt * 0.5, 'height': hgt * 1.04},
                 {'base': c - UP * hgt / 2, 'tip': c + UP * hgt / 2}, extra={'world_h': hgt, 'view': 'side'})


def split_plants(pos, tri, count):
    """The `count` plants of a mesh that lays them side by side along x: per triangle, which plant."""
    lab = components(pos, tri)
    cen, area = piece_centres(pos, tri, lab)
    order = np.argsort(cen[:, 0])
    xs = cen[order, 0]
    cuts = np.sort(np.argsort(-np.diff(xs))[:count - 1])
    plant = np.zeros(len(cen), int)
    for c in cuts:
        plant[order[c + 1:]] += 1
    return plant[lab], lab


def plan_plant(plan, asset, tag, node=None, leaf_sprites=2, top=True, sides=1, kind='leaf', size_side=(256, 128), split=0, pick=None, leaf_view='face'):
    """A ground plant from the source: single leaves seen face-on (base at the bottom), the plant from the side and from above."""
    s = source(asset)
    L = s.parts['leaves']
    pos, tri, uv = L['pos'], L['tri'], L['uv']
    tc = tri_centres(pos, tri)
    if node is not None:
        nodes = s.prims
        off = np.cumsum([0] + [len(p['tri']) for p in nodes[:-1]])
        m = np.zeros(len(tri), bool)
        for p, o in zip(nodes, off):
            if p['node'] == node:
                m[o:o + len(p['tri'])] = True
        variants = [m]
    elif split:
        plant, _ = split_plants(pos, tri, split)
        sizes = np.bincount(plant)
        variants = [plant == i for i in np.argsort(-sizes)[:max(sides, 1)]]
    else:
        variants = [np.ones(len(tri), bool)]
    if pick is not None:
        variants = [variants[i] for i in pick]
    out_meta = []
    for vi, vm in enumerate(variants):
        vp = tc[vm]
        base = np.array([np.median(vp[:, 0]), pos[tri[vm]][:, :, 1].min(), np.median(vp[:, 2])])
        # the plant's foot: the middle of its lowest tenth
        low = vp[vp[:, 1] < np.percentile(vp[:, 1], 10)]
        base = np.array([low[:, 0].mean(), pos[tri[vm]][:, :, 1].min(), low[:, 2].mean()])
        mesh = plan.mesh(f'{tag}_plant{vi}', subset(pos, tri, vm, uv), L['mat'])
        ext = np.percentile(np.linalg.norm((vp - base)[:, [0, 2]], axis=1), 99) * 1.08
        hgt = (pos[tri[vm]][:, :, 1].max() - base[1]) * 1.04
        if vi < sides:
            plan.add(f'{tag}_side{vi}', 'cluster' if kind != 'leaf' else 'leaf', f'polyhaven:{asset}', size_side, [mesh], {'dir': [0, -0.1, -1], 'up': [0, 1, 0]},
                     {'fit': 0.03}, {'base': base}, extra={'view': 'side'}, samples=24)
        if top and vi == 0:
            plan.add(f'{tag}_top', 'cluster' if kind != 'leaf' else 'leaf', f'polyhaven:{asset}', (256, 256) if kind == 'leaf' else (128, 128), [mesh],
                     {'dir': list(unit([0.05, -1, 0.12])), 'up': [0, 0, -1]}, {'fit': 0.03}, {'base': base}, extra={'view': 'top'}, samples=24)
        out_meta.append(dict(base=base, ext=ext, hgt=hgt))
    if leaf_sprites:
        vm = variants[0]
        lab = components(pos, tri)
        ids = np.unique(lab[vm])
        frames = []
        base = out_meta[0]['base']
        for k in ids:
            vi = np.unique(tri[lab == k].ravel())
            p = pos[vi]
            dxz = np.linalg.norm((p - base) * [1, 0.35, 1], axis=1)
            b, t = p[np.argmin(dxz)], p[np.argmax(np.linalg.norm(p - p[np.argmin(dxz)], axis=1))]
            m, vt, sv = pca_frame(p)
            nrm = vt[2] if vt[2][1] >= 0 else -vt[2]
            frames.append((k, b, t, nrm, float(np.linalg.norm(t - b)), len(vi)))
        lens = np.array([f[4] for f in frames])
        for j, q in enumerate((55, 80)[:leaf_sprites]):
            k, b, t, nrm, ln, _ = frames[int(np.argmin(np.abs(lens - np.percentile(lens, q))))]
            vi = np.unique(tri[lab == k].ravel())
            if leaf_view == 'above':                       # an arching frond: from above it lies straight
                out = horizontal(t - b)
                d, up = unit(-UP + out * 0.08), out
            else:                                          # a blade on a stalk: face-on to the blade
                p = pos[vi]
                blade = p[np.linalg.norm(p - b, axis=1) > 0.45 * ln]
                _, vt, _ = pca_frame(blade if len(blade) > 8 else p)
                n2 = vt[2] if vt[2][1] >= 0 else -vt[2]
                d = -unit(n2 * 0.8 + UP * 0.2)
                up = unit((t - b) - d * ((t - b) @ d))
            mesh = plan.mesh(f'{tag}_leaf{j}', subset(pos, tri, lab == k, uv), L['mat'])
            plan.add(f'{tag}_leaf{j}', 'leaf', f'polyhaven:{asset}', (96, 256), [mesh], {'dir': list(d), 'up': list(up)},
                     {'fit': 0.02}, {'base': b, 'tip': t}, extra={'view': leaf_view}, samples=24)
        save_npz(analysis_path(tag), base=base, frames_dir=np.array([unit(f[2] - f[1]) for f in frames]), frames_len=lens,
                 frames_base=np.array([f[1] - base for f in frames]), frames_nrm=np.array([f[3] for f in frames]),
                 ext=np.array(out_meta[0]['ext']), hgt=np.array(out_meta[0]['hgt']))
    else:
        save_npz(analysis_path(tag), base=out_meta[0]['base'], ext=np.array(out_meta[0]['ext']), hgt=np.array(out_meta[0]['hgt']))


def plan_moss(plan):
    """A moss patch seen from above: moss_01's sprigs scattered over a ragged half-metre blob."""
    s = source('moss_01')
    nodes = s.prims
    rng = np.random.default_rng(11)
    P, Tt, U = [], [], []
    n0 = 0
    sprigs = []
    for p in nodes:
        q = p['pos'] - [p['pos'][:, 0].mean(), p['pos'][:, 1].min(), p['pos'][:, 2].mean()]
        sprigs.append((q, p['tri'], p['uv']))
    k = 0
    while k < 2600:
        x, z = rng.uniform(-0.3, 0.3, 2)
        r = math.hypot(x, z) / (0.26 + 0.05 * math.sin(3 * math.atan2(z, x) + 1) + 0.03 * math.sin(7 * math.atan2(z, x)))
        if r > 1:
            continue
        q, t, uv = sprigs[rng.integers(len(sprigs))]
        a = rng.uniform(0, 2 * np.pi)
        Rm = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
        sc = rng.uniform(1.6, 2.8) * (1.0 - 0.3 * r)
        P.append(q @ Rm.T * sc + [x, rng.uniform(-0.004, 0.0), z])
        Tt.append(t + n0)
        U.append(uv)
        n0 += len(q)
        k += 1
    mesh = plan.mesh('moss_patch', {'pos': np.vstack(P).astype(np.float32), 'tri': np.vstack(Tt).astype(np.int32), 'uv': np.vstack(U).astype(np.float32)}, s.parts['leaves']['mat'])
    plan.add('moss_patch', 'cluster', 'polyhaven:moss_01', (256, 256), [mesh], {'dir': list(unit([0.04, -1, 0.1])), 'up': [0, 0, -1]},
             {'centre': [0, 0, 0], 'width': 0.64, 'height': 0.64}, {}, extra={'world': 0.64, 'view': 'top'})


# OpenGameArt cut-outs used by the kit: name -> (file number, kind, atlas size w x h); downscaled to fit, never stretched
OGA_USE = {
    'oga_palm02': (2, 'frond', (192, 256)), 'oga_palm39': (39, 'frond', (160, 256)), 'oga_fanpalm05': (5, 'frond', (128, 128)),
    'oga_fern04': (4, 'frond', (96, 192)), 'oga_fern34': (34, 'frond', (128, 192)), 'oga_fern25': (25, 'frond', (96, 128)),
    'oga_leaf22': (22, 'leaf', (96, 128)), 'oga_leaf23': (23, 'leaf', (96, 96)), 'oga_banana31': (31, 'leaf', (96, 160)),
    'oga_leaf42': (42, 'leaf', (64, 64)), 'oga_leaf56': (56, 'leaf', (96, 64)),
    'oga_cluster13': (13, 'vine', (64, 192)), 'oga_cluster20': (20, 'cluster', (96, 128)), 'oga_cluster21': (21, 'cluster', (128, 128)),
    'oga_cluster33': (33, 'vine', (48, 192)), 'oga_cluster44': (44, 'cluster', (96, 128)), 'oga_cluster46': (46, 'cluster', (64, 128)),
    'oga_cluster47': (47, 'cluster', (64, 128)), 'oga_cluster48': (48, 'cluster', (128, 128)),
    'oga_conifer30': (30, 'cluster', (128, 96)),
    'oga_grass29': (29, 'grass', (128, 128)), 'oga_grass36': (36, 'grass', (96, 128)), 'oga_grass37': (37, 'grass', (96, 160)), 'oga_grass51': (51, 'grass', (128, 96)),
    'oga_twig06': (6, 'twig', (96, 128)), 'oga_twig38': (38, 'twig', (96, 128)),
}


def stage_sprites(args):
    """Plan every source sprite and render what is not rendered yet."""
    plan = Plan()
    t0 = time.time()
    for asset, tag in (('island_tree_01', 'isle1'), ('island_tree_02', 'isle2'), ('island_tree_03', 'isle3')):
        plan_isle(plan, asset, tag)
        print(f'planned {asset} {time.time() - t0:.0f}s', flush=True)
    plan_quiver(plan, 'quiver_tree_01', 'quiver1', 2)
    plan_quiver(plan, 'quiver_tree_02', 'quiver2', 1)
    plan_conifer(plan)
    print(f'planned conifers {time.time() - t0:.0f}s', flush=True)
    plan_plant(plan, 'fern_02', 'fern', node='fern_02_b', leaf_sprites=2, sides=1, kind='leaf', size_side=(256, 128), leaf_view='above')
    plan_plant(plan, 'calathea_orbifolia_01', 'calathea', node='calathea_orbifolia_01_a', leaf_sprites=2, sides=1, kind='leaf', size_side=(256, 128))
    plan_plant(plan, 'shrub_01', 'shrub1', split=9, leaf_sprites=0, sides=2, kind='cluster', size_side=(192, 192))
    plan_plant(plan, 'shrub_02', 'shrub2', node='shrub_02_a', leaf_sprites=0, sides=1, kind='cluster', size_side=(192, 192))
    plan_plant(plan, 'shrub_02', 'shrub2b', node='shrub_02_d', leaf_sprites=0, sides=1, top=False, kind='cluster', size_side=(192, 192))
    plan_plant(plan, 'shrub_04', 'shrub4', split=4, leaf_sprites=0, sides=2, kind='cluster', size_side=(192, 192))
    plan_moss(plan)
    print(f'planned all {len(plan.jobs)} sprites {time.time() - t0:.0f}s', flush=True)
    os.makedirs(WORK, exist_ok=True)
    json.dump(plan.jobs, open(os.path.join(WORK, 'sprite_jobs.json'), 'w'), indent=1)
    json.dump(plan.sprites, open(os.path.join(WORK, 'sprite_plan.json'), 'w'), indent=1)
    if '--plan-only' not in args:
        blender(os.path.join(WORK, 'sprite_jobs.json'), args)


def blender(jobs, args=()):
    cmd = ['nice', '-n', '5', 'blender', '-b', '--python', SPRITES_PY, '--', jobs] + (['--force'] if '--force' in args else [])
    t0 = time.time()
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    lines = [l for l in r.stdout.splitlines() if l.startswith(('SPRITE', 'JOBS', 'Error', 'Traceback')) or 'Error' in l]
    print('\n'.join(lines[-60:]))
    print(f'blender: {time.time() - t0:.0f}s, exit {r.returncode}', flush=True)
    if r.returncode:
        print(r.stdout[-4000:])
        raise SystemExit('blender failed')



# ----------------------------------------------------------------------------------------------- atlas

# impostors: (model, views) -> atlas size of each view. Reserved before the models exist; drawn by `impostors`.
IMPOSTORS = {'isle_tree_a': (2, (128, 128)), 'isle_tree_b': (2, (128, 128)), 'isle_tree_c': (2, (128, 128)),
             'quiver_a': (2, (96, 128)), 'quiver_b': (2, (96, 128)), 'palm_a': (2, (96, 128)), 'palm_b': (2, (96, 128)),
             'fir_a': (2, (64, 160)), 'fir_b': (2, (64, 160)), 'spruce_a': (2, (64, 160)), 'spruce_b': (2, (64, 160)), 'spruce_c': (2, (64, 160)),
             'rain_a': (2, (96, 128)), 'rain_b': (2, (96, 128)), 'rain_c': (2, (96, 128)), 'giant_a': (3, (128, 128)), 'giant_b': (3, (128, 128)),
             'giant_c': (3, (128, 128)), 'giant_d': (3, (128, 128)), 'giant_e': (3, (128, 128)), 'giant_f': (3, (128, 128)), 'shrub_a': (2, (96, 64)), 'shrub_b': (2, (96, 64)), 'shrub_c': (2, (96, 64))}
DROP = {'calathea_leaf1'}                       # rendered, but shows a bare stalk (its blade is edge-on)


def premul_resize(rgba, size):
    """RGBA float (straight alpha) to `size` (w, h), filtered with premultiplied colour (no dark fringes)."""
    a = rgba[..., 3:4]
    pm = np.concatenate([rgba[..., :3] * a, a], -1)
    out = np.stack([np.asarray(Image.fromarray(pm[..., c].astype(np.float32), 'F').resize(size, Image.LANCZOS if pm.shape[1] > size[0] * 2 else Image.BOX), np.float64)
                    for c in range(4)], -1)
    out[..., 3] = np.clip(out[..., 3], 0, 1)
    al = out[..., 3:4]
    out[..., :3] = np.where(al > 1e-4, out[..., :3] / np.maximum(al, 1e-4), 0)
    return np.clip(out, 0, 1)


def load_rgba(path):
    return np.asarray(Image.open(path).convert('RGBA'), np.float64) / 255


def trim(rgba, keep=2):
    ys, xs = np.nonzero(rgba[..., 3] > 0.02)
    if not len(xs):
        return rgba, (0, 0)
    x0, y0 = max(xs.min() - keep, 0), max(ys.min() - keep, 0)
    x1, y1 = min(xs.max() + keep + 1, rgba.shape[1]), min(ys.max() + keep + 1, rgba.shape[0])
    return rgba[y0:y1, x0:x1], (x0, y0)


def pack(items, size=ATLAS, pad=PAD):
    """Shelf packing, tallest first. items: {name: (w, h)} -> {name: (x, y)} or None if they do not fit."""
    order = sorted(items, key=lambda k: (-items[k][1], -items[k][0], k))
    x, y, shelf, out = pad, pad, 0, {}
    for k in order:
        w, h = items[k]
        if x + w + pad > size:
            x, y, shelf = pad, y + shelf + pad, 0
        if y + h + pad > size:
            return None
        out[k] = (x, y)
        x += w + pad
        shelf = max(shelf, h)
    return out


def dilate(rgba):
    """Colour pushed into every transparent texel from the nearest opaque one (mip levels then carry no fringe)."""
    solid = rgba[..., 3] >= 0.5
    _, (iy, ix) = distance_transform_edt(~solid, return_indices=True)
    out = rgba.copy()
    fill = rgba[iy, ix, :3]
    t = rgba[..., 3:4]
    keep = t > 0.02
    out[..., :3] = np.where(keep & ~solid[..., None], rgba[..., :3] * 0.5 + fill * 0.5, np.where(solid[..., None], rgba[..., :3], fill))
    return out


def write_atlas(raw, layout):
    """raw: the atlas with true alpha -> foliage.webp (colour dilated into the clear texels) + foliage.json + a preview."""
    img = dilate(raw)
    rgba = np.clip(np.round(img * 255), 0, 255).astype(np.uint8)
    os.makedirs(KITS, exist_ok=True)
    path = os.path.join(KITS, 'foliage.webp')
    Image.fromarray(rgba, 'RGBA').save(path, 'WEBP', quality=88, alpha_quality=100, exact=True, method=6)
    sprites = {}
    for k, v in sorted(layout.items()):
        x, y, w, h = v['px']
        sprites[k] = {'rect': [round(x / ATLAS, 6), round(y / ATLAS, 6), round((x + w) / ATLAS, 6), round((y + h) / ATLAS, 6)], 'source': v['source'], 'kind': v['kind']}
    json.dump({'size': ATLAS, 'sprites': sprites}, open(os.path.join(KITS, 'foliage.json'), 'w'), indent=1)
    os.makedirs(PREV, exist_ok=True)
    bg = np.ones_like(raw[..., :3]) * 0.45
    comp = raw[..., :3] * (raw[..., 3:4] >= 0.5) + bg * (raw[..., 3:4] < 0.5)
    Image.fromarray(np.round(comp * 255).astype(np.uint8)).save(os.path.join(PREV, 'atlas.jpg'), quality=88)
    return os.path.getsize(path)


def stage_atlas(args):
    plan = json.load(open(os.path.join(WORK, 'sprite_plan.json')))
    pieces, meta = {}, {}
    for name, sp in plan.items():
        if name in DROP:
            continue
        m = json.load(open(sp['png'] + '.json'))
        big = load_rgba(sp['png'])
        img = premul_resize(big, tuple(sp['size']))
        img, (ox, oy) = trim(img)
        f = sp['size'][0] / m['size'][0]                         # atlas pixels per render pixel
        pieces[name] = img
        meta[name] = dict(kind=sp['kind'], source=sp['source'], mpp=m['mpp'] / f, view=sp.get('view'),
                          anchors={k: [v[0] * f - ox, v[1] * f - oy] for k, v in m['anchors'].items()},
                          right=m['right'], up=m['up'], dir=m['dir'])
    for name, (num, kind, size) in OGA_USE.items():
        im = load_rgba(os.path.join(OGA, f'plant_{num:02d}.png'))
        im, _ = trim(im, 0)
        sc = min(size[0] / im.shape[1], size[1] / im.shape[0])
        img = premul_resize(im, (max(4, int(round(im.shape[1] * sc))), max(4, int(round(im.shape[0] * sc)))))
        pieces[name] = img
        meta[name] = dict(kind=kind, source=f'opengameart:60-cc0-vegetation-textures/plant_{num:02d}.png', mpp=None, anchors={})
    for model, (views, size) in IMPOSTORS.items():
        for v in range(views):
            name = f'imp_{model}_{v}'
            pieces[name] = np.zeros((size[1], size[0], 4))
            meta[name] = dict(kind='impostor', source=f'rendered:{model}__lod0', mpp=None, anchors={})
    sizes = {k: (v.shape[1], v.shape[0]) for k, v in pieces.items()}
    spots = pack(sizes)
    shrink = 1.0
    while spots is None:                        # never expected; shrink the photo cut-outs first
        shrink *= 0.9
        for k in pieces:
            if k.startswith('oga_') or k.startswith('shrub') or k.startswith('moss'):
                h, w = pieces[k].shape[:2]
                sizes[k] = (max(4, int(w * shrink)), max(4, int(h * shrink)))
        spots = pack(sizes)
    raw = np.zeros((ATLAS, ATLAS, 4))
    layout = {}
    for k, (x, y) in spots.items():
        w, h = sizes[k]
        img = pieces[k] if (img := pieces[k]).shape[:2] == (h, w) else premul_resize(pieces[k], (w, h))
        raw[y:y + h, x:x + w] = img
        layout[k] = dict(meta[k], px=[x, y, w, h])
    used = sum(w * h for w, h in sizes.values()) / ATLAS ** 2
    np.save(os.path.join(WORK, 'atlas_raw.npy'), raw.astype(np.float32))
    json.dump(layout, open(os.path.join(WORK, 'atlas_layout.json'), 'w'), indent=1)
    size = write_atlas(raw, layout)
    lowest = max(y + sizes[k][1] for k, (x, y) in spots.items())
    print(f'atlas: {len(layout)} sprites, {used * 100:.0f}% of the texels, packed to row {lowest}, foliage.webp {size} bytes')


# ----------------------------------------------------------------------------------------------- bark cells

BARK_CELLS = [  # (name, source, tiling, colour texture, normal texture, ao source)
    ('palm_tree_bark', 'polyhaven:palm_tree_bark', True, 'palm_tree_bark/palm_tree_bark_diff_1k.jpg', 'palm_tree_bark/palm_tree_bark_nor_gl_1k.jpg', ('ao', 'palm_tree_bark/palm_tree_bark_ao_1k.jpg', 'palm_tree_bark/palm_tree_bark_disp_1k.jpg')),
    ('tree_bark_03', 'polyhaven:tree_bark_03', True, 'tree_bark_03/tree_bark_03_diff_1k.jpg', 'tree_bark_03/tree_bark_03_nor_gl_1k.jpg', ('ao', 'tree_bark_03/tree_bark_03_ao_1k.jpg', 'tree_bark_03/tree_bark_03_disp_1k.jpg')),
    ('bark_brown_02', 'polyhaven:bark_brown_02', True, 'bark_brown_02/bark_brown_02_diff_1k.jpg', 'bark_brown_02/bark_brown_02_nor_gl_1k.jpg', ('ao', 'bark_brown_02/bark_brown_02_ao_1k.jpg', 'bark_brown_02/bark_brown_02_disp_1k.jpg')),
    ('roots', 'polyhaven:roots', True, 'roots/roots_diff_1k.jpg', 'roots/roots_nor_gl_1k.jpg', ('ao', 'roots/roots_ao_1k.jpg', 'roots/roots_disp_1k.jpg')),
    ('island_tree_01', 'polyhaven:island_tree_01 (trunk, own UVs)', False, 'island_tree_01/textures/island_tree_01_diff_1k.jpg', 'island_tree_01/textures/island_tree_01_nor_gl_1k.jpg', ('arm', 'island_tree_01/textures/island_tree_01_arm_1k.jpg', None)),
    ('island_tree_02', 'polyhaven:island_tree_02 (trunk, own UVs)', False, 'island_tree_02/textures/island_tree_02_diff_1k.jpg', 'island_tree_02/textures/island_tree_02_nor_gl_1k.jpg', ('arm', 'island_tree_02/textures/island_tree_02_arm_1k.jpg', None)),
    ('island_tree_03', 'polyhaven:island_tree_03 (trunk, own UVs)', False, 'island_tree_03/textures/island_tree_03_diff_1k.jpg', 'island_tree_03/textures/island_tree_03_nor_gl_1k.jpg', ('arm', 'island_tree_03/textures/island_tree_03_arm_1k.jpg', None)),
    ('quiver_tree_01', 'polyhaven:quiver_tree_01 (trunk, own UVs)', False, 'quiver_tree_01/textures/quiver_tree_01_trunk_diff_1k.jpg', 'quiver_tree_01/textures/quiver_tree_01_trunk_nor_gl_1k.jpg', ('arm', 'quiver_tree_01/textures/quiver_tree_01_trunk_arm_1k.jpg', None)),
    ('quiver_tree_02', 'polyhaven:quiver_tree_02 (trunk, own UVs)', False, 'quiver_tree_02/textures/quiver_tree_02_diff_1k.jpg', 'quiver_tree_02/textures/quiver_tree_02_nor_gl_1k.jpg', ('arm', 'quiver_tree_02/textures/quiver_tree_02_arm_1k.jpg', None)),
    ('fir_sapling_medium', 'polyhaven:fir_sapling_medium (branches, tiling)', True, 'fir_sapling_medium/textures/fir_sapling_medium_branches_diff_1k.jpg', 'fir_sapling_medium/textures/fir_sapling_medium_branches_nor_gl_1k.jpg', ('arm', 'fir_sapling_medium/textures/fir_sapling_medium_branches_arm_1k.jpg', None)),
]
CELL = {c[0]: i for i, c in enumerate(BARK_CELLS)}


def box_down(a, f):
    h, w = a.shape[:2]
    return a[:h - h % f, :w - w % f].reshape(h // f, f, w // f, f, *a.shape[2:]).mean((1, 3))


def stage_bark(args):
    n = len(BARK_CELLS)
    rows = -(-n // 8)
    # (the relief at 256 px a cell, as the colour: a cell is a couple of metres of bark, and 512 px of it cost the phone's
    #  download 1.2 MB more for detail a trunk on a phone's screen does not show)
    N = np.zeros((rows * 256, 8 * 256, 3), np.float64)
    Cc = np.zeros((rows * 256, 8 * 256, 3), np.float64)
    N[..., 0:2], N[..., 2] = 0.5, 1.0
    Cc[:] = 0.5
    cells = []
    for i, (name, src, tiling, diff, nor, (aok, aop, disp)) in enumerate(BARK_CELLS):
        col = np.asarray(Image.open(os.path.join(PH, diff)).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float64) / 255
        nrm = np.asarray(Image.open(os.path.join(PH, nor)).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float64) / 255 * 2 - 1
        ao = np.asarray(Image.open(os.path.join(PH, aop)).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float64)[..., 0] / 255
        if disp:
            dm = np.asarray(Image.open(os.path.join(PH, disp)).convert('L').resize((1024, 1024), Image.LANCZOS), np.float64) / 255
            dm = (dm - np.percentile(dm, 2)) / max(np.percentile(dm, 98) - np.percentile(dm, 2), 1e-3)
            ao = ao * (0.72 + 0.28 * np.clip(dm, 0, 1))                 # crevices darker than the ridges
        nn = box_down(nrm, 4)
        # a touch of low-pass (sigma 0.6 px at 256): the finest grain costs the JPEG most and shows least
        from scipy.ndimage import gaussian_filter
        nn = np.stack([gaussian_filter(nn[..., k], 0.6, mode='wrap' if tiling else 'nearest') for k in range(3)], -1)
        nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-6)
        r, c = divmod(i, 8)
        N[r * 256:(r + 1) * 256, c * 256:(c + 1) * 256, 0] = nn[..., 0] * 0.5 + 0.5
        N[r * 256:(r + 1) * 256, c * 256:(c + 1) * 256, 1] = nn[..., 1] * 0.5 + 0.5
        N[r * 256:(r + 1) * 256, c * 256:(c + 1) * 256, 2] = gaussian_filter(box_down(ao, 4), 0.5, mode='wrap' if tiling else 'nearest')
        cc = box_down(col, 4)
        Cc[r * 256:(r + 1) * 256, c * 256:(c + 1) * 256] = cc
        cells.append({'index': i, 'name': name, 'source': src, 'tiling': tiling, 'meanRGB': [round(float(v), 4) for v in cc.reshape(-1, 3).mean(0)]})
    pn = os.path.join(KITS, 'barkdetail-n.jpg')
    pc = os.path.join(KITS, 'barkdetail-c.jpg')
    Image.fromarray(np.clip(np.round(N * 255), 0, 255).astype(np.uint8)).save(pn, quality=92, subsampling=0)
    Image.fromarray(np.clip(np.round(Cc * 255), 0, 255).astype(np.uint8)).save(pc, quality=90, subsampling=0)
    json.dump({'size': 256, 'csize': 256, 'cols': 8, 'count': n, 'cells': cells}, open(os.path.join(KITS, 'barkdetail.json'), 'w'), indent=1)
    print(f'bark: {n} cells, barkdetail-n.jpg {os.path.getsize(pn)} B ({N.shape[1]}x{N.shape[0]}), barkdetail-c.jpg {os.path.getsize(pc)} B ({Cc.shape[1]}x{Cc.shape[0]})')


# ----------------------------------------------------------------------------------------------- geometry

class Geo:
    """Triangles of one material being gathered: pos, lighting normal, colour (sRGB rgb + a), uv0 [, uv1]."""

    def __init__(self, material):
        self.material = material
        self.P, self.N, self.C, self.U, self.U1, self.T = [], [], [], [], [], []
        self.n = 0
        self.cards = 0
        self.sprites = set()

    def add(self, pos, nrm, col, uv, tri, cell=None):
        pos = np.asarray(pos, np.float64).reshape(-1, 3)
        self.P.append(pos)
        self.N.append(unit(np.asarray(nrm, np.float64).reshape(-1, 3)))
        self.C.append(np.clip(np.asarray(col, np.float64).reshape(-1, 4), 0, 1))
        self.U.append(np.asarray(uv, np.float64).reshape(-1, 2))
        if cell is not None:
            self.U1.append(np.stack([np.full(len(pos), float(cell)), np.ones(len(pos))], 1))
        self.T.append(np.asarray(tri, np.int64).reshape(-1, 3) + self.n)
        self.n += len(pos)

    @property
    def tris(self):
        return sum(len(t) for t in self.T)

    def arrays(self):
        if not self.T:
            return None
        out = dict(pos=np.vstack(self.P), nrm=np.vstack(self.N), col=np.vstack(self.C), uv=np.vstack(self.U), tri=np.vstack(self.T))
        if self.U1:
            out['uv1'] = np.vstack(self.U1)
        return fix_triangles(out)


def fix_triangles(a):
    """No triangle without area; none whose stored normals look against its winding (a card is two-sided: its
    winding is turned to agree with the lighting normal; a bark sliver that folded over is dropped)."""
    p, t = a['pos'], a['tri']
    e1, e2 = p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]
    fn = np.cross(e1, e2)
    area = np.linalg.norm(fn, axis=1) / 2
    keep = area > 2e-6
    stored = a['nrm'][t].sum(1)
    turned = (fn * stored).sum(1) < 0
    t = t.copy()
    if 'uv1' in a:                                        # bark: one-sided
        keep &= ~(turned & (area < 0.02))
        flip = turned & keep
    else:
        flip = turned
    t[flip] = t[flip][:, [0, 2, 1]]
    a['tri'] = t[keep]
    return a


class Level:
    def __init__(self):
        self.card = Geo('card')
        self.bark = Geo('scanbark')

    @property
    def tris(self):
        return self.card.tris + self.bark.tris


LAYOUT = None


def sprite_rect(name):
    """(u0, v0, u1, v1) of a sprite, half a texel inside its edge."""
    x, y, w, h = LAYOUT[name]['px']
    e = 0.5
    return ((x + e) / ATLAS, (y + e) / ATLAS, (x + w - e) / ATLAS, (y + h - e) / ATLAS)


def sprite_px(name):
    return LAYOUT[name]['px'][2:]


def world_size(name, scale=1.0):
    """The size in metres a rendered sprite shows (w, h), at its source's scale times `scale`."""
    w, h = sprite_px(name)
    m = LAYOUT[name]['mpp']
    return w * m * scale, h * m * scale


def blend_normal(face, radial, k=0.6):
    """The lighting normal: k of the way from the card's own normal to the crown's radial direction."""
    face = unit(face)
    n = unit(radial * k + face * (1 - k))
    d = (n * face).sum(-1, keepdims=True)
    return unit(n + face * np.maximum(0.08 - d, 0))


def quad(level, centre, right, up, w, h, sprite, facing, radial_of, colour_of, wind_of, mirror=False, k=0.6, normals=None):
    """One card: corners centre +- right w/2 +- up h/2, the sprite upright on it. `facing`: the side its winding
    looks to; `radial_of(points)`: the volume's outward directions there; `colour_of`, `wind_of`: per point.
    `normals(points)`: its lighting normals as they are, instead of blended toward the card's own (blend_normal)."""
    right, up = unit(right), unit(up)
    P = np.array([centre - right * w / 2 + up * h / 2, centre + right * w / 2 + up * h / 2,
                  centre + right * w / 2 - up * h / 2, centre - right * w / 2 - up * h / 2])
    u0, v0, u1, v1 = sprite_rect(sprite)
    if mirror:
        u0, u1 = u1, u0
    UV = np.array([[u0, v0], [u1, v0], [u1, v1], [u0, v1]])
    fn = np.cross(right, -up)
    tri = np.array([[0, 1, 2], [0, 2, 3]])
    if fn @ facing < 0:
        fn, tri = -fn, tri[:, [0, 2, 1]]
    nrm = normals(P) if normals is not None else blend_normal(np.repeat(fn[None], 4, 0), radial_of(P), k)
    col = np.concatenate([colour_of(P), wind_of(P)[:, None]], 1)
    level.card.add(P, nrm, col, UV, tri)
    level.card.cards += 1
    level.card.sprites.add(sprite)


def strip(level, pts, side, widths, sprite, facing, radial_of, colour_of, wind, k=0.6, half=None):
    """A bent card along a centreline `pts` (base first), `side` unit vectors across it, the sprite's bottom at the
    base and its top at the tip. `wind`: per point along it. half: 'l' or 'r' draws one half of the sprite only."""
    pts = np.asarray(pts, np.float64)
    side = unit(np.asarray(side, np.float64))
    n = len(pts)
    widths = np.asarray(widths, np.float64)
    u0, v0, u1, v1 = sprite_rect(sprite)
    um = (u0 + u1) / 2
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    t = seg / max(seg[-1], 1e-9)
    if half == 'l':
        L, R, ua, ub = pts - side * widths[:, None], pts, u0, um
    elif half == 'r':
        L, R, ua, ub = pts, pts + side * widths[:, None], um, u1
    else:
        L, R, ua, ub = pts - side * widths[:, None] / 2, pts + side * widths[:, None] / 2, u0, u1
    P = np.vstack([L, R])
    V = v1 + (v0 - v1) * t
    UV = np.vstack([np.stack([np.full(n, ua), V], 1), np.stack([np.full(n, ub), V], 1)])
    tri = []
    for i in range(n - 1):
        tri += [[i, n + i, n + i + 1], [i, n + i + 1, i + 1]]
    tri = np.array(tri)
    tang = unit(np.gradient(pts, axis=0)) if n > 1 else np.repeat(UP[None], n, 0)
    fn = unit(np.cross(side, tang))
    face = np.sign((fn * facing).sum(-1, keepdims=True) + 1e-9) * fn
    fnv = np.vstack([face, face])
    # winding: agree with the facing of the strip's middle
    a, b, c = P[tri[0, 0]], P[tri[0, 1]], P[tri[0, 2]]
    if np.cross(b - a, c - a) @ face[0] < 0:
        tri = tri[:, [0, 2, 1]]
    nrm = blend_normal(fnv, radial_of(P), k)
    col = np.concatenate([colour_of(P), np.r_[wind, wind][:, None]], 1)
    level.card.add(P, nrm, col, UV, tri)
    level.card.cards += 1
    level.card.sprites.add(sprite)


def frame_of(direction):
    """Two unit vectors across a direction (any)."""
    d = unit(direction)
    a = unit(np.cross(d, UP if abs(d[1]) < 0.95 else np.array([1.0, 0, 0])))
    return a, np.cross(a, d)


def rot_about(v, axis, ang):
    axis = unit(axis)
    v = np.asarray(v, np.float64)
    return v * math.cos(ang) + np.cross(axis, v) * math.sin(ang) + axis * (axis @ v) * (1 - math.cos(ang))


def tube(level, pts, radii, sides, cell, colour_of, u_repeat=1.0, v_len=1.5, cap_end=False, cap_start=False, noise=None, rng=None, closed_dir=None):
    """A bark tube along `pts` (scanbark): rings of `sides` corners, UV round it and along it (tiling cell)."""
    pts = np.asarray(pts, np.float64)
    n = len(pts)
    tang = unit(np.gradient(pts, axis=0)) if n > 1 else np.repeat(UP[None], 1, 0)
    a0, _ = frame_of(tang[0])
    rings, nrms, uvs = [], [], []
    a = a0
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    for i in range(n):
        a = unit(a - tang[i] * (a @ tang[i]))
        b = np.cross(tang[i], a)
        ang = np.linspace(0, 2 * np.pi, sides + 1)
        r = radii[i] * (1 + (noise(i, ang) if noise else 0))
        ring = pts[i] + (np.cos(ang)[:, None] * a + np.sin(ang)[:, None] * b) * np.atleast_1d(r)[:, None]
        nr = np.cos(ang)[:, None] * a + np.sin(ang)[:, None] * b
        rings.append(ring)
        nrms.append(nr)
        uvs.append(np.stack([ang / (2 * np.pi) * u_repeat, np.full(sides + 1, seg[i] / v_len)], 1))
    P = np.vstack(rings)
    N = np.vstack(nrms)
    UV = np.vstack(uvs)
    m = sides + 1
    tri = []
    for i in range(n - 1):
        for j in range(sides):
            p0, p1, p2, p3 = i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j
            tri += [[p0, p2, p1], [p0, p3, p2]]
    tri = np.array(tri)
    # wound to look out
    a_, b_, c_ = P[tri[0, 0]], P[tri[0, 1]], P[tri[0, 2]]
    if np.cross(b_ - a_, c_ - a_) @ N[tri[0, 0]] < 0:
        tri = tri[:, [0, 2, 1]]
    col = np.concatenate([colour_of(P), np.zeros((len(P), 1))], 1)
    level.bark.add(P, N, col, UV, tri, cell)
    for cap, i, sgn in ((cap_start, 0, -1), (cap_end, n - 1, 1)):
        if cap:
            ring = rings[i][:-1]
            cen = ring.mean(0) + tang[i] * sgn * radii[i] * 0.25
            Pc = np.vstack([ring, cen[None]])
            Nc = unit(np.vstack([unit(ring - pts[i]) * 0.4 + tang[i] * sgn, tang[i][None] * sgn]))
            uvc = np.vstack([(ring - pts[i]) @ np.stack([a, np.cross(tang[i], a)], 1) / v_len, [[0, 0]]])
            tc = np.array([[j, (j + 1) % sides, sides] for j in range(sides)])
            if np.cross(Pc[tc[0, 1]] - Pc[tc[0, 0]], Pc[tc[0, 2]] - Pc[tc[0, 0]]) @ (tang[i] * sgn) < 0:
                tc = tc[:, [0, 2, 1]]
            level.bark.add(Pc, Nc, np.concatenate([colour_of(Pc), np.zeros((len(Pc), 1))], 1), uvc, tc, cell)


def vertex_normals(pos, tri):
    key = np.round(pos * 1e4).astype(np.int64)
    _, weld = np.unique(key, axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    fn = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    acc = np.zeros((weld.max() + 1, 3))
    for k in range(3):
        np.add.at(acc, weld[tri[:, k]], fn)
    return unit(acc[weld])


# ----------------------------------------------------------------------------------------------- model helpers

def crown_lighting(C, radii):
    """Outward directions of an ellipsoidal crown (normalised by its radii, so a flat crown lights flat)."""
    radii = np.asarray(radii, np.float64)

    def f(P):
        return unit((np.asarray(P) - C) / radii ** 2 * radii.mean())
    return f


def crown_colour(C, radii, rng=None, dark=0.5, low=0.22, tint=(1, 1, 1)):
    """Occlusion inside a crown (darker toward its middle and low down)."""
    radii = np.asarray(radii, np.float64)
    tint = np.asarray(tint, np.float64)

    def f(P):
        q = (np.asarray(P) - C) / radii
        depth = np.linalg.norm(q, axis=1)
        ao = dark + (1 - dark) * smoothstep(0.15, 1.05, depth)
        ao *= 1 - low * (1 - smoothstep(-1.0, 0.8, q[:, 1]))
        return np.clip(ao[:, None] * tint[None, :], 0, 1)
    return f


def crown_wind(C, radii, lo=0.12):
    radii = np.asarray(radii, np.float64)

    def f(P):
        d = np.linalg.norm((np.asarray(P) - C) / radii, axis=1)
        return np.clip(lo + (1 - lo) * smoothstep(0.2, 1.15, d), 0, 1)
    return f


def crown_cards(level, rng, centres, C, radii, side_sprites, top_sprites, size, colour, wind, light, sizes=None,
                top_share=1.0, flat=0.0, pull=0.0, n_side=2):
    """Clusters of a crown as cards: two upright ones across each other facing out of the crown and, in its upper
    part, one lying open to the sky."""
    for i, c in enumerate(centres):
        out = unit((c - C) / np.asarray(radii) ** 2)
        oh = horizontal(out) if np.hypot(out[0], out[2]) > 1e-3 else unit([1.0, 0, 0])
        s0 = (sizes[i] if sizes is not None else size) * rng.uniform(0.85, 1.15)
        cc = c - out * pull * s0
        hrel = (c[1] - C[1]) / radii[1]
        for j in range(n_side):
            n = unit(oh * math.cos(0.25 * flat) + UP * math.sin(0.25 * flat) + rng.normal(0, 0.22, 3))
            n = rot_about(n, UP, (j * rng.uniform(1.1, 1.9)) if j else rng.uniform(-0.3, 0.3))
            r = unit(np.cross(UP, n)) if abs(n[1]) < 0.97 else unit([1.0, 0, 0])
            u = np.cross(n, r)
            tw = rng.uniform(-0.35, 0.35)
            r, u = rot_about(r, n, tw), rot_about(u, n, tw)
            sp = side_sprites[rng.integers(len(side_sprites))]
            w_, h_ = s0, s0 * (sprite_px(sp)[1] / sprite_px(sp)[0])
            quad(level, cc + rng.normal(0, 0.08, 3) * s0, r, u, w_, h_, sp, out, light, colour, wind, mirror=bool(rng.integers(2)))
        if top_sprites and (hrel > -0.2 or rng.random() < 0.3) and rng.random() < top_share:
            n = unit(UP * 1.0 + out * 0.6 + rng.normal(0, 0.15, 3))
            r = unit(np.cross(n, oh)) if abs(n @ oh) < 0.97 else unit(np.cross(n, [0, 0, 1.0]))
            u = np.cross(r, n)
            r, u = rot_about(r, n, rng.uniform(0, 6.28)), rot_about(u, n, 0)
            u = np.cross(n, r)
            sp = top_sprites[rng.integers(len(top_sprites))]
            quad(level, cc + UP * s0 * 0.1, r, u, s0 * 0.95, s0 * 0.95 * (sprite_px(sp)[1] / sprite_px(sp)[0]), sp, UP + out, light, colour, wind,
                 mirror=bool(rng.integers(2)))


def connect(level, cards_c, sizes, anchor_pts, rng, cell, colour, r0=0.05, r1=0.025, max_links=60):
    """No card floats: cards that do not reach the wood, card by overlapping card, get a twig to the nearest
    point of what does (wood or a held card). Returns how many twigs were added."""
    cards_c = np.asarray(cards_c)
    held = np.zeros(len(cards_c), bool)
    tree = cKDTree(anchor_pts)
    d, _ = tree.query(cards_c)
    held |= d < sizes * 0.6
    changed = True
    while changed:
        changed = False
        hc = cards_c[held]
        if not len(hc):
            break
        t2 = cKDTree(hc)
        for i in np.nonzero(~held)[0]:
            dd, j = t2.query(cards_c[i])
            if dd < sizes[i] * 0.75:
                held[i] = True
                changed = True
    links = 0
    for i in np.argsort(-d):
        if held[i] or links >= max_links:
            continue
        cand = [anchor_pts[tree.query(cards_c[i])[1]]]
        if held.any():
            hc = cards_c[held]
            cand.append(hc[np.argmin(np.linalg.norm(hc - cards_c[i], axis=1))])
        tgt = min(cand, key=lambda p: np.linalg.norm(p - cards_c[i]))
        a, b = tgt, cards_c[i]
        mid = (a + b) / 2 + UP * np.linalg.norm(b - a) * 0.08
        tube(level, [a, mid, b], [r0, (r0 + r1) / 2, r1], 3, cell, colour, u_repeat=0.5, v_len=1.0)
        held[i] = True
        links += 1
    return links, int((~held).sum())


def trunk_part(level, dec, i, scale, cell, foot=1.6, crown_y=None, offset=None):
    """A decimated source trunk (its own UVs) as scanbark, scaled to the model, occlusion at the foot."""
    pos = dec[f'pos{i}'] * scale
    uv = dec[f'uv{i}']
    tri = dec[f'tri{i}']
    nrm = vertex_normals(pos, tri)
    ao = 0.62 + 0.38 * smoothstep(0.0, foot, pos[:, 1])
    if crown_y is not None:
        ao *= 1 - 0.18 * smoothstep(crown_y * 0.8, crown_y * 1.15, pos[:, 1])
    col = np.concatenate([np.repeat(ao[:, None], 3, 1), np.zeros((len(pos), 1))], 1)
    level.bark.add(pos, nrm, col, uv, tri, cell)
    return pos


def impostor(level, model, H, half_w, y0=0.0, views=2):
    """lod3: crossed upright quads, each with its own view of lod0 (drawn later into its reserved rect). Returns
    the frames the pictures must be taken on. A quad is seen from both sides and a view from either is the same
    picture, so its normals are the crown's outward directions only (from a point a quarter up the frame), none
    leaning to the side the quad faces: whichever side the sun is on, the tree takes it alike (0.26.1's leaned to
    +z or +x and took none of a sun behind them)."""
    frames = []
    n, (vw, vh) = IMPOSTORS[model]
    aspect = vw / vh
    fh = max(H * 1.02, 2 * half_w / aspect)
    fw = fh * aspect
    for v in range(n):
        ang = math.pi * v / n
        d = np.array([math.sin(ang), 0.0, math.cos(ang)])         # the quad faces along d
        r = np.cross(UP, d)
        sp = f'imp_{model}_{v}'
        centre = np.array([0.0, y0 + fh / 2, 0.0])
        light = lambda P: unit(np.asarray(P) - np.array([0, y0 + fh * 0.45, 0]) + UP * fh * 0.2)
        colour = lambda P: np.ones((len(P), 3))
        quad(level, centre, r, UP, fw, fh, sp, d, light, colour, lambda P: np.zeros(len(P)), normals=light)
        frames.append({'sprite': sp, 'dir': list(-d), 'right': list(r), 'centre': list(centre), 'width': fw, 'height': fh})
    return frames


# ----------------------------------------------------------------------------------------------- the models

DEC = os.path.join(WORK, 'dec')
ISLE = {'isle_tree_a': ('island_tree_01', 'isle1', 10.0, (1.0, 1.02, 0.96)), 'isle_tree_b': ('island_tree_02', 'isle2', 8.6, (0.97, 1.0, 0.94)),
        'isle_tree_c': ('island_tree_03', 'isle3', 8.2, (1.02, 1.0, 0.92))}
QUIVER = {'quiver_a': ('quiver_tree_01', 'quiver1', 6.5), 'quiver_b': ('quiver_tree_02', 'quiver2', 4.8)}
TRUNK_TARGETS = {'island_tree_01': [1500, 600, 150], 'island_tree_02': [1500, 600, 150], 'island_tree_03': [1500, 600, 150],
                 'quiver_tree_01': [1100, 420, 100], 'quiver_tree_02': [1100, 420, 100]}


def prepare_trunks():
    """Source trunks (ground patches dropped) decimated by Blender to each level's triangle count."""
    jobs = []
    for asset, targets in TRUNK_TARGETS.items():
        A = np.load(analysis_path(asset))
        pos, uv, tri = A['trunk_pos'], A['trunk_uv'], A['trunk_tri']
        c = tri_centres(pos, tri)
        fn = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
        flat = (c[:, 1] < 0.05) & (np.abs(unit(fn)[:, 1]) > 0.85)
        sub = subset(pos, tri, ~flat, uv)
        inp = save_npz(os.path.join(DEC, f'{asset}_in.npz'), **sub)
        jobs.append({'decimate': inp, 'targets': targets, 'out': os.path.join(DEC, f'{asset}_dec.npz')})
    if not all(os.path.exists(j['out']) for j in jobs):
        path = os.path.join(WORK, 'dec_jobs.json')
        json.dump(jobs, open(path, 'w'))
        blender(path)
    return {a: dict(np.load(os.path.join(DEC, f'{a}_dec.npz'))) for a in TRUNK_TARGETS}


def bark_colour(foot=1.5, base=0.62, tint=(1, 1, 1)):
    tint = np.asarray(tint, np.float64)

    def f(P):
        ao = base + (1 - base) * smoothstep(0.0, foot, np.asarray(P)[:, 1])
        return np.clip(ao[:, None] * tint[None], 0, 1)
    return f


def build_isle(model, dec, rng):
    asset, tag, height, tint = ISLE[model]
    A = dict(np.load(analysis_path(asset)))
    src_h = max(A['leaf_cen'][:, 1].max() + float(A['R']) * 0.5, A['trunk_pos'][:, 1].max())
    sc = height / src_h
    cen = A['leaf_cen'] * sc
    C = A['centre'] * sc
    radii = np.maximum(np.percentile(np.abs(cen - C), 92, axis=0) * 1.05, 0.8)
    side = [f'{tag}_s{j}' for j in range(4)]
    top = [f'{tag}_t{j}' for j in range(2)]
    world = world_size(side[0], sc)[0]
    light, wind = crown_lighting(C, radii), crown_wind(C, radii)
    colour = crown_colour(C, radii, dark=0.48, tint=tint)
    levels, info = [], {}
    for li, (K, mult, pull) in enumerate([(150, 1.0, 0.0), (52, 1.55, 0.12), (16, 2.5, 0.25)]):
        L = Level()
        tpos = trunk_part(L, dec[asset], li, sc, CELL[asset], crown_y=C[1] - radii[1])
        cent, lab = kmeans2(cen, K, seed=10 + li, minit='++')
        cnt = np.bincount(lab, minlength=K)
        cent = cent[cnt > 0]
        cnt = cnt[cnt > 0]
        sizes = world * mult * np.clip(np.sqrt(cnt / cnt.mean()), 0.75, 1.3)
        crown_cards(L, rng, cent, C, radii, side, top, world * mult, colour, wind, light, sizes=sizes, pull=pull, top_share=0.85)
        if li < 2:
            links, loose = connect(L, cent, sizes, tpos, rng, CELL['bark_brown_02'], bark_colour(base=0.7), r0=0.035 * sc, r1=0.018 * sc)
            info[f'twigs_lod{li}'] = links
        levels.append(L)
    return levels, dict(info, C=C, radii=radii, sc=sc, trunk=dec[asset]['pos0'] * sc)


def build_quiver(model, dec, rng):
    asset, tag, height = QUIVER[model]
    A = dict(np.load(analysis_path(asset)))
    src_h = max(A['heads'][:, 1].max() + A['radii'].max() * 0.8, A['trunk_pos'][:, 1].max())
    sc = height / src_h
    heads = A['heads'] * sc
    radii = A['radii'] * sc
    main = int(np.argmax(A['leaf_area']))
    world = world_size(f'{tag}_side', sc)[0]
    levels = []
    for li, (nside, ntop) in enumerate([(4, 2), (2, 1), (2, 1)]):
        L = Level()
        trunk_part(L, dec[asset], li, sc, CELL[asset], crown_y=heads[:, 1].min())
        for h, (c, r) in enumerate(zip(heads, radii)):
            s0 = world * r / radii[main]
            rr = np.array([r, r * 0.8, r])
            light, colour = crown_lighting(c, rr), crown_colour(c, rr, dark=0.55, low=0.1)
            wind = lambda P, c=c, r=r: np.clip(0.05 + 0.35 * np.linalg.norm(np.asarray(P) - c, axis=1) / r, 0, 0.45)
            a0 = rng.uniform(0, np.pi)
            for j in range(nside):
                n = rot_about(np.array([1.0, 0, 0]), UP, a0 + np.pi * j / nside)
                quad(L, c, np.cross(UP, n), UP, s0, s0, f'{tag}_side', n, light, colour, wind, mirror=bool(j % 2))
            for j in range(ntop):
                n = unit(UP + rng.normal(0, 0.08, 3))
                r1 = rot_about(np.array([1.0, 0, 0]), UP, a0 + j * 1.3)
                r1 = unit(r1 - n * (r1 @ n))
                quad(L, c + UP * s0 * (0.08 - 0.12 * j), r1, np.cross(n, r1), s0 * 0.95, s0 * 0.95, f'{tag}_top', UP, light, colour, wind)
        levels.append(L)
    return levels, dict(C=heads.mean(0), radii=np.array([radii.max() * 1.6, radii.max(), radii.max() * 1.6]), sc=sc, trunk=dec[asset]['pos0'] * sc)


def palm_frond(L, rng, base, az, elev, length, width, sprite, segs, C, light, colour, folded=True):
    """A frond: its midrib rising at `elev` and bowing down under its weight; folded, its two halves rise from the
    midrib in a V (it then has a shape from the side too)."""
    d = np.array([math.cos(az) * math.cos(elev), math.sin(elev), math.sin(az) * math.cos(elev)])
    t = np.linspace(0, 1, segs + 1)
    droop = 0.55 + 0.25 * rng.random()
    pts = base[None] + d[None] * length * t[:, None] - UP[None] * droop * length * t[:, None] ** 2
    tang = unit(np.gradient(pts, axis=0))
    side = unit(np.cross(tang, UP))
    w = width * np.clip(np.sin(np.pi * np.clip(t * 0.85 + 0.12, 0, 1)) ** 0.7, 0.18, 1)
    wind = np.clip(0.04 + 0.96 * t ** 1.3, 0, 1)
    if folded:
        strip(L, pts, unit(side + UP[None] * 0.42), w / 2, sprite, UP, light, colour, wind, half='r')
        strip(L, pts, unit(side - UP[None] * 0.42), w / 2, sprite, UP, light, colour, wind, half='l')
    else:
        strip(L, pts, side, w, sprite, UP, light, colour, wind)


# A palm's fronds: how far under its crown (in crown radii) the point they are lit outward from lies, and their
# occlusion (crown_colour's dark, low): as light as the other trees' (their cards' tint averages 0.68 to 0.95).
PALM_LIGHT_DROP = 0.6
PALM_AO = (0.78, 0.12)


def build_palm(model, rng):
    H = {'palm_a': 11.5, 'palm_b': 9.0}[model]
    lean = {'palm_a': 2.2, 'palm_b': 1.2}[model]
    az0 = rng.uniform(0, 2 * np.pi)
    ld = np.array([math.cos(az0), 0, math.sin(az0)])
    sprites = ['oga_palm02', 'oga_palm39'] if model == 'palm_a' else ['oga_palm39', 'oga_palm02']
    t = np.linspace(0, 1, 15)
    P0, P1, P2 = np.zeros(3), ld * lean * 0.15 + UP * H * 0.5, ld * lean + UP * H
    spine = (1 - t)[:, None] ** 2 * P0 + 2 * ((1 - t) * t)[:, None] * P1 + (t ** 2)[:, None] * P2
    spine[0, 1] -= 0.25
    top = spine[-1]
    C = top + UP * 0.3
    radii = np.array([3.6, 1.8, 3.6]) * H / 11.5
    # The fronds are lit as an umbrella: outward from a point under the crown, on a round volume. (The flat crown's own
    # outward directions turned every drooping frond to the ground, and the game lights a card by its normal from
    # either side: lit from below only, with the crown's darkest occlusion on top, the fronds drew black in daylight.)
    light = crown_lighting(C - UP * radii[0] * PALM_LIGHT_DROP, np.full(3, radii[0]))
    colour = crown_colour(C, radii, dark=PALM_AO[0], low=PALM_AO[1], tint=(1.0, 1.0, 0.95))
    levels = []
    for li, (nfr, segs, sides, rings, folded) in enumerate([(13, 6, 9, 14, True), (9, 4, 6, 7, False), (6, 2, 4, 3, False)]):
        L = Level()
        idx = np.linspace(0, len(spine) - 1, rings + 1).round().astype(int)
        sp = spine[idx]
        tt = t[idx]
        radii_t = 0.2 * H / 11.5 * (1.0 + 0.45 * smoothstep(0.12, 0.0, tt)) * (1 - 0.18 * tt)
        noise = (lambda i, ang: 0.04 * np.sin(ang * 3 + i)) if li == 0 else None
        tube(L, sp, radii_t, sides, CELL['palm_tree_bark'], bark_colour(foot=2.0, base=0.6), u_repeat=2.0, v_len=0.8, cap_end=True, noise=noise)
        r2 = np.random.default_rng(100)
        for k in range(nfr):
            az = 2 * np.pi * k / nfr + r2.uniform(-0.2, 0.2) + az0
            ring = k % 3
            elev = [0.75, 0.3, -0.15][ring] + r2.uniform(-0.15, 0.15)
            length = (3.4 + r2.uniform(-0.3, 0.6)) * H / 11.5 * [0.85, 1.0, 1.0][ring]
            width = 1.25 * H / 11.5 * r2.uniform(0.9, 1.1)
            palm_frond(L, r2, top + rot_about(np.array([0.15, 0, 0]), UP, az), az, elev, length, width, sprites[k % 2], segs, C, light, colour, folded)
        levels.append(L)
    return levels, dict(C=C, radii=radii, trunk=spine, trunk_r=0.2 * H / 11.5)


# A mature conifer (plan_conifer's pictures): H m tall at size 1, its lowest whorl `base` m up, its widest branch R m
# long, the crown's outline R x (1 - t)^p from its base (t 0) to its top (t 1); `n` branches a whorl, a whorl every `dw` m;
# the snow-laden pictures or the plain ones. Ko-Wahi's spruces carry snow; the foothills' firs (bare ground) none.
CONIFERS = {
    'spruce_a': dict(H=21.0, base=1.3, R=3.6, p=0.95, n=7, dw=0.42, snow=True, seed=51),
    'spruce_b': dict(H=15.5, base=0.9, R=3.1, p=0.85, n=7, dw=0.40, snow=True, seed=52),
    'spruce_c': dict(H=11.0, base=0.6, R=1.9, p=1.05, n=6, dw=0.36, snow=True, seed=53),
    'fir_a': dict(H=17.0, base=1.6, R=3.2, p=0.9, n=7, dw=0.42, snow=False, seed=54),
    'fir_b': dict(H=12.0, base=1.1, R=2.4, p=0.95, n=6, dw=0.38, snow=False, seed=55),
}


def sprite_frame(name):
    """A rendered sprite's rectangle in its source's frame: (centre, right, up, width, height), from its anchor 'base'
    (the source's origin), its metres per atlas pixel and the camera's axes (stage_atlas keeps them)."""
    L_ = LAYOUT[name]
    w, h = L_['px'][2:]
    m = L_['mpp']
    ax, ay = L_['anchors']['base']
    right, up = np.asarray(L_['right'], np.float64), np.asarray(L_['up'], np.float64)
    centre = right * (w / 2 - ax) * m - up * (h / 2 - ay) * m
    return centre, right, up, w * m, h * m


def sprite_length(name):
    """The length of the branch a sprite shows: its tip's distance from its base along the source's +x."""
    L_ = LAYOUT[name]
    m = L_['mpp']
    (ax, ay), (tx, ty) = L_['anchors']['base'], L_['anchors']['tip']
    right, up = np.asarray(L_['right']), np.asarray(L_['up'])
    return float((right * (tx - ax) * m - up * (ty - ay) * m)[0])


_RAW_ATLAS = None


def sprite_reach(name):
    """How far a sprite's needles reach along its branch, as a multiple of its base-to-tip anchors: its farthest texel
    the cards keep (alpha >= 0.5, their cutoff) along the base-to-tip direction. (An assembled spray's 'tip' anchor is
    its limb's end; its side shoots run on past it: conb1_side's to 1.77 x.)"""
    global _RAW_ATLAS
    if _RAW_ATLAS is None:
        _RAW_ATLAS = np.load(os.path.join(WORK, 'atlas_raw.npy'))
    L_ = LAYOUT[name]
    x, y, w, h = L_['px']
    ys, xs = np.nonzero(_RAW_ATLAS[y:y + h, x:x + w, 3] >= 0.5)
    (ax, ay), (tx, ty) = L_['anchors']['base'], L_['anchors']['tip']
    d = np.array([tx - ax, ty - ay], np.float64)
    n = float(np.linalg.norm(d))
    return float(((xs - ax) * d[0] + (ys - ay) * d[1]).max() / n / n) if len(xs) else 1.0


# a conifer's leader: the bare spray of CON_ASSEMBLIES' middle branch, stood upright (build_conifer)
LEADER = 'conb1_side'


def build_conifer(model, rng):
    p = CONIFERS[model]
    H, base, R, pw = p['H'], p['base'], p['R'], p['p']
    rng = np.random.default_rng(p['seed'])
    snow = '_snow' if p['snow'] else ''
    kinds = [(f'{a[0]}{snow}_side', f'{a[0]}{snow}_top', sprite_length(f'{a[0]}{snow}_side')) for a in CON_ASSEMBLIES]
    top_y = H - 1.1                                        # (the leader stands above the last whorl)
    C = np.array([0.0, base + (top_y - base) * 0.38, 0.0])
    radii = np.array([R, (top_y - base) * 0.62, R])
    light = crown_lighting(C, radii)
    colour = crown_colour(C, radii, dark=0.62, low=0.14, tint=(1.0, 1.0, 1.0) if p['snow'] else (0.96, 1.0, 1.0))
    r0 = 0.0135 * H + 0.03
    trunk_r = lambda y: r0 * (1 - 0.93 * smoothstep(0, H, y)) * (1 + 0.35 * smoothstep(0.7, 0.0, y))

    # every branch of the finest level: (height, azimuth, length, rise, roll); the coarser levels take some of them, larger
    whorls = np.arange(base, top_y, p['dw'])
    branches = []
    for i, y in enumerate(whorls):
        off = i * 2.39996 + rng.uniform(-0.2, 0.2)          # (each whorl turned by the golden angle)
        t = (y - base) / (top_y - base)
        for j in range(p['n']):
            ln = max(0.3, R * (1 - t) ** pw * rng.uniform(0.82, 1.08) + 0.25 * (1 - t))
            if t < 0.06:
                ln *= 0.88                                   # (the lowest whorl a little shorter: shaded, broken by snow)
            rise = -0.32 + 0.52 * t + rng.uniform(-0.07, 0.07)   # (low branches bow down, the top ones rise)
            branches.append((y + rng.uniform(-0.08, 0.08), off + 2 * np.pi * j / p['n'] + rng.uniform(-0.22, 0.22), ln, rise, rng.uniform(-0.12, 0.12), i, j))
    levels = []
    # (level: which whorls, how many of a whorl's branches, the cards' size, whether every branch has its top card)
    for li, (every, keep, grow, tops, sides, rings) in enumerate([(1, p['n'], 1.0, 1.0, 8, 12), (2, p['n'] - 1, 1.1, 1.0, 6, 6), (4, 4, 1.3, 0.5, 4, 2)]):
        L = Level()
        ys = np.linspace(-0.2, H - 0.6, rings + 1)
        spine = np.stack([np.zeros_like(ys), ys, np.zeros_like(ys)], 1)
        tube(L, spine, np.array([trunk_r(max(y, 0)) for y in ys]) + 0.01, sides, CELL['bark_brown_02'], bark_colour(foot=1.4, base=0.6),
             u_repeat=2.0, v_len=1.6)
        for (y, az, ln, rise, roll, i, j) in branches:
            # (the branches it keeps spread round the whorl; level 1 keeps every whorl of the crown's top three tenths,
            #  where the branches are 0.3-0.8 m: with every second one gone the top read as a bare stem from 30-80 m)
            if (i % every and not (li == 1 and whorls[i] >= base + 0.7 * (top_y - base))) or (j * keep) % p['n'] >= keep:
                continue
            k = 0 if ln >= 2.2 else 1 if ln >= 1.3 else 2
            side_sp, top_sp, src_len = kinds[k]
            sc = ln / src_len * grow
            Rm = rot_y(az) @ rot_z(rise)
            d = Rm @ np.array([1.0, 0, 0])
            at = np.array([0.0, y, 0.0]) + horizontal(d) * trunk_r(y) * 0.5
            wind = lambda P, at=at, ln=ln: np.clip(0.06 + 0.85 * np.linalg.norm(np.asarray(P) - at, axis=1) / max(ln * grow, 0.3), 0, 1)
            # from the side: a card through the branch, up; rolled a little about it
            cen, right, up, w, h = sprite_frame(side_sp)
            Rs = Rm @ rot_x(roll)
            fr = Rs @ np.array([0.0, 0.0, 1.0])
            quad(L, Rs @ (cen * sc) + at, Rs @ right, Rs @ up, w * sc, h * sc, side_sp, fr if j % 2 else -fr, light, colour, wind)
            # from above: a card lying along it
            if rng.random() < tops:
                cen, right, up, w, h = sprite_frame(top_sp)
                quad(L, Rm @ (cen * sc) + at, Rm @ right, Rm @ up, w * sc, h * sc, top_sp, Rm @ UP, light, colour, wind, mirror=bool(rng.integers(2)))
        # the leader: two crossed cards of a bare branch stood upright over the last whorl, a narrow spray of needles
        # tapering to the tree's top (its twig in the crown, its needles' end at H). (The sapling's own top, rendered
        # for it as `con_tip`, was cut off on one side with its stem off centre: from 30-80 m a green block on a
        # spruce's top. Scaled by its limb alone, the leader's needles ran on 0.77 of its length over H: a spire.)
        lead = LEADER
        cen, right, up, w, h = sprite_frame(lead)
        L_ = LAYOUT[lead]
        (ax, ay), (tx, ty) = L_['anchors']['base'], L_['anchors']['tip']
        tipv = np.asarray(right) * (tx - ax) * L_['mpp'] - np.asarray(up) * (ty - ay) * L_['mpp']   # its base to its tip
        lh = 1.15 + 0.045 * H
        sc = lh / (float(np.linalg.norm(tipv)) * sprite_reach(lead))
        upright = rot_z(np.pi / 2 - math.atan2(tipv[1], tipv[0]))      # (its base to its tip turned straight up)
        # (the card's clear corner past the needles, tilted up with the branch, may stand a little over them: the
        # card's top kept at H, as the tree's own height; a turn about y leaves its corners' heights as they are)
        c0, r_, u_ = upright @ (cen * sc), upright @ np.asarray(right), upright @ np.asarray(up)
        over = max(0.0, max(c0[1] + a * r_[1] * w * sc / 2 + b * u_[1] * h * sc / 2 for a in (-1, 1) for b in (-1, 1)) + H - lh - H)
        for jj in range(2 if li < 2 else 1):
            Rl = rot_y(jj * np.pi / 2 + 0.4) @ upright
            quad(L, Rl @ (cen * sc) + np.array([0.0, H - lh - over, 0.0]), Rl @ right, Rl @ up, w * sc, h * sc, lead, Rl @ np.array([0.0, 0.0, 1.0]),
                 light, colour, lambda P: np.clip((np.asarray(P)[:, 1] - (H - lh)) / lh, 0, 1) * 0.8)
        levels.append(L)
    return levels, dict(C=C, radii=radii, trunk=np.array([[0.0, 0.0, 0.0], [0.0, H, 0.0]]), trunk_r=r0)


GIANT = {'giant_a': dict(H=31.0, D=3.4, fins=6, limbs=5, storeys=2, seed=21), 'giant_b': dict(H=36.0, D=4.2, fins=7, limbs=6, storeys=3, seed=22),
         'giant_c': dict(H=40.0, D=4.8, fins=8, limbs=7, storeys=3, seed=23),
         # (the specification asks for five to eight distinct giants, section 10: three more of their own proportions -
         #  squat and broad, the tallest of the forest, slender with many limbs)
         'giant_d': dict(H=27.0, D=3.6, fins=5, limbs=4, storeys=2, seed=24), 'giant_e': dict(H=44.0, D=5.2, fins=9, limbs=7, storeys=3, seed=25),
         'giant_f': dict(H=34.0, D=3.2, fins=6, limbs=8, storeys=3, seed=26)}


def fin(L, a, R0, reach, h, thick, segs, rng, cell):
    """A buttress root: a thin slab from the trunk (height h) sweeping down to the ground `reach` from the axis."""
    d = np.array([math.cos(a), 0, math.sin(a)])
    perp = np.array([-math.sin(a), 0, math.cos(a)])
    s = np.linspace(0, 1, segs + 1)
    rho = R0 * 0.75 + (reach - R0 * 0.75) * s
    hh = h * (1 - s) ** 1.7 + 0.05
    wig = 0.35 * np.sin(np.pi * s) * rng.uniform(-1, 1)
    tk = thick * (1 - 0.75 * s) + 0.08
    top = rho[:, None] * d + perp * wig[:, None] + UP * hh[:, None]
    bot = rho[:, None] * d + perp * wig[:, None] - UP * 0.35
    colour = bark_colour(foot=2.5, base=0.55)
    for sgn in (-1, 1):
        off = perp * sgn * tk[:, None] / 2
        P = np.vstack([top + off, bot + off])
        n = segs + 1
        tri = np.array([t for i in range(segs) for t in ([i, n + i, n + i + 1], [i, n + i + 1, i + 1])])
        N = np.repeat((perp * sgn)[None], 2 * n, 0)
        a_, b_, c_ = P[tri[0, 0]], P[tri[0, 1]], P[tri[0, 2]]
        if np.cross(b_ - a_, c_ - a_) @ (perp * sgn) < 0:
            tri = tri[:, [0, 2, 1]]
        UV = np.vstack([np.stack([rho / 2.0, hh / 2.0], 1), np.stack([rho / 2.0, np.full(n, -0.35 / 2.0)], 1)])
        L.bark.add(P, unit(N + UP * 0.15), np.concatenate([colour(P), np.zeros((2 * n, 1))], 1), UV, tri, cell)
    # the rounded top edge
    lt, rt = top - perp * tk[:, None] / 2, top + perp * tk[:, None] / 2
    P = np.vstack([lt, rt])
    n = segs + 1
    tri = np.array([t for i in range(segs) for t in ([i, i + 1, n + i + 1], [i, n + i + 1, n + i])])
    up_n = unit(np.cross(np.gradient(top, axis=0), perp))
    up_n = np.where((up_n[:, 1] < 0)[:, None], -up_n, up_n)
    a_, b_, c_ = P[tri[0, 0]], P[tri[0, 1]], P[tri[0, 2]]
    if np.cross(b_ - a_, c_ - a_) @ up_n[0] < 0:
        tri = tri[:, [0, 2, 1]]
    UV = np.vstack([np.stack([rho / 2.0, np.zeros(n)], 1), np.stack([rho / 2.0, tk / 2.0], 1)])
    L.bark.add(P, np.vstack([up_n, up_n]), np.concatenate([colour(P), np.zeros((2 * n, 1))], 1), UV, tri, cell)


def build_giant(model, rng):
    p = GIANT[model]
    H, D = p['H'], p['D']
    R0 = D / 2
    rng = np.random.default_rng(p['seed'])
    sway = horizontal(rng.normal(size=3))
    tt = np.linspace(0, 1, 13)
    Ht = 0.8 * H
    spine = UP[None] * (tt * Ht)[:, None] + sway[None] * (0.9 * np.sin(np.pi * tt * 0.8))[:, None]
    spine[0, 1] = -0.4
    rad = R0 * (1 - 0.5 * tt) + R0 * 0.35 * smoothstep(0.12, 0.0, tt)
    # limbs and their forks: the canopy is hung on their ends
    limbs = []
    for i in range(p['limbs']):
        az = 2 * np.pi * i / p['limbs'] + rng.uniform(-0.3, 0.3)
        y0 = H * rng.uniform(0.56, 0.76)
        k = np.searchsorted(spine[:, 1], y0)
        o = spine[min(k, len(spine) - 1)].copy()
        o[1] = y0
        el = rng.uniform(0.35, 0.75)
        ln = H * rng.uniform(0.26, 0.34)
        d = np.array([math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)])
        t = np.linspace(0, 1, 7)
        pts = o + d * ln * t[:, None] - UP * (ln * 0.22 * t ** 2)[:, None]
        rr = D * (0.2 - 0.13 * t)
        forks = []
        fo = pts[4]
        for sg in (-1, 1):
            fd = rot_about(unit(d + UP * 0.25), UP, sg * rng.uniform(0.4, 0.7))
            fl = ln * rng.uniform(0.38, 0.5)
            t2 = np.linspace(0, 1, 4)
            forks.append((fo + fd * fl * t2[:, None] - UP * (fl * 0.15 * t2 ** 2)[:, None], D * (0.075 - 0.045 * t2)))
        limbs.append((pts, rr, forks))
    lead_t = np.linspace(0, 1, 4)
    leader = spine[-1] + UP * (H * 0.14) * lead_t[:, None]
    ends = [l[0][-1] for l in limbs] + [f[0][-1] for l in limbs for f in l[2]] + [leader[-1]]
    ends = np.array(ends)
    # canopy storeys: wide, thin, layered
    storeys = []
    ys = [0.74, 0.86, 0.95] if p['storeys'] == 3 else [0.78, 0.93]
    for si, yf in enumerate(ys):
        storeys.append(dict(y=H * yf, R=H * (0.36 - 0.05 * si), T=H * 0.07, dark=0.45 + 0.17 * si, tint=(0.92 + 0.05 * si, 0.98 + 0.02 * si, 0.9 - 0.02 * si)))
    pts_all, sto = [], []
    for si, s_ in enumerate(storeys):
        n = 360 if si == len(storeys) - 1 else 300
        near = ends[np.abs(ends[:, 1] - s_['y']) < H * 0.12]
        if not len(near):
            near = ends
        k = 0
        while k < n:
            if rng.random() < 0.65:
                e = near[rng.integers(len(near))]
                q = e + rng.normal(0, 1, 3) * np.array([H * 0.07, H * 0.025, H * 0.07])
            else:
                r = s_['R'] * math.sqrt(rng.random())
                a = rng.uniform(0, 2 * np.pi)
                q = np.array([r * math.cos(a), s_['y'] + rng.normal(0, s_['T'] * 0.4), r * math.sin(a)])
            q[1] = np.clip(q[1], s_['y'] - s_['T'], s_['y'] + s_['T'])
            if np.hypot(q[0], q[2]) > s_['R'] * 1.08:
                continue
            pts_all.append(q)
            sto.append(si)
            k += 1
    pts_all, sto = np.array(pts_all), np.array(sto)
    Cc = np.array([0, H * 0.84, 0])
    radii_all = np.array([H * 0.36, H * 0.14, H * 0.36])
    side_sp = ['isle1_s0', 'isle1_s1', 'isle2_s1', 'isle3_s2', 'isle1_s3', 'isle3_s0']
    low_sp = ['oga_cluster21', 'oga_cluster48', 'isle2_s2', 'isle3_s3', 'oga_cluster44']
    top_sp = ['isle1_t0', 'isle1_t1', 'isle3_t0', 'isle3_t1', 'isle2_t0']
    roots_cell, bark_cell = CELL['roots'], CELL['tree_bark_03']
    levels = []
    vine_pts = []
    for (pts, rr, forks) in limbs:
        for t_ in (0.35, 0.6, 0.85):
            vine_pts.append(pts[int(t_ * (len(pts) - 1))])
        for f in forks:
            vine_pts.append(f[0][2])
    vine_pts = np.array(vine_pts)
    rng.shuffle(vine_pts)
    epi = [l[0][2] for l in limbs] + [l[0][4] for l in limbs]
    for li, (ncl, tsides, trings, fseg, lsides, lsegs, fork, nvine, vseg, nepi) in enumerate(
            [(None, 12, 12, 5, 8, 6, True, 12, 8, 9), (300, 8, 6, 3, 6, 4, True, 6, 4, 4), (72, 6, 3, 1, 4, 2, False, 3, 1, 0)]):
        L = Level()
        idx = np.linspace(0, len(spine) - 1, trings + 1).round().astype(int)
        flute = (lambda i, ang: 0.07 * np.sin(ang * p['fins'] + 0.5) * (1 - i / trings)) if li < 2 else None
        tube(L, spine[idx], rad[idx], tsides, bark_cell, bark_colour(foot=6, base=0.5), u_repeat=round(2 * np.pi * R0 / 2.5), v_len=2.5, noise=flute)
        tube(L, leader, D * np.array([0.25, 0.16, 0.1, 0.05]), max(lsides - 2, 3), bark_cell, bark_colour(foot=6, base=0.5), u_repeat=2, v_len=2.5)
        rr_ = np.random.default_rng(p['seed'] + 100)
        for k in range(p['fins']):
            a = 2 * np.pi * k / p['fins'] + rr_.uniform(-0.25, 0.25)
            fin(L, a, R0, rr_.uniform(5.0, 7.0) * (D / 4.2) ** 0.3 + 0.8, rr_.uniform(4.5, 7.5) * (H / 40), rr_.uniform(0.45, 0.7), fseg, rr_, roots_cell)
        for (pts, rr, forks) in limbs:
            ii = np.linspace(0, len(pts) - 1, lsegs + 1).round().astype(int)
            tube(L, pts[ii], rr[ii], lsides, bark_cell, bark_colour(foot=6, base=0.6), u_repeat=2, v_len=2.0)
            if fork:
                for fp, fr in forks:
                    jj = np.linspace(0, len(fp) - 1, max(2, lsegs // 2) + 1).round().astype(int)
                    tube(L, fp[jj], fr[jj], max(lsides - 3, 3), bark_cell, bark_colour(foot=6, base=0.65), u_repeat=1, v_len=2.0)
        # canopy
        if ncl is None:
            cent, cst = pts_all, sto
            mult = 1.0
        else:
            cent, cst = [], []
            for si in range(len(storeys)):
                m = sto == si
                kk = max(4, int(ncl * m.sum() / len(sto)))
                c_, lab = kmeans2(pts_all[m], kk, seed=40 + li, minit='++')
                c_ = c_[np.bincount(lab, minlength=kk) > 0]
                cent.append(c_)
                cst += [si] * len(c_)
            cent, cst = np.vstack(cent), np.array(cst)
            mult = math.sqrt(len(pts_all) / len(cent)) * 0.92
        base_size = H * 0.1
        for si, s_ in enumerate(storeys):
            m = cst == si
            C = np.array([0, s_['y'], 0])
            radii = np.array([s_['R'], s_['T'] * 1.6, s_['R']])
            light = crown_lighting(C, radii)
            colour = crown_colour(C, radii, dark=s_['dark'], low=0.3, tint=s_['tint'])
            wind = crown_wind(C, radii, lo=0.2)
            crown_cards(L, rng, cent[m], C, radii, low_sp if si == 0 else side_sp, top_sp, base_size * mult, colour, wind, light,
                        top_share=0.6 if si == 0 else 1.0, flat=1.0, pull=0.1 * li)
        # hanging vines from the limbs
        for v in range(nvine):
            o = vine_pts[v % len(vine_pts)]
            ln = min(o[1] - 2.0, rng.uniform(7, 16))
            t = np.linspace(0, 1, vseg + 1)
            ph = rng.uniform(0, 6.28)
            out = horizontal(o)
            pts = o + UP * 0.3 - UP * (ln * t)[:, None] + out * (0.4 * np.sin(t * 3 + ph))[:, None]
            sideh = unit(np.cross(UP, out))
            sp = ['oga_cluster13', 'oga_cluster33'][v % 2]
            w = 0.9 * (sprite_px(sp)[0] / sprite_px(sp)[1]) * ln * 0.55
            strip(L, pts, rot_about(sideh, UP, rng.uniform(-0.5, 0.5)), np.full(len(t), max(w, 0.7)), sp, out,
                  lambda P: unit(np.c_[np.asarray(P)[:, 0], np.zeros(len(P)), np.asarray(P)[:, 2]] + UP * 2), lambda P: np.full((len(P), 3), 0.72), t, k=0.5)
        # epiphytes on the limbs (bird's-nest ferns, broad leaves)
        for e in range(nepi):
            o = epi[e % len(epi)] + UP * 0.4
            s0 = rng.uniform(1.6, 2.6)
            light = lambda P, o=o: unit(np.asarray(P) - o + UP * 0.5)
            colour = lambda P: np.full((len(P), 3), 0.8)
            windf = lambda P, o=o: np.clip(np.linalg.norm(np.asarray(P) - o, axis=1) / 2.0, 0, 0.6)
            sp = ['fern_side0', 'oga_banana31', 'fern_side0', 'oga_leaf23'][e % 4]
            w_, h_ = s0, s0 * sprite_px(sp)[1] / sprite_px(sp)[0]
            for j in range(2):
                n = rot_about(np.array([1.0, 0, 0]), UP, j * np.pi / 2 + e)
                quad(L, o + UP * h_ * 0.4, np.cross(UP, n), UP, w_, h_, sp, n, light, colour, windf)
            if li == 0:
                quad(L, o + UP * h_ * 0.5, np.array([1.0, 0, 0]), np.array([0, 0, -1.0]), s0 * 1.1, s0 * 1.1, 'fern_top', UP, light, colour, windf)
        levels.append(L)
    return levels, dict(C=Cc, radii=radii_all, trunk=spine, trunk_r=R0, foot=max(7.0 * (D / 4.2) ** 0.3 + 0.8, R0))


# Le-Wahi's canopy trees (the corrective integration pass, section 7: a tall rainforest, its trunks clear at a body's
# eye level and its crowns well above): a straight bole on low buttresses, limbs from `crown` x H up, the crown in
# layers between 0.7 and 0.97 of the height - the giants' build at the size of the forest's main storey (17-31 m as
# the scatter sizes them). H m at size 1, D the bole's diameter, its bark, and the crown's pictures (the island trees'
# own leaf clusters, side and top, and the photographed clusters under the crown).
RAIN = {
    'rain_a': dict(H=24.0, D=1.0, fins=4, limbs=5, crown=0.56, seed=41, bark='tree_bark_03',
                   side=['isle1_s0', 'isle1_s1', 'isle1_s3', 'isle3_s0'], low=['oga_cluster21', 'isle1_s2', 'oga_cluster48'], top=['isle1_t0', 'isle1_t1', 'isle3_t1']),
    'rain_b': dict(H=20.0, D=0.82, fins=3, limbs=4, crown=0.6, seed=42, bark='bark_brown_02',
                   side=['isle2_s0', 'isle2_s1', 'isle2_s3', 'isle1_s1'], low=['isle2_s2', 'oga_cluster44', 'oga_cluster21'], top=['isle2_t0', 'isle2_t1', 'isle1_t0']),
    'rain_c': dict(H=27.0, D=1.2, fins=5, limbs=6, crown=0.54, seed=43, bark='tree_bark_03',
                   side=['isle3_s0', 'isle3_s1', 'isle3_s2', 'isle1_s0'], low=['oga_cluster48', 'isle3_s3', 'oga_cluster44'], top=['isle3_t0', 'isle3_t1', 'isle2_t0']),
}


def build_rain(model, rng):
    p = RAIN[model]
    H, D = p['H'], p['D']
    R0 = D / 2
    rng = np.random.default_rng(p['seed'])
    sway = horizontal(rng.normal(size=3))
    tt = np.linspace(0, 1, 13)
    Ht = 0.84 * H
    spine = UP[None] * (tt * Ht)[:, None] + sway[None] * (0.45 * np.sin(np.pi * tt * 0.7))[:, None]
    spine[0, 1] = -0.4
    rad = R0 * (1 - 0.55 * tt) + R0 * 0.45 * smoothstep(0.1, 0.0, tt)
    cb = p['crown'] * H
    limbs = []
    for i in range(p['limbs']):
        az = 2 * np.pi * i / p['limbs'] + rng.uniform(-0.35, 0.35)
        y0 = cb + (Ht - cb) * rng.uniform(0.0, 0.7)
        k = np.searchsorted(spine[:, 1], y0)
        o = spine[min(k, len(spine) - 1)].copy()
        o[1] = y0
        el = rng.uniform(0.55, 0.95)
        ln = H * rng.uniform(0.2, 0.27)
        d = np.array([math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)])
        t = np.linspace(0, 1, 7)
        pts = o + d * ln * t[:, None] - UP * (ln * 0.16 * t ** 2)[:, None]
        rr = D * (0.17 - 0.11 * t)
        forks = []
        fo = pts[4]
        for sg in (-1, 1):
            fd = rot_about(unit(d + UP * 0.2), UP, sg * rng.uniform(0.4, 0.7))
            fl = ln * rng.uniform(0.35, 0.5)
            t2 = np.linspace(0, 1, 4)
            forks.append((fo + fd * fl * t2[:, None] - UP * (fl * 0.12 * t2 ** 2)[:, None], D * (0.07 - 0.045 * t2)))
        limbs.append((pts, rr, forks))
    leader = spine[-1] + UP * (H * 0.1) * np.linspace(0, 1, 4)[:, None]
    ends = np.array([l[0][-1] for l in limbs] + [f[0][-1] for l in limbs for f in l[2]] + [leader[-1]])
    # the crown in layers: wide and thin, the last a small cap
    storeys = [dict(y=H * yf, R=H * r, T=H * 0.06, dark=0.46 + 0.15 * si, tint=(0.93 + 0.04 * si, 0.98 + 0.02 * si, 0.9 - 0.02 * si), n=n)
               for si, (yf, r, n) in enumerate([(0.72, 0.29, 130), (0.85, 0.25, 140), (0.95, 0.15, 60)])]
    pts_all, sto = [], []
    for si, s_ in enumerate(storeys):
        near = ends[np.abs(ends[:, 1] - s_['y']) < H * 0.12]
        if not len(near):
            near = ends
        k = 0
        while k < s_['n']:
            if rng.random() < 0.65:
                q = near[rng.integers(len(near))] + rng.normal(0, 1, 3) * np.array([H * 0.07, H * 0.025, H * 0.07])
            else:
                r = s_['R'] * math.sqrt(rng.random())
                a = rng.uniform(0, 2 * np.pi)
                q = np.array([r * math.cos(a), s_['y'] + rng.normal(0, s_['T'] * 0.4), r * math.sin(a)])
            q[1] = np.clip(q[1], s_['y'] - s_['T'], s_['y'] + s_['T'])
            if np.hypot(q[0], q[2]) > s_['R'] * 1.08:
                continue
            pts_all.append(q)
            sto.append(si)
            k += 1
    pts_all, sto = np.array(pts_all), np.array(sto)
    Cc = np.array([0, H * 0.82, 0])
    radii_all = np.array([H * 0.29, H * 0.13, H * 0.29])
    bark_cell, roots_cell = CELL[p['bark']], CELL['roots']
    vine_pts = np.array([l[0][int(t_ * (len(l[0]) - 1))] for l in limbs for t_ in (0.4, 0.75)])
    rng.shuffle(vine_pts)
    epi = [l[0][2] for l in limbs]
    levels = []
    for li, (ncl, tsides, trings, fseg, lsides, lsegs, fork, nvine, vseg, nepi) in enumerate(
            [(None, 10, 10, 4, 6, 5, True, 3, 6, 3), (110, 7, 5, 2, 5, 3, True, 2, 3, 2), (36, 5, 3, 1, 4, 2, False, 0, 1, 0)]):
        L = Level()
        idx = np.linspace(0, len(spine) - 1, trings + 1).round().astype(int)
        tube(L, spine[idx], rad[idx], tsides, bark_cell, bark_colour(foot=4, base=0.55), u_repeat=max(1, round(2 * np.pi * R0 / 1.6)), v_len=1.8)
        tube(L, leader, D * np.array([0.2, 0.13, 0.08, 0.04]), max(lsides - 2, 3), bark_cell, bark_colour(foot=4, base=0.55), u_repeat=1, v_len=1.8)
        rr_ = np.random.default_rng(p['seed'] + 100)
        for k in range(p['fins']):
            a = 2 * np.pi * k / p['fins'] + rr_.uniform(-0.3, 0.3)
            fin(L, a, R0, R0 + rr_.uniform(0.9, 1.6) * (D / 1.0) ** 0.5, rr_.uniform(1.0, 1.8) * (D / 1.0), rr_.uniform(0.18, 0.3) * D, fseg, rr_, roots_cell)
        for (pts, rr, forks) in limbs:
            ii = np.linspace(0, len(pts) - 1, lsegs + 1).round().astype(int)
            tube(L, pts[ii], rr[ii], lsides, bark_cell, bark_colour(foot=4, base=0.62), u_repeat=1, v_len=1.6)
            if fork:
                for fp, fr in forks:
                    jj = np.linspace(0, len(fp) - 1, max(2, lsegs // 2) + 1).round().astype(int)
                    tube(L, fp[jj], fr[jj], max(lsides - 3, 3), bark_cell, bark_colour(foot=4, base=0.66), u_repeat=1, v_len=1.6)
        if ncl is None:
            cent, cst, mult = pts_all, sto, 1.0
        else:
            cent, cst = [], []
            for si in range(len(storeys)):
                m = sto == si
                kk = max(4, int(ncl * m.sum() / len(sto)))
                c_, lab = kmeans2(pts_all[m], kk, seed=40 + li, minit='++')
                c_ = c_[np.bincount(lab, minlength=kk) > 0]
                cent.append(c_)
                cst += [si] * len(c_)
            cent, cst = np.vstack(cent), np.array(cst)
            mult = math.sqrt(len(pts_all) / len(cent)) * 0.92
        base_size = H * 0.105
        for si, s_ in enumerate(storeys):
            m = cst == si
            C = np.array([0, s_['y'], 0])
            radii = np.array([s_['R'], s_['T'] * 1.6, s_['R']])
            crown_cards(L, rng, cent[m], C, radii, p['low'] if si == 0 else p['side'], p['top'], base_size * mult,
                        crown_colour(C, radii, dark=s_['dark'], low=0.3, tint=s_['tint']), crown_wind(C, radii, lo=0.2), crown_lighting(C, radii),
                        top_share=0.65 if si == 0 else 1.0, flat=1.0, pull=0.1 * li)
        # a few short vines from the limbs, ending high above a body's head
        for v in range(nvine):
            o = vine_pts[v % len(vine_pts)]
            ln = min(o[1] - 8.0, rng.uniform(3.5, 7.0))
            if ln < 1.5:
                continue
            t = np.linspace(0, 1, vseg + 1)
            ph = rng.uniform(0, 6.28)
            out = horizontal(o)
            pts = o + UP * 0.3 - UP * (ln * t)[:, None] + out * (0.3 * np.sin(t * 3 + ph))[:, None]
            sp = ['oga_cluster13', 'oga_cluster33'][v % 2]
            w = 0.9 * (sprite_px(sp)[0] / sprite_px(sp)[1]) * ln * 0.55
            strip(L, pts, rot_about(unit(np.cross(UP, out)), UP, rng.uniform(-0.5, 0.5)), np.full(len(t), max(w, 0.6)), sp, out,
                  lambda P: unit(np.c_[np.asarray(P)[:, 0], np.zeros(len(P)), np.asarray(P)[:, 2]] + UP * 2), lambda P: np.full((len(P), 3), 0.72), t, k=0.5)
        # epiphytes on the limbs
        for e in range(nepi):
            o = epi[e % len(epi)] + UP * 0.3
            s0 = rng.uniform(1.3, 2.1)
            lt = lambda P, o=o: unit(np.asarray(P) - o + UP * 0.5)
            col = lambda P: np.full((len(P), 3), 0.8)
            windf = lambda P, o=o: np.clip(np.linalg.norm(np.asarray(P) - o, axis=1) / 2.0, 0, 0.6)
            sp = ['fern_side0', 'oga_banana31', 'oga_leaf23'][e % 3]
            w_, h_ = s0, s0 * sprite_px(sp)[1] / sprite_px(sp)[0]
            for j in range(2):
                n = rot_about(np.array([1.0, 0, 0]), UP, j * np.pi / 2 + e)
                quad(L, o + UP * h_ * 0.4, np.cross(UP, n), UP, w_, h_, sp, n, lt, col, windf)
        levels.append(L)
    foot = R0 + 1.6 * (D / 1.0) ** 0.5
    return levels, dict(C=Cc, radii=radii_all, trunk=spine, trunk_r=R0, foot=foot)


LOGS = {'log_a': dict(L=5.0, r=0.36, cell='tree_bark_03', seed=31), 'log_b': dict(L=6.6, r=0.48, cell='bark_brown_02', seed=32)}


def build_log(model, rng):
    p = LOGS[model]
    rng = np.random.default_rng(p['seed'])
    Ln, r = p['L'], p['r']
    cell = CELL[p['cell']]
    bend = rng.uniform(-0.25, 0.25)
    levels = []
    stubs = [(rng.uniform(-0.35, 0.35) * Ln, rng.uniform(0, 2 * np.pi), rng.uniform(0.25, 0.55)) for _ in range(4)]
    colour = lambda P: np.clip((0.62 + 0.38 * smoothstep(0.0, r * 1.6, np.asarray(P)[:, 1]))[:, None] * np.ones((1, 3)), 0, 1)
    ph = rng.uniform(0, 6, 4)
    for li, (sides, rings, nst, stsides, nmoss) in enumerate([(16, 22, 4, 6, 8), (10, 10, 2, 4, 3), (7, 4, 0, 0, 1)]):
        L = Level()
        x = np.linspace(-Ln / 2, Ln / 2, rings + 1)
        spine = np.stack([x, np.full_like(x, r * 0.9) - 0.04 * np.sin(np.pi * (x / Ln + 0.5)), bend * np.sin(np.pi * (x / Ln + 0.5))], 1)
        rad = r * (1 + 0.08 * np.sin(x * 2.1 + ph[0]) + 0.05 * np.sin(x * 5.3 + ph[1])) * (1 - 0.12 * (x / Ln + 0.5))
        noise = (lambda i, ang: 0.05 * np.sin(ang * 5 + i * 0.7 + ph[2]) + 0.03 * np.sin(ang * 11 + i * 1.3)) if li == 0 else None
        tube(L, spine, rad, sides, cell, colour, u_repeat=max(1, round(2 * np.pi * r / 1.2)), v_len=1.2, cap_start=True, cap_end=True, noise=noise)
        for (sx, sa, sl) in stubs[:nst]:
            k = np.searchsorted(x, sx)
            o = spine[k]
            d = unit(np.array([0.35 * rng.uniform(-1, 1), math.cos(sa) * 0.9 + 0.4, math.sin(sa)]))
            if d[1] < -0.2:
                d[1] = -d[1]
            o = o + d * rad[k] * 0.7
            tube(L, [o, o + d * sl * 0.5, o + d * sl], np.array([0.09, 0.07, 0.045]) * (r / 0.4), stsides, cell, colour, u_repeat=1, v_len=0.6, cap_end=True)
        for m in range(nmoss):
            k = int(rng.uniform(0.15, 0.85) * rings)
            o = spine[k]
            wdt = rng.uniform(0.6, 1.0) * r * 2.2 * (1.6 if li == 2 else 1)
            a0 = rng.uniform(-0.6, 0.6)
            angs = np.linspace(-1.1, 1.1, 4) + a0
            pts = np.stack([np.full(4, o[0]), o[1] + np.cos(angs) * rad[k] * 1.04, o[2] + np.sin(angs) * rad[k] * 1.04], 1)
            ln_side = np.array([1.0, 0, 0])
            strip(L, pts, ln_side, np.full(4, wdt), 'moss_patch', UP, lambda P, o=o: unit(np.asarray(P) - o + UP * 0.3),
                  lambda P: np.full((len(P), 3), 0.85), np.zeros(4), k=0.4)
        levels.append(L)
    L3 = Level()
    q = np.array([[-Ln / 2, r * 0.9, 0], [Ln / 2, r * 0.9, 0]])
    tube(L3, q, np.array([r * 0.95, r * 0.85]), 6, cell, colour, u_repeat=2, v_len=1.2, cap_start=True, cap_end=True)
    return levels + [L3], dict(C=np.array([0, r, 0]), radii=np.array([Ln / 2, r, r]), trunk_r=r, foot=Ln / 2)


def plant_light(base, up=0.8):
    return lambda P: unit(UP * up + horizontal(np.asarray(P) - base) * (1 - up) + 1e-9)


def build_fern_a(model, rng):
    A = dict(np.load(analysis_path('fern')))
    sc = 1.8
    base = np.zeros(3)
    fb, fd, fl = A['frames_base'] * sc, A['frames_dir'], A['frames_len'] * sc
    light = plant_light(base, 0.75)
    H = float(A['hgt']) * sc
    levels = []
    order = np.argsort(-fl)
    for li, (nf, segs, extra) in enumerate([(len(fl), 4, False), (10, 2, True), (0, 0, True)]):
        L = Level()
        for i in order[:nf]:
            b = fb[i] * np.array([1, 0, 1]) + UP * max(fb[i][1], 0.0)
            tip = b + fd[i] * fl[i]
            mid = (b + tip) / 2 + UP * fl[i] * 0.22
            t = np.linspace(0, 1, segs + 1)
            pts = (1 - t)[:, None] ** 2 * b + 2 * ((1 - t) * t)[:, None] * mid + (t ** 2)[:, None] * tip
            sp = ['fern_leaf0', 'fern_leaf1'][i % 2]
            w = fl[i] * sprite_px(sp)[0] / sprite_px(sp)[1] * 1.1
            side = unit(np.cross(unit(tip - b), UP)) if np.hypot(*(tip - b)[[0, 2]]) > 1e-3 else np.array([1.0, 0, 0])
            ao = lambda P, b=b: np.clip((0.68 + 0.32 * smoothstep(0, 0.5, np.linalg.norm(np.asarray(P) - b, axis=1)))[:, None] * np.ones((1, 3)), 0, 1)
            strip(L, pts, np.repeat(side[None], len(t), 0), np.full(len(t), w), sp, UP, light, ao, t)
        if extra:
            sw, sh = world_size('fern_side0', sc)
            for j in range(2):
                n = rot_about(np.array([1.0, 0, 0]), UP, j * np.pi / 2 + 0.4)
                quad(L, UP * sh / 2, np.cross(UP, n), UP, sw, sh, 'fern_side0', n, light, lambda P: np.full((len(P), 3), 0.92), lambda P: np.clip(np.asarray(P)[:, 1] / sh, 0, 1))
            tw, th = world_size('fern_top', sc)
            quad(L, UP * sh * 0.45, np.array([1.0, 0, 0]), np.array([0, 0, -1.0]), tw, th, 'fern_top', UP, light, lambda P: np.full((len(P), 3), 0.95), lambda P: np.full(len(P), 0.5))
        levels.append(L)
    return levels, dict(C=UP * H * 0.4, radii=np.array([1, 0.5, 1.0]) * fl.max(), plant=True)


def build_fern_b(model, rng):
    levels = []
    base = np.zeros(3)
    light = plant_light(base, 0.7)
    r2 = np.random.default_rng(51)
    fr = [(2 * np.pi * k / 13 + r2.uniform(-0.2, 0.2), r2.uniform(0.85, 1.3), r2.uniform(1.0, 1.4), ['oga_fern34', 'oga_fern04'][k % 2]) for k in range(13)]
    for li, (nf, segs) in enumerate([(13, 4), (7, 2), (4, 1)]):
        L = Level()
        for (az, el, ln, sp) in fr[:nf]:
            d = np.array([math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)])
            t = np.linspace(0, 1, segs + 1)
            pts = UP * 0.05 + d * ln * t[:, None] - UP * (0.42 * ln * t ** 2)[:, None]
            side = unit(np.cross(d, UP))
            w = ln * sprite_px(sp)[0] / sprite_px(sp)[1] * 1.05
            strip(L, pts, np.repeat(side[None], len(t), 0), np.full(len(t), w), sp, UP, light,
                  lambda P: np.clip((0.7 + 0.3 * smoothstep(0, 0.8, np.linalg.norm(np.asarray(P), axis=1)))[:, None] * np.ones((1, 3)), 0, 1), t)
        levels.append(L)
    return levels, dict(C=UP * 0.5, radii=np.array([1.2, 0.6, 1.2]), plant=True)


def build_broadleaf(model, rng):
    A = dict(np.load(analysis_path('calathea')))
    sc = 2.4
    fb, fd, fl, fn = A['frames_base'] * sc, A['frames_dir'], A['frames_len'] * sc, A['frames_nrm']
    base = np.zeros(3)
    light = plant_light(base, 0.65)
    bw, bh = world_size('calathea_leaf0', sc)
    sw, sh = world_size('calathea_side0', sc)
    tw, th = world_size('calathea_top', sc)
    order = np.argsort(-fl)
    levels = []
    for li, (nb, ns) in enumerate([(len(fl), 3), (8, 2), (0, 2)]):
        L = Level()
        for i in order[:nb]:
            b = fb[i] * np.array([1, 0, 1])
            c = b + fd[i] * fl[i] * 0.78
            n = unit(fn[i] + UP * 0.3)
            up = unit(fd[i] - n * (fd[i] @ n))
            s = (fl[i] / np.median(fl)) ** 0.5
            quad(L, c, np.cross(up, n), up, bw * s, bh * s, 'calathea_leaf0', n, light,
                 lambda P: np.full((len(P), 3), 0.95), lambda P, b=b: np.clip(np.linalg.norm(np.asarray(P) - b, axis=1) / 0.8, 0.1, 1))
        for j in range(ns):
            nn = rot_about(np.array([1.0, 0, 0]), UP, j * np.pi / ns + 0.2)
            quad(L, UP * sh / 2, np.cross(UP, nn), UP, sw, sh, 'calathea_side0', nn, light, lambda P: np.full((len(P), 3), 0.88),
                 lambda P: np.clip(np.asarray(P)[:, 1] / sh, 0, 1))
        quad(L, UP * sh * 0.55, np.array([1.0, 0, 0]), np.array([0, 0, -1.0]), tw, th, 'calathea_top', UP, light, lambda P: np.full((len(P), 3), 0.95),
             lambda P: np.full(len(P), 0.5))
        levels.append(L)
    return levels, dict(C=UP * sh * 0.5, radii=np.array([tw / 2, sh / 2, tw / 2]), plant=True)


GRASS = {'grass_a': (['oga_grass51'], 0.75), 'grass_b': (['oga_grass29'], 0.6), 'grass_c': (['oga_grass37', 'oga_grass36'], 0.85)}


def build_grass(model, rng):
    sps, H = GRASS[model]
    light = plant_light(np.zeros(3), 0.8)
    r2 = np.random.default_rng(zlib.crc32(model.encode()) % 1000)
    cards = [(np.pi * k / 6 + r2.uniform(-0.15, 0.15), r2.uniform(0.85, 1.15), r2.uniform(0.05, 0.3), sps[k % len(sps)]) for k in range(6)]
    levels = []
    for li, (nc, segs) in enumerate([(6, 2), (3, 1), (2, 1)]):
        L = Level()
        for k, (az, s, lean, sp) in enumerate(cards[:nc]):
            n = np.array([math.cos(az), 0, math.sin(az)])
            side = np.cross(UP, n)
            h = H * s
            w = h * sprite_px(sp)[0] / sprite_px(sp)[1]
            t = np.linspace(0, 1, segs + 1)
            off = n * r2.uniform(-0.08, 0.08)
            pts = off + UP * (h * t)[:, None] - UP * 0.03 + n * (lean * h * t ** 2)[:, None] * (1 if k % 2 else -1)
            strip(L, pts, np.repeat(side[None], len(t), 0), np.full(len(t), w), sp, n, light,
                  lambda P: np.clip((0.72 + 0.28 * smoothstep(0, H, np.asarray(P)[:, 1]))[:, None] * np.ones((1, 3)), 0, 1), t)
        levels.append(L)
    return levels, dict(C=UP * H / 2, radii=np.array([H * 0.5, H / 2, H * 0.5]), plant=True)


def build_moss(model, rng):
    r2 = np.random.default_rng(61)
    light = lambda P: np.repeat(UP[None], len(P), 0)
    pieces = [(np.zeros(2), 0.85)] + [(np.array([math.cos(a), math.sin(a)]) * r2.uniform(0.45, 0.6), r2.uniform(0.55, 0.75)) for a in np.linspace(0, 2 * np.pi, 7)[:-1] + 0.3]
    levels = []
    for li, (n, grid) in enumerate([(7, 3), (3, 2), (1, 2)]):
        L = Level()
        for k, (c, s) in enumerate(pieces[:n]):
            size = s * (1.25 if li == 1 else (1.6 if li == 2 else 1.0))
            a = r2.uniform(0, 6.28)
            rr, ff = np.array([math.cos(a), 0, math.sin(a)]), np.array([-math.sin(a), 0, math.cos(a)])
            g = np.linspace(-0.5, 0.5, grid)
            P = np.array([c[0] * np.array([1, 0, 0]) + c[1] * np.array([0, 0, 1]) + rr * x * size + ff * z * size for z in g for x in g])
            d = np.linalg.norm(P[:, [0, 2]], axis=1)
            P[:, 1] = 0.07 * (1 - smoothstep(0.0, 1.0, d)) + 0.012 * k - 0.02
            u0, v0, u1, v1 = sprite_rect('moss_patch')
            UV = np.array([[u0 + (u1 - u0) * (i + 0.5), v0 + (v1 - v0) * (j + 0.5)] for j in g for i in g])
            tri = []
            for j in range(grid - 1):
                for i in range(grid - 1):
                    q = j * grid + i
                    tri += [[q, q + grid, q + grid + 1], [q, q + grid + 1, q + 1]]
            tri = np.array(tri)
            if np.cross(P[tri[0, 1]] - P[tri[0, 0]], P[tri[0, 2]] - P[tri[0, 0]])[1] < 0:
                tri = tri[:, [0, 2, 1]]
            col = np.concatenate([np.full((len(P), 3), 0.9), np.zeros((len(P), 1))], 1)
            L.card.add(P, unit(UP[None] + 0.25 * np.c_[P[:, 0], np.zeros(len(P)), P[:, 2]]), col, UV, tri)
            L.card.cards += 1
            L.card.sprites.add('moss_patch')
        levels.append(L)
    return levels, dict(C=UP * 0.03, radii=np.array([0.9, 0.05, 0.9]), plant=True)


def build_vines(model, rng):
    r2 = np.random.default_rng(71)
    strands = [(x, r2.uniform(4.2, 6.2), ['oga_cluster13', 'oga_cluster33'][k % 2], r2.uniform(0, 6)) for k, x in enumerate(np.linspace(-1.4, 1.4, 12) + r2.uniform(-0.08, 0.08, 12))]
    order = [0, 6, 11, 3, 9, 1, 5, 8, 10, 2, 4, 7]
    levels = []
    light = lambda P: unit(np.repeat(np.array([[0, 0.25, 1.0]]), len(P), 0))
    for li, (n, segs) in enumerate([(12, 10), (6, 5), (3, 2)]):
        L = Level()
        for k in sorted(order[:n]):
            x, ln, sp, ph = strands[k]
            t = np.linspace(0, 1, segs + 1)
            drop = ln * t
            # over the edge (z < 0 lies on the top it hangs from), then down the face, swaying a little
            z = np.where(t < 0.08, -0.45 + t / 0.08 * 0.6, 0.15 + 0.12 * np.sin(t * 5 + ph) * t)
            y = np.where(t < 0.08, 0.12, 0.12 - (drop - ln * 0.08))
            pts = np.stack([np.full(len(t), x) + 0.15 * np.sin(t * 4 + ph) * t, y, z], 1)
            w = max(0.45, ln * sprite_px(sp)[0] / sprite_px(sp)[1] * 1.2) * (1.4 if li == 2 else 1.0)
            strip(L, pts, np.repeat(np.array([[1.0, 0, 0]]), len(t), 0), np.full(len(t), w), sp, np.array([0, 0, 1.0]), light,
                  lambda P: np.clip((0.75 + 0.25 * smoothstep(-6, 0, np.asarray(P)[:, 1]))[:, None] * np.ones((1, 3)), 0, 1), np.clip(t * 1.05, 0, 1))
        levels.append(L)
    return levels, dict(C=np.array([0, -3, 0.2]), radii=np.array([1.5, 3, 0.3]), plant=True, hang=True)


SHRUB = {'shrub_a': (['shrub1_side0', 'shrub1_side1'], 'shrub1_top', 1.25, 'polyhaven:shrub_01'),
         'shrub_b': (['shrub2_side0', 'shrub2b_side0'], 'shrub2_top', 1.6, 'polyhaven:shrub_02'),
         'shrub_c': (['shrub4_side0', 'shrub4_side1'], 'shrub4_top', 1.05, 'polyhaven:shrub_04')}


def build_shrub(model, rng):
    sides, top, H, _ = SHRUB[model]
    C = UP * H * 0.45
    radii = np.array([H * 0.6, H * 0.5, H * 0.6])
    light = crown_lighting(C, radii)
    colour = crown_colour(C, radii, dark=0.6, low=0.25)
    r2 = np.random.default_rng(zlib.crc32(model.encode()) % 997)
    sprigs = []
    for k in range(70):
        az = r2.uniform(0, 2 * np.pi)
        el = r2.uniform(0.95, 1.5)
        sprigs.append((az, el, r2.uniform(0.55, 1.0), r2.uniform(0, 0.18) * H, sides[k % len(sides)], r2.uniform(0, 6.28)))
    levels = []
    for li, (n, nt, mult) in enumerate([(60, 10, 1.0), (26, 4, 1.3), (8, 2, 1.7)]):
        L = Level()
        for (az, el, s, r0, sp, spin) in sprigs[:n]:
            d = np.array([math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)])
            w_, h_ = sprite_px(sp)
            h = H * s * min(mult, 1.25)
            w = h * w_ / h_ * (mult / min(mult, 1.25))
            o = np.array([math.cos(az) * r0, -0.03, math.sin(az) * r0])
            nrm = rot_about(unit(np.cross(d, UP if abs(d[1]) < 0.98 else np.array([1.0, 0, 0]))), d, spin)
            r = unit(np.cross(d, nrm))
            quad(L, o + d * h / 2, r, d, w, h, sp, horizontal(o + d) if np.hypot(*(o + d)[[0, 2]]) > 1e-6 else UP, light, colour,
                 lambda P, o=o, h=h: np.clip(np.linalg.norm(np.asarray(P) - o, axis=1) / h, 0, 1))
        for k in range(nt):
            a = 2 * np.pi * k / max(nt, 1) + 0.4
            c = np.array([math.cos(a) * H * 0.25, H * (0.7 + 0.15 * (k % 2)), math.sin(a) * H * 0.25]) if nt > 1 else UP * H * 0.75
            tw = H * 0.7 * (mult if li else 1.0)
            nrm = unit(UP + horizontal(c) * 0.5 + 1e-9)
            rr = unit(np.cross(nrm, [0, 0, 1.0]))
            quad(L, c, rr, np.cross(nrm, rr), tw, tw, top, UP, light, colour, lambda P: np.full(len(P), 0.7))
        levels.append(L)
    return levels, dict(C=C, radii=radii)


# what each model is: (builder, class, impostor)
MODELS = {
    'isle_tree_a': (build_isle, 'tree', True), 'isle_tree_b': (build_isle, 'tree', True), 'isle_tree_c': (build_isle, 'tree', True),
    'quiver_a': (build_quiver, 'tree', True), 'quiver_b': (build_quiver, 'tree', True),
    'palm_a': (build_palm, 'tree', True), 'palm_b': (build_palm, 'tree', True),
    'fir_a': (build_conifer, 'tree', True), 'fir_b': (build_conifer, 'tree', True),
    'spruce_a': (build_conifer, 'tree', True), 'spruce_b': (build_conifer, 'tree', True), 'spruce_c': (build_conifer, 'tree', True),
    'rain_a': (build_rain, 'tree', True), 'rain_b': (build_rain, 'tree', True), 'rain_c': (build_rain, 'tree', True),
    'giant_a': (build_giant, 'giant', True), 'giant_b': (build_giant, 'giant', True), 'giant_c': (build_giant, 'giant', True),
    'giant_d': (build_giant, 'giant', True), 'giant_e': (build_giant, 'giant', True), 'giant_f': (build_giant, 'giant', True),
    'log_a': (build_log, 'log', False), 'log_b': (build_log, 'log', False),
    'shrub_a': (build_shrub, 'bush', True), 'shrub_b': (build_shrub, 'bush', True), 'shrub_c': (build_shrub, 'bush', True),
    'fern_a': (build_fern_a, 'fern', False), 'fern_b': (build_fern_b, 'fern', False), 'broadleaf_a': (build_broadleaf, 'plant', False),
    'grass_a': (build_grass, 'grass', False), 'grass_b': (build_grass, 'grass', False), 'grass_c': (build_grass, 'grass', False),
    'moss_a': (build_moss, 'plant', False), 'vines_a': (build_vines, 'vine', False),
}
BUDGETS = {'tree': (4000, 1500, 400, 6), 'giant': (12000, 4000, 800, 6), 'bush': (500, 200, 50, 6), 'fern': (300, 100, 30, 0),
           'plant': (300, 100, 30, 0), 'grass': (300, 100, 30, 0), 'log': (2500, 900, 250, 60), 'vine': (300, 100, 30, 0)}


# ----------------------------------------------------------------------------------------------- writing the kit

MATERIALS = {'card': {'name': 'card', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1},
                      'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': 0.5, 'extras': {'atlas': 'foliage.webp'}},
             'scanbark': {'name': 'scanbark', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1},
                          'doubleSided': False, 'extras': {'cells': 'barkdetail.json'}}}


def write_glb(path, nodes):
    """nodes: [{'name', 'prims': [(material name, arrays)], 'extras'}] -> a glTF binary; returns its size."""
    blob = bytearray()
    views, accessors, meshes, gl_nodes, materials = [], [], [], [], []

    def view(data, target):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target})
        blob.extend(data)
        return len(views) - 1

    def accessor(arr, comp, kind, target, normalized=False, bounds=False):
        a = {'bufferView': view(arr.tobytes(), target), 'componentType': comp, 'count': int(arr.shape[0]), 'type': kind}
        if normalized:
            a['normalized'] = True
        if bounds:
            a['min'], a['max'] = [float(v) for v in arr.min(0)], [float(v) for v in arr.max(0)]
        accessors.append(a)
        return len(accessors) - 1

    def material(name):
        for i, m in enumerate(materials):
            if m['name'] == name:
                return i
        materials.append(MATERIALS[name])
        return len(materials) - 1

    for n in nodes:
        prims = []
        for mat, a in n['prims']:
            pos = a['pos'].astype(np.float32)
            idx = a['tri'].astype(np.uint16 if len(pos) < 65536 else np.uint32).reshape(-1, 1)
            at = {'POSITION': accessor(pos, 5126, 'VEC3', 34962, bounds=True), 'NORMAL': accessor(unit(a['nrm']).astype(np.float32), 5126, 'VEC3', 34962),
                  'COLOR_0': accessor(np.clip(np.round(a['col'] * 255), 0, 255).astype(np.uint8), 5121, 'VEC4', 34962, normalized=True),
                  'TEXCOORD_0': accessor(a['uv'].astype(np.float32), 5126, 'VEC2', 34962)}
            if mat == 'scanbark':
                at['TEXCOORD_1'] = accessor(a['uv1'].astype(np.float32), 5126, 'VEC2', 34962)
            prims.append({'attributes': at, 'indices': accessor(idx, 5123 if idx.dtype == np.uint16 else 5125, 'SCALAR', 34963), 'material': material(mat), 'mode': 4})
        meshes.append({'name': n['name'], 'primitives': prims})
        node = {'name': n['name'], 'mesh': len(meshes) - 1}
        if n.get('extras'):
            node['extras'] = n['extras']
        gl_nodes.append(node)
    while len(blob) % 4:
        blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'tools/envassets/flora_kit.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(gl_nodes)))}],
           'nodes': gl_nodes, 'meshes': meshes, 'materials': materials, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob))
    return total


def sprite_means():
    raw = np.load(os.path.join(WORK, 'atlas_raw.npy'))
    out = {}
    for k, v in LAYOUT.items():
        x, y, w, h = v['px']
        r = raw[y:y + h, x:x + w]
        a = (r[..., 3] >= 0.5).astype(np.float64)
        out[k] = (r[..., :3] * a[..., None]).sum((0, 1)) / max(a.sum(), 1) if a.sum() else np.array([0.3, 0.4, 0.2])
    return out


def crown_rgb(card, means):
    """Mean colour of the cards as seen from straight above (projected area x sprite colour x tint)."""
    if card is None or not len(card['tri']):
        return None
    p, t = card['pos'], card['tri']
    fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]) / 2
    w = np.abs(fn[:, 1])
    uvc = card['uv'][t].mean(1) * ATLAS
    col = card['col'][t][:, :, :3].mean(1)
    acc, tot = np.zeros(3), 0.0
    for k, v in LAYOUT.items():
        x, y, ww, hh = v['px']
        m = (uvc[:, 0] >= x) & (uvc[:, 0] < x + ww) & (uvc[:, 1] >= y) & (uvc[:, 1] < y + hh)
        if m.any():
            acc += ((col[m] * means[k]) * w[m, None]).sum(0)
            tot += w[m].sum()
    return [round(float(c), 3) for c in acc / max(tot, 1e-9)]


def stage_models(args):
    global LAYOUT
    import zlib
    LAYOUT = json.load(open(os.path.join(WORK, 'atlas_layout.json')))
    dec = prepare_trunks()
    nodes, info, frames = [], {}, {}
    means = sprite_means()
    mdir = os.path.join(WORK, 'models')
    os.makedirs(mdir, exist_ok=True)
    bad = []
    for model, (fn, cls, imp) in MODELS.items():
        rng = np.random.default_rng(zlib.crc32(model.encode()))
        levels, meta = fn(model, dec, rng) if fn in (build_isle, build_quiver) else fn(model, rng)
        arr0 = [a for a in (levels[0].card.arrays(), levels[0].bark.arrays()) if a is not None]
        p0 = np.vstack([a['pos'] for a in arr0])
        H = float(p0[:, 1].max())
        if imp:
            L3 = Level()
            half_w = float(np.hypot(p0[:, 0], p0[:, 2]).max())
            frames[model] = impostor(L3, model, H - float(p0[:, 1].min()), half_w, y0=float(p0[:, 1].min()))
            levels.append(L3)
        tris, cards, sprites = [], [], set()
        for li, L in enumerate(levels):
            prims = []
            ca, ba = L.card.arrays(), L.bark.arrays()
            for mat, a in (('scanbark', ba), ('card', ca)):
                if a is not None and len(a['tri']):
                    prims.append((mat, a))
                    stem = os.path.join(mdir, f'{model}_lod{li}')
                    if mat == 'card':
                        save_npz(stem + '_card.npz', pos=a['pos'], uv=a['uv'], col=a['col'], nrm=a['nrm'], tri=a['tri'])
                    else:
                        for cell in np.unique(a['uv1'][:, 0]).astype(int):
                            m = a['uv1'][a['tri'][:, 0], 0].astype(int) == cell
                            sub = subset(a['pos'], a['tri'], m, a['uv'], a['nrm'])
                            used = np.unique(a['tri'][m].ravel())
                            sub['col'] = a['col'][used].astype(np.float32)
                            save_npz(stem + f'_bark{cell}.npz', **sub)
            tris.append(sum(len(a['tri']) for _, a in prims))
            if li < 3:
                cards.append(L.card.cards)
            sprites |= L.card.sprites
            nodes.append({'name': f'{model}__lod{li}', 'prims': prims,
                          'extras': ({'kind': cls, 'origin': 'the top edge it hangs from' if meta.get('hang') else 'ground'} if li == 0 else None)})
        budget = BUDGETS[cls]
        over = [t > b for t, b in zip(tris, budget) if b]
        if any(over) or any(b > a for a, b in zip(tris, tris[1:])):
            bad.append(model)
        C, radii = meta.get('C'), meta.get('radii')
        crown_r = float(np.percentile(np.hypot(ca0[:, 0], ca0[:, 2]), 95)) if (ca0 := (levels[0].card.arrays() or {}).get('pos')) is not None else 0.0
        if 'trunk_r' in meta:
            trunk_r = float(meta['trunk_r'])
        elif 'trunk' in meta:
            tp = meta['trunk']
            m = (tp[:, 1] > 0.6) & (tp[:, 1] < 1.6)
            c = tp[m][:, [0, 2]].mean(0) if m.any() else np.zeros(2)
            trunk_r = float(np.median(np.hypot(tp[m][:, 0] - c[0], tp[m][:, 2] - c[1]))) if m.any() else 0.2
        else:
            trunk_r = 0.0
        if cls in ('fern', 'plant', 'grass', 'vine'):
            trunk_r = 0.0
        foot = float(meta.get('foot', trunk_r * 1.4 if trunk_r else crown_r * 0.5))
        info[model] = {'class': cls, 'height': round(H, 2), 'below': round(-float(p0[:, 1].min()), 2), 'crownRadius': round(crown_r, 2), 'trunkRadius': round(trunk_r, 2),
                       'footRadius': round(foot, 2), 'tris': tris + [0] * (4 - len(tris)), 'cards': cards, 'budget': list(budget),
                       'sprites': sorted(sprites), 'crownRGB': crown_rgb(levels[min(2, len(levels) - 1)].card.arrays() if cls != 'log' else levels[0].card.arrays(), means)}
        print(f'{model:<13}{cls:<6} h {H:5.1f}  tris {"/".join(map(str, tris)):<20} cards {"/".join(map(str, cards)):<12} {"OVER/ORDER" if model in bad else ""}', flush=True)
    path = os.path.join(KITS, 'flora.glb')
    size = write_glb(path, nodes)
    json.dump(frames, open(os.path.join(WORK, 'impostor_frames.json'), 'w'), indent=1)
    json.dump(info, open(os.path.join(WORK, 'model_info.json'), 'w'), indent=1)
    print(f'flora.glb: {size} bytes, {len(nodes)} nodes' + (f'; budget or level order broken: {bad}' if bad else ''))


def cell_images():
    im = Image.open(os.path.join(KITS, 'barkdetail-c.jpg')).convert('RGB')
    out = {}
    os.makedirs(os.path.join(WORK, 'cells'), exist_ok=True)
    for i in range(len(BARK_CELLS)):
        r, c = divmod(i, 8)
        p = os.path.join(WORK, 'cells', f'cell{i}.png')
        im.crop((c * 256, r * 256, c * 256 + 256, r * 256 + 256)).save(p)
        out[i] = p
    return out


def model_meshes(model, li, atlas_png, cells):
    mdir = os.path.join(WORK, 'models')
    out = []
    for f in sorted(os.listdir(mdir)):
        if not f.startswith(f'{model}_lod{li}_'):
            continue
        p = os.path.join(mdir, f)
        if f.endswith('_card.npz'):
            out.append({'npz': p, 'mat': {'kind': 'atlas', 'image': atlas_png}})
        else:
            cell = int(f.split('_bark')[1].split('.')[0])
            out.append({'npz': p, 'mat': {'kind': 'bark', 'image': cells[cell]}})
    return out


def atlas_png():
    p = os.path.join(WORK, 'atlas_dilated.png')
    Image.open(os.path.join(KITS, 'foliage.webp')).convert('RGBA').save(p)
    return p


def stage_impostors(args):
    """Pictures of each tree's and bush's own lod0 into the rects its lod3 quads were given, unlit: the cards' and
    the bark's colours as they are (their own occlusion is in COLOR_0), for the game lights the quads again. (Taken
    lit, under the white sky, they carried the crown's occlusion twice and drew 2-5 times too dark, 0.26.1.)"""
    global LAYOUT
    LAYOUT = json.load(open(os.path.join(WORK, 'atlas_layout.json')))
    frames = json.load(open(os.path.join(WORK, 'impostor_frames.json')))
    # (--only=a,b: draw those models' views again and keep every other view in the atlas as it is)
    only = next((a.split('=', 1)[1].split(',') for a in args if a.startswith('--only=')), None)
    cells = cell_images()
    apng = atlas_png()
    jobs = []
    for model, frs in frames.items():
        if only and model not in only:
            continue
        for fr in frs:
            w, h = LAYOUT[fr['sprite']]['px'][2:]
            meshes = [{**m, 'mat': {**m['mat'], 'unlit': True}} for m in model_meshes(model, 0, apng, cells)]
            jobs.append({'out': os.path.join(WORK, 'impostors', fr['sprite'] + '.png'), 'size': [w * 2, h * 2], 'meshes': meshes,
                         'view': {'dir': fr['dir'], 'up': [0, 1, 0]}, 'frame': {'centre': fr['centre'], 'width': fr['width'], 'height': fr['height']},
                         'samples': 16, 'always': True})
    path = os.path.join(WORK, 'impostor_jobs.json')
    json.dump(jobs, open(path, 'w'))
    blender(path, ['--force'])
    raw = np.load(os.path.join(WORK, 'atlas_raw.npy')).astype(np.float64)
    for j in jobs:
        name = os.path.basename(j['out'])[:-4]
        x, y, w, h = LAYOUT[name]['px']
        img = premul_resize(load_rgba(j['out']), (w, h))
        raw[y:y + h, x:x + w] = img
    np.save(os.path.join(WORK, 'atlas_raw.npy'), raw.astype(np.float32))
    size = write_atlas(raw, LAYOUT)
    print(f'impostors: {len(jobs)} views drawn; foliage.webp {size} bytes')


def stage_previews(args):
    """Per model its levels side by side with the atlas on mid-grey; a sheet of every lod0 beside a 1.8 m bar."""
    global LAYOUT
    LAYOUT = json.load(open(os.path.join(WORK, 'atlas_layout.json')))
    info = json.load(open(os.path.join(WORK, 'model_info.json')))
    cells = cell_images()
    apng = atlas_png()
    bar = save_npz(os.path.join(WORK, 'models', 'bar.npz'), pos=np.array([[x, y, z] for y in (0, 1.8) for x, z in ((-0.12, -0.12), (0.12, -0.12), (0.12, 0.12), (-0.12, 0.12))], np.float32),
                   tri=np.array([[0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7], [4, 5, 6], [4, 6, 7]], np.int32))
    jobs = []
    tmp = os.path.join(WORK, 'prev_raw')
    for model, inf in info.items():
        meshes = []
        n = 4 if inf['tris'][3] else 3
        span = max(inf['crownRadius'] * 2.2, inf['height'] * 0.6, 1.0)
        if model.startswith('log'):
            span = 7.5
        for li in range(n):
            for m in model_meshes(model, li, apng, cells):
                meshes.append(dict(m, offset=[li * span, 0, 0]))
        meshes.append({'npz': bar, 'mat': {'kind': 'flat', 'rgb': [0.85, 0.3, 0.15]}, 'offset': [-span * 0.6, 0, 0]})
        jobs.append({'out': os.path.join(tmp, f'{model}.png'), 'size': [1400, 520], 'meshes': meshes, 'view': {'dir': list(unit([0.25, -0.18, -1])), 'up': [0, 1, 0]},
                     'frame': {'fit': 0.04}, 'samples': 12, 'sun': 2.0, 'sun_dir': [-0.5, -1.0, -0.7], 'sky': 0.7, 'always': True})
        meshes0 = model_meshes(model, 0, apng, cells) + [{'npz': bar, 'mat': {'kind': 'flat', 'rgb': [0.85, 0.3, 0.15]}, 'offset': [-max(inf['crownRadius'], 0.6) - 0.6, 0, 0]}]
        jobs.append({'out': os.path.join(tmp, f'sheet_{model}.png'), 'size': [480, 480], 'meshes': meshes0, 'view': {'dir': list(unit([0.25, -0.15, -1])), 'up': [0, 1, 0]},
                     'frame': {'fit': 0.05}, 'samples': 12, 'sun': 2.0, 'sun_dir': [-0.5, -1.0, -0.7], 'sky': 0.7, 'always': True})
    path = os.path.join(WORK, 'preview_jobs.json')
    json.dump(jobs, open(path, 'w'))
    blender(path, ['--force'])
    from PIL import ImageDraw
    os.makedirs(PREV, exist_ok=True)
    tiles = []
    for model, inf in info.items():
        im = Image.open(os.path.join(tmp, f'{model}.png')).convert('RGBA')
        bg = Image.new('RGBA', im.size, (128, 128, 128, 255))
        bg.alpha_composite(im)
        d = ImageDraw.Draw(bg)
        d.text((8, 6), f'{model} ({inf["class"]}) {inf["height"]} m   lod0..lod3 tris {"/".join(map(str, inf["tris"]))}   bar 1.8 m', fill=(255, 255, 0))
        bg.convert('RGB').save(os.path.join(PREV, f'{model}.jpg'), quality=88)
        t = Image.open(os.path.join(tmp, f'sheet_{model}.png')).convert('RGBA')
        b2 = Image.new('RGBA', t.size, (128, 128, 128, 255))
        b2.alpha_composite(t)
        ImageDraw.Draw(b2).text((6, 4), f'{model} {inf["height"]} m', fill=(255, 255, 0))
        tiles.append(b2.convert('RGB'))
    cols = 6
    rows = -(-len(tiles) // cols)
    sheet = Image.new('RGB', (cols * 480, rows * 480), (128, 128, 128))
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % cols) * 480, (i // cols) * 480))
    sheet.save(os.path.join(PREV, 'flora-sheet.jpg'), quality=88)
    print(f'previews: {len(info)} models -> {PREV}')


def stage_report(args):
    info = json.load(open(os.path.join(WORK, 'model_info.json')))
    files = {}
    for f in ('flora.glb', 'foliage.webp', 'foliage.json', 'barkdetail-n.jpg', 'barkdetail-c.jpg', 'barkdetail.json'):
        files[f'assets/world/kits/{f}'] = os.path.getsize(os.path.join(KITS, f))
    layout = json.load(open(os.path.join(WORK, 'atlas_layout.json')))
    out = {'about': 'The flora kit (tools/envassets/flora_kit.py): per model its class, height, crown radius, trunk radius (a collider; 0 for plants), '
                    'foot radius, triangles per level, cards per level, the atlas sprites it uses and its crown colour from above (sRGB). Sizes in metres at scale 1.',
           'models': info, 'files': files,
           'sprites': {k: {'kind': v['kind'], 'source': v['source'], 'px': v['px']} for k, v in sorted(layout.items())}}
    json.dump(out, open(os.path.join(HERE, 'out-flora.json'), 'w'), indent=1)
    for k, v in files.items():
        print(f'{k}: {v} bytes')
    r = subprocess.run([sys.executable, '-B', os.path.join(ROOT, 'tools/matanui/kits/check.py'), os.path.join(KITS, 'flora.glb'), '--strict'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    print(r.stdout)


ALPHA_MAPS = {'fern_02': 'Alpha', 'shrub_01': 'Alpha', 'shrub_02': 'Alpha', 'shrub_04': 'Alpha', 'calathea_orbifolia_01': 'Alpha', 'moss_01': 'Alpha',
              'fir_sapling_medium': 'twigs_alpha', 'island_tree_01': 'leaves_alpha', 'island_tree_02': 'leaves_alpha', 'island_tree_03': 'leaves_alpha'}


def stage_alpha(args):
    """The 1K alpha maps the cached glTFs lack (their albedo JPEGs carry none), from Poly Haven's API, to work/flora/alpha."""
    os.makedirs(ALPHA, exist_ok=True)
    for asset, key in ALPHA_MAPS.items():
        dst = os.path.join(ALPHA, f'{asset}_alpha_1k.jpg')
        if os.path.exists(dst):
            continue
        meta = json.loads(subprocess.run(['curl', '-s', '-f', '-A', 'Mozilla/5.0 (asset-tool)', f'https://api.polyhaven.com/files/{asset}'], stdout=subprocess.PIPE, check=True).stdout)
        subprocess.run(['curl', '-s', '-f', '-A', 'Mozilla/5.0 (asset-tool)', '-o', dst, meta[key]['1k']['jpg']['url']], check=True)
        print('fetched', dst)


STAGES = {'alpha': stage_alpha, 'sprites': stage_sprites, 'atlas': stage_atlas, 'bark': stage_bark, 'models': stage_models, 'impostors': stage_impostors,
          'previews': stage_previews, 'report': stage_report}

if __name__ == '__main__':
    stage = sys.argv[1] if len(sys.argv) > 1 else 'all'
    rest = sys.argv[2:]
    order = ['alpha', 'sprites', 'atlas', 'bark', 'models', 'impostors', 'previews', 'report']
    for st in (order if stage == 'all' else [stage]):
        print(f'== {st}', flush=True)
        STAGES[st](rest)
