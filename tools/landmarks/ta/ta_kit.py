"""What stands about in Ta-Koro is made with: Po-Koro's props' kit (../po/pk.py) in Ta-Koro's own stuff - charred wood that does not
burn, the city's dark stone, iron, lava. Metres, z up, the ground at 0; +y the side it is used from."""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '../po'), os.path.join(HERE, '..')]
import pk  # noqa: E402
from pk import A, frame, unit  # noqa: E402,F401
from po_form import noise  # noqa: E402

TAU = 2 * math.pi
az = lambda a: np.array([math.cos(a), math.sin(a), 0.0])
CHAR = np.array([.24, .205, .20])                                          # charred wood, over the picture of the bright kind
HEMP = np.array([.60, .45, .33])
RED, BURNT, SOOT, BONE, EMBER = A(.62, .075, .045), A(.95, .30, .06), A(.16, .135, .13), A(.95, .80, .60), A(1.0, .52, .12)
IRON = A(1.9, 1.8, 1.8)                                                   # (times the iron's own colour)
HOT, WARM, DULL, CRUST = A(1.15, 1.95, 2.3), A(1.05, 1.15, 1.0), A(.62, .42, .4), A(.10, .14, .3)
STONE = ('ta_slab', 'ta_brick', 'ta_pave', 'ta_path')


