"""The hall itself: its rock, floor, shelves, columns, spires and what hangs from the roof, in one skin."""
import sys, time
import numpy as np
from scipy import ndimage as ndi
from po_form import Grid, Out, noise, smooth, smin, smax, F, mesh, corner_normals, occlusion
import onu_plan as L
t0 = time.time()
Q = float(sys.argv[1]) if len(sys.argv) > 1 else L.H; g = Grid(L.LO, L.HI, Q); X, Y, Z = g.xyz(); X2, Y2 = X[:, :, 0], Y[:, :, 0]
X2, Y2 = np.broadcast_arrays(X2, Y2); G = L.ground(X2, Y2).astype(F); lev = L.levels(X2, Y2)
A = np.full(g.n, 99., F)                                                # the air: less than 0
for i, ((cx, cy, cz), (a, b, c)) in enumerate(L.VAULTS):
    rh = np.hypot((X - cx) / a, (Y - cy) / b); u = (rh ** L.PW + np.abs((Z - cz) / c) ** L.PW) ** (1 / L.PW); A = np.minimum(A, ((u - 1) * (min(a, b, c) * .55 + .45 * (a + b + c) / 3)).astype(F))
nz = noise(X / 7, Y / 7, Z / 11, 61); A += 1.5 * nz                                                    # great bulges
A += .75 * noise(X / 11, Y / 11, Z / 2.6, 62)                                                            # beds, bellied one over another
rid = 1 - np.abs(noise(X / 2.5, Y / 2.5, Z / 16, 63)) * 2; A += .85 * rid * smooth(-1, 6, Z - G[:, :, None]) ; del rid                # flutes, as wet stone runs down
A += .28 * noise(X / 1.3, Y / 1.3, Z / 2.2, 64)
GATES = ((0, 53.5, 0, 1, 0, 8.6, 12.4), (70.4, 7.5, 1, .055, 0, 8.6, 12.4), (-68.8, 4.95, -1, .105, -.2, 8.6, 12.4), (62.0, -48.9, 17, -15.4, 0, 8.6, 12.4), (5.05, -94.2, 1.6, -9, 4, 7.7, 10.6))   # behind each arch the rock is dressed to meet it, and before it kept clear
def gate_(front):
    for x, y, dx, dy, z0, w, h in GATES:
        k = np.hypot(dx, dy); dx, dy = dx / k, dy / k; sl = g.slices(((x - 17, y - 17, z0 - 2), (x + 17, y + 17, z0 + 19))); xx, yy, zz = g.ax[0][sl[0]][:, None, None], g.ax[1][sl[1]][None, :, None], g.ax[2][sl[2]][None, None, :]
        v = (xx - x) * dx + (yy - y) * dy - .55 + .22 * noise(xx / 2.2, yy / 2.2, zz / 2.2, 67); u = -(xx - x) * dy + (yy - y) * dx; q = np.hypot(u / (w + 1.4), np.clip(zz - z0, 0, None) / (h + 1.4))
        if front: A[sl] = smin(A[sl], np.maximum(np.maximum(v, -7 - v), (np.hypot(u / (w + 1.2 - .5 * np.clip(-v, 0, 6) * .3), np.clip(zz - z0, 0, None) / (h + 1.2)) - 1) * w).astype(F), .5)
        else: A[sl] = smax(A[sl], np.minimum(np.minimum(v, 9 - v), (1.32 - q) * w).astype(F), 1.2)
gate_(False)
for a, b, w, h, z0, z1 in L.WAYS:
    d, t = L.seg(X2, Y2, a, b); f = (z0 + (z1 - z0) * t)[:, :, None]; d = d[:, :, None] + .5 * noise(X / 3, Y / 3, Z / 4, 65); s = h - w; A = np.minimum(A, (np.hypot(d, np.maximum(Z - f - s, 0) * 1.0) - w).astype(F))
