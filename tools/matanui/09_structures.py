"""
Step 9: villages and landmarks - where every piece of the architecture kits stands, and what of it is solid
(reads out/terrain.npz, out/placed.json, layout.py).

    python3 tools/matanui/09_structures.py
        -> out/structures.json      (per site: its pieces, its obstacles, its decks; 03_export.py carries it
                                     into island.json)
        -> out/structures-preview.png

A site is laid out here in metres on its own ground (layout.py SITES: the level oval the terrain step made for
it), from rules, never by hand-typed coordinates: change the ground's size and the village follows.

Pieces are the kits' models (kits/kit_koro_*.py); a piece's place is its middle on the ground, its turn about the
vertical (its +z looks that way: for a wall, outward), and the height of its foot. Solid things are given to
the game's ground rules: boxes and circles to walk round (a box's `yaw` is its piece's turn, its `top` what the
camera must stay clear of), decks to walk on.

Built so far: TA-KORO (bible 5.1), GA-KORO (5.2), PO-KORO (5.3), KO-KORO (5.5), LE-KORO (5.4), KINI-NUI (5.7); each has its own function below. What is from a source and what is ours is said in kits/kit_koro_ta.py; the
plan of each - Ta-Koro's is drawn by tools/landmarks/ta_plan.py - is this project's: no source gives one.
"""
import json
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw

import world as W
import layout as L
import fields as F
import solids

SEED = 2001


PAINT = []   # ground laid by hands, by shape: the villages' streets, squares and lanes (out/paint.json: 02_surface.py)


class Site:
    """Pieces, obstacles and decks of one place, in world metres."""

    def __init__(self, key, at, radius):
        self.key, self.at, self.radius = key, at, radius
        self.pieces, self.obstacles, self.decks = [], [], []
        self.way_out = (0.0, -1.0)                 # the direction its gate, bridge or shore walkway leaves by
        self.keep = []                             # ground kept clear of rocks and plants (06_scatter.py): the way up to a gate
        self.ways = []                             # its other ways out, if it has any (a back way): directions like `way_out`
        self.climbs = []                           # ways a body must be able to walk, point to point (a ramp up to a village in the trees): walkcheck.mjs walks them
        self.cave = None                           # under the ground: 'mouth' (a porch and its tunnel: drawn as any site, and in a cave) or 'deep' (drawn only in a cave)
        self.mouths = []                           # a deep site's ways in, on the surface: [x, z] (it is made ready when the viewer nears one)
        self.holes = []                            # where the ground is cut away for a mouth: boxes like `box`, with the height under which it is gone
        self.lights = []                           # lamps under the ground: [x, y, z, reach] (what lights a body there)
        self.floor = None                          # a deep site's floor height (where its walks begin)
        self.trees = []                            # trees it plants that are the island's own (06_scatter.py places them with the rest)

    def piece(self, model, x, z, y, yaw, scale=1.0, pitch=0.0, sz=1.0, air=False):
        """A kit model set down: its middle on the ground at (x, z), its foot at y, turned `yaw`; `scale` times its own size (a rock: no two alike).
        A landmark copy (`lm/`) may also be pitched about its own x after its turn and stretched along its own z (a walkway's planks: ga_koro).
        `air`: it hangs over a way (a stone over a gate's arch): no ground of its own, or its top would stop whoever walks under it."""
        p = {'m': model, 'x': round(float(x), 2), 'y': round(float(y), 2), 'z': round(float(z), 2), 'yaw': round(float(yaw), 4)}
        if abs(scale - 1.0) > 1e-3:
            p['s'] = round(float(scale), 3)
        if abs(pitch) > 1e-4:
            p['p'] = round(float(pitch), 4)
        if abs(sz - 1.0) > 1e-3:
            p['sz'] = round(float(sz), 3)
        if air:
            p['air'] = 1
        self.pieces.append(p)

    def tree(self, model, x, z, size, yaw):
        """
        A tree of the island's flora kit, planted here: 06_scatter.py places it as one of the island's own (its levels,
        far picture, snow and trunk's collider), `size` 0..1 of that model's range, turned `yaw` (radians).
        """
        self.trees.append({'m': model, 'x': round(float(x), 2), 'z': round(float(z), 2), 'size': round(float(size), 3), 'yaw': round(float(yaw), 4)})

    def box(self, x, z, hx, hz, yaw, top, foot=None):
        """
        A solid block: half sizes along and across the piece it belongs to (`yaw`: that piece's turn), its top's height.
        `foot`: where it begins, if it stands on a deck high over the ground (bodies under the deck pass under it).
        """
        self.obstacles.append({'shape': 'box', 'x': round(float(x), 2), 'z': round(float(z), 2), 'hx': round(float(hx), 2), 'hz': round(float(hz), 2),
                               'yaw': round(float(yaw), 4), 'top': round(float(top), 1), **({'foot': round(float(foot), 2)} if foot is not None else {})})

    def circle(self, x, z, r, top, foot=None, own=False):
        """
        A solid round thing. `own`: it is laid round the piece placed last, and its fit to what is drawn
        (solids.py) follows all of that piece, past the circle wherever the piece reaches (a trunk's buttress roots).
        """
        self.obstacles.append({'shape': 'circle', 'x': round(float(x), 2), 'z': round(float(z), 2), 'r': round(float(r), 2), 'top': round(float(top), 1),
                               **({'foot': round(float(foot), 2)} if foot is not None else {}), **({'piece': len(self.pieces) - 1} if own else {})})

    def out(self):
        return {'id': self.key, 'at': [round(float(self.at[0]), 1), round(float(self.at[1]), 1)], 'radius': self.radius,
                'out': [round(float(self.way_out[0]), 4), round(float(self.way_out[1]), 4)],
                'keep': [{'x': round(float(x), 1), 'z': round(float(z), 1), 'r': round(float(r), 1)} for x, z, r in self.keep],
                **({'ways': [[round(float(a), 4), round(float(b), 4)] for a, b in self.ways]} if self.ways else {}),
                **({'climbs': self.climbs} if self.climbs else {}),
                **({'cave': self.cave} if self.cave else {}), **({'mouths': self.mouths} if self.mouths else {}), **({'holes': self.holes} if self.holes else {}),
                **({'lights': [[round(float(v), 1) for v in l] for l in self.lights]} if self.lights else {}), **({'floor': self.floor} if self.floor is not None else {}),
                **({'trees': self.trees} if self.trees else {}),
                'pieces': self.pieces, 'obstacles': self.obstacles, 'decks': self.decks}


def kit_size(kit, model):
    """A model's size at its finest level, read from the kit file: (width along x, height above its origin, depth along z), m."""
    path = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'../../assets/world/kits/{kit}.glb'))
    blob = open(path, 'rb').read()
    doc = json.loads(blob[20:20 + struct.unpack('<I', blob[12:16])[0]])
    node = next(n for n in doc['nodes'] if n.get('name') == f'{model}__lod0')
    lo, hi = np.full(3, np.inf), np.full(3, -np.inf)
    for prim in doc['meshes'][node['mesh']]['primitives']:
        a = doc['accessors'][prim['attributes']['POSITION']]
        lo, hi = np.minimum(lo, a['min']), np.maximum(hi, a['max'])
    return float(hi[0] - lo[0]), float(hi[1]), float(hi[2] - lo[2])


def facing(nx, nz):
    """The turn that makes a piece's +z look along (nx, nz)."""
    return float(np.arctan2(nx, nz))


def local(x, z, yaw, lx, lz):
    """A point given in a piece's own frame, in the world."""
    c, s = np.cos(yaw), np.sin(yaw)
    return x + lx * c + lz * s, z - lx * s + lz * c


def ta_koro(h, placed):
    """
    The black city on its rock (the owner's approved plan: a castle town that climbs behind its walls, after the 2001 game;
    research 02 1.2-1.3). Its plan is drawn by tools/landmarks/ta_plan.py (data/ta_koro_plan.json: the wall's sections, the
    towers' joints, the terraces, streets, stairs and houses) and its pieces are ta_city.py's, `lm/ta_<piece>`, each on its
    own mound (which stops a body or carries it). Here they are stood where the plan has them, with what one mound cannot
    say: the floors over a way under them (the arcades, the gate's passage, the castle's hall) are decks.

    The plan's frame: X to the right as one walks in, Y into the city from the gate, Z over the gate's ground.
    """
    LF, S = L.LAKE_OF_FIRE, L.SITES['ta_koro']
    P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'ta_koro_plan.json')))
    cx, cz = placed['sites']['ta_koro']
    c0 = np.array([cx, cz])
    e1 = np.array(S['axis'], float); e1 /= np.linalg.norm(e1)
    e2 = np.array([-e1[1], e1[0]])
    g = np.array(LF['bridge'], float); g /= np.linalg.norm(g)        # toward the bridge
    Y0 = LF['rock_h']
    site = Site('ta_koro', (cx, cz), 220)
    site.way_out = (g[0], g[1])
    at = lambda q: c0 - e1 * q[0] + e2 * q[1]
    way = lambda v: -e1 * v[0] + e2 * v[1]
    yaw0 = facing(-e2[0], -e2[1])
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])

    def piece(name, q, z, out=None, **k):
        w = at(q)
        n = way(out) if out is not None else -e2
        site.piece(f'lm/ta_{name}', w[0], w[1], Y0 + z, facing(n[0], n[1]), **k)
        return w

    # ---- the terraces with their streets and stairs, and the castle: five pieces in the plan's own frame ----
    for name in ('middle', 'west', 'east', 'castle', 'castle_top'):
        piece(name, (0, 0), 0)

    # ---- the wall, its towers, the city's gate ----
    piece('gate', (0.0, -P['B']), 0)
    for k, q in enumerate(P['segs']):                                  # (sections lap at their joints: every other one a hair out and up, or the two tops flicker)
        n = np.array(q['n'])
        piece(q['kind'], np.array(q['at']) + n * 0.025 * (k % 2), 0.02 * (k % 2), n)
    for q in P['joints']:
        n = np.array(q['n'])
        piece('tower', np.array(q['at']) + n * 5.2, 0, n)

    # ---- the houses, every door on its street ----
    houses, doors = {}, []
    for q in P['houses']:
        f = np.array(q['f'])
        piece(q['kind'], q['at'], P['Z'][q['level']] + 0.03, -f)
        houses[q['kind']] = houses.get(q['kind'], 0) + 1
        doors.append((np.array(q['at']), f, q['r'], q['level']))

    # ---- floors over a way: decks ----
    def deck(x0, x1, y0, y1, top, thick, ident):
        w = at(((x0 + x1) / 2, (y0 + y1) / 2))
        site.decks.append({'shape': 'box', 'x': round(float(w[0]), 2), 'z': round(float(w[1]), 2), 'hx': round((x1 - x0) / 2, 2), 'hz': round((y1 - y0) / 2, 2), 'yaw': round(yaw0, 4),
                           'top': round(Y0 + top, 2), 'rise': 0.0, 'rail': False, 'thick': thick, 'id': ident})

    def block(x0, x1, y0, y1, foot, top):
        w = at(((x0 + x1) / 2, (y0 + y1) / 2))
        site.box(w[0], w[1], (x1 - x0) / 2, (y1 - y0) / 2, yaw0, Y0 + top, foot=Y0 + foot)
    for i, (x0, x1) in enumerate(P['arcades']):
        deck(x0, x1, -7.4, -2.0, P['Z'][1], 0.5, f'ta_arcade_{i}')
    deck(-4.2, 4.2, -P['B'] - 5.2, -P['B'] + 3.8, 13.0, 3.4, 'ta_gate')
    R1, R2, R3 = 23.0, 31.0, 36.0                                      # (the castle's roofs over its hall: ta_city.py castle)
    deck(-9.6, 9.6, 46.8, 51.8, R1, 1.0, 'ta_castle_1')
    block(-9.6, 9.6, 51.8, 60.2, R1, R2)
    deck(-9.6, 9.6, 51.8, 60.2, R2, 1.0, 'ta_castle_2')
    block(-6.0, 6.0, 55.4, 60.2, R2, R3)
    deck(-6.0, 6.0, 55.4, 60.2, R3, 1.0, 'ta_castle_3')
    a, b = at((7.55, 53.3)), at((7.55, 59.6))                          # (the stair between the upper two)
    site.decks.append({'shape': 'path', 'points': [{'x': round(float(q[0]), 2), 'y': round(Y0 + z, 2), 'z': round(float(q[1]), 2)} for q, z in ((a, R2), (b, R3))],
                       'width': 3.0, 'rail': False, 'thick': 0.4, 'id': 'ta_castle_stair'})

    # ---- the lights of the streets: braziers round the Square, lamps along the streets, none before a door ----
    lights, count = [], {'brazier': 0, 'lamp': 0}

    def light(name, q, level, near=5.0):
        q = np.array(q, float)
        for c, f, r, lv in doors:
            if lv != level:
                continue
            d = q - c
            if np.hypot(*d) < r + 0.8:                                 # (in a house)
                return
            if 0 < d @ f < r + 9.0 and abs(d @ np.array([-f[1], f[0]])) < 1.9:      # (before its door)
                return
        for v in P['stairs']:                                          # (on a stair or at its foot or head)
            f, dv = np.array(v['foot']), np.array(v['d'], float)
            d = q - f
            if -min(9.0, 1.5 + v['w'] / 2) < d @ dv < v['run'] + 3.0 and abs(d @ np.array([-dv[1], dv[0]])) < v['w'] / 2 + 0.9:
                return
        if any(np.hypot(*(q - o)) < near for o in lights) or np.hypot(*(q - np.array(P['suva'][:2]))) < 7.5:
            return
        w = at(q)
        site.piece(f'lm/ta_{name}', w[0], w[1], Y0 + P['Z'][level] + 0.05, yaw0)
        lights.append(q)
        count[name] += 1
    sq = np.array(next(q for q in P['plazas'] if q['name'] == 'The Square')['poly'])
    sc, sr = (sq.max(0) + sq.min(0)) / 2, (sq.max(0) - sq.min(0)) / 2 - 1.6
    for deg in np.arange(9.0, 369.0, 18.0):
        q = sc + sr * (np.cos(np.radians(deg)), np.sin(np.radians(deg)))
        if q[1] < -8.6 and not (abs(q[0]) < 7.2 and q[1] < sc[1]):     # (clear of the arcades and of the boulevard)
            light('brazier', q, 0, near=6.0)
    for sx in (-1, 1):                                                 # fires that frame the great stairs and the castle's door
        light('brazier', (sx * 9.6, -9.2), 0, near=2.0)
        light('brazier', (sx * 8.8, 31.8), 2, near=2.0)
    for v in P['streets']:
        pts = np.array(v.get('pts') or [], float)
        if len(pts) < 2:
            continue
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
        for i, m in enumerate(np.arange(6.0, s[-1] - 4.0, 13.0)):
            q = np.array([np.interp(m, s, pts[:, a]) for a in (0, 1)])
            t = np.array([np.interp(m + 0.5, s, pts[:, a]) - np.interp(m - 0.5, s, pts[:, a]) for a in (0, 1)])
            t /= max(np.hypot(*t), 1e-6)
            light('lamp', q + np.array([-t[1], t[0]]) * (v['w'] / 2 - 0.55) * (1 if i % 2 else -1), v['level'], near=8.0)

    # ---- the bridge: a natural ridge of cooled lava from the gate's passage to the shore (ta_fort.py bridge: 80 m along its
    # y, its road at its z 0, +y toward the gate); no rail: what falls in burns (the lava's own rules) - and the gate on the
    # shore, set in the lake's own rock (01_terrain.py raises it, 01b_cliffs.py `lake` stands the cliffs' pieces either side) ----
    d_in = P['B'] + 3.0                                               # its gate end 2.6 m into the passage
    bc = c0 + g * (d_in + 40.0)
    site.piece('lm/ta_bridge', bc[0], bc[1], Y0 + 0.06, yaw0)
    fort = c0 + g * (d_in + 83.5)
    site.piece('lm/ta_shore', fort[0], fort[1], Y0, yaw0)
    site.keep += [(fort[0] + g[0] * 14.0, fort[1] + g[1] * 14.0, 16.0), (fort[0] + g[0] * 34.0, fort[1] + g[1] * 34.0, 12.0)]
    note = {'wall_sections': len(P['segs']), 'stairs': sum(1 for q in P['segs'] if q['kind'] == 'wall_stair'), 'towers': len(P['joints']), 'houses': houses, 'lights': count,
            'decks': len(site.decks), 'bridge_m': 80.0, 'pieces': len(site.pieces)}
    return site, note


