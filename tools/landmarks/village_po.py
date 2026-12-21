"""Po-Koro's buildings, baked at landmark quality (the owner's brief: no village worse than the Kini-Nui temple or the
Onu-Koro huts; research: design/mata-nui/research/02-ta-ga-po.md 3.5, the MNOG and 2001 storyboard frames).

    blender -b --factory-startup --python tools/landmarks/village_po.py -- <out_dir> --piece=<name>
            [--src=<owner props dir>] [--tex=<poly haven dir>] [--preview]

What the sources show of Po-Koro's houses (MNOG's Po-Koro frames; the storyboard's street of "tall rounded towers"):
sandstone domes, tall and rounded like eggs or bullets, standing alone or grown into one another in rows that step
down; a dark arched doorway at the foot; round portholes, one large one with a lip high on the dome, small ones in
pairs or rows, and narrow upright slits; the surface smooth but pitted all over with small dark holes; sand drifted
against the foot. No dome is a clean hemisphere: they bulge a little above the foot and lean.

The pieces (each its own landmark id `po_<piece>`, placed many times by tools/matanui/09_structures.py):

    hut_a     one tall dome, a door, a lipped porthole high up, small ports and slits
    hut_b     a dome with a smaller one grown into its side (two "eyes" on the small one)
    hut_c     three domes in a row, stepping down: the street's tall houses
    hut_d     a small low dome with two ports: a store, a workshop
    turaga    Turaga Onewa's house: a great dome between two lower ones, a deep door with a heavy lip, and the Turaga's
              Kanohi Komau carved in the stone on a round boss over it (the owner's mask, thing:5357876, CC BY-NC;
              carved like the Noble Ruru on Whenua's hall in Onu-Koro, at the owner's word)

Frame: the piece's middle on the origin, its foot on z = 0 (a skirt goes 1.2 m under, for sloping ground); its doors
face +y (the game's -z: the structures' kits' doorway). Materials `po_<piece>_stone` (baked sandstone; a point
attribute `dark` paints the doors, ports and pits).
Outputs: po_<piece>_LOD{0,1,2}.glb, textures/, stats.json, po_<piece>.blend.
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lmlib as L  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
POS = [a for a in ARGS if not a.startswith('--')]
OUT = POS[0]
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in ARGS if a.startswith('--') and '=' in a}
PREVIEW = '--preview' in ARGS
SRC = OPT.get('src', 'tools/.cache/owner/props')
TEX = OPT.get('tex', '')
PIECE = OPT.get('piece', 'hut_a')
VILLAGE = OPT.get('village', 'po')          # 'po': Po-Koro's sandstone; 'ta': Ta-Koro's pale domes (PIECES_TA)
ID = f'{VILLAGE}_{PIECE}'

# A dome: at (x, y), height H, foot radius R, footprint stretched sx along x, its top leaning `lean` (m, x and y),
# the profile's shoulder `p` (higher: a taller, more upright egg; lower: a squat bun). Openings, by kind:
#   ('door', az, w, h, depth, lip)        an arched doorway at the foot, facing azimuth az (deg; 90 is +y)
#   ('port', az, z, r, depth, lip)        a round porthole; lip: a raised ring round it
#   ('slit', az, z, n, w, h, depth)       n narrow upright slits side by side
D = dict(lean=(0.0, 0.0), sx=1.0, p=2.4, ops=())
PIECES = {
    'hut_a': dict(domes=[dict(D, at=(0.0, 0.0), H=8.6, R=4.3, lean=(0.2, 0.35),
                              ops=[('door', 90, 2.3, 3.3, 1.5, True), ('port', 62, 5.5, 0.74, 0.5, True),
                                   ('port', 128, 3.7, 0.3, 0.35, False), ('port', 140, 3.7, 0.3, 0.35, False),
                                   ('slit', 20, 2.4, 3, 0.2, 0.9, 0.35), ('port', 250, 4.6, 0.5, 0.4, True)])],
                  low=7000, res=2048, seed=3),
    'hut_b': dict(domes=[dict(D, at=(-1.2, 0.4), H=7.4, R=4.0, lean=(-0.2, 0.25),
                              ops=[('door', 96, 2.2, 3.2, 1.5, True), ('port', 128, 4.9, 0.62, 0.45, True),
                                   ('slit', 200, 2.6, 2, 0.2, 0.8, 0.35)]),
                         dict(D, at=(3.7, -0.6), H=4.9, R=2.9, lean=(0.3, 0.1), p=2.0,
                              ops=[('port', 52, 2.7, 0.26, 0.3, False), ('port', 72, 2.7, 0.26, 0.3, False),
                                   ('port', 330, 2.3, 0.36, 0.35, True)])],
                  low=9000, res=2048, seed=5),
    'hut_c': dict(domes=[dict(D, at=(-5.0, 0.3), H=9.6, R=4.4, lean=(-0.3, 0.3),
                              ops=[('door', 92, 2.3, 3.4, 1.5, True), ('port', 70, 6.2, 0.7, 0.5, True),
                                   ('slit', 128, 3.0, 3, 0.2, 0.9, 0.35), ('port', 200, 5.0, 0.42, 0.4, False)]),
                         dict(D, at=(0.9, 0.0), H=7.3, R=3.8, lean=(0.1, 0.2),
                              ops=[('port', 88, 4.4, 0.62, 0.45, True), ('port', 108, 2.5, 0.28, 0.3, False),
                                   ('port', 120, 2.5, 0.28, 0.3, False)]),
                         dict(D, at=(5.9, -0.5), H=5.0, R=3.0, lean=(0.3, 0.1), p=2.0,
                              ops=[('door', 84, 1.9, 2.8, 1.3, True), ('port', 40, 3.0, 0.3, 0.3, False),
                                   ('slit', 330, 2.0, 2, 0.18, 0.7, 0.3)])],
                  low=12000, res=2048, seed=7),
    'hut_d': dict(domes=[dict(D, at=(0.0, 0.0), H=3.6, R=2.8, p=1.7, lean=(0.1, 0.1), sx=1.12,
                              ops=[('door', 90, 1.6, 2.3, 1.1, False), ('port', 60, 2.0, 0.2, 0.25, False),
                                   ('port', 122, 2.0, 0.2, 0.25, False), ('port', 250, 1.8, 0.28, 0.3, True)])],
                  low=3500, res=1024, seed=11),
    'turaga': dict(domes=[dict(D, at=(0.0, 0.0), H=11.8, R=5.5, lean=(0.0, 0.3),
                               ops=[('door', 90, 2.9, 4.3, 1.9, True), ('port', 35, 7.4, 0.72, 0.5, True),
                                    ('port', 145, 7.4, 0.72, 0.5, True), ('slit', 250, 4.0, 3, 0.22, 1.1, 0.4),
                                    ('slit', 290, 4.0, 3, 0.22, 1.1, 0.4)]),
                          dict(D, at=(-6.4, -1.4), H=6.8, R=3.6, lean=(-0.35, 0.1), p=2.1,
                               ops=[('port', 105, 3.9, 0.5, 0.4, True), ('port', 160, 3.0, 0.26, 0.3, False),
                                    ('port', 172, 3.0, 0.26, 0.3, False)]),
                          dict(D, at=(6.4, -1.4), H=6.8, R=3.6, lean=(0.35, 0.1), p=2.1,
                               ops=[('port', 75, 3.9, 0.5, 0.4, True), ('port', 8, 3.0, 0.26, 0.3, False),
                                    ('port', 20, 3.0, 0.26, 0.3, False)])],
                   mask=dict(name='Komau_new_HP', z=6.4, h=2.4, boss=1.7, relief=0.38), low=16000, res=2048, seed=13),
}
# Ta-Koro's houses (the owner: "pale domes"; MNOG's Ta-Koro frame, research 02 1.3: "a pale domed hut with round
# windows", the huts "built from cooled lava"): low pale domes of pumice-white volcanic stone, a broad half-egg with
# grey bands round their upper part, round windows, a dark low door, each on a low stepped base. `bands`: heights (m)
# of the raised grey rings; `plinth`: the base's step round the foot. Vakama's house carries his Kanohi Huna in its
# own stone over a door lit by the forge's fire inside ("a fire-lit room": MNOG). Sized for a 1.74 m Matoran.
T = dict(D, plinth=True)
PIECES_TA = {
    'hut_a': dict(domes=[dict(T, at=(0.0, 0.0), H=5.8, R=4.2, p=2.2, lean=(0.05, 0.1), bands=[4.15, 4.8],
                              ops=[('door', 90, 2.1, 3.0, 1.4, True), ('port', 32, 3.2, 0.55, 0.45, True),
                                   ('port', 150, 3.1, 0.5, 0.45, True), ('port', 250, 2.6, 0.4, 0.4, False)])],
                  low=6000, res=1024, seed=21),
    'hut_b': dict(domes=[dict(T, at=(-1.0, 0.3), H=6.6, R=4.6, p=2.2, lean=(-0.1, 0.15), bands=[4.7, 5.45],
                              ops=[('door', 94, 2.2, 3.1, 1.5, True), ('port', 140, 3.4, 0.6, 0.45, True),
                                   ('port', 210, 3.0, 0.42, 0.4, False)]),
                         dict(T, at=(4.3, -0.6), H=4.0, R=2.8, p=2.0, lean=(0.2, 0.05), bands=[2.95],
                              ops=[('port', 60, 2.0, 0.34, 0.35, True), ('port', 330, 1.9, 0.3, 0.3, False)])],
                  low=8000, res=1024, seed=23),
    'hut_c': dict(domes=[dict(T, at=(0.0, 0.0), H=3.9, R=3.0, p=1.9, sx=1.1, lean=(0.05, 0.05), bands=[2.9],
                              ops=[('door', 90, 1.7, 2.5, 1.1, False), ('port', 40, 1.9, 0.32, 0.3, True),
                                   ('port', 200, 1.8, 0.28, 0.3, False)])],
                  low=3500, res=1024, seed=25),
    'vakama': dict(domes=[dict(T, at=(0.0, 0.0), H=9.0, R=6.2, p=2.3, lean=(0.0, 0.2), bands=[7.75, 8.35],
                               ops=[('door', 90, 2.8, 4.0, 2.0, True), ('port', 35, 5.0, 0.7, 0.5, True),
                                    ('port', 145, 5.0, 0.7, 0.5, True), ('port', 270, 4.2, 0.55, 0.45, False)]),
                          dict(T, at=(-7.0, -1.2), H=5.6, R=3.8, p=2.1, lean=(-0.2, 0.1), bands=[3.95],
                               ops=[('port', 110, 2.8, 0.45, 0.4, True), ('port', 190, 2.6, 0.36, 0.35, False)]),
                          dict(T, at=(7.0, -1.2), H=5.6, R=3.8, p=2.1, lean=(0.2, 0.1), bands=[3.95],
                               ops=[('port', 70, 2.8, 0.45, 0.4, True), ('port', 350, 2.6, 0.36, 0.35, False)])],
                   mask=dict(name='Huna_HP', z=5.95, h=2.1, boss=1.5, relief=0.38), glow=True, low=16000, res=1024, seed=27),
}
if VILLAGE == 'ta':
    PIECES = PIECES_TA
S = PIECES[PIECE]

# Po-Koro's sandstone as the MNOG frames paint the houses: a warm golden tan, lighter than the carvers' raw blocks,
# pale on the worn lips, sand settled in every hollow and drifted at the foot
LOOK = dict(tile=2.5, grain=0.55, base=(0.84, 0.60, 0.33), base2=(0.91, 0.70, 0.43), edge=(0.96, 0.83, 0.62),
            cavity=(0.44, 0.26, 0.12), moss=((0.88, 0.74, 0.52), (0.93, 0.82, 0.62)), moss_amount=0.35, streaks=0.12,
            bands=0.14, band=(0.75, 0.48, 0.26), band_scale=1.4,
            paint={'attr': 'dark', 'col': (0.055, 0.035, 0.022), 'rough': 0.97})
SKIRT = 1.2
# Ta-Koro's stone: pale pumice-white, sooted in streaks from the village's fires, grey in its hollows
LOOK_TA = dict(tile=2.5, grain=0.5, base=(0.90, 0.89, 0.86), base2=(0.95, 0.94, 0.91), edge=(0.98, 0.97, 0.95),
               cavity=(0.42, 0.40, 0.38), moss=((0.62, 0.60, 0.58), (0.70, 0.68, 0.65)), moss_amount=0.22, streaks=0.3,
               bands=0.06, band=(0.80, 0.78, 0.75), band_scale=1.4,
               paint={'attr': 'dark', 'col': (0.10, 0.095, 0.09), 'rough': 0.97})
if VILLAGE == 'ta':
    LOOK = LOOK_TA

# ------------------------------------------------------------------------------------------------ a dome's shape
def radius(d, z):
    """The dome's radius at height z (its foot radius below 0): a bulge a little above the foot, an egg's shoulder."""
    if z <= 0.0:
        return d['R']
    t = min(1.0, z / d['H'])
    return d['R'] * max(0.0, 1.0 - t ** d['p']) ** 0.55 * (1.0 + 0.07 * math.sin(math.pi * t))


def centre(d, z):
    t = max(0.0, min(1.0, z / d['H']))
    return Vector((d['at'][0] + d['lean'][0] * t * t, d['at'][1] + d['lean'][1] * t * t, 0.0))


def r_along(d, z, az):
    """The surface's distance from the axis toward azimuth az (the footprint is an ellipse, sx along x)."""
    a = math.radians(az)
    return radius(d, z) / math.sqrt((math.cos(a) / d['sx']) ** 2 + math.sin(a) ** 2)


