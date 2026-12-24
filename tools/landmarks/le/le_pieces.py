"""Le-Koro's houses and what else stands more than once: coiled gourds with leaf caps (le_kit.Gourd). Their fronts look along +y.

    cd <work> && PYTHONPATH=<numpy, scipy, fast_simplification> python3 .../le/le_pieces.py [names]     # -> p/<name>.npz"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from le_kit import A, AMBER, BURNT, CLAY, GLOW, HONEY, STRAW, TAU, Gourd, Le, az, hut, sheet, unit, wrap  # noqa: E402

FRONT = np.pi / 2
deg = np.radians


def cap(k, g, n=9, z=.97, L=2.4, W=1.7, rows=2, seed=1, tone=1.0, skip=(), lift=.0):
    """Broad leaves laid over a gourd's head like shingles, their tips lifting off it."""
    r = np.random.default_rng(seed)
    S = np.linspace(0, 1, 7)
    for q in range(rows):
        m = n + 2 * (rows - 1 - q)
        for i in range(m):
            a = TAU * (i + .5 * (q % 2)) / m + r.uniform(-.09, .09)
            if any(abs(wrap(a - s)) < w for s, w in skip) and q == 0:
                continue
            l, w = L * r.uniform(.82, 1.12) * (1.35 if q == 0 and rows > 1 else 1), W * r.uniform(.88, 1.1)
            # down the skin from near its top, by its own slope
            T = np.linspace(z, .3, 60)
            s = np.r_[0, np.cumsum(np.hypot(np.diff(g.rad(T)), np.diff(T) * g.h))]
            t = np.interp(S * l + (.12 if rows == 1 or q else .5), s, T)
            o = .10 + lift + .05 * q + .28 * S ** 4 * r.uniform(.5, 1.3)
            ww = w / 2 * np.array([.30, .78, 1.0, .98, .80, .46, .03])
            V, U = [], []
            for j in range(7):
                rr = max(.25, float(g.rad(t[j])))
                for x in (-1, 0, 1):
                    V.append(g.at(a + x * ww[j] / max(rr, .45), t[j] * g.h, o[j] - .03 * abs(x) + .035 * (x == 0)))
                    U.append(sheet('leaf', .5 + x * .5 * min(1, ww[j] * 2 / w), S[j] * l / 2.6))
            V, U = np.array(V), np.array(U)
            f = np.array([t_ for j in range(6) for c in (0, 1) for b in (j * 3 + c,) for t_ in ((b, b + 1, b + 4), (b, b + 4, b + 3))])
            nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]).sum(0)
            f = f if nn @ (az(a) + A(0, 0, .5)) > 0 else f[:, ::-1]
            c = np.asarray(tone) * r.uniform(.80, 1.12) * A(1, 1, .96)
            k.raw(V, f, U[f], c, 80)
            b = f[-12:, ::-1]                                             # (the tips' undersides: what is seen from below)
            k.raw(V - az(a) * .012, b, U[b], c * .7, 80)


def foot(k, g, R=.17):
    """A bound roll laid round a gourd's foot, open at its doors."""
    a = np.linspace(0, TAU, 49)
    keep = np.ones(49, bool)
    for A_, z, w, h, door, _ in g.cuts:
        if door:
            keep &= np.abs(wrap(a - A_)) * g.r > w + .22
    P = g.at(a, np.full(49, R * .75), .05)
    i = np.flatnonzero(~keep)
    if len(i):
        o = (np.arange(49 - 1) + i[-1] + 1) % 48
        P, keep = P[o], keep[o]
        P = P[:np.flatnonzero(~keep)[0]] if (~keep).any() else P
    k.tube('le_withe', P, R, 6, BURNT * .9, 3.0, cap=True, seed=3)


def bent(P, n=13):
    """A smooth way through a few points (Catmull-Rom): how a green branch bends."""
    P = np.array(P, float)
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for u in np.linspace(0, len(P) - 1, n):
        i = min(int(u), len(P) - 2)
        x, (a, b, c, d) = u - i, Q[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * x + (2 * a - 5 * b + 4 * c - d) * x * x + (3 * b - a - 3 * c + d) * x ** 3))
    return np.array(out)


