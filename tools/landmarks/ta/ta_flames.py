"""Flames as Ta-Koro's masons cut them, for its gate on the shore: tongues with a spiral at the root, the wave scrolls of Ga-Koro's
gate turned to fire. Lines let into the stone (../carve.py), nothing set on it and nothing coloured (the owner, 2026-12-24: "remove
the metal flames details on the shore gate entrance and change it with flame glyphs etched in the stone like the Ga-Koro shore gate").

    PYTHONPATH=<numpy, shapely, pillow> python3 tools/landmarks/ta/ta_flames.py [picture.png]        -> ../ta_flames.npz, for ta_city.py
"""
import math
import os
import sys

import numpy as np
from shapely import affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
from carve import cut  # noqa: E402


def bez(*q, n=26):
    """A curve through control points, any number of cubics end to end: (p0, c1, c2, p3, c4, c5, p6 ...)."""
    out = []
    for i in range(0, len(q) - 1, 3):
        a, b, c, d = (np.array(v, float) for v in q[i:i + 4])
        t = np.linspace(0, 1, n)[:, None]
        out.append((a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3)[0 if i == 0 else 1:])
    return np.concatenate(out)


def stroke(P, w):
    """A chisel's line along P, as wide as `w` says at each part of the way (0..1)."""
    P = np.asarray(P, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    W = np.array([w(t) for t in s / s[-1]])
    return unary_union([Polygon(np.array(Point(p).buffer(a / 2, 8).exterior.coords)).union(Point(q).buffer(b / 2, 8)).convex_hull for p, q, a, b in zip(P[:-1], P[1:], W[:-1], W[1:])]).buffer(0)


def spiral(c, r0, r1, a0, turns, n=44):
    t = np.linspace(0, 1, n)
    r, a = r0 + (r1 - r0) * t, a0 + 2 * math.pi * turns * t
    return np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a)], 1)


swell = lambda lo, hi, at=.4: (lambda t: lo + (hi - lo) * math.sin(math.pi * min(1, t / at) / 2) if t < at else lo * .5 + (hi - lo * .5) * math.cos(math.pi * (t - at) / (1 - at) / 2) ** .9)
mirror = lambda g: affinity.scale(g, -1, 1, origin=(0, 0))


def tongue(right=1):
    """One flame, 1 high, its root a spiral at (0, .13): it leans, swells and curls over at the tip."""
    body = np.concatenate([spiral((.0, .14), .028, .12, -math.pi / 2 - 2.7 * math.pi, 1.35)[:-1], bez((.0, .02), (.15, .02), (.27, .20), (.17, .38), (.08, .55), (-.10, .62), (.06, 1.0))])
    g = stroke(body, lambda t: .034 + .030 * math.sin(math.pi * t) ** .8 - .020 * max(0, t - .85) / .15)
    g = g.union(stroke(bez((.02, .30), (-.10, .44), (-.10, .54), (-.03, .70)), swell(.02, .062)))
    return g if right > 0 else mirror(g)


def tall():
    """The piers' flame, 1.55 wide by 3.3 high, its middle foot at 0: a heart of fire between two that lean away, on two horns."""
    o = []
    # the outer line of the great flame, both sides meeting in a tip that bends
    side = bez((.13, .42), (.62, .62), (.66, 1.10), (.40, 1.62), (.20, 2.02), (.20, 2.42), (.02, 3.26))
    o.append(stroke(side, lambda t: .075 + .055 * math.sin(math.pi * t) - .03 * t))
    o.append(stroke(side * [-1, 1] + [0, 0], lambda t: .075 + .055 * math.sin(math.pi * t) - .03 * t))
    # its heart
    leaf = np.concatenate([bez((0, .78), (.26, .98), (.24, 1.28), (.10, 1.58), (.02, 1.78), (.02, 1.92), (.0, 2.22)), bez((0, 2.22), (-.02, 1.92), (-.02, 1.78), (-.10, 1.58), (-.24, 1.28), (-.26, .98), (0, .78))])
    o.append(Polygon(leaf).buffer(.012))
    # a lesser tongue each side, curling out
    s = bez((.52, .60), (.80, .84), (.74, 1.16), (.62, 1.42), (.56, 1.62), (.60, 1.86), (.70, 2.12))
    s2 = bez((.44, 1.86), (.54, 2.06), (.50, 2.26), (.44, 2.62))
    h = np.concatenate([bez((.03, .33), (.18, .06), (.62, .04), (.70, .30)), spiral((.47, .315), .232, .045, -.06, 1.42)[2:]])          # the horns it stands on
    for q, w in ((s, swell(.05, .125)), (s2, swell(.035, .085)), (h, lambda t: .10 - .045 * t)):
        g = stroke(q, w)
        o += [g, mirror(g)]
    return unary_union(o)


