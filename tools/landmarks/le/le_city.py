"""Le-Koro's platforms, bridges, stair, lift and what stands on them, from the plan (le_plan.py), a piece for each platform with
the bridges out of it: city_<deck>, city_stair; all their lamps' light in one, city_glow; the lift's basket and rope apart.
Metres from the plaza's middle, x east, y north, z up from its boards: every rope, beam and rail is made between the two things
it really joins.

    cd <work> && PYTHONPATH=<numpy, scipy, shapely> python3 .../le/le_city.py [decks]     # -> p/city_<deck>.npz"""
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import MultiPoint

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from le_kit import A, AMBER, BURNT, CLAY, GLOW, HEMP, HONEY, STRAW, TAU, Le, az, sheet, unit, wrap  # noqa: E402
from le_pieces import lamp, lantern_post  # noqa: E402
from le_plan import CROWN, S_IN, S_OUT, S_RISE, T0, TREE_R, build  # noqa: E402

P = build()
GIRTH = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'le_girth.json')))
D, TREES = P['decks'], P['trees']
HUT_R = dict(matau=[(0, 0, 5.0), (4.7, -.5, 3.1), (-4.5, -.8, 2.9)], hut3=[(0, 0, 3.1), (2.75, -.55, 2.2), (-2.6, -.75, 2.0)], hut_b=[(0, 0, 2.9), (2.35, -.75, 1.9)], hut=[(0, 0, 3.3)])
rad = math.radians
at3 = lambda c, z=0.0: np.array([c[0], c[1], z], float)
# the houses that hang: (deck, the way its jib looks)
HANG = [('plaza', 63), ('plaza', 117), ('n2', 335), ('w2', 238), ('s1', 100), ('s2', 215), ('n3', 308)]
JIB = 3.0                                                             # how far past the rim


def huts_on(d):
    """[(x, y, r)]: the gourds that stand on a deck."""
    out = []
    for h in d['huts']:
        t = rad(h['look'] - 90)
        c, s = math.cos(t), math.sin(t)
        out += [(h['x'] + c * x - s * y, h['y'] + s * x + c * y, r) for x, y, r in HUT_R[h['m']]]
    return out


def shade_of(d, extra=()):
    """How light a deck's boards are at a place: darker against the huts' feet and along the rim, worn pale where feet go."""
    H = huts_on(d) + list(extra)
    c, r = np.array(d['c']), d['r']

    def f(p):
        q = np.asarray(p)[..., :2]
        o = np.ones(q.shape[:-1])
        for x, y, R in H:
            o *= 1 - .48 * np.clip(1 - (np.hypot(q[..., 0] - x, q[..., 1] - y) - R + .1) / 1.1, 0, 1)
        e = np.hypot(q[..., 0] - c[0], q[..., 1] - c[1])
        return o * (1 - .16 * np.clip((e - r + 1.0), 0, 1))
    return f


