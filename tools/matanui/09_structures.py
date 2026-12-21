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
import os
import struct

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
    The fortress on its rock (the owner's rebuild: 2001, pale domes, a natural bridge of volcanic rock, walkable
    walls; research 02 1.2-1.3). Its ground is the level oval of layout.LAKE_OF_FIRE['usable'], long axis along the
    site's own; the bridge leaves toward layout's 'bridge' (north-north-east, the way to the beach). Every piece is a
    baked landmark, `lm/ta_<piece>` (tools/landmarks/ta_fort.py, village_po.py --village=ta), each on its own mound
    (the mound stops a body or carries it: the wall's walk, the stairs, the bridge's road), so none has an obstacle.

    The plan: the gate where the bridge arrives; a paved street lined with torch pillars from the gate to the court
    in the middle (the Ta-Suva: landmark suva_ta); Vakama's house across the court, its door toward the gate; six
    lanes out from the court to a lane round the inside of the wall, the houses in wards between them, each door
    toward its lane; stairs up the wall where four lanes meet it; the closed tunnel door in the wall opposite the gate.
    """
    rng = np.random.default_rng(SEED + 1)
    LF, S = L.LAKE_OF_FIRE, L.SITES['ta_koro']
    cx, cz = placed['sites']['ta_koro']
    c0 = np.array([cx, cz])
    e1 = np.array(S['axis'], float); e1 /= np.linalg.norm(e1)
    e2 = np.array([-e1[1], e1[0]])
    g = np.array(LF['bridge'], float); g /= np.linalg.norm(g)        # toward the bridge
    level = float(F.sample(h, np.array([cx]), np.array([cz]))[0])
    site = Site('ta_koro', (cx, cz), 220)
    site.way_out = (g[0], g[1])
    at = lambda a, b: (cx + e1[0] * a + e2[0] * b, cz + e1[1] * a + e2[1] * b)        # metres along / across the rock
    ground = lambda x, z: float(F.sample(h, np.array([x]), np.array([z]))[0])
    PAINT_TONE = (0.85, 0.83, 0.82)                                  # (lighter: at 0.6 the court read as a dark blot from afar)

    def shape(mat, **k):
        PAINT.append(dict(k, mat=mat, site='ta_koro', **({'tone': PAINT_TONE} if mat == 'paving' else {})))

    # ---- the wall: round the edge of the level ground, the gate where the bridge leaves ----
    A, B = LF['usable'][0] / 2 - 2.2, LF['usable'][1] / 2 - 2.2      # the wall's line
    t = np.linspace(0, 2 * np.pi, 4001)
    ring = np.stack([A * np.cos(t), B * np.sin(t)], 1)
    ring_xz = np.array([at(a, b) for a, b in ring[::40]])
    wall_y = float(F.sample(h, ring_xz[:, 0], ring_xz[:, 1]).mean())
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(ring, axis=0).T))])
    g_ab = np.array([g @ e1, g @ e2])
    t_gate = float(np.arctan2(g_ab[1] / B, g_ab[0] / A))
    s_gate = float(np.interp(t_gate % (2 * np.pi), t, arc))
    point = lambda s: (np.interp(s % arc[-1], arc, ring[:, 0]), np.interp(s % arc[-1], arc, ring[:, 1]))

    def world_normal(s):
        (a0, b0), (a1, b1) = point(s - 0.5), point(s + 0.5)
        ta, tb = a1 - a0, b1 - b0
        n = np.array([tb, -ta]) / np.hypot(ta, tb)
        n = n if n @ np.array(point(s)) > 0 else -n
        return n[0] * e1 + n[1] * e2

    GATE_HALF = 10.6                                                  # ta_fort.py GX, less the stones' overlap
    wn = world_normal(s_gate)
    gx, gz = at(*point(s_gate))
    gyaw = facing(wn[0], wn[1])                                       # (the pieces' +y, their inside, toward the village)
    site.piece('lm/ta_gate', gx, gz, wall_y, gyaw)
    n_seg = int(round((arc[-1] - 2 * GATE_HALF) / 14.0))
    step = (arc[-1] - 2 * GATE_HALF) / n_seg
    # the stairs: four, spread round; the tunnel door: across from the gate
    stairs = {int(round(n_seg * f)) for f in (0.16, 0.38, 0.62, 0.84)}
    door = int(round(n_seg / 2 - 0.5))
    stairs.discard(door)
    segs = []
    for i in range(n_seg):
        s0 = s_gate + GATE_HALF + i * step
        (a0, b0), (a1, b1) = point(s0), point(s0 + step)
        mid = np.array(at((a0 + a1) / 2, (b0 + b1) / 2))
        ch = np.array(at(a1, b1)) - np.array(at(a0, b0))
        nrm = np.array([ch[1], -ch[0]]) / np.hypot(*ch)
        if nrm @ (mid - c0) < 0:
            nrm = -nrm
        kind = 'wall_stair' if i in stairs else ('wall_door' if i == door else 'wall')
        site.piece(f'lm/ta_{kind}', mid[0], mid[1], wall_y, facing(nrm[0], nrm[1]))
        segs.append((mid, nrm, kind, np.array(at(a1, b1))))
        if i < n_seg - 1 and i % 3 == 1:                              # a spire tower on every third joint
            jn = world_normal(s0 + step)
            site.piece('lm/ta_tower', segs[-1][3][0], segs[-1][3][1], wall_y, facing(jn[0], jn[1]))

    # ---- the merlons: one asset (ta_fort.py merlon: a dressed block and its spike, foot at its z 0) stood along every
    # walk's coping, round each tower's outer half and on the gate's tops; places in each piece's own frame (ta_fort.py:
    # the walk at z 8, its coping's top 8.15, its outer edge y -1.75; a tower's drum round (0, -1.3), r 4.7; the
    # gate's tops at z 13 and its middle at 12.6) ----
    WALK, Y_MER, R_T, CY_T, TOP, GY0, GY1 = 8.0, -1.39, 4.7, -1.3, 13.0, -5.6, 4.2
    n_mer = 0

    def merlon(px, pz, py, pyaw, bx, by, bz, ryaw=0.0, s_=1.0):
        nonlocal n_mer
        x_, z_ = local(px, pz, pyaw, bx * s_, -by * s_)
        site.piece('lm/ta_merlon', x_, z_, py + bz * s_, pyaw + ryaw + rng.choice((0.0, np.pi)) + rng.uniform(-0.02, 0.02),
                   scale=s_ * rng.uniform(0.97, 1.03))
        n_mer += 1

    towers = []
    for i, (mid, nrm, kind, end) in enumerate(segs):
        if i < n_seg - 1 and i % 3 == 1:
            towers.append(end)
    for mid, nrm, kind, end in segs:
        yaw_ = facing(nrm[0], nrm[1])
        for k in range(7):
            bx = -step / 2 + step / 7 * (k + 0.5)
            w_ = np.array(local(mid[0], mid[1], yaw_, bx, -Y_MER))
            if any(np.hypot(*(w_ - tj)) < R_T + 0.9 for tj in towers):    # (the tower's drum stands there)
                continue
            merlon(mid[0], mid[1], wall_y, yaw_, bx, Y_MER, WALK + 0.15)
    for tj in towers:
        k_ = min(range(len(segs)), key=lambda j: np.hypot(*(segs[j][3] - tj)))
        s_t = s_gate + GATE_HALF + (k_ + 1) * step
        jn = world_normal(s_t)
        tyaw = facing(jn[0], jn[1])
        for k in range(7):
            a_ = np.radians(195 + 25 * k)
            merlon(tj[0], tj[1], wall_y, tyaw, (R_T - 0.5) * np.cos(a_), CY_T + (R_T - 0.5) * np.sin(a_), WALK, ryaw=a_ + np.pi / 2)

    def gate_merlons(px, pz, py, pyaw, s_=1.0):
        for sx in (-1, 1):
            for k in range(4):
                bx = sx * (4.0 + 7.0 * (k + 0.5) / 4)
                merlon(px, pz, py, pyaw, bx, GY0 + 1.5, TOP, s_=s_)
                merlon(px, pz, py, pyaw, bx, GY1 - 0.7, TOP, s_=s_)
        for bx in (-3.0, 0.0, 3.0):
            merlon(px, pz, py, pyaw, bx, GY0 + 1.9, TOP - 0.4, s_=s_)

    gate_merlons(gx, gz, wall_y, gyaw)

    # ---- the bridge: a natural ridge of cooled lava from the gate's passage to the shore (ta_fort.py bridge: 80 m
    # along its y, its road at its z 0, +y toward the gate); no rail: what falls in burns (the lava's own rules) ----
    d_gate = float((np.array([gx, gz]) - c0) @ g)
    d_in = d_gate + 3.0                                               # its gate end 2.6 m into the passage
    bc = c0 + g * (d_in + 40.0)
    site.piece('lm/ta_bridge', bc[0], bc[1], wall_y, gyaw)
    shore_d = d_in + 80.0
    # the bridge head on the shore: a lesser gate (the gatehouse at 0.72: its passage 5.8 x 6.5 m) and two guard-fires;
    # no winch room or stockades beside it (owner: the lone wall and the spiked fences looked wrong)
    fort = c0 + g * (shore_d + 3.5)
    side = np.array([-g[1], g[0]])
    site.piece('lm/ta_gate', fort[0], fort[1], ground(*fort), gyaw, scale=0.72)
    gate_merlons(fort[0], fort[1], ground(*fort), gyaw, 0.72)
    for sx in (-1, 1):
        b_ = fort + side * sx * 6.2 + g * 9.0
        site.piece('lm/ta_brazier', b_[0], b_[1], ground(*b_), 0.0)
    site.keep += [(fort[0] + g[0] * 14.0, fort[1] + g[1] * 14.0, 16.0), (fort[0] + g[0] * 34.0, fort[1] + g[1] * 34.0, 12.0)]

    # ---- inside: the court, the street, the lanes ----
    COURT = 22.0
    circles = []                                                      # (centre, r): what is built on the ground inside
    lanes = []                                                        # (a, b, half width)
    shape('paving', disc=[float(cx), float(cz)], r=COURT)
    street_a, street_b = c0 + g * (COURT - 2.0), c0 + g * (d_gate - 4.0)
    shape('paving', path=[[*map(float, street_a)], [*map(float, street_b)]], w=9.0)
    lanes.append((c0 + g * COURT, street_b, 4.5))
    # Vakama's house across the court, its door toward the gate; paving from the court to its door
    vk = c0 - g * (COURT + 11.0)
    site.piece('lm/ta_vakama', vk[0], vk[1], min(ground(*(vk + q)) for q in (side * 7, -side * 7, g * 5, -g * 5)) - 0.05, facing(-g[0], -g[1]))
    circles += [(vk, 7.2), (vk + side * 7.0 + g * 1.2, 4.8), (vk - side * 7.0 + g * 1.2, 4.8)]
    shape('paving', path=[[*map(float, c0 - g * (COURT - 2.0))], [*map(float, vk + g * 6.0)]], w=5.0)
    # torch pillars in pairs along the street, braziers where it meets the court, torches by Vakama's door
    for d in np.linspace(COURT + 6.0, d_gate - 12.0, 3):
        for sx in (-1, 1):
            p_ = c0 + g * d + side * sx * 6.4
            site.piece('lm/ta_torches', p_[0], p_[1], ground(*p_), rng.uniform(0, 6.28))
            circles.append((p_, 1.6))
    for sx in (-1, 1):
        p_ = c0 + g * (COURT + 1.5) + side * sx * 7.0
        site.piece('lm/ta_brazier', p_[0], p_[1], ground(*p_), 0.0)
        p_ = vk + g * 8.5 + side * sx * 4.2
        site.piece('lm/ta_brazier', p_[0], p_[1], ground(*p_), 0.0)
    # the lane round the inside of the wall, 12 m in from its line (the wall's foot, its stairs, a body's way)
    IN = 12.0
    ra, rb = A - IN, B - IN
    wob = [rng.uniform(0, 6.28) for _ in range(3)]                   # (not drawn with a compass: it wanders a little)
    oval_pts = [np.array(at((ra + 1.3 * np.sin(2 * u + wob[0]) + 0.7 * np.sin(5 * u + wob[1])) * np.cos(u),
                            (rb + 1.3 * np.sin(3 * u + wob[2]) + 0.7 * np.sin(5 * u + wob[1])) * np.sin(u))) for u in np.linspace(0, 2 * np.pi, 73)]
    oval_pts[-1] = oval_pts[0]
    shape('soil_trail', path=[[*map(float, q)] for q in oval_pts], w=4.0)
    for q0, q1 in zip(oval_pts[:-1], oval_pts[1:]):
        lanes.append((q0, q1, 2.0))
    # six lanes out from the court to it, between the street and Vakama's house
    spokes = []
    for deg in (52, 104, 150, -52, -104, -150):
        a_ = np.radians(deg + rng.uniform(-6, 6))
        dirw = g * np.cos(a_) + side * np.sin(a_)
        dab = np.array([dirw @ e1, dirw @ e2])
        u_ = np.arctan2(dab[1] / rb, dab[0] / ra)
        end = np.array(at(ra * np.cos(u_), rb * np.sin(u_)))
        start = c0 + dirw * COURT
        # a lane bends where it was walked, not ruled: two kinks either side of its line
        ln = float(np.hypot(*(end - start)))
        nn = np.array([-(end - start)[1], (end - start)[0]]) / ln
        k1, k2 = rng.uniform(-2.6, 2.6), rng.uniform(-2.6, 2.6)
        pts = [start, start + (end - start) * 0.36 + nn * k1, start + (end - start) * 0.7 + nn * k2, end]
        shape('soil_trail', path=[[*map(float, q)] for q in pts], w=3.4)
        for q0, q1 in zip(pts[:-1], pts[1:]):
            lanes.append((q0, q1, 1.7))
        spokes.append((start, end))

    def seg_d(p_, a_, b_):
        ab = b_ - a_
        tt = float(np.clip((p_ - a_) @ ab / max(ab @ ab, 1e-9), 0, 1))
        q = a_ + ab * tt
        return float(np.hypot(*(p_ - q))), q

    def in_wall(p_, inset):
        d_ = p_ - c0
        return (d_ @ e1 / (A - inset)) ** 2 + (d_ @ e2 / (B - inset)) ** 2 <= 1.0

    FOOT = {'hut_a': [(0.0, 0.0, 5.0)], 'hut_b': [(-1.0, 0.3, 5.35), (4.3, -0.6, 3.6)], 'hut_c': [(0.0, 0.0, 4.1)]}
    houses = {'hut_a': 0, 'hut_b': 0, 'hut_c': 0}

    def feet(model, x, z, yaw):
        return [(np.array(local(x, z, yaw, bx, -by)), r) for bx, by, r in FOOT[model]]

    def free(model, x, z, yaw):
        for w_, r in feet(model, x, z, yaw):
            if np.hypot(*(w_ - c0)) < COURT + r + 1.5:              # off the court
                return False
            if not in_wall(w_, IN + 2.9 + r):                         # inside the lane round the wall
                return False
            if any(seg_d(w_, a_, b_)[0] < r + hw + 0.9 for a_, b_, hw in lanes):
                return False
            if any(np.hypot(*(w_ - q)) < r + rq + 2.6 for q, rq in circles):
                return False
        return True

    def house(model, x, z, yaw):
        if len(FOOT[model]) == 1:                                     # a round house turns its door to the nearest way
            c_ = np.array([x, z])
            d_, q_ = min((seg_d(c_, a_, b_) for a_, b_, _ in lanes), key=lambda t_: t_[0])
            dc = float(np.hypot(*(c_ - c0)))
            if dc - COURT < d_:
                q_ = c0 + (c_ - c0) / dc * COURT
            u_ = c_ - q_
            yaw = facing(u_[0], u_[1]) + rng.uniform(-0.1, 0.1)
        fs = feet(model, x, z, yaw)
        y = min(ground(w_[0], w_[1]) for w_, _ in fs)
        site.piece(f'lm/ta_{model}', x, z, y - 0.05, yaw)
        circles.extend(fs)
        houses[model] += 1

    # houses along both sides of every lane and the court, each door toward its lane: walk each lane, and at each
    # step try a house on either side at the lane's edge (the larger first; a smaller where it does not fit)
    order = [('hut_b', 6.9), ('hut_a', 6.3), ('hut_c', 5.4)]        # (its centre this far off the lane's edge: its plinth clear of it)
    fronts = [(a_, b_, hw) for a_, b_, hw in lanes]
    for a_, b_, hw in fronts:
        L_ = float(np.hypot(*(b_ - a_)))
        if L_ < 4.0:
            continue
        tdir = (b_ - a_) / L_
        nrm = np.array([-tdir[1], tdir[0]])
        for sx in (-1, 1):
            d = 3.0 + rng.uniform(0, 2.0)
            while d < L_ - 2.0:
                placed_ = False
                for model, off in order[int(rng.integers(0, 2)):]:
                    w_ = a_ + tdir * d + nrm * sx * (hw + off)
                    door = -nrm * sx                                  # toward the lane
                    yaw = facing(-door[0], -door[1]) + rng.uniform(-0.12, 0.12)
                    if free(model, w_[0], w_[1], yaw):
                        house(model, w_[0], w_[1], yaw)
                        d += 2 * off + rng.uniform(1.5, 4.0)
                        placed_ = True
                        break
                if not placed_:
                    d += 2.0
    # round the court: houses facing it between the street and the lanes
    for deg in np.arange(-180, 180, 14.0):
        a_ = np.radians(deg + rng.uniform(-3, 3))
        dirw = g * np.cos(a_) + side * np.sin(a_)
        for model, off in order:
            w_ = c0 + dirw * (COURT + off + 1.0)
            yaw = facing(dirw[0], dirw[1])                            # its door toward the court (-dirw)
            if free(model, w_[0], w_[1], yaw):
                house(model, w_[0], w_[1], yaw)
                break
    # the work of the place: carts of stone by the court and the street, braziers at lane ends
    for k, deg in enumerate((30, -28, 130, -132)):
        a_ = np.radians(deg)
        dirw = g * np.cos(a_) + side * np.sin(a_)
        p_ = c0 + dirw * (COURT - 2.5)
        site.piece('lm/ta_cart', p_[0], p_[1], ground(*p_), facing(dirw[1], -dirw[0]) + rng.uniform(-0.4, 0.4))
    for a_s, b_s in spokes:
        p_ = b_s + (a_s - b_s) / np.hypot(*(a_s - b_s)) * 3.0
        tdir = (b_s - a_s) / np.hypot(*(b_s - a_s))
        q_ = p_ + np.array([-tdir[1], tdir[0]]) * 3.2
        site.piece('lm/ta_brazier', q_[0], q_[1], ground(*q_), 0.0)
    note = {'merlons': n_mer, 'level': round(level, 2), 'wall_level': round(wall_y, 2), 'wall_sections': n_seg, 'section_m': round(step, 2),
            'stairs': len(stairs), 'towers': sum(1 for p_ in site.pieces if 'ta_tower' in str(p_)), 'houses': houses,
            'lanes': len(spokes) + 1, 'bridge_m': 80.0, 'pieces': len(site.pieces)}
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
    for build in (ta_koro, ga_koro, po_koro, ko_koro, le_koro, kini_nui):   # (Onu-Koro: a map of its own, tools/onu)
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