gate_(True)
import json, os
if os.path.exists('plan.json'):
    for n, x, y, z, a, k in json.load(open('plan.json'))['niche']:                                       # room round each house against the wall
        m = n + 3; sl = g.slices(((x - m, y - m, z - 1), (x + m, y + m, z + k + 3))); xx, yy, zz = g.ax[0][sl[0]][:, None, None], g.ax[1][sl[1]][None, :, None], g.ax[2][sl[2]][None, None, :]; d = (np.sqrt(((xx - x) / n) ** 2 + ((yy - y) / n) ** 2 + (np.clip(zz - z, 0, None) / k) ** 2) - 1) * min(n, k); A[sl] = smin(A[sl], (d + .4 * noise(xx / 2.5, yy / 2.5, zz / 2.5, 66)).astype(F), .8)
S = A; del A                                                           # the rock: more than 0
r = np.random.default_rng(5)
roof = np.where(S < 0, Z, -99).max(2)                                   # the height of the roof
def spike(x, y, z0, z1, r0, r1, seed, rings=.10):
    """A tapering thing from z0 (thick) to z1."""
    global S
    m = r0 * 2.6 + 2; sl = g.slices(((x - m, y - m, min(z0, z1) - 1), (x + m, y + m, max(z0, z1) + 1))); xx, yy, zz = g.ax[0][sl[0]][:, None, None], g.ax[1][sl[1]][None, :, None], g.ax[2][sl[2]][None, None, :]; t = np.clip((zz - z0) / (z1 - z0), 0, 1); ln = abs(z1 - z0)
    q = np.hypot(xx - x - .25 * r0 * np.sin(zz / 3.1 + seed), yy - y - .25 * r0 * np.cos(zz / 2.7 + seed)); a = np.arctan2(yy - y, xx - x)
    R = (r1 + (r0 - r1) * (1 - t) ** .85) * (1 + rings * .5 * np.sin(zz * 2 * np.pi / (1.3 + .45 * r0) + 2.6 * np.sin(zz * .37 + seed) + 1.6 * np.sin(a + seed) + .9 * np.sin(2 * a + zz * .5)) * (1 - .5 * t) + .10 * np.sin(5 * a + seed + zz * .2) + .06 * np.sin(8 * a - zz * .3 + 2 * seed)) + r0 * .9 * np.exp(-t * ln / (.42 * r0 + .3))
    D = np.maximum(q - R, np.where(z1 > z0, zz - z1, z1 - zz)); S[sl] = smax(S[sl], (-D * .85).astype(F), .55)
_q = 3; fx = g.lo[0] + (np.arange(g.n[0] * _q) - (_q - 1) / 2) * Q / _q; fy = g.lo[1] + (np.arange(g.n[1] * _q) - (_q - 1) / 2) * Q / _q; Gf = L.ground(*np.broadcast_arrays(fx[:, None], fy[None])).astype(F); c_ = .5   # the ground, its steps measured finer than the grid so that no edge is toothed
for i, z in enumerate(g.ax[2]):
    if z > 17: break
    m_ = ndi.uniform_filter(np.clip(Gf - z, -c_, c_), 5, mode='nearest')[1::_q, 1::_q]; f_ = (G - z) * .8; S[:, :, i] = np.maximum(S[:, :, i], np.where(np.abs(m_) < .9 * c_, m_, np.sign(m_) * np.maximum(np.abs(f_), .9 * c_)))
del Gf
for x, y, r0, h in L.SPIRES: spike(x, y, float(L.ground(x, y)) - .6, h, r0, .22, x * 3 + y)
ix = lambda x, y: (int(round((x - g.lo[0]) / Q)), int(round((y - g.lo[1]) / Q)))
for x, y, r0 in L.COLUMNS:
    z0, z1 = float(L.ground(x, y)), float(roof[ix(x, y)]); mid = z0 + (z1 - z0) * .45; spike(x, y, z0 - .6, z1 + 2, r0 * 1.5, r0 * .72, x, .05); spike(x, y, z1 + 1.5, z0, r0 * 2.1, r0 * .6, y, .05)