def surface(d, az, z):
    """The point on the dome's surface at azimuth az and height z, and its outward normal."""
    a = math.radians(az)
    c = centre(d, z)
    r = r_along(d, z, az)
    p = c + Vector((math.cos(a) * r, math.sin(a) * r, z))
    dz = 0.05
    dr = (r_along(d, z + dz, az) - r_along(d, max(0.0, z - dz), az)) / (z + dz - max(0.0, z - dz))
    n = Vector((math.cos(a), math.sin(a), -dr)).normalized()
    return p, n


def dome(d, k, rng):
    """The dome as a solid of revolution (bent by its lean, stretched by sx), its skin a little uneven."""
    zs = [-SKIRT, -0.4] + [d['H'] * (1.0 - (1.0 - i / 34) ** 1.6) for i in range(0, 35)]
    zs = sorted(set(round(z, 4) for z in zs))
    rings = []
    seg = 56
    off = Vector((k * 7.3, k * 2.1, 3.3))
    for z in zs[:-1]:
        r = radius(d, z)
        c = centre(d, z)
        ring = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            p = Vector((c.x + math.cos(a) * r * d['sx'], c.y + math.sin(a) * r, z))
            q = p * 0.35 + off
            p += Vector((math.cos(a), math.sin(a), 0.0)) * (noise.noise(q) * 0.07 * min(1.0, r))   # hand-laid, not turned
            ring.append(tuple(p))
        rings.append(ring)
    o = L.loft(f'dome{k}', rings, cap_bottom=True, cap_top=True)
    # close the crown: one more ring, small, at the top
    top = centre(d, d['H'])
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    topf = max(bm.faces, key=lambda f: f.calc_center_median().z)
    res = bmesh.ops.extrude_face_region(bm, geom=[topf])
    vs = [e for e in res['geom'] if isinstance(e, bmesh.types.BMVert)]
    for v in vs:
        v.co = top + (v.co - top) * 0.02 + Vector((0, 0, d['H'] - v.co.z))
    bm.to_mesh(o.data)
    bm.free()
    return o


