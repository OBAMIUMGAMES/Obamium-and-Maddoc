"""Ko-Koro's ice: the two glaciers the village lies between, the block wedged over the Sanctum, the chasm before the gate and the
two bridges. Each a surface shaped by a function, not a set of blocks laid together: blades of ice that lean in over the
village, deep blue clefts between them, flutes down their faces, the bands of the years, snow on their backs.

    blender -b --factory-startup --python tools/landmarks/ko_ice.py -- <out_dir> --piece=glacier_0,...,glacier_9,block,chasm_0..3,bridge,thin

In the plan's own frame (data/ko_koro_plan.json; the ground behind the ice from the island's own heights, out/terrain.npz).
A glacier's look: https://www.nps.gov/mora/learn/nature/glacier-features.htm (seracs, crevasses, bands)."""
import json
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
import ta_city as T  # noqa: E402
import lmlib as L  # noqa: E402
from formlib import planes, smooth, vnoise  # noqa: E402
import world as W  # noqa: E402
import layout as LAY  # noqa: E402

P = K.P
N_CH = 10
RING = np.array(P['ring'])                                            # x, y, crest, lean, depth: a metre apart
S = np.arange(len(RING), dtype=float)
X0, Z0 = W.map_to_world(*LAY.SITES['ko_koro']['at'])
_t = np.gradient(RING[:, :2], axis=0)
_t /= np.hypot(*_t.T)[:, None]
OUTN = np.stack([-_t[:, 1], _t[:, 0]], 1)                             # out of the village
for _ in range(12):                                                   # (smoothed: the back of a bend must not cross itself)
    OUTN[1:-1] = (OUTN[:-2] + OUTN[1:-1] * 2 + OUTN[2:]) / 4
OUTN /= np.hypot(*OUTN.T)[:, None]


def ground(x, y):
    """The island's height over the plaza at a place of the plan."""
    if ground.h is None:
        ground.h = np.load(f'{W.OUT}/terrain.npz')['h']
    u, v = (np.asarray(x, float) + X0 - W.X0) / W.CELL, (Z0 - np.asarray(y, float) - W.Z0) / W.CELL
    i, k = np.floor(u).astype(int), np.floor(v).astype(int)
    a, b, h = u - i, v - k, ground.h
    return (h[k, i] * (1 - a) + h[k, i + 1] * a) * (1 - b) + (h[k + 1, i] * (1 - a) + h[k + 1, i + 1] * a) * b - 136.0


ground.h = None


# ---- the blades: where one ends and the next begins (m along the ring), how high each stands and how it is set
_r = random.Random(5)
CUTS = [0.0]
while CUTS[-1] < S[-1] - 14:
    CUTS.append(CUTS[-1] + _r.uniform(11, 23))
CUTS[-1] = S[-1]
CUTS = np.array(CUTS)
TALL = np.array([_r.uniform(-0.14, 0.18) for _ in CUTS])
SKEW = np.array([_r.uniform(-0.40, 0.40) for _ in CUTS])
CUT = np.array([_r.choice((0.25, 0.5, 0.8, 1.0)) for _ in CUTS])                # how deep each cleft goes, and how wide it gapes
GAPE = np.array([_r.uniform(0.8, 2.4) for _ in CUTS])
T.FINER['ko_ice'] = 1.0                                              # (its own scale, next line)
UV = 0.36                                                             # (the ice's picture laid larger on what is seen from far)
ROOMS = [(int(np.argmin(np.hypot(RING[:, 0] - q['at'][0], RING[:, 1] - q['at'][1]))), q['z'], q['kind'], q['at'], q['n']) for q in P['rooms'] if min(np.hypot(RING[:, 0] - q['at'][0], RING[:, 1] - q['at'][1])) < 1.0]
# the way to the Drifts: straight through the ice, from the Sanctum's court (Z 8) out onto the snow behind
TUN_S = float(np.argmin(np.abs(RING[:, 0] - 47.0) + (RING[:, 1] < 40) * 99))
TUN_W, TUN_H, TUN_L, Z_IN = 3.4, 6.9, 27.0, P['Z'][3]
JAMB = 0.14                                                           # (the ice beside the tunnel runs on this far behind the ice over it: two sheets, and no crack or shred between them)
TUN_AT, TUN_D = RING[int(TUN_S), :2], OUTN[int(TUN_S)]
_y, _u = np.linspace(6.0, TUN_L, 43), np.linspace(-TUN_W - 0.6, TUN_W + 0.6, 9)
_hill = np.max([ground(TUN_AT[0] + TUN_D[0] * _y + TUN_D[1] * u, TUN_AT[1] + TUN_D[1] * _y - TUN_D[0] * u) for u in _u], 0)
# (its floor: level to y 5.5, then one even slope, as steep as keeps it clear of the hill it runs through; its height at the mouth)
Z_OUT = float(Z_IN + (TUN_L - 5.5) * ((_hill + 0.25 - Z_IN) / (_y - 5.5)).max())


def floor_at(s):
    """The village's floor at the ice's foot there: the plaza's, or a terrace's."""
    x, y = np.interp(s, S, RING[:, 0]), np.interp(s, S, RING[:, 1])
    Z = P['Z']
    f = np.where((y > -20) & (x < 34), Z[1], Z[0])
    f = np.where((x < -57) & (y > -20) & (y < 47), Z[2], f)
    f = np.where((y > 44) & (x > -66) & (x < 3.5), Z[3], f)
    f = np.where((x > 28) & (y > -8), Z[3], f)
    return f


# ---- over the Sanctum the two glaciers bend forward like breaking waves, and part in a crack behind it: the block that parted them
#      is wedged there. (columns s: where they begin to bend, the crack, where they end)
CR = float(np.argmin(np.hypot(RING[:, 0] - 105.0, RING[:, 1] - 20.0)))
BEND, REACH, SPRING = (CR - 50.0, CR + 48.0), 38.0, 27.0


