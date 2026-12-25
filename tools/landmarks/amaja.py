"""
The Toa head's terrace: its paving of uneven slabs, and the Amaja Circle on the round dais before the stairs (the owner: "the
platform now looks too smooth, give it irregular tiles, and make the circle have sand on it and a small statue of Mata Nui
facing Makuta").

    PYTHONPATH=<numpy, scipy, scikit-image, shapely, fast_simplification> python3 tools/landmarks/amaja.py <out_dir> [--part=stones]

writes toa_amaja_LOD{0,1,2}.glb and stats.json, in head_site.py's frame (z up, the head's face toward -y): the paving, the stairs, the walls and
the bridge's faces, and head_site.py's own terrace and bridge under and round them, read from <out_dir>/../stone_head.

From the originals (design/mata-nui/reference/AMAJA_CIRCLE.md): a flat bed of wind-rippled pale sand in a low, wide, worn kerb,
dark paving of broken slabs with deep joints round it (Kini-Nui in Mask of Light); the Great Spirit a smooth pale stone, a round
crown, closed eyes, a straight nose, a small round mouth, three lines on each cheek; the Makuta a rough black one as tall, a
notched crown, slanted eyes, a mouth turned down (the Mata Nui Online Game); six plain pale stones for the Toa.
"""
import json
import math
import os
import sys

import numpy as np
import shapely
import shapely.ops
from shapely import affinity
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box

sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(os.path.dirname(os.path.abspath(__file__)), 'po')]
from po_form import Grid, Out, noise, smax, smin, smooth, F  # noqa: E402
import glbs  # noqa: E402

DECK, C, R_IN, R_OUT, LANDING_Y, HALF_W, FAR_Y = -7.5, (0.0, -31.0), 7.2, 10.8, -44.0, 5.55, -136.4      # (head_site_frame.py's)
TONES = 2.4                                    # (the game's tones are stored over it: game_export.mjs)
RISE = 0.13                                    # m the slabs stand over the old floor
MID = -90.0                                    # the bridge's middle
KERB = (4.45, 5.45)                            # the sand's kerb, its inner and outer edge (over the bake's own ring)
rng = np.random.default_rng(1207)


# ------------------------------------------------------------------------------------------------ the paving
def ring(r0, r1, a0, a1, n=48):
    a = np.radians(np.linspace(a0, a1, n))
    out = [(C[0] + r1 * math.cos(t), C[1] + r1 * math.sin(t)) for t in a] + [(C[0] + r0 * math.cos(t), C[1] + r0 * math.sin(t)) for t in a[::-1]]
    return Polygon(out)


def floors():
    """[(terrace 0 or bridge 1, region, height, slab's breadth m)]: the terrace with the dais, the landing under it, the bridge's deck."""
    pts = []
    for k in range(65):
        a = math.pi + math.pi * k / 64
        x, y = math.cos(a), math.sin(a)
        r = 1.0 / (abs(x) ** 3 + abs(y) ** 3) ** (1 / 3)
        pts.append((16.5 * x * r, -1.0 + 26.0 * y * r))
    apron = Polygon(pts + [(16.5, 1.5), (-16.5, 1.5)])
    top = apron.buffer(-0.86).union(apron.buffer(-0.22).intersection(Point(C).buffer(R_OUT + 1.2)))
    top = top.intersection(box(-20, -60, 20, -0.4)).union(Point(C).buffer(R_IN + 0.16, 64))
    top = top.difference(Point(C).buffer(KERB[1] - 0.30, 64)).difference(ring(R_IN - 0.6, R_IN + 0.5, 191.5, 348.5))
    landing = box(-11.3, LANDING_Y, 11.3, C[1] - 4.6).difference(Point(C).buffer(R_IN + 0.42, 64))
    landing = landing.difference(ring(R_IN - 1, R_OUT + 0.55, 140, 251.5)).difference(ring(R_IN - 1, R_OUT + 0.55, 288.5, 400))
    landing = landing.difference(box(-13, LANDING_Y - 1, -HALF_W - 0.02, LANDING_Y + 0.56)).difference(box(HALF_W + 0.02, LANDING_Y - 1, 13, LANDING_Y + 0.56))
    deck = box(-HALF_W + 0.56, FAR_Y + 0.1, HALF_W - 0.56, LANDING_Y)
    return [(0, top, 0.0, 1.75), (0, landing, DECK, 1.9), (1, deck, DECK, 2.0)]


def sites(area, breadth):
    """Points no nearer each other than the slab's breadth allows, sizes mixed: big slabs with small ones let in between."""
    x0, y0, x1, y1 = area.bounds
    P = np.empty((0, 3))
    for q in rng.uniform((x0, y0), (x1, y1), (int(area.area * 14), 2)):
        r = breadth * (0.46 + 0.80 * rng.random() ** 1.5)
        if len(P) and np.min(np.hypot(P[:, 0] - q[0], P[:, 1] - q[1]) - (P[:, 2] + r) / 2) < 0:
            continue
        P = np.vstack([P, [*q, r]])
    return P[:, :2]


def paving(both):
    for which, area, z0, breadth in floors():
        outs = both[which]
        bed(outs, area, Flat(z0), 0.018)
        fitted(outs, area.difference(Point(C).buffer(KERB[1] + 0.02, 64)) if z0 == 0.0 else area, Flat(z0), breadth, flat=(1, 2))      # (the bed runs on under the kerb)
    # the bridge's bed goes on under the landing: each piece is walked on by its own grid of heights, and between the last
    # point of the one and the first of the other there was a crack a body fell through (walkcheck, kini_bridge_and_stair)
    bed(both[1], box(-HALF_W + 0.56, LANDING_Y, HALF_W - 0.56, LANDING_Y + 1.0), Flat(DECK), 0.004)


def broken(cells):
    """Some neighbours are one longer slab, where the two together make a shape a mason would keep."""
    tree, gone, out = shapely.STRtree(cells), set(), []
    for i in rng.permutation(len(cells)):
        if i in gone:
            continue
        gone.add(i)
        c = cells[i]
        if rng.random() < 0.42:
            for j in tree.query(c, predicate='touches'):
                u = c.union(cells[j]) if j not in gone else None
                if u is not None and u.geom_type == 'Polygon' and u.area < 6.5 and u.area > 0.90 * u.convex_hull.area:
                    gone.add(j)
                    c = u
                    break
        out.append(c)
    return out


