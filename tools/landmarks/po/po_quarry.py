"""The quarry on the ground it has in the game (local: +y to the mouth, floor 0). python3 po_quarry.py yard|slot|qground|spoil"""
import sys, math, random, time
import numpy as np
from po_form import *
from po_land import Shard, rock_tone, weather
from po_set import bx
from scipy import ndimage as ndi
Q_ = np.load('qlocal.npz'); XS, YS, H0 = Q_['x'], Q_['y'], Q_['h']
PY = [60, 93, 112, 126, 140, 154, 168, 182, 196, 210, 240]; PX = [0, -1, -6, -4, -14, -10, -21, -17, -28, -26, -30]
import scipy.interpolate as si
_c = si.PchipInterpolator(PY, PX)
def cx(y): return _c(np.clip(y, 60, 240))
def land(x, y):
    """The game's own ground there, with what the quarry changes: its yard levelled, a hill behind it, the gorge's floor let down."""
    h = ndi.map_coordinates(H0, [(np.asarray(x) - XS[0]) / 2, (np.asarray(y) - YS[0]) / 2], order=1, mode='nearest'); h = ndi.gaussian_filter(h, .6) if h.ndim == 2 else h
    f = smooth(-74, -60, x) * smooth(74, 62, x) * smooth(112, 92, y); h = h * (1 - f) + f * (.12 * noise(x / 9, y / 9, 0 * x, 3) - 1.4 * smooth(70, 105, y))
    h = np.maximum(h, 21 * smooth(-34, -66, y) * smooth(-105, -70, x) * smooth(125, 85, x) - 3); s = smooth(19, 7.5, np.abs(x - cx(y))) * smooth(92, 106, y) * smooth(262, 236, y); fl = np.interp(y, [92, 112, 170, 225, 262], [-1.2, -1.4, .8, -1.5, -7]); return h * (1 - s) + fl * s
B = 3.2; PADS = [('hau', -41, -5, 1), ('kaukau', -25, -21, 4), ('miru', -6, -10, 2), ('kakama', 15, -25, 5), ('pakari', 35, -11, 3), ('akaku', 57.5, 24, 2)]                # the six, each on rock left standing
def level(x, y):
    """How many benches are left at a spot (6 at the back)."""
    d = np.maximum(-y + 1.5, x - 47.5 + .12 * np.abs(y - 10)); d = np.where(x < -50, np.minimum(d, (x + 62) * 1.2 + np.maximum(0, -y - 6)), d); k = np.zeros(np.shape(x), int)
    for i in range(6): k += d > 1.0 + i * 7.4 + 5.2 * noise(np.asarray(x) / 15, np.asarray(y) / 15, np.full(np.shape(x), i * 3.1), 71)
    return k
CX, CY = 4.0, 3.2
def cells():
    i, j = np.arange(-15, 22), np.arange(-17, 24); X, Y = np.meshgrid(i * CX, j * CY, indexing='ij'); k = level(X, Y); r = np.random.default_rng(8); u = r.random(k.shape); k = np.where((u < .11) & (k > 0) & (k < 6), k - 1, k); k = np.where((u > .955) & (k > 0) & (k < 5), k + 1, k); k = np.where(Y > 62, 0, k)
    for n, x, y, z in PADS:
        side = n == 'akaku'; a, b = (np.abs(Y - y), X - x) if side else (np.abs(X - x), y - Y); k = np.where((a < 7.4) & (np.abs(b) < 6.0), z, k); k = np.where((a < 7) & (b < -6) & (b > -30), np.minimum(k, max(0, z - 1)), k)
    
    for qx, qy, w, d in ((-22, 27, 2, 1), (24, 44, 1, 2), (-46, 56, 2, 2)): k = np.where((np.abs(X - qx) < w * CX) & (np.abs(Y - qy) < d * CY) & (r.random(k.shape) < .8), 1, k)
    k = np.where((X > 15) & (X < 49) & (Y > .5) & (Y < 9), 0, k); return X, Y, k, r