class City(Le):
    def boards(k, polys, z, way, shade, thick=.07, tone=1.0, ends=False):
        """Boards laid side by side: `polys` [(the four corners x, y: along one edge and back along the other)], each its own piece of timber."""
        r = np.random.default_rng(17)
        for q in polys:
            q = np.asarray(q, float)
            n = max(1, int(np.ceil(np.linalg.norm(q[1] - q[0]) / 2.4)))
            t = np.linspace(0, 1, n + 1)[:, None]
            a, b = q[0] + (q[1] - q[0]) * t, q[3] + (q[2] - q[3]) * t
            dz = r.uniform(-.012, .012)
            tn = np.asarray(tone, float) * r.uniform(.84, 1.13) * (1 + r.uniform(-.035, .035, 3) * [1, .4, -1])
            part, v0, L = (int(r.integers(4)), 4), r.random(), np.linalg.norm(q[1] - q[0])
            up = lambda p, h: np.c_[p, np.full(len(p), z + h + dz)]
            w = min(.02, np.linalg.norm(q[3] - q[0]) * .1)
            side = unit(np.r_[(q[3] - q[0]) + (q[2] - q[1]), 0])[:2]
            V = np.vstack([up(a, -thick), up(a + side * w, 0), up(b - side * w, 0), up(b, -thick)])
            m, f, uv, sh = n + 1, [], [], []
            for i in range(n):
                for j in range(3):
                    f += [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1), (j * m + i, (j + 1) * m + i + 1, (j + 1) * m + i)]
            f = np.array(f)
            nn = np.cross(V[f[2, 1]] - V[f[2, 0]], V[f[2, 2]] - V[f[2, 0]])
            f = f if nn[2] > 0 else f[:, ::-1]
            u = np.repeat([.0, .06, .94, 1.0], m)
            UV = sheet('board', u, v0 + np.tile(np.linspace(0, 1, m), 4) * L * .30, part)
            C = (shade(V) * np.repeat([.5, 1, 1, .5], m))[:, None] * tn
            k.raw(V, f, UV[f], C, 30, 'le_deck')
            if ends:                                                       # (their sawn ends and undersides, where they are seen)
                h = np.array([y for i in range(n) for y in ((i, i + 1, 3 * m + i + 1), (i, 3 * m + i + 1, 3 * m + i))])
                h = h if np.cross(V[h[0, 1]] - V[h[0, 0]], V[h[0, 2]] - V[h[0, 0]])[2] < 0 else h[:, ::-1]
                k.raw(V, h, sheet('board', u, v0 + np.tile(np.linspace(0, 1, m), 4) * L * .30, part)[h], .5 * tn, 30, 'le_deck')
                E = np.array([(i, m + i, 2 * m + i, 3 * m + i) for i in (0, m - 1)])
                for g, s in zip(E, (-1, 1)):
                    h = np.array([(0, 1, 2), (0, 2, 3)])
                    h = h if np.cross(V[g[1]] - V[g[0]], V[g[2]] - V[g[0]])[:2] @ (q[1] - q[0]) * s > 0 else h[:, ::-1]
                    k.raw(V[g], h, sheet('board', [0, .06, .94, 1], [v0, v0 + .02, v0 + .02, v0], part)[h], .62 * tn, 30, 'le_deck')

    def under(k, c, r, z, way, tone=.62):
        """The deck's own underside, whole: boards laid the other way, and over them what is seen dark between the top ones."""
        c = np.array(c, float)
        a = np.linspace(0, TAU, 33)[:-1]
        R = np.c_[c + np.stack([np.cos(a), np.sin(a)], 1) * r, np.full(32, z)]
        f = np.array([(j, (j + 1) % 32, 32) for j in range(32)])
        V = np.vstack([R, [*c, z]])
        k.raw(V, f, sheet("board", np.full(len(V), .5), V[:, 0] * .3, (0, 4))[f], .42, 30, 'le_deck')
        u, w = A(math.cos(way), math.sin(way)), A(-math.sin(way), math.cos(way))
        n = int(2 * r / .8)
        e = np.linspace(-r, r, n + 1)
        rr = np.random.default_rng(5)
        for i in range(n):
            la, lb = (math.sqrt(max(0, r * r - x * x)) for x in e[i:i + 2])
            q = [c + w * e[i] - u * la, c + w * e[i] + u * la, c + w * e[i + 1] + u * lb, c + w * e[i + 1] - u * lb]
            V = np.c_[np.array(q), np.full(4, z - .012)]
            f = np.array([(0, 2, 1), (0, 3, 2)])
            v = [-la * .3, la * .3, lb * .3, -lb * .3]
            k.raw(V, f, sheet('board', [0, 0, 1, 1], np.array(v) + rr.random(), (int(rr.integers(4)), 4))[f], tone * rr.uniform(.82, 1.1), 30, 'le_deck')

    def floor(k, d, way=0.0, w=.58, shade=None, tone=1.0):
        """A round deck of straight boards, jointed over the beams, no gap seen through."""
        c, r, z = np.array(d['c'], float), d['r'], d['z']
        u, v = A(math.cos(way), math.sin(way)), A(-math.sin(way), math.cos(way))
        rr, polys = np.random.default_rng(int(r * 100 + abs(z) * 10)), []
        n = int(round(2 * r / w))
        e = np.linspace(-r, r, n + 1)
        for i in range(n):
            y0, y1 = e[i] + .016, e[i + 1] - .016
            la, lb = (math.sqrt(max(0, r * r - y * y)) for y in (y0, y1))
            L = max(la, lb)
            cuts = [x for x in np.arange(-10, 11) * (r / 2.5) + (r / 5 if i % 2 else 0) if abs(x) < min(la, lb) - .7]
            cuts = [x for x in cuts if rr.random() < .55]
            xs = [None] + cuts + [None]
            for p, q in zip(xs[:-1], xs[1:]):
                a0, b0 = (-la, -lb) if p is None else (p + .012, p + .012)
                a1, b1 = (la, lb) if q is None else (q - .012, q - .012)
                polys.append([c + u * a0 + v * y0, c + u * a1 + v * y0, c + u * b1 + v * y1, c + u * b0 + v * y1])
        k.boards(polys, z, way, shade or shade_of(d), tone=tone)
        k.under(c, r - .02, z - .085, way + math.pi / 2)

    def rim(k, d, tone=HONEY):
        """The bound roll round a deck's edge, level with its boards, rope about it, and a lower one under the joists."""
        c, r, z = d['c'], d['r'], d['z']
        n = int(r * 5)
        a = TAU * np.arange(n + 1) / n
        ring = lambda R, h: np.stack([c[0] + np.cos(a) * R, c[1] + np.sin(a) * R, np.full(n + 1, z + h)], 1)
        k.tube('le_withe', ring(r, -.20), .22, 7, tone, 3.0, cap=False, seed=int(r))
        k.tube('le_withe', ring(r - .30, -.52), .14, 5, BURNT * .9, 3.0, cap=False, seed=int(r) + 1)
        m = int(TAU * r / 4.2)
        for i in range(m):
            q = TAU * (i + .3) / m
            k.lash(at3(c, z - .20) + az(q) * r, az(q + math.pi / 2), .22, 3, .035)

    def carry(k, d, trees, low=5.0):
        """The timber under a deck: joists, and to each of its trees two beams, their braces and the rope about the trunk."""
        c, r, z = np.array(d['c'], float), d['r'], d['z']
        way = math.atan2(trees[0][1] - c[1], trees[0][0] - c[0])
        u, v = az(way), az(way + math.pi / 2)
        n = max(4, int(r / 1.7))
        for i in range(n):                                                # joists, across the first tree's beams
            x = r * (-.82 + 1.64 * i / (n - 1))
            l = math.sqrt(r * r - x * x) - .12
            k.log(at3(c, z - .30) + u * x - v * l, at3(c, z - .30) + u * x + v * l, .15, .13, .006, 6, .74)
        for j, (tx, ty, R) in enumerate(trees):
            t = np.array([tx, ty])
            a = math.atan2(ty - c[1], tx - c[0])
            u, v = az(a), az(a + math.pi / 2)
            dist = float(np.hypot(*(t - c)))
            h = z - .66 - .05 * j
            if dist < 1:                                                   # (it stands on the tree's own cut top)
                for i in range(6):
                    q = az(TAU * i / 6 + .3)
                    k.log(at3(c, z - .62) + q * .4, at3(c, z - .62) + q * (r - .35), .23, .17, .008, 7, .72)
                    k.log(at3(c, z - low) + q * (R - .1), at3(c, z - .82) + q * r * .74, .20, .17, .02, 7, .70)
                    k.lash(at3(c, z - .74) + q * r * .72, q, .28, 3, .03)
                k.winding(at3(c, z - low), (0, 0, 1), R + .16, 3, .10)
                continue
            back = -r * .80 if j == 0 else r * .15
            for s in (-1, 1):
                off = min(R * .62, 1.7) * s
                far = dist - math.sqrt(max(.1, R * R - off * off)) + .35
                k.log(at3(c, h) + u * back + v * off, at3(c, h) + u * far + v * off, .20, .24, .006, 7, .72)
                x = r * (.10 if j == 0 else .45)
                foot = at3(t, z - low) - u * (R * .80) + v * off * .8
                k.log(foot, at3(c, h - .22) + u * x + v * off, .22, .17, .025, 7, .70)
                k.lash(at3(c, h - .12) + u * (x + .15) + v * off, u, .30, 3, .035)
            k.winding(at3(t, h), (0, 0, 1), R + .10, 3, .085)
            k.winding(at3(t, z - low + .2), (0, 0, 1), R + .12, 3, .085)

    def free(k, d):
        """The stretches of a deck's rim that take a rail: [(from, to, is each end's post a bridge's)]."""
        iv = []
        for a, w, why in d['gaps']:
            w = math.asin(1.9 / d['r']) if why == 'bridge' else rad(w)
            iv.append(((rad(a) - w) % TAU, 2 * w, why))
        iv.sort()
        out = []
        for i, (a, w, why) in enumerate(iv):
            b, _, wb = iv[(i + 1) % len(iv)]
            span = (b - a - w) % TAU
            nested = any(((a + w - x) % TAU) < y - 1e-6 and (x, y) != (a, w) for x, y, _ in iv)
            if span > .12 and not nested and span < TAU - .2:
                out.append((a + w, a + w + span, why == 'bridge', wb == 'bridge'))
        return out or [(0, TAU, False, False)]

    def gate_posts(k, d):
        """Where the posts of the bridges that meet a deck stand on it."""
        out = []
        for b in P['bridges']:
            p, q = np.array(b['p'], float), np.array(b['q'], float)
            u = unit((q - p) * [1, 1, 0])
            v = np.cross(A(0, 0, 1), u)
            for n, e, s in ((b['a'], p, -1), (b['b'], q, 1)):
                if P['decks'][n]['c'] == d['c']:
                    out += [e + u * s * .32 + v * g * 1.9 for g in (-1, 1)]
        return out

    def rail(k, d, kind='rope', inset=.32):
        """Posts and what is between them: two ropes tied at every post, or panels woven on stakes."""
        c, r, z = at3(d['c'], d['z']), d['r'] - inset, d['z']
        rr = np.random.default_rng(int(d['r'] * 10) + 3)
        for a, b, ba, bb in k.free(d):
            n = max(1, int(round((b - a) * r / 2.5)))
            t = np.linspace(a, b, n + 1)
            posts = [c + az(q) * r for q in t]
            for i, on in ((0, ba), (n, bb)):                              # (a bridge that comes in askew has its posts off the round: the rail goes to them)
                near = [q for q in k.gate_posts(d) if np.hypot(*(q - posts[i])[:2]) < 1.6]
                if on and near:
                    posts[i] = min(near, key=lambda q: np.hypot(*(q - posts[i])[:2]))
            off = [p - c - az(q) * r for p, q in zip(posts, t)]
            for i, p in enumerate(posts):
                if (i == 0 and ba) or (i == n and bb):
                    continue
                h = 1.32 + rr.uniform(-.05, .08)
                k.log(p - A(0, 0, .5), p + A(0, 0, h), .10, .085, .008, 6, .86, 0)
                if kind == 'rope':
                    k.lash(p + A(0, 0, 1.12), (0, 0, 1), .10, 3, .026)
                    k.lash(p + A(0, 0, .60), (0, 0, 1), .10, 2, .026)
            for i in range(n):
                p, q = posts[i], posts[i + 1]
                if kind == 'rope':
                    for h, s in ((1.12, .07), (.60, .09)):
                        k.rope([p + A(0, 0, h), q + A(0, 0, h)], .034, 5, s, 5)
                else:
                    m = 3
                    e = np.linspace(t[i], t[i + 1], m + 1)
                    for g, h0, h1 in ((0, .10, .46), (1, .46, .80), (2, .80, 1.10)):
                        for o, sg in ((.045, 1), (-.045, -1)):
                            V = np.array([c + az(x) * (r + o + .035 * math.sin(math.pi * (j + g))) + off[i] * (1 - j / m) + off[i + 1] * j / m + A(0, 0, h) for h in (h0, h1) for j, x in enumerate(e)])
                            f = np.array([y for j in range(m) for y in ((j, j + 1, m + 2 + j), (j, m + 2 + j, m + 1 + j))])
                            f = f if sg > 0 else f[:, ::-1]
                            uv = sheet('withe', np.repeat([0, 1], m + 1), np.tile(np.linspace(0, (t[i + 1] - t[i]) * r / 3, m + 1), 2) + g * .3, (g, 6))
                            k.raw(V, f, uv[f], HONEY * rr.uniform(.9, 1.06), 40)
                    k.tube('le_straw', np.array([c + az(x) * r + off[i] * (1 - j / m) + off[i + 1] * j / m + A(0, 0, 1.13) for j, x in enumerate(e)]), .075, 6, STRAW * .95, 3, cap=True, seed=i)

    def bridge(k, b, lamps=(1, 1)):
        """A rope bridge between two rims: posts on both decks, ropes from post to post, boards on the foot ropes."""
        p, q, L = np.array(b['p']), np.array(b['q']), b['span']
        u = unit((q - p) * [1, 1, 0])
        v = np.cross(A(0, 0, 1), u)
        way = lambda t: p + (q - p) * np.asarray(t, float)[..., None] - A(0, 0, 1) * (b['sag'] * 4 * np.asarray(t, float) * (1 - np.asarray(t, float)))[..., None]
        rr = np.random.default_rng(int(L * 100))
        for e, (end, s, on) in enumerate(((p, -1, lamps[0]), (q, 1, lamps[1]))):
            for g in (-1, 1):
                f = end + u * s * .32 + v * g * 1.9
                lit = on and g == (1 if e == 0 else -1)
                h = 3.5 if lit else 1.75
                k.log(f - A(0, 0, .75), f + A(0, 0, h), .15, .12, .006, 8, .84, 1)
                k.lash(f + A(0, 0, 1.36), (0, 0, 1), .155, 3, .034)
                k.lash(f + A(0, 0, .30), (0, 0, 1), .16, 3, .034)
                if lit:
                    o = -v * g
                    k.log(f + A(0, 0, 3.28) + o * .28, f + A(0, 0, 3.42) - v * g * -.95, .055, .045, .01, 6, .84, 0)
                    k.lash(f + A(0, 0, 3.32), (0, 0, 1), .125, 3, .024)
                    x = f + A(0, 0, 3.40) - v * g * -.80
                    k.rope([x, x - A(0, 0, .26)], .016, 4, 0, 2)
                    lamp(k, x - A(0, 0, .22), .25)
        n = int(round(L / .43))
        t = np.linspace(0, 1, n + 1)
        for g in (-1, 1):
            h = np.linspace(0, 1, 15)
            hand = way(h) + v * g * 1.9 + A(0, 0, 1) * (1.36 - .20 * 4 * h * (1 - h))[:, None]
            hand[0], hand[-1] = p - u * .32 + v * g * 1.9 + A(0, 0, 1.36), q + u * .32 + v * g * 1.9 + A(0, 0, 1.36)
            k.tube('po_rope', hand, .055, 6, 1.0, 5, cap=True, seed=0)
            mid = way(h) + v * g * 1.84 + A(0, 0, 1) * (.72 - .10 * 4 * h * (1 - h))[:, None]
            mid[0], mid[-1] = p - u * .32 + v * g * 1.9 + A(0, 0, .72), q + u * .32 + v * g * 1.9 + A(0, 0, .72)
            k.tube('po_rope', mid, .036, 5, .96, 4, cap=True, seed=0)
            foot = way(h) + v * g * 1.25 - A(0, 0, .17)
            foot = np.vstack([foot[0] - u * .8 - A(0, 0, .22), foot, foot[-1] + u * .8 - A(0, 0, .22)])
            k.tube('po_rope', foot, .075, 6, .85, 6, cap=True, seed=0)
            m = max(3, int(round(L / 1.25)))
            for i in range(1, m):                                          # the hangers: from the hand rope round a board's end
                x = i / m
                a = np.array([np.interp(x, h, hand[:, j]) for j in range(3)])
                c = np.array([np.interp(x, h, mid[:, j]) for j in range(3)])
                k.rope(np.array([a + A(0, 0, .05), c, way(x) + v * g * 1.60 - A(0, 0, .09)]), .024, 4)
        for i in range(n):
            a, c = way(t[i]) + u * .012, way(t[i + 1]) - u * .012
            w = 1.68 + rr.uniform(-.07, .07)
            tn, z = rr.uniform(.80, 1.12), rr.uniform(-.014, .014)
            V = np.array([[*(x + v * s * w + A(0, 0, z + h))] for h in (0, -.075) for x in (a, c) for s in (-1, 1)])
            f = np.array([(0, 1, 3), (0, 3, 2), (4, 7, 5), (4, 6, 7), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (1, 5, 7), (1, 7, 3), (0, 2, 6), (0, 6, 4)])
            nn = np.cross(V[1] - V[0], V[3] - V[0])
            f = f if nn[2] > 0 else f[:, ::-1]
            v0, part = rr.random(), (int(rr.integers(4)), 4)
            U = sheet('board', np.array([0, 0, 1, 1, 0, 0, 1, 1]), v0 + np.array([0, 1, 0, 1] * 2) * w * .6, part)
            k.raw(V, f, U[f], np.array([1, 1, 1, 1, .55, .55, .55, .55])[:, None] * tn * A(1, 1, 1), 30, 'le_deck')

    def vines(k, d, n, seed=1, L=(1.6, 4.2)):
        """Strands of green let down over the rim, where no way comes in."""
        r = np.random.default_rng(seed + int(d['r'] * 100))
        for a, b, *_ in k.free(d):
            m = int(round(n * (b - a) / TAU))
            for i in range(m):
                q = a + (b - a) * r.uniform(.04, .96)
                k.ivy(at3(d['c'], d['z'] - .12) + az(q) * (d['r'] + .20), r.uniform(*L), int(r.integers(5, 9)), seed=int(r.integers(9999)), size=.52)

    def jib(k, d, a):
        """The bent beam past the rim a house hangs from, its brace and its rope's turns."""
        c, r, z = at3(d['c'], d['z']), d['r'], d['z']
        u = az(rad(a))
        e = c + u * (r + JIB)
        k.log(c + u * r * .45 - A(0, 0, .66), e + u * .5 + A(0, 0, .02), .24, .19, .01, 8, .74)
        k.log(c + u * r * .55 - A(0, 0, 2.6), c + u * (r + JIB * .55) - A(0, 0, .42), .17, .15, .01, 7, .72)
        k.log(c + u * r * .55 - A(0, 0, .5), c + u * r * .55 - A(0, 0, 2.8), .17, .16, .0, 7, .72)
        k.winding(e - A(0, 0, .02), u, .18, 4, .06, m=16)

    def tie(k, tree, z, to, thick=.05, turns=3, limb=False):
        """Rope made fast round a giant, on the side of `to`; returns the place a rope leaves it from. Always round plain trunk, below the
        first branch, at height z or as near under it as that allows. With `limb` (a rope that has to stay high over a deck): a loop
        upright round the branch that reaches that way, tied down to a level ring round the trunk (le_girth.json: the bark as it is)."""
        g = min(GIRTH, key=lambda e: math.hypot(e['at'][0] - tree[0], e['at'][1] - tree[1]))
        cut = {float(h): MultiPoint(l).convex_hull for h, l in g['cut'].items()}
        base = np.array(g['at'], float)
        e = unit(np.array(to, float)[:2] - base)
        half = [(i - (turns - 1) / 2) * thick * 2 for i in range(turns)]
        low = max(h for h in cut if h <= min(z, (g['fork'] or 99) - 1.75))
        ring = np.array(cut[low].buffer(thick * .6).simplify(.02).exterior.coords)
        for i, d in enumerate(half):
            k.tube('po_rope', np.c_[ring, np.full(len(ring), low + d)], thick, 6, HEMP, 100 * thick, cap=False, seed=i)
        if not limb:
            return at3(base + e * ((ring - base) @ e).max(), low)
        b = max(g['limb'], key=lambda b: unit(np.array(b['at'][:2]) - base) @ e - .16 * abs(b['at'][2] - .8 - z))
        c, way, R = (np.array(b[n], float) for n in ('at', 'way', 'ring'))
        R = c + (R - c) * (1 + thick * .6 / np.linalg.norm(R - c, axis=1))[:, None]
        for i, d in enumerate(half):
            k.tube('po_rope', np.r_[R, R[:1]] + way * d, thick, 6, HEMP, 100 * thick, cap=False, seed=i)
        foot = R[R[:, 2].argmin()]
        side = unit(foot[:2] - base)
        k.rope([foot, at3(base + side * ((ring - base) @ side).max(), low)], thick * .8, 6, .02, 3)
        print('  a loop round a branch', np.round(foot, 1), 'off the way by', round(math.degrees(math.acos(min(1, unit(c[:2] - base) @ e)))), 'deg')
        return foot

    def string(k, a, b, sag, every=2.7, r=.2):
        """A rope with gourd lamps on it from a to b."""
        a, b = np.array(a, float), np.array(b, float)
        L = np.linalg.norm(b - a)
        P_ = k.rope([a, b], .035, 5, sag, 17)
        n = int(L / every)
        for i in range(n):
            t = (i + .5) / n
            p = a + (b - a) * t - A(0, 0, sag * 4 * t * (1 - t))
            k.rope([p + A(0, 0, .02), p - A(0, 0, .30)], .014, 3, 0, 2)
            lamp_small(k, p - A(0, 0, .28), r * (1.0 + .18 * math.sin(i * 2.3)))


