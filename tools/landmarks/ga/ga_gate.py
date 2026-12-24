"""The sea-stone gate on the beach (the owner's reference: two piers of great blocks, a lintel with the dial of the weights on its face,
the boulder and the shell basket hung from its beams): the stone one solid with every joint, frame and ring worked out of it, the
scrolls standing out of it, the name cut in. The way through it along y; metres, its plinths' tops at .3, 1.5 m of them in the sand.

    cd <work> && PYTHONPATH=<numpy, scipy, skimage, fast_simplification> python3 .../ga/ga_gate.py    # -> p/gate.npz"""
import math
import os
import sys

import numpy as np
from shapely.geometry import box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '../po'))
from ga_kit import A, Ga, TAU, unit, words  # noqa: E402
from po_form import Grid, noise, smin, smooth  # noqa: E402

HW, TOP, LIN, PIL, DEEP = 3.3, 6.6, 4.0, 1.9, 1.1                      # half the opening, its height, the lintel's height, the piers' side, half the lintel's depth
PX, W, ZD = HW + PIL / 2, HW + PIL + .35, TOP + 1.35                   # the piers' middles, half the lintel's length, the dial's middle
COURSES = (.3, 1.32, 2.3, 3.28, 4.05, 5.75, 6.6)
CREAM = np.array([1.14, 1.13, 1.10])


