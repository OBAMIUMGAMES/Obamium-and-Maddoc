"""The Matoran's tools and arms, taken from the owner's Studio models (raw parts only in tools/.cache/owner/arms) and made ready to place:
the plastic rod cut off (a haft of wood takes its place), what cannot be seen left out, faces turned outward, few triangles.
    PYTHONPATH=... python3 ta_arms.py            -> tools/landmarks/ta_arms.npz
Each is laid along x, its head at +x, flat in xy, in metres for a Matoran of 1.74 m."""
import os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, '../../.cache/owner/arms')
OUT = os.path.join(HERE, '../ta_arms.npz')
MM = .4                                                                    # a drawing unit, in mm
# name: (which way its head lies, triangles to keep, metres a mm)
ARMS = dict(hammer=(1, 520, .019), icepick=(-1, 300, .019), drill=(-1, 860, .019), saw=(-1, 860, .019), trident=(-1, 520, .019), bident=(-1, 460, .019), firestaff=(-1, 900, .019),
            smallblade=(-1, 520, .0125), mahriblade=(-1, 560, .015), chronstaff=(1, 760, .017))
MASKS = ('hau', 'kaukau', 'pakari', 'akaku', 'miru', 'kakama')


def solid(T, h=.24, close=2, cut=None, keep=None):
    """One closed skin round all the parts, from a fine grid: nothing inside, no gap, every face outward."""
    from scipy import ndimage as nd
    from skimage.measure import marching_cubes
    lo = T.reshape(-1, 3).min(0) - 6 * h
    n = np.ceil((T.reshape(-1, 3).max(0) - lo) / h).astype(int) + 7
    G = np.zeros(n, bool)
    e = np.linalg.norm(T - np.roll(T, 1, 1), axis=2).max(1)
    m = np.clip(np.ceil(e / (h * .6)).astype(int), 1, 400)
    for k in np.unique(m):
        q = T[m == k]
        i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1), indexing='ij')
        ok = i + j <= k
        u, v = i[ok] / k, j[ok] / k
        for z in range(0, len(q), max(1, 2000000 // len(u))):
            t = q[z:z + max(1, 2000000 // len(u))]
            P = t[:, None, 0] * (1 - u - v)[None, :, None] + t[:, None, 1] * u[None, :, None] + t[:, None, 2] * v[None, :, None]
            c = ((P - lo) / h).astype(int).reshape(-1, 3)
            G[c[:, 0], c[:, 1], c[:, 2]] = True
    G = nd.binary_dilation(G, iterations=close)
    lab, _ = nd.label(~G)
    G = nd.binary_erosion(lab != lab[0, 0, 0], iterations=close)
    if cut:                                                                # (the Guard's spear has two prongs: the middle one goes)
        G[int((cut[0] - lo[0]) / h):, int((-cut[1] - lo[1]) / h):int((cut[1] - lo[1]) / h) + 1] = False
    if keep:                                                               # (a part sawn off whole, its cut closed: keep(x, y, z) of its places)
        G &= keep(*(lo[i] + h * (np.arange(G.shape[i]) + .5).reshape([-1 if j == i else 1 for j in range(3)]) for i in range(3)))
    lab, k = nd.label(G, np.ones((3, 3, 3)))                               # (crumbs go)
    size = nd.sum(G, lab, range(1, k + 1))
    G = np.isin(lab, 1 + np.flatnonzero(size > size.max() * .04))
    V, F, *_ = marching_cubes(nd.gaussian_filter(G.astype('f4'), .8), .45)
    V = V * h + lo + h / 2
    P = V[F]
    if (P[:, 0] * np.cross(P[:, 1], P[:, 2])).sum() < 0:
        F = F[:, ::-1]
    return V, F


def few(V, F, target):
    import fast_simplification as fs
    for agg in (3, 5, 7):
        if len(F) > target * 1.05:
            V, F = fs.simplify(V.astype('f4'), F.astype('i4'), target_count=target, agg=agg)
    return V, F


def creased(V, F, deg=38):
    P = V[F]
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    a = np.linalg.norm(n, axis=1)
    F, P, n = F[a > 1e-7], P[a > 1e-7], n[a > 1e-7]
    u = n / np.linalg.norm(n, axis=1)[:, None]
    at = [[] for _ in range(len(V))]
    for i, f in enumerate(F):
        for v in f:
            at[v].append(i)
    N, c = np.zeros_like(P), np.cos(np.radians(deg))
    for i, f in enumerate(F):
        for j, v in enumerate(f):
            q = np.array(at[v])
            s = n[q[u[q] @ u[i] > c]].sum(0)
            N[i, j] = s / max(np.linalg.norm(s), 1e-9)
    return P, N


def one(name):
    way, target, scale = ARMS[name]
    T = np.load(f"{RAW}/{name.replace('bident', 'trident')}.npz")['v'].astype(float) * MM
    q = T.reshape(-1, 3)
    o = np.argsort(-(q.max(0) - q.min(0)))
    T = T[:, :, o]
    T[..., 0] *= way
    x = T[..., 0]
    end = T[(x < x.min() + 1.2).any(1)].reshape(-1, 3)
    end = end[end[:, 0] < x.min() + 1.2]
    c = (end.max(0) + end.min(0)) / 2
    T[..., 1:] -= c[1:]
    T[..., 0] -= x.min()
    L = T[..., 0].max()
    r = np.hypot(T[..., 1], T[..., 2])
    T = T[~((r < 2.75).all(1) & (T[..., 0].min(1) < L * .40))]
    P, N = creased(*few(*solid(T, cut=(L * .775, 3.4) if name == 'bident' else None), target))
    P = P * scale
    print(name, len(T), '->', len(P), 'long %.2f, head from %.2f, wide %.2f..%.2f, thick %.2f' % (L * scale, P[..., 0].min(), P[..., 1].min(), P[..., 1].max(), np.ptp(P[..., 2])), flush=True)
    return name, P.astype('f4'), N.astype('f4')


def relief(name, n=44):
    """A mask seen from the front, as heights 0..1 on an n x n square, -1 where there is no mask."""
    T = np.load(f'{RAW}/mask_{name}.npz')['v'].astype(float)
    q = T.reshape(-1, 3)
    lo, hi = q.min(0), q.max(0)
    s = max(hi[0] - lo[0], hi[1] - lo[1])
    m = n * 3
    X = (T[..., 0] - (lo[0] + hi[0]) / 2) / s * m * .98 + m / 2
    Y = (T[..., 1] - (lo[1] + hi[1]) / 2) / s * m * .98 + m / 2
    Z = -T[..., 2]                                                         # (its face looks to -z)
    D = np.full((m, m), -1e9)
    for a, b, z in zip(X, Y, Z):
        x0, x1, y0, y1 = int(max(0, np.floor(a.min()))), int(min(m - 1, np.ceil(a.max()))), int(max(0, np.floor(b.min()))), int(min(m - 1, np.ceil(b.max())))
        if x1 < x0 or y1 < y0:
            continue
        gy, gx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        d = (b[1] - b[2]) * (a[0] - a[2]) + (a[2] - a[1]) * (b[0] - b[2])
        if abs(d) < 1e-9:
            continue
        u = ((b[1] - b[2]) * (gx - a[2]) + (a[2] - a[1]) * (gy - b[2])) / d
        v = ((b[2] - b[0]) * (gx - a[2]) + (a[0] - a[2]) * (gy - b[2])) / d
        w = 1 - u - v
        z_ = np.where((u > -.02) & (v > -.02) & (w > -.02), u * z[0] + v * z[1] + w * z[2], -1e9)
        D[y0:y1 + 1, x0:x1 + 1] = np.maximum(D[y0:y1 + 1, x0:x1 + 1], z_)
    ok = D > -1e8
    a, b = np.percentile(D[ok], 4), D[ok].max()
    H = np.where(ok, np.clip((D - a) / (b - a), 0, 1), -1)
    return name, H.astype('f4')


if __name__ == '__main__':
    only = sys.argv[1:]
    out = dict(np.load(OUT)) if only and os.path.exists(OUT) else {}
    with ProcessPoolExecutor(4) as ex:
        for n, P, N in ex.map(one, only or ARMS):
            out[n + '|p'], out[n + '|n'] = P, N
        if not only:
            for n, H in ex.map(relief, MASKS):
                out['mask|' + n] = H
    np.savez_compressed(OUT, **out)
    print(os.path.getsize(OUT) // 1000, 'kB')
