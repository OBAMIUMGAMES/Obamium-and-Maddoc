"""Ko-Koro's layout as data (design/mata-nui/KO_KORO_CITY.md): the chasm, the wall and its one gate, the levels, stairs, streets,
the huts of ice along them, the rooms carved in the glaciers, and the line of the glaciers themselves.

    PYTHONPATH=<shapely> python3 tools/landmarks/ko_plan.py [picture.png]

Frame: X east, Y north (into the village from its gate), Z over the plaza (m); the middle of layout.SITES' ko_koro is the origin.
Read by ko_city.py and ko_ice.py (which build it), 01_terrain.py (the ground under it, the chasm) and 09_structures.py (which
places it). Streets are 6 m wide at the least, and nothing stands in them. Huts have Ta-Koro's measures.
Writes tools/matanui/data/ko_koro_plan.json.
"""
import json
import math
import os
import random
import sys

import numpy as np
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box as sbox
from shapely.ops import unary_union

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'matanui', 'data', 'ko_koro_plan.json')
R = random.Random(11)
Z = [0.0, 3.5, 8.5, 14.0]                          # the gate's quarter; the plaza; the terraces; the Sanctum's court and the gallery
RISE, RUN = 0.32, 0.50

# ---- the glaciers: the line of their face, from the wall's west end round to its east end (the village on the right hand)
# (x, y, height of the crest over the plaza, how far the crest leans in, depth from face to back)
RING = [(-63.5, -46.5, 15, 0.6, 12), (-74, -41, 21, 1.6, 14), (-86, -26, 21, 2.0, 13), (-89, -15, 11, 0.3, 9), (-90, -6, 9.6, 0.0, 7), (-90, 3, 9.6, 0.0, 7), (-89, 12, 14, 0.3, 9),
        (-86, 24, 27, 2.5, 14), (-78, 38, 34, 4.0, 17), (-64, 50, 38, 5.0, 19), (-46, 57, 37, 4.5, 20), (-26, 61, 42, 5.5, 21), (-4, 62, 39, 5.0, 21), (17, 63, 44, 6.0, 22),
        (38, 62, 47, 5.0, 23), (58, 59, 51, 3.0, 25), (76, 52, 55, 2.0, 28), (92, 42, 58, 2.0, 30), (103, 27, 59, 1.0, 30), (106, 12, 59, 1.0, 30), (103, -4, 57, 1.0, 28),
        (97, -18, 48, 2.0, 24), (92, -30, 37, 3.0, 21), (86, -40, 28, 2.0, 19), (76, -47, 20, 1.0, 16)]
def smooth_path(P, step=1.0):
    P = np.array(P, float); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))])
    m = np.zeros_like(P)                                                # (monotone cubic: heights never overshoot)
    d = np.diff(P, axis=0) / np.diff(s)[:, None]
    m[1:-1] = np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / np.where(d[:-1] + d[1:] == 0, 1, d[:-1] + d[1:]), 0); m[:, :2] = np.gradient(P[:, :2], s, axis=0); m[0], m[-1] = d[0], d[-1]
    q = np.arange(0, s[-1], step); i = np.clip(np.searchsorted(s, q, 'right') - 1, 0, len(s) - 2); h = (s[i + 1] - s[i])[:, None]; t = ((q - s[i]) / h[:, 0])[:, None]
    return (2*t**3 - 3*t**2 + 1) * P[i] + (t**3 - 2*t**2 + t) * h * m[i] + (-2*t**3 + 3*t**2) * P[i+1] + (t**3 - t**2) * h * m[i+1]
ring = smooth_path(RING)
face = [(float(x), float(y)) for x, y in ring[:, :2]]

# ---- the wall between them, its one gate, the chasm before it and the bridge over that
GX, WY, GH = 8.0, -45.0, 7.2                       # the gate's middle, the wall's line, half the gate's width with its two towers
LW = 13.2                                          # a length of the wall
WALL = [(GX - GH - 5 * LW, WY), (GX - GH, WY), (GX + GH, WY), (GX + GH + 5 * LW, WY)]
wall = []
for (xa, ya), (xb, yb) in ((WALL[0], WALL[1]), (WALL[2], WALL[3])):
    n = round((xb - xa) / LW)
    for i in range(n):
        a, b = np.array([xa + (xb - xa) * i / n, ya + (yb - ya) * i / n]), np.array([xa + (xb - xa) * (i + 1) / n, ya + (yb - ya) * (i + 1) / n])
        wall.append(dict(a=a.tolist(), b=b.tolist(), at=((a + b) / 2).tolist(), l=float(np.hypot(*(b - a))), kind='wall_stair' if i == (3 if xa < 0 else 2) else 'wall'))