def over_door(k, g, cut, seed=1):
    """Broad leaves over a doorway for the rain. A branch grows out of the wall at each side of the door, bends up and over it and droops
    at its thin end; two withies are bowed across them, tied on; the leaves lie on these, their stalks in the wall."""
    a, z, w, h = cut[:4]
    r = np.random.default_rng(seed * 7 + int(w * 100))
    p = g.at(a, z + h + .30, -.10)
    d = az(a)
    s = A(-d[1], d[0], 0)
    up = A(0, 0, 1)
    bark = A(.98, .84, .60)
    arm = []
    for x in (-1, 1):
        lo = r.uniform(.70, 1.15)
        q = g.at(a + x * (w / 2 + r.uniform(.62, .72)) / 3.0, z + h - lo, -.12)
        side = float((q - p) @ s)
        P = bent([q, q + d * .30 + up * .16 + s * x * r.uniform(.04, .10), q + d * .46 + up * (lo * .62) + s * x * r.uniform(-.02, .06),
                  p + s * (side * .92) + d * .80 - up * .20, p + s * (side * .84 + r.uniform(-.04, .04)) + d * 1.16 - up * .36,
                  p + s * (side * .80) + d * 1.36 - up * r.uniform(.47, .54)], 16)
        P[2:-1] += r.normal(0, .009, (13, 3))
        k.tube('po_wood', P, np.interp(np.linspace(0, 1, 16), [0, .06, .2, .6, 1], [.085, .062, .046, .034, .012]), 7, bark * r.uniform(.9, 1.08), 1.6, .04, seed=seed + 3 + x)
        t = P[4]                                                          # (a side shoot, cut short, and a young leaf on it)
        e = unit(s * x * .8 + up * .5 + d * .4)
        k.tube('po_wood', [t - e * .02, t + e * .13, t + e * .22 + up * .05], [.022, .016, .009], 5, bark, 1.6, .04, seed=seed + 9)
        k.blade(t + e * .20 + up * .04, e, .42, .20, droop=.35, up=.25, tone=A(1.05, 1.1, .8), segs=5)
        arm.append(P)
    for i, over in ((9, .26), (12, .16)):                                   # the withies across, their ends past the branches
        l, m = arm[0][i] + up * .036, arm[1][i] + up * .036
        v = unit(m - l)
        k.tube('po_wood', bent([l - v * over - up * .07, l, (l + m) / 2 + up * .03 + d * .06, m, m + v * over * .8 - up * .06], 12), np.interp(np.linspace(0, 1, 12), [0, .5, 1], [.014, .024, .012]), 5, bark * 1.08, 1.6, .03, seed=seed + i)
        for b, q in zip(arm, (l, m)):
            k.lash(q - up * .018, b[i + 1] - b[i - 1], .044, 3, .011)
    for x, t in ((-.42, -.45), (.42, .45), (0, 0)):
        k.blade(p + s * x * w + A(0, 0, .10 + .05 * (t == 0)), d + s * t, 1.9, 1.5, droop=.42, up=.16, tone=A(1.0, 1.02, .9) * (.92 + .1 * (t == 0)), segs=5)


def pod(k, c, col, r=.2):
    """A small gourd hung up by the door to dry, by its cord."""
    k.lathe('le_plain', [(.02, 0), (r, .10), (r * 1.05, .22), (r * .55, .40), (r * .42, .52), (r * .15, .60)], c, 9, col)


