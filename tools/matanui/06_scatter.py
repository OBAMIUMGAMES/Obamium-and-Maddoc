"""
Step 6: what stands on the ground (reads out/terrain.npz, out/surface.npz).

    python3 tools/matanui/06_scatter.py
        -> assets/world/matanui/props.bin   every tree, rock and large plant of the island (the format: PROPS, below)
        -> out/props.json                   what the ids in it mean (step 3 copies it into island.json)
        -> out/props.npz                    `canopy`: how much of the sky the trees close, 0..1 per height sample
                                            (step 3 darkens the ground's far-view colour and its light under them)
        -> out/props-preview.png

Run after step 2, before steps 4 and 3.

What grows and lies where follows the world bible, section 6.2 (the kit by region) and its "keep out" lists:
charred trunks and nothing alive on Ta-Wahi's lava field; bamboo and Harakeke in Ga-Wahi, jungle only in patches
inland; bare sand and rock in Po-Wahi; in Le-Wahi giant buttressed trees over a middle storey; snow-laden
conifers only in Ko-Wahi's sheltered low ground; bare rock on Onu-Wahi's surface. Rocks are every region's own
stone. Things stand in clumps, not in an even scatter; the natural ways, the village grounds, the water and the
lava are kept clear.

Small ground cover (grass, ferns, reeds) is not placed here: the game grows it around the viewer from the ground
material (src/js/world/props.js).
"""
import json
import os
import zlib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from importlib import import_module

import world as W
import layout as L
import fields as F

MATERIALS = import_module('02_surface').MATERIALS
ID = {name: i for i, name, _ in MATERIALS}

# ------------------------------------------------------------------------------------------------------------
# PROPS  (src/js/world/props.js reads this; change both or neither)
#
#   props.bin   little-endian
#     0   4   'MNPR'
#     4   2   version (1)
#     6   2   cell size, metres (CELL_M)
#     8   2   cells across (x)      10  2   cells down (z)
#     12  4   number of instances
#     16      cells across x cells down x uint16: instances per cell, row by row from the north-west
#     then    the instances, cell after cell, 8 bytes each:
#               uint16 x, uint16 z   position: world metre = grid origin (x0, z0) + value x POS_STEP
#               uint8  model         index into props.json `models`
#               uint8  scale         size = model.scale[0] + (model.scale[1] - model.scale[0]) x value / 255
#               uint8  yaw           turn about the vertical = value / 256 of a full turn
#               uint8  look          low 4 bits: shade (darker .. lighter); high 4 bits: for rocks, the ground
#                                    material whose stone it is made of; for plants, a hue variant
#   The height is not stored: an instance stands on the ground under it.
# ------------------------------------------------------------------------------------------------------------
CELL_M = 64
POS_STEP = 0.08                      # (uint16 x this: 5.2 km)
SEED = 2001
K, V = W.GROW, W.RISE                # the island's growth since its first build (world.py): lengths of geography, heights