class Flat:
    """The floor at z0: where a slab's plan (u, v) and its height over the bed lie in the terrace's frame."""
    def __init__(f, z0): f.z0 = z0
    def at(f, P, h): return np.c_[P, np.zeros(len(P)) + f.z0 + h]
    def turn(f, P, N): return N


class Round:
    """The dais' wall: u along it, v its height."""
    def __init__(f, r): f.r = r
    def frame(f, P):
        a = P[:, 0] / f.r
        return np.c_[-np.sin(a), np.cos(a), 0 * a], np.c_[0 * a, 0 * a, 1 + 0 * a], np.c_[np.cos(a), np.sin(a), 0 * a]
    def at(f, P, h):
        n = f.frame(P)[2]
        return np.array([C[0], C[1], 0.0]) + n * (f.r + h * np.ones(len(P)))[:, None] + np.c_[0 * P[:, 1], 0 * P[:, 1], P[:, 1]]
    def turn(f, P, N): return sum(e * N[:, i:i + 1] for i, e in enumerate(f.frame(P)))


class Side:
    """The bridge's face at x = s * w: u along it (y, turned with the side), v its height."""
    def __init__(f, s, w): f.s, f.w = s, w
    def at(f, P, h): return np.c_[f.s * (f.w + h * np.ones(len(P))), P[:, 0] * f.s, P[:, 1]]
    def turn(f, P, N): return np.c_[f.s * N[:, 2], f.s * N[:, 0], N[:, 1]]


def cut(p):
    """Where a bent slab broke: from its deepest inner corner straight across."""
    P = np.array((p if p.exterior.is_ccw else p.reverse()).exterior.coords[:-1])
    a, b = P - np.roll(P, 1, 0), np.roll(P, -1, 0) - P
    turn = (a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) / np.maximum(np.hypot(*a.T) * np.hypot(*b.T), 1e-9)
    k = int(np.argmin(turn))
    u = a[k] / max(np.hypot(*a[k]), 1e-9) - b[k] / max(np.hypot(*b[k]), 1e-9)
    u = u / max(np.hypot(*u), 1e-9)
    return [P[k] - u * 0.02, P[k] + u * 20.0] if p.contains(Point(P[k] + u * 0.05)) else [P[k] + u * 0.02, P[k] - u * 20.0]


def heart(P):
    """The point of a ring (counter-clockwise) that sees all its edges best, and how far inside the nearest of them it lies."""
    d = np.roll(P, -1, 0) - P
    n = np.c_[-d[:, 1], d[:, 0]] / np.maximum(np.hypot(*d.T), 1e-9)[:, None]
    lo, hi = P.min(0), P.max(0)
    g = np.stack(np.meshgrid(*[np.linspace(lo[a], hi[a], 13) for a in (0, 1)]), -1).reshape(-1, 2)
    g = np.r_[P.mean(0)[None], g]
    far = ((g[:, None] - P[None]) * n[None]).sum(-1).min(1)
    k = int(np.argmax(far))
    return g[k], far[k]


def slab(outs, p, on, rise=RISE, foot_=0.005, flat=(2,), pitch=1.25, joint=None, tone=None):
    joint = joint or rng.uniform(0.035, 0.075)
    p = p.buffer(-joint - 0.05).buffer(0.05, quad_segs=1).simplify(0.05)
    if p.is_empty or p.geom_type != 'Polygon' or p.area < 0.10:
        return
    c0 = np.array((p if p.exterior.is_ccw else p.reverse()).exterior.coords[:-1])
    if heart(c0)[1] < 0.16:                                                # (two cells joined at an angle: laid as the plain stone round them, or its top would fold)
        q = p.buffer(0.9, join_style='mitre').buffer(-0.9, join_style='mitre')
        half = [g for g in shapely.ops.split(p, LineString(cut(p))).geoms] if q.area > p.area * 1.02 else []
        if len(half) > 1:
            for h in half:
                slab(outs, h, on, rise, foot_, flat, pitch, 0.012, tone)
            return
    lie, tip = rng.normal(0, 0.010), rng.normal(0, 0.008, 2)
    tone = (rng.uniform(0.72, 1.06) if tone is None else tone) * np.array([1.0, 0.97, 0.90]) * (1 + rng.normal(0, 0.02, 3))
    mid = np.array(p.centroid.coords[0])
    for k, o in enumerate(outs):
        q = p.simplify(0.0 if k == 0 else 0.16)
        P = np.array((shapely.segmentize(q, pitch) if k == 0 else q).exterior.coords[:-1])
        if not q.exterior.is_ccw:
            P = P[::-1]
        if k == 0:
            e = np.roll(P, -1, 0) - np.roll(P, 1, 0)
            P = P + np.c_[e[:, 1], -e[:, 0]] / np.maximum(np.hypot(*e.T), 1e-6)[:, None] * np.minimum(rng.normal(-0.012, 0.028, len(P)), joint * 0.6)[:, None]      # (an edge broken, not cut)
        keep = np.hypot(*(P - np.roll(P, 1, 0)).T) > 0.10                    # (no two corners on top of each other: their facets turned over)
        P = P[keep] if keep.sum() >= 3 else P
        n = len(P)
        mid = heart(P)[0]
        z = rise + lie + (P - mid) @ tip
        up = np.tile([0, 0, 1.0], (n, 1))
        if k in flat:                                                     # (from afar: the slabs' tops alone)
            T, N = on.at(P, z), on.turn(P, up)
            if heart(P)[1] > 0:                                           # (a fan from a corner folds over a bent slab: laid from its heart then)
                T, N = np.r_[T, on.at(mid[None], np.array([rise + lie]))], np.r_[N, on.turn(mid[None], up[:1])]
            bent = np.array([(P[i, 0] - P[0, 0]) * (P[i + 1, 1] - P[0, 1]) - (P[i, 1] - P[0, 1]) * (P[i + 1, 0] - P[0, 0]) for i in range(1, n - 1)]).min() < 0
            for t in ([(n, i, (i + 1) % n) for i in range(n)] if bent and len(T) > n else [(0, i, i + 1) for i in range(1, n - 1)]):
                o.add('amaja_pave', T[list(t)], N[list(t)], tone)
            continue
        e0, e1 = P - np.roll(P, 1, 0), np.roll(P, -1, 0) - P                  # (inward by each corner's own two edges)
        out = np.c_[(e0 / np.maximum(np.hypot(*e0.T), 1e-6)[:, None] + e1 / np.maximum(np.hypot(*e1.T), 1e-6)[:, None])[:, ::-1]] * [1, -1]
        out = out / np.maximum(np.hypot(*out.T), 1e-6)[:, None]
        In = P - out * rng.uniform(0.05, 0.10, n)[:, None]
        nt, nl = np.c_[out * 0.42, np.ones(n)], np.c_[out, np.full(n, 0.35)]
        nt, nl = nt / np.linalg.norm(nt, axis=1)[:, None], nl / np.linalg.norm(nl, axis=1)[:, None]
        top, low, nt, nl = on.at(In, z), on.at(P, foot_), on.turn(In, nt), on.turn(P, nl)
        cen, cu = on.at(mid[None], rise + lie + 0.008 * (k == 0))[0], on.turn(mid[None], up[:1])[0]
        worn, foot = tone * 1.10, tone * 0.42
        for i in range(n):
            j = (i + 1) % n
            o.add('amaja_pave', np.array([cen, top[i], top[j]]), np.array([cu, nt[i], nt[j]]), np.array([tone, worn, worn]))
            o.add('amaja_pave', np.array([top[i], low[i], low[j]]), np.array([nt[i], nl[i], nl[j]]), np.array([worn, foot, foot]))
            o.add('amaja_pave', np.array([top[i], low[j], top[j]]), np.array([nt[i], nl[j], nt[j]]), np.array([worn, foot, worn]))


