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

Built so far: TA-KORO (bible 5.1). What is from a source and what is ours is said in kits/kit_koro_ta.py; the
plan below - a wall round the rock's edge, one gate toward the bridge, dwellings in the wall and domed huts
round an open court, a street from the gate lined with pillars - is this project's: no source gives a plan.
"""
import json
import os
import struct

import numpy as np
from PIL import Image, ImageDraw

import world as W
import layout as L
import fields as F

SEED = 2001


class Site:
    """Pieces, obstacles and decks of one place, in world metres."""

    def __init__(self, key, at, radius):
        self.key, self.at, self.radius = key, at, radius
        self.pieces, self.obstacles, self.decks = [], [], []
        self.way_out = (0.0, -1.0)                 # the direction its gate, bridge or shore walkway leaves by
        self.keep = []                             # ground kept clear of rocks and plants (06_scatter.py): the way up to a gate

    def piece(self, model, x, z, y, yaw, scale=1.0):
        """A kit model set down: its middle on the ground at (x, z), its foot at y, turned `yaw`; `scale` times its own size (a rock: no two alike)."""
        p = {'m': model, 'x': round(float(x), 2), 'y': round(float(y), 2), 'z': round(float(z), 2), 'yaw': round(float(yaw), 4)}
        if abs(scale - 1.0) > 1e-3:
            p['s'] = round(float(scale), 3)
        self.pieces.append(p)

    def box(self, x, z, hx, hz, yaw, top):
        """A solid block: half sizes along and across the piece it belongs to (`yaw`: that piece's turn), its top's height."""
        self.obstacles.append({'shape': 'box', 'x': round(float(x), 2), 'z': round(float(z), 2), 'hx': round(float(hx), 2), 'hz': round(float(hz), 2),
                               'yaw': round(float(yaw), 4), 'top': round(float(top), 1)})

    def circle(self, x, z, r, top):
        self.obstacles.append({'shape': 'circle', 'x': round(float(x), 2), 'z': round(float(z), 2), 'r': round(float(r), 2), 'top': round(float(top), 1)})

    def out(self):
        return {'id': self.key, 'at': [round(float(self.at[0]), 1), round(float(self.at[1]), 1)], 'radius': self.radius,
                'out': [round(float(self.way_out[0]), 4), round(float(self.way_out[1]), 4)],
                'keep': [{'x': round(float(x), 1), 'z': round(float(z), 1), 'r': round(float(r), 1)} for x, z, r in self.keep],
                'pieces': self.pieces, 'obstacles': self.obstacles, 'decks': self.decks}


def facing(nx, nz):
    """The turn that makes a piece's +z look along (nx, nz)."""
    return float(np.arctan2(nx, nz))


def local(x, z, yaw, lx, lz):
    """A point given in a piece's own frame, in the world."""
    c, s = np.cos(yaw), np.sin(yaw)
    return x + lx * c + lz * s, z - lx * s + lz * c


def ta_koro(h, placed):
    """
    The fortress on its rock. Its ground is the level oval of layout.LAKE_OF_FIRE['usable'], long axis along the
    site's own; the bridge leaves toward layout's 'bridge' (north-north-east, the way to the beach).
    """
    rng = np.random.default_rng(SEED + 1)
    LF, S = L.LAKE_OF_FIRE, L.SITES['ta_koro']
    cx, cz = placed['sites']['ta_koro']
    e1 = np.array(S['axis'], float); e1 /= np.linalg.norm(e1)
    e2 = np.array([-e1[1], e1[0]])
    g = np.array(LF['bridge'], float); g /= np.linalg.norm(g)        # toward the bridge
    level = float(F.sample(h, np.array([cx]), np.array([cz]))[0])
    site = Site('ta_koro', (cx, cz), 220)
    site.way_out = (g[0], g[1])
    at = lambda a, b: (cx + e1[0] * a + e2[0] * b, cz + e1[1] * a + e2[1] * b)        # metres along / across the rock
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])

    # ---- the wall: round the edge of the level ground, the gate where the bridge leaves ----
    A, B = LF['usable'][0] / 2 - 2.2, LF['usable'][1] / 2 - 2.2      # the wall's middle line (its foot is 3.2 m thick)
    t = np.linspace(0, 2 * np.pi, 4001)
    ring = np.stack([A * np.cos(t), B * np.sin(t)], 1)
    # masons build level courses: the whole wall stands at one height, the mean of the ground along its line (the
    # rock is level to a hand or two; the wall's foot goes 1.6 m down). What stands free stands on its own ground.
    ring_xz = np.array([at(a, b) for a, b in ring[::40]])
    wall_y = float(F.sample(h, ring_xz[:, 0], ring_xz[:, 1]).mean())
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(ring, axis=0).T))])
    g_ab = np.array([g @ e1, g @ e2])                                # the bridge's direction in the rock's own frame
    t_gate = float(np.arctan2(g_ab[1] / B, g_ab[0] / A))             # where the ring's outward normal looks that way
    s_gate = float(np.interp(t_gate % (2 * np.pi), t, arc))
    point = lambda s: (np.interp(s % arc[-1], arc, ring[:, 0]), np.interp(s % arc[-1], arc, ring[:, 1]))

    def normal(s):
        (a0, b0), (a1, b1) = point(s - 0.5), point(s + 0.5)
        ta, tb = a1 - a0, b1 - b0
        n = np.array([tb, -ta]) / np.hypot(ta, tb)                    # outward for a ring walked counter-clockwise in (a, b)
        return n if n @ np.array(point(s)) > 0 else -n

    def world_normal(s):
        n = normal(s)
        return n[0] * e1 + n[1] * e2

    GATE_HALF = 8.6                                                   # the gatehouse's half width (its pylons' outer faces)
    wn = world_normal(s_gate)
    gx, gz = at(*point(s_gate))
    gyaw = facing(wn[0], wn[1])
    site.piece('koro_ta/gate', gx, gz, wall_y, gyaw)
    for sx in (-1, 1):                                                # its two pylons are solid; the passage between them is free
        px, pz = local(gx, gz, gyaw, sx * 5.85, 0)
        site.box(px, pz, 2.7, 3.5, gyaw, wall_y + 22.0)

    n_seg = int(round((arc[-1] - 2 * GATE_HALF) / 14.0))
    step = (arc[-1] - 2 * GATE_HALF) / n_seg
    kinds = []
    for i in range(n_seg):
        # dwellings in most of the wall ("the majority of which were built into the walls"): shut doors and open,
        # fire-lit doorways in turn; a buttress now and then; plain wall beside the gate
        k = 'c' if i % 6 == 0 else ('a' if i % 6 == 3 else ('b' if i % 2 else 'd'))
        kinds.append(k if 1 < i < n_seg - 2 else ('c' if i in (0, n_seg - 1) else 'a'))
    for i in range(n_seg):
        s0 = s_gate + GATE_HALF + i * step
        (a0, b0), (a1, b1) = point(s0), point(s0 + step)
        mid = at((a0 + a1) / 2, (b0 + b1) / 2)
        ch = np.array(at(a1, b1)) - np.array(at(a0, b0))
        nrm = np.array([ch[1], -ch[0]]) / np.hypot(*ch)
        if nrm @ (np.array(mid) - np.array([cx, cz])) < 0:
            nrm = -nrm
        yaw = facing(nrm[0], nrm[1])
        site.piece(f'koro_ta/wall_{kinds[i]}', mid[0], mid[1], wall_y, yaw)
        site.box(mid[0], mid[1], np.hypot(*ch) / 2 + 0.3, 1.75, yaw, wall_y + 12.0)
        if kinds[i] in ('b', 'd'):                                    # the dwelling's front stands into the village
            fx, fz = local(mid[0], mid[1], yaw, 0, -(1.6 + 1.0))
            site.box(fx, fz, 3.8, 1.1, yaw, wall_y + 5.6)
        if kinds[i] == 'd':                                           # ... and its porch before the open doorway (no one goes in)
            fx, fz = local(mid[0], mid[1], yaw, 0.9, -4.25)
            site.box(fx, fz, 1.7, 0.95, yaw, wall_y + 3.3)
        if i < n_seg - 1:                                             # a pylon at the joint with the next section
            jx, jz = at(a1, b1)
            site.piece('koro_ta/pylon_b' if i % 3 == 1 else 'koro_ta/pylon_a', jx, jz, wall_y, yaw + (i % 4) * np.pi / 2)
            site.circle(jx, jz, 2.9 if i % 3 == 1 else 2.6, wall_y + (20.5 if i % 3 == 1 else 17.0))

    # ---- the bridge: stone platforms standing in the lava, from under the gate to the shore ----
    # One walkway for the ground rules (a straight line from inside the gate to the shore); the platforms are what
    # is seen under it: each PITCH along the way, end to end with a seam between them, their tops on the walkway's
    # line. The first and the last stand partly in the rock and in the shore.
    PLATFORM, SEAM = 11.0, 0.5                                        # kit_koro_ta.BRIDGE_L; the gap a foot crosses
    d_gate = float(np.hypot(gx - cx, gz - cz))
    far = LF['size'][1] / 2 + 6.0                                     # the lake's rim on that side, and a little
    shore = (cx + g[0] * far, cz + g[1] * far)
    y_shore = ground(*shore)
    w0, w1 = d_gate - 2.0, far                                        # the walkway's two ends, metres from the rock's middle
    deck_y = lambda d: wall_y + (y_shore - wall_y) * (d - w0) / (w1 - w0)
    d0, d1 = d_gate + 4.0, far - 3.0                                  # what the platforms must cover (the gate's passage ends 3.4 m out)
    pitch = PLATFORM + SEAM
    n_pl = int(np.ceil((d1 - d0 + SEAM) / pitch))
    first = (d0 + d1) / 2 - (n_pl - 1) * pitch / 2                    # the chain is centred on the span
    for i in range(n_pl):
        d = first + i * pitch
        site.piece('koro_ta/bridge_b' if i % 2 else 'koro_ta/bridge_a', cx + g[0] * d, cz + g[1] * d, deck_y(d), gyaw + (np.pi if i % 3 == 1 else 0.0))
    site.decks.append({'shape': 'path', 'width': 9.0, 'rail': True, 'thick': 13.0, 'id': 'ta_koro_bridge',
                       'points': [{'x': round(cx + g[0] * w0, 2), 'y': round(wall_y, 2), 'z': round(cz + g[1] * w0, 2)},
                                  {'x': round(shore[0], 2), 'y': round(y_shore, 2), 'z': round(shore[1], 2)}]})
    # the bridge head on the shore: a lesser gate, and beside it the closed house the texts call the winch room
    fort = (cx + g[0] * (far + 9.0), cz + g[1] * (far + 9.0))
    site.piece('koro_ta/fort_a', fort[0], fort[1], ground(*fort), gyaw)
    for sx in (-1, 1):
        px, pz = local(fort[0], fort[1], gyaw, sx * 5.85, 0)
        site.box(px, pz, 2.7, 3.5, gyaw, ground(*fort) + 14.0)
    hx_, hz_ = local(fort[0], fort[1], gyaw, 14.5, 1.0)              # (its door looks back at the bridge)
    site.piece('koro_ta/house_a', hx_, hz_, ground(hx_, hz_), gyaw)
    site.box(hx_, hz_, 3.7, 3.0, gyaw, ground(hx_, hz_) + 6.0)
    site.keep += [(fort[0] + g[0] * 14.0, fort[1] + g[1] * 14.0, 16.0), (fort[0] + g[0] * 34.0, fort[1] + g[1] * 34.0, 12.0)]
    for sx in (-1, 1):                                               # two braziers light the way on from the bridge head
        bx, bz = local(fort[0], fort[1], gyaw, sx * 7.2, 9.5)
        site.piece('koro_ta/brazier_a', bx, bz, ground(bx, bz), 0.0)
        site.circle(bx, bz, 0.95, ground(bx, bz) + 3.2)

    # ---- inside: a street from the gate to an open court, huts round the court ----
    # The ground is paved by the terrain itself (layout.PAVED). The court is clear for a fight (bible 3.5); its
    # middle, where the texts put the Ta-Suva, is left empty: no source shows the 2001 shrine (bible 9.3).
    court_r = 26.0
    side = np.array([-g[1], g[0]])                                   # across the street
    for d in np.linspace(d_gate - 13.0, court_r + 5.0, 3):           # pillars with flame-shaped tops line the street, in pairs
        for sx in (-1, 1):
            x, z = cx + g[0] * d + side[0] * sx * 7.5, cz + g[1] * d + side[1] * sx * 7.5
            site.piece('koro_ta/pillar_a', x, z, ground(x, z), rng.uniform(0, 6.28))
            site.circle(x, z, 0.7, ground(x, z) + 6.0)
    lights = []
    for sx in (-1, 1):                                               # braziers where the street meets the court ...
        lights.append((cx + g[0] * (court_r + 1.5) + side[0] * sx * 9.0, cz + g[1] * (court_r + 1.5) + side[1] * sx * 9.0))
    for a in np.linspace(0, 2 * np.pi, 8, endpoint=False) + 0.4:     # ... and round it
        p = np.array([np.cos(a), np.sin(a)]) * (court_r + 2.0)
        if abs(p @ g_ab - (court_r + 2.0)) < 12.0:
            continue                                                  # (not in the street's mouth)
        lights.append(at(*p))
    for x, z in lights:
        site.piece('koro_ta/brazier_a', x, z, ground(x, z), 0.0)
        site.circle(x, z, 0.95, ground(x, z) + 3.2)
    # free-standing domed huts between the court and the wall, their doors toward the court; none in the street.
    # The largest stands across the court from the gate.
    huts = []

    def put_hut(p, model, r):
        huts.append((np.array(p, float), r))
        x, z = at(*p)
        door = np.array([cx - x, cz - z]); door /= np.linalg.norm(door)          # its door (the piece's -z) looks at the court
        yaw = facing(-door[0], -door[1])
        site.piece(f'koro_ta/{model}', x, z, ground(x, z) - 0.02, yaw)
        site.circle(x, z, r, ground(x, z) + r * 1.2)
        return x, z, yaw

    back = -g_ab * (court_r + 13.0)
    put_hut(back, 'hut_b', 4.9)
    tries = 0
    while len(huts) < 22 and tries < 20000:
        tries += 1
        a = rng.uniform(0, 2 * np.pi)
        k = rng.uniform(0.42, 0.84)
        p = np.array([A * k * np.cos(a), B * k * np.sin(a)])
        model, r = [('hut_a', 4.0), ('hut_b', 4.9), ('hut_c', 3.1), ('hut_a', 4.0)][int(rng.integers(0, 4))]
        along = p @ g_ab
        if np.hypot(*p) < court_r + r + 5.0 or (along > 0 and abs(p @ np.array([-g_ab[1], g_ab[0]])) < 11.5 + r):
            continue                                                  # in the court, or in the street
        if (p[0] / (A - 8.5 - r)) ** 2 + (p[1] / (B - 8.5 - r)) ** 2 > 1:
            continue                                                  # against the wall and its dwellings
        if any(np.hypot(*(p - q)) < r + rq + 4.6 for q, rq in huts):
            continue                                                  # a fighter passes between two huts
        if any(np.hypot(*(np.array(at(*p)) - np.array(l))) < r + 3.0 for l in lights):
            continue
        x, z, yaw = put_hut(p, model, r)
        if len(huts) == 3:                                            # three pillars stand by one hut, as in the game's screen
            for j in range(3):
                px, pz = local(x, z, yaw, r + 1.4 + j * 1.6, -1.2 - 0.5 * j)
                site.piece('koro_ta/pillar_a', px, pz, ground(px, pz), rng.uniform(0, 6.28))
                site.circle(px, pz, 0.7, ground(px, pz) + 6.0)
    note = {'level': round(level, 2), 'wall_level': round(wall_y, 2), 'wall_sections': n_seg, 'section_m': round(step, 2), 'dwellings_in_the_wall': kinds.count('b') + kinds.count('d'), 'huts': len(huts), 'braziers': len(lights) + 2,
            'bridge_platforms': n_pl, 'bridge_m': round(w1 - w0, 1), 'bridge_over_lava_m': round(d1 - d0, 1), 'pieces': len(site.pieces), 'obstacles': len(site.obstacles)}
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
    for i, p in enumerate(pads):
        p['i'], p['ways'] = i, []
        site.piece(f"koro_ga/{p['m']}", p['at'][0], p['at'][1], DECK, rng.uniform(0, 6.28))
        site.decks.append({'shape': 'disc', 'x': round(p['at'][0], 2), 'z': round(p['at'][1], 2), 'r': round(p['r'] - 0.25, 2), 'top': DECK, 'rail': True, 'id': f'ga_pad_{i}'})

    # ---- the walkways: every pad to its neighbours ----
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
    n_walk = 0

    def lay(ax, az, bx, bz, ra, rb, name):
        """A walkway from the rim of one pad (or point a) to the rim of the next: its deck, and leaf pieces along it."""
        nonlocal n_walk
        d = float(np.hypot(bx - ax, bz - az))
        w = np.array([bx - ax, bz - az]) / d
        site.decks.append({'shape': 'path', 'width': WALK_W, 'rail': True, 'id': name,
                           'points': [{'x': round(ax, 2), 'y': DECK, 'z': round(az, 2)}, {'x': round(bx, 2), 'y': DECK, 'z': round(bz, 2)}]})
        s0, s1 = ra - 2.0, d - rb + 2.0                               # the leaves lie two metres onto each pad
        n = max(1, int(np.ceil((s1 - s0) / WALK_PITCH)))
        for k in range(n):
            t = s0 + (k + 0.25) * (s1 - s0) / n
            site.piece('koro_ga/walk_a', ax + w[0] * t, az + w[1] * t, DECK + 0.04, facing(w[0], w[1]) + (np.pi if (k + n_walk) % 2 else 0.0))
        n_walk += n
        return w
    for p, q, d in walks:
        w = lay(p['at'][0], p['at'][1], q['at'][0], q['at'][1], p['r'], q['r'], f"ga_walk_{p['i']}_{q['i']}")
        p['ways'].append(float(np.arctan2(w[1], w[0]))); q['ways'].append(float(np.arctan2(-w[1], -w[0])))
    # the walkway to the beach, from the pad that lies that way, level until the sand rises to meet it
    shore_pad = min((p for p in pads if p['ring'] == 1), key=lambda p: np.hypot(p['at'][0] - (cx + u[0] * 44), p['at'][1] - (cz + u[1] * 44)))
    end = (cx + u[0] * d_shore, cz + u[1] * d_shore)
    lay(shore_pad['at'][0], shore_pad['at'][1], end[0], end[1], shore_pad['r'], 1.0, 'ga_walk_shore')
    shore_pad['ways'].append(float(a0))
    # the gate on the beach: a few steps up the sand from the walkway's end
    gx, gz = end[0] + u[0] * 7.0, end[1] + u[1] * 7.0
    gyaw = facing(u[0], u[1])
    site.piece('koro_ga/gate', gx, gz, ground(gx, gz), gyaw)
    site.keep += [(gx, gz, 15.0), (gx + u[0] * 18.0, gz + u[1] * 18.0, 15.0), (gx + u[0] * 36.0, gz + u[1] * 36.0, 12.0)]
    for sx in (-1, 1):
        px, pz = local(gx, gz, gyaw, sx * 4.75, 0)
        site.box(px, pz, 1.8, 2.0, gyaw, ground(gx, gz) + 10.6)

    # ---- on the pads ----
    free = lambda p, n=1: sorted(np.linspace(0, 2 * np.pi, 72, endpoint=False), key=lambda a: -min([abs((a - w + np.pi) % (2 * np.pi) - np.pi) for w in p['ways']] or [9]))[:n]

    def spread(p, taken, n):
        """`n` directions on a pad away from its walkways and from each other."""
        out = []
        for a in sorted(np.linspace(0, 2 * np.pi, 72, endpoint=False) + rng.uniform(0, 0.08), key=lambda a: -min([abs((a - w + np.pi) % (2 * np.pi) - np.pi) for w in p['ways'] + taken + out] or [9])):
            if len(out) < n and min([abs((a - w + np.pi) % (2 * np.pi) - np.pi) for w in p['ways'] + taken + out] or [9]) > 0.42:
                out.append(float(a))
        return out
    huts = 0
    for p in pads:
        px, pz, R = p['at'][0], p['at'][1], p['r']
        # the raised rim, all round but where a walkway comes on
        m = int(round(2 * np.pi * R / RIM_L))
        for k in range(m):
            a = (k + 0.5) / m * 2 * np.pi
            if any(abs((a - w + np.pi) % (2 * np.pi) - np.pi) < np.arcsin(min(1.0, (WALK_W / 2 + 1.0) / R)) for w in p['ways']):
                continue
            site.piece('koro_ga/rim_a', px + np.cos(a) * (R - 0.25), pz + np.sin(a) * (R - 0.25), DECK, facing(np.cos(a), np.sin(a)))
        if p['ring'] == 0:
            site.piece('koro_ga/mat_b', px, pz, DECK, rng.uniform(0, 6.28))       # the great pad is kept clear: only a mat at its heart
            continue
        taken = []
        a = free(p)[0]
        big = p['ring'] == 1
        model, hr = ('hut_leaf_a', 4.2) if big else (('hut_leaf_b', 3.4) if p['i'] % 2 else ('hut_rib_a', 2.6))
        d = R - hr - 1.9
        hx, hz = px + np.cos(a) * d, pz + np.sin(a) * d
        site.piece(f'koro_ga/{model}', hx, hz, DECK, facing(np.cos(a), np.sin(a)))      # (its back to the water, its front to the pad)
        site.circle(hx, hz, hr * (0.84 if 'leaf' in model else 1.02), DECK + hr * 1.2)
        if 'leaf' in model:
            site.piece('koro_ga/mat_a', hx - np.cos(a) * hr * 0.75, hz - np.sin(a) * hr * 0.75, DECK, facing(np.cos(a), np.sin(a)))
        huts += 1
        taken.append(a)
        # what grows and stands at the pad's edge: flax, bamboo, a loom
        for j, a2 in enumerate(spread(p, taken, 3 if big else 2)):
            kind = ('flax_a', 'bamboo_a', 'flax_a')[j] if (p['i'] + j) % 4 else 'loom_a'
            d2 = R - (1.6 if kind != 'loom_a' else 2.4)
            x2, z2 = px + np.cos(a2) * d2, pz + np.sin(a2) * d2
            site.piece(f'koro_ga/{kind}', x2, z2, DECK, facing(-np.cos(a2), -np.sin(a2)) if kind == 'loom_a' else rng.uniform(0, 6.28))
            site.circle(x2, z2, 0.8 if kind != 'loom_a' else 1.1, DECK + (3.0 if kind != 'bamboo_a' else 6.5))
    xs = [p['at'][0] for p in pads]; zs = [p['at'][1] for p in pads]
    note = {'deck': DECK, 'pads': len(pads), 'huts': huts, 'walkways': len(walks) + 1, 'walk_pieces': n_walk, 'shore_walk_m': round(d_shore - 44 - 15, 1),
            'to_the_beach_deg': round(float(np.degrees(a0)), 0), 'across_m': [round(max(xs) - min(xs) + 24, 0), round(max(zs) - min(zs) + 24, 0)],
            'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'decks': len(site.decks)}
    return site, note


def po_koro(h, placed):
    """
    The carvers' village in its ring of rock (bible 5.3; kits/kit_koro_po.py). Its ground is layout.SITES' level
    oval of 250 by 200 m on the desert's edge. Pinnacles and low rocks close it round ("surrounded by huge rocks
    and there was only one entrance in"); the one gap looks down the road the Path of Prophecies comes by. Inside:
    domes in loose clusters, a way from the gap to an open middle, and the Koli field "toward the back of the
    village" between two stepped terraces. The plan is this project's: no source gives one.
    The gate itself - "carved into the mouth of a large Matoran head" - is a sculpture this step does not make:
    the gap is left clear for it (MATA_NUI_EXTERNAL_ASSETS.md PO-01).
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

    # ---- the ring of rock ----
    ra, rb = A - 7.0, B - 7.0
    t = np.linspace(0, 2 * np.pi, 4001)
    ring = np.stack([ra * np.cos(t), rb * np.sin(t)], 1)
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(ring, axis=0).T))])
    t_gate = float(np.arctan2(g[1] / rb, g[0] / ra))                 # where the ring's outward normal looks down the road
    s_gate = float(np.interp(t_gate % (2 * np.pi), t, arc))
    point = lambda s_: (float(np.interp(s_ % arc[-1], arc, ring[:, 0])), float(np.interp(s_ % arc[-1], arc, ring[:, 1])))
    GAP = 6.5                                                         # half the clear way in (a fighter of 5.2 m passes, and the carved head will stand here)
    kinds = {'pinnacle_a': 5.6, 'pinnacle_b': 4.4, 'pinnacle_c': 3.3, 'rock_a': 3.3}      # what stands in the ring, and how wide it is as a thing to walk round
    tops = {'pinnacle_a': 22.0, 'pinnacle_b': 16.0, 'pinnacle_c': 12.0, 'rock_a': 4.5}
    s_, n_rock, first = s_gate + GAP + 5.6, 0, True
    order = ('pinnacle_b', 'rock_a', 'pinnacle_c', 'pinnacle_a', 'pinnacle_c', 'rock_a', 'pinnacle_b', 'pinnacle_a', 'rock_a', 'pinnacle_c')
    in_ring = []                                                      # the ring's rocks in order: (x, z, radius)
    while s_ < s_gate + arc[-1] - GAP - 5.0:
        left = s_gate + arc[-1] - GAP - s_
        flank = first or left < 13.0                                  # the two that flank the way in are the tallest
        m = 'pinnacle_a' if flank else order[n_rock % len(order)]
        k = 1.15 if flank else float(rng.uniform(0.72, 1.35))         # no two rocks of one size
        r = kinds[m] * k
        a, b = point(s_)
        out = np.array([a / ra ** 2, b / rb ** 2]); out /= np.linalg.norm(out)
        push = 0.0 if flank else float(rng.uniform(-1.5, 5.0))        # ... nor on one line
        x, z = at(a + out[0] * push, b + out[1] * push)
        site.piece(f'koro_po/{m}', x, z, ground(x, z), rng.uniform(0, 6.28), scale=k)
        site.circle(x, z, r, ground(x, z) + tops[m] * k)
        in_ring.append((x, z, r))
        if not flank and m != 'rock_a' and rng.random() < 0.45:      # here and there a second rock stands behind the first
            m2, k2 = ('pinnacle_c', 'rock_a')[int(rng.integers(0, 2))], float(rng.uniform(0.8, 1.5))
            x2, z2 = at(a + out[0] * (push + r + 4.0), b + out[1] * (push + r + 4.0) + rng.uniform(-3, 3))
            site.piece(f'koro_po/{m2}', x2, z2, ground(x2, z2), rng.uniform(0, 6.28), scale=k2)
            site.circle(x2, z2, kinds[m2] * k2, ground(x2, z2) + tops[m2] * k2)
        first = False
        n_rock += 1
        s_ += r * 0.9 + kinds[order[n_rock % len(order)]] * 0.78      # (they stand shoulder to shoulder: no body passes between two)
    ga, gb = point(s_gate)
    gate = at(ga, gb)
    site.keep += [(gate[0] + g[0] * k, gate[1] + g[1] * k, 14.0) for k in (0.0, 18.0, 36.0)]
    for sx, model in ((-1, 'pennant_a'), (1, 'pennant_b')):           # two pennants mark the way in
        x, z = gate[0] + side[0] * sx * 4.6 - g[0] * 4.0, gate[1] + side[1] * sx * 4.6 - g[1] * 4.0
        site.piece(f'koro_po/{model}', x, z, ground(x, z), facing(g[0], g[1]) + sx * 0.4)
        site.circle(x, z, 0.3, ground(x, z) + 6.0)

    # ---- the Koli field toward the back, between two terraces ----
    FL, FW = 46.0, 30.0                                               # the pitch: along `side`, along the road's line
    fc = np.array([cx, cz]) - g * (A * 0.46)
    for sg in (-1, 1):
        for k in (-1, 0, 1):
            p = fc + g * sg * (FW / 2 + 4.6) + side * k * 12.0
            site.piece('koro_po/terrace_a', p[0], p[1], ground(p[0], p[1]), facing(g[0] * sg, g[1] * sg))      # (it rises away from the pitch)
            site.box(p[0], p[1], 6.0, 3.2, facing(g[0] * sg, g[1] * sg), ground(p[0], p[1]) + 3.4)
    for k in np.arange(-FL / 2, FL / 2 + 0.1, 5.75):                  # low stones along the two open ends and under the terraces
        for sg in (-1, 1):
            p = fc + side * k + g * sg * (FW / 2 + 0.6)
            site.piece('koro_po/kerb_a', p[0], p[1], ground(p[0], p[1]), facing(g[0], g[1]) + np.pi / 2)
    for k in np.arange(-FW / 2 + 3.0, FW / 2 - 2.9, 6.0):
        for sg in (-1, 1):
            p = fc + side * sg * (FL / 2 + 0.6) + g * k
            site.piece('koro_po/kerb_a', p[0], p[1], ground(p[0], p[1]), facing(g[0], g[1]))
    for sa, sb in ((-1, -1), (-1, 1), (1, -1), (1, 1)):               # a pennant at each corner
        p = fc + side * sa * (FL / 2 + 2.0) + g * sb * (FW / 2 + 2.0)
        site.piece('koro_po/pennant_a' if sa * sb > 0 else 'koro_po/pennant_b', p[0], p[1], ground(p[0], p[1]), rng.uniform(0, 6.28))
        site.circle(p[0], p[1], 0.3, ground(p[0], p[1]) + 6.0)

    # ---- the huts: domes in clusters, each round a little yard its doors open on ----
    plaza = 15.0                                                      # the open middle (a place is kept here for the Po-Suva: no source shows it)
    sizes = {'dome_a': 5.1, 'dome_b': 4.0, 'dome_c': 2.9, 'dome_stack_a': 5.6}
    huts, yards, tries = [], [], 0

    def free(w, r):
        """Whether a thing of radius r may stand at w (world): off the middle, the way in, the field, the ring and the other huts."""
        p = w - np.array([cx, cz])
        if np.hypot(*p) < plaza + r + 2.0:
            return False
        if p @ g > 0 and abs(p @ side) < 8.5 + r:
            return False                                              # the way from the gap to the middle stays open
        f = w - fc
        if abs(f @ side) < FL / 2 + 6.0 + r and abs(f @ g) < FW / 2 + 11.5 + r:
            return False                                              # the field and its terraces
        if (p[0] / (ra - 11.0 - r)) ** 2 + (p[1] / (rb - 11.0 - r)) ** 2 > 1:
            return False                                              # under the ring of rock
        return not any(np.hypot(*(w - q)) < r + rq + 4.4 for q, rq in huts)      # a fighter passes between two huts
    while len(yards) < 12 and tries < 20000:
        tries += 1
        a_, k = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform(0.06, 0.62))
        y_ = np.array([cx + ra * k * np.cos(a_), cz + rb * k * np.sin(a_)])
        if not free(y_, 9.0) or any(np.hypot(*(y_ - q)) < 37.0 for q in yards):
            continue
        yards.append(y_)
        n = int(rng.integers(4, 7))
        a0 = rng.uniform(0, 2 * np.pi)
        models = ['dome_a' if len(yards) % 3 == 1 else 'dome_stack_a'] + [('dome_b', 'dome_c', 'dome_b', 'dome_c', 'dome_c')[j % 5] for j in range(n - 1)]
        for j, model in enumerate(models):
            r = sizes[model]
            for attempt in range(12):
                ang = a0 + j * 2 * np.pi / n + rng.uniform(-0.25, 0.25)
                w = y_ + np.array([np.cos(ang), np.sin(ang)]) * (7.5 + r + rng.uniform(0.0, 4.5) + attempt * 0.8)
                if free(w, r):
                    break
            else:
                continue
            huts.append((w, r))
            door = y_ - w; door /= np.linalg.norm(door)
            ang_d = np.arctan2(door[1], door[0]) + rng.uniform(-0.3, 0.3)
            yaw = facing(-np.cos(ang_d), -np.sin(ang_d))               # (the piece's -z is its doorway: it opens on the yard)
            site.piece(f'koro_po/{model}', w[0], w[1], ground(w[0], w[1]), yaw)
            site.circle(w[0], w[1], r, ground(w[0], w[1]) + (4.6 if model != 'dome_c' else 3.2))
            if model == 'dome_stack_a':                               # the small dome at its foot
                x2, z2 = local(w[0], w[1], yaw, -3.6, -1.2)
                site.circle(x2, z2, 2.3, ground(x2, z2) + 2.0)
            if model == 'dome_a':                                     # a pennant by a great dome
                x2, z2 = local(w[0], w[1], yaw, r + 0.8, -2.0)
                site.piece('koro_po/pennant_a' if len(yards) % 2 else 'koro_po/pennant_b', x2, z2, ground(x2, z2), rng.uniform(0, 6.28))
                site.circle(x2, z2, 0.3, ground(x2, z2) + 6.0)
    lo = [ground(*at(ra * 0.9 * np.cos(q), rb * 0.9 * np.sin(q))) for q in np.linspace(0, 6.28, 60)]
    # No body passes between two rocks of the ring: where two stand apart (they are set unevenly), a low rock
    # lies between them, wide enough to touch both.
    closed = [in_ring[0]]
    for a_, b_ in zip(in_ring[:-1], in_ring[1:]):
        room_ = float(np.hypot(b_[0] - a_[0], b_[1] - a_[1]) - a_[2] - b_[2])
        if room_ > -0.5:
            # (set where the room is: between the two rocks' sides, not between their middles)
            d_ = np.array([b_[0] - a_[0], b_[1] - a_[1]]); d_ /= np.linalg.norm(d_)
            mx, mz = a_[0] + d_[0] * (a_[2] + room_ / 2), a_[1] + d_[1] * (a_[2] + room_ / 2)
            rf = max(1.7, room_ / 2 + 1.1)
            site.piece('koro_po/rock_a', mx, mz, ground(mx, mz), rng.uniform(0, 6.28), scale=rf / 3.3)
            site.circle(mx, mz, rf, ground(mx, mz) + 4.5 * rf / 3.3)
            closed.append((mx, mz, rf))
        closed.append(b_)
    # how much room is left between each thing of the ring and the next (less than nothing: they touch)
    room = [float(np.hypot(b_[0] - a_[0], b_[1] - a_[1]) - a_[2] - b_[2]) for a_, b_ in zip(closed[:-1], closed[1:])]
    way_in = float(np.hypot(in_ring[0][0] - in_ring[-1][0], in_ring[0][1] - in_ring[-1][1]) - in_ring[0][2] - in_ring[-1][2])
    note = {'ground': [round(min(lo), 1), round(max(lo), 1)], 'ring_pieces': len(closed), 'widest_room_between_two_rocks_m': round(max(room), 2), 'way_in_clear_m': round(way_in, 1), 'gap_m': 2 * GAP, 'huts': len(huts), 'yards': len(yards), 'field_m': [FL, FW],
            'way_out': [round(float(g[0]), 2), round(float(g[1]), 2)], 'pieces': len(site.pieces), 'obstacles': len(site.obstacles)}
    return site, note


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    placed = json.load(open(f'{W.OUT}/placed.json'))
    h = T['h'].astype(np.float64)
    sites, notes = [], {}
    for build in (ta_koro, ga_koro, po_koro):
        site, note = build(h, placed)
        sites.append(site.out())
        notes[site.key] = note
        print(site.key, note)
    kits = sorted({p['m'].split('/')[0] for s in sites for p in s['pieces']})
    json.dump({'kits': kits, 'sites': sites}, open(f'{W.OUT}/structures.json', 'w'), separators=(',', ':'))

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
        off = [p['y'] - float(F.sample(h, np.array([p['x']]), np.array([p['z']]))[0]) for p in s['pieces'] if '/bridge' not in p['m']]
        print(f"{s['id']}: pieces stand {min(off):+.2f} .. {max(off):+.2f} m off the ground under their middles" + (' (a village on the water: its pieces stand on its decks)' if max(off) > 3 else ''))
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
        base = np.dstack([40 + hh * 4, 34 + hh * 3.4, 32 + hh * 3.2]).clip(0, 255)
        base[hh < 0] = (20, 60, 96)
        base[lava] = (230, 110, 30)
        im = Image.fromarray(base.astype(np.uint8))
        dr = ImageDraw.Draw(im)
        for o in s['obstacles']:
            if o['shape'] == 'circle':
                x, z = to(o['x'], o['z'])
                dr.ellipse([x - o['r'] * px, z - o['r'] * px, x + o['r'] * px, z + o['r'] * px], outline=(250, 250, 250))
            else:
                c, sn = np.cos(o['yaw']), np.sin(o['yaw'])
                pts = [to(o['x'] + lx * c + lz * sn, o['z'] - lx * sn + lz * c) for lx, lz in ((-o['hx'], -o['hz']), (o['hx'], -o['hz']), (o['hx'], o['hz']), (-o['hx'], o['hz']))]
                dr.polygon(pts, outline=(250, 250, 250))
        for d in s['decks']:
            if d['shape'] == 'disc':
                x, z = to(d['x'], d['z'])
                dr.ellipse([x - d['r'] * px, z - d['r'] * px, x + d['r'] * px, z + d['r'] * px], fill=(40, 120, 60), outline=(120, 200, 255))
            else:
                pts = [to(p['x'], p['z']) for p in d['points']]
                dr.line(pts, fill=(120, 200, 255), width=int(d['width'] * px))
        for p in s['pieces']:
            x, z = to(p['x'], p['z'])
            dr.line([x, z, x + np.sin(p['yaw']) * 8, z + np.cos(p['yaw']) * 8], fill=(255, 220, 90))
        im.save(f'{W.OUT}/structures-{s["id"]}.png')


if __name__ == '__main__':
    main()