# model: (kit file, model name in it, class, size range (a factor on the kit model), radius of the ground it
# keeps to itself at size 1, collider (radius at size 1; 0: none), crown radius at size 1 (0: closes no sky))
MODELS = [
    ('rocks', 'boulder_a', 'rock', (0.55, 2.3), 1.2, 0.85, 0),
    ('rocks', 'boulder_b', 'rock', (0.55, 2.3), 1.2, 0.85, 0),
    ('rocks', 'boulder_c', 'rock', (0.55, 2.0), 1.4, 1.0, 0),
    ('rocks', 'slab_a', 'rock', (0.7, 1.8), 2.0, 1.3, 0),
    ('rocks', 'spire_a', 'rock', (0.7, 1.6), 3.2, 1.9, 0),
    ('rocks', 'spire_b', 'rock', (0.7, 1.5), 3.6, 2.2, 0),
    ('rocks', 'columns_a', 'rock', (0.8, 1.5), 2.6, 1.8, 0),
    ('rocks', 'ice_a', 'rock', (0.7, 1.9), 1.6, 1.1, 0),
    ('rocks', 'ice_b', 'rock', (0.7, 1.7), 2.0, 1.3, 0),
    ('ta', 'charred_a', 'tree', (0.8, 1.35), 1.2, 0.34, 0),
    ('ta', 'charred_b', 'tree', (0.8, 1.35), 1.2, 0.38, 0),
    ('ta', 'charred_log', 'rock', (0.8, 1.3), 1.8, 0.0, 0),
    ('ta', 'charred_stump', 'rock', (0.8, 1.4), 0.9, 0.45, 0),
    # (owner's targets: Le-Wahi's giants 25-50 m, ordinary tropical trees 8-20 m; the kit models stand 36.2, 26.2,
    #  14.1, 11.6 and 9.8 m at size 1: giants 25.3-50.0 m and 25.2-41.9 m, trees 8.0-20.0 m and 8.0-18.6 m,
    #  palms 8.0-15.7 m)
    ('le', 'giant_a', 'tree', (0.70, 1.38), 4.5, 1.9, 11.0),
    ('le', 'giant_b', 'tree', (0.96, 1.6), 4.5, 2.1, 12.0),
    ('le', 'tree_a', 'tree', (0.57, 1.42), 2.2, 0.42, 4.6),
    ('le', 'tree_b', 'tree', (0.69, 1.6), 2.2, 0.38, 4.0),
    ('le', 'palm_a', 'tree', (0.82, 1.6), 1.6, 0.3, 2.6),
    ('ga', 'bamboo_a', 'tree', (0.8, 1.4), 1.3, 0.75, 1.6),
    ('ga', 'harakeke_a', 'plant', (0.75, 1.4), 1.1, 0.0, 0),
    ('ko', 'conifer_a', 'tree', (0.75, 1.35), 1.9, 0.36, 2.0),
    ('ko', 'conifer_b', 'tree', (0.75, 1.3), 1.7, 0.32, 1.7),
]
MODEL = {m[1]: i for i, m in enumerate(MODELS)}
# what a closed canopy of each looks like from above, far away (sRGB): its kit's far crown in the sun. The ground's
# far-view colour takes it under the trees, so that a forest beyond the last drawn tree is still a forest.
CROWN_RGB = {'giant_a': (33, 84, 16), 'giant_b': (33, 84, 16), 'tree_a': (35, 88, 17), 'tree_b': (54, 106, 24), 'palm_a': (56, 108, 26),
             'bamboo_a': (72, 120, 38), 'conifer_a': (196, 208, 220), 'conifer_b': (196, 208, 220)}

# which ground a rock is made of, by the material it lies on (its stone is one of the ground's own textures)
STONE_OF = {'basalt': 'basalt', 'ash': 'basalt', 'lava_crust': 'basalt', 'sand_dune': 'sandstone', 'sandstone': 'sandstone',
            'earth_dry': 'rock_brown', 'rock_brown': 'rock_brown', 'gravel': 'rock_brown', 'mud': 'rock_brown',
            'jungle_floor': 'rock_brown', 'snow': 'rock_alpine', 'ice': 'rock_alpine', 'rock_alpine': 'rock_alpine',
            'grass': 'cliff_tan', 'cliff_tan': 'cliff_tan', 'sand_beach': None, 'paving': 'basalt'}


