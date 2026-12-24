"""The way into Ta-Koro, one floor from the gate on the shore to the Square: the gate's own flagstones over the bridge (level: the
basalt's heads were an uneven road that shook whoever walked it), through the city's gate, and up the middle of the Boulevard, where
their edge runs out among the round stones. In the plan's frame (y into the city, the gate at -B). Saved as p/road.npz."""
import math

import numpy as np
from shapely.geometry import LineString, Polygon, box

from ta_kit import *  # noqa: F401,F403
from ta_free import B

F = .8                                                                    # a flagstone
Y0, Y1, Y2, Y3 = -154.4, -79.2, -68.8, -26 - 17.5                         # the shore gate's sill; the city's gate, in and out; the Square's edge
Z0, Z1 = .06, .115
KERB = 4.4


def level(y):
    return np.interp(y, [Y1, Y2], [Z0, Z1])


def road():
    k = Ta(81)
    r = np.random.default_rng(8)

    def quad(x0, x1, y0, y1, tone=1.0, clip=None):
        q = box(x0, y0, x1, y1)
        q = q if clip is None else q.difference(clip)
        if q.is_empty or q.area < 1e-4:
            return
        from carve import _tri
        T = _tri(q)
        P = np.concatenate([T, level(T[..., 1])[..., None]], -1)
        N = np.zeros_like(P)
        N[..., 2] = 1
        k.f.append(('ta_pave', P, N, np.full(P.shape, tone), None))
    # over the bridge: cut every 3.2 m, so that its shading may follow what stands on it
    ys = np.r_[np.arange(Y0, Y1 - .1, F * 4), Y1]
    for a, b in zip(ys[:-1], ys[1:]):
        for x0, x1 in ((-KERB, -1.6), (-1.6, 1.6), (1.6, KERB)):
            quad(x0, x1, a, b, r.uniform(.97, 1.03))
    for s in (-1, 1):                                                     # between the gate's towers
        quad(min(s * 4.0, s * KERB), max(s * 4.0, s * KERB), Y1, -78.05)
    ys = np.r_[np.arange(Y1, Y2 - .1, F * 2), Y2]
    for a, b in zip(ys[:-1], ys[1:]):
        for x0, x1 in ((-4.0, -1.6), (-1.6, 1.6), (1.6, 4.0)):
            quad(x0, x1, a, b)
    # the kerbs: long low stones, their inner edge worn
    for s in (-1, 1):
        y = Y0 + .05
        n = max(1, round((-78.12 - Y0) / 12))                          # (what shows down a joint: the bridge's own stone)
        for i in range(n):
            k.stone((s * (KERB + .27), Y0 + (-78.12 - Y0) * (i + .5) / n, -.20), (.24, (-78.12 - Y0) / n / 2, .24), 0, .55, .01, (0, 0), rough=0)
        while y < -78.3:
            L = min(r.uniform(1.5, 2.3), -78.12 - y)
            if -78.12 - (y + L) < .7:
                L = -78.12 - y
            k.stone((s * (KERB + .27), y + L / 2, -.14), (.27, L / 2 - .012, .32), 0, 1.06, .035, (0, 0), rough=.006)
            y += L
    # up the Boulevard: whole flags, their two edges stepping in and out among the round stones, narrower as it goes in
    sq = Polygon([(27 * math.cos(a), -26 + 17.5 * math.sin(a)) for a in np.linspace(0, TAU, 160, endpoint=False)])
    n = int(math.ceil((Y3 - Y2) / F)) + 6
    wl = wr = 5
    for i in range(n):
        y = Y2 + i * F
        for s in (-1, 1):
            w = int(np.clip(round((5 if i < 3 else 4 + r.choice([-1, 0, 0, 1])) + 0), 3, 5))
            quad(min(0, s * w * F), max(0, s * w * F), y, y + F, r.uniform(.98, 1.03), sq)
    k.done('road', floor=None)


if __name__ == '__main__':
    road()
