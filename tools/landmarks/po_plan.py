"""Po-Koro's layout as data (design/mata-nui/PO_KORO_CITY.md): the canyon wall round it, the gate, the bazaar inside it, the plaza, the
Koli field sunk before the north cliff, the masks' quarry at the west end, the upper quarter on its terrace, streets, houses, caves.

    PYTHONPATH=<shapely> python3 tools/landmarks/po_plan.py [picture.png]

Frame: X out along the way in (the gate at its high end), Y to the right hand of who looks out (north, here), Z over the plaza (m);
layout.SITES' po_koro is the origin. Read by po_city.py and po_cliff.py (which build it), po_ground.py (the ground under it) and
09_structures.py (which places it). Streets are 6 m wide at the least. Houses have Ta-Koro's measures.
What the texts say is kept: the gate opens on the market; Onewa's house to the left hand of who comes in; one heads down to the Koli
field, a square with a goal on each side; Huki's house on its far side; the quarry of great masks beyond the carvers' street.
Writes tools/matanui/data/po_koro_plan.json.
"""
import json
import math
import os
import random
import sys
from collections import Counter

import numpy as np
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box as sbox
from shapely.ops import unary_union

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'matanui', 'data', 'po_koro_plan.json')
R = random.Random(23)
Z = [0.0, 4.0]                                     # the plaza; the upper quarter
RISE, RUN = 0.32, 0.44

# ---- the canyon wall, from the gate's south side round to its north side (the village on the right hand)
# (x, y, height of its brow, how much its upper beds step back, depth from face to back)
RING = [(111, -25, 23, 2.0, 13), (107, -38, 19, 3.0, 13), (98, -53, 25, 3.0, 14), (84, -66, 28, 4.0, 15), (65, -75, 20, 3.0, 15), (44, -80, 27, 4.5, 16), (22, -83, 32, 5.0, 17),
        (0, -84, 25, 4.0, 16), (-22, -83, 30, 5.0, 17), (-44, -79, 35, 5.0, 17), (-64, -73, 27, 4.0, 16), (-82, -63, 32, 4.0, 16), (-96, -49, 38, 3.0, 17), (-105, -32, 34, 2.0, 17),
        (-109, -13, 41, 2.0, 18), (-109, 6, 35, 2.0, 18), (-106, 24, 39, 2.5, 17), (-99, 41, 29, 3.0, 16), (-87, 56, 33, 4.0, 16), (-70, 68, 24, 4.0, 15), (-50, 76, 19, 3.0, 14),
        (-28, 81, 23, 3.5, 14), (-6, 83, 16, 3.0, 13), (16, 82, 21, 3.5, 14), (38, 80, 17, 3.0, 13), (58, 75, 23, 3.5, 14), (76, 67, 18, 3.0, 13), (91, 56, 25, 3.0, 14), (102, 42, 19, 2.5, 13), (111, 25, 23, 2.0, 13)]


def smooth_path(P, step=1.0):
    P = np.array(P, float)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))])
    m = np.zeros_like(P)                                                # (monotone cubic: heights never overshoot)
    d = np.diff(P, axis=0) / np.diff(s)[:, None]
    m[1:-1] = np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / np.where(d[:-1] + d[1:] == 0, 1, d[:-1] + d[1:]), 0)
    m[:, :2] = np.gradient(P[:, :2], s, axis=0)
    m[0], m[-1] = d[0], d[-1]
    q = np.arange(0, s[-1], step)
    i = np.clip(np.searchsorted(s, q, 'right') - 1, 0, len(s) - 2)
    h = (s[i + 1] - s[i])[:, None]
    t = ((q - s[i]) / h[:, 0])[:, None]
    return (2*t**3 - 3*t**2 + 1) * P[i] + (t**3 - 2*t**2 + t) * h * m[i] + (-2*t**3 + 3*t**2) * P[i+1] + (t**3 - t**2) * h * m[i+1]


ring = smooth_path(RING)
face = [(float(x), float(y)) for x, y in ring[:, :2]]
hollow = Polygon(face).buffer(0)

# ---- the plaza, the bazaar, the Koli field, the terrace
PLAZA_R = 15.0
PLAZA = Point(0, 0).buffer(PLAZA_R, 32)
MK = sbox(31, -27, 87, 27)                         # the bazaar
FC, FH, FT = (-42.0, 40.0), 15.0, 6                 # the Koli field: its middle, half its side, tiers of seats round it
TR, TD = 0.5, 1.0                                  # a tier's rise and depth
FZ = -FT * TR
FO = FH + FT * TD                                   # half its side at the ground's level
FIELD = sbox(FC[0] - FO, FC[1] - FO, FC[0] + FO, FC[1] + FO)
TERR = Polygon([(-74, -110), (-74, -58), (-58, -50), (70, -50), (82, -56), (82, -110)])
L1 = TERR.intersection(hollow)

