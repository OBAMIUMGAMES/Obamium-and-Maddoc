"""Ga-Koro itself: every lily pad of its plan (data/ga_koro_plan.json) as one piece, with the ways that start on it, its lights and the
life on it; what a body stops at written to data/ga_koro_things.json for the island's builder. The square's middle at 0, z up.

    cd <work> && PYTHONPATH=<numpy, scipy, shapely, pillow> python3 .../ga/ga_city.py [names]    # -> p/city_<pad>.npz"""
import json
import math
import os
import sys

import numpy as np
from shapely import affinity
from shapely.geometry import MultiPoint, box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from ga_kit import Ga as _  # noqa: E402,F401  (its folder's paths)
import le_city as LC  # noqa: E402
from ga_kit import A, AQUA, DEEP, HONEY, KELP, LIME, PALE, STRAW, TAU, Ga, at3, az, rad, sheet, smooth, unit, words, wrap  # noqa: E402
from ga_pieces import coral, star  # noqa: E402
from le_city import SOLIDS, _box, _round, bench, fruit, hammock, jar, loom, rope_coil, solid, spot, stall, table  # noqa: E402

P = json.load(open(os.path.join(HERE, '../../matanui/data/ga_koro_plan.json')))
D, SEA = P['pads'], -P['y0']
HUT = dict(hut=[(0, 0, 4.3)], hut_b=[(0, 0, 3.7)], hut3=[(0, 0, 4.2), (4.1, -1.3, 2.85)], hut_w=[(0, 0, 4.0)], watch=[(0, 0, 4.4)], nokama=[(0, 0, 6.4)])
WHITE, ROSE, SUN, BLUE = A(1.9, 1.9, 1.8), A(1.6, .62, .80), A(1.7, 1.15, .30), A(.30, .62, 1.15)


def part(k, f, floor=None, h=.09):
    """Something made by itself, shaded, and taken in (le_city.part, on Ga-Koro's kit)."""
    o = Ga(3)
    f(o)
    bare = dict(le_deck='le_trim', ga_rib='ga_leaf')                  # (these bring their own shade)
    decks = [q for q in o.f if q[0] in bare]
    o.f = [q for q in o.f if q[0] not in bare]
    if o.f:
        o.done(None, floor=floor, h=h)
    from po_form import lit
    for m, p, N, c, uv in decks:
        o.add(bare[m], p.reshape(-1, 3), N.reshape(-1, 3), lit(np.asarray(c, float).reshape(-1, 3), np.ones(len(p) * 3)), uv.reshape(-1, 2))
    k.fold(o)


def domes(d):
    for h in d['huts']:
        t = rad(h['look'] - 90)
        for x, y, r in HUT[h['m']]:
            yield h['x'] + math.cos(t) * x - math.sin(t) * y, h['y'] + math.sin(t) * x + math.cos(t) * y, r


def shade_of(d, extra=()):
    R = [*domes(d), *extra]

    def f(p):
        s = np.ones(len(p))
        for x, y, r in R:
            s = s * (1 - .52 * np.exp(-np.clip(np.hypot(p[:, 0] - x, p[:, 1] - y) - r, 0, None) / .55))
        return s
    return f


