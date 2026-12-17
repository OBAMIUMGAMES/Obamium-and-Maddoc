#!/usr/bin/env python3
"""Compose foliage-clump cards from real leaf scans (Poly Haven, CC0).

Input : tools/reborn/assets_src/polyhaven/_leaf/<asset>/<asset>_leaves_{diff,alpha}_1k.jpg
Output: native-godot/game/reborn/textures/foliage_<species>.png  (RGBA, 1024x1024 = 2x2 clumps of 512)
        and a contact sheet for review.

Why: a single scanned leaf is 10-25 cm; a canopy card is 1-4 m. Stretching one leaf over a card reads as a giant leaf.
Each clump here is a twig or frond spray: many real leaves (cut out by their alpha), rotated and scaled to the leaf's true size
relative to the card, with per-leaf tone variation and depth shading. Deterministic (seeded).
Usage: python3 make_leaf_clumps.py [outdir]
"""
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'assets_src', 'polyhaven', '_leaf')
OUT = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else os.path.join(HERE, '..', '..', '..', 'native-godot', 'game', 'reborn', 'textures')
T = 512  # one clump

# species: asset, leaf length as a fraction of the clump width, leaf count range, arrangement
SPECIES = {
    'palmate': dict(asset='pachira_aquatica_01', name='pachira_aquatica_01_leaves', leaf=0.30, n=(6, 9), mode='twig', min_area=9000, min_dim=330),
    'ovate':   dict(asset='island_tree_02', name='island_tree_02_leaves', leaf=0.20, n=(18, 26), mode='twig', min_area=6000),
    'pinnate': dict(asset='jacaranda_tree', name='jacaranda_tree_leaves', leaf=0.60, n=(5, 7), mode='fronds', min_area=3000, min_dim=400),
}


def load(sp):
    d = os.path.join(SRC, sp['asset'])
    rgb = np.asarray(Image.open(os.path.join(d, sp['name'] + '_diff_1k.jpg')).convert('RGB'))
    a = np.asarray(Image.open(os.path.join(d, sp['name'] + '_alpha_1k.jpg')).convert('L'))
    return rgb, a


def cutouts(rgb, a, min_area, min_dim=0):
    """Connected leaf pieces as RGBA crops; the alpha is eroded a pixel and the colour bled outward to remove dark fringes."""
    m = a > 128
    m = ndi.binary_opening(m, iterations=1)
    lab, n = ndi.label(m)
    out = []
    for i, sl in enumerate(ndi.find_objects(lab), 1):
        if sl is None:
            continue
        reg = lab[sl] == i
        if reg.sum() < min_area:
            continue
        h, w = reg.shape
        if reg.sum() / float(h * w) > 0.86:        # calibration chips and rulers in the scans are solid rectangles
            continue
        if min(h, w) < min_dim * 0.8 and min_dim > 0:
            continue
        if max(h, w) < min_dim:
            continue
        if h > 0.97 * a.shape[0] or w > 0.97 * a.shape[1]:
            continue
        rr = ndi.binary_erosion(reg, iterations=1)
        c = rgb[sl].astype(np.float32).copy()
        idx = ndi.distance_transform_edt(~rr, return_distances=False, return_indices=True)
        c = c[idx[0], idx[1]]
        al = ndi.gaussian_filter(rr.astype(np.float32), 0.7)
        rgba = np.dstack([c, al * 255.0]).astype(np.uint8)
        out.append(Image.fromarray(rgba, 'RGBA'))
    return out