CHASM = [(-150, -46, 13, -62), (-118, -52, 12, -50), (-92, -58, 11, -43), (-60, -63, 11.5, -39), (-28, -61, 10, -36), (8, -62, 10.5, -34), (40, -60, 11.5, -31), (70, -61, 10, -27), (94, -57, 7.5, -20), (112, -52, 4, -6)]   # x, y, half width, floor
BRIDGE = dict(a=[GX, -50.0], b=[GX, -75.0], w=7.0, rise=1.3)

hollow = Polygon(face + [(78.0, WY + 2.0), (GX + GH, WY + 2.0), (GX - GH, WY + 2.0), (-64.0, WY + 2.0)]).buffer(0)

# ---- levels
COURT = Polygon([(56, -8), (110, -8), (110, 60), (28, 66), (28, 48.5), (56, 48.5)])                       # the Sanctum's court, and the upper terrace the thin bridge lands on
TERR = Polygon([(32, -8), (56.5, -8), (56.5, 49), (32, 49)])                                             # the terrace between
WEST = Polygon([(-100, -20), (-60, -20), (-57, -8), (-57, 26), (-60, 34), (-62, 60), (-100, 60)])         # the west tier, to the lookout over the sea
GAL = Polygon([(3.5, 51.5), (3.5, 70), (-66, 70), (-66, 47.5), (-58.4, 47.5), (-58.4, 44.8), (-52, 45.5), (-40, 49), (-20, 51.5)])         # the gallery along the north glacier
# (the plaza's level ends over the gate's quarter in a bank with two bays, a flight in each, and a third to the west)
UP = Polygon([(-120, -20), (-62, -21), (-51.5, -21), (-51, -18), (-45, -18), (-44.5, -21), (-30, -22.5), (-12, -22), (-6.5, -19.5), (-4.5, -12.5), (13.0, -12.5), (15.5, -19.5), (20.5, -21), (20.8, -18), (27.2, -18), (27.5, -21), (32.5, -20), (32.5, -8), (56, -8), (120, -8), (120, 80), (-120, 80)])
L3 = unary_union([COURT, GAL]).intersection(hollow)
L2 = unary_union([TERR, WEST]).intersection(hollow).difference(L3)
L1 = UP.intersection(hollow).difference(L2).difference(L3)
BZ = Z[1] - 1.0
POOL = affinity.scale(Point(16.5, 53).buffer(1, 40), 10.5, 8.0).intersection(hollow.buffer(-1.0))         # the frozen pool under the thin bridge
THIN = dict(a=[30.0, 55.0], b=[1.6, 57.0], w=2.6, rise=1.1, z=Z[3])

# ---- stairs: foot, way up, width, from, to
stairs = []
def stair(name, top, d, w, z0, z1):
    n = round((z1 - z0) / RISE); run = n * RUN; d = np.array(d, float) / np.hypot(*d); f = np.array(top, float) - d * run
    stairs.append(dict(name=name, foot=f.tolist(), d=d.tolist(), w=w, z0=z0, z1=z1, n=n, run=run))
stair('Sanctum stair, lower', (32.0, 18.0), (1, 0), 15.0, Z[1], Z[2])
stair('Sanctum stair, upper', (56.0, 18.0), (1, 0), 12.0, Z[2], Z[3])
stair('Plaza stair', (4.4, -12.5), (-0.1, 1), 12.0, Z[0], Z[1])
stair('Low stair', (-48.0, -18.0), (0, 1), 5.0, Z[0], Z[1])
stair('East stair', (24.0, -18.0), (0, 1), 5.4, Z[0], Z[1])
stair('West stair', (-57.0, 6.0), (-1, 0), 9.0, Z[1], Z[2])
stair('Gallery stair', (-62.4, 47.5), (0, 1), 5.0, Z[2], Z[3])