def warp(X, Y): return X + 1.5 * noise(X / 38, Y / 38, 0 * X, 91), Y + 1.5 * noise(X / 38, Y / 38, 0 * X, 92)
def yard():
    g = Grid((-94, -82, -4), (116, 86, 38), .6); D = g.full(); X, Y, Z = g.xyz(); CXs, CYs, K, r = cells(); x2, y2 = np.meshgrid(g.ax[0], g.ax[1], indexing='ij'); wx, wy = warp(x2, y2)
    # each column of the grid belongs to a cell; the solid is taken cell by cell with its neighbours, so faces stay upright and corners true
    best = np.full(x2.shape + (0,), 0); P = np.pad(K, 1, mode='edge'); jt = r.uniform(-.16, .16, K.shape)
    for n, x, y, z in PADS: jt[(np.abs(CXs - x) < 8) & (np.abs(CYs - y) < 8) & (K == z)] = 0
    for i in range(K.shape[0]):
        for j in range(K.shape[1]):
            k = K[i, j]
            if not k: continue
            nb = P[i:i + 3, j:j + 3]
            if nb.min() == 6: base = 4
            x, y = CXs[i, j], CYs[i, j]; top = k * B + jt[i, j]; sl = g.slices([[x - CX - 2.2, y - CY - 2.2, -4], [x + CX + 2.2, y + CY + 2.2, top + 3]]); a, b = wx[sl[0], sl[1]][:, :, None], wy[sl[0], sl[1]][:, :, None]; D[sl] = np.minimum(D[sl], bx(a, b, Z[:, :, sl[2]], (x, y, (top - 6) / 2), (CX / 2 + .22, CY / 2 + .22, (top + 6) / 2), .06).astype(F))
    # trenches cut round blocks not yet out
    for t in range(46):
        i, j = r.integers(3, K.shape[0] - 3), r.integers(3, K.shape[1] - 6); k = K[i, j]
        if not 0 < k < 5: continue
        x, y = CXs[i, j], CYs[i, j]; along = r.random() < .5; c = (x + (0 if along else CX / 2), y + (CY / 2 if along else 0), k * B); hh = (CX / 2 + .2, .34, r.uniform(.7, 1.9)) if along else (.34, CY / 2 + .2, r.uniform(.7, 1.9)); sl = g.slices([[c[0] - 4, c[1] - 4, c[2] - 3], [c[0] + 4, c[1] + 4, c[2] + 1]]); D[sl] = np.maximum(D[sl], -bx(wx[sl[0], sl[1]][:, :, None], wy[sl[0], sl[1]][:, :, None], Z[:, :, sl[2]], c, hh, .03).astype(F))
    # the way up: a ramp of packed spoil
    ramp = np.maximum(np.maximum(np.abs(wy[:, :, None] - 4.6) - 3.2 - .25 * (3 - Z) * 0, 17.5 - wx[:, :, None]), np.maximum(wx[:, :, None] - 50, (Z - (wx[:, :, None] - 18) * 6.4 / 29) * .97)); D = np.minimum(D, ramp.astype(F)); cutD = D.copy()
    rng = random.Random(17); N = g.full()                                            # the rock no one has touched: behind, beside, above
    for x in np.arange(-84, 100, 12.5):
        for yy, h0, h1, rr in ((-56, 19, 25, 10.5), (-66, 22, 36, 12.5)): Shard(x + rng.uniform(-2, 2), yy + rng.uniform(-2, 2), rr * rng.uniform(.8, 1.1), rng.uniform(h0, h1), rng, squash=rng.uniform(.6, 1), turn=rng.uniform(-.4, .4), tip=rng.choice(('flat', 'flat', 'blade'))).put(g, N)
    for y in np.arange(-48, 76, 11.5):
        for x, h0, h1, rr in ((92, 17, 24, 8.5), (100, 20, 33, 10)): Shard(x + rng.uniform(-1.5, 1.5) - (6 if y > 45 else 0), y + rng.uniform(-2, 2), rr * rng.uniform(.8, 1.1), rng.uniform(h0, h1) * (1 if y < 50 else .6), rng, squash=rng.uniform(.6, 1), turn=1.57 + rng.uniform(-.4, .4), tip=rng.choice(('flat', 'flat', 'peak'))).put(g, N)
    for y in np.arange(-46, 22, 10.5):
        for x, h0, h1, rr in ((-68, 8, 17, 7.5), (-78, 14, 26, 9)): Shard(x + rng.uniform(-1.5, 1.5), y + rng.uniform(-2, 2), rr * rng.uniform(.8, 1.1), rng.uniform(h0, h1), rng, squash=rng.uniform(.6, 1), turn=1.57 + rng.uniform(-.4, .4), tip=rng.choice(('flat', 'flat', 'peak'))).put(g, N)
    weather(g, N, .4); D = np.minimum(D, N); D = D + (.05 * noise(X / 1.3, Y / 1.3, Z / 2.6, 96) + .16 * smooth(.45, .85, noise(X / 2.2, Y / 2.2, Z / 2.2, 97))).astype(F); h2 = land(x2, y2)[:, :, None]; o = Out(); v, f = mesh(g, D, 62000, -2.5, agg=4, keep=.04)
    c = v[f].mean(1); lx = ndi.map_coordinates(h2[:, :, 0], ((c[:, :2] - [g.ax[0][0], g.ax[1][0]]) / .6).T, order=1); f = f[c[:, 2] > np.minimum(lx, 30) - 1.2]; NN = corner_normals(v, f, 28); P3 = v[f]; pf, nf = P3.reshape(-1, 3), NN.reshape(-1, 3); ao = occlusion(g, D, pf, nf, (.6, 1.6, 3.6, 7), 0); c = P3.mean(1)
    smp = lambda A_: ndi.map_coordinates(A_, ((c - np.array([a[0] for a in g.ax])) / .6).T, order=1); cut = smp(cutD) < smp(N) + .05; b3 = np.repeat(cut, 3)
    q = np.repeat(c, 3, 0); a, b = warp(q[:, 0], q[:, 1]); I, J, KK = np.round(a / CX).astype(int), np.round(b / CY).astype(int), np.floor((q[:, 2] - .05) / B).astype(int); hsh = lambda s: np.modf(np.abs(np.sin(I * 12.9898 + J * 78.233 + KK * 37.719 + s) * 43758.5453))[0]; bed = np.array([(1.05, 1.0, .94), (.98, .92, .85), (1.07, 1.05, 1.02), (1.0, .94, .88), (1.03, .98, .93), (.95, .87, .80), (1, .95, .9), (1, .95, .9)])[np.clip(KK, 0, 7)]; col = 1.16 * bed * (.985 + .09 * noise(pf[:, 0] / 11, pf[:, 1] / 11, pf[:, 2] / 7, 41))[:, None]
    o.add('po_cut', pf[b3], nf[b3], lit(col[b3], .45 + .55 * ao[b3])); o.add('po_rock', pf[~b3], nf[~b3], lit(rock_tone(pf[~b3], nf[~b3]), ao[~b3])); o.save('quarry')
