"""
The semi-stylized flora kit (Mata Nui stylized overhaul, design/mata-nui/ART_DIRECTION.md): the island's trees,
bushes, ferns, grasses and ground plants rebuilt from Quaternius' Stylized Nature MegaKit (CC0), written in the very
contract flora_kit.py writes (assets/world/kits/flora.glb + foliage.webp/.json + barkdetail-*.jpg/.json), under the
same model names, so the island's scatter (tools/matanui/06_scatter.py), colliders, biomes and the game's props
renderer (src/js/world/props.js `card` and `scanbark`) take it unchanged.

  card      the MegaKit's painted leaf clusters, grasses and plant leaves, packed into foliage.webp as grey sprites;
            each species' colour, the crown's occlusion (darker inside and low down) and Ko-Wahi's snow are its
            COLOR_0; the lighting normal is the crown's (60 % outward, 40 % the card's own): the soft, rounded
            canopy of the stylized look. Flowers keep their own colour.
  scanbark  the MegaKit's painted bark (5 cells of 256 px with their normal maps), decimated by Blender per level;
            the source's own baked occlusion is carried in COLOR_0.

A tree's or bush's lod1/lod2 keep fewer, larger leaf clusters; its lod3 is the impostor flora_kit draws (crossed
quads with pictures of its own lod0). Fallen logs are flora_kit's own builder, drawn with the pack's bark and a
painted moss. The palms (0.60.0; the owner: "normal trees shouldn't be on the beaches, there should be palm trees") are
ours too, the pack holding none, in four kinds (PALMS): painted fronds in the pack's manner, its warm brown bark for the ringed trunk. Sources: tools/envassets/cache/megakit (the MegaKit's glTF folder; git-ignored,
never committed: the runtime kit holds only the processed meshes and downscaled pictures).

    python3 tools/envassets/stylized_flora.py all      # atlas -> bark -> dec -> models -> impostors -> previews -> report
    python3 tools/envassets/stylized_flora.py <stage>
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import flora_kit as fk  # noqa: E402  (its geometry, writing, impostor and report stages, re-pointed below)

MK = os.path.join(HERE, 'cache', 'megakit')
WORK = os.path.join(HERE, 'work', 'stylized')
fk.WORK = WORK
fk.PREV = os.path.join(HERE, 'work', 'previews', 'stylized')
fk.DEC = os.path.join(WORK, 'dec')
fk.TRUNK_TARGETS = {}
UP = fk.UP
unit = fk.unit
smoothstep = fk.smoothstep

# ----------------------------------------------------------------------------------------------- the species

# leaf sprites: name -> (MegaKit picture, atlas size (w, h), neutral (grey; the colour is the card's), crop of u)
SPRITES = {
    'mk_leaf_normal': ('Leaves_NormalTree_C.png', (256, 256), True, None),
    'mk_leaf_twisted': ('Leaves_TwistedTree_C.png', (256, 256), True, None),
    'mk_leaf_tallthick': ('Leaves_TallThick_C.png', (256, 256), True, None),
    'mk_leaf_giantpine': ('Leaves_GiantPine_C.png', (256, 256), True, None),
    'mk_leaf_birch': ('Leaves_Birch_C.png', (256, 256), True, None),
    'mk_leaf_pine': ('Leaf_Pine_C.png', (256, 256), True, None),
    'mk_plants': ('Leaves.png', (512, 512), True, None),
    'mk_grass': ('Grass.png', (128, 512), True, (0.0, 0.22)),
    'mk_flowers': ('Flowers.png', (256, 256), False, None),
}
LEAF_SPRITE = {'Leaves_NormalTree': 'mk_leaf_normal', 'Leaves_TwistedTree': 'mk_leaf_twisted', 'Leaves_TallThick': 'mk_leaf_tallthick',
               'Leaves_GiantPine': 'mk_leaf_giantpine', 'Leaves_Birch': 'mk_leaf_birch', 'Leaves_Pine': 'mk_leaf_pine',
               'Leaves': 'mk_plants', 'Grass': 'mk_grass', 'Flowers': 'mk_flowers'}

# bark cells (index = TEXCOORD_1.x): (name, MegaKit colour, MegaKit normal map)
BARK = [('mk_bark_normal', 'Bark_NormalTree.png', 'Bark_NormalTree_Normal.png'),
        ('mk_bark_pine', 'Bark_PineTree.png', 'Bark_PineTree_Normal.png'),
        ('mk_bark_twisted', 'Bark_TwistedTree.png', 'Bark_TwistedTree_Normal.png'),
        ('mk_bark_dead', 'Bark_DeadTree.png', 'Bark_DeadTree_Normal.png'),
        ('mk_bark_birch', 'Bark_BirchTree.png', 'Bark_BirchTree_Normal.png')]
BARK_OF = {'Bark_NormalTree': 0, 'Bark_Pine': 1, 'Bark_TwistedTree': 2, 'Bark_DeadTree': 3, 'Bark_Birch': 4}
# flora_kit's builders (palms, logs) name their cells by flora_kit's old sources: the stylized cell each now draws
fk.BARK_CELLS = [(n, f'megakit:{c}', True, None, None, None) for n, c, _ in BARK]
fk.CELL = {'palm_tree_bark': 0, 'tree_bark_03': 3, 'bark_brown_02': 3, 'roots': 2, **{n: i for i, (n, _, _) in enumerate(BARK)}}

# The art direction's palette (sRGB, design/mata-nui/ART_DIRECTION.md section 3): each species' leaf colour, a
# multiplier on the grey sprite. Two or three tints a model; a card takes one by its own seed.
GREEN = {
    'lowland': [(0.43, 0.66, 0.24), (0.50, 0.70, 0.22), (0.38, 0.60, 0.26)],      # Ta/Ga lowland broadleaf: warm fresh green
    'rain': [(0.24, 0.52, 0.22), (0.29, 0.56, 0.18), (0.21, 0.47, 0.25)],          # Le-Wahi canopy: deep saturated green
    'giant': [(0.27, 0.53, 0.20), (0.33, 0.58, 0.19), (0.24, 0.49, 0.24)],         # Le-Wahi emergents
    'conifer': [(0.20, 0.42, 0.30), (0.24, 0.46, 0.28)],                            # firs: blue-green
    'spruce': [(0.22, 0.40, 0.36), (0.26, 0.44, 0.38)],                            # Ko-Wahi spruces under snow: cold teal
    'shrub': [(0.38, 0.62, 0.24), (0.44, 0.66, 0.22)],
    'fern': [(0.34, 0.64, 0.24), (0.40, 0.68, 0.22)],
    'plant': [(0.36, 0.64, 0.26)],
    'grass': [(0.52, 0.72, 0.28), (0.58, 0.74, 0.26)],
    'moss': [(0.34, 0.56, 0.20)],
    'flower': [(1.0, 1.0, 1.0)],
    'palm': [(0.46, 0.68, 0.22), (0.40, 0.62, 0.22), (0.54, 0.72, 0.24)],          # the beaches' palms: a sunny green
}
SNOW = (0.97, 0.99, 1.0)

# model -> source and how it is made. h: its height at size 1 (the old kit's, so the scatter's size ranges hold);
# green: palette; tree: crown cards thinned and grown per level; snow: Ko-Wahi's; mirror: x flipped (a second model
# from one source); bark: Blender's triangle targets per level.
TREE_BARK = [1900, 650, 160]
PINE_BARK = [1900, 650, 56]                                      # (hidden by its boughs: from afar they need the triangles more)
SPECS = {
    'isle_tree_a': dict(src='CommonTree_1', h=9.9, green='lowland', cls='tree', bark=TREE_BARK),
    'isle_tree_b': dict(src='CommonTree_2', h=8.6, green='lowland', cls='tree', bark=TREE_BARK),
    'isle_tree_c': dict(src='CommonTree_5', h=8.3, green='lowland', cls='tree', bark=TREE_BARK),
    'quiver_a': dict(src='DeadTree_2', h=6.5, green='lowland', cls='tree', bark=[3200, 1200, 340]),
    'quiver_b': dict(src='DeadTree_4', h=5.0, green='lowland', cls='tree', bark=[3200, 1200, 340]),
    # Ta-Wahi's burnt trees (they were the old charred kit's): the pack's dead trees, their bark charcoal
    'burnt_a': dict(src='DeadTree_1', h=7.4, green='lowland', cls='tree', bark=[2600, 900, 260], cell=2, char=(1.0, 0.97, 0.95)),
    'burnt_b': dict(src='DeadTree_3', h=8.2, green='lowland', cls='tree', bark=[2600, 900, 260], cell=2, char=(0.86, 0.83, 0.82)),
    'fir_a': dict(src='Pine_4', h=17.0, green='conifer', cls='tree', bark=PINE_BARK),
    'fir_b': dict(src='Pine_1', h=12.0, green='conifer', cls='tree', bark=PINE_BARK),
    # (their crowns brought down almost to the ground: low_boughs)
    'spruce_a': dict(src='low:Pine_4', h=21.0, green='spruce', cls='tree', bark=PINE_BARK, snow=True, mirror=True),
    'spruce_b': dict(src='low:Pine_2', h=15.5, green='spruce', cls='tree', bark=PINE_BARK, snow=True),
    'spruce_c': dict(src='low:Pine_3', h=11.0, green='spruce', cls='tree', bark=PINE_BARK, snow=True),
    'rain_a': dict(src='TallThick_1', h=25.6, green='rain', cls='tree', bark=[1700, 600, 160], leaf_min=9.0),
    'rain_b': dict(src='TallThick_3', h=21.5, green='rain', cls='tree', bark=[1700, 600, 160], leaf_min=8.5),
    'rain_c': dict(src='TallThick_5', h=28.6, green='rain', cls='tree', bark=[1700, 600, 160], leaf_min=9.6),
    'giant_a': dict(src='TwistedTree_1', h=33.1, green='giant', cls='giant', bark=[6000, 2000, 380]),
    'giant_b': dict(src='TwistedTree_2', h=38.7, green='giant', cls='giant', bark=[6000, 2000, 380]),
    'giant_c': dict(src='TwistedTree_3', h=43.6, green='giant', cls='giant', bark=[6000, 2000, 380]),
    'giant_d': dict(src='TwistedTree_4', h=28.9, green='giant', cls='giant', bark=[6000, 2000, 380]),
    'giant_e': dict(src='TwistedTree_5', h=48.2, green='giant', cls='giant', bark=[6000, 2000, 380]),
    'giant_f': dict(src='TwistedTree_1', h=37.0, green='giant', cls='giant', bark=[6000, 2000, 380], mirror=True),
    'shrub_a': dict(src='Bush_Common', h=1.34, green='shrub', cls='bush'),
    'shrub_b': dict(src='Bush_Common_Flowers', h=1.7, green='shrub', cls='bush'),
    'shrub_c': dict(src='Bush_Large', h=1.12, green='shrub', cls='bush'),
    # by fresh water and on the upper beaches (they were the old kit's harakeke and bamboo)
    'longbush_a': dict(src='Bush_Long_1', h=1.35, green='shrub', cls='bush'),
    'reed_a': dict(src='Grass_Wispy_Tall', h=1.7, green='grass', cls='grass'),
    'fern_a': dict(src='Fern_1', h=0.76, green='fern', cls='fern', width=2.2),
    'fern_b': dict(src='Fern_2', h=0.75, green='fern', cls='fern', width=1.8),
    'broadleaf_a': dict(src='Plant_2', h=1.08, green='plant', cls='plant'),
    'grass_a': dict(src='Grass_Common_Short', h=0.79, green='grass', cls='grass'),
    'grass_b': dict(src='Grass_Wide_Short', h=0.59, green='grass', cls='grass'),
    'grass_c': dict(src='Grass_Wispy_Short', h=0.92, green='grass', cls='grass'),
    'moss_a': dict(src='Plant_7', h=0.12, green='moss', cls='plant', width=0.7),
}
# Le-Koro's carrying trees (tools/envassets/le_giants.py, the Le-Koro rebuild): the MegaKit's bark and leaf cards on
# trunks of ours, at their own size (h: the source's own height, so nothing is scaled: the village's decks, stairs and
# lashings are fitted to their columns); a bigger budget than the island's giants (54-70 m, 30-40 leaf clumps)
_LE = os.path.join(HERE, 'work', 'le_giants', 'facts.json')
if os.path.exists(_LE):
    for _n, _f in json.load(open(_LE)).items():
        SPECS[f'giant_lk_{_n[3:]}'] = dict(src=f'le:{_n}', h=round(_f['height'] - _f['foot'], 3), green='giant', cls='giant',
                                           bark=[6500, 2200, 480] if _n == 'le_great' else [4800, 1700, 420],
                                           budget=(16000, 5400, 1200, 6))
# the kit's classes (flora_kit.BUDGETS) and impostor views (flora_kit.IMPOSTORS: unchanged, by the same names)
CLASS = {'tree': 'tree', 'giant': 'giant', 'bush': 'bush', 'fern': 'fern', 'plant': 'plant', 'grass': 'grass'}
IMPOSTORS = {k: v for k, v in fk.IMPOSTORS.items() if k in SPECS}
IMPOSTORS.update({'burnt_a': (2, (96, 128)), 'burnt_b': (2, (96, 128)), 'longbush_a': (2, (64, 96))})
IMPOSTORS.update({k: (3, (128, 128)) for k in SPECS if k.startswith('giant_lk_')})
IMPOSTORS.update({k: (2, (112, 128)) for k in ('palm_a', 'palm_b', 'palm_c', 'palm_d')})
fk.IMPOSTORS = IMPOSTORS


# ----------------------------------------------------------------------------------------------- reading the MegaKit

_SRC = {}


def load_source(name):
    """A MegaKit glTF: per material name, (pos, nrm, uv, col, tri) in metres, glTF axes, v down."""
    if name in _SRC:
        return _SRC[name]
    if name.startswith('le:'):                                    # Le-Koro's carrying trees (le_giants.py): sources of ours
        import le_giants
        _SRC[name] = le_giants.load(name[3:])
        return _SRC[name]
    if name.startswith('low:'):
        _SRC[name] = low_boughs(load_source(name[4:]))
        return _SRC[name]
    path = os.path.join(MK, f'{name}.gltf')
    j = json.load(open(path))
    bins = {}

    def read(ai):
        a = j['accessors'][ai]
        v = j['bufferViews'][a['bufferView']]
        uri = j['buffers'][v['buffer']]['uri']
        if uri not in bins:
            bins[uri] = open(os.path.join(MK, uri), 'rb').read()
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a['componentType']]
        out = np.frombuffer(bins[uri], dt, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
        if dt == np.uint8 and a.get('normalized'):
            return out.astype(np.float64) / 255
        return out.astype(np.float64) if dt == np.float32 else out.astype(np.int64)

    mats = [m['name'] for m in j['materials']]
    out = {}
    for node in j['nodes']:
        if 'mesh' not in node:
            continue
        M = np.eye(4)
        if 'matrix' in node:
            M = np.asarray(node['matrix']).reshape(4, 4).T
        else:
            if 'scale' in node:
                M = M @ np.diag(list(node['scale']) + [1])
            if 'rotation' in node:
                R = fk.quat_matrix(node['rotation'])
                M4 = np.eye(4)
                M4[:3, :3] = R
                M = M4 @ M
            if 'translation' in node:
                M[:3, 3] += node['translation']
        for pr in j['meshes'][node['mesh']]['primitives']:
            at = pr['attributes']
            pos = read(at['POSITION']) @ M[:3, :3].T + M[:3, 3]
            nrm = unit(read(at['NORMAL']) @ M[:3, :3].T)
            uv = read(at['TEXCOORD_0'])
            col = read(at['COLOR_0'])[:, :3] if 'COLOR_0' in at else np.ones((len(pos), 3))
            tri = read(pr['indices']).reshape(-1, 3)
            k = mats[pr['material']]
            if k in out:
                p0, n0, u0, c0, t0 = out[k]
                out[k] = (np.vstack([p0, pos]), np.vstack([n0, nrm]), np.vstack([u0, uv]), np.vstack([c0, col]), np.vstack([t0, tri + len(p0)]))
            else:
                out[k] = (pos, nrm, uv, col, tri)
    if name.startswith('Pine_'):                                  # (its triangles bough after bough: the pieces that share points)
        for k, (pos, nrm, uv, col, tri) in out.items():
            if not is_bark(k):
                _, at = np.unique(np.round(pos * 1e3).astype(int), axis=0, return_inverse=True)
                at = at.reshape(-1)
                lab, _ = components(at.max() + 1, at[tri])
                of = lab[at[tri[:, 0]]]
                assert (np.unique(of, return_counts=True)[1] == BOUGH).all(), name
                out[k] = (pos, nrm, uv, col, tri[np.argsort(of, kind='stable')])
    _SRC[name] = out
    return out


BOUGH = 22                                                        # a pine's bough in the pack: so many triangles, a bent sheet (load_source sets them one after another)


def bough_sheet(pos, nrm, uv, k):
    """A bough's sheet drawn with fewer triangles, on the surface that fits it: a k x k grid over the same picture, or (k 2) the
    picture's own diamond, folded along its rib."""
    f = lambda q: np.stack([np.ones(len(q)), q[:, 0], q[:, 1], q[:, 0] ** 2, q[:, 1] ** 2, q[:, 0] * q[:, 1]], 1)
    P, *_ = np.linalg.lstsq(f(uv), pos, rcond=None)
    N, *_ = np.linalg.lstsq(f(uv)[:, :3], nrm, rcond=None)
    U = np.linspace(0.14, 0.86, k)
    V = np.array([0.98, 0.50, 0.02])
    g = np.array([(u, v) for v in V for u in U])
    if k == 2:
        g = np.array([(0.5, 1.0), (0.08, 0.56), (0.5, 0.52), (0.92, 0.56), (0.5, 0.0)])
        return f(g) @ P, unit(f(g)[:, :3] @ N), g, np.array([(0, 2, 1), (0, 3, 2), (2, 4, 1), (2, 3, 4)])
    t = [q for i in range(len(V) - 1) for j in range(k - 1) for a in [i * k + j] for q in ((a, a + 1, a + k + 1), (a, a + k + 1, a + k))]
    return f(g) @ P, unit(f(g)[:, :3] @ N), g, np.array(t)