def bx(x, y, z, c, h, r=.0):
    """A box round its corners by r (po_set.py's)."""
    q = np.abs(np.stack(np.broadcast_arrays(x - c[0], y - c[1], z - c[2]), -1)) - (np.array(h) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def stone(k):
    g = Grid((-W - .25, -1.5, -1.6), (W + .25, 1.5, TOP + LIN + .15), .042)
    X, Y, Z = np.broadcast_arrays(*g.xyz())
    ax, ay = np.abs(X), np.abs(Y)
    D = g.full()
    r = np.random.default_rng(5)
    for s in (-1, 1):
        q = s * PX
        D = np.minimum(D, bx(X, Y, Z, (q, 0, -.6), (1.2, 1.2, .9), .10))
        D = np.minimum(D, bx(X, Y, Z, (q, 0, 3.4), (.84, .84, 3.4), .02))
        for i in range(len(COURSES) - 1):
            z0, z1 = COURSES[i], COURSES[i + 1]
            one = i in (2, 4, 5)
            for dx, dy, hx, hy in [(0, 0, .95, .95)] if one else [(-.475, 0, .475, .95), (.475, 0, .475, .95)] if i % 2 else [(0, -.475, .95, .475), (0, .475, .95, .475)]:
                D = np.minimum(D, bx(X, Y, Z, (q + dx + r.uniform(-.02, .02), dy + r.uniform(-.02, .02), (z0 + z1) / 2), (hx - .018 + r.uniform(0, .03), hy - .018 + r.uniform(0, .03), (z1 - z0) / 2 - .02), .075))
        # the corbel stepping down into the pier
        c = np.maximum(np.maximum(ay - .86, .70 - np.hypot(X - s * (HW - .75), Z - (TOP - .75))), np.maximum(np.abs(X - s * (HW - .30)) - .46, np.abs(Z - (TOP - .33)) - .44))
        D = smin(D, c, .05)
    lin = bx(X, Y, Z, (0, 0, TOP + LIN / 2), (W, DEEP, LIN / 2), .09)   # the lintel, its upper corners rounded
    lin = np.maximum(lin, np.where((ax > W - 1.4) & (Z > TOP + LIN - 1.4), np.hypot(ax - (W - 1.4), Z - (TOP + LIN - 1.4)) - 1.4, -9.0))
    # its fields sunk between frames: the name's above, a band of scrolls each side of the dial
    sink = lambda x0, x1, z0, z1, d=.10: np.maximum(np.maximum(np.maximum(x0 - X, X - x1), np.maximum(z0 - Z, Z - z1)), DEEP - d - ay)
    lin = np.maximum(lin, -sink(-3.9, 3.9, 9.12, 10.22, .22))          # (the name's own stone is set in this: `marks`)
    for x0, x1, z0, z1 in ((1.32, W - .40, 7.15, 8.75), (-W + .40, -1.32, 7.15, 8.75)):
        lin = np.maximum(lin, -sink(x0, x1, z0, z1))
    D = smin(D, lin, .03)
    rr = np.hypot(X, Z - ZD)                                          # the dial: a boss, a ring, a hub
    disc = lambda r1, y1, e=.05: np.maximum(rr - r1, ay - y1) - 0
    dial = np.minimum(disc(1.12, DEEP + .06), np.minimum(np.maximum(disc(1.02, DEEP + .26), .66 - rr), disc(.56, DEEP + .33)))
    D = smin(D, dial, .035)
    for s in (-1, 1):                                                 # a sunk panel on each pier's face, for its mark
        D = np.maximum(D, -np.maximum(np.maximum(np.abs(X - s * PX) - .68, np.abs(Z - 4.9) - .62), .95 - .07 - ay))
    # worn by the sea wind: faces uneven, edges knocked off here and there (not in the sunk fields)
    D = D + .012 * noise(X / .9, Y / .9, Z / .9, 11) + .05 * smooth(.50, .85, noise(X / .55, Y / .55, Z / .55, 12)) * (ax > 1.2) * (1 - .8 * ((ax < 3.95) & (Z > 9.05) & (Z < 10.3)))
    k.surface('po_slab', g, D.astype(np.float32), 21000, lambda p, n: CREAM * (.94 + .10 * noise(p[:, 0] / 1.6, p[:, 1] / 1.6, p[:, 2] / 1.6, 5))[:, None] * A(1.04, 1.0, .93), crease=36, floor=.0, clip_z=-1.5, reach=(.12, .3, .7, 1.5), keep=.02, agg=6)


def relief(k, P, s, r=.055):
    """A line of stone standing out of a face: a round moulding let half into it."""
    P = np.array(P, float)
    k.tube('po_slab', P, r * np.interp(np.linspace(0, 1, len(P)), [0, .12, .85, 1], [.75, 1, 1, .6]), 7, STONE, 1.0, 0, True, 3)


STONE = CREAM * A(1.04, 1.0, .93)                                     # (of the gate's own stone, all of it: the owner, 2026-12-24)


def marks(k):
    for g in (-1, 1):
        y = g * (DEEP - .10)
        k.carved(box(-3.96, -.61, 3.96, .61), words(['GA KORO'], .86, bold=.02), A(0, g * (DEEP - .10), 9.67), (0, g, 0), .095, 1, CREAM * A(1.04, 1.0, .93), 'po_slab', dark=.30)   # cut into the lintel's stone
        for s in (-1, 1):
            for i in range(3):                                        # the running scroll, wave after wave from the dial out
                c = A(s * (1.32 + .78 + 1.12 * i), y, ZD + .10)
                t = np.linspace(0, 1, 22)
                a = -math.pi / 2 + TAU * 1.25 * t * s
                q = .46 * (1 - t) ** .8 + .06
                curl = c + np.stack([np.cos(a) * q, t * 0, np.sin(a) * q], 1)
                u = np.linspace(0, 1, 9)[:, None]
                wave = (1 - u) ** 2 * (c + A(-s * .66, 0, .48)) + 2 * u * (1 - u) * (c + A(-s * .62, 0, -.58)) + u ** 2 * curl[0]
                relief(k, np.vstack([wave[:-1], curl]), s)
            c = A(s * PX, g * (.95 - .075), 4.9)                      # a ram's horns on each pier
            relief(k, [c + A(0, 0, z) for z in (-.50, -.2, .1, .34)], s, .05)
            for e in (-1, 1):
                t = np.linspace(0, 1, 18)
                a = math.pi - TAU * .98 * t
                q = np.interp(t, [0, .3, 1], [.27, .26, .06])
                horn = c + A(e * .29, 0, .10) + np.stack([e * np.cos(a) * q, t * 0, np.sin(a) * q], 1)
                relief(k, np.vstack([[c + A(0, 0, .30)], [c + A(e * .015, 0, .24)], horn]), s, .045)
        for z, y1, q in ((ZD + .84, DEEP + .26, .10), (ZD + .36, DEEP + .33, .085)):   # the blue stones, in line: the gate stands open
            k.ball('le_plain', (0, g * y1, z), q, A(.16, .62, 1.75), 12, 8, (1, .6, 1))
        t = TAU * np.arange(31) / 30
        k.tube('po_slab', np.stack([np.cos(t) * .84, t * 0 + g * (DEEP + .262), ZD + np.sin(t) * .84], 1), .02, 5, STONE * .9, cap=False)


def weights(k):
    zb, xb = 9.55, W + 1.6
    for s in (-1, 1):
        k.log((s * (W - .5), 0, zb), (s * (xb + .42), 0, zb + .10), .20, .16, .006, 9, 1.0, 1)
        k.winding(A(s * xb, 0, zb + .08), (1, 0, 0), .175, 3, .035)
    # the boulder in its net
    c = A(-xb, 0, 6.1)
    r = np.random.default_rng(4)
    n, m = 20, 13
    V = []
    for i in range(m + 1):
        for j in range(n):
            q, a = math.pi * i / m, TAU * j / n
            d = A(math.sin(q) * math.cos(a), math.sin(q) * math.sin(a), math.cos(q))
            V.append(c + d * (.88 + .07 * float(noise(*(d * 2.1 + 5), 6)) + .03 * float(noise(*(d * 5 + 9), 7))) * A(1.05, .96, .92))
    f = [y for i in range(m) for j in range(n) for a_, b_, c_, d_ in ((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j),) for y in ((a_, d_, c_), (a_, c_, b_))]
    k.put('le_plain', np.array(V), f, None, A(.62, .72, .78), 60)
    R = .97
    t = np.linspace(0, math.pi, 15)
    for i in range(3):
        a = math.pi / 3 * i + .2
        for w in (0, math.pi):
            k.rope(c + np.stack([np.sin(t) * math.cos(a + w) * R * 1.05, np.sin(t) * math.sin(a + w) * R * .96, np.cos(t) * R * .94], 1), .03, 5)
    for z in (-.42, .10, .55):
        t2 = TAU * np.arange(21) / 20
        q = math.sqrt(1 - z * z)
        k.rope(c + np.stack([np.cos(t2) * q * R * 1.06, np.sin(t2) * q * R * .97, t2 * 0 + z * R * .94], 1), .03, 5)
    k.rope([A(-xb, 0, zb - .1), c + A(0, 0, .9)], .05, 6, 0, 4)
    # the scallop, its hollow up, on three ropes; beach stones in it
    zs, NT, NR = 5.6, 40, 9
    rib = lambda th: np.cos(16 * th)
    rows = []
    for e in (0, 1):
        for i in range(NR + 1):
            for j in range(NT + 1):
                rho, th = max(.04, i / NR), -1.25 + 2.5 * j / NT
                R_ = 1.85 * (1 + .03 * rib(th))
                z = -.66 * math.sin(math.pi * min(rho, .999)) ** .85 * math.cos(th / 1.4) ** 2 + .045 * rib(th) * rho
                rows.append(A(xb + rho * R_ * math.sin(th), -.85 + rho * R_ * math.cos(th), zs + z - .07 * e))
    V = np.array(rows)
    M = (NR + 1) * (NT + 1)
    q = [(i * (NT + 1) + j, i * (NT + 1) + j + 1, (i + 1) * (NT + 1) + j + 1, (i + 1) * (NT + 1) + j) for i in range(NR) for j in range(NT)]
    top = np.array([y for a_, b_, c_, d_ in q for y in ((a_, d_, c_), (a_, c_, b_))])
    nn = np.cross(V[top[:, 1]] - V[top[:, 0]], V[top[:, 2]] - V[top[:, 0]]).sum(0)
    top = top if nn[2] > 0 else top[:, ::-1]
    edge = [(NR * (NT + 1) + j, NR * (NT + 1) + j + 1) for j in range(NT)] + [(i * (NT + 1) + j, (i + 1) * (NT + 1) + j) for j in (0, NT) for i in range(NR)]
    ways = {(int(x), int(y)) for t_ in top for x, y in ((t_[0], t_[1]), (t_[1], t_[2]), (t_[2], t_[0]))}
    edge = [(b_, a_) if (a_, b_) in ways else (a_, b_) for a_, b_ in edge]     # (the wall runs against the skin it closes)
    E = np.array([y for a_, b_ in edge for y in ((a_, b_, b_ + M), (a_, b_ + M, a_ + M))])
    band = (np.floor(np.arange(NR + 1) * 1.0) % 2)[:, None] * np.ones(NT + 1)
    tone = np.concatenate([(A(2.1, 1.72, 1.45) * (1 - .16 * band.reshape(-1))[:, None]), (A(1.9, 1.35, 1.10) * (1 - .22 * band.reshape(-1))[:, None])])
    for f in (top, top[:, ::-1] + M, E):
        k.put('le_plain', V, [tuple(x) for x in f], None, tone, 60)
    knot = A(xb, 0, zs + 1.5)
    k.rope([A(xb, 0, zb - .1), knot], .05, 6, 0, 5)
    k.ball('po_rope', knot, .10, 1.0, 8, 6)
    for th in (-1.05, 0, 1.05):
        e = A(xb + .93 * 1.85 * math.sin(th), -.85 + .93 * 1.85 * math.cos(th), zs - .66 * math.sin(math.pi * .93) ** .85 * math.cos(th / 1.4) ** 2 + .045 * rib(th) * .93)
        k.rope([knot, e - A(0, 0, .10)], .032, 5, 0, 3)                    # (through a hole by the rim, knotted under it)
        k.ball('po_rope', e - A(0, 0, .11), .065, 1.0, 6, 5)
    for x, y, q in ((-.25, .1, .25), (.32, .25, .2), (.05, -.3, .18)):
        k.ball('le_plain', (xb + x, y, zs - .56 + q * .7), q, A(.60, .70, .76) * (1 + x * .3), 12, 8, (1.1, .95, .8))


if __name__ == '__main__':
    os.makedirs('p', exist_ok=True)
    k = Ga(5)
    marks(k), weights(k)
    k.done(None, floor=0.0)
    stone(k)
    k.save('gate')
