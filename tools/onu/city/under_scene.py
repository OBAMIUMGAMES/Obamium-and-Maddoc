"""Where things stand outside the city: tunnels, caverns, the mine, the signs. -> plan_cave.json, plan_world.json"""
import json, math, random, glob, os
import numpy as np
from scipy import ndimage as ndi
import under_plan as U, onu_plan as L
rn = random.Random(12); put = []; taken = []; TAU = 2 * math.pi
SH = []
for f in ['shade.npz'] + [f'shade_{r}.npz' for r in U.BOX]: q = np.load(f); SH.append((q['S'].astype(np.float32), np.array(q['lo'], float), float(q['h'])))
def air(p):
    """Metres of air round points (less than 0: rock)."""
    p = np.atleast_2d(np.asarray(p, float)); o = np.full(len(p), -9.)
    for S, lo, h in SH:
        i = (p - lo) / h; m = ((i > .5) & (i < np.array(S.shape) - 1.5)).all(1)
        if m.any(): o[m] = np.maximum(o[m], ndi.map_coordinates(S, i[m].T, order=1))
    return o
GR = [(np.load(f'gr_{r}.npz'), U.BOX[r]) for r in U.BOX]; GR = [(q['g'], float(q['x0']), float(q['y0']), b) for q, b in GR]
def gz(x, y):
    if -86.5 < x < 84.5 and -102.5 < y < 68.5: return float(L.ground(x, y))
    for g, a, b, (l, h, _) in GR:
        if l[0] <= x <= h[0] and l[1] <= y <= h[1]: u, v = (x - a) * 2, (y - b) * 2; i, j = int(u), int(v); u -= i; v -= j; return float((g[i, j] * (1 - u) + g[i + 1, j] * u) * (1 - v) + (g[i, j + 1] * (1 - u) + g[i + 1, j + 1] * u) * v)
    return float(U.ground(x, y))
def low(x, y, r): t = np.arange(8) * TAU / 8; return min(gz(x, y), float(np.min([gz(x + r * math.cos(a), y + r * math.sin(a)) for a in t])))
def free(x, y, r): return all(math.hypot(x - a, y - b) > r + c for a, b, c in taken) and all(math.hypot(x - a, y - b) > r + c * 1.7 for a, b, c in U.COLUMNS)
def room(x, y, r, h=1.5):
    z = gz(x, y); t = np.arange(8) * TAU / 8; return (air(np.c_[x + r * np.cos(t), y + r * np.sin(t), np.full(8, z + h)]) > .1).all()
def dry(x, y, r): return all(math.hypot(x - c[0], y - c[1]) > q + r + .3 for c, q, _, _ in U.POOLS.values()) and float(L.line(np.array(x), np.array(y), U.STREAM)) > 1.9 + r
def add(n, x, y, a=0., k=1., z=None, r=0., dz=0.):
    z = gz(x, y) if z is None else z
    if r: taken.append((x, y, r))
    put.append([n, round(float(x), 3), round(float(y), 3), round(z + dz, 3), round(a, 4), round(k, 3)])
def try_(n, x, y, r, a=0., k=1., foot=None, h=1.2, dz=-.02):
    if free(x, y, r) and dry(x, y, r) and room(x, y, r * .8, h): add(n, x, y, a, k, low(x, y, (foot or r) * .7), r, dz); return True
    return False
def walk(P, step, start=0.):
    """Points along a way: (x, y), its direction, metres from its start."""
    P = np.array(P)[:, :2]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    for s in np.arange(start, l[-1], step): i = min(np.searchsorted(l, s, 'right') - 1, len(P) - 2); d = (P[i + 1] - P[i]) / (l[i + 1] - l[i]); yield P[i] + d * (s - l[i]), d, s
face = lambda d: math.atan2(-d[0], d[1])                                   # a thing whose front looks back at whoever comes along d
inrooms = lambda x, y: min(float(U.oval(np.array(x), np.array(y), c, r)) for c, r, _ in U.ROOMS.values())
def by_wall(p, d, side, want, r, h=1.2):
    """As near the wall as `r` allows, on that side of the way."""
    n = np.array([-d[1], d[0]]) * side; best = None
    for o in np.arange(1.8, 8.5, .3):
        q = p + n * o
        if room(*q, r, h): best = q
        else: break
    return None if best is None or np.linalg.norm(best - p) < want else best
