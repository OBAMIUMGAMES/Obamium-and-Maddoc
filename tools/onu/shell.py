#!/usr/bin/env python3
"""The caves of plan.py worked out for Blender (cave.py): the rock's broken face as a distance grid, the floors cut along their streets,
where spikes hang and stand and where loose rock lies.

    python3 tools/onu/shell.py <out.npz>
"""
import os
import sys
import time

import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan as P  # noqa: E402

t0 = time.time()
say = lambda *a: print(f'{time.time() - t0:6.1f}s', *a, flush=True)
x, y, z = (np.arange(P.LO[i], P.HI[i], P.VOX) for i in range(3))
A = P.hollow(x, y, z)
say('hollow', A.shape)
pp = np.stack(np.meshgrid(x, y, indexing='ij'), -1)
F, S, D = P.floor(pp).astype(np.float32), P.streets(pp).astype(np.float32), P.plan(pp)[0].astype(np.float32)
# where the floor itself is rock cut in steps (the mine's bowl, the terraces, the chasm) the grid makes it; elsewhere it lies a little
# under the floor laid by itself
dug = (P.ledge(pp) > 0) | ((np.hypot(pp[..., 0] - P.PIT['c'][0], pp[..., 1] - P.PIT['c'][1]) < 25.5)) | (F < -10)
q, _ = P.line(pp, P.CHASM['p'])
dug |= q < P.CHASM['w'] + 1.5
base = np.where(dug, ndi.gaussian_filter(F, 0.7), F - 1.2)
A = np.maximum(A, base[..., None] - z[None, None])
# the bridge is a bridge: the chasm runs on under it
i0, i1 = [int((v - P.LO[0]) / P.VOX) for v in (-152.0, -140.0)]
j0, j1 = [int((v - P.LO[1]) / P.VOX) for v in (-50.0, -26.0)]
f0 = float(F[int((-146 - P.LO[0]) / P.VOX), int((-38 - P.LO[1]) / P.VOX)])
hole = np.maximum(np.hypot(y[j0:j1, None] + 38.0, np.maximum(z[None] - (f0 - 8.0), 0) * 1.25) - 8.0, z[None] - f0 + 1.6)
A[i0:i1, j0:j1] = np.where((z < f0 - 1.0) & (z > f0 - P.CHASM['deep']), np.minimum(A[i0:i1, j0:j1], hole[None]), A[i0:i1, j0:j1])
del q

# the rock's face: broken along planes, two sizes, and ledges where its beds lie; quiet where people have built
near = np.argwhere(np.abs(A) < 3.2)
p = near * P.VOX + P.LO
say('near the face', len(p))


def broken(p, size, amp, seed, tall=1.5):
    r = np.random.default_rng(seed)
    s = np.array([size, size, size * tall])
    n = np.ceil((P.HI - P.LO) / s).astype(int) + 1
    c = (np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3) + r.uniform(0.1, 0.9, (n.prod(), 3))) * s + P.LO
    g = r.normal(size=c.shape) * [1, 1, 0.45]
    g /= np.linalg.norm(g, axis=1, keepdims=True)
    o = r.uniform(-1, 1, len(c))
    _, i = cKDTree(c / s).query(p / s, workers=-1)
    return amp * np.clip(0.75 * o[i] + ((p - c[i]) * g[i]).sum(1) / size * 1.5, -1.3, 1.3)


i, j, k = near.T
bed = (p[:, 2] + 0.9 * P.wob(p[:, :2], 17) + 0.5 * P.wob(p[:, [0, 2]], 7)) / 5.5
bed = bed - np.floor(bed)
disp = broken(p, 6.5, 1.15, 1) + broken(p, 2.6, 0.34, 2) + 0.55 * np.where(bed < 0.82, bed / 0.82, (1 - bed) / 0.18)
up = p[:, 2] - F[i, j]
tun = np.full(len(p), 1e9)
for T in P.WAYS.values():
    tun = np.minimum(tun, P.line(p[:, :2], T['p'])[0] - T['w'])
