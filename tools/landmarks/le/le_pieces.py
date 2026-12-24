"""Le-Koro's houses and what else stands more than once: coiled gourds with leaf caps (le_kit.Gourd). Their fronts look along +y.

    cd <work> && PYTHONPATH=<numpy, scipy, fast_simplification> python3 .../le/le_pieces.py [names]     # -> p/<name>.npz"""
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from le_kit import A, AMBER, BURNT, CLAY, GLOW, HONEY, STRAW, TAU, Gourd, Le, az, hut, sheet, unit, wrap  # noqa: E402

FRONT = np.pi / 2
deg = np.radians


def cap(k, g, n=9, z=.97, L=2.4, W=1.7, rows=2, seed=1, tone=1.0, skip=()):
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
            o = .10 + .05 * q + .28 * S ** 4 * r.uniform(.5, 1.3)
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


def over_door(k, g, cut, seed=1):
    """Two broad leaves tied over a doorway for the rain, on two bent withies."""
    a, z, w, h = cut[:4]
    p = g.at(a, z + h + .30, .05)
    d = az(a)
    s = A(-d[1], d[0], 0)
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
    for s, c in ((.52, A(1.1, .55, .2)), (.60, A(1.05, .8, .3))):         # gourds drying by the door
        for t in (s, -s - .04):
            p = g[0].at(a + t, 2.75, .20)
            k.rope([p + A(0, 0, .85), p + A(0, 0, .55)], .018, 4, 0, 2)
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
    k.ivy(g.at(2.6, 1.0, .1), 2.2, 6, seed=3, size=.5)
    k.ivy(g.at(4.4, 1.6, .1), 2.8, 7, seed=8, size=.5)


def mask(k, c, n, tall, tone):
    """The owner's Mahiki (the Turaga's Kanohi), its face looking along n."""
    sys.path.insert(0, os.path.join(HERE, '../po'))
    import po_heads as PH
    from po_form import corner_normals
    V, F = PH.mask('Mahiki_HP', 3400)
    lo, hi = V.min(0), V.max(0)
    V = (V - (lo + hi) / 2) * tall / (hi[1] - lo[1])
    V[:, 2] -= np.percentile(V[:, 2], 12)
    up = unit(A(0, 0, 1) - n * n[2])
    e = np.cross(up, n)
    W = V @ np.stack([e, up, n]) + c
    v, f = np.unique(F, return_inverse=True)
    k.put('le_plain', W[v], f.reshape(-1, 3), None, tone, 34)
    return W


def matau(k):
    """Turaga Matau's: gourds grown together, the tallest with a pale boss of bound withies over its door and the Mahiki on it."""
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
    # the boss: a round shield of coils over the door, its rim a thick roll bound with rope
    z = 5.75
    p, n = g[0].at(FRONT, z), unit(g[0].out(FRONT, np.array(z)) * [1, 1, .55])
    e = unit(np.cross(A(0, 0, 1), n))
    up = np.cross(n, e)
    R = 1.95
    a = TAU * np.arange(33) / 32
    ring = lambda r, o: p + n * o + (np.cos(a)[:, None] * e + np.sin(a)[:, None] * up) * r
    pale = A(1.45, 1.42, 1.34)
    for i in range(5):
        r = R * (1 - i / 5.4)
        k.tube('le_straw', ring(r - .17, .42 + .16 * (1 - (r / R) ** 2) + .06), .215, 6, pale * (.97 + .05 * (i % 2)), 3, cap=False, seed=i)
    B, C = ring(R + .02, .42), ring(R + .16, -.9)
    V = np.vstack([B, C])
    f = np.array([t for j in range(32) for t in ((j, 33 + j, 34 + j), (j, 34 + j, j + 1))])
    nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
    f = f if (nn * (V[f].mean(1) - p)).sum() > 0 else f[:, ::-1]
    k.raw(V, f, sheet('withe', np.tile([0, 1], 1)[(f >= 33).astype(int)], a[f % 33] * 1.2, (4, 6)), pale * .86, 60)
    k.tube('le_withe', ring(R + .10, .42), .24, 7, HONEY, 3, cap=False, seed=2)
    for j in range(0, 32, 4):
        q = ring(R + .10, .42)
        k.lash(q[j], q[j + 1] - q[max(0, j - 1)], .25, 3, .032)
    mask(k, p + n * .62, n, 2.75, A(.42, 1.0, .10))
    for i, q in enumerate(g):
        cap(k, q, {0: 11, 1: 8, 2: 8}.get(i, 7), .975, L=(2.6 if i == 0 else 1.9), W=2.1 if i == 0 else 1.6, rows=2 if i < 3 else 1, seed=13 + i, tone=A(1.0, 1.0, .92), skip=[(FRONT, .55)] if i == 0 else ())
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
    k.lathe('le_plain', [(.62 * r, -.30 * r), (.44 * r, .0), (.16 * r, .25 * r), (.05 * r, .62 * r)], (c[0], c[1], z), 8, A(.42, .24, .10))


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