def slot():
    """The canyon: a double rank of split rock on either hand, as over the town, with the way worn between."""
    g = Grid((-72, 100, -5), (40, 228, 44), .62); X, Y, Z = np.broadcast_arrays(*g.xyz()); D = g.full(); rng = random.Random(29)
    for side in (-1, 1):
        y = 113.
        while y < 216:
            e = min(1, .45 + min(y - 108, 221 - y) / 26)                                       # lower toward its two mouths
            for back, h0, h1, r0, r1 in ((0, 19, 29, 6.5, 8.5), (10, 26, 37, 8, 10.5), (20, 13, 22, 7, 9)):
                r = rng.uniform(r0, r1); yy = y + rng.uniform(-2, 2); x = float(cx(yy)) + side * (3.6 + back + r * .82)
                if back == 20 and e < .8: continue
                Shard(x, yy, r, rng.uniform(h0, h1) * e, rng, lean=(side * rng.uniform(-.05, .06), rng.uniform(-.05, .05)), squash=rng.uniform(.75, 1), turn=1.57 + rng.uniform(-.4, .4), tip=rng.choice(('flat', 'flat', 'blade', 'peak') if back else ('flat', 'flat', 'flat', 'blade'))).put(g, D)
            y += rng.uniform(7.5, 10.5)
    weather(g, D, .45); cy = cx(g.ax[1])[None, :, None]; u = X - cy
    wid = 4.4 + .9 * np.sin(Y / 5.6 + 1) + .6 * np.sin(Z / 3.4 + Y / 9) + .10 * np.maximum(Z, 0); D = np.maximum(D, (wid - np.abs(u + 1.0 * np.sin(Z / 7 + Y / 15)) + .45 * noise(X / 3.4, Y / 3.4, Z / 1.9, 88)).astype(F))
    o = Out(); o.surface('po_rock', g, D, 26000, rock_tone, crease=34, floor=-1, clip_z=-3.5, reach=(.8, 2, 4.5, 8), keep=.05, agg=5); o.save('gorge')