# ---- streets and squares
PLAZA = affinity.scale(Point(-2, 8).buffer(1, 64), 23, 19)
streets = [('Gate street', 0, [(GX, -44), (GX, -30), (5.0, -18)], 10.0), ('Wall lane', 0, [(-62, -36), (-20, -38), (GX, -39), (44, -39), (78, -37)], 6.0),
           ('Low lane', 0, [(-48, -24), (-48, -36)], 5.4), ('East lane', 0, [(24, -24), (24, -39)], 6.0), ('Foot street', 0, [(24, -25.5), (40, -23.4), (66, -22.6), (82, -21)], 6.0),
           ('West street', 1, [(-22, 8), (-52, 6)], 7.0), ('Sanctum way', 1, [(18, 14), (28, 18)], 11.0), ('Low street', 1, [(-18, -4), (-34, -13), (-48, -14), (-48, -18)], 6.0),
           ('Glacier street', 1, [(-46, 8), (-44, 26), (-34, 41), (-10, 45), (4, 44)], 6.0), ('North lane', 1, [(-6, 24), (-10, 45)], 6.0), ('East street', 1, [(17, -2), (24, -10), (24, -18)], 6.0),
           ('Terrace walk', 2, [(42.6, -4), (42.6, 18), (42.6, 33)], 7.0), ('West terrace', 2, [(-63, 6), (-72, 6), (-85, -2)], 7.0), ('West row', 2, [(-70, -16), (-72, 6), (-70, 26), (-61, 38)], 6.0),
           ('The gallery', 3, [(-60, 50), (-44, 53), (-22, 56.5), (1, 57)], 4.0), ('Upper terrace', 3, [(29, 55), (52, 53.5), (61, 42), (61, 30)], 6.0)]
CRT = sbox(57, -7, 70, 40)
plazas = [('The plaza', 1, PLAZA), ('The Sanctum court', 3, CRT)]
street_poly = [(n, l, LineString(p).buffer(w / 2, cap_style='flat', join_style='round'), p, w) for n, l, p, w in streets]
def stair_poly(s, pad=0, ext=0):
    f, d = np.array(s['foot']), np.array(s['d']); n = np.array([-d[1], d[0]]) * (s['w'] / 2 + pad); a, b = f - d * ext, f + d * (s['run'] + ext)
    return Polygon([a + n, b + n, b - n, a - n])
SANCTUM = dict(x0=72.0, x1=97.0, y0=4.0, y1=32.0, door=[72.0, 18.0], tunnel=[66.0, 40.0])
TUNNEL = [(61.0, 40.0), (57.0, 58.0), (50.0, 74.0), (44.0, 92.0)]                                          # out of the court's north side to the Drifts
suva = [-2.0, 8.0, 5.5]
scopes = [[49.5, -3.5, 2], [-84.0, -11.0, 2]]      # the star-watchers' telescopes

keep = {0: [], 1: [POOL.buffer(0.6)], 2: [], 3: []}
for n, l, p, *_ in street_poly: keep[l].append(p)
for n, l, p in plazas: keep[l].append(p)
for s in stairs:
    q = stair_poly(s, 0.7, 3.0)
    for l, z in enumerate(Z):
        if s['z0'] <= z <= s['z1']: keep[l].append(q)
keep[2] += [Point(x, y).buffer(3.4) for x, y, _ in scopes]
low_ = hollow.difference(L1).difference(L2).difference(L3)
free = {0: low_.buffer(-1.7), 1: L1.difference(unary_union([L2, L3]).buffer(1.9)).buffer(-0.7), 2: L2.difference(L3.buffer(1.9)).buffer(-0.8), 3: L3.buffer(-1.0)}
# (off the glaciers' own feet: what leans over them stays clear of a roof)
body = LineString(face).buffer(4.2)
free = {k: v.difference(body) if k != 3 else v for k, v in free.items()}