def bend(s):
    """How far over the village the crest stands there (0..1 of REACH): its edge broken, blade by blade."""
    w = smooth(BEND[0], BEND[0] + 25, s) * smooth(BEND[1], BEND[1] - 25, s)
    return w * (0.97 + 0.16 * planes(s / 5.5, s * 0 + 3.3, 83, 0.6) + 0.07 * vnoise(s / 2.6, s * 0, 89))


def crack(s, z):
    """The crack between the two (0..1): narrow at its foot, gaping at the crest."""
    return smooth(38, 46, z) * np.exp(-((s - CR - 0.9 * np.sin(z * 0.5)) / (3.4 + 7.6 * np.clip((z - 42) / 26, 0, 1))) ** 4)


class Cols:
    """The ring over columns s: its line, the blades they belong to, the floor before them; `face(z)`: how far the ice stands back
    from the line (m, less: over the village) at heights z."""

    def __init__(q, s, hole=None):
        q.s = s
        q.hole = np.abs(s - TUN_S) < TUN_W if hole is None else np.full(len(s), hole)      # (over the tunnel the ice begins above its lintel)
        q.c = c = [np.interp(s, S, RING[:, k]) for k in range(5)]
        n = np.stack([np.interp(s, S, OUTN[:, k]) for k in (0, 1)], 1)
        q.n = n / np.hypot(*n.T)[:, None]
        q.i = i = np.clip(np.searchsorted(CUTS, s, 'right') - 1, 0, len(CUTS) - 2)
        q.a, q.b = CUTS[i], CUTS[i + 1]
        q.u = u = (s - q.a) / (q.b - q.a)
        q.big = big = smooth(3.0, 16.0, c[2])                         # (by the lookout the ice sinks to a kerb)
        q.end = smooth(0.0, 5.0, s) * smooth(S[-1], S[-1] - 5.0, s)
        q.H = c[2] * (1 + big * (TALL[i] + 0.12 * np.sin(np.pi * u) ** 0.8 - 0.06 + 0.26 * planes(s / 6.5, s * 0, 3, 0.7)))
        q.w = np.clip(bend(s), 0, 1.3)
        q.H = q.H * (1 - 0.8 * (q.w > 0) * smooth(0, 0.4, q.w)) + (c[2] + 9.0) * 0.8 * smooth(0, 0.4, q.w) + 0.0
        q.H = q.H - 15.0 * np.exp(-((s - CR) / 10.0) ** 4)
        q.left = u < 0.5
        q.cut, q.gape = np.where(q.left, CUT[i], CUT[i + 1]), np.where(q.left, GAPE[i], GAPE[i + 1])
        q.fl = floor_at(s)
        q.door = smooth(6.4, 4.4, np.abs(s - TUN_S))                  # (the way to the Drifts)

    def face(q, z):
        s, u, big, fl, H, i = q.s, q.u, q.big, q.fl, q.H, q.i
        over = np.clip((z - fl - 7.5) / np.maximum(H - fl - 7.5, 4), 0, 1)
        lean = -1.45 * q.c[3] * over ** 1.9 * (0.6 + 0.6 * np.sin(np.pi * u))           # in over the village, higher up
        ss = s + SKEW[i] * z * 0.5                                    # (the flutes slant)
        # (the clefts wander as they rise: columns would stand like a fence)
        wand = 2.2 * vnoise(z / 13, np.where(q.left, i, i + 1) * 7.3, 19) * smooth(0, 10, z - fl)
        cleft = np.abs(np.where(q.left, s - q.a, s - q.b) - wand)
        belly = -1.9 * big * np.sin(np.pi * np.clip(u, 0, 1)) ** 0.7 * smooth(0, 6, z - fl)
        gap = 5.0 * q.cut * big * np.exp(-(cleft / q.gape) ** 2) * (0.45 + 0.55 * smooth(0, 8, z - fl))
        fluted = np.abs(((ss / 2.7 + 0.35 * vnoise(ss / 6, z / 9, 7)) % 1) - 0.5) * 2
        d = lean + belly + gap + big * (0.45 * (1 - fluted ** 1.6) + 4.2 * planes(ss / 12.0, z / 15.0, 13, 0.7) + 2.0 * planes(ss / 5.2, z / 7.5, 11, 0.7)
                                        + 0.6 * planes(ss / 2.3, z / 3.4, 17, 0.7) + 0.18 * np.sin(z * 1.9 + 1.4 * vnoise(s / 9, z / 9, 5)))
        flat = q.door * smooth(fl + 12.0, fl + 8.4, z)                # what is cut into it keeps its face plain
        room, sum_, plain, calm = flat * 0, flat * 0, flat * 0, flat * 0
        for r, zr, kind, at, nr in ROOMS:                             # (round a room it lies plain, in the very plane its niche is cut for, and quiet about that)
            k = smooth(4.4, 2.7, np.abs(s - r)) * (smooth(zr + 7.4, zr + 4.6, z) * (z > zr - 4) if kind == 'door' else smooth(4.8, 2.6, np.abs(z - zr)))
            calm = np.maximum(calm, smooth(9.0, 4.0, np.abs(s - r)) * smooth(9.0, 5.0, np.abs(z - zr)))
            room, sum_ = np.maximum(room, k), sum_ + k
            plain = plain + k * ((at[0] - q.c[0]) * nr[0] + (at[1] - q.c[1]) * nr[1]) / np.minimum(q.n[:, 0] * nr[0] + q.n[:, 1] * nr[1], -0.5)
        plain = plain / np.maximum(sum_, 1e-6)
        d = np.maximum(d, np.where(z < fl + 7.0, 0.0, -9.0)) * (1 - flat) * (1 - 0.55 * calm)
        low = smooth(fl + 7.5, fl + 4.0, z)                           # (nothing leans over a street under 5 m)
        d = np.where(low > 0, np.maximum(d, -(1 - low) * 9), d) * q.end
        d, q.room = d * (1 - room) + plain * room, room
        return d, gap