for r in U.BOX:
    for f in sorted(glob.glob(f'p/cave_{r}_*.npz')): put.append([os.path.basename(f)[:-4], 0, 0, 0, 0, 1])
for n in ('cavewater', 'cavelava', 'starsky'): put.append([n, 0, 0, 0, 0, 1])
# the ways out: an arch at each, and the signs at each parting
for k, (w, to) in U.MOUTHS.items():
    n = k; P = np.array(U.WAYS[n][0])[:, :2]; d = P[-1] - P[-2]; d /= np.linalg.norm(d); at = P[-1] - d * (U.MOUTH_IN + 2.5); add('gate1', *at, face(d), z=gz(*at) - .05); taken.append((*at, 5.5))
    for s in (-1, 1): q = at - d * 4.2 + np.array([-d[1], d[0]]) * s * 3.5; add('lamp', *q, rn.uniform(0, 6), r=.4)
PL = json.load(open('plan.json'))['put']; BIG = dict(lamp=.5, banner0=1.2, banner1=1.2, banner2=1.2, garland=.6, bench=1.6, crates=1.2, pots=1.2, cart=1.4, mapstone=2.2)
def city_free(x, y, r):
    return all(math.hypot(x - q[1], y - q[2]) > r + (BIG.get(q[0], 5.2 if q[0].startswith('hut') else 3.2 if q[0].startswith('mstall') else .5 if q[0].startswith(('gravel', 'cluster')) else 1.2)) for q in PL if q[0] not in ('dais', 'ringwater', 'suva', 'hall', 'water') and not q[0].startswith(('hall_', 'gate', 'garland')) or q[0] == 'garland' and min(abs(x - q[1] - 5.2 * s * math.cos(q[4])) + abs(y - q[2] - 5.2 * s * math.sin(q[4])) for s in (-1, 1)) < 1.5)
def signpost(n, at, d, r=2.1, back=(5, 13), city=False, side=0):
    """Beside the way, facing whoever comes, not on it."""
    d = np.array(d, float); d /= np.linalg.norm(d); m = np.array([-d[1], d[0]]); best = None
    for b in np.arange(*back, .8):
        for s in ((-1, 1) if not side else (side,)):
            for o in np.arange(3.4 if n in ('nest', 'shut') else 5.0, 9.6, .5):
                q = np.array(at) - d * b + m * s * o; t = np.linspace(-1.9, 1.9, 7); L_ = q + m * t[:, None]; z = np.array([gz(*w) for w in L_])
                if np.ptp(z) > .5 or not (air(np.c_[L_, z + 1.4]) > .5).all() or not (air(np.c_[L_ - d * 2, z + 1.4]) > .3).all(): continue
                if city and not (city_free(*q, r) and all(city_free(*w, .3) for w in L_)) or not city and not (free(*q, r) and dry(*q, r)): continue
                c = b * .5 + o - s * .4
                if best is None or c < best[0]: best = (c, q, s, z.min())
    if best is None: print('! no place for sign', n); return
    _, q, s, z = best; add('sign_' + n, *q, face(d) + s * .34, z=z - .05, r=r)
for n, at, d in (('po', (0, 53.5), (0, 1)), ('west', (-68.8, 4.95), (-1, .105)), ('ta', (70.4, 7.5), (1, .055)), ('mine', (62., -48.9), (17, -15.4)), ('le', (5.05, -94.2), (.17, -1))): signpost(n, at, d, city=True)
def start(n, i=2): P = np.array(U.WAYS[n][0])[:, :2]; return P[i], P[i] - P[i - 1]
for n, w, i, b in (('po2', 'po', 2, (4, 14)), ('ko2', 'ko', 2, (3, 14)), ('pn2', 'pn', 2, (3, 14)), ('ta2', 'ta', 3, (0, 12)), ('ls2', 'lightstone', 2, (0, 9)), ('nest', 'nest', 3, (-4, 12)), ('rahi', 'warrenway', 3, (0, 14)), ('rahi', 'grottoway', 3, (0, 14)), ('rahi', 'drownedway', 3, (0, 14)), ('rahi', 'cinderway', 3, (0, 14)), ('shut', 'deade', 6, (0, 20))):
    at, d = start(w, i); m0 = len(put)
    signpost(n, at, d, r=1.5 if n == 'nest' else 1.9 if n in ('rahi', 'shut') else 2.1, back=b)