def bed(outs, area, on, h, pitch=3.0, deep=0.8):
    """What the joints show: earth, a little moss."""
    for t in shapely.constrained_delaunay_triangles(shapely.segmentize(area.simplify(0.03), pitch)).geoms:
        q = np.array(t.exterior.coords[:3])
        q = q if t.exterior.is_ccw else q[::-1]
        for o in outs:
            o.add('amaja_pave', on.at(q, h), on.turn(q, np.tile([0, 0, 1.0], (3, 1))), np.array([0.30, 0.31, 0.22]) * deep)


def fitted(outs, area, on, breadth, **how):
    """An area laid with fitted stones, no two alike."""
    cells = shapely.voronoi_polygons(MultiPoint(sites(area.buffer(0.4), breadth)), extend_to=area)
    for c in broken(list(cells.geoms)):
        q = c.intersection(area)
        for p in getattr(q, 'geoms', [q]):
            if p.geom_type == 'Polygon' and p.area >= 0.16:
                slab(outs, p, on, **how)


# ------------------------------------------------------------------------------------------------ its walls, its stairs, the bridge's faces
# (the owner: "there's a clear separation between the new platform and the stairs and the front side of the platform and also the
# bridge sides": all of it one stone, in stones laid the same way)
STEPS, RISER = 30, -DECK / 30


def aged(P, N, tone):
    """What the ages did to the stone (the owner: "a weathered and mossy look"): its tones, and 1 - how damp each corner is (the
    moss is landmarks.js `damp`'s, grown where that says: no picture more). It lives in the joints, creeps out of them here and there,
    thickest at the foot of the walls, under the copings and by the edges nobody walks; the way over the bridge and up the stairs is worn bare."""
    x, y, z = P.T
    up = np.clip(N[:, 2], 0, 1)
    wide = noise(x / 5.2, y / 5.2, z / 5.2, 3) + 0.55 * noise(x / 1.7, y / 1.7, z / 1.7, 4)
    r = np.hypot(x - C[0], y - C[1])
    joint = np.clip((0.62 - tone.mean(1)) / 0.32, 0, 1)
    low = np.where(z < -1.0, np.clip(1 - (z - DECK) / 3.4, 0, 1) * (z > DECK - 0.2), 0)                  # (the foot of the dais and of the stairs' walls)
    under = np.clip((DECK - 1.0 - z) / 7.0, 0, 1)                                                      # (down the bridge's piers, to the water)
    way = up * np.exp(-(x / 1.9) ** 2) * ((y < C[1] - 7) | (y > C[1] + 8))
    way = np.maximum(way, up * np.exp(-((r - 0.5 * (R_IN + R_OUT)) / 0.9) ** 2) * (z < -0.3) * (r < R_OUT))
    edge = up * np.clip((np.abs(x) - 3.2) / 2.2, 0, 1) * (y < LANDING_Y) + up * (z > -0.3) * np.clip((np.hypot(x, y + 14) - 9) / 7, 0, 1) * 0.7
    damp = 0.36 + 0.20 * wide + 0.40 * joint + 0.22 * low * (1 - up) + 0.16 * under + 0.10 * edge - 0.30 * way      # (the owner, of twice this: "too much moss")
    # rain down the faces: dark streaks, narrow and long; pale lichen in blots on what the sun reaches
    along = np.where(np.abs(N[:, 0]) > np.abs(N[:, 1]), y, x)
    streak = np.clip(noise(along / 0.55, z / 7.0, 0 * z, 5) + 0.35 * wide - 0.1, 0, 1) * (1 - up)
    blot = np.clip(noise(x / 0.9, y / 0.9, z / 0.9, 6) - 0.32, 0, 0.5) / 0.5
    grime = 0.5 + 0.5 * np.clip(noise(x / 3.1, y / 3.1, z / 3.1, 7), -1, 1)
    rgb = tone * (1 - 0.38 * streak[:, None]) * (1.06 - 0.26 * grime[:, None] * np.array([0.9, 1.0, 1.25]))
    rgb = rgb * (1 + blot[:, None] * (1 - joint[:, None]) * np.array([0.26, 0.28, 0.14]))
    return rgb, 1 - np.clip(damp, 0, 1)