def face_grid(s, rows, back, hole=None):
    """The glacier over columns s: rows of points from its foot up its face, over its crest and down its back."""
    q = Cols(s, hole)
    c, n, H, big, end, u = q.c, q.n, q.H, q.big, q.end, q.u
    G, tone, U = [], [], []
    z0 = np.where(q.hole, Z_IN + TUN_H, -3.0)
    Zs = np.array([z0 + (H - z0) * (1 - (1 - r) ** (1 + 0.75 * np.minimum(q.w, 1))) for r in rows])          # (closer together where it bends)
    if len(rows) > 20:                                                # (a row over and one under every room; those between go along, or it would tear)
        pins = []
        for r, zr, kind, *_ in ROOMS:
            near = np.abs(s - r)
            if near.min() < 4.4:
                row = Zs[:, near.argmin()]
                pins += [(1 + int(np.abs(row[1:-1] - zr - t).argmin()), zr + t, smooth(4.4, 1.5, near)) for t in TALL_[kind]]
        for j in range(len(s)):
            own = {}
            for k, t, w in pins:
                if w[j] > 0 and w[j] > own.get(k, (0, 0))[1]:
                    own[k] = ((t - Zs[k, j]) * w[j], w[j])
            if own:
                ks = sorted(own)
                Zs[:, j] += np.interp(np.arange(len(rows)), [max(0, ks[0] - 6)] + ks + [min(len(rows) - 1, ks[-1] + 6)], [0] + [own[k][0] for k in ks] + [0])
    for z in Zs:                                                      # ---- the face, from under the floor to the crest
        t = np.clip(z / np.maximum(H, 1), 0, 1)
        d, gap = q.face(z)
        up = np.clip((z - SPRING) / (H - SPRING), 0, 1)                # (the hollow of the wave: a quarter of an ellipse, ribbed)
        d = np.where(q.w > 0.05, np.maximum(d, -5), d)
        d = d - REACH * q.w * (1 - 0.93 * crack(s, z)) * (1 - np.sqrt(1 - (0.985 * up) ** 2))
        arc = up ** 3 * np.minimum(q.w, 1) * (1 - crack(s, z))
        rib = np.abs(((s / 4.6 + 0.5 * vnoise(s / 9, up * 3, 91)) % 1) - 0.5) * 2
        z_ = z + arc * (1 - 0.75 * smooth(0.93, 1.0, up)) * (1.5 * rib ** 1.5 + 2.2 * planes(s / 9.0, up * 5, 87, 0.7))
        G.append(np.stack([c[0] + n[:, 0] * d, c[1] + n[:, 1] * d, z_], 1))
        deep = np.clip(gap / 4.0, 0, 1)
        pale = smooth(0.15, 0.95, t + 0.25 * vnoise(s / 8, z / 7, 29))       # (old blue ice at the foot, white new ice above)
        pale = pale * (1 - 0.55 * np.clip(q.w, 0, 1) * smooth(0.25, 0.8, up)) + 0.35 * arc * smooth(0.9, 1.0, up)
        tone.append(np.stack([0.84 - 0.50 * deep + 0.42 * pale, 0.94 - 0.28 * deep + 0.24 * pale, 1.00 - 0.12 * deep + 0.12 * pale], 1) * (1 - q.room[:, None]) + np.array(K.WORN) * q.room[:, None])
        U.append(np.stack([s, np.zeros(len(s)) + z], 1) * UV)
    run = np.concatenate([np.zeros((1, len(s))), np.cumsum(np.linalg.norm(np.diff(np.array(G), axis=0), axis=2), 0)])
    k_ = np.minimum(q.w, 1)[None]
    U = [np.stack([s, v], 1) * UV for v in np.array(G)[..., 2] * (1 - k_) + (run + G[0][:, 2]) * k_]           # (along the ice, not straight up)
    crest_d = np.hypot(G[-1][:, 0] - c[0], G[-1][:, 1] - c[1]) * np.sign((G[-1][:, 0] - c[0]) * n[:, 0] + (G[-1][:, 1] - c[1]) * n[:, 1])
    nice = len(G)
    dep, bx, by, zb = foot_line(q)
    # ---- the snow on it: a lip over the crest, then down its back to the land
    lip = [(-0.55 * big, -0.75), (-0.75 * big, -0.05), (-0.45 * big, 0.55), (0.5, 0.95)]
    for k, dz in lip:
        w = 1 + 0.5 * vnoise(s / 2.6, s * 0 + dz, 31)
        d = crest_d + k * w
        G.append(np.stack([c[0] + n[:, 0] * d, c[1] + n[:, 1] * d, H + dz * (0.5 + 0.5 * big) * (w if dz < 0 else 1)], 1))
    calm = 1 - q.door
    for r in back:
        d = crest_d + 0.5 + (dep - crest_d - 0.5) * r
        z = (H + 0.95 * (0.5 + 0.5 * big)) * (1 - r ** 1.5) + zb * r ** 1.5 + np.sin(np.pi * r) * (1.4 * big * vnoise(s / 8, r * 2.6 + s * 0, 41) + big * 0.9 * planes(s / 9, r * 2.5 + s * 0, 43, 0.5)) * calm
        z = z + 8.0 * np.minimum(q.w, 1) * np.sin(np.pi * r ** 0.62) * (1 + 0.25 * vnoise(s / 7, r * 3 + s * 0, 93))      # (thick at its root)
        F = np.array(G[:nice])                                        # (never out through the face, however thin the ice is there)
        fd = (F[..., 0] - c[0]) * n[:, 0] + (F[..., 1] - c[1]) * n[:, 1]
        d = np.maximum(d, np.array([np.interp(min(z[j], F[-1, j, 2]), F[:, j, 2], np.maximum.accumulate(fd[::-1, j])[::-1]) for j in range(len(s))]) + 1.2 + 0.5 * r)
        G.append(np.stack([c[0] + n[:, 0] * d, c[1] + n[:, 1] * d, z], 1))
    return np.array(G), np.array(tone), np.array(U), nice


def foot_line(q):
    """Where its back meets the land: how far out, the place, the height (over the tunnel: its roof's edge)."""
    dep = q.c[4] * (1 + 0.25 * q.big * vnoise(q.s / 11, q.s * 0, 23) * (1 - q.door)) * (0.35 + 0.65 * q.end)
    dep = dep * (1 - q.door) + (TUN_L - 1.4) * q.door
    bx, by = q.c[0] + q.n[:, 0] * dep, q.c[1] + q.n[:, 1] * dep
    zb = np.minimum(ground(bx, by), q.H) - 2.5
    return dep, bx, by, np.where(q.hole, Z_OUT + TUN_H + 1.1, zb)