# ------------------------------------------------------------------------------------------------ openings
def frame_at(d, az, z):
    """A frame on the surface: origin p, axes u (along the wall, horizontal), v (up the wall), n (out of it)."""
    p, n = surface(d, az, z)
    u = n.cross(Vector((0, 0, 1))).normalized()
    v = u.cross(n).normalized()
    return p, u, v, n


def placed(o, p, u, v, n):
    """Move an object built in a local frame (x along the wall, y out of it, z up) onto the frame."""
    M = Matrix(((u.x, n.x, v.x, p.x), (u.y, n.y, v.y, p.y), (u.z, n.z, v.z, p.z), (0, 0, 0, 1)))
    o.data.transform(M)
    return o


def arch_outline(w, h, n=14):
    r = w / 2
    pts = [(-r, -0.6), (r, -0.6), (r, h - r)]
    for k in range(1, n):
        a = math.pi * k / n
        pts.append((r * math.cos(a), h - r + r * math.sin(a)))
    pts.append((-r, h - r))
    return pts


def capsule(w, h, n=6):
    """An upright slot w wide and h tall, round at both ends, centred on the origin (XZ)."""
    r = w / 2
    pts = []
    for k in range(n + 1):
        a = math.pi * k / n
        pts.append((r * math.cos(a), h / 2 - r + r * math.sin(a)))
    for k in range(n + 1):
        a = math.pi + math.pi * k / n
        pts.append((r * math.cos(a), -h / 2 + r + r * math.sin(a)))
    return pts


