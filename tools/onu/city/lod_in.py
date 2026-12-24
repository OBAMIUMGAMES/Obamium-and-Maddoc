"""Every piece welded, its materials the game's, its pictures laid in its own frame -> x/<piece>.<group>.bin (n, m, verts x 11 float32: p n c u, tris uint32)"""
import math, json, sys, glob, os, numpy as np
from game_mats import *
LAND = ('hall_', 'cave_', 'mine_'); P = json.load(open('plan_world.json'))['put']; names = sorted({q[0] for q in P if not q[0].startswith(LAND)} | {'cage', 'liftrope'})
def write(f, V, T): open(f, 'wb').write(np.array([len(V), len(T)], np.uint32).tobytes() + V.astype(np.float32).tobytes() + T.astype(np.uint32).tobytes())
def weld(V, q=(2e-4, .02, .01, 2e-4)):
    s = np.repeat(1 / np.array(q), (3, 3, 3, 2)); k = np.round(V * s).astype(np.int64); _, i, inv = np.unique(k.view([('', k.dtype)] * 11).ravel(), return_index=True, return_inverse=True); return V[i], inv.reshape(-1, 3)
def corners(d, m):
    p, n, c = (d[f'{m}|{a}'].reshape(-1, 3).astype(np.float64) for a in 'pnc'); u = d[f'{m}|u'].reshape(-1, 2).astype(np.float64) if f'{m}|u' in d.files else np.zeros((len(p), 2)); return p, n, c, u
def soften(p, n, deg):
    """Corners that meet at an easy angle share one normal (fewer corners to hold; edges stay sharp)."""
    k = np.round(p / 2e-4).astype(np.int64); _, inv = np.unique(k.view([('', k.dtype)] * 3).ravel(), return_inverse=True); f = p.reshape(-1, 3, 3); N = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0]); a = np.linalg.norm(N, axis=1, keepdims=True); u = np.repeat(N / np.maximum(a, 1e-12), 3, 0); w = np.repeat(a, 3, 0); o = np.argsort(inv, kind='stable'); st = np.r_[0, np.flatnonzero(np.diff(inv[o])) + 1, len(o)]; out = n.copy(); c = math.cos(math.radians(deg))
    for i, j in zip(st[:-1], st[1:]):
        q = o[i:j]; G = u[q] @ u[q].T > c; v = G @ (u[q] * w[q]); out[q] = v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)
    return out
def laid(m, p, n, c, u):
    g, size, gain = MAT[m]; n = soften(p, n, 38) if m in ('onu_rockp', 'onu_slab', 'onu_iron', 'po_wood', 'po_slab') else n; c = c * gain * TINT.get(m, 1.)
    if g == 'land': u = np.c_[np.full(len(p), float(size)) if m not in ('onu_land', 'onu_land2') else u[:, 0], np.zeros(len(p))]
    elif size:
        t = p.reshape(-1, 3, 3); N = np.abs(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])); a = np.repeat(np.argmax(N * [1, 1, 1.02], 1), 3); q = p / size; u = np.where((a == 0)[:, None], q[:, [1, 2]], np.where((a == 1)[:, None], q[:, [0, 2]], q[:, [0, 1]])); u -= np.floor(u.min(0))
    return g, np.c_[p, n, c, u]
if __name__ == '__main__':
    tot = 0; [os.remove(f) for f in glob.glob('x/*') if not os.path.basename(f).startswith('@')]
    for n in names:
        d = np.load(f'p/{n}.npz'); G = {}
        for m in sorted({k.split('|')[0] for k in d.files}): g, V = laid(m, *corners(d, m)); G.setdefault(g, []).append(V)
        for g, L in G.items(): V, T = weld(np.concatenate(L)); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]; write(f'x/{n}.{g}.bin', V, T); tot += len(T)
    print(len(names), 'pieces', tot, 'triangles')
