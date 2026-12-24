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
import ko_place
import po_ground as PG
import po_place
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
        self.sights = []                           # lines kept clear of crowns (06_scatter.py; leafcheck.mjs): from a place to what is aimed at
        self.keep = []                             # ground kept clear of rocks and plants (06_scatter.py): the way up to a gate
        self.ways = []                             # its other ways out, if it has any (a back way): directions like `way_out`
        self.climbs = []                           # ways a body must be able to walk, point to point (a ramp up to a village in the trees): walkcheck.mjs walks them
        self.cave = None                           # under the ground: 'mouth' (a porch and its tunnel: drawn as any site, and in a cave) or 'deep' (drawn only in a cave)
        self.mouths = []                           # a deep site's ways in, on the surface: [x, z] (it is made ready when the viewer nears one)
        self.holes = []                            # where the ground is cut away for a mouth: boxes like `box`, with the height under which it is gone
        self.lights = []                           # lamps under the ground: [x, y, z, reach] (what lights a body there)
        self.floor = None                          # a deep site's floor height (where its walks begin)
        self.lift = None                           # a cage that carries bodies between storeys (src/js/world/lift.js)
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

    def tree(self, model, x, z, size, yaw, up=0.0):
        """
        A tree of the island's flora kit, planted here: 06_scatter.py places it as one of the island's own (its levels,
        far picture, snow and trunk's collider), `size` 0..1 of that model's range, turned `yaw` (radians);
        `up`: how far over the island's own ground it stands (m), on a terrace the village built there.
        """
        self.trees.append({'m': model, 'x': round(float(x), 2), 'z': round(float(z), 2), 'size': round(float(size), 3), 'yaw': round(float(yaw), 4), **({'up': round(float(up), 2)} if up else {})})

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
                **({'sights': self.sights} if self.sights else {}),
                **({'ways': [[round(float(a), 4), round(float(b), 4)] for a, b in self.ways]} if self.ways else {}),
                **({'climbs': self.climbs} if self.climbs else {}),
                **({'cave': self.cave} if self.cave else {}), **({'mouths': self.mouths} if self.mouths else {}), **({'holes': self.holes} if self.holes else {}),
                **({'lights': [[round(float(v), 1) for v in l] for l in self.lights]} if self.lights else {}), **({'floor': self.floor} if self.floor is not None else {}),
                **({'trees': self.trees} if self.trees else {}), **({'lift': self.lift} if self.lift else {}),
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


