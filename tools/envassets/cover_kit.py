"""
THE GROUND COVER KIT (the geology overhaul: design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md, "Grass" and "Ferns"): the grass
tufts and the ferns that src/js/world/groundCover.js lays over the island's ground.

    python3 -I tools/envassets/cover_kit.py [sprites] [ferns] [pack] [preview]     (no stage named: all of them)

Sources (Poly Haven, CC0; tools/envassets/catalog.json, fetched by fetch.py into the cache, never into git or the APK):
  grass_medium_01, grass_medium_02   clumps of grass modelled blade by blade (1.6 M and 1.0 M triangles as scattered in
                                     their scenes; the clumps themselves 28-6,400). Their geometry never reaches the game.
  fern_02                            four ferns of 780-2,400 triangles, their fronds alpha-cut from one picture.

What it makes (assets/world/kits/):
  cover.webp   one atlas for all of it, RGBA, its colour bled into the clear texels so that its mip levels carry no fringe:
                 GRASS CARDS   tufts drawn from the side (Blender, the flora kit's renderer, flat light: the game lights
                               the cards): clumps of the two grass sets stood together a metre wide, in green and in the
                               sets' own dry colours. A tuft in the game is two or three such cards crossed.
                 FERN CARDS    each fern from the side, for the distance at which its fronds are a few pixels.
                 FERN FRONDS   fern_02's own picture (colour and cut), which the fern meshes read.
  cover.glb    the ferns as meshes: level 0 (near) and level 1 (middle distance), collapsed from the source (fern_a..d).
  cover.json   the atlas's cells (px), each card's size on the ground (m) and where its root line is; each fern's levels,
               size and card.

A grass clump stands CLUMP_SCALE x its scanned size in a tuft: the scans are of mown and grazed grass (4-40 cm), the
island's is wild grass of 30-55 cm. Everything else is at its source's own size (the game scales a fern per instance).
Deterministic: the clumps of a tuft are chosen and placed from a fixed seed.
"""
import json
import os
import struct
import subprocess
import sys
import time

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
CACHE = os.path.normpath(os.environ.get('ENVASSETS_CACHE', os.path.join(HERE, 'cache')))
PH = os.path.join(CACHE, 'polyhaven')
WORK = os.path.join(HERE, 'work', 'cover')
KITS = os.path.join(ROOT, 'assets', 'world', 'kits')
SPRITES_PY = os.path.join(HERE, 'flora_sprites.py')
PH_API = 'https://api.polyhaven.com'
UA = os.environ.get('ENVASSETS_UA', 'mobile-game-asset-pipeline/1.0')

ATLAS = (1024, 1024)                      # px
CELL = (256, 128)                         # px: one card
CARD_M = (1.0, 0.5)                       # m of ground a grass card's cell shows (width, height)
ROOT_PX = 6                               # px of a card's cell under its root line (the blades' feet; sunk in the ground)
SUPER = 4                                 # the cards are drawn this many times larger and brought down
FROND = (512, 512)                        # px: fern_02's picture in the atlas
FROND_AT = (0, 512)
CLUMP_SCALE = 1.9                         # x a scanned clump's size (see the header)
SEED = 4101

