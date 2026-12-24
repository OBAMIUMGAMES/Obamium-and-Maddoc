"""The leaf houses (MNOG 2001; the owner, 2026-12-24: "revert back to the previous huts style in ga koro but keep the porches"): great lily
leaves folded up over a dome from the pad to its crown, each laid over the next, a ring of lesser ones between them whose tips stand
up at the top. The proportions and the lie of the leaves are village_ga.py's (0.46-0.56); ribs and pleats are modelled here, the
skin is the pads' own picture, so that a hut is as sharp as the leaf it stands on and brings no picture of its own."""
import math

import numpy as np

from ga_kit import A, LIME, TAU, Dome, sheet, unit, wrap, TILE, at3  # noqa: F401

FOLIAGE = A(.56, .72, .50)                                            # (deeper than the pads: old, broad, waxy leaves)


class LeafHut(Dome):
    """A dome under great leaves: `n` of them, `lid`: the height they stop at round an open roof."""
    def __init__(g, c, r, h, n=4, lean=(0, 0), seed=1, tone=FOLIAGE, lid=None, p=2.2, bulge=.12):
        super().__init__(c, r, h, lean, seed, tone=A(.06, .30, .16))
        g.n, g.leaf, g.lid, g.p, g.bulge = n, np.asarray(tone, float), lid, p, bulge
        g.proud, g.sink = .20, .17

    def rad(g, t):
        t = np.clip(np.asarray(t, float), 0, 1)
        return g.r * np.maximum(1 - t ** g.p, 0) ** (1 / g.p) * (1 + g.bulge * np.sin(np.pi * np.minimum(1, t * 1.4))) / (1 + g.bulge * .55)

    def at(g, a, z, out=0.0):
        return super().at(a, z, np.asarray(out, float) - g.sink)      # (the dome itself lies a little under its leaves, wherever they fold)

    def ring(g, cut, n=18, k=1.0, out=0.0):
        return super().ring(cut, n, k * (1.13 if g.sink else 1), out)  # (its own holes a little wider: only the leaves' edges are seen)

    def opening(g, k, cut):
        g.sink = 0.0
        super().opening(k, cut)

    def frame(g, k, cut, O):
        """Round a window: the leaf's own edge, rolled."""
        k.tube('le_stem', np.vstack([O, O[:2]]), .15, 7, LIME * A(.80, .86, .80), 1.4, .04, cap=False, seed=3)


