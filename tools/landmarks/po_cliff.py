"""Po-Koro's canyon: the wall of sandstone round the carvers' city ("strange cliff formations"; "surrounded by a wall"), in beds that
stand out and fall back, flat-topped blocks with clefts between them, ledges of blown sand, stones fallen at its foot.

    blender -b --factory-startup --python tools/landmarks/po_cliff.py -- <out_dir> --piece=cliff_0,...,cliff_9

In the plan's own frame (data/po_koro_plan.json). The land behind the wall comes from the island's own heights (out/terrain.npz).
How such walls look: https://www.nps.gov/brca/learn/nature/hoodoos.htm (hard beds over soft ones, slots, talus)."""
import math
import os
import random
import sys

import numpy as np
from mathutils import Vector as V

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'matanui'))
import ko_city as K  # noqa: E402
import po_city as C  # noqa: E402
import ta_city as T  # noqa: E402
import lmlib as L  # noqa: E402
import world as W  # noqa: E402
import po_ground as G0  # noqa: E402
from formlib import planes, smooth, vnoise  # noqa: E402

P = C.P
N_CH = 10
RING = np.array(P['ring'])                                            # x, y, crest, how far the upper beds step back, depth: a metre apart
S = np.arange(len(RING), dtype=float)
UV = 0.36
_t = np.gradient(RING[:, :2], axis=0)
_t /= np.hypot(*_t.T)[:, None]
OUTN = np.stack([-_t[:, 1], _t[:, 0]], 1)
for _ in range(14):
    OUTN[1:-1] = (OUTN[:-2] + OUTN[1:-1] * 2 + OUTN[2:]) / 4
OUTN /= np.hypot(*OUTN.T)[:, None]


def ground(x, y):
    """The island's height over the plaza at a place of the plan."""
    if ground.h is None:
        ground.h = np.load(f'{W.OUT}/terrain.npz')['h']
    wx, wz = G0.to_world(np.asarray(x, float), np.asarray(y, float))
    u, v = (wx - W.X0) / W.CELL, (wz - W.Z0) / W.CELL
    i, k = np.floor(u).astype(int), np.floor(v).astype(int)
    a, b, h = u - i, v - k, ground.h
    return (h[k, i] * (1 - a) + h[k, i + 1] * a) * (1 - b) + (h[k + 1, i] * (1 - a) + h[k + 1, i + 1] * a) * b - G0.ZERO


ground.h = None

# ---- the beds: the same all round the canyon, hard ones standing out over soft ones; each its own colour
_r = random.Random(11)
BEDS = [-3.0, 1.1]
while BEDS[-1] < 56:
    BEDS.append(BEDS[-1] + _r.uniform(1.5, 4.4))
BEDS = np.array(BEDS)
HARD = np.array([(0.0 if i % 2 else 0.85) + _r.uniform(-0.25, 0.35) for i in range(len(BEDS))])            # how far each stands back
HUE = np.array([_r.choice(((1.08, 0.98, 0.84), (1.04, 0.90, 0.76), (1.00, 0.83, 0.68), (1.10, 1.02, 0.90), (1.06, 0.94, 0.80))) for _ in BEDS])
# ---- its blocks: where one ends and the next begins, how high each stands, how deep the cleft between
CUTS = [0.0]
while CUTS[-1] < S[-1] - 16:
    CUTS.append(CUTS[-1] + _r.uniform(13, 27))
CUTS[-1] = S[-1]
CUTS = np.array(CUTS)
TALL = np.array([_r.uniform(-0.16, 0.20) for _ in CUTS])
SET = np.array([_r.uniform(0.0, 1.8) for _ in CUTS])                   # how far back a whole block stands
CUT = np.array([_r.choice((0.3, 0.6, 0.9, 1.0)) for _ in CUTS])
GAPE = np.array([_r.uniform(1.0, 2.6) for _ in CUTS])
_near = lambda q: int(np.argmin(np.hypot(RING[:, 0] - q[0], RING[:, 1] - q[1])))
ROOMS = [(_near(q['at']), q['z'], q['kind']) for q in P['rooms'] if np.min(np.hypot(RING[:, 0] - q['at'][0], RING[:, 1] - q['at'][1])) < 1.0]
MASKS = [_near(q['at']) for q in P['masks']]


