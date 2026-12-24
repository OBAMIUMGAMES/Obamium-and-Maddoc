"""What is walked: from every triangle drawn, the floors one over another at each half metre and the roof over each. -> x/walk.npz (model frame), a check of what can be reached"""
import json, math, sys, numpy as np, time
import onu_plan as L, under_plan as U
from scipy import ndimage as ndi
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import breadth_first_order
t0 = time.time(); H = .5; X0, Y0, NX, NY = -270., -308., 1153, 1281; HEAD = 1.9; STEP = .32
q = np.load('x/solid.npz'); T = q['t'].astype(np.float64); K = q['k']; keep = (K < 9); W = T[K == 3], T[K == 4]; solid_ = keep & (K != 3) & (K != 4); T, K = T[solid_], K[solid_]
# a shelf's stair is walked as the slope its steps make, its low wall a wall
for p in json.load(open('plan_world.json'))['put']:
    if p[0] != 'stair': continue
    c, s = math.cos(p[4]), math.sin(p[4]); w = L.SW + .1; at = lambda u, v, z: [p[1] + c * u - s * v, p[2] + s * u + c * v, p[3] + z]; q4 = lambda a, b, c_, d: [[a, b, c_], [a, c_, d]]
    r = q4(at(-.4, -w, -.05), at(L.SL, -w, L.RISE), at(L.SL, w, L.RISE), at(-.4, w, -.05)) + q4(at(L.SL, -w, L.RISE), at(L.SL + .8, -w, L.RISE), at(L.SL + .8, w, L.RISE), at(L.SL, w, L.RISE)); T = np.concatenate([T, np.array(r, float)]); K = np.r_[K, np.ones(len(r), K.dtype)]
