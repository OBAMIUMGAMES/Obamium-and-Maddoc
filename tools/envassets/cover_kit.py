"""
THE GROUND COVER KIT (the geology overhaul: design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md, "Grass" and "Ferns"): the grass
tufts and the ferns that src/js/world/groundCover.js lays over the island's ground.

    python3 -I tools/envassets/cover_kit.py [sprites] [ferns] [pack] [preview]     (no stage named: all of them)

Sources: Quaternius' Stylized Nature MegaKit (CC0; tools/envassets/cache/megakit, never into git): its grasses (common,
wide, wispy, wheat), its clover and its two ferns, as modelled and painted. (To 0.47.0 they were Poly Haven scans; the
owner: "in the quaternius pack there should be grass, find it and put it in grassy areas in the same color as the ground".)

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

A clump stands as high as its card asks (30-46 cm): the pack's are drawn waist high to its trees. The cards carry only
light and shade that matter: the game gives each tuft the hue of the ground it grows from (src/js/world/groundCover.js).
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
CLUMP_SCALE = 1.0                         # (kept for cover.json's readers)
SEED = 4101
MK = os.path.join(CACHE, 'megakit')

# the grass cards: name, kind, the pack's clumps to choose from, how many stand on the card, how high they are (m), how far
# across the card they stand (m, half width)
CS, CT, WS, WT, SS, ST, WH, CL = ('Grass_Common_Short', 'Grass_Common_Tall', 'Grass_Wide_Short', 'Grass_Wide_Tall', 'Grass_Wispy_Short',
                                  'Grass_Wispy_Tall', 'Grass_Wheat', 'Clover_1')
GRASS_CARDS = [
    ('meadow_a', 'green', [CS, CS, WS, CS], 5, (0.26, 0.36), 0.36),
    ('meadow_b', 'green', [CS, WS, SS, CS], 5, (0.25, 0.37), 0.36),
    ('lush_a', 'green', [CT, WT, CT, CS], 6, (0.34, 0.45), 0.36),
    ('lush_b', 'green', [WT, CT, WS, CT], 6, (0.32, 0.44), 0.36),
    ('seed_a', 'green', [ST, CS, ST, CS], 5, (0.30, 0.45), 0.36),
    ('sparse_a', 'green', [CS, CL, SS], 3, (0.18, 0.30), 0.30),
    ('dry_a', 'dry', [WH, ST, CS], 4, (0.28, 0.44), 0.36),
    ('dry_b', 'dry', [CS, WH, SS, CS], 5, (0.24, 0.40), 0.36),
]
FERNS = [('fern_a', 'Fern_1', (288, 110)), ('fern_b', 'Fern_2', (180, 90))]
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


def load_mk(name):
    """One of the pack's models as one mesh, its foot at 0: {pos, nrm, uv, tri} (metres, +Y up; uv v down)."""
    import stylized_flora as SF
    parts = [dict(pos=v[0].astype(np.float64), nrm=unit(v[1]), uv=v[2].astype(np.float64), tri=v[4].astype(np.int64)) for v in SF.load_source(name).values()]
    m = merged(parts)
    m['pos'] = m['pos'] - np.array([0.0, max(m['pos'][:, 1].min(), -0.1), 0.0])
    return m


def picture(name):
    """One of the pack's pictures split for the renderer: its colour, and its cut (the pack cuts at 0.2, the game at 0.5)."""
    colour, alpha = os.path.join(WORK, f'{name}_c.png'), os.path.join(WORK, f'{name}_a.png')
    os.makedirs(WORK, exist_ok=True)
    im = np.asarray(Image.open(os.path.join(MK, f'{name}.png')).convert('RGBA'))
    Image.fromarray(dilate_rgb(im)).save(colour)
    Image.fromarray(np.clip(im[..., 3].astype(np.float32) * 2.5, 0, 255).astype(np.uint8)).save(alpha)
    return colour, alpha


def dilate_rgb(im):
    solid = im[..., 3] >= 50
    _, (iy, ix) = distance_transform_edt(~solid, return_indices=True)
    return im[iy, ix, :3]


def merged(parts):
    off, pos, nrm, uv, tri = 0, [], [], [], []
    for p in parts:
        pos.append(p['pos']); nrm.append(p['nrm']); uv.append(p['uv']); tri.append(p['tri'] + off)
        off += len(p['pos'])
    return dict(pos=np.vstack(pos), nrm=np.vstack(nrm), uv=np.vstack(uv), tri=np.vstack(tri))