class Ta(pk.Kit):
    """`char`: what the wood's picture is toned by."""
    MAPPED = pk.Kit.MAPPED + STONE
    char = CHAR

    def __init__(k, seed=1):
        super().__init__(seed)
        k.fires, k.arms = [], []

    def fire(k, c, r, h):
        """The game's own flame, on a heap of coals."""
        c = np.array(c, float)
        k.embers(c, r)
        k.fires.append([round(float(v), 3) for v in (*c, r, h)])

    def embers(k, c, r, rise=.42, n=None):
        """Burning coals: a red bed, on it lumps heaped to `rise` r, black ones and glowing ones."""
        c, g = np.array(c, float), k.rng
        k.lathe('ta_glow', [(r * 1.02, -.02), (r * .82, r * rise * .42), (r * .4, r * rise * .8), (.01, r * rise * .9)], c, 11, np.array([DULL * .5, DULL, WARM * .8, WARM]))
        for i in range(n or int(np.clip(10 + 34 * r, 14, 52))):
            a, d = i * 2.39996 + g.uniform(-.3, .3), math.sqrt((i + .5) / (n or int(np.clip(10 + 34 * r, 14, 52)))) * r * .97
            z = r * rise * (1 - (d / r) ** 1.6) + r * .02
            s = r * g.uniform(.10, .165) + .012
            lit = g.random() < .42 * (1.25 - d / r)
            k.block('ta_glow' if lit else 'po_scope', c + A(d * math.cos(a), d * math.sin(a), z), (s, s * g.uniform(.7, .95), s * g.uniform(.6, .85)), g.uniform(0, 3),
                    (WARM if g.random() < .6 else HOT * .8) * g.uniform(.7, 1.0) if lit else A(.052, .046, .048) * g.uniform(.7, 1.9), s * .24, (g.uniform(-.5, .5), g.uniform(-.5, .5)), s * .12)

    def panel(k, poly, shape, mid, right, up, deep, mat='ta_slab', tone=1.0, dark=(.62, .42), cols=None):
        """An upright face with `shape` cut `deep` into it; `mid`: where its 0, 0 goes; it looks to right x up's other side, away from the thing."""
        from carve import cut, place
        right, up_ = unit(np.array(right, float)), unit(np.array(up, float))
        out = np.cross(right, up_)
        F = cut(poly, shape, deep)
        for part, d in (('face', 1.0), ('wall', dark[0]), ('floor', dark[1])):
            if not len(F[part]):
                continue
            P = place(F[part], mid, right, out, up_)
            n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
            w = np.linalg.norm(n, axis=1)
            P, n, Q = P[w > 1e-10], n[w > 1e-10] / w[w > 1e-10][:, None], F[part][w > 1e-10]
            if part != 'wall' and np.median(n @ out) < 0:
                P, n = P[:, ::-1], -n
            if part == 'wall':
                import shapely
                q = P.mean(1) + n * .002 - mid
                bad = ~shapely.contains_xy(shape, q @ right, q @ up_)
                P[bad], n[bad] = P[bad][:, ::-1], -n[bad]
            c = np.full(P.shape, 1.0) * d * tone
            if cols is not None:
                c = c * cols(Q.mean(1)[:, 0], Q.mean(1)[:, 2])[:, None, None]
            k.f.append((mat, P, np.repeat(n[:, None], 3, 1), c, None))

    def lathe(k, mat, prof, c=(0, 0, 0), n=14, col=1.0, tilt=None, crease=50, uv=None):
        col = np.asarray(col, float)
        super().lathe(mat, prof, c, n, np.repeat(col[:, None], 3, 1) if col.ndim == 1 and len(col) == len(prof) and len(prof) != 3 else col, tilt, crease, uv)

    def ring(k, mat, c, R, r, axis=(0, 0, 1), n=20, m=7, col=1.0, sq=1.0):
        u, w = frame(np.array(axis, float))
        a = TAU * np.arange(n + 2) / n                                 # (its last length laid over its first: the two ends' cuts do not meet)
        k.tube(mat, np.array(c, float) + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w * sq) * R, r, m, col, 1.0, cap=False)

    def chain(k, a, b, r=.055, thick=.016):
        a, b = np.array(a, float), np.array(b, float)
        d, L = unit(b - a), np.linalg.norm(b - a)
        u, w = frame(d)
        n = max(1, int(round(L / (r * 2.5))))
        t = TAU * np.arange(7) / 6
        for i in range(n):
            c, s = a + d * L * (i + .5) / n, (u if i % 2 else w)
            k.tube('ta_iron', c + np.cos(t)[:, None] * d * L / n * .66 + np.sin(t)[:, None] * s * r * .8, thick, 4, IRON, 1, cap=False)

    def iron(k, a, b, w, h=None, col=IRON):
        k.beam(a, b, w, h or w)
        q = k.f[-3:]
        del k.f[-3:]
        k.f += [('ta_iron', p, n, np.broadcast_to(np.asarray(col, float), p.shape), None) for _, p, n, c, _u in q]

    def stone(k, c, h, turn=0., col=1.0, ch=.04, tilt=(0, 0), mat='ta_slab', rough=.008):
        k.block(mat, c, h, turn, np.asarray(col, float) * k.rng.uniform(.93, 1.07), ch, tilt, rough)

    def flat(k, mat, poly, z, col=1.0, grid=None):
        """A shapely outline laid level at z."""
        from carve import _tri
        T = _tri(poly)
        P = np.concatenate([T, np.full(T.shape[:2] + (1,), z)], -1)
        N = np.zeros_like(P)
        N[..., 2] = 1
        k.f.append((mat, P, N, np.broadcast_to(np.asarray(col, float), P.shape).copy() if not callable(col) else col(P), None))

    def cut(k, poly, shape, top, deep, floor=None, mat='ta_slab', tone=1.0):
        """A slab's top with `shape` let into it: its walls, and `floor(P)` -> colours of what fills it, or the stone."""
        from carve import cut
        F = cut(poly, shape, deep)
        rim = poly.exterior.difference(shape.buffer(1e-6))              # (its edge, down to the stone it is laid on)
        for g in getattr(rim, 'geoms', [rim]):
            q = np.array(g.coords)
            for a, b in zip(q[:-1], q[1:]):
                e = b - a
                if np.hypot(*e) < 1e-6:
                    continue
                o = A(e[1], -e[0], 0) / np.hypot(*e)
                if poly.contains(__import__('shapely').Point(*((a + b) / 2 + o[:2] * .002))):
                    a, b, o = b, a, -o
                V = A([*a, top], [*b, top], [*b, top - .07], [*a, top - .07])
                P = V[np.array([[0, 2, 1], [0, 3, 2]])]
                n = np.cross(P[0, 1] - P[0, 0], P[0, 2] - P[0, 0])
                P = P if n @ o > 0 else P[:, ::-1]
                k.f.append((mat, P, np.tile(o, (2, 3, 1)), np.full(P.shape, .95 * tone), None))
        up = lambda T: np.stack([T[..., 0], T[..., 2], T[..., 1] + top], -1)
        for part, d in (('face', 1.0), ('wall', .62), ('floor', .4)):
            P = up(F[part])[:, ::-1]
            if not len(P):
                continue
            n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
            n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
            if part != 'wall' and np.median(n[:, 2]) < 0:
                P, n = P[:, ::-1], -n
            if part == 'wall':                                         # (a cut's walls look into the cut)
                import shapely
                q = P.mean(1) + n * .002
                bad = ~shapely.contains_xy(shape, q[:, 0], q[:, 1])
                P[bad], n[bad] = P[bad][:, ::-1], -n[bad]
                on = shapely.distance(poly.exterior, shapely.points(P.mean(1)[:, :2])) > 1e-4     # (open where the cut runs on into the next stone)
                P, n = P[on], n[on]
                if not len(P):
                    continue
            N = np.repeat(n[:, None], 3, 1)
            if part == 'floor' and floor is not None:
                k.f.append(('ta_glow', P + A(0, 0, deep * .35), N, floor(P), None))
            else:
                k.f.append((mat, P, N, np.full(P.shape, d * tone), None))

    def done(k, name, floor=0.0, h=.07, reach=(.12, .3, .7, 1.4)):
        glow, out = [], []
        touch(name, k.arms)
        for mat, p, N, c, uv in k.f:
            c = np.asarray(c, float)
            if mat == 'po_slab':
                mat = 'ta_slab'
            if mat == 'po_wood':
                c = c * k.char
            if mat == 'po_rope':
                c = c * HEMP
            if mat in STONE:                                              # (laid by the side it looks to, 4 m a picture)
                ax = np.abs(N.mean(1)).argmax(1)
                q = np.stack([np.where(ax == 0, 1, 0), np.where(ax == 2, 1, 2)], -1)
                uv = np.take_along_axis(p, np.repeat(q[:, None], 3, 1), 2) / 4.0
            (glow if mat == 'ta_glow' else out).append((mat, p, N, c, uv))
        k.f = out
        for mat, p, N, c, uv in glow:
            k.add(mat, p.reshape(-1, 3), N.reshape(-1, 3), np.asarray(c, float).reshape(-1, 3))
        super().done(name, floor=floor, h=h, reach=reach)
        if k.fires:
            json.dump(k.fires, open(f'p/{name}.fires.json', 'w'))
        k.f = []


