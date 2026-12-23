"""Ta-Koro's layout as data (the owner's approved grey model, 2026-12-22): the levels, the stairs, the streets, the wall's
sections, and round houses along every street, each door on it.

    PYTHONPATH=<shapely> python3 tools/landmarks/ta_plan.py [picture.png]

Frame: X right as one walks in from the gate, Y into the city, Z over the gate's ground (m); the middle of the rock is the
origin. Read by ta_city.py (which builds it) and tools/matanui/09_structures.py (which places it). A street is 6 m wide at the
least, and nothing stands in it: the Dreadnought (5.2 m high, 3.3 across the arms) walks down every one.
Writes tools/matanui/data/ta_koro_plan.json.
"""
import sys, json, math, random
import numpy as np
from shapely.geometry import Polygon, LineString, Point, box as sbox
from shapely.ops import unary_union
from shapely import affinity
import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'matanui', 'data', 'ta_koro_plan.json')
R = random.Random(7)
A, B = 87.8, 72.8                       # the wall's line today: kept
def ell(inset, n=240): return Polygon([((A-inset)*math.cos(t), (B-inset)*math.sin(t)) for t in np.linspace(0, 2*math.pi, n, endpoint=False)])
def arc(inset, a0, a1, n=30): return [((A-inset)*math.cos(math.radians(t)), (B-inset)*math.sin(math.radians(t))) for t in np.linspace(a0, a1, n)]
def mir(p): return [(-x, y) for x, y in p]
RISE, RUN = 0.32, 0.44
Z = [0.0, 4.0, 8.0, 14.0]
# ---- the levels: front edges, left to right
F1 = [(-90, -19), (-72, -18), (-58, -12), (-40, -6), (-22, -2), (22, -2), (40, -6), (58, -13), (72, -17), (90, -18)]
F2 = [(-90, 15), (-70, 14), (-46, 19), (-22, 22), (22, 22), (46, 20), (70, 14), (90, 16)]
def fy(F, x): return float(np.interp(x, [p[0] for p in F], [p[1] for p in F]))
def behind(F): return Polygon(F + [(95, 95), (-95, 95)])
L1 = behind(F1).intersection(ell(1.4)); L2 = behind(F2).intersection(ell(1.4))
L3 = sbox(-32, 42, 32, 62.0).intersection(ell(3.4))
levels = [L1, L2, L3]
# ---- stairs: foot centre, way up, width, from, to
stairs = []
def stair(name, x, ytop, w, z0, z1, d=(0, 1)):
    n = round((z1-z0)/RISE); run = n*RUN
    stairs.append(dict(name=name, foot=[x-d[0]*run, ytop-d[1]*run], d=list(d), w=w, z0=z0, z1=z1, n=n, run=run))
stair('Grand stair', 0, -2, 16, 0, 4)
for s in (-1, 1):
    stair('Shrine stair', s*13, 22, 7, 4, 8)
    stair('Lane stair', s*69, fy(F1, s*69), 6.0, 0, 4)
    stair('Ward stair', s*58, fy(F2, s*58), 6.0, 4, 8)
stair('Castle stair', 0, 42, 14, 8, 14)
# ---- streets: name, level, points, width
SQ = affinity.scale(Point(0, -26).buffer(1, 64), 27, 17.5)
SHR = sbox(-21, -1, 21, 16.4)
CRT = sbox(-21, 22.5, 21, 34.2)
streets = [('Boulevard', 0, [(0, -69), (0, -42)], 12.0)]
for s, tag in ((1, 'East'), (-1, 'West')):
    m = (lambda p, s=s: [(s*x, y) for x, y in p])
    ring = [(s*x, y) for x, y in arc(12.5, -88, -26, 26)] + [(s*69, -24.0)]
    streets += [(f'{tag} wall lane', 0, ring, 6.0), (f'{tag} lower street', 0, m([(24, -20), (45, -23), (58, -30), (62, -34.5)]), 6.0),
                (f'{tag} high street', 1, m([(20, 6.5), (42, 3), (58, 0), (70, -4)]), 6.0), (f'{tag} high lane', 1, m([(69, -17), (72, -8), (71, 0), (70, -4)]), 6.0),
                (f'{tag} ward lane', 1, m([(58, 0), (58, 9.5)]), 6.0),
                (f'{tag} upper street', 2, m([(19, 29), (34, 31), (50, 31), (62, 27), (80, 21)]), 6.0), (f'{tag} upper lane', 2, m([(58, 16), (60, 28)]), 6.0)]