def floor_at(s):
    """The village's floor at the wall's foot there: the canyon's, or the upper quarter's."""
    x, y = np.interp(s, S, RING[:, 0]), np.interp(s, S, RING[:, 1])
    return np.where((y < -52) & (x > -75) & (x < 83), P['Z'][1], 0.0)


class Cols:
    """The wall over columns s; `face(z)`: how far it stands back from its line at heights z (never over a street)."""

    def __init__(q, s):
        q.s = s
        q.c = c = [np.interp(s, S, RING[:, k]) for k in range(5)]
        n = np.stack([np.interp(s, S, OUTN[:, k]) for k in (0, 1)], 1)
        q.n = n / np.hypot(*n.T)[:, None]
        q.i = i = np.clip(np.searchsorted(CUTS, s, 'right') - 1, 0, len(CUTS) - 2)
        q.a, q.b = CUTS[i], CUTS[i + 1]
        q.end = smooth(0.0, 6.0, s) * smooth(S[-1], S[-1] - 6.0, s)
        edge = smooth(0.0, 2.4, np.minimum(s - q.a, q.b - s))
        q.H = c[2] * (1 + 0.55 * TALL[i] + (0.45 * TALL[i] + 0.05 * vnoise(s / 5, s * 0, 3)) * edge - 0.09 * (1 - edge))
        q.left = s - q.a < q.b - s
        q.cut, q.gape = np.where(q.left, CUT[i], CUT[i + 1]), np.where(q.left, GAPE[i], GAPE[i + 1])
        q.fl = floor_at(s)

    def face(q, z, bed=None):
        s, i, fl, H = q.s, q.i, q.fl, q.H
        k = np.clip(np.searchsorted(BEDS, z, 'right') - 1, 0, len(BEDS) - 1) if bed is None else np.full(len(s), bed)
        t = np.clip((BEDS[k] - fl) / np.maximum(H - fl, 6), 0, 1)
        back = q.c[3] * np.where(k % 3 == 0, t, np.maximum(0, t - 0.10)) ** 1.25          # the wall steps back bed by bed
        hard = HARD[k] * (0.75 + 0.6 * vnoise(s / 15, k * 3.7, 9))
        wand = 1.5 * vnoise(z / 12, np.where(q.left, i, i + 1) * 7.3, 19)
        cleft = np.abs(np.where(q.left, s - q.a, s - q.b) - wand)
        gap = 5.6 * q.cut * np.exp(-(cleft / q.gape) ** 2)
        rough = 2.5 * planes(s / 11, k * 0 + z / 24, 13, 0.7) + 1.0 * planes(s / 4.6, k * 1.9, 11, 0.7) + 0.42 * planes(s / 1.9, k * 2.7, 17, 0.8) + 0.18 * vnoise(s / 0.9, z / 1.2, 5)
        d = 0.75 + back + hard + SET[i] + gap + rough
        flat = np.zeros(len(s))                                       # what is cut into it keeps its face plain
        for r, zr, kind in ROOMS:
            flat = np.maximum(flat, smooth(4.4, 2.9, np.abs(s - r)) * (smooth(zr + 5.6, zr + 4.4, z) if kind == 'door' else smooth(2.6, 1.6, np.abs(z - zr))))
        for r in MASKS:
            flat = np.maximum(flat, smooth(6.3, 5.0, np.abs(s - r)) * smooth(15.5, 13.6, z))
        d = np.maximum(d, np.where(z < fl + 8.0, 0.05, -0.8)) * (1 - flat)
        return d * q.end, gap


