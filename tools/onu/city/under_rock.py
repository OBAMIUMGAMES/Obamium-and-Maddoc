"""under_rock.py <region>: the caverns' and tunnels' rock. -> p/cave_<region>.npz, shade_<region>.npz"""
import sys, time, math
import numpy as np
from scipy import ndimage as ndi
from po_form import Grid, Out, noise, smooth, smin, smax, F, mesh, corner_normals
import under_plan as U, onu_plan as L, mine as M
t0 = time.time(); R = sys.argv[1]; (x0, y0), (x1, y1), (z0, z1) = U.BOX[R]; H = .45
Q = 5.4 if R in ('W', 'W2') else 1.8; lo = [math.floor((x0 - Q) / H) * H, math.floor((y0 - Q) / H) * H, math.floor((z0 - 1.8) / H) * H]; g = Grid(lo, (x1 + Q, y1 + Q, z1), H); X, Y, Z = g.xyz(); X2, Y2 = np.broadcast_arrays(X[:, :, 0], Y[:, :, 0]); G = U.ground(X2, Y2).astype(F); A = np.full(g.n, 99., F)
near = lambda c, r: x0 - 9 < c[0] + r[0] and c[0] - r[0] < x1 + 9 and y0 - 9 < c[1] + r[1] and c[1] - r[1] < y1 + 9
for c, r, z in U.ROOMS.values():
    if near(c, r): rh = np.hypot((X - c[0]) / r[0], (Y - c[1]) / r[1]); u = (rh ** 3 + np.abs((Z - c[2]) / r[2]) ** 3) ** (1 / 3); A = np.minimum(A, ((u - 1) * (min(r) * .55 + .45 * sum(r) / 3)).astype(F))
A += 1.2 * noise(X / 7, Y / 7, Z / 11, 61) + .7 * noise(X / 11, Y / 11, Z / 2.6, 62); A += .7 * (1 - np.abs(noise(X / 2.5, Y / 2.5, Z / 16, 63)) * 2) * smooth(-1, 6, Z - G[:, :, None]); A += .25 * noise(X / 1.3, Y / 1.3, Z / 2.2, 64)
lx, ly = U.to_mine(X2, Y2); farm = np.hypot(X2 - U.MINE[0], Y2 - U.MINE[1]) - U.CUT; own = (smooth(3, 10, U.inhall(X2, Y2)) * (smooth(0, 7, farm) if R == 'M' else 1.))[:, :, None]
wild = own * (.55 * noise(X / 6, Y / 6, Z / 6, 71) + .40 * noise(X / 9, Y / 9, Z / 1.8, 72) + .22 * noise(X / 1.4, Y / 1.4, Z / 2, 73))              # the tunnels' own roughness, still where they meet the hall or the mine
for n, (P, w, h) in U.WAYS.items():
    a = np.array(P); q = a[:, :2]
    if not near(((q.min(0) + q.max(0)) / 2), (np.ptp(q, 0) / 2 + w)): continue
    d, f = U.way(X2, Y2, P); d = d[:, :, None] + .5 * noise(X / 3, Y / 3, Z / 4, 65); f = f[:, :, None]; s = h - w
    v = np.hypot(d, np.maximum(Z - f - s, 0)) - w + wild
    if n in U.ROUGH and n != 'crypt': v = v + (.75 * noise(X / 9, Y / 9, Z / 14, 74) + .5 * noise(X / 3.4, Y / 3.4, Z / 5, 75)).astype(F)          # nature's own: wide here, tight there
    elif n in U.MOUTHS: v = v + own * (.5 * noise(X / 13, Y / 13, Z / 16, 76) - .35 * np.maximum(noise(X / 10, Y / 10, Z / 9, 77), 0))
    if n == 'mineway':          # it narrows to the mine's own way out
        s_ = (lx * math.cos(M.A0) + ly * math.sin(M.A0))[:, :, None]; wy = (-lx * math.sin(M.A0) + ly * math.cos(M.A0))[:, :, None]; mt = np.hypot(wy, np.maximum(Z - 3.4, 0)) - 4.3 + .4 * noise(lx[:, :, None] / 1.6, ly[:, :, None] / 1.6, Z / 2.6, 4)
        k = smooth(1.5, 9., s_ - U.CUT); v = np.where(k < 1, mt * (1 - k) + v * k, v)
    if n == 'crypt': v = np.maximum(v, (3. - (np.hypot(lx, ly) - 22.)[:, :, None]))
    A = smin(A, v.astype(F), .9) if R not in ('M', 'C') else np.minimum(A, v.astype(F))