street_poly = [(n, l, LineString(p).buffer(w/2, cap_style='flat', join_style='round'), p, w) for n, l, p, w in streets]
plazas = [('The Square', 0, SQ), ('Shrine terrace', 1, SHR), ('Castle court', 2, CRT)]
def stair_poly(s, pad=0, ext=0):
    x, y = s['foot']; dx, dy = s['d']; w = s['w']/2+pad; L = s['run']
    a = np.array([x, y]) - np.array([dx, dy])*ext; b = np.array([x, y]) + np.array([dx, dy])*(L+ext); n = np.array([-dy, dx])*w
    return Polygon([a+n, b+n, b-n, a-n])
# the arcade: a columned walk under the edge of level 1, either side of the grand stair
arcades = [[8.4, 25.5], [-25.5, -8.4]]
arc_poly = [sbox(min(a), -7.4, max(a), -2) for a in arcades]
keep = {0: [], 1: [], 2: []}
for n, l, p, *_ in street_poly: keep[l].append(p)
for n, l, p in plazas: keep[l].append(p)
for s in stairs:
    q = stair_poly(s, 0.4, 3.0)
    for l, z in enumerate(Z[:3]):
        if s['z0'] <= z <= s['z1']: keep[l].append(q)
keep[0] += arc_poly
suva = (0, 8.0, 5.5)
# ---- the wall's sections, as in the game today (09_structures.py): gate, sections of ~14 m, a tower on every third joint
t_ = np.linspace(0, 2*math.pi, 4001); ring_ = np.stack([-A*np.cos(t_), B*np.sin(t_)], 1)
arc_ = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(ring_, axis=0).T))]); per = arc_[-1]
s_gate = float(np.interp(1.5*math.pi, t_, arc_)); pt = lambda q: np.array([np.interp(q % per, arc_, ring_[:, 0]), np.interp(q % per, arc_, ring_[:, 1])])
def out_n(q):
    d = pt(q+.5)-pt(q-.5); n = np.array([d[1], -d[0]])/np.hypot(*d); return n if n @ pt(q) > 0 else -n
GH = 10.6; n_seg = int(round((per-2*GH)/14.0)); step = (per-2*GH)/n_seg; segs = []; joints = []
for i in range(n_seg):
    a, b = pt(s_gate+GH+i*step), pt(s_gate+GH+(i+1)*step); d = b-a; n = np.array([d[1], -d[0]])/np.hypot(*d); m = (a+b)/2
    if n @ m < 0: n = -n
    segs.append(dict(i=i, at=m.tolist(), n=n.tolist(), kind='wall'))
    if i < n_seg-1 and i % 3 == 1: joints.append(dict(at=b.tolist(), n=out_n(s_gate+GH+(i+1)*step).tolist()))
can = [q for q in segs if q['i'] % 3 == 0 and 0 < q['i'] < n_seg-1]
for sx in (-1, 1):                                                       # up to the rampart: from the lower town, and from level 1
    for tx, ty in ((62*sx, -52), (87*sx, -4)):
        q = min(can if ty < -20 else segs[1:-1], key=lambda q: math.hypot(q['at'][0]-tx, q['at'][1]-ty)); q['kind'] = 'wall_stair'
        joints = [j for j in joints if math.hypot(j['at'][0]-q['at'][0], j['at'][1]-q['at'][1]) > 9]
        n = np.array(q['n']); tt = np.array([-n[1], n[0]]); m = np.array(q['at'])
        z = Polygon([m+tt*9.5, m-tt*9.5, m-tt*9.5-n*8.4, m+tt*9.5-n*8.4]); keep[0 if ty < -20 else 1].append(z); print('wall stair', [round(v) for v in q['at']])