def rowset(lod):
    face = [30, 14, 6][lod]
    return np.linspace(0, 1, face + 1), np.linspace(0, 1, [8, 4, 2][lod] + 1)[1:]


WIDE, TALL_ = {'door': 1.35, 'window': 1.0}, {'door': (-0.4, 2.8), 'window': (-1.1, 1.0)}     # (what a room leaves open of the ice: half its width, from its foot to its top)


def columns(s0, s1, lod):
    """The columns of a stretch: even, but one in every cleft and one on each side of it."""
    step = [1.25, 2.8, 6.5][lod]
    s = list(np.linspace(s0, s1, max(2, round((s1 - s0) / step)) + 1))
    if lod < 2:
        for c in CUTS:
            for q in ((c - 1.0, c, c + 1.0) if lod == 0 else (c,)):
                if s0 + 0.3 < q < s1 - 0.3:
                    s = [v for v in s if abs(v - q) > step * 0.42 or v in (s0, s1)] + [q]
    if lod < 2:                                                       # (and by every room)
        at = [r + a * WIDE[kind] for r, _, kind, *_ in ROOMS for a in (-1, 0, 1)]
        s = list(K.with_columns(np.array(sorted(s)), at))
    for q in (TUN_S - TUN_W, TUN_S + TUN_W):      # (the tunnel's two jambs)
        if s0 < q < s1:
            s = [v for v in s if abs(v - q) > 0.6 or v in (s0, s1) or abs(abs(v - TUN_S) - TUN_W) < 1e-6] + [q]
    return np.array(sorted(s))


def solid(m, s0, s1):
    """What stops a body there (the piece's `ko_solid`: landmarksData.js): the face as it stands at a body's height, straight up to the
    crest, then its back. The ice that leans out overhead stops no one; the tunnel is left open."""
    for a, b in ((s0, min(s1, TUN_S - TUN_W)), (max(s0, TUN_S + TUN_W), s1)):
        if b - a < 0.3:
            continue
        s = np.linspace(a, b, max(2, round((b - a) / 0.8)) + 1)
        q = Cols(s)
        d0 = np.maximum(q.face(q.fl + 1.4)[0], q.face(q.fl + 2.6)[0]) + 0.1
        dep, bx, by, zb = foot_line(q)
        rows = []
        for d, z in ((d0, np.minimum(-2.0, q.H - 1)), (d0 + 0.15, q.H), (np.maximum(d0 + 1, dep * 0.45), q.H * 0.75 + zb * 0.25), (dep, zb)):
            rows.append([V((q.c[0][j] + q.n[j, 0] * d[j], q.c[1][j] + q.n[j, 1] * d[j], z[j])) for j in range(len(s))])
        for A, B in zip(rows, rows[1:]):
            for j in range(len(s) - 1):
                m.poly('ko_solid', [A[j], A[j + 1], B[j + 1], B[j]])


def glacier(i):
    def mk(lod):
        m = T.Mesh(lod)
        s0, s1 = S[-1] * i / N_CH, S[-1] * (i + 1) / N_CH
        s = columns(s0, min(S[-1], s1 + (0.0 if i == N_CH - 1 else 0.02)), lod)
        a, b = TUN_S - TUN_W, TUN_S + TUN_W
        parts = [(s[s <= a], False, a + JAMB, 1), (s[(s >= a) & (s <= b)], True, None, 0), (s[s >= b], False, b - JAMB, -1)]
        sheets = []
        for sp, over, on, end in parts:
            if len(sp) < 2:
                continue
            if on is not None and abs(sp[-1 if end > 0 else 0] - (a if end > 0 else b)) < 1e-6:
                sp = np.append(sp, on) if end > 0 else np.append(on, sp)
            G, tone, U, nice = face_grid(sp, *rowset(lod), over)
            # (the ring runs with the village on its right: seen from it, its columns run to the right)
            gone = None
            if lod == 0:                                              # (what is cut into it has its own ice: K.in_glacier)
                sm, zm = (sp[1:] + sp[:-1]) / 2, (G[:nice - 1, :-1, 2] + G[1:nice, 1:, 2]) / 2
                gone = np.any([(np.abs(sm - r)[None] < WIDE[kind]) & (zm > zr + TALL_[kind][0]) & (zm < zr + TALL_[kind][1]) for r, zr, kind, *_ in ROOMS], 0)
            K.sheet(m, 'ko_ice', G[:nice], uv=U, crease=34, tone=tone, flip=False, skip=gone)
            B = G[nice - 1:]
            K.sheet(m, 'ko_snow', B, uv=np.stack([B[..., 0] + B[..., 2] * .35, B[..., 1] + B[..., 2] * .6], -1), crease=60)
            sheets.append(G)
        G = np.concatenate(sheets, 1)
        for e, col in ((0, 0), (N_CH - 1, -1)):                       # the two ends of the ring, closed
            if i == e:
                p = [V(q) for q in G[:, col]]
                from mathutils.geometry import tessellate_polygon
                out = V((G[-1, col] - G[-1, 1 if col == 0 else -2]))      # (away from the ring)
                out.z = 0
                for t in tessellate_polygon([p]):
                    q = [p[a] for a in t]
                    m.poly('ko_ice', q if (q[1] - q[0]).cross(q[2] - q[0]).dot(out) > 0 else q[::-1])
        if lod == 0:                                                  # icicles under the lip, in runs
            solid(m, s0, s1)
            rng = random.Random(i + 40)
            e = [tuple(V(a) * 0.72 + V(b) * 0.28) for a, b in zip(G[nice], G[nice + 1])]
            run = []
            for q in e + [None]:                                      # (not on the kerb by the lookout)
                if q is not None and q[2] > 9:
                    run.append(q)
                else:
                    if len(run) > 2:
                        K.fringe(m, run, rng, 2.0, 0.42, size=2.6)
                    run = []
        return m
    return mk