def axis(a, lo, hi, b, near, far): return np.r_[np.arange(a, lo, far), np.arange(lo, hi, near), np.arange(hi, b + .1, far)]
def qground():
    from shapely.geometry import box as sb; import shapely
    x, y = axis(-176, -66, 64, 154, 2.4, 5.), axis(-152, -10, 100, 283, 2.4, 4.5); X, Y = np.meshgrid(x, y, indexing='ij'); base = lambda X, Y: land(X, Y) + .5 * noise(X / 13, Y / 13, 0 * X, 5) * smooth(62, 92, np.hypot(X, Y - 40)); Z = base(X, Y); CXs, CYs, K, r = cells(); wall = shapely.union_all([sb(a - 2, b - 1.6, a + 2, b + 1.6) for a, b in zip(CXs[K > 0], CYs[K > 0])]); wx, wy = warp(X, Y); d = shapely.distance(shapely.points(wx.ravel(), wy.ravel()), wall).reshape(X.shape); Z += (.75 * (.45 + .55 * noise(X / 7, Y / 7, 0 * X, 8)).clip(.05) * smooth(4.2, 0, d)) * (Y > -8)
    cut = lambda X, Y, Z: (lambda t: np.maximum(Z, -2.6) * t - 3.6 * (1 - t))(smooth(0, 46, np.minimum(np.minimum(X + 176, 154 - X), np.minimum(Y + 152, 283 - Y)))); Z = cut(X, Y, Z); o = Out()
    def sheet(X, Y, Z, mat, tone, keep=None):
        v = np.stack([X, Y, Z], -1).reshape(-1, 3); I = np.arange(X.size).reshape(X.shape); a, b, c, d = I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]; ok = np.ones(a.shape, bool) if keep is None else (keep[:-1, :-1] | keep[1:, :-1] | keep[1:, 1:] | keep[:-1, 1:]); a, b, c, d = a[ok], b[ok], c[ok], d[ok]; T = np.r_[np.c_[a, b, c], np.c_[a, c, d]]; N = corner_normals(v, T, 60); p, n = v[T].reshape(-1, 3), N.reshape(-1, 3); o.add(mat, p, n, tone(p, n))
    sheet(X, Y, Z, 'po_sand', lambda p, n: np.array([1.03, .96, .95]) * np.ones((len(p), 1)))
    x, y = np.arange(-174, 153, 3.6), np.arange(-150, 281, 3.6); X, Y = np.meshgrid(x, y, indexing='ij'); h = base(X, Y); gx, gy = np.gradient(ndi.gaussian_filter(h, 1.2), 3.); m = smooth(.45, 1.1, np.hypot(gx, gy) + .22 * noise(X / 12, Y / 12, 0 * X, 6)); m *= smooth(6, 14, np.abs(X - cx(Y))) * smooth(20, 50, np.minimum(np.minimum(X + 176, 154 - X), np.minimum(Y + 152, 283 - Y))); q = h + 5.0 * m - 1.6 + 1.6 * noise(X / 8, Y / 8, h / 5, 12) * m + .8 * noise(X / 3.5, Y / 3.5, h / 3, 13) * m; q = np.floor(q / 2.1) * 2.1 * .5 + q * .5; q = cut(X, Y, q); sheet(X, Y, q, 'po_rock', lambda p, n: rock_tone(p, n), q > cut(X, Y, h) - .3); o.save('qground')
def spoil():
    """Waste rock tipped in a heap: sand and chips with broken blocks sticking out."""
    from pk import Kit
    for q, (R, h, n) in enumerate(((9.5, 4.2, 80), (5.5, 2.3, 42))):
        k = Kit(70 + q); r = k.rng; m = 40; ring = np.linspace(0, 1, 13); a = np.linspace(0, 2 * np.pi, m + 1)[:-1]; f = lambda x, y: h * (1 - np.clip(np.hypot(x / R, y / (R * .72)), 0, 1.06)) ** 1.0 * (1 + .30 * noise(x / 2.6, y / 2.6, 0 * x, q)) - .12; V = [(R * s * math.cos(t) * (1 + .10 * math.sin(3 * t + q)), R * .72 * s * math.sin(t) * (1 + .1 * math.sin(3 * t + q))) for s in ring * 1.06 for t in a]; V = np.array(V); V = np.c_[V, f(V[:, 0], V[:, 1])]; F_ = [z for i in range(12) for j in range(m) for z in ((i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m), (i * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m))]; k.put('po_sand', V, F_, None, (.97, .93, .88), 80)
        for i in range(n):
            t, s = r.uniform(0, 6.28), math.sqrt(r.random()) * 1.05; x, y = R * s * math.cos(t), R * .72 * s * math.sin(t); z = float(f(np.array([x]), np.array([y]))[0]); e = r.choice((.18, .28, .28, .42, .62)) * (1.25 if s > .7 else 1); k.block('po_slab', (x, y, max(z, 0) + e * .22), (e, e * r.uniform(.6, .9), e * r.uniform(.5, .8)), r.uniform(0, 6), np.array((1.04, .97, .86)) * r.uniform(.85, 1.05), e * .10, (r.uniform(-.6, .6), r.uniform(-.6, .6)), e * .05)
        k.done(f'spoil_{q}', floor=None)
if __name__ == '__main__':
    for k in sys.argv[1].split(','): t0 = time.time(); globals()[k](); print(k, round(time.time() - t0, 1), 's', flush=True)
