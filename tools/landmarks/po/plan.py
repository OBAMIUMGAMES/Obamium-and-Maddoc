"""Po-Koro's new layout (plan frame: X out along the way in, Y north, metres; the Suva's hollow at 0,0). -> plan.json, plan.png"""
import json, math, random
import numpy as np
from shapely.geometry import LineString, Point, Polygon, box as sbox, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity
from po_kinds import KINDS
R = random.Random(41)
# ---- the canyon's floor: where the rock's foot runs, no even ring: bays, noses, two clefts that let the desert's light in
RIM = [(111, -9), (108, -20), (99, -26), (101, -39), (93, -50), (82, -55), (78, -66), (62, -69), (52, -77), (36, -75), (22, -82), (4, -79), (-12, -84), (-30, -78), (-46, -80), (-60, -70), (-74, -69), (-84, -56), (-96, -50),
       (-99, -34), (-109, -22), (-106, -6), (-112, 8), (-103, 20), (-104, 34), (-92, 44), (-90, 58), (-74, 65), (-60, 64), (-52, 76), (-34, 75), (-20, 83), (-2, 78), (14, 82), (30, 74), (44, 78), (60, 69), (74, 70), (84, 58), (97, 52), (99, 38), (108, 27), (106, 14), (111, 9)]
def curve(P, n=6):
    P = np.array(P, float); m = len(P); out = []
    for i in range(m - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, m - 1)]
        for t in np.arange(n) / n: out.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return np.array(out + [P[-1]])
hollow = Polygon(curve(RIM)).buffer(0)
import sys, os
STAGE = sys.argv[1] if len(sys.argv) > 1 else ''; BAYS = json.load(open('bays.json')) if STAGE != 'bays' else []          # bays cut in the cliffs for the great piles
if BAYS: hollow0 = hollow; hollow = unary_union([hollow, *[Polygon(b['foot']).buffer(1.5) for b in BAYS]]).buffer(2.2).buffer(-2.2); hollow = max(getattr(hollow, 'geoms', [hollow]), key=lambda g: g.area); hollow = Polygon(hollow.exterior)
# ---- shelves of rock: (name, height, outline); their fronts wander
SH = dict(south=(3.2, [(-76, -100), (-73, -61), (-62, -57), (-50, -59), (-38, -52), (-22, -54), (-8, -49), (4, -40), (10, -31), (22, -27), (36, -29), (43, -38), (50, -49), (64, -51), (76, -47), (84, -53), (110, -60), (110, -100)]),
          upper=(6.8, [(-52, -100), (-50, -71), (-36, -67), (-20, -70), (-6, -66), (8, -66), (22, -63), (36, -66), (48, -68), (52, -100)]),
          west=(3.0, [(-140, -44), (-92, -43), (-84, -34), (-80, -20), (-85, -8), (-83, 6), (-88, 16), (-84, 26), (-92, 36), (-140, 40)]),
          north=(2.6, [(26, 110), (28, 66), (38, 61), (50, 62), (60, 57), (72, 57), (80, 50), (92, 46), (120, 46), (120, 110)]))
shelf = {k: (z, Polygon(curve(p + p[:1], 5)).buffer(0).intersection(hollow.buffer(6))) for k, (z, p) in SH.items()}
Zs = {'floor': 0.0, **{k: v[0] for k, v in shelf.items()}}
area = {'floor': hollow.difference(unary_union([v[1] for v in shelf.values()])), 'south': shelf['south'][1].difference(shelf['upper'][1]).intersection(hollow), **{k: shelf[k][1].intersection(hollow) for k in ('upper', 'west', 'north')}}
# ---- stairs cut in the rock: from the foot up, their way, width, from and to
RISE, RUN = .30, .46
stairs = []
def stair(name, foot, d, w, a, b):
    n = round((Zs[b] - Zs[a]) / RISE); d = np.array(d, float) / np.hypot(*d); f0 = np.array(foot, float)
    t = next(t for t in np.arange(-6, 14, .1) if all(shelf[b][1].contains(Point(*(f0 + d * t + np.array([-d[1], d[0]]) * o))) for o in (-w / 2, 0, w / 2))); foot = f0 + d * (t + .5 - n * RUN); stairs.append(dict(name=name, foot=list(foot), d=d.tolist(), w=w, z0=Zs[a], z1=Zs[b], n=n, run=n * RUN, a=a, b=b))