def ga_koro(h, placed):
    """
    The village on its floating leaves (bible 5.2; kits/kit_koro_ga.py). Its ground is water: layout.SITES gives
    200 by 180 m of Naho Bay, which the terrain step keeps deep enough. One great pad in the middle to fight on,
    six round it, six more beyond, leaf walkways between them, and one walkway to the gate on the beach
    ("with one connecting to a gate on the beach"). The plan is this project's: no source gives one.
    """
    WALK_W, WALK_PITCH, RIM_L = 6.0, 7.0, 3.0                        # (kits/kit_koro_ga.py's own: keep them in step)
    DECK = 0.6                                                        # the leaves' tops above the sea
    rng = np.random.default_rng(SEED + 2)
    cx, cz = placed['sites']['ga_koro']
    site = Site('ga_koro', (cx, cz), 200)
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    pol = lambda a, d: (cx + np.cos(a) * d, cz + np.sin(a) * d)

    # the way to the beach: of the directions within 50 degrees of the beach's middle, the one where dry sand is nearest
    beach = W.map_to_world(*next(b['at'] for b in L.BEACHES if b['id'] == 'ga_beach'))
    a_beach = float(np.arctan2(beach[1] - cz, beach[0] - cx))

    def dry_at(a):
        d = np.arange(40.0, 320.0, 1.0)
        hh = F.sample(h, cx + np.cos(a) * d, cz + np.sin(a) * d)
        return float(d[np.argmax(hh > DECK)]) if (hh > DECK).any() else 1e9
    a0 = min(np.radians(np.arange(-50, 51, 2.0)) + a_beach, key=dry_at)
    d_shore = dry_at(a0)
    u = np.array([np.cos(a0), np.sin(a0)])
    site.way_out = (u[0], u[1])

    # ---- the pads ----
    pads = [{'m': 'pad_a', 'r': 22.0, 'at': (cx, cz), 'ring': 0}]
    # (leaves grow where they will: no pad stands exactly on the ring or the spoke a compass would give it)
    for k in range(6):
        pads.append({'m': 'pad_b', 'r': 15.0, 'at': pol(a0 + k * np.pi / 3 + (rng.uniform(-0.1, 0.1) if k else 0.0), 44.0 + rng.uniform(-1.5, 4.0)), 'ring': 1})
    for k in range(6):
        big = k % 2 == 0
        pads.append({'m': 'pad_c' if big else 'pad_d', 'r': 12.0 if big else 9.5, 'at': pol(a0 + np.pi / 6 + k * np.pi / 3 + rng.uniform(-0.13, 0.13), (82.0 if big else 78.0) + rng.uniform(-5.0, 4.0)), 'ring': 2})
    # a leaf floats where there is water under all of it
    def afloat(p):
        t = np.linspace(0, 2 * np.pi, 24, endpoint=False)
        xs = np.concatenate([[p['at'][0]], p['at'][0] + np.cos(t) * (p['r'] + 1.5)]); zs = np.concatenate([[p['at'][1]], p['at'][1] + np.sin(t) * (p['r'] + 1.5)])
        return float(F.sample(h, xs, zs).max()) < -0.3              # (its lip goes 0.15 m under the water)
    pads = [p for p in pads if afloat(p)]
    # the leaves at different levels (the owner, after MNOG): the outer ring's lesser leaves (pad_d) stand raised on
    # their stalks, each at its own height; the rest float
    for i, p in enumerate(pads):
        p['i'], p['ways'] = i, []
        p['top'] = DECK
    # ---- the walkways' pairs: every pad to its neighbours ----
    walks = []

    def join(p, q):
        d = np.hypot(q['at'][0] - p['at'][0], q['at'][1] - p['at'][1])
        if any({w[0]['i'], w[1]['i']} == {p['i'], q['i']} for w in walks):
            return
        walks.append((p, q, d))
    for p in pads:
        for q in pads:
            if p['i'] >= q['i']:
                continue
            d = np.hypot(q['at'][0] - p['at'][0], q['at'][1] - p['at'][1])
            gap = d - p['r'] - q['r']
            if (p['ring'] == 0 and q['ring'] == 1) or (p['ring'] == 1 and q['ring'] == 1 and gap < 24.0) or (p['ring'] == 1 and q['ring'] == 2 and gap < 30.0):
                join(p, q)
    # the leaves at different levels (the owner, after MNOG): the great leaf floats; round it some float and some
    # stand raised on stalks, each at its own height, higher the farther out; the highest of all (the owner's
    # reference: a leaf over the others, its hut's roof holed for the telescope) a ring-2 leaf. Then each walkway is
    # held to a pitch a body walks up (PITCH): where two leaves' heights differ more than their gap allows, the
    # higher comes down.
    PITCH = 0.45
    OUT, IN, RAMP = 0.7, 1.4, 2.8                                     # (a walkway's landing over a rim, m out and in; its ramp on the leaf: lay)
    LV1 = [0.0, 2.6, 0.0, 3.6, 1.4, 0.0]
    LV2 = {'pad_c': [5.8, 0.0, 10.5], 'pad_d': [3.8, 7.2, 4.6]}
    n1, n2 = 0, {'pad_c': 0, 'pad_d': 0}
    for p in pads:
        if p['ring'] == 1:
            p['top'] = DECK + LV1[n1 % 6]; n1 += 1
        elif p['ring'] == 2:
            p['top'] = DECK + LV2[p['m']][n2[p['m']] % 3]; n2[p['m']] += 1
    for _ in range(30):
        for p, q, d in walks:
            gap = max(d - p['r'] - q['r'] - 2 * OUT, 1.0)               # (the span's own length: lay)
            hi, lo = (p, q) if p['top'] > q['top'] else (q, p)
            if hi['top'] - lo['top'] > PITCH * gap + 1e-6:
                hi['top'] = round(lo['top'] + PITCH * gap, 2)
    scope_pad = max(pads, key=lambda p: (p['ring'] == 2, p['top']))
    others = max(p['top'] for p in pads if p is not scope_pad)
    if scope_pad['top'] <= others + 1.0:
        print('ga_koro: the telescope leaf is not over the others:', scope_pad['top'], others)
    raised = sum(1 for p in pads if p['top'] > DECK)
    GA_PADS, GA_RIM = {}, {}
    gp = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'ga_pads.json')
    if os.path.exists(gp):
        gd = json.load(open(gp))
        GA_PADS = {k: v['outline'] for k, v in gd.items()}
        GA_RIM = {k: (v['rim']['r0'], np.array([[-900 if c is None else c for c in row] for row in v['rim']['cm']]) / 100.0) for k, v in gd.items()}

    def leaf(p, x, z):
        """How high the leaf `p` stands over its own level at (x, z), read off the model (tools/landmarks/ga_rims.py)."""
        r0, cm = GA_RIM[p['m']]
        c_, s_, dx, dz = np.cos(p['yaw']), np.sin(p['yaw']), x - p['at'][0], z - p['at'][1]
        bx, by = dx * c_ - dz * s_, -dx * s_ - dz * c_
        a, k = np.degrees(np.arctan2(by, bx)) % 360.0, (np.hypot(bx, by) - r0) / 0.2
        i0, k0 = int(a), int(np.floor(k))
        if k0 >= cm.shape[1] - 1:
            return -9.0
        k0 = max(k0, 0)
        return float(max(cm[i % 360, j] for i in (i0, i0 + 1) for j in (k0, k0 + 1)))
    for i, p in enumerate(pads):
        p['yaw'] = rng.uniform(0, 6.28)
        site.piece(f"lm/ga_{p['m']}", p['at'][0], p['at'][1], p['top'], p['yaw'])      # (village_ga.py: veined, its rim curled)
        # no rail: a body walks off a pad's edge into the bay (the owner: "if I want to I want to be able to jump off
        # from everywhere"); the rim's curl is a 0.35 m lip, under a step
        ol = GA_PADS.get(p['m'])
        if ol:                                                        # (the leaf's own outline, village_ga.py: its rim wanders)
            c_, s_ = np.cos(p['yaw']), np.sin(p['yaw'])
            pts_ = [[round(p['at'][0] + bx * c_ - by * s_, 2), round(p['at'][1] - bx * s_ - by * c_, 2)] for bx, by in ol]
            site.decks.append({'shape': 'poly', 'outline': pts_, 'top': p['top'], 'rail': False, 'id': f'ga_pad_{i}'})
        else:
            site.decks.append({'shape': 'disc', 'x': round(p['at'][0], 2), 'z': round(p['at'][1], 2), 'r': round(p['r'] - 0.25, 2), 'top': p['top'], 'rail': False, 'id': f'ga_pad_{i}'})
        if p['top'] > DECK:                                           # (its stalk, from the sea up)
            if p['m'] != 'pad_d':                                     # (pad_d is baked with its own; the others stand on `stalk`)
                site.piece('lm/ga_stalk', p['at'][0], p['at'][1], p['top'] - 0.4, rng.uniform(0, 6.28), scale=round(p['r'] / 12.0, 3))
            site.circle(p['at'][0], p['at'][1], 2.6 * max(1.0, p['r'] / 12.0), p['top'] - 0.7, foot=-3.0)

    n_walk = 0

    def lay(A, B, name):
        """
        A plank walkway (village_ga.py `walk`: 4 m stretches, laid end to end, stretched a little to fit) from leaf A to
        leaf B, or to a spot on the sand B = (x, z). Over each rim a level landing, clear of the curled lip and of every
        wave of the leaf under its whole width (`leaf`: the model's own heights; the stringers hang 0.3 m under the
        planks); from the landing a short ramp down onto the leaf, its foot a step high; between the landings one even
        pitch. So no plank passes through a leaf. A bamboo gateway (`posts`) stands on the leaf about each landing. Its
        deck: the planks' path. No rail: a body steps off it into the bay where it will.
        """
        nonlocal n_walk
        (ax, az), (bx, bz) = A['at'], B['at'] if isinstance(B, dict) else B
        d = float(np.hypot(bx - ax, bz - az))
        w = np.array([bx - ax, bz - az]) / d
        at = lambda t, off=0.0: (ax + w[0] * t - w[1] * off, az + w[1] * t + w[0] * off)
        UNDER = 0.33                                                  # (planks' top over what they pass: stringers and a finger's room)

        def end(P, sgn):
            """The points of the way over P's rim, from the leaf out: (distance along, height)."""
            t_of = (lambda q: q) if sgn > 0 else (lambda q: d - q)     # (q: from the leaf's middle)
            high = lambda q0, q1: P['top'] + max(leaf(P, *at(t_of(q), o)) for q in np.arange(q0, q1 + 0.01, 0.15) for o in np.arange(-1.8, 1.81, 0.3))
            # (where the rim really is across the way: it wanders in and out by as much as a metre and a half)
            rims = [max(q for q in np.arange(P['r'] - 4.0, P['r'] + 3.3, 0.1) if leaf(P, *at(t_of(q), o)) > -5.0) for o in np.arange(-PX, PX + 0.01, PX / 6)]
            r_, r_out = min(rims), max(rims) + 0.15
            top = high(r_ - IN - 0.1, r_out + 0.1) + UNDER
            foot = high(r_ - IN - RAMP - 0.1, r_ - IN - RAMP + 0.3) + UNDER - 0.02
            for q in np.arange(r_ - IN - RAMP, r_ - IN, 0.2):         # (the ramp too clears the leaf all along)
                f = (q - (r_ - IN - RAMP)) / RAMP
                if f < 0.8:
                    foot = max(foot, (high(q - 0.15, q + 0.15) + UNDER - 0.02 - top * f) / (1 - f))
            y_ = P['top'] + min(leaf(P, *at(t_of(r_ - 0.9), sx * PX)) for sx in (-1, 1)) + 0.2
            site.piece('lm/ga_posts', *at(t_of(r_ - 0.9)), y_, facing(w[0], w[1]), scale=PS)
            for sx in (-1, 1):                                        # (its two posts: solid; village_ga.py PX, PH)
                site.circle(*at(t_of(r_ - 0.9), sx * PX), 0.2, y_ + 7.1 * PS, foot=y_ - 0.3)
            clear.append(y_ + (7.1 - 0.95 - 0.13) * PS - top)
            return [(t_of(r_ - IN - RAMP - 0.9), P['top'], False), (t_of(r_ - IN - RAMP), foot, True), (t_of(r_ - IN), top, True), (t_of(r_out), top, True)]
        way = end(A, 1.0)
        if isinstance(B, dict):
            way += end(B, -1.0)[::-1]
        else:                                                         # (to the sand: its last plank a step over it)
            way += [(d, max(ground(*at(d - q, o)) for q in (0.0, 0.5) for o in (-1.6, 0.0, 1.6)) + 0.3, True), (d + 0.9, ground(*at(d + 0.9)), False)]
        for (t0, y0, _), (t1, y1, on) in zip(way, way[1:]):
            if not on or not _:
                continue
            n = max(1, int(round((t1 - t0) / 3.9)))
            ln, slope = (t1 - t0) / n, (y1 - y0) / (t1 - t0)
            steepest[0] = max(steepest[0], abs(slope))
            for k in range(n):
                t = t0 + (k + 0.5) * ln
                site.piece('lm/ga_walk', *at(t), y0 + (t - t0) * slope, facing(w[0], w[1]), pitch=-float(np.arctan(slope)), sz=float(np.hypot(ln, ln * slope)) / 4.0)
            n_walk += n
        site.decks.append({'shape': 'path', 'points': [{'x': round(float(at(t)[0]), 2), 'y': round(float(y), 2), 'z': round(float(at(t)[1]), 2)} for t, y, _ in way],
                           'width': 3.2, 'rail': False, 'thick': 0.3, 'id': name})
        return w
    PX, PS, clear, steepest = 2.1 * 1.08, 1.08, [], [0.0]              # (the gateways a little over their own size: room for Dreadnought, 5.2 m, over the landing)
    for p, q, d in walks:
        w = lay(p, q, f"ga_walk_{p['i']}_{q['i']}")
        p['ways'].append(float(np.arctan2(w[1], w[0]))); q['ways'].append(float(np.arctan2(-w[1], -w[0])))
    # the walkway to the beach, from the pad that lies that way, level until the sand rises to meet it
    shore_pad = min((p for p in pads if p['ring'] == 1), key=lambda p: np.hypot(p['at'][0] - (cx + u[0] * 44), p['at'][1] - (cz + u[1] * 44)))
    # (it ends where the sand begins, not up at the slope behind: between them the beach lies flat, room for the gate)
    ds = np.arange(60.0, d_shore, 0.5)
    sand = F.sample(h, cx + u[0] * ds, cz + u[1] * ds) >= 0.17
    d_end = float(ds[len(sand) - np.argmin(sand[::-1])]) + 1.0 if not sand.all() else float(ds[0])
    end = (cx + u[0] * d_end, cz + u[1] * d_end)
    lay(shore_pad, end, 'ga_walk_shore')
    shore_pad['ways'].append(float(a0))
    # the gate on the beach, by the walkway's end: of the first steps up the sand, where the ground under its two plinths
    # is most nearly level (the owner: on flat ground; farther up, the slope buried one of them)
    gyaw = facing(u[0], u[1])
    plinths = [(sx * 4.25 + ex * 1.2, ez * 1.2) for sx in (-1, 1) for ex in (-1, 0, 1) for ez in (-1, 0, 1)]   # (village_ga.py: 2.4 m plinths)

    def under(t):
        x_, z_ = end[0] + u[0] * t, end[1] + u[1] * t
        return [ground(*local(x_, z_, gyaw, lx, lz)) for lx, lz in plinths]
    best = min(np.arange(3.0, 8.1, 0.2), key=lambda t: round(max(under(t)) - min(under(t)), 2) + 0.01 * t + (9.0 if min(under(t)) < 0.1 else 0.0))
    gx, gz, gg = end[0] + u[0] * best, end[1] + u[1] * best, under(best)
    gy_ = max(gg) - 0.05                                              # (the higher side's plinth stands clear; the lower's goes 1.5 m down)
    feet = [{'id': 'ga_gate', 'at': [round(gx, 1), round(gy_, 2), round(gz, 1)], 'shows': round(gy_ + 0.3 - g_, 2)} for g_ in gg]
    json.dump(feet, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'ga_feet.json'), 'w'))
    site.piece('lm/ga_gate', gx, gz, gy_, gyaw)                      # (village_ga.py gate: sandstone, its lintel carved)
    site.keep += [(gx, gz, 15.0), (gx + u[0] * 18.0, gz + u[1] * 18.0, 15.0), (gx + u[0] * 36.0, gz + u[1] * 36.0, 12.0)]
    for sx in (-1, 1):                                                 # (its pillars: village_ga.py GATE_W / 2 + PIL / 2 out, on plinths 2.4 m)
        px, pz = local(gx, gz, gyaw, sx * 4.25, 0)
        site.box(px, pz, 2.4, 2.4, gyaw, gy_ + 10.6)
    # the stones strewn on the sand about it (the walkthrough: "rocks of various sizes strewn about the sand", the
    # weights for its shell), off the way through it
    sr = np.random.default_rng(SEED + 11)
    stones = 0
    for k in range(200):
        if stones >= 16:
            break
        lx, lz = sr.uniform(-16.0, 16.0), sr.uniform(-12.0, 12.0)
        if abs(lx) < 6.0 and abs(lz) < 2.2 or abs(lx) < 4.6:          # (the gate's foot; the way through it, both sides)
            continue
        x, z = local(gx, gz, gyaw, lx, lz)
        gy = ground(x, z)
        if gy < 0.12:
            continue
        k_ = float(sr.uniform(0.55, 1.0)) if sr.uniform() < 0.8 else float(sr.uniform(1.0, 1.5))
        if any(np.hypot(x - pc['x'], z - pc['z']) < 1.4 + k_ for pc in site.pieces if pc['m'] == 'lm/ga_stone'):
            continue
        site.piece('lm/ga_stone', x, z, gy - 0.05 * k_, sr.uniform(0, 6.28), scale=round(k_, 2))
        stones += 1

    # ---- on the pads ----
    free = lambda p, n=1: sorted(np.linspace(0, 2 * np.pi, 72, endpoint=False), key=lambda a: -min([abs((a - w + np.pi) % (2 * np.pi) - np.pi) for w in p['ways']] or [9]))[:n]

    def spread(p, taken, n):
        """`n` directions on a pad away from its walkways and from each other."""
        out = []
        for a in sorted(np.linspace(0, 2 * np.pi, 72, endpoint=False) + rng.uniform(0, 0.08), key=lambda a: -min([abs((a - w + np.pi) % (2 * np.pi) - np.pi) for w in p['ways'] + taken + out] or [9])):
            if len(out) < n and min([abs((a - w + np.pi) % (2 * np.pi) - np.pi) for w in p['ways'] + taken + out] or [9]) > 0.42:
                out.append(float(a))
        return out
    huts, wheels, canoes = 0, 0, 0
    nokama_pad = max((p for p in pads if p['ring'] == 1), key=lambda p: np.hypot(p['at'][0] - shore_pad['at'][0], p['at'][1] - shore_pad['at'][1]))['i']
    wheel_pad = min((p for p in pads if p['ring'] == 2 and p['top'] == DECK), key=lambda p: np.hypot(p['at'][0] - shore_pad['at'][0], p['at'][1] - shore_pad['at'][1]), default=None)
    for p in pads:
        px, pz, R = p['at'][0], p['at'][1], p['r']
        top = p['top']
        # the raised rim, all round but where a walkway comes on
        # (its rim: the baked pad's own curl, all round)
        if p['ring'] == 0:
            site.piece('koro_ga/mat_b', px, pz, top, rng.uniform(0, 6.28))       # the great pad is kept clear: only a mat at its heart
            continue
        taken = []
        a = free(p)[0]
        big = p['ring'] == 1
        model, hr = ('hut_a', 4.2) if big else (('hut_b', 3.4) if p['i'] % 2 else ('hut_c', 2.6))
        if p['i'] == nokama_pad:
            model, hr = 'nokama', 6.3                                  # Turaga Nokama's hut, her Rau on its porch
        elif p is scope_pad:
            model, hr = 'hut_t', 4.2                                   # the watch hut, the telescope out of its roof
        d = R - hr - 1.9
        hx, hz = px + np.cos(a) * d, pz + np.sin(a) * d
        site.piece(f'lm/ga_{model}', hx, hz, top, facing(np.cos(a), np.sin(a)))      # (its back to the water, its front to the pad)
        site.circle(hx, hz, hr * 0.98, top + hr * 1.15, foot=top if top > DECK else None)               # (village_ga.py: the leaves' foot flares to ~R)
        if model == 'nokama':                                         # (the two poles bent over her door: village_ga.py nokama's foot)
            for sx in (-1, 1):
                fx, fz = hx - np.cos(a) * 7.48 - np.sin(a) * sx * 1.31, hz - np.sin(a) * 7.48 + np.cos(a) * sx * 1.31
                site.circle(fx, fz, 0.18, top + 3.4, foot=top if top > DECK else None)
        if model == 'hut_a':
            site.piece('koro_ga/mat_a', hx - np.cos(a) * (hr + 0.9), hz - np.sin(a) * (hr + 0.9), top, facing(np.cos(a), np.sin(a)))      # (on the leaf before its door)
        huts += 1
        taken.append(a)
        if wheel_pad is not None and p['i'] == wheel_pad['i']:
            # the water wheel (village_ga.py `wheel`): its beams on the leaf's edge, the wheel over the water beyond
            # (its -y is its back: turned like a hut, its back to the water)
            aw = spread(p, taken, 1)[0]
            site.piece('lm/ga_wheel', px + np.cos(aw) * (R - 0.3), pz + np.sin(aw) * (R - 0.3), DECK, facing(np.cos(aw), np.sin(aw)))
            site.circle(px + np.cos(aw) * (R - 0.9), pz + np.sin(aw) * (R - 0.9), 0.9, DECK + 1.4)
            taken.append(aw)
            wheels += 1
        if p['ring'] and top == DECK and canoes < 4 and p['i'] % 3 == 1:
            # a canoe moored at the leaf's edge (village_ga.py `canoe`: its waterline at its z 0), along the edge,
            # where the water is deep enough under all of it
            ac = spread(p, taken, 1)
            if ac:
                ac = ac[0]; dc = R + 1.4
                xc, zc = px + np.cos(ac) * dc, pz + np.sin(ac) * dc
                tx, tz = -np.sin(ac), np.cos(ac)
                if float(F.sample(h, np.array([xc - tx * 3, xc, xc + tx * 3]), np.array([zc - tz * 3, zc, zc + tz * 3])).max()) < -0.8:
                    site.piece('lm/ga_canoe', xc, zc, -0.05, facing(tx, tz))
                    taken.append(ac)
                    canoes += 1
        # what stands at the pad's edge: a loom on every other pad (the flax and bamboo of the old kit went in 0.48.0: the
        # owner keeps only the Quaternius pack's plants, and those are the props', on the ground)
        for a2 in spread(p, taken, 1):
            if p['i'] % 2:
                continue
            d2 = R - 2.4
            x2, z2 = px + np.cos(a2) * d2, pz + np.sin(a2) * d2
            site.piece('koro_ga/loom_a', x2, z2, top, facing(-np.cos(a2), -np.sin(a2)))
            site.circle(x2, z2, 1.1, top + 3.0, foot=top if top > DECK else None)
    # the giant lilies (village_ga.py `lily`: stems out of the bay, a cupped leaf on each) round the village, in water
    # clear of the leaves and their walkways
    lilies = 0
    for k in range(40):
        if lilies >= 16:
            break
        a = rng.uniform(0, 2 * np.pi)
        dd = rng.uniform(60.0, 130.0)
        x, z = cx + np.cos(a) * dd, cz + np.sin(a) * dd
        if min(np.hypot(x - p['at'][0], z - p['at'][1]) - p['r'] for p in pads) < 6.0:
            continue
        if float(F.sample(h, np.array([x]), np.array([z]))[0]) > -1.5:
            continue
        if abs(u[0] * (z - cz) - u[1] * (x - cx)) < 14.0 and np.dot(u, np.array([x - cx, z - cz])) > 0:
            continue                                                  # (not across the way to the beach)
        site.piece('lm/ga_lily', x, z, 0.0, rng.uniform(0, 6.28))
        lilies += 1
    # the water lilies (the owner's models: village_ga.py `wlily` one leaf, `wlilyc` a cluster with its flower) afloat
    # all round the village, singly and in clusters: most along the leaves' edges and in the bays between them, the
    # rest scattered farther out; clear of the leaves, the walkways and the canoes' moorings, on water a metre deep
    # or more (the swell's crest, 0.14 m, washes over them now and then: they lie 5 cm up)
    lr = np.random.default_rng(SEED + 7)
    segs = [(p['at'], q['at']) for p, q, d in walks] + [(shore_pad['at'], end)]

    def off_walks(x, z, m):
        for (ax_, az_), (bx_, bz_) in segs:
            ex, ez = bx_ - ax_, bz_ - az_
            t = min(1.0, max(0.0, ((x - ax_) * ex + (z - az_) * ez) / (ex * ex + ez * ez)))
            if np.hypot(ax_ + ex * t - x, az_ + ez * t - z) < m:
                return False
        return True
    moor = [(pc['x'], pc['z']) for pc in site.pieces if pc['m'] in ('lm/ga_canoe', 'lm/ga_wheel')]
    floats = {'wlily': 0, 'wlilyc': 0}
    for k in range(900):
        if floats['wlily'] >= 90 and floats['wlilyc'] >= 34:
            break
        kind = 'wlilyc' if (k % 3 == 0 and floats['wlilyc'] < 34) or floats['wlily'] >= 90 else 'wlily'
        rad_ = 3.4 if kind == 'wlilyc' else 1.0
        if lr.uniform() < 0.65:                                       # (by a leaf's edge)
            p = pads[int(lr.integers(len(pads)))]
            a = lr.uniform(0, 2 * np.pi)
            dd = p['r'] + rad_ + lr.uniform(0.6, 7.0)
            x, z = p['at'][0] + np.cos(a) * dd, p['at'][1] + np.sin(a) * dd
        else:
            a = lr.uniform(0, 2 * np.pi)
            dd = lr.uniform(30.0, 140.0)
            x, z = cx + np.cos(a) * dd, cz + np.sin(a) * dd
        if min(np.hypot(x - q['at'][0], z - q['at'][1]) - q['r'] for q in pads) < rad_ + 0.4:
            continue
        if not off_walks(x, z, 2.2 + rad_):
            continue
        if any(np.hypot(x - mx, z - mz) < 4.5 + rad_ for mx, mz in moor):
            continue
        if float(F.sample(h, np.array([x]), np.array([z]))[0]) > -1.0:
            continue
        if any(np.hypot(x - pc['x'], z - pc['z']) < (1.6 if kind == 'wlily' else 3.0) + (1.0 if pc['m'] == 'lm/ga_wlily' else 3.0)
               for pc in site.pieces if pc['m'] in ('lm/ga_wlily', 'lm/ga_wlilyc', 'lm/ga_lily')):
            continue
        site.piece(f'lm/ga_{kind}', x, z, 0.05, lr.uniform(0, 6.28), scale=round(float(lr.uniform(0.8, 1.35)), 2))
        floats[kind] += 1
    xs = [p['at'][0] for p in pads]; zs = [p['at'][1] for p in pads]
    note = {'deck': DECK, 'levels': sorted(round(p['top'], 2) for p in pads), 'telescope_leaf': scope_pad['top'], 'water_lilies': floats, 'beach_stones': stones, 'gate_from_walk_m': round(float(best), 1), 'gate_ground_uneven_m': round(max(gg) - min(gg), 2), 'room_under_gateways_m': round(float(min(clear)), 2), 'steepest': round(float(steepest[0]), 2), 'pads': len(pads), 'raised': raised, 'huts': huts, 'wheels': wheels, 'canoes': canoes, 'lilies': lilies, 'walkways': len(walks) + 1, 'walk_pieces': n_walk, 'shore_walk_m': round(d_shore - 44 - 15, 1),
            'to_the_beach_deg': round(float(np.degrees(a0)), 0), 'across_m': [round(max(xs) - min(xs) + 24, 0), round(max(zs) - min(zs) + 24, 0)],
            'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'decks': len(site.decks)}
    return site, note


def po_koro(h, placed):
    """
    The carvers' village in its ring of rock (bible 5.3; kits/kit_koro_po.py). Its ground is layout.SITES' level
    oval of 250 by 200 m on the desert's edge. Pinnacles and low rocks close it round ("surrounded by huge rocks
    and there was only one entrance in"); the one gap looks down the road the Path of Prophecies comes by.
    The gate - "carved into the mouth of a large Matoran head" - is a cliff of the ring with the owner's Matoran head
    carved on its outer face and the way in cut through its mouth (tools/landmarks/po_rocks.py `gate`).
    Inside, a plan a village would have (the owner's direction): a main street of trodden earth from the gate to the
    open middle round the Po-Suva, Turaga Onewa's house across it; a market square off the street's north side,
    stalls under striped cloths round it and the carvers' half-cut heads along its back; the Koli field to the south
    side; little yards of houses, each joined by a lane of trodden earth to the street, the middle or another lane;
    every way edged with pebbles. The plan is this project's: no source gives one.
    """
    rng = np.random.default_rng(SEED + 3)
    S = L.SITES['po_koro']
    cx, cz = placed['sites']['po_koro']
    A, B = S['size'][0] / 2, S['size'][1] / 2
    site = Site('po_koro', (cx, cz), 190)
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    road = W.map_to_world(*next(m['at'] for m in L.LANDMARKS if m['id'] == 'path_of_prophecies'))
    g = np.array([road[0] - cx, road[1] - cz]); g /= np.linalg.norm(g)
    side = np.array([-g[1], g[0]])
    site.way_out = (g[0], g[1])
    at = lambda a, b: (cx + a, cz + b)                               # (the oval's long side lies east-west: layout gives no other axis)

    # ---- the ring of rock (tools/landmarks/po_rocks.py: baked sandstone, drawn as landmarks standing many times,
    # `lm/po_<piece>`, each on its own mound - the mound is what stops a body, so they have no obstacle here) ----
    ra, rb = A - 7.0, B - 7.0
    t = np.linspace(0, 2 * np.pi, 4001)
    ring = np.stack([ra * np.cos(t), rb * np.sin(t)], 1)
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(ring, axis=0).T))])
    t_gate = float(np.arctan2(g[1] / rb, g[0] / ra))                 # where the ring's outward normal looks down the road
    s_gate = float(np.interp(t_gate % (2 * np.pi), t, arc))
    point = lambda s_: (float(np.interp(s_ % arc[-1], arc, ring[:, 0])), float(np.interp(s_ % arc[-1], arc, ring[:, 1])))
    # each rock's half length along its own x (laid along the ring) and across it, and its top (po_rocks.py's sizes)
    ROCK = {'spire_a': (6.15, 4.35, 22.1), 'spire_b': (5.7, 3.2, 16.6), 'mesa_c': (9.85, 5.15, 9.1), 'boulder_d': (3.85, 2.6, 3.6)}
    GATE = 28.5                                                       # half the gate's cliff along the ring (it is 62 m: its two end spires touch the next rocks)

    def along(s_):
        a, b = point(s_)
        a2, b2 = point(s_ + 0.5)
        tg = np.array([a2 - a, b2 - b]); tg /= np.linalg.norm(tg)
        out = np.array([a / ra ** 2, b / rb ** 2]); out /= np.linalg.norm(out)
        return a, b, tg, out

    def rock(model, x, z, tg, k, jitter=0.2):
        """A rock of the ring, its long side along the ring (`tg`), its foot at the lowest ground under its ends."""
        hl = ROCK[model][0] * k
        y = min(ground(x + tg[0] * e, z + tg[1] * e) for e in (-hl * 0.8, 0.0, hl * 0.8))
        yaw = float(np.arctan2(-tg[1], tg[0])) + rng.uniform(-jitter, jitter) + (np.pi if rng.random() < 0.5 else 0.0)
        site.piece(f'lm/po_{model}', x, z, y, yaw, scale=k)

    order = ('spire_b', 'mesa_c', 'spire_a', 'boulder_d', 'spire_b', 'spire_a', 'mesa_c', 'spire_b', 'boulder_d', 'spire_a')
    s_, n_rock, first = s_gate + GATE, 0, True
    in_ring = []                                                      # the ring's rocks in order: (x, z, half length along the ring)
    while True:
        left = s_gate + arc[-1] - GATE - s_
        flank = first or left < 15.0                                  # the two that flank the gate are the tallest
        m = 'spire_a' if flank else order[n_rock % len(order)]
        k = 1.1 if flank else float(rng.uniform(0.8, 1.25))           # no two rocks of one size
        hl = ROCK[m][0] * k
        if s_ + hl * 0.8 > s_gate + arc[-1] - GATE + 2.0:
            break
        s_ += hl * 0.8                                                # (each one's end over the last one's: no body passes between two)
        a, b, tg, out = along(s_)
        push = 0.0 if flank else float(rng.uniform(-1.0, 4.0))        # ... nor all on one line
        x, z = at(a + out[0] * push, b + out[1] * push)
        rock(m, x, z, tg, k)
        in_ring.append((x, z, hl))
        if not flank and m != 'boulder_d' and rng.random() < 0.45:   # here and there a lower rock stands behind the first
            m2, k2 = ('spire_b', 'boulder_d')[int(rng.integers(0, 2))], float(rng.uniform(0.8, 1.3))
            d2 = push + ROCK[m][1] * k + ROCK[m2][1] * k2 + 1.5
            x2, z2 = at(a + out[0] * d2 + tg[0] * rng.uniform(-3, 3), b + out[1] * d2 + tg[1] * rng.uniform(-3, 3))
            rock(m2, x2, z2, tg, k2, jitter=0.6)
        first = False
        n_rock += 1
        s_ += hl * 0.8
    # the one way in: a cliff of the ring with a Matoran head carved huge on its outer face, the way through its mouth
    # (MNOG; research 3.5) - its face (its -z) out along the road, its foot at the lowest ground along the way through
    ga, gb = point(s_gate)
    gate = at(ga, gb)
    gy = min(ground(gate[0] + g[0] * e, gate[1] + g[1] * e) for e in (-11.0, -5.5, 0.0, 5.5, 11.0))
    site.piece('lm/po_gate', gate[0], gate[1], gy, facing(-g[0], -g[1]))
    site.keep += [(gate[0] + g[0] * k, gate[1] + g[1] * k, 14.0) for k in (18.0, 36.0)]
    for sx, model in ((-1, 'pennant_a'), (1, 'pennant_b')):           # two pennants mark the way in, inside the cliff
        x, z = gate[0] + side[0] * sx * 5.5 - g[0] * 14.0, gate[1] + side[1] * sx * 5.5 - g[1] * 14.0
        site.piece(f'koro_po/{model}', x, z, ground(x, z), facing(g[0], g[1]) + sx * 0.4)
        site.circle(x, z, 0.3, ground(x, z) + 6.0)

    # ---- the plan inside the ring (the owner: "the main street should be better highlighted, the stone statue
    # carvings next to market stalls in a dedicated small market district, the Koli field to one of the sides,
    # roads highlighted by pebbles that connect the houses: a place Matoran live in, with an actual layout").
    # Everything below is laid out in the village's own frame: u along the way in (g), v across it (side). ----
    c0 = np.array([cx, cz])
    P = lambda u, v: c0 + g * u + side * v
    UV = lambda w: (float((w - c0) @ g), float((w - c0) @ side))
    PLAZA, STREET, PAVE, LANE = 15.0, 7.0, 4.5, 1.8                   # the middle; the houses' setback, the paved half width, a lane's
    s_end = float(np.hypot(ga, gb)) - 18.0                            # (the street ends short of the way through the rock)
    MK = (43.0, 73.0, 4.0, 38.0)                                      # the market square (u0, u1, v0, v1): off the street's north side
    FU, FV, FL, FW = 6.0, -56.0, 46.0, 30.0                           # the Koli pitch: its middle, its length along u, width along v
    fc = P(FU, FV)
    PEB = 3.25                                                        # a pebble strip's pitch (po_rocks.py `pebbles`: 3.14 m)
    paint = []                                                        # the ground under it all (02_surface.py reads it)
    shape = lambda m, tone=None, **k: paint.append(dict(mat=m, **({'tone': tone} if tone else {}), **k))

    def seg_d(p, a, b):
        ab = b - a
        t = float(np.clip((p - a) @ ab / (ab @ ab), 0.0, 1.0))
        return float(np.hypot(*(p - a - ab * t))), a + ab * t

    def in_market(u, v, m=0.0):
        return MK[0] - m < u < MK[1] + m and MK[2] - m < v < MK[3] + m

    def in_field(u, v, mu=0.0, mv=0.0):
        return abs(u - FU) < FL / 2 + mu and abs(v - FV) < FW / 2 + mv

    def in_oval(w, inset):
        p = w - c0
        return (p[0] / (ra - inset)) ** 2 + (p[1] / (rb - inset)) ** 2 < 1

    # ---- the Koli field, to the south side: the pitch along the way in, a terrace along each long side ----
    for sg in (-1, 1):
        for k in (-1, 0, 1):
            p = fc + side * sg * (FW / 2 + 4.6) + g * k * 12.0
            site.piece('koro_po/terrace_a', p[0], p[1], ground(p[0], p[1]), facing(side[0] * sg, side[1] * sg))   # (it rises away from the pitch)
            site.box(p[0], p[1], 6.0, 3.2, facing(side[0] * sg, side[1] * sg), ground(p[0], p[1]) + 3.4)
    for k in np.arange(-FL / 2, FL / 2 + 0.1, 5.75):                  # low stones along the two long sides, under the terraces
        for sg in (-1, 1):
            p = fc + g * k + side * sg * (FW / 2 + 0.6)
            site.piece('koro_po/kerb_a', p[0], p[1], ground(p[0], p[1]), facing(g[0], g[1]))
    for k in np.arange(-FW / 2 + 3.0, FW / 2 - 2.9, 6.0):            # ... and across the two open ends
        for sg in (-1, 1):
            p = fc + g * sg * (FL / 2 + 0.6) + side * k
            site.piece('koro_po/kerb_a', p[0], p[1], ground(p[0], p[1]), facing(g[0], g[1]) + np.pi / 2)
    for sa, sb in ((-1, -1), (-1, 1), (1, -1), (1, 1)):               # a pennant at each corner
        p = fc + g * sa * (FL / 2 + 2.0) + side * sb * (FW / 2 + 2.0)
        site.piece('koro_po/pennant_a' if sa * sb > 0 else 'koro_po/pennant_b', p[0], p[1], ground(p[0], p[1]), rng.uniform(0, 6.28))
        site.circle(p[0], p[1], 0.3, ground(p[0], p[1]) + 6.0)
    shape('soil_trail', box=[*map(float, fc), float(g[0]), float(g[1]), FL / 2 + 1.0, FW / 2 + 1.0])

    # ---- the houses (tools/landmarks/village_po.py: baked sandstone domes, drawn as landmarks standing many times,
    # `lm/po_<piece>`; each stands on its own mound - its walls stop a body, its domes may be climbed - so it has no
    # obstacle here) ----
    # each piece's ground as circles (x, y, r) in its Blender frame (village_po.py; its doors toward +y, the -z here)
    FOOT = {'hut_a': [(0.0, 0.0, 4.8)], 'hut_b': [(-1.2, 0.4, 4.4), (3.7, -0.6, 3.2)],
            'hut_c': [(-5.0, 0.3, 4.8), (0.9, 0.0, 4.2), (5.9, -0.5, 3.3)], 'hut_d': [(0.0, 0.0, 3.2)],
            'turaga': [(0.0, 0.0, 6.0), (-6.4, -1.4, 3.9), (6.4, -1.4, 3.9)]}
    SPAN = {'hut_a': 9.6, 'hut_b': 12.4, 'hut_c': 20.6, 'hut_d': 6.4, 'turaga': 20.4}   # along its own x
    circles, lanes, yards, openings = [], [], [], []                  # houses' ground; lanes (a, b); yards; breaks in the pebble lines

    def feet(model, x, z, yaw):
        return [(np.array(local(x, z, yaw, bx, -by)), r) for bx, by, r in FOOT[model]]

    def free(model, x, z, yaw, street=True):
        """Whether the house may stand there: off the middle, the street, the market, the field, the lanes and the
        yards, inside the ring of rock, and a fighter's way (4 m) from every other house."""
        for w, r in feet(model, x, z, yaw):
            u, v = UV(w)
            if np.hypot(u, v) < PLAZA + r + 2.0:
                return False
            if street and u > 0 and abs(v) < STREET + r - 0.3:
                return False
            if in_market(u, v, 3.0 + r) or in_field(u, v, 6.0 + r, 11.5 + r) or not in_oval(w, 11.0 + r):
                return False
            if any(seg_d(w, a, b)[0] < r + LANE + 0.8 for a, b in lanes):
                return False
            if any(np.hypot(*(w - y_)) < 7.0 + r for y_ in yards):
                return False
            if any(np.hypot(*(w - q)) < r + rq + 4.0 for q, rq in circles):
                return False
        return True

    def house(model, x, z, yaw):
        fs = feet(model, x, z, yaw)
        # its foot at the lowest ground under it (a 1.2 m skirt goes under: no gap on a slope)
        y = min(ground(w[0], w[1]) for w, _ in fs)
        site.piece(f'lm/po_{model}', x, z, y, yaw)
        circles.extend(fs)
        return y

    built = {}
    # Onewa's house, across the middle from the way in, its door toward it; trodden earth from the middle to its door
    tx, tz = P(-(PLAZA + 9.0), 0.0)
    house('turaga', tx, tz, facing(-g[0], -g[1]))
    built['turaga'] = 1
    shape('soil_trail', disc=[*map(float, c0)], r=PLAZA)
    shape('soil_trail', path=[[*map(float, P(0.0, 0.0))], [*map(float, P(-PLAZA - 3.5, 0.0))]], w=5.0)
    # the main street: trodden earth from the middle to the way through the rock
    shape('soil_trail', path=[[*map(float, P(PLAZA - 2.0, 0.0))], [*map(float, P(s_end + 12.0, 0.0))]], w=2 * PAVE)

    # ---- the market: a square off the street's north side, stalls round it under striped cloths
    # (tools/landmarks/po_market.py) and the carvers' yard along its back (po_carvings.py: the blocks at five stages
    # of the work, every face toward the street) ----
    MU, MV = (MK[0] + MK[1]) / 2, (MK[2] + MK[3]) / 2
    shape('soil_trail', box=[*map(float, P(MU, MV)), float(g[0]), float(g[1]), (MK[1] - MK[0]) / 2, (MK[3] - MK[2]) / 2])
    w_ = P(MU, MK[3] - 4.5)
    site.piece('lm/po_carvings', w_[0], w_[1], min(ground(*P(MU + e, MK[3] - 4.5)) for e in (-9.0, 0.0, 9.0)), facing(-side[0], -side[1]))
    STALL = 1.0                                                       # (po_market.py is sized for a Matoran of 1.74 m: no scaling)
    stalls = [((MK[0] + 3.5, 20.0), g), ((MK[0] + 3.5, 28.5), g), ((MK[1] - 3.5, 20.0), -g), ((MK[1] - 3.5, 28.5), -g),
              ((MK[0] + 9.0, MK[2] + 9.0), -side), ((MK[1] - 9.0, MK[2] + 9.0), -side)]
    for k, ((u, v), d) in enumerate(stalls):                          # (its counter, its -z, toward d)
        w_ = P(u, v)
        site.piece(f"lm/po_stall_{'ab'[k % 2]}", w_[0], w_[1], min(ground(*(w_ + q)) for q in (g * 2.8, -g * 2.8, side * 2.8, -side * 2.8)) - 0.05, facing(-d[0], -d[1]), scale=STALL)
    openings.append((P((MK[0] + MK[1]) / 2, PAVE + 0.6), 16.0))       # (the square opens on the street: no pebbles there)

    # ---- the yards: little round yards in clusters, each joined by a lane to the street, the middle or another lane ----
    tries = 0
    while len(yards) < 9 and tries < 20000:
        tries += 1
        a_, k = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform(0.08, 0.7))
        y_ = np.array([cx + ra * k * np.cos(a_), cz + rb * k * np.sin(a_)])
        u, v = UV(y_)
        if np.hypot(u, v) < PLAZA + 14.0 or (u > 0 and abs(v) < STREET + 16.0) or in_market(u, v, 16.0) or in_field(u, v, 14.0, 17.0):
            continue
        if not in_oval(y_, 22.0) or any(np.hypot(*(y_ - q)) < 34.0 for q in yards) or np.hypot(*(y_ - c0 + g * (PLAZA + 9.0))) < 26.0:
            continue
        yards.append(y_)

    def clear_way(a, q, own):
        """A lane from a to q may run there: round the market, the field, Onewa's house and the other yards."""
        n = max(2, int(np.hypot(*(q - a)) / 1.0))
        for t in np.linspace(0.0, 1.0, n)[1:-1]:
            w = a + (q - a) * t
            if np.hypot(*(w - a)) < 6.5:
                continue
            u, v = UV(w)
            if in_market(u, v, 2.5) or in_field(u, v, 0.0, 8.0) or not in_oval(w, 14.0):
                return False
            if any(np.hypot(*(w - qq)) < rq + LANE + 1.0 for qq, rq in circles):
                return False
            if any(np.hypot(*(w - y2)) < 8.0 for y2 in yards if y2 is not own):
                return False
        return True

    def lane_from(a, own=None):
        u, v = UV(a)
        cands = [c0 + np.array([np.cos(t_), np.sin(t_)]) * PLAZA for t_ in np.linspace(0, 2 * np.pi, 72, endpoint=False)]
        if u > PLAZA and not in_market(u, v, 0.0):
            cands.append(P(float(np.clip(u, PLAZA + 3.0, s_end - 4.0)), np.sign(v) * PAVE))
        cands += [seg_d(a, la, lb)[1] for la, lb in lanes]
        for q in sorted(cands, key=lambda q: np.hypot(*(q - a))):
            if np.hypot(*(q - a)) < 75.0 and clear_way(a, q, own):
                lanes.append((a, q))
                openings.append((q, 3.0))
                shape('soil_trail', path=[[*map(float, a)], [*map(float, q)]], w=2 * LANE + 1.0)
                return q
        return None

    for y_ in sorted(yards, key=lambda y_: np.hypot(*(y_ - c0))):
        if lane_from(y_, y_) is None:
            yards[:] = [q for q in yards if q is not y_]
            continue
        shape('soil_trail', disc=[*map(float, y_)], r=6.5)
    lane_from(P(FU + FL / 2 + 1.0, FV))                               # the field's open east end, to the street

    # the street: both sides lined, the houses' doors on it, the tall rows first (not over the market or a lane)
    for sg, order in ((1, ('hut_c', 'hut_a', 'hut_b', 'hut_c', 'hut_a', 'hut_c', 'hut_b')), (-1, ('hut_a', 'hut_c', 'hut_b', 'hut_a', 'hut_c', 'hut_a', 'hut_c'))):
        s_ = PLAZA + 6.0 + (0.0 if sg > 0 else 3.5)
        yaw = facing(side[0] * sg, side[1] * sg)                      # (its door, its -z, toward the street)
        j = 0
        while j < len(order) and s_ < s_end:
            for model in dict.fromkeys((order[j], 'hut_a', 'hut_d')):   # (where the row's next will not go, a smaller one may)
                span = SPAN[model]
                depth = max(abs(by) + r for _, by, r in FOOT[model])
                c = P(s_ + span / 2, sg * (STREET + depth + rng.uniform(0.3, 1.6)))
                if s_ + span <= s_end and free(model, c[0], c[1], yaw, street=False):
                    house(model, c[0], c[1], yaw)
                    built[model] = built.get(model, 0) + 1
                    openings.append((P(s_ + span / 2, sg * (PAVE + 0.6)), 2.2))
                    j += 1
                    s_ += span + rng.uniform(3.8, 6.0)
                    break
            else:
                s_ += 2.0
    # round each yard, the doors on it, the yard left open toward its lane
    for n_y, y_ in enumerate(yards):
        q = next(b for a, b in lanes if a is y_)
        out = float(np.arctan2(*(q - y_)[::-1]))
        n = int(rng.integers(3, 6))
        models = [('hut_b', 'hut_a', 'hut_c')[n_y % 3]] + [('hut_d', 'hut_a', 'hut_d', 'hut_b', 'hut_d')[j % 5] for j in range(n - 1)]
        for j, model in enumerate(models):
            reach = max(np.hypot(bx, by) + r for bx, by, r in FOOT[model])
            for attempt in range(14):
                ang = out + np.radians(55.0) + j * np.radians(250.0) / max(1, n - 1) + rng.uniform(-0.15, 0.15)
                w = y_ + np.array([np.cos(ang), np.sin(ang)]) * (6.5 + reach * 0.75 + rng.uniform(0.0, 3.0) + attempt * 0.9)
                door = y_ - w; door /= np.linalg.norm(door)
                yaw = facing(-door[0], -door[1]) + rng.uniform(-0.2, 0.2)    # (its -z, its doors, toward the yard)
                if free(model, w[0], w[1], yaw):
                    house(model, w[0], w[1], yaw)
                    built[model] = built.get(model, 0) + 1
                    break

    # ---- pebbles edge every way (po_rocks.py `pebbles`: a 3 m strip of small boulders, sunk a hand) ----
    n_peb = 0

    def pebbles(a, b, off, own=None):
        nonlocal n_peb
        d = b - a
        L_ = float(np.hypot(*d))
        if L_ < PEB:
            return
        t_ = d / L_
        nrm = np.array([-t_[1], t_[0]])
        k = int(L_ // PEB)
        for i in range(k):
            # (the owner: fewer, and not in a line - here a stone, there two together, gaps between, each set a little
            # in or out of the way, turned and sized its own way)
            if rng.random() < 0.45:
                continue
            m = a + t_ * ((L_ - PEB * k) / 2 + PEB * (i + 0.5) + rng.uniform(-1.0, 1.0)) + nrm * (off + np.sign(off or 1) * rng.uniform(-0.45, 0.55))
            if any(np.hypot(*(m - q)) < rq for q, rq in openings) or any(np.hypot(*(m - q)) < rq + 0.6 for q, rq in circles):
                continue
            if any(seg_d(m, *ln)[0] < LANE + 0.9 for ln in lanes if ln is not own):
                continue                                              # (where another lane crosses or joins)
            yaw = float(np.arctan2(-t_[1], t_[0])) + (np.pi if rng.random() < 0.5 else 0.0) + rng.uniform(-0.45, 0.45)
            site.piece('lm/po_pebbles', m[0], m[1], ground(m[0], m[1]) - 0.12, yaw, scale=float(rng.uniform(0.7, 1.15)))
            n_peb += 1

    for sg in (-1, 1):                                                # the street's two edges
        pebbles(P(np.sqrt(PLAZA ** 2 - PAVE ** 2) + 1.0, sg * (PAVE + 0.6)), P(s_end + 4.0, sg * (PAVE + 0.6)), 0.0)
    for ln in lanes:                                                  # each lane's, from its yard's edge to where it joins
        a, b = ln
        d = (b - a) / np.linalg.norm(b - a)
        for sg in (-1, 1):
            pebbles(a + d * 6.5, b - d * 1.5, sg * (LANE + 0.35), own=ln)
    ring_n = int(2 * np.pi * (PLAZA + 0.6) / PEB)                     # round the middle
    for i in range(ring_n):
        t0, t1 = 2 * np.pi * i / ring_n, 2 * np.pi * (i + 1) / ring_n
        a = c0 + np.array([np.cos(t0), np.sin(t0)]) * (PLAZA + 0.6)
        b = c0 + np.array([np.cos(t1), np.sin(t1)]) * (PLAZA + 0.6)
        m = (a + b) / 2
        u, v = UV(m)
        if (u > 0 and abs(v) < PAVE + 2.6) or (u < 0 and abs(v) < 4.0):   # (the street and Onewa's door)
            continue
        pebbles(a, b, 0.0)
    PAINT.extend(dict(s, site='po_koro') for s in paint)
    huts = circles
    lo = [ground(*at(ra * 0.9 * np.cos(q), rb * 0.9 * np.sin(q))) for q in np.linspace(0, 6.28, 60)]
    # No body passes between two rocks of the ring: where two stand apart (they are set unevenly), boulders lie
    # between them, wide enough to touch both.
    closed = [in_ring[0]]
    for a_, b_ in zip(in_ring[:-1], in_ring[1:]):
        room_ = float(np.hypot(b_[0] - a_[0], b_[1] - a_[1]) - a_[2] - b_[2])
        if room_ > -0.5:
            d_ = np.array([b_[0] - a_[0], b_[1] - a_[1]]); d_ /= np.linalg.norm(d_)
            mx, mz = a_[0] + d_[0] * (a_[2] + room_ / 2), a_[1] + d_[1] * (a_[2] + room_ / 2)
            kf = max(1.0, (room_ / 2 + 1.2) / ROCK['boulder_d'][0])
            rock('boulder_d', mx, mz, d_, kf)
            closed.append((mx, mz, ROCK['boulder_d'][0] * kf))
        closed.append(b_)
    # how much room is left between each thing of the ring and the next (less than nothing: they touch)
    room = [float(np.hypot(b_[0] - a_[0], b_[1] - a_[1]) - a_[2] - b_[2]) for a_, b_ in zip(closed[:-1], closed[1:])]
    way_in = float(np.hypot(in_ring[0][0] - in_ring[-1][0], in_ring[0][1] - in_ring[-1][1]) - in_ring[0][2] - in_ring[-1][2])
    note = {'ground': [round(min(lo), 1), round(max(lo), 1)], 'ring_pieces': len(closed), 'widest_room_between_two_rocks_m': round(max(room), 2), 'room_for_the_gate_m': round(way_in, 1), 'gate': [round(gate[0], 2), round(gate[1], 2), round(gy, 2)], 'houses': built, 'yards': len(yards), 'lanes': len(lanes), 'pebble_strips': n_peb, 'stalls': len(stalls), 'field_m': [FL, FW],
            'way_out': [round(float(g[0]), 2), round(float(g[1]), 2)], 'pieces': len(site.pieces), 'obstacles': len(site.obstacles)}
    return site, note


def le_koro(h, placed):
    """
    The village in the treetops (bible 5.4; the owner: "multiple platforms of various elevation connected to each
    other with bridges made of ropes and wood", "make the spiral stair not reach all the way to the ground and make the
    tree climbable to reach it", the lift "so even dreadnought can stand on it"; research 03-le-ko-onu-kini.md 1.8).
    Its ground is layout.SITES' 220 by 220 m of marsh beside Lake Kanae: nothing is levelled, the village hangs over it
    in three storeys on giant trees (06_scatter.py plants them: tools/envassets/le_giants.py, the MegaKit's style).

      - the great tree: a spiral stair round its column (tools/landmarks/village_le.py `stair`, a quarter turn of
        1.85 m a piece) from a landing 9 m up - reached by its climb, a pillar of strangler roots up its side - past
        the lower tier, to the plaza, on to the upper;
      - the lower tier: a deck beside the stair, carried by a tree of its own, and a rope bridge to a hut's deck;
      - the plaza: 32 m across, eight sectors, three carrying trees round it and the great tree; the Suva in its
        middle; rope bridges out to three huts' decks, each carried by a tree of its own; the lift's wheel on its rim,
        its basket on the forest floor under it (the Dreadnought stands in it; it does not run yet: the design for it
        is in design/mata-nui/MATA_NUI_VILLAGE_MEASUREMENTS.md, Le-Koro);
      - the upper tier: a deck round the great tree at the stair's head, Turaga Matau's house and the Gukko perch.

    Angles here are the world's polar angle `a` of the direction D(a) = (cos a, -sin a) (x, z): a piece turned `yaw`
    has its own +x along D(yaw) and its front (+y in village_le.py, the game's -z) along D(yaw + 90 deg), so a
    piece's own angle t (from its +x toward its +y) lies at world angle yaw + t.
    """
    rng = np.random.default_rng(SEED + 4)
    cx, cz = placed['sites']['le_koro']
    c0 = np.array([cx, cz])
    site = Site('le_koro', (cx, cz), 110)
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    water = np.load(f'{W.OUT}/terrain.npz')['water_mask'].astype(np.float32)
    wet = lambda x, z: float(F.sample(water, np.array([x]), np.array([z]))[0]) > 0.5
    deg = np.radians
    D = lambda a: np.array([np.cos(a), -np.sin(a)])
    ang = lambda v: float(np.arctan2(-v[1], v[0]))                     # the angle of a direction (x, z)
    # (village_le.py's measures: keep them in step)
    DECK_R, TRUNK_GAP, PLAZA_R, COLUMN_R = 7.5, 0.3, 16.0, 3.8
    S_IN, S_OUT, S_RISE = 3.9, 6.5, 1.85
    CLIMB_W, CLIMB_D, CLIMB_H = 4.0, 3.9, 9.0                          # (the pillar drawn is 2.6 m deep, stood 1.5 times as deep: room on its top for the Dreadnought to pull himself up)
    BRIDGE = {'bridge_s': 11.0, 'bridge_l': 17.0}
    SAG = {'bridge_s': 0.4, 'bridge_l': 0.6}
    RISE = {'bridge_s': 2.0, 'bridge_l': 3.0}                         # (a bridge climbs: the owner, "each platform should be on different levels")
    POD_R, POD_FLOOR, POD_WALL, POD_GAP = 3.9, 0.45, 0.9, 3.0
    R_TREE = {'giant_lk_tree_a': 2.8, 'giant_lk_tree_b': 2.5, 'giant_lk_great': COLUMN_R}
    HUTS = {'hut': [(0.0, 0.0, 2.5, 4.9)], 'hut3': [(0.0, 0.0, 2.6, 5.3), (2.9, -1.2, 1.9, 3.8), (-2.6, -1.4, 1.7, 3.4)],
            'matau': [(0.0, 0.0, 3.4, 6.9), (3.9, -1.0, 2.1, 4.3), (-3.8, -1.3, 2.0, 4.0)]}

    def toward(route):
        P = np.array(placed['routes'][route], float)[:, :2]
        d = np.hypot(P[:, 0] - cx, P[:, 1] - cz)
        q = P[d > 125][np.argmin(d[d > 125])]
        return (q - c0) / np.linalg.norm(q - c0)
    north = toward('kini_le')
    site.way_out = (north[0], north[1])

    def put(name, at, y, yaw, scale=1.0, sz=1.0):
        site.piece(f'lm/le_{name}', at[0], at[1], y, yaw, scale, sz=sz)

    def local_pt(at, yaw, bx, by, s=1.0):
        """A point of a piece's own frame (village_le.py's x, y) in the world."""
        return np.asarray(at, float) + D(yaw) * bx * s + D(yaw + np.pi / 2) * by * s

    # ---- the storeys' heights: the plaza 24 m up (the Suva on it: game_export.mjs LE-SUVA), the stair's quarter
    # turns between them
    Y_M = round(ground(cx, cz) + 24.0, 2)
    Y_L = round(Y_M - 6 * S_RISE, 2)
    Y_LAND = round(Y_L - 2 * S_RISE, 2)
    Y_U = round(Y_M + 5 * S_RISE, 2)
    N_Q = 13                                                          # quarters: 2 to the lower tier, 6 to the plaza, 5 to the upper

    # ---- the great tree: beside the plaza, its rim touching the stair's outer edge where the stair comes up level
    # with it; on the side whose forest floor is driest (the climb's foot, the lift's basket)
    D_M = S_OUT + 0.1 + PLAZA_R                                       # (the plaza's walk overlaps the stair's by 0.1 m)
    best = None
    for a_g in np.radians(np.arange(0, 360, 15)):
        g = c0 + D(a_g) * D_M
        a_m = a_g + np.pi                                             # from the great tree, the plaza's way
        lift = c0 + D(a_m + deg(225)) * (PLAZA_R + 4.2)
        dry = sum(not wet(*(p + D(t) * r)) for p in (g + D(a_m - deg(26)) * 7.0, lift) for t in np.linspace(0, 6.28, 8, endpoint=False) for r in (0.0, 3.0, 6.0))
        dry += sum(not wet(*(g + D(t) * 9.0)) for t in np.linspace(0, 6.28, 12, endpoint=False))
        off_way = 1.0 - abs(float(np.dot(D(a_g), north)))            # (not on the way in from Kini-Nui)
        score = dry + 4.0 * off_way
        if best is None or score > best[0]:
            best = (score, a_g)
    a_g = best[1]
    T0 = c0 + D(a_g) * D_M
    a_M = a_g + np.pi                                                 # the stair meets the plaza here (seen from the tree)
    a_S = a_M                                                         # the stair's foot: a whole number of turns below the plaza
    a_L = a_S + np.pi                                                 # ... the lower tier, two quarters up
    a_U = a_S + N_Q * np.pi / 2                                       # ... its head, the upper tier
    a_C = a_S - deg(26)                                               # the climb: its face looks this way, its landing reaches the stair's foot
    yg = ground(*T0)
    site.tree('giant_lk_great', T0[0], T0[1], 0.5, a_C)               # (the tree's climb gap is its own +x: the climb stands in it)
    site.circle(T0[0], T0[1], COLUMN_R + 0.15, Y_U + 6.0, foot=yg + 4.0)   # its column (its buttresses: 06_scatter.py's fit)

    # the climb: its face at the column's surface + CLIMB_D, its landing's top Y_LAND
    yaw_c = a_C - np.pi / 2
    C = T0 + D(a_C) * (COLUMN_R + CLIMB_D)
    put('climb', C, Y_LAND - CLIMB_H, yaw_c, sz=CLIMB_D / 2.6)
    face_yaw = facing(*D(a_C))                                        # (the game's yaw: its face looks out along D(a_C))
    blk = local_pt(C, yaw_c, 0.0, -CLIMB_D / 2)
    climb_block = {'id': 'le_climb', 'x': round(float(blk[0]), 2), 'z': round(float(blk[1]), 2), 'yaw': round(face_yaw, 4),
                   'w': CLIMB_W, 'd': CLIMB_D, 'h': CLIMB_H, 'base': round(Y_LAND - CLIMB_H, 2), 'climb': True, 'ledge': True, 'look': 'site'}
    land = local_pt(C, yaw_c, -0.3, -2.05)
    site.decks.append({'shape': 'box', 'x': round(float(land[0]), 2), 'z': round(float(land[1]), 2), 'hx': 2.5, 'hz': 2.2, 'yaw': round(yaw_c, 4),
                       'top': Y_LAND, 'rise': 0.0, 'rail': True, 'thick': 0.4, 'id': 'le_landing'})
    site.keep.append((C[0] + D(a_C)[0] * 4.0, C[1] + D(a_C)[1] * 4.0, 7.0))

    # the stair: quarters round the column, its rail in eighths (none where a deck meets it)
    for k in range(N_Q):
        put('stair', T0, Y_LAND + k * S_RISE, a_S + k * np.pi / 2)
    open_at = {3, 4, 15, 16, 2 * N_Q - 1}                              # (beside the lower tier, the plaza, the head)
    for j in range(2 * N_Q):
        if j not in open_at:
            put('stair_rail', T0, Y_LAND + j * S_RISE / 2, a_S + j * np.pi / 4)
    R_MID = (S_IN + S_OUT) / 2
    stair_pts = [{'x': round(float((T0 + D(a_S + deg(30 * k)) * R_MID)[0]), 2), 'y': round(Y_LAND + k * S_RISE / 3, 2),
                  'z': round(float((T0 + D(a_S + deg(30 * k)) * R_MID)[1]), 2)} for k in range(3 * N_Q + 1)]
    site.decks.append({'shape': 'path', 'points': stair_pts, 'width': 3.0, 'rail': True, 'thick': 0.4, 'id': 'le_stair'})

    decks = []                                                        # [centre, radius, top, [(angle, half width of its gap)]]
    deck_ids = []
    mouths = {}                                                       # deck -> [(angle, half width)]: where a way comes onto it (bridge, stair)

    def deck(c, top, yaw, ident, r=DECK_R, piece='deck'):
        if piece:
            put(piece, c, top, yaw, r / DECK_R)
        site.decks.append({'shape': 'disc', 'x': round(float(c[0]), 2), 'z': round(float(c[1]), 2), 'r': round(r - 0.05, 2), 'top': top,
                           'rail': True, 'thick': 0.8, 'id': ident})
        decks.append([np.asarray(c, float), r, top, []])
        deck_ids.append(ident)
        return len(decks) - 1

    def carried(c, a_out, top, tree, ident):
        """A deck lashed beside a tree that stands beyond it along D(a_out): the tree planted, the deck's braces into it."""
        t = c + D(a_out) * (DECK_R + TRUNK_GAP + R_TREE[tree])
        site.tree(tree, t[0], t[1], 0.5, float(rng.uniform(0, 6.28)))
        i = deck(c, top, a_out + np.pi, ident)                        # (its braces on its own -x: toward the tree)
        decks[i][3].append((a_out, deg(34)))
        return i

    def bridge(i, j, kind, ident):
        """A rope bridge from deck i's rim to deck j's, scaled to the gap."""
        (ca, ra, ya, ga), (cb, rb, yb, gb) = decks[i][:4], decks[j][:4]
        d = cb - ca
        dist = float(np.linalg.norm(d))
        u = d / dist
        gap = dist - ra - rb
        s = gap / BRIDGE[kind]
        assert 0.85 <= s <= 1.18, (ident, gap, kind)
        dy = yb - ya
        assert abs(abs(dy) - RISE[kind] * s) < 0.03, (ident, dy, RISE[kind] * s)
        mid = ca + u * (ra + gap / 2)
        # (its low end, the piece's -y, at the lower deck)
        put(kind, mid, min(ya, yb), ang(u) - np.pi / 2 if dy > 0 else ang(u) + np.pi / 2, s)
        pts = []
        for q in np.linspace(-1, 1, 7):
            p = mid + u * q * (gap / 2 + 0.6)
            f = min(1.0, max(0.0, (q * (gap / 2 + 0.6) + gap / 2) / gap))
            sag = SAG[kind] * s * max(0.0, 1 - q * q * (gap / 2 + 0.6) ** 2 / (gap / 2) ** 2)
            pts.append({'x': round(float(p[0]), 2), 'y': round(ya + dy * f - sag, 2), 'z': round(float(p[1]), 2)})
        site.decks.append({'shape': 'path', 'points': pts, 'width': 2.0 * s, 'rail': True, 'thick': 0.3, 'id': ident})
        ga.append((ang(u), float(np.arcsin(min(1.0, 1.6 * s / ra)))))
        gb.append((ang(-u), float(np.arcsin(min(1.0, 1.6 * s / rb)))))
        mouths.setdefault(i, []).append(ga[-1])
        mouths.setdefault(j, []).append(gb[-1])
        return round(gap, 1)

    def hut(model, c, door_a, top, back=0.0):
        """A house on a deck, its door looking along D(door_a) (onto the deck), drawn `back` m from its middle the other way."""
        w = c - D(door_a) * back
        yaw = door_a - np.pi / 2
        put(model, w, top, yaw)
        for bx, by, r, tall in HUTS[model]:
            p = local_pt(w, yaw, bx, by)
            site.circle(p[0], p[1], r * 0.95, top + tall, foot=top)
        return w

    # ---- the plaza: eight sectors, the first facing the great tree; the carrying trees at the middles of the 3rd,
    # 5th and 7th (with the great tree, four round it)
    plaza = deck(c0, Y_M, 0.0, 'le_plaza', r=PLAZA_R, piece=None)
    p0 = a_g - deg(22.5)
    carriers = (2, 4, 6)
    for k in range(8):
        put('sector_b' if k in carriers else 'sector', c0, Y_M, p0 + deg(45 * k))
    for k in carriers:
        a = a_g + deg(45 * k)
        t = c0 + D(a) * (PLAZA_R + TRUNK_GAP + R_TREE['giant_lk_tree_a'])
        site.tree('giant_lk_tree_a', t[0], t[1], 0.5, float(rng.uniform(0, 6.28)))
        decks[plaza][3].append((a, deg(10)))
    decks[plaza][3].append((a_g, deg(7)))                             # (the stair: there the plaza's rim is open)
    mouths.setdefault(plaza, []).append((a_g, deg(7)))

    # the huts' decks off the plaza, on the sectors' middles between the carrying trees
    huts_m = []
    # (each on a level of its own: up or down from the plaza by its bridge's climb)
    for k, kind, model, sg in ((3, 'bridge_l', 'hut3', 1), (5, 'bridge_s', 'hut', -1), (7, 'bridge_l', 'hut', -1)):
        a = a_g + deg(45 * k)
        s = float(rng.uniform(0.94, 1.06))
        c = c0 + D(a) * (PLAZA_R + BRIDGE[kind] * s + DECK_R)
        top = round(Y_M + sg * RISE[kind] * s, 2)
        i = carried(c, a, top, 'giant_lk_tree_b', f'le_deck_{k}')
        bridge(plaza, i, kind, f'le_bridge_{k}')
        hut(model, c, a + np.pi, top, back=1.6)                      # (toward its tree; its door to the bridge)
        huts_m.append((i, a))

    # ---- the lower tier: a deck beside the stair (its rim at the stair's edge, two quarters up), carried by a tree
    # beyond it; a bridge on to a hut's deck
    Lc = T0 + D(a_L) * (S_OUT + 0.1 + DECK_R)
    low = carried(Lc, a_L, Y_L, 'giant_lk_tree_a', 'le_lower')
    decks[low][3].append((a_L + np.pi, deg(14)))                      # (the stair)
    mouths.setdefault(low, []).append((a_L + np.pi, deg(14)))
    hut('hut3', Lc, a_L + np.pi, Y_L, back=1.8)                       # (its doors to the stair)
    best_l = None
    for sg in (-1, 1):
        a = a_L + sg * deg(70)
        c = Lc + D(a) * (2 * DECK_R + BRIDGE['bridge_s'])
        dry = sum(not wet(*(c + D(a) * 10.3 + D(t) * 4.0)) for t in np.linspace(0, 6.28, 8, endpoint=False))
        clear = min(np.linalg.norm(c - q[0]) for q in decks)
        if best_l is None or (dry, clear) > best_l[:2]:
            best_l = (dry, clear, a, c)
    a_l2, c_l2 = best_l[2], best_l[3]
    Y_L2 = round(Y_L + RISE['bridge_s'], 2)
    low2 = carried(c_l2, a_l2, Y_L2, 'giant_lk_tree_b', 'le_lower_2')
    bridge(low, low2, 'bridge_s', 'le_bridge_lower')
    hut('hut', c_l2, a_l2 + np.pi, Y_L2, back=1.6)

    # ---- the upper tier: round the great tree at the stair's head, Matau's house, the Gukko perch
    # (a deck drawn 1.2 times: Matau's house is the largest, and the Dreadnought walks round it)
    UR = DECK_R * 1.2
    a_up = a_U + deg(25)
    Uc = T0 + D(a_up) * (COLUMN_R + TRUNK_GAP * 1.2 + UR)
    up = deck(Uc, Y_U, a_up, 'le_upper', r=UR)
    head = T0 + D(a_U) * R_MID
    decks[up][3].append((a_up + np.pi, deg(12)))                      # (the trunk)
    decks[up][3].append((ang(head - Uc), deg(15)))                    # (the stair's head)
    mouths.setdefault(up, []).append((ang(head - Uc), deg(15)))
    hut('matau', Uc, a_up, Y_U, back=1.5)
    perch = Uc + D(a_up + deg(80)) * (UR - 2.0)
    put('perch', perch, Y_U, a_up)
    site.circle(perch[0], perch[1], 0.45, Y_U + 5.0, foot=Y_U)

    # ---- the lift: its wheel on the plaza's rim, its basket on the forest floor under it (open on top: the
    # Dreadnought stands in it; the entrance looking out)
    a_lift = a_g + deg(45)
    rim = c0 + D(a_lift) * (PLAZA_R - 0.2)
    put('gantry', rim, Y_M, a_lift - np.pi / 2)
    legs = local_pt(rim, a_lift - np.pi / 2, 0.0, -1.7)
    site.box(legs[0], legs[1], 1.45, 1.55, a_lift - np.pi / 2, Y_M + 3.4, foot=Y_M)
    pod = c0 + D(a_lift) * (PLAZA_R - 0.2 + POD_R + 0.3)
    yp = min(ground(*(pod + D(t) * r)) for t in np.linspace(0, 6.28, 12, endpoint=False) for r in (0.0, 2.0, POD_R))
    put('lift', pod, yp, a_lift - np.pi / 2)
    site.decks.append({'shape': 'disc', 'x': round(float(pod[0]), 2), 'z': round(float(pod[1]), 2), 'r': POD_R - 0.2, 'top': round(yp + POD_FLOOR, 2), 'id': 'le_lift'})
    gap = POD_GAP / POD_R / 2
    for t in np.linspace(np.pi / 2 + gap + 0.2, np.pi / 2 + 2 * np.pi - gap - 0.2, 12):
        p = local_pt(pod, a_lift - np.pi / 2, np.cos(t) * POD_R, np.sin(t) * POD_R)
        site.box(p[0], p[1], 0.18, 1.1, a_lift - np.pi / 2 + t, yp + POD_FLOOR + POD_WALL)
    site.keep.append((pod[0], pod[1], POD_R + 3.0))
    lift_ = {'pod': [round(float(pod[0]), 2), round(yp, 2), round(float(pod[1]), 2)], 'floor': round(yp + POD_FLOOR, 2), 'dock': Y_M, 'yaw': round(float(a_lift - np.pi / 2), 4)}

    # ---- the rails: round every deck's rim, open where a bridge lands, a trunk stands, the stair meets it
    rails = 0
    def merged(gaps):
        """The gaps in a rim as [start, width] (radians), overlapping ones joined."""
        iv = sorted([(g - w) % (2 * np.pi), 2 * w] for g, w in gaps)
        out = []
        for a0, wide in iv + [[a + 2 * np.pi, w] for a, w in iv]:
            if out and a0 <= out[-1][0] + out[-1][1]:
                out[-1][1] = max(out[-1][1], a0 + wide - out[-1][0])
            elif not out or a0 < iv[0][0] + 2 * np.pi:
                out.append([a0, wide])
        if len(out) > 1 and out[-1][0] + out[-1][1] > out[0][0] + 2 * np.pi:      # (the last runs into the first)
            out[0] = [out[-1][0] - 2 * np.pi, out[0][0] + out[0][1] - (out[-1][0] - 2 * np.pi)]
            out.pop()
        return [(a % (2 * np.pi), w) for a, w in out]

    for c, r, top, gaps in decks:
        rr = r - 0.35
        shut = merged(gaps)
        for k, (a0, wide) in enumerate(shut):
            nxt = shut[(k + 1) % len(shut)][0]
            free = (nxt - (a0 + wide)) % (2 * np.pi) if len(shut) > 1 else 2 * np.pi - wide
            arc = free * rr
            if arc < 1.6:
                continue
            n = max(1, int(round(arc / 3.0)))
            for q in range(n):
                a = a0 + wide + free * (q + 0.5) / n
                put('rail', c + D(a) * rr, top, a + np.pi / 2, float(np.clip(arc / (n * 3.0), 0.8, 1.25)))
                rails += 1

    # ---- what hangs and stands about: dangling huts under the plaza's rim (doors toward a hut's deck across the
    # gap), curtains of vines under every rim, lanterns, the drums by the Suva
    hung = 0
    for i, a in huts_m[:2]:
        w = c0 + D(a - deg(13)) * (PLAZA_R - 3.2)
        put('hut_hang', w, Y_M - 0.5, a - deg(13) - np.pi / 2)
        hung += 1
    for c, r, top, gaps in decks:
        n = 6 if r > 10 else 2
        for q in range(n):
            a = float(rng.uniform(0, 2 * np.pi))
            if any(abs((a - g + np.pi) % (2 * np.pi) - np.pi) < w + deg(8) for g, w in gaps):
                continue
            put('vines', c + D(a) * (r - 0.6), top - 0.45, a + np.pi / 2)
    # (and over the Le-Wahi tunnel's mouth, the owner's: the same vines, from the brow of its rock)
    le = next(m for m in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'landmarks.json')))['landmarks'] if m['id'] == 'onu_mouth_le')
    for bx, by, up, s_ in ((-5.1, 1.7, 8.2, 0.95), (-1.9, 2.1, 9.0, 0.6), (1.2, 1.9, 9.1, 0.52), (3.9, 1.7, 8.5, 0.85), (6.3, 1.2, 6.9, 0.7)):
        w_ = np.array([le['at'][0], le['at'][2]]) + np.array(local(0.0, 0.0, le['yaw'], bx, -by))
        site.piece('lm/le_vines', w_[0], w_[1], le['at'][1] + up, le['yaw'], scale=s_, air=True)
    dr = c0 + D(a_g + deg(112)) * 8.0
    put('drums', dr, Y_M, a_g + deg(112) - np.pi / 2)
    site.box(dr[0], dr[1], 1.7, 0.6, a_g + deg(112) - np.pi / 2, Y_M + 1.5, foot=Y_M)

    # what a body must be able to walk: from the climb's landing up the stair onto each storey (walkcheck.mjs); the
    # climb itself is a face (src/js/traversal/routesData.js `le_climb`)
    on_stair = lambda q: [[p['x'], p['z']] for p in stair_pts[:q + 1]]
    lp = [round(float(land[0]), 2), round(float(land[1]), 2)]
    rp = lambda q: [round(float(q[0]), 2), round(float(q[1]), 2)]
    toward = lambda p_, q, d: np.array([p_['x'], p_['z']]) + (q - np.array([p_['x'], p_['z']])) / np.linalg.norm(q - np.array([p_['x'], p_['z']])) * d
    # (each walk ends where a body goes: on the deck past the stair's head, before a hut's door - not into the Suva,
    # the drums or a hut in a deck's middle)
    site.climbs.append({'id': 'le_stair_plaza', 'points': [lp] + on_stair(24) + [rp(toward(stair_pts[24], c0, 4.0))], 'to': Y_M, 'from': Y_LAND + 0.1})
    da = (a_l2 - (a_L + np.pi) + np.pi) % (2 * np.pi) - np.pi                 # round the lower deck's rim, hut3 at its middle
    rim = [rp(Lc + D(a_L + np.pi + da * t) * (DECK_R - 1.3)) for t in np.linspace(0.0, 1.0, 8)]
    site.climbs.append({'id': 'le_stair_lower', 'points': [lp] + on_stair(6) + rim + [rp(c_l2 + D(a_l2 + np.pi) * (DECK_R - 0.8)),
                        rp(c_l2 + D(a_l2 + np.pi) * (DECK_R - 2.6))], 'to': Y_L2, 'from': Y_LAND + 0.1})
    site.climbs.append({'id': 'le_stair_upper', 'points': [lp] + on_stair(3 * N_Q) + [rp(toward(stair_pts[3 * N_Q], Uc, 3.0))], 'to': Y_U, 'from': Y_LAND + 0.1})

    # ---- lanterns where light is wanted, as a village would hang them: at the head of every bridge and of the stair
    # (a lamp to cross by), beside the lift's wheel, beside Matau's door, at the end of the drums (the drummers lit,
    # their place behind the drums kept clear). Each on the rim's side of its mouth that keeps clear of every hut,
    # trunk and prop on its deck (0.7 m) and of every walk above (the Dreadnought's 1.35 m and the lamp's 0.3 m)
    walks = [np.array(w['points'], float) for w in site.climbs]
    def clearance(p, top):
        """(the gap to the nearest solid standing on this deck, the gap to the nearest walk)"""
        best = 99.0
        for o in site.obstacles:
            if o.get('foot', -1e9) > top + 2.0 or o['top'] < top + 0.3:
                continue
            q = p - np.array([o['x'], o['z']])
            if o['shape'] == 'circle':
                d = float(np.linalg.norm(q)) - o['r']
            else:
                u, v = abs(float(q @ D(o['yaw']))), abs(float(q @ D(o['yaw'] + np.pi / 2)))
                d = float(np.hypot(max(u - o['hx'], 0.0), max(v - o['hz'], 0.0)))
            best = min(best, d)
        way = 99.0
        for P in walks:
            for a_, b_ in zip(P[:-1], P[1:]):
                ab = b_ - a_
                t = float(np.clip((p - a_) @ ab / max(ab @ ab, 1e-9), 0.0, 1.0))
                way = min(way, float(np.linalg.norm(p - (a_ + ab * t))))
        return best - 0.3, way - 0.3
    lanterns, lamp_log = 0, []
    def lamp(cands, top, why, c):
        """The first of `cands` (in order of preference) that keeps clear; else the clearest of them, logged."""
        nonlocal lanterns
        scored = [(p, *clearance(p, top)) for p in cands]
        ok = [q for q in scored if q[1] >= 0.7 and q[2] >= 1.55]
        p, solid, way = ok[0] if ok else max(scored, key=lambda q: min(q[1] / 0.7, q[2] / 1.55))
        put('lantern', p, top, ang(p - c) + np.pi)                     # (as before: its face to the deck's middle)
        site.circle(p[0], p[1], 0.3, top + 3.0, foot=top)
        lanterns += 1
        lamp_log.append({'why': why, 'at': [round(float(p[0]), 2), round(float(p[1]), 2), top], 'solid': round(solid, 2), 'walk': round(way, 2), 'ok': bool(ok)})
    for i, (c, r, top, gaps) in enumerate(decks):
        rr = r - (1.2 if r > 10 else 0.75)
        for g, gw in mouths.get(i, []):
            cands = [c + D(g + sg * (gw + deg(dd))) * rr for dd in (12, 20, 28, 36) for sg in (1, -1)]
            lamp(cands, top, f'{deck_ids[i]} mouth {round(float(np.degrees(g)) % 360)}', c)
    # the lift's wheel: beside it on the plaza's rim
    lamp([c0 + D(a_lift + sg * deg(dd)) * (PLAZA_R - 1.2) for dd in (9, 13, 17) for sg in (1, -1)], Y_M, 'lift', c0)
    # Matau's door: before it, to one side of the way out of it
    door = Uc + D(a_up) * (3.4 - 1.5 + 1.4)
    lamp([door + D(a_up + sg * np.pi / 2) * dd for dd in (2.2, 2.8, 3.4) for sg in (-1, 1)], Y_U, 'matau door', Uc)
    # the drums: at one end of their row
    lamp([dr + D(a_g + deg(112) - np.pi / 2) * sg * (1.7 + dd) + D(a_g + deg(112)) * 0.4 for dd in (0.9, 1.4) for sg in (1, -1)], Y_M, 'drums', c0)

    note = {'ground_under_it': [round(min(ground(*(c0 + D(a) * r)) for a in np.linspace(0, 6.28, 24) for r in (10, 30, 50)), 1), round(max(ground(*(c0 + D(a) * r)) for a in np.linspace(0, 6.28, 24) for r in (10, 30, 50)), 1)],
            'storeys': {'landing': Y_LAND, 'lower': Y_L, 'lower_2': Y_L2, 'plaza': Y_M, 'upper': Y_U, 'huts_decks': [decks[i][2] for i, _ in huts_m]}, 'great_tree': [round(float(T0[0]), 2), round(yg, 2), round(float(T0[1]), 2)],
            'landing_over_ground': round(Y_LAND - ground(*C), 2), 'stair_quarters': N_Q, 'trees': len(site.trees), 'decks': len(decks), 'rails': rails,
            'huts_hanging': hung, 'lanterns': lanterns, 'lamps': lamp_log, 'lift': lift_, 'climb_block': climb_block,
            'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'walk_decks': len(site.decks)}
    return site, note


def ko_koro(h, placed):
    """
    The village under the ice (design/mata-nui/KO_KORO_CITY.md: the texts' and the 2001 game's): between two glaciers, behind a
    chasm crossed by a bridge of ice and a wall with one gate; the Sanctum at its head under the block of ice that parted the
    glaciers; a tunnel from the Sanctum's court out to the Drifts. Its plan is tools/landmarks/ko_plan.py's
    (data/ko_koro_plan.json), its ground ko_ground.py's, its pieces ko_city.py's and ko_ice.py's: `lm/ko_<piece>`.

    The plan's frame: X east, Y north, Z over the plaza; the site's middle its 0.
    """
    here = os.path.dirname(os.path.abspath(__file__))
    P = json.load(open(os.path.join(here, 'data', 'ko_koro_plan.json')))
    TUN = json.load(open(os.path.join(here, 'data', 'ko_koro_tunnel.json')))
    rng = np.random.default_rng(SEED + 5)
    cx, cz = placed['sites']['ko_koro']
    Y0, LV = 136.0, P['Z']
    site = Site('ko_koro', (cx, cz), 170)
    site.way_out = (0.0, 1.0)                                         # (the gate looks south over the chasm)
    site.ways = [(TUN['d'][0], -TUN['d'][1])]                         # the back way, to the Drifts
    at = lambda q: np.array([cx + q[0], cz - q[1]])
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])

    def piece(name, q, z=0.0, out=None, **k):
        """`out`: where the piece's own +y looks, in the plan."""
        w = at(q)
        n = (0.0, 1.0) if out is None else out
        site.piece(f'lm/ko_{name}', w[0], w[1], Y0 + z, facing(-n[0], n[1]), **k)
        return w

    # ---- what stands in the plan's own frame: the ice, the floors, the Sanctum ----
    for name in ['low', 'high', 'sanctum', 'block', 'bridge', 'thin'] + [f'glacier_{i}' for i in range(10)] + [f'chasm_{i}' for i in range(4)]:
        piece(name, (0, 0))
    t0, td = np.array(TUN['at']), np.array(TUN['d'])
    piece('tunnel', t0, TUN['z0'], td)

    # ---- the wall and its gate; the houses, every door on its street; the rooms in the glacier ----
    piece('gate', P['gate'])
    for k, q in enumerate(P['wall']):                                 # (every other length a hair out and up, or two tops flicker where they lap)
        piece(q['kind'], (q['at'][0], q['at'][1] - 0.02 * (k % 2)), 0.02 * (k % 2))
    houses, doors = {}, []
    for q in P['houses']:
        f = np.array(q['f'], float)
        piece(q['kind'], q['at'], LV[q['level']] + 0.03, f)
        houses[q['kind']] = houses.get(q['kind'], 0) + 1
        doors.append((np.array(q['at']), f, q['r'], q['level']))
    rooms = 0
    for q in P['rooms']:
        if np.hypot(*(np.array(q['at']) - t0)) < (7.6 if q['kind'] == 'door' else 5.6) and q['z'] < TUN['z0'] + 9:
            continue                                                  # (the tunnel's mouth is there)
        piece('niche_' + q['kind'], q['at'], q['z'], q['n'])
        rooms += 1

    # ---- what one mound cannot say: ways over a way ----
    def way(a, b, w, rise, z, thick, ident, lift=0.08):
        a, b = np.array(a, float), np.array(b, float)
        pts = []
        for t in np.linspace(0, 1, 11):
            q = at(a + (b - a) * t)
            pts.append({'x': round(float(q[0]), 2), 'y': round(Y0 + z + rise * (1 - (2 * t - 1) ** 2) + lift, 2), 'z': round(float(q[1]), 2)})
        site.decks.append({'shape': 'path', 'points': pts, 'width': w, 'rail': False, 'thick': thick, 'id': ident})
    B, N = P['bridge'], P['thin']
    way(B['a'], B['b'], B['w'] - 0.3, B['rise'], 0.0, 1.5, 'ko_bridge')
    way(N['a'], N['b'], N['w'] - 0.2, N['rise'], N['z'], 0.6, 'ko_thin_bridge')

    def over(x0, x1, y0, y1, foot, top):
        w = at(((x0 + x1) / 2, (y0 + y1) / 2))
        site.box(w[0], w[1], (x1 - x0) / 2, (y1 - y0) / 2, 0.0, Y0 + top, foot=Y0 + foot)
    gx, gy = P['gate']
    over(gx - 4.6, gx + 4.6, gy - 3.2, gy + 3.2, 8.8, 14.0)           # (over the gate's passage)
    over(74.5, 97.0, 6.5, 29.5, LV[2] + 11.2, LV[2] + 16.0)           # (over the Sanctum's hall)

    # ---- lightstones along the streets and round the plaza, none before a door ----
    lights = []
    pc, pr = np.array(P['plaza'][:2]), np.array(P['plaza'][2:])
    inside = lambda q, poly: sum((a[1] > q[1]) != (b[1] > q[1]) and q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(poly, poly[1:] + poly[:1])) % 2 == 1

    def on_stair(q, more=0.9):
        for v in P['stairs']:
            f, dv = np.array(v['foot']), np.array(v['d'], float)
            d = q - f
            if -min(7.0, 1.5 + v['w'] / 2) < d @ dv < v['run'] + 3.0 and abs(d @ np.array([-dv[1], dv[0]])) < v['w'] / 2 + more:
                return True
        return False

    def light(q, level, near=8.0):
        q = np.array(q, float)
        for c, f, r, lv in doors:
            d = q - c
            if lv == level and (np.hypot(*d) < r + 0.8 or (0 < d @ f < r + 9.0 and abs(d @ np.array([-f[1], f[0]])) < 1.9)):
                return
        if on_stair(q) or any(np.hypot(*(q - o)) < near for o in lights) or np.hypot(*(q - np.array(P['suva'][:2]))) < 8:
            return
        piece('lamp', q, LV[level] + 0.05)
        lights.append(q)
    art = [('carved_akaku', (10.7, 20.5), 0), ('carved_hau', (-17.0, 17.3), 0), ('carved_matatu', (51.6, 31.6), 1)]   # Kopeke's sculptures
    for deg in np.arange(12.0, 372.0, 30.0):
        q = pc + (pr - 1.0) * (np.cos(np.radians(deg)), np.sin(np.radians(deg)))
        if min(np.hypot(*(q - np.array(a[1]))) for a in art) > 4 and min(abs(q[0] - 8) + (q[1] > 0) * 99, 99) > 6:
            light(q, 0, near=6.0)
    for v in P['streets']:
        pts = np.array(v['pts'], float)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
        for i, m in enumerate(np.arange(5.0, s[-1] - 3.0, 12.0)):
            q = np.array([np.interp(m, s, pts[:, a]) for a in (0, 1)])
            t = np.array([np.interp(m + 0.5, s, pts[:, a]) - np.interp(m - 0.5, s, pts[:, a]) for a in (0, 1)])
            t /= max(np.hypot(*t), 1e-6)
            if np.hypot(*((q - pc) / (pr + 1.5))) < 1:                # (the plaza has its own)
                continue
            light(q + np.array([-t[1], t[0]]) * (v['w'] / 2 - 0.45) * (1 if i % 2 else -1), v['level'])

    # ---- sculptures, telescopes, the Kolhii field's goals ----
    for name, q, lv in art:
        piece(name, q, LV[lv] + 0.05, (pc - q) / np.hypot(*(pc - q)) if lv == 0 else (-1.0, 0.0))
    for x, y, lv in P['scopes']:
        piece('scope', (x, y), LV[int(lv)] + 0.02, (0.0, 1.0))
    x0, y0, x1, y1 = P['field']
    for x, o in ((x0 + 2.2, (1.0, 0.0)), (x1 - 2.2, (-1.0, 0.0))):
        piece('goal', (x, (y0 + y1) / 2), P['FZ'] + 0.02, o)

    # ---- between the houses, on the valley's own snow: spruces under snow, crystals ----
    ring = np.array(P['ring'])[:, :2]
    pool = [tuple(p) for p in P['pool'][0]]
    tiers = [[tuple(p) for p in loop[0]] for loop in P['L1'] + P['L2']]
    taken = [(np.array(q), 1.0) for q in lights] + [(np.array(a[1]), 1.8) for a in art]

    def free(q, r):
        if np.hypot(*((q - pc) / (pr + r + 0.6))) < 1 or np.min(np.hypot(*(ring - q).T)) < r + 1.6 or not inside(q, [tuple(p) for p in ring] + [(84, -43), (-66, -43)]):
            return False
        if q[1] < P['gate'][1] + 6.5 + r or (x0 - 3 - r < q[0] < x1 + 2 + r and y0 - 5 - r < q[1] < y1 + 2 + r) or on_stair(q, r + 0.5):
            return False
        for v in P['streets']:
            for a, b in zip(np.array(v['pts'], float), np.array(v['pts'][1:], float)):
                t = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
                if np.hypot(*(q - a - (b - a) * t)) < v['w'] / 2 + r + 0.3:
                    return False
        for c, f, rr, lv in doors:
            d = q - c
            if np.hypot(*d) < rr + r + 0.7 or (0 < d @ f < rr + 7 and abs(d @ np.array([-f[1], f[0]])) < 1.8 + r):
                return False
        for poly in tiers + [pool]:
            if inside(q, poly) or min(np.hypot(q[0] - p[0], q[1] - p[1]) for p in poly) < r + 1.0:
                return False
        return not any(np.hypot(*(q - o)) < r + ro + 1.2 for o, ro in taken)
    n_tree = n_shard = 0
    for _ in range(9000):
        if n_tree >= 13 and n_shard >= 11:
            break
        q = np.array([rng.uniform(-66, 110), rng.uniform(-40, 60)])
        tree = n_tree < 13 and (n_shard >= 11 or rng.uniform() < 0.6)
        r = 2.0 if tree else 1.3
        if not free(q, r):
            continue
        w = at(q)
        if tree:
            site.tree('spruce_c' if n_tree % 3 else 'spruce_b', w[0], w[1], rng.uniform(0.0, 0.6), rng.uniform(0, 6.28))
            n_tree += 1
        else:
            a = rng.uniform(0, 6.28)
            piece('shards', q, -0.1, (np.cos(a), np.sin(a)), scale=float(rng.uniform(0.7, 1.25)))
            n_shard += 1
        taken.append((q, r))

    # ---- the Drifts: red signal flags along the way, ice statues by the tunnel's mouth ----
    mouth = t0 + td * TUN['l']
    side = np.array([-td[1], td[0]])
    for sg, name in ((-1, 'carved_hau'), (1, 'carved_akaku')):
        q = mouth + td * 5.5 + side * sg * 10.5
        w = at(q)
        piece(name, q, ground(*w) - Y0 - 0.15, td, scale=1.35)
    R = np.array(placed['routes']['onu_ko'], float)[:, :2]
    if np.hypot(*(R[0] - at(mouth))) > np.hypot(*(R[-1] - at(mouth))):
        R = R[::-1]
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(R, axis=0).T))])
    flags = 0
    for i, m in enumerate(np.arange(6.0, min(s[-1], 420.0), 30.0)):
        q = np.array([np.interp(m, s, R[:, a]) for a in (0, 1)])
        t = np.array([np.interp(m + 2, s, R[:, a]) - np.interp(m - 2, s, R[:, a]) for a in (0, 1)])
        t /= max(np.hypot(*t), 1e-6)
        w = q + np.array([-t[1], t[0]]) * (4.2 if i % 2 else -4.2)
        site.piece('lm/ko_flag', w[0], w[1], ground(w[0], w[1]) - 0.15, float(rng.uniform(-0.5, 0.5)) + 0.6)
        flags += 1

    # ---- nothing of the island's grows or lies in the village, in its ice, in the chasm and in the ways in ----
    full = np.array(P['ring'], float)
    tn = np.gradient(full[:, :2], axis=0)
    tn /= np.hypot(*tn.T)[:, None]
    spots = [((q[0] - n[1] * q[4] * 0.5, q[1] + n[0] * q[4] * 0.5), q[4] * 0.55 + 3.0) for q, n in zip(full[::7], tn[::7])]
    hull = [tuple(p) for p in ring] + [(84, -46), (-66, -46)]
    spots += [((x, y), 16.0) for x in range(-90, 120, 20) for y in range(-44, 70, 20) if inside((x, y), hull)]
    spots += [((q[0], q[1]), q[2] + 3.0) for q in P['chasm']]
    for q, r in spots:
        w = at(q)
        site.keep.append((w[0], w[1], r))
    for q, r in (((8, -82), 13.0), ((10, -98), 11.0), (tuple(mouth + td * 6), 10.0), (tuple(mouth + td * 18), 9.0)):
        w = at(q)
        site.keep.append((w[0], w[1], r))
    note = {'houses': houses, 'rooms_in_the_ice': rooms, 'lights': len(lights), 'conifers': n_tree, 'crystals': n_shard, 'flags': flags,
            'wall_m': sum(q['l'] for q in P['wall']), 'tunnel_m': TUN['l'], 'decks': len(site.decks), 'pieces': len(site.pieces)}
    return site, note