def raster(T, h, nx, ny):
    """Every grid point under every triangle: (cell, z, up)."""
    N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); l = np.linalg.norm(N, axis=1); ok = (l > 1e-9) & (np.abs(N[:, 2]) > .03 * l); src = np.flatnonzero(ok); T, N, l = T[ok], N[ok], l[ok]
    u = (T[:, :, 0] - X0) / h; v = (T[:, :, 1] - Y0) / h; a, b = np.ceil(u.min(1) - 1e-6).astype(int), np.floor(u.max(1) + 1e-6).astype(int); c, d = np.ceil(v.min(1) - 1e-6).astype(int), np.floor(v.max(1) + 1e-6).astype(int); a, c = np.maximum(a, 0), np.maximum(c, 0); b, d = np.minimum(b, nx - 1), np.minimum(d, ny - 1); w, e = b - a + 1, d - c + 1; g = (w > 0) & (e > 0); I = np.flatnonzero(g); cnt = (w * e)[I]; o = [[], [], [], []]
    for s in np.array_split(np.arange(len(I)), max(1, int(cnt.sum() // 6e6) + 1)):
        i = np.repeat(I[s], cnt[s]); k = np.arange(len(i)) - np.repeat(np.cumsum(cnt[s]) - cnt[s], cnt[s]); px = a[i] + k % w[i]; py = c[i] + k // w[i]; x, y = px - u[i, 0], py - v[i, 0]
        ux, uy, vx, vy = u[i, 1] - u[i, 0], v[i, 1] - v[i, 0], u[i, 2] - u[i, 0], v[i, 2] - v[i, 0]; D = ux * vy - uy * vx; r = (x * vy - y * vx) / D; t = (ux * y - uy * x) / D; m = (r >= -1e-6) & (t >= -1e-6) & (r + t <= 1 + 1e-6)
        i, r, t = i[m], r[m], t[m]; o[0].append(py[m] * nx + px[m]); o[1].append(T[i, 0, 2] + r * (T[i, 1, 2] - T[i, 0, 2]) + t * (T[i, 2, 2] - T[i, 0, 2])); o[2].append(N[i, 2] / l[i]); o[3].append(src[i])
    return [np.concatenate(x) for x in o]
C, Z, UP, SRC = raster(T, H, NX, NY); print('points', len(C), round(time.time() - t0, 1), 's')
# the sides of what stands about: every surface sampled closely, each sample at its nearest grid point
P = T[K >= 2]; m = np.ceil(np.linalg.norm(np.stack([P[:, 1] - P[:, 0], P[:, 2] - P[:, 1], P[:, 0] - P[:, 2]]), axis=2).max(0) / .22).clip(1, 60).astype(int); S = []
for k in np.unique(m): t = P[m == k]; i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); g = i + j <= k; r, s = i[g] / k, j[g] / k; S.append((t[:, 0, None] * (1 - r - s)[:, None] + t[:, 1, None] * r[:, None] + t[:, 2, None] * s[:, None]).reshape(-1, 3))
S = np.concatenate(S); ci = np.round((S[:, 0] - X0) / H).astype(int); cj = np.round((S[:, 1] - Y0) / H).astype(int); g = (ci >= 0) & (cj >= 0) & (ci < NX) & (cj < NY); near = np.hypot(S[:, 0] - X0 - ci * H, S[:, 1] - Y0 - cj * H) < .24; g &= near; key = np.unique((cj[g] * NX + ci[g]) * 1024 + np.round((S[g, 2] + 60) / .15).astype(np.int64)); BC, BZ = key // 1024, (key % 1024) * .15 - 60
up = UP > .34; F_ = np.c_[C[up], Z[up]]; A = np.r_[np.c_[C, Z], np.c_[BC, BZ]]; o = np.lexsort((A[:, 1], A[:, 0])); A = A[o]; big = 1e4; kA = A[:, 0] * big + A[:, 1] + 100
f = np.lexsort((F_[:, 1], F_[:, 0])); F_ = F_[f]; i = np.searchsorted(kA, F_[:, 0] * big + F_[:, 1] + STEP + 100, 'left'); i = np.minimum(i, len(A) - 1); roof = np.where(A[i, 0] == F_[:, 0], A[i, 1], 99.); ok = (roof - F_[:, 1] >= HEAD) & (roof < 98); F_, roof = F_[ok], roof[ok]
last = np.r_[(F_[1:, 0] != F_[:-1, 0]) | (F_[1:, 1] - F_[:-1, 1] > STEP + .02), True]; c, z, r = F_[last, 0].astype(int), F_[last, 1], roof[last]; print('floors', len(c), round(time.time() - t0, 1), 's')
# which of them can be come to: up to a leap of 3.4 m, down any drop
xs, ys = X0 + (c % NX) * H, Y0 + (c // NX) * H; start = np.flatnonzero((np.hypot(xs, ys - 20) < 2) & (np.abs(z) < 1)); order = np.arange(len(c)); first = np.searchsorted(c, np.arange(NX * NY)); num = np.bincount(c, minlength=NX * NY); R, Cc = [], []; most = num.max()
for dc in (1, -1, NX, -NX):
    n = c + dc; g = (n >= 0) & (n < NX * NY)
    for k in range(most): h = g & (num[np.clip(n, 0, NX * NY - 1)] > k); a = order[h]; b = first[n[h]] + k; e = (z[b] <= z[a] + 3.4) & (r[b] > z[a] + .8) & (r[a] > z[b] + .8); R.append(a[e]); Cc.append(b[e])
G = csr_matrix((np.ones(sum(map(len, R)), np.int8), (np.concatenate(R), np.concatenate(Cc))), shape=(len(c),) * 2); seen = breadth_first_order(G, start[0], return_predecessors=False); m = np.zeros(len(c), bool); m[seen] = True; print('reached', m.sum(), 'of', len(c))
c, z, r = c[m], z[m], r[m]; num = np.bincount(c, minlength=NX * NY); first = np.searchsorted(c, np.arange(NX * NY)); print('floors one over another', np.bincount(num)[:9])
# the ground floor: the one people stand on when nothing is said of the height
gx, gy = X0 + (np.arange(NX * NY) % NX) * H, Y0 + (np.arange(NX * NY) // NX) * H; GR = np.full(NX * NY, -99.); has = np.flatnonzero(num); g = U.inhall(gx[has], gy[has]) > 0; GR[has[g]] = U.ground(gx[has[g]], gy[has[g]]); GR[has[~g]] = L.ground(gx[has[~g]], gy[has[~g]]); d = z - GR[c]; mz = np.hypot(gx[c] - U.MINE[0], gy[c] - U.MINE[1]) < 41; good = np.where(mz, z < 2.4, np.abs(d) < 2.4); score = np.where(good, z, -999.); best = np.full(NX * NY, -999.); np.maximum.at(best, c, score); base = (z == best[c]) & good
Lm = max(2, num.max()); FL = np.full((Lm, NX * NY), np.nan, np.float32); RF = FL.copy(); FL[0, c[base]] = z[base]; RF[0, c[base]] = r[base]; rest = np.flatnonzero(~base); k = np.ones(NX * NY, int)
for a in range(Lm):
    if not len(rest): break
    _, u = np.unique(c[rest], return_index=True); s = rest[u]; FL[k[c[s]], c[s]] = z[s]; RF[k[c[s]], c[s]] = r[s]; k[c[s]] += 1; rest = np.delete(rest, u)
FL = FL[:k.max()].reshape(-1, NY, NX); RF = RF[:k.max()].reshape(-1, NY, NX); print('layers', FL.shape, [int((~np.isnan(a)).sum()) for a in FL])
# water and fire, each metre
def sheet(t): a, b, _, _ = raster(t, 1., (NX - 1) // 2 + 1, (NY - 1) // 2 + 1); o = np.full(((NX - 1) // 2 + 1) * ((NY - 1) // 2 + 1), -99.); np.maximum.at(o, a, b); return np.where(o > -90, o, np.nan).reshape((NY - 1) // 2 + 1, -1)
# for the camera, each metre: only the rock and what is large, every hollow it can come to
m = (K == 1) | (K == 5); nx, ny = (NX - 1) // 2 + 1, (NY - 1) // 2 + 1; a, b, up_, _ = raster(T[m], 1., nx, ny); o = np.lexsort((b, a)); a, b, up_ = a[o], b[o], up_[o]; s = np.flatnonzero((a[1:] == a[:-1]) & (b[1:] - b[:-1] > 1.1) & (up_[:-1] > 0) & (up_[1:] < 0));      # (open only from a face that looks up to one that looks down: the rest is rock)
cc, cf, cr = a[s], b[s], b[s + 1]
gx, gy = X0 + (cc % nx) * 1., Y0 + (cc // nx) * 1.; n1 = np.bincount(cc, minlength=nx * ny); f1 = np.searchsorted(cc, np.arange(nx * ny)); R, Cc = [], []
for dc in (1, -1, nx, -nx):
    q = cc + dc; g = (q >= 0) & (q < nx * ny)
    for k in range(n1.max()): h = g & (n1[np.clip(q, 0, nx * ny - 1)] > k); e0 = np.flatnonzero(h); e1 = f1[q[h]] + k; e = np.minimum(cr[e0], cr[e1]) - np.maximum(cf[e0], cf[e1]) > 1.; R.append(e0[e]); Cc.append(e1[e])
G = csr_matrix((np.ones(sum(map(len, R)), np.int8), (np.concatenate(R), np.concatenate(Cc))), shape=(len(cc),) * 2); st = np.flatnonzero((np.hypot(gx, gy - 20) < 2) & (np.abs(cf) < 1)); mk = np.zeros(len(cc), bool); mk[breadth_first_order(G, st[0], return_predecessors=False)] = True; cc, cf, cr = cc[mk], cf[mk], cr[mk]; print('camera', len(cc), 'spans in', len(np.unique(cc)), 'metres')
np.savez('x/walk.npz', floor=FL, roof=RF, water=sheet(W[0]), lava=sheet(W[1]), x0=X0, y0=Y0, cc=cc, cf=cf, cr=cr, cn=(nx, ny)); print(round(time.time() - t0, 1), 's')
from PIL import Image
v = FL[0]; im = np.zeros((*v.shape, 3), np.uint8); im[~np.isnan(v)] = (90, 120, 90); im[np.isnan(v) & ~np.isnan(FL[1:]).all(0)] = (190, 90, 60); im[~np.isnan(v) & ~np.isnan(FL[1:]).all(0)] = (90, 110, 200); Image.fromarray(im[::-1]).save('v/walk.png')