free = {0: ell(3.4).difference(L1.buffer(0.3)), 1: L1.difference(L2.buffer(0.3)).buffer(-0.9).intersection(ell(9.5)), 2: L2.difference(L3.buffer(2.4)).buffer(-0.9).intersection(ell(6.8))}
# ---- houses: round, in rows along the streets, touching their neighbours; each door on its street
# kind: (radius with its plinth, [the second drum's radius]); `pair` is two drums side by side, `tower` one on another
KIND = {'hut_a': 4.3, 'hut_c': 3.2, 'hut_d': 3.9}
houses, taken, doors = [], {0: [], 1: [], 2: []}, {0: [], 1: [], 2: []}
def try_house(l, c, f, kind, street):
    """c: the middle; f: the way its door looks."""
    r = 5.3 if kind == 'vakama' else KIND[kind]
    P = Point(c).buffer(r, 24); t = np.array([-f[1], f[0]])
    if kind == 'vakama': P = unary_union([P]+[Point(c+t*s*6.0-f*0.6).buffer(3.3, 20) for s in (-1, 1)])
    if not free[l].contains(P): return False
    if any(P.intersection(k).area > 0.05 for k in keep[l]): return False
    if any(P.buffer(-0.25).intersects(k) for k in taken[l]): return False
    d0, d1 = c+f*(r-0.6), c+f*(r+3.0)
    door = Polygon([d0+t*1.3, d0-t*1.3, d1-t*1.3, d1+t*1.3])
    if not free[l].union(unary_union(keep[l])).buffer(0.05).contains(door): return False
    if any(door.intersects(k) for k in taken[l]) or any(P.intersects(o) for o in doors[l]): return False
    taken[l].append(P); doors[l].append(door)
    houses.append(dict(level=l, at=[round(float(v), 3) for v in c], f=[round(float(v), 4) for v in f], kind=kind, r=r, street=street))
    return True
def row(name, l, pts, half, side, kinds, start=0.0, end=0.0, gap=0.55):
    ls = LineString(pts); s = start; last = None
    while s < ls.length-end:
        done = False
        order = [k for k in kinds if k != last]+[last] if last in kinds and R.random() < .75 else R.sample(kinds, len(kinds))
        for kind in order:
            r = KIND[kind]
            if s+r > ls.length-end+1.5: continue
            q = ls.interpolate(min(s+r, ls.length)); e = 0.6
            a, b = np.array(ls.interpolate(max(s+r-e, 0)).coords[0]), np.array(ls.interpolate(min(s+r+e, ls.length)).coords[0])
            t = (b-a)/max(np.hypot(*(b-a)), 1e-6); n = np.array([-t[1], t[0]])*side
            c = np.array(q.coords[0])+n*(half+gap+r)
            if try_house(l, c, -n, kind, name): s += 2*r+0.1; last = kind; done = True; break
        if not done: s += 0.7
assert any(try_house(1, np.array([x, y]), np.array([-0.12, -0.993]), 'vakama', 'East high street') for y in np.arange(13.0, 18.0, 0.25) for x in np.arange(32.0, 40.0, 0.5)), 'Vakama does not fit'
sq = [(27*math.cos(math.radians(t)), -26+17.5*math.sin(math.radians(t))) for t in np.linspace(-168, -106, 24)]
row('The Square', 0, sq, 0.2, -1, ['hut_a', 'hut_d', 'hut_c']); row('The Square', 0, [(-x, y) for x, y in sq], 0.2, 1, ['hut_a', 'hut_d', 'hut_c'])
for o in ['Boulevard', 'lower street', 'high street', 'upper street', 'wall lane', 'ward lane', 'high lane', 'upper lane']:
    for n, l, p, pts, w in street_poly:
        if n.endswith(o):
            for side in (1, -1): row(n, l, pts, w/2, side, (['hut_a', 'hut_c', 'hut_d'], ['hut_a', 'hut_d', 'hut_c'], ['hut_d', 'hut_a', 'hut_c'])[l])
paves = []                                                               # the paving carried to the foot of every stair, and of the ones up the wall
for q in stairs:
    if q['name'] in ('Lane stair', 'Ward stair'):
        f = np.array(q['foot']); paves.append(('to '+q['name'], 0 if q['z0'] == 0 else 1, sbox(f[0]-3.0, f[1]-(3.6 if q['z0'] == 0 else 2.2), f[0]+3.0, f[1]), [], 5.2))
