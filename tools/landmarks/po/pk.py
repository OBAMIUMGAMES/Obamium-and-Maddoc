"""Props' kit: hewn timber, rope, turned and woven things, cloth let hang (simulated once, then still)."""
import math, numpy as np, random
from scipy import ndimage as ndi
from po_form import Out, corner_normals, noise, smooth, F, lit
A = lambda *q: np.array(q, float)
def unit(v): return v / max(1e-9, np.linalg.norm(v))
def frame(d):
    d = unit(d); u = unit(np.cross(d, A(0, 0, 1) if abs(d[2]) < .9 else A(1, 0, 0))); return u, np.cross(d, u)
class Kit(Out):
    """Everything first as faces (material, corners, uv, colour, smooth normals); shaded together at the end."""
    MAPPED = ('po_weave', 'po_wood', 'po_rope')                              # (what brings its places on its picture)
    def __init__(k, seed=1): super().__init__(); k.f = []; k.rng = random.Random(seed)
    def put(k, mat, v, f, uv=None, c=1.0, crease=40):
        v = np.asarray(v, float); f = np.asarray(f, int); a = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1); ok = a > 1e-10; f = f[ok]; N = corner_normals(v, f, crease)
        c = np.asarray(c, float); c = np.broadcast_to(c, (len(ok), 3, 3)) if c.ndim < 2 else (c[np.asarray(f)] if len(c) == len(v) else c.reshape(-1, 3, 3)); c = c if c.shape[0] == len(f) else c[ok]
        k.f.append((mat, v[f], N, c, None if uv is None else np.asarray(uv, float).reshape(-1, 3, 2)[ok])); return k
    def tube(k, mat, P, R, n=8, col=1.0, uvl=1.0, wob=0.0, cap=True, seed=0, uvr=1, crease=50):
        """A round thing along the points P."""
        P = np.asarray(P, float); m = len(P); R = np.broadcast_to(R, (m,)); T = np.gradient(P, axis=0); u, w = frame(T[0]); V = []; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        rr = np.random.default_rng(seed)
        off = rr.uniform(-1, 1, (m, n)) * wob
        for i in range(m):
            t = unit(T[i]); u = unit(u - t * (u @ t)); w = np.cross(t, u); a = 2 * np.pi * np.arange(n) / n; V.append(P[i] + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w) * (R[i] * (1 + off[i]))[:, None])
        V = np.concatenate(V); f, q = [], []; s0 = rr.random()
        for i in range(m - 1):
            for j in range(n):
                a, b, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j; ua, ub = s0 + uvr * j / n, s0 + uvr * (j + 1) / n; va, vb = s0 + L[i] / uvl, s0 + L[i + 1] / uvl; f += [(a, b, c), (a, c, d)]; q += [(ua, va), (ub, va), (ub, vb), (ua, va), (ub, vb), (ua, vb)]
        k.put(mat, V, f, q, col, crease)
        if cap:
            for i, s in ((0, -1), (m - 1, 1)):
                r = V[i * n:(i + 1) * n]; c = r.mean(0) + unit(T[i]) * s * R[i] * .12; W = np.vstack([r, c]); g = [(j, (j + 1) % n, n) if s > 0 else ((j + 1) % n, j, n) for j in range(n)]; a = 2 * np.pi * np.arange(n + 1) / n; k.put(mat, W, g, [(.5 + .1 * np.cos(a[h]), .5 + .02 * np.sin(a[h])) if h < n else (.5, .5) for t in g for h in t], np.asarray(col) * (1.25 if mat == 'po_wood' else .9))
        return V
    def log(k, a, b, r0, r1=None, bend=.02, n=8, tone=None, knots=1):
        """A pole as it grew: not quite straight, swelling at a knot or two."""
        a, b = np.array(a, float), np.array(b, float); r1 = r1 or r0 * .82; L = np.linalg.norm(b - a); m = max(3, int(L / .55) + 1); t = np.linspace(0, 1, m); u, w = frame(b - a); rn = k.rng; p, q = rn.uniform(-1, 1), rn.uniform(-1, 1)
        P = a + (b - a) * t[:, None] + (np.sin(np.pi * t) * bend * L)[:, None] * (u * p + w * q) + (np.sin(2 * np.pi * t) * bend * .4 * L)[:, None] * (u * q - w * p); R = r0 + (r1 - r0) * t; R[-1] *= .96
        if m > 4:
            for _ in range(knots): R[rn.randrange(1, m - 1)] *= 1.10
        tone = tone or rn.uniform(.86, 1.12); k.tube('po_wood', P, R, n, tone, 1.5, .05, seed=rn.randrange(10 ** 6), uvr=1); return P
    def beam(k, a, b, w, h, up=(0, 0, 1), tone=None, ch=.12):
        """Hewn timber: four faces, edges knocked off, ends a little out of square."""
        a, b = np.array(a, float), np.array(b, float); d = unit(b - a); up = np.array(up, float); up = unit(up - d * (up @ d)) if abs(unit(up) @ d) < .98 else frame(d)[0]; s = np.cross(up, d); c = min(w, h) * ch; pr = [(-w / 2 + c, -h / 2), (w / 2 - c, -h / 2), (w / 2, -h / 2 + c), (w / 2, h / 2 - c), (w / 2 - c, h / 2), (-w / 2 + c, h / 2), (-w / 2, h / 2 - c), (-w / 2, -h / 2 + c)]
        L = np.linalg.norm(b - a); m = max(2, int(L / 1.1) + 1); rn = k.rng; tone = tone or rn.uniform(.88, 1.12); V = []
        for i in range(m):
            t = i / (m - 1); j = 1 + rn.uniform(-.03, .03); V += [a + (b - a) * t + s * x * j + up * y * j for x, y in pr]
        V = np.array(V); f, q = [], []; s0 = rn.random(); per = np.r_[0, np.cumsum([math.dist(pr[j], pr[(j + 1) % 8]) for j in range(8)])]
        for i in range(m - 1):
            for j in range(8):
                p0, p1, p2, p3 = i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j; ua, ub = s0 + per[j] / .9, s0 + per[j + 1] / .9; va, vb = s0 + L * i / (m - 1) / 1.5, s0 + L * (i + 1) / (m - 1) / 1.5; f += [(p0, p1, p2), (p0, p2, p3)]; q += [(ua, va), (ub, va), (ub, vb), (ua, va), (ub, vb), (ua, vb)]
        k.put('po_wood', V, f, q, tone, 25)
        for i, sg in ((0, -1), (m - 1, 1)): r = V[i * 8:i * 8 + 8]; g = [(0, j, j + 1) if sg > 0 else (0, j + 1, j) for j in range(1, 7)]; k.put('po_wood', r, g, [(s0 + pr[h][0] * .5, s0 + pr[h][1] * .12) for t in g for h in t], tone * 1.22)
    def rope(k, P, r=.022, n=5, sag=0.0, m=9):
        P = np.asarray(P, float)
        if len(P) == 2: t = np.linspace(0, 1, m)[:, None]; P = P[0] + (P[1] - P[0]) * t; P[:, 2] -= sag * 4 * (t[:, 0] * (1 - t[:, 0]))
        k.tube('po_rope', P, r, n, 1.0, r * 16, cap=True, seed=k.rng.randrange(999)); return P
    def lash(k, c, axis, r, turns=4, thick=.022):
        """Rope wound round a joint."""
        c = np.array(c, float); u, w = frame(np.array(axis, float)); d = unit(np.array(axis, float)); turns = min(turns, 3); m = turns * 6 + 1; a = 2 * np.pi * np.arange(m) / 6; k.tube('po_rope', c + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w) * (r + thick * .7) + d * ((np.arange(m) / (m - 1) - .5) * turns * thick * 1.75)[:, None], thick * 1.15, 4, 1.0, thick * 16, cap=False)
    def lathe(k, mat, prof, c=(0, 0, 0), n=14, col=1.0, tilt=None, crease=50, uv=None):
        """Turned: (radius, height) from the bottom up."""
        prof = np.array(prof, float); a = 2 * np.pi * np.arange(n) / n; m = len(prof); V = np.array([[r * np.cos(t), r * np.sin(t), z] for r, z in prof for t in a]); f = [q for i in range(m - 1) for j in range(n) for q in ((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n), (i * n + j, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))]
        if tilt is not None: V = V @ np.asarray(tilt).T
        col = np.asarray(col, float); cc = np.repeat(col, n, 0) if col.ndim == 2 and len(col) == m else col; k.put(mat, V + np.array(c, float), f, None, cc, crease)
    def ball(k, mat, c, r, col=1.0, n=12, m=8, sq=(1, 1, 1), paint=None, spin=None):
        t = np.linspace(0, np.pi, m + 1); a = 2 * np.pi * np.arange(n) / n; U = np.array([[np.sin(p) * np.cos(q), np.sin(p) * np.sin(q), -np.cos(p)] for p in t for q in a]); f = [q for i in range(m) for j in range(n) for q in ((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n), (i * n + j, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))]
        cc = np.asarray(col, float) if paint is None else paint(U); W = U if spin is None else U @ np.asarray(spin).T; k.put(mat, W * r * np.array(sq) + np.array(c, float), f, None, cc, 60)
    _ico = None
    def sewn(k, c, r, a, b, seam=(.22, .14, .10)):
        """A ball of hide: twelve five-sided pieces of one colour among twenty six-sided of another."""
        if Kit._ico is None:
            p = (1 + 5 ** .5) / 2; B = np.array([(-1, p, 0), (1, p, 0), (-1, -p, 0), (1, -p, 0), (0, -1, p), (0, 1, p), (0, -1, -p), (0, 1, -p), (p, 0, -1), (p, 0, 1), (-p, 0, -1), (-p, 0, 1)], float); B /= np.linalg.norm(B[0]); Fc = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]; T, K = [], []
            for i, j, l in Fc:
                g = lambda x, y: unit(B[i] * (3 - x - y) + B[j] * x + B[l] * y)
                for x in range(3):
                    for y in range(3 - x):
                        T.append((g(x, y), g(x + 1, y), g(x, y + 1))); K.append((x, y) in ((0, 0), (2, 0), (0, 2)))
                        if x + y < 2: T.append((g(x + 1, y), g(x + 1, y + 1), g(x, y + 1))); K.append(False)
            Kit._ico = np.array(T), np.array(K)
        T, K = Kit._ico; M = np.linalg.qr(np.random.default_rng(k.rng.randrange(9999)).normal(size=(3, 3)))[0]; M = M * np.sign(np.linalg.det(M)); P = T @ M.T; cc = np.repeat(np.where(K[:, None], np.array(b, float), np.array(a, float)), 3, 0).reshape(-1, 3, 3); k.f.append(('po_scope', P * r + np.array(c, float), P.copy(), cc, None))
    def block(k, mat, c, h, turn=0., col=1.0, ch=.05, tilt=(0, 0), rough=.012, wood=False):
        """A dressed block, its edges knocked off."""
        x, y, z = h; s = [(i, j, l) for i in (-1, 1) for j in (-1, 1) for l in (-1, 1)]; V, ix = [], {}
        for i, j, l in s:
            for ax in range(3): q = np.array([i * x, j * y, l * z], float); q[[b for b in range(3) if b != ax]] -= np.array([i, j, l], float)[[b for b in range(3) if b != ax]] * ch; ix[(i, j, l, ax)] = len(V); V.append(q)
        f = []
        for ax in range(3):
            b, d = (ax + 1) % 3, (ax + 2) % 3
            for sg in (-1, 1):
                q = []
                for p, r in ((-1, -1), (1, -1), (1, 1), (-1, 1)): e = [0] * 3; e[ax], e[b], e[d] = sg, p, r; q.append(ix[(*e, ax)])
                q = q if sg > 0 else q[::-1]; f += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
            for p in (-1, 1):
                for r in (-1, 1):
                    e = lambda t, w: (lambda z_: ix[(z_[0], z_[1], z_[2], w)])([t if i == ax else p if i == b else r for i in range(3)]); q = [e(-1, b), e(1, b), e(1, d), e(-1, d)]; n_ = np.cross(np.array(V[q[1]]) - V[q[0]], np.array(V[q[2]]) - V[q[0]]); q = q if n_ @ np.array([0 if i == ax else p if i == b else r for i in range(3)]) > 0 else q[::-1]; f += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
        for i, j, l in s: q = [ix[(i, j, l, 0)], ix[(i, j, l, 1)], ix[(i, j, l, 2)]]; n_ = np.cross(np.array(V[q[1]]) - V[q[0]], np.array(V[q[2]]) - V[q[0]]); f.append(tuple(q if n_ @ np.array([i, j, l]) > 0 else q[::-1]))
        V = np.array(V) + np.random.default_rng(k.rng.randrange(10 ** 6)).normal(0, rough, (len(V), 3)); ca, sa = math.cos(turn), math.sin(turn); a, b = tilt; M = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]) @ np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]]); k.put(mat, V @ M.T + np.array(c, float), f, None, col, 25)
    def basket(k, c, r, h, col=(.98, .80, .52), n=16):
        z = np.linspace(0, h, 7); R = r * (.72 + .28 * (z / h) ** .6); P = [(.01, .0)] + [(a + (.02 if i % 2 else 0), b) for i, (a, b) in enumerate(zip(R, z))] + [(R[-1] + .03, h + .03), (R[-1] - .04, h + .04), (R[-1] - .05, h * .72), (.01, h * .70)]; cc = np.array([np.array(col) * (.80 if i % 2 else 1.05) for i in range(len(P))]); cc[-2:] *= .5; k.lathe('po_scope', P, c, n, cc, crease=30); k.tube('po_rope', [np.array(c) + A(math.cos(t) * (R[-1] - .005), math.sin(t) * (R[-1] - .005), h + .03) for t in np.linspace(0, 2 * math.pi, n + 1)], .026, 5, 1.0, .4, cap=False)
    def cloth(k, X, col, thick=.028, hem=True, vs=None):
        """Two skins and a turned hem: cloth with a body."""
        n, m = X.shape[:2]; I = np.arange(n * m).reshape(n, m); a, b, c, d = I[:-1, :-1].ravel(), I[1:, :-1].ravel(), I[1:, 1:].ravel(), I[:-1, 1:].ravel(); T = np.r_[np.c_[a, b, c], np.c_[a, c, d]]; V = X.reshape(-1, 3); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = np.zeros_like(V); [np.add.at(N, T[:, i], fn) for i in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        s = np.sign(np.median(N[:, 2])) or 1; T = T if s > 0 else T[:, ::-1]; N = N * s; du = np.linalg.norm(X[1, 0] - X[0, 0]); dv = np.linalg.norm(X[0, 1] - X[0, 0]); U = np.stack(np.meshgrid(np.arange(n) * du, np.arange(m) * dv, indexing='ij'), -1).reshape(-1, 2) / 1.1
        if vs is not None: M_ = np.linalg.norm(np.diff(X[n // 2], axis=0), axis=1).sum(); U[:, 1] = np.tile(vs, n) * M_ / 1.1; c0 = col; col = lambda u, v: c0(u, np.interp(np.asarray(v) * (m - 1), np.arange(m), vs))
        q = np.arange((n - 1) * (m - 1)); cc = np.asarray(col((np.repeat(np.arange(n - 1), m - 1) + .5) / (n - 1), (np.tile(np.arange(m - 1), n - 1) + .5) / (m - 1)), float); cc = np.repeat(np.r_[cc, cc], 3, 0)
        k.f.append(('po_weave', (V + N * thick / 2)[T], N[T], cc.reshape(-1, 3, 3), U[T])); T2 = T[:, ::-1]; k.f.append(('po_weave', (V - N * thick / 2)[T2], -N[T2], cc.reshape(-1, 3, 3) * .82, U[T2]))
        if hem:
            for e in (X[0], X[-1], X[:, 0], X[:, -1]): k.tube('po_weave', e, thick * .62, 5, np.asarray(col(np.array([.0]), np.array([.0])), float)[0] * .85, .8, cap=False)
        return N.reshape(n, m, 3)
    def done(k, name, floor=0.0, h=.07, reach=(.12, .3, .7, 1.4)):
        """The shade of what stands near, sampled from a coarse solid of all of it."""
        P = np.concatenate([q[1] for q in k.f]).reshape(-1, 3); lo, hi = P.min(0) - .5, P.max(0) + .5; h = max(h, float((hi - lo).max()) / 150); n = np.ceil((hi - lo) / h).astype(int) + 1; S = np.ones(n, bool); r = np.random.default_rng(1); T = P.reshape(-1, 3, 3); ar = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2; c = np.maximum(1, np.minimum(400, np.ceil(ar / h ** 2 * 3))).astype(int); T = np.repeat(T, c, 0); w = r.dirichlet((1, 1, 1), len(T)); Q = (T * w[:, :, None]).sum(1); i = ((Q - lo) / h).round().astype(int); S[tuple(i.T)] = False; D = ndi.distance_transform_edt(S).astype(F) * h
        for mat, p, N, c, uv in k.f:
            if mat not in k.MAPPED: uv = None
            if uv is None and mat in ('po_weave', 'po_wood', 'po_rope'):         # (laid by the side it looks to)
                ax = np.abs(N.mean(1)).argmax(1); uv = np.stack([np.where(ax == 0, 1, 0), np.where(ax == 2, 1, 2)], -1); uv = np.take_along_axis(p, np.repeat(uv[:, None], 3, 1), 2) / 1.1
            q, nn = p.reshape(-1, 3), N.reshape(-1, 3); ao = np.ones(len(q))
            for i, rr in enumerate(reach):
                e = q + nn * (rr + h * .6); d = ndi.map_coordinates(D, ((e - lo) / h).T, order=1, mode='nearest') + h * .3
                if floor is not None: d = np.minimum(d, e[:, 2] - floor + .12)
                ao *= 1 - .36 * np.clip(1 - d / rr, 0, 1)
            k.add(mat, q, nn, lit(np.asarray(c, float).reshape(-1, 3), np.clip(ao, .15, 1)), None if uv is None else uv.reshape(-1, 2))
        k.save(name)
def drape(X0, pins, rest, bars=(), steps=260, it=10, seed=1, wind=(0, 0, 0), floor=None, stiff=.12, balls=()):
    """Cloth let go until it is still: X0 (n,m,3) as it is laid, `pins` {(i,j): place or None}, `rest` (du, dv) the cloth's own mesh, `bars` round poles [(a, b, r)] it lies over."""
    X = X0.astype(float).copy(); n, m = X.shape[:2]; r = np.random.default_rng(seed); X += r.normal(0, .012, X.shape); V = np.zeros_like(X); W = np.ones((n, m)); du, dv = rest
    for (i, j), p in pins.items(): W[i, j] = 0; X[i, j] = X0[i, j] if p is None else p
    C = []
    def link(di, dj, L, k):
        a = np.zeros((n, m), bool); I, J = np.meshgrid(np.arange(n), np.arange(m), indexing='ij'); ok = (I + di < n) & (J + dj < m) & (J + dj >= 0)
        for c in (0, 1): s = ok & (((I // di) % 2 == c) if di else ((J // abs(dj)) % 2 == c)); i, j = I[s], J[s]; C.append((i, j, i + di, j + dj, L, k))
    link(1, 0, du, 1.); link(0, 1, dv, 1.); link(1, 1, math.hypot(du, dv), .35); link(1, -1, math.hypot(du, dv), .35); link(2, 0, 2 * du, stiff); link(0, 2, 2 * dv, stiff); dt = 1 / 45; g = np.array([0, 0, -9.8]) + np.array(wind)
    for s in range(steps):
        V = (V + g * dt * W[..., None]) * (.985 if s < steps * .5 else .93); P = X + V * dt
        for _ in range(it):
            for i, j, a, b, L, k in C:
                d = P[a, b] - P[i, j]; l = np.sqrt((d * d).sum(-1)) + 1e-9; w0, w1 = W[i, j], W[a, b]; ws = w0 + w1; e = np.where(ws > 0, (l - L) / np.maximum(ws, 1e-9), 0) / l * k; q = d * e[:, None]; P[i, j] += q * w0[:, None]; P[a, b] -= q * w1[:, None]
            for a, b, rr in bars:
                d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); c = a + t[..., None] * d; e = P - c; l = np.linalg.norm(e, axis=-1); hit = (l < rr) & (W > 0); P[hit] = c[hit] + e[hit] / np.maximum(l[hit], 1e-6)[:, None] * rr
        V = (P - X) / dt; X = P
        for a, b, rr in bars:                                                # (it grips the pole a little)
            d = b - a; t = np.clip(((X - a) @ d) / (d @ d), 0, 1); l = np.linalg.norm(X - a - t[..., None] * d, axis=-1); V[l < rr * 1.06] *= .55
    return X
def over(X, bars, parts=4, lift=()):
    """The cloth made finer where it bends over a pole and laid round it: (points, their place along the cloth 0..1). `bars` [(a, b, radius to its middle)]."""
    n, m = X.shape[:2]; near = np.zeros(m - 1, bool)
    for a, b, r in bars:
        d = (b - a) / np.linalg.norm(b - a); P0, P1 = X[:, :-1], X[:, 1:]
        for t in np.linspace(0, 1, 9): e = P0 + (P1 - P0) * t - a; near |= (np.linalg.norm(e - (e @ d)[..., None] * d, axis=-1) < r * 1.9).any(0)
    v = [0.]
    for j in range(m - 1): v += list(j + np.arange(1, (parts if near[j] else 1) + 1) / (parts if near[j] else 1))
    v = np.array(v); j = np.minimum(v.astype(int), m - 2); f = (v - j)[None, :, None]; Y = X[:, j] * (1 - f) + X[:, j + 1] * f
    mv = np.zeros(len(v), bool); mv[1:-1] = near[np.minimum(v[1:-1].astype(int), m - 2)] | near[np.maximum(np.ceil(v[1:-1]).astype(int) - 1, 0)]
    def push():
        for a, b, r in bars:
            L = np.linalg.norm(b - a); d = (b - a) / L; e = Y - a; t = e @ d; e = e - t[..., None] * d; l = np.linalg.norm(e, axis=-1); R = r * 1.03; hit = (l < R) & (t > -.05) & (t < L + .05); Y[hit] += (e[hit] / np.maximum(l[hit], 1e-6)[:, None]) * (R - l[hit])[:, None]
    for a, b, r in lift:                                                   # a pole it only rests on: laid over its top first
        L = np.linalg.norm(b - a); d = (b - a) / L; t = (Y - a) @ d; c = a + t[..., None] * d; h_ = np.linalg.norm((Y - c)[..., :2], axis=-1); on = h_ < .55; Y[..., 2] = np.where(on, np.maximum(Y[..., 2], c[..., 2] + r * 1.03 - h_ ** 2 / 1.1), Y[..., 2])
    held = np.zeros(Y.shape[:2], bool)
    for a, b, r in bars: L = np.linalg.norm(b - a); d = (b - a) / L; e = Y - a; t = e @ d; e = e - t[..., None] * d; held |= (np.linalg.norm(e, axis=-1) < r * 1.25) & (e[..., 2] > r * .9) & (abs(d[2]) < .5)
    push()
    for _ in range(40):                                                    # drawn even round the pole
        Q = (Y[:, :-2] + Y[:, 2:]) / 2; Y[:, 1:-1] += np.where((mv[None, 1:-1] & ~held[:, 1:-1])[..., None], .3 * (Q - Y[:, 1:-1]), 0); push()
    return Y, v / (m - 1)
WORST = []
def pierced(Y, bars):
    """How far (m) a pole of radius r stands out through the cloth at worst: samples on every triangle."""
    a, b, c, d = Y[:-1, :-1], Y[1:, :-1], Y[1:, 1:], Y[:-1, 1:]; T = np.concatenate([np.stack([a, b, c], -2).reshape(-1, 3, 3), np.stack([a, c, d], -2).reshape(-1, 3, 3)]); w = np.array([(i, j, 6 - i - j) for i in range(7) for j in range(7 - i)]) / 6.; P = np.einsum('kj,njd->nkd', w, T).reshape(-1, 3); worst = 0
    for p, q, r in bars: L = np.linalg.norm(q - p); u = (q - p) / L; e = P - p; t = e @ u; l = np.linalg.norm(e - t[:, None] * u, axis=1); l = l[(t > 0) & (t < L)]; worst = max(worst, float(r - l.min()) if len(l) else 0); WORST.append((round(float(r - l.min()), 3) if len(l) else 0, r))
    return worst