def clear(g, V, U, C, f, W=2.6):
    """What lies on a dome (angle, height, out) with its doors and windows cut out of it along their very lines."""
    import shapely
    from shapely.geometry import Polygon
    mid = float(np.median(V[:, 0]))
    for cut in g.cuts:
        if abs(wrap(mid - cut[0])) * g.r > W + np.ptp(V[:, 0]) / 2 * g.r:
            continue
        E = g.ring(cut, 24, 1.12)
        m = g.c[:2] + g.lean * (np.clip(E[:, 2:] - g.c[2], 0, None) / g.h) ** 1.7
        p = Polygon(np.c_[wrap(np.arctan2(E[:, 1] - m[:, 1], E[:, 0] - m[:, 0]) - cut[0]), E[:, 2] - g.c[2]]).buffer(0)
        shapely.prepare(p)
        T = np.stack([wrap(V[f, 0] - cut[0]), V[f, 1]], -1)
        x0, z0, x1, z1 = p.bounds
        near = np.flatnonzero((np.ptp(T[:, :, 0], axis=1) < 2) & (T[:, :, 0].max(1) > x0) & (T[:, :, 0].min(1) < x1) & (T[:, :, 1].max(1) > z0) & (T[:, :, 1].min(1) < z1))
        keep, X = np.ones(len(f), bool), []
        for i in near:
            t = T[i]
            d = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[1, 1] - t[0, 1]) * (t[2, 0] - t[0, 0])
            if abs(d) < 1e-7:                                         # (a fold's side, seen on edge)
                keep[i] = not p.contains(shapely.Point(t.mean(0)))
                continue
            q = Polygon(t)
            if not p.intersects(q):
                continue
            keep[i] = False
            r = q.difference(p)
            for e in getattr(r, 'geoms', [r]):
                if e.geom_type != 'Polygon' or e.area < 1e-8:
                    continue
                for s in shapely.constrained_delaunay_triangles(e).geoms:
                    s = np.array(s.exterior.coords)[:3]
                    b = ((s[:, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (s[:, 1] - t[0, 1]) * (t[2, 0] - t[0, 0])) / d
                    c = ((t[1, 0] - t[0, 0]) * (s[:, 1] - t[0, 1]) - (t[1, 1] - t[0, 1]) * (s[:, 0] - t[0, 0])) / d
                    B = np.stack([1 - b - c, b, c], 1)
                    a = (s[1, 0] - s[0, 0]) * (s[2, 1] - s[0, 1]) - (s[1, 1] - s[0, 1]) * (s[2, 0] - s[0, 0])
                    X.append((f[i], B if a * d > 0 else B[::-1]))
        f = f[keep]
        if X:
            F, B = np.array([x[0] for x in X]), np.array([x[1] for x in X])
            n = len(V)
            V, U, C = (np.vstack([Q, np.einsum('nij,njk->nik', B, Q[F]).reshape(-1, Q.shape[1])]) for Q in (V, U, C))
            f = np.vstack([f, n + np.arange(len(F) * 3).reshape(-1, 3)])
    return V, U, C, f


def leaf(k, g, a, hw, z0, z1, rise, off0, tone, seed=1, top=.0, others=(), curl=.19):
    """One great leaf laid up the dome on the way `a`: `hw` half its breadth in turns of angle, from z0 up to z1, its tip lifting `rise`
    off it; pleated from its midrib outward, a raised vein along each fold; its edge curled off the dome, its thickness seen."""
    r = np.random.default_rng(seed)
    ph = r.uniform(0, 6.3)
    T = np.linspace(max(0, z0 / g.h), z1 / g.h, 160)
    S = np.r_[0, np.cumsum(np.hypot(np.diff(g.rad(T)), np.diff(T) * g.h))]
    L = S[-1]
    per = .74
    rows = [(i + o) * per for i in range(-6, int(L / per) + 1) for o in (0, .11, .5, .89)] + [L]
    kind = [q for i in range(-6, int(L / per) + 1) for q in (0, 1, 2, 1)] + [1]
    m = .12                                                          # (half the midrib)
    X = [(-1, 1), (-1, 0), (-.86, 0), (-.62, 0), (-.34, 0), (-1, 2), (0, 0), (1, 2), (.34, 0), (.62, 0), (.86, 0), (1, 0), (1, 1)]
    V, U, C = [], [], []
    shape = lambda u: np.maximum(top, np.maximum(1 - u ** 4, 0) ** .5) * (.93 + .07 * np.sin(np.pi * u)) * (1 + .03 * np.sin(17 * u + ph))
    for s0, kd in zip(rows, kind):
        for v, w in X:
            half0 = hw * float(shape(np.clip(s0 / L, 0, 1))) * max(.12, float(g.rad(np.interp(np.clip(s0, 0, L), S, T))))
            sm = min(m, half0 * .3) if w == 2 else abs(v) * half0
            s = np.clip(s0 + (.62 * max(0, sm - m) if w != 2 else 0), 0, L)
            u = s / L
            t = float(np.interp(s, S, T))
            rr = max(.12, float(g.rad(t)))
            half = hw * float(shape(u)) * rr                          # (again where it has come to)
            x = (min(m, half * .3) if w == 2 else abs(v) * half) * (1 if v > 0 else -1 if v < 0 else 0)
            if w == 1:
                x *= max(0, 1 - .06 / max(.06, abs(x)))
            q = abs(x) / max(.05, half)
            o = off0 + curl * q ** 4 * (1 - .6 * u) * min(1, rr / 2.5)
            fold = min(1, max(0, (abs(x) - m) / .4)) * (1 - q ** 5)
            o += {0: .055, 1: .0, 2: .045}[kd] * fold if v and w != 2 else 0
            o += .10 * min(1, half / .5) if v == 0 else 0
            if w == 1:                                                # (its edge comes down to what it lies on: nobody looks in under it)
                o = o - .075 if u > .86 else min(o - .075, -.10)
            V.append((a + x / rr, t * g.h, o))
            U.append(((a + x / rr) * g.r * .62 / TILE + seed * .37, s / TILE + seed * .21))
            c = 1.42 if v == 0 else (1.36 - .30 * q if kd == 0 else .90 if kd == 1 else 1.04) if w != 2 else .74
            c = c * (.80 + .30 * u) * (1.24 if abs(v) == 1 else 1) * (.62 if w == 1 else 1)
            C.append(tone * c * (A(1.12, 1.06, .80) if v == 0 or abs(v) == 1 or kd == 0 and w != 2 else 1))
    V, U, C = np.array(V), np.array(U), np.array(C)
    n = len(X)
    f = np.array([y for i in range(len(rows) - 1) for j in range(n - 1) for b in (i * n + j,) for y in ((b, b + 1, b + n + 1), (b, b + n + 1, b + n))])
    q = np.stack([V[:, 0] * g.r, V[:, 1]], 1)[f]                      # (rows run together at the foot and the tip: what is left of them has no size)
    area = np.abs((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0]))
    V, U, C, f = clear(g, V, U, C, f[(area > 1e-5) | (np.ptp(V[f][:, :, 2], axis=1) > .05)])
    far = np.interp(V[:, 1] / g.h, T, S) / L
    lift = np.maximum(0, (far - .80) / .20) ** 2 * rise     # (how far its tip stands off)
    C = C * (1 + (lift / rise)[:, None] * A(.35, .25, .05) if rise else 1)
    P = g.at(V[:, 0], V[:, 1], V[:, 2])
    P[:, 2] += lift
    P[:, :2] += (P[:, :2] - (g.c[:2] + g.lean)) * (lift * .22)[:, None]
    if z0 <= 0:
        P[:, 2] -= .12 * np.clip(1 - V[:, 1] / .25, 0, 1)
    for o in others:
        ce = P[f].mean(1)
        th = (ce[:, 2] - o.c[2]) / o.h
        dd = np.linalg.norm(ce[:, :2] - o.c[:2] - o.lean * np.clip(th, 0, 1)[:, None] ** 1.7, axis=1)
        f = f[~((th >= 0) & (th < .97) & (dd < o.rad(th) - .28))]
    if not len(f):
        return
    nn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]).sum(0)
    f = f if nn @ (P[f].mean((0, 1)) - at3(g.c[:2], g.c[2] + g.h * .2)) > 0 else f[:, ::-1]
    k.raw(P, f, U[f], C, 42, 'ga_leaf')
    b = f[(far[f].max(1) > .55) & (rise > 0)][:, ::-1]                # (a tip that stands free is seen from behind: its back, closed along the edge)
    if len(b):
        B = P - unit_rows(P - at3(g.c[:2] + g.lean, g.c[2] + g.h * .6)) * .05
        e = np.arange(len(rows)) * n
        for edge, rim in ((1, 0), (n - 2, n - 1)):
            B[e + edge] = B[e + rim] = P[e + rim]
        B[(len(rows) - 1) * n:len(rows) * n] = P[(len(rows) - 1) * n:len(rows) * n]
        k.raw(B, b, U[b], C * .74, 60, 'ga_leaf')