def low_boughs(src, foot=0.05, tier=0.30, spread=1.03):
    """A pine whose crown reaches almost to the ground: the pack's pines stand bare for 24-48% of their height, a spruce in
    the open does not. Its own lowest tier of boughs (`tier` of the crown's height) is set again under itself, each time
    turned and a little wider, on the trunk's own line, until its tips are `foot` of the height over the ground."""
    k = next(q for q in src if not is_bark(q))
    pos, nrm, uv, col, tri = src[k]
    bark = next(v[0] for q, v in src.items() if is_bark(q))
    y0, H = bark[:, 1].min(), pos[:, 1].max() - bark[:, 1].min()

    def axis(y):
        """The trunk's middle at a height: of the bark's points there, those nearest their own middle."""
        q = bark[np.abs(bark[:, 1] - y) < 0.05 * H][:, [0, 2]]
        if len(q) < 4:
            return np.zeros(2)
        m = np.median(q, axis=0)
        return q[np.argsort(np.hypot(*(q - m).T))[:max(4, len(q) // 2)]].mean(0)
    lo = np.percentile(pos[:, 1], 1)
    band = tier * (pos[:, 1].max() - lo)
    whole = tri.reshape(-1, BOUGH, 3)
    t0 = whole[pos[whole][..., 1].mean((1, 2)) < lo + band].reshape(-1, 3)
    used = np.unique(t0)
    remap = np.full(len(pos), -1)
    remap[used] = np.arange(len(used))
    t0 = remap[t0]
    P0, N0 = pos[used], nrm[used]
    drop = lo - (y0 + foot * H)
    copies = max(1, int(math.ceil(drop / (0.62 * band))))
    out = [(pos, nrm, uv, col, tri)]
    at, size = len(pos), 1.0
    for i in range(1, copies + 1):
        dy, a, r = drop * i / copies, 2.4 * i, spread ** i
        ca, sa = math.cos(a), math.sin(a)
        y1 = lo + band / 2
        c0, c1 = axis(y1), axis(y1 - dy)
        q = (P0[:, [0, 2]] - c0) * r
        p = np.stack([ca * q[:, 0] + sa * q[:, 1] + c1[0], P0[:, 1] - dy, -sa * q[:, 0] + ca * q[:, 1] + c1[1]], 1)
        p[:, 1] = np.maximum(p[:, 1], y0 + 0.03 * H)                # (no tip in the ground)
        m = np.stack([ca * N0[:, 0] + sa * N0[:, 2], N0[:, 1], -sa * N0[:, 0] + ca * N0[:, 2]], 1)
        out.append((p, m, uv[used], col[used], t0 + at))
        at += len(p)
    return {**src, k: tuple(np.concatenate([o[j] for o in out]) for j in range(5))}


def is_bark(mat):
    return mat.startswith('Bark_')


# ----------------------------------------------------------------------------------------------- pictures

def neutral(rgba):
    """A painted picture made grey (its brush strokes' light and dark kept, mean 0.82): the card's COLOR_0 colours it."""
    a = rgba[..., 3]
    lum = rgba[..., :3] @ np.array([0.2126, 0.7152, 0.0722])
    m = lum[a >= 0.5].mean() if (a >= 0.5).any() else lum.mean()
    g = np.clip(0.82 * (lum / max(m, 1e-3)) ** 0.85, 0, 1)
    out = rgba.copy()
    out[..., :3] = g[..., None]
    return out


def paint_frond(seed, w=128, h=256):
    """A stylized palm frond (flat painted leaflets either side of a midrib; base at the bottom, length upward)."""
    S = 4
    rng = np.random.default_rng(seed)
    im = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx = w * S / 2
    n = 26
    for side in (-1, 1):
        for i in range(n):
            t = 0.06 + 0.9 * i / n
            y = h * S * (1 - t)
            ln = w * S * 0.48 * (math.sin(math.pi * min(1, t * 1.05)) ** 0.6) * rng.uniform(0.85, 1.0)
            ang = math.radians(rng.uniform(52, 64))
            tipx, tipy = cx + side * ln * math.sin(ang), y - ln * math.cos(ang)
            wd = 12 * S * (0.6 + 0.4 * math.sin(math.pi * t))         # (broad: a far frond keeps its body)
            nx, ny = math.cos(ang) * side, math.sin(ang) * side * -1
            base1 = (cx, y - wd)
            base2 = (cx, y + wd * 0.2)
            mid = ((cx + tipx) / 2 + nx * 0 , (y + tipy) / 2 + wd * 0.5)
            g = rng.uniform(0.9, 1.1)
            c = (int(68 * g), int(132 * g), int(44 * g), 255)
            d.polygon([base1, (mid[0], mid[1] - wd * 0.9), (tipx, tipy), mid, base2], fill=c)
            d.line([(cx, y), (tipx, tipy)], fill=(int(98 * g), int(160 * g), int(58 * g), 255), width=max(1, S))
    d.line([(cx, h * S), (cx, h * S * 0.02)], fill=(120, 140, 60, 255), width=3 * S)
    im = im.resize((w, h), Image.LANCZOS)
    return np.asarray(im, np.float64) / 255


def paint_palm(seed, w=128, h=384):
    """A palm's frond as the pack paints a leaf (its base at the bottom): broad leaflets either side of the rib, swept
    toward the tip, each with a lit edge and a shaded one, parting toward their ends so the frond is notched, not solid."""
    S = 4
    rng = np.random.default_rng(seed)
    im = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, n = w * S / 2, 21
    for i in range(n):                                              # (from the base up: the next one lies over the last)
        t = 0.05 + 0.90 * i / (n - 1)
        for side in (-1, 1):
            ln = w * S * 0.49 * min(1.0, 0.45 + 3.2 * t) * (1 - 0.72 * max(0.0, (t - 0.62) / 0.38) ** 1.4) * rng.uniform(0.9, 1.0)
            rise = ln * (0.62 + 0.9 * t) * rng.uniform(0.92, 1.08)
            y = h * S * (1 - t)
            tip = (cx + side * ln, max(2.0, y - rise))
            wd = h * S * 0.034 * (1.1 - 0.35 * t)
            mid = (cx + side * ln * 0.52, y - rise * 0.36)          # (bowed: it springs out, then sweeps up)
            up, lo = [(cx, y - wd), (mid[0], mid[1] - wd * 0.95), tip], [(cx, y + wd * 0.75), (mid[0], mid[1] + wd * 0.8), tip]
            g = rng.uniform(0.9, 1.08)
            tone = lambda k: (int(min(255, 150 * g * k)), int(min(255, 176 * g * k)), int(min(255, 120 * g * k)), 255)
            d.polygon([up[0], up[1], tip, lo[1], lo[0]], fill=tone(0.84))
            d.polygon([up[0], up[1], tip, mid, (cx, y)], fill=tone(1.16))
            d.line([(cx, y), mid, tip], fill=tone(0.70), width=S)
    d.polygon([(cx - 5 * S, h * S), (cx + 5 * S, h * S), (cx + S, h * S * 0.05), (cx - S, h * S * 0.05)], fill=(214, 222, 170, 255))
    im = im.resize((w, h), Image.LANCZOS)
    return np.asarray(im, np.float64) / 255


def paint_moss(seed, w=128, h=64):
    rng = np.random.default_rng(seed)
    S = 4
    im = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for _ in range(70):
        x, y = rng.uniform(0.1, 0.9) * w * S, rng.uniform(0.25, 0.85) * h * S
        r = rng.uniform(4, 10) * S
        g = rng.uniform(0.85, 1.15)
        d.ellipse([x - r, y - r * 0.7, x + r, y + r * 0.7], fill=(int(70 * g), int(118 * g), int(46 * g), 255))
    im = im.filter(ImageFilter.GaussianBlur(S * 0.6)).resize((w, h), Image.LANCZOS)
    a = np.asarray(im, np.float64) / 255
    a[..., 3] = np.clip((a[..., 3] - 0.3) * 2.5, 0, 1)
    return a


def stage_atlas(args):
    pieces, meta = {}, {}
    for name, (fn, size, grey, crop) in SPRITES.items():
        im = fk.load_rgba(os.path.join(MK, fn))
        if crop:
            W = im.shape[1]
            im = im[:, int(crop[0] * W):int(math.ceil(crop[1] * W))]
        im[..., 3] = np.clip(im[..., 3] * 2.5, 0, 1)              # the MegaKit cuts at 0.2, the game at 0.5
        if grey:
            im = neutral(im)
        pieces[name] = fk.premul_resize(im, size)
        meta[name] = dict(kind='leaf', source=f'megakit:{fn}', mpp=None, anchors={})
    for k in (1, 2):
        pieces[f'palm_frond_{k}'] = neutral(paint_palm(k))
        meta[f'palm_frond_{k}'] = dict(kind='frond', source='painted (stylized_flora.py)', mpp=None, anchors={})
    pieces['moss_patch'] = paint_moss(3)
    meta['moss_patch'] = dict(kind='cluster', source='painted (stylized_flora.py)', mpp=None, anchors={})
    for model, (views, size) in IMPOSTORS.items():
        for v in range(views):
            name = f'imp_{model}_{v}'
            pieces[name] = np.zeros((size[1], size[0], 4))
            meta[name] = dict(kind='impostor', source=f'rendered:{model}__lod0', mpp=None, anchors={})
    sizes = {k: (v.shape[1], v.shape[0]) for k, v in pieces.items()}
    spots = fk.pack(sizes)
    assert spots is not None, 'the atlas does not hold the sprites'
    raw = np.zeros((fk.ATLAS, fk.ATLAS, 4))
    layout = {}
    for k, (x, y) in spots.items():
        w, h = sizes[k]
        raw[y:y + h, x:x + w] = pieces[k]
        layout[k] = dict(meta[k], px=[x, y, w, h])
    os.makedirs(WORK, exist_ok=True)
    np.save(os.path.join(WORK, 'atlas_raw.npy'), raw.astype(np.float32))
    json.dump(layout, open(os.path.join(WORK, 'atlas_layout.json'), 'w'), indent=1)
    size = fk.write_atlas(raw, layout)
    used = sum(w * h for w, h in sizes.values()) / fk.ATLAS ** 2
    print(f'atlas: {len(layout)} sprites, {used * 100:.0f}% of the texels, foliage.webp {size} bytes')


def stage_bark(args):
    from scipy.ndimage import gaussian_filter
    n = len(BARK)
    N = np.zeros((256, 8 * 256, 3))
    Cc = np.full((256, 8 * 256, 3), 0.5)
    N[..., 0:2], N[..., 2] = 0.5, 1.0
    cells = []
    for i, (name, col, nor) in enumerate(BARK):
        c = np.asarray(Image.open(os.path.join(MK, col)).convert('RGB').resize((256, 256), Image.LANCZOS), np.float64) / 255
        nn = np.asarray(Image.open(os.path.join(MK, nor)).convert('RGB').resize((256, 256), Image.LANCZOS), np.float64) / 255 * 2 - 1
        nn = np.stack([gaussian_filter(nn[..., k], 0.5, mode='wrap') for k in range(3)], -1)
        nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-6)
        lum = c @ np.array([0.2126, 0.7152, 0.0722])
        ao = np.clip(0.75 + 0.25 * (lum - lum.mean()) / max(lum.std() * 2, 1e-3), 0.55, 1.0)     # crevices (the darker paint) a little darker
        N[:, i * 256:(i + 1) * 256, 0] = nn[..., 0] * 0.5 + 0.5
        N[:, i * 256:(i + 1) * 256, 1] = nn[..., 1] * 0.5 + 0.5
        N[:, i * 256:(i + 1) * 256, 2] = ao
        Cc[:, i * 256:(i + 1) * 256] = c
        cells.append({'index': i, 'name': name, 'source': f'megakit:{col} (Quaternius, CC0)', 'tiling': True,
                      'meanRGB': [round(float(v), 4) for v in c.reshape(-1, 3).mean(0)]})
    pn, pc = os.path.join(fk.KITS, 'barkdetail-n.jpg'), os.path.join(fk.KITS, 'barkdetail-c.jpg')
    Image.fromarray(np.clip(np.round(N * 255), 0, 255).astype(np.uint8)).save(pn, quality=92, subsampling=0)
    Image.fromarray(np.clip(np.round(Cc * 255), 0, 255).astype(np.uint8)).save(pc, quality=90, subsampling=0)
    json.dump({'size': 256, 'csize': 256, 'cols': 8, 'count': n, 'cells': cells}, open(os.path.join(fk.KITS, 'barkdetail.json'), 'w'), indent=1)
    print(f'bark: {n} cells, barkdetail-n.jpg {os.path.getsize(pn)} B, barkdetail-c.jpg {os.path.getsize(pc)} B')


# ----------------------------------------------------------------------------------------------- decimation

def dec_path(model):
    return os.path.join(fk.DEC, f'{model}_dec.npz')


def stage_dec(args):
    """Each tree's bark at its levels' triangle counts (Blender's collapse decimation, UVs kept). Arguments: only the models so called (giant_lk_*)."""
    os.makedirs(fk.DEC, exist_ok=True)
    jobs = []
    only = [a for a in args if not a.startswith('-')]
    args = [a for a in args if a.startswith('-')]
    for model, sp in SPECS.items():
        if 'bark' not in sp or (only and model not in only):
            continue
        src = load_source(sp['src'])
        bk = [k for k in src if is_bark(k)]
        if not bk:
            continue
        pos, _, uv, _, tri = src[bk[0]]
        inp = fk.save_npz(os.path.join(fk.DEC, f'{model}_in.npz'), pos=pos.astype(np.float32), uv=uv.astype(np.float32), tri=tri.astype(np.int32))
        jobs.append({'decimate': inp, 'targets': sp['bark'], 'out': dec_path(model)})
    path = os.path.join(WORK, 'dec_jobs.json')
    json.dump(jobs, open(path, 'w'))
    fk.blender(path, args)


# ----------------------------------------------------------------------------------------------- building a model

def welded_normals(pos, tri):
    """Smooth normals shared across UV seams (corners at one place take one normal)."""
    key = np.round(pos * 1e4).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    fn = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    acc = np.zeros((inv.max() + 1, 3))
    for k in range(3):
        np.add.at(acc, inv[tri[:, k]], fn)
    return unit(acc[inv] + 1e-12)


def components(n, tri):
    if not len(tri):
        return np.zeros(n, np.int64), 0
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]]])
    g = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n))
    k, lab = connected_components(g, directed=False)
    return lab, k