# ------------------------------------------------------------------ the park
c, r = U.POOLS['park'][:2]; n = 0; add('garland', 0, 90.5, z=gz(0, 90.5)); taken += [(5.2, 90.5, 1.), (-5.2, 90.5, 1.)]
for P, w in U.PATHS[:2]:
    for p, d, s in walk(P, 8.5, 5):
        for sd in (-1, 1): q = p + np.array([-d[1], d[0]]) * sd * 4.4; n += try_(f'pillar{n % 2}', *q, 1.2, rn.uniform(0, 6))
for x, y in ((-24, 95), (22, 88), (-22, 111), (24, 112), (-9, 82), (9, 81)): n += try_(f'pillar{n % 2}', x, y, 1.2)
print('pillars', n)
for x, y, a in ((-5.8, 94, 2.2), (-5.5, 106, -2.2), (9, 108, -.9), (-15, 99, -1.57), (17, 93, .6)): try_('bench', x, y, 1.5, a)
for i, (x, y) in enumerate(((-18, 93), (-20, 105), (19, 88), (10, 86), (-12, 88), (17, 111))): try_(f'mush{i % 2}', x, y, 2.6, rn.uniform(0, 6), .8, foot=2.6)

# ------------------------------------------------------------------ the Ussalry
(cx, cy), (rx, ry), tw = U.TRACK; NK = 116
for off in (-tw / 2 - .1, tw / 2 + .1):
    for k in range(NK if off > 0 else 92):
        a = TAU * k / (NK if off > 0 else 92); x, y = cx + (rx + off) * math.cos(a), cy + (ry + off) * math.sin(a)
        if any(float(U.way(np.array(x), np.array(y), U.WAYS[w][0])[0]) < 3.2 for w in ('west', 'ko', 'pn')) or not room(x, y, .5): continue
        add('kerb', x, y, math.atan2(ry * math.cos(a), -rx * math.sin(a)) + rn.uniform(-.1, .1), rn.uniform(.85, 1.1), dz=-.1)
taken.append((cx, cy + 0, .1)); add('garland', cx, cy - ry, math.pi / 2, .62, z=gz(cx, cy - ry))
for j in (0, 1):
    for i in range(4): add('bench', cx - 7.5 + i * 5, cy + 2.2 + j * 2.4, 0, 1., dz=.0 + .0, r=1.5)
for i, x in enumerate((-9, 0, 9)): add(f'banner{i}', cx + x, cy + 7.0, rn.uniform(-.2, .2), r=.4)
SX, SY, SA = -118., 33.5, math.pi
for y in np.arange(27, 38, .5):
    t = np.linspace(-9, 9, 7)
    if (air(np.c_[SX + t, np.full(7, y + 5.4), np.full(7, 3.)]) > .2).all(): SY = y
print('stable at', SY); add('stable', SX, SY, 0., z=low(SX, SY + 3, 5) + .0, r=0); taken += [(SX + t, SY + 3, 4.6) for t in (-6, 0, 6)] + [(SX + t, SY - 3, 1.) for t in (-6, 0, 6)]; [add('stallamp', SX + u, SY, 0, z=low(SX, SY + 3, 5) + 4.24) for u in (-5.4, 0, 5.4)]
for n, x, y in (('saddles', -106, 28), ('crates', -103.5, 24), ('crates', -132, 30), ('pots', -102, 22), ('hearth', -98, -5), ('table', -100.5, -2)): try_(n, x, y, 1.5, rn.uniform(0, 6))
for a in np.arange(5) * TAU / 5 + .6: try_('lamp', cx + (rx - 7) * math.cos(a), cy + (ry - 6) * math.sin(a), .4)
for a in np.arange(12) * TAU / 12 + .2: x, y = cx + (rx + 5) * math.cos(a), cy + (ry + 5) * math.sin(a); try_('lamp', x, y, .4)
# ------------------------------------------------------------------ the chasm's bridge
for s in (-1, 1):
    for i in range(4): add('parapet', -146.5 + s * 3.0, -39 - 6.6 + i * 4.4, math.pi / 2, z=gz(-146.5, -39 - 6.6 + i * 4.4) - .15)
    for y in (-49.6, -28.6): add('pier', -146.5 + s * 3.1, y, 0, z=low(-146.5 + s * 2.6, y, .3) - .2, r=.7)