def house(k, kind):
    if kind == 'hut':
        g = [Gourd((0, 0, 0), 3.15, 7.0, (.35, -.5), BURNT * 1.04, 3)]
        g[0].hole(FRONT, 1.42, 1.7, 2.6, True)
        g[0].hole(FRONT + .72, 3.1, .74, .74), g[0].hole(FRONT - .84, 2.5, .62, .62), g[0].hole(FRONT + .1, 4.75, .62, .62), g[0].hole(FRONT + 2.6, 2.6, .7, .7)
        g[0].hole(FRONT - 2.2, 3.7, .6, .6)
    elif kind == 'hut_b':
        g = [Gourd((0, 0, 0), 2.75, 7.9, (-.75, -.2), HONEY, 5, belly=.16), Gourd((2.35, -.75, 0), 1.7, 4.1, (.35, 0), BURNT, 6)]
        g[0].hole(FRONT + .12, 1.42, 1.7, 2.6, True)
        g[0].hole(FRONT + 1.0, 2.8, .66, .66), g[0].hole(FRONT - .28, 4.6, .7, .7), g[0].hole(FRONT + .52, 5.5, .5, .5), g[0].hole(FRONT + 2.9, 3.0, .7, .7)
        g[1].hole(FRONT - .55, 2.0, .62, .62), g[1].hole(-.35, 2.3, .5, .5)
    elif kind == 'hut3':
        g = [Gourd((0, 0, 0), 2.95, 7.6, (.2, -.45), BURNT, 9), Gourd((2.75, -.55, 0), 2.05, 5.1, (.55, -.1), HONEY, 10), Gourd((-2.6, -.75, 0), 1.85, 4.3, (-.4, 0), CLAY * 1.12, 11)]
        g[0].hole(FRONT, 1.42, 1.7, 2.6, True)
        g[0].hole(FRONT + .62, 3.75, .62, .62), g[0].hole(FRONT - .30, 5.0, .66, .66), g[0].hole(FRONT + 3.1, 3.4, .7, .7)
        g[1].hole(FRONT - .45, 2.2, .78, .78), g[1].hole(-.1, 2.7, .55, .55), g[2].hole(FRONT + .5, 2.0, .7, .7), g[2].hole(np.pi + .2, 2.2, .5, .5)
    hut(k, g)
    for q in g:
        foot(k, q)
    for i, q in enumerate(g):
        cap(k, q, 8 if q.r > 2.4 else 6, .975, L=1.7 * (q.r / 2.7) ** .7, W=1.75 * (q.r / 2.7) ** .6, rows=2 if q.r > 2.4 else 1, seed=3 + i, tone=A(1.0, 1.0, .92))
    over_door(k, g[0], g[0].cuts[0])
    a = g[0].cuts[0][0]
    def free(t):                                                         # (clear of the windows and of the gourds beside it)
        q = g[0].at(a + t, 3.1, .25)
        return (all(abs((a + t - c[0] + math.pi) % TAU - math.pi) * 3.0 > c[2] / 2 + .38 or not 2.3 < c[1] < 4.1 for c in g[0].cuts[1:])
                and all(np.hypot(*(q - o.c)[:2]) > o.r + .35 for o in g[1:]))
    for g_ in (1, -1):                                                    # gourds drying by the door
        spot = next((u for u in np.arange(.74, 1.7, .02) if free(g_ * u) and free(g_ * (u + .09))), None)
        for t, c in () if spot is None else ((g_ * spot, A(1.1, .55, .2)), (g_ * (spot + .09), A(1.05, .8, .3))):
            p = g[0].at(a + t, 2.75, .20)
            k.rope([p + A(0, 0, .87), p + A(0, 0, .55)], .018, 4, 0, 2)
            k.log(g[0].at(a + t, 3.58, -.25), p + A(0, 0, .86) + az(a + t) * .07, .035, .028, 0, 5, .8, 0)      # (the peg it hangs from)
            pod(k, p, c, .14)
    return g


def hung(k):
    """A house let down among the leaves on twisted ropes: whole all round, its door over a little sill of its own. The rope's end at z = 0."""
    H = 5.6
    g = Gourd((0, 0, -H - 2.4), 2.15, H, (0, 0), BURNT * 1.05, 21, belly=.3, foot=.42)
    g.hole(FRONT, 2.35, 1.25, 1.9), g.hole(FRONT + 1.5, 2.9, .6, .6), g.hole(FRONT - 1.7, 2.5, .6, .6), g.hole(FRONT + 3.1, 3.2, .5, .5)
    g.build(k, 22)
    cap(k, g, 7, .97, 1.7, 1.4, 2, 5)
    z = -H - 2.4
    a = TAU * np.arange(14) / 14
    F_ = g.at(a, np.zeros(14))
    k.put('po_wood', np.vstack([F_, [[0, 0, z - .22]]]), [((j + 1) % 14, j, 14) for j in range(14)], None, .8, 20)
    k.tube('le_withe', np.vstack([F_, F_[:1]]), .13, 6, BURNT, 3, cap=False, seed=1)
    top = g.at(0, H * .985)
    top[:2] = 0
    for i in range(3):                                                    # three ropes twisted into one
        t = np.linspace(0, 1, 15)
        q = t * 9 + TAU * i / 3
        R = .085
        k.tube('po_rope', np.stack([np.cos(q) * R, np.sin(q) * R, top[2] - .2 - (top[2] - .2) * t], 1), .085, 6, .92, 5, cap=False, seed=0)
    for i in range(4):                                                    # and the net that holds it
        q = TAU * (i + .5) / 4
        zz = np.linspace(.97, .42, 7)
        k.tube('po_rope', np.array([g.at(q + .06 * np.sin(j), v * H, .06) for j, v in enumerate(zz)]), .045, 5, .92, 4, cap=True, seed=0)
    q = np.linspace(0, TAU, 25)
    k.tube('po_rope', np.array([g.at(v, .42 * H, .07) for v in q]), .05, 5, .92, 4, cap=False, seed=0)
    d = az(FRONT)
    s = g.at(FRONT, 1.45, .35)                                            # its sill, a half round of boards on a bent pole
    for i in range(4):
        k.beam(s + A(-.75 + .06 * i, .16 * i - .25, -.10), s + A(.75 - .06 * i, .16 * i - .25, -.10), .15, .06)
    k.ivy(g.at(2.6, 1.0, -.06), 2.2, 6, seed=3, size=.5)
    k.ivy(g.at(4.4, 1.6, -.06), 2.8, 7, seed=8, size=.5)


