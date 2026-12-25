"""
Step 6: what stands on the ground (reads out/terrain.npz, out/surface.npz).

    python3 tools/matanui/06_scatter.py
        -> assets/world/matanui/props.bin   every tree, rock and large plant of the island (the format: PROPS, below)
        -> out/props.json                   what the ids in it mean (step 3 copies it into island.json)
        -> out/props.npz                    `canopy`: how much of the sky the trees close, 0..1 per height sample
                                            (step 3 darkens the ground's far-view colour and its light under them)
        -> out/props-preview.png

Run after step 2, before steps 4 and 3.

What grows and lies where follows the world bible, section 6.2 (the kit by region) and its "keep out" lists, and
the environment overhaul (design/mata-nui/reference/ENV_OVERHAUL_SPEC.txt, sections 9-11; the flora kit,
tools/envassets/flora_kit.py): burnt dead trees and little alive on Ta-Wahi's lava field; small trees on Ga-Wahi's beaches,
tall grass and long bushes, ferns and broad leaves by its fresh water, the jungle only in patches inland; quiver trees and
dry scrub, sparse, in Po-Wahi; Le-Wahi's rainforest in storeys - six giant buttressed trees standing out of a
high canopy of tall clear-trunked trees, bushes, ferns, broad leaves and moss under them in clumps, fallen logs,
young trees where the canopy opens, irregular glades of grass left open, and its ways kept clear for a body and the
camera behind it (the corrective pass); mature spruces under snow in Ko-Wahi's sheltered snowy ground, firs on its
foothills' bare ground and spruces where the foothills are snowy; scrub on Onu-Wahi's surface; old jungle round
Kini-Nui's valley, whose floor stays open. Rocks are every region's own stone.

Things stand in clumps at several scales (stands, glades, a clump of ferns), never in an even scatter: each layer is
a jittered grid of candidates kept by a density field (region, ground, slope, moisture, the natural ways kept
clear, the villages' grounds, what is built), and the plants' candidates are the centres of clumps whose members
fall about them. Everything about a candidate is drawn for its own place, whether or not it stands, so that a
change in one valley does not reshuffle another; nothing stands on the ground another keeps to itself.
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
#               uint8  look          low 4 bits: shade (darker .. lighter); high 4 bits: for rocks, the stone it
#                                    is made of (an index into STONES: a ground material); for plants, a hue variant
#   The height is not stored: an instance stands on the ground under it.
# ------------------------------------------------------------------------------------------------------------
CELL_M = 64
COVER_STEP = 2                       # height samples to a cell of the ground cover's masks, each way (cover.bin: 6 m)
POS_STEP = 0.08                      # (uint16 x this: 5.2 km)
SEED = 2001
K, V = W.GROW, W.RISE                # the island's growth since its first build (world.py): lengths of geography, heights

# the flora kit's own numbers (tools/envassets/flora_kit.py writes them): each model's crown and trunk radius and the
# colour of its crown far away (sRGB 0..1)
_FLORA_FACTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'envassets', 'out-flora.json')
FLORA = json.load(open(_FLORA_FACTS))['models'] if os.path.exists(_FLORA_FACTS) else {}


# the scanned rocks' own numbers (tools/envassets/scan_rocks.py writes them): each model's size, foot and collider
_ROCK_FACTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'world', 'kits', 'rockdetail.json')
ROCKS = json.load(open(_ROCK_FACTS))['models'] if os.path.exists(_ROCK_FACTS) else {}
_ROCK_KIT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'world', 'kits', 'scan_rocks.glb')


def scan(name, scale, keep=None, collider=None):
    """A scanned rock: the ground it keeps (radius at size 1) is most of its foot unless given, its collider the kit's
    (a large one is solid by its outline instead: `HULLS`)."""
    f = ROCKS.get(name, {})
    k = round(f.get('footRadius', 1.0) * 0.8, 2) if keep is None else keep
    col = round(f.get('collider', 0.5), 2) if collider is None else collider
    return ('scan_rocks', name, 'rock', scale, k, col, 0)


def kit_lod0(path, names):
    """Each named model's finest level, read from the kit itself (a .glb: one mesh per node, `<name>__lod0`): (its points
    - x, y, z at size 1 - and what each is, the kit's `_ROOT`: 0 the rock as scanned, up to 1 along the bend into its
    roots, 2 the closure behind the scan; all 0 in a kit without it. tools/envassets/scan_rocks.py, "the roots")."""
    if not names or not os.path.exists(path):
        return {}
    import struct
    b = open(path, 'rb').read()
    jl = struct.unpack_from('<I', b, 12)[0]
    doc = json.loads(b[20:20 + jl])
    binary = 20 + jl + 8
    out = {}

    def read(a, width):
        acc = doc['accessors'][a]
        view = doc['bufferViews'][acc['bufferView']]
        start = binary + view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        return np.frombuffer(b, '<f4', acc['count'] * width, start)

    for node in doc['nodes']:
        nm = node.get('name', '')
        if not nm.endswith('__lod0') or nm[:-6] not in names or 'mesh' not in node:
            continue
        pts, roots = [], []
        for prim in doc['meshes'][node['mesh']]['primitives']:
            pts.append(read(prim['attributes']['POSITION'], 3).reshape(-1, 3))
            roots.append(read(prim['attributes']['_ROOT'], 1) if '_ROOT' in prim['attributes'] else np.zeros(len(pts[-1]), np.float32))
        out[nm[:-6]] = (np.concatenate(pts), np.concatenate(roots))
    return out


# What of a rooted rock is meant to be seen, and what is not (the kit's `_ROOT`): its scan and the start of the bend
# (under SEEN) stand over the ground; from DEEP on (and the closure) it is root, and lies in the ground.
SEEN, DEEP = 0.6, 0.8


def kit_hulls(path, names, low=2.5, most=14, reach=None):
    """The convex outline (x, z at size 1, counter-clockwise) of each named model's finest level where a body meets it:
    the vertices of what is seen of it (not its roots) up to `low` m (or half its height, if lower) - with `reach`
    ({name: m}), only those within that distance of its axis (a spruce's lowest boughs sweep out over the ground at
    the height of its root flare, and are not what it stands on) - in at most `most` corners."""
    out = {}
    for nm, (P, R) in kit_lod0(path, names).items():
        P = P[R < SEEN] if (R < SEEN).any() else P       # (what is seen of it: its roots reach on under the ground, behind and below)
        top = P[:, 1].max()
        P = P[P[:, 1] <= min(low, top * 0.5)]
        if reach and nm in reach:
            P = P[np.hypot(P[:, 0], P[:, 2]) <= reach[nm]]
        Q = P[:, [0, 2]]
        Q = np.unique(np.round(Q, 2), axis=0)
        if len(Q) < 3:
            continue
        # (monotone chain)
        Q = Q[np.lexsort((Q[:, 1], Q[:, 0]))]
        cross = lambda o, a, c: (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0])
        lower, upper = [], []
        for q in Q:
            while len(lower) >= 2 and cross(lower[-2], lower[-1], q) <= 0:
                lower.pop()
            lower.append(tuple(q))
        for q in Q[::-1]:
            while len(upper) >= 2 and cross(upper[-2], upper[-1], q) <= 0:
                upper.pop()
            upper.append(tuple(q))
        hull = lower[:-1] + upper[:-1]
        # (at most 14 corners: the least important dropped one by one - the smallest triangle with its neighbours)
        while len(hull) > most:
            areas = [abs(cross(hull[i - 1], hull[i], hull[(i + 1) % len(hull)])) for i in range(len(hull))]
            hull.pop(int(np.argmin(areas)))
        out[nm] = [[round(float(x), 2), round(float(z), 2)] for x, z in hull]
    return out


def flora(name, cls, scale, keep, collider=None, crown=None):
    """A flora kit model: its collider (radius at size 1) is its trunk's unless given, its crown radius the kit's."""
    f = FLORA.get(name, {})
    col = round(f.get('trunkRadius', 0.0) * 1.15, 2) if collider is None else collider
    cr = round(f.get('crownRadius', 0.0), 2) if crown is None else crown
    return ('flora', name, cls, scale, keep, col, cr)


# a canopy tree's collider (at size 1): its trunk, and the thick foot of the low fins about it
RAIN_COLLIDER = lambda name: round(FLORA.get(name, {}).get('trunkRadius', 0.5) * 1.15 + 0.3, 2)


# model: (kit file, model name in it, class, size range (a factor on the kit model), radius of the ground it
# keeps to itself at size 1, collider (radius at size 1; 0: none), crown radius at size 1 (0: closes no sky)).
# The small plants (class 'plant') come LAST: a cell's instances are written by model, so they are its tail, which
# the game does not read where nothing so small is drawn (src/js/world/propsData.js parseProps `smallFrom`).
MODELS = [
    # ---- the environment overhaul's scanned rocks (tools/envassets/scan_rocks.py; spec sections 4, 10): the island's
    # boulders, slabs and shore shelves (its cliffs are step 1b's: 01b_cliffs.py). Po-Wahi's spires, Ta-Wahi's columns and Ko-Wahi's ice stay the island's own ----
    scan('boulder_namaqua_a', (0.6, 2.4)), scan('boulder_namaqua_b', (0.6, 2.0)), scan('boulder_namaqua_c', (0.6, 1.8)),
    scan('boulder_namaqua_d', (0.9, 3.2)),
    scan('boulder_coast_a', (0.35, 1.1)), scan('boulder_coast_b', (0.3, 0.9)), scan('boulder_coast_c', (0.5, 1.6)),
    scan('shelf_coast_a', (0.45, 0.9)), scan('shelf_coast_b', (0.45, 0.9)), scan('shelf_coast_c', (0.4, 0.75)),
    # (the coast's sea stacks and small arches: tools/envassets/coast_formations.py, the Kini-Nui / Telescope correction pass)
    scan('stack_coast_a', (0.8, 1.25)), scan('stack_coast_b', (0.8, 1.2)), scan('arch_coast_a', (0.85, 1.15)),
    scan('basalt_moon_a', (14.0, 34.0)), scan('basalt_moon_b', (14.0, 34.0)),             # (scanned at a few centimetres)
    scan('stump_a', (0.8, 1.5)), scan('stump_b', (0.8, 1.5)),                             # (the pack's dead trees' feet: stylized_rocks.py)
    *[scan(f'moss_rock_{c}', (0.6, 2.1)) for c in 'acdefghijkl' if f'moss_rock_{c}' in ROCKS or not ROCKS],
    ('rocks', 'spire_a', 'rock', (0.7, 1.6), 3.2, 1.9, 0),
    ('rocks', 'spire_b', 'rock', (0.7, 1.5), 3.6, 2.2, 0),
    ('rocks', 'columns_a', 'rock', (0.8, 1.5), 2.6, 1.8, 0),
    ('rocks', 'ice_a', 'rock', (0.7, 1.9), 1.6, 1.1, 0),
    ('rocks', 'ice_b', 'rock', (0.7, 1.7), 2.0, 1.3, 0),
    # ---- the environment overhaul's flora (tools/envassets/flora_kit.py) ----
    # Le-Wahi's giants, six configurations (spec section 10); the owner's target 25-50 m. Their collider is the trunk
    # and the root flare about it; the ground they keep, their buttress roots'
    flora('giant_a', 'tree', (0.80, 1.30), 6.5, 2.7),                 # 26.5-43.0 m
    flora('giant_b', 'tree', (0.75, 1.25), 6.5, 3.3),                 # 29.1-48.4 m
    flora('giant_c', 'tree', (0.70, 1.12), 7.0, 3.8),                 # 30.6-48.9 m
    flora('giant_d', 'tree', (0.88, 1.40), 6.5, 2.9),                 # 25.4-40.5 m
    flora('giant_e', 'tree', (0.60, 1.03), 7.0, 4.2),                 # 29.0-49.7 m
    flora('giant_f', 'tree', (0.72, 1.30), 6.5, 2.6),                 # 26.6-48.1 m
    # Le-Koro's carrying trees (tools/envassets/le_giants.py): planted by the village only (09_structures.py le_koro:
    # a site's `trees`), at their one size - its decks are lashed to their trunks at fixed heights
    flora('giant_lk_great', 'tree', (1.0, 1.0), 9.0, 4.0),            # 71 m: the spiral stair's column, 3.8 m round
    flora('giant_lk_tree_a', 'tree', (1.0, 1.0), 7.5, 3.0),           # 56 m
    flora('giant_lk_tree_b', 'tree', (1.0, 1.0), 7.0, 2.7),           # 53 m
    # the island's trees, young (4-8 m) to mature (8-20 m; the owner's target for ordinary tropical trees): one size
    # range each, of which each layer draws its own part (LAYERS `size`)
    flora('isle_tree_a', 'tree', (0.45, 1.9), 2.4),                   # 4.5-18.8 m
    flora('isle_tree_b', 'tree', (0.48, 1.6), 2.6),                   # 4.1-13.7 m (the widest crown)
    flora('isle_tree_c', 'tree', (0.50, 1.7), 2.6),                   # 4.1-14.1 m
    # (the charred trees, bamboo and harakeke of the older kits are gone: the owner keeps what the Quaternius pack holds -
    #  its dead trees burnt black stand on Ta-Wahi, its long bushes and tall grass by Ga-Wahi's water. The pack has no palm;
    #  the owner wants them on the beaches, and no ordinary tree there: these four are our own, in the pack's manner)
    flora('burnt_a', 'tree', (0.6, 1.25), 1.4),                       # 4.4-9.3 m
    flora('burnt_b', 'tree', (0.6, 1.25), 1.5),                       # 4.9-10.3 m
    flora('quiver_a', 'tree', (0.65, 1.3), 1.6),                      # Po-Wahi's: 4.2-8.5 m
    flora('quiver_b', 'tree', (0.7, 1.4), 1.8),                       # 3.5-7.0 m
    flora('palm_a', 'tree', (0.26, 1.05), 1.7),                       # the beaches': 3.1-12.5 m, young to old, leaning
    flora('palm_b', 'tree', (0.36, 1.25), 1.7),                       # the bowed one: 3.0-10.4 m
    flora('palm_c', 'tree', (0.32, 1.12), 1.8),                       # the stout upright one: 3.3-11.5 m
    flora('palm_d', 'tree', (0.36, 1.15), 2.0),                       # the twin: 3.5-11.2 m
    # Le-Wahi's canopy (the corrective pass, spec section 7): tall straight trunks bare to 11-17 m, their crowns a roof
    # well over a body's head, the giants standing out of it. Their collider is the trunk and the foot of its fins
    flora('rain_a', 'tree', (0.80, 1.08), 3.8, RAIN_COLLIDER('rain_a')),   # 20.5-27.6 m
    flora('rain_b', 'tree', (0.85, 1.20), 3.4, RAIN_COLLIDER('rain_b')),   # 18.3-25.8 m
    flora('rain_c', 'tree', (0.75, 1.00), 4.2, RAIN_COLLIDER('rain_c')),   # 21.5-28.6 m
    # Ko-Wahi's conifers (the corrective pass, spec section 6): mature spruces, snow on their branches, where the snow
    # lies; firs, the same build without snow, on the foothills' bare ground. Mature: 8-22 m
    flora('spruce_a', 'tree', (0.72, 1.05), 1.8),                     # 15.1-22.0 m
    flora('spruce_b', 'tree', (0.70, 1.15), 1.5),                     # 10.9-17.8 m
    flora('spruce_c', 'tree', (0.75, 1.20), 1.2),                     # 8.3-13.2 m
    flora('fir_a', 'tree', (0.65, 1.10), 1.7),                        # 11.1-18.7 m
    flora('fir_b', 'tree', (0.70, 1.15), 1.4),                        # 8.4-13.8 m
    flora('log_a', 'tree', (0.55, 0.95), 2.4, 0.0, 0.0),              # fallen trunks, knee high
    flora('log_b', 'tree', (0.5, 0.85), 2.8, 0.0, 0.0),
    # ---- the small plants: last ----
    flora('longbush_a', 'plant', (0.7, 1.35), 0.9, 0.0, 0.0),
    flora('reed_a', 'plant', (0.6, 1.15), 0.6, 0.0, 0.0),
    flora('shrub_a', 'plant', (0.7, 1.5), 0.8, 0.0, 0.0),
    flora('shrub_b', 'plant', (0.7, 1.4), 0.95, 0.0, 0.0),
    flora('shrub_c', 'plant', (0.7, 1.5), 0.75, 0.0, 0.0),
    flora('fern_a', 'plant', (0.8, 1.7), 0.5, 0.0, 0.0),
    flora('fern_b', 'plant', (0.8, 1.7), 0.45, 0.0, 0.0),
    flora('broadleaf_a', 'plant', (0.8, 1.6), 0.55, 0.0, 0.0),
    flora('grass_a', 'plant', (0.8, 1.5), 0.3, 0.0, 0.0),
    flora('grass_b', 'plant', (0.8, 1.6), 0.22, 0.0, 0.0),
    flora('grass_c', 'plant', (0.8, 1.5), 0.22, 0.0, 0.0),
    flora('moss_a', 'plant', (0.8, 1.8), 0.9, 0.0, 0.0),
]
MODEL = {m[1]: i for i, m in enumerate(MODELS)}
# every scanned rock rests on its foot's outline: an instance stands at the lowest ground under it (src/js/world/
# propsData.js propSeat), so on a slope its uphill side sinks in and its downhill edge meets the ground. (Until the
# corrective pass only those whose foot reached past 1.6 m did: the others stood at the ground at their axis, and on a
# slope 4,517 of the island's 9,025 hung their downhill bottoms over it - tests/unit/world/rock-integration.test.mjs.)
HULLS = kit_hulls(_ROCK_KIT, {m[1] for m in MODELS if m[0] == 'scan_rocks'})
# ... and so does every tree, log, shrub and fern, on the outline of its root flare (its trunk's foot, a log's length):
# standing at the ground at its axis, a tree on a slope hung the downhill side of its foot over the ground (a giant's
# 4 m flare 2 m clear of a 30-degree hillside); at the lowest ground under its foot it stands upright with its uphill
# roots in the hill. Never tilted to the slope: a tree grows plumb. (Grass and moss are too small to hang.)
_FLORA_KIT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'world', 'kits', 'flora.glb')
_FOOTED = {m[1] for m in MODELS if m[0] == 'flora' and not m[1].startswith(('grass', 'moss'))}
HULLS.update(kit_hulls(_FLORA_KIT, _FOOTED, low=0.5, most=8,
                       reach={n: FLORA[n]['trunkRadius'] * 2.5 + 0.3 for n in _FOOTED
                              if FLORA.get(n, {}).get('trunkRadius', 0) > 0 and not n.startswith('log')}))

# how finely each kind of prop's solid follows it up its sides (tools/matanui/solids.py fit_prop): the feet heights it is
# fitted at (m), how far the tiers it is gathered into may stand off each of them, how far its pieces may stand off
# what is drawn, and how high over its seat bodies stand beside it at most (m at size 1; None: up to its top). A
# boulder's flank changes at every step; a cliff, many pieces round, keeps a looser fit (its data and the obstacles a
# body is tested against); a shore shelf, low and few, is a boulder's fit on a cliff's scan; a giant's buttresses
# matter up to the highest ground beside one on the island (3.7 m at size 1, tools/matanui/collisionaudit.mjs
# --placed), never in its crown.
FIT = {'rock': (0.2, 0.12, None, None), 'cliff': (0.75, 0.25, 0.3, None), 'shelf': (0.3, 0.15, 0.3, None),
       'giant': (0.5, 0.2, 0.25, 4.5),
       # Le-Koro's carrying trees are walked beside at every storey (the spiral stair, the decks round their trunks): fitted
       # to over the highest one. Left at 4.5 m their root flare stood as a wall up to the crown, and shut the stair's foot.
       'carrier': (0.5, 0.15, 0.12, 40.0)}
FIT_OF = lambda name: ('carrier' if name.startswith('giant_lk_') else 'giant' if name.startswith('giant_') else 'cliff' if name.startswith(('stack_', 'arch_')) else
                       'shelf' if name.startswith('shelf_') else 'rock')


def fitted_parts():
    """The solid of each rock and giant tree (props.json `parts`, `tiers`): what its kit draws at a body's height cut
    into convex pieces (tools/matanui/solids.py fit_prop, the structures' own fitter) - a giant's buttress roots, a
    spire's foot, a stump - fitted at the middle of the sizes it is planted at, in tiers up its sides: the first
    (`parts`) stops a body's feet from below its seat up, each of `tiers` ([at, pieces]: from `at` m over its seat at
    size 1) the feet over that, where the slope it stands on has buried it to there. Any other model with a collider
    (a trunk, a small rock of another kit) stays a circle."""
    import hashlib
    import multiprocessing
    import solids
    # (the answer hangs only on the kits, the fitter and the sizes asked for: kept in the cache under their hash, so that
    #  planting the island again does not fit the same rocks again)
    jobs = []
    for kit, name, _, sc, _, col, _ in MODELS:
        if not col or not (kit in ('scan_rocks', 'rocks') or name.startswith('giant_')):
            continue
        jobs.append((f'{kit}/{name}', 1.0 if sc[0] <= 1 <= sc[1] else (sc[0] + sc[1]) / 2, *FIT[FIT_OF(name)]))
    here = os.path.dirname(os.path.abspath(__file__))
    key = hashlib.sha256(repr(jobs).encode() + open(solids.__file__, 'rb').read())
    for kit in sorted({j[0].split('/')[0] for j in jobs}):
        key.update(open(f'{here}/../../assets/world/kits/{kit}.glb', 'rb').read())
    kept = f'{here}/../.cache/fitted-{key.hexdigest()[:24]}.json'
    if os.path.exists(kept):
        return json.load(open(kept))
    with multiprocessing.get_context('fork').Pool(3) as pool:
        fits = pool.starmap(solids.fit_prop, jobs, chunksize=1)
    out = {}
    for job, tiers in zip(jobs, fits):
        if tiers:
            out[job[0].split('/')[1]] = [[round(float(at), 3), [[[round(float(x), 2), round(float(z), 2)] for x, z in H] for H in pieces]] for at, pieces in tiers]
    os.makedirs(os.path.dirname(kept), exist_ok=True)
    json.dump(out, open(kept, 'w'), separators=(',', ':'))
    return out


assert len(MODEL) == len(MODELS), 'a model name twice'
assert all(m[2] == 'plant' for m in MODELS[min(i for i, m in enumerate(MODELS) if m[2] == 'plant'):]), 'the plants must come last'
# what a closed canopy of each looks like from above, far away (sRGB): its kit's far crown in the sun. The ground's
# far-view colour takes it under the trees, so that a forest beyond the last drawn tree is still a forest.
CROWN_RGB = {**{k: tuple(int(round(c * 255)) for c in v['crownRGB']) for k, v in FLORA.items() if 'crownRGB' in v}}
assert all(m[1] in CROWN_RGB for m in MODELS if m[6]), 'a crowned model without its far colour'



# which ground a rock is made of, by the material it lies on (its stone is one of the ground's own textures)
STONE_OF = {'basalt': 'basalt', 'ash': 'basalt', 'lava_crust': 'basalt', 'sand_dune': 'sandstone', 'sandstone': 'sandstone',
            'earth_dry': 'cave_rock', 'rock_brown': 'rock_brown', 'gravel': 'rock_brown', 'mud': 'rock_brown',
            'jungle_floor': 'rock_brown', 'snow': 'rock_alpine', 'ice': 'rock_alpine', 'rock_alpine': 'rock_alpine',
            'grass': None, 'cliff_tan': 'cliff_tan', 'sand_beach': None, 'paving': 'basalt',
            # the environment overhaul's grounds (02_surface.py MATERIALS 17-31)
            'sand_wet': None, 'shore_rocks': None, 'forest_soil': 'rock_brown', 'mud_leaves': 'rock_brown',      # (a shore's rocks: its region's stone - Ta-Wahi's basalt, not Ga-Wahi's tan)
            'roots': 'rock_brown', 'moss': 'mossy_outcrop', 'snow_rock': 'rock_alpine', 'basalt_scree': 'basalt',
            'crust_cracked': 'basalt', 'scoria': 'basalt', 'canyon_strata': 'canyon_strata', 'desert_gravel': 'sandstone',
            'cave_rock': 'cave_rock', 'sediment': 'cave_rock', 'mossy_outcrop': 'mossy_outcrop',
            # the terrain overhaul's grounds (32-34): Mount Ihu's scree and alpine soil, Ta-Wahi's dark beach
            'scree': 'rock_alpine', 'alpine_soil': 'rock_alpine', 'sand_dark': 'basalt',
            # the geology overhaul's grounds (35-41): Ga-Wahi's grasses and bare earth (its region's stone, as grass),
            # grey cobbles, the upper beach, the jungle's leaf litter
            'grass_ground': None, 'grass_sparse': None, 'soil_trail': None, 'grass_rock': 'mossy_outcrop', 'gray_rocks': 'rock_alpine',
            'sand_coast': None, 'forest_leaves': 'rock_brown'}
# grounds of one kind (the geology overhaul split Ga-Wahi's grass, the jungle's floor, the beach and the banks into
# several): what a rule says of the first holds for the others (`on` below)
FAMILY = {'grass': ('grass_ground', 'grass_sparse', 'soil_trail', 'grass_rock'), 'jungle_floor': ('forest_leaves',), 'sand_beach': ('sand_coast',),
          'gravel': ('gray_rocks',)}
# a rock on ground without a stone of its own (grass, beach sand: None above) takes its region's: Ga-Wahi's is the
# moss-grown outcrop inland and the grey rock on its shores (the tan cliff stone was Po-Wahi's colour on Ga-Wahi's
# grass: the terrain overhaul, "no beige rock on Mount Ihu"); and on Mount Ihu's own mass every rock is its grey
# stone, whichever region's weight reaches up it
DESERT_STONE = ('sandstone', 'canyon_strata', 'cliff_tan')
REGION_STONE = {'ta': 'basalt', 'po': 'sandstone', 'onu': 'rock_brown', 'ko': 'rock_alpine', 'ga': 'mossy_outcrop', 'le': 'rock_brown'}
SHORE_STONE = {'ga': 'rock_alpine', 'le': 'rock_alpine'}
SHORE_GROUND = ('sand_beach', 'sand_wet', 'shore_rocks')
IHU_AT = (-266.4, -88.8)                 # its summit, world m (island.json's landmark)
IHU_STONE_M = 10.0                       # m of Mount Ihu's own rise (01_terrain `ihu`) from which its rocks are its grey stone


# the stones a rock can be made of: the look byte's high four bits are an index into this list (island.json
# `props.stones`), so no more than sixteen (the ground materials themselves number more than that)
STONES = ['basalt', 'sandstone', 'rock_brown', 'rock_alpine', 'cliff_tan', 'ice', 'canyon_strata', 'mossy_outcrop', 'cave_rock']
assert len(STONES) <= 16 and all(v is None or v in STONES for v in STONE_OF.values())


def seed_of(name):
    return zlib.crc32(name.encode()) % 100000


def hash01(seed, idx, salt):
    """Uniform numbers in [0, 1) from (seed, index, salt) alone (splitmix64): a clump member's draws, whatever else is drawn."""
    with np.errstate(over='ignore'):
        v = np.uint64(seed) * np.uint64(0x9E3779B97F4A7C15) + idx * np.uint64(0xBF58476D1CE4E5B9) + np.uint64(salt) * np.uint64(0x94D049BB133111EB)
        v = (v ^ (v >> np.uint64(30))) * np.uint64(0xBF58476D1CE4E5B9)
        v = (v ^ (v >> np.uint64(27))) * np.uint64(0x94D049BB133111EB)
        v = v ^ (v >> np.uint64(31))
    return (v >> np.uint64(11)).astype(np.float64) / float(1 << 53)