# ---- the huts: blocks wider at their foot; half their side as Ta-Koro's drums' radius, with plinth and snow
KIND = {'hut_a': 4.35, 'hut_c': 3.2, 'hut_d': 3.95}
houses, taken, doors = [], {k: [] for k in range(4)}, {k: [] for k in range(4)}
def try_house(l, c, f, kind, street):
    r = 5.3 if kind == 'nuju' else KIND[kind]
    t = np.array([-f[1], f[0]]); sq = lambda c, r: Polygon([c + t*r + f*r, c - t*r + f*r, c - t*r - f*r, c + t*r - f*r])
    P = sq(c, r)
    if kind == 'nuju': P = unary_union([P] + [sq(c + t*s*6.6 - f*0.8, 3.2) for s in (-1, 1)])
    if not free[l].contains(P) or any(P.intersection(k).area > 0.05 for k in keep[l]) or any(P.buffer(-0.12).intersects(k) for k in taken[l]): return False
    d0, d1 = c + f*(r - 0.6), c + f*(r + 2.6); door = Polygon([d0 + t*1.3, d0 - t*1.3, d1 - t*1.3, d1 + t*1.3])
    if not free[l].union(unary_union(keep[l])).buffer(0.05).contains(door) or any(door.intersects(k) for k in taken[l]) or any(P.intersects(o) for o in doors[l]): return False
    taken[l].append(P); doors[l].append(door)
    houses.append(dict(level=l, at=[round(float(v), 3) for v in c], f=[round(float(v), 4) for v in f], kind=kind, r=r, street=street)); return True
def row(name, l, pts, half, side, kinds, gap=0.5, every=0.55):
    ls = LineString(pts); s = 0.0; last = None
    while s < ls.length:
        done = False
        for kind in sorted(R.sample(kinds, len(kinds)), key=lambda k: k == last):
            r = KIND[kind]; m = min(s + r, ls.length)
            a, b = np.array(ls.interpolate(max(m - .6, 0)).coords[0]), np.array(ls.interpolate(min(m + .6, ls.length)).coords[0]); t = (b - a) / np.hypot(*(b - a))
            c = np.array(ls.interpolate(m).coords[0]) + np.array([-t[1], t[0]]) * side * (half + gap + r)
            if try_house(l, c, -np.array([-t[1], t[0]]) * side, kind, name): s += 2*r + every + R.uniform(0, 1.6); last = kind; done = True; break
        if not done: s += 0.7
assert any(try_house(2, np.array([x, y]), np.array([-0.0, -1.0]), 'nuju', 'Terrace walk') for y in np.arange(38.0, 42.6, 0.25) for x in np.arange(42.0, 47.0, 0.5)), 'Nuju does not fit'
circ = [(-2 + 23*math.cos(t), 8 + 19*math.sin(t)) for t in np.linspace(0, 2*math.pi, 120)]
for n, l, p, pts, w in street_poly:
    if l < 3:
        for side in (1, -1): row(n, l, pts, w/2, side, ['hut_a', 'hut_c', 'hut_d'] if l == 2 else ['hut_a', 'hut_d', 'hut_c', 'hut_a'])
row('The plaza', 1, circ, 0.2, -1, ['hut_a', 'hut_d', 'hut_c'])

# ---- the rooms carved in the ice: doors and lit openings on a face. `z`: their floor
rooms = []
def on_ring(x_from, x_to, z, every, kind='door', y_min=20, ph=0.0):
    pts = [i for i in range(len(face)) if min(x_from, x_to) <= face[i][0] <= max(x_from, x_to) and face[i][1] > y_min]
    s = ph * every
    while s < len(pts) - 2:
        i = pts[int(s)]; t = np.array(face[i + 1]) - np.array(face[i - 1]); t /= np.hypot(*t); n = np.array([t[1], -t[0]])
        if abs(face[i][0] - 47.0) > 8.5 or face[i][1] < 40: rooms.append(dict(at=list(face[i]), n=n.tolist(), z=z, kind=kind))
        s += every