def lamp_small(k, c, r):
    """A string's lamp: the same gourd, plainer."""
    c = np.array(c, float)
    k.lathe('le_glow', [(.62 * r, -1.75 * r), (1.0 * r, -1.1 * r), (.62 * r, -.35 * r)], c, 7, np.array([AMBER * .92, GLOW, AMBER * .95]), None, 60)
    for z0, z1, R0, R1 in ((-2.05, -1.70, .1, .70), (-.45, .25, .72, .08)):
        k.lathe('le_plain', [(R0 * r, z0 * r), (R1 * r, z1 * r)] if z0 < -1 else [(R0 * r, z0 * r), (.30 * r, -.1 * r), (R1 * r, z1 * r)], c, 7, A(.46, .26, .11))
    k.lathe('le_plain', [(1.03 * r, -1.16 * r), (1.06 * r, -1.08 * r), (1.02 * r, -1.0 * r)], c, 7, A(.46, .26, .11))


# ---------------------------------------------------------------------------------------------------------------- what stands about
def spot(d, a, r):
    return at3(d['c'], d['z']) + az(rad(a)) * r


def bench(k, b, a, L=2.2):
    """Half a log on two short ones; it looks along a."""
    b, v, u = np.array(b, float), az(a + math.pi / 2), az(a)
    for s in (-.34, .34):
        k.log(b + v * L * s - A(0, 0, .02), b + v * L * s + A(0, 0, .36), .19, .18, 0, 7, .72, 0)
    k.beam(b - v * L / 2 + A(0, 0, .43), b + v * L / 2 + A(0, 0, .43), .50, .15, tone=1.0)


def table(k, b, a, L=1.9, W=1.0, h=.86):
    b, v, u = np.array(b, float), az(a + math.pi / 2), az(a)
    for i in range(3):
        o = u * (i - 1) * W / 3
        k.beam(b + o - v * L / 2 + A(0, 0, h), b + o + v * L / 2 + A(0, 0, h), W / 3 - .02, .08)
    for s in (-1, 1):
        for g in (-1, 1):
            k.log(b + v * s * (L / 2 - .15) + u * g * (W / 2 - .05), b + v * s * (L / 2 - .3) + u * g * .16 + A(0, 0, h), .06, .05, 0, 6, .8, 0)


FRUIT = [A(1.35, .42, .10), A(1.35, .85, .12), A(.75, 1.05, .16), A(1.25, .22, .16), A(1.3, 1.1, .3)]


def fruit(k, b, r=.42, h=.42, col=0, heap=9, seed=1):
    """A basket heaped with the forest's fruit."""
    b = np.array(b, float)
    rr = np.random.default_rng(seed)
    for i in range(5):
        a = np.linspace(0, TAU, 13)
        R = r * (.74 + .26 * (i / 4) ** .7)
        k.tube('le_straw', np.stack([b[0] + np.cos(a) * R, b[1] + np.sin(a) * R, np.full(13, b[2] + h * (i + .5) / 5)], 1), h / 9.2, 5, STRAW * (.92 + .08 * (i % 2)), 2, cap=False, seed=i)
    k.lathe('le_plain', [(.02, h * .80), (r * .93, h * .72)][::-1], b, 10, A(.35, .22, .10))
    for i in range(heap):
        a, q = i * 2.4, r * .72 * math.sqrt((i + .3) / heap)
        s = r * .30 * rr.uniform(.85, 1.15)
        k.ball('le_plain', b + az(a) * q + A(0, 0, h * .84 + (r - q) * .42), s, FRUIT[(col + (i % 5 == 4)) % 5] * rr.uniform(.85, 1.1), 7, 5)


def jar(k, b, h=.8, col=A(.80, .42, .20)):
    """A gourd for water, its neck corded."""
    b = np.array(b, float)
    k.lathe('le_plain', np.array([(.24, 0), (.46, .16), (.50, .34), (.40, .54), (.17, .70), (.14, .84), (.21, .92), (.15, .92), (.10, .80)]) * h, b, 10, col)
    k.winding(b + A(0, 0, .72 * h), (0, 0, 1), .16 * h, 2, .02)


def drums(k, b, a):
    """The village's drums: three hollow logs, tall and squat, hide laced over them, on a rack; the sticks laid on one."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    for o, x, r, h, c in ((-1.55, .1, .62, 1.25, BURNT), (0, 0, .85, .95, HONEY), (1.55, .1, .52, 1.55, CLAY)):
        p = b + v * o + u * x
        k.lathe('le_plain', [(r * .80, .0), (r * .92, h * .3), (r, h * .72), (r * .97, h)], p, 14, c * A(.62, .36, .18))
        k.lathe('le_plain', [(r * 1.03, h - .10), (r * 1.01, h + .015), (r * .90, h + .04), (.01, h + .05)], p, 14, A(1.25, 1.12, .88))
        for z in (h - .12, h * .16):
            t = np.linspace(0, TAU, 15)
            R = r * (1.03 if z > h / 2 else .88)
            k.tube('po_rope', np.stack([p[0] + np.cos(t) * R, p[1] + np.sin(t) * R, np.full(15, p[2] + z)], 1), .032, 5, 1.0, 3, cap=False)
        for i in range(10):
            t0, t1 = TAU * i / 10, TAU * (i + .5) / 10
            R0, R1 = r * 1.03, r * .90
            q = [p + az(t0) * R0 + A(0, 0, h - .12), p + az(t1) * R1 + A(0, 0, h * .16), p + az(TAU * (i + 1) / 10) * R0 + A(0, 0, h - .12)]
            k.rope([q[0], q[1]], .014, 3, 0, 2), k.rope([q[1], q[2]], .014, 3, 0, 2)
    k.log(b + A(-.3, .1, 1.03), b + A(.35, -.05, 1.03), .025, .025, 0, 5, 1.1, 0), k.log(b + A(-.25, -.15, 1.03), b + A(.3, .2, 1.03), .025, .025, 0, 5, 1.1, 0)


def pipes(k, b, a, n=6):
    """A maker's rack: flutes of cane hung by length from a bar."""
    b, v = np.array(b, float), az(a + math.pi / 2)
    for s in (-1, 1):
        for g in (-.35, .35):
            k.log(b + v * s * 1.25 + az(a) * g, b + v * s * 1.15 + A(0, 0, 1.95), .05, .04, 0, 6, .85, 0)
        k.lash(b + v * s * 1.15 + A(0, 0, 1.86), v, .06, 3, .02)
    k.log(b - v * 1.4 + A(0, 0, 1.88), b + v * 1.4 + A(0, 0, 1.88), .05, .045, .004, 6, .9, 0)
    for i in range(n):
        x = b + v * (-.95 + 1.9 * i / (n - 1))
        L = .45 + .12 * i
        k.rope([x + A(0, 0, 1.86), x + A(0, 0, 1.62)], .010, 3, 0, 2)
        k.tube('le_plain', [x + A(0, 0, 1.62), x + A(0, 0, 1.62 - L)], .05, 7, A(1.15, .85, .40) * (.85 + .07 * (i % 3)), 1, cap=True)


def loom(k, b, a):
    """An upright loom with a cloth of leaf fibre on it."""
    b, v, u = np.array(b, float), az(a + math.pi / 2), az(a)
    for s in (-1, 1):
        k.log(b + v * s * 1.0 - u * .3, b + v * s * 1.0 + A(0, 0, 2.3), .07, .06, 0, 6, .85, 0)
        k.log(b + v * s * 1.0 + u * .55, b + v * s * 1.0 + A(0, 0, 1.4), .05, .05, 0, 6, .8, 0)
    for z in (.45, 2.12):
        k.log(b - v * 1.2 + A(0, 0, z) - u * .3 * (1 - z / 2.3), b + v * 1.2 + A(0, 0, z) - u * .3 * (1 - z / 2.3), .06, .06, 0, 6, .9, 0)
    for i in range(17):
        x = b + v * (-.8 + .1 * i)
        k.rope([x + A(0, 0, .45) - u * .24, x + A(0, 0, 2.12) - u * .02], .010, 3, 0, 2)
    for z0, z1, c in ((.52, .82, A(.55, .95, .22)), (.82, .92, A(1.3, 1.1, .5)), (.92, 1.22, A(1.2, .62, .16)), (1.22, 1.30, A(1.3, 1.1, .5)), (1.30, 1.46, A(.55, .95, .22))):
        for o in (.03, -.03):
            V = np.array([b + v * s * .82 + A(0, 0, z) - u * (.24 * (1 - (z - .45) / 1.67) - o) for z in (z0, z1) for s in (-1, 1)])
            f = np.array([(0, 1, 3), (0, 3, 2)])
            nn = np.cross(V[1] - V[0], V[3] - V[0])
            f = f if (nn @ u) * o > 0 else f[:, ::-1]
            k.put('le_plain', V, f, None, c, 30)


def rope_coil(k, b, r=.42):
    b = np.array(b, float)
    t = np.linspace(0, 1, 60)
    k.tube('po_rope', b + np.stack([np.cos(t * TAU * 4) * (r - .05 * np.sin(t * 9)), np.sin(t * TAU * 4) * (r - .05 * np.sin(t * 9)), .06 + t * .30], 1), .06, 5, .95, 5, cap=True)


