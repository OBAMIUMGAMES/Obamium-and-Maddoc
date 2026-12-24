"""The owner's Matoran head and masks read as solids. voxel(name, h): the head as a field of distance at `h` metres a cell when it stands 1 m tall."""
import os, struct
import numpy as np
from scipy import ndimage as ndi
import fast_simplification as fs
B = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../.cache/owner/props/')
def head_tris():
    b = open(B + 'matoran_head.stl', 'rb').read(); n = struct.unpack('<I', b[80:84])[0]; a = np.frombuffer(b[84:84 + 50 * n], np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')])); return a['v'].reshape(-1, 3, 3).astype(float) / 33.52
def solid(T, lo, n, h):
    """Which cells lie within: crossings counted along z, x and y, by majority."""
    votes = np.zeros(n, np.int8)
    for ax in (2, 0, 1):
        o = [(ax + 1) % 3, (ax + 2) % 3, ax]; P = T[:, :, o]; l = np.array(lo)[o]; m = np.array(n)[o]; cnt = np.zeros((m[0], m[1], m[2] + 1), np.int16)
        for t in P:
            a, b, c = t; d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(d) < 1e-14: continue
            i0, i1 = np.ceil((t[:, 0].min() - l[0]) / h - .013), np.floor((t[:, 0].max() - l[0]) / h - .013); j0, j1 = np.ceil((t[:, 1].min() - l[1]) / h - .017), np.floor((t[:, 1].max() - l[1]) / h - .017)
            i0, j0 = max(i0, 0), max(j0, 0); i1, j1 = min(i1, m[0] - 1), min(j1, m[1] - 1)
            if i1 < i0 or j1 < j0: continue
            I, J = np.meshgrid(np.arange(i0, i1 + 1).astype(int), np.arange(j0, j1 + 1).astype(int), indexing='ij'); x, y = l[0] + (I + .013) * h, l[1] + (J + .017) * h
            u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d; v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; k = (u >= 0) & (v >= 0) & (u + v <= 1)
            if k.any(): z = a[2] + u[k] * (b[2] - a[2]) + v[k] * (c[2] - a[2]); np.add.at(cnt, (I[k], J[k], np.clip(np.ceil((z - l[2]) / h), 0, m[2]).astype(int)), 1)
        votes += np.transpose((np.cumsum(cnt, 2)[:, :, :-1] % 2 == 1), np.argsort(o)).astype(np.int8)
    return votes >= 2
_c = {}
def head(h=.0085):
    """(field, lo, h) of the head 1 tall, face to -y; metres of its own height."""
    if h not in _c:
        T = head_tris(); lo = T.reshape(-1, 3).min(0) - 6 * h; hi = T.reshape(-1, 3).max(0) + 6 * h; n = tuple(np.ceil((hi - lo) / h).astype(int) + 1); S = solid(T, lo, n, h); S = ndi.binary_closing(S, iterations=1)
        D = (ndi.distance_transform_edt(~S) - ndi.distance_transform_edt(S)).astype(np.float32) * h; _c[h] = (ndi.gaussian_filter(D, .8), lo, h)
    return _c[h]
def sample(p, h=.0085):
    D, lo, hh = head(h); q = (np.asarray(p, float) - lo) / hh; d = ndi.map_coordinates(D, q.reshape(-1, 3).T, order=1, mode='nearest').reshape(q.shape[:-1]); out = np.maximum(np.maximum(-q, q - (np.array(D.shape) - 1)), 0) * hh; return d + np.linalg.norm(out, axis=-1)
def mask(name, target):
    """A mask 1 tall, its middle at 0, its face to +y: (points, triangles)."""
    f = B + ('Bionicle_Masks_Turaga_-_5357876' if name.startswith(('Komau', 'Ruru', 'Mahiki', 'Rau', 'Matatu', 'Huna')) else 'Bionicle_Masks_Toa_Mata_-_4857386') + '/files/' + name + '.obj'; V, F = [], []
    for l in open(f):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '): q = [int(x.split('/')[0]) for x in l.split()[1:]]; F += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    V = np.array(V); F = np.array(F) - (1 if min(map(min, F)) > 0 else 0); _, ix, inv = np.unique(V.round(2), axis=0, return_index=True, return_inverse=True); F = inv.reshape(-1)[F]; V = V[ix]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    if len(F) > target: V, F = fs.simplify(V.astype(np.float32), F.astype(np.int32), target_count=target, agg=8)
    return np.asarray(V, float), np.asarray(F, int)
if __name__ == '__main__':
    import time, sys; t = time.time(); D, lo, h = head(); print(D.shape, round(time.time() - t, 1), 's', 'solid', float((D < 0).mean()))
    from PIL import Image
    s = D < 0; f = np.where(s.any(1), s.argmax(1), 0); im = np.where(s.any(1), 255 - 2.0 * f, 0).clip(0, 255).astype('uint8').T[::-1]; Image.fromarray(im).resize((im.shape[1] * 4, im.shape[0] * 4)).save('v/head.png')
    ims = []
    for n in ('Hau_HP', 'Kaukau_HP', 'Miru_HP', 'Kakama_HP', 'Pakari_new', 'Akaku_HP', 'Komau_HP'):
        V, F = mask(n, 6000); e = np.ptp(V, 0); print(n, e.round(1), len(F)); C = (V - V.min(0)) / e.max(); row = []
        for a, b, c, sg in ((0, 1, 2, 1), (0, 1, 2, -1), (0, 2, 1, 1), (0, 2, 1, -1)):
            Z = np.full((150, 150), -9.); T = C[F]
            w = np.random.default_rng(1).dirichlet((1, 1, 1), 40); P = np.einsum('kj,njd->nkd', w, T).reshape(-1, 3); i = (P[:, a] * 145).astype(int); j = 145 - (P[:, b] * 145).astype(int); np.maximum.at(Z, (j, i), P[:, c] * sg); row.append(np.where(Z > -9, 60 + 195 * (Z - Z[Z > -9].min()) / np.ptp(Z[Z > -9]), 0))
        ims.append(np.hstack(row))
    Image.fromarray(np.vstack(ims).astype('uint8')).save('v/masks.png')