def kini_nui(h, placed):
    """
    The great temple in its valley (bible 5.7; the landmark tools/landmarks/kini_temple.py). Its ground is layout.SITES' level 120 by 120 m
    with the stream running through its middle ("A stream runs between the temple's two areas"). The temple stands
    on the stream's NORTH bank and looks south across it: the platform, its front stair toward the stone head's
    viaduct, four cleft towers on its corners, the Suva-Kaita in its middle. Seen from its front it then has the snow
    slopes of Mount Ihu behind it and grass before it, and the jungle lies to the south, as the two pictures in
    hand have it ("mountains behind, grass in front"; "jungle to the south and snow slopes to the north"); and the
    ground rises behind it, which makes it the texts' upper area and the far bank the lower one.
    Which bank it stands on, and which way it looks, are still this project's: no source gives a plan.
    The far bank: the stone head, its terrace with the Amaja circle (tools/landmarks/head_site.py).
    """
    S = L.SITES['kini_nui']
    cx, cz = placed['sites']['kini_nui']
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    water = np.load(f'{W.OUT}/terrain.npz')['water_mask'].astype(np.float32)
    wet = lambda x, z: float(F.sample(water, np.array([x]), np.array([z]))[0]) > 0.5
    FOOT, TOP, HIGH, CROWN = 20.0, 14.0, 5.6, 0.5                     # (the first temple's plan: how the bank was found; its stair foot
    S_HW, S_HR, S_UP, CHEEK = 7.0, 6.0, 5.6, 1.0                      #  at lz -26 is where kini_temple.py's front stair foot stands)
    FORECOURT = 8.0                                                   # level ground between the stair's foot and the bridge's end
    half = S['size'][1] / 2

    def bank(sg):
        """From the layout point along its meridian (sg -1: northward, +1: southward): metres to the top of the stream's bank."""
        ds = np.arange(0.0, half + 30.0, 0.5)
        g = np.array([ground(cx, cz + sg * d) for d in ds])
        bed = g[:60].min()                                            # the stream's bed (within 30 m of the layout point)
        for i, d in enumerate(ds[:-12]):                              # (the top: above the bed, dry, and level for the next 6 m)
            if g[i] > bed + 2.0 and not wet(cx, cz + sg * d) and g[i + 12] - g[i] < 0.4:
                return float(d)
        return None

    # the north bank first; the south one if the north has no room: the top of the bank, a forecourt, the stair, the platform
    best = None
    for sg in (-1, 1):
        d = bank(sg)
        if d is None:
            continue
        pz = cz + sg * (d + FORECOURT + 2 * S_HR + TOP)
        # (dry under the platform and its pillars, and under the stair and the forecourt at the stair's own width)
        dry = not any(wet(cx + dx, z) for dx in np.linspace(-FOOT - 4.5, FOOT + 4.5, 9) for z in np.linspace(pz - sg * (FOOT + 4.5), pz + sg * (FOOT + 4.5), 12))
        dry = dry and not any(wet(cx + dx, z) for dx in np.linspace(-S_HW - CHEEK - 2.0, S_HW + CHEEK + 2.0, 5) for z in np.linspace(cz + sg * (d + 4.0), pz - sg * FOOT, 8))
        if dry and best is None:
            best = (sg, pz)
    sg, pz = best if best else (-1, cz - (half - FOOT - 2.0))
    px = cx
    if S.get('temple'):                                               # pinned (layout): the landmarks beside it are placed in world metres
        px, pz = S['temple']
    site = Site('kini_nui', (px, pz), 70)                             # (the site's middle here is the platform's: the layout's own lies in the stream)
    look = np.array([0.0, -float(sg)])                                # the temple's front: toward the stream
    site.way_out = (look[0], look[1])
    yaw = facing(-look[0], -look[1])                                  # (the platform's front is its -z; the stair rises toward +z)
    side = np.array([np.cos(yaw), -np.sin(yaw)])                      # the platform's own +x in the world
    at = lambda lx, lz: np.array([px, pz]) + side * lx - look * lz    # (its own +z looks away from its front)
    # It is bedded at the ground of its stair's foot: where the ground rises behind it, its back stands in the slope
    # and the stair still meets the ground it is walked from.
    front = at(0.0, -TOP - 2 * S_HR)
    yb = ground(front[0], front[1])
    under = [ground(*at(lx, lz)) for lx in np.linspace(-FOOT, FOOT, 9) for lz in np.linspace(-TOP - 2 * S_HR, FOOT, 12)]
    top = round(yb + HIGH, 2)
    # The temple itself is a landmark (tools/landmarks/kini_temple.py, game_export.mjs 'kini_temple'): the open stone
    # sanctuary - its octagonal platform, four cleft towers, the front staircase toward the viaduct, the Suva-Kaita's
    # podium in its middle. Its ground in the game is the top of what is drawn (landmarksData.js landmarkMound), so the
    # pipeline lays no kit pieces, decks or solid things for it; its front stair's foot is where this site's stair
    # foot was (lz -26), the paved apron reaching the viaduct's end.
    KT_TOP, KT_POD, KT_AP = 5.0, 8.25, 18.0                           # (kini_temple.py TOP, POD_TOP, AP: m over its origin)
    KT_Y = 62.3                                                       # (its origin's height, game_export.mjs)
    top = round(KT_Y + KT_TOP, 2)
    lm = lambda bx, by: np.array([px - bx, pz + by])                 # its frame (yaw pi) to the world
    foot = at(0.0, -TOP - 2 * S_HR)
    # the way over the stream, on the temple's line ("A bridge joins the upper and lower areas"): the stone head's
    # seven-arch viaduct (layout SITES `bridge`, production/landmarks), from the forecourt to the head's landing
    bridge_m = float(S['bridge']['length'])
    way = [foot + look * (bridge_m + 3.0), foot + look * 3.0, foot]
    site.keep += [(q[0], q[1], 9.0) for q in (foot + look * 3.0, foot + look * bridge_m)]
    site.keep += [(foot[0] + look[0] * k, foot[1] + look[1] * k, 10.0) for k in (4.0,)]
    site.climbs.append({'id': 'kini_bridge_and_stair', 'points': [[round(float(q[0]), 2), round(float(q[1]), 2)] for q in way + [lm(0.0, KT_AP - 1.0), lm(2.85, 10.0), lm(2.85, 4.4)]],
                        'to': round(KT_Y + KT_POD, 2)})
    note = {'stands': 'south of the stream' if sg > 0 else 'north of the stream', 'looks_deg': round(float((np.degrees(np.arctan2(look[0], -look[1])) + 360) % 360)), 'ground': round(yb, 2), 'top': top, 'temple': 'landmark kini_temple',
            'ground_under_it': [round(min(under), 2), round(max(under), 2)], 'stair_foot_dry': not wet(foot[0], foot[1]), 'stair_slope': round(S_UP / (2 * S_HR), 2), 'bridge_m': round(bridge_m, 1), 'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'decks': len(site.decks)}
    return site, note


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    placed = json.load(open(f'{W.OUT}/placed.json'))
    h = T['h'].astype(np.float64)
    sites, notes = [], {}
    # (`--only=ko_koro[,...]`: those built again, the others as they stand in out/structures.json; not after the ground has changed)
    only = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None)
    kept = {s['id']: s for s in json.load(open(f'{W.OUT}/structures.json'))['sites']} if only else {}
    casts = json.load(open(f'{W.OUT}/casts.json')) if only else {}
    for build in (ta_koro, ga_koro, po_koro, ko_koro, le_koro, kini_nui):   # (Onu-Koro: a map of its own, tools/onu)
        if only and build.__name__ not in only and build.__name__ in kept:
            sites.append(kept[build.__name__])
            continue
        built, note = build(h, placed)
        for site in built if isinstance(built, list) else [built]:
            sites.append(site.out())
            notes[site.key] = note
        print(sites[-1]['id'], note)
    kits = sorted({p['m'].split('/')[0] for s in sites for p in s['pieces']})
    # the solid things as laid out throw the ground's far shadow (03_export.py); the game's bodies walk round them
    # fitted to what is drawn (solids.py)
    fresh = [s for s in sites if s is not kept.get(s['id'])]
    json.dump({s['id']: casts.get(s['id']) if s not in fresh else s['obstacles'] for s in sites}, open(f'{W.OUT}/casts.json', 'w'), separators=(',', ':'))
    for line in solids.fit(fresh, h, T):
        print(line)
    json.dump({'kits': kits, 'sites': sites}, open(f'{W.OUT}/structures.json', 'w'), separators=(',', ':'))
    json.dump(PAINT, open(f'{W.OUT}/paint.json', 'w'), separators=(',', ':'))

    # ---- observations (nothing here stops the step) ----
    # a piece of a model its kit does not hold would not be drawn
    have = set()
    for kit in kits:
        path = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'../../assets/world/kits/{kit}.glb'))
        if os.path.exists(path):
            blob = open(path, 'rb').read()
            doc = json.loads(blob[20:20 + struct.unpack('<I', blob[12:16])[0]])
            have |= {f"{kit}/{n['name'].rsplit('__lod', 1)[0]}" for n in doc['nodes'] if '__lod' in n.get('name', '')}
    used = {p['m'] for s in sites for p in s['pieces']}
    print('models used:', len(used), '| not in their kit:', sorted(used - have) or 'none', '| in the kits, not placed:', sorted(have - used) or 'none')
    for s in sites:
        # how far each piece's foot is from the ground it stands on (a wall's foot goes 1.6 m down, a hut's 0.8 m)
        if s.get('cave'):
            print(f"{s['id']}: under the ground ({s['cave']}): {len(s['pieces'])} pieces, {len(s.get('lights', []))} lamps")
            continue
        off = [p['y'] - float(F.sample(h, np.array([p['x']]), np.array([p['z']]))[0]) for p in s['pieces'] if '/bridge' not in p['m'] and '/ramp' not in p['m']]
        if off:
            print(f"{s['id']}: pieces stand {min(off):+.2f} .. {max(off):+.2f} m off the ground under their middles" + (' (some stand on its decks: a village on the water, a terrace)' if max(off) > 2 else ''))
        for d in s['decks']:
            if d['shape'] != 'path' or not ('bridge' in d['id'] or 'shore' in d['id']):
                continue                                              # (only the ways that come ashore)
            ends = [(q['y'], float(F.sample(h, np.array([q['x']]), np.array([q['z']]))[0])) for q in (d['points'][0], d['points'][-1])]
            print(f"{s['id']}: deck {d['id']}: its ends at {ends[0][0]:.2f} and {ends[1][0]:.2f} m, the ground there {ends[0][1]:.2f} and {ends[1][1]:.2f} m")

    # the plans, for looking at: 0.5 m to the pixel round each site
    for s in sites:
        r, px = s['radius'], 2.0
        n = int(2 * r * px)
        im = Image.new('RGB', (n, n), (26, 22, 20))
        dr = ImageDraw.Draw(im)
        to = lambda x, z: ((x - s['at'][0] + r) * px, (z - s['at'][1] + r) * px)
        xs, zs = np.meshgrid(s['at'][0] - r + (np.arange(n) + 0.5) / px, s['at'][1] - r + (np.arange(n) + 0.5) / px)
        lava = F.sample(T['lava_mask'].astype(np.float32), xs.ravel(), zs.ravel()).reshape(n, n) > 0.5
        hh = F.sample(h.astype(np.float32), xs.ravel(), zs.ravel()).reshape(n, n)
        rel = hh - float(F.sample(h, np.array([s['at'][0]]), np.array([s['at'][1]]))[0])            # (against the site's own ground: a village at 139 m is not white)
        base = np.dstack([96 + rel * 5, 88 + rel * 4.6, 84 + rel * 4.4]).clip(18, 235)
        base[hh < 0] = (20, 60, 96)
        base[lava] = (230, 110, 30)
        im = Image.fromarray(base.astype(np.uint8))
        dr = ImageDraw.Draw(im)
        if s.get('cave') == 'deep':
            im = Image.new('RGB', (n, n), (14, 11, 9))
            dr = ImageDraw.Draw(im)
            for d in sorted(s['decks'], key=lambda q: q['shape'] != 'poly'):
                if d['shape'] == 'poly':
                    dr.polygon([to(x, z) for x, z in d['outline']], fill=(52, 44, 34), outline=(120, 200, 255))
        for o in s['obstacles']:
            if o['shape'] == 'circle':
                x, z = to(o['x'], o['z'])
                dr.ellipse([x - o['r'] * px, z - o['r'] * px, x + o['r'] * px, z + o['r'] * px], outline=(250, 250, 250))
            elif o['shape'] == 'poly':
                dr.polygon([to(x, z) for x, z in o['points']], outline=(250, 250, 250) if 'feet' not in o or o['feet'][0] < o['top'] - 30 else (250, 200, 120))
            else:
                c, sn = np.cos(o['yaw']), np.sin(o['yaw'])
                pts = [to(o['x'] + lx * c + lz * sn, o['z'] - lx * sn + lz * c) for lx, lz in ((-o['hx'], -o['hz']), (o['hx'], -o['hz']), (o['hx'], o['hz']), (-o['hx'], o['hz']))]
                dr.polygon(pts, outline=(250, 250, 250))
        for d in s['decks']:
            if d['shape'] == 'disc':
                x, z = to(d['x'], d['z'])
                dr.ellipse([x - d['r'] * px, z - d['r'] * px, x + d['r'] * px, z + d['r'] * px], fill=(40, 120, 60), outline=(120, 200, 255))
            elif d['shape'] == 'poly':
                dr.polygon([to(x, z) for x, z in d['outline']], fill=(52, 44, 34), outline=(120, 200, 255))
            elif d['shape'] == 'box':
                c, sn = np.cos(d['yaw']), np.sin(d['yaw'])
                pts = [to(d['x'] + lx * c + lz * sn, d['z'] - lx * sn + lz * c) for lx, lz in ((-d['hx'], -d['hz']), (d['hx'], -d['hz']), (d['hx'], d['hz']), (-d['hx'], d['hz']))]
                dr.polygon(pts, fill=(60, 110, 150) if d.get('rise') else (40, 90, 130), outline=(120, 200, 255))
            else:
                pts = [to(p['x'], p['z']) for p in d['points']]
                dr.line(pts, fill=(120, 200, 255), width=int(d['width'] * px))
        for p in s['pieces']:
            x, z = to(p['x'], p['z'])
            dr.line([x, z, x + np.sin(p['yaw']) * 8, z + np.cos(p['yaw']) * 8], fill=(255, 220, 90))
        im.save(f'{W.OUT}/structures-{s["id"]}.png')


if __name__ == '__main__':
    main()
