"""What everything in Le-Koro is made with: Po-Koro's props' kit (po/pk.py) laid on Le-Koro's one picture (le_paint.py), and the
shapes of its own: coiled gourds with doors and windows let into them, broad leaves, ivy, bark. Metres, z up, a deck's top at 0."""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../po'))
from pk import A, Kit, frame, unit  # noqa: E402
from le_paint import STRIPS  # noqa: E402

TAU = 2 * math.pi
az = lambda a: np.array([math.cos(a), math.sin(a), 0.0])                 # a compass of its own: 0 east, a quarter turn north
wrap = lambda a: (np.asarray(a, float) + math.pi) % TAU - math.pi
HEMP = np.array([1.16, 1.0, .74])                                         # (rope: golden, not grey)
AMBER, GLOW = np.array([1.0, .66, .30]), np.array([1.0, .80, .46])
STRAW, HONEY, BURNT, CLAY = (np.array(c) for c in ([1.10, 1.06, .98], [1.12, 1.02, .84], [1.10, .92, .72], [1.06, .78, .58]))


def sheet(strip, u, v, part=None):
    """Places on the picture: `u` 0..1 across a strip (or across its `part` = (which, of how many)), `v` in repeats along it."""
    a, b = STRIPS[strip]
    if part:
        w = (b - a) / part[1]
        a, b = a + w * part[0], a + w * (part[0] + 1)
    pad = 8 if strip == 'bark' else 1.5                                   # (what lies beside a strip never shows at its edge, however far off)
    return np.stack([(a + pad + np.asarray(u, float) * (b - a - 2 * pad)) / 1024, np.asarray(v, float)], -1)


