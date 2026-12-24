"""The water wheel on the net-dryers' leaf and the canoes. The wheel: its middle over the bay on -y, its beams on the leaf's rim (y = 0) at z 0.
The canoe: along y, its waterline at z 0. Metres.

    cd <work> && PYTHONPATH=<numpy, scipy, shapely> python3 .../ga/ga_boats.py    # -> p/wheel.npz, p/canoe.npz"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ga_kit import A, Ga, TAU, sheet  # noqa: E402

CY, CZ, R = -3.1, 1.35, 2.6                                           # the wheel's middle, its radius: its foot .65 m in the sea


def wheel(k):
    at = lambda x, a, r: A(x, CY + math.cos(a) * r, CZ + math.sin(a) * r)
    k.log((-1.55, CY, CZ), (1.55, CY, CZ), .17, .16, 0, 9, .92, 0)      # the axle
    for s in (-1, 1):
        x = s * 1.32
        k.log((x, CY - .02, -5.0), (x, CY, CZ + .55), .21, .17, .004, 8, .84, 1)   # a pile each side bears it, tied back to the leaf by a beam and a strut
        k.log((x + s * .02, CY - .5, CZ - .22), (x, 2.0, .16), .13, .12, .004, 7, .95, 1)
        k.log((x, CY + .1, -1.3), (x, -.55, .22), .10, .09, .004, 6, .90, 0)
        k.log((x, 1.7, -.10), (x, 1.7, .55), .14, .13, 0, 7, .9, 0)
        k.lash((x, 1.7, .22), (0, 1, 0), .15, 3, .03)
        k.lash((x, CY, CZ), (0, 0, 1), .22, 3, .035)
        for q in (R, R * .62):                                        # two rims on eight spokes
            a = np.linspace(0, TAU, 33)
            k.tube('po_wood', np.array([at(s * .72, v, q) for v in a]), .085 if q == R else .06, 6, 1.0, 1.4, .02, False, 3)
        for i in range(8):
            a = TAU * i / 8 + .1
            k.log(at(s * .72, a, .12), at(s * .72, a, R + .16), .07, .055, .004, 6, 1.02, 0)
            k.lash(at(s * .72, a, R), (0, -math.sin(a), math.cos(a)), .09, 2, .024)
    for i in range(8):                                                # paddles, a jar lashed to every other one
        a = TAU * i / 8 + .1
        m, d = at(0, a, R - .22), A(0, math.cos(a), math.sin(a))
        k.beam(m - A(.80, 0, 0), m + A(.80, 0, 0), .56, .055, up=np.cross(A(1, 0, 0), d), tone=.94 + .05 * (i % 3))
        c = at(.96, a + .06, R - .34)
        t = A(0, -math.sin(a), math.cos(a))
        P = np.array([c - t * .26, c - t * .20, c, c + t * .18, c + t * .25, c + t * .33])
        k.tube('le_plain', P, np.array([.06, .15, .20, .13, .085, .12]), 14, A(1.45, .72, .42) if i % 2 else A(.42, .78, .86), 1.0, 0, True, i)
    # the trough the jars spill into, on two trestles, down to a basin on the leaf
    a, b = A(1.62, CY + 1.0, CZ + .85), A(1.62, 2.6, .92)
    n, w = 7, .24
    ends = []
    t, h = np.linspace(0, 1, 6), np.linspace(math.pi, TAU, n)
    for e, o in ((0, 1), (.05, 0)):
        V = np.array([a + (b - a) * v + A(math.cos(q) * (w - e), 0, math.sin(q) * (w - e)) for v in t for q in h])
        f = np.array([y for i in range(5) for j in range(n - 1) for g in (i * n + j,) for y in ((g, g + n, g + n + 1), (g, g + n + 1, g + 1))])
        nn = np.cross(V[f[0, 1]] - V[f[0, 0]], V[f[0, 2]] - V[f[0, 0]]) @ A(math.cos(h[0] + .2), 0, math.sin(h[0] + .2))
        f = f if (nn > 0) == bool(o) else f[:, ::-1]
        k.raw(V, f, sheet('board', np.tile(np.linspace(0, 1, n), 6), np.repeat(t * 4, n), (2, 4))[f], 1.0 if o else .72, 60)
        ends.append(V.reshape(6, n, 3))
    lip(k, ends[0][-1], ends[1][-1], b - a), lip(k, ends[0][0], ends[1][0], a - b)
    for s in (-1, 1):
        k.log(a + A(s * (w - .02), 0, 0), b + A(s * (w - .02), 0, 0), .045, .045, 0, 6, 1.05, 0)
    for v in (.55, .94):
        c = a + (b - a) * v
        for s in (-1, 1):
            k.log((c[0] + s * .42, c[1], .0 if c[1] > -.3 else -4.0), (c[0] + s * .16, c[1], c[2] - .06), .075, .07, 0, 6, .9, 0)
        k.log((c[0] - .36, c[1], c[2] - .27), (c[0] + .36, c[1], c[2] - .27), .065, .06, 0, 6, .95, 0)
    k.lathe('le_plain', [(.02, .02), (.34, .02), (.50, .22), (.54, .52), (.50, .54), (.45, .30), (.02, .28)], (1.62, 2.95, 0), 16, A(.92, .66, .42))
    k.lathe('le_plain', [(.49, .44), (.02, .44)], (1.62, 2.95, 0), 16, A(.30, .95, 1.25))


def lip(k, a, b, way):
    """The cut end between an outer skin's edge `a` and its inner one's `b`, seen along `way`."""
    n = len(a)
    V = np.vstack([a, b])
    f = np.array([y for j in range(n - 1) for y in ((j, j + 1, n + j + 1), (j, n + j + 1, n + j))])
    nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]).sum(0)
    f = f if nn @ np.asarray(way) > 0 else f[:, ::-1]
    k.raw(V, f, sheet('board', V[:, 0] * .8 + .5, V[:, 2] * .8)[f], 1.15, 60)


def canoe(k):
    """A dugout, its two ends drawn up and bound, thwarts, a paddle, a net."""
    L, W, D = 5.8, .56, .52
    m, n = 17, 13
    t = np.linspace(-1, 1, m)
    f = np.maximum(1 - np.abs(t) ** 2.6, 0) ** .62
    rise = .42 * np.abs(t) ** 4.5
    a = np.linspace(math.pi, TAU, n)
    skins = []
    for e in (0, 1):
        w, d = np.maximum(W * f, .05) - e * .06, np.maximum(D * (.55 + .45 * f), .1) - e * .07
        V = np.array([A(math.cos(q) * max(w[i], .015), t[i] * L / 2 * (1 - .03 * e), .30 + rise[i] + math.copysign(abs(math.sin(q)) ** .8, math.sin(q)) * max(d[i], .02)) for i in range(m) for q in a])
        if e:
            V[:, 2] = np.maximum(V[:, 2], .07)                        # (its floor over the waterline: no sea in the boat)
        F = np.array([y for i in range(m - 1) for j in range(n - 1) for g in (i * n + j,) for y in ((g, g + n, g + n + 1), (g, g + n + 1, g + 1))])
        g = (m // 2) * n + 1
        nn = np.cross(V[g + n] - V[g], V[g + n + 1] - V[g])
        out = nn @ (V[g] - A(0, V[g][1], .3)) > 0
        F = F if out == (e == 0) else F[:, ::-1]
        U = sheet('board', np.tile(np.linspace(0, 1, n), m), np.repeat((t + 1) * L / 2 / 1.6, n), (1 if e else 3, 4))
        k.raw(V, F, U[F], (.80 if e else 1.0) * A(1.02, .96, .90), 60)
        skins.append(V.reshape(m, n, 3))
    for j in (0, n - 1):                                              # its gunwales
        P = (skins[0][:, j] + skins[1][:, j]) / 2 + A(0, 0, .01)
        k.tube('po_wood', P, .05, 6, 1.12, 1.5, .02, True, 5)
    for s in (-1, 1):
        i = -1 if s > 0 else 0
        lip(k, skins[0][i], skins[1][i], A(0, s, 0))
        for y in (.905, .925, .945):                                  # (bound close about the stem, and across between its gunwales)
            g = (np.r_[y] + 1) / 2 * (m - 1)
            q = skins[0][int(g[0])] * (1 - g[0] % 1) + skins[0][min(m - 1, int(g[0]) + 1)] * (g[0] % 1)
            c = q.mean(0)
            q = c + (q - c) * 1.05
            q = np.vstack([q, [(q[-1] + q[0]) / 2 + A(0, 0, .085)], q[:1]])
            q[0, 2] += .06
            q[-1, 2] += .06
            q[-3, 2] += .06
            k.rope(q * A(1, s, 1), .024, 5)
    for y in (-1.35, .25, 1.55):
        k.beam((-.50, y, .27), (.50, y, .27), .20, .05, tone=1.05)
    k.log((-.34, -1.5, .36), (.22, 1.35, .40), .03, .028, .002, 6, 1.1, 0)
    k.beam((.22, 1.32, .40), (.32, 1.86, .41), .20, .035, tone=1.1)
    for i in range(3):
        q = TAU * np.arange(15) / 14
        k.rope(np.stack([np.cos(q) * (.22 - .03 * i), -.55 + np.sin(q) * (.26 - .03 * i), q * 0 + .11 + .05 * i], 1), .028, 5)


if __name__ == '__main__':
    os.makedirs('p', exist_ok=True)
    for name, make in (('wheel', wheel), ('canoe', canoe)):
        k = Ga(5)
        make(k)
        k.done(name, floor=None)
