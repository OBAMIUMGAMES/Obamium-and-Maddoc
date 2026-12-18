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
plan below - a wall round the rock's edge, one gate toward the bridge, dwellings in the wall and domed huts
round an open court, a street from the gate lined with pillars - is this project's: no source gives a plan.
"""
import json
import math
import os
import struct

import numpy as np
from PIL import Image, ImageDraw

import world as W
import layout as L
import fields as F
import solids

SEED = 2001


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
        self.ladders = []                          # ladders hung from a rim (src/js/traversal/routes.js ladderFromRim): { id, rim [x, z], top, facing, hang, exitIn, width, look }

    def piece(self, model, x, z, y, yaw, scale=1.0):
        """A kit model set down: its middle on the ground at (x, z), its foot at y, turned `yaw`; `scale` times its own size (a rock: no two alike)."""
        p = {'m': model, 'x': round(float(x), 2), 'y': round(float(y), 2), 'z': round(float(z), 2), 'yaw': round(float(yaw), 4)}
        if abs(scale - 1.0) > 1e-3:
            p['s'] = round(float(scale), 3)
        self.pieces.append(p)

    def tree(self, model, x, z, size, yaw):
        """
        A tree of the island's flora kit, planted here: 06_scatter.py places it as one of the island's own (its levels,
        far picture, snow and trunk's collider), `size` 0..1 of that model's range, turned `yaw` (radians).
        """
        self.trees.append({'m': model, 'x': round(float(x), 2), 'z': round(float(z), 2), 'size': round(float(size), 3), 'yaw': round(float(yaw), 4)})

    def box(self, x, z, hx, hz, yaw, top, foot=None, feet=None):
        """
        A solid block: half sizes along and across the piece it belongs to (`yaw`: that piece's turn), its top's height.
        `foot`: where it begins, if it stands on a deck high over the ground (bodies under the deck pass under it).
        `feet`: [from, to) the feet it stops, exactly (a parapet: it stops what stands at its foot, and not what has leapt past
        its top); such a solid is `exact`: solids.py leaves it as laid out.
        """
        self.obstacles.append({'shape': 'box', 'x': round(float(x), 2), 'z': round(float(z), 2), 'hx': round(float(hx), 2), 'hz': round(float(hz), 2),
                               'yaw': round(float(yaw), 4), 'top': round(float(top), 2 if feet else 1), **({'foot': round(float(foot), 2)} if foot is not None else {}),
                               **({'feet': [round(float(feet[0]), 2), round(float(feet[1]), 2)], 'exact': True} if feet else {})})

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
                **({'ladders': self.ladders} if self.ladders else {}),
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
    The fortress on its rock (production/levels/ta-koro/layout.md): the plan is kits/plan_koro_ta.py, its pieces
    plan_koro_ta.pieces() - one list for this step and the kit's previews. Here they are set down in the world and
    given what is solid: the wards and the stairs as decks, the rampart walk round the curtain through the towers,
    the bastions, over the gate and through the donjon; the houses (shut), the hearth, the braziers and the fire
    wells as solids; the bridge a path from the gate to the shore.
    """
    import sys
    kits = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kits')
    if kits not in sys.path:
        sys.path.insert(0, kits)
    import plan_koro_ta as P
    import kit_koro_ta as K
    cx, cz = placed['sites']['ta_koro']
    assert np.hypot(cx - P.C[0], cz - P.C[1]) < 0.5, f'the plan is laid out round {P.C}; the site stands at {(cx, cz)}'
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    level = round(ground(cx, cz), 2)                                  # the plan's 0 (layout.md 0.2: y 14)
    Y = lambda y: round(level + float(y), 2)
    Wd = lambda u, v: P.world(float(u), float(v))
    to_world_dir = lambda du, dv: (du * P.U_SIGN * P.A[0] + dv * P.B[0], du * P.U_SIGN * P.A[1] + dv * P.B[1])
    yaw_of = lambda du, dv: facing(*to_world_dir(du, dv))           # the world turn whose +z looks along (du, dv) of the plan
    site = Site('ta_koro', (cx, cz), 240)
    site.way_out = to_world_dir(0.0, -1.0)                            # the bridge leaves along -v
    pt = lambda q: {'x': round(float(q[0]), 2), 'z': round(float(q[1]), 2)}
    xyz = lambda u, v, y: {**pt(Wd(u, v)), 'y': Y(y)}
    poly = lambda outline: [[round(float(x), 2), round(float(z), 2)] for x, z in (Wd(u, v) for u, v in outline)]

    def box_deck(ident, u, v, hu, hv, du, dv, top, rise=0.0, rail=False, thick=None):
        """A box deck in the plan: middle (u, v), half sizes across and along (du, dv) (its +z, toward which it rises)."""
        x, z = Wd(u, v)
        d = {'shape': 'box', 'x': round(x, 2), 'z': round(z, 2), 'hx': round(hu, 2), 'hz': round(hv, 2), 'yaw': round(yaw_of(du, dv), 4),
             'top': Y(top), 'rail': rail, 'id': ident}
        if rise:
            d['rise'] = round(float(rise), 2)
        if thick is not None:
            d['thick'] = thick
        site.decks.append(d)

    def solid_box(u, v, hu, hv, du, dv, top, foot=None):
        x, z = Wd(u, v)
        site.box(x, z, hu, hv, yaw_of(du, dv), Y(top), None if foot is None else Y(foot))

    def solid_circle(u, v, r, top, foot=None):
        x, z = Wd(u, v)
        site.circle(x, z, r, Y(top), None if foot is None else Y(foot))

    # ---- the pieces, as the plan lays them ----
    for kit, m, u, v, y, yaw in P.pieces():
        x, z = Wd(u, v)
        site.piece(f'{kit}/{m}', x, z, Y(y), P.world_yaw(yaw))

    # ---- the rock's foot: knots of basalt where the bank meets the lake ----
    # No ring: irregular spacing (5-17 degrees apart round the curtain, gaps of bare bank between), each knot where the
    # bank itself crosses the lake's skin (found from the terrain, not set at a height), turned and sized as no other, one
    # of three; none under a fall, the bridge, the gate or the donjon's keep, where the lava or the way runs clear.
    brng = np.random.default_rng(4107)
    lake_y = level + P.LAVA
    skip = [(P.FALLS[i][1], 7.0) for i in range(len(P.FALLS))] + [(90.0, 14.0), (-90.0, 22.0)]
    th, placed_basalt, bad = -180.0, 0, 0
    while th < 180.0:
        th += float(brng.uniform(5.0, 17.0))
        if th >= 180.0 or any(abs((th - c + 180.0) % 360.0 - 180.0) < r for c, r in skip):
            continue
        d_foot = None
        for d in np.arange(8.0, 30.0, 0.25):                      # out from the curtain: where the ground first comes down to the lake
            (uu, vv), _ = P.on_line(th, float(d))
            if ground(*Wd(uu, vv)) <= lake_y + 0.15:
                d_foot = float(d)
                break
        if d_foot is None:
            bad += 1
            continue
        d_at = d_foot - float(brng.uniform(0.4, 1.8))               # a little up the bank: its feet in it, its tops over the lava
        (uu, vv), nn = P.on_line(th, d_at)
        uu, vv = uu - nn[1] * float(brng.uniform(-2.0, 2.0)), vv + nn[0] * float(brng.uniform(-2.0, 2.0))
        x, z = Wd(uu, vv)
        gy = ground(x, z)
        if not (lake_y - 2.0 < gy < lake_y + 5.0):
            bad += 1
            continue
        model = ('basalt_a', 'basalt_b', 'basalt_c')[int(brng.integers(0, 3))]
        site.piece(f'koro_ta_rock/{model}', x, z, max(gy, lake_y) - 0.15, float(brng.uniform(0, 2 * np.pi)), scale=float(brng.uniform(0.8, 1.4)))
        placed_basalt += 1
    print(f"ta_koro: {placed_basalt} basalt knots at the rock's foot ({bad} places left bare: no bank to stand on)")

    # ---- the wards (layout.md 2.2): level floors, solid to the ground (their retaining walls), railed but where a stair or a higher ward adjoins ----
    site.decks.append({'shape': 'poly', 'outline': poly([p for p, _ in P.t1_outline()]), 'top': Y(P.T1), 'rail': False, 'id': 'ta_koro_t1'})
    site.decks.append({'shape': 'poly', 'outline': poly([p for p, _ in P.t2_outline()]), 'top': Y(P.T2), 'rail': False, 'id': 'ta_koro_t2'})
    site.decks.append({'shape': 'poly', 'outline': poly([p for p, _ in P.podium_outline()]), 'top': Y(P.PODIUM), 'rail': False, 'id': 'ta_koro_podium'})
    # the amphitheatre's two tiers (1 m risers: seats, not steps), each an arc on either side of the west ramp and the south cut
    cut0, cut1 = P.ARENA_CUT
    ru, rv0, rv1 = P.ARENA_RAMP
    gap = lambda q: (cut0 < q[0] < cut1 and q[1] < P.ARENA[1]) or (rv0 < q[1] < rv1 and q[0] < P.ARENA[0])
    for k in (0, 1):
        sin_, sout = P.ARENA_OVALS[k], P.ARENA_OVALS[k + 1]
        phis = np.arange(0.0, 360.0, 2.5)
        ok = [not (gap(P.oval(a, sin_)) or gap(P.oval(a, sout))) for a in phis]
        start = int(np.argmin(ok))
        runs, cur = [], []
        for i in list(range(start, len(phis))) + list(range(0, start)):
            if ok[i]:
                cur.append(phis[i])
            elif cur:
                runs.append(cur)
                cur = []
        if cur:
            runs.append(cur)
        for j, run in enumerate(runs):
            outline = [P.oval(a, sout) for a in run] + [P.oval(a, sin_) for a in reversed(run)]
            site.decks.append({'shape': 'poly', 'outline': poly(outline), 'top': Y(1.0 + k), 'rail': False, 'id': f'ta_koro_tier{k + 1}_{j}'})

    # ---- stairs and ramps (layout.md 2.3): a box that rises, and the rampart stairs' landings onto the walk ----
    for sid, foot, head, y0, y1, w, land in K.stair_runs():
        d = head - foot
        run = float(np.hypot(*d))
        mid = (foot + head) / 2
        box_deck(f'ta_koro_stair_{sid}', mid[0], mid[1], w / 2, run / 2, d[0], d[1], y0, rise=y1 - y0)
        if land is not None:
            lm, ll = (head + land) / 2, float(np.hypot(*(land - head)))
            box_deck(f'ta_koro_landing_{sid}', lm[0], lm[1], w / 2, ll / 2 + 0.3, d[0], d[1], y1)
    lu, lv, lh = P.SW_LANDING
    box_deck('ta_koro_landing_SW', lu, lv, lh, lh, 0, 1, 1.5)

    # ---- the curtain (layout.md 3.1): the walk on each bay, the wall solid under it ----
    WALK_MID, WALK_W = sum(K.WALK_D) / 2, K.WALK_D[1] - K.WALK_D[0]
    for i, (ends, kind, gaps) in enumerate(K.curtain_layout()):
        (P0, m0), (P1, m1) = ends
        a, b_ = P0 + m0 * WALK_MID, P1 + m1 * WALK_MID
        site.decks.append({'shape': 'path', 'points': [xyz(*a, P.WALK), xyz(*b_, P.WALK)], 'width': round(WALK_W, 2), 'rail': False, 'id': f'ta_koro_walk_{i}'})
    # through the donjon's tunnel (its walk's floor at the walk's height; the keep solid round it)
    th0, th1 = P.CURTAIN_GAPS[1]
    site.decks.append({'shape': 'path', 'points': [xyz(*P.on_line(t, WALK_MID)[0], P.WALK) for t in np.linspace(th0 - 1.0, th1 + 1.0, 5)],
                       'width': round(WALK_W, 2), 'rail': False, 'id': 'ta_koro_walk_donjon'})
    du_, dv_ = P.DONJON
    hu_, hv_ = P.DONJON_HALF
    tun0 = dv_ - 1.0                                                 # the tunnel's inner side (kit donjon: z -1.0 .. 4.2)
    solid_box(du_, (dv_ - hv_ + tun0) / 2, hu_, (tun0 - (dv_ - hv_)) / 2, 0, 1, 43.5)

    # ---- the towers and the bastions: solid drums to the walk, galleries over it (walls between the openings) ----
    def drum(u, v, R, roof, openings, out_du, out_dv):
        solid_circle(u, v, R + 0.4, P.WALK - 0.05)                    # the drum (bodies on the walk pass over it)
        site.decks.append({'shape': 'disc', **pt(Wd(u, v)), 'r': round(R - 0.8, 2), 'top': Y(P.WALK), 'rail': False, 'id': f'ta_koro_gallery_{len(site.decks)}'})
        # the gallery's walls: a box per 3 m of each arc between the openings, at the wall's middle radius
        ang = math.atan2(out_dv, out_du)                             # the tower's +z (outward) in the plan
        ex = np.array([math.cos(ang - math.pi / 2), math.sin(ang - math.pi / 2)])     # its +x (along the wall)
        ez = np.array([math.cos(ang), math.sin(ang)])
        ops = sorted(((a - math.asin(w / 2 / R), a + math.asin(w / 2 / R)) for a, w in openings))
        rm = R - 0.4
        for j, (o0, o1) in enumerate(ops):
            n0 = ops[(j + 1) % len(ops)][0] + (2 * math.pi if j == len(ops) - 1 else 0)
            n = max(1, int(math.ceil((n0 - o1) * rm / 3.0)))
            for s in range(n):
                a = o1 + (n0 - o1) * (s + 0.5) / n
                r_ = np.cos(a) * ex + np.sin(a) * ez                 # (the kit's ring: x = cos a, z = sin a)
                c = np.array([u, v]) + r_ * rm
                half = rm * (n0 - o1) / n / 2 + 0.15
                solid_box(c[0], c[1], half, 0.45, r_[0], r_[1], roof, foot=P.WALK)
    for name, th in P.TOWERS:
        (u, v), n = P.on_line(th)
        drum(u, v, K.TOWER_R, K.WALK + 0.05 + K.GALLERY, [(0.0, 5.0), (math.pi, 5.0)], *n)
    for u, v in P.BASTIONS:
        drum(u, v, K.BASTION_R, 17.0, K.bastion_openings(), 0.0, -1.0)

    # ---- the gate (layout.md 3.4): the passage 8 m wide under the walk; the walk over it from bastion to bastion ----
    gu, gv = P.GATE
    bu, bv = P.GATE_BLOCK
    for sx in (-1, 1):
        solid_box(gu + sx * (bu - 0.5), gv, 0.5, bv, 0, 1, 7.5)
    box_deck('ta_koro_gate_top', gu, gv, abs(P.BASTIONS[1][0]) - K.BASTION_R + 1.6, bv, 0, 1, P.WALK, thick=0.5)

    # ---- the houses: shut; each solid to its roof (fitted to what is drawn: solids.py) ----
    for bid, model, (u, v), y, door in P.BUILDINGS:
        m = 'twin_bay_hall_n' if bid in ('H1', 'H2') else model
        w, hgt, dep = kit_size('koro_ta', m)
        yaw = P.DOOR_YAW[door]
        dz = (math.sin(yaw), math.cos(yaw))                          # its +z in the plan (its door looks toward -z)
        if model in ('roundhouse', 'octagon_house'):
            solid_circle(u, v, min(w, dep) / 2, y + hgt)
        else:
            solid_box(u, v, w / 2, dep / 2, dz[0], dz[1], y + hgt)
    # the forge (open: its block, its anvils, its trough and its four columns), the sanctum's front, the hearth
    fu, fv = P.FORGE
    fy = P.DOOR_YAW['-u']
    fz = np.array([math.sin(fy), math.cos(fy)])
    fx = np.array([fz[1], -fz[0]])
    at_f = lambda lx, lz: np.array([fu, fv]) + fx * lx + fz * lz
    for lx, lz, hx, hz, top in [(0.0, 2.0, 2.0, 1.5, 1.6), (-3.0, -1.4, 0.6, 0.4, 1.3), (3.0, -1.4, 0.6, 0.4, 1.3), (3.4, 1.6, 1.0, 0.6, 1.2),
                                (-3.6, -4.4, 0.6, 0.6, 8.5), (3.6, -4.4, 0.6, 0.6, 8.5), (-3.6, 4.4, 0.6, 0.6, 8.5), (3.6, 4.4, 0.6, 0.6, 8.5)]:
        c = at_f(lx, lz)
        solid_box(c[0], c[1], hx, hz, fz[0], fz[1], top)
    su, sv = P.SANCTUM
    for sx in (-1, 1):                                               # the front either side of the portal (8 m), and behind its alcove
        solid_box(su + sx * 10.0, sv, 6.0, 3.0, 0, 1, P.PODIUM + 13.0)
    solid_box(su, sv + 2.0, 4.0, 1.0, 0, 1, P.PODIUM + 13.0)
    solid_box(su, sv + 1.0 - 0.8, 1.6, 0.85, 0, 1, P.PODIUM + 0.7)    # the sanctum's basin and its lip
    solid_circle(P.PLAZA[0], P.PLAZA[1], 4.2, P.T1 + 3.0)
    for u, v, y in P.BRAZIERS:
        solid_circle(u, v, 0.8, y + 2.6)
    for u, v, y in P.PYLONS + P.STAIR_PYLONS:
        solid_circle(u, v, 1.4, y + 4.5)
    for u, v, y, _m in P.POLE_BANNERS:
        solid_circle(u, v, 0.35, y + 5.0)
    for _fid, th in P.FALLS:                                          # the fire wells: half-discs against the wall
        (u, v), _ = P.on_line(th, -P.WALL_HALF)
        solid_circle(u, v, 3.0, 1.2)

    # ---- the bridge (layout.md 4): level from the gate's passage into the shore fort's; railed ----
    # (a path's ends are round, half its width past its last point: it ends 2 m into the fort's gate, so its round
    # end is the gate's floor and stops at the gate's shore face)
    shore_v = P.BRIDGEHEAD + 2.0
    site.decks.append({'shape': 'path', 'points': [xyz(0.0, P.GATE[1] - P.GATE_BLOCK[1] + 1.0, 0.0), xyz(0.0, shore_v, 0.0)],
                       'width': 10.0, 'rail': False, 'thick': 3.0, 'id': 'ta_koro_bridge'})
    # out of the fort's gate the apron falls to the bank (kit: bridgehead; layout.LAKE_OF_FIRE 'cutting'): no rail,
    # its sides a step at most off the ground beside it
    face_v = P.BRIDGEHEAD - 3.0
    site.decks.append({'shape': 'path', 'points': [xyz(0.0, face_v, 0.0), xyz(0.0, face_v - K.APRON, -K.APRON_DROP)],
                       'width': 2 * K.APRON_HW, 'id': 'ta_koro_bridgehead_apron'})
    # the shore fort: its two towers either side of its arch; the winch house beside it, shut
    for sx in (-1, 1):
        solid_circle(sx * 8.0, P.BRIDGEHEAD, 4.0, 11.0)
    w, hgt, dep = kit_size('koro_ta', 'winch_house')
    solid_box(P.WINCH[0], P.WINCH[1], w / 2, dep / 2, *(lambda y: (math.sin(y), math.cos(y)))(P.DOOR_YAW['+u']), hgt)
    for sx in (-1, 1):
        solid_circle(sx * 6.5, P.BRIDGEHEAD - 7.0, 0.8, 2.6)
    for v, r in ((-175.0, 16.0), (-195.0, 12.0)):                     # the way on from the bridge head kept clear
        x, z = Wd(0.0, v)
        site.keep.append((x, z, r))
    # the critical path (layout.md 7.1), for walkcheck.mjs: from the shore over the bridge, through the gate, up the
    # main stair, over the plaza, up the processional stair and the podium stair to the sanctum's portal (its basin
    # stands in the alcove)
    way = [(0.0, -178.0), (0.0, -60.0), (0.0, -40.0), (0.0, -24.0), (6.0, -10.0), (0.0, 6.0), (0.0, 24.0), (0.0, 48.0), (0.0, 59.5)]
    site.climbs.append({'id': 'ta_koro_critical_path', 'points': [[round(float(x), 2), round(float(z), 2)] for x, z in (Wd(*q) for q in way)], 'to': Y(P.PODIUM)})
    # the front rampart: up the west rampart stair along its line (its cheeks are solid up to a rail: no one comes onto it
    # from beside, but a body may leap off it), over its landing onto the walk, along the walk over the gate to the east stair's landing
    runs = {r[0]: r for r in K.stair_runs()}
    _sid, foot, head, _y0, _y1, _w, land = runs['RS-1']
    d = (head - foot) / float(np.hypot(*(head - foot)))
    # (on the walk: along its line into the west bastion's gallery, over the gate, out of the east one)
    bu0, bv0 = P.BASTIONS[0]
    g0, g1 = P.CURTAIN_GAPS[0]
    on = lambda th: tuple(P.on_line(th, WALK_MID)[0])
    gate_walk = [on(g0 - 0.7), (bu0, bv0), (0.0, -71.0), (-bu0, bv0), on(g1 + 0.7)]
    way = [tuple(foot - d * 3.0), tuple(foot + d * 0.5), tuple(head), tuple(land), on(-108.0)] + gate_walk + [on(-72.0), tuple(runs['RS-2'][6])]
    site.climbs.append({'id': 'ta_koro_rampart_front', 'points': [[round(float(x), 2), round(float(z), 2)] for x, z in (Wd(*q) for q in way)], 'to': Y(P.WALK), 'from': Y(0.0)})
    # the whole circuit (layout.md 9.1): from RS-1's landing west along the walk through every tower's gallery and the
    # donjon's tunnel, round to the east bastion, over the gate and back
    ths = list(np.arange(-108.0, g1 - 360.0, -4.0)) + [g1 - 360.0 - 0.7]
    way = [on(t) for t in ths] + gate_walk[1:4] + [on(g0 - 0.7), on(-108.0)]
    site.climbs.append({'id': 'ta_koro_rampart_circuit', 'points': [[round(float(x), 2), round(float(z), 2)] for x, z in (Wd(*q) for q in way)], 'to': Y(P.WALK), 'from': Y(P.WALK)})

    # ---- traversal (TK2-C): decks carry no invisible rail; what stops a body is what is drawn ----
    # A deck's `rail` bars a step off its edge of more than a step down (ground.js whyBarred): on a village in the trees it
    # keeps bodies off a platform, but here nothing is drawn there, so a body could not jump off a ward, a rampart or the
    # bridge (it counted a body in the air over a deck as on it). Ta-Koro's decks have none: every edge is open, and each
    # drawn parapet, cheek, merlon and kerb is a solid of its own height that stops the feet at its foot and nothing that
    # has leapt past its top (`feet`, exact: solids.py leaves them). What lies beyond a rampart is the lake of fire, which
    # burns and puts a body back on safe ground (src/js/traversal/traverser.js lavaStep) - not a wall.
    def wall(a, c, off, thick, f0, f1, nrm=None, ext=0.0):
        """A solid wall along the plan line a -> c, `off` m to the side (+: nrm, default its right), `thick` thick, stopping feet from plan height f0 to f1."""
        a, c = np.asarray(a, float), np.asarray(c, float)
        L = float(np.hypot(*(c - a)))
        if L < 0.05:
            return
        d = (c - a) / L
        n = np.array([d[1], -d[0]]) if nrm is None else np.asarray(nrm, float)
        m = (a + c) / 2 + n * off
        x, z = Wd(m[0], m[1])
        site.box(x, z, thick / 2, L / 2 + ext, yaw_of(d[0], d[1]), Y(f1), Y(f0) + 0.5, feet=(Y(f0), Y(f1)))

    # the wards: their parapets (1.2 m, 0.5 m thick inward of the edge), all but at the stairs' mouths
    mouths = [(m, hw) for m, hw in P.MOUTHS.values()]
    for lv, outline in ((P.T1, P.t1_outline()), (P.T2, P.t2_outline()), (P.PODIUM, P.podium_outline())):
        for a, c, th in K.ward_parapets(outline, mouths):
            wall(a, c, -th / 2, th, lv - 0.3, lv + 1.2)
    # the stairs: the cheeks either side (0.5 m, a rail 1 m over the treads), down to the ground
    for sid, foot, head, y0, y1, w, land in K.stair_runs():
        d = head - foot
        run = float(np.hypot(*d))
        d = d / run
        sn = np.array([d[1], -d[0]])
        n = max(1, int(math.ceil(run / 2.5)))
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n
            hi = y0 + (y1 - y0) * t1 + 1.0
            for sx in (-1, 1):
                te = K.cheek_end(foot, head, land, w, sx)         # (a cheek against the walk stops short of it, as drawn)
                if t0 >= te - 1e-6:
                    continue
                t1c = min(t1, te)
                wall(foot + d * run * t0, foot + d * run * t1c, sx * (w / 2 + 0.25), 0.5, -3.0, y0 + (y1 - y0) * t1c + 1.0, nrm=sn, ext=0.05)
        if land is not None:
            for sx in K.landing_cheeks(head, land, w / 2):        # (the side against the walk is open onto it, as drawn)
                wall(head, land, sx * (w / 2 + 0.25), 0.5, -3.0, y1 + 1.0, nrm=sn, ext=0.05)
    # the curtain: its breastwork (1.4 m, d 2..3 outward of the line), its merlons (2 m teeth to 3 m, d 2..3), its inner kerb (1.1 m, d -3..-2.6) but at a stair's landing
    for (ends, kind, gaps) in K.curtain_layout():
        (P0, N0), (P1, N1) = ends
        P0, P1, N0, N1 = (np.asarray(v, float) for v in (P0, P1, N0, N1))
        at = lambda t, dd: (P0 + N0 * dd) * (1 - t) + (P1 + N1 * dd) * t
        L = float(np.hypot(*(P1 - P0)))
        tg = (P1 - P0) / L
        nr = np.array([tg[1], -tg[0]])
        if nr @ (N0 + N1) < 0:
            nr = -nr
        wall(at(0, 2.5), at(1, 2.5), 0.0, 1.0, P.WALK - 0.3, K.BREAST, nrm=nr, ext=0.3)
        k = max(1, int(round(L / 3.5)))
        for i in range(k):
            tm, hh = (i + 0.5) / k, 1.0 / L
            wall(at(tm - hh, 2.5), at(tm + hh, 2.5), 0.0, 1.0, P.WALK - 0.3, K.MERLON_TOP, nrm=nr)
        spans, t = [], 0.0
        for g0, g1 in sorted(gaps):
            if g0 > t:
                spans.append((t, g0))
            t = max(t, g1)
        if t < 1:
            spans.append((t, 1.0))
        for t0, t1 in spans:
            wall(at(t0, -2.8), at(t1, -2.8), 0.0, 0.4, P.WALK - 0.3, K.KERB, nrm=nr, ext=0.1)
    # over the gate: the raised outer parapet (1 m thick, 2.5 m over the walk) and the inner kerb
    gu, gv = P.GATE
    bu, bv = P.GATE_BLOCK
    gx = abs(P.BASTIONS[1][0]) - K.BASTION_R + 1.6                     # (the walk's half length: as its deck)
    wall((gu - bu, gv - bv + 0.5), (gu + bu, gv - bv + 0.5), 0.0, 1.0, P.WALK - 0.3, P.WALK + 2.5, nrm=(0, 1))
    wall((gu - bu, gv + bv - 0.2), (gu + bu, gv + bv - 0.2), 0.0, 0.4, P.WALK - 0.3, K.KERB, nrm=(0, 1))
    # the bridge: its two parapets (0.6 m thick, 1.2 m over the deck), from the gate's passage to the shore fort
    v_a, v_b = P.GATE[1] - P.GATE_BLOCK[1] + 1.0, P.BRIDGEHEAD + 2.0
    for sx in (-1, 1):
        wall((sx * (K.BRIDGE_HW + K.BRIDGE_PARAPET / 2), v_a), (sx * (K.BRIDGE_HW + K.BRIDGE_PARAPET / 2), v_b), 0.0, K.BRIDGE_PARAPET, -0.3, 1.2, nrm=(1, 0))
    # the bastions: a roof 0.8 m thick over the gallery (17 .. 17.8 m) with its hatch, the parapet round it, and the ladder up
    # the town wall to the hatch (kit: round_tower(hatch=True)); the roof is five convex decks round the hole
    for bu_, bv_ in P.BASTIONS:
        ang = math.atan2(-1.0, 0.0)                                   # (the bastion's +z, outward, is -v: drum(...))
        ex = np.array([math.cos(ang - math.pi / 2), math.sin(ang - math.pi / 2)])
        ez = np.array([math.cos(ang), math.sin(ang)])
        loc = lambda lx, lz: np.array([bu_, bv_]) + ex * lx + ez * lz
        phase = math.pi / 16
        ring = [(math.cos(phase + a) * (K.BASTION_R + 0.3), math.sin(phase + a) * (K.BASTION_R + 0.3)) for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
        x0, z0, z1 = K.HATCH_HX, K.HATCH_Z0, K.HATCH_Z1
        pieces = [K.clip_poly(ring, lambda x, z: z - z1), K.clip_poly(ring, lambda x, z: z0 - z),
                  K.clip_poly(K.clip_poly(K.clip_poly(ring, lambda x, z: z - z0), lambda x, z: z1 - z), lambda x, z: -x0 - x),
                  K.clip_poly(K.clip_poly(K.clip_poly(ring, lambda x, z: z - z0), lambda x, z: z1 - z), lambda x, z: x - x0)]
        for n_, pc in enumerate(pieces):
            if len(pc) >= 3:
                site.decks.append({'shape': 'poly', 'outline': poly([tuple(loc(x, z)) for x, z in pc]), 'top': Y(17.8), 'thick': 0.8, 'rail': False,
                                   'id': f'ta_koro_roof_{len(site.ladders)}_{n_}'})
        rm = K.BASTION_R - 0.1
        for j in range(16):
            a0, a1 = phase + j * math.pi / 8, phase + (j + 1) * math.pi / 8
            wall(loc(math.cos(a0) * rm, math.sin(a0) * rm), loc(math.cos(a1) * rm, math.sin(a1) * rm), 0.0, 0.8, 17.5, 19.2, nrm=loc(math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2)) - loc(0, 0), ext=0.1)
        rim = Wd(*loc(0.0, K.HATCH_Z0))
        site.ladders.append({'id': f"bastion{len(site.ladders)}", 'rim': [round(float(rim[0]), 2), round(float(rim[1]), 2)], 'top': Y(17.8),
                             'facing': round(yaw_of(0.0, 1.0), 4), 'hang': 0.2, 'exitIn': 1.2, 'width': 0.7, 'look': 'iron'})

    note = {'level': level, 'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'decks': len(site.decks),
            'bridge_m': round(abs(shore_v - (P.GATE[1] - P.GATE_BLOCK[1] + 1.0)), 1),
            'shore_ground': round(ground(*Wd(0.0, shore_v)), 2), 'bridge_rock_ground': round(ground(*Wd(0.0, P.BRIDGE_ROCK[0])), 2)}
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
        """
        A walkway from the rim of one pad (or point a) to the rim of the next: leaf pieces along it, and its deck -
        the floor those leaves draw, outline and all (solids.walk_outline; it was a strip WALK_W wide, which fell
        short of the leaves' middles and stood out over the water where they meet).
        """
        nonlocal n_walk
        d = float(np.hypot(bx - ax, bz - az))
        w = np.array([bx - ax, bz - az]) / d
        s0, s1 = ra - 2.0, d - rb + 2.0                               # the leaves lie two metres onto each pad
        n = max(1, int(np.ceil((s1 - s0) / WALK_PITCH)))
        first = len(site.pieces)
        for k in range(n):
            t = s0 + (k + 0.25) * (s1 - s0) / n
            site.piece('koro_ga/walk_a', ax + w[0] * t, az + w[1] * t, DECK + 0.04, facing(w[0], w[1]) + (np.pi if (k + n_walk) % 2 else 0.0))
        site.decks.append({'shape': 'poly', 'outline': solids.walk_outline(site.pieces[first:], ax, az, float(w[0]), float(w[1])), 'top': DECK, 'rail': True, 'id': name})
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


def le_koro(h, placed):
    """
    The village in the treetops (bible 5.4; kits/kit_koro_le.py). Its ground is layout.SITES' 220 by 220 m of marsh
    beside Lake Kanae, pools and all: nothing is levelled, the village is "suspended high above" it. A woven plaza
    24 m up among six trees that carry it, five lesser decks round it each by a tree of its own, walkways between
    them, beehive huts standing on the lesser decks and hanging under the rims ("dangling huts"), vines and great
    leaves. The plan is this project's: no source gives one.
    The way up the sources give is a lift on vines whose look is unknown (MATA_NUI_EXTERNAL_ASSETS.md): what is
    built instead, and is ours, is a ramp winding round the great tree beside the plaza, wide enough for a fighter.
    """
    rng = np.random.default_rng(SEED + 4)
    cx, cz = placed['sites']['le_koro']
    c0 = np.array([cx, cz])
    site = Site('le_koro', (cx, cz), 110)
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    water = np.load(f'{W.OUT}/terrain.npz')['water_mask'].astype(np.float32)
    wet = lambda x, z: float(F.sample(water, np.array([x]), np.array([z]))[0]) > 0.5
    UP = 24.0
    Y = round(ground(cx, cz) + UP, 2)                                  # the decks' tops: one height (a walkway's pieces are level)
    RP = 19.0                                                         # the plaza
    WALK_W, WALK_PITCH, RAIL_L, THICK = 6.0, 7.0, 3.0, 0.8            # (kits/kit_koro_le.py's own: keep them in step)
    R_IN, R_OUT, ARC, RISE = 5.5, 11.5, np.radians(30.0), 1.425       # (its RAMP)
    R_MID = (R_IN + R_OUT) / 2
    unit = lambda a: np.array([np.cos(a), np.sin(a)])                 # (an angle here runs from +x toward +z)

    def toward(route):
        P = np.array(placed['routes'][route], float)[:, :2]
        d = np.hypot(P[:, 0] - cx, P[:, 1] - cz)
        q = P[d > 125][np.argmin(d[d > 125])]
        return (q - c0) / np.linalg.norm(q - c0)
    north = toward('kini_le')
    site.way_out = (north[0], north[1])

    # the great tree and its ramp: to the side of the line the two ways run on, on whichever side is drier
    DG = RP + 15.5 + R_OUT
    cand = [np.array([-north[1], north[0]]) * sg for sg in (1, -1)]
    dry = [sum(not wet(*(c0 + v * DG + unit(a) * 12.0)) for a in np.linspace(0, 6.28, 12, endpoint=False)) for v in cand]
    gdir = cand[int(np.argmax(dry))]
    G = c0 + gdir * DG
    a_g = float(np.arctan2(gdir[1], gdir[0]))                         # the plaza's direction toward the great tree
    yg = ground(G[0], G[1])
    TALL = {m: kit_size('koro_le', m)[1] for m in ('tree_great', 'tree_a', 'tree_b')}      # the trees' heights, from the kit
    site.piece('koro_le/tree_great', G[0], G[1], yg, rng.uniform(0, 6.28))
    site.circle(G[0], G[1], 4.9, yg + TALL['tree_great'], own=True)
    n_ramp = int(np.ceil((Y - yg) / RISE))                            # twelfths of a turn: its foot begins a hand under the ground
    a_top = float(np.arctan2(-gdir[1], -gdir[0]))                     # seen from the tree, where the plaza lies: the ramp ends there
    a_foot = a_top - n_ramp * ARC
    y_foot = Y - n_ramp * RISE
    for i in range(n_ramp):
        site.piece('koro_le/ramp_a', G[0], G[1], y_foot + i * RISE, -(a_foot + i * ARC))
    # (one point to a piece: a stretch of the path, 4.4 m, is then longer than the path's half width, so that only
    # neighbouring stretches overlap in the round of a joint: src/js/world/ground.js deckTop)
    ramp_pts = [{'x': round(float(G[0] + np.cos(a_foot + k * ARC) * R_MID), 2), 'y': round(float(y_foot + k * RISE), 2),
                 'z': round(float(G[1] + np.sin(a_foot + k * ARC) * R_MID), 2)} for k in range(n_ramp + 1)]
    # at its head the ramp runs on level for a few metres, onto the landing: a deck's edge laid over the climbing
    # part would stand before a body as a wall (the ground rules: a deck's side too high to step onto)
    head = np.array([ramp_pts[-1]['x'], ramp_pts[-1]['z']])
    on = unit(a_top + np.pi / 2)                                      # the way the ramp runs at its head
    level = head + on * 3.5
    site.decks.append({'shape': 'path', 'points': ramp_pts + [{'x': round(float(level[0]), 2), 'y': Y, 'z': round(float(level[1]), 2)}],
                       'width': R_OUT - R_IN, 'rail': True, 'thick': 0.6, 'id': 'le_ramp'})
    foot = np.array([ramp_pts[0]['x'], ramp_pts[0]['z']])
    site.keep.append((foot[0], foot[1], 12.0))

    decks = []                                                        # (centre, radius, model, the directions its walkways leave by)

    def deck(c, radius, model, ident):
        site.piece(f'koro_le/{model}', c[0], c[1], Y, rng.uniform(0, 6.28))
        site.decks.append({'shape': 'disc', 'x': round(float(c[0]), 2), 'z': round(float(c[1]), 2), 'r': round(radius - 0.25, 2), 'top': Y, 'rail': True, 'thick': THICK, 'id': ident})
        decks.append([np.array(c, float), radius, []])
        return len(decks) - 1

    def walkway(i, j, ident):
        """Walkway pieces from deck i's rim to deck j's, and the two decks told where it lands."""
        (ca, ra, la), (cb, rb, lb) = decks[i], decks[j]
        d = cb - ca
        dist = float(np.linalg.norm(d)); d = d / dist
        a, b = ca + d * (ra - 0.9), cb - d * (rb - 0.9)
        length = float(np.linalg.norm(b - a))
        n = max(1, int(np.ceil(length / WALK_PITCH)))
        for k in range(n):
            w = a + (b - a) * (k + 0.5) / n
            site.piece('koro_le/walk_a', w[0], w[1], Y, facing(d[0], d[1]), scale=1.0)
        site.decks.append({'shape': 'path', 'points': [{'x': round(float(q[0]), 2), 'y': Y, 'z': round(float(q[1]), 2)} for q in (a, b)], 'width': WALK_W, 'rail': True, 'thick': 0.4, 'id': ident})
        la.append((float(np.arctan2(d[1], d[0])), False)); lb.append((float(np.arctan2(-d[1], -d[0])), False))
        return length

    plaza = deck(c0, RP, 'deck_main', 'le_plaza')
    landing = deck(head + on * 7.5, 8.0, 'deck_b', 'le_landing')      # (its rim meets the ramp's head; it lies wholly beyond the climbing part)
    walks = [walkway(landing, plaza, 'le_walk_ramp')]
    # the trees that carry the plaza: six round it, between the ways off it
    for k in range(6):
        a = a_g + np.radians(30 + 60 * k)
        w = c0 + unit(a) * (RP + 2.6)
        model, rad = (('tree_a', 3.0), ('tree_b', 2.6))[k % 2]
        tall = TALL[model]
        site.piece(f'koro_le/{model}', w[0], w[1], ground(w[0], w[1]), rng.uniform(0, 6.28))
        site.circle(w[0], w[1], rad * 1.12, ground(w[0], w[1]) + tall, own=True)
        decks[plaza][2].append((float(a), True))                      # (no rail where a trunk stands in the rim)
    # the lesser decks, each by a tree of its own beyond it, a hut or two on it
    huts = hung = 0
    for k in range(1, 6):
        a = a_g + np.radians(60 * k)
        radius, model = ((10.0, 'deck_a'), (8.0, 'deck_b'))[k % 2]
        dist = RP + radius + (13.0, 9.0, 16.0, 10.0, 14.0)[k - 1]
        c = c0 + unit(a) * dist
        i = deck(c, radius, model, f'le_deck_{k}')
        walks.append(walkway(plaza, i, f'le_walk_{k}'))
        t = c + unit(a) * (radius + 2.4)
        tm, rad = (('tree_b', 2.6), ('tree_a', 3.0))[k % 2]
        tall = TALL[tm]
        site.piece(f'koro_le/{tm}', t[0], t[1], ground(t[0], t[1]), rng.uniform(0, 6.28))
        site.circle(t[0], t[1], rad * 1.12, ground(t[0], t[1]) + tall, own=True)
        decks[i][2].append((float(a), True))
        for model_h, off, back in ((('hut_a', 0.9, 0.42), ('hut_b', -0.95, 0.5)) if radius > 9 else (('hut_a', 0.75, 0.4),)):
            hr, hh = ((2.9, 8.2) if model_h == 'hut_a' else (2.3, 6.4))
            w = c + unit(a + off) * radius * back
            door = c - w                                              # its opening looks to the deck's middle
            site.piece(f'koro_le/{model_h}', w[0], w[1], Y, facing(-door[0], -door[1]))
            site.circle(w[0], w[1], hr * 0.95, Y + hh, foot=Y)
            huts += 1
    walks.append(walkway(2, 3, 'le_walk_ring_a'))                     # two ways round between neighbours
    walks.append(walkway(5, 6, 'le_walk_ring_b'))

    # the rails: round every deck's rim, open where a walkway lands and where a trunk stands in it. Each free stretch
    # of rim is filled with as many rail pieces as fit, drawn out or in a little to fill it exactly.
    rails = 0
    for c, radius, lands in decks:
        rr = radius - 0.3
        walk_gap = float(np.arcsin(min(1.0, (WALK_W / 2 + 0.25) / rr)))
        trunk_gap = float(np.arcsin(min(1.0, 3.3 / (radius + 2.5))))
        shut = sorted(((l - w) % (2 * np.pi), 2 * w) for l, w in ((l, trunk_gap if tag else walk_gap) for l, tag in lands))
        for k, (a0, wide) in enumerate(shut):
            nxt = shut[(k + 1) % len(shut)][0]
            free = (nxt - (a0 + wide)) % (2 * np.pi) if len(shut) > 1 else 2 * np.pi - wide
            arc = free * rr
            if arc < 1.4:
                continue
            n = max(1, int(round(arc / RAIL_L)))
            for q in range(n):
                a = a0 + wide + free * (q + 0.5) / n
                w = c + unit(a) * rr
                site.piece('koro_le/rail_a', w[0], w[1], Y, facing(np.cos(a), np.sin(a)), scale=float(np.clip(arc / (n * RAIL_L), 0.75, 1.3)))
                rails += 1
    # what hangs and grows: huts dangling under the rims, loops and curtains of vine, great leaves, the chimes
    for k in range(6):
        a = a_g + np.radians(60 * k + 30) + rng.uniform(-0.12, 0.12)
        w = c0 + unit(a) * (RP - 3.2)
        if k % 2 == 0:
            site.piece('koro_le/hut_hang_a', w[0], w[1], Y - THICK, rng.uniform(0, 6.28)); hung += 1
        else:
            site.piece('koro_le/vine_a', w[0], w[1], Y - THICK, a + np.pi / 2)
    for i, (c, radius, lands) in enumerate(decks[2:], start=2):
        a = lands[0][0] + np.pi + rng.uniform(-0.7, 0.7)               # on the side away from its walkway
        w = c + unit(a) * (radius - 2.6)
        site.piece('koro_le/hut_hang_a' if i % 2 else 'koro_le/vine_b', w[0], w[1], Y - THICK, rng.uniform(0, 6.28))
        hung += i % 2
        for da in (1.9, -1.9):
            w = c + unit(lands[0][0] + da) * (radius - 0.2)
            site.piece('koro_le/leaf_a', w[0], w[1], Y, facing(np.cos(lands[0][0] + da), np.sin(lands[0][0] + da)))
    for k in range(6):
        a = a_g + np.radians(60 * k + 14)
        w = c0 + unit(a) * (RP - 0.2)
        site.piece('koro_le/leaf_a', w[0], w[1], Y, facing(np.cos(a), np.sin(a)))
        w = c0 + unit(a + 0.5) * (RP - 1.0)
        site.piece('koro_le/vine_b', w[0], w[1], Y - THICK, rng.uniform(0, 6.28))
    ch = c0 + unit(a_g + np.radians(196)) * (RP - 4.5)
    yaw_c = facing(*unit(a_g + np.radians(196)))
    site.piece('koro_le/chimes_a', ch[0], ch[1], Y, yaw_c)
    site.box(ch[0], ch[1], 1.8, 0.25, yaw_c, Y + 2.7, foot=Y)

    # what a body must be able to walk: from the ground at the ramp's foot up the ramp, across the landing and the
    # walkway, to the plaza's middle (walkcheck.mjs walks it point to point)
    start = foot - unit(a_foot + np.pi / 2) * 6.0                     # 6 m before the foot, on the ramp's own line
    way = [[round(float(start[0]), 2), round(float(start[1]), 2)]] + [[p['x'], p['z']] for p in ramp_pts]
    way += [[round(float(level[0]), 2), round(float(level[1]), 2)], [round(float(decks[landing][0][0]), 2), round(float(decks[landing][0][1]), 2)], [round(float(cx), 2), round(float(cz), 2)]]
    site.climbs.append({'id': 'le_ramp', 'points': way, 'to': Y})

    note = {'ground_under_it': [round(min(ground(*(c0 + unit(a) * r)) for a in np.linspace(0, 6.28, 24) for r in (10, 30, 50)), 1), round(max(ground(*(c0 + unit(a) * r)) for a in np.linspace(0, 6.28, 24) for r in (10, 30, 50)), 1)],
            'decks_top': Y, 'above_the_ground_m': UP, 'plaza_radius_m': RP, 'lesser_decks': 5, 'walkways': len(walks), 'walk_m': [round(min(walks), 1), round(max(walks), 1)],
            'trees': sum(1 for p_ in site.pieces if '/tree_' in p_['m']), 'ramp_pieces': n_ramp, 'ramp_turns': round(n_ramp / 12, 2), 'ramp_rise_m': round(n_ramp * RISE, 2),
            'ramp_slope': round(RISE / (ARC * R_MID), 2), 'great_tree_bears_deg': round(float((np.degrees(np.arctan2(gdir[0], -gdir[1])) + 360) % 360)), 'huts_standing': huts, 'huts_hanging': hung,
            'rails': rails, 'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'decks': len(site.decks)}
    return site, note


def ko_koro(h, placed):
    """
    The village of ice in its hollow on Mount Ihu (bible 5.5; kits/kit_koro_ko.py). Its ground is layout.SITES'
    level oval of 180 by 150 m. Tall sheets of ice stand round it shoulder to shoulder, a second row behind the
    first ("hidden beneath a giant block of ice that separated two glaciers": the screen shows an enclosure of
    tall curved sheets open to the sky). Two ways lead through them, as the texts have it:
      - the gate ("a single gate facing a massive crevasse"): the gap toward the gully the way from Le-Wahi climbs.
        Its look is not known: the gap is left clear between the two tallest sheets (MATA_NUI_EXTERNAL_ASSETS.md);
      - the back way ("The only other known entrance was a tunnel that led from the Sanctum to the Drifts"): a
        vaulted passage through the ice beside the Sanctum, where the way from the north arrives.
    Inside: the Sanctum at the back on its terrace, reached by a broad stair in two flights (the screen's); ice
    huts round an open plaza; conifers. The plan is this project's: no source gives one.
    """
    rng = np.random.default_rng(SEED + 5)
    S = L.SITES['ko_koro']
    cx, cz = placed['sites']['ko_koro']
    A, B = S['size'][0] / 2, S['size'][1] / 2
    site = Site('ko_koro', (cx, cz), 150)
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    c0 = np.array([cx, cz])

    def toward(route):
        """The way a route leaves the village by: toward its nearest point 100 m or more from the middle."""
        P = np.array(placed['routes'][route], float)[:, :2]
        d = np.hypot(P[:, 0] - cx, P[:, 1] - cz)
        q = P[d > max(A, B) + 12][np.argmin(d[d > max(A, B) + 12])]
        v = q - c0
        return v / np.linalg.norm(v)
    g = toward('ko_le')                                               # the gate looks down the gully
    nb = toward('onu_ko')                                             # the back way looks to the north
    side = np.array([-g[1], g[0]])
    site.way_out = (g[0], g[1])
    site.ways = [(nb[0], nb[1])]
    turn = lambda v, deg: np.array([v[0] * np.cos(np.radians(deg)) - v[1] * np.sin(np.radians(deg)), v[0] * np.sin(np.radians(deg)) + v[1] * np.cos(np.radians(deg))])
    # the Sanctum stands at the back, turned off the gate's line far enough that the back way passes beside it
    sb = turn(-g, -19.0)
    if abs(np.degrees(np.arccos(np.clip(sb @ nb, -1, 1)))) < 30:
        sb = turn(-g, 19.0)
    sside = np.array([-sb[1], sb[0]])

    # ---- the ring of ice ----
    ra, rb = A - 6.0, B - 6.0
    t = np.linspace(0, 2 * np.pi, 4001)
    ring = np.stack([ra * np.cos(t), rb * np.sin(t)], 1)
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(ring, axis=0).T))])
    LEN = arc[-1]
    point = lambda s_: np.array([np.interp(s_ % LEN, arc, ring[:, 0]), np.interp(s_ % LEN, arc, ring[:, 1])])
    where = lambda v: float(np.interp(np.arctan2(v[1] / rb, v[0] / ra) % (2 * np.pi), t, arc))       # where a ray from the middle meets the ring
    outward = lambda q: (lambda o: o / np.linalg.norm(o))(np.array([q[0] / ra ** 2, q[1] / rb ** 2]))
    sizes = {m: kit_size('koro_ko', m) for m in ('slab_a', 'slab_b', 'slab_c')}
    WIDE = {m: v[0] for m, v in sizes.items()}                        # a sheet's width and height at the kit's own size
    TALL = {m: v[1] for m, v in sizes.items()}
    GATE = 6.5                                                        # half the clear way in (a fighter of 5.2 m passes)
    half_v, high_v, wall_v, len_v = 3.25, 7.5, 2.2, 4.5              # the vault's measures (kits/kit_koro_ko.py VAULT)
    BACK = half_v + wall_v                                            # half the room the vault takes in the ring
    s_gate, s_back = where(g), where(nb)
    first_row = []

    def sheet(s_, model, k, push, obstacle=True):
        q = point(s_)
        o = outward(q)
        w = c0 + q + o * push
        yaw = facing(o[0], o[1]) + rng.uniform(-0.1, 0.1)             # (its hollow side, -z, looks at the village)
        site.piece(f'koro_ko/{model}', w[0], w[1], ground(w[0], w[1]), yaw, scale=k)
        if obstacle:
            bow = 0.05 * WIDE[model] * k                              # (its middle stands back: the box sits on the sheet's own line)
            x2, z2 = local(w[0], w[1], yaw, 0.0, bow)
            site.box(x2, z2, WIDE[model] * k * 0.52, 0.055 * TALL[model] * k + 0.9, yaw, ground(w[0], w[1]) + TALL[model] * k)
        return WIDE[model] * k

    def run(s0, s1, flank0, flank1):
        """Sheets shoulder to shoulder along the ring from s0 to s1; the first and the last are the given (model, size)."""
        order = ('slab_b', 'slab_c', 'slab_a', 'slab_c', 'slab_b', 'slab_a', 'slab_c', 'slab_b')
        w0 = WIDE[flank0[0]] * flank0[1]
        s_ = s0 + w0 * 0.42
        sheet(s_, flank0[0], flank0[1], 0.0)
        first_row.append(s_)
        prev, n_ = w0, 0
        w1 = WIDE[flank1[0]] * flank1[1]
        end = s1 - w1 * 0.42
        while True:
            m = order[n_ % len(order)]
            k = float(rng.uniform(0.85, 1.3))
            wide = WIDE[m] * k
            nxt = s_ + (prev + wide) * 0.5 * 0.76                     # (each overlaps the last by a quarter of itself)
            if nxt + (wide + w1) * 0.5 * 0.76 > end:
                break
            s_ = nxt
            sheet(s_, m, k, float(rng.uniform(-0.6, 2.2)))
            first_row.append(s_)
            if n_ % 2 == 0:                                           # behind every other one a taller sheet stands further out
                m2, k2 = ('slab_a', 'slab_b')[int(rng.integers(0, 2))], float(rng.uniform(1.25, 1.6))
                sheet(s_ + rng.uniform(-3.0, 3.0), m2, k2, float(rng.uniform(6.5, 9.5)))
            prev, n_ = wide, n_ + 1
        # what is left between the last one and the far flank is closed by one sheet of the room's own width
        room = end - s_ - (prev + w1) * 0.5 * 0.76
        if room > -1.0:
            mid = (s_ + end) / 2
            k = max(0.75, (end - s_) * 0.62 / WIDE['slab_c'])
            sheet(mid, 'slab_c' if k < 1.5 else 'slab_b', k if k < 1.5 else max(0.75, (end - s_) * 0.62 / WIDE['slab_b']), 0.8)
            first_row.append(mid)
        sheet(end, flank1[0], flank1[1], 0.0)
        first_row.append(end)

    d_back = (s_back - s_gate) % LEN
    run(s_gate + GATE, s_gate + d_back - BACK + 0.5, ('slab_a', 1.25), ('slab_b', 1.15))
    run(s_gate + d_back + BACK - 0.5, s_gate + LEN - GATE, ('slab_b', 1.15), ('slab_a', 1.25))

    # the gate: the gap itself (its look is not known); its approach kept clear, spikes of ice to either side of it
    gq = c0 + point(s_gate)
    site.keep += [(gq[0] + g[0] * k, gq[1] + g[1] * k, 14.0) for k in (2.0, 20.0, 38.0)]
    for sg in (-1, 1):
        w = gq + side * sg * (GATE + 11.0) + g * 9.0
        site.piece('koro_ko/spire_a', w[0], w[1], ground(w[0], w[1]), rng.uniform(0, 6.28), scale=1.25)
        site.circle(w[0], w[1], 3.6, ground(w[0], w[1]) + 17.0)

    # the back way: the vault through the ring
    bq = c0 + point(s_back)
    bo = outward(point(s_back))
    yaw_b = facing(bo[0], bo[1])
    vq = bq + bo * 1.0
    site.piece('koro_ko/vault_a', vq[0], vq[1], ground(vq[0], vq[1]), yaw_b)
    for sg in (-1, 1):                                                # its two walls
        x2, z2 = local(vq[0], vq[1], yaw_b, sg * (half_v + wall_v / 2), 0.0)
        site.box(x2, z2, wall_v / 2, len_v, yaw_b, ground(vq[0], vq[1]) + high_v + wall_v)
    site.keep += [(vq[0] + bo[0] * k, vq[1] + bo[1] * k, 10.0) for k in (8.0, 22.0)]

    # ---- the Sanctum: terrace, stair in two flights, hall, towers ----
    T_HX, T_HZ, T_UP = 15.0, 10.0, 3.0                               # (kits/kit_koro_ko.py TERRACE)
    S_HX, S_HZ, S_UP = 5.0, 2.5, 1.5                                 # (STAIR)
    reach = 1.0 / np.sqrt((sb[0] / ra) ** 2 + (sb[1] / rb) ** 2)     # how far the ring is along the Sanctum's line
    pt = c0 + sb * (reach - 7.0 - T_HZ)
    yb = ground(pt[0], pt[1])
    yaw_t = facing(sb[0], sb[1])                                      # (its +z looks away from the plaza: the stair climbs that way)
    at_t = lambda lx, lz: pt + sside_t * lx + sb * lz
    sside_t = np.array([np.cos(yaw_t), -np.sin(yaw_t)])               # the terrace's own +x in the world
    site.piece('koro_ko/terrace_a', pt[0], pt[1], yb, yaw_t)
    site.decks.append({'shape': 'box', 'x': round(float(pt[0]), 2), 'z': round(float(pt[1]), 2), 'hx': T_HX, 'hz': T_HZ, 'yaw': round(yaw_t, 4),
                       'top': round(yb + T_UP, 2), 'rail': True, 'id': 'ko_terrace'})
    for k, lz in enumerate((-T_HZ - 3 * S_HZ, -T_HZ - S_HZ)):         # the lower flight, then the upper
        w = at_t(0.0, lz)
        site.piece('koro_ko/stair_a', w[0], w[1], yb + k * S_UP, yaw_t)
        site.decks.append({'shape': 'box', 'x': round(float(w[0]), 2), 'z': round(float(w[1]), 2), 'hx': S_HX, 'hz': S_HZ, 'yaw': round(yaw_t, 4),
                           'top': round(yb + k * S_UP, 2), 'rise': S_UP, 'rail': True, 'id': f'ko_stair_{k}'})
    top = yb + T_UP
    hw = at_t(0.0, 3.0)
    site.piece('koro_ko/hall_a', hw[0], hw[1], top, yaw_t)
    site.box(hw[0], hw[1], 10.0, 5.0, yaw_t, top + 9.6)
    towers = (('tower_a', 1.5, 7.0, 1.15), ('tower_b', -4.5, 7.3, 1.1), ('tower_a', -9.6, 6.4, 0.95), ('tower_b', 7.0, 7.2, 1.0),
              ('tower_b', -13.0, 2.4, 0.85), ('tower_a', 12.6, 3.0, 0.85))
    for model, lx, lz, k in towers:
        w = at_t(lx, lz)
        site.piece(f'koro_ko/{model}', w[0], w[1], top, yaw_t + rng.uniform(-0.25, 0.25), scale=k)
        site.circle(w[0], w[1], (2.3 if model == 'tower_a' else 1.8) * k, top + (17.0 if model == 'tower_a' else 12.0) * k)

    # ---- the huts round the plaza ----
    plaza = 26.0                                                      # the open middle, clear for a fight (bible 3.5)
    HUT = {'hut_a': (3.5, 2.8, 4.8), 'hut_b': (2.8, 2.5, 4.4), 'hut_c': (2.3, 2.1, 4.0)}      # half width, half depth, height with its snow
    huts = []

    def free(w, r):
        """Whether a thing of radius r may stand at w: off the plaza, the two ways in, the Sanctum and its stair, the ring and the other huts."""
        p_ = w - c0
        if np.hypot(*p_) < plaza + r:
            return False
        if p_ @ g > 0 and abs(p_ @ side) < 8.5 + r:
            return False                                              # the way from the gate to the plaza
        if p_ @ nb > 0 and abs(p_[0] * nb[1] - p_[1] * nb[0]) < 7.5 + r:
            return False                                              # the way from the back way to the plaza
        q = w - pt
        lx, lz = q @ sside_t, q @ sb
        if abs(lx) < T_HX + 5.0 + r and lz > -T_HZ - 4 * S_HZ - 9.0 - r:
            return False                                              # the terrace, its stair and the ground before it
        if abs(lx) < 7.5 + r and lz <= -T_HZ - 4 * S_HZ:
            return False                                              # the way from the stair's foot to the plaza
        if (p_[0] / (ra - 9.0 - r)) ** 2 + (p_[1] / (rb - 9.0 - r)) ** 2 > 1:
            return False                                              # under the sheets (they lean in)
        return not any(np.hypot(*(w - q2)) < r + r2 + 4.4 for q2, r2 in huts)    # a fighter passes between two huts
    tries = 0
    while len(huts) < 18 and tries < 30000:
        tries += 1
        model = ('hut_a', 'hut_b', 'hut_c', 'hut_b', 'hut_c')[len(huts) % 5]
        hx, hz, tall = HUT[model]
        r = float(np.hypot(hx, hz)) * 0.92
        a_, k = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform(0.12, 0.9))
        w = c0 + np.array([ra * k * np.cos(a_), rb * k * np.sin(a_)])
        if not free(w, r):
            continue
        huts.append((w, r))
        door = c0 - w; door /= np.linalg.norm(door)
        ang = np.arctan2(door[1], door[0]) + rng.uniform(-0.35, 0.35)
        yaw = facing(-np.cos(ang), -np.sin(ang))                      # (the piece's -z is its doorway: it opens toward the plaza)
        site.piece(f'koro_ko/{model}', w[0], w[1], ground(w[0], w[1]), yaw)
        site.box(w[0], w[1], hx, hz, yaw, ground(w[0], w[1]) + tall)

    # ---- conifers in the village (the screen shows about eight), splinters of ice, spikes at the sheets' feet ----
    trees = []
    for lx in (-9.5, 9.5):                                            # two by the stair's foot
        w = at_t(lx, -T_HZ - 4 * S_HZ - 2.5)
        trees.append(w)
    tries = 0
    while len(trees) < 10 and tries < 20000:
        tries += 1
        a_, k = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform(0.2, 0.92))
        w = c0 + np.array([ra * k * np.cos(a_), rb * k * np.sin(a_)])
        if free(w, 2.6) and not any(np.hypot(*(w - q2)) < 9.0 for q2 in trees):
            trees.append(w)
    # (the corrective pass, spec section 6: Ko-Wahi's mature spruces with snow on their branches, the island's own -
    #  no longer the village kit's low cones; a third the taller spruce_b, the rest spruce_c, 8.3-15.7 m. The dice are
    #  thrown as they were, so the spires and splinters after them stand where they did)
    for i, w in enumerate(trees):
        k = float(rng.uniform(0.85, 1.25))
        site.tree('spruce_c' if i % 3 else 'spruce_b', w[0], w[1], (k - 0.85) / 0.4 * 0.7, rng.uniform(0, 6.28))
        huts.append((w, 1.2))                                         # (what comes next keeps off them too)
    n_spire = n_shard = 0
    tries = 0
    while n_spire < 9 and tries < 20000:                              # spikes standing out of the snow at the sheets' feet
        tries += 1
        a_ = rng.uniform(0, 2 * np.pi)
        k_ = rng.uniform(0.83, 0.9)
        w = c0 + np.array([ra * k_ * np.cos(a_), rb * k_ * np.sin(a_)])
        k = float(rng.uniform(0.55, 1.0))
        p_ = w - c0
        if (p_ @ g > 0 and abs(p_ @ side) < 16) or (p_ @ nb > 0 and abs(p_[0] * nb[1] - p_[1] * nb[0]) < 14) or (abs((w - pt) @ sside_t) < T_HX + 8 and (w - pt) @ sb > -T_HZ - 16):
            continue
        if any(np.hypot(*(w - q2)) < 3.0 * k + r2 + 3.0 for q2, r2 in huts):
            continue
        site.piece('koro_ko/spire_a', w[0], w[1], ground(w[0], w[1]), rng.uniform(0, 6.28), scale=k)
        site.circle(w[0], w[1], 3.0 * k, ground(w[0], w[1]) + 14.0 * k)
        huts.append((w, 3.0 * k)); n_spire += 1
    tries = 0
    while n_shard < 8 and tries < 20000:
        tries += 1
        a_, k_ = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform(0.25, 0.8))
        w = c0 + np.array([ra * k_ * np.cos(a_), rb * k_ * np.sin(a_)])
        if not free(w, 1.4):
            continue
        site.piece('koro_ko/shard_a', w[0], w[1], ground(w[0], w[1]), rng.uniform(0, 6.28))
        site.circle(w[0], w[1], 1.0, ground(w[0], w[1]) + 4.0)
        huts.append((w, 1.0)); n_shard += 1

    lo = [ground(*(c0 + np.array([ra * 0.9 * np.cos(q), rb * 0.9 * np.sin(q)]))) for q in np.linspace(0, 6.28, 60)]
    gaps = np.diff(sorted(s_ % LEN for s_ in first_row))
    bearing = lambda v: round(float((np.degrees(np.arctan2(v[0], -v[1])) + 360) % 360))
    note = {'ground': [round(min(lo), 1), round(max(lo), 1)], 'sheets': sum(1 for p_ in site.pieces if '/slab_' in p_['m']), 'first_row': len(first_row),
            'widest_step_between_two_sheets_m': round(float(np.sort(gaps)[-3]), 1), 'gate_bears_deg': bearing(g), 'gate_clear_m': 2 * GATE, 'back_way_bears_deg': bearing(nb),
            'sanctum_bears_deg': bearing(sb), 'terrace_top': round(top, 2), 'huts': sum(1 for p_ in site.pieces if '/hut_' in p_['m']), 'conifers': len(trees), 'spires': n_spire + 2,
            'plaza_clear_m': plaza, 'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'decks': len(site.decks)}
    return site, note


def kini_nui(h, placed):
    """
    The great temple in its valley (bible 5.7; kits/kit_kini_nui.py). Its ground is layout.SITES' level 120 by 120 m
    with the stream running through its middle ("A stream runs between the temple's two areas"). The temple stands
    on the stream's NORTH bank and looks south across it: the platform, its front stair, and four pillars at its
    corners leaning outward, the front pair taller (the thumbnail's). Seen from its front it then has the snow
    slopes of Mount Ihu behind it and grass before it, and the jungle lies to the south, as the two pictures in
    hand have it ("mountains behind, grass in front"; "jungle to the south and snow slopes to the north"); and the
    ground rises behind it, which makes it the texts' upper area and the far bank the lower one.
    Which bank it stands on, and which way it looks, are still this project's: no source gives a plan.
    Left empty: the platform's middle, for the Suva-Kaita; the far bank, for the Amaja-Nui, if it belongs to 2001
    (MATA_NUI_EXTERNAL_ASSETS.md).
    """
    S = L.SITES['kini_nui']
    cx, cz = placed['sites']['kini_nui']
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    water = np.load(f'{W.OUT}/terrain.npz')['water_mask'].astype(np.float32)
    wet = lambda x, z: float(F.sample(water, np.array([x]), np.array([z]))[0]) > 0.5
    FOOT, TOP, HIGH, CROWN = 20.0, 14.0, 5.6, 0.5                     # (kits/kit_kini_nui.py PLATFORM and CROWN)
    S_HW, S_HR, S_UP, CHEEK = 7.0, 6.0, 5.6, 1.0                      # (its STAIR)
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
    site.piece('kini_nui/platform_a', px, pz, yb, yaw)
    site.decks.append({'shape': 'box', 'x': round(float(px), 2), 'z': round(float(pz), 2), 'hx': TOP, 'hz': TOP, 'yaw': round(yaw, 4), 'top': top, 'crown': CROWN, 'rail': True, 'id': 'kini_top'})
    sw = at(0.0, -TOP - S_HR)
    site.piece('kini_nui/stair_a', sw[0], sw[1], yb, yaw)
    site.decks.append({'shape': 'box', 'x': round(float(sw[0]), 2), 'z': round(float(sw[1]), 2), 'hx': S_HW, 'hz': S_HR, 'yaw': round(yaw, 4), 'top': round(yb, 2), 'rise': S_UP, 'rail': True, 'id': 'kini_stair'})
    # its sloping sides are solid to a body on the ground: a band round the top, open where the stair comes up
    band = (FOOT - TOP) / 2
    mid = (FOOT + TOP) / 2
    for lx, lz, hx, hz in ((-mid, 0.0, band, FOOT), (mid, 0.0, band, FOOT), (0.0, mid, FOOT, band),
                           (-(FOOT + S_HW + CHEEK) / 2, -mid, (FOOT - S_HW - CHEEK) / 2, band), ((FOOT + S_HW + CHEEK) / 2, -mid, (FOOT - S_HW - CHEEK) / 2, band)):
        w = at(lx, lz)
        site.box(w[0], w[1], hx, hz, yaw, round(top - 0.2, 2))        # (a hand under the rim: it holds bodies on the ground, never one standing on the floor, whom the rail holds)
    for sx in (-1, 1):                                                # the stair's cheek walls
        w = at(sx * (S_HW + CHEEK / 2), -TOP - S_HR)
        site.box(w[0], w[1], CHEEK / 2, S_HR + 0.3, yaw, top + 0.7)
    # the four pillars at its corners, leaning outward; the front pair the taller
    for sx in (-1, 1):
        for sz, model, tall in ((-1, 'pillar_a', 24.0), (1, 'pillar_b', 18.0)):
            w = at(sx * (FOOT + 2.2), sz * (FOOT + 2.2))
            out = w - np.array([px, pz])
            site.piece(f'kini_nui/{model}', w[0], w[1], ground(w[0], w[1]), facing(out[0], out[1]))
            site.circle(w[0], w[1], 2.0, ground(w[0], w[1]) + tall)
    foot = at(0.0, -TOP - 2 * S_HR)
    # the bridge over the stream, on the temple's line ("A bridge joins the upper and lower areas"): from bank to
    # bank where the ground falls into the stream's cut, a little onto each bank; level, at the banks' height
    BR_HW, BR_HL, BR_THICK = 3.5, 5.0, 0.9                            # (kits/kit_kini_nui.py BRIDGE)
    along = [foot + look * d for d in np.arange(0.0, 70.0, 0.5)]
    low = [i for i, q in enumerate(along) if ground(q[0], q[1]) < yb - 1.0]
    bridge_m = 0.0
    way = [foot + look * 6.0, foot]
    if low:
        a, b_ = along[max(0, low[0] - 5)], along[min(len(along) - 1, low[-1] + 5)]      # (2.5 m of bank at each end)
        deck_y = round(max(ground(a[0], a[1]), ground(b_[0], b_[1])) + 0.12, 2)
        bridge_m = float(np.linalg.norm(b_ - a))
        n = max(1, int(np.ceil(bridge_m / (2 * BR_HL))))
        for k in range(n):
            w = a + (b_ - a) * (k + 0.5) / n
            site.piece('kini_nui/bridge_a', w[0], w[1], deck_y, yaw)
        site.decks.append({'shape': 'path', 'points': [{'x': round(float(q[0]), 2), 'y': deck_y, 'z': round(float(q[1]), 2)} for q in (a, b_)], 'width': 2 * BR_HW - 1.0,
                           'rail': True, 'thick': BR_THICK, 'id': 'kini_bridge'})
        way = [b_ + look * 5.0, b_, a, foot]
        site.keep += [(q[0], q[1], 9.0) for q in (a, b_, b_ + look * 10.0)]
    site.keep += [(foot[0] + look[0] * k, foot[1] + look[1] * k, 10.0) for k in (4.0,)]
    site.climbs.append({'id': 'kini_bridge_and_stair', 'points': [[round(float(q[0]), 2), round(float(q[1]), 2)] for q in way + [at(0.0, -TOP), np.array([px, pz])]], 'to': round(top + CROWN, 2)})
    note = {'stands': 'south of the stream' if sg > 0 else 'north of the stream', 'looks_deg': round(float((np.degrees(np.arctan2(look[0], -look[1])) + 360) % 360)), 'ground': round(yb, 2), 'top': top, 'crown': CROWN,
            'ground_under_it': [round(min(under), 2), round(max(under), 2)], 'stair_foot_dry': not wet(foot[0], foot[1]), 'stair_slope': round(S_UP / (2 * S_HR), 2), 'bridge_m': round(bridge_m, 1), 'pieces': len(site.pieces), 'obstacles': len(site.obstacles), 'decks': len(site.decks)}
    return site, note


def onu_koro(h, placed):
    """
    Onu-Koro, under the ground (bible 5.6; kits/kit_koro_onu.py; the cavern's own plan is kits/plan_onu.py), as
    two sites: `onu_gate`, the way in (a porch in the headwall at the west end of Tiro Canyon, where the 2001 game
    has its tunnel mouth from Po-Wahi, and the tunnel behind it), and `onu_koro`, the cavern with the village and
    the Great Mine beyond it, which is drawn only to someone under the ground.

    Where things lie is found on the ground, not typed: the cavern's middle is the place nearest the layout's point
    under which the rock stands thick enough over its roof and over the mine's; from its door the tunnel runs north
    to a room where it turns, then due east, level, until the canyon's floor opens; the porch stands where the
    headwall begins. The whole cave lies a hand above the canyon's floor.
    """
    import sys
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kits'))
    import plan_onu as P
    S = L.SITES['onu_koro']
    lx0, lz0 = placed['sites']['onu_koro']
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    rng = np.random.default_rng(3006)
    TW, TH, LEG2, ROOM, PORCH = P.TUNNEL_W, P.TUNNEL_H, 22.0, 4.5, 14.0
    pts, bays = P.outline()
    dx, dz = P.door('in')
    mdx, mdz = P.door('mine')
    mx, mz = P.mine()
    M = P.MINE
    ROOF_MAX = P.ROOF_EDGE + P.ROOF_RISE + 1.5

    def survey(cx, cz):
        """With the cavern's middle at (cx, cz): the tunnel's line and the rock over everything; None where it cannot be."""
        jx, jz = cx + dx, cz + dz - LEG2 - ROOM                        # the room where the tunnel turns
        line = [(jx + ROOM + d, ground(jx + ROOM + d, jz)) for d in np.arange(0.0, 220.0, 0.5)]
        low = min(g for _, g in line)
        floor = round(low + 0.15, 2)
        opens = next((i for i, (_, g) in enumerate(line) if g < floor + 1.0 and all(q < floor + 1.0 for _, q in line[i:i + 16])), None)
        if opens is None or opens < 2 * (PORCH + 16):
            return None
        mouth = line[opens][0] + 0.6                                   # the porch's threshold: just out of the headwall's foot
        before = [g for x, g in line if mouth + 0.5 <= x <= mouth + 7.0]
        if len(before) < 10:
            return None
        floor = round(max(before) + 0.12, 2)                           # (a hand over the ground before the door)
        over_cavern = min(ground(cx + x * 1.1, cz + z * 1.1) for x, z in pts) - floor - ROOF_MAX
        over_cavern = min(over_cavern, min(ground(cx + x * f, cz + z * f) for x, z in pts for f in (0.35, 0.7)) - floor - ROOF_MAX)
        over_mine = min(ground(cx + mx + np.cos(a) * r, cz + mz + np.sin(a) * r) for a in np.linspace(0, 6.2, 12) for r in (0.0, M['r'] + 4)) - floor - M['roof']
        buried = [g - floor - (TH + 1.9) for x, g in line if x < mouth - PORCH]
        legs = min([ground(jx, cz + dz - d) - floor - 9.0 for d in np.arange(0.0, LEG2 + 2 * ROOM, 2.0)] + buried)
        if min(over_cavern, over_mine) < 10.0 or legs < 2.0:
            return None
        return {'c': (cx, cz), 'j': (jx, jz), 'floor': floor, 'mouth': mouth, 'over_cavern': over_cavern, 'over_mine': over_mine, 'over_tunnel': legs}

    cand = sorted(((ox, oz) for ox in np.arange(-80.0, 81.0, 10.0) for oz in np.arange(-80.0, 121.0, 10.0)), key=lambda q: np.hypot(*q))
    plan = next((s for s in (survey(lx0 + ox, lz0 + oz) for ox, oz in cand) if s), None)
    assert plan, 'no place for the cavern under the layout point'
    (cx, cz), (jx, jz), FLOOR, mouth = plan['c'], plan['j'], plan['floor'], plan['mouth']
    W_ = lambda x, z: (cx + x, cz + z)                                 # the cavern's frame in the world

    # ---------------- the way in ----------------
    gate = Site('onu_gate', (mouth, jz), 30)
    gate.cave, gate.way_out = 'mouth', (1.0, 0.0)
    yaw_in = facing(-1.0, 0.0)                                         # (the porch's passage, its +z, runs west into the hill)
    gate.piece('koro_onu/porch_a', mouth, jz, FLOOR, yaw_in)
    for sx in (-1, 1):                                                 # its two walls, and its roof to anyone on the hill
        wx, wz = local(mouth, jz, yaw_in, sx * (TW / 2 + 0.85), PORCH / 2 - 0.35)
        gate.box(wx, wz, 0.85, PORCH / 2 + 0.35, yaw_in, FLOOR + TH + 1.85, foot=FLOOR - 1.0)
    wx, wz = local(mouth, jz, yaw_in, 0.0, PORCH / 2)
    gate.box(wx, wz, TW / 2 + 1.7, PORCH / 2, yaw_in, FLOOR + TH + 1.85, foot=FLOOR + TH + 0.6)
    gate.holes.append({'x': round(mouth - (PORCH / 2 - 0.4), 2), 'z': round(jz, 2), 'hx': 4.3, 'hz': PORCH / 2, 'yaw': round(yaw_in, 4), 'top': round(FLOOR + TH + 1.0, 2)})
    inner = mouth - PORCH
    point = lambda x, z: {'x': round(float(x), 2), 'y': FLOOR, 'z': round(float(z), 2)}
    gate.decks.append({'shape': 'path', 'points': [point(mouth + 2.4, jz), point(inner, jz)], 'width': TW, 'under': True, 'roof': TH, 'dark': 0.25, 'id': 'onu_porch'})
    gate.decks.append({'shape': 'path', 'points': [point(inner, jz), point(jx + ROOM, jz)], 'width': TW, 'under': True, 'roof': 7.0, 'dark': 0.6, 'id': 'onu_leg1'})
    gate.decks.append({'shape': 'box', 'x': round(jx, 2), 'z': round(jz, 2), 'hx': ROOM, 'hz': ROOM, 'yaw': 0.0, 'top': FLOOR, 'under': True, 'roof': 8.0, 'dark': 1.0, 'id': 'onu_room'})
    door_w = W_(dx, dz)
    gate.decks.append({'shape': 'path', 'points': [point(jx, jz + ROOM), point(door_w[0], door_w[1] + 2.5)], 'width': TW, 'under': True, 'roof': 7.0, 'dark': 1.0, 'id': 'onu_leg2'})

    def tunnel(site, a, b_, models, vine=True):
        """Lengths of tunnel from a to b (their ends overlapping to fit), Lightvine at the foot of the walls here and there."""
        a, b_ = np.array(a, float), np.array(b_, float)
        l = float(np.linalg.norm(b_ - a))
        u = (b_ - a) / l
        n = int(np.ceil(l / 8.0))
        for k in range(n):
            q = a + u * (4.0 + (l - 8.0) * (k / max(1, n - 1)))
            site.piece(f'koro_onu/{models[k % len(models)]}', q[0], q[1], FLOOR, facing(u[0], u[1]))
            if 'b' in models[k % len(models)][-2:] or models[k % len(models)].endswith('l'):
                site.lights.append([q[0], FLOOR + 4.4, q[1], 12.0])
            if vine and k % 2 == 1:
                s = 1 if (k // 2) % 2 else -1
                v = q + np.array([-u[1], u[0]]) * s * (TW / 2 - 0.7) + u * rng.uniform(-2, 2)
                site.piece(f"koro_onu/lightvine_{'a' if k % 4 == 1 else 'b'}", v[0], v[1], FLOOR, rng.uniform(0, 6.28))
                site.lights.append([v[0], FLOOR + 0.6, v[1], 5.0])
        return n

    n1 = tunnel(gate, (inner, jz), (jx + ROOM, jz), ['tunnel_a', 'tunnel_a', 'tunnel_b'])
    gate.piece('koro_onu/junction_a', jx, jz, FLOOR, 0.0)
    lx, lz = jx - ROOM + 1.3, jz - ROOM + 1.3
    gate.piece('koro_onu/lamp_a', lx, lz, FLOOR, 0.0)
    gate.circle(lx, lz, 0.35, FLOOR + 4.0, foot=FLOOR)
    gate.lights.append([lx, FLOOR + 3.9, lz, 13.0])
    n2 = tunnel(gate, (jx, jz + ROOM), (door_w[0], door_w[1] - 1.4), ['tunnel_b', 'tunnel_a'])
    gate.keep += [(mouth + 6.0, jz, 12.0), (mouth + 18.0, jz, 10.0)]

    # ---------------- the cavern ----------------
    site = Site('onu_koro', (cx, cz), 140)
    site.cave, site.floor, site.mouths, site.way_out = 'deep', FLOOR, [[round(mouth, 1), round(jz, 1)]], (0.0, -1.0)
    site.piece('koro_onu/cavern_a', cx, cz, FLOOR, 0.0)
    site.decks.append({'shape': 'poly', 'outline': [[round(cx + x, 2), round(cz + z, 2)] for x, z in pts], 'top': FLOOR, 'under': True, 'roof': P.ROOF_EDGE - 0.5, 'dark': 1.0, 'id': 'onu_cavern'})
    site.piece('koro_onu/portal_a', door_w[0], door_w[1], FLOOR, facing(*P.DOORS['in'][1]))
    mdw = W_(mdx, mdz)
    site.piece('koro_onu/portal_a', mdw[0], mdw[1], FLOOR, facing(*P.DOORS['mine'][1]))
    for dw, (ox, oz) in ((door_w, P.DOORS['in'][1]), (mdw, P.DOORS['mine'][1])):       # the bays' walls beside the openings
        for s in (-1, 1):
            site.box(dw[0] - oz * s * (TW / 2 + 1.0) + ox * 0.4, dw[1] + ox * s * (TW / 2 + 1.0) + oz * 0.4, 1.0, 1.0, 0.0, FLOOR + 9.0, foot=FLOOR)
        site.lights.append([dw[0] - ox * 3, FLOOR + 6.0, dw[1] - oz * 3, 13.0])
    taken = []                                                         # (x, z, r) in the cavern's frame: what already stands

    def free(x, z, r, wall=3.0, ways=True, plaza=True):
        """Whether a thing of radius r may stand at (x, z): on the floor, off the ways, the plaza, the stream and what stands already."""
        d = float(np.hypot(x, z))
        if d + r + wall > float(P.radius(np.degrees(np.arctan2(x, -z)))):
            return False
        if plaza and np.hypot(x - P.PLAZA[0], z - P.PLAZA[1]) < P.PLAZA[2] + r + 1.0:
            return False
        if ways and any(P.away(x, z, line) < P.PATH_W / 2 + r + 1.2 for line in P.paths().values()):
            return False
        if P.away(x, z, P.STREAM) < P.STREAM_W / 2 + r + 1.0:
            return False
        if np.hypot(x - dx, z - dz) < 16 + r or np.hypot(x - mdx, z - mdz) < 16 + r:
            return False
        return all(np.hypot(x - tx, z - tz) > r + tr + 1.6 for tx, tz, tr in taken)

    def stand(model, x, z, yaw, r, top, light=None, solid=True, scale=1.0):
        w = W_(x, z)
        site.piece(f'koro_onu/{model}', w[0], w[1], FLOOR, yaw, scale=scale)
        if solid:
            site.circle(w[0], w[1], r, FLOOR + top, foot=FLOOR)
        taken.append((x, z, r))
        if light:
            site.lights.append([w[0] + light[0], FLOOR + light[1], w[1] + light[2], light[3]])

    HUTS = {'hut_a': (3.0, 3.9), 'hut_b': (3.75, 4.6), 'hut_c': (2.5, 3.5)}

    def hut(x, z, toward, k):
        """A dwelling at (x, z), its door toward the point `toward`; a bench or a pike of light by some."""
        model = ('hut_a', 'hut_b', 'hut_a', 'hut_c')[k % 4]
        r, top = HUTS[model]
        ux, uz = toward[0] - x, toward[1] - z
        l = float(np.hypot(ux, uz)); ux, uz = ux / l, uz / l
        stand(model, x, z, facing(-ux, -uz), r + 0.25, top, light=(ux * (r + 1.5), 1.2, uz * (r + 1.5), 7.0))
        side = (-uz, ux)
        if k % 3 == 0:
            bx, bz = x + ux * (r + 0.9) + side[0] * 2.6, z + uz * (r + 0.9) + side[1] * 2.6
            w = W_(bx, bz)
            site.piece('koro_onu/bench_a', w[0], w[1], FLOOR, facing(-ux, -uz))
            site.box(w[0], w[1], 1.25, 0.3, facing(-ux, -uz), FLOOR + 0.52, foot=FLOOR)
        if k % 4 == 1:
            bx, bz = x + ux * (r + 1.3) - side[0] * 2.2, z + uz * (r + 1.3) - side[1] * 2.2
            w = W_(bx, bz)
            site.piece('koro_onu/pike_a', w[0], w[1], FLOOR, 0.0)
            site.lights.append([w[0], FLOOR + 2.6, w[1], 8.0])

    px, pz, pr = P.PLAZA
    count = {'ring': 0, 'ways': 0, 'wall': 0, 'stalls': 0}
    # the Turaga's hut south of the stream at the south way's end, two lightstones on pikes before it; its forecourt is kept for the Suva
    tx, tz = -2.0, 86.0
    stand('hut_great', tx, tz, facing(0.0, 1.0), 5.3, 6.0, light=(0.0, 1.6, -7.0, 9.0))
    for s in (-1, 1):
        w = W_(tx + s * 3.4, tz - 7.2)
        site.piece('koro_onu/pike_a', w[0], w[1], FLOOR, 0.0)
        site.lights.append([w[0], FLOOR + 2.6, w[1], 8.0])
    taken.append((-2.0, 72.0, 5.5))                                   # (the shrine's place: MATA_NUI_EXTERNAL_ASSETS.md ON-01)
    # the stable by the west way
    stand('stable_a', -92.0, -9.0, facing(0.0, -1.0), 5.2, 3.6)
    taken.append((-92.0, -3.0, 4.6)); site.box(*W_(-92.0, -4.8), 4.6, 3.3, 0.0, FLOOR + 1.4, foot=FLOOR)
    # the bazaar: stalls on the plaza's rim to the north-east, between the door's way and the east way
    for a in np.radians([-62, -46, -30, -14]):                        # (angles from +x toward -z)
        x, z = px + np.cos(a) * (pr + 3.2), pz + np.sin(a) * (pr + 3.2)
        if free(x, z, 2.2, plaza=False):
            stand('stall_a', x, z, facing(np.cos(a), np.sin(a)), 2.3, 2.9, light=(0, 1.4, 0, 6.0))
            count['stalls'] += 1
    # dwellings round the plaza, their doors to it
    for k, a in enumerate(np.radians(np.arange(8.0, 360.0, 21.0))):
        x, z = px + np.cos(a) * (pr + 8.5), pz + np.sin(a) * (pr + 8.5)
        if free(x, z, 3.9, plaza=False):
            hut(x, z, (px, pz), k); count['ring'] += 1
    # ... along the east and west ways and the door's way, both sides, their doors to the way
    for name in ('east', 'west', 'door'):
        for i, (x, z, ux, uz) in enumerate(P.along(P.paths()[name], 12.5)[1:-1]):
            for s in (-1, 1):
                hx, hz = x - uz * s * 10.5, z + ux * s * 10.5
                if free(hx, hz, 3.9):
                    hut(hx, hz, (x, z), i * 2 + (s > 0) + 1); count['ways'] += 1
    # ... and built into the wall, half in the rock, all round
    for k, bearing in enumerate(np.arange(4.0, 360.0, 9.5)):
        r = float(P.radius(bearing)) - 0.6
        x, z = P.at(bearing, r)
        near_door = min(abs((bearing - b + 180) % 360 - 180) for b in [d[0] for d in P.DOORS.values()] + list(P.CLOSED)) < 9.0
        if near_door or P.away(x, z, P.STREAM) < 9.0 or not all(np.hypot(x - tx_, z - tz_) > 4.0 + tr + 1.5 for tx_, tz_, tr in taken):
            continue
        model = ('hut_a', 'hut_c', 'hut_b')[k % 3]
        rr, top = HUTS[model]
        stand(model, x, z, facing(x, z), rr + 0.25, top, light=(-x / r * (rr + 1.5), 1.2, -z / r * (rr + 1.5), 7.0))
        count['wall'] += 1
    # the two mouths that are not dug: shut
    for bearing in P.CLOSED:
        x, z = P.at(bearing, float(P.radius(bearing)) - 0.7)
        w = W_(x, z)
        site.piece('koro_onu/barricade_a', w[0], w[1], FLOOR, facing(x, z))
        site.box(w[0], w[1], P.BAY / 2, 1.2, facing(x, z), FLOOR + 9.0, foot=FLOOR)
        taken.append((x, z, 7.0))
        site.lights.append([w[0] - x / np.hypot(x, z) * 3, FLOOR + 6.0, w[1] - z / np.hypot(x, z) * 3, 12.0])
    # lightstones on posts: along the ways, round the plaza
    lamps = 0
    for name, line in P.paths().items():
        for i, (x, z, ux, uz) in enumerate(P.along(line, 15.0)[1:]):
            s = 1 if i % 2 else -1
            lx_, lz_ = x - uz * s * (P.PATH_W / 2 + 1.1), z + ux * s * (P.PATH_W / 2 + 1.1)
            if all(np.hypot(lx_ - a_, lz_ - b_) > c_ + 0.8 for a_, b_, c_ in taken) and P.away(lx_, lz_, P.STREAM) > 2.0:
                stand('lamp_a', lx_, lz_, 0.0, 0.35, 4.0, light=(0, 3.9, 0, 14.0)); lamps += 1
    for k, a in enumerate(np.radians(np.arange(0.0, 360.0, 45.0) + 20.0)):
        x, z = px + np.cos(a) * (pr - 1.2), pz + np.sin(a) * (pr - 1.2)
        if all(P.away(x, z, line) > P.PATH_W / 2 + 1.5 for line in P.paths().values()):
            stand('lamp_a', x, z, 0.0, 0.35, 4.0, light=(0, 3.9, 0, 14.0)); lamps += 1
            bx, bz = px + np.cos(a + 0.16) * (pr - 1.0), pz + np.sin(a + 0.16) * (pr - 1.0)
            w = W_(bx, bz)
            site.piece('koro_onu/bench_a', w[0], w[1], FLOOR, facing(np.cos(a + 0.16), np.sin(a + 0.16)))
            site.box(w[0], w[1], 1.25, 0.3, facing(np.cos(a + 0.16), np.sin(a + 0.16)), FLOOR + 0.52, foot=FLOOR)
    # a slab over the stream where the south way crosses it
    cross = min(P.along(P.paths()['south'], 0.5), key=lambda q: P.away(q[0], q[1], P.STREAM))
    w = W_(cross[0], cross[1])
    site.piece('koro_onu/slab_a', w[0], w[1], FLOOR, facing(cross[3], -cross[2]))
    # the columns: "dozens", from the floor into the roof, wherever nothing else stands, no two nearer than 13 m
    cols = 0
    for gx in np.arange(-P.A + 12, P.A - 11, 21.0):
        for gz in np.arange(-P.B + 12, P.B - 11, 21.0):
            x, z = gx + rng.uniform(-5, 5), gz + rng.uniform(-5, 5)
            sc = P.roof(x, z) / 20.0
            model, r = (('column_a', 2.5), ('column_b', 1.9))[cols % 2]
            if free(x, z, r * sc + 2.5, wall=7.0):
                stand(model, x, z, rng.uniform(0, 6.28), r * sc, P.roof(x, z), scale=sc); cols += 1
    # stone hanging from the roof, a lightstone in each
    hang = 0
    for k in range(70):
        a, f = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform(0.02, 0.72))
        x, z = P.at(np.degrees(a), float(P.radius(np.degrees(a))) * f)
        if all(np.hypot(x - tx_, z - tz_) > 6.0 for tx_, tz_, tr in taken if tr > 1.5 and tr < 3.2):
            w = W_(x, z)
            site.piece(f"koro_onu/stalactite_{'a' if k % 3 else 'b'}", w[0], w[1], round(FLOOR + P.roof(x, z) - 0.6, 2), rng.uniform(0, 6.28), scale=rng.uniform(0.8, 1.5))
            hang += 1
    # Lightvine by the stream, a few clumps
    vines = 0
    for i, (x, z, ux, uz) in enumerate(P.along(P.STREAM, 19.0)[1:-1]):
        s = 1 if i % 2 else -1
        vx, vz = x - uz * s * 2.4, z + ux * s * 2.4
        if P.rho(vx, vz) < 0.93 and all(np.hypot(vx - a_, vz - b_) > c_ + 1.0 for a_, b_, c_ in taken) and all(P.away(vx, vz, line) > 4.5 for line in P.paths().values()):
            w = W_(vx, vz)
            site.piece(f"koro_onu/lightvine_{'a' if i % 2 else 'b'}", w[0], w[1], FLOOR, rng.uniform(0, 6.28))
            site.lights.append([w[0], FLOOR + 0.6, w[1], 5.0]); vines += 1

    # ---------------- the Great Mine ----------------
    mw = W_(mx, mz)
    t0, t1 = (mdw[0] + 1.4, mdw[1]), (mw[0] - M['r'] + 0.6, mw[1])
    nm = tunnel(site, t0, t1, ['tunnel_r', 'tunnel_rl', 'tunnel_r'], vine=True)
    site.decks.append({'shape': 'path', 'points': [point(mdw[0] - 2.5, mdw[1]), point(t1[0] + 2.0, t1[1])], 'width': TW, 'under': True, 'roof': 7.0, 'dark': 1.0, 'id': 'onu_mine_way'})
    site.piece('koro_onu/mine_a', mw[0], mw[1], FLOOR, 0.0)
    ring_in = M['r'] - M['ring']
    ang = np.linspace(0, 2 * np.pi, 40)                                # the ring: a floor with a hole (out round, back round the hole)
    ring = [[round(mw[0] + np.cos(a) * M['r'], 2), round(mw[1] + np.sin(a) * M['r'], 2)] for a in ang] + [[round(mw[0] + np.cos(a) * ring_in, 2), round(mw[1] + np.sin(a) * ring_in, 2)] for a in ang[::-1]]
    site.decks.append({'shape': 'poly', 'outline': ring, 'top': FLOOR, 'under': True, 'roof': 10.0, 'dark': 1.0, 'rail': True, 'id': 'onu_mine_ring'})
    site.decks.append({'shape': 'box', 'x': round(mw[0] + (ring_in + M['lift']) / 2, 2), 'z': round(mw[1], 2), 'hx': round((ring_in - M['lift']) / 2 + 0.8, 2), 'hz': M['gang'] / 2 - 0.2, 'yaw': 0.0,
                       'top': FLOOR, 'under': True, 'roof': 10.0, 'dark': 1.0, 'rail': True, 'id': 'onu_mine_gangway'})
    site.decks.append({'shape': 'disc', 'x': round(mw[0], 2), 'z': round(mw[1], 2), 'r': M['lift'] - 0.2, 'top': FLOOR, 'under': True, 'roof': 10.0, 'dark': 1.0, 'rail': True, 'id': 'onu_mine_lift'})
    # the terraces and the shaft: nobody walks there (the ring is railed), but it is air, not rock, to the camera
    site.decks.append({'shape': 'disc', 'x': round(mw[0], 2), 'z': round(mw[1], 2), 'r': ring_in, 'top': round(FLOOR + M['steps'][0][1], 2), 'under': True, 'roof': 13.0, 'dark': 1.0, 'id': 'onu_mine_pit'})
    for a in np.linspace(0, 2 * np.pi, 7, endpoint=False) + 0.45:
        site.lights.append([mw[0] + np.cos(a) * (M['r'] - 3), FLOOR + 4.0, mw[1] + np.sin(a) * (M['r'] - 3), 16.0])
    site.lights.append([mw[0], FLOOR + 3.0, mw[1], 14.0])
    gear = 0

    def on_ring(model, a, r, yaw, solid_r, top):
        nonlocal gear
        x, z = mw[0] + np.cos(a) * r, mw[1] + np.sin(a) * r
        site.piece(f'koro_onu/{model}', x, z, FLOOR, yaw)
        site.circle(x, z, solid_r, FLOOR + top, foot=FLOOR)
        gear += 1

    # What stands on the ring stands against the wall, so that a lane of 3.4 m and more runs round by the kerb for the
    # largest fighter; only the winches stand at the kerb, on the half of the ring the way to the lift does not take.
    lane = ring_in + 1.8
    for k, a in enumerate(np.radians([205.0, 228.0, 152.0])):          # carts by the tunnel's mouth (it comes in from -x)
        on_ring('cart_a', a, M['r'] - 2.2, a + (np.pi / 2 if k % 2 else 0.3), 1.4, 1.8)
    for a in np.radians([30.0, 85.0, 120.0, 262.0, 296.0, 335.0]):     # heaps of ore against the wall
        on_ring('ore_a', a, M['r'] - 1.8, rng.uniform(0, 6.28), 1.4, 1.4)
    for a in np.radians([48.0, 100.0, 138.0]):                         # winches at the kerb, their jibs out over the terraces
        on_ring('winch_a', a, ring_in + 1.5, facing(np.cos(a), np.sin(a)), 1.3, 2.3)
    for a in np.radians([12.0, 68.0, 280.0]):                          # tool racks against the wall
        on_ring('rack_a', a, M['r'] - 0.9, facing(np.cos(a), np.sin(a)), 1.2, 2.0)
    for a in np.radians([165.0, 248.0, 315.0, 350.0]):                 # timber holding the wall
        on_ring('props_a', a, M['r'] - 0.5, facing(np.cos(a), np.sin(a)), 0.5, 3.6)
    for k, (r, y) in enumerate(M['steps']):                            # ladders from terrace to terrace
        for a in np.radians([75.0 + k * 40, 215.0 + k * 55, 320.0 - k * 30]):
            rr = (r if k else ring_in) - 0.25 if k == 0 else r - 0.25
            x, z = mw[0] + np.cos(a) * rr, mw[1] + np.sin(a) * rr
            site.piece('koro_onu/ladder_a', x, z, round(FLOOR + y, 2), facing(np.cos(a), np.sin(a)))
            gear += 1

    # the ways a body must be able to walk: from the canyon to the plaza; from the plaza to the lift
    way = [(mouth + 12.0, jz), (mouth, jz), (jx, jz), (door_w[0], door_w[1] + 6.0)] + [W_(x, z) for x, z in P.paths()['door'][1:]] + [W_(px, pz)]
    site.climbs.append({'id': 'canyon_to_plaza', 'points': [[round(float(x), 2), round(float(z), 2)] for x, z in way], 'to': FLOOR})
    way = [W_(px, pz)] + [W_(x, z) for x, z in P.paths()['east'][1:]] + [(mw[0] + np.cos(a) * lane, mw[1] + np.sin(a) * lane) for a in np.radians(np.arange(180.0, 361.0, 20.0))] + [(mw[0], mw[1])]
    site.climbs.append({'id': 'plaza_to_the_lift', 'points': [[round(float(x), 2), round(float(z), 2)] for x, z in way], 'to': FLOOR, 'from': FLOOR})
    note = {'middle_from_the_layout_point': [round(cx - lx0), round(cz - lz0)], 'floor': FLOOR, 'mouth': [round(mouth, 1), round(jz, 1)], 'canyon_floor': round(ground(mouth + 8, jz), 2),
            'tunnel_m': round((mouth - jx) + LEG2 + ROOM, 1), 'tunnel_pieces': [n1, n2, nm], 'rock_over_cavern_m': round(plan['over_cavern'], 1), 'rock_over_mine_m': round(plan['over_mine'], 1),
            'rock_over_tunnel_m': round(plan['over_tunnel'], 1), 'dwellings': {'ring': count['ring'], 'ways': count['ways'], 'in_the_wall': count['wall'], 'great': 1}, 'stalls': count['stalls'], 'columns': cols,
            'lamps': lamps, 'stalactites': hang, 'lightvine_by_the_stream': vines, 'mine_gear': gear, 'lights': len(site.lights) + len(gate.lights), 'pieces': [len(gate.pieces), len(site.pieces)],
            'obstacles': [len(gate.obstacles), len(site.obstacles)], 'decks': [len(gate.decks), len(site.decks)]}
    return [gate, site], note


def main():
    T = np.load(f'{W.OUT}/terrain.npz')
    placed = json.load(open(f'{W.OUT}/placed.json'))
    h = T['h'].astype(np.float64)
    sites, notes = [], {}
    for build in (ta_koro, ga_koro, po_koro, ko_koro, le_koro, kini_nui, onu_koro):
        built, note = build(h, placed)
        for site in built if isinstance(built, list) else [built]:
            sites.append(site.out())
            notes[site.key] = note
        print(sites[-1]['id'], note)
    kits = sorted({p['m'].split('/')[0] for s in sites for p in s['pieces']})
    # the solid things as laid out throw the ground's far shadow (03_export.py); the game's bodies walk round them
    # fitted to what is drawn (solids.py)
    json.dump({s['id']: s['obstacles'] for s in sites}, open(f'{W.OUT}/casts.json', 'w'), separators=(',', ':'))
    for line in solids.fit(sites, h, T):
        print(line)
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
        if s.get('cave'):
            print(f"{s['id']}: under the ground ({s['cave']}): {len(s['pieces'])} pieces, {len(s.get('lights', []))} lamps")
            continue
        off = [p['y'] - float(F.sample(h, np.array([p['x']]), np.array([p['z']]))[0]) for p in s['pieces'] if '/bridge' not in p['m'] and '/ramp' not in p['m']]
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