def card_levels(cls, leaf_tris, bark_tris, fill=False, budget=None):
    """Per level: (share of the leaf triangles kept, their growth). Trees keep their lod0 within the class budget
    (or the model's own, `budget`: Le-Koro's carrying trees, 54-70 m); fill (a conifer: few, big branches) gives every
    level as many leaf triangles as its budget leaves room for."""
    if cls in ('tree', 'giant'):
        b = budget or fk.BUDGETS[cls]
        f0 = min(1.0, max(0.5, (b[0] - bark_tris[0]) / max(leaf_tris, 1)))
        f1, f2 = (0.42, 0.13) if cls == 'tree' else (0.5, 0.15)
        if fill:
            f1, f2 = (min(f0, (b[i] - bark_tris[i]) / max(leaf_tris, 1)) for i in (1, 2))
        f1 = min(f1, max(0.08, (b[1] - bark_tris[1]) / max(leaf_tris, 1)))
        f2 = min(f2, max(0.03, (b[2] - bark_tris[2]) / max(leaf_tris, 1)))
        return [(f, min(2.8, (f0 / f) ** 0.5 * (0.92 if f < f0 else 1.0)) if f < f0 else 1.0) for f in (f0, f1, f2)]
    b = fk.BUDGETS[cls]
    fs = [min(1.0, b[i] / max(leaf_tris, 1)) for i in range(3)]
    return [(f, min(2.4, (1 / f) ** 0.5 * 0.9) if f < 1 else 1.0) for f in fs]