CLEAR = 5.95                                                              # room for Dreadnought (the tips of the shoulder spikes: 5.2 m) along everything anybody walks
def clear(P, half=1.3, lift=0.):
    global A
    q = np.array(P)[:, :2]
    if not near((q.min(0) + q.max(0)) / 2, np.ptp(q, 0) / 2 + 4): return
    d = U.way(X2, Y2, [(*p, 0) for p in q])[0][:, :, None] + .35 * noise(X / 3, Y / 3, Z / 4, 78); h_ = Z - G[:, :, None] - .35 * noise(X / 4, Y / 4, Z / 9, 79); A = smin(A, np.hypot(np.maximum(d - half, 0), np.maximum(h_ - (CLEAR - 1.8), 0)).astype(F) - 1.8, .5)
for n, (P, w, h) in U.WAYS.items():
    if n != 'crypt': clear(P)
import json, os
if os.path.exists('walked.json'):
    for P in json.load(open('walked.json')): clear(P, .9)
S = A; del A; r = np.random.default_rng(11)
if R == 'K':                                                            # under the bridge the chasm runs on
    zb = float(U.ground(-146.5, -39.)); hole = np.maximum(np.hypot(Y + 39, np.maximum(Z - zb + 8.5, 0) * 1.2) - 7.2, Z - zb + 1.7); hole = np.where(np.abs(X + 146.5) < 5, hole, 9)
S = np.maximum(S, (np.clip((G[:, :, None] - Z) * .8, -3, 3)).astype(F))
if R == 'K': S = np.where(Z > zb - 14, np.minimum(S, hole.astype(F)), S)
roof = np.where(S < 0, Z, -99).max(2); ix = lambda x, y: (int(round((x - g.lo[0]) / H)), int(round((y - g.lo[1]) / H)))
def spike(x, y, z0, z1, r0, r1, seed, rings=.10):
    m = r0 * 2.6 + 2; sl = g.slices(((x - m, y - m, min(z0, z1) - 1), (x + m, y + m, max(z0, z1) + 1))); xx, yy, zz = g.ax[0][sl[0]][:, None, None], g.ax[1][sl[1]][None, :, None], g.ax[2][sl[2]][None, None, :]; t = np.clip((zz - z0) / (z1 - z0), 0, 1); ln = abs(z1 - z0)
    q = np.hypot(xx - x - .25 * r0 * np.sin(zz / 3.1 + seed), yy - y - .25 * r0 * np.cos(zz / 2.7 + seed)); a = np.arctan2(yy - y, xx - x)
    R_ = (r1 + (r0 - r1) * (1 - t) ** .85) * (1 + rings * .5 * np.sin(zz * 2 * np.pi / (1.3 + .45 * r0) + 2.6 * np.sin(zz * .37 + seed) + 1.6 * np.sin(a + seed) + .9 * np.sin(2 * a + zz * .5)) * (1 - .5 * t) + .10 * np.sin(5 * a + seed + zz * .2) + .06 * np.sin(8 * a - zz * .3 + 2 * seed)) + r0 * .9 * np.exp(-np.clip(t * ln, 0, 99) / (.5 * r0 + .2))
    D = np.maximum(q - R_, np.where(z1 > z0, zz - z1, z1 - zz)); S[sl] = smax(S[sl], (-D * .85).astype(F), .55)
for x, y, r0 in U.COLUMNS:
    if x0 + 3 < x < x1 - 3 and y0 + 3 < y < y1 - 3: a, b = float(U.ground(x, y)), float(roof[ix(x, y)]); spike(x, y, a - .6, b + 2, r0 * 1.5, r0 * .75, x, .05); spike(x, y, b + 1.5, a, r0 * 2.0, r0 * .6, y, .05)
hang = []; inroom = lambda x, y: min(float(U.oval(x, y, c, q)) for c, q, _ in U.ROOMS.values())
for _ in range(int(900 * (x1 - x0) * (y1 - y0) / 1e4 * 1.6)):
    x, y = r.uniform(x0 + 2, x1 - 2), r.uniform(y0 + 2, y1 - 2); z = roof[ix(x, y)]; f = float(G[ix(x, y)])
    if inroom(x, y) > -1 or z - f < 11 or any((x - a) ** 2 + (y - b) ** 2 < (c + .8) ** 2 * 2.2 for a, b, c in hang): continue
    ln = min((z - f - 8.5) * .7, r.gamma(2.0, 1.4) + .8)
    if ln < .6: continue
    rr = .2 + .085 * ln + r.uniform(0, .12); hang.append((x, y, rr)); spike(x, y, z + 1., z - ln, rr, .05, r.uniform(0, 9), .06)