def hammock(k, p, q, h=1.5):
    """A net slung between two posts of its own."""
    p, q = np.array(p, float), np.array(q, float)
    u = unit((q - p) * [1, 1, 0])
    v = np.cross(A(0, 0, 1), u)
    for e, s in ((p, 1), (q, -1)):
        k.log(e - A(0, 0, .05), e + A(0, 0, 2.2), .11, .09, .01, 7, .85, 1)
        k.lash(e + A(0, 0, h + .05), (0, 0, 1), .11, 3, .03)
    L = np.linalg.norm(q - p)
    T, X = np.linspace(.14, .86, 9), np.linspace(-1, 1, 5)
    V = np.array([p + (q - p) * t + A(0, 0, h - 1.0 * 4 * t * (1 - t) + .24 * x * x) + v * x * .62 * math.sin(math.pi * t) ** .5 for t in T for x in X])
    f = np.array([y for i in range(8) for j in range(4) for a in (i * 5 + j,) for y in ((a, a + 1, a + 6), (a, a + 6, a + 5))])
    c = np.array([A(.62, 1.0, .30) if j in (0, 4) else A(1.25, 1.05, .62) for i in range(9) for j in range(5)])
    nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]).sum(0)
    f = f if nn[2] > 0 else f[:, ::-1]
    k.put('le_plain', V, f, None, c, 60), k.put('le_plain', V - A(0, 0, .02), f[:, ::-1], None, c * .7, 60)
    for e, i in ((p, 0), (q, 8)):
        for j in (0, 2, 4):
            k.rope([e + A(0, 0, h + .05), V[i * 5 + j]], .016, 4, 0, 2)


def stall(k, b, a, kind=0):
    """A seller's place: a counter before, four poles, broad leaves over it; it looks along a."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    Lx, Ly = 1.9, 1.25
    pt = lambda x, y, z: b + v * x + u * y + A(0, 0, z)
    q = np.random.default_rng(int(abs(b[0] * 31 + b[1] * 17)) + kind)
    YR, ZR, ZF, ZB = .10, 3.36, 3.05, 2.85                                 # its ridge, and the poles its leaves come down over, before and behind
    for sx in (-1, 1):
        for y, h in ((Ly, ZF), (-Ly, ZB)):                                 # a post stops at the pole it carries; a rafter each side from pole to ridge
            k.log(pt(sx * Lx, y, -.02), pt(sx * Lx, y, h - .02), .09, .07, .006, 7, .85, 1)
            k.lash(pt(sx * Lx, y, h - .06), (0, 0, 1), .085, 3, .022)
            e = unit(A(0, y - YR, h - ZR))
            k.log(pt(sx * (Lx - .16), y + e[1] * .10, h + e[2] * .10), pt(sx * (Lx - .16), YR, ZR), .042, .036, .004, 6, .88, 0)
        k.lash(pt(sx * (Lx - .16), YR, ZR), v, .06, 3, .022)
    for y, z in ((YR, ZR), (Ly, ZF), (-Ly, ZB)):
        k.log(pt(-Lx - .30, y, z), pt(Lx + .30, y, z), .055, .048, .004, 6, .88, 0)
    for s, z0, L, up, droop in ((1, 3.430, 1.78, .05, .41), (-1, 3.430, 1.98, -.05, .48)):      # great leaves tied by their stalks at the ridge, hanging over the poles
        for i in (0, 2, 4, 1, 3, 5):                                       # (every other one over its neighbours)
            x = -2.05 + .82 * i + q.uniform(-.05, .05)
            k.blade(pt(x, YR - s * .04, z0 + .075 * (i % 2)), u * s + v * (.05 * (i - 2.5) / 2.5 + q.uniform(-.05, .05)), L * q.uniform(.96, 1.06), 1.22, droop=droop, up=up,
                    tone=A(1, 1, .9) * q.uniform(.84, 1.06), segs=5, cup=.09)
    for i in range(6):                                                     # each pair's stalks bound down to the ridge
        k.lash(pt(-2.05 + .82 * i, YR, ZR + .035), v, .085, 2, .020)
    for s in (-1, 1):                                                      # and one each way along the ridge, folded over their stalks
        k.blade(pt(-s * .22, YR, 3.60), v * s, 2.45, .82, droop=.05, up=.015, tone=A(1.02, 1.04, .88) * q.uniform(.92, 1.04), segs=5, cup=-.42)
    for i in range(3):
        k.beam(pt(-Lx + .05, Ly - .28 + .2 * i, .98), pt(Lx - .05, Ly - .28 + .2 * i, .98), .19, .07)
    m = 6                                                                 # the counter's front, woven
    for g, h0, h1 in ((0, .06, .36), (1, .36, .66), (2, .66, .94)):
        for o, sg in ((.05, 1), (-.05, -1)):
            V = np.array([pt(-Lx + 2 * Lx * j / m, Ly + .02 + o + .04 * math.sin(math.pi * (j + g + .5)), h) for h in (h0, h1) for j in range(m + 1)])
            f = np.array([y for j in range(m) for y in ((j, j + 1, m + 2 + j), (j, m + 2 + j, m + 1 + j))])
            nn = np.cross(V[f[0, 1]] - V[f[0, 0]], V[f[0, 2]] - V[f[0, 0]])
            f = f if (nn @ u) * sg > 0 else f[:, ::-1]
            k.raw(V, f, sheet('withe', np.repeat([0, 1], m + 1), np.tile(np.linspace(0, 1.3, m + 1), 2) + g * .3, (g, 6))[f], HONEY * (.94 + .06 * g), 40)
    V = np.array([pt(x, Ly + .02, h) for h in (.05, .95) for x in (-Lx, Lx)])     # (a dark mat between its two sides: nothing shows through the weave)
    f = np.array([(0, 1, 3), (0, 3, 2)])
    for s, w in ((1, f), (-1, f[:, ::-1])):
        k.raw(V + u * .015 * s * (1 if np.cross(V[1] - V[0], V[3] - V[0]) @ u > 0 else -1), w, sheet('withe', np.array([0, 1, 0, 1.]), np.array([0, 0, .9, .9]), (3, 6))[w], HONEY * .30, 40)
    if kind == 0:
        for i, x in enumerate((-1.35, -.45, .45, 1.35)):
            fruit(k, pt(x, Ly - .10, 1.02), .33, .26, i, 7, i)
    else:
        for i, x in enumerate((-1.4, -.8)):
            jar(k, pt(x, Ly - .08, 1.02), .55, A(.95, .50, .20) * (1 - .15 * i))
        for i in range(3):
            y = pt(.0 + .55 * i, Ly - .08, 1.02)
            k.lathe('le_plain', [(.17, 0), (.20, .22), (.20, .30), (.02, .32)], y, 9, [A(1.0, .55, .2), A(.6, .9, .2), A(1.1, .8, .35)][i])
        for i in range(4):
            x = pt(-1.2 + .8 * i, -Ly, ZB - .03)
            k.rope([x, x - A(0, 0, .35)], .012, 3, 0, 2)
            k.lathe('le_plain', np.array([(.02, 0), (.18, .10), (.19, .22), (.08, .40), (.06, .52), (.02, .56)]), x - A(0, 0, .9), 8, FRUIT[i] * .8)
    fruit(k, pt(-1.2, -.35, 0), .42, .5, 2 + kind, 8, 5), jar(k, pt(1.3, -.5, 0), .9)


def nest(k, b, a, R=2.35, eggs=3, seed=1):
    """A Gukko's nest: a wall of branches wound into one another, ends sticking out, a bed of straw and down, its eggs."""
    b, r = np.array(b, float), np.random.default_rng(seed)
    for i in range(4):                                                    # its body: great coils
        n = 26
        t = np.linspace(0, TAU, n + 1)
        RR, z = R * (.98 + .10 * i - .03 * i * i), .20 + .30 * i
        P_ = np.stack([np.cos(t) * RR * (1 + .03 * np.sin(3 * t + i)), np.sin(t) * RR * (1 + .03 * np.sin(3 * t + i)), z + .05 * np.sin(4 * t + 2 * i)], 1)
        k.tube('le_withe', b + P_, .27 - .02 * i, 7, [BURNT * .82, CLAY * .92, BURNT * .92, HONEY * .9][i], 2.4, cap=False, seed=i)
    for i in range(74):                                                   # the branches, woven round and over them
        t = r.uniform(0, TAU)
        L, h = r.uniform(1.0, 2.3), r.uniform(.08, 1.24)
        rr = R * (1.02 + .05 * math.sin(math.pi * h / 1.3)) + r.choice([.15, .12, -.20, .17])
        m = az(t) * rr + A(0, 0, h)
        d = az(t + math.pi / 2) * L / 2 + az(t) * r.uniform(-.10, .22) + A(0, 0, r.uniform(-.28, .28))
        bow = az(t) * (L * L / (8 * rr)) * .8
        s = r.uniform(.025, .055)
        w = np.array([m - d - bow, m, m + d - bow])
        q = np.concatenate([w[0] + (w[1] - w[0]) * np.linspace(0, 1, 9)[:, None], w[1] + (w[2] - w[1]) * np.linspace(0, 1, 9)[:, None]])
        qa, qr = np.arctan2(q[:, 1], q[:, 0]), np.hypot(q[:, 0], q[:, 1])
        near = min((float(x) for x in np.linspace(-.5, .5, 51) if any(      # (each is wound onto the coils: the least it must be drawn in or out to touch one)
            (np.hypot(qr + x - R * (.98 + .10 * c - .03 * c * c) * (1 + .03 * np.sin(3 * qa + c)), q[:, 2] - (.20 + .30 * c + .05 * np.sin(4 * qa + 2 * c))) < .235 - .02 * c).any() for c in range(4))), key=abs, default=None)
        if near is None:
            continue
        w = [x + az(math.atan2(x[1], x[0])) * near for x in w]
        k.tube('po_wood', [b + q for q in w], [s, s, s * .55], 4, A(.62, .55, .50) * r.uniform(.8, 1.35), 1.4, .05, cap=True, seed=i)
    n = 24                                                                # its bed, hollowed
    V, C = [], []
    prof = [(0, .30), (.35, .33), (.68, .52), (.90, .92)]
    for i, (q, z) in enumerate(prof):
        for j in range(n):
            V.append(az(TAU * j / n) * q * R + A(0, 0, z + r.uniform(-.03, .03) * (i > 0)))
            C.append((A(1.15, .92, .55) if i < 2 else A(.85, .60, .30)) * r.uniform(.88, 1.08))
    f = [y for i in range(3) for j in range(n) for y in ((i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n), (i * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n))]
    f = np.array(f)
    V = np.array(V) + b
    k.raw(V, f, sheet('withe', (V[f][:, :, 0] * .9) % .98, V[f][:, :, 1] * .35, (4, 6)), np.array(C), 60)
    for i in range(16):                                                   # leaves and down laid in it
        t, q = r.uniform(0, TAU), r.uniform(.15, .8)
        k.blade(b + az(t) * q * R + A(0, 0, float(np.interp(q, *zip(*prof))) + .015), az(r.uniform(0, TAU)), .8, .4, droop=.06, up=.03, tone=[A(1, 1, .8), A(1.9, 1.5, 1.3), A(1.4, 1.1, .5)][i % 3], segs=3, thick=False)
    for i in range(eggs):
        c = b + az(a + TAU * i / max(3, eggs)) * .46 + A(0, 0, .72)
        speck = lambda U, i=i: np.where((np.sin(U[:, :1] * 23 + i) * np.sin(U[:, 1:2] * 19) * np.sin(U[:, 2:] * 21) > .28), A(.45, .62, .40), A(1.25, 1.28, 1.02) * (1 - .1 * i))
        k.ball('le_plain', c, .36, 1.0, 12, 9, (1, 1, 1.32), speck, np.linalg.qr(np.array([[1, .2 * i, .25], [0, 1, .3 - .2 * i], [0, 0, 1.0]]))[0] * np.sign(np.diag(np.linalg.qr(np.array([[1, .2 * i, .25], [0, 1, .3 - .2 * i], [0, 0, 1.0]]))[1])))