def unit_rows(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=1))[:, None]


def leaves(k, g, a0, others=(), crown=True):
    """All the leaves of a hut: a midrib never through its door (`a0`: the first one's way)."""
    g.sink = 0.0
    r = np.random.default_rng(g.seed)
    n, hw = g.n, math.pi / g.n * 1.32
    z1 = g.lid + .2 if g.lid else g.h * .965
    for i in range(n):                                                # (the lesser ring first: the great ones lie on it)
        if crown and not g.lid:
            a = a0 + TAU * (i + .5) / n + r.uniform(-.1, .1)
            leaf(k, g, a, hw * .95, g.h * .60, (g.lid + .25) if g.lid else g.h * .992, .12 if g.lid else .50, -.07 - .05 * (i % 2), g.leaf * A(1.16, 1.12, .92) * r.uniform(.94, 1.06), g.seed * 7 + i, .5 if g.lid else 0, others, .05)
    for i in range(n):
        a = a0 + TAU * i / n + r.uniform(-.08, .08)
        leaf(k, g, a, hw * r.uniform(.97, 1.05), 0.0, z1, .0 if g.lid else .34, .05 + .075 * (i % 2 + (i == n - 1 and n % 2)), g.leaf * r.uniform(.92, 1.08) * (1 + r.uniform(-.04, .04, 3) * [1, .3, 1]), g.seed * 13 + i, .5 if g.lid else 0, others)
    if not g.lid:                                                     # the heart they close on: a few young ones, still rolled
        top = at3(g.c[:2] + g.lean, g.c[2] + g.h * .96)
        k.ball('le_plain', top - A(0, 0, .20), .17 * g.r, A(.06, .19, .05), 10, 6, (1, 1, .42))
        for i in range(5):
            a = a0 + TAU * (i + .25) / 5 + r.uniform(-.2, .2)
            k.blade(top + A(math.cos(a), math.sin(a), 0) * .14, A(math.cos(a) * .55, math.sin(a) * .55, 1.0), r.uniform(.75, 1.1), .56, droop=.35, up=.10, tone=g.leaf * A(1.5, 1.35, .9), segs=5)