def rows_for(lod):
    """The heights its face is cut at: each bed's foot, middle and brow, a step between it and the next."""
    out = []
    for k in range(len(BEDS) - 1):
        a, b = BEDS[k], BEDS[k + 1]
        out += [(a + 0.02, k), ((a + b) / 2, k), (b - 0.34, k), (b - 0.02, k)] if lod == 0 else [(a + 0.05, k), (b - 0.05, k)] if lod == 1 else [(a, k)] if k % 3 == 0 else []
    return out


def face_grid(s, lod):
    q = Cols(s)
    c, n, H = q.c, q.n, q.H
    G, tone, U = [], [], []
    for z, k in rows_for(lod):
        brow = lod == 0 and z > BEDS[k + 1] - 0.1
        z = z + (0.55 * vnoise(s / 14, s * 0 + (k if z < (BEDS[k] + BEDS[k + 1]) / 2 else k + 1) * 2.3, 51)) * smooth(0.5, 6.0, z - q.fl) * (0 if z < 1.5 else 1)      # (no bed lies dead level)
        zz = np.minimum(z, H)                                         # (above its brow a column is drawn no more)
        d, gap = q.face(zz, k)
        if brow:
            d = d + 0.16                                              # (a bed's brow, worn)
        over = z > H
        if over.any() and G:
            d = np.where(over, np.maximum(d, 0) * 0 + last, d)
        last = d
        G.append(np.stack([c[0] + n[:, 0] * d, c[1] + n[:, 1] * d, zz], 1))
        deep = np.clip(gap / 5.0, 0, 1)[:, None]
        stain = (1 + 0.10 * vnoise(s / 7, s * 0 + z / 11, 29))[:, None]
        tone.append(HUE[k] * stain * (1 - 0.34 * deep) * (0.90 + 0.12 * smooth(0, 10, zz - q.fl))[:, None])
        U.append(np.stack([s, zz + 0.25 * d], 1) * UV)
        if over.all():
            break
    if not (z > H).all():
        G.append(np.stack([c[0] + n[:, 0] * last, c[1] + n[:, 1] * last, H], 1)), tone.append(tone[-1]), U.append(np.stack([s, H], 1) * UV)
    nice = len(G)
    dep, bx, by, zb = foot_line(q)
    # ---- its top: a worn brow, blown sand on it, then down its back in rough steps to the desert
    for r in [0.05, 0.22, 0.45, 0.62, 0.8, 1.0] if lod == 0 else [0.2, 0.55, 1.0] if lod == 1 else [0.4, 1.0]:
        d = last + (dep - last) * r
        z = H + (zb - H) * smooth(0.18, 1.0, r) + 0.45 * smooth(0, 0.05, r) * (1 - r) + np.sin(np.pi * r) * (1.6 * planes(s / 7, r * 2.6 + s * 0, 41, 0.6) + 0.9 * vnoise(s / 4, r * 5 + s * 0, 43))
        G.append(np.stack([c[0] + n[:, 0] * d, c[1] + n[:, 1] * d, z], 1))
    return np.array(G), np.array(tone), np.array(U), nice


def foot_line(q):
    dep = q.c[4] * (1 + 0.22 * vnoise(q.s / 11, q.s * 0, 23)) * (0.4 + 0.6 * q.end)
    bx, by = q.c[0] + q.n[:, 0] * dep, q.c[1] + q.n[:, 1] * dep
    return dep, bx, by, np.minimum(ground(bx, by), q.H) - 2.2


def columns(s0, s1, lod):
    step = [1.35, 3.0, 7.0][lod]
    s = list(np.linspace(s0, s1, max(2, round((s1 - s0) / step)) + 1))
    if lod < 2:
        for c in CUTS:
            for q in ((c - 1.1, c, c + 1.1) if lod == 0 else (c,)):
                if s0 + 0.3 < q < s1 - 0.3:
                    s = [v for v in s if abs(v - q) > step * 0.42 or v in (s0, s1)] + [q]
    return np.array(sorted(s))


