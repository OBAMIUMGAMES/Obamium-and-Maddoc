"""Po-Koro sculpted: solids as fields of distance (numpy), meshed and thinned. No part is stuck on another: domes grow into each other."""
import math
import numpy as np
from scipy import ndimage as ndi
from skimage.measure import marching_cubes
import fast_simplification as fs

F = np.float32
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)

_vol = {}
def noise(x, y, z, seed=0):
    """Smooth noise in about [-1, 1], one bump to a unit; repeats every 32."""
    if seed not in _vol: _vol[seed] = np.random.default_rng(seed + 900).uniform(-1, 1, (32, 32, 32)).astype(F)
    c = np.stack(np.broadcast_arrays(x, y, z)).astype(F)
    return ndi.map_coordinates(_vol[seed], c.reshape(3, -1) % 32, order=1, mode='grid-wrap').reshape(c.shape[1:]) if c.size > 4e6 else ndi.map_coordinates(_vol[seed], c.reshape(3, -1) % 32, order=2, mode='grid-wrap').reshape(c.shape[1:])

class Grid:
    def __init__(g, lo, hi, h):
        g.lo, g.h = np.array(lo, float), h; g.n = np.maximum(2, np.ceil((np.array(hi, float) - g.lo) / h).astype(int) + 1)
        g.ax = [(g.lo[k] + h * np.arange(g.n[k])).astype(F) for k in range(3)]
    def xyz(g, box=None):
        s = g.slices(box) if box is not None else (slice(None),) * 3
        a = [g.ax[k][s[k]] for k in range(3)]
        return a[0][:, None, None], a[1][None, :, None], a[2][None, None, :]
    def slices(g, box):
        lo, hi = np.array(box, float); i = np.clip(np.floor((lo - g.lo) / g.h).astype(int), 0, g.n - 1); j = np.clip(np.ceil((hi - g.lo) / g.h).astype(int) + 1, 1, g.n)
        return tuple(slice(a, max(a + 1, b)) for a, b in zip(i, j))
    def full(g, v=99.0): return np.full(g.n, v, F)
    def at(g, D, p, order=1): return ndi.map_coordinates(D, ((np.asarray(p, float) - g.lo) / g.h).T, order=order, mode='nearest')

def mesh(g, D, target=None, clip_z=None, agg=4, keep=0.0):
    """The surface D = 0: (points, triangles), thinned to about `target` triangles; loose crumbs dropped."""
    v, f, _, _ = marching_cubes(D, 0.0, spacing=(g.h,) * 3, allow_degenerate=False); v = v + g.lo; f = f[:, ::-1]
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); c = v[f].mean(1)[::97]; m = n[::97] / np.maximum(np.linalg.norm(n[::97], axis=1, keepdims=True), 1e-12)
    if np.median(g.at(D, c + m * g.h) - g.at(D, c - m * g.h)) < 0: f = f[:, ::-1]
    if keep:
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
        _, lab = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(len(v),) * 2), directed=False)
        cnt = np.bincount(lab[f[:, 0]]); f = f[cnt[lab[f[:, 0]]] > keep * len(f)]
    if clip_z is not None: f = f[v[f][:, :, 2].max(1) > clip_z]
    if target and len(f) > target: v, f = fs.simplify(v.astype(F), f.astype(np.int32), target_count=int(target), agg=agg)
    v = np.asarray(v, float); f = np.asarray(f, int); a = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1); return v, f[a > 1e-9]

def corner_normals(v, f, crease=40.0):
    """Each triangle's three normals: smooth but over edges sharper than `crease` degrees."""
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); fu = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    c = f.reshape(-1); o = np.argsort(c, kind='stable'); fc = o // 3; s = c[o]; cos = math.cos(math.radians(crease)); out = np.zeros((len(c), 3))
    st = np.flatnonzero(np.r_[True, s[1:] != s[:-1]]); cnt = np.diff(np.r_[st, len(s)])
    for k in np.unique(cnt):
        b = st[cnt == k]; i = b[:, None] + np.arange(k); q = fc[i]; U = fu[q]; W = fn[q]
        ok = np.einsum('nik,njk->nij', U, U) > cos; out[o[i].reshape(-1)] = np.einsum('nij,njk->nik', ok.astype(float), W).reshape(-1, 3)
    return (out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)).reshape(-1, 3, 3)

def occlusion(g, D, p, n, reach=(0.25, 0.6, 1.3, 2.6), floor=None):
    """How open the sky is over each point: the field sampled out along its normal."""
    o = np.ones(len(p))
    for k, r in enumerate(reach):
        q = p + n * r; d = g.at(D, q)
        inside = np.all((q > g.lo + g.h) & (q < g.lo + g.h * (g.n - 2)), 1); d = np.where(inside, d, r)
        if floor is not None: d = np.minimum(d, q[:, 2] - floor + .15)
        o *= 1 - 0.42 * np.clip(1 - d / r, 0, 1)
    return np.clip(o, 0.12, 1)

SHADE = np.array([0.50, 0.42, 0.50])          # what is left where no sky reaches: rose and blue, as the painted cliffs' shadows
def lit(tone, ao): ao = np.asarray(ao)[..., None]; return tone * (SHADE + (1 - SHADE) * ao)

class Out:
    """A piece: triangles by material, with their corners' normals and colours."""
    def __init__(o): o.d = {}; o.uv = {}
    def add(o, mat, P, N, C, U=None):
        q = o.d.setdefault(mat, [[], [], [], []]); P = np.asarray(P, F).reshape(-1, 3); q[0].append(P); q[1].append(np.asarray(N, F).reshape(-1, 3)); C = np.asarray(C, F); q[2].append(np.broadcast_to(C, P.shape) if C.ndim == 1 else C.reshape(-1, 3))
        if U is not None: q[3].append(np.asarray(U, F).reshape(-1, 2))
    def tri(o): return {k: sum(len(p) for p in v[0]) // 3 for k, v in o.d.items()}
    def save(o, name, out='p/'):
        d = {}
        for m, (p, n, c, u) in o.d.items():
            d[m + '|p'], d[m + '|n'], d[m + '|c'] = np.concatenate(p), np.concatenate(n), np.concatenate(c)
            if u: d[m + '|u'] = np.concatenate(u)
        np.savez(out + name + '.npz', **d); print('PIECE', name, o.tri(), flush=True)
    def surface(o, mat, g, D, target, tone=1.0, crease=40, floor=0.0, paint=None, clip_z=None, reach=(0.25, 0.6, 1.3, 2.6), keep=0.0, pick=None, agg=4):
        """The field's surface; `tone`: a colour or f(points, normals); `paint(p, n, colour)` last; `pick(centre, normal)` -> which triangles go to another material [(mat, mask)]."""
        v, f = mesh(g, D, target, clip_z, keep=keep, agg=agg); N = corner_normals(v, f, crease); P = v[f]
        flat, nn = P.reshape(-1, 3), N.reshape(-1, 3); ao = occlusion(g, D, flat, nn, reach, floor)
        c = np.broadcast_to(np.asarray(tone(flat, nn) if callable(tone) else tone, float), (len(flat), 3)) if not np.isscalar(tone) else np.full((len(flat), 3), float(tone))
        c = lit(c, ao)
        if paint: c = paint(flat, nn, c)
        c = c.reshape(-1, 3, 3); todo = np.ones(len(f), bool)
        for m2, sel, fc in (pick(P.mean(1), np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])) if pick else ()):
            sel = sel & todo; todo &= ~sel; o.add(m2, P[sel], N[sel], c[sel] * fc)
        o.add(mat, P[todo], N[todo], c[todo]); return v, f
