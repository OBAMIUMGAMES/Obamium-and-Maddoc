"""open_edges.py: where the rock's skin is open (an edge with one side only), over all its pieces together"""
import glob, numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc
P = []
for f in sorted(glob.glob('x/@[!@]*.land.bin')):
    b = open(f, 'rb').read(); n, m = np.frombuffer(b, np.uint32, 2); V = np.frombuffer(b, np.float32, n * 11, 8).reshape(-1, 11); T = np.frombuffer(open(f[:-4] + '.0', 'rb').read(), np.uint32).reshape(-1, 3); P.append((f, V[:, :3], T))
off = np.cumsum([0] + [len(v) for _, v, _ in P]); V = np.concatenate([v for _, v, _ in P]); T = np.concatenate([t + o for (_, _, t), o in zip(P, off)]); W = np.repeat(np.arange(len(P)), [len(t) for _, _, t in P])
_, i = np.unique(np.round(V / .002).astype(np.int64), axis=0, return_inverse=True); t = i[T].reshape(-1, 3); ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); t = t[ok]; W = W[ok]; X = np.zeros((i.max() + 1, 3)); X[i] = V
E = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); w = np.tile(W, 3); k = np.sort(E, 1); u, inv, c = np.unique(k, axis=0, return_inverse=True, return_counts=True); inv = inv.ravel(); s = c[inv] == 1; B = E[s]; w = w[s]
n, l = cc(coo_matrix((np.ones(len(B)), (B[:, 0], B[:, 1])), shape=(len(X),) * 2), directed=False); lab = l[B[:, 0]]; L = np.linalg.norm(X[B[:, 0]] - X[B[:, 1]], axis=1); O = []
for q in np.unique(lab): m = lab == q; p = X[B[m]].reshape(-1, 3); O.append((L[m].sum(), p.min(0), p.max(0), {P[a][0][3:-9] for a in np.unique(w[m])}))
O.sort(key=lambda o: -o[0]); print(len(O), 'open edges, m in all', round(sum(o[0] for o in O)))
for o in O[:45]: print(round(o[0], 1), np.round(o[1], 1), np.round(o[2], 1), sorted(o[3]))