hang = []
for _ in range(2600):
    x, y = r.uniform(L.LO[0] + 3, L.HI[0] - 3), r.uniform(L.LO[1] + 3, L.HI[1] - 3); i = ix(x, y); z = roof[i]
    if z < 17 or r.random() > .5 + .8 * noise(np.array([x / 9]), np.array([y / 9]), np.array([0.]), 71)[0]: continue
    ln = min((z - 15) * .6, r.gamma(2.0, 1.7) + 1.0); rr = .22 + .085 * ln + r.uniform(0, .14)
    if any((x - a) ** 2 + (y - b) ** 2 < (rr + c) ** 2 * 1.3 for a, b, c in hang): continue
    hang.append((x, y, rr)); spike(x, y, z + 1.0, z - ln, rr, .05, r.uniform(0, 9), .06)
print('hanging', len(hang), round(time.time() - t0, 1), 's', flush=True)
np.savez('shade.npz', S=(-S[::2, ::2, ::2]).astype(np.float16), lo=g.lo, h=Q * 2)                  # (for the light's shadows: metres to the rock)
np.savez('roof.npz', roof=roof.astype(np.float32), lo=g.lo[:2], h=Q)
o = Out(); D = -S
v, f = mesh(g, D, 230000, keep=.02, agg=4); f = f[:, ::-1]                                          # (its face is to the air)
c = v[f].mean(1); n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); s = np.sign(np.median(g.at(D, c[::53] + n[::53] / np.maximum(np.linalg.norm(n[::53], axis=1, keepdims=True), 1e-9) * Q) - g.at(D, c[::53]))); print('faces look', s)
if s < 0: f = f[:, ::-1]
v, f = np.asarray(v), np.asarray(f); lo, hi = np.array(L.LO) + 1.5, np.array(L.HI) - 1.5
def clip(v, f, ax, at, sign):
    """The faces cut clean along a plane (what lies past it gone), so that the tunnels' rock meets them."""
    s = (v[:, ax] - at) * sign; q = s[f] <= 0; n = q.sum(1); out = [f[n == 3]]; new = {}; V = [v]; k = len(v); add = []
    def mid(a, b):
        nonlocal k
        e = (min(a, b), max(a, b))
        if e not in new: t = s[e[0]] / (s[e[0]] - s[e[1]]); add.append(v[e[0]] + (v[e[1]] - v[e[0]]) * t); new[e] = k; k += 1
        return new[e]
    ex = []
    for t, w in zip(f[(n == 1) | (n == 2)], q[(n == 1) | (n == 2)]):
        if w.sum() == 1: i = int(np.argmax(w)); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; ex.append((a, mid(a, b), mid(a, c)))
        else: i = int(np.argmin(w)); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; p, r_ = mid(a, b), mid(a, c); ex += [(p, b, c), (p, c, r_)]
    return np.concatenate([v] + ([np.array(add)] if add else [])), np.concatenate(out + ([np.array(ex, f.dtype)] if ex else []))
