"""The rock as one: every land piece in the world's frame, lit, its earth and its paving in its picture coordinates. land_in.py raw -> x/@<piece>.land.bin ; land_in.py cells -> x/@@<i>_<j>.land.bin"""
import sys, json, glob, os, numpy as np
import onu_plan as L
from scipy import ndimage as ndi
from game_mats import *; from lod_in import write, weld, corners
CELL = 32.
W = np.load('w_light.npz'); TOT = W['tot'].astype(np.float32); DIR = W['dir'].astype(np.float32); WLO = W['lo']; WC = float(W['c'])
def _mouths():
    """where each tunnel opens on the island: the way out, and the colour of the day there"""
    import under_plan as U; C = dict(po=(1., .78, .50), ta=(1., .50, .28), south=(.72, .86, .52), ko=(.66, .84, 1.), pn=(.80, .86, .80)); O = []
    for w in U.MOUTHS: P = np.array(U.WAYS[w][0], float); d = P[-1, :2] - P[-2, :2]; d /= np.linalg.norm(d); a = P[-1, :2]; O.append((np.array([a[0] - d[0], a[1] - d[1], float(U.ground(*(a - d * U.MOUTH_IN))) + 2.6]), np.array(C[w])))
    return O
DIM = np.array([.125, .145, .175])                                        # what a place no light comes to still shows
DAY = _mouths()
def day(p, n):
    """the daylight that comes in at the mouths: over the last thirty metres of a tunnel, gone after them"""
    E = np.zeros((len(p), 3))
    for S, C in DAY:
        v = S - p; r = np.linalg.norm(v, axis=1); k = r < 34
        if k.any(): E[k] += C * (30. / (r[k] ** 2 + 13.) * np.clip((34 - r[k]) / 14, 0, 1) * (.42 + .75 * np.clip((v[k] * n[k]).sum(1) / np.maximum(r[k], .5), 0, 1)))[:, None]
    return E
def light(p, n, off=.95):
    q = ((p + n * off - WLO) / WC).T; D = day(p, n); e = np.stack([ndi.map_coordinates(TOT[..., i], q, order=1, mode='nearest') for i in range(3)], 1); d = np.stack([ndi.map_coordinates(DIR[..., i], q, order=1, mode='nearest') for i in range(3)], 1); s = np.maximum(np.linalg.norm(d, axis=1), 1e-3); nd = (d * n).sum(1) / s; return e * np.maximum(.16, 1 - .55 * s + 1.35 * s * nd)[:, None] + D + DIM
def road(p):
    d = np.hypot(p[:, 0], p[:, 1]) - 14.
    for S, w in L.STREETS: d = np.minimum(d, L.line(p[:, 0], p[:, 1], S) - 3.1)
    return np.where((p[:, 2] < 1) | ((p[:, 2] < 4.6) & (p[:, 1] < -36)), np.clip(d, -2, 2), 2.)
def place(q, p, n): c, s = np.cos(q[4]), np.sin(q[4]); R = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]); return p * q[5] @ R + np.array(q[1:4]), n @ R
MX = 2.5
def laps(P):
    """each piece with a lap along its open edges: a metre on past the edge and a little into the rock, behind the piece it meets, so no chink shows between two"""
    off = np.cumsum([0] + [len(v) for _, v, _ in P]); X = np.concatenate([v[:, :3] for _, v, _ in P]); T = np.concatenate([t + o for (_, _, t), o in zip(P, off)]); W = np.repeat(np.arange(len(P)), [len(t) for _, _, t in P])
    _, i = np.unique(np.round(X / .002).astype(np.int64), axis=0, return_inverse=True); i = i.ravel(); t = i[T]; ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); T = T[ok]; t = t[ok]; W = W[ok]
    e = np.concatenate([T[:, [0, 1, 2]], T[:, [1, 2, 0]], T[:, [2, 0, 1]]]); k = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); w = np.tile(W, 3); _, inv, c = np.unique(k, axis=0, return_inverse=True, return_counts=True); m = c[inv.ravel()] == 1; e = e[m]; w = w[m]; O = []
    for j, (_, V, T0) in enumerate(P):
        b = e[w == j] - off[j]
        if not len(b): O.append((V, T0)); continue
        A, B, C = V[b[:, 0]], V[b[:, 1]], V[b[:, 2]]; u = B[:, :3] - A[:, :3]; u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-6); o = A[:, :3] - C[:, :3]; o -= u * (o * u).sum(1, keepdims=True); o /= np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-6)
        n = np.cross(B[:, :3] - A[:, :3], C[:, :3] - A[:, :3]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); A2, B2 = A.copy(), B.copy(); d = o * 1.0 - n * .22; A2[:, :3] += d; B2[:, :3] += d; r = len(b); s = len(V)
        O.append((np.concatenate([V, A2, B2]), np.concatenate([T0, np.c_[b[:, 1], b[:, 0], np.arange(r) + s], np.c_[b[:, 1], np.arange(r) + s, np.arange(r) + s + r]])))
    return O
if __name__ == '__main__':
    if sys.argv[1] == 'raw':
        [os.remove(f) for f in glob.glob('x/@*')]; tot = 0; ALL = []
        for q in json.load(open('plan_world.json'))['put']:
            if not (q[0].startswith(('hall_', 'cave_')) or q[0].startswith('mine_')): continue
            d = np.load(f'p/{q[0]}.npz'); L_ = []
            for m in sorted({k.split('|')[0] for k in d.files}):
                p, n, c, u = corners(d, m); p, n = place(q, p, n); g, size, gain = MAT[m]; L_.append(np.c_[p, n, np.sqrt(np.clip(c * gain * light(p, n) / MX, 0, 1)), np.full(len(p), float(size)) if m not in ('onu_land', 'onu_land2') else u[:, 0], road(p)])
            V, T = weld(np.concatenate(L_)); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]; ALL.append((q[0], V, T))
        for (name, V, T), (V2, T2) in zip(ALL, laps(ALL)): write(f'x/@{name}.land.bin', V2, T2); tot += len(T2)
        print('land', tot)
    else:
        B = {}
        for f in sorted(glob.glob('x/@[!@]*.land.bin')):
            b = open(f, 'rb').read(); n, m = np.frombuffer(b, np.uint32, 2); V = np.frombuffer(b, np.float32, n * 11, 8).reshape(-1, 11); T = np.frombuffer(open(f[:-4] + '.0', 'rb').read(), np.uint32).reshape(-1, 3); c = V[T, :2].mean(1); k = np.floor(c / CELL).astype(int)
            for key in {tuple(x) for x in k}: B.setdefault(key, []).append(V[T[(k == key).all(1)]].reshape(-1, 11))
        for (i, j), X in B.items(): V, T = weld(np.concatenate(X).astype(np.float64), (1e-4, .01, .004, 1e-3)); write(f'x/@@{i}_{j}.land.bin', V, T)
        print(len(B), 'cells')
