"""Where everything stands. -> plan.json (put: piece, x, y, z, turn, size; niche; feet), s_onu.json"""
import json, math, random
import numpy as np
import onu_plan as L
rn = random.Random(4); put, niche, feet, taken, warn = [], [], [], [], []
gz = lambda x, y: float(L.ground(x, y)); face = lambda fx, fy: math.atan2(fx, -fy)           # (houses and folk look to -y)
R = L.R
def rect(x, y, s): dx, dy = x - s[0], y - s[1]; u, v = dx * s[2] + dy * s[3], -dx * s[3] + dy * s[2]; return math.hypot(max(-u - 3.2, u - L.SL - 1.8, 0), max(abs(v) - L.SW, 0))          # (with the ground at its foot and head)
def free(x, y, r, slack=0., skip=()):
    m = min([math.hypot(x - a, y - b) - r - c for a, b, c, n in taken if n not in skip] + [9]); s = min(rect(x, y, s) - r for s in L.STAIRS); return min(m, s) > slack
def add(n, x, y, a=0., k=1., z=None, r=None, dz=0.):
    z = gz(x, y) if z is None else z
    if r is not None:
        if not free(x, y, r): warn.append((n, round(x, 1), round(y, 1), [(q[3], round(math.hypot(x - q[0], y - q[1]) - r - q[2], 1)) for q in taken if math.hypot(x - q[0], y - q[1]) < r + q[2]]))
        taken.append((x, y, r, n))
    put.append([n, round(x, 3), round(y, 3), round(z + dz, 3), round(a, 4), k])
for x, y, r, h in L.SPIRES: taken.append((x, y, r * 1.5, 'spire'))
for x, y, r in L.COLUMNS: taken.append((x, y, r * 1.6, 'column'))
DR = {n: json.load(open(f'p/{n}.json'))['doors'][0] for n in R if n != 'stall'}
def front(n, x, y, a, k, out=0., side=0.):
    """A spot before the house's own door: so far out, so far to the side (from the frame's edge)."""
    dx, dy, _, nx, ny, _, w = DR[n]; s_ = 0 if side == 0 else math.copysign(w / 2 + abs(side), side); u, v = dx + nx * out / k - ny * s_, dy + ny * out / k + nx * s_; c, s = math.cos(a), math.sin(a); return x + k * (c * u - s * v), y + k * (s * u + c * v)
def house(n, x, y, a, k=1., z=None, wall=False):
    r = R[n] * k; ring = [gz(x + r * .95 * math.cos(t), y + r * .8 * math.sin(t)) for t in np.arange(8) * math.pi / 4]; c = gz(x, y); z = 0. if z is None else z
    add(n, x, y, a, k, z - .05, r * .95); taken.extend((*front(n, x, y, a, k, o_), 1.25, 'door') for o_ in (1.1, 2.2, 3.1)); feet.append([r * .92, x, y, z, 0, 0])
    if not wall and max(ring) - min(ring) > .25: warn.append((n, 'uneven', round(x, 1), round(y, 1), round(max(ring) - min(ring), 2)))