# ------------------------------------------------------------------ the lightstone mine, its lake of fire, the cavern of the stars
add('pump', 103.6, 46.5, 0, z=low(103.6, 46.5, 1.6), r=3.); LC = U.POOLS['lava'][0]
for a, z in ((.35, 5.4), (1.25, 6.4), (-.75, 5.8)):
    d = np.array([math.cos(a), math.sin(a)]); s = np.arange(6, 26, .2); v = air(np.c_[LC[0] + d[0] * s, LC[1] + d[1] * s, np.full(len(s), z)]); j = np.flatnonzero(v < 0)
    if len(j): e = np.array(LC) + d * (s[j[0]] - .2); q = max(1., min(1.9, (s[j[0]] - 8.3) / 3.2)); add('lavapipe', *e, face(d), q, z=z)
for p, d, s in walk(U.WAYS['lightstone'][0], 9.5, 6): add(f'timber{int(s) % 2}', *p, face(d), z=low(*p, 3.5)); [taken.append((*(p + np.array([-d[1], d[0]]) * t), .7)) for t in (-4, 4)]
for i in range(26): a = rn.uniform(0, TAU); q = U.POOLS['lava'][1] + rn.uniform(.6, 1.6); x, y = LC[0] + q * math.cos(a), LC[1] + q * math.sin(a); room(x, y, .4) and free(x, y, .5) and add(f'rock{1 + i % 4}', x, y, rn.uniform(0, 6), rn.uniform(.35, .85), z=low(x, y, .4), dz=-.1)
for n, x, y in (('cart', 104, 38), ('crates', 101, 52), ('cluster2', 99, 41), ('cluster0', 109, 60), ('cluster1', 121, 61), ('lamp', 104.5, 41.5), ('lamp', 108, 59), ('barrow', 111, 58)): try_(n, x, y, 1.3, rn.uniform(0, 6))
for a in np.arange(5) * TAU / 5 + .5: try_('bench', 116 + 7.5 * math.cos(a), 93 + 7. * math.sin(a), 1.5, a + math.pi / 2)
for i, a in enumerate(np.arange(9) * TAU / 9 + .3): try_(f'cluster{i % 3}', 116 + 15.5 * math.cos(a), 93 + 13. * math.sin(a), 1.2, a, 1.15)
# ------------------------------------------------------------------ the mine's link, the crypt
A0, A1 = np.array(L.BEDS[0][0]), np.array(L.BEDS[0][1]); d = (A1 - A0) / np.linalg.norm(A1 - A0); a_ = math.atan2(d[1], d[0])
for i in range(3, 8): add('rails', *(A0 + d * (10 * i + 5)), a_ - math.pi / 2, z=.05)
for s in (27, 46.): add('cart', *(A0 + d * s), a_ - math.pi / 2, z=.26)
taken += [(*(A0 + d * s), 1.5) for s in np.arange(0, 80, 2.)]
for i, s in enumerate((30, 41, 52)): add(f'timber{i % 2}', *(A0 + d * s), face(d), z=-.05); [taken.append((*(A0 + d * s + np.array([-d[1], d[0]]) * t), .7)) for t in (-4, 4)]
C = U.CRYPT; e = np.array(U.WAYS['crypt'][0][2][:2]) - np.array(C[:2]); e /= np.linalg.norm(e); add('goldmask', *(np.array(C[:2]) - e * 3.2), face(-e), z=low(*(np.array(C[:2]) - e * 3.2), 1.6), r=2.2)
for i, t in enumerate((.9, 1.9, 2.9, -.9, -1.9, -2.9)): b = math.atan2(e[1], e[0]) + t; try_(f'cluster{i % 3}', C[0] + 7.2 * math.cos(b), C[1] + 7.2 * math.sin(b), .8, t, .95)
for t in (.5, -.5): b = math.atan2(e[1], e[0]) + t; try_('lamp', C[0] + 6.8 * math.cos(b), C[1] + 6.8 * math.sin(b), .4)
sx, sy = U.from_mine(26.5 * math.cos(math.radians(135 + 212)), 26.5 * math.sin(math.radians(135 + 212))); add('sundial', sx, sy, 0, z=0.)
# ------------------------------------------------------------------ the ends that lead nowhere
for n, kind in U.DEAD.items():
    P = np.array(U.WAYS[n][0])[:, :2]; d = P[-1] - P[-2]; d /= np.linalg.norm(d); e = P[-1]
    if kind == 'fall': q = e + d * .3; add('rockfall', *q, face(d), z=low(*q, 2.5) + .05, r=5.)
    elif kind == 'seam': add('seam', *(e + d * .4), 0, .74, z=low(*e, 2) - .05, r=4.)
    else:
        for p, dd, s in walk(U.WAYS[n][0], 8.6, 12): add(f'timber{int(s) % 2}', *p, face(dd), z=low(*p, 3.5)); [taken.append((*(p + np.array([-dd[1], dd[0]]) * t), .7)) for t in (-4, 4)]
        m = np.array([-d[1], d[0]])
        for k, b, o in (('cart', 2.2, 1.9), ('barrow', 4.2, -2.2), ('tools_yard', 1.0, -2.6), ('sledge', 7., 2.4), ('crates', 9.5, -2.8), ('cluster1', -1.6, .2), ('scree1', -2., 2.2)): q = e - d * b + m * o; try_(k, *q, 1.1, face(d) + rn.uniform(-.4, .4))