class Le(Kit):
    MAPPED = ('le_trim',)

    def raw(k, v, f, uv, c=1.0, crease=40, mat='le_trim'):
        return k.put(mat, v, f, uv, c, crease)

    def rope(k, P, r=.03, n=5, sag=0.0, m=9, tone=1.0):
        P = np.asarray(P, float)
        if len(P) == 2:
            t = np.linspace(0, 1, m)[:, None]
            P = P[0] + (P[1] - P[0]) * t
            P[:, 2] -= sag * 4 * (t[:, 0] * (1 - t[:, 0]))
        k.tube('po_rope', P, r, n, np.asarray(tone, float) * HEMP, 100 * r, cap=True, seed=0)
        return P

    def coilpole(k, P, R, n=7, tone=STRAW, c=0, length=3.0):
        """A round of bound withies along P: a rim, a hoop, a ring handle."""
        P = np.asarray(P, float)
        at = len(k.f)
        k.tube('le_withe', P, R, n, tone, length, cap=True, seed=c)
        return at

    def winding(k, c, axis, r, turns=3, thick=.035, gap=1.6, tone=1.0, m=None):
        """Rope wound round something thick: its turns side by side, each a round of its own."""
        c, d = np.array(c, float), unit(np.array(axis, float))
        u, w = frame(d)
        m = m or int(np.clip(r * 9, 8, 26))
        a = TAU * np.arange(m + 1) / m
        ring = np.cos(a)[:, None] * u + np.sin(a)[:, None] * w
        h = thick * 1.02
        for t in range(turns):
            z = (t - (turns - 1) / 2) * 2 * h
            V = np.vstack([c + ring * (r + q) + d * (z + e) for q, e in ((-thick * .5, -h), (thick * 1.5, -h * .42), (thick * 1.5, h * .42), (-thick * .5, h))])
            i = np.arange(m)
            f = np.vstack([np.c_[j * (m + 1) + i, j * (m + 1) + i + 1, (j + 1) * (m + 1) + i + 1] for j in range(3)] + [np.c_[j * (m + 1) + i, (j + 1) * (m + 1) + i + 1, (j + 1) * (m + 1) + i] for j in range(3)])
            nn = np.cross(V[f[0, 1]] - V[f[0, 0]], V[f[0, 2]] - V[f[0, 0]])
            f = f if nn @ (V[f[0]].mean(0) - c) > 0 else f[:, ::-1]
            L = TAU * r / (100 * thick)
            U = sheet('rope', np.repeat([.0, .33, .66, 1.0], m + 1), np.tile(np.linspace(0, max(.25, round(L * 4) / 4), m + 1), 4) + t * .37)
            k.raw(V, f, U[f], np.repeat([.62, 1.0, 1.0, .62], m + 1)[:, None] * np.asarray(tone, float) * HEMP, 70)

    def lash(k, c, axis, r, turns=3, thick=.022):
        k.winding(c, axis, r, min(turns, 2), thick * 1.35, m=6)

    def log(k, a, b, r0, r1=None, bend=.02, n=8, tone=None, knots=1):
        """A pole as it grew, in no more pieces than its bow asks for."""
        a, b = np.array(a, float), np.array(b, float)
        r1, L = r1 or r0 * .82, np.linalg.norm(b - a)
        m = 2 if L < 1.6 or bend == 0 else int(np.clip(L / 1.6, 2, 7)) + 1
        t = np.linspace(0, 1, m)
        u, w = frame(b - a)
        p, q = k.rng.uniform(-1, 1), k.rng.uniform(-1, 1)
        P = a + (b - a) * t[:, None] + (np.sin(np.pi * t) * bend * L)[:, None] * (u * p + w * q)
        k.tube('po_wood', P, r0 + (r1 - r0) * t, min(n, 7), tone or k.rng.uniform(.86, 1.12), 1.5, .05, seed=k.rng.randrange(10 ** 6), uvr=1)
        return P

    def blade(k, base, d, L, W, droop=.5, up=.35, tone=1.0, segs=5, cup=.12, thick=True):
        """One broad leaf from its stalk at `base` out along `d`, rising by `up`, hanging over by `droop`."""
        base, d = np.array(base, float), unit(np.array(d, float))
        s = unit(np.cross(d, A(0, 0, 1)) if abs(d[2]) < .98 else A(1, 0, 0))
        t = np.linspace(0, 1, segs + 1)
        w = W / 2 * np.array([.10, .72, 1.0, .92, .62, .03]) if segs == 5 else W / 2 * np.sin(np.pi * np.clip(t * .93 + .05, 0, 1)) ** .8
        P = base + d * (L * t)[:, None] + A(0, 0, 1) * (L * (up * t - (up + droop) * t ** 2.1))[:, None]
        V, U = [], []
        for i in range(segs + 1):
            for x in (-1, 0, 1):
                V.append(P[i] + s * w[i] * x + A(0, 0, 1) * (cup * w[i] * abs(x)))
                U.append(sheet('leaf', .5 + x * .5 * min(1.0, w[i] / (W / 2) + .05), t[i] * L / 2.6))
        V, U, f = np.array(V), np.array(U), []
        for i in range(segs):
            for j in (0, 1):
                a, b, c, e = i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3
                f += [(a, b, c), (a, c, e)]
        f = np.array(f)
        n = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]).sum(0)
        f = f if n[2] >= 0 else f[:, ::-1]
        k.raw(V, f, U[f], tone, 70)
        if thick:
            g = f[:, ::-1]
            k.raw(V - A(0, 0, .012), g, U[g], np.asarray(tone) * .82, 70)

    def ivy(k, top, L, leaves, spread=.25, size=.42, seed=1, tone=1.0, sway=.25, stem=True):
        """A strand let down from `top`: its stem, its leaves turned every way."""
        r = np.random.default_rng(seed)
        t = np.linspace(0, 1, max(4, int(L / .8)))
        ph = r.uniform(0, 6.28, 2)
        P = np.array(top, float) + np.stack([sway * np.sin(t * 3 + ph[0]) * t, sway * np.sin(t * 2.3 + ph[1]) * t, -L * t], 1)
        if stem:
            k.tube('le_stem', P, .022, 3, 1.0, 1.0, cap=False, seed=0)
        for i in range(leaves):
            q = (i + r.uniform(.2, .8)) / leaves
            p = np.array([np.interp(q, t, P[:, c]) for c in range(3)])
            a = r.uniform(0, TAU)
            s = size * r.uniform(.7, 1.2) * (1 - .35 * q)
            k.blade(p, az(a) + A(0, 0, r.uniform(-.7, .1)), s, s * .72, droop=.35, up=.1, tone=np.asarray(tone) * r.uniform(.78, 1.12), segs=3)       # (seen from behind as well)

    def bark(k, P, R, n=14, tone=1.0, wob=.06, seed=1, turn=0.0, cap=True):
        """A limb or root in the giants' own bark, the picture mirrored round it so it never breaks."""
        P = np.asarray(P, float)
        m = len(P)
        R = np.broadcast_to(np.asarray(R, float), (m,)) if np.ndim(R) < 2 else np.asarray(R, float)
        T = np.gradient(P, axis=0)
        u, _ = frame(T[0])
        rr = np.random.default_rng(seed)
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        folds = max(2, 2 * int(round(TAU * float(np.mean(R)) / 2.6 / 2)))
        V, U = [], []
        a = TAU * np.arange(n + 1) / n
        off = rr.uniform(-1, 1, (m, n)) * wob
        off = np.c_[off, off[:, 0]]
        for i in range(m):
            t = unit(T[i])
            u = unit(u - t * (u @ t))
            w = np.cross(t, u)
            r = (R[i] if R.ndim == 2 else np.full(n + 1, R[i])) * (1 + off[i])
            V.append(P[i] + (np.cos(a + turn * L[i])[:, None] * u + np.sin(a + turn * L[i])[:, None] * w) * r[:, None])
            x = np.arange(n + 1) / n * folds
            U.append(sheet('bark', 1 - np.abs(x % 2 - 1), np.full(n + 1, L[i] / 5.0)))
        V, U = np.concatenate(V), np.concatenate(U)
        q = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(m - 1) for j in range(n)]
        f = np.array([t for a_, b, c, d in q for t in ((a_, b, c), (a_, c, d))])
        # (the seam's two columns are one place: shaded as one)
        k.raw(V, f, U[f], tone, 75)
        if cap:
            r = V[(m - 1) * (n + 1):(m - 1) * (n + 1) + n]
            c = r.mean(0)
            W = np.vstack([r, c])
            g = np.array([(j, (j + 1) % n, n) for j in range(n)])
            x = (W - c)
            uu, ww = frame(T[-1])
            q = float(np.linalg.norm(x, axis=1).max())
            k.raw(W, g, sheet('board', .5 + .48 * (x @ uu) / q, x @ ww / 4, (1, 4))[g], np.asarray(tone) * [1.0, .92, .8], 30)
        return V

    def done(k, name, floor=None, h=.07, reach=(.15, .45, 1.1, 2.4)):
        """Every part laid on the sheet, then shaded by what stands near it (pk.Kit.done)."""
        out, r = [], np.random.default_rng(7)
        for mat, p, N, c, uv in k.f:
            if mat in ('po_wood', 'po_rope', 'le_withe', 'le_straw', 'le_stem', 'le_plain'):
                strip, part, along = {'po_wood': ('board', (int(r.integers(4)), 4), .30), 'po_rope': ('rope', None, 1.0), 'le_withe': ('withe', (int(r.integers(3)), 6), 1.0), 'le_straw': ('withe', (3 + int(r.integers(3)), 6), 1.0),
                                      'le_stem': ('leaf', (0, 9), 1.0), 'le_plain': ('plain', None, 1.0)}[mat]
                if uv is None:                                            # (laid by the side it looks to)
                    ax = np.abs(N.mean(1)).argmax(1)
                    q = np.stack([np.where(ax == 0, 1, 0), np.where(ax == 2, 1, 2)], -1)
                    uv = np.take_along_axis(p, np.repeat(q[:, None], 3, 1), 2)
                u, v = uv[..., 0], uv[..., 1]
                u = u - np.floor(u.min(1, keepdims=True) + 1e-6)
                over = np.maximum(0, u.max(1, keepdims=True) - 1)
                u = np.clip(u - over, 0, 1)
                uv = sheet(strip, u, v * along, part)
                mat = 'le_trim'
            out.append((mat, p, N, c, uv))
        k.f = out
        glow = [q for q in k.f if q[0] == 'le_glow']
        k.f = [q for q in k.f if q[0] != 'le_glow']
        for mat, p, N, c, uv in glow:                                    # (its own light: no shade falls on it)
            k.add(mat, p.reshape(-1, 3), N.reshape(-1, 3), np.asarray(c, float).reshape(-1, 3))
        super().done(name, floor=floor, h=h, reach=reach)
        k.f = []

    def save(k, name):
        if name:
            super().save(name)

    def fold(k, o):
        """Another kit's finished parts (its own `done(None)` first) taken into this one."""
        for m, (p, n, c, u) in o.d.items():
            k.add(m, np.concatenate(p), np.concatenate(n), np.concatenate(c), np.concatenate(u) if u else None)