def perch(k, b, a, w=3.6, h=2.3):
    """A Gukko's perch: a smooth branch across two forked posts, wound with rope where the claws take hold."""
    b, v = np.array(b, float), az(a + math.pi / 2)
    for s in (-1, 1):
        p = b + v * s * w / 2
        k.log(p - A(0, 0, .55), p + A(0, 0, h), .20, .16, .01, 8, .82, 1)
        for g in (-1, 1):
            k.log(p + A(0, 0, h - .25), p + az(a) * g * .34 + A(0, 0, h + .38), .10, .07, 0, 6, .82, 0)
        k.log(p + az(a) * -1.15 + A(0, 0, .02), p + A(0, 0, h * .62), .10, .09, 0, 6, .8, 0)
        k.lash(p + A(0, 0, h - .12), (0, 0, 1), .19, 3, .035)
    P_ = k.log(b - v * (w / 2 + .7) + A(0, 0, h + .16), b + v * (w / 2 + .7) + A(0, 0, h + .16), .17, .15, .012, 9, 1.0, 2)
    k.winding(b + A(0, 0, h + .16), v, .175, 9, .035)


def stump(k, d, foot=-27.5):
    """A giant cut level: its trunk down to the marsh, its roots, ivy on it."""
    c, z, R = np.array(d['c'], float), d['z'] - .42, TREE_R['stump']
    r = np.random.default_rng(int(abs(c[0]) * 7))
    ph = r.uniform(0, TAU, 3)
    H = [foot, foot + 2.5, foot + 5, foot + 8, foot + 13, foot + 20, foot + 27, z - 6, z - 2.5, z - .9, z]
    H = sorted({round(h, 2) for h in H if h <= z})
    n = 22
    a = TAU * np.arange(n + 1) / n
    rows, P_ = [], []
    for h in H:
        t = h - foot
        flare = 1 + .95 * math.exp(-t / 2.6) + .06 * np.clip((h - z + 2.5) / 2.5, 0, 1)
        rows.append(R * flare * (1 + (.05 + .22 * math.exp(-t / 3.2)) * np.cos(5 * a + ph[0]) + .035 * np.cos(3 * a + ph[1] + t * .12)))
        P_.append([c[0] + .5 * math.sin(t * .07 + ph[2]), c[1] + .5 * math.cos(t * .06 + ph[1]), h])
    P_ = np.array(P_)
    P_[:, :2] += c - P_[-1, :2]
    k.bark(P_, np.array(rows), n, BARK, 0, 1, .012, True)
    for i in range(6):                                                    # roots
        q = TAU * i / 6 + ph[0]
        L = r.uniform(5.5, 8.5)
        t = np.linspace(0, 1, 7)[:, None]
        w = az(q + .3 * math.sin(i * 5))
        base = at3(P_[0][:2], foot)
        k.bark(base + az(q) * R * .9 + w * L * t + A(0, 0, 1) * (3.6 * (1 - t) ** 2.2 + .2 * np.sin(t * 6)), np.linspace(1.15, .30, 7), 8, BARK * .92, .05, i + 1)
    for i in range(7):
        q = r.uniform(0, TAU)
        h = z - r.uniform(1, 9)
        x = np.array([np.interp(h, P_[:, 2], P_[:, i]) for i in (0, 1)])       # (from a knot in the bark, wherever the trunk leans to there)
        at_ = float(np.interp(h, P_[:, 2], [np.interp(q % TAU, a, row) for row in np.array(rows)]))
        k.ivy(at3(x, h) + az(q) * (at_ - .04), r.uniform(3, 7), 9, seed=int(r.integers(9999)), size=.6, sway=.12)


BARK = A(1.12, .98, .88)


# ------------------------------------------------------------------------------------------------------------------ the quarters
def part(k, f, floor=None, h=.09):
    """Something made by itself, shaded, and taken in."""
    o = City(3)
    f(o)
    # (the boards bring their own shade: laid in after)
    decks = [q for q in o.f if q[0] == 'le_deck']
    o.f = [q for q in o.f if q[0] != 'le_deck']
    if o.f:
        o.done(None, floor=floor, h=h)
    from po_form import lit
    for m, p, N, c, uv in decks:
        o.add('le_trim', p.reshape(-1, 3), N.reshape(-1, 3), lit(np.asarray(c, float).reshape(-1, 3), np.ones(len(p) * 3)), uv.reshape(-1, 2))
    k.fold(o)


def platform(k, d, way, trees, rail='rope', vines=9, low=5.0, tone=1.0, w=.58):
    part(k, lambda o: o.floor(d, way, w, tone=tone))
    part(k, lambda o: (o.rim(d), o.rail(d, rail)))
    part(k, lambda o: o.carry(d, trees, low))
    part(k, lambda o: o.vines(d, vines))


def bridges(k, name):
    """The bridges a deck's piece brings with it: those that start on it, and those from the plaza to it."""
    for b in P['bridges']:
        if (b['b'] if b['a'] == 'plaza' else b['a']) == name:
            part(k, lambda o: o.bridge(b))


def own_tree(d):
    t = TREES[d['tree']]
    return (t['x'], t['y'], TREE_R[t['m']])


def jibs(k, name):
    for d, a in HANG:
        if d == name:
            part(k, lambda o: o.jib(D[d], a))


def plaza(k):
    d = D['plaza']
    r, n = d['r'], 16
    polys, rr = [], np.random.default_rng(4)
    rows = np.linspace(2.4, r, 24)
    for s in range(n):                                                    # sixteen fields of boards, each across its own ray
        a, h = TAU * (s + .5) / n, math.pi / n
        u, v = az(a)[:2], az(a + math.pi / 2)[:2]
        for i in range(len(rows) - 1):
            q0, q1 = rows[i] * math.cos(h) + .016, rows[i + 1] * math.cos(h) - .016
            l0, l1 = q0 * math.tan(h) - .02, q1 * math.tan(h) - .02
            polys.append([u * q0 - v * l0, u * q0 + v * l0, u * q1 + v * l1, u * q1 - v * l1])
        # (the bow left between the last board and the round rim)
        q0 = r * math.cos(h) + .016
        m = np.linspace(-h, h, 5) * .985
        for j in range(4):
            e0, e1 = az(a + m[j])[:2] * r, az(a + m[j + 1])[:2] * r
            polys.append([u * q0 + v * (q0 * math.tan(m[j])), u * q0 + v * (q0 * math.tan(m[j + 1])), e1, e0])
    hub = [[A(math.cos(q) * R, math.sin(q) * R) for q, R in ((TAU * i / 8, 0.0), (TAU * i / 8, 2.36), (TAU * (i + 1) / 8, 2.36), (TAU * (i + 1) / 8, 0.0))] for i in range(8)]
    part(k, lambda o: (o.boards(polys + hub, 0.0, 0, shade_of(d, [(0, 0, 3.4)]), tone=A(1.08, 1.04, .94)), o.under((0, 0), r - .02, -.085, .4)))
    part(k, lambda o: (o.rim(d), o.rail(d, 'rope')))

    def inlay(o):                                                         # two rings of pale cord let into the boards, as a dance floor's
        for R in (5.2, 11.6):
            a = np.linspace(0, TAU, 65)
            o.tube('le_straw', np.stack([np.cos(a) * R, np.sin(a) * R, np.full(65, -.02)], 1), .085, 5, STRAW, 3, cap=False, seed=3)
        for i in range(16):
            a = TAU * i / 16
            o.beam(az(a) * 2.5 + A(0, 0, -.018), az(a) * (r - .1) + A(0, 0, -.018), .15, .07, tone=.62)
    part(k, inlay)
    tr = [(*T0, 3.8), (0, 19.1, 2.8), (19.1, 0, 2.8), (0, -19.1, 2.8)]
    part(k, lambda o: o.carry(d, tr, 6.0))
    part(k, lambda o: o.vines(d, 26, L=(1.8, 6.5)))
    jibs(k, 'plaza')

    def life(o):
        for a, kind in ((22, 0), (338, 1), (112, 1)):
            stall(o, spot(d, a, 12.4), rad(a) + math.pi, kind)
        drums(o, spot(d, 248, 9.6), rad(248) + math.pi)
        for a in (258, 238):
            bench(o, spot(d, a, 12.6), rad(a) + math.pi)
        for a in (84, 72, 148, 160, 300, 288):
            bench(o, spot(d, a, 13.4), rad(a) + math.pi)
        table(o, spot(d, 154, 11.6), rad(154)), fruit(o, spot(d, 154, 11.6) + A(0, 0, .90), .30, .2, 1, 6, 3)
        fruit(o, spot(d, 294, 13.9), .45, .5, 3, 9, 4), jar(o, spot(d, 66, 14.1), 1.0), jar(o, spot(d, 68.5, 13.3), .7, A(.95, .6, .25)), jar(o, spot(d, 282, 13.9), .9)
    part(k, life, 0.0)

    def lights(o):
        N, E, S_ = (0, 19.1), (19.1, 0), (0, -19.1)
        for p, q in ((N, E), (E, S_), (N, T0), (S_, T0)):
            o.string(o.tie(p, 9.6 if p == T0 else 7.25, q), o.tie(q, 9.6 if q == T0 else 7.25, p), 1.0, 2.8)
    part(k, lights)
    # the lift's sheer legs over its shaft: stayed to two of the giants, the rope over a wheel to a winch
    a = rad(225)
    u, v = az(a), az(a + math.pi / 2)
    top = at3(P['lift']['at'], 11.4) - u * .62                              # (the wheel: its outer side plumb over the pod)

    def legs(o):
        for s in (-1, 1):
            f = u * 14.7 + v * s * 4.55
            o.log(f - A(0, 0, .3), top + v * s * .42 + A(0, 0, .5), .30, .22, .008, 9, .82, 3)
            o.winding(f + A(0, 0, .22), (0, 0, 1), .32, 4, .05)
            o.log(f - A(0, 0, .3), f + A(0, 0, 1.5), .20, .20, 0, 8, .78, 0)
            o.log(f + v * s * -.05 + A(0, 0, 1.6), f - u * 2.6 + A(0, 0, .0), .13, .13, 0, 7, .8, 0)
        for h in (.56, .80):
            m = [(u * 14.7 + v * s * 4.55) * (1 - h) + (top + v * s * .42 + A(0, 0, .5)) * h for s in (-1, 1)]
            o.log(m[0] - v * .4, m[1] + v * .4, .13, .12, .004, 7, .84, 1)
            for e in m:
                o.lash(e, v, .16, 3, .04)
        o.lash(top + A(0, 0, .2), (0, 0, 1), .50, 3, .06)
        o.log(top - v * .62, top + v * .62, .10, .10, 0, 8, .7, 0)          # the wheel's pin, the wheel
        t = np.linspace(0, TAU, 21)
        for x in (-.10, .10):
            o.tube('po_wood', np.array([top + v * x + u * math.cos(q) * .62 + A(0, 0, math.sin(q) * .62) for q in t]), .09, 6, .95, 2, cap=False, seed=1)
        for i in range(6):
            q = TAU * i / 6
            o.log(top, top + u * math.cos(q) * .6 + A(0, 0, math.sin(q) * .6), .045, .04, 0, 5, .85, 0)
        for c, z in (((0, -19.1), 13.0), (T0, 14.5)):                        # the stays
            o.rope([top + A(0, 0, .45), o.tie(c, z, top, .07)], .055, 6, .35, 11)
        w = u * 10.6 + v * 7.4                                            # the winch: a drum between two trestles, its hand wheel
        o.rope([top - u * .62 + A(0, 0, .05), w + A(0, 0, 1.62)], .06, 6, .12, 9)
        for s in (-1, 1):
            for g in (-.7, .7):
                o.log(w + v * s * .85 + u * g, w + v * s * .85 + A(0, 0, 1.4), .11, .10, 0, 7, .8, 0)
            o.lash(w + v * s * .85 + A(0, 0, 1.24), v, .17, 3, .03)
        o.log(w - v * 1.0 + A(0, 0, 1.35), w + v * 1.55 + A(0, 0, 1.35), .12, .12, 0, 8, .8, 0)
        o.lathe('po_wood', [(.27, -.62), (.27, .62)], w + A(0, 0, 1.35), 10, .9, np.stack([u, A(0, 0, 1), v], 1) * [1, 1, 1])
        o.winding(w + A(0, 0, 1.35), v, .28, 8, .055)
        hub_ = w + v * 1.35 + A(0, 0, 1.35)
        o.tube('po_wood', np.array([hub_ + u * math.cos(q) * 1.05 + A(0, 0, math.sin(q) * 1.05) for q in t]), .085, 6, .95, 2, cap=False, seed=1)
        for i in range(8):
            q = TAU * i / 8
            e = u * math.cos(q) + A(0, 0, math.sin(q))
            o.log(hub_, hub_ + e * 1.32, .045, .04, 0, 5, .9, 0)
        rope_coil(o, u * 12.6 + v * 6.7)
    part(k, legs)