LANDMARKS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'landmarks.json')
HUG = ('fern_a', 'fern_b', 'broadleaf_a', 'moss_a')   # low plants kept off a landmark's solid only, not LM_CLEAR from it
LM_CLEAR, LM_SOLID = 2.0, 0.3        # m: props are kept this far from a landmark's solid; its top is solid this far over the ground


def landmark_tops():
    """The landmarks' walkable tops (data/landmarks.json, tools/landmarks/footprints.mjs): (x0, z0, cell, top) each,
    top in metres over the sea (NaN where the landmark has none)."""
    import base64
    if not os.path.exists(LANDMARKS):
        return []
    out = []
    for lm in json.load(open(LANDMARKS))['landmarks']:
        g = lm['grid']
        t = np.frombuffer(base64.b64decode(g['top']), '<i2').reshape(g['nz'], g['nx']).astype(np.float64)
        out.append((lm['id'], g['x0'], g['z0'], g['cell'], np.where(t == -32768, np.nan, t / 100.0)))
    return out


def near_walls():
    """Where the island's cliffs stand (01b_cliffs.py), over the grid: 1 on a wall's line, 0 elsewhere."""
    out, f = np.zeros(F.SHAPE), f'{W.OUT}/cliffs.json'
    for s in json.load(open(f)) if os.path.exists(f) else []:
        for p in s['pieces']:
            i, k = int(round((p['x'] - W.X0) / W.CELL)), int(round((p['z'] - W.Z0) / W.CELL))
            out[max(k - 1, 0):k + 2, max(i - 1, 0):i + 2] = 1.0
    return out