def rot_y(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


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
    """The clumps of one grass card, stood along its width: [(picture, mesh)] (metres; the card looks along -z)."""
    name, kind, pool, count, high, half = card
    out = []
    xs = np.linspace(-half, half, count) + rng.uniform(-0.03, 0.03, count)
    for i, x in enumerate(xs):
        m = sources[pool[i % len(pool)]]
        s = rng.uniform(*high) * (0.8 + 0.2 * (1 - abs(x) / half)) / m['pos'][:, 1].max()      # (a little lower toward the card's ends)
        R = rot_y(rng.uniform(0, 2 * np.pi))
        pos = (m['pos'] * s) @ R.T
        pos[:, 0] = np.clip(pos[:, 0] + x, -0.495, 0.495)
        pos[:, 2] += rng.uniform(-0.07, 0.07)
        out.append(('Leaves' if pool[i % len(pool)] == CL else 'Grass', dict(pos=pos, nrm=m['nrm'] @ R.T, uv=m['uv'], tri=m['tri'])))
    return out


def stage_sprites(force=False):
    """Draw the grass cards and the ferns' side views (work/cover/sprites/*.png)."""
    rng = np.random.default_rng(SEED)
    sources = {k: load_mk(k) for k in (CS, CT, WS, WT, SS, ST, WH, CL)}
    maps = {k: picture(k) for k in ('Grass', 'Leaves')}
    tex = lambda k: {'kind': 'tex', 'image': maps[k][0], 'alpha': maps[k][1]}
    jobs = []
    frame = {'centre': [0.0, CARD_M[1] / 2 - ROOT_PX / CELL[1] * CARD_M[1], 0.0], 'width': CARD_M[0], 'height': CARD_M[1]}
    for card in GRASS_CARDS:
        name = card[0]
        by = {}
        for k, m in tuft(card, sources, rng):
            by.setdefault(k, []).append(m)
        meshes = [{'npz': save_npz(os.path.join(WORK, 'npz', f'{name}_{k}.npz'), **merged(ms)), 'mat': tex(k)} for k, ms in sorted(by.items())]
        jobs.append({'out': os.path.join(WORK, 'sprites', f'{name}.png'), 'size': [CELL[0] * SUPER, CELL[1] * SUPER], 'meshes': meshes,
                     'view': {'dir': [0, 0, -1], 'up': [0, 1, 0]}, 'frame': frame, 'background': None, 'samples': 24})
    for name, node, _ in FERNS:
        npz = save_npz(os.path.join(WORK, 'npz', f'{name}.npz'), **fern_mesh(node))
        jobs.append({'out': os.path.join(WORK, 'sprites', f'{name}_side.png'), 'size': [CELL[0] * SUPER, CELL[1] * SUPER],
                     'meshes': [{'npz': npz, 'mat': tex('Leaves')}],
                     'view': {'dir': [0, -0.25, -1], 'up': [0, 1, 0]}, 'frame': {'fit': 0.04}, 'background': None, 'samples': 24,
                     'anchors': {'root': [0.0, 0.0, 0.0]}})
    path = os.path.join(WORK, 'sprite_jobs.json')
    os.makedirs(WORK, exist_ok=True)
    json.dump(jobs, open(path, 'w'), indent=1)
    blender(path, force)


def fern_mesh(node):
    """A fern of the pack at the island's size (a metre across at scale 1)."""
    m = load_mk(node)
    k = 1.0 / max(np.ptp(m['pos'][:, 0]), np.ptp(m['pos'][:, 2]))
    return dict(m, pos=m['pos'] * k)


def stage_ferns(force=False):
    """The ferns' two mesh levels, collapsed from the source in Blender (work/cover/dec_<name>.npz)."""
    jobs = []
    for name, node, targets in FERNS:
        m = fern_mesh(node)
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


# Each card's solid texels are brought to one mean (sRGB), every channel by one gain in linear light, so the painted
# light and dark is kept: the game reads a card's brightness against that mean and takes its hue from the ground.
TONE = {'green': (90, 111, 52), 'dry': (124, 105, 70), 'fern': (70, 100, 40)}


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
        rgba = toned(premul_resize(load_rgba(os.path.join(WORK, 'sprites', f'{card[0]}.png')), CELL), card[0], card[1])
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
    colour, alpha = picture('Leaves')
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
        ferns.append({'name': name, 'source': f'megakit:{node}', 'triangles': lods, 'size': [round(size[0], 3), round(size[1], 3)], 'card': fern_meta[name]['card']})
    glb = write_glb(os.path.join(KITS, 'cover.glb'), nodes)
    listing = {'atlas': list(ATLAS), 'clumpScale': CLUMP_SCALE, 'cards': cards, 'ferns': ferns,
               'sources': [f'megakit:{k}' for k in (CS, CT, WS, WT, SS, ST, WH, CL, 'Fern_1', 'Fern_2')]}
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