def stair(k):
    """The spiral round the great tree, its landing, and the roots one climbs to it by."""
    c = at3(T0)
    z0, q_ = -8 * S_RISE, 13
    zz = lambda a: z0 + a / (math.pi / 2) * S_RISE
    n = q_ * 9
    da = q_ * math.pi / 2 / n
    rr = np.random.default_rng(8)

    def treads(o):
        for i in range(n):
            a0, a1 = i * da - .012, (i + 1) * da + .004
            z = zz((i + 1) * da)
            tn = rr.uniform(.82, 1.12)
            r0, r1 = S_IN - .35, S_OUT + rr.uniform(-.06, .08)
            V = np.array([c + az(a) * r + A(0, 0, z - h) for h in (0, .11) for a in (a0, a1) for r in (r0, r1)])
            f = np.array([(0, 1, 3), (0, 3, 2), (4, 7, 5), (4, 6, 7), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (1, 5, 7), (1, 7, 3)])
            pv, part_ = rr.random(), (int(rr.integers(4)), 4)
            U = sheet('board', np.array([0, 0, 1, 1] * 2), pv + np.array([0, 1] * 4) * .85, part_)
            o.raw(V, f, U[f], np.array([.8, 1, .8, 1, .4, .5, .4, .5])[:, None] * tn * A(1, 1, 1), 25, 'le_deck')
    part(k, treads)

    def timber(o):
        t = np.linspace(0, q_ * math.pi / 2, q_ * 6 + 1)
        o.tube('po_wood', np.array([c + az(a) * (S_OUT - .32) + A(0, 0, zz(a) - .24) for a in t]), .16, 7, .78, 1.5, .02, cap=True, seed=2)
        o.tube('le_withe', np.array([c + az(a) * (S_OUT + .02) + A(0, 0, zz(a) - .08) for a in t]), .11, 6, HONEY, 3, cap=True, seed=1)
        for i in range(q_ * 3 + 1):
            a = i * math.pi / 6
            z = zz(a) - .30
            o.log(c + az(a) * 3.5 + A(0, 0, z - 2.4), c + az(a) * (S_OUT - .35) + A(0, 0, z), .13, .11, .015, 6, .74, 1)
            if i % 3 == 0:
                o.winding(c + A(0, 0, z - 2.1), (0, 0, 1), 3.95, 2, .07) if i % 6 == 0 else None
    part(k, timber, h=.12)

    def rails(o):
        # (open where a deck meets it: [the turn it is at, how far each side])
        meets = [(math.pi, .52), (4 * math.pi, .42), (5 * math.pi, .52), (6.5 * math.pi, .46), (0, .25)]
        shut = lambda a: any(abs(a - m) < w for m, w in meets)
        run = []
        m = q_ * 4
        for i in range(m + 1):
            a = i * math.pi / 8
            if shut(a):
                run and ends(o, run)
                run = []
                continue
            run.append(a)
        run and ends(o, run)

    def ends(o, run):
        if len(run) < 2:
            return
        ps = [c + az(a) * (S_OUT - .16) + A(0, 0, zz(a)) for a in run]
        for p in ps:
            o.log(p - A(0, 0, .35), p + A(0, 0, 1.30), .09, .075, .006, 6, .86, 0)
            for h in (1.10, .58):
                o.lash(p + A(0, 0, h), (0, 0, 1), .09, 2, .024)
        for p, q in zip(ps[:-1], ps[1:]):
            for h in (1.10, .58):
                o.rope([p + A(0, 0, h), q + A(0, 0, h)], .032, 5, .06, 5)
    part(k, rails)

    # the climb: strangler roots up the trunk's side to a small landing beside the stair's foot
    a = rad(-26)
    u, v = az(a), az(a + math.pi / 2)
    foot, W, F_ = -24.6, 1.72, 7.7
    top = z0

    def roots(o):
        r = np.random.default_rng(12)
        for i in range(9):
            y = -W + 2 * W * (i + .5) / 9
            m = 9
            t = np.linspace(0, 1, m)
            R = r.uniform(.24, .34)
            P_ = c + u * (F_ - R - .02 - .10 * (i % 2)) + v * y + A(0, 0, 1) * (foot + (top - .28 - foot) * t)[:, None] + v * (.17 * np.sin(t * r.uniform(5, 9) + r.uniform(0, 6)))[:, None] + u * (1.3 * (1 - t) ** 6)[:, None]
            o.bark(P_, R * (1 + .5 * (1 - t) ** 3), 7, BARK * r.uniform(.88, 1.12), .07, i + 2)
        for s in (-1, 1):
            for i in range(4):
                R = .42
                t = np.linspace(0, 1, 7)
                P_ = c + u * (4.2 + .85 * i) + v * s * (W - .12) + A(0, 0, 1) * (foot + (top - .3 - foot) * t)[:, None] + v * (.12 * np.sin(t * 7 + i))[:, None]
                o.bark(P_, np.full(7, R), 7, BARK * r.uniform(.8, 1.0), .06, i + 20)
        for i in range(12):                                                # the holds: thin roots across, wound in and out
            z = foot + 1.0 + i * .74
            x = np.linspace(-W - .15, W + .15, 9)
            o.tube('po_wood', c + u * (F_ + .02 + .07 * np.sin(x * 4 + i))[:, None] + v * x[:, None] + A(0, 0, 1) * (z + .16 * np.sin(x * 1.4 + i * 2.1))[:, None] - u * (.34 * (np.abs(x) / (W + .15)) ** 6)[:, None], .065, 5, A(.60, .48, .40), 1.5, .05, cap=True, seed=i)
        # what is seen between them: the dark behind
        B = [(3.6, -W), (F_ - .42, -W), (F_ - .42, W), (3.6, W)]
        V = np.array([c + u * x + v * y + A(0, 0, z) for z in (foot, top - .25) for x, y in B])
        f = np.array([(0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6)])
        o.raw(V, f, sheet('bark', np.array([.1, .9, .1, .9] * 2), V[:, 2] * .2)[f], .30, 20)
        for i in range(7):
            o.ivy(c + u * (F_ - .1) + v * r.uniform(-W - .2, W + .2) + A(0, 0, top - .1 - .2 * i), r.uniform(1.2, 3.2), 6, seed=i, size=.42, sway=.1)
    part(k, roots)

    def landing(o):
        o.boards([[(c + u * x0 + v * y0)[:2], (c + u * x1 + v * y0)[:2], (c + u * x1 + v * (y0 + .50))[:2], (c + u * x0 + v * (y0 + .50))[:2]]
                  for i in range(10) for y0 in (-2.35 + .52 * i,) for x0, x1 in ((4.0 if abs(y0) < 1.6 else 4.6, F_ + .06),)], top, 0, lambda p: np.ones(np.shape(p)[:-1]), ends=True)
        for x in (4.6, 6.2, 7.5):
            o.log(c + u * x - v * 2.45 + A(0, 0, top - .20), c + u * x + v * 2.95 + A(0, 0, top - .20), .13, .13, .004, 7, .75, 1)
        q = c + v * -2.25
        for x in (4.9, 6.2, 7.45):
            p = q + u * x + A(0, 0, top)
            o.log(p - A(0, 0, .3), p + A(0, 0, 1.3), .09, .08, 0, 6, .86, 0)
            o.lash(p + A(0, 0, 1.1), (0, 0, 1), .09, 3, .024)
        for h in (1.1, .58):
            o.rope(np.array([q + u * x + A(0, 0, top + h) for x in (4.9, 6.2, 7.45)]), .032, 5)
        V = [c + u * x + v * y + A(0, 0, top - .09) for x, y in ((4.0, -2.35), (F_, -2.35), (F_, 2.8), (4.0, 2.8))]
        o.raw(np.array(V), np.array([(0, 2, 1), (0, 3, 2), (0, 1, 2), (0, 2, 3)]), sheet('board', np.array([0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0][:12]), np.zeros(12), (0, 4)), .35, 20)
    part(k, landing)


def upper(k):
    d = D['upper']
    platform(k, d, rad(115), [(*T0, 3.8)], 'wattle', 16, 6.5, A(1.06, 1.03, .95))

    def life(o):
        for a, r in ((160, 9.4), (44, 9.4)):
            bench(o, spot(d, a, r), rad(a) + math.pi)
        fruit(o, spot(d, 172, 9.6), .5, .55, 1, 10, 2), jar(o, spot(d, 31, 9.8), 1.1), jar(o, spot(d, 26, 9.1), .8, A(.95, .6, .25))
        pipes(o, spot(d, 148, 9.0), rad(148) + math.pi)
    part(k, life, d['z'])


WOVEN = ('n1', 'n3', 'w2', 'low1', 's1')                               # (their rails: panels, the others' ropes)


def quarter(k, n):
    """A deck with its timber, rails, bridges and life."""
    d = D[n]
    if n == 'mid':
        t = [(TREES[D['low1']['tree']]['x'], TREES[D['low1']['tree']]['y'], 2.8), (*T0, 3.8)]
    else:
        t = [own_tree(d)] if d['tree'] is not None else [(*d['c'], TREE_R['stump'])]
    way = rad(90) if n == 'mid' else rad(d['gaps'][0][0] + 90)
    platform(k, d, way, t, 'wattle' if n in WOVEN else 'rope', 9 if d['tree'] is None or n == 'mid' else 12, 4.0 if n == 'mid' else 5.0, A(1, 1, 1) * (1.04 if d['z'] > 3 else .98))
    jibs(k, n)
    bridges(k, n)
    if n in LIFE:
        part(k, lambda o: LIFE[n](o, d))
    if n in ALSO:
        ALSO[n](k)