def scree():
    """The strip along each wall's foot where what falls from it lies, over the grid: 1 against the face, 0 past its reach (as wide as the wall is high, in proportion)."""
    gx, gz = W.grid_xz()
    out, f = np.zeros(F.SHAPE), f'{W.OUT}/cliffs.json'
    for s in json.load(open(f)) if os.path.exists(f) else []:
        for p in s['pieces']:
            k = p['m'].split('_')[0]
            if k not in ('high', 'great', 'low', 'basalt') or s['id'] == 'lake_of_fire':
                continue
            wide, high = ((26, 50) if k in ('high', 'great') else (12, 10))
            wide, reach = wide * p['s'], 3.0 + 0.16 * high * p['s']
            n = -np.sin(p['yaw']), -np.cos(p['yaw'])
            r = int((wide + reach) / W.CELL) + 3
            i, j = int((p['x'] - W.X0) / W.CELL), int((p['z'] - W.Z0) / W.CELL)
            at = np.s_[max(0, j - r):j + r, max(0, i - r):i + r]
            dx, dz = gx[at] - p['x'], gz[at] - p['z']
            a, b = dx * n[0] + dz * n[1], np.abs(-dx * n[1] + dz * n[0])
            out[at] = np.maximum(out[at], (b < wide / 2 + 2) * (a > -1.0) * F.smoothstep(reach + 2.0, 1.5, a))
    return out


def clear_cliffs(P):
    """Take the trees back from the cliffs (the owner: "trees should be further away from the cliff"): none whose crown would
    reach a wall's face or hang over its crest, no bush or reed against its foot, no loose rock run into its columns."""
    f = f'{W.OUT}/cliffs.json'
    if not os.path.exists(f) or not len(P):
        return P
    walls = [p for s in json.load(open(f)) for p in s['pieces'] if p['m'] not in ('talus', 'crag')]
    from scipy.spatial import cKDTree
    c = np.array([[p['x'], p['z']] for p in walls])
    nx, nz = -np.sin([p['yaw'] for p in walls]), -np.cos([p['yaw'] for p in walls])          # (out of the face)
    s = np.array([p['s'] for p in walls])
    near = cKDTree(c)
    drop, n = np.zeros(len(P), bool), {}
    for i in range(len(P)):
        m = MODELS[int(P[i, 2])]
        giant = m[1].startswith(('giant_', 'rain_'))
        if m[1].startswith('giant_lk_'):                                    # (Le-Koro's own, planted by the village)
            continue
        size = m[3][0] + (m[3][1] - m[3][0]) * float(P[i, 3]) / 255
        # (m kept clear before a face, and behind its crest)
        front, back = (13.0, 9.0) if giant else (9.0, 7.0) if m[2] == 'tree' else (2.5, 2.0) if m[2] == 'plant' else (0.6, 3.0)
        if m[2] == 'tree':
            front, back = max(front, min(m[6] * size * 0.9, 18.0) + 2.0), max(back, min(m[6] * size * 0.6, 12.0))
        for j in near.query_ball_point(P[i, :2], front + 12.0):
            dx, dz = P[i, 0] - c[j, 0], P[i, 1] - c[j, 1]
            out, along = dx * nx[j] + dz * nz[j], abs(dx * nz[j] - dz * nx[j])
            body = 6.6 * s[j]                                               # (the module's depth behind its line)
            if along < 6.0 * s[j] + front * 0.5 and -body - back < out < 1.5 * s[j] + front:
                drop[i] = True
                n[m[2]] = n.get(m[2], 0) + 1
                break
    print(f'  cliffs: {int(drop.sum())} props taken back from them {n}')
    return P[~drop]


def clear_sea_cliffs(P):
    """The same for the island's own sea cliffs (01_terrain: the ground itself stands up out of the water): no tree within
    its crown's half and a few metres of the face."""
    with np.load(f'{W.OUT}/terrain.npz') as T:
        h, sd = T['h'].astype(np.float64), T['sd']
    gz, gx = np.gradient(h, W.CELL)
    face = (np.hypot(gx, gz) > 0.95) & (sd > 0) & (sd < 36) & (h < 34)
    face = ndi.binary_opening(face, np.ones((2, 2), bool))                   # (a wall, not one steep sample)
    away = ndi.distance_transform_edt(~face) * W.CELL
    drop = np.zeros(len(P), bool)
    for i in range(len(P)):
        m = MODELS[int(P[i, 2])]
        if m[2] != 'tree':
            continue
        size = m[3][0] + (m[3][1] - m[3][0]) * float(P[i, 3]) / 255
        drop[i] = float(F.sample(away, P[i:i + 1, 0], P[i:i + 1, 1])[0]) < min(m[6] * size * 0.55, 11.0) + 3.0
    print(f'  sea cliffs: {int(drop.sum())} trees taken back from them')
    return P[~drop]


def clear_banks(P):
    """No tree with its foot in a river or a lake: one stands its trunk's width and a stride from the water's edge."""
    with np.load(f'{W.OUT}/terrain.npz') as T:
        away = ndi.distance_transform_edt(~T['water_mask']) * W.CELL
    drop = np.zeros(len(P), bool)
    for i in range(len(P)):
        m = MODELS[int(P[i, 2])]
        if m[2] == 'tree' and not m[1].startswith('giant_lk_'):
            drop[i] = float(F.sample(away, P[i:i + 1, 0], P[i:i + 1, 1])[0]) < 5.0
    print(f'  banks: {int(drop.sum())} trees taken out of the water')
    return P[~drop]


def clear_drops(P, h):
    """What a density read between the samples let fall on the step of a cliff: a rock seated by its lowest side there is
    buried in the bank (nothing of it shows, and it is drawn), a bush or a tree stands through the wall."""
    name = np.array([MODELS[int(m)][1] for m in P[:, 2]])
    rock = np.array([MODELS[int(m)][2] == 'rock' for m in P[:, 2]])
    size = np.array([MODELS[int(m)][3][0] + (MODELS[int(m)][3][1] - MODELS[int(m)][3][0]) * s / 255 for m, s in P[:, 2:4]])
    r = np.array([MODELS[int(m)][5] for m in P[:, 2]]) * size
    h = h.astype(np.float64)
    reach = np.where(rock, np.maximum(r, 0.5), 2.0)
    ring = np.stack([F.sample(h, P[:, 0] + np.cos(a) * reach, P[:, 1] + np.sin(a) * reach) for a in np.arange(8) * np.pi / 4])
    here = F.sample(h, P[:, 0], P[:, 1])
    drop = np.where(rock, here - ring.min(0) > 1.0 * reach, ring.max(0) - ring.min(0) > 4.4) & ~np.char.startswith(name, 'giant_lk_')
    # and what tools/matanui/placecheck.mjs still finds by itself: (x, z, within) of a bush in the Toa head's rock, a tree
    # through the roof of Ko-Koro's tunnel, forest plants round a pool in Po-Wahi's sand, a palm by a river far from a beach
    for x, z, near in ((-352.0, 542.7, 0.6), (-803.2, -90.6, 0.6), (716.8, -1669.5, 13.0), (678.0, -397.2, 0.6)):
        drop |= ~rock & (np.hypot(P[:, 0] - x, P[:, 1] - z) < near)
    print('  cliff steps:', int((drop & rock).sum()), 'buried rocks and', int((drop & ~rock).sum()), 'plants taken out')
    return P[~drop]


# grass under the palms that stand on sand away from the sea (the owner, 0.61.0): SHORE m from it at least
PALM_GRASS = {'shore': 20.0, 'reach': (2.4, 5.6), 'edge': 0.24, 'turf': 0.50, 'lush': 0.86}