def lengths(a, b, least, most):
    x = [a]
    while x[-1] < b - least:
        x.append(x[-1] + rng.uniform(least, most))
    x[-1] = b
    return list(zip(x, x[1:]))


def course(outs, on, boxes, rise):
    """One row of dressed stones: (u0, v0, u1, v1) each."""
    for b in boxes:
        slab(outs, box(*b), on, rise=rise, flat=(1, 2), pitch=1.7, joint=0.018)


class Within(Side):
    """The same face looking inward, at the bridge's road."""
    def at(f, P, h): return np.c_[f.s * (f.w - h * np.ones(len(P))), -P[:, 0] * f.s, P[:, 1]]
    def turn(f, P, N): return np.c_[-f.s * N[:, 2], -f.s * N[:, 0], N[:, 1]]


class Front:
    """A face across the way at y = w, looking toward y * s: u along x (turned with it), v its height."""
    def __init__(f, s, w): f.s, f.w = s, w
    def at(f, P, h): return np.c_[-P[:, 0] * f.s, f.w + f.s * h * np.ones(len(P)), P[:, 1]]
    def turn(f, P, N): return np.c_[-f.s * N[:, 0], f.s * N[:, 2], N[:, 1]]


def masonry(outs, bridge):
    terrace = outs
    # the dais' front, down to the landing between the two flights, and over the flights as they climb
    wall = Round(R_IN)
    a = np.radians(np.linspace(150, 390, 121))
    deg = np.degrees(a)
    low = np.where(deg < 252, DECK + RISER * np.ceil((252 - deg) / (104 / STEPS)), np.where(deg > 288, DECK + RISER * np.ceil((deg - 288) / (104 / STEPS)), DECK + 0.56))
    low = np.minimum(low - 0.05, -0.60)
    area = Polygon(list(zip(a * R_IN, low)) + list(zip(a[::-1] * R_IN, np.full(len(a), -0.57)))).buffer(0)
    bed(outs, area, wall, 0.012, 1.4)
    fitted(outs, area, wall, 1.25, rise=0.09, flat=(1, 2), pitch=1.0)
    # the flights' outer walls, up to their stepped parapet's last stone
    outer = Round(R_OUT + 0.49)
    for a0, a1 in ((148, 252), (288, 392)):
        t = np.linspace(a0 + 0.4, a1 - 0.4, 100)
        climb = (252 - t if a0 == 148 else t - 288) / (104 / STEPS)
        a = np.radians(t)
        area = Polygon(list(zip(a * outer.r, np.full(len(a), DECK - 1.95))) + list(zip(a[::-1] * outer.r, (DECK + RISER * np.ceil(climb) + 0.62)[::-1]))).buffer(0)
        bed(outs, area, outer, 0.012, 1.4)
        fitted(outs, area, outer, 1.45, rise=0.09, flat=(1, 2), pitch=1.0)
    outs = bridge
    # the bridge's two faces: round its arches' rings, over its piers, its two ends to the ground
    spring = DECK - 1.25 - 5.0
    face = box(FAR_Y, spring + 0.62, LANDING_Y, DECK - 0.78)
    y = LANDING_Y - 4.0
    for k in range(7):
        face = face.difference(Point(y - 5.0, spring).buffer(5.96, 32))
        y -= 12.4
    face = face.union(box(LANDING_Y - 3.0, -26.0, LANDING_Y, spring + 0.7)).union(box(FAR_Y, -26.0, FAR_Y + 3.0, spring + 0.7)).buffer(0)
    for sd in (-1, 1):
        a_ = face if sd > 0 else affinity.scale(face, -1, 1, origin=(0, 0))
        on = Side(sd, HALF_W)
        bed(outs, a_, on, 0.012)
        fitted(outs, a_, on, 1.55, rise=0.09, flat=(1, 2), pitch=1.3)
        # its parapets: long coping stones, a course under them within and without, and the string course; its arches' rings, stone by stone
        u0, u1 = sorted((sd * FAR_Y, sd * LANDING_Y))
        course(outs, Flat(DECK + 0.98), [(sd * HALF_W - 0.40 + sd * -0.25, y0, sd * HALF_W + 0.40 + sd * -0.25, y1) for y0, y1 in lengths(FAR_Y, LANDING_Y, 1.4, 3.0)], 0.05)
        for on, a_, b_, v0 in ((Side(sd, HALF_W + 0.01), u0, u1, DECK - 0.38), (Within(sd, HALF_W - 0.51), -u1, -u0, DECK + 0.10)):
            bed(outs, box(a_, v0, b_, DECK + 0.95), on, 0.008)
            fitted(outs, box(a_, v0, b_, DECK + 0.94), on, 1.3, rise=0.06, flat=(1, 2), pitch=1.6)
        course(outs, Side(sd, HALF_W + 0.23), [(a_, DECK - 0.74, b_, DECK - 0.41) for a_, b_ in lengths(u0, u1, 2.2, 4.4)], 0.04)
        y = LANDING_Y - 9.0
        for k in range(7):
            turns = np.linspace(0, 180, 14)
            turns[1:-1] += rng.uniform(-2.2, 2.2, 12)
            for t0, t1 in zip(turns, turns[1:]):
                a = np.radians(np.linspace(t0 + 0.2, t1 - 0.2, 3))
                q = Polygon([(sd * y + math.cos(t) * 5.92, spring + math.sin(t) * 5.92) for t in a] + [(sd * y + math.cos(t) * 5.02, spring + math.sin(t) * 5.02) for t in a[::-1]])
                slab(outs, q, Side(sd, HALF_W + 0.25), rise=0.06, flat=(1, 2), pitch=9.0, joint=0.02)
            y -= 12.4
    outs = terrace
    # the landing's low walls and the slab's edge under them
    for sd in (-1, 1):
        u0, u1 = sorted((sd * LANDING_Y, sd * (C[1] - 5.0)))
        for on, a_, b_, v0 in ((Side(sd, 11.86), u0, u1, DECK - 1.1), (Within(sd, 11.34), -u1, -u0, DECK + 0.08)):
            bed(outs, box(a_, v0, b_, DECK + 0.93), on, 0.008)
            fitted(outs, box(a_, v0, b_, DECK + 0.92), on, 1.25, rise=0.06, flat=(1, 2), pitch=1.4)
        x0, x1 = sorted((sd * HALF_W, sd * 11.85))
        for on, a_, b_, v0 in ((Front(-1, LANDING_Y - 0.01), x0, x1, DECK - 1.1), (Front(1, LANDING_Y + 0.51), -x1, -x0, DECK + 0.08)):
            bed(outs, box(a_, v0, b_, DECK + 0.93), on, 0.008)
            fitted(outs, box(a_, v0, b_, DECK + 0.92), on, 1.25, rise=0.06, flat=(1, 2), pitch=1.4)
    # the flights: every step two or three stones, its nose worn
    for a0, a1 in ((252.0, 148.0), (288.0, 392.0)):
        da = (a1 - a0) / STEPS
        for k in range(STEPS):
            t0, t1 = sorted((a0 + da * k, a0 + da * (k + 1.12)))
            cuts = [R_IN + 0.10, *sorted(rng.uniform((R_IN + 0.9, R_IN + 2.1), (R_IN + 1.7, R_IN + 2.9)))[:int(rng.integers(1, 3))], R_OUT - 0.06]
            for r0, r1 in zip(cuts, cuts[1:]):
                w = [rng.uniform(-0.35, 0.35) for _ in range(2)]
                slab(outs, ring(r0 + 0.01, r1 - 0.01, t0 + w[0] * 0.3, t1, 3), Flat(DECK + RISER * (k + 1)), rise=0.035, foot_=-0.245, flat=(1, 2), pitch=1.6, joint=0.012, tone=rng.uniform(0.78, 1.04))