for q in segs:
    if q['kind'] == 'wall_stair':
        n = np.array(q['n']); r = np.array([-n[1], n[0]]); m = np.array(q['at']); up = m[1] > -20
        f = m-n*3.2+r*((-1.4) if up else -7.4)
        g0 = min((LineString(p) for _, l, _, p, _ in street_poly if l == (1 if up else 0)), key=lambda L: L.distance(Point(f)))
        e = np.array(g0.interpolate(g0.project(Point(f))).coords[0]); paves.append(('to the wall stair', 1 if up else 0, LineString([f, e]).buffer(1.5), [], 3.0))
street_poly = street_poly + paves
# the streets' floors: one outline a level and a part of the city (no two lie on one another, nor on the Square's own rings)
ways = []
for part, (x0, x1) in (('west', (-95, -21)), ('middle', (-21, 21)), ('east', (21, 95))):
    for l in range(3):
        q = unary_union([p for _, k, p, *_ in street_poly if k == l]).difference(unary_union([p for _, k, p in plazas if k == l and l == 0]))
        q = q.simplify(0.04).intersection(sbox(x0, -95, x1, 95))
        for g in getattr(q, 'geoms', [q]):
            if g.area > 0.3: ways.append(dict(part=part, level=l, loops=[[[round(x, 3), round(y, 3)] for x, y in r.coords[:-1]] for r in (g.exterior, *g.interiors)]))
# a flight that meets an edge running askew ends where that edge first comes, not at its middle: the terrace's floor hung over
# the top steps of half its width (what is left between the flight's end and the edge is paved: ta_city.py half)
for s_ in stairs:
    if s_['name'] in ('Lane stair', 'Ward stair'):
        F_ = F1 if s_['z0'] == Z[0] else F2
        xs_ = np.linspace(s_['foot'][0]-s_['w']/2-0.7, s_['foot'][0]+s_['w']/2+0.7, 41)
        s_['foot'] = [s_['foot'][0], float(np.interp(xs_, [q[0] for q in F_], [q[1] for q in F_]).min()) - s_['run']]
json.dump(dict(A=A, B=B, F1=F1, F2=F2, Z=Z, levels=[list(p.exterior.coords) for p in levels], stairs=stairs,
     streets=[dict(name=n, level=l, poly=list(p.exterior.coords), pts=pts, w=w) for n, l, p, pts, w in street_poly],
     plazas=[dict(name=n, level=l, poly=list(p.exterior.coords)) for n, l, p in plazas], segs=segs, joints=joints, houses=houses, arcades=arcades, suva=suva, ways=ways), open(OUT, 'w'), separators=(',', ':'))
from collections import Counter
print(len(houses), Counter((h['level'], h['kind']) for h in houses)); print(Counter(h['street'] for h in houses))
if len(sys.argv) < 2: sys.exit()
from PIL import Image, ImageDraw
S = 7; im = Image.new('RGB', (190*S, 160*S), (40, 34, 34)); D = ImageDraw.Draw(im); T = lambda p: [((x+95)*S, (80-y)*S) for x, y in p]
D.polygon(T(ell(0).exterior.coords), fill=(110, 108, 106)); 
for p, c in zip(levels, (140, 170, 200)): D.polygon(T(p.exterior.coords), fill=(c, c, c-4))
for n, l, p, *_ in street_poly: D.polygon(T(p.exterior.coords), fill=(214, 196, 160))
for n, l, p in plazas: D.polygon(T(p.exterior.coords), fill=(224, 208, 172))
for a in arc_poly: D.polygon(T(a.exterior.coords), fill=(150, 170, 190))
for s in stairs: D.polygon(T(stair_poly(s).exterior.coords), fill=(230, 120, 60))
for l in taken:
    for p in taken[l]: D.polygon(T(p.exterior.coords), fill=(90, 82, 80), outline=(20, 20, 20))
    for p in doors[l]: D.polygon(T(p.exterior.coords), outline=(200, 40, 30))
im.save(sys.argv[1])