def block(lod):
    """The block of ice that parted the two glaciers: broken in three, wedged in the crack between them behind the Sanctum."""
    m = T.Mesh(lod)
    c, n = np.array([np.interp(CR, S, RING[:, k]) for k in (0, 1)]), np.array([np.interp(CR, S, OUTN[:, k]) for k in (0, 1)])
    n /= np.hypot(*n)
    t = np.array([-n[1], n[0]])
    at = lambda a, b, z: V((c[0] + t[0] * a + n[0] * b, c[1] + t[1] * a + n[1] * b, z))
    # (each part: its outline as seen from the village, how far forward it stands)
    parts = [([(-2.0, 47.0), (1.8, 44.5), (4.0, 48.6), (5.4, 53.0), (0.9, 54.8), (-5.2, 52.4), (-3.9, 49.0)], 0.0),
             ([(-5.7, 53.1), (0.3, 55.6), (1.2, 58.6), (-0.7, 61.6), (0.0, 65.4), (-4.4, 66.6), (-7.4, 64.2), (-7.0, 58.4)], -1.6),
             ([(1.5, 55.6), (6.1, 53.8), (7.2, 58.2), (7.6, 62.4), (5.6, 65.0), (1.0, 64.4), (0.4, 61.6), (2.4, 58.6)], -0.5)]
    hollow = lambda z: -REACH * (1 - math.sqrt(max(0.0, 1 - min(0.97, max(0.0, (z - SPRING) / (68.0 - SPRING))) ** 2)))       # (the wave's own hollow)
    rng = random.Random(11)
    for o, b0 in parts:
        o = np.array(o)
        mid = o.mean(0)
        def on(q, k, out):
            a_, z_ = mid + (q - mid) * k
            return at(a_, 0.5 * hollow(z_) + 0.5 * hollow(mid[1]) - out, z_)
        rim = [on(q, 1.0, b0 * -1 + 0.6 + rng.uniform(-0.6, 0.6)) for q in o]
        inn = [on(q, 0.78, b0 * -1 + 2.4 + rng.uniform(-0.6, 0.6)) for q in o]
        far = [at((mid + (q - mid) * 0.85)[0], hollow(mid[1]) + 13.0, (mid + (q - mid) * 0.85)[1]) for q in o]
        peak = on(mid + np.array([rng.uniform(-1, 1), rng.uniform(-1, 1)]), 1.0, b0 * -1 + 3.3)
        k = len(o)
        heart = at(mid[0], hollow(mid[1]) + 5.5, mid[1])
        def put(p, tone):
            nn = (p[1] - p[0]).cross(p[2] - p[0])
            if nn.length > 1e-6:
                p = p if nn.dot(sum(p, V((0, 0, 0))) / len(p) - heart) > 0 else p[::-1]
                e = max(range(3), key=lambda q: abs(nn[q]))
                m.poly('ko_ice', p, [((q[1] if e == 0 else q[0]) * UV, (q[1] if e == 2 else q[2]) * UV) for q in p], tone)
        for i in range(k):
            j = (i + 1) % k
            put([peak, inn[i], inn[j]], rng.uniform(1.22, 1.38))
            for tri in ([inn[i], rim[i], rim[j]], [inn[i], rim[j], inn[j]]):
                put(tri, rng.uniform(1.34, 1.52))
            put([rim[i], far[i], far[j]], 1.1)
            put([rim[i], far[j], rim[j]], 1.1)
            put([far[0], far[i], far[j]], 0.95)
    # ---- snow: on its top, and packed where the two glaciers hold it
    def drift(a, b, z, ra, rb, h):
        N, R = [(18, 6), (12, 4), (8, 2)][lod]
        G = []
        for i in range(R + 1):
            e = i / R
            r, up = math.cos(e * math.pi / 2) ** 0.8, math.sin(e * math.pi / 2)
            row = []
            for j in range(N):
                w = 2 * math.pi * j / N
                k = 1 + 0.22 * float(vnoise(np.array([a + 1.3 * math.cos(w)]), np.array([b + 1.3 * math.sin(w)]), 97)[0])
                row.append(tuple(at(a + ra * r * k * math.cos(w), b + rb * r * k * math.sin(w), z + h * up * k - 0.8 * (1 - e) * (1 + 0.5 * math.sin(3 * w)))))
            G.append(row)
        K.sheet(m, 'ko_snow', np.array(G), around=True, crease=70, flip=True)
    for q in ((-3.6, -14.5, 65.2, 4.4, 7.4, 2.2), (4.0, -13.0, 63.6, 4.0, 6.8, 2.0)):
        drift(*q)
    if lod == 0:
        rng = random.Random(3)
        for o, b0 in parts:
            low = sorted((q for q in o if q[1] < sum(p[1] for p in o) / len(o) - 1), key=lambda q: q[0])
            K.fringe(m, [tuple(at(a, hollow(z) + b0 + 0.2, z + 0.5)) for a, z in low], rng, 1.8, 0.4, size=1.8)
    return m


# ------------------------------------------------------------------------------------------------ the chasm and its bridges
def chasm_line():
    ch = np.array(P['chasm'], float)
    s = np.arange(ch[0, 0], ch[-1, 0] + 0.5, 1.0)
    g = lambda q, k: np.convolve(np.pad(q, 24, 'edge'), np.exp(-(np.arange(-24, 25) / k) ** 2 / 2) / np.exp(-(np.arange(-24, 25) / k) ** 2 / 2).sum(), 'valid')
    return s, g(np.interp(s, ch[:, 0], ch[:, 1]), 8), g(np.interp(s, ch[:, 0], ch[:, 2]), 6), g(np.interp(s, ch[:, 0], ch[:, 3]), 6)