quiet = np.where(tun < 1.5, 0.42, 1.0) * np.where(dug[i, j] & (up < 2.0), 0.30, 1.0) * np.clip(0.35 + up / 6.0, 0.35, 1.0)
A[i, j, k] += disp * quiet
say('broken')
# room to stand and walk over the terraces and up their stairs, whatever the rock does there
G = P.ledge(pp)
wall = P.oval(pp, (0, 0), (62, 50))
zz = z[None, None]
for top in np.unique(G[G > 0]):
    i, j = np.nonzero((G == top) & (wall < -0.1))
    A[i, j] = np.minimum(A[i, j], np.maximum(np.maximum(wall[i, j][:, None] + 0.35, z[None] - top - 5.6), top + 0.25 - z[None]))
ang = P.angle(pp)
for a0, a1 in P.FOOTS:                                                    # and before the dwellings that stand on the ground
    i, j = np.nonzero((wall < -0.1) & (wall > -9.0) & (ang > a0 - 1.0) & (ang < a1 + 1.0))
    A[i, j] = np.minimum(A[i, j], np.maximum(np.maximum(wall[i, j][:, None] + 0.35, z[None] - 5.4), F[i, j][:, None] + 0.25 - z[None]))
for a, b, w in P.ups():
    a2, b2 = np.array(a[:2]), np.array(b[:2])
    e = (b2 - a2) / np.hypot(*(b2 - a2))
    d, t = P.seg(pp, a2 - e * 1.5, b2 + e * 2.5)
    i, j = np.nonzero(d < w / 2 + 1.0)
    step = np.clip(a[2] + (((pp[i, j] - a2) @ e) / np.hypot(*(b2 - a2))) * (b[2] - a[2]), a[2], b[2])[:, None]
    A[i, j] = np.minimum(A[i, j], np.maximum(np.maximum(d[i, j][:, None] - w / 2 - 0.6, z[None] - step - 5.4), step + 0.4 - z[None]))
del zz
A = np.clip(A, -3, 3).astype(np.float32)

# the floor laid by itself, cut along the streets' edges: (a: paved, b: earth), 1 m
step = 2
fx, fy = x[::step], y[::step]
g = np.stack(np.meshgrid(fx, fy, indexing='ij'), -1)
f, s, d = F[::step, ::step], S[::step, ::step], D[::step, ::step]
dg = dug[::step, ::step]
open_ = ndi.minimum_filter(A, (5, 5, 1))
lvl = np.clip(((F - P.LO[2]) / P.VOX).astype(int) + 2, 0, len(z) - 1)
air = np.take_along_axis(open_, lvl[..., None], 2)[..., 0][::step, ::step] < 0.3
polys = {0: [], 1: []}
for a in range(len(fx) - 1):
    for b in range(len(fy) - 1):
        q = [(a, b), (a + 1, b), (a + 1, b + 1), (a, b + 1)]
        if not any(air[c] for c in q) or all(dg[c] for c in q):
            continue
        v = [(fx[c[0]], fy[c[1]], f[c]) if not dg[c] else (fx[c[0]], fy[c[1]], f[c] if abs(f[c] - f[q[0]]) < 0.6 else np.nan) for c in q]
        if any(np.isnan(w[2]) for w in v):
            good = [w[2] for w in v if not np.isnan(w[2])]
            v = [(w[0], w[1], good[0] if np.isnan(w[2]) else w[2]) for w in v]
        t = [s[c] for c in q]
        for side in (0, 1):
            sg = 1 if side == 0 else -1
            out = []
            for m in range(4):
                n = (m + 1) % 4
                ta, tb = t[m] * sg, t[n] * sg
                if ta <= 0:
                    out.append(v[m])
                if (ta < 0 < tb) or (tb < 0 < ta):
                    e = ta / (ta - tb)
                    out.append(tuple(v[m][r] + (v[n][r] - v[m][r]) * e for r in range(3)))
            if len(out) >= 3:
                polys[side].append(out)
say('floor', len(polys[0]), len(polys[1]))
flat = {}
for side in (0, 1):
    flat[f'poly{side}'] = np.array([c for q in polys[side] for c in q], np.float32)
    flat[f'count{side}'] = np.array([len(q) for q in polys[side]], np.int32)

# spikes: hung where the roof is open rock, stood where the floor is out of the way; often one above the other
r = np.random.default_rng(12)
hang, stand, rocks = [], [], []
solid_up = lambda i, j, k0: next((k for k in range(k0, len(z)) if A[i, j, k] > 0), None)
SPIKES = {'city': (95, 3.0, 7.5), 'park': (70, 2.0, 5.5), 'terrace': (40, 2.0, 6.0), 'ussalry': (55, 1.6, 4.5), 'mine': (55, 2.0, 6.0),
          'lava': (26, 1.2, 3.6), 'stars': (34, 1.4, 4.5), 'nests': (22, 0.8, 2.4)}
