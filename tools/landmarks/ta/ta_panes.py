"""blender -b --factory-startup --python ta_panes.py -- <page folder> : what stands in front of a lit window or door, within 1.2 m of it.

Looks out of every pane of the city (model.json, model.bin) at nine places; the window's own bars and stones (its own piece, within .5 m) are
let pass. A line for each pane that is met: the piece, where, by what, how many of the nine. Observations only."""
import json
import sys

import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

D = sys.argv[sys.argv.index('--') + 1]
J, B = json.load(open(D + '/model.json')), np.fromfile(D + '/model.bin', np.uint8).tobytes()
vs, fs, own, panes, n = [], [], [], [], 0
for name, x, y, z, a, s in J['put']:
    if name.startswith(('land', 'cliff')):
        continue
    q = J['p'][name]
    R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]) * s
    for m in q['ms']:
        P = np.frombuffer(B, np.int16, m['v'] * 3, m['o'][0]).reshape(-1, 3) * q['s'] + q['c']
        I = np.frombuffer(B, np.uint32 if m['w'] else np.uint16, m['i'], m['o'][3]).reshape(-1, 3).astype(int)
        W = P @ R.T + [x, y, z]
        vs.append(W); fs.append(I + n); own += [f"{name} {m['m']} @{x:.1f},{y:.1f}"] * len(I); n += len(W)
        if m['m'] == 'ta_glow' and name.startswith('ta_') and name not in ('ta_lamp', 'ta_brazier'):
            t = W[I]
            N = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
            A = np.linalg.norm(N, axis=1)
            N /= np.maximum(A, 1e-9)[:, None]
            for i in np.nonzero((abs(N[:, 2]) < .3) & (A > .004))[0]:
                panes.append((name, (x, y), t[i].mean(0), N[i], A[i], np.round(N[i], 1)))
tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(fs).tolist())
G = {}
for name, at, c, N, A, k in panes:                                         # the triangles of one opening together
    for key, g in G.items():
        if key[0] == name and key[1] == at and np.linalg.norm(g[0][0] - c) < 1.9 and N @ g[0][1] > .95 and abs((g[0][0] - c) @ N) < .06:
            g.append((c, N)); break
    else:
        G[name, at, len(G)] = [(c, N)]
seen = {}
for (name, at, _), g in G.items():
    C, hits = np.array([q[0] for q in g]), {}
    N = V(g[0][1])
    mid = C.mean(0)
    for c in list(C) + [mid]:
        p, far = V(c) + N * .01, 1.2
        while far > 0:
            q, _n, i, d = tree.ray_cast(p, N, far)
            if q is None:
                break
            o = own[i]
            if not (o.startswith(name + ' ') and o.endswith(f'@{at[0]:.1f},{at[1]:.1f}') and (q - V(c)).dot(N) < .5):
                hits.setdefault(o, []).append((q - V(c)).dot(N))
                break
            p, far = q + N * .004, far - d - .004
    for o, k in hits.items():
        if len(k) > 1:
            print('PANE', name, np.round(mid, 1).tolist(), 'behind', o, f'{len(k)}/{len(C) + 1} from {min(k):.2f} m')
print('PANES', len(G))