def chasm(i, parts=4):
    """A stretch of the chasm's two walls, from their snowy lips to its floor."""
    def mk(lod):
        m = T.Mesh(lod)
        x, y, w, f = chasm_line()
        lo, hi = x[0] + (x[-1] - x[0]) * i / parts, x[0] + (x[-1] - x[0]) * (i + 1) / parts
        s = np.linspace(lo, hi, max(2, round((hi - lo) / [2.2, 4.5, 11][lod])) + 1)
        yy, ww, ff = np.interp(s, x, y), np.interp(s, x, w), np.interp(s, x, f)
        slope = np.gradient(yy, s)
        nn = np.stack([-slope, np.ones(len(s))], 1) / np.sqrt(1 + slope ** 2)[:, None]
        end = smooth(x[0], x[0] + 14, s) * smooth(x[-1], x[-1] - 8, s)
        for side in (1, -1):
            G, U, tone = [], [], []
            lipx, lipy = s + nn[:, 0] * side * (ww + 0.9), yy + nn[:, 1] * side * (ww + 0.9)
            top = ground(lipx, lipy)
            rows = np.linspace(0, 1, [17, 9, 4][lod])
            for r in rows:
                z = ff - 2.0 + (top - ff + 1.9) * r
                ss = s + side * 50
                d = 0.4 * (1 - r) + end * (2.6 * planes(ss / 10, z / 12, 81, 0.7) + 0.9 * planes(ss / 4, z / 5, 83, 0.7) + 1.1 * np.sin(np.pi * r) * vnoise(ss / 9, z / 14, 85) - 0.8)
                d = np.minimum(d, 1.2) if r < 0.9 else np.minimum(d, 0.0) * 0
                # (always before the ground's own wall, which goes down over 4.5 m inside the edge: matanui/ko_ground.py carve)
                t = np.interp(1 - r, smooth(0, 1, np.linspace(0, 1, 33)), np.linspace(0, 1, 33))
                off = ww - 0.4 - (4.5 * t + 1.0 * min(1.0, 5 * (1 - r))) - np.maximum(d, -0.2) * 0.9
                G.append(np.stack([s + nn[:, 0] * side * off, yy + nn[:, 1] * side * off, z], 1))
                U.append(np.stack([s, z], 1) * UV)
                k = 1 - r
                tone.append(np.tile([1.0 - 0.42 * k, 1.0 - 0.22 * k, 1.0 - 0.10 * k], (len(s), 1)))
            G, U, tone = np.array(G), np.array(U), np.array(tone)
            K.sheet(m, 'ko_ice', G, uv=U, crease=34, tone=tone, flip=side < 0)
            B = [G[-1]]
            for off, dz in ((-0.75, 0.06), (-0.35, 0.55), (0.9, 0.42), (2.8, -0.25)):
                q = ww + off + 0.3 * vnoise(s / 3, s * 0 + off, 91)
                px, py = s + nn[:, 0] * side * q, yy + nn[:, 1] * side * q
                bz = np.where(np.abs(px - P['bridge']['a'][0]) < 5.0, 0.25, 1.0)
                g = top if off < 1 else ground(px, py)
                B.append(np.stack([px, py, g + dz * (bz if dz > 0 else 1)], 1))
            B = np.array(B)
            K.sheet(m, 'ko_snow', B, uv=np.stack([B[..., 0], B[..., 1] + B[..., 2] * .5], -1), crease=70, flip=side < 0)
            if lod == 0:
                rng = random.Random(i * 7 + side)
                for a, b in zip(G[-1], G[-1][1:]):
                    if rng.random() < 0.5:
                        q = a + (b - a) * rng.random()
                        K.icicle(m, (q[0], q[1], q[2] - 0.1), rng.uniform(0.7, 2.6), rng, 0.13)
        return m
    return mk


def span(a, b, w, rise, deep, z, seed, posts=0, rail=0.0):
    """A bridge of ice a glacier left standing: a slab that swells at its ends, thin in the middle, snow trodden along its back."""
    def mk(lod):
        m = T.Mesh(lod)
        A, B = np.array(a, float), np.array(b, float)
        ln = np.hypot(*(B - A))
        d = (B - A) / ln
        n = np.array([-d[1], d[0]])
        k = [22, 10, 5][lod]
        t = np.linspace(0, 1, k + 1)
        e = np.abs(2 * t - 1)
        top = z + rise * (1 - e ** 2)
        hw = w / 2 * (1 + 0.55 * e ** 3 + 0.05 * vnoise(t * 9, t * 0, seed))
        thick = deep * (0.42 + 1.5 * e ** 2.4)
        sec = [(-0.10, -1.0), (0.42, -0.86), (0.80, -0.52), (1.02, -0.18), (0.97, 0.02)] if lod < 2 else [(0.0, -1.0), (1.0, -0.2), (0.97, 0.02)]
        prof = [(-u, v) for u, v in sec[::-1][:-1]] + [(-0.0, -1.0)] + sec[1:]
        G = []
        for u, v in prof:                                             # across the section, from its left edge under to its right
            rough = (0.55 * planes(t * ln / 3.2, u * 1.6 + t * 0, seed + 3, 0.6) + 0.25 * vnoise(t * ln / 1.6, u * 3 + t * 0, seed + 5)) * (v < -0.05)
            side = hw * u
            p = A[None] + (t * ln)[:, None] * d[None] + side[:, None] * n[None]
            G.append(np.column_stack([p, top + v * thick + rough * thick * 0.22]))
        G = np.array(G)
        uv = np.stack(np.broadcast_arrays((t * ln)[None], np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])[:, None]), -1)
        K.sheet(m, 'ko_ice', G, uv=uv, crease=36, tone=1.12, flip=True)
        # its back: trodden snow in the middle, two low banks at its edges
        bank = 0.42 if w > 4 else 0.26
        Q = []
        for u, h in ((-0.97, 0.02), (-0.99, bank * 0.8), (-0.86, bank), (-0.68, 0.10), (0.0, 0.05), (0.68, 0.10), (0.86, bank), (0.99, bank * 0.8), (0.97, 0.02)):
            p = A[None] + (t * ln)[:, None] * d[None] + (hw * u)[:, None] * n[None]
            wob = 1 + 0.5 * vnoise(t * ln / 2.2, t * 0 + u * 4, seed + 9)
            fade = np.where(e > 0.96, 0.3, 1.0)
            Q.append(np.column_stack([p, top + 0.03 + (h * wob * fade if h > 0.12 else h)]))
        Q = np.array(Q)
        K.sheet(m, 'ko_snow', Q, uv=np.stack([Q[..., 0], Q[..., 1]], -1), crease=70)
        if lod == 0:
            rng = random.Random(seed)
            for i in range(int(ln * 2.2)):
                q, s_ = rng.random(), rng.choice((-1, 1)) * rng.uniform(0.80, 1.0)
                h = np.interp(q, t, hw) * s_
                p = A + d * (q * ln) + n * h
                K.icicle(m, (p[0], p[1], np.interp(q, t, top) - np.interp(q, t, thick) * (0.55 if abs(s_) < 0.9 else 0.22)), rng.uniform(0.4, 1.9) * (1.4 if w > 4 else 0.7), rng, 0.09)
        return m
    return mk