stairs = []


def stair(name, top, d, w, z0, z1):
    n = round((z1 - z0) / RISE)
    run = n * RUN
    d = np.array(d, float) / np.hypot(*d)
    f = np.array(top, float) - d * run
    stairs.append(dict(name=name, foot=f.tolist(), d=d.tolist(), w=w, z0=z0, z1=z1, n=n, run=run))


stair('Upper stair', (-12.0, -50.0), (0, -1), 9.0, Z[0], Z[1])
stair('Potters stair', (50.0, -50.0), (0, -1), 6.0, Z[0], Z[1])
stair('West stair', (-62.6, -52.3), (0.4961, -0.8682), 5.0, Z[0], Z[1])

# ---- streets
streets = [('Main street', 0, [(108, 0), (87, 0), (31, 0), (14, 0)], 10.0), ('Carvers street', 0, [(-14, 0), (-50, -3), (-82, -2)], 8.0),
           ('Field way', 0, [(-8, 12), (-16, 22), (-17, 36)], 7.0), ('Onewa way', 0, [(10, -10), (19, -24)], 6.0), ('Potters street', 0, [(-56, -44), (-12, -45), (50, -45), (76, -47), (92, -36), (94, -10)], 6.5),
           ('West lane', 0, [(-36, -2), (-37, -24), (-34, -44)], 6.0), ('Stair way', 0, [(-4, -14), (-12, -30), (-12, -45)], 7.0), ('Quarry lane', 0, [(-80, -4), (-74, -30), (-60, -44)], 6.0),
           ('North street', 0, [(10, 12), (18, 34), (18, 58)], 6.5), ('Herders lane', 0, [(18, 50), (44, 52), (68, 49), (88, 34), (94, 8)], 6.0), ('Market lane', 0, [(56, 27), (55, 54)], 6.0),
           ('Far lane', 0, [(18, 58), (4, 70), (-14, 70)], 5.0), ('Huki way', 0, [(-68, 0), (-70, 22), (-70, 40)], 6.0),
           ('Upper street', 1, [(-66, -62), (-40, -65), (0, -67), (40, -66), (74, -60)], 6.0)]
street_poly = [(n, l, LineString(p).buffer(w / 2, cap_style='flat', join_style='round'), p, w) for n, l, p, w in streets]
QUARRY = Polygon([(-120, -40), (-84, -34), (-80, -10), (-80, 12), (-88, 34), (-120, 40)]).intersection(hollow)


def stair_poly(s, pad=0, ext=0):
    f, d = np.array(s['foot']), np.array(s['d'])
    n = np.array([-d[1], d[0]]) * (s['w'] / 2 + pad)
    a, b = f - d * ext, f + d * (s['run'] + ext)
    return Polygon([a + n, b + n, b - n, a - n])


pens = [dict(at=[71.0, 38.0], f=[0, -1]), dict(at=[38.0, 40.0], f=[0, -1])]
keep = {0: [FIELD.buffer(2.6), PLAZA.buffer(0.8), MK.buffer(6.5), QUARRY] + [sbox(q['at'][0] - 6.8, q['at'][1] - 4.8, q['at'][0] + 6.8, q['at'][1] + 4.8) for q in pens], 1: []}
for n, l, p, *_ in street_poly:
    keep[l].append(p)
for s in stairs:
    q = stair_poly(s, 0.7, 3.0)
    for l, z in enumerate(Z):
        if s['z0'] <= z <= s['z1']:
            keep[l].append(q)
free = {0: hollow.difference(L1).buffer(-1.3), 1: L1.buffer(-1.0)}
body = LineString(face).buffer(3.4)
free = {k: v.difference(body) for k, v in free.items()}

# ---- the houses: half their ground as Ta-Koro's drums' radius, with their plinth
KIND = {'hut_a': 4.35, 'hut_c': 3.2, 'hut_d': 3.95, 'hut_b': 4.35}
SPAN = {'hut_b': 5.4}                              # (two rooms grown together: longer along its street)
houses, taken, doors = [], {0: [], 1: []}, {0: [], 1: []}