def old(both, bake):
    """What the terrace and the bridge were built of (head_site.py: its blocks, its arches), in the new stone: each block its own tone, its
    corners the occlusion that was baked for it. The first smooth story circle and the stones round it are left out."""
    from PIL import Image
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    from glbread import accessor, load
    for lod in range(3):
        j, blob = load(os.path.join(bake, f'toa_head_LOD{lod}.glb'))
        for me in j['meshes']:
            for q in me['primitives']:
                name = j['materials'][q['material']]['name']
                if name not in ('terrace', 'viaduct'):
                    continue
                P, N, U = (accessor(j, blob, q['attributes'][k]).astype(float) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0'))
                f = accessor(j, blob, q['indices']).reshape(-1, 3).astype(int)
                orm = np.asarray(Image.open(os.path.join(bake, 'textures', f'{name}_orm.jpg')).convert('RGB'), float)[..., 0] / 255
                S = orm.shape[0]
                uv = np.clip((U * S).astype(int), 0, S - 1)
                ao = orm[uv[:, 1], uv[:, 0]]
                _, w = np.unique(np.round(P, 3), axis=0, return_inverse=True)
                w = w.ravel()
                e = np.concatenate([w[f[:, [0, 1]]], w[f[:, [1, 2]]]])
                part = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(w.max() + 1,) * 2), directed=False)[1][w]
                m = P[f].mean(1)
                f = f[~((name == 'terrace') & (np.hypot(m[:, 0], m[:, 2] + C[1]) < 6.62) & (m[:, 1] > 0.02))]
                tone = np.random.default_rng(9).uniform(0.80, 1.06, part.max() + 1)[part] * (0.30 + 0.70 * np.clip(ao / 0.9, 0, 1) ** 1.3)
                X = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)                # noqa: E731  (back to z up)
                both[name == 'viaduct'][lod].add('amaja_pave', X(P)[f].reshape(-1, 3), X(N)[f].reshape(-1, 3), (tone[:, None] * np.array([1.0, 0.97, 0.90]))[f].reshape(-1, 3))


# ------------------------------------------------------------------------------------------------ the circle
GOOD, EVIL, HIGH = (-2.05, 0.0), (2.05, 0.0), 2.05               # where the two stand (from the circle's middle), how high
TOA = [(3.35 * math.cos(math.radians(a)), 3.35 * math.sin(math.radians(a))) for a in (118, 146, 174, 202, 230, 262)]      # the six, behind the Great Spirit


def level(x, y):
    """The sand's height: low swells, drifted against what stands in it, hollowed a hand's breadth before each."""
    z = 0.150 + 0.030 * noise(x / 2.2, y / 2.2, np.zeros_like(x), 41)
    for (a, b), r, up in [(GOOD, 0.62, 0.10), (EVIL, 0.66, 0.12)] + [(t, 0.26, 0.05) for t in TOA]:
        d = np.hypot(x - a, y - b)
        z = z + up * np.exp(-((d - r * 0.6) / (r * 0.75)) ** 2) - up * 0.35 * np.exp(-((d - r * 2.0) / (r * 0.6)) ** 2)
    return z + 0.07 * smooth(3.7, 4.5, np.hypot(x, y))                 # (banked up against its kerb)