def cutters_and_lips(d, k):
    """What is cut out of the dome (cutters) and what stands proud of it (lips), and how to paint each opening dark."""
    cuts, lips, holes = [], [], []
    for j, op in enumerate(d['ops']):
        kind = op[0]
        if kind == 'door':
            _, az, w, h, depth, lip = op
            p, _ = surface(d, az, 0.0)
            a = math.radians(az)
            n, v = Vector((math.cos(a), math.sin(a), 0.0)), Vector((0, 0, 1))
            u = n.cross(v)
            c = L.prism(f'door{k}_{j}', arch_outline(w, h), -depth, 3.0)
            cuts.append(placed(c, p, u, v, n))
            if lip:
                # the lip: a round bead along the arch, set on the curved wall
                path = []
                rr = w / 2 + 0.17
                for i in range(0, 25):
                    a = math.pi * i / 24
                    x, zz = rr * math.cos(a), h - w / 2 + rr * math.sin(a)
                    path.append((x, zz))
                path = [(rr, 0.0)] + path + [(-rr, 0.0)]
                pts = []
                for x, zz in path:
                    q = p + u * x + Vector((0, 0, zz))
                    # back onto the curved wall: along -n until it is on the surface
                    az2 = math.degrees(math.atan2(q.y - centre(d, zz).y, q.x - centre(d, zz).x))
                    s, _ = surface(d, az2, max(0.0, zz))
                    pts.append(Vector((s.x, s.y, zz)) + n * 0.04)
                pts[0].z = pts[-1].z = -0.3
                sec = [(0.2 * math.cos(2 * math.pi * i / 10), 0.16 * math.sin(2 * math.pi * i / 10)) for i in range(10)]
                lips.append(L.sweep(f'doorlip{k}_{j}', pts, sec))
            holes.append(('door', p, u, v, n, w / 2, h, depth))
        elif kind == 'port':
            _, az, z, r, depth, lip = op
            p, u, v, n = frame_at(d, az, z)
            c = L.lathe(f'port{k}_{j}', [(r, -depth), (r, 2.0)], n=20)
            c.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))      # its axis along the local y (out of the wall)
            cuts.append(placed(c, p, u, v, n))
            if lip:
                ring = [Vector((math.cos(2 * math.pi * i / 28) * (r + 0.12), 0.0, math.sin(2 * math.pi * i / 28) * (r + 0.12)))
                        for i in range(29)]
                sec = [(0.11 * math.cos(2 * math.pi * i / 8), 0.11 * math.sin(2 * math.pi * i / 8)) for i in range(8)]
                lo = L.sweep(f'portlip{k}_{j}', ring, sec, twist_up=Vector((0, 1, 0)))
                lo.data.transform(Matrix.Translation((0, -0.06, 0)))
                lips.append(placed(lo, p, u, v, n))
            holes.append(('port', p, u, v, n, r, r, depth))
        elif kind == 'slit':
            _, az, z, cnt, w, h, depth = op
            for i in range(cnt):
                a2 = az + (i - (cnt - 1) / 2) * math.degrees((w * 2.6) / max(0.5, r_along(d, z, az)))
                p, u, v, n = frame_at(d, a2, z)
                c = L.prism(f'slit{k}_{j}_{i}', capsule(w, h), -depth, 2.0)
                cuts.append(placed(c, p, u, v, n))
                holes.append(('slot', p, u, v, n, w / 2, h / 2, depth))
    return cuts, lips, holes