def seed_of(name):
    return zlib.crc32(name.encode()) % 100000


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    S = np.load(f'{W.OUT}/surface.npz')
    h, land, sd = T['h'].astype(np.float64), T['land'], T['sd'].astype(np.float64)
    w = {r: T[f'w_{r}'].astype(np.float64) for r in L.REGION_ORDER}
    mat = S['mat']
    slope = np.tan(np.radians(S['slope'].astype(np.float64)))          # rise over run
    d_water, d_lava = S['d_water'].astype(np.float64), S['d_lava'].astype(np.float64)
    route_d, pad = T['route_d'].astype(np.float64), T['pad'].astype(np.float64)
    gx, gz = W.grid_xz()

    on = lambda *names: np.isin(mat, [ID[n] for n in names])
    # (stands and glades are a body's scale: as large on a larger island, only more of them)
    clump = lambda seed, wl, lo=0.38, hi=0.62: F.smoothstep(lo, hi, F.fbm(seed, wl, 3, grow=False) * 0.5 + 0.5)
    off_route = lambda m: F.smoothstep(m * 0.6, m * 1.4, route_d)
    dry = land & ~T['water_mask'] & ~T['lava_mask'] & (d_lava > 5)
    # the grounds things are kept off: the villages' own (they are built in a later step), the Quarry's yard,
    # Ta-Koro's rock and the lake's rim
    Q = L.QUARRY
    clear = (pad < 0.3) & (F.dist_point(*Q['at']) > W.mu(Q['r_mu']) * 1.35) & (T['lake_d'] > 30)
    for S_ in L.SITES.values():
        clear &= F.dist_point(*S_['at']) > S_.get('clear', max(S_['size']) * 0.56)      # (`clear`: a village in the trees lets the forest come up to its decks)
    # ... and whatever is built, where step 9 has laid it out: nothing grows in a gateway or on a walkway's end
    if os.path.exists(f'{W.OUT}/structures.json'):
        gxw, gzw = W.grid_xz()
        for site in json.load(open(f'{W.OUT}/structures.json'))['sites']:
            for k in site.get('keep', []):
                clear &= np.hypot(gxw - k['x'], gzw - k['z']) > k['r']
            if site.get('cave') == 'deep':
                continue                                              # (what stands in a cavern keeps nothing off the ground over it)
            for o in site['obstacles']:
                clear &= np.hypot(gxw - o['x'], gzw - o['z']) > (o['r'] if o['shape'] == 'circle' else np.hypot(o['hx'], o['hz'])) + 6.0
            for d in site['decks']:
                if d.get('under'):
                    continue                                          # (nor does a tunnel)
                for q in d.get('points', []):
                    clear &= np.hypot(gxw - q['x'], gzw - q['z']) > d['width'] / 2 + 9.0
    free = dry & clear

    dens = {}
    # ---- rocks: each region's own stone, thick under the faces they fell from, thin on open ground ----
    faces = F.blur((slope > 0.8).astype(float), 9)
    open_dunes = on('sand_dune') & (slope < 0.3)
    stony = w['po'] * 0.07 + w['onu'] * 0.2 + w['ta'] * 0.15 + w['ko'] * 0.07 + w['ga'] * 0.035 + w['le'] * 0.04
    rocks = (stony * clump(601, 45, 0.3, 0.7) + 0.55 * faces * clump(602, 28, 0.25, 0.6)) * (slope < 0.95) * off_route(4.0) * free
    rocks = rocks * np.where(open_dunes, 0.25, 1.0) * ~on('ice') * (sd > 1.5)
    dens['boulder'] = (4.6, rocks)
    dens['slab'] = (8.5, (w['po'] * 0.06 + w['onu'] * 0.08 + w['ta'] * 0.09 + w['ko'] * 0.03) * clump(603, 60) * (slope < 0.5) * off_route(5.0) * free * ~open_dunes * (sd > 6))
    crags = (w['po'] * 0.5 * ~open_dunes + w['onu'] * 0.4 + w['ta'] * 0.2 * (d_lava > 14)) * clump(604, 130, 0.42, 0.62)
    dens['spire'] = (17.0, crags * (slope < 0.45) * off_route(13.0) * free * (sd > 30))
    dens['columns'] = (11.0, w['ta'] * 0.4 * F.smoothstep(70, 14, d_lava) * (d_lava > 8) * clump(605, 40, 0.3, 0.6) * (slope < 0.6) * off_route(8.0) * free)
    dens['ice'] = (6.0, (on('ice') * 0.5 * clump(606, 40, 0.25, 0.55) + w['ko'] * 0.05) * (slope < 0.8) * off_route(5.0) * free * (h > 4))

    # ---- Ta-Wahi: the Charred Forest, and burnt snags scattered over the old flows ----
    cf = next(m for m in L.LANDMARKS if m['id'] == 'charred_forest')
    forest = F.smoothstep(165 * K, 95 * K, F.dist_point(*cf['at']) + F.fbm(631, 70, 2) * 40 * K) * F.smoothstep(0.35, 0.6, w['ta'])
    burnt = (forest * 0.8 * clump(632, 26, 0.15, 0.5) + w['ta'] * 0.018 * ~on('lava_crust')) * (d_lava > 9) * (slope < 0.6) * off_route(5.0) * free * (sd > 10)
    dens['charred'] = (5.6, burnt)
    dens['charred_litter'] = (8.0, forest * 0.3 * (d_lava > 7) * (slope < 0.5) * off_route(4.0) * free)

    # ---- Le-Wahi: giants over a middle storey; palms on the low shores; the jungle's patches in Ga-Wahi ----
    floor = on('jungle_floor', 'mud', 'grass')
    le = F.smoothstep(0.3, 0.65, w['le'])
    dens['giant'] = (15.0, le * on('jungle_floor', 'mud') * 0.7 * clump(611, 95, 0.25, 0.58) * (slope < 0.5) * off_route(9.0) * free * (sd > 26))
    patches = F.smoothstep(0.56, 0.7, F.fbm(613, 150, 3) * 0.5 + 0.5) * F.smoothstep(60, 150, sd)                     # the jungle's patches inland in Ga-Wahi
    kini = F.smoothstep(0.25, 0.5, w['le']) * 0                                          # (Kini-Nui's own edge comes with its site)
    jungle = (le * 0.9 * clump(612, 46, 0.14, 0.48) + w['ga'] * patches * 0.7 + kini) * floor * (slope < 0.62) * off_route(6.0) * free * (sd > 14)
    dens['tree'] = (8.0, jungle)                 # (their crowns are 6 to 14 m across: the canopy stays closed at this spacing)
    dens['palm'] = (6.5, le * (0.26 * F.smoothstep(75, 22, sd) + 0.05 * clump(614, 60, 0.6, 0.75)) * on('sand_beach', 'jungle_floor', 'mud') * (slope < 0.4) * off_route(4.5) * free * (sd > 7))

    # ---- Ga-Wahi: bamboo in stands near the water, Harakeke on the upper beach and over the plains ----
    near_water = F.smoothstep(130, 30, np.minimum(d_water, np.maximum(sd, 0)))
    dens['bamboo'] = (3.1, w['ga'] * 0.85 * clump(621, 55, 0.6, 0.7) * near_water * on('grass', 'jungle_floor') * (slope < 0.4) * off_route(4.0) * free * (sd > 9))
    flax = w['ga'] * (0.4 * F.smoothstep(7, 15, sd) * F.smoothstep(85, 40, sd) + 0.05) + w['le'] * 0.025 + 0.006
    dens['harakeke'] = (2.9, flax * clump(622, 24, 0.35, 0.6) * on('grass', 'sand_beach', 'jungle_floor') * (slope < 0.45) * off_route(2.6) * free * (h > 1.2))

    # ---- Ko-Wahi: snow-laden conifers where the ground is sheltered and low; none on the high slopes ----
    ko_koro = F.dist_point(*L.SITES['ko_koro']['at'])
    shelter = F.smoothstep(330 * K, 110 * K, ko_koro) * 0.6 + F.smoothstep(120 * V, 70 * V, h) * 0.14 * clump(641, 70, 0.45, 0.65)
    dens['conifer'] = (6.2, F.smoothstep(0.4, 0.7, w['ko']) * shelter * on('snow') * (slope < 0.55) * (h < 210) * off_route(6.0) * free * (sd > 12))

    # ---- placing: the largest first; each keeps its own ground ----
    taken = Image.new('L', (int((W.X1 - W.X0) / 0.5) + 1, int((W.Z1 - W.Z0) / 0.5) + 1), 0)      # 0.5 m raster of kept ground
    draw = ImageDraw.Draw(taken)
    order = [('giant', ['giant_a', 'giant_b']), ('spire', ['spire_a', 'spire_b']), ('columns', ['columns_a']), ('tree', ['tree_a', 'tree_b']),
             ('conifer', ['conifer_a', 'conifer_b']), ('palm', ['palm_a']), ('charred', ['charred_a', 'charred_b']), ('bamboo', ['bamboo_a']),
             ('slab', ['slab_a']), ('ice', ['ice_a', 'ice_b']), ('boulder', ['boulder_a', 'boulder_b', 'boulder_c']),
             ('charred_litter', ['charred_log', 'charred_stump']), ('harakeke', ['harakeke_a'])]
    rows, counts = [], {}
    for name, models in order:
        spacing, d = dens[name]
        nx, nz = int((W.X1 - W.X0) / spacing), int((W.Z1 - W.Z0) / spacing)
        ii, kk = np.meshgrid(np.arange(nx), np.arange(nz))
        # everything about a candidate is drawn for its own place on the grid, whether or not it is kept: a change
        # to the land in one valley does not reshuffle the trees of another
        r = np.random.default_rng(SEED + seed_of(name))
        x = (W.X0 + (ii + r.uniform(0.12, 0.88, ii.shape)) * spacing).ravel()
        z = (W.Z0 + (kk + r.uniform(0.12, 0.88, kk.shape)) * spacing).ravel()
        dice, pick = r.random(len(x)), r.integers(0, len(models), len(x))
        size_all = r.random(len(x)) ** 1.5                                             # more small ones than large
        yaw_all, shade_all, hue_all = r.integers(0, 256, len(x)), r.integers(0, 16, len(x)), r.integers(0, 16, len(x))
        p = F.sample(np.clip(d, 0, 1).astype(np.float32), x, z)
        occ = np.asarray(taken)
        ok = (dice < p) & (occ[np.clip(((z - W.Z0) / 0.5).astype(int), 0, occ.shape[0] - 1), np.clip(((x - W.X0) / 0.5).astype(int), 0, occ.shape[1] - 1)] == 0)
        x, z = x[ok], z[ok]
        n = len(x)
        model = np.array([MODEL[m] for m in models])[pick[ok]]
        size, yaw, shade = size_all[ok], yaw_all[ok], shade_all[ok]
        if MODELS[MODEL[models[0]]][2] == 'rock' and name not in ('charred_litter',):
            i, k = np.clip(np.round((x - W.X0) / W.CELL).astype(int), 0, W.NX - 1), np.clip(np.round((z - W.Z0) / W.CELL).astype(int), 0, W.NZ - 1)
            here = mat[k, i]
            stone = np.zeros(n, int)
            for j in range(n):
                s = STONE_OF[MATERIALS[here[j]][1]]
                if s is None or MATERIALS[here[j]][1] == 'grass':                      # beach sand, grass: the stone of the region around it
                    best = max(L.REGION_ORDER, key=lambda r: w[r][k[j], i[j]])
                    s = {'ta': 'basalt', 'po': 'sandstone', 'onu': 'rock_brown', 'ko': 'rock_alpine', 'ga': 'cliff_tan', 'le': 'rock_brown'}[best]
                stone[j] = ID['ice'] if name == 'ice' else ID[s]
            hue = stone
        else:
            hue = hue_all[ok]
        for j in range(n):
            lo, hi = MODELS[model[j]][3]
            r = MODELS[model[j]][4] * (lo + (hi - lo) * size[j])
            cx, cz = (x[j] - W.X0) / 0.5, (z[j] - W.Z0) / 0.5
            draw.ellipse([cx - r / 0.5, cz - r / 0.5, cx + r / 0.5, cz + r / 0.5], fill=255)
        rows.append(np.stack([x, z, model, np.round(size * 255), yaw, shade + hue * 16], 1))
        counts[name] = n
    P = np.concatenate(rows)
    print('placed', len(P), counts)

    # ---- the canopy: how much of the sky the trees close ----
    crown = Image.new('L', (W.NX, W.NZ), 0)
    tint = Image.new('RGB', (W.NX, W.NZ), (0, 0, 0))
    cd, td = ImageDraw.Draw(crown), ImageDraw.Draw(tint)
    for x, z, m, s, _, _ in P[np.argsort(-P[:, 2], kind='stable')]:                    # (the giants last: theirs is the top storey)
        cr = MODELS[int(m)][6]
        if cr:
            lo, hi = MODELS[int(m)][3]
            r = cr * (lo + (hi - lo) * s / 255) / W.CELL
            ci, ck = (x - W.X0) / W.CELL, (z - W.Z0) / W.CELL
            cd.ellipse([ci - r, ck - r, ci + r, ck + r], fill=255)
            td.ellipse([ci - r, ck - r, ci + r, ck + r], fill=CROWN_RGB[MODELS[int(m)][1]])
    cover = ndi.gaussian_filter(np.asarray(crown).astype(np.float32) / 255.0, 1.6)
    canopy = np.clip(cover * 1.15, 0, 1)
    # the canopy's colour: the crowns' own, spread to where the cover thins out
    canopy_rgb = np.dstack([ndi.gaussian_filter(np.asarray(tint)[..., c].astype(np.float32), 1.6) for c in range(3)]) / np.maximum(cover, 1e-3)[..., None]
    np.savez_compressed(f'{W.OUT}/props.npz', canopy=canopy, canopy_rgb=np.clip(canopy_rgb, 0, 255).astype(np.uint8))

    # ---- the file ----
    cols, rws = int(np.ceil((W.X1 - W.X0) / CELL_M)), int(np.ceil((W.Z1 - W.Z0) / CELL_M))
    cell = (np.floor((P[:, 1] - W.Z0) / CELL_M) * cols + np.floor((P[:, 0] - W.X0) / CELL_M)).astype(int)
    P = P[np.lexsort((P[:, 2], cell))]
    cell = np.sort(cell, kind='stable')
    per_cell = np.bincount(cell, minlength=cols * rws).astype('<u2')
    rec = np.zeros(len(P), dtype=[('x', '<u2'), ('z', '<u2'), ('model', 'u1'), ('scale', 'u1'), ('yaw', 'u1'), ('look', 'u1')])
    rec['x'] = np.clip(np.round((P[:, 0] - W.X0) / POS_STEP), 0, 65535)
    rec['z'] = np.clip(np.round((P[:, 1] - W.Z0) / POS_STEP), 0, 65535)
    rec['model'], rec['scale'], rec['yaw'], rec['look'] = P[:, 2], P[:, 3], P[:, 4], P[:, 5]
    head = b'MNPR' + np.array([1, CELL_M, cols, rws], '<u2').tobytes() + np.array([len(P)], '<u4').tobytes()
    out = f'{W.ASSETS}/matanui/props.bin'
    open(out, 'wb').write(head + per_cell.tobytes() + rec.tobytes())
    meta = {'cell': CELL_M, 'step': POS_STEP, 'count': int(len(P)), 'most': int(per_cell.max()),
            'models': [{'kit': k, 'name': n, 'class': c, 'scale': list(sc), 'collider': col, 'crown': cr} for k, n, c, sc, _, col, cr in MODELS]}
    json.dump(meta, open(f'{W.OUT}/props.json', 'w'), separators=(',', ':'))
    print(f'  props.bin {len(head) + per_cell.nbytes + rec.nbytes} bytes; busiest cell {per_cell.max()} instances; canopy over {100 * (canopy[land] > 0.5).mean():.1f}% of the land')

    # ---- preview: the relief with every instance as a dot of its kind ----
    rgb = (np.dstack([S['macro']]).astype(float) * (0.5 + 0.6 * F.hillshade(h, 315, 42, 1.4)[..., None])).clip(0, 255).astype(np.uint8)
    rgb[~land] = [28, 62, 104]
    im = Image.fromarray(rgb).resize((W.NX * 2, W.NZ * 2), Image.BILINEAR)
    dr = ImageDraw.Draw(im)
    colour = {'rock': (235, 235, 235), 'tree': (20, 60, 16), 'plant': (120, 220, 60)}
    special = {'charred_a': (0, 0, 0), 'charred_b': (0, 0, 0), 'conifer_a': (30, 80, 90), 'conifer_b': (30, 80, 90), 'giant_a': (255, 220, 0), 'giant_b': (255, 220, 0),
               'bamboo_a': (190, 255, 120), 'palm_a': (255, 140, 0)}
    for x, z, m, s, _, _ in P:
        k, n, c = MODELS[int(m)][:3]
        px, pz = (x - W.X0) / W.CELL * 2, (z - W.Z0) / W.CELL * 2
        r = 2.2 if n.startswith('giant') or n.startswith('spire') else 1.2
        dr.ellipse([px - r, pz - r, px + r, pz + r], fill=special.get(n, colour[c]))
    im.save(f'{W.OUT}/props-preview.png')


if __name__ == '__main__':
    main()