def mask_of(name, tall, target=3400):
    """One of the owner's Kanohi, `tall` high: x across, y up, its face to +z."""
    sys.path.insert(0, os.path.join(HERE, '../po'))
    import po_heads as PH
    V, F = PH.mask(name, target)
    lo, hi = V.min(0), V.max(0)
    V = (V - (lo + hi) / 2) * tall / (hi[1] - lo[1])
    v, f = np.unique(F, return_inverse=True)
    return V[v].copy(), f.reshape(-1, 3)


def relief(k, name, p, n, tall, tone=1.0):
    """A Kanohi carved in wood, whole and standing out of its boss as the other Turaga's do: the owner's model in three fifths of its depth, its
    rim let into the boards, in one pale wood; only its hollows are darker (soot and shade), so that brow, eyes, nose and mouthpiece read."""
    from scipy.spatial import cKDTree
    V, f = mask_of(name, tall)
    V[:, 2] = (V[:, 2] - np.percentile(V[:, 2], 10)) * .60
    front = np.full(len(V), -9.)
    near = cKDTree(V[:, :2]).query_ball_point(V[:, :2], tall * .055)
    for a, q in enumerate(near):
        front[a] = np.percentile(V[q, 2], 75)
    low = np.clip((front - V[:, 2]) / (tall * .05), 0, 1)
    c = (1.30 - .85 * low)[:, None] * tone * A(1.10, 1.0, .84)
    up = unit(A(0, 0, 1) - n * n[2])
    e = np.cross(up, n)
    k.raw(V @ np.stack([e, up, n]) + p, f, sheet('board', V[:, 0] / tall * .30 + .5, V[:, 1] * .10 + .66)[f], c, 40)


def seat(k, p, a, b, most=.95):
    """How a flat shield (half its breadth a, half its height b) lies closest on what is built already, its middle by p, looking to +y: the
    way it looks, and how far before p it stands so that nothing comes through it."""
    P = np.concatenate([q[1].reshape(-1, 3) for q in k.f])
    P = P[(np.abs(P[:, 0] - p[0]) < a * 1.3) & (np.abs(P[:, 2] - p[2]) < b * 1.5) & (P[:, 1] > p[1] - 1.8)] - p
    best = None
    for q in np.arange(.05, most, .05):
        n = A(0, math.cos(q), math.sin(q))
        up = A(0, -n[2], n[1])
        o = P[(P[:, 0] / a) ** 2 + (P @ up / b) ** 2 < 1] @ n
        s = o.max() + .02
        if best is None or s + .25 * q < best[0]:
            best = s + .25 * q, n, s
    return best[1:]