def try_house(l, c, f, kind, street):
    f = np.array(f, float)
    r = 5.3 if kind == 'onewa' else KIND[kind]
    t = np.array([-f[1], f[0]])
    disc = lambda q, r: Point(*q).buffer(r, 12)
    P = disc(c, r)
    if kind == 'onewa':
        P = unary_union([P] + [disc(c + t*s*6.2 - f*0.8, 3.2) for s in (-1, 1)])
    if kind == 'hut_b':
        P = unary_union([disc(c + t*-2.1, 4.3), disc(c + t*3.3 - f*.3, 3.1)])
    if not free[l].contains(P) or any(P.intersection(k).area > 0.05 for k in keep[l]) or any(P.buffer(-0.12).intersects(k) for k in taken[l]):
        return False
    d0, d1 = c + f*(r - 0.6), c + f*(r + 2.6)
    door = Polygon([d0 + t*1.3, d0 - t*1.3, d1 - t*1.3, d1 + t*1.3])
    if not free[l].union(unary_union(keep[l])).buffer(0.05).contains(door) or any(door.intersects(k) for k in taken[l]) or any(P.intersects(o) for o in doors[l]):
        return False
    taken[l].append(P)
    doors[l].append(door)
    houses.append(dict(level=l, at=[round(float(v), 3) for v in c], f=[round(float(v), 4) for v in f], kind=kind, r=r, street=street))
    return True


def row(name, l, pts, half, side, kinds, gap=0.5, every=0.7):
    ls = LineString(pts)
    s, last = 0.0, None
    while s < ls.length:
        done = False
        for kind in sorted(R.sample(kinds, len(kinds)), key=lambda k: k == last):
            r = SPAN.get(kind, KIND[kind])
            m = min(s + r, ls.length)
            a, b = np.array(ls.interpolate(max(m - .6, 0)).coords[0]), np.array(ls.interpolate(min(m + .6, ls.length)).coords[0])
            t = (b - a) / np.hypot(*(b - a))
            n = np.array([-t[1], t[0]]) * side
            c = np.array(ls.interpolate(m).coords[0]) + n * (half + gap + KIND[kind] + R.uniform(0, 0.8))
            if try_house(l, c, -n, kind, name):
                s += 2*r + every + R.uniform(0, 2.2)
                last = kind
                done = True
                break
        if not done:
            s += 0.7


assert any(try_house(0, np.array([x, y]), np.array([-0.12, 0.9928]), 'onewa', 'Onewa way') for y in np.arange(-32.0, -38.0, -0.25) for x in np.arange(19.0, 24.0, 0.5)), 'Onewa does not fit'
assert any(try_house(0, np.array([x, 41.0]), np.array([1.0, 0.0]), 'hut_d', 'Huki way') for x in np.arange(-76.0, -84.0, -0.25)), 'Huki does not fit'
houses[-1]['name'] = 'Huki'
for n, l, p, pts, w in street_poly:
    if n != 'Main street':
        for side in (1, -1):
            row(n, l, pts, w/2, side, ['hut_a', 'hut_b', 'hut_c', 'hut_d'])
circ = [(PLAZA_R*math.cos(t), PLAZA_R*math.sin(t)) for t in np.linspace(0, 2*math.pi, 120)]
row('The plaza', 0, circ, 0.9, -1, ['hut_a', 'hut_d', 'hut_b'])

# ---- the bazaar: four rows of stalls, their counters on the aisles; halls of columns along its two sides
stalls = []
for k, x in enumerate((37.5, 46.5, 56.0, 65.5, 74.5, 82.5)):
    for y, f in ((8.4, -1), (13.2, 1), (-8.4, 1), (-13.2, -1)):
        if abs(x - 56.0) < 1 and abs(y) < 14 and k % 2 == 0 and abs(y) > 5:
            continue                               # (a cross aisle through the middle)
        stalls.append(dict(at=[x + R.uniform(-.5, .5), y + (0.0)], f=[0, f], kind=('stall_a', 'stall_b', 'stall_c', 'stall_d')[(k * 3 + int(y > 0) + 2 * int(abs(y) > 10)) % 4]))
halls = [dict(at=[x, s * 24.2], f=[0, -s]) for s in (-1, 1) for x in (43.0, 69.0)]
masts = [dict(at=[x, s * 5.6]) for x in (40.0, 52.0, 64.0, 76.0) for s in (-1, 1)]
wells = [[56.0, -10.8], [27.0, 48.0]]

# ---- the caves: doors and lit openings cut in the canyon wall
rooms = []