stair("Onewa's stair", (15.6, -22.6), (.30, -1), 6.5, 'floor', 'south'); stair('South stair', (-29, -48.2), (.08, -1), 6.5, 'floor', 'south'); stair('East stair', (57, -44.8), (-.05, -1), 6.0, 'floor', 'south')
stair('Upper stair', (-13, -60.2), (-.05, -1), 5.5, 'south', 'upper'); stair('Upper stair east', (30.5, -57.2), (-.05, -1), 5.0, 'south', 'upper'); stair('West stair', (-78.8, -4), (-1, -.05), 6.5, 'floor', 'west'); stair('North stair', (55, 53.6), (.12, 1), 6.0, 'floor', 'north')
def spoly(s, pad=0., ext0=0., ext1=0.):
    f, d = np.array(s['foot']), np.array(s['d']); n = np.array([-d[1], d[0]]) * (s['w'] / 2 + pad); a, b = f - d * ext0, f + d * (s['run'] + ext1); return Polygon([a + n, b + n, b - n, a - n])
# ---- open places
SUVA = (0., 0.); PLAZA = Point(0, 0).buffer(15.5); FC, FH, FT, TR, TD = (-41., 39.), 15., 6, .5, 1.05; FO = FH + FT * TD; FIELD = sbox(FC[0] - FO, FC[1] - FO, FC[0] + FO, FC[1] + FO)
STREETS = [('Main street', 'floor', [(116, 0), (98, 0), (82, 2.5), (64, 3), (46, 0), (30, -1.5), (14, 0)], 9.), ('Carvers street', 'floor', [(-14, -1), (-32, -6), (-52, -5), (-68, -3), (-79, -4)], 7.5), ('Field way', 'floor', [(-8, 12), (-13, 22), (-14, 34), (-10, 48), (0, 60)], 6.5),
           ('South street', 'floor', [(-10, -12), (-22, -28), (-29, -46)], 6.5), ('Under the shelf', 'floor', [(-29, -44), (-46, -46), (-62, -45), (-74, -34), (-73, -16), (-71, -4)], 6.), ("Onewa's way", 'floor', [(8, -11), (15, -21)], 6.), ('East lane', 'floor', [(30, -5), (46, -26), (57, -42), (74, -38), (90, -26), (95, -2)], 6.),
           ('North lane', 'floor', [(8, 13), (18, 26), (22, 42), (36, 50), (55, 50), (74, 44), (90, 26), (94, 3)], 6.), ('Potters lane', 'floor', [(0, 60), (14, 64), (24, 54), (24, 44)], 5.5), ('Huki way', 'floor', [(-66, -2), (-70, 16), (-71, 34), (-74, 50)], 6.),
           ('Shelf street', 'south', [(-68, -64), (-50, -62), (-29, -56.5), (-10, -54.5), (3, -47), (9, -37), (22, -32), (34, -34), (43, -45), (55, -55), (66, -56), (80, -54)], 4.5), ('Upper street', 'upper', [(-44, -72), (-24, -73), (-13, -70), (6, -69.5), (26, -67), (42, -70)], 4.), ('West street', 'west', [(-90, -38), (-85, -20), (-88, -4), (-90, 14), (-88, 25)], 4.5), ('North street', 'north', [(32, 66.5), (56, 61.5), (68, 60.5), (86, 51.5)], 4.5)]
line = {n: curve(p, 6) for n, _, p, _ in STREETS}
MARKET = Polygon([(29, -21), (42, -28), (62, -30), (82, -25), (92, -9), (92, 10), (84, 27), (66, 32), (46, 30), (29, 21)]).buffer(2)
QUARRY_OUT = None
# ---- the houses
foot = {k: json.load(open(f'p/hut_{k}.json')) for k in KINDS}; taken = []; doors = []; houses = []
def shape(k, at, a):
    c, s = math.cos(a), math.sin(a); T = lambda g: affinity.affine_transform(g, [c, -s, s, c, at[0], at[1]]); F = T(Polygon(foot[k]['foot']).buffer(0)); D = []
    for x, y, dx, dy, w, _ in foot[k]['doors']: D.append((T(LineString([(x + dx * .1, y + dy * .1), (x + dx * 2.8, y + dy * 2.8)]).buffer(w / 2 + .35, cap_style='flat')), (c * dx - s * dy, s * dx + c * dy)))
    return F, D