# ------------------------------------------------------------------------------------------------ dark and pits
def paint_dark(hp, holes, pits):
    """The high poly's `dark` attribute: deep in a door or a port (darker the deeper), and in the pits; the pits are
    pressed into the surface here (after the wear, so they keep their edge)."""
    import numpy as np
    me = hp.data
    n = len(me.vertices)
    co = np.empty(n * 3)
    nr = np.empty(n * 3)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', nr)
    co, nr = co.reshape(-1, 3), nr.reshape(-1, 3)
    dark = np.zeros(n)
    for kind, p, u, v, nn, hw, h, depth in holes:
        dd = co - np.array(p)
        uu, vv, ss = dd @ np.array(u), dd @ np.array(v), -(dd @ np.array(nn))
        if kind == 'door':
            w_ = hw
            arch = np.where(vv > h - w_, np.hypot(uu, vv - (h - w_)) < w_ + 0.06, np.abs(uu) < w_ + 0.06)
            lat = arch & (vv > -0.7) & (vv < h + 0.06)
        elif kind == 'slot':
            lat = (np.abs(uu) < hw + 0.05) & (np.abs(vv) < h + 0.05)
        else:
            r_ = hw
            lat = np.hypot(uu, vv) < r_ + 0.05
        f = np.clip((ss - 0.06) / max(0.1, depth * 0.55), 0.0, 1.0) ** 0.8
        dark = np.maximum(dark, np.where(lat & (ss > 0.04) & (ss < depth + 0.3), f, 0.0))
    for c, r, dep in pits:
        dd = co - np.array(c)
        dist = np.linalg.norm(dd, axis=1)
        w = np.clip(1.0 - (dist / r) ** 2, 0.0, 1.0)
        co -= nr * (w ** 0.7 * dep)[:, None]
        dark = np.maximum(dark, np.clip(w * 1.6, 0.0, 1.0) * 0.8)
    for d, zb in S.get('band_rings', ()):                             # the bands: grey (a third of the way to dark)
        cz_ = np.array(centre(d, zb))
        rr = np.hypot(co[:, 0] - cz_[0], co[:, 1] - cz_[1])
        on = (np.abs(co[:, 2] - zb) < 0.19) & (rr > radius(d, zb) * min(d['sx'], 1.0) - 0.3)
        dark = np.where(on, np.maximum(dark, 0.34), dark)
    me.vertices.foreach_set('co', co.ravel())
    at = me.attributes.get('dark') or me.attributes.new('dark', 'FLOAT', 'POINT')
    at.data.foreach_set('value', dark.astype(np.float32))
    me.update()
    print('DARK', hp.name, int((dark > 0.5).sum()), 'of', n, flush=True)