def sand(outs):
    """Ripples the wind drew across it: rows of points on their crests and in their troughs, winding, dying out by the stones."""
    for k, o in enumerate(outs):
        wave, along = ((0.30, 40), (0.60, 14), (1.8, 6))[k]
        R = KERB[0] + 0.12
        rows = np.arange(-R, R + wave / 4, wave / 2)
        rows = rows * (R / abs(rows[0]))
        X, Y = np.zeros((len(rows), along + 1)), np.zeros((len(rows), along + 1))
        for i, s in enumerate(rows):
            half = math.sqrt(max(R * R - s * s, 1e-4))
            t = np.linspace(-half, half, along + 1)
            X[i], Y[i] = t, s
        w = 0.24 * noise(X / 1.7, Y / 2.6, np.zeros_like(X), 42) * smooth(R, R - 0.9, np.hypot(X, Y))
        crest = np.where(np.arange(len(rows)) % 2 == 0, 1.0, -1.0)[:, None] * (k == 0)
        calm = np.ones_like(X)
        for (a, b), r in [(GOOD, 1.0), (EVIL, 1.05)] + [(t, 0.42) for t in TOA]:
            calm = np.minimum(calm, smooth(r * 0.75, r * 1.5, np.hypot(X - a, Y - b)))
        fade = calm * (0.45 + 0.55 * smooth(-0.5, 0.4, noise(X / 1.5, Y / 1.5, np.ones_like(X), 43)))
        Yw = Y + w
        Z = level(X, Yw) + 0.019 * crest * fade
        P = np.stack([X, Yw + 0.03 * crest * fade, Z], -1)               # (steeper on the lee side)
        N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
        N *= np.sign(N[..., 2:3])
        N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
        dark = 1.0 + 0.07 * crest * fade
        for (a, b), r in [(GOOD, 0.55), (EVIL, 0.6)] + [(t, 0.24) for t in TOA]:
            dark = dark * (1 - 0.38 * np.exp(-(np.maximum(np.hypot(P[..., 0] - a, P[..., 1] - b) - r, 0) / 0.13) ** 2))
        dark = dark * (1 - 0.35 * smooth(R - 0.32, R - 0.05, np.hypot(P[..., 0], P[..., 1])))
        col = dark[..., None] * np.array([1.0, 0.98, 0.93])
        P = P + [C[0], C[1], 0]
        for i in range(len(rows) - 1):
            for j in range(along):
                for t in (((i, j), (i, j + 1), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i + 1, j))):
                    q = np.array([P[a] for a in t])
                    if np.linalg.norm(np.cross(q[1] - q[0], q[2] - q[0])) < 1e-6:
                        continue
                    o.add('amaja_sand', q, np.array([N[a] for a in t]), np.array([col[a] for a in t]))


def kerb(o):
    """Broad worn stones round it, no two as long, their joints open."""
    g = Grid((-5.75, -5.75, -0.10), (5.75, 5.75, 0.62), 0.045)
    X, Y, Z = np.broadcast_arrays(*g.xyz())
    r, a = np.hypot(X, Y), np.degrees(np.arctan2(Y, X)) % 360
    cuts = np.cumsum(rng.uniform(0.7, 1.35, 21))
    cuts = cuts / cuts[-1] * 360
    k = np.searchsorted(cuts, a, side='right') % len(cuts)
    lo = np.r_[0, cuts[:-1]]
    off = np.minimum(a - lo[k], cuts[k] - a) * math.pi / 180 * r           # m from the nearest joint
    hi, dr = rng.uniform(0.30, 0.42, len(cuts))[k], rng.uniform(-0.05, 0.05, len(cuts))[k]
    lean = rng.uniform(-0.05, 0.05, len(cuts))[k]
    q = np.stack([np.abs(r - (KERB[0] + KERB[1]) / 2 - dr) - (KERB[1] - KERB[0]) / 2 + 0.03, 0.028 - off, Z - hi - lean * (r - 5)])
    w = 0.10
    D = np.linalg.norm(np.maximum(q + w, 0), axis=0) + np.minimum((q + w).max(0), 0) - w
    D = D + 0.020 * noise(X / 0.32, Y / 0.32, Z / 0.32, 44) + 0.05 * smooth(0.45, 0.85, noise(X / 0.4, Y / 0.4, Z / 0.4, 45))
    tones = rng.uniform(0.84, 1.10, len(cuts))

    def tone(p, n):
        ang = np.degrees(np.arctan2(p[:, 1], p[:, 0])) % 360
        return tones[np.searchsorted(cuts, ang, side='right') % len(cuts)][:, None] * np.array([1.0, 0.97, 0.90])
    o.surface('amaja_pave', g, D.astype(F), 3400, tone, crease=38, clip_z=0.0, floor=0.06, reach=(0.06, 0.15, 0.3))


def line(u, z, pts):
    """The distance from (u, z) to a line of points."""
    d = np.full(np.broadcast(u, z).shape, 99.0)
    for (a, b), (c, e) in zip(pts, pts[1:]):
        t = np.clip(((u - a) * (c - a) + (z - b) * (e - b)) / max(1e-9, (c - a) ** 2 + (e - b) ** 2), 0, 1)
        d = np.minimum(d, np.hypot(u - a - t * (c - a), z - b - t * (e - b)))
    return d


def great_spirit():
    """Smooth, pale, a round crown, broadest low down, leaning back a little; its face cut in it (local: it looks to +x)."""
    H = HIGH
    g = Grid((-0.8, -0.8, -0.30), (0.8, 0.8, H + 0.12), 0.0145)
    X, Y, Z = np.broadcast_arrays(*g.xyz())
    t = np.clip(Z / H, -0.2, 1.2)
    half = 0.545 * np.sqrt(np.clip(1 - (np.maximum(t - 0.30, 0) / 0.70) ** 2.25, 0, 1)) * (1 - 0.10 * smooth(0.30, 0.0, t))      # (its half breadth: an egg cut off by the sand)
    x = X + 0.10 * t - 0.03
    r = np.hypot(x / 0.86, Y)
    D = (r - half) * 0.80 + 0.012 * noise(X / 0.5, Y / 0.5, Z / 0.5, 46) + 0.020 * smooth(0.55, 0.9, noise(X / 0.22, Y / 0.22, Z / 0.22, 47))
    face = smooth(0.0, 0.10, x)
    cut = lambda d, w, deep: deep * smooth(w * 1.25, w * 0.15, d)                                # noqa: E731
    G = np.zeros(X.shape)
    for s in (-1, 1):
        G = np.maximum(G, cut(line(Y * s, Z / H, [(0.075, 0.845), (0.15, 0.856), (0.235, 0.842)]) * 1.0, 0.030, 0.034))         # the eyes, shut
        for i, (z0, z1) in enumerate(((0.775, 0.800), (0.725, 0.752), (0.675, 0.705))):              # three lines on each cheek
            G = np.maximum(G, cut(np.where(Y * s > 0.20, np.abs(Z / H - (z0 + (z1 - z0) * np.clip((Y * s - 0.2) / 0.3, 0, 1.2))), 9) * H, 0.026, 0.026) * smooth(0.20, 0.245, Y * s) * smooth(-0.20, -0.06, x))
    G = G * np.where(np.abs(Y) < 0.20, face, 1)
    G = np.maximum(G, cut(np.abs(Y) + 9 * np.maximum(0, np.abs(Z / H - 0.775) - 0.085), 0.030, 0.036) * face)
    G = np.maximum(G, cut(np.hypot(Y, Z - 0.615 * H), 0.062, 0.075) * face)                          # the mouth
    return g, (D + G).astype(F), G