def boss(k, p, n, a, b, tall, name, hoop='po_wood', tone=.96):
    """A Turaga's boss over the door: upright boards in a hoop bound with rope, the Kanohi `name` whole within it, carved in pale wood and
    standing on them. a, b: half its breadth and height; p its middle on the wall, n the way it looks."""
    e = unit(np.cross(A(0, 0, 1), n))
    up = np.cross(n, e)
    W = lambda x, y, o: p + e * np.asarray(x)[..., None] + up * np.asarray(y)[..., None] + n * np.asarray(o)[..., None]
    q = TAU * np.arange(41) / 40
    m = 8
    r = np.random.default_rng(8)
    for i in range(m):                                                # its boards, each a hair before or behind the next
        x0, x1 = -a + 2 * a * i / m + .010, -a + 2 * a * (i + 1) / m - .010
        x = np.linspace(x0, x1, 4)
        h = b * np.sqrt(np.maximum(0, 1 - (x / a) ** 2)) + .02
        o = r.uniform(-.012, .012)
        V = np.vstack([W(x, -h, np.full(4, o)), W(x, h, np.full(4, o)), W(x, -h, np.full(4, -.12)), W(x, h, np.full(4, -.12))])
        f = [y for j in range(3) for y in ((j, j + 1, j + 5), (j, j + 5, j + 4))] + [(0, 4, 12), (0, 12, 8), (3, 11, 15), (3, 15, 7)]
        f = np.array(f)
        nn = np.cross(V[f[0, 1]] - V[f[0, 0]], V[f[0, 2]] - V[f[0, 0]])
        f = f if nn @ n > 0 else f[:, ::-1]
        x4, h4 = np.tile((x - x0) / (x1 - x0), 4), np.r_[-h, h, -h, h]
        k.raw(V, f, sheet('board', x4, h4 * .30 + i * .37, (i % 4, 4))[f], r.uniform(.24, .32), 25)                 # (black with age: the pale carving stands clear of them)
    q_ = np.linspace(0, TAU, 25)[:-1]                                      # (a dark back to them: no light through their joints)
    V = np.vstack([W(np.cos(q_) * (a + .03), np.sin(q_) * (b + .03), np.full(24, -.06)), p[None] - n * .06])
    f = np.array([(j, (j + 1) % 24, 24) for j in range(24)])
    f = f if np.cross(V[f[0, 1]] - V[f[0, 0]], V[f[0, 2]] - V[f[0, 0]]) @ n > 0 else f[:, ::-1]
    k.raw(V, f, sheet('board', np.r_[.5 + .4 * np.cos(q_), .5], np.r_[.3 * np.sin(q_), 0] + .4)[f], .14, 25)
    ring = lambda s, o: W(np.cos(q) * (a + s), np.sin(q) * (b + s), np.full(41, o))
    V = np.vstack([ring(.02, -.02), ring(.10, -1.5)])                 # its drum, back into the leaves
    f = np.array([t for j in range(40) for t in ((j, 41 + j, 42 + j), (j, 42 + j, j + 1))])
    nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    f = f if (nn * (V[f].mean(1) - p)).sum() > 0 else f[:, ::-1]
    k.raw(V, f, sheet('board', np.tile(np.arange(41) % 4 / 3.01, 2), np.repeat([.0, .5], 41) + .1)[f], .72, 30)
    k.tube(hoop, ring(.07, .02), .155, 8, tone, 1.5, .01, cap=False, seed=4)
    P = ring(.07, .02)
    for j in range(0, 40, 5):
        k.lash(P[j], P[j + 1] - P[max(0, j - 1)], .16, 2, .032)
    relief(k, name, p, n, tall)


def matau(k):
    """Turaga Matau's: gourds grown together, the tallest with a pale boss of bound withies over its door, his Mahiki carved in wood and let into it."""
    g = [Gourd((0, 0, 0), 4.65, 10.2, (.3, -.9), BURNT * 1.06, 31, belly=.08, coil=.42), Gourd((4.7, -.5, 0), 2.9, 6.9, (.8, -.2), HONEY, 32), Gourd((-4.55, -.8, 0), 2.7, 6.2, (-.6, 0), CLAY * 1.16, 33),
         Gourd((-2.0, -4.2, 0), 2.3, 5.4, (-.3, -.4), BURNT, 34), Gourd((2.6, -4.0, 0), 2.1, 4.7, (.3, -.4), HONEY, 35)]
    g[0].hole(FRONT, 1.75, 2.5, 3.2, True)
    g[0].hole(FRONT + .72, 4.3, .8, .8), g[0].hole(FRONT - .74, 4.0, .7, .7), g[0].hole(FRONT + .5, 7.0, .62, .62), g[0].hole(FRONT - .62, 7.3, .5, .5), g[0].hole(FRONT + 3.0, 7.0, .8, .8)
    g[1].hole(FRONT - .62, 2.7, 1.0, 1.0), g[1].hole(FRONT + .12, 4.6, .55, .55), g[1].hole(-.35, 3.1, .8, .8)
    g[2].hole(FRONT + .55, 2.5, .9, .9), g[2].hole(FRONT - .2, 3.9, .5, .5), g[2].hole(np.pi + .3, 2.9, .75, .75)
    g[3].hole(np.pi + .7, 2.6, .7, .7), g[4].hole(-.6, 2.4, .7, .7)
    hut(k, g, 34)
    for q in g:
        foot(k, q, .2)
    # the boss, as the other Turaga have theirs: close over the door, no wider than it, let into the wall
    p = g[0].at(FRONT, 5.35)
    n, s = seat(k, p, 1.45, 1.50)
    print('matau boss', n.round(2), round(s, 2))
    boss(k, p + n * (s - .02), n, 1.30, 1.38, 2.18, 'Mahiki_HP', 'le_withe', HONEY)
    for i, q in enumerate(g):
        cap(k, q, {0: 11, 1: 8, 2: 8}.get(i, 7), .975, L=(2.6 if i == 0 else 1.9), W=2.1 if i == 0 else 1.6, rows=2 if i < 3 else 1, seed=13 + i, tone=A(1.0, 1.0, .92), skip=[(FRONT, .55)] if i == 0 else (), lift=.08)
    # a post each side of the way in, lamps on them
    for s in (-1, 1):
        b = A(s * 2.5, 5.5, 0)
        lantern_post(k, b, 3.7, A(-s, .15, 0))