def scatter_pits(domes, holes, rng, n):
    """Small holes all over the domes (the frames' pitted stone), clear of the openings and their lips."""
    out = []
    tries = 0
    while len(out) < n and tries < n * 30:
        tries += 1
        d = rng.choice(domes)
        z = rng.uniform(0.6, d['H'] * 0.9)
        az = rng.uniform(0, 360)
        p, nn = surface(d, az, z)
        if any((p - h[1]).length < h[5] + h[6] * 0.6 + 0.8 for h in holes):
            continue
        if any((p - q[0]).length < 0.9 for q in out):
            continue
        # (inside another dome: grown over)
        if any(o is not d and (Vector((p.x, p.y, 0)) - centre(o, z)).length < radius(o, z) - 0.1 for o in domes):
            continue
        r = rng.choice((0.05, 0.07, 0.08, 0.1, 0.13, 0.18))
        out.append((p, r, r * rng.uniform(0.45, 0.8)))
    return out


# ------------------------------------------------------------------------------------------------ the Turaga's mask
def komau(spec):
    """The owner's Komau, its face toward +y, its middle at the origin, spec['h'] m tall (suva.py's loader)."""
    path = os.path.join(SRC, 'Bionicle_Masks_Turaga_-_5357876', 'files', spec['name'] + '.obj')
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=path, up_axis='Y', forward_axis='NEGATIVE_Z')
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    o = L.join(objs, 'komau') if len(objs) > 1 else objs[0]
    L.apply_transform(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
    bm.to_mesh(o.data)
    bm.free()
    xs = [v.co for v in o.data.vertices]
    lo = Vector([min(p[i] for p in xs) for i in range(3)])
    hi = Vector([max(p[i] for p in xs) for i in range(3)])
    o.data.transform(Matrix.Translation(-(lo + hi) / 2))
    o.data.transform(Matrix.Scale(spec['h'] / (hi.z - lo.z), 4))
    o.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))           # (the set faces -y: turned to face the door's way)
    return o