def blade(X, Y, Z, at, size, high, turn, lean, seed):
    """One rough stone: a tall solid of flat faces."""
    r = np.random.default_rng(seed)
    x, y = X - at[0] - lean[0] * Z, Y - at[1] - lean[1] * Z
    D = np.full(np.broadcast(X, Y, Z).shape, -9.0)
    n = 7
    for k in range(n):
        a = turn + 2 * math.pi * (k + r.uniform(-0.25, 0.25)) / n
        wide = math.hypot(size[0] * math.cos(a), size[1] * math.sin(a)) * r.uniform(0.88, 1.06)
        D = np.maximum(D, (x * math.cos(a) + y * math.sin(a) - wide) * 0.97 + (Z - high * 0.35) * r.uniform(0.06, 0.16))
    for k in range(3):
        a = turn + r.uniform(0, 6.28)
        D = np.maximum(D, (Z - high) * 0.72 + (x * math.cos(a) + y * math.sin(a)) * r.uniform(0.35, 0.8) - 0.03)
    return np.maximum(D, Z + 0.35 * x - high + 0.24 * min(1.0, high))              # (a point blunted, not a needle)


def makuta():
    """Rough, black, as tall; two points on its crown with a notch between; slanted eyes, a mouth turned down, cracks down from it
    (local: it looks to +x)."""
    H = HIGH + 0.05
    g = Grid((-0.85, -0.9, -0.30), (0.85, 0.9, H + 0.25), 0.0145)
    X, Y, Z = np.broadcast_arrays(*g.xyz())
    D = blade(X, Y, Z, (0.0, 0.0), (0.44, 0.52), H * 0.86, 0.0, (-0.03, 0.0), 3)
    for at, size, high, turn, lean, sd in (((-0.04, 0.34), (0.26, 0.22), H + 0.10, 0.3, (-0.03, -0.01), 4), ((-0.02, -0.33), (0.25, 0.21), H + 0.02, 0.9, (-0.03, 0.02), 5),
                                           ((-0.12, 0.55), (0.20, 0.17), H * 0.55, 0.2, (0.0, -0.05), 6), ((-0.10, -0.56), (0.21, 0.17), H * 0.63, 0.7, (0.0, 0.05), 7), ((0.30, 0.20), (0.18, 0.24), H * 0.24, 0.5, (-0.10, 0.0), 8),
                                           ((0.32, -0.26), (0.16, 0.20), H * 0.17, 0.1, (-0.10, 0.0), 9)):
        D = np.minimum(D, blade(X, Y, Z, at, size, high, turn, lean, sd))
    D = D + 0.022 * noise(X / 0.16, Y / 0.16, Z / 0.24, 48) + 0.035 * smooth(0.45, 0.8, noise(X / 0.26, Y / 0.26, Z / 0.4, 49))
    face = smooth(0.0, 0.08, X)
    z = Z / H
    cut = lambda d, w, deep: deep * smooth(w, w * 0.3, d)                                        # noqa: E731
    G, eyes = np.zeros(X.shape), np.zeros(X.shape)
    for s in (-1, 1):
        e = np.maximum(np.maximum((0.725 + 0.20 * (Y * s - 0.07)) - z, z - (0.755 + 0.33 * (Y * s - 0.07))) * H, np.maximum(0.055 - Y * s, Y * s - 0.33))      # a wedge, high at its outer end
        eyes = np.maximum(eyes, smooth(0.012, -0.012, e) * face)
        G = np.maximum(G, 0.075 * smooth(0.02, -0.02, e) * face)
        G = np.maximum(G, cut(line(Y * s, Z, [(0.05, 0.795 * H), (0.36, 0.905 * H)]), 0.030, 0.03) * face)                                            # the brow over it
    G = np.maximum(G, cut(line(Y, Z, [(-0.35, 0.49 * H), (-0.20, 0.585 * H), (0.0, 0.60 * H), (0.20, 0.585 * H), (0.35, 0.49 * H)]), 0.055, 0.07) * face)
    for y0, y1, z1 in ((-0.24, -0.29, 0.22), (-0.10, -0.13, 0.32), (0.04, 0.01, 0.16), (0.15, 0.19, 0.30), (0.27, 0.25, 0.2)):                         # cracks, like a beard
        G = np.maximum(G, cut(line(Y + 0.02 * np.sin(Z * 14), Z, [(y0, 0.55 * H), (y1, z1 * H)]), 0.024, 0.032) * face)
    return g, (D + G).astype(F), G, eyes


def stood(v, at, face):
    """A stone's points (looking to +x) turned to look along `face` (radians) and stood in the circle."""
    c, s = math.cos(face), math.sin(face)
    q = np.stack([v[:, 0] * c - v[:, 1] * s, v[:, 0] * s + v[:, 1] * c, v[:, 2]], 1)
    return q + [C[0] + at[0], C[1] + at[1], at[2] if len(at) > 2 else 0]