for x, y, k in ((-1.5, -139, 'lamp'), (15.5, -141, 'lamp'), (16, -157, 'lamp'), (0, -160, 'lamp'), (-1, -147, 'cluster2'), (15, -150, 'cluster0'), (6, -158, 'cluster1'), (3, -133, 'cluster1')):          # light by the flooded stretch
    for r_ in np.arange(0, 6, .4):
        if any(try_(k, x + r_ * math.cos(b), y + r_ * math.sin(b), .5, b) for b in np.arange(8) * TAU / 8): break
    else: print('! no place for', k, x, y)
for x, y in ((3, -142), (13, -144), (11, -156), (2, -154), (7.5, -139)): add('slabs', x, y, rn.uniform(0, 6), z=low(x, y, 2) + .12)
# ------------------------------------------------------------------ nests, wild caverns
for i, (x, y, k) in enumerate(((-110, 80, 1.), (-121, 82, .9), (-107, 71, 1.1), (-117, 66, .9), (-113, 74, .8), (-104, 77, .7))): try_(f'nest{i % 2}', x, y, 1.9 * k, i * 1.7, k, foot=2.)
def fringe(c, r, kinds, n, k0, k1, a0=0.):
    for i in range(n):
        a = a0 + TAU * (i + rn.uniform(-.25, .25)) / n
        for q in np.arange(.94, .55, -.03):
            if try_(kinds[i % len(kinds)], c[0] + r[0] * q * math.cos(a), c[1] + r[1] * q * math.sin(a), 1.0, rn.uniform(0, 6), rn.uniform(k0, k1)): break
WAY_ = [np.array(q[0])[:, :2] for q in U.WAYS.values()]; offway = lambda x, y: min(float(L.line(np.array(x), np.array(y), [tuple(p) for p in P])) for P in WAY_ if np.hypot(*(P - [x, y]).T).min() < 30) if any(np.hypot(*(P - [x, y]).T).min() < 30 for P in WAY_) else 30.
def great(c, r, want):
    """Great crystals in a cavern, apart from each other and off the ways through it."""
    got = []
    for i in range(400):
        a, q = rn.uniform(0, TAU), rn.uniform(.35, .82); x, y = c[0] + r[0] * q * math.cos(a), c[1] + r[1] * q * math.sin(a)
        if all(math.hypot(x - u, y - v) > 15 for u, v in got) and offway(x, y) > 5.5 and try_(f'geode{len(got) % 2}', x, y, 1.9, rn.uniform(0, 6), 1., foot=1.7): got.append((x, y))
        if len(got) == want: break
    print('great crystals', c, len(got))
for n, k in (('warren', 3), ('grotto', 3), ('drowned', 3), ('cinder', 2), ('nests', 1), ('chasm', 0), ('fork', 1)):
    c, r, z = U.ROOMS[n]; k and great(c, r, k)
