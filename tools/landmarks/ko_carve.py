"""Shapes cut out of one mass of ice and snow (ko_city.py, ko_ice.py's neighbours): nothing here is laid of blocks. A `block` is a
solid of flat sides that lean and swell, its arrises worn round; an opening is cut through a side and has the depth of the cut;
`cap` the eight-sided top 2001 gave every roof; `skirt` the snow that lies against a foot, so that a wall comes up out of the ground."""
import math

import numpy as np
from mathutils import Vector, noise
from mathutils.geometry import delaunay_2d_cdt

V = Vector
HEAD, MIDDLE, FOOT = np.array([1.05, 1.07, 1.08]), np.array([0.88, 0.99, 1.04]), np.array([0.44, 0.70, 0.81])   # packed snow above, clear blue ice toward the ground


def ss(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def n3(x, y, z, k=1.0):
    return noise.noise(V((x * k, y * k, z * k)))


def ngon(c, r, n, turn=0.0, sy=1.0):
    return [(c[0] + r * math.cos(turn + 2 * math.pi * i / n), c[1] + r * sy * math.sin(turn + 2 * math.pi * i / n)) for i in range(n)]


def cut_rect(hx, hy, cut, c=(0.0, 0.0)):
    """A rectangle with its corners cut off, counter-clockwise from the south-east corner's south end. Sides: 0 SE, 1 E, 2 NE, 3 N, 4 NW, 5 W, 6 SW, 7 S."""
    p = [(hx - cut, -hy), (hx, -hy + cut), (hx, hy - cut), (hx - cut, hy), (-hx + cut, hy), (-hx, hy - cut), (-hx, -hy + cut), (-hx + cut, -hy)]
    return [(c[0] + x, c[1] + y) for x, y in p]


def grow(P, d):
    """A convex outline with every side moved out by d."""
    n = len(P)
    L = []
    for a, b in zip(P, P[1:] + P[:1]):
        t = V((b[0] - a[0], b[1] - a[1])).normalized()
        L.append((V(a[:2]) + V((t.y, -t.x)) * d, t))
    out = []
    for i in range(n):
        (p, t), (q, u) = L[i - 1], L[i]
        k = t.x * u.y - t.y * u.x
        w = q - p
        s = (w.x * u.y - w.y * u.x) / k if abs(k) > 1e-6 else 0.0
        out.append((p.x + t.x * s, p.y + t.y * s))
    return out


def paint(z0, h, seed=0.0, blue=1.0, side=0.16):
    """The colour of a cut face: white where snow is packed, running to clear blue at the foot; each side a little lighter toward one end."""
    def f(p, n, u=0.5):
        t = (p.z - z0) / h + 0.17 * n3(p.x + seed, p.y, p.z, 0.33) + 0.06 * n3(p.x, p.y + seed, p.z, 1.1)
        t += side * (u - 0.5) * (1 if n.x + 0.6 * n.y > 0 else -1)
        t = 1 - (1 - min(1, max(0, t))) * blue
        c = FOOT + (MIDDLE - FOOT) * ss(0.0, 0.42, t) + (HEAD - MIDDLE) * ss(0.36, 0.95, t)
        return tuple(c)
    return f


def flat_tone(c):
    return lambda p, n, u=0.5: c if isinstance(c, tuple) else (c, c, c)


# ------------------------------------------------------------------------------------------------ one side, with what is cut in it
class Hole:
    """An opening in a side: its outline [(x, z)] about its own middle or foot, where it is, how deep it goes. `back`: the material
    that closes it (None: it goes through); `lip`: a thin worn edge of white round it; `floor`: its lowest edge runs to the ground."""

    def __init__(q, outline, x=0.0, z=0.0, deep=0.55, back='ko_void', lip=0.13, floor=False, inner=(0.20, 0.36, 0.44), tris=None, edge=(0.80, 0.98, 1.06), back_tone=1.0, splay=0.0, small=False):
        q.o = [(a + x, b + z) for a, b in outline]
        q.small = small                                               # (one of many, cut plainly)
        q.x, q.z, q.deep, q.back, q.lip, q.floor, q.inner, q.edge, q.back_tone, q.splay = x, z, deep, back, lip, floor, inner, edge, back_tone, splay
        q.tris = tris and [tuple((a + x, b + z) for a, b in t) for t in tris]

    def has(q, x, z):
        if q.tris:
            for (ax, ay), (bx, by), (cx, cy) in q.tris:
                d1, d2, d3 = (x - bx) * (ay - by) - (ax - bx) * (z - by), (x - cx) * (by - cy) - (bx - cx) * (z - cy), (x - ax) * (cy - ay) - (cx - ax) * (z - ay)
                if not ((d1 < 0 or d2 < 0 or d3 < 0) and (d1 > 0 or d2 > 0 or d3 > 0)):
                    return True
            return False
        k = False
        for (ax, ay), (bx, by) in zip(q.o, q.o[1:] + q.o[:1]):
            if (ay > z) != (by > z) and x < (bx - ax) * (z - ay) / (by - ay) + ax:
                k = not k
        return k


def arch(w, h, n=8, point=0.0):
    r = w / 2
    return [(-r, 0.0)] + [(-r * math.cos(math.pi * i / n), h - r + r * math.sin(math.pi * i / n) * (1 + point * math.sin(math.pi * i / n) ** 4)) for i in range(n + 1)] + [(r, 0.0)]


def pointed(w, h, n=8):
    """A pointed arch, tall: two arcs that lean together (the Sanctum's great door from within)."""
    r = w / 2
    k = h * 0.42
    up = [(-r * math.cos(math.pi / 2 * i / n) ** 0.9, k + (h - k) * math.sin(math.pi / 2 * i / n)) for i in range(n + 1)]
    return [(-r, 0.0)] + up + [(-x, z) for x, z in up[::-1][1:]] + [(r, 0.0)]


def oval(w, h, n=14):
    return [(w / 2 * math.cos(2 * math.pi * i / n), h / 2 * math.sin(2 * math.pi * i / n)) for i in range(n)]


def slit(w, h, n=6):
    r = w / 2
    a = [(-r * math.cos(math.pi * i / n), h / 2 - r + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    return a + [(-x, -z) for x, z in a]


def panel(m, mat, S, left, right, rows, holes, tone, cell, normal):
    """A side over (x along, t up): S(x, t) its places, `left` and `right` its ends at each of `rows`; holes cut out of it."""
    zs = list(rows)
    lx, rx = lambda t: float(np.interp(t, zs, left)), lambda t: float(np.interp(t, zs, right))
    pts, edges, idx = [], [], {}

    def at(x, z):
        k = (round(x, 4), round(z, 4))
        if k not in idx:
            idx[k] = len(pts)
            pts.append(V(k))
        return idx[k]
    ring = [at(right[i], z) for i, z in enumerate(zs)]
    ring = [at(left[i], z) for i, z in enumerate(zs)][::-1] + []  # (left side down)
    lo, hi = zs[0], zs[-1]
    n = max(1, round((right[0] - left[0]) / cell))
    m_ = max(1, round((right[-1] - left[-1]) / cell))
    bottom = [at(left[0] + (right[0] - left[0]) * i / n, lo) for i in range(n + 1)]
    top = [at(left[-1] + (right[-1] - left[-1]) * i / m_, hi) for i in range(m_ + 1)]
    R_ = [at(right[i], z) for i, z in enumerate(zs)]
    L_ = [at(left[i], z) for i, z in enumerate(zs)]
    for chain in (bottom, top, R_, L_):
        edges += [(a, b) for a, b in zip(chain, chain[1:]) if a != b]
    for h in holes:
        if h.tris:
            for t in h.tris:
                k = [at(*p) for p in t]
                edges += [(k[0], k[1]), (k[1], k[2]), (k[2], k[0])]
        else:
            o = [(x, max(z, lo)) for x, z in h.o]
            k = [at(*p) for p in o]
            edges += [(a, b) for a, b in zip(k, k[1:] + k[:1]) if a != b]
    if m.lod == 0:                                                    # (points close round every cut: its own shade stays by it)
        for h in holes:
            if h.tris or h.small:
                continue
            cw = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(h.o, h.o[1:] + h.o[:1])) > 0 else -1
            for g in (0.24, 0.55):
                for i in range(0, len(h.o), 1 if g < .3 or len(h.o) < 12 else 2):
                    a, b, c = h.o[i - 1], h.o[i], h.o[(i + 1) % len(h.o)]
                    t = V((c[0] - a[0], c[1] - a[1]))
                    if t.length < 1e-6:
                        continue
                    t.normalize()
                    x, z = b[0] + t.y * cw * g, b[1] - t.x * cw * g
                    if lo + 0.08 < z < hi - 0.08 and lx(z) + 0.08 < x < rx(z) - 0.08 and not any(k.has(x, z) for k in holes):
                        at(x, z)
    for i in range(1, len(zs)):                                       # points within, about a cell apart
        k = max(1, round((zs[i] - zs[i - 1]) / cell))
        for j in range(1 if i == 1 else 0, k + (0 if i == len(zs) - 1 else 0)):
            z = zs[i - 1] + (zs[i] - zs[i - 1]) * j / k
            if z >= hi - 1e-6 or z <= lo + 1e-6:
                continue
            a, b = lx(z), rx(z)
            c = max(1, round((b - a) / cell))
            for q in range(1, c):
                x = a + (b - a) * (q + (0.5 if j % 2 else 0.0) * (0 if c < 3 else 1)) / c
                if x < b - cell * 0.3 and not any(min(math.hypot(x - ox, z - oz) for ox, oz in h.o) < cell * 0.35 for h in holes if not h.tris):
                    at(x, z)
    if len(pts) < 3:
        return
    co, ed, fa, ov, oe, of = delaunay_2d_cdt(pts, edges, [], 0, 1e-5)
    # (what lies outside the trapezoid, and what is cut away)
    keep, gone = [], {}
    for f in fa:
        cx, cz = sum(co[i].x for i in f) / 3, sum(co[i].y for i in f) / 3
        if cz < lo or cz > hi or cx < lx(cz) - 1e-5 or cx > rx(cz) + 1e-5:
            continue
        w = next((k for k, h in enumerate(holes) if h.has(cx, cz)), None)
        if w is None:
            keep.append(f)
        else:
            gone.setdefault(w, []).append(f)
    P3 = {}

    def p3(i):
        if i not in P3:
            x, z = co[i].x, co[i].y
            p, nn = S(x, z), normal(x, z)
            w = max(1e-6, rx(z) - lx(z))
            P3[i] = (p, nn, tone(p, nn, (x - lx(z)) / w))
        return P3[i]
    s = 1
    for f in keep:                                                    # x runs to the right of one who faces the side: counter-clockwise from outside
        q = [p3(i) for i in f]
        if (q[1][0] - q[0][0]).cross(q[2][0] - q[0][0]).dot(q[0][1]) < 0:
            q = q[::-1]
        m.poly(mat, [a for a, _, _ in q], None, [c for _, _, c in q], [b for _, b, _ in q])
    border = {}
    for f in keep:
        for a, b in zip(f, f[1:] + f[:1]):
            border[(a, b)] = True
    for w, fs in gone.items():
        h = holes[w]
        own = {(a, b) for f in fs for a, b in zip(f, f[1:] + f[:1])}
        rim = [(a, b) for a, b in own if (b, a) not in own]
        inw = lambda i, d: p3(i)[0] - V((p3(i)[1].x, p3(i)[1].y, 0)).normalized() * d if not h.splay else p3(i)[0] - V((p3(i)[1].x, p3(i)[1].y, 0)).normalized() * d
        steps = [0.0, h.deep * 0.35, h.deep] if m.lod == 0 and not h.tris and not h.small else [0.0, h.deep]
        col = lambda d: tuple(np.array(h.edge) + (np.array(h.inner) - np.array(h.edge)) * (d / h.deep) ** 0.8)
        for a, b in rim:
            if abs(co[a].y - lo) < 1e-4 and abs(co[b].y - lo) < 1e-4:  # (its threshold: the floor's)
                continue
            for d0, d1 in zip(steps, steps[1:]):
                q = [inw(a, d0), inw(b, d0), inw(b, d1), inw(a, d1)]
                mid = V((h.x, 0))
                fn = (q[1] - q[0]).cross(q[3] - q[0])
                e = co[b] - co[a]
                inward2 = V((-e.y, e.x))                              # (the hole's own triangles lie to the left of its rim)
                k0 = p3(a)[0]
                probe = S(co[a].x + inward2.x * 1e-3, co[a].y + inward2.y * 1e-3) - k0
                if fn.dot(probe) < 0:
                    q = q[::-1]
                    c = [col(d1), col(d1), col(d0), col(d0)]
                else:
                    c = [col(d0), col(d0), col(d1), col(d1)]
                m.poly('ko_carved', q, None, c)
        if h.back:
            for f in fs:
                q = [inw(i, h.deep) for i in f]
                if (q[1] - q[0]).cross(q[2] - q[0]).dot(p3(f[0])[1]) < 0:
                    q = q[::-1]
                m.poly(h.back, q, None, h.back_tone)
        if h.lip and m.lod < 2 and not h.tris:
            lip(m, S, normal, h, lo)


def lip(m, S, normal, h, lo):
    """The thin white edge worn round a cut."""
    o = [(x, max(z, lo)) for x, z in h.o]
    if h.floor:
        chain, closed = o, False
    else:
        chain, closed = o + o[:1], True
    w = h.lip
    ccw = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(o, o[1:] + o[:1])) > 0
    prof = [(-0.015, 0.0), (-0.02, w * 0.42), (w * 0.35, w * 0.60), (w * 0.85, w * 0.36), (w * 1.15, -0.03)] if m.lod == 0 else [(-0.01, 0.0), (w * 0.4, w * 0.6), (w * 1.1, -0.03)]
    G = []
    n = len(chain)
    for i, (x, z) in enumerate(chain):
        a = chain[i - 1] if i else (chain[-2] if closed else chain[0])
        b = chain[i + 1] if i < n - 1 else (chain[1] if closed else chain[-1])
        t = V((b[0] - a[0], b[1] - a[1]))
        t = t.normalized() if t.length > 1e-9 else V((0, 1))
        out = V((t.y, -t.x)) * (1 if ccw else -1)
        if not closed and i in (0, n - 1):
            out = V((-1 if x < h.x else 1, 0))
        row = []
        for d, up in prof:
            px, pz = x + out.x * d, max(lo, z + out.y * d)
            q, nn = S(px, pz), normal(px, pz)
            row.append(tuple(q + nn * up))
        G.append(row)
    G = np.array(G).transpose(1, 0, 2)
    import ko_city as K
    K.sheet(m, 'ko_snow', G, crease=80, tone=1.04, flip=ccw)


# ------------------------------------------------------------------------------------------------ the solids
def block(m, rings, holes=None, tone=None, mat='ko_carved', wear=0.22, cell=1.1, skip=(), top=None, round_=None, open_sides=()):
    """A solid through `rings`, each [(x, y, z)] of the same convex number of corners, from its foot up. Its arrises are worn round over
    `wear` m; holes {side: [Hole]} have x from the side's middle, seen from outside to the right, and z up along it (from rings[0]).
    `top`: closes it with a flat face."""
    holes = holes or {}
    tone = tone or paint(rings[0][0][2], rings[-1][0][2] - rings[0][0][2])
    rings = [[V(p) for p in r] for r in rings]
    n = len(rings[0])
    cell = [cell, cell * 2.6, 99][m.lod]
    w = [wear, 0.0, 0.0][m.lod]
    sides = []
    for i in range(n):
        a, b = [r[i] for r in rings], [r[(i + 1) % n] for r in rings]
        mid = [(p + q) / 2 for p, q in zip(a, b)]
        d = (b[len(b) // 2] - a[len(a) // 2])
        d = V((d.x, d.y, 0)).normalized()
        ts = [0.0]
        for p, q in zip(mid, mid[1:]):
            ts.append(ts[-1] + max(1e-4, (q - p).length))
        half = [max(0.02, abs((q - p).dot(d)) / 2) for p, q in zip(a, b)]
        bn = []
        for k in range(len(mid) - 1):
            v = mid[k + 1] - mid[k]
            nn = d.cross(v)
            bn.append(nn.normalized() if nn.length > 1e-9 else V((d.y, -d.x, 0)))
        ln = [ts[k + 1] - ts[k] for k in range(len(ts) - 1)]
        rn = [bn[0]] + [(bn[k - 1] * ln[k - 1] + bn[k] * ln[k]).normalized() for k in range(1, len(bn))] + [bn[-1]]
        sides.append(dict(mid=mid, d=d, ts=ts, half=half, rn=rn, a=a, b=b))

    def funcs(s):
        ts = s['ts']

        def S(x, t):
            k = min(len(ts) - 2, max(0, int(np.searchsorted(ts, t, 'right')) - 1))
            q = (t - ts[k]) / (ts[k + 1] - ts[k])
            return s['mid'][k].lerp(s['mid'][k + 1], q) + s['d'] * x

        def N(x, t):
            k = min(len(ts) - 2, max(0, int(np.searchsorted(ts, t, 'right')) - 1))
            q = min(1.0, max(0.0, (t - ts[k]) / (ts[k + 1] - ts[k])))
            return s['rn'][k].lerp(s['rn'][k + 1], q).normalized()
        return S, N
    for i, s in enumerate(sides):
        if i in skip:
            continue
        S, N = funcs(s)
        s['S'], s['N'] = S, N
        s['w'] = [min(w, h * 0.45) for h in s['half']]
        panel(m, mat, S, [-(h - q) for h, q in zip(s['half'], s['w'])], [h - q for h, q in zip(s['half'], s['w'])], s['ts'], holes.get(i, []), tone, cell, N)
    if w:
        for i in range(n):                                            # the worn arrises
            s, u = sides[i], sides[(i + 1) % n]
            if i in skip or (i + 1) % n in skip:
                continue
            prev = None
            for k in range(len(rings)):
                p0 = s['mid'][k] + s['d'] * (s['half'][k] - s['w'][k])
                p2 = u['mid'][k] - u['d'] * (u['half'][k] - u['w'][k])
                c = rings[k][(i + 1) % n]
                pm = (p0 + p2) * 0.25 + c * 0.5
                nm = (s['rn'][k] + u['rn'][k]).normalized()
                row = [(p0, s['rn'][k]), (pm, nm), (p2, u['rn'][k])]
                row = [(p, q, tuple(v * 1.07 for v in tone(p, q, 1.0 if j < 2 else 0.0))) for j, (p, q) in enumerate(row)]
                if prev:
                    for j in range(2):
                        q = [prev[j], prev[j + 1], row[j + 1], row[j]]
                        if (q[1][0] - q[0][0]).cross(q[3][0] - q[0][0]).length > 1e-9 or (q[2][0] - q[1][0]).cross(q[3][0] - q[1][0]).length > 1e-9:
                            m.poly(mat, [a for a, _, _ in q], None, [c_ for _, _, c_ in q], [b for _, b, _ in q])
                prev = row
    if top:
        r = []
        for i in range(n):
            s, u = sides[i - 1], sides[i]
            k = len(rings) - 1
            if w:
                r += [s['mid'][k] + s['d'] * (s['half'][k] - s['w'][k]), (s['mid'][k] + s['d'] * (s['half'][k] - s['w'][k]) + u['mid'][k] - u['d'] * (u['half'][k] - u['w'][k])) * 0.25 + rings[k][i] * 0.5]
            r.append(u['mid'][k] - u['d'] * (u['half'][k] - u['w'][k]) if w else rings[k][i])
        c = sum(r, V((0, 0, 0))) / len(r)
        for a, b in zip(r, r[1:] + r[:1]):
            m.poly(top, [a, b, c], None, 1.05)
    return sides


def at_z(P, z):
    return [(x, y, z) for x, y in P]


def walls(P, z0, h, lean=0.5, foot=0.5, deep=0.9, n=6):
    """The rings of a wall over the outline P (its place at breast height): swelling to its foot, leaning in."""
    r = [at_z(grow(P, foot + 0.25), z0 - deep), ]
    for i in range(n + 1):
        t = i / n * 0.42
        r.append(at_z(grow(P, foot * (1 - i / n) ** 2.2 - lean * (t - 0.18)), z0 + h * t))
    r.append(at_z(grow(P, -lean * (1 - 0.18)), z0 + h))
    return r


def cap(m, P, z, h, over=0.38, drop=0.34, inset=0.40, thick=0.30, holes=None, seed=0.0, mat='ko_snow', cell=1.2, wear=0.16, flat=0.16):
    """The top of 2001's houses: eight planes that slope up from an overhanging edge to a small flat eight-sided crown. P its wall's outline
    at the head; `inset`: how far in the crown stands (m, or a part of the half width under 1)."""
    xs, ys = [p[0] for p in P], [p[1] for p in P]
    half = min(max(xs) - min(xs), max(ys) - min(ys)) / 2
    d = inset * half if inset < 1 else inset
    hc = h * (1 - flat)
    # under it and its edge: pale blue ice
    ice = lambda p, n, u=0.5: tuple(np.array([0.74, 0.92, 1.0]) * (1.0 + 0.05 * n3(p.x + seed, p.y, p.z, 0.8)))
    e = 0.07
    block(m, [at_z(grow(P, -0.12), z - 0.02), at_z(grow(P, over * 0.55), z - drop * 0.75), at_z(grow(P, over - e), z - drop), at_z(grow(P, over), z - drop + e), at_z(grow(P, over + 0.02), z - drop + thick - e)],
          None, ice, 'ko_carved', wear, cell)

    def snow(p, n, u=0.5):
        t = (p.z - z) / h
        g = 0.90 + 0.13 * ss(-0.1, 0.9, t) + 0.05 * (u - 0.5) + 0.03 * n3(p.x + seed, p.y, p.z, 0.5)
        return (g * 0.985, g * 1.0, g * 1.01)
    ln = lambda k: grow(P, (over + 0.02) * (1 - k) - d * k)
    rows = [(0.0, z - drop + thick - e), (0.02, z - drop + thick + 0.02)] + [(k, z - drop + thick + 0.02 + (hc + drop - thick) * (k ** 0.94)) for k in ((0.35, 0.68, 0.96) if m.lod < 2 else (0.96,))]
    k1, z1 = rows[-1]
    rows.append((1.0, z1 + (z + hc - z1) * 0.55 + 0.02))
    rings = [at_z(ln(k), zz) for k, zz in rows]
    block(m, rings, holes, snow, mat, wear, cell)
    # the crown: snow lying a little domed
    C = ln(1.0)
    cx, cy = sum(p[0] for p in C) / len(C), sum(p[1] for p in C) / len(C)
    zt = rows[-1][1]
    sc = lambda k, zz: [(cx + (x - cx) * k, cy + (y - cy) * k, zz) for x, y in C]
    block(m, [sc(1.0, zt), sc(0.90, zt + h * flat * 0.55), sc(0.55, zt + h * flat * 0.95), sc(0.05, zt + h * flat * 1.05)], None, snow, mat, wear, cell * 1.6)
    return zt + h * flat


def skirt(m, P, z, seed=0.0, w=1.5, h=0.9, clear=(), lo=0.45, foot=0.5):
    """Snow lying against a foot all round the outline P: high here, low there, running out flat over the ground; none before a door:
    `clear` [(x, y, r)]."""
    if m.lod == 2:
        return
    P0, P1 = grow(P, 0.0), grow(P, 1.0)
    A, D = [], []
    step = [0.75, 1.6][m.lod]
    n = len(P0)
    for i in range(n):
        a, b, a1, b1 = V(P0[i]), V(P0[(i + 1) % n]), V(P1[i]), V(P1[(i + 1) % n])
        k = max(1, round((b - a).length / step))
        for j in range(k):
            p, q = a.lerp(b, j / k), a1.lerp(b1, j / k)
            A.append(p)
            D.append((q - p).normalized())
    k = len(A)
    D = [(D[i - 1] + D[i] * 2 + D[(i + 1) % k]).normalized() for i in range(k)]
    G = [[], [], [], [], [], []]
    for p, d in zip(A, D):
        g = 0.62 + 0.62 * n3(p.x + seed, p.y - seed, 0.0, 0.30) + 0.34 * n3(p.x, p.y, seed, 0.9)
        g = min(1.25, max(lo * 0.45, g))
        for x, y, r in clear:
            g *= ss(r * 0.75, r * 1.7, math.hypot(p.x - x, p.y - y)) * 0.97 + 0.03
        ww, hh = foot + w * (0.45 + 0.75 * g), h * g
        for row, (u, v) in zip(G, ((-0.35, 1.0), (0.10, 0.80), (0.28, 0.44), (0.50, 0.18), (0.74, 0.05), (1.0, -0.03))):
            q = p + d * (foot * 0.55 * (1 - u) * (1 - v) + ww * max(u, -0.35))
            row.append((q.x, q.y, z + hh * v + (0.0 if v > 0 else -0.01)))
    G = np.array(G)
    G[-1][:, 2] = z - 0.04
    import ko_city as K
    K.sheet(m, 'ko_snow', G[::-1], around=True, crease=89, tone=1.0)


def blade(m, c, d, w, t, h, rng, holes=None, lean=(0.0, 0.0), slant=0.12, z0=-3.0, n=6, tone=None, taper=0.80, seed=0.0, blue=1.0, cell=2.6, wear=0.16):
    """A blade of ice standing in the ground: long along d, thin across, its top one slanting break."""
    d = V((d[0], d[1])).normalized()
    o = V((d.y, -d.x))
    if n == 6:
        q = [(-1, -0.55 + rng.uniform(-.2, .2)), (-0.62 + rng.uniform(-.15, .1), -1), (0.62 + rng.uniform(-.1, .15), -1), (1, -0.5 + rng.uniform(-.2, .2)), (0.70, 1), (-0.70, 1)]
    else:
        q = [(-1, -0.6), (0.1 + rng.uniform(-.5, .5), -1), (1, -0.5), (0.8, 1), (-0.8, 1)]
    # (o is out of the front: q's y -1 is the front)
    ring = lambda k, z, s=0.0: [((c[0] + d.x * x * w / 2 * k - o.x * y * t / 2 * k) + lean[0] * (z - z0) / h, (c[1] + d.y * x * w / 2 * k - o.y * y * t / 2 * k) + lean[1] * (z - z0) / h, z + s * x * w / 2) for x, y in q]
    P = ring(1.0, 0.0)
    ccw = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(P, P[1:] + P[:1])) > 0
    f = lambda r: r if ccw else [r[0]] + r[:0:-1]
    e = 0.10
    g = z0 + 3.0
    zs = [z0, g, g + h * 0.22, g + h * 0.6, g + h - e, g + h]
    ks = [1.12, 1.03, 0.97, 1 - (1 - taper) * 0.7, taper + e * 0.02, taper - 0.03]
    rings = [f(ring(k, z, slant * w * 0.35 if z >= g + h - e else (slant * w * 0.14 if z == zs[3] else 0.0))) for k, z in zip(ks, zs)]
    up = min(w * 0.24, h * 0.13)                                      # (it ends in a chisel's edge, higher at one end)
    rings = rings[:-1] + [f(ring(taper * 0.60, g + h + up * 0.75, slant * w * 0.7)), f(ring(taper * 0.26, g + h + up, slant * w * 0.9))]
    if tone is None:
        s = rng.uniform(0, 99)
        tone = paint(g - 1.0, h * rng.uniform(0.75, 1.15), s, rng.uniform(0.75, 1.1) * blue, 0.45)
    side = block(m, rings, holes, tone, 'ko_carved' if blue < 0.8 else 'ko_ice', wear, cell, top='ko_snow')
    return side
