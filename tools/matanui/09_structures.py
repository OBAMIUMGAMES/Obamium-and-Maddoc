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

    def piece(self, model, x, z, y, yaw):
        self.pieces.append({'m': model, 'x': round(float(x), 2), 'y': round(float(y), 2), 'z': round(float(z), 2), 'yaw': round(float(yaw), 4)})

    def box(self, x, z, hx, hz, yaw, top):
        """A solid block: half sizes along and across the piece it belongs to (`yaw`: that piece's turn), its top's height."""
        self.obstacles.append({'shape': 'box', 'x': round(float(x), 2), 'z': round(float(z), 2), 'hx': round(float(hx), 2), 'hz': round(float(hz), 2),
                               'yaw': round(float(yaw), 4), 'top': round(float(top), 1)})

    def circle(self, x, z, r, top):
        self.obstacles.append({'shape': 'circle', 'x': round(float(x), 2), 'z': round(float(z), 2), 'r': round(float(r), 2), 'top': round(float(top), 1)})

    def out(self):
        return {'id': self.key, 'at': [round(float(self.at[0]), 1), round(float(self.at[1]), 1)], 'radius': self.radius,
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


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    placed = json.load(open(f'{W.OUT}/placed.json'))
    h = T['h'].astype(np.float64)
    sites, notes = [], {}
    for build in (ta_koro,):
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
        print(f"{s['id']}: pieces stand {min(off):+.2f} .. {max(off):+.2f} m off the ground under their middles")
        for d in s['decks']:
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
            pts = [to(p['x'], p['z']) for p in d['points']]
            dr.line(pts, fill=(120, 200, 255), width=int(d['width'] * px))
        for p in s['pieces']:
            x, z = to(p['x'], p['z'])
            dr.line([x, z, x + np.sin(p['yaw']) * 8, z + np.cos(p['yaw']) * 8], fill=(255, 220, 90))
        im.save(f'{W.OUT}/structures-{s["id"]}.png')


if __name__ == '__main__':
    main()