np.savez(f'shade_{R}.npz', S=(-S[::2, ::2, ::2]).astype(np.float16), lo=g.lo, h=H * 2); D = -S
np.savez(f'roof_{R}.npz', roof=roof.astype(np.float32), lo=g.lo[:2], h=H)
v, f = mesh(g, D, int((x1 - x0) * (y1 - y0) * 0 + dict(N=60000, N2=76000, W=72000, W2=26000, K=22000, K2=56000, E=60000, E2=62000, S=22000, S2=62000, M=14000, C=13000)[R]), keep=.02, agg=4); v = np.asarray(v); f = np.asarray(f)[:, ::-1]
c = v[f].mean(1); n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
if np.median(g.at(D, c[::53] + n[::53] / np.maximum(np.linalg.norm(n[::53], axis=1, keepdims=True), 1e-9) * H) - g.at(D, c[::53])) < 0: f = f[:, ::-1]
# keep what is this region's own, a hand's breadth over its edge; and no outer face of the block it was cut from
c = v[f].mean(1); lap = .45; q3 = v[f]; hi, lw = q3.max(1), q3.min(1); keep = (hi[:, 0] > x0 - lap) & (lw[:, 0] < x1 + lap) & (hi[:, 1] > y0 - lap) & (lw[:, 1] < y1 + lap) & (np.abs(c[:, 0] - (g.lo[0] + g.ax[0][-1]) / 2) < (g.ax[0][-1] - g.lo[0]) / 2 - .5) & (np.abs(c[:, 1] - (g.lo[1] + g.ax[1][-1]) / 2) < (g.ax[1][-1] - g.lo[1]) / 2 - .5) & (c[:, 2] > g.lo[2] + 1.0) & (c[:, 2] < g.ax[2][-1] - 1.)
if R == 'M': keep &= np.hypot(q3[:, :, 0] - U.MINE[0], q3[:, :, 1] - U.MINE[1]).max(1) > U.CUT - lap
if R == 'C': keep &= np.hypot(q3[:, :, 0] - U.MINE[0], q3[:, :, 1] - U.MINE[1]).max(1) > 28.5 - lap
f = f[keep]; N = corner_normals(v, f, 48); P = v[f]; sm = ndi.gaussian_filter(D, 1.1); e = H * .9; gr = np.stack([g.at(sm, v + np.eye(3)[i] * e) - g.at(sm, v - np.eye(3)[i] * e) for i in range(3)], -1); gr /= np.maximum(np.linalg.norm(gr, axis=1, keepdims=True), 1e-9); gr = gr[f]; gr *= np.sign(np.median(np.einsum('nij,nij->ni', gr, N)))
wd = (np.einsum('nij,nij->ni', gr, N) > .5)[..., None]; N = np.where(wd, gr, N); q, nn = P.reshape(-1, 3), N.reshape(-1, 3); ao = np.ones(len(q))
for rr in (.7, 1.6, 3.4, 7.): ao *= 1 - .36 * np.clip(1 - np.clip(g.at(D, q + nn * rr), 0, None) / rr, 0, 1)
gz = U.ground(q[:, 0], q[:, 1]); flat = smooth(.62, .85, nn[:, 2]) * smooth(1.1, .3, np.abs(q[:, 2] - gz)); pv, wt = U.paved(q[:, 0], q[:, 1]), U.water(q[:, 0], q[:, 1]); blot = .5 + .5 * noise(q[:, 0] / 9, q[:, 1] / 9, q[:, 2] / 9, 81); wet = np.clip(noise(q[:, 0] / 5, q[:, 1] / 5, q[:, 2] / 22, 82), 0, 1)
rock = np.array([1.18, 1.0, .86]) * (.80 + .34 * blot)[:, None] * (1 - .30 * wet)[:, None]; earth = np.array([1.0, .96, .92]) * (.78 + .26 * blot)[:, None]; earth += (np.array([1.42, 1.34, 1.24]) - earth) * smooth(.7, -.9, pv)[:, None]; earth *= (1 - .42 * smooth(.9, -.3, wt))[:, None]
col = (rock + (earth - rock) * flat[:, None]) * (.30 + .70 * ao)[:, None]
if R[0] == 'E': d_ = np.min([np.hypot(q[:, 0] - U.POOLS[k][0][0], q[:, 1] - U.POOLS[k][0][1]) - U.POOLS[k][1] for k in U.LAVA], 0); col *= (1 - .45 * smooth(3.5, 0, d_))[:, None]                                                      # (scorched round the lava)
col = col.reshape(-1, 3, 3); cc = P.mean(1); ci = np.floor((cc[:, 0] - x0) / 54).clip(0).astype(int) * 10 + np.floor((cc[:, 1] - y0) / 54).clip(0).astype(int)
import glob, os; [os.remove(q_) for q_ in glob.glob(f'p/cave_{R}_*.npz')]
for i, k in enumerate(np.unique(ci)): m = ci == k; o = Out(); w3 = flat.reshape(-1, 3)[m]; o.add('onu_land', P[m], N[m], col[m], np.stack([w3, w3 * 0], -1)); o.save(f'cave_{R}_{i}')
print(R, 'done', len(f), round(time.time() - t0, 1), 's')