for ax in (0, 1): v, f = clip(v, f, ax, hi[ax], 1); v, f = clip(v, f, ax, lo[ax], -1)
N = corner_normals(v, f, 48); P = v[f]; sm_ = ndi.gaussian_filter(D, 1.1); e_ = Q * .9; gr = np.stack([g.at(sm_, v + np.eye(3)[i] * e_) - g.at(sm_, v - np.eye(3)[i] * e_) for i in range(3)], -1); gr /= np.maximum(np.linalg.norm(gr, axis=1, keepdims=True), 1e-9); gr = gr[f]; gr *= np.sign(np.median(np.einsum('ijk,ijk->ij', gr, N))); w_ = smooth(.55, .80, np.einsum('ijk,ijk->ij', gr, N))[..., None]; N = N + (gr - N) * w_; N /= np.linalg.norm(N, axis=2, keepdims=True); del sm_; q, nn = P.reshape(-1, 3), N.reshape(-1, 3)
ao = np.ones(len(q))
for rr in (.7, 1.6, 3.4, 7.): ao *= 1 - .36 * np.clip(1 - np.clip(g.at(D, q + nn * rr), 0, None) / rr, 0, 1)
gz = L.ground(q[:, 0], q[:, 1]); lv = L.levels(q[:, 0], q[:, 1]); flat = smooth(.62, .85, nn[:, 2]) * smooth(1.1, .3, np.abs(q[:, 2] - gz)); pv = L.paved(q[:, 0], q[:, 1]); wt = L.water(q[:, 0], q[:, 1])
blot = .5 + .5 * noise(q[:, 0] / 9, q[:, 1] / 9, q[:, 2] / 9, 81); wet = np.clip(noise(q[:, 0] / 5, q[:, 1] / 5, q[:, 2] / 22, 82), 0, 1)
rock = np.array([1.18, 1.0, .86]) * (.80 + .34 * blot)[:, None] * (1 - .30 * wet)[:, None]
earth = np.array([1.0, .96, .92]) * (.78 + .26 * blot)[:, None]; worn = np.array([1.42, 1.34, 1.24]); earth = earth + (worn - earth) * smooth(.7, -.9, np.where(lv > 0, 9, pv))[:, None]; shade_ = np.ones(len(q))
if os.path.exists('plan.json'):
    for n_, x, y, z, a, k in json.load(open('plan.json'))['feet']: shade_ *= 1 - .45 * smooth(1.5, .0, np.hypot(q[:, 0] - x, q[:, 1] - y) - n_) * (np.abs(q[:, 2] - z) < 1.5)
earth *= shade_[:, None]; earth *= (1 - .42 * smooth(.9, -.3, wt) * (lv == 0) * (q[:, 1] > L.CS[2]))[:, None]
col = rock + (earth - rock) * flat[:, None]; col *= (.30 + .70 * ao)[:, None]
col = col.reshape(-1, 3, 3)
cx = np.floor((P.mean(1)[:, 0] - L.LO[0]) / 58).astype(int); cy = np.floor((P.mean(1)[:, 1] - L.LO[1]) / 58).astype(int)
for i in range(cx.max() + 1):
    for j in range(cy.max() + 1):
        m = (cx == i) & (cy == j)
        if not m.any(): continue
        o = Out(); w3 = flat.reshape(-1, 3)[m]; o.add('onu_land', P[m], N[m], col[m], np.stack([w3, w3 * 0], -1)); o.save(f'hall_{i}{j}')
# the water: one sheet in the stream's bed
x, y = np.arange(-60, 72, .8), np.arange(-58, 48, .8); XX, YY = np.meshgrid(x, y, indexing='ij'); wet = L.water(XX, YY) < 1.0; I = np.arange(XX.size).reshape(XX.shape); a, b, c_, d = I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]; ok = (wet[:-1, :-1] | wet[1:, :-1] | wet[1:, 1:] | wet[:-1, 1:]) & (L.levels(XX, YY)[:-1, :-1] == 0) & (L.inside(XX, YY)[:-1, :-1] > -1.5) & (YY[:-1, :-1] > -36) & (np.hypot(XX, YY)[:-1, :-1] > 14)
T = np.r_[np.c_[a[ok], b[ok], c_[ok]], np.c_[a[ok], c_[ok], d[ok]]]; V = np.c_[XX.ravel(), YY.ravel(), np.full(XX.size, L.WATER)]; dp = np.clip(L.WATER - L.ground(XX, YY), 0, 1); dp = np.where(np.hypot(XX - L.POOLS[0][0], YY - L.POOLS[0][1]) < L.POOLS[0][2] + .3, np.minimum(dp, .20), dp).ravel(); o = Out(); o.add('onu_water', V[T], np.tile([0, 0, 1.], (len(T) * 3, 1)), np.repeat(dp[T].reshape(-1, 1), 3, 1)); o.save('water')
print(round(time.time() - t0, 1), 's')