way = {l: unary_union([LineString(line[n]).buffer(w / 2, join_style='round') for n, ll, p, w in STREETS if ll == l]) for l in area}
way['floor'] = unary_union([way['floor'], PLAZA, FIELD.buffer(1.6), MARKET]); 
for s in stairs:
    for l in (s['a'], s['b']): way[l] = way[l].union(spoly(s, 1.0, 3.5 if l == s['a'] else 0, 3.5 if l == s['b'] else 0))
inside = {l: area[l].buffer(-.4 if l == 'floor' else -.7) for l in area}
RING = hollow.exterior
import shapely
LIM = {l: area[l].buffer(-.4 if l == 'floor' else -.8) for l in area}; IN = {l: area[l].buffer(-.2) for l in area}; NEAR = {l: way[l].buffer(5.) for l in area}; ROCK = hollow.buffer(20).difference(hollow); ABOVE = {'floor': ('south', 'west', 'north'), 'south': ('upper',)}
BACK = {l: unary_union([ROCK.intersection(hollow.buffer(3.0)), *[area[m] for m in ABOVE.get(l, ())]]).buffer(.3) for l in area}; OVER = {l: unary_union([way[m] for m in ABOVE.get(l, ())] or [Point(999, 999)]) for l in area}
for g in (*LIM.values(), *IN.values(), *NEAR.values(), *BACK.values(), *way.values(), *OVER.values()): shapely.prepare(g)
OCC = {}
def rock_near(l):
    if STAGE == 'stub': return np.full((1200, 1040), 9.)
    """Where the living rock really stands beside this level (from the cliffs' own mesh, gate and stairs with it)."""
    if l in OCC: return OCC[l]
    from scipy import ndimage as ndi
    r = np.random.default_rng(1); T = []
    for n, at in [('cliffs', None), ('gate', None), ('gate_head', None)]: d = np.load(f'p/{n}.npz'); T += [d[k].reshape(-1, 3, 3) for k in d.files if k.endswith('|p')]
    for i, s in enumerate(stairs): d = np.load(f'p/stair_{i}.npz'); a = math.atan2(-s['d'][0], s['d'][1]); c, q = math.cos(a), math.sin(a); T += [d[k].reshape(-1, 3, 3) @ np.array([[c, q, 0], [-q, c, 0], [0, 0, 1]]) + np.array([*s['foot'], s['z0']]) for k in d.files if k.endswith('|p')]
    T = np.concatenate(T).astype(float); z0 = Zs[l]; T = T[(T[:, :, 2].max(1) > z0 + .5) & (T[:, :, 2].min(1) < z0 + 6.5)]; ar = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2; T = np.repeat(T, np.ceil(ar / .05).astype(int).clip(1, 600), 0); w = r.dirichlet((1, 1, 1), len(T)); Q = (T * w[:, :, None]).sum(1); Q = Q[(Q[:, 2] > z0 + .5) & (Q[:, 2] < z0 + 6.5)]; ij = np.round((Q[:, :2] + [150, 130]) / .25).astype(int); S_ = np.ones((1200, 1040), bool); ok = (ij >= 0).all(1) & (ij < S_.shape).all(1); S_[tuple(ij[ok].T)] = False; OCC[l] = ndi.distance_transform_edt(S_) * .25; return OCC[l]
def gate_foot():
    from scipy import ndimage as ndi
    d = np.load('p/gate.npz'); T = np.concatenate([d[k].reshape(-1, 3, 3) for k in d.files if k.endswith('|p')]).astype(float); T = T[(T[:, :, 2].min(1) < 7)]; r = np.random.default_rng(1); T = np.repeat(T, 60, 0); w = r.dirichlet((1, 1, 1), len(T)); Q = (T * w[:, :, None]).sum(1); Q = Q[(Q[:, 2] > -1) & (Q[:, 2] < 7)]; ij = np.round((Q[:, :2] + [150, 130]) / .5).astype(int); S_ = np.zeros((700, 520), bool); S_[tuple(ij.T)] = True; S_ = ndi.binary_fill_holes(ndi.binary_closing(S_, iterations=2)); i, j = np.nonzero(S_); return unary_union([sbox(a * .5 - 150.3, b * .5 - 130.3, a * .5 - 149.7, b * .5 - 129.7) for a, b in zip(i, j)]).simplify(.2)