def door(x, y, a, r, side, out, z=None): c, s = math.cos(a), math.sin(a); u, v = side, -(r + out); return x + u * c - v * s, y + u * s + v * c
# ------------------------------------------------------------------ the heart, the court
for n in ('dais', 'ringwater'): add(n, 0, 0, z=0 if n == 'dais' else L.WATER + .02)
add('suva', 0, 0, math.pi, 1.25, z=1.98); taken.append((0, 0, 11.5, 'suva')); [add(f'cluster{(1, 0)[i % 2]}', 9.9 * math.cos(math.radians(45 + 90 * i + 5 * (i % 3 - 1))), 9.9 * math.sin(math.radians(45 + 90 * i + 5 * (i % 3 - 1))), i * 1.7, 1.15, z=-.98) for i in range(4)]
add('greatstair', L.CS[0], L.CS[2], 0, z=0); add('stairflank', L.CS[0], L.CS[2], 0, z=0)
HX, HY = 0., -72.; add('hall', HX, HY, math.pi, z=3.95, r=14); feet.append([15.5, HX, HY - 3, 4, 0, 0])
add('gempool', L.POOLS[0][0], L.POOLS[0][1], math.pi - .66, z=0)
SLAB = (-8., 20.9); add('nameslab', *SLAB, math.pi - .78, z=0); [taken.append((SLAB[0] + u * .711 + v * .703, SLAB[1] - u * .703 + v * .711, 1.3, 'slab')) for u in (-3.6, -1.8, 0, 1.8, 3.6) for v in (0, 2.2, 4.4, 6.4)]
[add('lamp', SLAB[0] + u * .711 + 1.5 * .703, SLAB[1] - u * .703 + 1.5 * .711, 0, z=0) for u in (-4.9, 4.9)]
[add('lamp', *q, 0) for q in ((-49.2, -3.6), (-66.2, -3.2))]; add('lamp', 9.2, -88.6, 0, z=4.); add('lamp', 16.9, -85.4, 0, z=4.); add('mapstone', 14.5, -88.3, -2.26, z=4.0); taken.append((14., -87.8, 2.6, 'map')); taken += [(5.05 + .17 * t_, -94.2 + t_, 3.4, 'way') for t_ in (0, 3., 6., 9.)]
# ------------------------------------------------------------------ gates
for n, x, y, a, z in (('gate0', 0, 53.5, 0, 0), ('gate0', 70.4, 7.5, math.pi / 2, 0), ('gate0', -68.8, 4.95, math.pi / 2, -.1), ('gate0', 62.0, -48.9, math.atan2(-15.4, 17) - math.pi / 2, 0), ('gate1', 5.05, -94.2, .17, 4)): add(n, x, y, a, z=z)
for x, y, z in ((3.6, 62.5, 0), (78, 4.6, 0), (-79.5, 9, -.4), (69.4, -50.6, 0)): add('lamp', x, y, 0, z=z)
# ------------------------------------------------------------------ houses on the floor, their yards
for n, x, y, fx, fy in L.FLOOR: house(n, x, y, face(fx, fy))
# ------------------------------------------------------------------ houses on the shelves
T_ = np.arange(24) * math.pi / 12; SMALL = ['hut_smallb', 'hut_smallc', 'hut_smalla', 'hut_smalld']; TOP = ['hut_largea', 'hut_smallc', 'hut_low', 'hut_smalla', 'hut_largeb', 'hut_smalld', 'hut_smallb']
def stands(p, g, r, k, walk):
    """All of a house's foot on its own shelf (its back may be in the rock), and room to walk before its door."""
    d = np.c_[np.cos(T_), np.sin(T_)]; f = d @ g; l = L.levels(p[0] + d[:, 0] * r, p[1] + d[:, 1] * r); w = L.levels(*(p[:, None] + g[:, None] * (r + np.linspace(.3, walk, 5)) + np.array([[-g[1]], [g[0]]]) * 0)); e_ = L.levels(p[0] + d[:, 0] * (r + .45), p[1] + d[:, 1] * (r + .45)); return (l >= k).all() and (e_ >= k).all() and (l[f > -.35] == k).all() and (w == k).all()
def clear(n, p, a, k, lv):
    """Before its door: three metres of its own shelf with nothing on them, wide enough to come and go."""
    for o_ in (.9, 1.7, 2.5):
        q = front(n, *p, a, k, o_)
        if not onit(*q, 1.15, lv) or not free(*q, 1.0, .05, ('door',)): return False
    return True