def solid(m, s0, s1):
    """What stops a body: the wall as it stands at a body's height, straight up to its brow, then its back."""
    s = np.linspace(s0, s1, max(2, round((s1 - s0) / 0.8)) + 1)
    q = Cols(s)
    d0 = np.minimum(q.face(q.fl + 0.8)[0], q.face(q.fl + 2.2)[0]) + 0.1
    dep, bx, by, zb = foot_line(q)
    rows = []
    for d, z in ((d0, s * 0 - 2.0), (d0 + 0.2, q.H), (np.maximum(d0 + 1.2, dep * 0.4), q.H * 0.85 + zb * 0.15), (dep, zb)):
        rows.append([V((q.c[0][j] + q.n[j, 0] * d[j], q.c[1][j] + q.n[j, 1] * d[j], z[j])) for j in range(len(s))])
    for A, B in zip(rows, rows[1:]):
        for j in range(len(s) - 1):
            m.poly('po_solid', [A[j], A[j + 1], B[j + 1], B[j]])


def cliff(i):
    def mk(lod):
        m = T.Mesh(lod)
        s0, s1 = S[-1] * i / N_CH, S[-1] * (i + 1) / N_CH
        s = columns(s0, min(S[-1], s1 + (0.0 if i == N_CH - 1 else 0.02)), lod)
        G, tone, U, nice = face_grid(s, lod)
        K.sheet(m, 'po_rock', G[:nice], uv=U, crease=30, tone=tone)
        B = G[nice - 1:]
        top = 3 if lod == 0 else 2
        flat = np.stack([B[..., 0] + B[..., 2] * .35, B[..., 1] + B[..., 2] * .6], -1)
        K.sheet(m, 'po_sand', B[:top + 1], uv=flat[:top + 1] * 0.6, crease=50)
        side = np.stack([np.broadcast_to(s[None], B.shape[:2]), B[..., 2]], -1)
        if len(B) > top + 1:
            K.sheet(m, 'po_rock', B[top:], uv=side[top:] * UV, crease=36)
        for e, col in ((0, 0), (N_CH - 1, -1)):                       # the ring's two ends, closed (the gate's cliff stands against them)
            if i == e:
                p = [V(q) for q in G[:, col]]
                c = V((sum(q.x for q in p) / len(p), sum(q.y for q in p) / len(p), 4.0))
                for a, b in zip(p, p[1:] + p[:1]):
                    if (a - b).length > 1e-4:
                        m.poly('po_rock', [a, b, c] if col else [b, a, c])
        rng = random.Random(i + 60)                                   # what has fallen from it
        q = Cols(np.linspace(s0 + 1, s1 - 1, 200))
        d, _ = q.face(q.fl + 0.6)
        for _k in range([26, 9, 0][lod]):
            j = rng.randrange(200)
            sj = q.s[j]
            if any(abs(sj - r) < 3.6 for r, zr, kind in ROOMS if kind == 'door') or any(abs(sj - r) < 7.4 for r in MASKS):
                continue
            r = rng.uniform(0.3, 1.0) ** 1.5 * 1.7 if lod == 0 else rng.uniform(0.8, 1.7)
            e = d[j] - rng.uniform(-0.2, 0.55) * r
            C.boulder(m, (q.c[0][j] + q.n[j, 0] * e, q.c[1][j] + q.n[j, 1] * e, q.fl[j] - 0.1), (r * rng.uniform(.9, 1.4), r, r * rng.uniform(.7, 1.1)), rng, 'po_rock' if rng.random() < 0.6 else 'po_block', rng.uniform(.88, 1.08))
        if lod == 0:
            solid(m, s0, s1)
        return m
    return mk


if __name__ == '__main__':
    for piece in T.OPT['piece'].split(','):
        L.reset()
        K.save(piece, cliff(int(piece.split('_')[1])), T.OUT, None, prefix='po', swap=C.SWAP, back=C.BACK)