GATE = gate_foot(); print('gate rock', [round(v, 1) for v in GATE.bounds]); shapely.prepare(GATE)
def rock_gap(F, l): c = np.array(shapely.segmentize(F.exterior, .5).coords); ij = np.round((c + [150, 130]) / .25).astype(int).clip(0, [1199, 1039]); return rock_near(l)[tuple(ij.T)].min()
def tryit(k, at, a, l, clear=.7, name=None):
    F, D = shape(k, at, a)
    if F.intersects(way[l]) or F.intersects(OVER[l]): return False
    if not IN[l].contains(F) or GATE.distance(F) < 1. or rock_gap(F, l) < .8: return False
    if min((F.distance(t) for t in taken), default=9) < clear or any(F.intersects(d) for d in doors): return False
    for d, n in D:
        if not IN[l].contains(d) or not NEAR[l].intersects(d) or any(d.intersects(t) for t in taken): return False
    taken.append(F); doors.extend(d for d, _ in D); houses.append(dict(kind=k, at=[round(float(v), 3) for v in at], a=round(float(a), 4), z=Zs[l], level=l, **({'name': name} if name else {}))); return True
# those with names: Onewa on the nose of rock over the plaza, to the left of who comes in; Huki on the far side of the Koli field
assert any(tryit('onewa', (x, y), math.radians(t), 'south', name='Onewa') for y in np.arange(-41, -47, -.5) for x in np.arange(20, 30, .5) for t in (20, 10, 0, 30)), 'Onewa'
assert any(tryit('pair', (x, y), math.radians(t), 'floor', name='Huki') for x in np.arange(-79, -90, -.5) for y in np.arange(38, 50, 1.) for t in (-90, -80, -100, -70)), 'Huki'
if STAGE == 'bays':
    out = []; BIG = hollow.buffer(15); SHL = {l: unary_union([shelf[m][1] for m in shelf if m != l and Zs[m] > Zs[l]] or [Point(999, 999)]) for l in area}
    SPOTS = [('pile', -70, -66, 'floor'), ('pile2', -64, 64, 'floor'), ('pile', 94, -40, 'floor'), ('pile2', 2, 76, 'floor'), ('pile', -34, 78, 'floor'), ('pile', 100, 36, 'floor'), ('pile2', -70, -76, 'south'), ('pile2', 70, -66, 'south'), ('pile', -98, -30, 'west'), ('pile2', -100, 14, 'west'), ('pile', -22, -82, 'upper'), ('pile2', 24, -80, 'upper'), ('pile', 46, 72, 'north'), ('five2', 78, 66, 'north'), ('five', -96, 40, 'floor'), ('five', 28, 74, 'floor')]
    for k, x, y, l in SPOTS:
        best = None
        for d_ in np.arange(0, 13, 1.5):
            for e in range(1 if d_ == 0 else 12):
                at = (x + d_ * math.cos(e * .5236), y + d_ * math.sin(e * .5236)); w = min((LineString(line[nn]) for nn, ll, *_ in STREETS if ll == l), key=lambda q: q.distance(Point(*at))); c = np.array(w.interpolate(w.project(Point(*at))).coords[0]) - at; a0 = math.atan2(c[1], c[0]) - math.pi / 2
                for t in (0, .25, -.25, .5, -.5):
                    F, D = shape(k, at, a0 + t); o = F.difference(area[l].buffer(-.4))
                    if o.area > .55 * F.area or not BIG.contains(F) or GATE.distance(F) < 2.5 or F.buffer(1.6).intersects(SHL[l]) or F.intersects(way[l]) or min((F.distance(q) for q in taken), default=9) < 1.2 or any(F.intersects(d) for d in doors): continue
                    if any(not IN[l].contains(d) or not NEAR[l].intersects(d) or any(d.intersects(q) for q in taken) for d, _ in D[:1]) or sum(IN[l].contains(d) for d, _ in D) < len(D) - 1: continue
                    s = d_ + abs(o.area / F.area - .3) * 12 + abs(t); best = min(best or (99,), (s, at, a0 + t), key=lambda q: q[0])
            if best and best[0] < d_ - 2: break
        if not best: print('no room', k, x, y, l); continue
        F, D = shape(k, best[1], best[2]); taken.append(F); doors.extend(d for d, _ in D); out.append(dict(kind=k, at=[float(v) for v in best[1]], a=float(best[2]), level=l, foot=[list(q) for q in F.exterior.coords[:-1]])); print(k, l, np.round(best[1], 1), round(best[0], 1))
    json.dump(out, open('bays.json', 'w')); os.execv(sys.executable, [sys.executable, '-W', 'ignore', 'plan.py', 'stub'])