def tunnel(lod):
    """The way through the ice (its frame: +y out, its mouth on the court at the middle, Z 0 there): ribbed blue walls, trodden snow,
    lightstones, and out in the Drifts a mouth of dressed ice under its own snow."""
    m = T.Mesh(lod)
    rng = random.Random(77)
    k = [14, 7, 3][lod]
    y = np.linspace(-0.3, TUN_L, k + 1)
    y[np.argmin(np.abs(y - 5.5))] = 5.5                               # (level to where the court's floor ends, then down)
    side = np.array([TUN_D[1], -TUN_D[0]])
    fz = -(Z_IN - Z_OUT) * np.clip((y - 5.5) / (TUN_L - 5.5), 0, 1)
    sec = T.arch(2 * TUN_W - 0.3, 6.3, [9, 6, 4][lod], pointed=0.12)
    G, tone, U = [], [], []
    for j, (px, pz) in enumerate(sec):
        ripple = (0.32 * planes(y / 2.4 + j * 0.0, np.full(len(y), j * 0.7), 151, 0.8) + 0.18 * (np.arange(len(y)) % 2)) * (0 if pz < 0.1 else 1) * smooth(-0.2, 1.4, y) * smooth(TUN_L, TUN_L - 1.6, y)
        r = 1 + ripple / 3.2
        G.append(np.stack([np.full(len(y), px * r), y, fz + (pz * (1 + (r - 1) * 0.6) if pz > 0 else -0.4)], 1))
        dim = 0.62 + 0.38 * np.abs(y / TUN_L * 2 - 1) ** 1.5
        tone.append(np.stack([dim * 0.85, dim * 1.0, dim * 1.08], 1))
        U.append(np.stack([y, np.full(len(y), float(j) * 1.3)], 1) * 0.6)
    K.sheet(m, 'ko_ice', np.array(G), uv=np.array(U), crease=30, tone=np.array(tone), flip=False)
    # its floor, trodden snow, banked at the sides
    F = []
    for u, h in ((-1.0, 0.45), (-0.80, 0.12), (-0.45, 0.02), (0.45, 0.02), (0.80, 0.12), (1.0, 0.45)):
        F.append(np.stack([np.full(len(y), u * TUN_W), y, fz + 0.05 + h * smooth(-0.2, 3.2, y)], 1))
    F = np.array(F)
    K.sheet(m, 'ko_snow', F, uv=F[..., :2], crease=80, tone=np.repeat((1.0 - 0.14 * smooth(1.0, 9.0, y))[None], len(F), 0), flip=True)
    # snow heaped from its threshold down to the Drifts' own ground and banked against both its cheeks: the land falls away to one side
    def bank(u, v):
        """Places across (u, of the half width) and out from the mouth (v, m): their x and the snow's height there."""
        x = u * TUN_W * (1 + 0.035 * np.maximum(v, 0))
        q = TUN_AT + (TUN_L + v)[:, None] * TUN_D + x[:, None] * side
        g = ground(q[:, 0], q[:, 1]) - Z_IN
        t = np.clip(v / 13.5, 0, 1)
        z = np.maximum((fz[-1] + 0.05) * (1 - t) + (g + 0.30) * t, g + 0.30)          # (clear of the ground, and dipping under it at its edge)
        k = 1.95 - 0.95 * smooth(1.6, 7.0, v)                         # (level past the arch and the ice beside it, then falling away)
        rim = np.maximum(np.clip((abs(u) - k) / (4.1 - k), 0, 1) ** 1.25, smooth(13.0, 17.0, v))
        z = z * (1 - rim) + (g - 0.8) * rim
        return x, np.where((v < 0) & (abs(u) < 1.3), np.interp(TUN_L + v, y, fz) - 0.25, z)          # (under its own floor)
    v = np.concatenate([[[-7.0, -4.5, -2.4], [-7.0, -3.0], [-7.0]][lod], np.linspace(-0.6, 17.0, [17, 9, 5][lod])])
    us = np.array([-4.1, -3.3, -2.6, -1.95, -1.45, -1.0, -0.4, 0.4, 1.0, 1.45, 1.95, 2.6, 3.3, 4.1]) if lod < 2 else np.array([-4.1, -1.95, -1.0, 1.0, 1.95, 4.1])
    A = np.array([np.stack([bank(u, v)[0], TUN_L + v, bank(u, v)[1]], 1) for u in us])
    K.sheet(m, 'ko_snow', A, uv=A[..., :2], crease=80, tone=np.ones(A.shape[:2]), flip=True)
    if lod == 0:
        for i in range(len(us) - 1):
            for j in range(len(v) - 1):
                m.poly('ko_solid', [V(A[i, j]), V(A[i + 1, j]), V(A[i + 1, j + 1]), V(A[i, j + 1])])
    for q, out, zq in ((-0.3, -1, fz[0]), (TUN_L, 1, fz[-1])):        # its two mouths
        M = K.place((0, q, zq), (0, out))
        K.roll(m, M, T.arch(2 * TUN_W - 0.3, 6.3, [9, 6, 4][lod], pointed=0.12), 0.0, 1.0, 0.6)
        K.roll(m, M, T.arch(2 * TUN_W - 0.3, 6.3, [9, 6, 4][lod], pointed=0.12), 0.95, 1.0, 0.30)
    from mathutils.bvhtree import BVHTree
    heap = BVHTree.FromPolygons([V(p) for r in A for p in r], [(i * len(v) + j, (i + 1) * len(v) + j, (i + 1) * len(v) + j + 1, i * len(v) + j + 1) for i in range(len(us) - 1) for j in range(len(v) - 1)])
    def lies(x, yy):
        """The snow's top there: this heap's or the Drifts' own."""
        q = TUN_AT + yy * TUN_D + x * side
        g = float(np.ravel(ground(*q))[0]) - Z_IN
        hit, n, *_ = heap.ray_cast(V((x, yy, 60.0)), V((0, 0, -1)))
        if hit and hit.z > g:
            return hit.z if abs(n.z) > 0.62 else -99.0                # (nothing stays lying on its steep edge)
        return g
    z1 = fz[-1]
    low = float(min(bank(u, np.array([-3.0, 0.0, 1.0]))[1].min() for u in (-2.6, 2.6)))
    for sx in (-1, 1):                                                # the outer mouth's cheeks and its hood of snow
        K.C.blade(m, (sx * (TUN_W + 1.4), TUN_L - 1.6), (1, 0.1 * sx), 3.4, 3.2, 8.8, rng, None, (-sx * 0.4, -0.4), -0.2 * sx, z0=min(z1 - 3.0, low - 1.5))
        if lod < 2:
            K.rubble(m, (sx * (TUN_W + 2.7), TUN_L + 0.5, 0), 1.7 if sx > 0 else 2.1, rng, 3, 6, (sx * 0.45, 1.0), lie=False, floor=lies)
    K.snowcap(m, (0, TUN_L - 0.45, z1 + 8.05), TUN_W + 2.0, 0.95, 1.5, rng, 0.5, 0.8, 1.0)
    ar = np.array([p for p in T.arch(2 * TUN_W - 0.3, 6.3, 12 if lod == 0 else 6, pointed=0.12) if p[1] > 1.0])      # (and the ice between its arch and that hood)
    ar = ar[np.argsort(ar[:, 0])]
    ar = np.vstack([[-TUN_W - 0.9, 1.5], ar, [TUN_W + 0.9, 1.5]])
    q_ = np.array([0.0, 0.4, 0.75, 1.0]) if lod < 2 else np.array([0.0, 1.0])
    K.sheet(m, 'ko_ice', np.array([[(x, TUN_L + 0.12 + 0.30 * planes(np.array([x * 0.7]), np.array([zz * 0.8]), 33, 0.8)[0] * (0 < t < 1), z1 + zz) for x, zz in ((x, z + (8.6 - z) * t) for x, z in ar)] for t in q_]),
            crease=30, tone=0.98, flip=True)
    # the ice it goes through, seen from the Drifts: a hump over its last stretch, between the two glaciers' ends
    yy, S_ = np.linspace(TUN_L - 11.0, TUN_L + 0.02, [9, 5, 2][lod]), []
    for j, (px, pz) in enumerate(T.arch(2 * TUN_W + 3.4, 8.3, [9, 6, 4][lod], pointed=0.10)):
        r = 1 + 0.07 * planes(yy / 2.6, np.full(len(yy), j * 0.8), 61, 0.8) * smooth(TUN_L, TUN_L - 1.5, yy)
        S_.append(np.stack([px * r, yy, np.interp(yy, y, fz) + (pz * r if pz > 0 else -3.0)], 1))
    K.sheet(m, 'ko_ice', np.array(S_), crease=30, tone=0.98, flip=True)
    K.icicles(m, [(-TUN_W, TUN_L + 0.65), (TUN_W, TUN_L + 0.65)], (0, 0, 0), z1 + 6.6, rng, 0.34, 1.5, 0.7)
    if lod < 2:
        for q in (0.22, 0.5, 0.78):                                   # lightstones set in its walls
            for sx in (-1, 1):
                yy = q * TUN_L + (1.2 if sx > 0 else -1.2)
                z = float(np.interp(yy, y, fz)) + 2.7
                n0 = len(m.f)
                K.shard(m, (sx * (TUN_W - 0.15), yy, z), (-sx * 0.8, 0, 0.7), 0.17, 0.62, rng, 'ko_warm_glow', 5, 0.95, 0.4, 0.05)
                K.facets(m, n0)
    if lod == 0:                                                      # where a body stands and what stops it
        for j in range(len(y) - 1):
            m.poly('ko_solid', [V((-TUN_W - .2, y[j], fz[j] + .03)), V((TUN_W + .2, y[j], fz[j] + .03)), V((TUN_W + .2, y[j + 1], fz[j + 1] + .03)), V((-TUN_W - .2, y[j + 1], fz[j + 1] + .03))])
        for sx in (-1, 1):
            m.box('ko_solid', (sx * (TUN_W + 1.0), TUN_L - 1.6, z1 + 2.6), (1.0, 1.7, 5.6), None, 1.0)
    return m


_b, _t2 = P['bridge'], P['thin']
MAKE = {**{f'glacier_{i}': glacier(i) for i in range(N_CH)}, **{f'chasm_{i}': chasm(i) for i in range(4)}, 'block': block, 'tunnel': tunnel,
        'bridge': span(_b['a'], _b['b'], _b['w'], _b['rise'], 3.6, 0.0, 101), 'thin': span(_t2['a'], _t2['b'], _t2['w'], _t2['rise'], 1.3, _t2['z'], 131)}

if __name__ == '__main__':
    print('TUNNEL', TUN_AT, TUN_D, 'out', TUN_AT + TUN_D * TUN_L, Z_OUT, flush=True)
    json.dump(dict(at=[round(float(v), 3) for v in TUN_AT], d=[round(float(v), 5) for v in TUN_D], l=TUN_L, z0=Z_IN, z1=round(Z_OUT, 2)), open(os.path.join(HERE, '..', 'matanui', 'data', 'ko_koro_tunnel.json'), 'w'))
    for piece in T.OPT['piece'].split(','):
        L.reset()
        K.save(piece, MAKE[piece], T.OUT, None, 9.0)