def tree_string(k, p, q, z0, z1, sag, every=2.8, limb=True):
    """Lamps on a rope from one giant to another, each (x, y, radius)."""
    part(k, lambda o: o.string(o.tie(p, z0, q, limb=limb), o.tie(q, z1, p, limb=limb), sag, every))


LIFE = dict(
    n1=lambda o, d: (bench(o, spot(d, 285, 6.6), rad(285) + math.pi), fruit(o, spot(d, 300, 6.9), .42, .45, 0, 8, 1), jar(o, spot(d, 150, 7.0), .9)),
    n2=lambda o, d: (hammock(o, spot(d, 5, 6.4), spot(d, 318, 6.4)), jar(o, spot(d, 215, 6.2), .8), fruit(o, spot(d, 150, 6.3), .4, .4, 4, 8, 3)),
    # the players' deck: drums, the flute maker
    n3=lambda o, d: (drums(o, spot(d, 209, 6.1), rad(209) + math.pi), pipes(o, spot(d, 132, 7.0), rad(132) + math.pi), bench(o, spot(d, 300, 7.4), rad(300) + math.pi), bench(o, spot(d, 322, 7.4), rad(322) + math.pi),
                     table(o, spot(d, 276, 7.2), rad(276)), o.tube('le_plain', [spot(d, 276, 7.2) + A(-.5, .1, .94), spot(d, 276, 7.2) + A(.4, .0, .94)], .05, 7, A(1.15, .85, .4), 1)),
    mid=lambda o, d: (bench(o, spot(d, 250, 5.6), rad(250) + math.pi), bench(o, spot(d, 285, 5.6), rad(285) + math.pi), jar(o, spot(d, 267, 5.9), .9), lantern_post(o, spot(d, 50, 6.0), 3.6, -az(rad(50)))),
    w1=lambda o, d: (loom(o, spot(d, 262, 5.6), rad(262) + math.pi), fruit(o, spot(d, 236, 6.4), .42, .45, 2, 8, 1), bench(o, spot(d, 285, 6.3), rad(285) + math.pi, 1.6)),
    w2=lambda o, d: (jar(o, spot(d, 340, 6.5), 1.0), jar(o, spot(d, 348, 6.2), .7, A(.95, .6, .25)), bench(o, spot(d, 0, 6.6), math.pi)),
    w3=lambda o, d: (hammock(o, spot(d, 135, 6.3), spot(d, 180, 6.3)), fruit(o, spot(d, 285, 6.3), .42, .45, 1, 8, 2), table(o, spot(d, 300, 6.0), rad(300))),
    low1=lambda o, d: (jar(o, spot(d, 300, 6.2), .9), fruit(o, spot(d, 78, 6.4), .42, .45, 3, 8, 2)),
    # the rope makers
    low2=lambda o, d: (rope_coil(o, spot(d, 110, 6.2)), rope_coil(o, spot(d, 118, 5.3), .36), bench(o, spot(d, 300, 6.2), rad(300) + math.pi)),
    low3=lambda o, d: (stall(o, spot(d, 95, 6.4), rad(95) + math.pi, 1), bench(o, spot(d, 38, 7.0), rad(38) + math.pi), fruit(o, spot(d, 10, 7.0), .45, .5, 0, 9, 2)),
    # the carvers: gourds hollowed, instruments
    s1=lambda o, d: (table(o, spot(d, 196, 6.8), rad(196) + math.pi), jar(o, spot(d, 214, 7.0), .8), jar(o, spot(d, 220, 6.6), .55, A(.95, .6, .25)), pipes(o, spot(d, 60, 7.0), rad(60) + math.pi, 7),
                     jar(o, spot(d, 196, 6.8) + A(0, .2, .9), .4, A(1.05, .7, .3))),
    s2=lambda o, d: (bench(o, spot(d, 20, 6.8), rad(20) + math.pi), fruit(o, spot(d, 5, 7.0), .42, .45, 4, 8, 1), jar(o, spot(d, 215, 6.8), .9)),
    s3=lambda o, d: (hammock(o, spot(d, 118, 6.2), spot(d, 72, 6.2)), fruit(o, spot(d, 185, 6.4), .42, .45, 2, 8, 4)),
    range=lambda o, d: (discs(o, spot(d, 200, 7.2), rad(200) + math.pi), discs(o, spot(d, 100, 7.4), rad(100) + math.pi), bench(o, spot(d, 75, 7.6), rad(75) + math.pi),
                        bench(o, spot(d, 225, 7.6), rad(225) + math.pi), jar(o, spot(d, 88, 7.9), .9)),
)
ALSO = dict(
    n1=lambda k: tree_string(k, (0, 19.1, 2.8), own_tree(D['n1']), 9.4, 9.4, 1.1),
    n2=lambda k: tree_string(k, own_tree(D['n2']), own_tree(D['n3']), 12.4, 13.0, .7),
    w1=lambda k: tree_string(k, own_tree(D['w1']), (-45, 33, 2.5), 8.6, 9.2, 1.1),
    low3=lambda k: tree_string(k, own_tree(D['low3']), (-14, -34, 2.5), -1.0, -.4, 1.6, limb=False),
    range=lambda k: throwing(k),
    g1=lambda k: roost(k, 0), g2=lambda k: roost(k, 1), g3=lambda k: roost(k, 2),
)


def discs(k, b, a):
    """The disc throwers' rack: bamboo discs stood in it, a basket of them beside."""
    b, u, v = np.array(b, float), az(a), az(a + math.pi / 2)
    for s in (-1, 1):
        k.log(b + v * s * 1.1 - u * .25, b + v * s * 1.1 - u * .25 + A(0, 0, 1.5), .06, .05, 0, 6, .85, 0)
        k.log(b + v * s * 1.1 + u * .35, b + v * s * 1.1 - u * .25 + A(0, 0, 1.2), .05, .05, 0, 6, .8, 0)
    for z in (.35, .95):
        k.beam(b - v * 1.25 + A(0, 0, z), b + v * 1.25 + A(0, 0, z), .34, .06, up=(u * -.25 + A(0, 0, 1)))
        for i in range(6):
            c = b + v * (-.95 + .38 * i) + A(0, 0, z + .24)
            M = np.stack([unit(u * .2 + A(0, 0, 1)), v * .25 + u * .97, np.cross(unit(u * .2 + A(0, 0, 1)), v)], 1)
            M = np.linalg.qr(np.stack([A(0, 0, 1), u, v], 1))[0]
            M = M * np.sign(np.linalg.det(M))
            k.lathe('le_plain', [(.02, -.035), (.19, -.03), (.205, 0), (.19, .03), (.02, .035)], c, 12, [A(1.25, 1.0, .45), A(.55, .95, .2), A(1.2, .5, .15)][i % 3], M)


def target(k, x, y, z, a):
    """A mark for the disc throwers: a dead trunk in the water, a round of straw hung from its arm."""
    foot, u, v = -28.0, az(a), az(a + math.pi / 2)
    b = A(x, y, 0)
    k.bark(np.array([b + A(.2 * math.sin(i), .2 * math.cos(i * 1.3), foot + (z + 2.6 - foot) * i / 6) for i in range(7)]), np.linspace(.75, .36, 7), 9, BARK, .06, 3)
    e = np.array([b[0] + .2 * math.sin(6), b[1] + .2 * math.cos(7.8), 0])
    k.log(e - v * .7 + A(0, 0, z + 2.1), e + v * 2.5 + A(0, 0, z + 2.35), .14, .11, .01, 7, .8, 1)
    k.lash(e + A(0, 0, z + 2.16), v, .36, 3, .04)
    c = e + v * 1.75 + A(0, 0, z)
    M = np.stack([v, A(0, 0, 1), u], 1)
    M = M * np.array([1, 1, np.sign(np.linalg.det(M))])
    for r0, r1, col in ((.0, .26, A(1.3, .30, .12)), (.26, .60, A(1.4, 1.3, 1.0)), (.60, .94, A(.5, .95, .2)), (.94, 1.18, A(1.4, 1.3, 1.0))):
        k.lathe('le_plain', [(max(.01, r0), -.09), (r1, -.09 + .02 * r1), (r1, .09 - .02 * r1), (max(.01, r0), .09)], c, 18, col, M)
    t = np.linspace(0, TAU, 21)
    k.tube('le_straw', c + (np.cos(t)[:, None] * v + np.sin(t)[:, None] * A(0, 0, 1)) * 1.2, .10, 6, STRAW, 3, cap=False)
    for s in (-1, 1):
        k.rope([c + v * s * .75 + A(0, 0, .98), c + v * s * .55 + A(0, 0, 2.28)], .03, 5, 0, 2)


def throwing(k):
    """The disc throwers' stump and its marks out over the marsh."""
    part(k, lambda o: stump(o, D['range']))
    for x, y, z in TARGETS:
        a = math.atan2(y - D['range']['c'][1], x - D['range']['c'][0])
        part(k, lambda o: target(o, x, y, z, a))


def mark(x, y, z):
    """The middle of a round of straw (target() hangs it beside its trunk)."""
    v = az(math.atan2(y - D['range']['c'][1], x - D['range']['c'][0]) + math.pi / 2)
    return A(x + .2 * math.sin(6), y + .2 * math.cos(7.8), z) + v * 1.75


TARGETS = ((80.5, -56, -3.2), (76, -70, -4.2), (64, -72, -2.0))