for b in BAYS: F, D = shape(b['kind'], b['at'], b['a']); taken.append(F); doors.extend(d for d, _ in D); houses.append(dict(kind=b['kind'], at=[round(v, 3) for v in b['at']], a=round(b['a'], 4), z=Zs[b['level']], level=b['level']))
if STAGE == 'stub': fill_ = 0
reserve = []
pens = [dict(at=[66., 37.4], a=-.12)] ; wells = [[26., 14.5], [16., 48.], [-31., -13.]]; carv = dict(at=[-46., -16.5], a=0.)
yard = [(-46, -17, 9.5)]
taken += [Point(*w).buffer(2.4) for w in wells] + [affinity.rotate(sbox(p['at'][0] - 6.4, p['at'][1] - 4.4, p['at'][0] + 6.4, p['at'][1] + 4.4), math.degrees(p['a'])) for p in pens] + [sbox(-61, -25.5, -36, -11.5)]
W = dict(pile=6, five=5, four=4, row=4, three=3.4, pair=2.6, tall=1.6, one=1.5, small=1.1, low=.8)
def fill(l, kinds, tries, toward=None, near=None):
    """Clusters where they fit, each turned so that a door meets a street; the big ones against the rock."""
    x0, y0, x1, y1 = area[l].bounds; n = 0
    for _ in range(tries):
        k = R.choice(kinds); q = np.array([R.uniform(x0, x1), R.uniform(y0, y1)])
        if not area[l].contains(Point(*q)): continue
        dr = RING.distance(Point(*q))
        if near and dr > near: continue
        w = min(((LineString(line[nn]).distance(Point(*q)), nn) for nn, ll, *_ in STREETS if ll == l), default=None); L = LineString(line[w[1]]); c = np.array(L.interpolate(L.project(Point(*q))).coords[0]); d = c - q
        a = math.atan2(d[1], d[0]) - math.pi / 2 + R.uniform(-.35, .35)
        # let it slide back from the street as far as the rock allows, or up to the street
        u = d / max(np.hypot(*d), 1e-6)
        for s in (R.uniform(-1, 1), 1.5, -2.):
            if tryit(k, q + u * s, a, l): n += 1; break
    return n