def even_order(cen, sizes, rng):
    """An order in which every beginning is spread evenly over the crown: the largest cluster far out first, then always
    the one farthest from those taken (`cen`: the clusters' middles in crown radii; a big one counts as farther)."""
    out = [int(np.argmax(np.linalg.norm(cen, axis=1)))]
    gap = np.linalg.norm(cen - cen[out[0]], axis=1)
    for _ in range(len(cen) - 1):
        s = gap * sizes ** 0.25 * (0.6 + 0.4 * np.minimum(np.linalg.norm(cen, axis=1), 1.0))
        s[out] = -1.0
        i = int(np.argmax(s))
        out.append(i)
        gap = np.minimum(gap, np.linalg.norm(cen - cen[i], axis=1))
    return np.array(out)


def build_mk(model, rng):
    sp = SPECS[model]
    cls = sp['cls']
    src = load_source(sp['src'])
    allp = np.vstack([v[0] for v in src.values()])
    y0 = allp[:, 1].min()
    s = sp['h'] / max(allp[:, 1].max() - y0, 1e-6)
    if 'width' in sp:                                             # (a flat plant: its spread kept, not its height)
        wd = max(np.ptp(allp[:, 0]), np.ptp(allp[:, 2]))
        s = min(s, sp['width'] / wd)
    mx = np.array([-1.0 if sp.get('mirror') else 1.0, 1.0, 1.0])

    def place(p):
        q = (p - np.array([0, y0, 0])) * s * mx
        q[..., 1] -= 0.17 * sp['h'] if cls == 'bush' else 0.0      # (a bush is a ball of cards: set on its lowest corner, its leaves hung over the ground)
        return q

    # the crown: its leaf cards' middle and spread
    leaves = [(k, v) for k, v in src.items() if not is_bark(k)]
    lp = np.vstack([place(v[0]) for _, v in leaves]) if leaves else place(allp)
    C = np.percentile(lp, 50, axis=0) if cls in ('tree', 'giant') else np.array([0.0, lp[:, 1].mean(), 0.0])
    radii = np.maximum((np.percentile(lp, 95, axis=0) - np.percentile(lp, 5, axis=0)) / 2, 0.15)
    if cls in ('tree', 'giant'):
        C = (np.percentile(lp, 95, axis=0) + np.percentile(lp, 5, axis=0)) / 2
    light = fk.crown_lighting(C, radii) if cls in ('tree', 'giant', 'bush') else fk.plant_light(np.array([0, 0, 0.0]), up=0.75)
    greens = GREEN[sp['green']]

    # bark (decimated per level)
    bark_levels, bark_tris, trunk = [], [0, 0, 0], None
    bk = [k for k in src if is_bark(k)]
    if bk and os.path.exists(dec_path(model)):
        D = np.load(dec_path(model))
        spos, _, _, scol, _ = src[bk[0]]
        tree = cKDTree(spos)
        cell = sp.get('cell', BARK_OF[bk[0]])                      # (the burnt trees: the twisted tree's grey bark - the dead tree's own is black already)
        for i in range(3):
            pos, uv, tri = D[f'pos{i}'].astype(np.float64), D[f'uv{i}'].astype(np.float64), D[f'tri{i}'].astype(np.int64)
            ao = scol[tree.query(pos)[1]]
            P = place(pos)
            if sp.get('mirror'):
                tri = tri[:, [0, 2, 1]]
            if sp['green'] in ('conifer', 'spruce'):                 # (a pine's stem thins in its crown: it showed through the top boughs)
                mid = np.stack([np.polyval(np.polyfit(P[:, 1], P[:, a], 2), P[:, 1]) for a in (0, 2)], 1)
                P[:, [0, 2]] = mid + (P[:, [0, 2]] - mid) * (1 - 0.7 * smoothstep(0.45, 0.85, P[:, 1] / sp['h']))[:, None]
            nrm = welded_normals(P, tri)
            foot = 0.55 + 0.45 * smoothstep(0.0, 1.5, P[:, 1])
            lift = 0.55 if sp['green'] == 'rain' else 0.35            # (a rainforest trunk stands bare 10 m: not a dark pole)
            col = np.clip(np.concatenate([(lift + (1 - lift) * ao) * foot[:, None], np.zeros((len(P), 1))], 1), 0, 1)
            if sp.get('char'):
                col[:, :3] *= np.asarray(sp['char'])
            bark_levels.append((P, nrm, col, uv, tri, cell))
            bark_tris[i] = len(tri)
        trunk = bark_levels[0][0]

    # cards: clusters (connected pieces) of every leaf material
    clusters, sheets = [], []
    pine = sp['green'] in ('conifer', 'spruce')
    for k, (pos, nrm, uv, col, tri) in leaves:
        sprite = LEAF_SPRITE[k]
        if pine:                                                  # (its boughs whole: one tint and one snow each; from the
            seeds, facing = [], []                                # middle distance on every one of them stands, drawn with fewer triangles)
            for i, t in enumerate(tri.reshape(-1, BOUGH, 3)):
                q = np.unique(t)
                w = uv[q] - np.floor(uv[q].min(0) + 1e-4)
                seeds.append(int(rng.integers(1 << 30)))
                facing.append(float(nrm[q][:, 1].mean()))
                sheets.append([dict(sprite=sprite, pos=place(a), nrm=unit(b * mx), uv=c, tri=d[:, [0, 2, 1]] if sp.get('mirror') else d, seed=seeds[-1], up=facing[-1])
                               for a, b, c, d in (bough_sheet(pos[q], nrm[q], w, k_) for k_ in (3, 2))])
            of = np.zeros(len(pos), int)
            of[tri] = (np.arange(len(tri)) // BOUGH)[:, None]
        lab, n = components(len(pos), tri)
        tl = lab[tri[:, 0]]
        for c in range(n):
            t = tri[tl == c]
            if not len(t):
                continue
            used = np.unique(t)
            remap = np.full(len(pos), -1)
            remap[used] = np.arange(len(used))
            clusters.append(dict(sprite=sprite, pos=place(pos[used]), nrm=unit(nrm[used] * mx), uv=uv[used], tri=remap[t][:, [0, 2, 1]] if sp.get('mirror') else remap[t],
                                 **(dict(seed=seeds[of[used[0]]], up=facing[of[used[0]]]) if pine else dict(seed=int(rng.integers(1 << 30))))))
    if 'leaf_min' in sp:                                       # (a canopy tree: its crown clear of a body's head at its
        clusters = [c for c in clusters if c['pos'][:, 1].min() >= sp['leaf_min'] + 1.4]   # smallest scale; tests)
    leaf_tris = sum(len(c['tri']) for c in clusters)
    plan = card_levels(cls, leaf_tris, bark_tris, fill=sp['green'] in ('conifer', 'spruce'), budget=sp.get('budget'))
    # units: what a level keeps or drops whole. A MegaKit pine's whorl comes as ~200 bits of 1-2 triangles; dropped
    # bit by bit it left a bare pole and floating scraps (lod2), so a conifer's neighbouring bits are one unit
    # (its branch), the biggest branches kept first. Broadleaf crowns keep their outer leaf quads first.
    nC = len(clusters)
    unit_of = np.arange(nC)
    if nC and sp['green'] in ('conifer', 'spruce'):
        cen = np.array([c['pos'].mean(0) for c in clusters])
        par = list(range(nC))

        def root(i):
            while par[i] != i:
                par[i] = par[par[i]]
                i = par[i]
            return i
        for i, j in cKDTree(cen).query_pairs(0.07 * float(radii[[0, 2]].mean())):
            par[root(i)] = root(j)
        unit_of = np.array([root(i) for i in range(nC)])
    units = {}
    for ci in range(nC):
        units.setdefault(int(unit_of[ci]), []).append(ci)
    ulist = list(units.values())
    utris = np.array([sum(len(clusters[ci]['tri']) for ci in u) for u in ulist]) if ulist else np.zeros(0)
    if sp['green'] in ('conifer', 'spruce'):                  # round robin over height bands x sides, biggest first:
        ucen = np.array([np.vstack([clusters[ci]['pos'] for ci in u]).mean(0) for u in ulist])     # every level a cone
        hb = np.clip(((ucen[:, 1] - ucen[:, 1].min()) / max(np.ptp(ucen[:, 1]), 1e-6) * 7).astype(int), 0, 6)
        sec = ((np.arctan2(ucen[:, 2] - C[2], ucen[:, 0] - C[0]) + math.pi) / (2 * math.pi) * 5).astype(int) % 5
        bins = {}
        for ui in np.argsort(-(utris * rng.uniform(0.8, 1.2, len(ulist)))):
            bins.setdefault((int(hb[ui]), int(sec[ui])), []).append(int(ui))
        keys = sorted(bins, key=lambda k: (rng.uniform(), k))
        uorder, depth = [], 0
        while len(uorder) < len(ulist):
            for k in keys:
                if depth < len(bins[k]):
                    uorder.append(bins[k][depth])
            depth += 1
        uorder = np.array(uorder)
    elif cls in ('tree', 'giant', 'bush'):                     # the outer clusters first (the silhouette holds longest)
        d = np.array([np.linalg.norm((np.vstack([clusters[ci]['pos'] for ci in u]).mean(0) - C) / radii) for u in ulist])
        uorder = np.argsort(-(d + rng.uniform(0, 0.6, len(ulist))))
    else:
        uorder = rng.permutation(len(ulist))

    cmid = np.array([c['pos'].mean(0) for c in clusters]) if clusters else np.zeros((0, 3))
    ctree = cKDTree(cmid) if clusters else None
    cfloor = min((c['pos'][:, 1].min() for c in clusters), default=0.0)
    levels = []
    for li in range(3):
        L = fk.Level()
        if bark_levels:
            P, nrm, col, uv, tri, cell = bark_levels[li]
            L.bark.add(P, nrm, col, uv, tri, cell=cell)
        frac, grow = plan[li]
        keep, budget, got = [], frac * leaf_tris, 0             # (a level's share of the leaf triangles, not of the bits)
        # a broadleaf crown's masses (level 2, drawn from some 60 m to the far ring): the few clusters kept are spread
        # evenly over the crown and grown until they cover what all of them did, so it stays as full as it was near (until
        # 0.50.0 an eighth of them, hardly grown: the trunk and the sky showed through every tree of the middle distance)
        mass = li == 2 and len(ulist) > 0 and cls in ('tree', 'giant') and sp['green'] not in ('conifer', 'spruce')
        order = even_order(np.array([(np.vstack([clusters[ci]['pos'] for ci in u]).mean(0) - C) / radii for u in ulist]), utris, rng) if mass else uorder
        for ui in order:
            if keep and got + utris[ui] > budget * 1.04:
                continue
            keep.extend(ulist[ui])
            got += utris[ui]
        # (a pine's: every bough, as a sheet of fewer triangles; until 0.54.0 those kept by chance left it a bare pole)
        for c in [q[li - 1] for q in sheets] if pine and li else [clusters[ci] for ci in keep]:
            if pine and li:
                grow = [1.0, 1.0, 1.10][li]
            P = c['pos']
            m = P.mean(0)
            if grow != 1.0:                                       # a big cluster (a pine whorl) grows little: no LOD pop
                rc = float(np.linalg.norm(P - m, axis=1).max())
                g = min(grow, 1.0 + (0.42 if mass else 0.22) * float(radii[[0, 2]].mean()) / max(rc, 1e-3))
                P = m + (P - m) * g
                if mass:                                          # (drawn into its own lobe by what it grew: the crown
                    lobe = cmid[ctree.query_ball_point(m, 0.38 * float(radii.mean()))].mean(0) - m      # keeps its outline
                    far = float(np.linalg.norm(lobe))                                                   # and its gaps)
                    P = P + lobe * min(1.0, (g - 1) * rc * 0.62 / max(far, 1e-3))
                    P[:, 1] += max(0.0, cfloor - P[:, 1].min())   # (nor hangs lower than its lowest leaf)
            # UV: the cluster into its sprite's rect (MegaKit repeats a picture over 0..2: one tile a cluster)
            uv = c['uv'] - np.floor(c['uv'].min(0) + 1e-4)
            uv = np.clip(uv, 0, 1)
            name, (fn, size, grey, crop) = c['sprite'], SPRITES[c['sprite']]
            if crop:
                uv[:, 0] = np.clip((uv[:, 0] - crop[0]) / (crop[1] - crop[0]), 0, 1)
            u0, v0, u1, v1 = fk.sprite_rect(name)
            UV = np.stack([u0 + uv[:, 0] * (u1 - u0), v0 + uv[:, 1] * (v1 - v0)], 1)
            r2 = np.random.default_rng(c['seed'])
            tint = np.asarray(GREEN['flower'][0] if name == 'mk_flowers' else greens[c['seed'] % len(greens)], np.float64) * r2.uniform(0.94, 1.06)
            if cls in ('tree', 'giant', 'bush'):
                q = (P - C) / radii
                depth = np.linalg.norm(q, axis=1)
                ao = 0.55 + 0.45 * smoothstep(0.1, 1.0, depth)
                ao *= 1 - 0.25 * (1 - smoothstep(-1.0, 0.7, q[:, 1]))
                ao *= 0.92 + 0.16 * smoothstep(0.0, 1.0, q[:, 1])           # a warm lift on top
                nrm = unit(0.6 * light(P) + 0.4 * c['nrm'] * np.sign((c['nrm'] * light(P)).sum(1, keepdims=True) + 1e-9))
                wind = np.clip(0.15 + 0.85 * smoothstep(0.2, 1.0, depth), 0, 1)
            else:
                hy = np.clip(P[:, 1] / max(sp['h'], 1e-3), 0, 1)
                ao = 0.62 + 0.38 * hy
                nrm = unit(0.65 * light(P) + 0.35 * c['nrm'] * np.sign(c['nrm'][:, 1:2] + 1e-9))
                wind = np.clip(hy ** 1.2, 0, 1)
            rgb = ao[:, None] * tint[None]
            if sp.get('snow'):
                up = smoothstep(0.35, 0.8, c.get('up', c['nrm'][:, 1].mean())) * smoothstep(-2.0, -0.9, float(((P - C) / radii)[:, 1].mean()))
                rgb = rgb * (1 - 0.95 * up) + np.asarray(SNOW) * (0.45 + 0.55 * ao)[:, None] * 0.95 * up       # (snow lights itself: its shade is pale)
            colr = np.concatenate([np.clip(rgb, 0, 1), wind[:, None]], 1)
            tri = c['tri'].copy()
            # winding agrees with the stored normal (both sides are drawn; the kit check reads them so)
            fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
            flip = (fn * nrm[tri].mean(1)).sum(1) < 0
            tri[flip] = tri[flip][:, [0, 2, 1]]
            L.card.add(P, nrm, colr, UV, tri)
            L.card.cards += 1
            L.card.sprites.add(name)
        levels.append(L)
    meta = dict(C=C, radii=radii)
    if trunk is not None:
        meta['trunk'] = trunk
    if cls == 'bush':
        meta['trunk_r'] = 0.0
        meta['foot'] = float(radii[[0, 2]].mean())
    return levels, meta


# The four beach palms (0.61.0, the owner: "palm trees trunks are a bit thin ... a bit thicker", "4 varieties to break up
# the repetition"). Per trunk: its height, how far its crown stands out from its foot, which way (from the palm's own),
# how low it bows (the share of its height at which it turns up), its radius, its crown's size and count of fronds.
#   a  the tall one, leaving the sand at a slant        b  the low one, bowed out along the ground before it turns up
#   c  the stout upright one, its old fronds hanging brown under a full crown        d  the twin: two from one root
PALMS = {
    'palm_a': dict(seed=21, trunks=[dict(H=10.6, lean=3.3, turn=0.0, bow=0.42, R=0.285, size=1.0, n=15)]),
    'palm_b': dict(seed=22, trunks=[dict(H=7.2, lean=3.7, turn=0.0, bow=0.20, R=0.270, size=0.88, n=13)]),
    'palm_c': dict(seed=23, trunks=[dict(H=9.0, lean=0.7, turn=0.0, bow=0.50, R=0.345, size=0.98, n=18)], old=7),
    'palm_d': dict(seed=24, trunks=[dict(H=8.6, lean=2.5, turn=0.0, bow=0.40, R=0.250, size=0.84, n=12),
                                    dict(H=6.0, lean=2.1, turn=2.5, bow=0.34, R=0.225, size=0.74, n=11)]),
}
OLD_FROND = np.array([0.62, 0.46, 0.26])


def palm_lean(model):
    """Which way a palm's (first) trunk leans, as the scatter turns it: atan2(x, z)."""
    az = np.random.default_rng(PALMS[model]['seed']).uniform(0, 2 * np.pi)
    return math.atan2(math.cos(az), math.sin(az))


def build_shore_palm(model, rng):
    """A beach palm (PALMS): a ringed trunk with a swollen foot, a crown of folded fronds in three whorls (the young ones
    up, the old ones hanging), nuts under it."""
    P = PALMS[model]
    az0 = np.random.default_rng(P['seed']).uniform(0, 2 * np.pi)
    levels = [fk.Level() for _ in range(3)]
    crowns = []
    for ti, T in enumerate(P['trunks']):
        crowns.append(palm_trunk(levels, T, az0 + T['turn'], P['seed'] + 5 + ti, P.get('old', 0), len(P['trunks']) > 1))
    C = np.mean([c for c, _, _ in crowns], 0)
    radii = np.max([np.abs(c - C) + r for c, r, _ in crowns], 0)
    return levels, dict(C=C, radii=radii, trunk=crowns[0][2], trunk_r=max(T['R'] for T in P['trunks']) * (1.45 if len(crowns) > 1 else 1.15))


def palm_trunk(levels, T, az0, seed, old, twin):
    """One trunk and its crown, into the palm's three levels: (the crown's middle, its radii, the trunk's line)."""
    H, lean, size, R0, n0 = T['H'], T['lean'], T['size'], T['R'], T['n']
    ld = np.array([math.cos(az0), 0, math.sin(az0)])
    t = np.linspace(0, 1, 37)
    P0, P1, P2 = ld * (0.22 if twin else 0.0), ld * lean * 0.78 + UP * H * T['bow'], ld * lean + UP * H     # (out first, then up)
    spine = (1 - t)[:, None] ** 2 * P0 + 2 * ((1 - t) * t)[:, None] * P1 + (t ** 2)[:, None] * P2
    spine[0, 1] -= 0.35
    top = spine[-1]
    C = top + UP * 0.1
    radii = np.array([3.5, 2.1, 3.5]) * size
    light = fk.crown_lighting(C - UP * radii[0] * 0.75, np.full(3, radii[0]))
    girth = lambda q: R0 * (1.0 + 0.60 * np.clip(1 - q / 0.20, 0, 1) ** 2.2 + 0.10 * smoothstep(0.93, 1.0, q)) * (1 - 0.30 * q)
    head = float(girth(1.0))
    tints = GREEN['palm']
    counts = [(n0, 6, 9 if twin else 10, 13 if twin else 17, True), (n0 - 3, 4, 6, 6, True), (6 if twin else 9, 2, 4, 3, False)]
    for li, (nfr, segs, sides, nring, folded) in enumerate(counts):
        L = levels[li]
        # the trunk: at the near level each ring a cup standing in the one below it (its lip proud, its foot drawn in)
        q = np.linspace(0, 1, nring + 1) ** (1.35 if li < 2 else 1.0)      # (its rings closer at the foot, where it flares)
        if li == 0:
            q = np.sort(np.r_[q, q[1:-1] + 0.006])
        sp = np.stack([np.interp(q, t, spine[:, k]) for k in range(3)], 1)
        rad = girth(q)
        if li == 0:
            rad[1:-1:2] *= 1.07
            rad[2:-1:2] *= 0.95
        ys, dark = sp[:, 1], np.ones(len(q))
        if li == 0:
            dark[2:-1:2] = 0.70
        col = lambda P, ys=ys, dark=dark: np.clip((0.78 + 0.22 * smoothstep(0.0, 1.2, P[:, 1]))[:, None] * np.interp(P[:, 1], ys, dark)[:, None]
                                                 * (1 - 0.30 * smoothstep(H * 0.86, H, P[:, 1]))[:, None] * np.array([[0.90, 1.0, 0.98]]), 0, 1)
        fk.tube(L, sp, rad, sides, 0, col, u_repeat=3.0, v_len=1.7, cap_end=True)
        r2 = np.random.default_rng(seed)
        hang = 0 if li == 2 else old if li == 0 else max(old - 3, 0)
        for k in range(nfr + hang):
            dead = k >= nfr                                         # (its old fronds, brown, hanging against the trunk)
            ring = 2 if dead else k % 3
            az = az0 + 2 * np.pi * ((k - nfr + 0.3) / max(hang, 1) if dead else k * 0.381966 if nfr > 9 else k / nfr) + r2.uniform(-0.12, 0.12)
            elev = (-0.55 if dead else [0.95, 0.42, -0.02][ring]) + r2.uniform(-0.12, 0.12)
            length = (2.3 if dead else [3.3, 3.9, 3.6][ring]) * size * r2.uniform(0.93, 1.08)
            width = (0.95 if dead else 1.45) * size * r2.uniform(0.92, 1.08) * (1.25 if li == 2 else 1.08 if li else 1.0)
            d = np.array([math.cos(az) * math.cos(elev), math.sin(elev), math.sin(az) * math.cos(elev)])
            out = np.array([math.cos(az), 0, math.sin(az)])
            u = np.linspace(0, 1, segs + 1)
            droop = (0.42 if dead else [0.62, 0.66, 0.74][ring]) + 0.12 * r2.random()
            foot = top + UP * (-0.12 if dead else 0.05) + out * head * (0.8 if dead else 0.35)
            pts = foot[None] + d[None] * length * u[:, None] - UP[None] * droop * length * u[:, None] ** 2.1
            side = unit(np.cross(unit(np.gradient(pts, axis=0)), UP))
            w = width * np.clip(np.sin(np.pi * np.clip(u * 0.8 + 0.16, 0, 1)) ** 0.6, 0.30, 1)
            wind = np.clip(0.05 + 0.95 * u ** 1.3, 0, 1) * (0.4 if dead else 1.0)
            tint = (OLD_FROND if dead else np.asarray(tints[k % 3]) * [1.06, 1.0, 0.90][ring]) * r2.uniform(0.95, 1.05)
            colour = lambda P, tint=tint: np.clip((0.62 + 0.38 * smoothstep(0.1, 0.75, np.linalg.norm(np.asarray(P) - top, axis=1) / (3.4 * size)))[:, None] * tint[None], 0, 1)
            name = f'palm_frond_{1 + k % 2}'
            if folded:
                v = 0.55 - 0.30 * u                                 # (a deep V at its base, opening toward its end)
                fk.strip(L, pts, unit(side + UP[None] * v[:, None]), w / 2, name, UP, light, colour, wind, half='r')
                fk.strip(L, pts, unit(side - UP[None] * v[:, None]), w / 2, name, UP, light, colour, wind, half='l')
            else:
                fk.strip(L, pts, side, w, name, UP, light, colour, wind)
        if li < 2:
            for k in range(5 if li == 0 else 3):                    # its nuts, close under the crown
                a = az0 + 1.0 + 2 * np.pi * k / 5
                c = top + np.array([math.cos(a), 0, math.sin(a)]) * (head + 0.11 * size) - UP * (0.24 + 0.10 * (k % 2)) * size
                s0 = 0.155 * size
                fk.tube(L, c + UP * np.array([[-1.0], [-0.45], [0.45], [1.0]]) * s0 * 1.12, s0 * np.array([0.35, 0.95, 0.95, 0.35]), 6 if li == 0 else 4, 0,
                        lambda P: np.tile([[0.62, 0.60, 0.42]], (len(P), 1)), cap_end=True, cap_start=True)
    return C, radii, spine


fk.MODELS = {**{m: (build_mk, CLASS[sp['cls']], m in IMPOSTORS) for m, sp in SPECS.items()},
             **{m: (build_shore_palm, 'tree', True) for m in PALMS},
             'log_a': (fk.build_log, 'log', False), 'log_b': (fk.build_log, 'log', False)}


# ----------------------------------------------------------------------------------------------- impostors fitted
# flora_kit's lod3 quads stand on the origin with the sprite shapes its own trees had: a wide MegaKit conifer then got
# a quad twice its height (empty texels above it) and a leaning Twisted tree one centred 10 m off its crown (both a
# pop at the lod2 -> lod3 swap). Here each MegaKit model's quads stand on its own footprint, the sprite keeps the old
# texel area but takes the model's aspect.

_FOOT = {}


def footprint(model):
    """(cx, cz, half width seen across any view, height, y0) of a MegaKit model as build_mk places it."""
    if model in _FOOT:
        return _FOOT[model]
    if model in SPECS:
        sp = SPECS[model]
        src = load_source(sp['src'])
        allp = np.vstack([v[0] for v in src.values()])
        y0 = allp[:, 1].min()
        s = sp['h'] / max(allp[:, 1].max() - y0, 1e-6)
        if 'width' in sp:
            s = min(s, sp['width'] / max(np.ptp(allp[:, 0]), np.ptp(allp[:, 2])))
        P = (allp - np.array([0, y0, 0])) * s * np.array([-1.0 if sp.get('mirror') else 1.0, 1.0, 1.0])
    else:                                                         # (a palm: flora_kit's builder, measured as built;
        import zlib                                               # the same seed as stage_models gives it)
        class AnyRect(dict):                                      # (its uvs do not matter here: any sprite rect)
            def __missing__(self, k):
                return {'px': [0, 0, 8, 8]}
        keep, fk.LAYOUT = fk.LAYOUT, AnyRect()
        try:
            levels, _ = fk.MODELS[model][0](model, np.random.default_rng(zlib.crc32(model.encode())))
        finally:
            fk.LAYOUT = keep
        P = np.vstack([a['pos'] for a in (levels[0].card.arrays(), levels[0].bark.arrays()) if a is not None])
    lo, hi = P.min(0), P.max(0)
    cx, cz = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
    n = IMPOSTORS[model][0]
    half = 0.0
    for v in range(n):
        a = math.pi * v / n
        r = np.array([math.cos(a), 0.0, -math.sin(a)])                # (cross(UP, d) for d = (sin a, 0, cos a))
        q = (P[:, 0] - cx) * r[0] + (P[:, 2] - cz) * r[2]
        half = max(half, float(np.abs(q).max()))
    _FOOT[model] = (float(cx), float(cz), half * 1.04, float(P[:, 1].max()), 0.0)
    return _FOOT[model]


def fit_impostor_sprites():
    for model, (views, (w, h)) in list(IMPOSTORS.items()):
        _, _, half, H, _ = footprint(model)
        aspect = min(1.6, max(0.3, 2 * half / max(H * 1.02, 1e-3)))
        area = w * h
        nw = int(max(32, min(192, round(math.sqrt(area * aspect) / 8) * 8)))
        nh = int(max(32, min(224, round(math.sqrt(area / aspect) / 8) * 8)))
        IMPOSTORS[model] = (views, (nw, nh))


_fk_impostor = fk.impostor


def impostor(level, model, H, half_w, y0=0.0, views=2):
    """flora_kit.impostor, on the model's own footprint."""
    cx, cz, half, _, _ = footprint(model)
    frames = []
    n, (vw, vh) = IMPOSTORS[model]
    aspect = vw / vh
    fh = max(H * 1.02, 2 * half / aspect)
    fw = fh * aspect
    for v in range(n):
        ang = math.pi * v / n
        d = np.array([math.sin(ang), 0.0, math.cos(ang)])
        r = np.cross(fk.UP, d)
        sp = f'imp_{model}_{v}'
        centre = np.array([cx, y0 + fh / 2, cz])
        mid = np.array([cx, y0 + fh * 0.45, cz])
        light = lambda P, mid=mid, fh=fh: fk.unit(np.asarray(P) - mid + fk.UP * fh * 0.2)
        colour = lambda P: np.ones((len(P), 3))
        fk.quad(level, centre, r, fk.UP, fw, fh, sp, d, light, colour, lambda P: np.zeros(len(P)), normals=light)
        frames.append({'sprite': sp, 'dir': list(-d), 'right': list(r), 'centre': list(centre), 'width': fw, 'height': fh})
    return frames


fk.impostor = impostor


fit_impostor_sprites()


def stage_models(args):
    fk.LAYOUT = json.load(open(os.path.join(WORK, 'atlas_layout.json')))
    # every part file is written again below; one left from an earlier run (a cell a model no longer uses) would be
    # drawn into the impostors and the previews as well, over the new one (palm bark cell 1 -> 0)
    mdir = os.path.join(WORK, 'models')
    if os.path.isdir(mdir):
        for f in os.listdir(mdir):
            if f.endswith('.npz') and f != 'bar.npz':
                os.remove(os.path.join(mdir, f))
    fk.stage_models(args)


def stage_report(args):
    fk.stage_report(args)
    p = os.path.join(HERE, 'out-flora.json')
    d = json.load(open(p))
    d['about'] = ('The semi-stylized flora kit (tools/envassets/stylized_flora.py, from the Quaternius Stylized Nature MegaKit, CC0): per model its class, '
                  'height, crown radius, trunk radius (a collider; 0 for plants), foot radius, triangles per level, cards per level, the atlas sprites it '
                  'uses and its crown colour from above (sRGB). Sizes in metres at scale 1.')
    d['sources'] = {m: f"megakit:{sp['src'].replace('low:', '')}" + (' (its lowest boughs set again down to the ground)' if sp['src'].startswith('low:') else '') for m, sp in SPECS.items()}
    d['sources'].update({k: 'stylized_flora.build_shore_palm (painted fronds; MegaKit bark)' for k in PALMS})
    d['sources'].update({'log_a': 'flora_kit.build_log (MegaKit dead-tree bark)', 'log_b': 'flora_kit.build_log (MegaKit dead-tree bark)'})
    # a leafless tree (quiver_a/b: MegaKit's dead trees) has no crown to colour the far ground with: no key, not null
    for m in d['models'].values():
        if m.get('crownRGB') is None:
            m.pop('crownRGB', None)
    json.dump(d, open(p, 'w'), indent=1)


STAGES = {'atlas': stage_atlas, 'bark': stage_bark, 'dec': stage_dec, 'models': stage_models,
          'impostors': fk.stage_impostors, 'previews': fk.stage_previews, 'report': stage_report}

if __name__ == '__main__':
    stage = sys.argv[1] if len(sys.argv) > 1 else 'all'
    rest = sys.argv[2:]
    order = ['atlas', 'bark', 'dec', 'models', 'impostors', 'previews', 'report']
    for st in (order if stage == 'all' else [stage]):
        print(f'== {st}', flush=True)
        STAGES[st](rest)
