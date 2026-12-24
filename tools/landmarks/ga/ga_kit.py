"""What everything in Ga-Koro is made with: Le-Koro's kit (le/le_kit.py, le/le_city.py) on Ga-Koro's own pictures (ga_paint.py), and
the shapes of its own: lily pads with veins, a curled rim and a stalk; leaves laid from pad to pad; domes thatched with kelp, their
doorways framed in driftwood. Metres, z up, a pad's top at 0."""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../le'))
from le_kit import A, HONEY, STRAW, TAU, Gourd, az, frame, sheet, unit, wrap  # noqa: E402,F401
sys.path.insert(0, os.path.join(HERE, '../po'))
from le_city import City, at3  # noqa: E402,F401
from po_form import noise  # noqa: E402

rad = math.radians
AQUA, PALE = np.array([.34, .92, .90]), np.array([.80, 1.0, .94])         # the lightstones' light: at its edge, at its heart
KELP, DEEP, LIME = (np.array(c) for c in ([1.0, 1.0, .92], [.72, .86, .80], [1.34, 1.22, .62]))
TILE = 5.0                                                            # the lily's skin: metres a repeat


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Ga(City):
    MAPPED = ('le_trim', 'ga_leaf')

    def save(k, name):
        if name:
            k.d = {m.replace('le_', 'ga_'): v for m, v in k.d.items()}
            super().save(name)

    # ------------------------------------------------------------------------------------------------ the lily pads
    def shape(k, d):
        """A pad's outline: its angles and how far its rim's lip stands from its middle there; how much of the rim's curl is left
        where a way comes over it; the cleft every lily's leaf has."""
        R, s = d['r'], int(abs(d['c'][0]) * 3 + abs(d['c'][1]) * 7) + 1
        r = np.random.default_rng(s)
        ph = r.uniform(0, TAU, 4)
        a = np.linspace(0, TAU, int(R * 5.2) + 1)[:-1]
        cl = rad(d['cleft'])
        a = np.unique(np.round(np.r_[a, (cl + np.linspace(-1, 1, 15) * 2.3 / R) % TAU], 4))
        open_ = np.ones(len(a))
        for g, _ in d['gaps']:
            open_ *= smooth(2.35 / R, 3.9 / R, np.abs(wrap(a - rad(g))))
        out = R * (1 + (.020 * np.sin(3 * a + ph[0]) + .014 * np.sin(5 * a + ph[1]) + .008 * np.sin(9 * a + ph[2])) * open_) + .12 * open_
        x = wrap(a - cl) * R
        out = out - min(4.2, R * .28) * np.exp(-np.abs(x / .95) ** 1.7)
        curl = (.74 + .20 * np.sin(2 * a + ph[3]) + .12 * np.sin(7 * a + ph[0])) * open_
        return a, out, curl, open_

    def pad(k, d, shade=None, under=True):
        """The leaf: its skin pillowed between its ribs, the ribs forked, the rim curled up and over, and what is seen from below."""
        c, R, z = np.array(d['c'], float), d['r'], d['z']
        r = np.random.default_rng(int(R * 100) + int(abs(c[0])))
        a, out, curl, open_ = k.shape(d)
        n, N = len(a), int(round(R * 1.15))
        ph = r.uniform(0, TAU)
        tone = 1 + r.uniform(-.07, .07, N)
        wedge = ((a - ph) % TAU) / TAU * N
        e = np.stack([np.cos(a), np.sin(a)], 1)
        rows = []                                                     # (from the middle out: how far, how high, tone)
        for q in (.0, .07, .20, .35, .50, .64, .77, .88, .96):
            w = out - 1.35
            h = .055 * np.sin(np.pi * (wedge % 1)) ** 2 * min(1, q * 2.2) + .03 * np.sin(a * 4 + q * 9 + ph) * q
            t = (np.array([1.30, 1.24, .72]) * (1 - smooth(0, .3, q)) + smooth(0, .3, q) * np.array([1.0, 1.0, .92])) * (1 - .10 * smooth(.6, 1, q))
            rows.append((q * w, h, np.ones((n, 1)) * t * (tone[wedge.astype(int) % N] * (1 - .16 * (1 - np.sin(np.pi * (wedge % 1))) ** 3 * min(1, q * 2)))[:, None]))
        dark, lip, blush = np.array([.80, .88, .74]), np.array([1.22, 1.14, .66]), np.array([.98, .62, .46])
        for off, h, t in ((-.95, .06, dark), (-.50, .26, .92 * np.ones(3)), (-.16, .66, 1.06 * np.ones(3)), (.04, .96, lip), (.17, 1.02, lip * [1.05, .95, .8]), (.24, .90, blush), (.16, .48, blush * .9), (.0, .02, blush * [.75, .85, .8])):
            rows.append((out + off * (.35 + .65 * open_), h * curl + (.0 if off < .16 else -.05 * (1 - open_)), np.ones((n, 1)) * t))
        low = -.40 if under else -.92
        for off, h, t in ((-.38, -.24, np.array([.62, .55, .42])), (-1.25, low, np.array([.50, .56, .40]))):
            rows.append((out + off, np.full(n, h), np.ones((n, 1)) * t))
        if under:                                                     # its underside, thicker toward the stalk
            for q, h in ((.70, -.62), (.40, -.92), (.17, -1.35)):
                rows.append((np.maximum((out - 1.25) * q, 1.0), np.full(n, h), np.ones((n, 1)) * np.array([.46, .56, .40])))
        V, U, C = [], [], []
        s = np.zeros(n)
        last = None
        for dist, h, t in rows:
            p = np.c_[c + e * dist[:, None], z + h]
            if last is not None:
                s = s + np.linalg.norm(p - last, axis=1)
            last = p
            V.append(p), C.append(t), U.append((e * s[:, None] + c * .37) / TILE)
        V, U, C = np.concatenate(V), np.concatenate(U), np.concatenate(C)
        for w, k_, o in ((7.0, .13, 0), (17.0, .10, 40)):             # (blotches of its own, of no two leaves the same)
            q = (np.asarray(V)[:, :2] + d['c'][0] * .73 + o) / w
            b = noise(q[:, 0], q[:, 1], q[:, 0] * 0 + o, 31)
            C = C * (1 + k_ * b)[:, None] * np.stack([1 + .5 * k_ * b, np.ones(len(b)), 1 - .4 * k_ * b], 1)
        if shade is not None:
            C = C * np.where(np.arange(len(V)) < n * 11, shade(V), 1)[:, None]
        i, j = np.meshgrid(np.arange(len(rows) - 1), np.arange(n), indexing='ij')
        i, j = i.ravel(), j.ravel()
        q = (j + 1) % n
        f = np.concatenate([np.stack([i * n + j, (i + 1) * n + j, (i + 1) * n + q], 1), np.stack([i * n + j, (i + 1) * n + q, i * n + q], 1)])
        k.raw(V, f, U[f], C, 50, 'ga_leaf')
        # its ribs, running out from the heart, each forked once
        top = lambda x, y: z

        def rib(a0, a1, q0, q1, w0, w1, h0, h1):
            m = 7
            t = np.linspace(0, 1, m)
            an = a0 + (a1 - a0) * t ** 1.3
            lim = np.interp(an % TAU, np.r_[a, a[0] + TAU], np.r_[out, out[0]]) - 1.05
            rr = (q0 + (q1 - q0) * t) * lim
            w, h = w0 + (w1 - w0) * t, h0 + (h1 - h0) * t
            P = np.c_[c + np.stack([np.cos(an), np.sin(an)], 1) * rr[:, None], np.full(m, z)]
            T = np.gradient(P, axis=0)
            T /= np.linalg.norm(T, axis=1, keepdims=True)
            S = np.stack([-T[:, 1], T[:, 0], np.zeros(m)], 1)
            W = np.concatenate([P - S * w[:, None] - A(0, 0, .05), P + A(0, 0, 1) * h[:, None], P + S * w[:, None] - A(0, 0, .05)])
            g = np.array([y for b in range(m - 1) for o in (0, m) for y in ((o + b, o + b + 1, o + m + b + 1), (o + b, o + m + b + 1, o + m + b))])
            nn = np.cross(W[g[0, 1]] - W[g[0, 0]], W[g[0, 2]] - W[g[0, 0]])
            g = g if nn[2] > 0 else g[:, ::-1]
            col = np.array([1.30, 1.26, .74]) * np.r_[np.full(m, .84), np.full(m, 1.06), np.full(m, .84)][:, None]
            col = col * (shade(W)[:, None] if shade is not None else 1)
            k.raw(W, g, (W[:, :2] / TILE)[g], col, 80, 'ga_rib')
            m_, p_, N, c_, u_ = k.f[-1]                               # (it swells out of the leaf: no side of it a wall in its own shade)
            N = N * [.42, .42, 1]
            k.f[-1] = (m_, p_, N / np.linalg.norm(N, axis=-1, keepdims=True), c_, u_)
        for i in range(N):
            b = ph + TAU * i / N
            rib(b, b, .02, .56, .24, .15, .085, .08)
            for sg in (-1, 1):
                rib(b, b + sg * TAU / N * .27, .55, .985, .14, .06, .08, .05)

    def stalk(k, d, bed):
        """What a raised pad stands on: a trunk of the lily's own, ribbed, flaring under the leaf, side shoots off it."""
        c, R, z = d['c'], d['r'], d['z']
        r = np.random.default_rng(int(abs(c[0]) * 3 + R))
        m = 9
        t = np.linspace(0, 1, m)
        top = z - .75
        P = np.c_[c[0] + .55 * np.sin(t * 2.6 + r.uniform(0, 6)) * (1 - t), c[1] + .55 * np.sin(t * 2.2 + r.uniform(0, 6)) * (1 - t), bed + (top - bed) * t]
        g = R / 12
        w = g * (1.35 + .55 * (1 - t) ** 3 + 1.5 * smooth(.78, 1.0, t) ** 1.5)
        k.bark(P, w, 14, DEEP * 1.02, .05, int(R), 0, False)
        for i in range(12):                                           # the ribs that carry the leaf from under
            a = TAU * i / 12 + .1
            e = az(a)
            k.tube('le_stem', np.array([at3(c, z - 2.2) + e * g * 1.5, at3(c, z - 1.15) + e * R * .30, at3(c, z - .78) + e * R * .62, at3(c, z - .52) + e * R * .92]), np.array([.36, .27, .17, .05]) * min(1.2, g), 6, .80, 2.0, cap=False, seed=i)
        for i in range(int(2 + R / 6)):                               # side shoots, a small leaf on each
            a = r.uniform(0, TAU)
            h0 = r.uniform(bed * .3, min(-.2, top - 2.6)) if top > 2.8 else bed * .5
            L = r.uniform(1.8, 3.6)
            q = np.linspace(0, 1, 6)
            Q = at3(c, 0) + az(a) * (g * 1.4 + L * np.sin(q * 1.4))[:, None] + A(0, 0, 1) * (h0 + (L * 1.1) * q ** 1.5)[:, None]
            if Q[-1, 2] > z - 1.6:
                continue
            k.tube('le_stem', Q, np.linspace(.11, .05, 6), 5, .8, 1.0, cap=False, seed=i)
            k.lily(Q[-1], r.uniform(.8, 1.5), i, a)

    def lily(k, p, R, seed=1, turn=0.0, tone=1.0):
        """A small round leaf with its cleft, a little cupped, seen from both sides."""
        p = np.array(p, float)
        r = np.random.default_rng(seed)
        m = 15
        a = turn + np.linspace(.16, TAU - .16, m)
        V = [p]
        for q, h in ((.55, .02), (1.0, .14 * R)):
            for x in a:
                V.append(p + az(x) * R * q * (1 + .05 * math.sin(3 * x + seed)) + A(0, 0, h + .03 * math.sin(4 * x)))
        V = np.array(V)
        f = [(0, 1 + j, 2 + j) for j in range(m - 1)] + [y for j in range(m - 1) for y in ((1 + j, 1 + m + j, 2 + m + j), (1 + j, 2 + m + j, 2 + j))]
        f = np.array(f)
        c = np.vstack([[1.3, 1.2, .7], np.tile([1, 1, .9], (m, 1)), np.tile([.92, .86, .66], (m, 1))]) * np.asarray(tone) * r.uniform(.86, 1.1)
        u = (V[:, :2] - p[:2]) / TILE * 1.6 + r.random(2)
        k.raw(V, f, u[f], c, 60, 'ga_leaf')
        k.raw(V - A(0, 0, .02), f[:, ::-1], u[f[:, ::-1]], c * [.7, .62, .55], 60, 'ga_leaf')

    # ------------------------------------------------------------------------------------------------ the ways
    def trestle(k, p, u, w, bed, over=0.0, cross=True):
        """Two piles driven in the bay's bed, a beam lashed across them under the way."""
        v = np.cross(A(0, 0, 1), u)
        out = []
        for g in (-1, 1):
            f = p + v * g * w
            lean = v * g * .28
            k.log(np.r_[(f + lean)[:2], bed], f + A(0, 0, over), .19, .15, .006, 7, .74, 1)
            out.append(f + A(0, 0, over))
        k.log(p - v * (w + .45) - A(0, 0, .46), p + v * (w + .45) - A(0, 0, .46), .15, .14, .006, 7, .80, 1)
        for g in (-1, 1):
            k.lash(p + v * g * w - A(0, 0, .46), v, .19, 3, .035)
        if cross and p[2] - bed > 5:
            k.log(p - v * w - A(0, 0, .75), p + v * (w + .1) + A(0, 0, min(-3.0, -p[2] - .2)), .09, .08, .01, 6, .72, 0)
        return out

    def leaves(k, b, bed):
        """A way of great lily tongues, each laid over the next one down, on poles and piles."""
        p, q = np.array(b['p'], float), np.array(b['q'], float)
        L = b['span']
        u = unit((q - p) * [1, 1, 0])
        v = np.cross(A(0, 0, 1), u)
        S0, S1 = -1.5, L + 1.5
        line = lambda s: p[2] + (q[2] - p[2]) * np.clip((np.asarray(s, float) + .75) / (L + 1.5), 0, 1)
        r = np.random.default_rng(int(L * 100) + 3)
        n = max(2, int(round((S1 - S0) / 5.0)))
        step = (S1 - S0) / n
        nl, X = 11, np.array([-1, -.80, -.52, -.24, -.06, .06, .24, .52, .80, 1])
        for i in range(n):                                            # (from the low end up: the higher one lies on the lower)
            s0, s1 = S0 + step * i - (1.5 if i else .25), S0 + step * (i + 1) + .12
            t = np.linspace(0, 1, nl)
            s = s0 + (s1 - s0) * t
            w = 2.45 * np.interp(t, [0, .05, .14, .28, .55, 1], [.16, .52, .82, .98, 1.0, .90]) * r.uniform(.96, 1.04)
            lift = .115 - .10 * t
            tn = LIME * r.uniform(.90, 1.08) * A(1, 1, r.uniform(.85, 1.15))
            V, U, C = [], [], []
            for m in range(nl):
                rag = 1 + .035 * math.sin(m * 2.4 + i) + r.uniform(-.02, .02)
                for x in X:
                    y = x * w[m] * (rag if abs(x) == 1 else 1)
                    V.append(p * [1, 1, 0] + u * (s[m] + (.0 if m else .25 * abs(x))) + v * y + A(0, 0, line(s[m]) + lift[m] + .17 * abs(x) ** 3.2 * min(1, .25 + t[m] * 2) + (.035 if abs(x) < .1 else 0)))
                    U.append(sheet('bark', .04 + .92 * abs(abs(x) - .06) * min(1, w[m] / 2.2), (s[m] + i * 1.7) / 8.5))
                    C.append(tn * (1.16 if abs(x) < .1 else .80 if abs(x) < .3 else 1.0) * (.90 if abs(x) == 1 else 1) * (.62 if t[m] > .97 else 1))
            V, U, C = np.array(V), np.array(U), np.array(C)
            z_ = len(X)
            f = np.array([y for m in range(nl - 1) for j in range(z_ - 1) for g in (m * z_ + j,) for y in ((g, g + z_, g + z_ + 1), (g, g + z_ + 1, g + 1))])
            nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]).sum(0)
            f = f if nn[2] > 0 else f[:, ::-1]
            k.raw(V, f, U[f], C, 50)
            k.raw(V - A(0, 0, .055), f[:, ::-1], U[f[:, ::-1]], C * [.55, .60, .60], 50)
            e = [(m * z_ + j, (m + 1) * z_ + j) for j in (0, z_ - 1) for m in range(nl - 1)] + [(j, j + 1) for j in range(z_ - 1)]
            W = np.vstack([V, V - A(0, 0, .055)])                     # (its edge)
            g = np.array([y for a_, b_ in e for y in ((a_, b_, b_ + len(V)), (a_, b_ + len(V), a_ + len(V)))])
            mid = V.mean(0)
            nn = np.cross(W[g[:, 1]] - W[g[:, 0]], W[g[:, 2]] - W[g[:, 0]])
            fl = ((W[g].mean(1) - mid) * nn * [1, 1, 0]).sum(1) < 0
            g[fl] = g[fl][:, ::-1]
            k.raw(W, g, sheet('bark', np.full(len(W), .3), W[:, 0] * .1)[g], LIME * .8, 50)
        for g in (-1.25, 1.25):                                       # the poles they lie on, end to end
            m = max(2, int(L / 7) + 1)
            e = np.linspace(-.9, L + .9, m + 1)
            for j in range(m):
                pt = lambda s, d_: p * [1, 1, 0] + u * s + v * (g + d_) + A(0, 0, line(s) - .19)
                k.log(pt(e[j] - (.5 if j else 0), .07 * (j % 2)), pt(e[j + 1], .07 * (j % 2)), .15, .13, .004, 7, .78, 1)
        m = max(1, int(round(L / 6.5)))
        for j in range(m):
            s = L * (j + .5) / m if m > 1 else L / 2
            k.trestle(p * [1, 1, 0] + u * s + A(0, 0, line(s)), u, 1.95, bed, -.16)
        return [(p + u * -1.0 + v * 2.95, -v), (q + u * 1.0 - v * 2.95, v)]

    def planks(k, b, bed, sand=False):
        """A boardwalk: planks across three stringers on piles, a rope from pile to pile at each side."""
        p, q = np.array(b['p'], float), np.array(b['q'], float)
        L = b['span']
        u = unit((q - p) * [1, 1, 0])
        v = np.cross(A(0, 0, 1), u)
        S0, S1 = -1.35, L + (1.35 if not sand else 0)
        line = lambda s: p[2] + .12 + (q[2] - p[2]) * np.clip((np.asarray(s, float) + .6) / (L + (1.2 if not sand else .6)), 0, 1)
        pt = lambda s, y, z=0.0: p * [1, 1, 0] + u * s + v * y + A(0, 0, line(s) + z)
        r = np.random.default_rng(int(L * 100) + 9)
        n = int(round((S1 - S0) / .46))
        e = np.linspace(S0, S1, n + 1)
        for i in range(n):
            a, c = e[i] + .014, e[i + 1] - .014
            w0, w1 = -2.0 + r.uniform(-.09, .09), 2.0 + r.uniform(-.09, .09)
            tn, dz = r.uniform(.80, 1.14) * (1 + r.uniform(-.03, .03, 3) * [1, .4, -1]), r.uniform(-.014, .014)
            V = np.array([pt(s, y, z + dz) for z in (0, -.09) for s in (a, c) for y in (w0, w1)])
            f = np.array([(0, 1, 3), (0, 3, 2), (4, 7, 5), (4, 6, 7), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (1, 5, 7), (1, 7, 3), (0, 2, 6), (0, 6, 4)])
            nn = np.cross(V[1] - V[0], V[3] - V[0])
            f = f if nn[2] > 0 else f[:, ::-1]
            v0, part = r.random(), (int(r.integers(4)), 4)
            U = sheet('board', np.array([0, 0, 1, 1] * 2), v0 + np.array([0, 1] * 4) * 1.2, part)
            k.raw(V, f, U[f], np.array([1, 1, 1, 1, .5, .5, .5, .5])[:, None] * tn, 30, 'le_deck')
        for y in (-1.45, 0, 1.45):
            m = max(1, int(round((S1 - S0) / 7)))
            e = np.linspace(S0 + .1, S1 - .1, m + 1)
            for j in range(m):
                k.log(pt(e[j] - (.4 if j else 0), y + .06 * (j % 2), -.22), pt(e[j + 1], y + .06 * (j % 2), -.22), .13, .12, .003, 7, .74, 0)
        m = max(2, int(round(L / 4.6)))
        rows = []
        for j in range(m + 1):
            s = .55 + (L - 1.1) * j / m if not sand else .55 + (L - 2.2) * j / m
            rows.append(k.trestle(pt(s, 0), u, 2.18, bed if not sand else max(bed, -2.6 + 1.6 * s / L), 1.12, False))
        for g in (0, 1):
            for x, y in zip(rows[:-1], rows[1:]):
                k.rope([x[g] - A(0, 0, .14), y[g] - A(0, 0, .14)], .045, 5, .16, 7)
            for x in rows:
                k.lash(x[g] - A(0, 0, .14), (0, 0, 1), .155, 3, .032)
        return [(p + u * -1.0 + v * 2.95, -v), (q + u * 1.0 - v * 2.95, v)] if not sand else [(p + u * -1.0 + v * 2.95, -v)]

    def word(k, key, mid, out, hh, tone, mat='le_plain', deep=.6, arch=None):
        """A line of Matoran letters (ga_letters.npz, tools/landmarks/po/word.py's) `hh` m high standing out of a face that looks along `out`; `arch(x)`: how far it rises at x."""
        L = np.load(os.path.join(HERE, 'ga_letters.npz'))
        V, F, N = L[key + 'v'].astype(float), L[key + 'f'], L[key + 'n']
        lo, hi = V.min(0), V.max(0)
        V = (V - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) * hh / (hi[2] - lo[2])
        out, up = unit(np.array(out, float)), A(0, 0, 1)
        side = np.cross(up, out)                                      # (the reader's right hand; the word is drawn to be read from +y)
        x = -V[:, 0]
        W = np.array(mid, float) + side * x[:, None] + up * (V[:, 2] + (arch(x) if arch else 0))[:, None] + out * (V[:, 1] * deep)[:, None]
        fl = np.einsum('ij,ij->i', np.cross(W[F[:, 1]] - W[F[:, 0]], W[F[:, 2]] - W[F[:, 0]]), N @ np.stack([-side, out, up])) < 0
        F = F.copy()
        F[fl] = F[fl][:, ::-1]
        k.put(mat, W, F, None, tone, 30)

    # ------------------------------------------------------------------------------------------------ light
    def buoy(k, c, r=.27):
        """A lightstone in a blown float of glass, netted in cord and hung by it: `c` its cord's end."""
        c = np.array(c, float)
        o = c - A(0, 0, .14 + r)
        k.lathe('le_glow', np.array([(.10, -1.0), (.62, -.78), (.98, -.2), (.92, .35), (.55, .84), (.14, 1.0)]) * r, o, 9, np.array([AQUA * .7, AQUA * .95, PALE, PALE, AQUA * .95, AQUA * .7]), None, 70)
        for i in range(5):
            t = np.linspace(-1.35, 1.35, 7)
            q = TAU * i / 5
            k.tube('po_rope', o + az(q) * (np.cos(t) * r * 1.04)[:, None] + A(0, 0, 1) * (np.sin(t) * r * 1.02)[:, None], .016, 3, .9, 2, cap=False)
        for z in (-.35, .42):
            t = np.linspace(0, TAU, 11)
            R = r * math.sqrt(1 - z * z) * 1.05
            k.tube('po_rope', np.stack([o[0] + np.cos(t) * R, o[1] + np.sin(t) * R, np.full(11, o[2] + z * r)], 1), .016, 3, .9, 2, cap=False)
        k.lathe('le_plain', [(.30 * r, .90 * r), (.34 * r, 1.05 * r), (.08 * r, 1.25 * r)], o, 7, A(.50, .36, .22))
        k.rope([o + A(0, 0, r * 1.1), c + A(0, 0, .02)], .018, 4, 0, 2)

    def lantern(k, b, d, h=3.3):
        """A curved driftwood post, a float of light let down from its end, its foot heaped with stones and shells."""
        b, d = np.array(b, float), unit(np.array(d, float) * [1, 1, 0])
        t = np.linspace(0, 1, 9)
        P = b + A(0, 0, 1) * (h * np.sin(t * np.pi / 2 * .98) ** .9)[:, None] + d * (.92 * t ** 3.4)[:, None]
        P[0, 2] -= .25
        k.tube('po_wood', P, np.linspace(.12, .06, 9), 7, .98, 1.5, .03, seed=2)
        k.winding(b + A(0, 0, h * .62), (0, 0, 1), .10, 3, .025)
        e = P[-1] - d * .05
        k.buoy(e + A(0, 0, .02))
        r = np.random.default_rng(int(abs(b[0] * 7 + b[1] * 13)) + 1)
        for i in range(4):
            q = TAU * i / 4 + r.uniform(0, 1)
            s = r.uniform(.16, .28)
            k.ball('le_plain', b + az(q) * .26 + A(0, 0, s * .35), s, A(.62, .70, .72) * r.uniform(.7, 1.1), 7, 5, (1, 1, .72))

    def mat(k, c, R, tone=1.0):
        """A round mat of reed, its coils sewn side by side."""
        c = np.array(c, float)
        n, m = max(4, int(R / .20)), max(16, int(R * 9))
        a = TAU * np.arange(m + 1) / m
        for i in range(n):
            r0, r1 = R * i / n, R * (i + 1) / n
            V = np.array([c + az(x) * q + A(0, 0, h) for q, h in ((r0, .10), ((r0 + r1) / 2, .14), (r1, .10)) for x in a])
            if i == n - 1:
                V[-(m + 1):, 2] = c[2] - .02
            f = np.array([y for g in (0, 1) for j in range(m) for o in (g * (m + 1) + j,) for y in ((o, o + m + 1, o + m + 2), (o, o + m + 2, o + 1))])
            turns = max(1, round(TAU * r1 / 3))
            U = sheet('withe', np.repeat([0, .5, 1.0], m + 1), np.tile(np.linspace(0, turns, m + 1), 3) + i * .31, (3 + i % 3, 6))
            k.raw(V, f, U[f], np.asarray(tone, float) * (A(.62, .84, .74) if i in (n - 2, n // 2) else STRAW * (.96 + .06 * (i % 2))), 60)


class Dome(Gourd):
    """A house under kelp: a dome of withies, broad straps of kelp laid on it course over course, a doorway framed in driftwood."""
    def __init__(g, c, r, h, lean=(0, 0), seed=1, bare=False, tone=None):
        super().__init__(c, r, h, lean, tone if tone is not None else (HONEY if bare else A(.20, .36, .13)), seed, 0, .40 if bare else .80, 1.0, 1 if bare else 0)

    def rad(g, t):
        t = np.clip(np.asarray(t, float), 0, 1)
        return g.r * np.maximum(1 - t ** 2.35, 0) ** .60 * (1 - .035 * np.sin(np.pi * t))

    def opening(g, k, cut):
        """A hole's frame of bent wood bound with cord, the depth of the wall in it, the lightstone's light behind."""
        a, z, w, h, door, glow = cut
        m = 16 if door else 18
        E = g.ring(cut, m)
        d = az(a)
        thick = .19 if door else .115
        O = g.ring(cut, m, 1.07, .07)
        P = O if door else np.vstack([O, O[:1]])
        if door:
            P[0, 2] -= .1
            P[-1, 2] -= .1
        k.tube('po_wood', P, thick, 7, 1.02, 1.5, .02, cap=True, seed=3)
        for j in ((2, 7, 11, len(P) - 4) if door else (1, 5, 9, 13)):
            i = min(j, len(P) - 2)
            k.lash(P[i], P[i + 1] - P[i - 1], thick * 1.04, 3, .032)
        deep = .95 if door else .45
        I = E - d * deep * np.array([1, 1, 0])
        I = I + (E.mean(0) - E) * .06 * [1, 1, 0 if door else 1]
        n = len(E)
        seg = range(n - 1) if door else range(n)
        V = np.vstack([E, I])
        f = np.array([t for i in seg for j in ((i + 1) % n,) for t in ((i, n + i, n + j), (i, n + j, j))])
        mm = V[f].mean(1) - (E.mean(0) - d * deep / 2)
        nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
        flip = np.einsum('ij,ij->i', nn, mm) > 0
        f[flip] = f[flip][:, ::-1]
        k.raw(V, f, sheet('withe', (V[f][:, :, 2] * 1.1) % .9, V[f][:, :, 0] * .3 + V[f][:, :, 1] * .3, (4, 6)), np.vstack([np.tile(A(.62, .72, .62), (n, 1)), np.tile(AQUA * 1.35, (n, 1))]), 50)
        c = I.mean(0)
        W = np.vstack([I, c])
        fan = np.array([(i, (i + 1) % n, n) for i in range(n)])
        nn = np.cross(W[fan[:, 1]] - W[fan[:, 0]], W[fan[:, 2]] - W[fan[:, 0]]).sum(0)
        fan = fan if nn @ d > 0 else fan[:, ::-1]
        k.put('le_glow', W, fan, None, np.vstack([np.tile(AQUA * .78 * glow, (n, 1)), PALE * .95 * glow]), 60)
        if door:
            q = d * .10
            k.log(E[0] + q - A(0, 0, .02), E[-1] + q - A(0, 0, .02), .10, .09, .01, 8, 1.0)
            g.porch(k, cut)
        else:                                                         # ragged leaf ends round a window, under its frame
            for i in range(0, 18, 2):
                e = O[i] - g.at(a, z)
                k.blade(O[i] - e * .10, unit(e) + d * .25, .52, .42, droop=.30, up=.05, tone=DEEP * (.9 + .1 * (i % 3)), segs=3, thick=False)

    def porch(g, k, cut):
        """The wood over a doorway (the owner: a wood piece, no lip): a carved beam on two posts, tied back to the house."""
        a, z, w, h, *_ = cut
        d, s = az(a), az(a + math.pi / 2)
        H, X = 2 * h + .42, w + .52
        foot = g.at(a, .05, .0)
        out = .62
        b = np.array([foot[0], foot[1], g.c[2]]) + d * out
        for x in (-X, X):
            k.log(b + s * x * 1.08 - A(0, 0, .25), b + s * x * .98 + A(0, 0, H), .155, .125, .01, 8, .98, 2)
            k.lash(b + s * x * .98 + A(0, 0, H - .06), s, .15, 3, .035)
            back = g.at(a + x * 1.0 / g.r, H * .97, -.10)
            k.log(back, b + s * x * .98 + d * .22 + A(0, 0, H - .20), .085, .075, .006, 6, .9, 0)
            k.winding(b + s * x * 1.07 + A(0, 0, .5), (0, 0, 1), .15, 3, .028)
        m = 13                                                        # the beam: bowed, thick in its middle, its ends turned up like a boat's
        t = np.linspace(-1, 1, m)
        half = X + .62
        hh = .20 + .13 * (1 - t ** 2)
        zc = H + .10 + .10 * (1 - t ** 2) + .24 * np.abs(t) ** 5
        for y0, y1, tn in ((-.12, .13, 1.06),):
            V, U = [], []
            for i in range(m):
                p = b + s * t[i] * half + A(0, 0, zc[i])
                for y, e in ((y0, -1), (y1, -1), (y1 + .03, 0), (y1, 1), (y0, 1)):
                    V.append(p + d * y + A(0, 0, e * hh[i]))
                    U.append(sheet('board', [.02, .12, .5, .88, .98][len(U) % 5], (t[i] + 1) * half * .30, (1, 4)))
            V, U = np.array(V), np.array(U)
            f = np.array([y for i in range(m - 1) for j in range(5) for q, e in ((i * 5 + j, i * 5 + (j + 1) % 5),) for y in ((q, e, e + 5), (q, e + 5, q + 5))])
            nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
            f = f if ((V[f].mean(1) - b - A(0, 0, H + .2)) * nn).sum() > 0 else f[:, ::-1]
            ends = np.array([(0, 1, 2), (0, 2, 3), (0, 3, 4), *[((m - 1) * 5 + q[0], (m - 1) * 5 + q[2], (m - 1) * 5 + q[1]) for q in ((0, 1, 2), (0, 2, 3), (0, 3, 4))]])
            ne = np.cross(V[ends[:, 1]] - V[ends[:, 0]], V[ends[:, 2]] - V[ends[:, 0]]) @ s
            sg = np.array([-1] * 3 + [1] * 3)
            ends[ne * sg < 0] = ends[ne * sg < 0][:, ::-1]
            f = np.vstack([f, ends])
            k.raw(V, f, U[f], tn, 35)
        fr = b + d * .165                                             # carved on it: a wave each side of a round stone
        for sg in (-1, 1):
            q = np.linspace(0, 1, 15)
            r_ = .145 * (1 - q * .82)
            ang = -math.pi / 2 + q * 7.4
            c0 = fr + s * sg * .52 + A(0, 0, H + .20)
            k.tube('le_plain', c0 + s * (sg * np.cos(ang) * r_)[:, None] + A(0, 0, 1) * (np.sin(ang) * r_)[:, None], .026, 4, A(.30, .62, .62), 1, cap=True)
            x = np.linspace(.52, half * .84, 9)
            k.tube('le_plain', fr + s * (sg * x)[:, None] + A(0, 0, 1) * (H + .20 - .145 + .10 * ((x - .52) / (half * .84 - .52)) + .035 * np.sin((x - .52) * 9))[:, None], np.linspace(.026, .012, 9), 4, A(.30, .62, .62), 1, cap=True)
        k.ball('le_plain', fr + A(0, 0, H + .20), .15, A(.45, .85, .85), 10, 6, (1, 1, 1))
        for x in (-X * .98, X * .98):
            k.lash(b + s * x + A(0, 0, H + .14), d, .33, 2, .035)


def thatch(k, g, W=1.35, show=1.45, L=2.35, seed=1, tone=KELP, others=(), top=.985, eave=0.0, hang=.0):
    """Straps of kelp hung over a dome, course over course from the ground up; cut back round its doors and windows."""
    from shapely import contains_xy
    from shapely import distance, points
    from shapely.geometry import Polygon
    r = np.random.default_rng(seed)
    T = np.linspace(top, 0, 120)
    S = np.r_[0, np.cumsum(np.hypot(np.diff(g.rad(T)), np.diff(T) * g.h))]
    all_ = S[-1]
    holes = []
    for cut in g.cuts:
        E = g.ring(cut, 20, 1.06)
        m_ = g.c[:2] + g.lean * (np.clip(E[:, 2:] - g.c[2], 0, None) / g.h) ** 1.7
        holes.append((cut[0], Polygon(np.c_[wrap(np.arctan2(E[:, 1] - m_[:, 1], E[:, 0] - m_[:, 0]) - cut[0]), E[:, 2] - g.c[2]]).buffer(0)))
    end_ = all_ if not eave else float(np.interp(-eave, -T, S))        # (its lowest course: at the ground, or at the eaves)
    tips = np.arange(end_, .9, -show)
    nl, X = 7, np.array([-1, -.5, 0, .5, 1])
    tt = np.linspace(0, 1, nl)
    ww = np.array([.70, .92, 1.0, 1.0, .88, .58, .10])
    for q, tip in enumerate(tips):
        last = q == len(tips) - 1
        R = max(.8, float(g.rad(np.interp(tip - .5, S, T))))
        n = max(7, int(round(TAU * R / (W * .74))))
        for i in range(n):
            a = TAU * (i + .5 * (q % 2)) / n + r.uniform(-.10, .10) / R
            l = min(L * r.uniform(.92, 1.12) + (.5 if last else 0), tip + .0)
            end = tip + (r.uniform(-.25, .16) if q or eave else r.uniform(-.02, .06))
            s = np.clip(end - l + l * tt, 0, all_)
            t = np.interp(s, S, T)
            w = W / 2 * r.uniform(.94, 1.12) * (ww if q or eave else np.array([.70, .92, 1.0, 1.0, 1.04, 1.02, .84]))   # (at the ground broad ends, side over side: nothing bare between them)
            tw = r.uniform(-.22, .22)
            flare = (.10 + .16 * r.uniform(.3, 1.2)) if q else max(.26, hang)
            V, U = [], []
            for j in range(nl):
                rr = max(.30, float(g.rad(t[j])))
                o = .05 + .018 * (q % 2) + .10 * tt[j] + flare * tt[j] ** 4
                for x in X:
                    V.append((a + (x * w[j] + tw * tt[j] ** 2) / rr, t[j] * g.h + (.015 if j == nl - 1 and q == 0 else 0), o + (.055 if x == 0 else .02 if abs(x) < 1 else -.02)))
                    U.append(sheet('bark', .5 + x * .5 * min(1, w[j] / (W / 2)) * .96, (s[j] + i * .37) / 5.2))
            V, U = np.array(V), np.array(U)
            f = np.array([y for j in range(nl - 1) for x in range(4) for b in (j * 5 + x,) for y in ((b, b + 5, b + 6), (b, b + 6, b + 1))])
            c = np.repeat((.52 + .48 * smooth(0, .55, tt)) * (1 + .16 * smooth(.7, 1, tt)), 5)[:, None] * np.asarray(tone) * r.uniform(.80, 1.14) * (1 + r.uniform(-.05, .05, 3) * [1, .3, 1])
            if r.random() < .16:                                      # (one turned by the sun)
                c = c * A(1.40, 1.12, .60)
            near = [(h, p_) for h, p_ in holes if abs(wrap(a - h)) * g.r < W + 2.6]
            if near:                                                  # finer where a hole is, the parts in it left out
                for lv in range(3):
                    ce = V[f].mean(1)
                    edge = np.min([distance(points(wrap(ce[:, 0] - h), ce[:, 1]), p_.boundary) for h, p_ in near], 0)
                    cutme = edge < [.34, .17, .085][lv]
                    h_, f0 = f[~cutme], f[cutme]
                    if not len(f0):
                        break
                    e_ = [[0, 1], [1, 2], [2, 0]]
                    M, MU, MC = (np.stack([(X_[f0[:, i]] + X_[f0[:, j]]) / 2 for i, j in e_], 1) for X_ in (V, U, c))
                    b0, nf = len(V), len(f0)
                    V, U, c = np.vstack([V, M.reshape(-1, 3)]), np.vstack([U, MU.reshape(-1, 2)]), np.vstack([c, MC.reshape(-1, 3)])
                    m = b0 + np.arange(nf * 3).reshape(nf, 3)
                    f = np.vstack([h_, np.c_[f0[:, 0], m[:, 0], m[:, 2]], np.c_[m[:, 0], f0[:, 1], m[:, 1]], np.c_[m[:, 2], m[:, 1], f0[:, 2]], m])
                _, first, inv = np.unique(np.round(V, 5), axis=0, return_index=True, return_inverse=True)
                V, U, c, f = V[first], U[first], c[first], inv.reshape(-1)[f]
                ce = V[f].mean(1)
                keep = np.ones(len(f), bool)
                for h, p_ in near:
                    keep &= ~contains_xy(p_, wrap(ce[:, 0] - h), ce[:, 1])
                f = f[keep]
                if not len(f):
                    continue
            P = g.at(V[:, 0], V[:, 1], V[:, 2])
            P[:, 2] -= hang * (smooth(.6, 1, (V[:, 1] / g.h - t[0]) / min(-1e-6, t[-1] - t[0])) if q == 0 else 0)
            for o in others:
                ce = P[f].mean(1)
                th = (ce[:, 2] - o.c[2]) / o.h
                dd = np.linalg.norm(ce[:, :2] - o.c[:2] - o.lean * np.clip(th, 0, 1)[:, None] ** 1.7, axis=1)
                f = f[~((th >= 0) & (th < .97) & (dd < o.rad(th) - .25))]
            if not len(f):
                continue
            nn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]).sum(0)
            f = f if nn @ (P[f].mean((0, 1)) - at3(g.c[:2], g.c[2] + g.h * .2)) > 0 else f[:, ::-1]
            k.raw(P, f, U[f], c, 70)
            low = f[V[f][:, :, 1].min(1) < t[nl - 3] * g.h][:, ::-1] if q or eave else f[:0]
            if len(low):                                              # (a tip's underside)
                k.raw(P - az(a) * .012, low, U[low], c * .6, 70)


def knot(k, g, seed=1, n=9, tone=KELP):
    """The crown: the last straps gathered, bound with rope, their ends flung up and over."""
    r = np.random.default_rng(seed)
    top = at3(g.c[:2] + g.lean, g.c[2] + g.h * .955)
    k.winding(top + A(0, 0, .24), (0, 0, 1), .30, 3, .05)
    k.ball('le_plain', top + A(0, 0, .10), .34, A(.20, .42, .16), 9, 6, (1, 1, 1))
    for i in range(n):
        a = TAU * i / n + r.uniform(-.2, .2)
        k.blade(top + A(0, 0, .30) + az(a) * .10, az(a) + A(0, 0, r.uniform(.8, 1.7)), r.uniform(1.1, 1.7), .52, droop=r.uniform(.7, 1.0), up=.25, tone=np.asarray(tone) * r.uniform(.85, 1.2), segs=5)