on_ring(-57, 0, Z[3], 8.0, ph=0.45); on_ring(-54, -2, Z[3] + 6.3, 8.0, 'window', ph=0.95); on_ring(30, 52, Z[3], 8.5, ph=0.5); on_ring(31, 52, Z[3] + 6.5, 8.5, 'window', ph=0.95)
gal_edge = [(-52, 45.5), (-40, 49), (-20, 51.5), (3.5, 51.5)]
g_ = LineString(gal_edge)
for s in np.arange(5.0, g_.length - 3.0, 7.4):
    a, b = np.array(g_.interpolate(s - .3).coords[0]), np.array(g_.interpolate(s + .3).coords[0]); t = (b - a) / np.hypot(*(b - a)); p = np.array(g_.interpolate(s).coords[0])
    if not any(stair_poly(q, 0.5).distance(Point(p)) < 1.6 for q in stairs): rooms.append(dict(at=p.tolist(), n=[float(t[1]), float(-t[0])], z=Z[1], kind='door'))
for y, z in ((17, Z[2]), (27, Z[2]), (22, Z[2] + 6.2)):
    i = min(range(len(face)), key=lambda i: math.hypot(face[i][0] + 86, face[i][1] - y)); t = np.array(face[i + 1]) - np.array(face[i - 1]); t /= np.hypot(*t)
    if abs(face[i][0] - 47.0) > 8.5 or face[i][1] < 40: rooms.append(dict(at=list(face[i]), n=[float(t[1]), float(-t[0])], z=z, kind='door' if z == Z[2] else 'window'))     # (none over the tunnel's mouth)

# ---- the terraces' faces: where a level ends over a lower one (not along the ice), but where a stair comes up
def edges(reg, low, z1, skip):
    out = []
    open_ = unary_union([stair_poly(s, 0.62, 0.6) for s in stairs if abs(s['z1'] - z1) < 0.1])
    for q in getattr(reg, 'geoms', [reg]):
        r = list(q.exterior.coords); r = r if q.exterior.is_ccw else r[::-1]
        for a, b in zip(r, r[1:]):
            for part in getattr(LineString([a, b]).difference(open_), 'geoms', [LineString([a, b]).difference(open_)]):
                if part.is_empty or part.length < 0.3: continue
                (xa, ya), (xb, yb) = part.coords[0], part.coords[-1]
                n = np.array([yb - ya, -(xb - xa)]) / part.length                    # (out of the level)
                k = max(1, round(part.length / 1.0)); on = []
                for i in range(k):
                    p = Point(xa + (xb - xa) * (i + .5) / k + n[0] * .4, ya + (yb - ya) * (i + .5) / k + n[1] * .4)
                    on.append(None if not hollow.contains(p) or (skip is not None and skip.contains(p)) else next((z for g, z in low if g.contains(p)), Z[0]))
                i = 0
                while i < k:
                    j = i
                    while j < k and on[j] == on[i]: j += 1
                    if on[i] is not None: out.append(dict(a=[round(xa + (xb - xa) * i / k, 3), round(ya + (yb - ya) * i / k, 3)], b=[round(xa + (xb - xa) * j / k, 3), round(ya + (yb - ya) * j / k, 3)], n=n.round(4).tolist(), z0=on[i], z1=z1))
                    i = j
    return out
walls = edges(L3.simplify(0.02), [(L2, Z[2]), (L1, Z[1])], Z[3], None) + edges(L2.simplify(0.02), [(L1, Z[1])], Z[2], L3) + edges(L1.simplify(0.02), [], Z[1], unary_union([L2, L3]))
# (their floors run on under the ice)
under = lambda g: g.union(g.buffer(5.0, join_style='mitre').difference(hollow.buffer(0.02))).buffer(0.03).difference(hollow.difference(g.buffer(0.05)))

# (the valley's own floor: snow like the levels', on under the ice and the wall, out through the gate to the bridge)
L0 = unary_union([hollow.buffer(2.0), sbox(GX - 5.4, WY - 6.0, GX + 5.4, WY + 3.0)]).difference(unary_union([L1, L2, L3]).buffer(0.02).buffer(-0.4)).simplify(0.04)

loops = lambda g: [[[[round(x, 3), round(y, 3)] for x, y in r.coords[:-1]] for r in (q.exterior, *q.interiors)] for q in getattr(g, 'geoms', [g]) if q.area > 0.3]
ways = []
for l in range(4):
    reg = [hollow, L1, L2, L3][l]
    q = unary_union([p for _, k, p, *_ in street_poly if k == l] + [p for _, k, p in plazas if k == l and l == 3]).intersection(reg)
    if l == 0: q = q.difference(L1).difference(L2).difference(L3)
    if l == 1: q = q.difference(PLAZA)
    for g in loops(q.simplify(0.04)): ways.append(dict(level=l, loops=g))