def palm_grass(P, mat, sd, free, slope, cover):
    """The turf at the foot of the desert's palms (design/mata-nui/reference/VEGETATION_LAYOUT.md). On dry sand grass keeps
    to the shade and the damp of the roots: thick by the trunk, in one ragged patch where several palms stand together,
    going out over the bare sand in single dry tufts. Writes the cover's masks and gives the ground's own patches
    (material ids, 255: as it was), which 03_export.py lays over the surface."""
    name = np.array([MODELS[int(m)][1] for m in P[:, 2]])
    size = np.array([MODELS[int(m)][3][0] + (MODELS[int(m)][3][1] - MODELS[int(m)][3][0]) * s / 255 for m, s in P[:, 2:4]])
    sand = np.isin(mat, [ID[n] for n in ('sand_dune', 'desert_gravel', 'sand_beach', 'sand_coast')])
    at = lambda a: F.sample(a, P[:, 0], P[:, 1])
    ours = np.flatnonzero(np.char.startswith(name, 'palm_') & (at(sand.astype(float)) > 0.5) & (at(sd) > PALM_GRASS['shore']) & (at(free.astype(float)) > 0.5))
    f = np.zeros(mat.shape)
    r0, r1 = PALM_GRASS['reach']
    for x, z, s in zip(P[ours, 0], P[ours, 1], size[ours]):
        r = r0 + (r1 - r0) * min(s, 1.0)
        i, k, n = int((x - W.X0) / W.CELL), int((z - W.Z0) / W.CELL), int(2.2 * r / W.CELL) + 1
        ks, is_ = slice(max(k - n, 0), k + n + 2), slice(max(i - n, 0), i + n + 2)
        zz, xx = np.mgrid[ks, is_]
        zz, xx = zz[:f[ks, is_].shape[0], :f[ks, is_].shape[1]], xx[:f[ks, is_].shape[0], :f[ks, is_].shape[1]]
        g = np.exp(-((xx * W.CELL + W.X0 - x) ** 2 + (zz * W.CELL + W.Z0 - z) ** 2) / r ** 2)
        f[ks, is_] = 1 - (1 - f[ks, is_]) * (1 - g)
    ragged = f * (1 + 0.55 * F.fbm(681, 9, 3))
    ok = sand & (free > 0.5) & (slope < 0.75)
    floor = np.full(mat.shape, 255, np.uint8)
    dune = np.isin(mat, [ID['sand_dune']])
    floor[ok & dune & (ragged > PALM_GRASS['edge'])] = ID['desert_gravel']
    floor[ok & (ragged > PALM_GRASS['turf'])] = ID['grass_sparse']
    floor[ok & (ragged > PALM_GRASS['lush'])] = ID['grass_ground']
    def halved(a):
        a = a[:(a.shape[0] // COVER_STEP) * COVER_STEP, :(a.shape[1] // COVER_STEP) * COVER_STEP]
        return a.reshape(a.shape[0] // COVER_STEP, COVER_STEP, a.shape[1] // COVER_STEP, COVER_STEP)
    thick = halved(np.clip(ragged * 1.5, 0, 1) * ok).max((1, 3))
    here = thick > 0.15
    cover = cover.copy()
    cover[0][here] = np.maximum(cover[0][here], np.round(thick[here] * 255)).astype(np.uint8)
    cover[1][here] = np.round(255 * np.clip(0.80 - 0.50 * thick[here], 0, 1)).astype(np.uint8)
    print(f"  grass under {len(ours)} palms on the sand: {(np.isin(floor, [ID['grass_sparse'], ID['grass_ground']])).sum() * W.CELL ** 2 / 1e4:.2f} ha of turf")
    return cover, floor


def clear_biomes(P, mat, w):
    """Each kind on its own ground (tools/matanui/placecheck.mjs tells what is not): a layer's density is read between the
    ground's samples and its clumps reach past it, so a tree came to stand on the sand beside its wood, moss on the snow
    beside its rock. No ordinary tree, stump or log on a beach or within a few metres of its sand; no palm off one; nothing
    green on snow or ice, no forest plant on burnt ground, no burnt tree off it; quiver trees in the desert's own country.
    And no bush or fern grown in the middle of a rock or a trunk."""
    far = lambda *names: ndi.distance_transform_edt(~np.isin(mat, [ID[n] for n in names])) * W.CELL
    sand = far('sand_beach', 'sand_coast', 'sand_wet', 'sand_dark', 'shore_rocks')
    snow, burnt = far('snow', 'ice', 'snow_rock'), far('ash', 'basalt', 'lava_crust', 'crust_cracked', 'scoria', 'basalt_scree', 'sand_dark')
    at = lambda f: F.sample(f, P[:, 0], P[:, 1])
    sand, snow, burnt = at(sand), at(snow), at(burnt)
    po, ta = at(w['po']), at(w['ta'])
    name = np.array([MODELS[int(m)][1] for m in P[:, 2]])
    is_ = lambda *k: np.char.startswith(name, k[0]) if len(k) == 1 else np.any([np.char.startswith(name, q) for q in k], 0)
    wild = ~is_('giant_lk_')
    why = {'trees off the beaches': wild & is_('isle_tree', 'rain_', 'giant_', 'spruce_', 'fir_', 'stump_', 'log_') & (sand < np.where(is_('rain_', 'giant_'), 11.0, 8.5)),
           'palms from inland': is_('palm_') & (sand > 42.0),
           'green off the snow': is_('moss_a', 'fern_', 'broadleaf_', 'reed_', 'longbush_', 'shrub_', 'isle_tree', 'rain_', 'palm_') & (snow < 1.5),
           'moss and ferns off the sand': is_('moss_a', 'fern_', 'broadleaf_') & (sand < 1.5),
           'bushes off the open beach': wild & is_('shrub_', 'longbush_', 'flower') & (sand < 0.5) & (po < 0.6),
           'forest plants off burnt ground': wild & is_('isle_tree', 'rain_', 'giant_', 'fern_', 'broadleaf_', 'reed_', 'moss_a') & (burnt < 1.5),
           'burnt trees off living ground': is_('burnt_') & (burnt > 6.0) & (ta < 0.5),
           'quiver trees out of other countries': is_('quiver_') & (po < 0.42)}
    from scipy.spatial import cKDTree
    solid = np.flatnonzero([MODELS[int(m)][5] > 0 for m in P[:, 2]])
    size = np.array([MODELS[int(m)][3][0] + (MODELS[int(m)][3][1] - MODELS[int(m)][3][0]) * s / 255 for m, s in P[:, 2:4]])
    r = np.array([MODELS[int(m)][5] for m in P[:, 2]]) * size
    near = cKDTree(P[solid, :2])
    grown, giant = np.zeros(len(P), bool), is_('giant_')
    crags = [(p['x'], p['z'], p['s']) for s in json.load(open(f'{W.OUT}/cliffs.json')) for p in s['pieces'] if p['m'] in ('talus', 'crag')]
    loose = cKDTree([c[:2] for c in crags])
    for i in np.flatnonzero([MODELS[int(m)][2] != 'rock' for m in P[:, 2]]):
        plant = MODELS[int(P[i, 2])][2] == 'plant'
        for j in near.query_ball_point(P[i, :2], 10.0):
            if solid[j] != i and (plant or giant[solid[j]] and wild[i]):          # (a giant's roots spread past its trunk)
                grown[i] |= np.hypot(*(P[solid[j], :2] - P[i, :2])) < r[solid[j]] * (1.45 if giant[solid[j]] else 0.85)
        for j in loose.query_ball_point(P[i, :2], 9.0):
            grown[i] |= np.hypot(crags[j][0] - P[i, 0], crags[j][1] - P[i, 1]) < 3.2 * crags[j][2]
    why['plants out of rocks and trunks'] = grown
    drop = np.any(list(why.values()), 0)
    print('  biomes:', int(drop.sum()), 'props taken out:', {k: int(v.sum()) for k, v in why.items()})
    return P[~drop]


def clear_landmarks(P, h):
    """Take out the props that would stand in a landmark's solid: where its top stands LM_SOLID over the ground at the
    prop or LM_CLEAR m round it (a rock in the head's terrace, a tree through the viaduct's deck)."""
    tops = landmark_tops()
    if not tops or not len(P):
        return P
    drop = np.zeros(len(P), bool)
    why = {}
    # (the low plants - ferns, broad leaves, moss - may grow against a landmark's foot: only their own place is tested)
    low = np.isin(P[:, 2].astype(int), [i for i, m in enumerate(MODELS) if m[1] in HUG])
    # (and round the Le-Wahi tunnel's rock its thicket's bushes too, so the undergrowth closes on the hole)
    low_le = low | np.isin(P[:, 2].astype(int), [i for i, m in enumerate(MODELS) if m[1] in ('shrub_a', 'shrub_b', 'shrub_c')])
    for lid, x0, z0, cell, top in tops:
        hit = np.zeros(len(P), bool)
        for ox, oz in ((0, 0), (LM_CLEAR, 0), (-LM_CLEAR, 0), (0, LM_CLEAR), (0, -LM_CLEAR)):
            x, z = P[:, 0] + ox, P[:, 1] + oz
            i, k = np.round((x - x0) / cell).astype(int), np.round((z - z0) / cell).astype(int)
            inside = (i >= 0) & (k >= 0) & (i < top.shape[1]) & (k < top.shape[0])
            t = np.full(len(P), np.nan)
            t[inside] = top[k[inside], i[inside]]
            near = inside & ~np.isnan(t)
            if ox or oz:
                near &= ~(low_le if lid == 'onu_mouth_le' else low)
            if near.any():
                g = F.sample(h, x[near], z[near])
                hit[np.nonzero(near)[0][t[near] > g + LM_SOLID]] = True
        why[lid] = int((hit & ~drop).sum())
        drop |= hit
    # and off the grounds kept bare (layout.LANDMARK_GROUNDS `bare`: the tunnels' aprons), in the landmark's frame
    marks = {m['id']: m for m in json.load(open(LANDMARKS))['landmarks']}
    for G in getattr(L, 'LANDMARK_GROUNDS', []):
        m = marks.get(G['landmark'])
        if not G.get('bare') or not m:
            continue
        c, s = np.cos(m['yaw']), np.sin(m['yaw'])
        dx, dz = P[:, 0] - m['at'][0], P[:, 1] - m['at'][2]
        bx, by = dx * c - dz * s, -(dx * s + dz * c)
        hit = (np.abs(bx - G['b'][0]) < G['half'][0] + 1.0) & (np.abs(by - G['b'][1]) < G['half'][1] + 1.0)
        why[G['landmark'] + ' apron'] = int((hit & ~drop).sum())
        drop |= hit
    print(f'  landmarks: {int(drop.sum())} props taken out of their solids and bare grounds {why}')
    return P[~drop]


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

    on = lambda *names: np.isin(mat, [ID[n] for n in names] + [ID[f] for n in names for f in FAMILY.get(n, ())])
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
            up_there = lambda x, z, y: y > float(F.sample(T['h'], np.array([x]), np.array([z]))[0]) + 6.0   # (in the treetops: the forest floor is free)
            for o in site['obstacles']:
                if o.get('foot') is not None and up_there(o['x'], o['z'], o['foot']):
                    continue
                if o['shape'] == 'circle':
                    reach = o['r']
                elif o['shape'] == 'poly':                            # (a solid traced from what is drawn: its farthest corner)
                    reach = max(np.hypot(px - o['x'], pz - o['z']) for px, pz in o['points'])
                else:
                    reach = np.hypot(o['hx'], o['hz'])
                clear &= np.hypot(gxw - o['x'], gzw - o['z']) > reach + 6.0
            for d in site['decks']:
                if d.get('under'):
                    continue                                          # (nor does a tunnel)
                for q in d.get('points', []):
                    if up_there(q['x'], q['z'], q['y']):
                        continue
                    clear &= np.hypot(gxw - q['x'], gzw - q['z']) > d['width'] / 2 + 9.0
    free = dry & clear
    # a village in the treetops: no tree's crown comes up through a platform or a bridge
    crowns, crowns_wide = np.ones(F.SHAPE, bool), np.ones(F.SHAPE, bool)
    if os.path.exists(f'{W.OUT}/structures.json'):
        for site in json.load(open(f'{W.OUT}/structures.json'))['sites']:
            if L.SITES.get(site['id'], {}).get('canopy'):
                for d in site['decks']:
                    for q in [(d['x'], d['z'], d.get('r', 3.5))] if 'x' in d else [(p['x'], p['z'], 2.0) for p in d['points']]:
                        crowns &= np.hypot(gxw - q[0], gzw - q[1]) > q[2] + 9.0
                        crowns_wide &= np.hypot(gxw - q[0], gzw - q[1]) > q[2] + 21.0   # (a wild giant's boughs reach farther)
                for v in site.get('sights', []):                         # nor does one hide what is aimed at from a deck
                    a, d = np.array([v['x'], v['z']]), np.array([v['to'][0] - v['x'], v['to'][2] - v['z']])
                    s = np.clip(((gxw - a[0]) * d[0] + (gzw - a[1]) * d[1]) / (d @ d), 0, 1.12)
                    off = np.hypot(gxw - a[0] - d[0] * s, gzw - a[1] - d[1] * s)
                    crowns &= off > 11.0
                    crowns_wide &= off > 23.0

    dens = {}
    # ---- rocks: each region's own stone, thick under the faces they fell from, thin on open ground ----
    faces = F.blur((slope > 0.8).astype(float), 9)
    open_dunes = on('sand_dune') & (slope < 0.3)
    stony = w['po'] * 0.07 + w['onu'] * 0.2 + w['ta'] * 0.15 + w['ko'] * 0.07 + w['ga'] * 0.035 + w['le'] * 0.04
    # (and on every river's and lake's banks - the Kini-Nui correction pass: stones the water has bared, in groups along
    #  the bank and gone again, as the banks' ground comes and goes in 02_surface; which stone as below - the coast's
    #  boulders low by the water, the moss-grown ones in the wet forests and round Kini-Nui)
    bank_rocks = F.smoothstep(15, 4, d_water) * clump(671, 40, 0.4, 0.65) * 0.3
    rocks = (stony * clump(601, 45, 0.3, 0.7) + 0.55 * faces * clump(602, 28, 0.25, 0.6) + bank_rocks) * (slope < 0.95) * off_route(4.0) * free
    # (the Mangai's cone is bare: loose stones roll to its foot; blocks stuck to its flanks and rim read as put there)
    m_at = np.hypot(*(g - v for g, v in zip(W.grid_xz(), W.map_to_world(*L.MANGAI['at']))))
    bare_cone = F.smoothstep(330.0, 250.0, m_at)
    rocks = rocks * (1 - bare_cone)
    rocks = rocks * np.where(open_dunes, 0.25, 1.0) * ~on('ice') * (sd > 1.5)
    # (which boulders: the shores' own by the sea, moss-grown in the wet forests, the dry hills' elsewhere)
    # (d_water: the lakes and rivers; sd: the sea, from its shore inland)
    shore_d = np.minimum(d_water, np.maximum(sd, 0))
    coasty = F.smoothstep(60, 15, shore_d) * (h < 30 * V) * (w['le'] < 0.5)
    mossy = np.clip(w['le'] + F.smoothstep(300, 120, F.dist_point(*L.SITES['kini_nui']['at'])) + w['ga'] * F.smoothstep(40, 8, d_water) * 0.5, 0, 1)
    # (in groups - LAYERS `cluster`: a few fallen together, one leaning on the next - the centres drawn the further
    #  apart for it: the corrective pass's 'boulder groups', at about the count the single boulders had)
    dens['boulder'] = (5.2, rocks * (1 - coasty) * (1 - mossy))
    dens['boulder_coast'] = (8.0, rocks * coasty * (1 - mossy) * 1.3)
    dens['mossrock'] = (5.5, rocks * mossy * 1.3)
    dens['basalt'] = (7.0, rocks * w['ta'] * 0.9 * (d_lava > 6))
    # what fell from the walls: stones and blocks along every foot, thick against the rock and thinning out, each on its own ground
    # (a wall's foot runs on over uneven ground: bare, that edge read as a wall pushed through the slope. The owner)
    fallen = scree() * land * ~T['water_mask'] * ~T['lava_mask'] * off_route(3.5) * clear * (slope < 1.4)
    dens['scree'] = (4.4, fallen * 0.8 * (0.45 + 0.55 * clump(690, 24, 0.3, 0.6)))
    dens['screestone'] = (3.6, fallen * 0.7)
    # shore shelves: broad flat rock on the beaches, turned to the water
    shore = on('shore_rocks', 'sand_beach', 'sand_wet') * F.smoothstep(34, 6, sd) * (sd > 2)
    dens['shelf'] = (24.0, shore * clump(608, 120, 0.4, 0.65) * 0.45 * (slope < 0.3) * off_route(14.0) * free)
    dens['slab'] = (8.5, (w['po'] * 0.06 + w['onu'] * 0.08 + w['ta'] * 0.09 + w['ko'] * 0.03) * clump(603, 60) * (slope < 0.5) * off_route(5.0) * free * ~open_dunes * (sd > 6))
    crags = (w['po'] * 0.5 * ~open_dunes + w['onu'] * 0.4 + w['ta'] * 0.2 * (d_lava > 14)) * clump(604, 130, 0.42, 0.62)
    # (Po-Wahi's hoodoos and nothing else's: on the ash, in the meadows and on the sand they stood as cairns: 0.60.0)
    dens['spire'] = (17.0, crags * (w['po'] > 0.6) * (slope < 0.45) * off_route(13.0) * free * (sd > 30))
    dens['columns'] = (11.0, w['ta'] * 0.4 * F.smoothstep(70, 14, d_lava) * (d_lava > 8) * clump(605, 40, 0.3, 0.6) * (slope < 0.6) * off_route(8.0) * free)
    for k in ('slab', 'spire', 'columns'):                       # (nor any of these on the volcano's cone)
        dens[k] = (dens[k][0], dens[k][1] * (1 - bare_cone))
    # the coast's sea stacks and small arches (tools/envassets/coast_formations.py; the owner, after the Great Telescope's
    # arch: "put them where the coastline looks empty or less detailed"): on the waterline itself - their feet in the
    # wash, from some 10 m out to a metre or two up the sand, with a ring of the shore's boulders about them (`stackrock`,
    # below) - not out in the shallows on their own (the owner, of 0.36.0's first stacks 8-45 m out: "I don't like how
    # you placed the rock formations in the water"; the references sent with it show the rock of a shore standing on
    # the shore, grouped, the water lapping round it). Only where the shore has little rock of its own within some 80 m
    # (its cliffs, shelves and coastal boulders, as drawn above), in groups of one or two with long stretches between;
    # never in Ko-Wahi's ice, by a village or its harbour, on a route, nor within 160 m of the Great Telescope (its arch
    # stays the one)
    shore_rock = F.blur(dens['shelf'][1] + near_walls() + dens['boulder_coast'][1], 26)
    tel = [lm['at'] for lm in json.load(open(LANDMARKS))['landmarks'] if lm['id'] == 'great_telescope'] if os.path.exists(LANDMARKS) else []
    away = F.smoothstep(160, 220, np.hypot(gx - tel[0][0], gz - tel[0][2])) if tel else 1.0
    waterline = F.smoothstep(-16, -8, sd) * F.smoothstep(3.0, 0.5, sd) * (h > -3.5) * (slope < 0.5)
    empty = F.smoothstep(0.03, 0.006, shore_rock)
    dens['stack'] = (55.0, waterline * empty * away * (w['ko'] < 0.35) * clump(681, 260, 0.35, 0.55) * 1.0 * off_route(9.0) * clear)
    dens['stackrock'] = (5.0, np.zeros(F.SHAPE))                  # (filled in about each stack as it is placed, below)
    # the rivers' and lakes' banks, after the references the owner sent with the Kini-Nui pass (rounded grey boulders
    # in groups at the water's edge, some on the bank and some standing in the first metres of the stream; small
    # stones scattered through the grass near it): `riverstone`, the shore's boulders straddling the edge - in the
    # water up to some 6 m from its bank, on the bank up to some 4 m from the water - and `pebble`, the same stones
    # small, in the grass within some 14 m of it. Both are the kit's own boulders (no new models, no new draws); the
    # stone each takes is the ground's (STONE_OF, below). Off the routes and the crossings (their decks and
    # obstacles keep `clear`), out of the lava and Ko-Wahi's ice
    wet = T['water_mask']
    in_d = ndi.distance_transform_edt(wet) * W.CELL                # (in the water: how far from its bank)
    edge = np.where(wet, F.smoothstep(7.5, 2.5, in_d), F.smoothstep(5.0, 1.0, d_water))
    banks = land & ~T['lava_mask'] & (d_lava > 8) & clear & ~on('ice', 'snow') & (sd > 3) & (slope < 1.1)
    dens['riverstone'] = (5.0, edge * banks * clump(672, 34, 0.3, 0.55) * 0.9 * off_route(5.0))
    dens['pebble'] = (4.0, F.smoothstep(14, 4, d_water) * (d_water > 1.0) * banks * free * (slope < 0.6) * clump(673, 22, 0.4, 0.65) * 0.45 * off_route(3.0))
    # (ice on cold ground only: the old share of Ko-Wahi's weight put crystals on Ga-Wahi's grass wherever it reached)
    dens['ice'] = (6.0, (on('ice') * 0.5 * clump(606, 40, 0.25, 0.55) + on('snow', 'snow_rock') * w['ko'] * 0.05) * (slope < 0.8) * off_route(5.0) * free * (h > 4))

    # ---- Ta-Wahi: the Charred Forest, and burnt snags scattered over the old flows ----
    cf = next(m for m in L.LANDMARKS if m['id'] == 'charred_forest')
    forest = F.smoothstep(165 * K, 95 * K, F.dist_point(*cf['at']) + F.fbm(631, 70, 2) * 40 * K) * F.smoothstep(0.35, 0.6, w['ta'])
    # (the owner: "less of them in the charred forest": a third of what stood, wider apart, in loose groups with open ash between)
    burnt = (forest * 0.30 * clump(632, 34, 0.42, 0.66) + w['ta'] * 0.012 * ~on('lava_crust')) * (d_lava > 9) * (slope < 0.6) * off_route(5.0) * free * (sd > 10)
    dens['charred'] = (9.5, burnt)

    # ---- Le-Wahi: the rainforest in storeys (spec sections 9 and 11): giants over mature trees over young ones;
    #      irregular glades left open to the sky; palms on the beaches; Kini-Nui's valley rim in old jungle ----
    floor = on('jungle_floor', 'mud', 'grass', 'forest_soil', 'mud_leaves', 'roots', 'moss')
    le = F.smoothstep(0.3, 0.65, w['le'])
    glade = F.smoothstep(0.6, 0.7, F.fbm(619, 170, 3) * 0.5 + 0.5)                       # 1 in a glade: grass, no trees
    wood = le * floor * (1 - glade)
    kini_d = F.dist_point(*L.SITES['kini_nui']['at'])
    kini = F.smoothstep(100, 125, kini_d) * F.smoothstep(300, 190, kini_d)              # (its floor stays open: bible 5.7)
    wet = F.smoothstep(150, 12, d_water)                                                # fresh water near: moisture
    # Le-Wahi's ways are the camera's corridors (the corrective pass, spec section 7): a route's floor reaches ROUTE_FLOOR
    # (6.5 m, give or take its wander) to either side of its line, and the camera follows a body along it 6.5 m behind
    # and 2-3 m up. In the wood nothing young or bushy stands on that floor or just beside it, ferns only on its outer
    # edge, the canopy trees' trunks at its edges with their crowns over it. `corridor(m, (a, b))`: elsewhere the
    # island's rule (off_route(m)); in Le-Wahi none nearer the line than a m, all from b m
    corridor = lambda m, ab: off_route(m) * (1 - le) + F.smoothstep(ab[0], ab[1], route_d) * le
    dens['giant'] = (15.0, wood * 0.5 * clump(611, 95, 0.25, 0.58) * (slope < 0.5) * off_route(9.0) * free * (sd > 26))
    # the canopy: tall trees bare to 11-17 m (their crowns over a body's head, the forest floor open under them), in
    # stands that leave the giants' gaps and the glades open; one every 10.5 m at most (at 11.5 m and a clump floor of
    # 0.1 their crowns covered 54% of the wood against the isle trees' 60%: a high roof with too much sky in it)
    dens['rain'] = (10.5, wood * 0.95 * clump(612, 46, 0.06, 0.42) * (slope < 0.58) * corridor(6.0, (5.5, 9.5)) * free * (sd > 16))
    patches = F.smoothstep(0.56, 0.7, F.fbm(613, 150, 3) * 0.5 + 0.5) * F.smoothstep(60, 150, sd)                     # the jungle's patches inland in Ga-Wahi
    jungle = ((w['ga'] * patches * 0.7 + kini * 0.5) * floor) * (slope < 0.62) * corridor(6.0, (8.0, 13.0)) * free * (sd > 14)
    dens['tree'] = (9.0, jungle)                 # (crowns 9-26 m across: the canopy stays closed at this spacing)
    # young trees where the canopy opens: a few in the wood's own gaps, at the glades' edges, in Ga-Wahi's patches
    dens['young'] = (7.0, (wood * 0.06 * clump(615, 30, 0.35, 0.7) + le * floor * glade * (1 - glade) * 0.9 + w['ga'] * patches * 0.25 * floor) * (slope < 0.6) * corridor(4.0, (9.0, 14.0)) * free * (sd > 10))
    # ---- the beaches (0.61.0; design/mata-nui/reference/VEGETATION_LAYOUT.md: Ofu's and Palmyra's shores; the owner: "the
    #      palm trees are in clusters and it looks unnatural"): one fringe that runs on along a warm shore, thicker and
    #      thinner, reaching in deep here and shallow there, never a grove and then nothing; young, half-grown and old
    #      palms mixed, the front ones leaning to the sea; a hedge of bushes under them where the sand ends; a gap now and
    #      then, a palm out on the sand by itself. None on Ko-Wahi's shore, on a way, or where the lava comes down
    sands = on('sand_beach', 'sand_wet', 'sand_dark', 'sand_coast', 'shore_rocks')
    from_sand = ndi.distance_transform_edt(~sands) * W.CELL                                 # (inland of the sand)
    to_soil = ndi.distance_transform_edt(sands | ~land) * W.CELL                            # (on the sand: how far to where things grow)
    noise = lambda seed, wl: F.fbm(seed, wl, 3, grow=False) * 0.5 + 0.5
    deep = 11.0 + 30.0 * F.smoothstep(0.3, 0.7, noise(614, 130))                             # (how far in it reaches, m)
    fringe = np.where(sands, F.smoothstep(10.0, 2.0, to_soil), F.smoothstep(deep, deep * 0.35, from_sand)) * F.smoothstep(4.0, 8.0, sd) * F.smoothstep(105, 75, sd)
    opening = 1 - F.smoothstep(0.66, 0.72, noise(618, 34))                                  # (where one looks through to the sea)
    lush = np.clip(w['ga'] * 1.0 + w['le'] * 0.95 + w['onu'] * 0.16 + w['ta'] * 0.3 + w['po'] * 0.07, 0, 1)
    warm = ~on('sand_wet', 'ash', 'basalt', 'lava_crust', 'snow', 'ice', 'snow_rock') * (w['ko'] < 0.25) * (d_lava > 25) * (h > 0.9) * free
    ragged = 0.3 + 0.7 * F.smoothstep(0.3, 0.68, noise(620, 26))
    alone = np.where(sands, F.smoothstep(4.0, 9.0, sd) * F.smoothstep(26, 12, to_soil), F.smoothstep(75, 40, from_sand)) * 0.02      # (one here and there out by itself)
    dens['palm'] = (4.4, lush * (fringe * opening * ragged * 0.62 + alone) * warm * (slope < 0.5) * corridor(5.0, (7.0, 11.0)))
    dens['hedge'] = (3.4, np.clip(lush * 1.1, 0, 1) * np.where(sands, F.smoothstep(4.5, 0.5, to_soil), F.smoothstep(13.0, 5.0, from_sand)) * (0.25 + 0.75 * F.smoothstep(0.35, 0.62, noise(623, 19)))
                     * 0.55 * F.smoothstep(4.0, 8.0, sd) * warm * (slope < 0.6) * corridor(3.0, (6.5, 9.0)))
    # ---- the beaches' rocks (the owner: "too few beach rocks especially in the jungle beaches"), as they lie on Ofu and
    #      Palmyra: most at the foot of a cliff or a headland and at a river's mouth, in groups along a jungle's beach - one
    #      great one, some lesser, stones about them -, in the wash and up to the trees; bare sand between
    zone = F.smoothstep(-9.0, -4.0, sd) * F.smoothstep(26.0, 13.0, sd) * (h > -2.4) * (h < 9.0)
    foot_of = F.smoothstep(46.0, 14.0, ndi.distance_transform_edt(near_walls() < 0.5) * W.CELL)
    mouth = F.smoothstep(60.0, 20.0, np.where(sd < 45, d_water, 1e3))
    wild = np.clip(w['le'] * 1.0 + w['ga'] * 0.6 + w['onu'] * 0.45 + w['ta'] * 0.4 + w['po'] * 0.25, 0, 1)
    groups = F.smoothstep(0.52, 0.66, noise(684, 44))
    lie = zone * np.clip(wild * groups + np.maximum(foot_of, mouth * 0.7) * (0.35 + 0.65 * F.smoothstep(0.35, 0.6, noise(685, 24))), 0, 1)
    lie = lie * ~on('ice', 'snow') * (w['ko'] < 0.4) * (slope < 0.8) * off_route(5.0) * clear * ~T['lava_mask']
    dens['beachbig'] = (13.0, lie * 0.62)
    dens['beachrock'] = (6.5, lie * 0.6)
    dens['beachstone'] = (5.0, np.clip(lie * 0.6 + zone * wild * 0.02 * clear, 0, 1) * (sd > -4))
    dens['log'] = (16.0, wood * 0.4 * clump(616, 60, 0.35, 0.65) * (slope < 0.3) * corridor(5.0, (6.0, 10.0)) * free * (sd > 15))
    # stumps on the forest floor: what the old trees left (Le-Wahi)
    dens['stump'] = (22.0, wood * 0.3 * clump(609, 50, 0.4, 0.65) * corridor(3.0, (4.5, 7.5)) * free)

    # ---- Ga-Wahi: bamboo in stands near the water, Harakeke on the upper beach and plains ----
    near_water = F.smoothstep(130, 30, np.minimum(d_water, np.maximum(sd, 0)))
    dens['bamboo'] = (3.1, w['ga'] * 0.85 * clump(621, 55, 0.6, 0.7) * near_water * on('grass', 'jungle_floor') * (slope < 0.4) * off_route(4.0) * free * (sd > 9))
    flax = w['ga'] * (0.4 * F.smoothstep(7, 15, sd) * F.smoothstep(85, 40, sd) + 0.05) + w['le'] * 0.025 + 0.006
    # (flax by fresh water too, on the green regions' riverbanks: the Kini-Nui correction pass)
    riparian = F.smoothstep(16, 4, d_water) * np.clip(w['ga'] + w['le'] + w['onu'] * 0.3, 0, 1) * 0.12
    dens['harakeke'] = (2.9, (flax * on('grass', 'sand_beach', 'jungle_floor') + riparian * on('grass', 'jungle_floor', 'mud', 'mud_leaves', 'gravel', 'gray_rocks'))
                        * clump(622, 24, 0.35, 0.6) * (slope < 0.45) * off_route(2.6) * free * (h > 1.2))

    # ---- Ko-Wahi: mature spruces under snow where the ground is snowy, sheltered and low; on the foothills firs where the
    #      ground is bare and spruces under snow where it is not (the corrective pass, spec section 6: a tree carries
    #      snow only where the ground round it does) ----
    ko_koro = F.dist_point(*L.SITES['ko_koro']['at'])
    shelter = F.smoothstep(330 * K, 110 * K, ko_koro) * 0.6 + F.smoothstep(120 * V, 70 * V, h) * 0.14 * (0.25 + 0.75 * clump(641, 70, 0.4, 0.65))
    dens['conifer'] = (6.2, F.smoothstep(0.4, 0.7, w['ko']) * shelter * on('snow') * (slope < 0.55) * (h < 210) * off_route(6.0) * free * (sd > 12))
    foothill = F.smoothstep(0.3, 0.6, w['ko']) * F.smoothstep(170 * V, 90 * V, h) * 0.5 * (0.2 + 0.8 * clump(642, 60, 0.35, 0.65)) * (slope < 0.6) * off_route(5.0) * free * (sd > 12)
    dens['fir'] = (9.0, foothill * on('grass', 'earth_dry', 'rock_alpine', 'gravel', 'jungle_floor', 'mossy_outcrop', 'forest_soil'))
    dens['fir_snow'] = (9.0, foothill * (on('snow_rock') + on('snow') * F.smoothstep(130 * V, 60 * V, h) * 0.6))

    # ---- Po-Wahi: quiver trees, sparse, on rock and gravel; dry scrub here, on Onu-Wahi's surface, Ta-Wahi's ash ----
    dens['quiver'] = (18.0, w['po'] * 0.7 * clump(651, 120, 0.35, 0.65) * on('sandstone', 'earth_dry', 'desert_gravel', 'gravel', 'canyon_strata') * (slope < 0.45) * off_route(5.0) * free * (sd > 10))
    barren = on('sandstone', 'earth_dry', 'desert_gravel', 'gravel', 'canyon_strata', 'sand_dune', 'ash', 'basalt_scree', 'sediment')
    # (a desert's bushes stand apart, each on its own water - Mojave: 2 m and more between them, thick only along a wash)
    wash = F.smoothstep(0.5, 3.0, F.blur(h, 14) - h) * 0.45 + F.smoothstep(30, 8, d_water) * 0.4
    dens['scrub'] = (5.2, (w['po'] * ~open_dunes + w['onu'] * 0.7) * np.clip(0.03 + 0.14 * clump(652, 110, 0.35, 0.7) + wash * clump(653, 40, 0.3, 0.6), 0, 1) * barren * (slope < 0.6) * off_route(2.5) * free * (sd > 5))

    # ---- what grows under the trees and in the open, in clumps (LAYERS `cluster`): bushes, ferns, broad leaves, grass,
    #      moss - thickest in Le-Wahi's wood and round Kini-Nui, by Ga-Wahi's fresh water, never on every walkable
    #      metre: the clumps come and go with the ground, and the natural ways stay clear ----
    # (a wood does not end in a row of bare trunks: bushes and saplings stand along its edge, out into the open and thinning)
    woods = F.blur((dens['rain'][1] + dens['tree'][1] > 0.15).astype(float), 3)
    edge = F.smoothstep(0.02, 0.3, woods) * F.smoothstep(0.9, 0.5, woods) * (0.3 + 0.7 * F.smoothstep(0.35, 0.65, noise(627, 28))) * floor * (sd > 12)
    dens['young'] = (dens['young'][0], np.maximum(dens['young'][1], edge * 0.4 * (slope < 0.6) * corridor(4.0, (9.0, 14.0)) * free))
    # (and at a green cliff's foot, among what fell from it)
    foots = F.smoothstep(19.0, 11.0, ndi.distance_transform_edt(near_walls() < 0.5) * W.CELL) * np.clip(w['le'] + w['ga'], 0, 1) * floor * 0.3
    dens['bush'] = (7.0, (edge * 0.45 + foots + wood * 0.5 * clump(617, 38, 0.3, 0.65) + (kini * 0.4 + w['ga'] * wet * 0.25 + le * glade * 0.15) * floor) * (slope < 0.7) * corridor(2.8, (6.5, 10.5)) * free * (sd > 5))
    dens['broadleaf'] = (9.0, (wood * (0.12 + 0.3 * wet) + kini * floor * 0.3) * clump(624, 30, 0.35, 0.7) * (slope < 0.6) * corridor(2.2, (6.0, 9.5)) * free * (sd > 4))
    dens['moss'] = (9.0, (on('moss', 'roots', 'mossy_outcrop') * 0.6 * (w['le'] + w['ko'] * 0.3) + wood * 0.25 + kini * 0.4) * clump(626, 26, 0.3, 0.6) * (slope < 0.8) * off_route(2.0) * free)
    # ---- the Le-Wahi tunnel's thicket (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The surface mouths"): the mouth hidden
    #      in the undergrowth - the MegaKit's bushes (Bush_Common, _Flowers, Large) round it in clumps, its ferns and
    #      broad leaves (Fern_1/2, Plant_2) between them, thinning out 30 m off; nothing on its apron or in its rock
    #      (clear_landmarks), none of them solid, so the way in stays a way, only hidden ----
    thicket = np.zeros(h.shape)
    lm_le = next((m for m in json.load(open(LANDMARKS))['landmarks'] if m['id'] == 'onu_mouth_le'), None) if os.path.exists(LANDMARKS) else None
    if lm_le:
        thicket = F.smoothstep(30, 12, np.hypot(gx - lm_le['at'][0], gz - lm_le['at'][2]))
    # (on the mouth's own levelled ground too - `free` keeps every prop off a landmark's pad - all but its bare path)
    dens['thicket'] = (3.6, thicket * 0.9 * (slope < 0.8) * dry)
    dens['thicket_low'] = (2.2, thicket * 0.95 * (slope < 0.8) * dry)

    for name in ('giant', 'rain', 'tree', 'young', 'palm', 'log', 'spire'):
        if name in dens:
            dens[name] = (dens[name][0], dens[name][1] * (crowns_wide if name == 'giant' else crowns), *dens[name][2:])
    # (and its floor, far below and mostly out of sight, bears a third of the stones: from the plaza every one of them was drawn)
    kx, kz = W.map_to_world(*L.SITES['le_koro']['at'])
    thin = 1 - 0.67 * F.smoothstep(240, 170, np.hypot(gxw - kx, gzw - kz))
    for name in ('riverstone', 'boulder_coast', 'stackrock', 'boulder', 'slab', 'pebble'):
        if name in dens:
            dens[name] = (dens[name][0], dens[name][1] * thin, *dens[name][2:])
    # ---- placing: the largest first; each keeps its own ground, from what was placed before it and within its layer ----
    occ = np.zeros((int((W.Z1 - W.Z0) / 0.5) + 1, int((W.X1 - W.X0) / 0.5) + 1), np.uint8)      # 0.5 m raster of kept ground
    thicket_occ = np.zeros_like(occ)
    discs = {}

    def keep_ground(xs, zs, rs, occ=occ):
        """Of the candidates (in their order), those on ground nothing keeps yet; each then keeps its own. Indices."""
        kept = []
        for j in range(len(xs)):
            ci, ck = int((xs[j] - W.X0) / 0.5), int((zs[j] - W.Z0) / 0.5)
            if ci < 0 or ck < 0 or ci >= occ.shape[1] or ck >= occ.shape[0] or occ[ck, ci]:
                continue
            rc = int(round(rs[j] / 0.5))
            if rc not in discs:
                a_ = np.arange(-rc, rc + 1)
                discs[rc] = ((a_[None, :] ** 2 + a_[:, None] ** 2) <= rc * rc + rc).astype(np.uint8)
            d_ = discs[rc]
            k0, k1, i0, i1 = ck - rc, ck + rc + 1, ci - rc, ci + rc + 1
            sk0, si0 = max(0, -k0), max(0, -i0)
            sk1, si1 = d_.shape[0] - max(0, k1 - occ.shape[0]), d_.shape[1] - max(0, i1 - occ.shape[1])
            occ[max(0, k0):min(occ.shape[0], k1), max(0, i0):min(occ.shape[1], i1)] |= d_[sk0:sk1, si0:si1]
            kept.append(j)
        return np.array(kept, int)

    gz_, gx_ = np.gradient(F.blur(h, 2), W.CELL)
    freef = free.astype(np.float32)

    def set_into_hill(name, models, dc, x, z, model, size, yaw_any, shade, hue, keep_r):
        """The shore shelves' placing, in place of keep_ground: each candidate (in its order) turned to face down its slope,
        its back into the rise, on free ground clear of the routes under its whole foot. Then its formation: the other
        sections cut from its scan (rockdetail.json `source`; scan_rocks.py `cut`) at their origins' differences,
        turned and sized alike - the whole shelf the scan was - each where it too stands on the layer's ground, claiming
        its ground before the next candidate does. -> the kept (x, z, model, size, yaw, shade, hue) and each one's
        formation (the index of its first)."""
        n0 = len(x)
        dx, dz = -F.sample(gx_, x, z), -F.sample(gz_, x, z)
        ln = np.maximum(np.hypot(dx, dz), 1e-6)
        dx, dz = dx / ln, dz / ln
        jit = (hash01(SEED + seed_of(name), np.arange(n0).astype(np.uint64), 9) - 0.5) * 14
        yaw = (np.round(np.arctan2(dx, dz) / (2 * np.pi) * 256 + jit) % 256).astype(int)
        size = np.round(size * 255) / 255                                   # (as props.bin keeps it: a formation's sizes agree)
        sib = {mn: [o for o in models if o != mn and mn in ROCKS and o in ROCKS and ROCKS[o]['source'] == ROCKS[mn]['source']] for mn in models}
        at1 = lambda g, px, pz: float(F.sample(g, np.array([px]), np.array([pz]))[0])

        def turned(mi, sf, yb):
            lo, hi = MODELS[mi][3]
            a = yb / 256 * 2 * np.pi
            return lo + (hi - lo) * sf, np.cos(a), np.sin(a)

        def fits(mi, px, pz, sf, yb):
            """Whether the model stands on free ground, clear of the routes, under its whole foot."""
            sw, c, sn = turned(mi, sf, yb)
            hull = np.array(HULLS.get(MODELS[mi][1], [[0.0, 0.0]]))
            hx, hz = px + (hull[:, 0] * c + hull[:, 1] * sn) * sw, pz + (-hull[:, 0] * sn + hull[:, 1] * c) * sw
            return F.sample(freef, hx, hz).min() >= 0.5 and F.sample(route_d, hx, hz).min() >= 3.0

        out, firsts, joined = [], 0, 0
        for j in range(n0):
            if not fits(model[j], x[j], z[j], size[j], yaw[j]) or not len(keep_ground([x[j]], [z[j]], [keep_r[j]])):
                continue
            f = len(out)
            out.append((x[j], z[j], model[j], size[j], yaw[j], shade[j], hue[j], f))
            firsts += 1
            mn = MODELS[model[j]][1]
            sw, c, sn = turned(model[j], size[j], yaw[j])
            for other in sib[mn]:
                mi = MODEL[other]
                lo, hi = MODELS[mi][3]
                sf = (sw - lo) / (hi - lo)
                if not -1e-6 <= sf <= 1 + 1e-6:
                    continue
                sf = min(max(sf, 0.0), 1.0)
                ddx, ddz = ROCKS[other]['origin'][0] - ROCKS[mn]['origin'][0], ROCKS[other]['origin'][2] - ROCKS[mn]['origin'][2]
                px, pz = x[j] + (ddx * c + ddz * sn) * sw, z[j] + (-ddx * sn + ddz * c) * sw
                if not (W.X0 < px < W.X1 and W.Z0 < pz < W.Z1) or at1(dc, px, pz) <= 0:
                    continue
                if not fits(mi, px, pz, sf, yaw[j]) or not len(keep_ground([px], [pz], [MODELS[mi][4] * sw])):
                    continue
                out.append((px, pz, mi, sf, yaw[j], shade[j], hue[j], f))
                joined += 1
        if os.environ.get('SCATTER_DEBUG') and name in os.environ['SCATTER_DEBUG'].split(','):
            print(f'  [debug] {name}: candidates {n0}, placed {firsts} and {joined} sections joined to them')
        if not out:
            e = np.zeros(0)
            return e, e, e.astype(int), e, e.astype(int), e.astype(int), e.astype(int), e.astype(int)
        cols_ = list(zip(*out))
        return (np.array(cols_[0]), np.array(cols_[1]), np.array(cols_[2], int), np.array(cols_[3]), np.array(cols_[4], int),
                np.array(cols_[5], int), np.array(cols_[6], int), np.array(cols_[7], int))

    # layer: (name, models, `size`: the part of each model's size range it draws [from, to, skew: >1 more small ones],
    #         `cluster`: (radius m, members) - each candidate is a clump's centre, its members fall about it -, and
    #         whether a clump is all one model)
    # (the big rocks claim their ground before the trees: a rock face does not give way to a sapling)
    LAYERS = [('giant', ['giant_a', 'giant_b', 'giant_c', 'giant_d', 'giant_e', 'giant_f'], (0, 1, 1.5), None, False),
              ('shelf', ['shelf_coast_a', 'shelf_coast_b', 'shelf_coast_c'], (0, 1, 1.2), None, False),
              ('stack', ['stack_coast_a', 'stack_coast_b', 'arch_coast_a'], (0, 0.7, 1.0), (22.0, 2), False),
              ('stackrock', ['boulder_coast_a', 'boulder_coast_b', 'boulder_coast_c'], (0.25, 1, 1.3), (4.0, 4), False),
              ('riverstone', ['boulder_coast_a', 'boulder_coast_b', 'boulder_coast_c', 'boulder_namaqua_d'], (0.1, 1, 1.3), (3.5, 6), False),
              ('scree', ['boulder_namaqua_a', 'boulder_namaqua_b', 'boulder_coast_c', 'moss_rock_c'], (0.15, 0.95, 1.6), None, False),
              ('spire', ['spire_a', 'spire_b'], (0, 1, 1.5), None, False), ('columns', ['columns_a'], (0, 1, 1.5), None, False),
              ('rain', ['rain_a', 'rain_b', 'rain_c'], (0, 1, 1.0), None, False),
              ('tree', ['isle_tree_a', 'isle_tree_b', 'isle_tree_c'], (0.3, 1, 1.2), None, False),
              ('conifer', ['spruce_a', 'spruce_b', 'spruce_c'], (0, 1, 1.3), None, False), ('fir', ['fir_a', 'fir_b'], (0, 1, 1.3), None, False),
              ('fir_snow', ['spruce_b', 'spruce_c'], (0, 1, 1.3), None, False),
              ('palm', ['palm_a', 'palm_b', 'palm_c', 'palm_a', 'palm_d'], (0, 1, 1.0), None, False),
              ('beachbig', ['boulder_coast_c', 'boulder_coast_c', 'boulder_coast_a', 'moss_rock_c', 'boulder_namaqua_a'], (0.55, 1, 1.4), None, False),
              ('beachrock', ['boulder_coast_c', 'boulder_namaqua_d', 'boulder_namaqua_b', 'boulder_coast_a'], (0, 0.6, 1.5), (3.2, 4), False),
              ('quiver', ['quiver_a', 'quiver_b'], (0, 1, 1.3), None, False), ('charred', ['burnt_a', 'burnt_b'], (0, 1, 1.5), None, False),
              ('bamboo', ['reed_a'], (0, 1, 1.2), (1.6, 5), False),
              ('young', ['isle_tree_a', 'isle_tree_b', 'isle_tree_c'], (0, 0.24, 1.0), None, False),
              ('slab', ['boulder_namaqua_a', 'boulder_namaqua_b', 'boulder_coast_c'], (0.45, 1, 1.3), None, False), ('ice', ['ice_a', 'ice_b'], (0, 1, 1.5), None, False),
              ('boulder', ['boulder_namaqua_a', 'boulder_namaqua_b', 'boulder_namaqua_c', 'boulder_namaqua_d'], (0, 1, 1.5), (4.0, 4), False),
              ('boulder_coast', ['boulder_coast_a', 'boulder_coast_b', 'boulder_coast_c', 'boulder_namaqua_d'], (0, 1, 1.5), (4.5, 4), False),
              ('mossrock', [f'moss_rock_{c}' for c in 'acdefghijkl'], (0, 1, 1.4), (4.0, 3), False),
              ('pebble', ['boulder_coast_a', 'boulder_coast_b'], (0, 0.12, 1.0), (2.5, 4), False),
              ('screestone', ['boulder_namaqua_d', 'boulder_namaqua_b'], (0, 0.4, 1.5), (1.8, 3), False),
              ('beachstone', ['boulder_namaqua_d', 'boulder_namaqua_d', 'boulder_coast_c'], (0, 0.16, 1.3), (2.4, 4), False),
              ('basalt', ['basalt_moon_a', 'basalt_moon_b'], (0, 1, 1.5), None, False),
              ('stump', ['stump_a', 'stump_b'], (0, 1, 1.2), None, False),
              ('log', ['log_a', 'log_b'], (0, 1, 1.0), None, False),
              ('harakeke', ['longbush_a', 'longbush_a', 'reed_a'], (0, 1, 1.4), None, False),
              ('hedge', ['shrub_a', 'shrub_b', 'shrub_c', 'shrub_a', 'longbush_a', 'broadleaf_a'], (0.35, 1, 0.9), None, False),
              ('bush', ['shrub_a', 'shrub_b', 'shrub_c'], (0, 1, 1.4), (3.0, 5), True),
              ('scrub', ['shrub_b', 'shrub_c', 'grass_c', 'grass_c'], (0, 1, 1.5), None, False),
              ('broadleaf', ['broadleaf_a'], (0, 1, 1.2), (1.8, 4), True),
              # (ferns and grass are no longer props: the ground cover lays them, a hundred times as many, from the
              #  cover masks below - src/js/world/groundCover.js; the kit's fern_a/b and grass_a/b/c stay unused)
              ('moss', ['moss_a'], (0, 1, 1.0), (2.0, 3), True),
              ('thicket', ['shrub_a', 'shrub_b', 'shrub_c'], (0.45, 1, 1.0), (2.6, 3), False),
              ('thicket_low', ['fern_a', 'fern_b', 'broadleaf_a'], (0.3, 1, 1.0), None, False)]
    # layers whose every instance must stand on one of these grounds itself (the ground at its own place, as
    # tests/unit/world/terrain-placement.test.mjs reads it), not only be drawn from their density
    ONLY_ON = {'ice': ('snow', 'ice', 'snow_rock', 'rock_alpine', 'scree')}
    # how big each one is of its layer's range, from its own number u and its place: a palm shore's ages (two in five hardly
    # out of the ground, a third half-grown), a wood's trees lower toward its edge and toward the tree line
    woods_in = np.clip(F.blur((dens['rain'][1] > 0.15).astype(float), 5), 0, 1)
    AGES = {'palm': lambda u, x, z: np.where(u < 0.4, u * 0.55, np.where(u < 0.72, 0.36 + (u - 0.4) * 1.0, 0.7 + (u - 0.72) * 1.07)),
            'rain': lambda u, x, z: u * (0.25 + 0.75 * F.smoothstep(0.45, 0.9, F.sample(woods_in, x, z))),
            'conifer': lambda u, x, z: u * (1 - 0.8 * F.smoothstep(120.0 * V, 200.0, F.sample(h, x, z))),
            'fir': lambda u, x, z: u * (1 - 0.8 * F.smoothstep(80.0 * V, 165.0 * V, F.sample(h, x, z))),
            'fir_snow': lambda u, x, z: u * (1 - 0.8 * F.smoothstep(80.0 * V, 165.0 * V, F.sample(h, x, z)))}
    sea_z, sea_x = np.gradient(F.blur(sd, 4), W.CELL)
    LEAN = {'palm_a': 2.946, 'palm_b': -0.731, 'palm_c': -2.789, 'palm_d': -0.504}          # (which way each leans: stylized_flora.palm_lean)

    def to_the_sea(x, z, turn, which):
        """The palms of the front lean out over the sand to the light, give or take; those behind anyhow."""
        out = np.arctan2(-F.sample(sea_x, x, z), -F.sample(sea_z, x, z)) - np.array([LEAN[n] for n in which])
        some = np.round(out / (2 * np.pi) * 256 + (turn - 128) * 0.3) % 256
        return np.where(F.sample(from_sand, x, z) < 9.0, some, turn).astype(int)

    rows, counts = [], {}
    for name, models, (s_from, s_to, skew), cluster, one_model in LAYERS:
        spacing, d = dens[name]
        nx, nz = int((W.X1 - W.X0) / spacing), int((W.Z1 - W.Z0) / spacing)
        ii, kk = np.meshgrid(np.arange(nx), np.arange(nz))
        # everything about a candidate is drawn for its own place on the grid, whether or not it is kept: a change
        # to the land in one valley does not reshuffle the trees of another
        r = np.random.default_rng(SEED + seed_of(name))
        x = (W.X0 + (ii + r.uniform(0.12, 0.88, ii.shape)) * spacing).ravel()
        z = (W.Z0 + (kk + r.uniform(0.12, 0.88, kk.shape)) * spacing).ravel()
        dice, pick = r.random(len(x)), r.integers(0, len(models), len(x))
        size_all = r.random(len(x)) ** skew                                            # (skew > 1: more small ones than large)
        yaw_all, shade_all, hue_all = r.integers(0, 256, len(x)), r.integers(0, 16, len(x)), r.integers(0, 16, len(x))
        dc = np.clip(d, 0, 1).astype(np.float32)
        p = F.sample(dc, x, z)
        ok = np.flatnonzero(dice < p)
        if cluster:
            # a clump's members: drawn from the centre's own number and the member's, by a hash - the same members
            # whatever else stands (members of centres that are not kept are never drawn at all)
            radius, members = cluster
            idx = (ok[:, None] * members + np.arange(members)[None, :]).ravel().astype(np.uint64)
            u = lambda salt: hash01(SEED + seed_of(name), idx, salt)
            ang, rad = u(1) * 2 * np.pi, radius * 0.5 * np.sqrt(-2 * np.log(np.maximum(u(2), 1e-9)))      # (a normal spread)
            cx, cz = np.repeat(x[ok], members) + np.cos(ang) * rad, np.repeat(z[ok], members) + np.sin(ang) * rad
            pk = F.sample(dc, cx, cz)
            stand = u(3) < np.minimum(1.0, pk * 1.6)                                  # (a clump thins out with its ground)
            mod = np.repeat(pick[ok], members) if one_model else (u(4) * len(models)).astype(int).clip(0, len(models) - 1)
            x, z, sz_, yw, sh, hu, md = cx[stand], cz[stand], (u(5) ** skew)[stand], (u(6) * 256).astype(int)[stand], (u(7) * 16).astype(int)[stand], np.repeat(hue_all[ok], members)[stand], mod[stand]
        else:
            x, z, sz_, yw, sh, hu, md = x[ok], z[ok], size_all[ok], yaw_all[ok], shade_all[ok], hue_all[ok], pick[ok]
        if name in ONLY_ON:
            # (a density is read between its samples: at a border a candidate is kept from the cold side's share and
            #  stands on the warm side's ground - 2 of 210 crystals on grass and moss, once the rocks about them moved)
            here = np.isin(mat, [ID[n] for n in ONLY_ON[name]])[np.clip(np.round((z - W.Z0) / W.CELL).astype(int), 0, W.NZ - 1), np.clip(np.round((x - W.X0) / W.CELL).astype(int), 0, W.NX - 1)]
            x, z, sz_, yw, sh, hu, md = x[here], z[here], sz_[here], yw[here], sh[here], hu[here], md[here]
        model = np.array([MODEL[m] for m in models])[md]
        if name in AGES:
            sz_ = AGES[name](sz_, x, z)
        if name == 'palm' and len(x):
            yw = to_the_sea(x, z, yw, [models[m] for m in md])
        size = s_from + (s_to - s_from) * sz_
        lo_hi = np.array([MODELS[m][3] for m in model]).reshape(-1, 2)
        keep_r = np.array([MODELS[m][4] for m in model]) * (lo_hi[:, 0] + (lo_hi[:, 1] - lo_hi[:, 0]) * size)
        fid = None
        if name == 'shelf':
            x, z, model, size, yaw, shade, hue, fid = set_into_hill(name, models, dc, x, z, model, size, yw, sh, hu, keep_r)
            n = len(x)
        elif name.startswith('thicket'):
            # the Le-Wahi mouth's thicket grows in among the wood: its own ground kept only from its own plants
            # (thicket_occ), off every solid placed so far (a trunk, a rock: its collider and 0.4 m), not off the
            # ground a tree keeps for its crown, which left the rock's foot bare
            if len(x) and rows:
                R = np.concatenate(rows)
                col = np.array([MODELS[int(m)][5] for m in R[:, 2]])
                R = R[(col > 0) & (np.abs(R[:, 0] - x.mean()) < 80) & (np.abs(R[:, 1] - z.mean()) < 80)]
                if len(R):
                    lo_hi_r = np.array([MODELS[int(m)][3] for m in R[:, 2]]).reshape(-1, 2)
                    rad = np.array([MODELS[int(m)][5] for m in R[:, 2]]) * (lo_hi_r[:, 0] + (lo_hi_r[:, 1] - lo_hi_r[:, 0]) * R[:, 3] / 255) + 0.4
                    dd = np.hypot(x[:, None] - R[None, :, 0], z[:, None] - R[None, :, 1]) - rad[None, :] - keep_r[:, None] * 0.5
                    off = dd.min(1) > 0
                    x, z, model, size, yw, sh, hu, keep_r = x[off], z[off], model[off], size[off], yw[off], sh[off], hu[off], keep_r[off]
            kept = keep_ground(x, z, keep_r, thicket_occ)
            x, z, model, size, yaw, shade, hue = x[kept], z[kept], model[kept], size[kept], yw[kept], sh[kept], hu[kept]
            n = len(x)
        else:
            kept = keep_ground(x, z, keep_r)
            if os.environ.get('SCATTER_DEBUG') and name in os.environ['SCATTER_DEBUG'].split(','):
                print(f'  [debug] {name}: cells with ground {int((dc > 0).sum())}, candidates kept by the dice {len(x)}, on free ground {len(kept)}')
            x, z, model, size, yaw, shade, hue = x[kept], z[kept], model[kept], size[kept], yw[kept], sh[kept], hu[kept]
            n = len(x)
        if MODELS[MODEL[models[0]]][2] == 'rock':
            i, k = np.clip(np.round((x - W.X0) / W.CELL).astype(int), 0, W.NX - 1), np.clip(np.round((z - W.Z0) / W.CELL).astype(int), 0, W.NZ - 1)
            here = mat[k, i]
            stone = np.zeros(n, int)
            for j in range(n):
                ground = MATERIALS[here[j]][1]
                s = STONE_OF[ground]
                best = max(L.REGION_ORDER, key=lambda r: w[r][k[j], i[j]])
                if best == 'po':                                                # (on the very border the game's coarser map may read the neighbour: his, then)
                    other = max((r for r in L.REGION_ORDER if r != 'po'), key=lambda r: w[r][k[j], i[j]])
                    best = other if w['po'][k[j], i[j]] - w[other][k[j], i[j]] < 0.03 else best
                if s is None:                                                   # beach sand, grass: the stone of the region around it
                    s = SHORE_STONE.get(best, REGION_STONE[best]) if ground in SHORE_GROUND else REGION_STONE[best]
                elif s in DESERT_STONE and best != 'po':                        # (desert stone is Po-Wahi's own: a dune's edge in Ga-
                    s = REGION_STONE[best]                                      # or Onu-Wahi takes the region's stone)
                if s in DESERT_STONE and np.hypot(x[j] - IHU_AT[0], z[j] - IHU_AT[1]) < 770:
                    s = 'rock_alpine'                                           # (nor at Mount Ihu's foot)
                if T['ihu'][k[j], i[j]] >= IHU_STONE_M and s not in ('basalt', 'cave_rock') and not (best == 'po' and s in DESERT_STONE):
                    s = 'rock_alpine'                                           # (Mount Ihu's own mass: its grey stone; past its foot the desert keeps its own)
                if best == 'po' and s not in DESERT_STONE and np.hypot(x[j] - IHU_AT[0], z[j] - IHU_AT[1]) >= 770:
                    s = 'sandstone'                                             # (nothing else in Po-Wahi, whatever gravel it lies on: no grey among the orange)
                stone[j] = STONES.index('ice' if name == 'ice' else s)
            hue = stone
        if fid is not None and n:
            # (a formation is one stone. Its first piece's, unless that is desert stone and another section stands where
            # desert stone may not (out of Po-Wahi, on Mount Ihu): then the stone most of those sections take - a cliff
            # run from Po-Wahi's dunes up into Ga-Wahi's grass is Ga-Wahi's stone, not beige)
            first, pieces = {}, {}
            for j in range(n):
                first.setdefault(int(fid[j]), j)
                pieces.setdefault(int(fid[j]), []).append(j)
            desert = {STONES.index(s) for s in DESERT_STONE}
            astray = set()                                                      # (mostly desert: its few sections past the border are left out, not all of it turned grey)
            lead_of = {}
            for f, j0 in first.items():
                lead_of[f] = j0
                others = [j for j in pieces[f] if int(hue[j]) not in desert]
                if others and len(others) * 2 < len(pieces[f]):
                    astray.update(others)
                    lead_of[f] = next(j for j in pieces[f] if int(hue[j]) in desert)
                elif int(hue[j0]) in desert and others:
                    votes = {}
                    for j in others:
                        votes.setdefault(int(hue[j]), []).append(j)
                    lead_of[f] = max(votes.values(), key=len)[0]
            lead = np.array([lead_of[int(f)] for f in fid])
            hue, shade = hue[lead], shade[lead]
            if astray:
                kept = np.array([j not in astray for j in range(n)])
                x, z, model, size, yaw, shade, hue, fid = (v[kept] for v in (x, z, model, size, yaw, shade, hue, fid))
                n = len(x)
            counts[f'{name}_formations'] = int(sum(1 for f in first if (fid == f).sum() > 1))
        rows.append(np.stack([x, z, model, np.round(size * 255), yaw, shade + hue * 16], 1))
        counts[name] = n
        if name == 'stack' and n:
            # (the stacks' rings of boulders: from just outside each one's foot out to half as far again, on the side of
            #  the wash and the sand alike)
            ring = np.zeros(F.SHAPE)
            lh = np.array([MODELS[m][3] for m in model]).reshape(-1, 2)
            keep_r = np.array([MODELS[m][4] for m in model]) * (lh[:, 0] + (lh[:, 1] - lh[:, 0]) * size)
            for j in range(n):
                d_ = np.hypot(gx - x[j], gz - z[j])
                ring = np.maximum(ring, F.smoothstep(keep_r[j] * 0.8, keep_r[j] * 1.05, d_) * F.smoothstep(keep_r[j] * 2.2, keep_r[j] * 1.5, d_))
            dens['stackrock'] = (dens['stackrock'][0], ring * 0.8 * clear)
    # ---- the trees a village plants (09_structures.py: a site's `trees`; Ko-Koro's spruces): placed like the island's
    # own - their levels, far pictures, snow, trunks - on ground the scatter keeps clear for the village ----
    planted = []
    if os.path.exists(f'{W.OUT}/structures.json'):
        planted = [t for site in json.load(open(f'{W.OUT}/structures.json'))['sites'] for t in site.get('trees', [])]
        if planted:
            j = np.arange(len(planted))
            col = lambda key: np.array([float(t[key]) for t in planted])
            rows.append(np.stack([col('x'), col('z'), np.array([MODEL[t['m']] for t in planted]), np.round(np.clip(col('size'), 0, 1) * 255),
                                  np.round(col('yaw') / (2 * np.pi) * 256) % 256, (j * 7 + 3) % 16 + ((j * 5 + 1) % 16) * 16], 1))
            counts['planted'] = len(planted)
    P = np.concatenate(rows)
    print('placed', len(P), counts)

    # ---- the canopy: how much of the sky the trees close ----
    # (a crown that touches no other's closes none: the game draws a tree standing alone as its own far picture where the
    #  canopy at its foot is open, and as the horizon's sheet - a dark pyramid of one tree - where it is not. The
    #  corrective pass's canopy trees and spruces, 7-16 m across, closed the canopy at their own feet: one standing alone
    #  in a glade was left to the sheet. tests/unit/world/props.test.mjs, "the island's lone trees and palms ...")
    from scipy.spatial import cKDTree
    crown_r = np.array([MODELS[int(m)][6] * (MODELS[int(m)][3][0] + (MODELS[int(m)][3][1] - MODELS[int(m)][3][0]) * s / 255) for _, _, m, s, _, _ in P])
    has = np.flatnonzero(crown_r > 0)
    alone = np.zeros(len(P), bool)
    if len(has):
        alone[has] = True
        pairs = cKDTree(P[has, :2]).query_pairs(2 * float(crown_r[has].max()), output_type='ndarray')
        if len(pairs):
            a_, b_ = has[pairs[:, 0]], has[pairs[:, 1]]
            touch = np.hypot(P[a_, 0] - P[b_, 0], P[a_, 1] - P[b_, 1]) < crown_r[a_] + crown_r[b_]
            alone[a_[touch]] = False
            alone[b_[touch]] = False
    crown = Image.new('L', (W.NX, W.NZ), 0)
    tint = Image.new('RGB', (W.NX, W.NZ), (0, 0, 0))
    cd, td = ImageDraw.Draw(crown), ImageDraw.Draw(tint)
    order = np.argsort(-P[:, 2], kind='stable')
    for (x, z, m, s, _, _), lone in zip(P[order], alone[order]):                       # (the giants last: theirs is the top storey)
        cr = MODELS[int(m)][6]
        if cr and not lone:
            lo, hi = MODELS[int(m)][3]
            r = cr * (lo + (hi - lo) * s / 255) / W.CELL
            ci, ck = (x - W.X0) / W.CELL, (z - W.Z0) / W.CELL
            cd.ellipse([ci - r, ck - r, ci + r, ck + r], fill=255)
            td.ellipse([ci - r, ck - r, ci + r, ck + r], fill=CROWN_RGB[MODELS[int(m)][1]])
    cover = ndi.gaussian_filter(np.asarray(crown).astype(np.float32) / 255.0, 1.6)
    canopy = np.clip(cover * 1.15, 0, 1)
    # the canopy's colour: the crowns' own, spread to where the cover thins out
    canopy_rgb = np.dstack([ndi.gaussian_filter(np.asarray(tint)[..., c].astype(np.float32), 1.6) for c in range(3)]) / np.maximum(cover, 1e-3)[..., None]
    # ---- THE GROUND COVER'S MASKS (the geology overhaul; src/js/world/groundCover.js draws from them): how thickly grass
    #      grows, how much of it is dry, how thickly ferns grow - 0..1 per height sample, halved to COVER_STEP samples a
    #      cell for the game (cover.bin). A plant stands where its own random number falls under the mask (times what
    #      its ground material lets grow: CONFIG.matanui.cover `on`), so these are densities, never positions.
    #      Grass by biome, moisture, height, slope and water: thick on Ga-Wahi's damp ground, thinner on its dry crests;
    #      in Le-Wahi's glades and thinly under its canopy; dry tufts in Po-Wahi, on Onu-Wahi's surface and the alpine
    #      ground under the snow; none on lava ground, in water, on the wet beach or what is built. Irregular clearings
    #      at two scales break every meadow. Ferns: thick through Le-Wahi's wood (its ways kept clear) and round
    #      Kini-Nui; in belts along shaded fresh water in the green regions (the Hura-Mafa, Lake Naho, the falls);
    #      at Ga-Wahi's forest edges; here and there on the mountain's shaded foothills and by cave mouths; about tree
    #      trunks and rocks more than between them. None in Ko-Wahi's snow, Po-Wahi, Ta-Wahi or the sea.
    shade_s = 1 - S['shade'].astype(np.float64) / 255.0
    hollow_c = np.clip((F.blur(h, 30) - h) / 8.0, 0, 1)
    crest_c = np.clip((h - F.blur(h, 30)) / 6.0, 0, 1)
    moist = np.clip(F.smoothstep(150, 10, d_water) * 0.7 + hollow_c * 0.5 + shade_s * 0.25 + canopy * 0.25, 0, 1)
    gentle = 1 - F.smoothstep(0.45, 0.82, slope)
    low = 1 - F.smoothstep(170 * V, 250 * V, h)
    clearing = F.smoothstep(0.3, 0.46, F.fbm(661, 60, 3, grow=False) * 0.5 + 0.5) * (0.5 + 0.5 * clump(662, 11, 0.3, 0.62))
    hot = w['ta'] * F.smoothstep(60, 20, d_lava)
    g_region = (w['ga'] * (0.6 + 0.4 * moist) + le * glade * 0.9 + w['le'] * (1 - glade) * 0.32 * (1 - canopy * 0.6) + kini * 0.3
                + w['ko'] * 0.5 + w['po'] * 0.22 * clump(663, 30, 0.45, 0.7) + w['onu'] * 0.3 + w['ta'] * 0.14 * (1 - hot))
    cover_grass = np.clip(g_region * gentle * low * clearing * free * (sd > 2.5) * (d_water > 1.5) * ~T['water_mask'], 0, 1)
    cover_dry = np.clip(w['po'] + w['onu'] * 0.85 + w['ta'] * 0.9 + w['ko'] * 0.6 + w['ga'] * (0.08 + 0.55 * crest_c + 0.35 * (clump(664, 70, 0.5, 0.75))) - moist * 0.5 * (w['ga'] + w['le']), 0, 1)
    # tree trunks and rocks gather ferns round them
    trunks = np.zeros((W.NZ, W.NX), np.float32)
    big = np.array([MODELS[int(m)][2] in ('tree', 'rock') for m in P[:, 2]])
    np.add.at(trunks, (np.clip(((P[big, 1] - W.Z0) / W.CELL).round().astype(int), 0, W.NZ - 1), np.clip(((P[big, 0] - W.X0) / W.CELL).round().astype(int), 0, W.NX - 1)), 1.0)
    by_trunk = np.clip(ndi.gaussian_filter(trunks, 1.3) * 6.0, 0, 1)
    green = np.clip(w['ga'] + w['le'] + kini, 0, 1)
    bank = F.smoothstep(38, 5, d_water) * (0.45 + 0.55 * np.maximum(shade_s, canopy)) * green * clump(665, 10, 0.2, 0.55)
    forest_edge = F.smoothstep(0.08, 0.28, canopy) * (1 - F.smoothstep(0.5, 0.85, canopy)) * w['ga'] * 0.5 * clump(666, 14, 0.3, 0.6)
    foothill_f = (T['ihu'].astype(np.float64) > 8) * F.smoothstep(0.35, 0.7, shade_s) * (h > 15) * (h < 150 * V) * (1 - F.smoothstep(0.3, 0.6, w['ko'])) * 0.22 * clump(667, 18, 0.5, 0.75)
    mouths = np.zeros(h.shape)
    if os.path.exists(f'{W.OUT}/structures.json'):
        for site in json.load(open(f'{W.OUT}/structures.json'))['sites']:
            for q in site.get('holes', []):
                mouths = np.maximum(mouths, F.smoothstep(26, 9, np.hypot(gx - q['x'], gz - q['z'])))
    # (Naho Bay's shore under the falls and round to Ga-Koro: clusters, as by the river)
    nf, nb = (next(m for m in L.LANDMARKS if m['id'] == k) for k in ('naho_falls', 'naho_bay'))
    by_naho = np.maximum(F.smoothstep(170, 60, F.dist_point(*nf['at'])), F.smoothstep(330, 160, F.dist_point(*nb['at'])) * F.smoothstep(70, 12, np.maximum(sd, 0))) * w['ga'] * 0.55 * clump(671, 12, 0.3, 0.6)
    f_wood = wood * (0.5 + 0.35 * wet) * clump(668, 17, 0.22, 0.58) * corridor(2.2, (4.0, 7.0)) + kini * 0.6 * floor * clump(669, 15, 0.25, 0.6) + by_naho
    f_all = (f_wood + bank + forest_edge + foothill_f + mouths * 0.45 * (green + w['onu'] * 0.6) * clump(670, 8, 0.3, 0.6) + thicket) * (0.6 + 0.7 * by_trunk)
    no_fern = np.clip(F.smoothstep(0.35, 0.6, w['ko']) + w['po'] * 1.4 + w['ta'] * 1.4, 0, 1)
    cover_fern = np.clip(f_all * (1 - no_fern) * (slope < 0.8) * free * (sd > 4) * (d_water > 1.2) * ~T['water_mask'] * (d_lava > 40), 0, 1)

    def halved(a):
        a = a[:(a.shape[0] // COVER_STEP) * COVER_STEP, :(a.shape[1] // COVER_STEP) * COVER_STEP]
        return a.reshape(a.shape[0] // COVER_STEP, COVER_STEP, a.shape[1] // COVER_STEP, COVER_STEP).mean((1, 3))
    cover = np.clip(np.round(np.stack([halved(cover_grass), halved(cover_dry), halved(cover_fern)]) * 255), 0, 255).astype(np.uint8)
    land_h = halved(land.astype(np.float64)) > 0.5
    print(f"ground cover: grass over {100 * (cover[0][land_h] > 25).mean():.1f}% of the land (mean {cover[0][land_h].mean() / 255:.2f}), "
          f"ferns over {100 * (cover[2][land_h] > 25).mean():.1f}% (mean {cover[2][land_h].mean() / 255:.3f})")
    for r in L.REGION_ORDER:
        rr = land_h & (halved(w[r]) > 0.6)
        print(f"  {r}: grass {cover[0][rr].mean() / 255:.2f}, dry share {cover[1][rr].mean() / 255:.2f}, ferns {cover[2][rr].mean() / 255:.3f}")
    Image.fromarray(np.dstack([cover[2], cover[0], cover[1]])).save(f'{W.OUT}/cover-preview.png')
    np.savez_compressed(f'{W.OUT}/props.npz', canopy=canopy, canopy_rgb=np.clip(canopy_rgb, 0, 255).astype(np.uint8), cover=cover)

    # (a village's own trees stand where the village put them, against its walls or not: only the island's are taken back.
    #  Le-Koro's giants keep their own rules below)
    own = {(t['x'], t['z']) for t in planted if not t['m'].startswith('giant_lk_')}
    kept = np.array([(x, z) in own for x, z in P[:, :2].tolist()], bool)
    Q, P = P[kept], P[~kept]
    P = clear_landmarks(P, h)
    P = clear_cliffs(P)
    P = clear_sea_cliffs(P)
    P = clear_drops(P, np.load(f'{W.OUT}/terrain.npz')['h'])
    P = clear_banks(P)
    P = clear_biomes(P, mat, w)
    P = np.concatenate([P, Q])
    print(f'  a village\'s own trees: {len(Q)} of {len(own)}')
    cover, floor = palm_grass(P, mat, sd, free, slope, cover)
    np.savez_compressed(f'{W.OUT}/props.npz', canopy=canopy, canopy_rgb=np.clip(canopy_rgb, 0, 255).astype(np.uint8), cover=cover, floor=floor)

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
    parts = fitted_parts()
    # (those that stand on what a village built over the island's ground: which of them, and how far over it)
    up = {(t['x'], t['z']): t['up'] for t in planted if t.get('up')}
    raised = [[i, up[q]] for i, q in enumerate(map(tuple, P[:, :2].tolist())) if q in up]
    assert len(raised) == len(up), (len(raised), len(up))
    meta = {**({'raised': raised} if raised else {}), 'cell': CELL_M, 'step': POS_STEP, 'count': int(len(P)), 'most': int(per_cell.max()), 'stones': STONES,
            'models': [{'kit': k, 'name': n, 'class': c, 'scale': list(sc), 'collider': col, 'crown': cr,
                       **({'crownRGB': FLORA[n]['crownRGB']} if k == 'flora' and 'crownRGB' in FLORA.get(n, {}) else {}),
                       **({'foot': HULLS[n]} if n in HULLS else {}),
                       **({'parts': parts[n][0][1]} if n in parts else {}),
                       **({'tiers': [[at, H] for at, H in parts[n][1:]]} if n in parts and len(parts[n]) > 1 else {}),
                       **({'top': round(float(ROCKS[n]['height']), 2)} if k == 'scan_rocks' and n in ROCKS else
                          {'top': round(float(FLORA[n]['height']), 2)} if k == 'flora' and 'height' in FLORA.get(n, {}) else {})}
                      for k, n, c, sc, _, col, cr in MODELS]}
    json.dump(meta, open(f'{W.OUT}/props.json', 'w'), separators=(',', ':'))
    print(f'  props.bin {len(head) + per_cell.nbytes + rec.nbytes} bytes; busiest cell {per_cell.max()} instances; canopy over {100 * (canopy[land] > 0.5).mean():.1f}% of the land')

    # ---- preview: the relief with every instance as a dot of its kind ----
    rgb = (np.dstack([S['macro']]).astype(float) * (0.5 + 0.6 * F.hillshade(h, 315, 42, 1.4)[..., None])).clip(0, 255).astype(np.uint8)
    rgb[~land] = [28, 62, 104]
    im = Image.fromarray(rgb).resize((W.NX * 2, W.NZ * 2), Image.BILINEAR)
    dr = ImageDraw.Draw(im)
    colour = {'rock': (235, 235, 235), 'tree': (20, 60, 16), 'plant': (120, 220, 60)}
    special = {'burnt_a': (0, 0, 0), 'burnt_b': (0, 0, 0), 'spruce_a': (30, 80, 90), 'spruce_b': (30, 80, 90), 'spruce_c': (30, 80, 90), 'fir_a': (30, 110, 90), 'fir_b': (30, 110, 90),
               'rain_a': (0, 150, 110), 'rain_b': (0, 150, 110), 'rain_c': (0, 150, 110),
               'quiver_a': (200, 120, 60), 'quiver_b': (200, 120, 60),
               'log_a': (120, 70, 30), 'log_b': (120, 70, 30), 'fern_a': (60, 160, 40), 'fern_b': (60, 160, 40), 'moss_a': (90, 120, 30),
               **{f'giant_{c}': (255, 220, 0) for c in 'abcdef'},
               **{m[1]: (60, 200, 255) for m in MODELS if m[1].startswith('shelf_')},
               **{m[1]: (110, 160, 60) for m in MODELS if m[1].startswith('moss_rock_')}}
    for x, z, m, s, _, _ in P:
        k, n, c = MODELS[int(m)][:3]
        px, pz = (x - W.X0) / W.CELL * 2, (z - W.Z0) / W.CELL * 2
        r = 2.2 if n.startswith(('giant', 'spire', 'shelf')) else 0.5 if c == 'plant' else 1.2
        dr.ellipse([px - r, pz - r, px + r, pz + r], fill=special.get(n, colour[c]))
    im.save(f'{W.OUT}/props-preview.png')


if __name__ == '__main__':
    main()