# ---- the market: stalls either side of the main street, following its bend, and a back row; open shells at its edge
S = LineString(line['Main street']); stalls = []; shells = []
GOODS = ['kohlii', 'stones', 'pots', 'fruit', 'masks', 'cloth', 'tools', 'spice', 'rope', 'stones', 'kohlii', 'fruit']; KS = 'abcdefgh'
def along(s, o): p, q = np.array(S.interpolate(s).coords[0]), np.array(S.interpolate(s + .5).coords[0]); t = (q - p) / np.hypot(*(q - p)); n = np.array([-t[1], t[0]]); return p + n * o, n
i = 0; hard = [LineString(line[n]).buffer(w / 2 - .6) for n, l, _, w in STREETS if l == 'floor' and n != 'Main street']; STALLS = MARKET.buffer(1.0)
for o, face, s0 in ((8.8, 1, 26), (-8.8, 1, 26), (14.4, -1, 28), (-14.4, -1, 28), (24.2, 1, 27), (-24.2, 1, 27)):
    s = s0 - .7
    while s < 90:
        s += .7
        q, n = along(s, o + R.uniform(-.25, .25)); f = -n * np.sign(o) * face; a = math.atan2(-f[0], f[1]) + R.uniform(-.07, .07); f = np.array([-math.sin(a), math.cos(a)]); sh = affinity.translate(affinity.rotate(sbox(-3.2, -2.6, 3.2, 2.6), math.degrees(a), origin=(0, 0)), *q); front = affinity.translate(affinity.rotate(sbox(-2.4, 2.9, 2.4, 6.2), math.degrees(a), origin=(0, 0)), *q)
        if not STALLS.contains(sh) or any(sh.intersects(t) for t in taken) or any(sh.intersects(d) for d in doors) or any(sh.intersects(h) for h in hard) or any(front.intersects(t) for t in taken) or GATE.distance(sh) < 1. or rock_gap(sh, 'floor') < .6: continue
        stalls.append(dict(at=q.round(3).tolist(), f=f.round(4).tolist(), kind='mstall_' + KS[(i * 3 + i // 8) % 8], goods='goods_' + GOODS[i * 5 % 12 if i else 0])); taken.append(sh); i += 1; s += R.uniform(6.0, 6.5)
masts = []; canopies = []
for i, s in enumerate((41, 56, 71)):
    q, n = along(s, 0); a = math.atan2(-n[0], n[1]); c, d = math.cos(a), math.sin(a); canopies.append(dict(at=q.round(3).tolist(), a=round(a, 4), kind='sail_' + 'abc'[i]))
    for x, y in ((-5.6, -5.3), (5.6, -5.3), (5.6, 5.3), (-5.6, 5.3)): masts.append([round(float(q[0] + c * x - d * y), 3), round(float(q[1] + d * x + c * y), 3)])
L5 = ('floor', 'south', 'upper', 'west', 'north')
PL = ['pile', 'pile2']; F5 = ['five', 'five2']; F4 = ['four', 'four2']; RW = ['row', 'row2']; T3 = ['three', 'three2']; P2 = ['pair', 'pair2']; O1 = ['one', 'one2']
for l, ks, t, nr in () if STAGE == 'stub' else (('floor', PL, 4000, 26), ('south', PL + F5, 4000, None), ('west', PL + F5, 3000, None), ('upper', F5 + F4, 3000, None), ('floor', PL + F5 + F4, 4000, 36), ('south', F5 + F4 + RW, 4000, None), ('north', F5 + F4 + RW, 3000, None), ('west', F4 + RW + T3, 3000, None),
                     ('floor', F5 + F4 + RW, 4000, None), *[(l, T3 + RW, 2500, None) for l in L5], *[(l, P2 + T3, 2500, None) for l in L5], *[(l, ['tall'] + O1, 900, None) for l in L5], *[(l, O1 + ['small', 'low'], 1500, None) for l in L5]): fill(l, ks, t, near=nr)
# the great cloths, once the houses stand: one run of three down the street, each two neighbours on one pair of masts, every mast in the
# gap between two stalls (none before a counter, none in the street)
def cloths(stalls):
    row = [sorted((t for t in stalls[:15] if (t['at'][1] > 3) == n), key=lambda t: -t['at'][0]) for n in (False, True)]; masts = []; out = []
    def gap(r, i):
        a, f = np.array(r[i]['at']), np.array(r[i]['f'])
        if i + 1 < len(r): b, g = np.array(r[i + 1]['at']), np.array(r[i + 1]['f'])
        else: b, g = a + 7.2 * (lambda t: t * -np.sign(t[0]))(np.array([f[1], -f[0]])), f
        return ((a + b) / 2 - (f + g) / 2 * .6).round(3).tolist()
    pairs = [(gap(row[0], i), gap(row[1], j)) for i, j in ((0, 0), (2, 2), (4, 4), (6, 6))]; masts = [q for p in pairs for q in p]
    for (a, b), (c, d), k in zip(pairs, pairs[1:], 'abc'):
        Q = np.array([c, a, b, d]); m = Q.mean(0); t = (Q[1] + Q[2] - Q[0] - Q[3]) / 2; w = math.atan2(t[1], t[0]); R = np.array([[math.cos(w), math.sin(w)], [-math.sin(w), math.cos(w)]])
        out.append(dict(at=m.round(3).tolist(), a=round(w, 4), kind='sail_' + k, quad=((Q - m) @ R.T).round(3).tolist()))
    return masts, out
masts, canopies = cloths(stalls)
loops = lambda g: [[[[round(x, 2), round(y, 2)] for x, y in r.coords[:-1]] for r in (q.exterior, *q.interiors)] for q in getattr(g, 'geoms', [g]) if getattr(q, 'area', 0) > .5]
def worn(g, k=.55):
    from shapely.ops import transform
    def f(xs, ys):
        o = [(x + k * math.sin(x * .63 + 1.9 * math.sin(y * .31)) * math.cos(y * .47), y + k * math.sin(y * .71 + 1.7 * math.sin(x * .27)) * math.cos(x * .39) + .22 * math.sin(x * 2.9 + 2 * math.sin(y * 1.1))) for x, y in zip(xs, ys)]; return tuple(zip(*o))
    return transform(f, g.simplify(.05).segmentize(.8)).buffer(0)
ways = []
for l in area:
    g = unary_union([LineString(line[n]).buffer(w / 2 - .5, join_style='round') for n, ll, p, w in STREETS if ll == l] + [spoly(s, -.3, 1.5 if l == s['a'] else -1, 1.5 if l == s['b'] else -s['run'] - .0) for s in stairs if l in (s['a'], s['b'])])
    if l == 'floor': g = unary_union([g, Point(0, 0).buffer(14.6), MARKET.buffer(-4.), LineString([(-66, -3), (-62, -13)]).buffer(3)]).difference(FIELD.buffer(.8)).difference(Point(0, 0).buffer(8.4))
    lim = unary_union([area[l].buffer(-1.5)] + [spoly(s, .2, 1.5 if l == s['a'] else -1, 1.5 if l == s['b'] else -s['run']) for s in stairs if l in (s['a'], s['b'])]).intersection(area[l]) if l != 'floor' else area[l].buffer(-.6).union(sbox(100, -4.6, 118, 4.6))
    for q in loops(worn(g).intersection(lim)): ways.append(dict(z=Zs[l], level=l, loops=q))
plan = dict(rim=np.round(curve(RIM), 2).tolist(), hollow=loops(hollow)[0], shelves={k: dict(z=v[0], loops=loops(v[1])) for k, v in shelf.items()}, stairs=stairs, houses=houses, doors=[loops(d)[0][0] for d in doors], streets=[dict(name=n, level=l, pts=line[n].round(2).tolist(), w=w) for n, l, p, w in STREETS], ways=ways, field=dict(c=FC, h=FH, tiers=FT, rise=TR, depth=TD), stalls=stalls, shells=shells, masts=masts, canopies=canopies, pens=pens, wells=wells, carvings=carv, taken=[loops(t)[0][0] for t in taken], Z=Zs)
json.dump(plan, open('plan.json', 'w'))
from collections import Counter
nd = sum(len(KINDS[h['kind']]) for h in houses); print(round(sum(Polygon(foot[h['kind']]['foot']).area for h in houses)), 'm2;', len(houses), 'clusters', nd, 'domes', Counter(h['kind'] for h in houses), Counter(h['level'] for h in houses), len(stalls), 'stalls', len(shells), 'shells')
from PIL import Image, ImageDraw
K = 6; im = Image.new('RGB', (250 * K, 190 * K), (190, 110, 75)); D = ImageDraw.Draw(im); T = lambda p: [((x + 128) * K, (96 - y) * K) for x, y in p]
def poly(g, **k):
    for q in getattr(g, 'geoms', [g]):
        if hasattr(q, 'exterior'): D.polygon(T(q.exterior.coords), **k)
poly(hollow, fill=(244, 214, 140))
for k, c in (('south', (232, 190, 120)), ('upper', (222, 170, 104)), ('west', (232, 190, 120)), ('north', (232, 190, 120))): poly(area[k], fill=c, outline=(150, 80, 40))
for w in ways:
    poly(Polygon(w['loops'][0], w['loops'][1:]), fill=(214, 172, 112)); [D.polygon(T(r), fill=(244, 214, 140)) for r in w['loops'][1:]]
poly(Point(0, 0).buffer(8.4), fill=(250, 225, 160)); poly(FIELD, fill=(200, 150, 100)); poly(sbox(FC[0] - FH, FC[1] - FH, FC[0] + FH, FC[1] + FH), fill=(240, 214, 150))
for s in stairs: poly(spoly(s), fill=(240, 120, 60))
for h in houses: poly(shape(h['kind'], h['at'], h['a'])[0], fill=(180, 110, 40) if 'name' not in h else (200, 60, 40), outline=(60, 30, 10))
for d in doors: poly(d, outline=(250, 60, 40))
for q in stalls: f = q['f']; poly(affinity.rotate(sbox(q['at'][0] - 3.3, q['at'][1] - 2.7, q['at'][0] + 3.3, q['at'][1] + 2.7), math.degrees(math.atan2(-f[0], f[1]))), fill=(40, 90, 170))
for w in wells: poly(Point(*w).buffer(1.6), fill=(30, 130, 160))
for p in pens: poly(affinity.rotate(sbox(p['at'][0] - 6, p['at'][1] - 4, p['at'][0] + 6, p['at'][1] + 4), math.degrees(p['a'])), outline=(60, 120, 40))
poly(sbox(-61, -25.5, -36, -11.5), outline=(20, 20, 20)); im.save('plan.png')
