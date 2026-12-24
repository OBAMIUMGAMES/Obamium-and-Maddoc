"""Can a body as big as Dreadnought WALK (no leap) from the Suva to the end of every way, to every floor of the mine and to every door there? -> routes.json: the ways the game's walking test takes (tools/onu/onushots.cjs --walk)"""
import json, math, sys, numpy as np, under_plan as U
from scipy import ndimage as ndi
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
q = np.load('x/walk.npz'); FL, RF = q['floor'], q['roof']; H = .5; X0, Y0 = float(q['x0']), float(q['y0']); NL, NY, NX = FL.shape
def graph(body, tall, up=.95):
    ok = ~np.isnan(FL) & (RF - FL > tall); l, j, i = np.nonzero(ok); z = FL[l, j, i]; idx = np.full(FL.shape, -1); idx[l, j, i] = np.arange(len(z)); n = len(z)
    edge = np.zeros(n, bool); lip = edge.copy(); nb = []
    for dj, di in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        J, I = j + dj, i + di; g = (J >= 0) & (I >= 0) & (J < NY) & (I < NX); best = np.full(n, -1); bd = np.full(n, 9.)
        for k in range(NL): t = np.where(g, idx[k, np.clip(J, 0, NY - 1), np.clip(I, 0, NX - 1)], -1); d = np.where(t >= 0, np.abs(z[t] - z), 9.); m = d < bd; best[m], bd[m] = t[m], d[m]
        w = (bd < up * math.hypot(dj, di)) & (best >= 0); fall = np.zeros(n, bool)
        for k in range(NL): a = np.clip(J, 0, NY - 1), np.clip(I, 0, NX - 1); fall |= g & (FL[(k, *a)] < z - .3) & (RF[(k, *a)] > z + min(tall, 2.4))
        edge |= ~w & ~fall; lip |= ~w & fall; nb.append((np.flatnonzero(w), best[w], H * math.hypot(dj, di)))
    A = csr_matrix((np.concatenate([np.full(len(a), w) for a, b, w in nb]), (np.concatenate([a for a, b, w in nb]), np.concatenate([b for a, b, w in nb]))), shape=(n, n))
    far = dijkstra(A, indices=np.flatnonzero(edge), min_only=True, limit=6.); far[np.isinf(far)] = 6.          # how far a thing or an edge is
    drop = dijkstra(A, indices=np.flatnonzero(lip), min_only=True, limit=2.); m = (far >= body) & ~(drop < .45)          # (a wall wants a body's breadth, a drop only a step)
    far = np.minimum(far, drop + body * .7); e = [(a[m[a] & m[b]], b[m[a] & m[b]], w) for a, b, w in nb]; cost = 1 + 2.5 * np.maximum(0, 2.6 - far) ** 2
    B = csr_matrix((np.concatenate([w * cost[b] for a, b, w in e]), (np.concatenate([a for a, b, w in e]), np.concatenate([b for a, b, w in e]))), shape=(n, n))
    return dict(x=X0 + i * H, y=Y0 + j * H, z=z, far=far, B=B, m=m)
def node(g, x, y, z=None, r=4.):
    d = np.hypot(g['x'] - x, g['y'] - y) + (np.abs(g['z'] - z) * 2 if z is not None else 0) + np.where(g['m'], 0, 1e6); k = int(d.argmin()); return k if d[k] < r else -1
if __name__ == '__main__':
    BODY, TALL = float((sys.argv + ['1.3'])[1]), float((sys.argv + ['', '5.3'])[2]) if len(sys.argv) > 2 else 5.3
    g = graph(BODY, TALL); s = node(g, 12, 12, 0); D, P = dijkstra(g['B'], indices=s, return_predecessors=True); W = U.WAYS; M = lambda x, y: [float(v) for v in U.from_mine(x, y)]
    ends = {f'{a}-mouth': W[a][0][-1] for a in ('po', 'ta', 'south', 'ko', 'pn')}; ends |= {n: (*U.ROOMS[n][0][:2], U.ROOMS[n][2]) for n in ('park', 'ussalry', 'lava', 'stars', 'nests', 'warren', 'grotto', 'drowned', 'cinder', 'crypt')}; ends |= {n: W[n][0][-1] for n in U.DEAD}
    c = json.load(open('out/geo.json'))['lift']['cage']; ends |= {f'landing-{i}': (c[0], -c[2] + 6.2, h) for i, h in enumerate((.06, -8.86, -19.86, -30.86, -41.86))}
    out = {}
    for n, (x, y, z) in ends.items():
        k = node(g, x, y, z, 9.)
        if k < 0 or np.isinf(D[k]): print('NO WAY', n, (round(x), round(y), round(z, 1)), 'nearest reached', round(float(np.min((np.hypot(g['x'] - x, g['y'] - y) + 2 * np.abs(g['z'] - z))[np.isfinite(D)])), 1), 'm off'); continue
        p = [];
        while k != s and k >= 0: p.append(k); k = P[k]
        p = p[::-1]; t = np.c_[g['x'][p], g['y'][p], g['z'][p]]; L_ = np.r_[0, np.cumsum(np.hypot(*np.diff(t[:, :2], axis=0).T))]; ks = [0]
        for i in range(len(p)):                                                 # only as many points as keep to it
            a, b = t[ks[-1]], t[i]; u = t[ks[-1]:i + 1, :2] - a[:2]; v = b[:2] - a[:2]; l = np.hypot(*v) or 1
            if np.abs(u[:, 0] * v[1] - u[:, 1] * v[0]).max(initial=0) / l > .45 or L_[i] - L_[ks[-1]] > 14: ks.append(i - 1)
        ks.append(len(p) - 1); out[n] = dict(long=round(float(L_[-1])), narrow=round(float(g['far'][p].min()), 2), path=[[round(float(v), 2) for v in t[i]] for i in sorted(set(ks))]); print('way', n, out[n]['long'], 'm, narrowest', out[n]['narrow'], 'points', len(ks))
    json.dump(out, open('routes.json', 'w')); g = graph(.7, 2.5); s = node(g, 12, 12, 0); D = dijkstra(g['B'], indices=s); bad = nd = 0; put = json.load(open('plan_world.json'))['put']
    for n, x, y, z, a, k in put:
        try: ds = json.load(open(f'p/{n}.json')).get('doors') or []
        except (FileNotFoundError, AttributeError): continue
        for dx, dy, dz, nx, ny, _, w in ds:
            c, q_ = math.cos(a), math.sin(a); px, py = x + k * (c * dx - q_ * dy) + 1.5 * (c * nx - q_ * ny), y + k * (q_ * dx + c * dy) + 1.5 * (q_ * nx + c * ny); nd += 1; d = np.hypot(g['x'] - px, g['y'] - py) + np.abs(g['z'] - z - k * dz); d = d[np.isfinite(D)].min()
            if d > 1.3: bad += 1; print('DOOR', n, [round(v, 1) for v in (x, y, z)], 'reached only to', round(float(d), 1), 'm')
    print(nd, 'doors,', bad, 'not reached')