def on_ring(i0, i1, z, every, kind='door', ph=0.0):
    s = i0 + ph * every
    while s < i1 - 2:
        i = int(s)
        t = np.array(face[min(i + 1, len(face) - 1)]) - np.array(face[max(i - 1, 0)])
        t /= np.hypot(*t)
        n = np.array([t[1], -t[0]])
        p = np.array(face[i])
        clear = not any(Point(*(p + n * 2.2)).buffer(1.6).intersects(k) for k in taken[1 if z > 3 and L1.buffer(1).contains(Point(*(p + n * 1.5))) else 0])
        if kind == 'window' or clear:
            rooms.append(dict(at=list(face[i]), n=n.tolist(), z=z, kind=kind))
        s += every


near = lambda x, y: int(np.argmin(np.hypot(ring[:, 0] - x, ring[:, 1] - y)))
a, b = near(78, -69), near(-70, -70)
on_ring(a, b, Z[1], 10.5, ph=0.4)
on_ring(a, b, Z[1] + 6.6, 10.5, 'window', ph=0.9)
on_ring(a, b, Z[1] + 12.4, 21.0, 'window', ph=0.45)
a, b = near(-14, 82), near(98, 48)
on_ring(a, b, Z[0], 12.0, ph=0.5)
on_ring(a, b, Z[0] + 6.4, 12.0, 'window', ph=1.0)
MASKS = []                                          # the quarry's great masks on the west cliff
a, b = near(-103.5, -36), near(-101, 37)
for k in range(6):
    i = int(a + (b - a) * (k + 0.5) / 6)
    t = np.array(face[i + 3]) - np.array(face[i - 3])
    t /= np.hypot(*t)
    MASKS.append(dict(at=list(face[i]), n=[float(t[1]), float(-t[0])]))
edge = LineString([(-58, -50), (70, -50)])          # rooms under the terrace, their doors on the Potters' street
for s in np.arange(5.0, edge.length - 3.0, 9.0):
    p = np.array(edge.interpolate(s).coords[0])
    if not any(stair_poly(q, 0.5).distance(Point(p)) < 2.0 for q in stairs) and not any(Point(p[0], p[1] + 2.2).buffer(1.5).intersects(k) for k in taken[0]):
        rooms.append(dict(at=p.tolist(), n=[0.0, 1.0], z=Z[0], kind='door'))


def edges(reg, z1):
    out = []
    open_ = unary_union([stair_poly(s, 0.62, 0.6) for s in stairs])
    for q in getattr(reg, 'geoms', [reg]):
        r = list(q.exterior.coords)
        r = r if q.exterior.is_ccw else r[::-1]
        for a, b in zip(r, r[1:]):
            d = LineString([a, b]).difference(open_).intersection(hollow.buffer(-0.4))
            for part in getattr(d, 'geoms', [d]):
                if part.is_empty or part.length < 0.4:
                    continue
                (xa, ya), (xb, yb) = part.coords[0], part.coords[-1]
                out.append(dict(a=[round(xa, 3), round(ya, 3)], b=[round(xb, 3), round(yb, 3)], n=[round((yb - ya) / part.length, 4), round(-(xb - xa) / part.length, 4)], z0=Z[0], z1=z1))
    return out


walls = edges(L1.simplify(0.02), Z[1])
under = lambda g: g.union(g.buffer(4.0, join_style='mitre').difference(hollow.buffer(0.02))).buffer(0.03).difference(hollow.difference(g.buffer(0.05)))
loops = lambda g: [[[[round(x, 3), round(y, 3)] for x, y in r.coords[:-1]] for r in (q.exterior, *q.interiors)] for q in getattr(g, 'geoms', [g]) if q.area > 0.3]
ways = []


def worn(g, k=0.38):
    """A street's edge is no ruler's: its outline carried in and out a little."""
    from shapely.ops import transform
    def f(xs, ys):
        out = [(x + k * math.sin(x * 0.83 + 1.9 * math.sin(y * 0.41)) * math.cos(y * 0.67), y + k * math.sin(y * 0.91 + 1.7 * math.sin(x * 0.37)) * math.cos(x * 0.59)) for x, y in zip(xs, ys)]
        return tuple(zip(*out))
    return transform(f, g.simplify(0.05).segmentize(1.1)).buffer(0)