def tone(img, k, hue):
    a = np.asarray(img).astype(np.float32)
    rgb = a[..., :3] * k
    rgb[..., 0] *= 1.0 + 0.10 * hue
    rgb[..., 2] *= 1.0 - 0.12 * hue
    a[..., :3] = np.clip(rgb, 0, 255)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def clump(leaves, sp, rng):
    canvas = Image.new('RGBA', (T, T), (0, 0, 0, 0))
    n = rng.randint(*sp['n'])
    L = sp['leaf'] * T
    items = []
    if sp['mode'] == 'twig':
        # several twigs fan out from the lower middle; leaves alternate along each, tips pointing away from the twig
        nt = 4
        for ti in range(nt):
            ang0 = (ti - (nt - 1) / 2) * 0.55 + rng.uniform(-0.2, 0.2) if hasattr(rng, 'uniform') else 0
            for k in range(n):
                t = k / max(n - 1, 1)
                cx = T * (0.5 + 0.44 * math.sin(ang0 * (0.4 + t)) * (0.25 + t)) + rng.uniform(-14, 14)
                cy = T * (0.94 - 0.86 * t * (1.0 - 0.18 * abs(ang0))) + rng.uniform(-14, 14)
                side = 1 if rng.random() < 0.5 else -1
                theta = math.radians(-90 + side * rng.uniform(25, 85) + math.degrees(ang0) * 0.4 + rng.uniform(-15, 15))
                size = L * rng.uniform(0.75, 1.15) * (1.0 - 0.3 * t)
                items.append((cx, cy, theta, size, t))
    else:
        # fronds radiate from one point (a pinnate frond is the whole card)
        for k in range(n):
            theta = math.radians(-90 + (k - (n - 1) / 2) * rng.uniform(32, 46) + rng.uniform(-8, 8))
            items.append((T * 0.5 + rng.uniform(-10, 10), T * 0.95, theta, L * rng.uniform(0.7, 1.0), k / max(n - 1, 1)))
    items.sort(key=lambda it: it[4])
    for cx, cy, theta, size, t in items:
        im = rng.choice(leaves)
        # the scanned leaf is drawn with its long axis along +Y (stalk at the bottom); find that by the bounding box
        w, h = im.size
        if w > h * 1.25:
            im = im.rotate(90, expand=True)
            w, h = im.size
        s = size / max(w, h)
        im2 = im.resize((max(2, int(w * s)), max(2, int(h * s))), Image.LANCZOS)
        im2 = tone(im2, rng.uniform(0.70, 1.02) * (0.84 + 0.3 * t), rng.uniform(-0.6, 1.0))
        # rotate so the leaf points along theta: image up (-Y) is angle -90 deg
        rot = im2.rotate(-(math.degrees(theta) + 90), expand=True, resample=Image.BICUBIC)
        # anchor: the stalk end (image bottom centre) at (cx, cy)
        bx = cx - rot.width / 2 + (size * 0.5) * math.cos(theta)
        by = cy - rot.height / 2 + (size * 0.5) * math.sin(theta)
        canvas.alpha_composite(rot, (int(bx), int(by))) if 0 <= bx < T and 0 <= by < T else canvas.paste(rot, (int(bx), int(by)), rot)
    return canvas