plan = dict(Z=Z, BZ=BZ, ring=[[round(float(v), 3) for v in q] for q in ring], wall=wall, gate=[GX, WY], chasm=CHASM, bridge=BRIDGE, hollow=loops(hollow)[0], L0=loops(L0), L1=loops(under(L1)), L2=loops(under(L2)), L3=loops(under(L3)), walls=walls,
            pool=loops(POOL)[0], thin=THIN, stairs=stairs, streets=[dict(name=n, level=l, pts=pts, w=w) for n, l, p, pts, w in street_poly], ways=ways,
            plaza=[-2, 8, 23, 19], court=list(CRT.bounds), sanctum=SANCTUM, tunnel=TUNNEL, suva=suva, scopes=scopes, houses=houses, rooms=rooms, gal_edge=gal_edge)
json.dump(plan, open(OUT, 'w'), separators=(',', ':'))
from collections import Counter
print(len(houses), 'huts', Counter((h['level'], h['kind']) for h in houses), len(rooms), 'openings in the ice,', len(wall), 'lengths of wall')
if len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    S = 6; im = Image.new('RGB', (290*S, 230*S), (225, 232, 240)); D = ImageDraw.Draw(im); T = lambda p: [((x + 155)*S, (110 - y)*S) for x, y in p]
    def poly(g, **k):
        for q in getattr(g, 'geoms', [g]): D.polygon(T(q.exterior.coords), **k)
    ch = np.array(CHASM); xs = np.linspace(-150, 112, 200); f = lambda k: np.interp(xs, ch[:, 0], ch[:, k])
    D.polygon(T(list(zip(xs, f(1) + f(2))) + list(zip(xs, f(1) - f(2)))[::-1]), fill=(60, 100, 140))
    nx = np.gradient(ring[:, :2], axis=0); nx = np.stack([-nx[:, 1], nx[:, 0]], 1) / np.hypot(*nx.T)[:, None]
    D.polygon(T(list(map(tuple, ring[:, :2])) + list(map(tuple, ring[:, :2] + nx * ring[:, 4:5]))[::-1]), fill=(150, 195, 220))
    poly(hollow, fill=(250, 252, 255)); poly(L1, fill=(222, 232, 242)); poly(L2, fill=(198, 214, 230)); poly(L3, fill=(170, 190, 212)); poly(POOL, fill=(120, 180, 205))
    for w in ways: D.polygon(T(w['loops'][0]), fill=(240, 226, 200))
    poly(PLAZA, fill=(244, 232, 210))
    for s in stairs: poly(stair_poly(s), fill=(235, 130, 70))
    for l in taken:
        for p in taken[l]: poly(p, fill=(95, 120, 145), outline=(20, 30, 40))
        for p in doors[l]: D.polygon(T(p.exterior.coords), outline=(200, 60, 40))
    D.polygon(T([(72, 4), (97, 4), (97, 32), (72, 32)]), fill=(70, 95, 125))
    for r in rooms: x, y = T([r['at']])[0]; D.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(230, 40, 60) if r['kind'] == 'door' else (40, 140, 230))
    for q in wall: D.line(T([q['a'], q['b']]), fill=(50, 70, 100), width=int(3.6*S))
    D.line(T([BRIDGE['a'], BRIDGE['b']]), fill=(235, 245, 255), width=7*S); D.line(T([THIN['a'], THIN['b']]), fill=(235, 90, 200), width=int(2.6*S)); D.line(T(TUNNEL), fill=(160, 90, 220), width=2*S)
    x, y = T([suva[:2]])[0]; D.ellipse([x - 25, y - 25, x + 25, y + 25], outline=(200, 0, 0), width=3)
    for x, y, _ in scopes: a, b = T([(x, y)])[0]; D.ellipse([a - 9, b - 9, a + 9, b + 9], fill=(250, 180, 0))
    im.save(sys.argv[1])