# the grass cards: name, kind, colour set, clumps to choose from (asset, node suffix), how many, their size's range (x
# CLUMP_SCALE), how far across the card they stand (m, half width)
G1, G2 = 'grass_medium_01', 'grass_medium_02'
GRASS_CARDS = [
    ('meadow_a', 'green', [(G1, 'mid_a'), (G1, 'mid_b'), (G1, 'mid_c'), (G1, 'large_a'), (G1, 'small_a')], 9, (0.85, 1.15), 0.40),
    ('meadow_b', 'green', [(G1, 'large_b'), (G1, 'large_c'), (G1, 'mid_b'), (G1, 'small_b'), (G1, 'tall_c'), (G1, 'mid_a')], 11, (0.85, 1.2), 0.40),
    ('lush_a', 'green', [(G1, 'large_a'), (G1, 'large_b'), (G1, 'large_c'), (G2, 'c'), (G1, 'mid_a'), (G2, 'd')], 10, (1.05, 1.32), 0.38),
    ('lush_b', 'green', [(G1, 'large_c'), (G1, 'mid_a'), (G2, 'e'), (G1, 'large_a'), (G1, 'mid_b'), (G2, 'd')], 10, (0.95, 1.25), 0.38),
    ('seed_a', 'green', [(G1, 'tall_a'), (G1, 'mid_c'), (G1, 'tall_b'), (G1, 'mid_a'), (G1, 'tall_c'), (G1, 'small_a'), (G1, 'tall_a'), (G1, 'mid_b')], 11, (0.85, 1.1), 0.38),
    ('sparse_a', 'green', [(G1, 'tall_b'), (G1, 'small_b'), (G1, 'tiny_a'), (G2, 'a'), (G1, 'small_a')], 6, (0.8, 1.1), 0.36),
    ('dry_a', 'dry', [(G1, 'mid_a'), (G1, 'mid_c'), (G1, 'large_c'), (G1, 'tall_a'), (G1, 'small_b')], 8, (0.85, 1.15), 0.40),
    ('dry_b', 'dry', [(G1, 'mid_b'), (G2, 'e'), (G1, 'large_a'), (G2, 'c'), (G1, 'tall_b'), (G1, 'mid_c')], 9, (0.8, 1.15), 0.38),
]
FERNS = [('fern_a', 'fern_02_a', (300, 90)), ('fern_b', 'fern_02_b', (520, 140)), ('fern_c', 'fern_02_c', (520, 140)), ('fern_d', 'fern_02_d', (320, 90))]
COMP = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def unit(v):
    v = np.asarray(v, np.float64)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def quat_matrix(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def load_gltf(asset):
    """A Poly Haven glTF's meshes by node name, each about its own foot (the node's place in the source's row dropped):
    {node: {pos, nrm, uv, tri}} (metres, +Y up; uv glTF, v down)."""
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

    out = {}
    for n in d['nodes']:
        if 'mesh' not in n:
            continue
        R = quat_matrix(n['rotation']) if 'rotation' in n else np.eye(3)
        S = np.asarray(n.get('scale', [1, 1, 1]), np.float64)
        parts = []
        for p in d['meshes'][n['mesh']]['primitives']:
            at = p['attributes']
            pos = (acc(at['POSITION']).astype(np.float64) * S) @ R.T
            nrm = unit((acc(at['NORMAL']).astype(np.float64) / S) @ R.T)
            parts.append(dict(pos=pos, nrm=nrm, uv=acc(at['TEXCOORD_0']).astype(np.float64), tri=acc(p['indices']).reshape(-1, 3).astype(np.int64)))
        out[n.get('name', '')] = merged(parts)
    return out


def merged(parts):
    off, pos, nrm, uv, tri = 0, [], [], [], []
    for p in parts:
        pos.append(p['pos']); nrm.append(p['nrm']); uv.append(p['uv']); tri.append(p['tri'] + off)
        off += len(p['pos'])
    return dict(pos=np.vstack(pos), nrm=np.vstack(nrm), uv=np.vstack(uv), tri=np.vstack(tri))


def rot_y(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def fetch_map(asset, key, res, ext, short):
    """One of an asset's maps the glTF does not include (its alpha, its dry colour), into the cache beside the others."""
    dst = os.path.join(PH, asset, 'textures', f'{asset}_{short}_{res}.{ext}')
    if os.path.exists(dst):
        return dst
    meta = json.loads(subprocess.run(['curl', '-s', '-f', '--max-time', '60', '-A', UA, f'{PH_API}/files/{asset}'], stdout=subprocess.PIPE, check=True).stdout)
    subprocess.run(['curl', '-s', '-f', '--max-time', '180', '-A', UA, '-o', dst, meta[key][res][ext]['url']], check=True)
    print('fetched', os.path.relpath(dst, ROOT), flush=True)
    return dst


def grass_maps(asset, kind):
    colour = fetch_map(asset, 'dry_diff' if kind == 'dry' else 'Diffuse', '2k', 'jpg', 'dry_diff' if kind == 'dry' else 'diff')
    return colour, fetch_map(asset, 'Alpha', '2k', 'png', 'alpha')


def fern_maps():
    alpha = os.path.join(PH, 'fern_02', 'textures', 'fern_02_alpha_1k.jpg')
    if not os.path.exists(alpha):
        fetch_map('fern_02', 'Alpha', '1k', 'jpg', 'alpha')
    return os.path.join(PH, 'fern_02', 'textures', 'fern_02_diff_1k.jpg'), alpha


def save_npz(path, **arrays):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    np.savez(path, **arrays)
    return path


def blender(jobs, force=False):
    cmd = ['nice', '-n', '5', 'blender', '-b', '--python', SPRITES_PY, '--', jobs] + (['--force'] if force else [])
    t0 = time.time()
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    lines = [ln for ln in r.stdout.splitlines() if ln.startswith(('JOBS', 'DECIMATE', 'Error', 'Traceback')) or 'rror' in ln]
    print('\n'.join(lines[-12:]), flush=True)
    print(f'blender: {time.time() - t0:.0f}s, exit {r.returncode}', flush=True)
    if r.returncode != 0 or 'JOBS DONE' not in r.stdout:
        print(r.stdout[-3000:])
        raise SystemExit('blender failed')


# ------------------------------------------------------------------------------------------------------------
# The cards
# ------------------------------------------------------------------------------------------------------------
def tuft(card, sources, rng):
    """The clumps of one grass card, stood along its width: [{asset, mesh}] (metres; the card looks along -z)."""
    name, kind, pool, count, size, half = card
    out = []
    xs = np.linspace(-half, half, count) + rng.uniform(-0.03, 0.03, count)
    for i, x in enumerate(xs):
        asset, node = pool[int(rng.integers(len(pool)))] if i >= len(pool) else pool[i]
        full = [k for k in sources[asset] if k.endswith('_' + node) or k.endswith('_' + node + '_LOD0')]
        m = sources[asset][full[0]]
        s = CLUMP_SCALE * rng.uniform(*size) * (0.86 + 0.14 * (1 - abs(x) / half))      # (a little lower toward the card's ends)
        R = rot_y(rng.uniform(0, 2 * np.pi))
        pos = (m['pos'] * s) @ R.T + np.array([x, 0.0, rng.uniform(-0.07, 0.07)])
        out.append(dict(asset=asset, mesh=dict(pos=pos, nrm=m['nrm'] @ R.T, uv=m['uv'], tri=m['tri'])))
    return out


def stage_sprites(force=False):
    """Draw the grass cards and the ferns' side views (work/cover/sprites/*.png)."""
    rng = np.random.default_rng(SEED)
    sources = {G1: load_gltf(G1), G2: load_gltf(G2)}
    jobs = []
    frame = {'centre': [0.0, CARD_M[1] / 2 - ROOT_PX / CELL[1] * CARD_M[1], 0.0], 'width': CARD_M[0], 'height': CARD_M[1]}
    for card in GRASS_CARDS:
        name, kind = card[0], card[1]
        meshes = []
        by_asset = {}
        for c in tuft(card, sources, rng):
            by_asset.setdefault(c['asset'], []).append(c['mesh'])
        for asset, ms in sorted(by_asset.items()):
            colour, alpha = grass_maps(asset, kind)
            npz = save_npz(os.path.join(WORK, 'npz', f'{name}_{asset}.npz'), **merged(ms))
            meshes.append({'npz': npz, 'mat': {'kind': 'tex', 'image': colour, 'alpha': alpha}})
        jobs.append({'out': os.path.join(WORK, 'sprites', f'{name}.png'), 'size': [CELL[0] * SUPER, CELL[1] * SUPER], 'meshes': meshes,
                     'view': {'dir': [0, 0, -1], 'up': [0, 1, 0]}, 'frame': frame, 'background': None, 'samples': 24})
    colour, alpha = fern_maps()
    ferns = load_gltf('fern_02')
    for name, node, _ in FERNS:
        npz = save_npz(os.path.join(WORK, 'npz', f'{name}.npz'), **ferns[node])
        jobs.append({'out': os.path.join(WORK, 'sprites', f'{name}_side.png'), 'size': [CELL[0] * SUPER, CELL[1] * SUPER],
                     'meshes': [{'npz': npz, 'mat': {'kind': 'tex', 'image': colour, 'alpha': alpha}}],
                     'view': {'dir': [0, -0.25, -1], 'up': [0, 1, 0]}, 'frame': {'fit': 0.04}, 'background': None, 'samples': 24,
                     'anchors': {'root': [0.0, 0.0, 0.0]}})
    path = os.path.join(WORK, 'sprite_jobs.json')
    os.makedirs(WORK, exist_ok=True)
    json.dump(jobs, open(path, 'w'), indent=1)
    blender(path, force)


def stage_ferns(force=False):
    """The ferns' two mesh levels, collapsed from the source in Blender (work/cover/dec_<name>.npz)."""
    ferns = load_gltf('fern_02')
    jobs = []
    for name, node, targets in FERNS:
        m = ferns[node]
        src = save_npz(os.path.join(WORK, 'npz', f'{name}.npz'), **m)
        jobs.append({'decimate': src, 'targets': list(targets), 'out': os.path.join(WORK, f'dec_{name}.npz')})
    path = os.path.join(WORK, 'dec_jobs.json')
    json.dump(jobs, open(path, 'w'), indent=1)
    blender(path, force)


# ------------------------------------------------------------------------------------------------------------
# The atlas, the meshes, the listing
# ------------------------------------------------------------------------------------------------------------
def load_rgba(path):
    return np.asarray(Image.open(path).convert('RGBA'), np.float64) / 255


def premul_resize(rgba, size):
    """RGBA float (straight alpha) to `size` (w, h), filtered with premultiplied colour (no dark fringes)."""
    a = rgba[..., 3:4]
    pm = np.concatenate([rgba[..., :3] * a, a], -1)
    out = np.stack([np.asarray(Image.fromarray(pm[..., c].astype(np.float32), 'F').resize(size, Image.BOX), np.float64) for c in range(4)], -1)
    out[..., 3] = np.clip(out[..., 3], 0, 1)
    al = out[..., 3:4]
    out[..., :3] = np.where(al > 1e-4, out[..., :3] / np.maximum(al, 1e-4), 0)
    return np.clip(out, 0, 1)


def dilate(rgba):
    """Colour pushed into every clear texel from the nearest solid one (the mip levels then carry no fringe)."""
    solid = rgba[..., 3] >= 0.5
    if not solid.any():
        return rgba
    _, (iy, ix) = distance_transform_edt(~solid, return_indices=True)
    out = rgba.copy()
    fill = rgba[iy, ix, :3]
    keep = rgba[..., 3:4] > 0.02
    out[..., :3] = np.where(keep & ~solid[..., None], rgba[..., :3] * 0.5 + fill * 0.5, np.where(solid[..., None], rgba[..., :3], fill))
    return out


# A grass card is drawn as a TUFT, not as its blades. At the game's camera (the fighter is 9.5 m ahead of it, the screen
# 1170 px wide) a scanned blade - a centimetre across at CLUMP_SCALE - is narrower than a pixel from 7 m on, and a cut-out
# of sub-pixel blades is speckle, not grass. So the body of each clump is closed: where the blades stand thick (their
# coverage, blurred over `sigma` px [down, across], above `fill` [from, to] - more readily toward the root, by `root`,
# and `high` more of it asked at the card's top) the card is solid, in the blades' own colour averaged over the same reach and darkened by `shade` [at the
# root, at the top] (the inside of a tuft is in its own shade). Only the tips stay single blades, thickened by `tip` px.
MASS = dict(sigma=(2.2, 3.6), fill=(0.16, 0.34), high=0.26, root=1.1, shade=(0.62, 0.9), tip=0.75)


def mass(rgba, root_px):
    """One grass card's cell (straight alpha, float) with its clumps closed into tufts: see MASS."""
    a = rgba[..., 3]
    h, w = a.shape
    up = np.clip((h - root_px - np.arange(h)) / max(h - root_px, 1), 0, 1)[:, None]      # 0 at the root line, 1 at the top
    cover = gaussian_filter(a, MASS['sigma'], mode='constant')
    lo, hi = MASS['fill']
    lo, hi = lo + MASS['high'] * up, hi + MASS['high'] * 1.3 * up       # (a lone tall stem is not a body: more is asked higher up)
    t = np.clip((cover * (1 + MASS['root'] * (1 - up)) - lo) / (hi - lo), 0, 1)
    body = t * t * (3 - 2 * t)
    # the blades' colour over the same reach (premultiplied, so only blades count)
    pm = np.stack([gaussian_filter(rgba[..., c] * a, MASS['sigma'], mode='constant') for c in range(3)], -1)
    mean = pm / np.maximum(cover, 1e-4)[..., None]
    shade = MASS['shade'][0] + (MASS['shade'][1] - MASS['shade'][0]) * up
    tips = np.clip(gaussian_filter(a, MASS['tip'], mode='constant') * 2.2, 0, 1)
    thick = np.maximum(a, tips)
    out = np.empty_like(rgba)
    # a blade keeps its own colour over the body; the body shows between the blades
    k = np.clip(a, 0, 1)[..., None]
    blade = np.where(k > 0.02, rgba[..., :3], mean)
    out[..., :3] = np.clip(blade * k + mean * shade[..., None] * (1 - k), 0, 1)
    out[..., 3] = np.clip(np.maximum(thick, body), 0, 1)
    return out


# The cards' colour is the island's, not the scan's. The scans were lit in a studio and are half as bright as the
# ground they stand on in the game (their mean 52, 58, 22 against the grass ground's 100, 122, 64), so a meadow of them
# was a dark, saturated patch on a paler ground. Each card's solid texels are brought to the mean colour its kind asks
# for (sRGB; a little deeper than the ground under it: a tuft shades itself), every channel by one gain in linear
# light, so the blades' own variation is kept.
TONE = {'green': (90, 111, 52), 'lush': (80, 104, 46), 'sparse': (104, 116, 60), 'seed': (100, 114, 58), 'dry': (150, 128, 84),
        'fern': (70, 100, 40)}      # (the ferns, their cards and their fronds alike: a deeper green than the grass, not a black star on it)


def lin(c):
    c = np.asarray(c, np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(np.asarray(c, np.float64), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def toned(rgba, name, kind):
    """A card's colour brought to its kind's mean (TONE; a card's own name before its kind: lush_a is 'lush')."""
    want = TONE.get(name.split('_')[0], TONE.get(kind))
    solid = rgba[..., 3] >= 0.5
    if want is None or not solid.any():
        return rgba
    L = lin(rgba[..., :3])
    gain = lin(np.array(want) / 255.0) / np.maximum(L[solid].mean(0), 1e-5)
    out = rgba.copy()
    out[..., :3] = srgb(L * gain)
    return out


def vertex_normals(pos, tri):
    n = np.zeros_like(pos)
    f = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    for k in range(3):
        np.add.at(n, tri[:, k], f)
    return unit(n)


def write_glb(path, nodes):
    """nodes: [{'name', 'pos', 'nrm', 'col' (n,4 0..1), 'uv', 'tri', 'extras'}] -> a glTF binary the game's parseKit reads."""
    blob = bytearray()
    views, accessors, meshes, gl_nodes = [], [], [], []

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

    for n in nodes:
        pos = n['pos'].astype(np.float32)
        idx = n['tri'].astype(np.uint16).reshape(-1, 1)
        at = {'POSITION': accessor(pos, 5126, 'VEC3', 34962, bounds=True), 'NORMAL': accessor(unit(n['nrm']).astype(np.float32), 5126, 'VEC3', 34962),
              'COLOR_0': accessor(np.clip(np.round(n['col'] * 255), 0, 255).astype(np.uint8), 5121, 'VEC4', 34962, normalized=True),
              'TEXCOORD_0': accessor(n['uv'].astype(np.float32), 5126, 'VEC2', 34962)}
        meshes.append({'name': n['name'], 'primitives': [{'attributes': at, 'indices': accessor(idx, 5123, 'SCALAR', 34963), 'material': 0, 'mode': 4}]})
        node = {'name': n['name'], 'mesh': len(meshes) - 1}
        if n.get('extras'):
            node['extras'] = n['extras']
        gl_nodes.append(node)
    while len(blob) % 4:
        blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'tools/envassets/cover_kit.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(gl_nodes)))}],
           'nodes': gl_nodes, 'meshes': meshes, 'materials': [{'name': 'cover', 'doubleSided': True, 'alphaMode': 'MASK'}], 'accessors': accessors,
           'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob))
    return total


def stage_pack():
    """cover.webp, cover.glb, cover.json from the drawn cards and the collapsed ferns."""
    W, H = ATLAS
    raw = np.zeros((H, W, 4))
    cards = []

    def put(name, kind, rgba, x, y, size_m, root):
        raw[y:y + CELL[1], x:x + CELL[0]] = rgba
        sol = rgba[..., 3] >= 0.5
        mean = (rgba[..., :3][sol].mean(0) if sol.any() else np.zeros(3))
        cards.append({'name': name, 'kind': kind, 'px': [x, y, CELL[0], CELL[1]], 'size': [round(size_m[0], 4), round(size_m[1], 4)], 'root': round(root, 4),
                      'cover': round(float(sol.mean()), 4), 'mean': [round(float(v), 4) for v in mean]})

    for i, card in enumerate(GRASS_CARDS):
        rgba = toned(mass(premul_resize(load_rgba(os.path.join(WORK, 'sprites', f'{card[0]}.png')), CELL), ROOT_PX), card[0], card[1])
        put(card[0], card[1], rgba, (i % 4) * CELL[0], (i // 4) * CELL[1], CARD_M, ROOT_PX / CELL[1])
    fern_meta = {}
    for i, (name, node, _) in enumerate(FERNS):
        p = os.path.join(WORK, 'sprites', f'{name}_side.png')
        meta = json.load(open(p + '.json'))
        full = load_rgba(p)
        # the fitted window keeps the fern's own proportions: laid into the 2:1 cell, its metres per pixel kept
        mpp = meta['mpp']
        rgba = toned(premul_resize(full, CELL), 'fern', 'fern')
        wm, hm = full.shape[1] * mpp, full.shape[0] * mpp
        put(f'{name}_side', 'fern', rgba, i * CELL[0], 2 * CELL[1], (wm, hm), 1.0 - meta['anchors']['root'][1] / full.shape[0])
        fern_meta[name] = {'card': len(cards) - 1}
    colour, alpha = fern_maps()
    fr = np.concatenate([np.asarray(Image.open(colour).convert('RGB').resize(FROND, Image.LANCZOS), np.float64) / 255,
                         np.asarray(Image.open(alpha).convert('L').resize(FROND, Image.LANCZOS), np.float64)[..., None] / 255], -1)
    fr = toned(fr, 'fern', 'fern')
    fx, fy = FROND_AT
    raw[fy:fy + FROND[1], fx:fx + FROND[0]] = fr
    img = np.zeros_like(raw)
    # (each cell bled by itself: a card's colour never reaches the next card's cell)
    for c in cards:
        x, y, w, h = c['px']
        img[y:y + h, x:x + w] = dilate(raw[y:y + h, x:x + w])
    img[fy:fy + FROND[1], fx:fx + FROND[0]] = dilate(fr)
    os.makedirs(KITS, exist_ok=True)
    Image.fromarray(np.clip(np.round(img * 255), 0, 255).astype(np.uint8), 'RGBA').save(os.path.join(KITS, 'cover.webp'), 'WEBP', quality=90, alpha_quality=100, exact=True, method=6)
    # the ferns' meshes: their uv into the atlas's frond picture; colour: white, alpha: how far the wind moves the vertex
    nodes, ferns = [], []
    for name, node, targets in FERNS:
        d = dict(np.load(os.path.join(WORK, f'dec_{name}.npz')))
        lods = []
        size = None
        for li in range(len(targets)):
            pos, uv, tri = d[f'pos{li}'].astype(np.float64), d[f'uv{li}'].astype(np.float64), d[f'tri{li}'].astype(np.int64)
            if size is None:
                size = [float(np.abs(pos[:, [0, 2]]).max() * 2), float(pos[:, 1].max())]
            uv2 = np.stack([(fx + uv[:, 0] * FROND[0]) / W, (fy + uv[:, 1] * FROND[1]) / H], 1)
            # the fronds' own normals are bent toward the sky: a fern is lit as the ground it covers, never black underneath
            nrm = unit(vertex_normals(pos, tri) * 0.35 + np.array([0.0, 1.0, 0.0]) + unit(np.stack([pos[:, 0], np.zeros(len(pos)), pos[:, 2]], 1)) * 0.45)
            reach = np.linalg.norm(pos[:, [0, 2]], axis=1) / max(size[0] / 2, 1e-6)
            col = np.concatenate([np.ones((len(pos), 3)), np.clip(reach * 0.8 + pos[:, 1:2].ravel() / max(size[1], 1e-6) * 0.2, 0, 1)[:, None]], 1)
            nodes.append({'name': f'{name}__lod{li}', 'pos': pos, 'nrm': nrm, 'col': col, 'uv': uv2, 'tri': tri})
            lods.append(int(len(tri)))
        ferns.append({'name': name, 'source': f'polyhaven:fern_02/{node}', 'triangles': lods, 'size': [round(size[0], 3), round(size[1], 3)], 'card': fern_meta[name]['card']})
    glb = write_glb(os.path.join(KITS, 'cover.glb'), nodes)
    listing = {'atlas': list(ATLAS), 'clumpScale': CLUMP_SCALE, 'cards': cards, 'ferns': ferns,
               'sources': ['polyhaven:grass_medium_01', 'polyhaven:grass_medium_02', 'polyhaven:fern_02']}
    json.dump(listing, open(os.path.join(KITS, 'cover.json'), 'w'), indent=1)
    print(f'cover.webp {os.path.getsize(os.path.join(KITS, "cover.webp")) / 1024:.0f} KB, cover.glb {glb / 1024:.0f} KB; '
          f'{len(cards)} cards, ferns {[(f["name"], f["triangles"]) for f in ferns]}', flush=True)


def stage_preview():
    """The atlas over grey, for a look (work/cover/atlas.jpg)."""
    im = np.asarray(Image.open(os.path.join(KITS, 'cover.webp')).convert('RGBA'), np.float64) / 255
    bg = np.full_like(im[..., :3], 0.42)
    a = (im[..., 3:4] >= 0.5).astype(np.float64)
    Image.fromarray(np.round((im[..., :3] * a + bg * (1 - a)) * 255).astype(np.uint8)).save(os.path.join(WORK, 'atlas.jpg'), quality=90)
    print('preview', os.path.join(WORK, 'atlas.jpg'))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    force = '--force' in sys.argv
    stages = args or ['sprites', 'ferns', 'pack', 'preview']
    if 'sprites' in stages:
        stage_sprites(force)
    if 'ferns' in stages:
        stage_ferns(force)
    if 'pack' in stages:
        stage_pack()
    if 'preview' in stages:
        stage_preview()


if __name__ == '__main__':
    main()