def frond_cell(pinnae, rng, kind):
    """One 512 cell holding ONE long leaf pointing up the cell (stalk at the bottom centre), for strip cards.

    kind 'fern': a tree-fern frond - a curved rachis with jacaranda bipinnate leaves set as its pinnae, longest near the
    base third and shrinking to the tip, alternating sides (Cyathea fronds are bi/tripinnate, 2-4 m).
    kind 'broad': one paddle leaf (a pachira leaflet stretched along the cell) for banana / heliconia / ginger understory.
    """
    canvas = Image.new('RGBA', (T, T), (0, 0, 0, 0))
    if kind == 'broad':
        # one single leaflet: the most elongated of the larger pieces (a whole palmate leaf would read as a hand)
        cand = [l for l in pinnae if 2.0 <= max(l.size) / max(1, min(l.size)) <= 3.3] or pinnae
        im = rng.choice(sorted(cand, key=lambda l: -l.size[0] * l.size[1])[:3])
        w, h = im.size
        if w > h:
            im = im.rotate(90, expand=True)
            w, h = im.size
        im = im.resize((int(T * 0.38), int(T * 0.98)), Image.LANCZOS)
        im = tone(im, rng.uniform(0.62, 0.72), rng.uniform(-1.0, -0.7))
        g = np.asarray(im).astype(np.float32)
        g[..., 0] *= 0.78                       # the scan is a sun-yellowed leaf: pull it toward a shaded understory green
        im = Image.fromarray(np.clip(g, 0, 255).astype(np.uint8), 'RGBA')
        # torn lamina: banana-family leaves split between the veins, so cut a few thin wedges in from the edge
        a = np.asarray(im).astype(np.float32)
        hh, ww = a.shape[:2]
        for _ in range(rng.randint(3, 6)):
            y0 = rng.uniform(0.15, 0.85) * hh
            side = rng.choice((-1, 1))
            depth = rng.uniform(0.25, 0.45) * ww
            for x in range(ww):
                d = (x if side < 0 else ww - 1 - x)
                if d > depth:
                    continue
                yy = int(y0 - (depth - d) * 0.35)
                if 0 <= yy < hh:
                    a[max(yy - 1, 0):yy + 2, x, 3] = 0
        im = Image.fromarray(a.astype(np.uint8), 'RGBA')
        canvas.alpha_composite(im, ((T - im.width) // 2, T - im.height))
        return canvas
    n = 24
    from PIL import ImageDraw
    dr = ImageDraw.Draw(canvas)
    bend = rng.uniform(-0.05, 0.05)
    pts = [(T * (0.5 + bend * (k / n) ** 2 * 2), T * (0.99 - 0.97 * k / n)) for k in range(n + 1)]
    items = []
    for k in range(1, n):
        t = k / n
        length = T * 0.5 * (1.0 - t) ** 0.6 * (0.55 + 0.45 * min(1.0, t * 3.0))
        for side in (-1, 1):
            for dup in range(2):                     # two overlapping pieces per pinna so the frond reads as a solid blade
                theta = math.radians(-90 + side * rng.uniform(55, 80) * (1.0 - 0.25 * t))
                items.append((pts[k][0], pts[k][1] + side * 4 + dup * 6, theta, length * rng.uniform(0.8, 1.05), t))
    for cx, cy, theta, size, t in items:
        im = rng.choice(pinnae)
        w, h = im.size
        if w > h * 1.25:
            im = im.rotate(90, expand=True)
            w, h = im.size
        s = size / max(w, h)
        im2 = im.resize((max(2, int(w * s)), max(2, int(h * s))), Image.LANCZOS)
        im2 = tone(im2, rng.uniform(0.62, 0.85) * (0.86 + 0.2 * t), rng.uniform(-0.6, 0.2))
        rot = im2.rotate(-(math.degrees(theta) + 90), expand=True, resample=Image.BICUBIC)
        bx = cx - rot.width / 2 + (size * 0.5) * math.cos(theta)
        by = cy - rot.height / 2 + (size * 0.5) * math.sin(theta)
        canvas.paste(rot, (int(bx), int(by)), rot)
    # the rachis: a dark brown stalk drawn over the pinnae bases
    dr.line(pts, fill=(58, 44, 26, 255), width=5)
    return canvas


def frond_atlas():
    """foliage_frond.png: cells 0,1 tree-fern fronds, cells 2,3 broad paddle leaves (gen_rainforest.py strip cards)."""
    import random
    r = random.Random(20261218)
    sp = SPECIES['pinnate']
    rgb, a = load(sp)
    pinnae = cutouts(rgb, a, sp['min_area'], sp.get('min_dim', 0))
    sp2 = dict(asset='island_tree_01', name='island_tree_01_leaves')   # single elongated leaves (CC0 Poly Haven island_tree_01)
    rgb2, a2 = load(sp2)
    broad = cutouts(rgb2, a2, 2000)
    atlas = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    for k in range(4):
        c = frond_cell(pinnae if k < 2 else broad, r, 'fern' if k < 2 else 'broad')
        atlas.paste(c, ((k % 2) * T, (k // 2) * T))
    arr = np.asarray(atlas).astype(np.float32)
    alpha = arr[..., 3] > 8
    idx = ndi.distance_transform_edt(~alpha, return_distances=False, return_indices=True)
    arr[..., :3] = arr[idx[0], idx[1], :3]
    Image.fromarray(arr.astype(np.uint8), 'RGBA').save(os.path.join(OUT, 'foliage_frond.png'))
    bg = Image.new('RGB', (1024, 1024), (50, 70, 100))
    bg.paste(atlas, (0, 0), atlas)
    bg.resize((512, 512)).save(os.path.join(HERE, '..', '..', '..', 'production', 'qa', 'evidence', 'reborn', 'contact-sheets', 'foliage_frond.png'))


def main():
    os.makedirs(OUT, exist_ok=True)
    if '--frond' in sys.argv:
        frond_atlas()
        return
    sheet = Image.new('RGB', (1024 * len(SPECIES), 1024), (50, 70, 100))
    for si, (key, sp) in enumerate(SPECIES.items()):
        rgb, a = load(sp)
        leaves = cutouts(rgb, a, sp['min_area'], sp.get('min_dim', 0))
        print(key, 'leaf pieces', len(leaves), [l.size for l in leaves][:8])
        rng = np.random.RandomState(1000 + si)
        import random
        r = random.Random(20261217 + si)
        atlas = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
        for k in range(4):
            c = clump(leaves, sp, r)
            atlas.paste(c, ((k % 2) * T, (k // 2) * T))
        # bleed colour into transparent texels so mipmaps and filtering never pull in black
        arr = np.asarray(atlas).astype(np.float32)
        alpha = arr[..., 3] > 8
        idx = ndi.distance_transform_edt(~alpha, return_distances=False, return_indices=True)
        arr[..., :3] = arr[idx[0], idx[1], :3]
        Image.fromarray(arr.astype(np.uint8), 'RGBA').save(os.path.join(OUT, f'foliage_{key}.png'))
        bg = Image.new('RGB', (1024, 1024), (50, 70, 100))
        bg.paste(atlas, (0, 0), atlas)
        sheet.paste(bg, (si * 1024, 0))
    sheet.resize((sheet.width // 2, sheet.height // 2)).save(os.path.join(HERE, '..', '..', '..', 'production', 'qa', 'evidence', 'reborn', 'contact-sheets', 'foliage_clumps.png'))
    print('done')


if __name__ == '__main__':
    main()