def lamp(k, c, r=.24, tone=1.0):
    """A gourd with a light in it, hung by its neck: `c` the cord's end over it."""
    c = np.array(c, float)
    z = c[2] - .16
    prof = np.array([(.03, -2.05), (.72, -1.75), (.98, -1.15), (.86, -.55), (.42, -.12), (.16, .10)]) * r
    k.lathe('le_glow', prof[1:5] * [1.0, 1.0] + [0, z], (c[0], c[1], 0), 8, np.array([AMBER * .92, GLOW, GLOW, AMBER * .92]), None, 60)
    for zz, q in ((-1.75, .75), (-1.15, 1.02), (-.55, .9)):               # hoops, ribs and the two caps
        a = np.linspace(0, TAU, 9)
        k.tube('le_withe', np.stack([c[0] + np.cos(a) * q * r, c[1] + np.sin(a) * q * r, np.full(9, z + zz * r)], 1), .022, 4, BURNT, 2, cap=False, seed=1)
    for i in range(4):
        a = TAU * i / 4 + .2
        k.tube('le_withe', np.stack([c[0] + np.cos(a) * prof[1:, 0] * 1.03, c[1] + np.sin(a) * prof[1:, 0] * 1.03, z + prof[1:, 1]], 1), .020, 4, BURNT, 2, cap=False, seed=2)
    k.lathe('le_plain', [(.02, -2.12 * r), (.76 * r, -1.80 * r), (.70 * r, -1.68 * r)], (c[0], c[1], z), 8, A(.42, .24, .10))
    k.lathe('le_plain', [(.44 * r, -.22 * r), (.62 * r, -.30 * r), (.44 * r, .0), (.16 * r, .25 * r), (.05 * r, .62 * r)], (c[0], c[1], z), 8, A(.42, .24, .10))


def lantern_post(k, b, h=3.4, d=(1, 0, 0), r=.10):
    """A bent pole with a gourd lamp on its end, its foot bound to the boards."""
    b, d = np.array(b, float), unit(np.array(d, float))
    t = np.linspace(0, 1, 9)
    P = b + A(0, 0, 1) * (h * np.sin(t * np.pi / 2 * .98) ** .9)[:, None] + d * (.95 * t ** 4)[:, None]
    P[:, 2] -= .28 * t ** 9
    k.tube('po_wood', P, np.linspace(r, r * .55, 9), 7, .95, 1.5, .03, seed=2)
    k.winding(b + A(0, 0, .16), (0, 0, 1), r, 3, .03)
    e = P[-1]
    k.rope([e + A(0, 0, .03), e - A(0, 0, .28)], .016, 4, 0, 2)
    lamp(k, e - A(0, 0, .26), .25)


KINDS = {'hut': lambda k: house(k, 'hut'), 'hut_b': lambda k: house(k, 'hut_b'), 'hut3': lambda k: house(k, 'hut3'), 'hut_hang': hung, 'matau': matau, 'lantern': lambda k: lantern_post(k, (0, 0, 0))}
if __name__ == '__main__':
    os.makedirs('p', exist_ok=True)
    for name in sys.argv[1:] or KINDS:
        k = Le(5)
        KINDS[name](k)
        k.done(name, floor=None if name == 'hut_hang' else 0.0)