def frieze(n, w, h):
    """A running row: n flames, each leaning on the next, all toward the middle from both sides."""
    out, st = [], w / n
    for i in range(n):
        x = -w / 2 + st * (i + .5)
        g = affinity.scale(tongue(1), h, h, origin=(0, 0))
        out.append(affinity.translate(g if x < 0 else mirror(g), x - .02 * np.sign(x), 0))
    line = box(-w / 2 - st * .2, -.105, w / 2 + st * .2, -.055)
    return unary_union(out + [line])


def rays(n=10, r0=.56, r1=1.16):
    """Round the crown's red stone: little tongues, all bending one way."""
    g = stroke(bez((0, 0), (.13, .10), (-.05, .22), (.07, .40)), lambda t: .135 * (1 - t) ** .7 + .012)
    return unary_union([affinity.rotate(affinity.translate(affinity.scale(g, 1, (r1 - r0) / .40, origin=(0, 0)), 0, r0), 360 * i / n, origin=(0, 0)) for i in range(n)])


def panels():
    disc = Point(0, 0).buffer(1.24, 14)
    pair = unary_union([affinity.translate(affinity.scale(tongue(s), 1.22, 1.22, origin=(0, 0)), s * .90, -.61) for s in (-1, 1)])
    return {'pier': (box(-.92, 1.9, .92, 5.5), affinity.translate(tall(), 0, 2.06), .10),
            'gem': (box(-1.40, -.70, 1.40, .70).difference(Point(0, 0).buffer(.47, 10)), pair, .08),
            'row': (box(-4.86, -.36, 4.86, .36), affinity.translate(frieze(22, 9.4, .60), 0, -.27), .06),
            'sun': (disc.difference(Point(0, 0).buffer(.44, 10)), rays(), .06)}


if __name__ == '__main__':
    Q, out = panels(), {}
    for k, (pan, g, deep) in Q.items():
        for i, fine in enumerate((.005, .016, .05)):
            for part, T in cut(pan.simplify(fine), g.simplify(fine), deep).items():
                out[f'{k}_{part}{i}'] = T.astype('f4')
    np.savez_compressed(os.path.join(HERE, '../ta_flames.npz'), **out)
    print({k: len(v) for k, v in out.items() if k[-1] != '9'})
    if len(sys.argv) > 1:
        from PIL import Image, ImageDraw
        im = Image.new('RGB', (1500, 1500), (96, 90, 88))
        D = ImageDraw.Draw(im)

        def show(g, ox, oy, s, col):
            for q in getattr(g, 'geoms', [g]):
                D.polygon([(ox + x * s, oy - y * s) for x, y in q.exterior.coords], fill=col)
                for h in q.interiors:
                    D.polygon([(ox + x * s, oy - y * s) for x, y in h.coords], fill=(140, 130, 126))
        for k, ox, oy, s in (('pier', 300, 1480, 260), ('gem', 1000, 800, 260), ('row', 750, 90, 150), ('sun', 1000, 1200, 200)):
            show(Q[k][0], ox, oy, s, (140, 130, 126))
            show(Q[k][1], ox, oy, s, (40, 34, 34))
        im.save(sys.argv[1])