q = unary_union([p for _, k, p, *_ in street_poly if k == 0] + [PLAZA, MK.buffer(1.0), Point(-80, 0).buffer(11), LineString([(-80, -20), (-83, 0), (-80, 20)]).buffer(6)] + [LineString([(FC[0] + FO, FC[1] - 2), (-15, 36)]).buffer(4)])
q = q.intersection(hollow.buffer(6)).difference(L1).difference(FIELD.buffer(0.9)).union(sbox(86, -5, 124, 5))
for g in loops(worn(q)):
    ways.append(dict(level=0, loops=g))
q = unary_union([p for _, k, p, *_ in street_poly if k == 1] + [stair_poly(s, -0.2, 6.0).intersection(L1) for s in stairs]).intersection(L1)
for g in loops(worn(q).intersection(L1.buffer(-0.45))):
    ways.append(dict(level=1, loops=g))
FACES = [dict(at=[x, s * 13.5], f=[0.35, -s]) for x in (136.0, 156.0, 176.0) for s in (-1, 1)]        # the six great faces that look down on the way in
plan = dict(Z=Z, FZ=FZ, ring=[[round(float(v), 3) for v in q] for q in ring], gate=[113.0, 0.0], hollow=loops(hollow)[0], L1=loops(under(L1)), walls=walls, stairs=stairs,
            field=dict(c=FC, h=FH, tiers=FT, rise=TR, depth=TD), streets=[dict(name=n, level=l, pts=pts, w=w) for n, l, p, pts, w in street_poly], ways=ways, plaza=[0, 0, PLAZA_R], market=list(MK.bounds),
            stalls=stalls, halls=halls, masts=masts, pens=pens, wells=wells, houses=houses, rooms=rooms, masks=MASKS, faces=FACES, quarry=loops(QUARRY)[0][0])
json.dump(plan, open(OUT, 'w'), separators=(',', ':'))
print(len(houses), 'houses', Counter((h['level'], h['kind']) for h in houses), len(rooms), 'openings in rock,', len(stalls), 'stalls')
if len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    S = 5
    im = Image.new('RGB', (330*S, 210*S), (232, 200, 130))
    D = ImageDraw.Draw(im)
    T = lambda p: [((x + 130)*S, (105 - y)*S) for x, y in p]

    def poly(g, **k):
        for q in getattr(g, 'geoms', [g]):
            D.polygon(T(q.exterior.coords), **k)
    nx = np.gradient(ring[:, :2], axis=0)
    nx = np.stack([-nx[:, 1], nx[:, 0]], 1) / np.hypot(*nx.T)[:, None]
    D.polygon(T(list(map(tuple, ring[:, :2])) + list(map(tuple, ring[:, :2] + nx * ring[:, 4:5]))[::-1]), fill=(165, 105, 60))
    poly(hollow, fill=(240, 214, 150))
    poly(L1, fill=(225, 190, 125))
    poly(QUARRY, fill=(214, 180, 130))
    for n, l, p, *_ in street_poly:
        poly(p, fill=(200, 170, 130))
    poly(MK, fill=(206, 176, 134))
    poly(PLAZA, fill=(206, 176, 134))
    poly(FIELD, fill=(190, 150, 100))
    poly(sbox(FC[0]-FH, FC[1]-FH, FC[0]+FH, FC[1]+FH), fill=(230, 205, 150))
    for s in stairs:
        poly(stair_poly(s), fill=(235, 130, 70))
    for l in taken:
        for p in taken[l]:
            poly(p, fill=(150, 95, 50), outline=(40, 20, 10))
        for p in doors[l]:
            D.polygon(T(p.exterior.coords), outline=(200, 60, 40))
    for q in stalls:
        x, y = q['at']
        poly(sbox(x-2.6, y-1.9, x+2.6, y+1.9), fill=(40, 90, 170))
    for q in halls:
        x, y = q['at']
        poly(sbox(x-12, y-2.8, x+12, y+2.8), fill=(110, 60, 110))
    for w in ways:
        if w['level'] == 0:
            D.polygon(T(w['loops'][0]), outline=(20, 120, 60))
    for q in pens:
        x, y = q['at']
        poly(sbox(x-6, y-4, x+6, y+4), outline=(60, 120, 40))
    for r in rooms + [dict(at=m['at'], kind='mask') for m in MASKS]:
        x, y = T([r['at']])[0]
        D.ellipse([x-5, y-5, x+5, y+5], fill=dict(door=(230, 40, 60), window=(40, 140, 230), mask=(255, 255, 255))[r['kind']])
    for q in FACES:
        x, y = q['at']
        poly(Point(x, y).buffer(4), fill=(120, 80, 50))
    im.save(sys.argv[1])