def onit(x, y, r, k): return (L.levels(x + r * np.cos(T_), y + r * np.sin(T_)) == k).all()
for si, (a0, a1, n) in enumerate(L.SHELVES):
    fr = L.fronts(n)
    for k in range(n, 0, -1):
        back = fr[k] if k < n else 0.; a = a0 + 1.; i = si * 3 + k; last = None; big_ = 0
        while a < a1:
            used = lambda q: sum(p[0] == q for p in put); kinds = sorted(SMALL, key=lambda q: (used(q), q)); kinds = [q for q in kinds if q != last] + ([last] if last else []); done = False
            if k == n and i % 3 != 2: kinds = sorted(['hut_largea', 'hut_low', 'hut_largeb'], key=used)[:2] + kinds
            for kind in kinds:
                q = R[kind]; big = q > 4.5; r = q * (rn.uniform(.95, 1.04) if not big else 1.); ks = r / q; tw = rn.uniform(-.26, .26)
                for b_ in np.arange(a, min(a1, a + (9. if big else 4.5 if kind != kinds[-1] else .3)), .75):
                    for off in ((.22, .34, .46) if big else (.60, .72, .86)):
                        p, g = L.at(b_, back + r * off + (.4 if k == n else 0)); turn = face(*g) + tw - math.atan2(DR[kind][3], -DR[kind][4])          # (its door, not its middle, looks out)
                        if free(*p, r * .95, .15) and stands(p, g, r * .97, k, 1.8 if big else 2.5) and clear(kind, p, turn, ks, k): done = True; break
                    if done: break
                if done: a = b_; last = kind; break
            if not done: a += .75; continue
            house(kind, *p, turn, ks, z=k * L.RISE, wall=True); i += 1
            if k == n: niche.append([r * 1.18 + .5, float(p[0] + g[0] * .8), float(p[1] + g[1] * .8), k * L.RISE - .3, 0, 8.6 if not big else 9.6])
            c_ = front(kind, *p, turn, ks, .55, .72 if i % 2 else -.72); onit(*c_, .5, k) and add('candles', *c_, rn.uniform(0, 6), z=k * L.RISE); taken.append((*c_, .35, 'candles'))
            d = front(kind, *p, turn, ks, .5, -2.3 if i % 2 else 2.3)
            if i % 3 and free(*d, .55, -.35, ()) and onit(*d, 1.3, k): add(rn.choice(('pots', 'crates', 'pots')), *d, rn.uniform(0, 6), .8, z=k * L.RISE); taken.append((*d, .6, 'goods'))
            a += 1.
        for a in np.arange(a0 + 4, a1 - 3, 3.):
            p, g = L.at(a, fr[k - 1] - 1.0)
            if onit(*p, .75, k) and free(*p, .3, .3) and not any(q[0] == 'lamp' and math.hypot(p[0] - q[1], p[1] - q[2]) < 11 and abs(q[3] - k * L.RISE) < 2 for q in put): add('lamp', *p, math.atan2(g[1], g[0]) + math.pi / 2, r=.3, z=k * L.RISE)