# ---------------------------------------------------------------------------------------------------------- the gourds
class Gourd:
    """A hut coiled of withies like a beehive: `r` its girth, `h` its height, leaning by `lean` (x, y) at its top."""
    def __init__(g, c, r, h, lean=(0, 0), tone=BURNT, seed=1, belly=.10, coil=.36, foot=.93, pale=0):
        g.c, g.r, g.h, g.lean, g.tone, g.seed, g.belly, g.coil, g.foot = np.array(c, float), r, h, np.array(lean, float), np.asarray(tone, float), seed, belly, coil, foot
        g.cuts, g.pale = [], pale
        q = np.random.default_rng(seed)
        g.ph = q.uniform(0, TAU, 3)

    def rad(g, t):
        t = np.clip(np.asarray(t, float), 0, 1)
        return g.r * (g.foot + (1 - g.foot + g.belly * .5) * np.sin(np.clip(t / .32, 0, 1) * np.pi / 2)) * np.maximum(1 - (np.maximum(t - .12, 0) / .88) ** 2.25, 0) ** .60 / (1 + g.belly * .25)

    def at(g, a, z, out=0.0):
        """A place on its skin: the way `a` from its middle, `z` up."""
        t = np.asarray(z, float) / g.h
        a = np.asarray(a, float)
        r = g.rad(t) * (1 + .020 * np.sin(2 * a + g.ph[0] + 2 * t) + .014 * np.sin(3 * a + g.ph[1] - 3 * t)) + out
        m = g.c[:2] + g.lean * (np.clip(t, 0, 1) ** 1.7)[..., None]
        return np.stack([m[..., 0] + np.cos(a) * r, m[..., 1] + np.sin(a) * r, g.c[2] + np.asarray(z, float) * np.ones_like(a)], -1)

    def out(g, a, z):
        """The way its skin looks there."""
        e = 1e-3
        x = g.at(a + e, z) - g.at(a - e, z)
        y = g.at(a, z + e * g.h) - g.at(a, z - e * g.h)
        return unit(np.cross(x, y))

    def hole(g, a, z, w, h, door=False, glow=1.0):
        g.cuts.append((a, z, w / 2, h / 2, door, glow))

    def ring(g, cut, n=18, k=1.0, out=0.0):
        """A hole's edge on the skin: round, or a door's: a round head on two straight sides, a little wider at the foot."""
        a, z, w, h, door, _ = cut
        if door:
            q = np.linspace(0, np.pi, n)
            head = min(h * .84, w)
            leg = h * 2 - head
            du = np.r_[w * 1.06, w * 1.03, np.cos(q) * w, -w * 1.03, -w * 1.06] * k
            dz = np.r_[-z, -z + leg * .5, -z + leg + np.sin(q) * head * k, -z + leg * .5, -z]
        else:
            q = np.linspace(-.5 * np.pi, 1.5 * np.pi, n, endpoint=False)
            du, dz = np.cos(q) * w * k, np.sin(q) * h * k
        r = np.maximum(g.rad(np.clip((z + dz) / g.h, 0, .97)), .3)
        return g.at(a + du / r, z + dz, out)

    def build(g, k, n=36, others=()):
        """Its skin, coil on coil, open where its doors and windows are; the parts of it inside a neighbour left out."""
        T = np.linspace(0, 1, 160)
        S = np.r_[0, np.cumsum(np.hypot(np.diff(g.rad(T)), np.diff(T * g.h)))]
        m = int(round(S[-1] / g.coil))
        rows, us, sl = [], [], []
        for i in range(m):
            for u, o in ((.0, -.05), (.5, .05)):
                t = float(np.interp((i + u) / m * S[-1], S, T))
                rows.append((t * g.h, o)); us.append(u); sl.append(i)
        rows.append((g.h * .9995, 0)); us.append(1.0); sl.append(m - 1)
        a = TAU * np.arange(n + 1) / n
        V = np.array([g.at(a, np.full(n + 1, z), o * min(1, float(g.rad(z / g.h)) / .5)) for z, o in rows])
        q = np.random.default_rng(g.seed + 50)
        shift = q.random(m)
        tn = 1 + q.uniform(-.09, .09, m)
        UV, C, P = [], [], []
        import shapely
        from shapely.geometry import Polygon, box
        holes, late = [], []
        for cut in g.cuts:                                                # (each hole's edge in turns of the angle and height)
            E = g.ring(cut)
            m_ = g.c[:2] + g.lean * (np.clip(E[:, 2:] - g.c[2], 0, None) / g.h) ** 1.7
            holes.append(Polygon(np.c_[cut[0] + wrap(np.arctan2(E[:, 1] - m_[:, 1], E[:, 0] - m_[:, 0]) - cut[0]), E[:, 2] - g.c[2]]).buffer(0))
        cell = lambda a0, a1, z0, z1: [box(a0 + s_, z0, a1 + s_, z1) for s_ in (-TAU, 0, TAU)]
        for i in range(len(rows) - 1):
            c = sl[i]
            u0, u1 = us[i], us[i + 1] if sl[i + 1] == c else 1.0
            zc = (rows[i][0] + rows[i + 1][0]) / 2
            ac = (a[:-1] + a[1:]) / 2
            keep = np.ones(n, bool)
            for hole in holes:
                touch = [j for j in np.flatnonzero(keep) if any(hole.intersects(q_) for q_ in cell(a[j], a[j + 1], rows[i][0], rows[i + 1][0]))]
                for j in touch:
                    keep[j] = False
                    late.append((i, j))
            mid = g.at(ac, np.full(n, zc))
            for o in others:
                d = mid[:, :2] - (o.c[:2] + o.lean * np.clip((zc + g.c[2] - o.c[2]) / o.h, 0, 1) ** 1.7)
                keep &= np.linalg.norm(d, axis=1) > float(o.rad((zc + g.c[2] - o.c[2]) / o.h)) - .30 if 0 <= (zc + g.c[2] - o.c[2]) / o.h < .96 else True
            j = np.flatnonzero(keep)
            if not len(j):
                continue
            p00, p01, p10, p11 = V[i][j], V[i][j + 1], V[i + 1][j], V[i + 1][j + 1]
            per = g.r * TAU / 3.0
            va, vb = shift[c] + j / n * round(per), shift[c] + (j + 1) / n * round(per)
            s = lambda u, v: sheet('withe', np.full(len(j), u), v, (c % 3 + 3 * g.pale, 6))
            P.append(np.stack([p00, p01, p11, p00, p11, p10], 1).reshape(-1, 3, 3))
            UV.append(np.stack([s(u0, va), s(u0, vb), s(u1, vb), s(u0, va), s(u1, vb), s(u1, va)], 1).reshape(-1, 3, 2))
            lo, hi = (.62, 1.0) if us[i] == 0 else (1.0, .62)
            C.append(np.concatenate([np.array([lo, lo, hi]).reshape(1, 3, 1), np.array([lo, hi, hi]).reshape(1, 3, 1)]).repeat([len(j)] * 2, 0).reshape(2, len(j), 3, 1).transpose(1, 0, 2, 3).reshape(-1, 3, 1) * g.tone * tn[c])
        whole = shapely.union_all(holes) if holes else None
        for i, j in dict.fromkeys(late):                                  # what is left of the squares the edges cross
            z0, z1, c = rows[i][0], rows[i + 1][0], sl[i]
            u0, u1 = us[i], us[i + 1] if sl[i + 1] == c else 1.0
            round_ = round(g.r * TAU / 3.0)
            for s_ in (-TAU, 0, TAU):
                q_ = box(a[j] + s_, z0, a[j + 1] + s_, z1)
                if not whole.intersects(q_):
                    continue
                left = q_.difference(whole)
                for t in getattr(shapely.constrained_delaunay_triangles(left) if hasattr(shapely, 'constrained_delaunay_triangles') else shapely.delaunay_triangles(left), 'geoms', []):
                    if not left.buffer(1e-6).contains(t.representative_point()):
                        continue
                    e = np.array(t.exterior.coords)[:3]
                    if (e[1][0] - e[0][0]) * (e[2][1] - e[0][1]) - (e[1][1] - e[0][1]) * (e[2][0] - e[0][0]) < 0:
                        e = e[::-1]
                    x, y = (e[:, 0] - s_ - a[j]) / (a[j + 1] - a[j]), (e[:, 1] - z0) / (z1 - z0)
                    P.append((V[i][j] * ((1 - x) * (1 - y))[:, None] + V[i][j + 1] * (x * (1 - y))[:, None] + V[i + 1][j] * ((1 - x) * y)[:, None] + V[i + 1][j + 1] * (x * y)[:, None])[None])
                    UV.append(sheet('withe', u0 + (u1 - u0) * y, shift[c] + (j + x) / n * round_, (c % 3 + 3 * g.pale, 6))[None])
                    C.append(np.broadcast_to(g.tone * tn[c] * (.62 + .38 * (np.full(3, us[i]) if us[i] else y))[:, None], (3, 3))[None])
        P, UV, C = np.concatenate(P), np.concatenate(UV), np.concatenate(C)
        V, inv = np.unique(np.round(P.reshape(-1, 3), 4), axis=0, return_inverse=True)
        k.raw(V, inv.reshape(-1, 3), UV, C, 60)
        # its top: a tuft bound where the last coil closes
        top = g.at(0.0, g.h * .985)
        top[:2] = g.c[:2] + g.lean
        k.winding(top + A(0, 0, .06), (0, 0, 1), .14, 2, .05)
        for i in range(6):
            k.blade(top + A(0, 0, .05), az(TAU * i / 6 + g.ph[0]) + A(0, 0, 1.2), .75, .20, droop=.5, up=.2, tone=A(1.5, 1.05, .6) * .9, segs=3)
        for cut in g.cuts:
            g.opening(k, cut)

    def opening(g, k, cut):
        """A hole's hoop of bound withies, the thickness of the wall within it, the lamp's light behind."""
        a, z, w, h, door, glow = cut
        E = g.ring(cut, 16 if door else 18)
        d = az(a)
        thick = .15 if door else .10
        O = g.ring(cut, 16 if door else 18, 1.05, .03)
        P = O if door else np.vstack([O, O[:1]])
        at = len(k.f)
        k.tube('le_straw', P, thick, 7, STRAW * .96, 3.0, cap=True, seed=0)
        for j in ((1, 6, 12, len(P) - 3) if door else (2, 8, 13)):
            i = min(j, len(P) - 2)
            k.lash(P[i], P[i + 1] - P[i - 1], thick * 1.02, 3, .028)
        deep = .95 if door else .42
        I = E - d * deep * np.array([1, 1, 0])
        I = I + (E.mean(0) - E) * .06 * [1, 1, 0 if door else 1]
        n = len(E)
        seg = range(n - 1) if door else range(n)
        V = np.vstack([E, I])
        f = np.array([t for i in seg for j in ((i + 1) % n,) for t in ((i, n + i, n + j), (i, n + j, j))])
        m = V[f].mean(1) - (E.mean(0) - d * deep / 2)
        nn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
        flip = np.einsum('ij,ij->i', nn * [1, 1, 1], m) > 0
        f[flip] = f[flip][:, ::-1]
        lit_ = np.vstack([np.tile(g.tone * .75, (n, 1)), np.tile(AMBER * 1.5, (n, 1))])
        k.raw(V, f, sheet('withe', (V[f][:, :, 2] * 1.1) % .9, V[f][:, :, 0] * .3 + V[f][:, :, 1] * .3, (2, 6)), lit_, 50)
        c = I.mean(0)
        W = np.vstack([I, c])
        fan = np.array([(i, (i + 1) % n, n) for i in range(n)])
        nn = np.cross(W[fan[:, 1]] - W[fan[:, 0]], W[fan[:, 2]] - W[fan[:, 0]]).sum(0)
        fan = fan if nn @ d > 0 else fan[:, ::-1]
        col = np.vstack([np.tile(AMBER * .80 * glow, (n, 1)), GLOW * .95 * glow])
        k.put('le_glow', W, fan, None, col, 60)
        if door:                                                          # the sill: one worn half log
            q = d * .10
            k.log(E[0] + q - A(0, 0, .02), E[-1] + q - A(0, 0, .02), .11, .10, .01, 8, 1.0)


def hut(k, gs, n=26):
    """Gourds grown together: each keeps the part of its skin that no other covers."""
    for g in gs:
        g.build(k, n if g.r > 2.2 else max(16, n - 8), [o for o in gs if o is not g])