# ---------------------------------------------------------------------------------------------------- what stands about
def fishrack(k, b, a, n=7):
    """The day's fish hung to dry between two crossed frames."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    for s in (-1, 1):
        for g in (-1, 1):
            k.log(b + v * s * 1.5 + u * g * .62, b + v * s * 1.5 - u * g * .10 + A(0, 0, 2.25), .06, .05, .006, 6, .9, 0)
        k.lash(b + v * s * 1.5 + A(0, 0, 1.95), v, .10, 3, .025)
    k.log(b - v * 1.85 + A(0, 0, 2.03), b + v * 1.85 + A(0, 0, 2.03), .055, .05, .004, 7, .95, 1)
    for i in range(n):
        c = b + v * (-1.2 + 2.4 * i / (n - 1)) + A(0, 0, 1.96)
        L = .56 + .10 * math.sin(i * 2.7)
        tn = [A(.55, .85, 1.05), A(1.15, .85, .55), A(.75, .95, .85)][i % 3]
        k.rope([c + A(0, 0, .05), c - A(0, 0, .14)], .012, 3, 0, 2)
        z = c - A(0, 0, .12)
        k.lathe('le_plain', np.array([(.015, -1.0), (.05, -.90), (.13, -.62), (.15, -.38), (.10, -.14), (.03, 0)]) * [1, L], z, 8, np.array([tn * .8, tn, tn * 1.1, tn, tn * .85, tn * .6]), None, 50)
        t = z - A(0, 0, L * .97)
        V = np.array([t + A(0, 0, .05), t + u * .13 - A(0, 0, .17), t - A(0, 0, .09), t - u * .13 - A(0, 0, .17)])
        f = np.array([(0, 1, 2), (0, 2, 3)])
        k.put('le_plain', V, np.vstack([f, f[:, ::-1]]), None, tn * .9, 20)


def net(k, b, a, w=3.2, h=2.3):
    """A fishing net hung between two poles to be mended, its floats and its stones."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    for s in (-1, 1):
        k.log(b + v * s * w / 2 - A(0, 0, .1), b + v * s * (w / 2 + .06) + A(0, 0, h + .25), .085, .065, .008, 7, .95, 1)
        k.log(b + v * s * w / 2 + A(0, 0, h * .6), b + v * s * w / 2 - u * .8, .05, .05, .004, 6, .85, 0)
    n, m = 9, 6
    pt = lambda i, j: b + v * (w / 2) * (-1 + 2 * i / n) + A(0, 0, h - .05 - (h - .35) * j / m - .22 * (1 - (2 * i / n - 1) ** 2) * (1 - .3 * j / m)) + u * (.10 * math.sin(i * 1.3 + j) * math.sin(math.pi * i / n) + .12 * j / m)
    for i in range(0, n + 1):
        k.tube('le_plain', np.array([pt(min(n, max(0, i + (j % 2) * .5)), j) for j in range(m + 1)]), .011, 3, A(.9, .80, .55), 1, cap=False)
        if i < n:
            k.tube('le_plain', np.array([pt(max(0, min(n, i + 1 - (j % 2) * .5)), j) for j in range(m + 1)]), .011, 3, A(.9, .80, .55), 1, cap=False)
    k.rope(np.array([pt(i, 0) for i in range(n + 1)]), .025, 5)
    k.rope(np.array([pt(i, m) for i in range(n + 1)]), .022, 5)
    for i in range(1, n, 2):
        k.ball('le_plain', pt(i, 0) + A(0, 0, .02), .085, [A(1.35, .55, .20), A(1.5, 1.3, .8)][i // 2 % 2], 8, 5)
        k.ball('le_plain', pt(i, m), .06, A(.5, .5, .5), 6, 4)


def pots(k, b, a, seed=1):
    """Traps for crabs, wound of withies, one on another, a float on its line beside."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    for i, (x, y, z) in enumerate(((-.42, 0, 0), (.42, .05, 0), (0, .02, .56))):
        c = b + v * x + u * y + A(0, 0, z)
        k.lathe('le_straw', [(.30, 0), (.40, .08), (.42, .30), (.33, .50), (.14, .56), (.12, .50)], c, 12, HONEY * (.85 + .12 * i), None, 60, None)
        for q in (.10, .34):
            t = np.linspace(0, TAU, 13)
            k.tube('po_rope', c + np.stack([np.cos(t) * .425, np.sin(t) * .425, np.full(13, q)], 1), .022, 4, .9, 3, cap=False)
    k.rope([b + v * .95 + u * .3 + A(0, 0, .05), b + v * .6 + u * .5 + A(0, 0, .04), b + v * .45 + A(0, 0, .3)], .02, 4)
    k.ball('le_plain', b + v * 1.02 + u * .32 + A(0, 0, .13), .13, A(1.35, .5, .18), 9, 6)


def shells(k, b, a, seed=1):
    """Great shells and a star or two, gathered."""
    r = np.random.default_rng(seed)
    b = np.array(b, float)
    for i in range(3):
        c = b + az(a + i * 2.1) * (.10 + .32 * (i > 0))
        h = .62 - .15 * i
        t = np.linspace(0, 1, 20)
        w = t * TAU * 2.6
        q = np.stack([np.cos(w) * .30 * h * (1 - t) ** .8, np.sin(w) * .30 * h * (1 - t) ** .8, h * (.20 + .8 * t)], 1)
        k.tube('le_plain', c + q, .20 * h * (1 - t) ** .75 + .012, 7, [A(1.6, 1.15, .85), A(1.5, .85, .75), A(1.2, 1.25, 1.2)][(i + seed) % 3], 1, .02, cap=True, crease=60)
    star(k, b + az(a + 1.2) * .75 + A(0, 0, .02), A(0, 0, 1), .22, A(1.35, .62, .22))


def flower(k, c, R=1.1, tone=ROSE, seed=1, leaf=True):
    """A water lily in bloom: pointed petals in three rounds, its heart gold."""
    c = np.array(c, float)
    if leaf:
        k.lily(c, R * 1.5, seed, seed * 1.3)
    for q, (n, r0, up, L) in enumerate(((9, .20, .30, 1.0), (8, .15, .75, .86), (6, .08, 1.5, .66))):
        for i in range(n):
            a = TAU * (i + .5 * (q % 2)) / n
            e, s = az(a), az(a + math.pi / 2)
            d = unit(e + A(0, 0, up))
            nn = np.cross(s, d)
            V = np.array([c + e * r0 * R + A(0, 0, .01)] + [c + e * r0 * R + A(0, 0, .01) + d * L * R * t + s * w * R * g + nn * (-.05 * R * (1 - abs(g)) + .16 * R * t * t) for t, w in ((.35, .20), (.70, .18)) for g in (-1, 0, 1)] + [c + e * r0 * R + A(0, 0, .01) + d * L * R + nn * .18 * R])
            f = np.array([(0, 1, 2), (0, 2, 3), (1, 4, 5), (1, 5, 2), (2, 5, 6), (2, 6, 3), (4, 7, 5), (5, 7, 6)])
            col = np.vstack([[tone * .8], np.tile(tone, (3, 1)), np.tile(tone * 1.12, (3, 1)), [WHITE]])
            k.put('le_plain', V, np.vstack([f, f[:, ::-1]]), None, col, 60)
    k.ball('le_plain', c + A(0, 0, .12 * R), .17 * R, SUN, 8, 5)


def boatribs(k, b, a):
    """A canoe being built: its keel on two trestles, half its ribs in."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    z = .78
    X = np.linspace(-2.3, 2.3, 13)
    prof = lambda x: (z + .62 * (abs(x) / 2.3) ** 3, .62 * (1 - (abs(x) / 2.3) ** 2.4))
    k.tube('po_wood', np.array([b + v * x + A(0, 0, prof(x)[0] - .02) for x in X]), .085, 7, 1.0, 1.5, .01, cap=True)
    for i, x in enumerate(X[1:-1]):
        h0, w = prof(x)
        t = np.linspace(-1, 1, 9)
        k.tube('po_wood', np.array([b + v * x + u * w * math.sin(q * 1.35) / math.sin(1.35) + A(0, 0, h0 + .62 * (1 - math.cos(q * 1.35)) / (1 - math.cos(1.35)) * (1 if w > .15 else .5)) for q in t]), .035, 5, 1.1, 1.5, 0, cap=True)
    for s in (-1, 1):
        k.tube('po_wood', np.array([b + v * x + u * s * prof(x)[1] + A(0, 0, prof(x)[0] + .62) for x in X[1:-1]]), .045, 6, 1.1, 1.5, 0, cap=True)
        k.log(b + v * s * 1.15 - u * .7, b + v * s * 1.15 + u * .25 + A(0, 0, z + .08), .06, .05, 0, 6, .85, 0)
        k.log(b + v * s * 1.15 + u * .7, b + v * s * 1.15 - u * .25 + A(0, 0, z + .08), .06, .05, 0, 6, .85, 0)
        k.log(b + v * s * 1.15 - u * .45 + A(0, 0, .32), b + v * s * 1.15 + u * .45 + A(0, 0, .32), .045, .04, 0, 6, .85, 0)


def basin(k, b, h=.72):
    """A clam's great shell on a stump, the sea in it."""
    b = np.array(b, float)
    k.log(b, b + A(0, 0, h * .7), .26, .22, .02, 8, .85, 0)
    m, V, f = 22, [], []
    for q, (r, z) in enumerate(((.12, .0), (.42, .10), (.66, .30))):
        for i in range(m):
            t = TAU * i / m
            w = 1 + (.10 if i % 2 else 0) * q / 2
            V.append(b + A(math.cos(t) * r * w, math.sin(t) * r * w, h * .68 + z))
    f = np.array([y for q in range(2) for i in range(m) for j in ((i + 1) % m,) for y in ((q * m + i, q * m + j, (q + 1) * m + j), (q * m + i, (q + 1) * m + j, (q + 1) * m + i))])
    V = np.array(V)
    c = np.repeat([[1.1, .8, .7], [1.5, 1.2, 1.0], [1.9, 1.7, 1.5]], m, 0)
    k.put('le_plain', V, f, None, c, 40)
    k.put('le_plain', V + A(0, 0, .03), f[:, ::-1], None, c * .95, 60)
    W = np.vstack([V[2 * m:] * [1, 1, 0] + A(0, 0, V[2 * m, 2] - .07), [A(b[0], b[1], V[2 * m, 2] - .07)]])
    W[:-1, :2] = b[:2] + (W[:-1, :2] - b[:2]) * .84
    k.put('le_plain', W, np.array([(i, (i + 1) % m, m) for i in range(m)]), None, A(.35, 1.0, 1.15), 60)


net_w = lambda b, a, w=3.2, h=2.3: [_box(b, a, .18, w / 2 + .1, h)]
fishrack = solid(fishrack, lambda b, a, n=7: [_box(b, a, .5, 1.75, 2.1)])
net = solid(net, net_w)
pots = solid(pots, lambda b, a, seed=1: [_box(b, a, .42, .85, 1.0)])
shells = solid(shells, lambda b, a, seed=1: [_round(b, .55, .5)])
boatribs = solid(boatribs, lambda b, a: [_box(b, a, .75, 2.4, 1.5)])
basin = solid(basin, lambda b, h=.72: [_round(b, .55, h + .3)])
coral = solid(coral, lambda b, h, *_: [_round(b, .3, h * .5)] if h > 1.2 else [])


# ---------------------------------------------------------------------------------------------------- a pad
def lanterns(k, ends, d):
    """A light each side of a way's end, on the leaf `d`."""
    for p, u in ends:
        if math.hypot(p[0] - d['c'][0], p[1] - d['c'][1]) < d['r'] + .5:
            b = at3(p[:2], d['z'])
            part(k, lambda o: o.lantern(b, u), d['z'])
            SOLIDS.append([round(float(v), 3) if not isinstance(v, str) else v for v in _round(b, .22, 3.3)])


def leafpiece(k, d, extra=(), skip=()):
    fl = d['z'] < 1
    part(k, lambda o: o.pad(d, shade_of(d, extra), not fl))
    if not fl:
        part(k, lambda o: o.stalk(d, d['bed']))
    for b in P['ways']:
        if b['a'] == d['id']:
            ends = []
            part(k, lambda o: ends.append(o.planks(b, b['bed'], clear=4.6 if (b['a'], b['b']) == ('square', 'field') else 0)))   # (the field's gate and its name seen)
            ends, posts = ends[0]
            SOLIDS.extend([_round(A(x, y, z0), .22, z1 - z0) for x, y, z0, z1 in posts])
            if (b['a'], b['b']) not in skip:
                lanterns(k, ends[:1], D[b['a']]), lanterns(k, ends[1:], D[b['b']])


def places(d, sizes, inset=1.75):
    """Where things stand on a leaf: round its rim, clear of its houses, the open ground before their doors, its ways and its cleft."""
    busy = [(x, y, r) for x, y, r in domes(d)]
    for h in d['huts']:
        t = rad(h['look'])
        for q in (4.4, 6.4, 8.4):
            busy.append((h['x'] + math.cos(t) * q * (1.6 if h['m'] == 'nokama' else 1), h['y'] + math.sin(t) * q * (1.6 if h['m'] == 'nokama' else 1), 1.9))
    c = np.array(d['c'])
    for g, _ in d['gaps']:
        for q in (d['r'], d['r'] - 2.4, d['r'] - 4.8):
            busy.append((*(c + az(rad(g))[:2] * q), 2.9))
    cl = c + az(rad(d['cleft']))[:2] * d['r']
    busy.append((*cl, 1.6))
    if d['id'] == 'w3':                                               # (the water wheel's place: 09_structures.py)
        busy.append((*(c + az(rad(P['wheel']))[:2] * (d['r'] - 1)), 2.4))
    out = []
    for s in sizes:
        best = max(((a, ins) for a in range(0, 360, 4) for ins in (0, .8, 1.8)), key=lambda q: min([math.hypot(*(c + az(rad(q[0]))[:2] * (d['r'] - inset - s * .55 - q[1]) - [x, y])) - r - s for x, y, r in busy]) - .25 * q[1])
        a, ins = best
        p = c + az(rad(a))[:2] * (d['r'] - inset - s * .55 - ins)
        room = min(math.hypot(*(p - [x, y])) - r - s for x, y, r in busy)
        if room < -.15:
            print('  no room on', d['id'], 'for a thing of', s, round(room, 2))
            out.append(None)
            continue
        busy.append((*p, s + .45))
        out.append((at3(p, d['z']), rad(a) + math.pi))
    return out


KIT = dict(
    bench=(1.25, lambda o, b, a: bench(o, b, a)), rack=(1.75, lambda o, b, a: fishrack(o, b, a)), net=(1.75, lambda o, b, a: net(o, b, a)), pots=(1.05, lambda o, b, a: pots(o, b, a)),
    loom=(1.4, lambda o, b, a: loom(o, b, a)), shells=(.8, lambda o, b, a: shells(o, b, a, int(abs(b[0])) % 3)), jars=(.85, lambda o, b, a: (jar(o, b, .95, A(.42, .72, .82)), jar(o, b + az(a + 1.4) * .75, .65, A(.95, .55, .32)))),
    fruit=(.75, lambda o, b, a: fruit(o, b, .45, .45, int(abs(b[1])) % 5, 9, 2)), basin=(.75, lambda o, b, a: basin(o, b)), coral=(.8, lambda o, b, a: (coral(o, b, 1.9, int(abs(b[0]))), coral(o, b + az(a + 1.2) * .6, 1.0, 4, A(1.3, .80, .28)))),
    bloom=(1.0, lambda o, b, a: flower(o, b, .62, [ROSE, WHITE, SUN][int(abs(b[0] + b[1])) % 3], int(abs(b[0])))), coil=(.6, lambda o, b, a: rope_coil(o, b)), boat=(2.5, lambda o, b, a: boatribs(o, b, a)),
    table=(1.2, lambda o, b, a: (table(o, b, a), fruit(o, b + A(0, 0, .9), .22, .16, 3, 6, 3), jar(o, b + az(a + math.pi / 2) * .6 + A(0, 0, .88), .32, A(.42, .72, .82)))), stall=(2.35, lambda o, b, a: stall(o, b, a, 0)))
LIFE = dict(shore=['stall', 'pots', 'jars', 'bench'], nokama=['basin', 'bench', 'shells', 'bloom', 'bench', 'bloom', 'jars'], w1=['loom', 'bench', 'jars', 'bloom'], w2=['net', 'pots', 'shells'], w3=['rack', 'coil', 'bench'],
            w4=['loom', 'bloom', 'jars'], w5=['boat', 'coil', 'pots'], n1=['table', 'bench', 'fruit', 'bloom'], n2=['loom', 'shells', 'bench'], n3=['basin', 'bench', 'bloom'], n4=['rack', 'bench', 'jars'], n5=['net', 'coral', 'bench'],
            watch=['bench', 'bloom'], e1=['table', 'bench', 'jars', 'bloom'], e2=['net', 'rack', 'pots'], e3=[])


def life(k, d, names):
    for n, q in zip(names, places(d, [KIT[n][0] for n in names])):
        if q:
            part(k, lambda o: KIT[n][1](o, *q), d['z'])


def quarter(k, n):
    leafpiece(k, D[n])
    life(k, D[n], LIFE[n])


# ---------------------------------------------------------------------------------------------------- the square
def greatleaf(k, p, a, H=7.6, W=5.2, over=4.6, tone=KELP, seed=1, stem=0.0, curl=2.75):
    """A leaf as tall as a house, risen from the pad's edge and curled over it (the game's square has one): p its foot, a the way it leans; `stem`: how
    much of it stands straight and bare first, `curl` how far round it comes."""
    p, u, v = np.array(p, float), az(a), az(a + math.pi / 2)
    n, m = 15 + int(8 * stem), 13
    t = np.linspace(0, 1, n)
    b_ = np.clip((t - stem) / (1 - stem), 0, 1)
    th = b_ ** 1.25 * curl + .12 * (b_ <= 0)
    P_ = np.zeros((n, 2))
    ds = 1.32 * H / (n - 1)
    for i in range(1, n):
        P_[i] = P_[i - 1] + [ds * math.sin(th[i] - .12) * (over / 4.0), ds * math.cos(th[i] - .12)]
    w = W * np.interp(b_, [0, .08, .25, .5, .75, .92, 1], [.16 if not stem else .07, .42, .80, 1, .84, .42, .04])
    x = np.linspace(-1, 1, m)
    V, U, C = [], [], []
    for i in range(n):
        c = p + u * P_[i, 0] + A(0, 0, P_[i, 1])
        T = u * math.sin(th[i] - .12) + A(0, 0, math.cos(th[i] - .12))
        N = np.cross(v, T)
        N = N if N @ u > 0 or i > n // 2 else -N
        for j in range(m):
            V.append(c + v * w[i] * x[j] + u * (.20 * w[i] * x[j] ** 2) + (.09 * math.cos(x[j] * 14) * min(1, w[i] / 3)) * unit(np.cross(T, v)))
            U.append(sheet('bark', .5 + .48 * x[j], t[i] * H * 1.32 / 6.0))
            C.append(np.asarray(tone) * (.62 + .46 * t[i]) * (1.12 if abs(x[j]) < .1 else 1))
    V, U, C = np.array(V), np.array(U), np.array(C)
    f = np.array([y for i in range(n - 1) for j in range(m - 1) for b in (i * m + j,) for y in ((b, b + 1, b + m + 1), (b, b + m + 1, b + m))])
    k.raw(V, f, U[f], C, 70), k.raw(V + 1e-4, f[:, ::-1], U[f[:, ::-1]], C * [1.05, 1.0, .85], 70)
    mid = np.array([V[i * m + m // 2] for i in range(n)])
    k.tube('le_plain', mid, np.linspace(.26, .04, n), 7, A(.62, .92, .32), 1, cap=True)
    for s in (-1, 1):
        e = np.array([V[i * m + (m - 1 if s > 0 else 0)] for i in range(n)])
        k.tube('le_plain', e, .045, 5, A(.80, 1.15, .42), 1, cap=True)


def square(k):
    d = D['square']
    leafpiece(k, d, [(0, 0, 4.2)])
    z = d['z']
    # the curled leaf and the mat under it, where the village sits together
    a = rad(52)
    part(k, lambda o: greatleaf(o, at3(az(a) * 19.6, z - .1), a + math.pi, 8.2, 5.6, 4.4), z)
    c = az(a) * 15.0
    part(k, lambda o: (o.mat(at3(c, z), 3.4, A(1.25, 1.12, .62)), [bench(o, at3(c + az(a + s) * 4.3, z), a + s + math.pi, 2.2) for s in (1.25, -1.25)], table(o, at3(c + az(a) * 1.2, z), a + math.pi, 1.7, 1.0, .5), fruit(o, at3(c + az(a) * 1.2, z + .56), .30, .22, 1, 8, 2)), z)
    SOLIDS.append(_round(at3(az(a) * 19.5, z), .7, 5.5))
    part(k, lambda o: o.mat(at3((0, 0), z), 6.4, A(1.12, 1.08, .74)), z)      # (under the Suva)
    # its sellers, their counters to the middle
    for t, kind in ((117, 0), (232, 1)):
        part(k, lambda o: stall(o, spot(d, t, 16.6), rad(t) + math.pi, kind), z)
    part(k, lambda o: (pots(o, spot(d, 134, 18.8), rad(134) + math.pi), jar(o, spot(d, 101, 18.9), .9, A(.42, .72, .82)), jar(o, spot(d, 104.5, 18.2), .6, A(.95, .55, .32))), z)
    # the weavers and the fishers
    part(k, lambda o: (loom(o, spot(d, 292, 18.3), rad(292) + math.pi), bench(o, spot(d, 303, 18.6), rad(303) + math.pi), fishrack(o, spot(d, 169, 18.7), rad(169) + math.pi), net(o, spot(d, 212, 18.7), rad(212) + math.pi)), z)
    part(k, lambda o: (basin(o, spot(d, 30, 18.4)), bench(o, spot(d, 350, 18.8), rad(350) + math.pi), shells(o, spot(d, 342, 18.6), 1), flower(o, spot(d, 249, 18.9), .75, ROSE, 3), flower(o, spot(d, 76, 19.6), .65, WHITE, 5), flower(o, spot(d, 281, 19.8), .55, SUN, 7)), z)
    for t in (20, 72, 128, 200, 248, 310):                            # a ring of lights
        b = spot(d, t, 11.4)
        part(k, lambda o: o.lantern(b, -az(rad(t)), 3.5), z)
        SOLIDS.append(_round(b, .22, 3.5))


# ---------------------------------------------------------------------------------------------------- the Kolhii field
def hoop(k, b, a):
    """A Kolhii goal: a ring of bent wood on two stout posts, its net behind."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    c, R = b + A(0, 0, 2.15), 1.45
    t = np.linspace(0, TAU, 33)
    ring = lambda r, o, z=0.0: c + u * o + (np.cos(t)[:, None] * v + np.sin(t)[:, None] * A(0, 0, 1)) * r + A(0, 0, z)
    k.tube('po_wood', ring(R, 0), .17, 8, 1.05, 1.5, .01, cap=False, seed=5)
    for i in range(0, 32, 4):
        q = ring(R, 0)
        k.lash(q[i], q[i + 1] - q[i - 1 if i else 31], .18, 3, .035)
        k.ball('le_plain', ring(R, .19)[i + 2], .075, AQUA * 1.1, 7, 5)
    for s in (-1, 1):
        k.log(b + v * s * 1.78 - A(0, 0, .3), b + v * s * 1.66 + A(0, 0, 4.1), .20, .15, .01, 8, 1.0, 1)
        k.lash(b + v * s * 1.68 + A(0, 0, 2.15), A(0, 0, 1), .23, 4, .04)
        k.log(b - u * 1.5 + v * s * 1.3, b + v * s * 1.70 + A(0, 0, 2.9), .10, .085, .006, 7, .88, 0)
    k.log(b - v * 2.2 + A(0, 0, 3.92), b + v * 2.2 + A(0, 0, 3.92), .12, .11, .006, 7, .95, 1)
    for i in range(12):                                               # the net, a sack behind it
        q = TAU * i / 12
        P_ = [c + (math.cos(q) * v + math.sin(q) * A(0, 0, 1)) * R * .95 * w - u * o for w, o in ((1, .05), (.86, .55), (.55, .95), (.2, 1.10))]
        k.tube('le_plain', np.array(P_), .016, 3, A(1.3, 1.2, .9), 1, cap=False)
    for w, o in ((.86, .55), (.55, .95), (.2, 1.10)):
        k.tube('le_plain', np.array([c + (math.cos(q) * v + math.sin(q) * A(0, 0, 1)) * R * .95 * w - u * o for q in TAU * np.arange(13) / 12]), .016, 3, A(1.3, 1.2, .9), 1, cap=False)


hoop = solid(hoop, lambda b, a: [_box(b, a, .22, .30, 4.0, 0, s * 1.70) for s in (-1, 1)] + [_box(b, a, .75, 1.5, 3.7, -.62)])


def gate(k, b, a, w=3.55, h=7.0):
    """The great gate of the field: two bundled masts and a planked arch over them, its name in Matoran letters; `a` the way it is walked."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    for s in (-1, 1):
        f = b + v * s * (w + .45)
        for i, (x, y, r, hh) in enumerate(((0, 0, .34, h + .9), (.42, .28, .22, h - .1), (.42, -.28, .22, h - .3), (-.34, .30, .19, h - .8), (-.34, -.30, .19, h - 1.0))):
            q = f + v * s * x + u * y
            k.log(q - A(0, 0, .5), q + v * s * .06 * hh * .3 + A(0, 0, hh), r, r * .8, .01, 9, .98 - .04 * i, 2)
        for z in (.8, 2.9, 5.0):
            wrap_ = MultiPoint([(x + .018 * z + math.cos(q) * r, y + math.sin(q) * r) for x, y, r in ((0, 0, .35), (.42, .28, .23), (.42, -.28, .23), (-.34, .30, .20), (-.34, -.30, .20)) for q in TAU * np.arange(12) / 12]).convex_hull
            for j in range(4):                                            # (rope drawn tight round the five of them)
                k.tube('po_rope', np.array([f + v * s * x + u * y + A(0, 0, z + (j - 1.5) * .11) for x, y in wrap_.simplify(.015).exterior.coords]), .055, 6, 1.0, 5.5, cap=False, seed=j)
        k.lathe('le_plain', [(1.25, -.1), (1.2, .25), (.95, .42), (.5, .5)], f, 14, A(.46, .56, .60), None, 40)
        coral(k, f + v * s * 1.5 + u * .5, 1.7, 3 + s), coral(k, f + v * s * 1.35 - u * .7, 1.1, 7 + s, A(1.3, .80, .28))
        k.buoy(f - v * s * .75 + A(0, 0, h - 1.15), .32)
        k.log(f + A(0, 0, h - 1.1), f - v * s * .95 + A(0, 0, h - 1.05), .07, .06, 0, 6, .95, 1)
    n = 17                                                            # the arch: planks side by side between two bent beams
    t = np.linspace(-1, 1, n)
    X = (w + 1.55) * t
    zc = h + .35 + 1.15 * (1 - t ** 2)
    for y in (-.24, .24):
        for dz, r in ((-1.0, .13), (.98, .15)):
            k.tube('po_wood', np.array([b + v * x + u * y + A(0, 0, z + dz * (1 - .12 * q * q)) for x, z, q in zip(X, zc, t)]), r, 7, 1.02, 1.5, .01, cap=True, seed=4)
    r = np.random.default_rng(6)                                      # its planks, its name cut into both their faces, over the joints as they come
    arch = lambda x: np.interp(np.abs(x) / (w + 1.55), np.linspace(0, 1, 9), 1.15 * (1 - np.linspace(0, 1, 9) ** 2))
    name = words(['GA KORO', 'KOLHII FIELD'], .575, rowh=1.42, bend=arch, bold=.02)
    H = .125                                                          # (half the planks' thickness)
    for i in range(n - 1):
        x0, x1 = X[i] + .008, X[i + 1] - .008
        hh = .965 * (1 - .12 * ((t[i] + t[i + 1]) / 2) ** 2)
        z = (zc[i] + zc[i + 1]) / 2 - (h + .35)
        tone, lift = r.uniform(.84, 1.08), r.uniform(-.012, .012)
        for g in (-1, 1):                                             # (x to the reader's right: turned about for the far face)
            a0, a1 = (x0, x1) if g < 0 else (-x1, -x0)
            c = (a0 + a1) / 2
            mid = b + v * (-c if g > 0 else c) + u * g * (H + lift) + A(0, 0, h + .35)
            o = -u if g < 0 else u
            if np.cross(A(0, 0, 1), o) @ v * (1 if g < 0 else -1) < 0:
                c, a0, a1 = -c, -a1, -a0
            k.carved(affinity.translate(box(a0, z - hh, a1, z + hh), -c, 0), affinity.translate(name, -c, 0), mid, o, .075, (x1 - x0) * 1.04, tone, part=(i % 4, 4))
        q = [b + v * x + u * y + A(0, 0, h + .35 + e) for x, e in ((x0, z - hh), (x1, z - hh), (x1, z + hh), (x0, z + hh)) for y in (-H + .01, H - .01)]
        f = np.array([y for a_ in range(4) for d in ((a_ + 1) % 4,) for y in ((a_ * 2, d * 2, d * 2 + 1), (a_ * 2, d * 2 + 1, a_ * 2 + 1))])
        V = np.array(q)
        nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
        f[(nn * (V[f].mean(1) - V.mean(0))).sum(1) < 0] = f[(nn * (V[f].mean(1) - V.mean(0))).sum(1) < 0][:, ::-1]
        k.raw(V, f, sheet('board', np.tile([.1, .9], 4), np.repeat([0, 0, .6, .6], 2), (i % 4, 4))[f], tone * .8, 20)
    for s in (-1, 1):                                                 # sea stars and a shell over it
        for g in (-1, 1):                                             # (on the outer posts, which they reach round)
            star(k, b + v * s * (w + .97) + A(0, 0, h - .8) + u * g * .455, u * g, .32, A(1.35, .62, .22))


gate = solid(gate, lambda b, a, w=3.55, h=7.0: [_round(np.array(b) + az(a + math.pi / 2) * s * (w + .5), .85, h) for s in (-1, 1)])


def line(k, P_, z, w=.10, closed=False, tone=A(1.9, 1.95, 1.7)):
    """A line laid on the field: a cord of pale rush, flat."""
    P_ = np.array([[p[0], p[1], z] for p in P_], float)
    T = np.roll(P_, -1, 0) - np.roll(P_, 1, 0) if closed else np.gradient(P_, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    S = np.stack([-T[:, 1], T[:, 0], T[:, 0] * 0], 1)
    n = len(P_)
    V = np.vstack([P_ + S * w - A(0, 0, .03), P_ + A(0, 0, .035), P_ - S * w - A(0, 0, .03)])
    e = [(i, (i + 1) % n) for i in range(n if closed else n - 1)]
    f = np.array([y for i, j in e for q in (0, n) for y in ((q + i, q + n + i, q + n + j), (q + i, q + n + j, q + j))])
    nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    f[nn[:, 2] < 0] = f[nn[:, 2] < 0][:, ::-1]
    k.put('le_plain', V, f, None, tone, 60)


def stand(k, d, a, wide=26, rows=2):
    """Where they watch from: two steps of logs, bowed with the leaf's edge, a leaf for shade over them,
    clear of whoever stands on the upper one (a Matoran is 1.74 m, the step 1.0: the owner, 2026-12-24)."""
    z = d['z']
    c = at3(d['c'], z)
    q = np.linspace(a - rad(wide) / 2, a + rad(wide) / 2, 7)
    for i in range(rows):
        R, h = d['r'] - 3.9 + 1.15 * i, .50 + .50 * i
        for o in (-.17, .17):
            k.tube('po_wood', np.array([c + az(t) * (R + o) + A(0, 0, h - .16) for t in q]), .165, 7, 1.0, 1.5, .01, cap=True, seed=i)
        for t in q[::2]:
            k.log(c + az(t) * R - A(0, 0, .1), c + az(t) * R + A(0, 0, h - .22), .15, .13, .01, 7, .82, 0)
    for s in (-1, 1):
        greatleaf(k, c + az(a + s * rad(wide) * .27) * (d['r'] - 1.5) - A(0, 0, .1), a + math.pi, 5.3, 2.55, 3.0, KELP * [1, 1.05, 1][s + 1], stem=.36, curl=1.95)


def pennant(k, b, h, col, a):
    """A tall pole with a long streamer of a team's colour."""
    b = np.array(b, float)
    k.log(b - A(0, 0, .3), b + A(0, 0, h), .13, .07, .01, 7, .98, 2)
    k.winding(b + A(0, 0, h - .35), (0, 0, 1), .10, 3, .03)
    t = np.linspace(0, 1, 11)
    u = az(a)
    n = np.cross(A(0, 0, 1), u)
    X = b + A(0, 0, h - .75) + u * (3.4 * t)[:, None] - A(0, 0, 1) * (.9 * t ** 1.4)[:, None] + n * (.22 * np.sin(t * 8))[:, None]
    w = (.52 * (1 - .75 * t))[:, None]
    V = np.vstack([X + A(0, 0, 1) * w, X, X - A(0, 0, 1) * w])
    f = np.array([y for q in (0, 11) for i in range(10) for y in ((q + i, q + 11 + i, q + 12 + i), (q + i, q + 12 + i, q + 1 + i))])
    c = np.vstack([np.tile(np.asarray(col), (11, 1)), np.tile(WHITE, (11, 1)), np.tile(np.asarray(col), (11, 1))])
    k.put('le_plain', V, f, None, c, 60), k.put('le_plain', V + n * .004, f[:, ::-1], None, c, 60)


pennant = solid(pennant, lambda b, h, *_: [_round(b, .16, h)])


def field(k):
    d = D['field']
    z = d['z']
    c = at3(d['c'], z)
    leafpiece(k, d, (), ())
    ax = rad(268)                                                     # four goals, one in the middle of each side, facing in, as Po-Koro's (the owner); the ways come in between them
    G = 19.2
    part(k, lambda o: [hoop(o, c + az(ax + i * math.pi / 2) * G, ax + i * math.pi / 2 + math.pi) for i in range(4)], z)

    def lines(o):
        t = np.linspace(0, TAU, 73)[:-1]
        zz = z + .13
        line(o, [c + az(q) * 20.6 for q in t], zz, .11, True)
        line(o, [c + az(q) * 5.0 for q in t[::2]], zz, .11, True)
        for i in range(4):
            v = az(ax + (i + .5) * math.pi / 2)                       # (the sides' quarters, parted from the middle's ring out)
            line(o, [c + v * s for s in np.linspace(5.1, 20.5, 9)], zz, .11)
            e = c + az(ax + i * math.pi / 2) * G
            line(o, [e + az(ax + i * math.pi / 2 + math.pi + q) * 6.0 for q in np.linspace(-1.42, 1.42, 25)], zz, .11)
        o.lathe('le_plain', [(1.05, -.06), (1.0, .06), (.02, .08)], c + A(0, 0, .10), 18, A(.55, .95, 1.05))
    part(k, lines)
    g = [q for q, w in d['gaps'] if w == 'square_field'][0]
    part(k, lambda o: gate(o, c + az(rad(g)) * (d['r'] - 1.6), rad(g) + math.pi), z)
    for t in (205, 325, 65):
        part(k, lambda o: stand(o, d, rad(t)), z)
        for i in (-1, 0, 1):
            b = c + az(rad(t) + rad(8.5) * i) * (d['r'] - 3.3)
            SOLIDS.append([*_box(b, rad(t) + rad(8.5) * i, .85, 2.0, .95)])
    for t, col in ((182, BLUE), (228, A(1.5, .32, .12)), (302, A(1.3, .75, .25)), (348, BLUE), (88, A(.35, 1.1, .25)), (42, A(1.6, .9, .2))):
        part(k, lambda o: pennant(o, c + az(rad(t)) * (d['r'] - 1.7), 7.6, col, rad(20)), z)
    part(k, lambda o: (rope_coil(o, spot(d, 170, 24.6)), basin(o, spot(d, 135, 24.4)), bench(o, spot(d, 126, 24.6), rad(126) + math.pi), bench(o, spot(d, 112, 24.6), rad(112) + math.pi)), z)
    for t in (120, 100, 255, 281, 10):
        b = c + az(rad(t)) * (d['r'] - 1.9)
        part(k, lambda o: o.lantern(b, -az(rad(t)), 4.0), z)
        SOLIDS.append(_round(b, .22, 4.0))


# ---------------------------------------------------------------------------------------------------- the boats
def crane(k, b, a):
    """The dock's crane: a mast and its boom of driftwood, a great wheel to wind it, a net of the catch at its hook. a: over the water."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    top = b + A(0, 0, 7.4)
    k.log(b - A(0, 0, .5), top, .30, .22, .01, 9, .98, 2)
    for q in (2.3, 4.0):
        for s in (1, -1):
            k.log(b + az(a + s * q) * 1.9 - A(0, 0, .1), b + A(0, 0, 3.4), .13, .11, .006, 7, .88, 1)
    k.winding(b + A(0, 0, 3.35), (0, 0, 1), .32, 4, .05)
    tip = b + u * 6.2 + A(0, 0, 7.9)
    heel = b - u * 2.4 + A(0, 0, 5.0)
    k.log(heel, tip, .19, .12, .008, 8, 1.0, 2)
    k.lash(b + A(0, 0, 5.85), np.cross(unit(tip - heel), v), .30, 4, .05)
    for s in (-1, 1):
        k.rope([top + v * s * .12, tip - u * .3], .03, 5, .02, 5)
        k.rope([top + v * s * .12, heel], .03, 5, .02, 5)

    def wheel(c, ax, R, n=8, w=.10):
        e, f = LC.frame(ax) if hasattr(LC, 'frame') else (u, A(0, 0, 1))
        t = np.linspace(0, TAU, 25)
        k.tube('po_wood', c + (np.cos(t)[:, None] * e + np.sin(t)[:, None] * f) * R, w, 7, 1.0, 1.5, .01, cap=False)
        for i in range(n // 2):
            g = TAU * i / n
            k.log(c - (math.cos(g) * e + math.sin(g) * f) * R * 1.12, c + (math.cos(g) * e + math.sin(g) * f) * R * 1.12, w * .55, w * .5, 0, 6, .95, 0)
        k.log(c - ax * .35, c + ax * .35, w * 1.5, w * 1.5, 0, 8, .8, 0)
    w0 = b - u * .1 + v * .62 + A(0, 0, 1.75)
    wheel(w0, v, 1.05), wheel(tip - u * .25 - A(0, 0, .42), v, .30, 6, .055), wheel(b + u * .34 + A(0, 0, 6.35), v, .26, 6, .05)
    hook = tip - u * .02 - A(0, 0, 4.4)
    k.rope([w0 + A(0, 0, .30), b + u * .60 + v * .1 + A(0, 0, 6.35), tip - u * .3 - A(0, 0, .12), tip + u * .05 - A(0, 0, .42), hook], .035, 5)
    k.ball('le_plain', hook - A(0, 0, .85), .72, A(.55, .85, 1.0), 10, 7, (1, 1, .9))         # (the catch, in its net)
    r = np.random.default_rng(4)
    for i in range(26):
        q, h = r.uniform(0, TAU), r.uniform(-.9, .8)
        e = A(math.cos(q) * math.sqrt(1 - h * h), math.sin(q) * math.sqrt(1 - h * h), h * .9)
        k.ball('le_plain', hook - A(0, 0, .85) + e * .66, .15, [A(.6, .95, 1.15), A(1.3, .9, .5), A(1.1, 1.2, 1.2)][i % 3], 6, 4, (1.3, .8, 1))
    for i in range(9):
        q = TAU * i / 9
        t = np.linspace(-1.5, 1.25, 7)
        k.tube('po_rope', np.vstack([hook - A(0, 0, .85) + az(q) * (np.cos(t) * .80)[:, None] + A(0, 0, 1) * (np.sin(t) * .74)[:, None], [hook]]), .02, 3, .9, 2, cap=False)


crane = solid(crane, lambda b, a: [_round(b, .55, 7), _box(b, a, .5, .5, 2.8, -.1, .7)])


def dock(k):
    d = D['e3']
    z = d['z']
    leafpiece(k, d)
    e = at3(d['c'], z)
    a = rad(P['crane'])                                                    # the crane's side: over the deep water
    part(k, lambda o: crane(o, e + az(a) * (d['r'] - 2.6), a), z)
    a2 = rad(P['stage'])                                                    # a landing stage out from the leaf, low, for the canoes
    u, v = az(a2), az(a2 + math.pi / 2)
    p, q = e + u * d['r'], e + u * (d['r'] + 9)
    part(k, lambda o: o.planks(dict(p=p, q=q, span=9.0), d['bed'], True), z)
    part(k, lambda o: (pots(o, spot(d, 278, 10.8), rad(278) + math.pi), rope_coil(o, spot(d, 326, 10.8)), net(o, spot(d, 345, 10.4), rad(345) + math.pi), fishrack(o, spot(d, 172, 10.4), rad(172) + math.pi), jar(o, spot(d, 88, 10.6), .9, A(.42, .72, .82)), bench(o, spot(d, 105, 10.6), rad(105) + math.pi)), z)


def shore(k):
    quarter(k, 'shore')
    b = P['beach']
    ends = []
    p, q = np.array(b['p'], float), np.array(b['q'], float)
    q[2] += .10
    part(k, lambda o: ends.extend(o.planks(dict(p=p, q=q, span=b['span'], ), b['bed'], True)[0]))
    lanterns(k, ends, D['shore'])


def nokamas(k):
    """The Turaga's leaf: smaller leaves round it on their own stems, each over the last, sea fans on them; flowers."""
    d = D['nokama']
    leafpiece(k, d)
    r = np.random.default_rng(5)
    h = d['huts'][0]
    back = rad(h['look'] + 180)
    c = at3(d['c'], d['z'])
    for i, (da, R, up) in enumerate(((-1.02, 3.3, 1.6), (-.62, 2.7, 3.3), (-.22, 3.5, 2.2), (.20, 2.6, 4.4), (.60, 3.3, 2.9), (1.02, 2.8, 1.5))):
        a = back + da
        if min(abs(wrap(a - rad(g))) for g, _ in d['gaps']) * d['r'] < R + 2.6:
            continue
        p = c + az(a) * (d['r'] + R * .72) + A(0, 0, up)
        part(k, lambda o: (o.lily(p, R, i + 3, a + math.pi), o.tube('le_stem', np.array([(1 - t) ** 2 * (c + az(a) * (d['r'] - 1) + A(0, 0, -5.0)) + 2 * t * (1 - t) * (c + az(a) * (d['r'] + R * 1.6) + A(0, 0, -3.0)) + t * t * (p - A(0, 0, .06)) for t in np.linspace(0, 1, 9)]), np.linspace(.34, .12, 9), 7, .8, 1.0, cap=False)))
        if i % 2:
            part(k, lambda o: flower(o, p, 1.0, [ROSE, WHITE][i // 2 % 2], i, False))
    life(k, d, LIFE['nokama'])


GROUPS = {**{n: (lambda k, n=n: quarter(k, n)) for n in D}, 'square': square, 'field': field, 'e3': dock, 'shore': shore, 'nokama': nokamas}
if __name__ == '__main__':
    os.makedirs('p', exist_ok=True)
    glow = Ga(5)
    outl = {}
    if '--finish' in sys.argv:                                        # every pad's lights one piece (one draw), what a body stops at and stands on
        g = [np.load(f'p/glow_{n}.npz') for n in GROUPS]
        g = [q for q in g if q.files]
        np.savez('p/city_glow.npz', **{'ga_glow|' + k: np.concatenate([q[str(i)] for q in g]) for i, k in enumerate('pnc')})
        json.dump({'solids': [q for n in GROUPS for q in json.load(open(f'p/solids_{n}.json'))], 'outlines': {n: json.load(open(f'p/outline_{n}.json')) for n in GROUPS}}, open(os.path.join(HERE, '../../matanui/data/ga_koro_things.json'), 'w'))
        sys.exit()
    for name in sys.argv[1:] or GROUPS:
        SOLIDS_at = len(SOLIDS)
        k = Ga(5)
        GROUPS[name](k)
        if 'le_glow' in k.d:
            glow.d.setdefault('le_glow', [[], [], [], []])
            for a, b in zip(glow.d['le_glow'], k.d.pop('le_glow')):
                a.extend(b or [])
        k.save('city_' + name)
        json.dump([[round(float(v), 3) if not isinstance(v, str) else v for v in q] for q in SOLIDS[SOLIDS_at:]], open(f'p/solids_{name}.json', 'w'))
        d = D[name]
        a, out, curl, open_ = Ga(5).shape(d)
        e = out - .15 - .40 * open_
        json.dump(np.round(np.array(d['c']) + np.stack([np.cos(a), np.sin(a)], 1) * e[:, None], 2).tolist(), open(f'p/outline_{name}.json', 'w'))
        np.savez('p/glow_' + name, **{str(i): np.concatenate(v) for i, v in enumerate(glow.d['le_glow']) if v} if glow.d.get('le_glow') else {})
        glow.d.clear()