def touch(name, arms, near=.012):
    """Tells which two of a piece's tools come within `near` m of one another."""
    from scipy.spatial import cKDTree
    g = np.array([(i, j, 6 - i - j) for i in range(7) for j in range(7 - i)]) / 6.0
    T = [cKDTree(np.einsum('kj,njd->nkd', g, p).reshape(-1, 3)) for _, p in arms]
    for i in range(len(T)):
        for j in range(i):
            d = T[i].query(T[j].data, distance_upper_bound=near)[0].min()
            if d < near:
                print('TOUCH', name, arms[j][0], j, arms[i][0], i, round(float(d), 4), flush=True)


def lava(P, seed=3, hot=.5, scale=1.6):
    """Colours of a lava's skin at P (n, 3, 3): bright where it runs, dark where it crusts."""
    q = P.reshape(-1, 3)
    v = noise(q[:, 0] * scale, q[:, 1] * scale, np.zeros(len(q)), seed) * .7 + noise(q[:, 0] * scale * 2.7, q[:, 1] * scale * 2.7, np.zeros(len(q)), seed + 1) * .4 + hot
    v = np.clip(v, 0, 1)
    c = np.stack([np.interp(v, [0, .25, .5, 1], [a[i] for a in (CRUST, DULL, WARM, HOT)]) for i in range(3)], -1)
    return c.reshape(P.shape)