for name, (n, lo, hi) in SPIKES.items():
    R = P.ROOMS[name]
    got = tries = 0
    while got < n and tries < n * 40:
        tries += 1
        a, m = r.uniform(0, 2 * np.pi), np.sqrt(r.uniform(0.02, 1.0))
        c = np.array([R['c'][0] + R['r'][0] * m * np.cos(a), R['c'][1] + R['r'][1] * m * np.sin(a)])
        i, j = ((c - P.LO[:2]) / P.VOX).astype(int)
        if D[i, j] > -1.0 or P.doors(c):
            continue
        kt = solid_up(i, j, int((F[i, j] + 2 - P.LO[2]) / P.VOX))
        if kt is None or any(np.hypot(*(c - h[:2])) < 0.55 * (h[3] + 1) for h in hang):
            continue
        room = z[kt] - F[i, j]
        L = min(r.uniform(lo, hi) * (1.35 if r.random() < 0.2 else 1), room - 6.5)
        if L < 0.8:
            continue
        hang.append((*c, z[kt], L, L * r.uniform(0.17, 0.27), r.integers(1 << 30), r.integers(1, 4)))
        got += 1
clear = ndi.minimum_filter(S, 5)
for name, n, lo, hi in (('city', 34, 1.2, 3.6), ('park', 34, 1.0, 3.6), ('terrace', 18, 1.0, 3.0), ('ussalry', 24, 0.8, 2.6), ('mine', 26, 1.0, 3.4), ('lava', 14, 0.8, 2.4), ('stars', 26, 0.8, 3.0), ('nests', 14, 0.6, 1.8)):
    R = P.ROOMS[name]
    got = tries = 0
    while got < n and tries < n * 80:
        tries += 1
        a, m = r.uniform(0, 2 * np.pi), r.uniform(0.80, 0.985) if r.random() < 0.8 or name == 'city' else r.uniform(0.3, 0.8)
        c = np.array([R['c'][0] + R['r'][0] * m * np.cos(a), R['c'][1] + R['r'][1] * m * np.sin(a)])
        i, j = ((c - P.LO[:2]) / P.VOX).astype(int)
        L = r.uniform(lo, hi)
        w = L * r.uniform(0.24, 0.36)
        if D[i, j] > -w * 0.8 or clear[i, j] < w + 1.2 or dug[i, j] or any(np.hypot(*(c - h[:2])) < h[4] + w + 0.5 for h in stand):
            continue
        if P.doors(c):
            continue
        q = np.array([[c]])
        if name == 'ussalry' and abs(P.oval(q, P.TRACK['c'], P.TRACK['r'])[0, 0]) < 5.5:
            continue
        if any(np.hypot(c[0] - o['c'][0], c[1] - o['c'][1]) < o['r'] + 1.5 for o in P.POOLS.values()) or P.line(q, P.STREAM['p'])[0][0, 0] < 3:
            continue
        stand.append((*c, F[i, j], L, w, r.integers(1 << 30), r.integers(1, 4)))
        got += 1
# loose rock (the Quaternius pack's) at the walls' foot, singly and in heaps
for i, j in r.permutation(np.argwhere((D < -0.6) & (D > -2.6) & (clear > 1.6) & ~dug))[:9000]:
    c = pp[i, j]
    if len(rocks) >= 150:
        break
    if any(np.hypot(*(c - h[:2])) < 5.0 for h in rocks) or any(np.hypot(*(c - h[:2])) < h[4] + 1.0 for h in stand) or P.doors(c):
        continue
    for m in range(r.integers(1, 4)):
        s_ = r.uniform(0.35, 0.95) * (1.0 if m == 0 else 0.45)
        e = c + (r.normal(0, 1.1, 2) if m else 0)
        rocks.append((*e, F[i, j] - 0.15 * s_, s_, s_ * 1.4, r.integers(1 << 30), r.integers(1, 5)))
say('spikes', len(hang), len(stand), 'rocks', len(rocks))
np.savez(sys.argv[1], A=A, lo=P.LO, vox=P.VOX, floor=F, dug=dug, open=D, paved=S, hang=np.array(hang, float), stand=np.array(stand, float), rocks=np.array(rocks, float), **flat)