for s in L.STAIRS: add('stair', s[0], s[1], math.atan2(s[3], s[2]), z=s[4])
# ------------------------------------------------------------------ over the stream
def bridge(P, i, t): a, b = np.array(P[i]), np.array(P[i + 1]); q = a + (b - a) * t; return q, b - a
for (x, y), (dx, dy) in (((24.9, 2.4), (1, .08)), ((-1.2, -21.4), (0, 1)), ((15.4, -12.9), (1, -.70)), ((30.8, 13.4), (.25, 1)), ((-14.6, -26.2), (1, -.45))): add('bridge', x, y, math.atan2(-dx, dy), z=-.02, r=2.2)
# ------------------------------------------------------------------ the market
goods = ['goods_pots', 'goods_stones', 'goods_tools', 'goods_cloth', 'goods_fruit', 'goods_rope', 'goods_spice', 'goods_masks']; mx, my, _ = L.MARKET
def stall(i, x, y, a): add('mstall_' + 'dbhgafce'[i], x, y, a, z=0, r=2.95); f = (math.sin(a), -math.cos(a)); add(goods[i], x, y, a, z=0); add('stallamp', x + f[0] * .25, y + f[1] * .25, a, z=2.95); L.R.setdefault('stall', 2.95)
for i, d in enumerate((4, 63, 104, 186, 230, 274)): t = math.radians(d); stall(i, mx + (12.4 - (i == 0) * 1.3) * math.cos(t), my + (12.4 - (i == 0) * 1.3) * math.sin(t), math.atan2(-math.cos(t), math.sin(t)))
for i, (x, y, tx, ty) in enumerate(((13.6, 9.6 + 1.2, 13.6, 4), (39.5, 11.4, 38.8, 5))): pass
for v, x, y, a in ((0, mx - .5, my + 1.2, math.pi + .5), (1, mx + 1.7, my - .4, math.pi - .1), (2, mx - 2.2, my - .6, math.pi + 1.1)): add(f'mstone{v}', x, y, a + math.pi, r=.9)
for x, y in ((mx - 3.4, my + 4.4), (mx + 4.2, my - 3.2)): add('lamp', x, y, rn.uniform(0, 6), r=.3)
STB = (-57.6, -9.2)
# ------------------------------------------------------------------ the Takara, the trades, the crabs
add('takara', L.TAKARA[0], L.TAKARA[1], z=0, r=6.6)
for t in (.2, 1.77, 3.3, 4.9): add('lamp', L.TAKARA[0] + 7.6 * math.cos(t), L.TAKARA[1] + 7.6 * math.sin(t), r=.2)
add('stable', *STB, math.pi, z=0); STBL = [add('stallamp', STB[0] - u, STB[1], 0, z=4.24) for u in (-5.4, 0, 5.4)]; [taken.append((STB[0] + u, STB[1] - v, 2.9, 'stable')) for u in (-5.4, 0, 5.4) for v in (-8.6, -5.6, -2.6, .6, 3.2, 5.4, 7.8, 10.2)]
E2 = (('saddles', -50.2, -4.4, .5, 1.), ('kiln', -34.5, -21.8, -1.4, 1.), ('pots', -31.9, -20.2, .5, 1.), ('pots', -31.6, -22.6, 2.5, .9), ('crates', 41.8, -34.2, .6, 1.), ('mush0', 28.6, 25.5, .9, .85), ('mush1', -20.5, 27.5, .0, 1.), ('mush0', -30, 25.0, -.8, .85), ('mush1', 9.4, -37.6, 0, .9), ('hearth', 31.4, 7.9 + .9, 0, 1.), ('hearth', -41, 9.4, 0, 1.), ('hearth', 29.6, -35.8, .4, 1.), ('table', 7.5, 27.0, 0, 1.), ('table', -39.4, -15.2, .4, 1.), ('fishrack', 37.0, -3.6, .2, 1.), ('table', 41, -9.6, .2, 1.))
_x, _y = np.arange(-72, 73, .5), np.arange(-58, 54, .5); _X, _Y = np.meshgrid(_x, _y, indexing='ij'); _G = L.ground(_X, _Y); _W = L.water(_X, _Y); _I = L.inside(_X, _Y); _S = np.min([L.line(_X, _Y, P) - w * .72 for P, w in L.STREETS], 0); _l = L.levels(_X, _Y)
def low(x, y, r): return float(min(gz(x, y), L.ground(x + r * np.cos(T_), y + r * np.sin(T_)).min())) - .02
def near(x, y, r):
    """The nearest free, dry, level spot off the ways."""
    from scipy import ndimage as ndi
    d = np.hypot(_X - x, _Y - y); ok = (d < 13) & (_W > r + .2) & (_I > r + .4) & (_S > r) & (_l == 0); k = max(1, int(r / .5)); i0, j0 = np.argwhere(ok).min(0) if ok.any() else (0, 0)
    for i, j in np.argwhere(ok)[np.argsort(d[ok])]:
        w = _G[max(0, i - k):i + k + 1, max(0, j - k):j + k + 1]
        if np.ptp(w) < .32 and free(_X[i, j], _Y[i, j], r, .1): return float(_X[i, j]), float(_Y[i, j])
    warn.append(('no room', x, y)); return None