# The huts' measures are Ta-Koro's in every Koro (the owner: "use the ta koro dimensions as standard both for the turaga hut and
# matoran huts"; design/mata-nui/HUT_SIZES.md): a Matoran's hut 8.5 m wide with a door of 1.7 by 2.7 m or 6.3 m with one of 1.45
# by 2.35, 5.4 to 6.7 m high; a Turaga's 18.5 by 11 m, 9.6 m high. What the older villages' baked huts are drawn times to be so:
HUT_K = {'ga_hut_a': 1.0, 'ga_hut_t': 1.0, 'ga_hut_b': 1.12, 'ga_hut_c': 1.2, 'ga_nokama': 1.2}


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
    The village on its lily pads (design/mata-nui/GA_KORO_CITY.md): eighteen leaves on Naho Bay, some afloat, some raised on their
    stalks, each at a height of its own; ways of planks between them, the long ones under tall timber; the square with the Suva and south of it the walkway
    to the stone gate on the beach; over a causeway the Kolhii field; Turaga Nokama's leaf; the watch leaf with the one telescope; the
    boats. Its plan is tools/landmarks/ga/ga_plan.py's (data/ga_koro_plan.json), what stands about on it ga_city.py's
    (data/ga_koro_things.json), its pieces `lm/ga_<piece>`.

    The plan's frame: x east, y north, z over the square's leaf; angles from east, a quarter turn north; its 0 the site's middle.
    """
    here = os.path.dirname(os.path.abspath(__file__))
    P, things = (json.load(open(os.path.join(here, 'data', f'ga_koro_{n}.json'))) for n in ('plan', 'things'))
    rng = np.random.default_rng(SEED + 2)
    cx, cz = placed['sites']['ga_koro']
    if np.hypot(cx - P['at'][0], cz - P['at'][1]) > 0.2:
        raise SystemExit(f"ga_koro: its plan was drawn round {P['at']}, the site stands at {(cx, cz)}")
    site = Site('ga_koro', (cx, cz), 200)
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    at = lambda q: np.array([cx + q[0], cz - q[1]])
    deg = np.radians
    D_ = lambda a: np.array([np.cos(a), np.sin(a)])                    # (a direction in the plan's frame)
    lv = lambda z: round(P['y0'] + z, 2)
    rp = lambda q: [round(float(v), 2) for v in at(q)]
    pt = lambda q, z: {'x': rp(q)[0], 'y': lv(z), 'z': rp(q)[1]}
    pads = P['pads']

    def put(name, q, z, yaw=0.0, **k):
        w = at(q)
        site.piece(f'lm/ga_{name}', w[0], w[1], lv(z), yaw, **k)

    def solid(q, r, z0, z1):
        w = at(q)
        site.circle(w[0], w[1], r, lv(z1), foot=lv(z0))

    # ---- the leaves with their stalks, all that stands on them, the houses ----
    # (ga_pieces.py's domes, a little inside their leaves: keep them in step)
    DOMES = {'hut': [(0, 0, 4.2, 5.2)], 'hut_b': [(0, 0, 3.6, 4.6)], 'hut3': [(0, 0, 4.1, 5.4), (4.1, -1.3, 2.75, 3.5)], 'hut_w': [(0, 0, 3.9, 6.0)], 'watch': [(0, 0, 4.3, 4.6)], 'nokama': [(0, 0, 6.3, 8.0)]}
    # (the posts before a door: how far out, how far to each side, how thick)
    PORCH = {'hut': (4.8, 1.38, .17), 'hut_b': (4.15, 1.28, .17), 'hut3': (4.7, 1.38, .17), 'hut_w': (4.45, 1.38, .17), 'watch': (4.9, 1.38, .17), 'nokama': (6.85, 1.78, .17)}
    put('city_glow', (0, 0), 0.0)
    for name, d in pads.items():
        put(f'city_{name}', (0, 0), 0.0)
        # no rail: a body walks off a leaf's edge into the bay (the owner: "if I want to I want to be able to jump off from everywhere")
        site.decks.append({'shape': 'poly', 'outline': [rp(q) for q in things['outlines'][name]], 'top': lv(d['z']), 'rail': False, 'thick': 0.5, 'id': f'ga_{name}'})
        if d['z'] >= 1:
            solid(d['c'], 1.75 * d['r'] / 12, d['bed'], d['z'] - 0.9)
        for v in d['huts']:
            yaw = deg(v['look'] - 90)
            put(v['m'], (v['x'], v['y']), d['z'], yaw)
            o, ex, ey = np.array([v['x'], v['y']]), D_(yaw), D_(yaw + np.pi / 2)
            for bx, by, r, tall in DOMES[v['m']]:
                solid(o + ex * bx + ey * by, r, d['z'], d['z'] + tall)
            out, side, r = PORCH[v['m']]
            for sg in (-1, 1):
                solid(o + ex * (sg * side) + ey * out, r, d['z'], d['z'] + 3.2)
    for kind, x, y, a_, b_, turn, z0, z1 in things['solids']:
        w = at((x, y))
        if kind == 'circle':
            site.circle(w[0], w[1], a_, lv(z1), foot=lv(z0))
        else:
            site.box(w[0], w[1], a_, b_, turn, lv(z1), foot=lv(z0))

    # ---- the ways: planks on piles, all of them (the owner, 2026-12-24); and what a body must be able to walk (walkcheck.mjs) ----
    def way(b, name, pads_=True):
        p, q = np.array(b['p'][:2], float), np.array(b['q'][:2], float)
        u, L = (q - p) / np.hypot(*(q - p)), b['span']
        e, up = 0.6, 0.12                                              # (ga_kit.py `planks`: how far over each rim it lies level)
        z0, z1 = b['p'][2], b['q'][2]
        ends = [(-1.3, z0), (-e, z0), (L + (e if pads_ else 0.0), z1)] + ([(L + 1.3, z1)] if pads_ else [])
        site.decks.append({'shape': 'path', 'points': [pt(p + u * s, z + up) for s, z in ends], 'width': 3.9, 'rail': True, 'thick': 0.3, 'id': f'ga_way_{name}'})
        return p, q, u, L
    for b in P['ways']:
        p, q, u, L = way(b, f"{b['a']}_{b['b']}")
        run = [rp(p - u * 3.2)] + [rp(p + u * v) for v in np.linspace(0, L, 5)] + [rp(q + u * 3.2)]
        site.climbs.append({'id': f"ga_way_{b['a']}_{b['b']}", 'points': run, 'to': lv(b['q'][2]), 'from': lv(b['p'][2]) + 0.1})
        site.climbs.append({'id': f"ga_way_{b['b']}_{b['a']}", 'points': run[::-1], 'to': lv(b['p'][2]), 'from': lv(b['q'][2]) + 0.1})
    e3 = pads['e3']                                                    # the boats' stage (ga_city.py dock)
    ds = D_(deg(P['stage']))
    s0 = np.array(e3['c']) + ds * e3['r']
    way({'p': [*s0, e3['z']], 'q': [*(s0 + ds * 9.0), e3['z']], 'span': 9.0}, 'stage', False)

    # ---- the walkway to the beach, the gate by its end: of the first steps up the sand, where the ground under its two plinths is
    # most nearly level (the owner: on flat ground; farther up, the slope buried one of them) ----
    B = P['beach']
    p, q, u_, L = way({**B, 'q': [B['q'][0], B['q'][1], B['q'][2] + 0.10]}, 'shore', False)
    u = np.array([u_[0], -u_[1]])                                      # (in the world's frame)
    site.way_out = (float(u[0]), float(u[1]))
    end = at(q)
    site.climbs.append({'id': 'ga_way_in', 'points': [[round(float(v), 2) for v in end + u * 2.0]] + [rp(q - u_ * v) for v in np.linspace(0, L, 5)] + [rp(p - u_ * 3.0)], 'to': lv(0.0)})
    gyaw = facing(u[0], u[1])
    plinths = [(sx * 4.25 + ex * 1.2, ez * 1.2) for sx in (-1, 1) for ex in (-1, 0, 1) for ez in (-1, 0, 1)]   # (village_ga.py: 2.4 m plinths)

    def under(t):
        x_, z_ = end[0] + u[0] * t, end[1] + u[1] * t
        return [ground(*local(x_, z_, gyaw, lx, lz)) for lx, lz in plinths]
    best = min(np.arange(3.0, 8.1, 0.2), key=lambda t: round(max(under(t)) - min(under(t)), 2) + 0.01 * t + (9.0 if min(under(t)) < 0.1 else 0.0))
    gx, gz, gg = end[0] + u[0] * best, end[1] + u[1] * best, under(best)
    gy_ = max(gg) - 0.05                                              # (the higher side's plinth stands clear; the lower's goes 1.5 m down)
    feet = [{'id': 'ga_gate', 'at': [round(gx, 1), round(gy_, 2), round(gz, 1)], 'shows': round(gy_ + 0.3 - g_, 2)} for g_ in gg]
    json.dump(feet, open(os.path.join(here, 'out', 'ga_feet.json'), 'w'))
    site.piece('lm/ga_gate', gx, gz, gy_, gyaw)                      # (village_ga.py gate: sandstone, its lintel carved)
    site.keep += [(gx, gz, 15.0), (gx + u[0] * 18.0, gz + u[1] * 18.0, 15.0), (gx + u[0] * 36.0, gz + u[1] * 36.0, 12.0)]
    for sx in (-1, 1):                                                 # (its pillars: village_ga.py GATE_W / 2 + PIL / 2 out, on plinths 2.4 m)
        px, pz = local(gx, gz, gyaw, sx * 4.25, 0)
        site.box(px, pz, 2.4, 2.4, gyaw, gy_ + 10.6)
    # the stones strewn on the sand about it (the walkthrough: "rocks of various sizes strewn about the sand", the
    # weights for its shell), off the way through it
    sr = np.random.default_rng(SEED + 11)
    stones = 0
    for k in range(600):
        if stones >= 16:
            break
        lx, lz = sr.uniform(-16.0, 16.0), sr.uniform(-12.0, 12.0)
        if abs(lx) < 6.0 and abs(lz) < 2.2 or abs(lx) < 4.6:          # (the gate's foot; the way through it, both sides)
            continue
        x, z = local(gx, gz, gyaw, lx, lz)
        rim = [ground(x + dx_, z + dz_) for dx_ in (-0.8, 0, 0.8) for dz_ in (-0.8, 0, 0.8)]
        gy = min(rim)                                                 # (bedded at the lowest ground under it, on the flat of the sand only)
        if gy < 0.12 or max(rim) - gy > 0.45:
            continue
        k_ = float(sr.uniform(0.55, 1.0)) if sr.uniform() < 0.8 else float(sr.uniform(1.0, 1.5))
        if any(np.hypot(x - pc['x'], z - pc['z']) < 1.4 + k_ for pc in site.pieces if pc['m'] == 'lm/ga_stone'):
            continue
        site.piece('lm/ga_stone', x, z, gy - 0.05 * k_, sr.uniform(0, 6.28), scale=round(k_, 2))
        stones += 1

    # ---- on the water ----
    # the water wheel by the net-dryers' leaf, its beams on the rim, the wheel over the bay
    w3, aw = pads['w3'], deg(P['wheel'])
    put('wheel', np.array(w3['c']) + D_(aw) * (w3['r'] - 0.3), w3['z'], facing(np.cos(aw), -np.sin(aw)))
    solid(np.array(w3['c']) + D_(aw) * (w3['r'] - 0.9), 0.9, w3['z'], w3['z'] + 1.4)
    solid(np.array(w3['c']) + D_(aw) * (w3['r'] + 3.0), 1.5, -3.0, w3['z'] + 4.4)
    # the canoes: at the boats' stage, by the shore leaf, by the boat builder's
    side = D_(deg(P['stage'] + 90))
    moor = [(s0 + ds * 4.2 + side * 3.35, P['stage']), (s0 + ds * 6.4 - side * 3.35, P['stage'])]
    for name, a_ in (('shore', 325), ('e2', 60), ('w3', 335), ('square', 212)):
        d = pads[name]
        moor.append((np.array(d['c']) + D_(deg(a_)) * (d['r'] + 1.75), a_ + 90))
    canoes = []
    for c_, a_ in moor:
        w, t = at(c_), np.array([np.cos(deg(a_)), -np.sin(deg(a_))])
        if max(ground(*(w + t * k)) for k in (-3, 0, 3)) < -0.8:
            site.piece('lm/ga_canoe', w[0], w[1], -0.05, facing(t[0], t[1]))
            canoes.append(w)

    discs = [(at(d['c']), d['r']) for d in pads.values()]
    segs = [(at(b['p'][:2]), at(b['q'][:2])) for b in P['ways'] + [B]] + [(at(s0), at(s0 + ds * 9.0))]

    def off(x, z, m):
        """Clear by m of every leaf, way and mooring."""
        if min(np.hypot(x - c[0], z - c[1]) - r for c, r in discs) < m or any(np.hypot(x - c[0], z - c[1]) < 3.6 + m for c in canoes):
            return False
        for a_, b_ in segs:
            e = b_ - a_
            t = min(1.0, max(0.0, ((x - a_[0]) * e[0] + (z - a_[1]) * e[1]) / (e @ e)))
            if np.hypot(*(a_ + e * t - (x, z))) < m + 2.2:
                return False
        return True
    # the giant lilies (village_ga.py `lily`: stems out of the bay, a cupped leaf on each) between the leaves and round the village
    lilies = 0
    for k in range(400):
        if lilies >= 20:
            break
        x, z = cx + rng.uniform(-150, 150), cz + rng.uniform(-125, 95)
        if min(np.hypot(x - c[0], z - c[1]) - r for c, r in discs) > 30 or not off(x, z, 4.6) or ground(x, z) > -1.5 or np.hypot(x - end[0], z - end[1]) < 30:
            continue
        if any(np.hypot(x - q_['x'], z - q_['z']) < 13 for q_ in site.pieces if q_['m'] == 'lm/ga_lily'):
            continue
        site.piece('lm/ga_lily', x, z, 0.0, rng.uniform(0, 6.28))
        lilies += 1
    # the water lilies (the owner's models: village_ga.py `wlily` one leaf, `wlilyc` a cluster with its flower) afloat, singly and in
    # clusters: most along the leaves' edges and in the bays between them, the rest scattered farther out; on water a metre deep or
    # more (the swell's crest, 0.14 m, washes over them now and then: they lie 5 cm up)
    lr = np.random.default_rng(SEED + 7)
    floats = {'wlily': 0, 'wlilyc': 0}
    for k in range(1600):
        if floats['wlily'] >= 100 and floats['wlilyc'] >= 40:
            break
        kind = 'wlilyc' if (k % 3 == 0 and floats['wlilyc'] < 40) or floats['wlily'] >= 100 else 'wlily'
        rad_ = 3.4 if kind == 'wlilyc' else 1.0
        if lr.uniform() < 0.7:                                        # (by a leaf's edge)
            c, r = discs[int(lr.integers(len(discs)))]
            a = lr.uniform(0, 2 * np.pi)
            dd = r + rad_ + lr.uniform(0.6, 7.0)
            x, z = c[0] + np.cos(a) * dd, c[1] + np.sin(a) * dd
        else:
            x, z = cx + lr.uniform(-160, 160), cz + lr.uniform(-130, 95)
        if not off(x, z, rad_ + 0.4) or ground(x, z) > -1.0:
            continue
        if any(np.hypot(x - pc['x'], z - pc['z']) < (1.6 if kind == 'wlily' else 3.0) + (1.0 if pc['m'] == 'lm/ga_wlily' else 3.0)
               for pc in site.pieces if pc['m'] in ('lm/ga_wlily', 'lm/ga_wlilyc', 'lm/ga_lily')):
            continue
        site.piece(f'lm/ga_{kind}', x, z, 0.05, lr.uniform(0, 6.28), scale=round(float(lr.uniform(0.8, 1.35)), 2))
        floats[kind] += 1
    xs, zs = [c[0] for c, _ in discs], [c[1] for c, _ in discs]
    note = {'leaves': len(pads), 'levels': sorted(lv(d['z']) for d in pads.values()), 'houses': sum(len(d['huts']) for d in pads.values()), 'ways': len(P['ways']), 'canoes': len(canoes), 'lilies': lilies, 'water_lilies': floats, 'beach_stones': stones,
            'gate_from_walk_m': round(float(best), 1), 'gate_ground_uneven_m': round(max(gg) - min(gg), 2), 'across_m': [round(max(xs) - min(xs) + 26, 0), round(max(zs) - min(zs) + 26, 0)],
            'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'decks': len(site.decks)}
    return site, note


def po_koro(h, placed):
    """
    The carvers' city in its canyon, and its quarry a way off (design/mata-nui/PO_KORO_CITY.md): domes carved of the honey sandstone,
    in clusters, on the canyon's floor and on four ledges; a gate of two leaning spires with a Matoran's head between them; the market;
    the Suva in a round hollow; the Koli field sunk in the ground; the road of slabs outside, between six heads. The quarry in a gorge
    of its own, where the Toa's masks are cut. Its plan is tools/landmarks/po/plan.py's (data/po_koro_plan.json), its ground po_ground.py's,
    its pieces tools/landmarks/po's, set here by po_place.py as the owner approved them: `lm/po_<piece>`.
    """
    P = PG.plan()
    site, quarry = Site('po_koro', placed['sites']['po_koro'], 190), Site('po_quarry', (PG.QX, PG.QZ), 140)
    site.way_out = (float(PG.G[0]), float(PG.G[1]))
    quarry.way_out = (float(PG.QG[0]), float(PG.QG[1]))
    count = {}
    for name, x, y, z, yaw, k, away in po_place.pieces(P):
        if name.startswith('rubble') and not away:                          # (fallen outside the canyon: bedded in the island's own ground, clear of the cliffs' foot)
            x, z = map(float, PG.to_world(*po_place.outside(P['foot'], *PG.to_plan(x, z), 1.7 * k)))
            y = min(float(F.sample(h, np.float32([x + a * k]), np.float32([z + b * k]))[0]) for a in (-1.1, 0, 1.1) for b in (-1.1, 0, 1.1)) - 0.1 * k
        (quarry if away else site).piece(f'lm/po_{name}', x, z, y, yaw, scale=k)
        count[name] = count.get(name, 0) + 1

    # ---- nothing of the island's grows or lies in the city, in its cliffs, on the road, in the quarry and in its gorge ----
    for x, y, r in po_place.covered(P['foot']):
        site.keep.append((*map(float, PG.to_world(x, y)), r))
    road = np.array(P['road'], float)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(road, axis=0).T))])
    for m in np.arange(0, s[-1] + 1, 10.0):
        x, y = np.interp(m, s, road[:, 0]), np.interp(m, s, road[:, 1])
        site.keep.append((*map(float, PG.to_world(x, y)), 13.0 if x < 230 else 9.0))
    for name in ('rock', 'gorge'):
        for x, y, r in po_place.covered(P['quarry'][name]):
            quarry.keep.append((*map(float, PG.quarry_to_world(x, y)), r))
    n = lambda *k: sum(v for q, v in count.items() if q.startswith(k))
    note = {'clusters of huts': n('hut_'), 'stalls': n('mstall_'), 'goods': n('goods_'), 'fires': n('lamp'), 'gate': [round(float(v), 2) for v in PG.to_world(110, 0)], 'quarry': [round(float(PG.QX), 1), round(float(PG.QZ), 1)],
            'keep': [len(site.keep), len(quarry.keep)], 'pieces': [len(site.pieces), len(quarry.pieces)]}
    return [site, quarry], note


def le_koro(h, placed):
    """
    The village in the treetops (design/mata-nui/LE_KORO_CITY.md): twenty platforms on giant trees over the marsh beside Lake
    Kanae, each at a height of its own, joined by rope bridges; the plaza with the Suva; Turaga Matau's house at the stair's head;
    the throwing range and the Gukko Force's three roosts on giants cut level. Its plan is tools/landmarks/le/le_plan.py's
    (data/le_koro_plan.json), what stands about on it le_city.py's (data/le_koro_things.json), its pieces `lm/le_<piece>`.

    The plan's frame: x east, y north, z over the plaza's boards; angles from east, a quarter turn north; its 0 the site's middle.
    """
    here = os.path.dirname(os.path.abspath(__file__))
    P, things = (json.load(open(os.path.join(here, 'data', f'le_koro_{n}.json'))) for n in ('plan', 'things'))
    rng = np.random.default_rng(SEED + 4)
    cx, cz = placed['sites']['le_koro']
    c0 = np.array([cx, cz])
    site = Site('le_koro', (cx, cz), 110)
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    at = lambda q: np.array([cx + q[0], cz - q[1]])
    deg = np.radians
    D_ = lambda a: np.array([np.cos(a), np.sin(a)])                    # (a direction in the plan's frame)
    Y0 = 28.69                                                         # the plaza's boards (the Suva stands on them: game_export.mjs LE-SUVA)
    lv = lambda z: round(Y0 + z, 2)
    # (le_plan.py's measures: keep them in step)
    T0, S_IN, S_OUT, RISE, N_Q, COLUMN_R = np.array([-22.6, 0.0]), 3.9, 6.5, 1.85, 13, 3.8
    GOURDS = {'matau': [(0, 0, 5.0, 9.4), (4.7, -.5, 3.1, 6.0), (-4.5, -.8, 2.9, 5.6)], 'hut3': [(0, 0, 3.1, 6.4), (2.75, -.55, 2.2, 4.6), (-2.6, -.75, 2.0, 4.2)],
              'hut_b': [(0, 0, 2.9, 6.2), (2.35, -.75, 1.9, 4.0)], 'hut': [(0, 0, 3.3, 6.2)]}
    P_kini = np.array(placed['routes']['kini_le'], float)[:, :2]
    far = np.hypot(P_kini[:, 0] - cx, P_kini[:, 1] - cz)
    q = P_kini[far > 125][np.argmin(far[far > 125])] - c0
    site.way_out = tuple(q / np.linalg.norm(q))

    def put(name, q, z, yaw=0.0):
        w = at(q)
        site.piece(f'lm/le_{name}', w[0], w[1], lv(z), yaw)

    def solid(q, r, z0, z1):
        w = at(q)
        site.circle(w[0], w[1], r, lv(z1), foot=lv(z0))

    # ---- the giants it hangs on, and those cut level ----
    a_C = deg(-26)                                                     # the climb looks this way (the great tree's gap is its own +x)
    for k, t in enumerate(P['trees']):
        w = at((t['x'], t['y']))
        great = t['m'].endswith('great')
        turn = float(rng.uniform(0, 6.28))
        # (leafcheck.mjs --turn: turned so that no bough of theirs comes into the way over a platform or a bridge)
        turn = {(0, 19): 0.175, (-45, 33): 1.70, (11, 67): 1.22, (-15, 70): 1.22, (-43, 73): 3.23}.get((round(t['x']), round(t['y'])), turn)
        site.tree(t['m'], w[0], w[1], 0.5, a_C if great else turn)
    w = at(T0)
    site.circle(w[0], w[1], COLUMN_R + 0.15, lv(9.25) + 6.0, foot=ground(*w) + 4.0)

    # ---- its platforms, their timber, rails, bridges and all that stands on them ----
    deck = P['decks']
    for name in ['stair', 'glow', *deck]:
        put(f'city_{name}', (0, 0), 0.0)
    for name, d in deck.items():
        w = at(d['c'])
        site.decks.append({'shape': 'disc', 'x': round(float(w[0]), 2), 'z': round(float(w[1]), 2), 'r': round(d['r'] - 0.05, 2), 'top': lv(d['z']), 'rail': True, 'thick': 0.6, 'id': f'le_{name}'})
        if d['stump']:
            solid(d['c'], 3.05, ground(*w) - Y0 - 1.0, d['z'] - 0.7)
            solid(d['c'], 5.2, ground(*w) - Y0 - 1.0, ground(*w) - Y0 + 1.6)   # (its roots)
        for v in d['huts']:
            yaw = deg(v['look'] - 90)
            put(v['m'], (v['x'], v['y']), d['z'], yaw)
            for bx, by, r, tall in GOURDS[v['m']]:
                e = np.array([v['x'], v['y']]) + D_(yaw) * bx + D_(yaw + np.pi / 2) * by
                solid(e, r * 0.96, d['z'], d['z'] + tall)
    for kind, x, y, a_, b_, turn, z0, z1 in things['solids']:
        w = at((x, y))
        if kind == 'circle':
            site.circle(w[0], w[1], a_, lv(z1), foot=lv(z0))
        else:
            site.box(w[0], w[1], a_, b_, turn, lv(z1), foot=lv(z0))
    w0, r0, y0 = at(deck['range']['c']), deck['range']['r'], lv(deck['range']['z'])
    for x, y, z in things['targets']:                                  # the throwers' marks: seen whole from anywhere on their deck
        w = at((x, y))
        site.sights.append({'x': round(float(w0[0]), 2), 'z': round(float(w0[1]), 2), 'r': r0, 'y': y0, 'to': [round(float(w[0]), 2), lv(z), round(float(w[1]), 2)], 'wide': 1.4})
    for _, a_, x, y, z in things['hang']:                              # the houses let down among the leaves, their doors looking out
        put('hut_hang', (x, y), z - 0.18, deg(a_ - 90))

    # ---- the Gukko's landing stages: boards out over the drop
    for name, a_ in (('g1', 330), ('g2', 15), ('g3', 100)):
        d = deck[name]
        w = at(np.array(d['c']) + D_(deg(a_)) * (d['r'] + 2.0))
        site.decks.append({'shape': 'box', 'x': round(float(w[0]), 2), 'z': round(float(w[1]), 2), 'hx': 2.4, 'hz': 2.9, 'yaw': round(float(deg(a_)), 4), 'top': lv(d['z']), 'rise': 0.0, 'rail': True, 'thick': 0.3, 'id': f'le_stage_{name}'})

    # ---- the stair round the great tree, the climb to its foot ----
    R_MID, Z_L = (S_IN + S_OUT) / 2, -8 * RISE
    pt = lambda q, y: {'x': round(float(at(q)[0]), 2), 'y': round(Y0 + y, 2), 'z': round(float(at(q)[1]), 2)}
    stair = [pt(T0 + D_(deg(30 * k)) * R_MID, Z_L + k * RISE / 3) for k in range(3 * N_Q + 1)]
    site.decks.append({'shape': 'path', 'points': stair, 'width': 3.0, 'rail': True, 'thick': 0.4, 'id': 'le_stair'})
    face = T0 + D_(a_C) * (COLUMN_R + 3.9)                             # the roots' front
    blk, land = face - D_(a_C) * 1.95, face - D_(a_C) * 2.05 - D_(a_C + np.pi / 2) * -0.25
    base = lv(Z_L - 9.0)
    w = at((-16.15, 0.0))                                              # (the threshold between the stair's ring and the plaza's rim)
    site.decks.append({'shape': 'box', 'x': round(float(w[0]), 2), 'z': round(float(w[1]), 2), 'hx': 0.5, 'hz': 1.7, 'yaw': 0.0, 'top': lv(0.0), 'rise': 0.0, 'thick': 0.3, 'id': 'le_threshold'})
    climb_block = {'id': 'le_climb', 'x': round(float(at(blk)[0]), 2), 'z': round(float(at(blk)[1]), 2), 'yaw': round(facing(np.cos(a_C), -np.sin(a_C)), 4), 'w': 3.3, 'd': 3.9, 'h': 9.0, 'base': base,
                   'climb': True, 'ledge': True, 'look': 'site'}
    w = at(land)
    site.decks.append({'shape': 'box', 'x': round(float(w[0]), 2), 'z': round(float(w[1]), 2), 'hx': 2.1, 'hz': 2.6, 'yaw': round(float(a_C), 4), 'top': lv(Z_L), 'rise': 0.0, 'rail': True, 'thick': 0.4, 'id': 'le_landing'})
    w = at(face + D_(a_C) * 4.0)
    site.keep.append((w[0], w[1], 7.0))

    # ---- the bridges, and what a body must be able to walk (walkcheck.mjs): the stair to every storey it passes, each bridge both ways ----
    lp = [round(float(v), 2) for v in at(land)]
    on_stair = lambda q: [[p['x'], p['z']] for p in stair[:q + 1]]
    rp = lambda q: [round(float(v), 2) for v in at(q)]
    for name, q, to in (('plaza', 24, (-12.5, -1.2)), ('mid', 30, (-32.5, 0.0)), ('upper', 39, None), ('low1', 6, (-31.5, 0.0))):
        d = deck[name]
        end = np.array(to) if to else np.array(d['c']) + D_(deg(305.9)) * (d['r'] - 2.4)
        site.climbs.append({'id': f'le_stair_{name}', 'points': [lp] + on_stair(q) + [rp(end)], 'to': lv(d['z']), 'from': lv(Z_L) + 0.1})
    for b in P['bridges']:
        p, q = np.array(b['p']), np.array(b['q'])
        u = (q - p)[:2] / np.hypot(*(q - p)[:2])
        s_ = np.linspace(-0.6, b['span'] + 0.6, 9)
        pts = []
        for v in s_:
            t = float(np.clip(v / b['span'], 0, 1))
            pts.append(pt(p[:2] + u * v, p[2] + (q[2] - p[2]) * t - b['sag'] * 4 * t * (1 - t)))
        site.decks.append({'shape': 'path', 'points': pts, 'width': 3.35, 'rail': True, 'thick': 0.3, 'id': f"le_bridge_{b['a']}_{b['b']}"})
        way = [rp(p[:2] - u * 1.9)] + [[v['x'], v['z']] for v in pts[1:-1]] + [rp(q[:2] + u * 1.9)]
        site.climbs.append({'id': f"le_bridge_{b['a']}_{b['b']}", 'points': way, 'to': lv(q[2]), 'from': lv(p[2]) + 0.1})
        site.climbs.append({'id': f"le_bridge_{b['b']}_{b['a']}", 'points': way[::-1], 'to': lv(p[2]), 'from': lv(q[2]) + 0.1})

    # ---- the lift: a great basket on a hawser between the forest floor and the plaza (src/js/world/lift.js moves it) ----
    L_ = np.array(P['lift']['at'], float)
    R_pod = P['lift']['r']
    pod = at(L_)
    yg = max(ground(*at(L_ + D_(t) * r)) for t in np.linspace(0, 6.28, 16, endpoint=False) for r in (0.0, 2.0, R_pod))
    low = round(yg + 0.42, 2)
    for m, y in (('lift_cage', low), ('lift_rope', low)):
        site.piece(f'lm/le_{m}', pod[0], pod[1], y, 0.0, air=True)
    w = at(D_(deg(225)) * 16.05)                                       # (the sill between the plaza's rim and the basket: held by its rail while the basket is away)
    site.decks.append({'shape': 'box', 'x': round(float(w[0]), 2), 'z': round(float(w[1]), 2), 'hx': 0.4, 'hz': 2.2, 'yaw': round(float(deg(225)), 4), 'top': lv(0.0), 'rise': 0.0, 'rail': True, 'thick': 0.3, 'id': 'le_sill'})
    walls = []                                                         # its wicker sides, open toward the plaza and away from it
    for a0, a1 in ((45 + 24, 225 - 24), (225 + 24, 405 - 24)):
        for t in np.linspace(a0, a1, 11)[:-1] + (a1 - a0) / 20:
            walls.append([round(float(v), 3) for v in (np.cos(deg(t)) * R_pod, -np.sin(deg(t)) * R_pod, 0.16, R_pod * deg((a1 - a0) / 20) + 0.05, deg(t))])
    eye = at(L_ + D_(deg(225)) * 13.0 + D_(deg(315)) * 9.0)
    site.lift = {'cage': [round(float(pod[0]), 2), low, round(float(pod[1]), 2)], 'hook': 7.82, 'wheel': lv(11.4), 'stops': [lv(0.0), low], 'names': ['LE-KORO, THE TREETOPS', 'THE FOREST FLOOR'],
                 'eye': [round(float(eye[0]), 2), round(float(eye[1]), 2)], 'r': R_pod, 'walls': walls, 'wall': [-0.3, 1.15]}
    site.keep.append((pod[0], pod[1], R_pod + 3.0))
    out = at(L_ + D_(deg(225)) * 8.0)
    site.keep.append((out[0], out[1], 5.0))

    # ---- the vines over the Le-Wahi tunnel's mouth (the owner's), from the brow of its rock ----
    le = next(m for m in json.load(open(os.path.join(here, 'data', 'landmarks.json')))['landmarks'] if m['id'] == 'onu_mouth_le')
    for bx, by, up, s_ in ((-5.1, 1.7, 8.2, 0.95), (-1.9, 2.1, 9.0, 0.6), (1.2, 1.9, 9.1, 0.52), (3.9, 1.7, 8.5, 0.85), (6.3, 1.2, 6.9, 0.7)):
        w_ = np.array([le['at'][0], le['at'][2]]) + np.array(local(0.0, 0.0, le['yaw'], bx, -by))
        site.piece('lm/le_vines', w_[0], w_[1], le['at'][1] + up, le['yaw'], scale=s_, air=True)

    gs = [ground(*at(D_(a) * r)) for a in np.linspace(0, 6.28, 24) for r in (10, 30, 50, 70, 85)]
    note = {'ground_under_it': [round(min(gs), 1), round(max(gs), 1)], 'levels': {n: lv(d['z']) for n, d in deck.items()}, 'landing_over_ground': round(lv(Z_L) - ground(*at(face)), 2), 'lift': [low, lv(0.0)],
            'climb_block': climb_block, 'trees': len(site.trees), 'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'walk_decks': len(site.decks), 'walks': len(site.climbs)}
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

    # ---- all that stands in it (ko_place.py: the layout the owner approved) ----
    put, lights = ko_place.village(P, TUN)
    count = {}
    for name, q, z, out, k in put:
        w = at(q)
        count[name] = count.get(name, 0) + 1
        if name.startswith('spruce'):                                 # (a tree of the island's own kit)
            site.tree(name, w[0], w[1], k, facing(-out[0], out[1]) % (2 * np.pi), up=z)
            continue
        site.piece(f'lm/ko_{name}', w[0], w[1], Y0 + z, facing(-out[0], out[1]), scale=k)
    t0, td = np.array(TUN['at']), np.array(TUN['d'])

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
    over(gx - 4.6, gx + 4.6, gy - 3.2, gy + 1.2, 8.8, 14.0)           # (over the gate's passage)
    over(74.5, 97.0, 6.5, 29.5, LV[3] + 14.4, LV[3] + 18.0)           # (over the Sanctum's hall)

    # ---- the Drifts: red signal flags along the way ----
    mouth = t0 + td * TUN['l']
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
    ring = np.array(P['ring'])[:, :2]
    inside = ko_place.inside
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
    n = lambda *k: sum(v for q, v in count.items() if q.startswith(k))
    note = {'houses': {k: count[k] for k in ('hut_a', 'hut_c', 'hut_d', 'nuju')}, 'rooms_in_the_ice': n('niche_'), 'lights': len(lights), 'spruces': n('spruce'), 'fallen_ice': n('shards'),
            'clumps_of_snow': n('heap_'), 'flags': flags, 'tunnel_m': TUN['l'], 'decks': len(site.decks), 'pieces': len(site.pieces)}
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
            sites += [kept[k] for k in ((build.__name__, 'po_quarry') if build is po_koro else (build.__name__,)) if k in kept]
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