# ------------------------------------------------------------------------------------------------ build
def build(rng):
    domes = S['domes']
    solids, cuts, lips, holes = [], [], [], []
    for k, d in enumerate(domes):
        solids.append(dome(d, k, rng))
        c, l_, h = cutters_and_lips(d, k)
        cuts += c
        lips += l_
        holes += h
        if d.get('plinth'):                                           # a low stepped base round the foot
            R = d['R']
            pl = L.lathe(f'plinth{k}', [(R + 0.75, -SKIRT), (R + 0.75, 0.18), (R + 0.6, 0.36), (R - 0.4, 0.36)], n=56)
            pl.data.transform(Matrix.Diagonal((d['sx'], 1.0, 1.0, 1.0)))
            c0 = centre(d, 0.0)
            pl.data.transform(Matrix.Translation((c0.x, c0.y, 0.0)))
            lips.append(pl)
        for j, zb in enumerate(d.get('bands', ())):                   # raised grey rings round the upper dome
            ring = []
            for i in range(73):
                p_, n_ = surface(d, 360.0 * i / 72, zb)
                ring.append(p_ - n_ * 0.03)
            sec = [(0.16 * math.cos(2 * math.pi * i / 10), 0.13 * math.sin(2 * math.pi * i / 10)) for i in range(10)]
            lips.append(L.sweep(f'band{k}_{j}', ring, sec))
            S.setdefault('band_rings', []).append((d, zb))
    body = solids[0]
    for s in solids[1:]:
        L.boolean(body, s, op='UNION')
    mask = None
    if 'mask' in S:
        mk = S['mask']
        d = domes[0]
        p, u, v, n = frame_at(d, 90, mk['z'])
        boss = L.lathe('boss', [(mk['boss'] * 1.04, -1.0), (mk['boss'] * 1.04, 0.05), (mk['boss'], 0.2), (mk['boss'] * 0.9, 0.3),
                                (mk['boss'] * 0.86, 0.26)], n=48)
        boss.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))
        lips.append(placed(boss, p, u, v, n))
        # the Komau carved in the house's own stone, standing proud of the boss (as the Noble Ruru on Whenua's hall in
        # Onu-Koro, tools/onu/buildings.py): the owner's mask given a body behind its face, fused by the remesh
        mask = komau(mk)
        mask.data.transform(Matrix.Diagonal((1.0, mk['relief'], 1.0, 1.0)))   # (the Komau is as deep as it is tall: a relief)
        sol = mask.modifiers.new('sol', 'SOLIDIFY')
        sol.thickness, sol.offset = 0.08, -1.0
        L.apply_mods(mask)
        gl = [vv.co.y for vv in mask.data.vertices]
        mask.data.transform(Matrix.Translation((0, 0.2 - min(gl), 0)))       # its back sunk a little in the boss's dish
        placed(mask, p, u, v, n)
        rm = mask.modifiers.new('rm', 'REMESH')        # (its own finer remesh: the house's 35 mm steps its features)
        rm.mode, rm.voxel_size = 'VOXEL', 0.012
        sm = mask.modifiers.new('sm', 'SMOOTH')
        sm.factor, sm.iterations = 0.5, 2
        L.apply_mods(mask)
        S['mask_at'] = (p.x, p.y, p.z)
    for c in cuts:
        L.boolean(body, c)
    if S.get('glow'):                                                 # the forge's light deep in the door
        kind, p, u, v, n, hw, h, depth = holes[0]
        bm = bmesh.new()
        q = p - n * (depth - 0.08)
        vs = [bm.verts.new(q + u * x + Vector((0, 0, z))) for x, z in ((-hw - 0.2, -0.5), (hw + 0.2, -0.5), (hw + 0.2, h + 0.2), (-hw - 0.2, h + 0.2))]
        bm.faces.new(vs)
        S['glow_obj'] = L.mesh_obj(f'{ID}_glow', bm)
        S['glow_obj'].hide_render = True
    body = L.join([body] + lips, f'{ID}_stone')
    m = body.modifiers.new('rm', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', 0.035
    L.apply_mods(body)
    if mask is not None:
        body = L.join([body, mask], f'{ID}_stone')
    return body, holes


def mask_zone():
    """None: the carved Komau and its boss are the house's own stone, as Whenua's Ruru is his hall's (a paler zone
    here is a box in the wall's plane and read as a square plaque pasted round the round boss)."""
    if 'mask_at' not in S or not S['mask'].get('tint'):
        return []
    x, y, z = S['mask_at']
    mk = S['mask']
    return [{'centre': (x, y), 'r': mk['boss'] + 0.25, 'zmin': z - mk['boss'] - 0.2, 'zmax': z + mk['boss'] + 0.2,
             'col': (0.93, 0.79, 0.56), 'rough': 0.8, 'grain': 5.0}]


def main():
    L.reset()
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(S['seed'])
    st, holes = build(rng)
    pits = scatter_pits(S['domes'], holes, rng, int(sum(d['H'] * d['R'] for d in S['domes']) * 1.1))
    info = {'piece': PIECE, 'domes': len(S['domes']), 'openings': len(holes), 'pits': len(pits), 'src_tris': L.tris(st),
            'size': [round(x, 2) for x in (max(v.co.x for v in st.data.vertices) - min(v.co.x for v in st.data.vertices),
                                           max(v.co.y for v in st.data.vertices) - min(v.co.y for v in st.data.vertices),
                                           max(v.co.z for v in st.data.vertices))]}
    print('PIECE', json.dumps(info), flush=True)
    if PREVIEW:
        paint_dark(st, holes, pits)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}_work.blend'))
        return
    import lmbake as B
    tex = os.path.join(TEX, 'rock_boulder_dry') if TEX else ''
    hp = L.high_from([st], f'{ID}_hp', voxel=0.014, pit=0.004, erode=0.02, seed=S['seed'])
    paint_dark(hp, holes, pits)
    low = L.duplicate(st, f'{ID}_stone_lo')
    L.decimate(low, target=S['low'])
    st.hide_set(True)
    st.hide_render = True
    L.shade_flat_auto(low, 50)
    L.proxy_unwrap(low, S['res'])
    lows = [low]
    looks = {f'{ID}_stone': (low, hp, lambda: B.stone_look(hp, f'{ID}_stone', dict(LOOK, tex=tex, zones=[
        {'centre': (0.0, 0.0), 'r': 40.0, 'zmax': 0.45, 'col': (0.86, 0.73, 0.52) if VILLAGE == 'po' else (0.58, 0.56, 0.53),
         'rough': 0.97, 'grain': 3.0}] + mask_zone())),
        S['res'], 0.0, float(OPT.get('cage', 0.05)), float(OPT.get('ray', 0.12)))}
    highs = [hp]
    print('HIGH', {o.name: L.tris(o) for o in highs}, 'LOW', {o.name: L.tris(o) for o in lows}, flush=True)
    maps = {}
    for name, (lo_, hi_, look, res, metal, cage, ray) in looks.items():
        for o in highs:
            o.hide_render = o is not hi_
            o.hide_set(o is not hi_)
        maps[name] = B.bake_asset(lo_, hi_, look(), name, res, os.path.join(OUT, 'textures'),
                                  lows=[x for x in lows if x is not lo_], samples=16, cage=cage, max_ray=ray,
                                  metal=metal, unwrap=lo_ is not low)
    for o in highs:
        o.hide_render = True
        o.hide_set(True)
    stats, sets = {}, {0: [], 1: [], 2: []}
    for lo_ in lows:
        lo_.name = lo_.data.name = lo_.name.replace('_lo', '') + '_LOD0'
        l1, l2 = B.lods(lo_, ratios=(0.4, 0.14))
        sets[0].append(lo_)
        sets[1].append(l1)
        sets[2].append(l2)
    if 'glow_obj' in S:                                               # (an unlit colour: the same at every level)
        gl = S['glow_obj']
        gl.data.materials.clear()
        gl.data.materials.append(L.pbr_material(f'{ID}_glow', (1.0, 0.45, 0.1), rough=0.6, metal=0.0))
        for kk in (0, 1, 2):
            g_ = gl if kk == 0 else L.duplicate(gl, f'{ID}_glow_LOD{kk}')
            if kk == 0:
                gl.name = gl.data.name = f'{ID}_glow_LOD0'
            sets[kk].append(g_)
    for kk, objs in sets.items():
        stats[f'LOD{kk}'] = {o.name: L.tris(o) for o in objs}
        stats[f'LOD{kk}']['total'] = sum(L.tris(o) for o in objs)
        for oo in sets.values():
            for x in oo:
                x.hide_set(x not in objs)
                x.hide_render = x not in objs
        L.export_glb(objs, os.path.join(OUT, f'{ID}_LOD{kk}.glb'))
    stats['textures'] = {n: {kk: os.path.basename(v) for kk, v in m.items()} for n, m in maps.items()}
    stats['piece'] = info
    for kk, objs in sets.items():
        for o in objs:
            o.hide_set(kk != 0)
            o.hide_render = kk != 0
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats), flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'{ID}.blend'))


if __name__ == '__main__':
    main()