for n, x, y, a, k in E2: r_ = dict(mush0=2.6, mush1=2.2, hearth=2.4, table=1.6, kiln=1.7, saddles=1.3, fishrack=2.3, pots=.9, crates=1.0).get(n, 1.) * k; q_ = near(x, y, r_); q_ and add(n, *q_, a, k, r=r_, z=low(*q_, r_ * .7))
# the mine's road: rails, carts, lightstones brought up
A0, A1 = np.array(L.BEDS[0][0]), np.array(L.BEDS[0][1]); d = (A1 - A0) / np.linalg.norm(A1 - A0); a = math.atan2(d[1], d[0])
for i in range(3): p = A0 + d * (10 * i + 5); add('rails', *p, a - math.pi / 2, z=.05)
for i, q in enumerate((1.5, 5.2, 31.)): p = A0 + d * q; add('cart', *p, a - math.pi / 2, z=.26, r=1.2)
for x, y, v in ((42.6, -38.2, 0), (54.2, -33.4, 2), (56.8, -32.0, 1)): add(f'cluster{v}', x, y, 0)
# ------------------------------------------------------------------ light along the ways
def along(P, off, step, start, z=None):
    P = np.array(P); acc = -start; side = 1
    for p, q in zip(P, P[1:]):
        l = np.linalg.norm(q - p); d = (q - p) / max(l, 1e-9); t = 0
        while acc + (l - t) >= step: t += step - acc; acc = 0; u = p + d * t + np.array([-d[1], d[0]]) * off * side; side = -side; yield u
        acc += l - t
for (P, w), step in zip(L.STREETS, (10, 11, 12, 12, 12, 13, 13, 13)):
    for u in along(P, w + 1.0, step, 6):
        x, y = u
        if L.inside(x, y) < 1 or math.hypot(x, y) < 24 or L.water(np.array(x), np.array(y)) < .8 or not free(x, y, .35) or gz(x, y) > .9 or any(math.hypot(x - q[1], y - q[2]) < 5 for q in put if q[0] in ('lamp',)): continue
        add('lamp', x, y, math.atan2(-x, y), r=.3)
for x, y, dx, dy in ((70.4, 7.5, 1, .055), (-68.8, 4.95, -1, .105), (62.0, -48.9, .741, -.671)):          # a light either side of each way out
    for sd in (-1, 1):
        p = x - dx * 4.2 - dy * 7.4 * sd, y - dy * 4.2 + dx * 7.4 * sd
        if free(*p, .35) and abs(gz(*p)) < .6 and not any(math.hypot(p[0] - q[1], p[1] - q[2]) < 3 for q in put if q[0] == 'lamp'): add('lamp', *p, 0, r=.35)
for i in range(4): t = math.radians(22.5 + 90 * i); add('bench', 15.0 * math.cos(t), 15.0 * math.sin(t), t + math.pi / 2); t = math.radians(45 + 90 * i); add('lamp', 14.6 * math.cos(t), 14.6 * math.sin(t), t)          # (four round the fountain, no more)
for s in (-1, 1):
    for y in (-50.5, -57): add('lamp', s * (12.5 - 1.6 * (y > -52)), y, 0, r=.3)
    add('lamp', s * 9.75, -44.6, z=4.72); add('lamp', s * 9.75, -35.4, z=.72); add('banner0', s * 6.6, -60.8, 0 if s < 0 else math.pi * 0, z=4); add('lamp', s * 4.9, -61.8)