def roost(k, i):
    """The Gukko Force's place: three giants cut level under the open sky, a nest on each, room to land beside it."""
    for n, na, pa, ta in ROOST[i:i + 1]:
        d = D[n]
        part(k, lambda o: stump(o, d))
        part(k, lambda o: nest(o, spot(d, na, d['r'] - 3.65), rad(na), 2.25, 3 - i % 2, i + 1), d['z'])

        def life(o):
            perch(o, spot(d, pa, d['r'] - 1.0), rad(pa) + math.pi)
            fruit(o, spot(d, na + 48, d['r'] - 1.5), .5, .5, i, 10, i), fruit(o, spot(d, na + 58, d['r'] - 1.4), .4, .42, i + 2, 8, i + 5)
            b = spot(d, na - 52, d['r'] - 1.6)                             # a drinking trough: a log hollowed
            v = az(rad(na - 52) + math.pi / 2)
            w = az(rad(na - 52))
            t = np.radians(np.linspace(-220, 40, 10))
            X = np.concatenate([np.c_[np.cos(t), np.sin(t)] * .32, np.c_[np.cos(t), np.sin(t)][::-1] * .235])
            m = len(X)
            V = np.concatenate([b + v * s * .84 + w * X[:, :1] + A(0, 0, 1) * (X[:, 1:] + .30) for s in (-1, 1)])
            f = np.array([y for j in range(m) for y in ((j, m + j, m + (j + 1) % m), (j, m + (j + 1) % m, (j + 1) % m))])
            nn = np.cross(V[f[8, 1]] - V[f[8, 0]], V[f[8, 2]] - V[f[8, 0]])
            f = f if nn @ (V[f[8]].mean(0) - b - A(0, 0, .30)) > 0 else f[:, ::-1]
            o.raw(V, f, sheet('board', np.tile(np.linspace(0, 1, m), 2), np.repeat([0, .5], m), (1, 4))[f], np.repeat([1, .62], 10)[None].repeat(2, 0).reshape(-1, 1) * A(.8, .8, .8), 40)
            for s in (-1, 1):                                              # (its ends left whole)
                o.log(b + v * s * .80 + A(0, 0, .30), b + v * s * 1.02 + A(0, 0, .30), .325, .315, 0, 10, .8, 0)
            V = np.array([b + v * s * .82 + w * g * .205 + A(0, 0, .42) for s, g in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            f = np.array([(0, 1, 2), (0, 2, 3)])
            f = f if np.cross(V[1] - V[0], V[2] - V[0])[2] > 0 else f[:, ::-1]
            o.put('le_plain', V, f, None, A(.45, .85, .95), 20)
        part(k, life, d['z'])

        def tongue(o):                                                    # where they come in: a stage out over the drop, no rail on it
            u, v = az(rad(ta)), az(rad(ta) + math.pi / 2)
            e = at3(d['c'], d['z'])
            L = 4.4
            o.boards([[(e + u * (d['r'] - .15) + v * y)[:2], (e + u * (d['r'] + L - .06 * abs(j - 4)) + v * y)[:2], (e + u * (d['r'] + L - .06 * abs(j - 4)) + v * (y + .57))[:2], (e + u * (d['r'] - .15) + v * (y + .57))[:2]]
                      for j in range(10) for y in (-2.95 + .59 * j,)], d['z'], 0, lambda p: np.ones(np.shape(p)[:-1]), ends=True)
            V = np.array([e + u * x + v * y - A(0, 0, .09) for x, y in ((d['r'] - .4, -2.9), (d['r'] + L - .3, -2.9), (d['r'] + L - .3, 2.9), (d['r'] - .4, 2.9))])
            V, f = np.vstack([V, V - A(0, 0, .025)]), np.array([(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6)])
            o.raw(V, f, sheet('board', V[f][:, :, 1] % .9, V[f][:, :, 0] * .3, (1, 4)), .5, 20)
            for y in (-2.2, 0, 2.2):
                o.log(e + u * (d['r'] * .5) + v * y - A(0, 0, .28), e + u * (d['r'] + L + .25) + v * y - A(0, 0, .22), .15, .12, .004, 7, .78, 1)
            for y in (-1.6, 1.6):
                q = at3(d['c'], d['z'] - 5.2) + u * 2.8 + v * y * .8
                o.log(q, e + u * (d['r'] + L * .45) + v * y - A(0, 0, .42), .18, .15, .01, 7, .74, 1)
            for x in (d['r'] + .8, d['r'] + L - .5):
                o.log(e + u * x - v * 3.1 - A(0, 0, .38), e + u * x + v * 3.1 - A(0, 0, .38), .11, .10, .004, 7, .76, 0)
            for s in (-1, 1):                                             # streamers at its corners show the wind
                p = e + u * (d['r'] - .35) + v * s * 3.35
                o.log(p - A(0, 0, .4), p + A(0, 0, 3.6), .10, .07, .01, 7, .85, 1)
                o.winding(p + A(0, 0, 3.3), (0, 0, 1), .08, 3, .025)
                for j, col in enumerate((A(1.35, .40, .12), A(.55, 1.0, .2))):
                    t = np.linspace(0, 1, 7)
                    w = (u * .55 + v * .83 * (1 if i % 2 else -1))
                    X = p + A(0, 0, 3.32 - .16 * j) + w * (1.9 * t)[:, None] + A(0, 0, 1) * (-.5 * t ** 1.5 + .10 * np.sin(t * 8 + j))[:, None] + np.cross(w, A(0, 0, 1)) * (.14 * np.sin(t * 7 + j * 2))[:, None]
                    V = np.vstack([X + A(0, 0, .11) * (1 - .4 * t)[:, None], X - A(0, 0, .11) * (1 - .4 * t)[:, None]])
                    f = np.array([y for m in range(6) for y in ((m, m + 1, m + 8), (m, m + 8, m + 7))])
                    o.put('le_plain', V, np.vstack([f, f[:, ::-1]]), None, col, 60)
        part(k, tongue)


# (deck, the way its nest lies, its perch, where the birds come in: over the lake)
ROOST = [('g1', 224, 118, 330), ('g2', 318, 66, 15), ('g3', 200, 268, 100)]


def lift_cage(k):
    """The pod: a great round basket, open above, its ropes from eight stakes to one ring. Its floor at 0; the way in on both sides."""
    R = P['lift']['r']
    d = dict(c=(0, 0), z=0.0, r=R - .05, huts=[], gaps=[[45, 24, 'x'], [225, 24, 'x']])
    part(k, lambda o: o.floor(d, .3, .52, tone=A(1.05, 1.02, .94)))

    def body(o):
        a = np.linspace(0, TAU, 41)
        ring = lambda r, z: np.stack([np.cos(a) * r, np.sin(a) * r, np.full(41, z)], 1)
        o.tube('le_withe', ring(R - .05, -.12), .16, 7, HONEY, 3, cap=False)
        o.tube('le_withe', ring(R * .80, -.26), .13, 6, BURNT, 3, cap=False)
        o.tube('le_withe', ring(R * .50, -.30), .12, 6, BURNT, 3, cap=False)
        for i in range(4):
            u = az(TAU * i / 8 + .2)
            o.log(-u * (R - .1) - A(0, 0, .18), u * (R - .1) - A(0, 0, .18), .11, .11, 0, 6, .75, 0)
        for s0, s1 in ((45 + 24, 225 - 24), (225 + 24, 405 - 24)):
            t = np.linspace(rad(s0), rad(s1), 17)
            for j in range(4):
                o.tube('le_withe' if j < 3 else 'le_straw', np.stack([np.cos(t) * (R - .02 + .03 * j), np.sin(t) * (R - .02 + .03 * j), np.full(17, .16 + .25 * j)], 1), .135, 6, [BURNT, HONEY, BURNT, STRAW][j], 3, cap=True, seed=j)
            for q in np.linspace(rad(s0), rad(s1), 4):
                p = az(q) * (R + .02)
                o.log(p - A(0, 0, .2), p + A(0, 0, 1.25), .085, .075, 0, 7, .85, 0)
                o.lash(p + A(0, 0, 1.05), (0, 0, 1), .10, 3, .03)
                o.tube('po_rope', [p + A(0, 0, 1.0), p * .56 + A(0, 0, 4.2), az(q) * .30 + A(0, 0, 7.35)], .045, 6, 1.0, 5, cap=True)
        t = np.linspace(0, TAU, 13)
        o.tube('po_rope', np.stack([np.cos(t) * .30, np.sin(t) * .30, np.full(13, 7.36)], 1), .07, 6, .9, 5, cap=False)
        for i in range(4):
            o.rope([az(TAU * i / 4) * .30 + A(0, 0, 7.36), A(0, 0, 7.82)], .045, 5, 0, 2)
        o.winding(A(0, 0, 7.80), (0, 0, 1), .07, 4, .035)
    part(k, body)


def lift_rope(k):
    """A metre of the hawser, from 0 up: drawn as long as it is."""
    k.raw(*rope_unit())
    k.done(None)


def rope_unit():
    n = 7
    a = TAU * np.arange(n + 1) / n
    V = np.array([(math.cos(q) * .07, math.sin(q) * .07, z) for z in (0, 1) for q in a])
    f = np.array([y for j in range(n) for y in ((j, j + 1, n + 2 + j), (j, n + 2 + j, n + 1 + j))])
    return V, f, sheet('rope', np.tile(np.linspace(0, 1, n + 1), 2), np.repeat([0, .45], n + 1))[f]


# what a body cannot walk through, from what is drawn: [plan x, y, half sizes or radius, turn, its foot, its top]
SOLIDS = []


def solid(make, shape):
    def made(k, b, *a, **q):
        SOLIDS.extend([round(float(v), 3) if not isinstance(v, str) else v for v in s] for s in shape(np.array(b, float), *a, **q))
        return make(k, b, *a, **q)
    return made


_box = lambda b, a, hx, hy, h, x=0.0, y=0.0: ['box', *(b + az(a) * x + az(a + math.pi / 2) * y)[:2], hx, hy, a, b[2], b[2] + h]     # (hx along the way it looks)
_round = lambda b, r, h: ['circle', b[0], b[1], r, 0, 0, b[2], b[2] + h]
bench = solid(bench, lambda b, a, L=2.2: [_box(b, a, .26, L / 2, .5)])
table = solid(table, lambda b, a, L=1.9, W=1.0, h=.86: [_box(b, a, W / 2, L / 2, .9)])
fruit = solid(fruit, lambda b, r=.42, h=.42, *_: [_round(b, r, h + .15)] if r > .35 else [])
jar = solid(jar, lambda b, h=.8, *_: [_round(b, .5 * h, h)] if h > .6 else [])
drums = solid(drums, lambda b, a: [_box(b, a, .95, 2.15, 1.3)])
pipes = solid(pipes, lambda b, a, n=6: [_box(b, a, .42, 1.42, 1.95)])
loom = solid(loom, lambda b, a: [_box(b, a, .48, 1.25, 2.3, .1)])
stall = solid(stall, lambda b, a, kind=0: [_box(b, a, .36, 2.0, 1.1, 1.15)] + [_round(b + az(a) * -1.25 + az(a + math.pi / 2) * s * 1.9, .14, 2.6) for s in (-1, 1)])
nest = solid(nest, lambda b, a, R=2.35, *_: [_round(b, R + .28, 1.3)])
perch = solid(perch, lambda b, a, w=3.6, h=2.3: [_round(b + az(a + math.pi / 2) * s * w / 2, .28, h + .3) for s in (-1, 1)])
discs = solid(discs, lambda b, a: [_box(b, a, .42, 1.3, 1.5)])
hammock = solid(hammock, lambda p, q, h=1.5: [_box((p + q) / 2 * [1, 1, 1], math.atan2(q[1] - p[1], q[0] - p[0]) + math.pi / 2, .5, float(np.hypot(*(np.array(q) - p)[:2])) / 2 + .1, 1.4)])
lantern_post = solid(lantern_post, lambda b, *_: [_round(b, .2, 3.6)])


GROUPS = dict(plaza=plaza, stair=stair, upper=upper, **{n: (lambda k, n=n: quarter(k, n)) for n in D if n not in ('plaza', 'upper')})
if __name__ == '__main__':
    os.makedirs('p', exist_ok=True)
    want = sys.argv[1:] or [*GROUPS, 'lift_cage', 'lift_rope']
    glow = City(5)
    for name in want:
        k = City(5)
        {**GROUPS, 'lift_cage': lift_cage, 'lift_rope': lift_rope}[name](k)
        if name in GROUPS and 'le_glow' in k.d:                            # (every lamp's light one piece: one draw)
            glow.d.setdefault('le_glow', [[], [], [], []])
            for a, b in zip(glow.d['le_glow'], k.d.pop('le_glow')):
                a.extend(b or [])
        k.save(('city_' if name in GROUPS else '') + name)
    if not sys.argv[1:]:
        glow.save('city_glow')
        lu, lv = az(rad(225)), az(rad(315))
        for s in (-1, 1):                                                  # (the lift's legs, its winch)
            SOLIDS.append(['circle', *(lu * 14.7 + lv * s * 4.55)[:2], .42, 0, 0, 0, 6.0])
        SOLIDS.append(_box(lu * 10.6 + lv * 7.4, rad(225), .85, 1.6, 1.9))
        json.dump({'targets': [[round(float(v), 2) for v in mark(*q)] for q in TARGETS], 'solids': [[round(float(v), 3) if not isinstance(v, str) else v for v in q] for q in SOLIDS], 'hang': [[d, a, *np.round(at3(D[d]['c'], D[d]['z']) + az(rad(a)) * (D[d]['r'] + JIB), 3)] for d, a in HANG]},
                  open(os.path.join(HERE, '../../matanui/data/le_koro_things.json'), 'w'))