for n, k in (('warren', ('cluster2', 'fungus0', 'cluster0', 'fungus1', 'fungus0', 'cluster1', 'fungus1')), ('grotto', ('fungus0', 'cluster2', 'fungus1', 'cluster0', 'cluster1')), ('drowned', ('fungus0', 'fungus1', 'cluster1', 'fungus0', 'cluster0')), ('cinder', ('cluster1', 'scree1', 'scree0', 'fungus1', 'scree2')), ('nests', ('fungus1', 'scree0', 'cluster1'))):
    c, r, z = U.ROOMS[n]; fringe(c, r, k, 11 if n != 'nests' else 7, 1.0, 1.35); fringe(c, r, ('rock1', 'rock3', 'scree1', 'rock4', 'rock2', 'scree2'), 13, .8, 1.7, .2)
for x, y in ((-60, -226), (-47, -234), (-65, -232)): try_('slabs', x, y, 2.4, rn.uniform(0, 6))
# ------------------------------------------------------------------ along the ways: light where people go, growths where they do not; stones that fell
def gap(q, names, m): return all(math.hypot(q[0] - p[1], q[1] - p[2]) > m for p in put if p[0].startswith(names))
for n, (P, w, h) in U.WAYS.items():
    if n in ('crypt',): continue
    wild = n in U.ROUGH; main = n in U.MOUTHS; sd = 1
    for p, d, s in walk(P, 15. if wild else 13. if n == 'mineway' else 17.5, 7):
        if max(max(-86.5 - p[0], p[0] - 84.5), max(-102.5 - p[1], p[1] - 68.5)) < 2 or inrooms(*p) < -1 and not n in ('west', 'east', 'north'): continue
        sd = -sd; q = by_wall(p, d, sd, 1.6, .45)
        if q is None: continue
        if wild: k = rn.choice(('fungus0', 'cluster0', 'fungus1', 'cluster1')); try_(k, *q, .9 if 'c' == k[0] else 1.0, rn.uniform(0, 6), rn.uniform(.85, 1.2), foot=.8)
        elif gap(q, ('lamp', 'timber'), 9): try_('lamp', *q, .35, math.atan2(d[1], d[0]))
    for p, d, s in walk(P, 4.6, 3):
        if max(max(-86.5 - p[0], p[0] - 84.5), max(-102.5 - p[1], p[1] - 68.5)) < 1.5 or inrooms(*p) < 1: continue
        for sd in (-1, 1):
            u = rn.random(); k = rn.choice(('grit0', 'grit1', 'grit2')) if u < .20 else rn.choice(('scree0', 'scree1', 'scree2')) if u < (.42 if wild else .30) else f'rock{rn.randrange(1, 5)}' if u < (.62 if wild else .42) else None
            if not k: continue
            q = by_wall(p, d, sd, 1.2, .5 if k[0] == 'g' else .4)
            if q is None: continue
            if k[0] == 'r': try_(k, *(q + np.array([-d[1], d[0]]) * sd * .3), .5, rn.uniform(0, 6), rn.uniform(.45, 1.25), foot=.9, dz=-.12)
            else: try_(k, *q, .6, math.atan2(d[1], d[0]) + rn.uniform(-.3, .3), rn.uniform(.7, 1.1), foot=1.6)
for n in ('park', 'ussalry', 'stars', 'lava'):
    c, r, z = U.ROOMS[n]; fringe(c, r, ('scree0', 'rock3', 'scree2', 'rock1', 'grit1', 'rock4'), 16, .6, 1.4, .1); fringe(c, r, ('cluster0', 'fungus1', 'cluster1'), 5, .9, 1.1, .6)
json.dump(dict(put=put), open('plan_cave.json', 'w'), default=float); print(len(put), 'pieces outside the city')
import collections; print(collections.Counter(q[0] for q in put if not q[0].startswith('cave_')))
mine = []
for n, x, y, z, a, k in json.load(open('plan_mine.json'))['put']: X, Y = U.from_mine(x, y); mine.append([n, round(float(X), 3), round(float(Y), 3), z, round(a + U.MTURN, 4), k])
json.dump(dict(put=PL + mine + put), open('plan_world.json', 'w'), default=float)