for i, (x, y, a) in enumerate(((-4.9, 48.5, math.pi / 2), (4.9, 49.85, -math.pi / 2), (24.5, -10.6, .3), (33.0, -6.8, -.2), (21.4, -29.6, .4))): add(f'banner{i % 3}', x, y, a)
for x, y, a in ((0, 31.5, 0), (0, 43.0, 0), (45, 5.0, math.pi / 2)): add('garland', x, y, a, z=gz(x, y))
CL = [(18.5, 18.5), (-16.8, 16), (-22.5, 17.6), (14.6, 24), (12.8, -30.6), (55.5, -13), (25.8, -47.5), (-27, -49), (40.8, 20.4), (31.2, 26.2), (-19.4, -34.8), (-26.2, -30.2)]
for i, (x, y) in enumerate(CL): q_ = near(x, y, .8); q_ and add(f'cluster{i % 3}', *q_, i, r=.8, z=low(*q_, .6))
for i, (a0, a1, n) in enumerate(L.SHELVES):                             # crystals grown at the shelves' feet and on the walls' edge
    for k in range(1, n + 1):
        for a in np.arange(a0 + 5, a1 - 3, 11.7):
            p, g = L.at(a + k * 2.1, L.fronts(n)[k - 1] + .9)
            if free(*p, .5, .1) and L.paved(p[0], p[1]) > .8: add(f'cluster{rn.randrange(3)}', *p, a, .8)
for t in np.arange(-150, -28, 14):
    cx, cy = 31 * math.cos(math.radians(t)), -66 + 25.5 * math.sin(math.radians(t))
    if not any(q[3] in ('map', 'way') and math.hypot(cx - q[0], cy - q[1]) < q[2] + .4 for q in taken): add(f'cluster{rn.randrange(3)}', cx, cy, t)
gr = []; r_ = random.Random(77)                                         # loose gravel where feet and carts don't grind it: under the walls, at the shelves' feet, by the roads
def drift(x, y, k=1.):
    if all(math.hypot(x - q[0], y - q[1]) > 3.4 for q in gr) and free(x, y, .7, .1) and L.levels(x + 1.5 * np.cos(T_), y + 1.5 * np.sin(T_)).max() == L.levels(np.array([x]), np.array([y])).max() and np.ptp(L.ground(x + 1.3 * np.cos(T_), y + 1.3 * np.sin(T_))) < .35: gr.append((x, y)); put.append([f'gravel{len(gr) % 3}', round(x, 3), round(y, 3), round(gz(x, y) - .02, 3), round(r_.uniform(0, 6.28), 3), round(k * r_.uniform(.8, 1.15), 3)])
for _ in range(5000):
    x, y = r_.uniform(-80, 80), r_.uniform(-94, 60); e = float(L.inside(x, y))
    if .9 < e < 2.6: drift(x, y)
for i, (a0, a1, n) in enumerate(L.SHELVES):
    for k in range(1, n + 1):
        for a in np.arange(a0 + 3, a1 - 2, 3.1): p, g = L.at(a, L.fronts(n)[k - 1] + 1.3); drift(*p, .85)
for P, w in L.STREETS:
    for u in along(P, w + .7, 7.5, 3): r_.random() < .6 and L.inside(*u) > 1 and drift(*u, .75)
print('gravel', len(gr))
_keep = []
for q in put:                                                           # pots and crates on the shelves may not pinch the way along them
    if q[0] in ('pots', 'crates') and q[3] > 3 and (any(math.dist(q[1:4], o[1:4]) < 3.2 for o in _keep if o[0] in ('pots', 'crates', 'lamp')) or any(math.dist(q[1:3], (s_[0] + s_[2] * u, s_[1] + s_[3] * u)) < 4.2 for s_ in L.STAIRS for u in (0, L.SL))): continue
    _keep.append(q)
print('left out', len(put) - len(_keep)); put[:] = _keep
import glob
for f in sorted(glob.glob('p/hall_*.npz')): put.append([f[2:-4], 0, 0, 0, 0, 1])
add('water', 0, 0, z=0); 0
json.dump(dict(put=put, niche=niche, feet=feet), open('plan.json', 'w'), default=float); print(len(put), 'pieces'); print('houses', sum(p[0].startswith('hut') for p in put)); [print('!', *w) for w in warn]