def statues(o):
    for name, made, at, face in (('good', great_spirit(), GOOD, 0.0), ('evil', makuta(), EVIL, math.pi)):
        g, D, G = made[:3]
        t = Out()
        if name == 'good':
            t.surface('amaja_white', g, D, 3400, lambda p, n: (1.0 - 0.62 * np.clip(g.at(G, p) / 0.034, 0, 1))[:, None] * np.array([1.0, 0.985, 0.93]), crease=46, clip_z=0.02, floor=0.15, reach=(0.05, 0.14, 0.3), keep=0.0008, agg=3)
        else:
            E = made[3]
            red = np.array([2.1, 0.20, 0.10])
            t.surface('amaja_black', g, D, 3800, lambda p, n: (1.0 - 0.6 * np.clip(g.at(G, p) / 0.05, 0, 1) * (1 - g.at(E, p)))[:, None] * np.array([1.0, 1.0, 1.04]) * (1 - g.at(E, p))[:, None] + g.at(E, p)[:, None] * red,
                      crease=24, clip_z=0.02, floor=0.15, reach=(0.05, 0.14, 0.3), keep=0.0008, agg=3)
        for m, (P, N, K, _) in t.d.items():
            for p, n, k in zip(P, N, K):
                o.add(m, stood(np.asarray(p), at, face), stood(np.asarray(n), (-C[0], -C[1]), face), k)
    egg = lambda X, Y, Z, r, h: (np.sqrt((X / r) ** 2 + (Y / r) ** 2 + ((Z - h * 0.40) / (h * 0.60)) ** 2) - 1) * r * 0.8       # noqa: E731
    for k, (x, y) in enumerate(TOA):                                       # the Toa: six plain stones
        h = rng.uniform(0.62, 0.74)
        g = Grid((-0.3, -0.3, -0.1), (0.3, 0.3, h + 0.06), 0.022)
        X, Y, Z = np.broadcast_arrays(*g.xyz())
        t = Out()
        t.surface('amaja_white', g, (egg(X + 0.05 * Z, Y, Z, 0.185, h) + 0.012 * noise(X / 0.15, Y / 0.15, Z / 0.2, 60 + k)).astype(F), 260, rng.uniform(0.86, 1.02) * np.array([1.0, 0.98, 0.93]), crease=60, clip_z=0.02, floor=0.15, reach=(0.05, 0.14, 0.3))
        lay(o, t, (x, y), rng.uniform(0, 6.28))
    for k in range(5):                                                     # what fell off the Makuta: black shards, the sand round them
        a, d = math.radians((-70, -28, 14, 48, 82)[k]), rng.uniform(1.0, 1.45)
        g = Grid((-0.24, -0.24, -0.1), (0.24, 0.24, 0.62), 0.024)
        X, Y, Z = np.broadcast_arrays(*g.xyz())
        t = Out()
        t.surface('amaja_black', g, blade(X, Y, Z, (0, 0), (0.10, 0.12), rng.uniform(0.30, 0.50), 0.4 * k, tuple(rng.uniform(-0.25, 0.25, 2)), 70 + k).astype(F), 90, 1.0, crease=20, clip_z=0.02, floor=0.15, reach=(0.05, 0.14))
        lay(o, t, (EVIL[0] + d * math.cos(a), EVIL[1] + d * math.sin(a)), 0)


def lay(o, t, at, face):
    z = float(level(np.array([at[0]]), np.array([at[1]]))[0]) - 0.13
    for m, (P, N, K, _) in t.d.items():
        for p, n, k in zip(P, N, K):
            o.add(m, stood(np.asarray(p), (*at, z), face), stood(np.asarray(n), (-C[0], -C[1]), face), k)


# ------------------------------------------------------------------------------------------------ out
def thinner(o, share, slack=0.0):
    """The carved things of the finest level brought down for the two others."""
    import fast_simplification as fs
    from po_form import corner_normals
    out = Out()
    for m, (P, N, K, _) in o.d.items():
        p, k = np.concatenate([np.asarray(q).reshape(-1, 3, 3) for q in P]), np.concatenate([np.asarray(q).reshape(-1, 3, 3) for q in K])
        v, inv = np.unique(np.round(p.reshape(-1, 3), 4), axis=0, return_inverse=True)
        f = inv.reshape(-1, 3)
        f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        c = np.stack([np.bincount(inv.ravel(), k.reshape(-1, 3)[:, i]) / np.bincount(inv.ravel()) for i in range(3)], 1)
        v2, f2 = fs.simplify(v.astype('f4'), f.astype('i4'), target_reduction=1 - share)
        from scipy.spatial import cKDTree
        near = cKDTree(v).query(v2)[1]
        out.add(m, v2[f2], corner_normals(v2, f2, 45), c[near][f2])
    return out


def main():
    dest = sys.argv[1]
    outs, bridge = [Out(), Out(), Out()], [Out(), Out(), Out()]
    stones = Out()
    part = next((a[7:] for a in sys.argv if a.startswith('--part=')), '')
    kerb_ = Out()
    kerb(kerb_)
    for m, (P, N, K, _) in kerb_.d.items():
        for p, n, k in zip(P, N, K):
            stones.add(m, np.asarray(p) + [C[0], C[1], 0], n, k)
    statues(stones)
    if part != 'stones':
        paving((outs, bridge))
        masonry(outs, bridge)
        old((outs, bridge), os.path.join(dest, '..', 'stone_head'))
    sand(outs)
    print('floors', [o.tri() for o in outs], 'stones', stones.tri(), flush=True)
    stats = {}
    for name, levels, more in (('toa_amaja', outs, stones), ('toa_bridge', bridge, None)):
        for lod, o in enumerate(levels):
            s = Out() if more is None else more if lod == 0 else thinner(more, (0.30, 0.09)[lod - 1])
            parts = {}
            for m in {**o.d, **s.d}:
                got = [np.concatenate([np.concatenate([np.asarray(a).reshape(-1, 3) for a in q.d[m][i]]) for q in (o, s) if m in q.d]) for i in (0, 1, 2)]
                rgb, a = aged(got[0], got[1], got[2]) if m == 'amaja_pave' else (got[2], np.ones(len(got[2])))
                col = np.c_[np.clip(rgb / TONES, 0, 1), a]
                if more is None:
                    got[0] = got[0] - [0, MID, 0]                          # (the bridge stands on its own middle: its levels are chosen from there)
                p, n, c, u, f = glbs.weld(glbs.turned(got[0]), glbs.turned(got[1]), col, None)
                parts[m] = (p, n, c, u, f)
            stats[f'{name} LOD{lod}'] = {m: len(v[4]) for m, v in parts.items()}
            glbs.glb(os.path.join(dest, f'{name}_LOD{lod}.glb'), parts)
    json.dump(stats, open(os.path.join(dest, 'stats.json'), 'w'), indent=1)
    print('STATS', json.dumps(stats))


if __name__ == '__main__':
    main()
