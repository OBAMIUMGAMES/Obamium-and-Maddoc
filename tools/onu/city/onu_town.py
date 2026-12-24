"""What the city lives with. python3 onu_town.py kind,kind"""
import os, sys, math, json, time
import numpy as np
from po_form import Grid, Out, noise, smooth, smin, smax, F
from pk import Kit
import onu_plan as L
_put = Kit.put; FLIPPED = {}
def put_right(k, mat, v, f, uv=None, c=1.0, crease=40):
    """Closed solids always face out, whichever way their corners were listed."""
    v, f = np.asarray(v, float), np.asarray(f, int); q = np.unique(np.round(v, 5), axis=0, return_inverse=True)[1].reshape(-1)[f]; e = np.sort(np.r_[q[:, :2], q[:, 1:], q[:, [2, 0]]], 1); n = np.unique(e, axis=0, return_counts=True)[1]; p = v[f] - v.mean(0)
    if (n == 2).mean() > .97 and np.einsum('ij,ij->i', p[:, 0], np.cross(p[:, 1], p[:, 2])).sum() < 0:
        assert uv is None and np.asarray(c).ndim < 2 or np.asarray(c).ndim == 2, mat; f = f[:, ::-1]; FLIPPED[mat] = FLIPPED.get(mat, 0) + 1
    return _put(k, mat, v, f, uv, c, crease)
Kit.put = put_right
A = lambda *q: np.array(q, float); TAU = 2 * math.pi
STONE, PALE, DARK, EARTH = A(1.0, .95, .88), A(1.22, 1.14, 1.02), A(.52, .48, .46), A(.62, .54, .48)
LS, LSD, GLOW, EMB = A(1.0, .90, .58), A(1.0, .78, .36), A(1.0, .52, .16), A(1.0, .36, .08)
def lights(name, L_): json.dump(dict(lights=L_), open(f'p/{name}.json', 'w'))
MEGA = os.path.dirname(os.path.abspath(__file__)) + '/../../envassets/cache/megakit/'; QS = {}
def quat(name, tris=None):
    """One of the Quaternius MegaKit's stones, z up, on its middle, one across; the big rocks thinned out for the small sizes they serve at."""
    if (name, tris) in QS: return QS[name, tris]
    d = json.load(open(MEGA + name + '.gltf')); b = open(MEGA + name + '.bin', 'rb').read(); V, Fc, o = [], [], 0
    def acc(i, t, w): a = d['accessors'][i]; v = d['bufferViews'][a['bufferView']]; return np.frombuffer(b, t, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    for p in d['meshes'][0]['primitives']: v = acc(p['attributes']['POSITION'], np.float32, 3).astype(float); t = {5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[d['accessors'][p['indices']]['componentType']]; V.append(v); Fc.append(acc(p['indices'], t, 1).reshape(-1, 3).astype(int) + o); o += len(v)
    V = np.concatenate(V); f = np.concatenate(Fc); V = np.c_[V[:, 0], -V[:, 2], V[:, 1]]; u, q = np.unique(V.round(4), axis=0, return_inverse=True); f = q.reshape(-1)[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    if (tris or 99) < 90:                                                 # (a small stone: its outer shape, cleanly faceted)
        from scipy.spatial import ConvexHull; h = ConvexHull(u); m = u.mean(0); f = h.simplices; s_ = np.einsum('ij,ij->i', np.cross(u[f[:, 1]] - u[f[:, 0]], u[f[:, 2]] - u[f[:, 0]]), u[f[:, 0]] - m) < 0; f[s_] = f[s_][:, ::-1]; ix, q = np.unique(f, return_inverse=True); u, f = u[ix], q.reshape(-1, 3)
    if tris and len(f) > tris: import fast_simplification as fs; u, f = fs.simplify(u.astype(np.float32), f.astype(np.int32), target_reduction=1 - tris / len(f)); u = u.astype(float)
    lo, hi = u.min(0), u.max(0); u = (u - (lo + hi) / 2) / ((hi - lo)[:2].max() / 2); QS[name, tris] = u, f; return u, f
PEB = [f'Pebble_Round_{i}' for i in range(1, 6)] + [f'Pebble_Square_{i}' for i in range(1, 7)]; ROCK = [f'Rock_Medium_{i}' for i in range(1, 5)]
def stone(k, c, r, col=1., sq=(1, 1, 1), flat=False, mat='onu_rockp', tris=84):
    rn = k.rng; u, f = quat(rn.choice(PEB), 44) if flat or np.max(r) < .13 else quat(rn.choice(ROCK), tris if np.max(r) < .40 else 150); a = rn.uniform(0, TAU); q = u @ np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]]); zz = np.abs(u[:, 2]).max(); q = q * np.r_[1, 1, (min(1.6, .34 / zz) if flat else min(1., .72 / zz))]; k.put(mat, q * np.asarray(r) * np.array(sq) + np.array(c, float), f, None, np.asarray(col, float) * np.ones(3), 26)
_ball = Kit.ball
def ball_(k, mat, c, r, col=1.0, n=12, m=8, sq=(1, 1, 1), paint=None, spin=None): return stone(k, c, r, col, sq) if mat == 'onu_rockp' else _ball(k, mat, c, r, col, n, m, sq, paint, spin)
Kit.ball = ball_
def crystal(k, c, r, h, tilt=(0, 0), col=LS, n=6, mat='onu_stone'):
    """A lightstone, cut as quartz grows: six faces of unequal breadth, a point of six facets that meet the sides at unequal heights, a short point below."""
    rn = k.rng; a = TAU * np.arange(6) / 6 + rn.uniform(0, 1) + np.array([rn.uniform(-.17, .17) for _ in range(6)]); w = np.array([rn.uniform(.86, 1.10) for _ in a]); ti = A(tilt[0], tilt[1], 0); sh = np.array([rn.uniform(.58, .80) for _ in a]) * h; sh = (sh + np.roll(sh, 1)) / 2; off = rn.uniform(0, TAU)
    at = lambda q, i, z: [r * q * w[i] * math.cos(a[i]) + ti[0] * z, r * q * w[i] * math.sin(a[i]) + ti[1] * z, z]; lo = [at(.94, i, .05 * h) for i in range(6)]; up = [at(.84, i, sh[i]) for i in range(6)]
    tip = [ti[0] * h + .22 * r * math.cos(off), ti[1] * h + .22 * r * math.sin(off), h]; bot = [-ti[0] * .16 * h, -ti[1] * .16 * h, -.16 * h]; P, U, C = [], [], []
    for i in range(6):
        j = (i + 1) % 6; s_ = rn.uniform(.78, 1.12); g0, g1 = .05, sh[i] / h
        for tr, uv in (((lo[i], lo[j], up[j]), ((-1, g0), (1, g0), (1, sh[j] / h))), ((lo[i], up[j], up[i]), ((-1, g0), (1, sh[j] / h), (-1, g1))), ((up[i], up[j], tip), ((-1, 1.05), (1, 1.05), (0, 2.))), ((lo[j], lo[i], bot), ((-1, .05), (1, .05), (0, .0)))): P += tr; U += uv; C += [np.asarray(col) * s_] * 3
    P = np.array(P) + np.asarray(c); f = np.arange(len(P)).reshape(-1, 3); N = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); mid = np.asarray(c) + ti * .4 * h + [0, 0, .4 * h]; bad = ((P[f].mean(1) - mid) * N).sum(1) < 0
    U = np.array(U, float).reshape(-1, 3, 2); C = np.array(C).reshape(-1, 3, 3); f[bad] = f[bad][:, ::-1]; U[bad] = U[bad][:, ::-1]; _put(k, mat, P, f, U.reshape(-1, 2), C.reshape(-1, 3), 4)
def sdf(o, mat, lo, hi, h, fn, tris, tone, crease=42, rough=.03, seed=3, floor=0., clip=None):
    g = Grid(lo, hi, h); X, Y, Z = g.xyz(); D = np.broadcast_to(fn(X, Y, Z), g.n).astype(F); D = D + (rough * noise(X / .8, Y / .8, Z / .8, seed) + rough * .4 * noise(X / .25, Y / .25, Z / .25, seed + 1)).astype(F); o.surface(mat, g, D, tris, tone, crease, floor, clip_z=clip); return g, D
def tint(base, k=.14, s=1.4, low=.0):
    b = np.asarray(base, float); return lambda q, n: b * ((1 + k * noise(q[:, 0] / s, q[:, 1] / s, q[:, 2] / s, 7)) * (1 - low * smooth(.7, 0, q[:, 2])))[:, None]
cap = lambda X, Y, Z, a, b, r0, r1=None: _cap(X, Y, Z, A(*a), A(*b), r0, r0 if r1 is None else r1)
def _cap(X, Y, Z, a, b, r0, r1): d = b - a; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1] + (Z - a[2]) * d[2]) / (d @ d), 0, 1); return np.sqrt((X - a[0] - d[0] * t) ** 2 + (Y - a[1] - d[1] * t) ** 2 + (Z - a[2] - d[2] * t) ** 2) - r0 - (r1 - r0) * t
ell = lambda X, Y, Z, c, r: (np.sqrt(((X - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2 + ((Z - c[2]) / r[2]) ** 2) - 1) * min(r)
def ringwedge(k, r0, r1, z0, z1, n, gap=.012, mat='onu_slab', seed=1, ch=.05, drop=.012):
    """A course of dressed stones laid in a ring."""
    rn = np.random.default_rng(seed); cut = np.sort(rn.uniform(-.16, .16, n) + np.arange(n)) * TAU / n
    for i in range(n):
        a, b = cut[i] + gap / r1 * 1.0, cut[(i + 1) % n] + (TAU if i == n - 1 else 0) - gap / r1; m = max(2, int((b - a) * r1 / .8) + 1); t = np.linspace(a, b, m); dz = rn.uniform(-drop, drop); V, f = [], []
        prof = [(r0, z0), (r0, z1 + dz - ch * .4), (r0 + ch, z1 + dz), (r1 - ch, z1 + dz), (r1, z1 + dz - ch), (r1, z0)]; p = len(prof)
        for q in t: V += [[r * math.cos(q), r * math.sin(q), z] for r, z in prof]
        for j in range(m - 1):
            for l in range(p): u, v = j * p + l, j * p + (l + 1) % p; f += [(u, v + p, v), (u, u + p, v + p)]
        for j, s in ((0, 1), ((m - 1) * p, -1)): f += [(j, j + l, j + l + 1) if s > 0 else (j, j + l + 1, j + l) for l in range(1, p - 1)]
        k.put(mat, V, f, None, STONE * rn.uniform(.80, 1.10), 28)
def jet(k, P, r0, r1, n=6):
    """A round thread of water along P, spreading as it falls, a ring of foam where it lands."""
    P = np.asarray(P, float); m = len(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); s = np.cross(T, [0, 0, 1.]); s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-6); u = np.cross(s, T); w = (r0 + (r1 - r0) * np.linspace(0, 1, m) ** 1.5)[:, None]
    V = np.concatenate([(P + w * (s * math.cos(q) + u * math.sin(q)))[:, None] for q in TAU * np.arange(n + 1) / n], 1).reshape(-1, 3); U = np.array([(j / n, i / (m - 1)) for i in range(m) for j in range(n + 1)]); f = [t for i in range(m - 1) for j in range(n) for a in [i * (n + 1) + j] for t in ((a, a + 1, a + n + 2), (a, a + n + 2, a + n + 1))]; f = np.array(f)
    k.f.append(('onu_fall', V[f], np.tile(A(0, 0, 1), (len(f), 3, 1)), np.ones((len(f), 3, 3)), U[f]))
    for c, q in ((P[-1], .30), (P[0], .16)):
        b = TAU * np.arange(13) / 12; V = np.r_[[[c[0], c[1], -.375]], np.c_[c[0] + q * np.cos(b), c[1] + q * np.sin(b), b * 0 - .385]]; U = np.r_[[[.05, .5]], np.c_[b * 0 + .05, b * 0]]; f = np.array([(0, i + 1, i + 2) for i in range(12)]); k.f.append(('onu_fall', V[f], np.tile(A(0, 0, 1), (12, 3, 1)), np.ones((12, 3, 3)), U[f]))
def fall(k, P, w0, w1, col=1.):
    """A sheet of water let go along the points P."""
    P = np.asarray(P, float); m = len(P); d = P[-1] - P[0]; s = A(-d[1], d[0], 0) if abs(P[len(P) // 2][2] - P[0][2]) < .5 else A(P[0][0], P[0][1], 0); s /= max(1e-6, np.linalg.norm(s)); V, f, uv = [], [], []
    for i in range(m): w = w0 + (w1 - w0) * i / (m - 1); V += [P[i] - s * w / 2, P[i], P[i] + s * w / 2]
    V = np.array(V); up = np.cross(s, d); V[1::3] += up / np.linalg.norm(up) * .05 * (1 if up[2] > 0 else -1)
    for i in range(m - 1):
        for j in range(2):
            a = i * 3 + j; t = [(a, a + 1, a + 4), (a, a + 4, a + 3)]; f += t; uv += [((q % 3) / 2, (q // 3) / (m - 1)) for x in t for q in x]
    k.f.append(('onu_fall', V[np.array(f)], np.tile(A(0, 0, 1), (len(f), 3, 1)), np.full((len(f), 3, 3), col), np.array(uv).reshape(-1, 3, 2)))
# ------------------------------------------------------------------ the heart
TOP = 1.5
def dais():
    """The Suva's round platform, the ring of water below it, the four stair bridges over."""
    k = Kit(5); r0, r1 = L.RING
    for i, (r, z0, z1, n) in enumerate(((r0 + .16, -1.1, -.10, 17), (r0 + .04, -.10, .62, 19), (r0 - .06, .62, 1.22, 18))): ringwedge(k, r - .7, r, z0, z1, n, seed=i + 1)
    ringwedge(k, r0 - 1.5, r0 + .22, 1.22, TOP, 24, seed=5, ch=.07); ringwedge(k, 4.6, r0 - 1.5, 1.2, TOP - .015, 18, seed=6, ch=.03); ringwedge(k, 3.1, 4.6, 1.2, TOP - .02, 12, seed=7, ch=.03)
    ringwedge(k, .3, 3.1, TOP - .1, TOP + .26, 11, seed=8, ch=.06); ringwedge(k, .1, 2.55, TOP + .1, TOP + .5, 9, seed=9, ch=.06)
    ringwedge(k, r1 - .1, r1 + .62, -1.1, .30, 40, seed=10, ch=.08); ringwedge(k, r1 + .62, r1 + 1.9, -.2, .035, 38, seed=11, ch=.03); ringwedge(k, r1 + 1.9, r1 + 3.3, -.2, .03, 34, seed=12, ch=.03)
    for q in range(4):                                                        # stairs over the water
        a = q * TAU / 4; c, s = math.cos(a), math.sin(a); R = lambda x, y: (x * c - y * s, x * s + y * c)
        n = 6
        for i in range(n):
            x = r0 - .05 + (n - 1 - i + .5) * .62; z = TOP - (n - 1 - i) * TOP / n - .0; z = TOP * (i + 1) / n if False else TOP - (n - 1 - i) * (TOP / n); x = r0 + (n - 1 - i) * .62 + .25; k.block('onu_slab', (*R(x, 0), z - .16 - .03), (.36, 1.62, .16), a, STONE * k.rng.uniform(.9, 1.12), .035, rough=.008)
        for sd in (-1, 1):                                                    # its sides: an arch of three stones, a low kerb with the steps
            V = []; m = 9
            for i in range(m): t = i / (m - 1); x = r0 - .2 + t * 4.3; top = TOP + .16 - (TOP + .02) * t; bot = -.75 + 1.25 * math.sin(math.pi * min(1, t * 1.05)) ** .8; V += [(x, sd * 1.55, bot), (x, sd * 1.55, top), (x, sd * 1.92, top), (x, sd * 1.92, bot)]
            V = np.array([(*R(x, y), z) for x, y, z in V]); f = []
            for i in range(m - 1):
                for j in range(4): u, v = i * 4 + j, i * 4 + (j + 1) % 4; f += [(u, v, v + 4), (u, v + 4, u + 4)] if sd > 0 else [(u, v + 4, v), (u, u + 4, v + 4)]
            f += [(0, 2, 1), (0, 3, 2), (4 * m - 4, 4 * m - 3, 4 * m - 2), (4 * m - 4, 4 * m - 2, 4 * m - 1)]; T = np.array(f); C = V[T].mean(1) - V.mean(0); 
            k.put('onu_slab', V, f, None, STONE * .94, 30)
            for x, z in ((r0 + .1, TOP + .2), (r0 + 4.05, .16)): k.block('onu_slab', (*R(x, sd * 1.74), z), (.26, .26, .34), a, PALE * .9, .07)
    for i in range(8):                                                        # the ring's own jets, between the bridges: each bends over to both sides
        a = (i // 2) * TAU / 4 + (.50, 1.07)[i % 2]; r = (r0 + r1) / 2 + .1
        for sd in (-1, 1): t = np.linspace(0, 1, 14); b = a + sd * t * .95 / r; jet(k, np.c_[r * np.cos(b), r * np.sin(b), -.40 + 3.6 * t * (1 - t) * 1.15], .030, .055)
    k.done('dais', floor=None, h=.12); lt = []
    for q in range(4):
        for sd in (-1, 1): a = q * TAU / 4; lt.append([*(np.array([math.cos(a) * (r0 + 4.05) - math.sin(a) * sd * 1.74, math.sin(a) * (r0 + 4.05) + math.cos(a) * sd * 1.74]) * 1.0), .9, .5, 'stone'])
    k = Kit(6); n = 72; V, f = [], []
    for i in range(n): a = TAU * i / n; V += [[(r0 - .1) * math.cos(a), (r0 - .1) * math.sin(a), 0], [(r1 + .1) * math.cos(a), (r1 + .1) * math.sin(a), 0]]
    for i in range(n): a, b = 2 * i, 2 * ((i + 1) % n); f += [(a, a + 1, b + 1), (a, b + 1, b)]
    o = Out(); T = np.array(V)[np.array(f)]; o.add('onu_water', T, np.tile([0, 0, 1.], (len(f) * 3, 1)), np.full((len(f) * 3, 3), .55)); o.save('ringwater')
IRON = A(.235, .20, .175)
def claws(k, c, r, h, z0, z1, n=4, up=1, turn=.4):
    """Iron fingers that lie along the crystal and bend in over its shoulder, a band round them."""
    c = np.asarray(c, float); prof = [(1.02, 0.), (1.17, .16), (1.14, .55), (1.06, .84), (.86, 1.)]
    for i in range(n): a = turn + TAU * i / n; d = A(math.cos(a), math.sin(a), 0); k.tube('onu_iron', np.array([c + d * r * q + A(0, 0, z0 + (z1 - z0) * t) for q, t in prof]), .019 * (r / .15) ** .6, 5, IRON, cap=True)
    zb = z0 + (z1 - z0) * .50; w = .016 * (r / .15) ** .6; ring(k, c + A(0, 0, zb), r * 1.03, r * 1.24, w, IRON * 1.1)
def ring(k, c, r0, r1, w, col, n=12):
    V = [[c[0] + r * math.cos(TAU * i / n), c[1] + r * math.sin(TAU * i / n), c[2] + z] for i in range(n) for r, z in ((r0, -w), (r1, -w), (r1, w), (r0, w))]; f = []
    for i in range(n):
        for l in range(4): u, v, p, q = i * 4 + l, i * 4 + (l + 1) % 4, (i + 1) % n * 4 + l, (i + 1) % n * 4 + (l + 1) % 4; f += [(u, p, q), (u, q, v)]
    k.put('onu_iron', V, f, None, col, 40)
def cup(k, c, prof, col, n=12):
    """A turned iron cup or cap round any upright line: (radius, height) from below up, outside then in."""
    m = len(prof); V = [[c[0] + r * math.cos(TAU * i / n), c[1] + r * math.sin(TAU * i / n), c[2] + z] for i in range(n) for r, z in prof]; f = []
    for i in range(n):
        for l in range(m - 1): u, v, p, q = i * m + l, i * m + l + 1, (i + 1) % n * m + l, (i + 1) % n * m + l + 1; f += [(u, p, q), (u, q, v)]
    _put(k, 'onu_iron', V, f, None, col, 40)
def held(k, c, r, h, n=3):
    """A lightstone standing in an iron socket: its foot sunk in the cup, four claws up its sides."""
    c = np.asarray(c, float); crystal(k, c, r, h); cup(k, c, [(.001, -.24 * h), (r * .75, -.22 * h), (r * 1.05, -.12 * h), (r * 1.36, .10 * h), (r * 1.30, .14 * h), (r * .80, .12 * h), (.001, .11 * h)], IRON); claws(k, c, r, h, .08 * h, .66 * h, n)
def hung(k, c, r, h):
    """A lightstone hanging point down from an iron cap its broad end is set in."""
    c = np.asarray(c, float); b = len(k.f); crystal(k, (0, 0, 0), r, h); m, p, nn, cc, uv = k.f[b]; k.f[b] = (m, p * [1, -1, -1] + c + A(0, 0, h), nn * [1, -1, -1], cc, uv)
    cup(k, c + A(0, 0, h), [(r * .84, -.16 * h), (r * 1.24, -.16 * h), (r * 1.20, -.02 * h), (r * .62, .13 * h), (r * .26, .18 * h), (.001, .20 * h)], IRON); claws(k, c * [1, 1, 1] + A(0, 0, h), r, h, -.10 * h, -.62 * h, 3)
def lamp():
    """A lightstone in an iron socket on top of a stout post, three braces from post to socket, stones round its foot."""
    k = Kit(8); [stone(k, (.21 * math.cos(a), .21 * math.sin(a), .07), .25 + .05 * math.sin(3 * a), STONE * (1.15 + .15 * math.cos(2 * a)), tris=60) for a in np.arange(5) * TAU / 5]
    k.log((0, 0, -.2), (.0, .0, 2.18), .095, .08, tone=.8); ring(k, A(0, 0, 1.72), .07, .115, .035, IRON); ring(k, A(0, 0, 2.10), .07, .115, .045, IRON)
    for i in range(3): a = TAU * i / 3 + .2; d = A(math.cos(a), math.sin(a), 0); k.tube('onu_iron', np.array([d * .10 + A(0, 0, 1.72), d * .21 + A(0, 0, 1.90), d * .24 + A(0, 0, 2.10), d * .19 + A(0, 0, 2.27)]), .021, 5, IRON, cap=True)
    held(k, (0, 0, 2.36), .18, .86); k.done('lamp'); lights('lamp', [[0, 0, 2.86, 1.25, 'stone']])
def cluster(v):
    """Lightstones as they grow: one tall, a few leaning off it, a crown of small ones round the foot, broken rock where they came through."""
    k = Kit(20 + v); r = np.random.default_rng(v + 3); S_ = (1.15, .72, 1.45)[v]; crystal(k, (0, 0, -.06), .20 * S_, 1.30 * S_, (r.uniform(-.08, .08), r.uniform(-.08, .08)))
    for ring, n, d0, h0, lean in ((0, (3, 3, 4)[v], .27, .82, .34), (1, (7, 5, 9)[v], .46, .42, .75)):
        for i in range(n): a = TAU * (i + r.uniform(-.28, .28)) / n + ring * .5; d = d0 * S_ * r.uniform(.85, 1.2); h = h0 * S_ * r.uniform(.68, 1.18); crystal(k, (d * math.cos(a), d * math.sin(a), -.06), h * r.uniform(.15, .20), h, (lean * math.cos(a) * r.uniform(.7, 1.2), lean * math.sin(a) * r.uniform(.7, 1.2)))
    for i in range((7, 5, 9)[v]): a = TAU * (i + r.uniform(-.3, .3)) / (7, 5, 9)[v]; q = S_ * r.uniform(.55, .78); stone(k, (q * math.cos(a), q * math.sin(a), .03), S_ * r.uniform(.13, .28), STONE * r.uniform(.95, 1.3))
    k.done(f'cluster{v}'); lights(f'cluster{v}', [[0, 0, .9 * S_, (1.1, .7, 1.5)[v], 'stone']])
def gravel(v):
    """A drift of loose Quaternius pebbles and a stone or two."""
    k = Kit(400 + v); r = np.random.default_rng(400 + v); n = (22, 16, 26)[v]
    for i in range(n): a, d = r.uniform(0, TAU), 1.7 * r.random() ** .75; s_ = r.choice([.07, .10, .15, .21], p=[.35, .35, .2, .1]) * r.uniform(.85, 1.2); stone(k, (d * math.cos(a) * 1.3, d * math.sin(a) * .8, s_ * .16), s_ * 1.25, STONE * r.uniform(1.1, 1.75), flat=s_ < .19)
    k.done(f'gravel{v}', floor=None)
def gempool():
    """The round pool lined with pebbles, the village's name laid on its bed in red-brown stones."""
    k = Kit(90); rn = np.random.default_rng(4); R = 4.4
    k.lathe('onu_slab', [(0, -.60), (R * .55, -.60), (R - .1, -.62), (R + .12, -1.0)][::-1], n=40, col=A(.34, .33, .36))
    tn = math.pi - .66; cx, cy, _ = L.POOLS[0]; ct, st = math.cos(tn), math.sin(tn); world = lambda x, y: (cx + ct * x - st * y, cy + st * x + ct * y); run = lambda x, y: float(L.line(np.array(x), np.array(y), L.STREAM))          # (the brook's middle line)
    for r, n, up in ((R + .10, 30, .05), (R + .62, 27, .03), (R - .30, 34, -.02)):                                 # stones on the bank, sunk a third into it; none where the brook comes in and goes out
        for i in range(n):
            a = TAU * (i + rn.uniform(-.34, .34)) / n; rr = r + rn.uniform(-.14, .16); x, y = rr * math.cos(a), rr * math.sin(a); wx, wy = world(x, y); q = rn.uniform(.17, .34) * (1 if r > R else .8)
            if run(wx, wy) < 2.3 + q or rn.random() < .10: continue
            stone(k, (x, y, max(-.60, float(L.ground(wx, wy))) + q * .16 + up), q * 1.1, STONE * rn.uniform(.62, 1.05), (1, rn.uniform(.75, 1.15), rn.uniform(.9, 1.25)), mat='onu_rockp', tris=60)
    d = np.load('word_raw.npz'); T = d[[x for x in d.files if x.endswith('p')][0]] if any(x.endswith('p') for x in d.files) else d[d.files[0]]; T = np.asarray(T, float).reshape(-1, 3, 3); q = np.c_[T.reshape(-1, 3)[:, 0], T.reshape(-1, 3)[:, 2]].reshape(-1, 3, 2); X2 = lambda a, b: a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; ar = X2(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); q = q[np.abs(ar) > 1e-6]; xs = np.sort(q.reshape(-1, 2)[:, 0]); m0, m1 = q[:, :, 0].min(1), q[:, :, 0].max(1); tst = np.linspace(xs[0] + .1, xs[-1] - .1, 900); emp = np.array([not ((m0 < t) & (m1 > t)).any() for t in tst]); runs = np.split(np.flatnonzero(emp), np.flatnonzero(np.diff(np.flatnonzero(emp)) > 1) + 1); cut = tst[int(np.median(max(runs, key=len)))]; out = []
    for w_, yy in ((q[m1 < cut], .98), (q[m0 > cut], -.98)): lo, hi = w_.reshape(-1, 2).min(0), w_.reshape(-1, 2).max(0); print('word', (hi - lo).round(2)); out.append((w_ - (lo + hi) / 2) * 1.62 / (hi - lo)[1] + [0, yy])
    q = np.concatenate(out); lo, hi = q.reshape(-1, 2).min(0), q.reshape(-1, 2).max(0)
    w = np.abs(X2(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])); pk_ = []; cell = {}
    for _ in range(26000):
        t = q[rn.choice(len(q), p=w / w.sum())]; a, b = rn.random(2); a, b = (1 - a, 1 - b) if a + b > 1 else (a, b); p = t[0] + a * (t[1] - t[0]) + b * (t[2] - t[0]); c = tuple((p / .1).astype(int))
        if all((p[0] - o[0]) ** 2 + (p[1] - o[1]) ** 2 > .105 ** 2 for i in (-1, 0, 1) for j in (-1, 0, 1) for o in cell.get((c[0] + i, c[1] + j), [])): cell.setdefault(c, []).append(p); pk_.append(p)
    print('gems', len(pk_), 'span', hi - lo); C = A(.52, .085, .035)
    V, f, cc = [], [], []
    for p in pk_:
        r = rn.uniform(.060, .082); a = rn.uniform(0, 1); b = len(V); V += [(p[0] + r * math.cos(a + TAU * i / 5), p[1] + r * math.sin(a + TAU * i / 5), -.595) for i in range(5)] + [(p[0] + rn.uniform(-.015, .015), p[1] + rn.uniform(-.015, .015), -.595 + r * 1.0)]; t = [(b + i, b + (i + 1) % 5, b + 5) for i in range(5)]; f += t; cc += [C * rn.uniform(.6, 1.25)] * 5
    k.put('onu_gem', V, f, None, np.repeat(np.array(cc), 3, 0), 5); k.done('gempool', floor=None)
def stalagmite():
    """The great stalagmite in Whenua's hall, set with lightstones (the 2001 game's)."""
    o = Out(); H, R = 8.6, 1.9; rn = np.random.default_rng(8)
    def body(X, Y, Z):
        t = np.clip(Z / H, 0, 1); a = np.arctan2(Y, X); q = np.hypot(X - .25 * np.sin(Z * .7), Y - .2 * np.cos(Z * .6)); r = (.22 + (R - .22) * (1 - t) ** .9) * (1 + .07 * np.sin(5 * a + Z * .4) + .05 * np.sin(Z * 4.4 + 2 * np.sin(a + 1) + 1.3 * np.sin(Z * .9))) + 1.1 * np.exp(-np.clip(Z, 0, None) / .5); return np.maximum((q - r) * .8, Z - H)
    g, D = sdf(o, 'onu_rockp', (-3.6, -3.6, -.2), (3.6, 3.6, H + .3), .09, body, 9000, lambda q, n: np.tile(A(1.30, .96, .70), (len(q), 1)) * (.8 + .3 * noise(q[:, 0] / 1.2, q[:, 1] / 1.2, q[:, 2] / 1.2, 9))[:, None], 44, .03, clip=-.1); o.save('stalagmite')
    k = Kit(91); L_ = []
    for i in range(34):
        z = .7 + (H - 1.6) * (i / 33) ** 1.15; a = i * 2.4 + rn.uniform(-.3, .3); t = np.linspace(0, 4, 300); v = g.at(D, np.c_[t * math.cos(a), t * math.sin(a), t * 0 + z]); r = t[np.flatnonzero(v < 0)[-1]] if (v < 0).any() else .2; h = rn.uniform(.34, .62) * (1.15 - .5 * i / 33); d = A(math.cos(a), math.sin(a), 0); k2 = Kit(100 + i); crystal(k2, (0, 0, 0), h * .30, h)
        for m, V, N, c, u in k2.f: e = np.array([-d[1], d[0], 0]); w = d * .82 + A(0, 0, .57); w /= np.linalg.norm(w); e2 = np.cross(w, e); M = np.stack([e, e2, w], 0); k.f.append((m, V @ M + d * (r - .06) + A(0, 0, z), N @ M, c, u))
        if i % 3 == 0: L_.append([*(d * (r + .7) + A(0, 0, z + .3)), .62, 'stone'])
    k.done('_g', floor=None); d = np.load('p/_g.npz')
    for m in {x.split('|')[0] for x in d.files}: o.add(m, d[m + '|p'], d[m + '|n'], d[m + '|c'])
    o.save('stalagmite'); lights('stalagmite', L_)
def fishline():
    """Blind cave fish hung on a line to dry."""
    o = Out()
    def fish(X, Y, Z): b = ell(X, Y, Z, (0, 0, -.40), (.045, .115, .30)); t = np.maximum(np.maximum(np.abs(X) - .014, np.abs(Y) - .05 - .42 * np.clip(-.64 - Z, 0, 1)), np.abs(Z + .76) - .10); f = np.maximum(np.maximum(np.abs(X) - .012, np.abs(Y - .11) - .06), np.abs(Z + .36) - .09); return smin(smin(b, t, .05), f, .03)
    sdf(o, 'po_scope', (-.12, -.25, -.95), (.12, .25, .0), .016, fish, 420, lambda q, n: A(1.05, .92, .84) * (.70 + .5 * smooth(0, .1, np.abs(q[:, 1])))[:, None], 50, .003, clip=None); o.save('_f'); d = np.load('p/_f.npz'); k = Kit(92); H_ = 2.35; k.rope([(-1.95, 0, H_), (-1, 0, H_ - .06), (0, 0, H_ - .08), (1, 0, H_ - .06), (1.95, 0, H_)], .018, m=6)
    for q in (-1, 1):
        k.log((q * 2.05, -.42, -.25), (q * 1.95, .03, 2.62), .065, .05); k.log((q * 2.05, .42, -.25), (q * 1.95, -.03, 2.62), .065, .05); k.lash((q * 1.95, 0, H_ + .06), (0, 0, 1), .09)
    k.log((-2.25, 0, H_ + .14), (2.25, 0, H_ + .16), .05, .045); rn = np.random.default_rng(2)
    for i in range(8):
        a = math.pi / 2 + rn.uniform(-.5, .5); s = rn.uniform(.8, 1.15); M = np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]]); x = -1.6 + i * .46; p = d['po_scope|p'].reshape(-1, 3, 3); k.f.append(('po_scope', p * s @ M + A(x, 0, H_ - .10), d['po_scope|n'].reshape(-1, 3, 3) @ M, d['po_scope|c'].reshape(-1, 3, 3) * rn.uniform(.8, 1.2), None)); k.lash((x, 0, H_ - .09), (0, 0, 1), .03)
    k.basket(A(.9, -.75, 0), .34, .42); k.done('fishrack')
def stallamp():
    """A lightstone hung under a stall's cloth."""
    k = Kit(32); k.rope([(0, 0, .55), (0, 0, 0)], .012, m=3); hung(k, (0, 0, -.46), .10, .42); k.done('stallamp', floor=None); lights('stallamp', [[0, 0, -.55, .85, 'stone']])
def candles():
    """A shallow clay bowl of gravel with three small lightstones set in it, by a door."""
    k = Kit(30); k.lathe('po_clay' if 0 else 'onu_clay', [(.001, .0), (.24, .0), (.38, .10), (.43, .20), (.39, .20), (.34, .13), (.001, .12)], n=14, col=STONE)
    for i in range(7): a = TAU * i / 7; stone(k, (.22 * math.cos(a), .22 * math.sin(a), .14), .085, STONE * 1.1, flat=True)
    for x, y, h in ((0, .02, .46), (.13, -.08, .30), (-.13, -.05, .25)): crystal(k, (x, y, .12), h * .17, h, (x * 1.2, y * 1.2))
    k.done('candles'); lights('candles', [[0, 0, .5, .42, 'stone']])

def torch():
    k = Kit(31); k.log((0, 0, -.2), (0, .02, 1.7), .075, .06, tone=.7); k.lathe('onu_iron', [(.05, 1.62), (.20, 1.80), (.24, 2.0), (.19, 2.0), (.12, 1.86)], n=10, col=A(.5, .42, .36)); k.lash((0, 0, 1.55), (0, 0, 1), .07)
    for i in range(5): a = i * 1.25; k.ball('onu_glow', (.08 * math.cos(a), .08 * math.sin(a), 1.95), .08, EMB, 6, 4)
    k.done('torch'); lights('torch', [[0, 0, 2.25, 1.1, 'fire']]); json.dump([[0, 0, 1.96, .20, .62]], open('p/torch.fires.json', 'w'))
def hearth():
    """A fire in a ring of stones, a pot over it, logs to sit on."""
    k = Kit(33); r = np.random.default_rng(3)
    for i in range(11): a = TAU * i / 11; k.ball('onu_rockp', (.62 * math.cos(a), .62 * math.sin(a), .10), .17 * r.uniform(.85, 1.15), STONE * r.uniform(.5, .8), 8, 6, (1.1, 1, .8))
    for i in range(6): a = i * 1.05; k.log((.48 * math.cos(a), .48 * math.sin(a), .08), (.05 * math.cos(a + 2), .05 * math.sin(a + 2), .34), .055, .04, tone=.42)
    k.lathe('onu_glow', [(.36, .03), (.2, .09), (.001, .12)], n=9, col=EMB * .8)
    for s in (-1, 1): k.log((s * .95, 0, -.1), (s * .93, .02, 1.55), .05, .04); k.log((s * .95, -.02, 1.3), (s * 1.08, .02, 1.72), .035, .025)
    k.log((-1.1, 0, 1.55), (1.1, 0, 1.55), .038, .034); k.lathe('onu_iron', [(.02, .62), (.2, .64), (.30, .80), (.29, 1.0), (.24, 1.06), (.27, 1.10), (.22, 1.09), (.19, .98), (.02, .96)], n=14, col=A(.34, .30, .28)); k.rope([(-.24, 0, 1.06), (0, 0, 1.53)], .014); k.rope([(.24, 0, 1.06), (0, 0, 1.53)], .014)
    for a, R in ((.4, 2.0), (2.5, 2.05), (4.3, 1.95)): c, s = math.cos(a), math.sin(a); k.log((R * c - .85 * s, R * s + .85 * c, .22), (R * c + .85 * s, R * s - .85 * c, .23), .24, .21, tone=.8, n=10)
    k.done('hearth'); lights('hearth', [[0, 0, .9, 1.35, 'fire']]); json.dump([[0, 0, .14, .34, .62]], open('p/hearth.fires.json', 'w'))
def bridge():
    """The game's little slab bridge: one thick bent stone, a kerb each side."""
    o = Out()
    def f(X, Y, Z):
        z = .62 - .072 * Y * Y * .62; b = np.maximum(np.maximum(np.abs(Z - z + .20) - .20, np.abs(X) - 2.3), np.abs(Y) - 3.45); ker = np.maximum(np.maximum(np.abs(np.abs(X) - 2.12) - .20, np.abs(Z - z - .12) - .20), np.abs(Y) - 3.3); ab = np.maximum(np.maximum(np.abs(np.abs(Y) - 3.2) - .75, np.abs(X) - 2.45), Z - z + .12); return smin(smin(b, ker, .10), ab, .15)
    sdf(o, 'onu_slab', (-2.9, -4.4, -1.2), (2.9, 4.4, 1.3), .075, f, 2600, tint(STONE * 1.05), 34, .025, clip=-1.1); o.save('bridge')
def stair():
    k = Kit(40); n = 20
    for i in range(n): k.block('onu_slab', (L.SL * (i + .5) / n + .02, 0, L.RISE * (i + 1) / n - .14), (L.SL / n / 2 + .035, L.SW + .02, .14), 0, STONE * k.rng.uniform(.82, 1.08), .03, rough=.010)
    for i in range(6): t = (i + .5) / 6; k.block('onu_slab', (L.SL * t, -L.SW - .13, L.RISE * t + .12), (L.SL / 12 - .02, .17, .24), 0, STONE * k.rng.uniform(.85, 1.05), .06, (0, -0.0))
    k.f = k.f[:]; k.done('stair', floor=None)
def greatstair():
    k = Kit(41); n = 16; ln = L.CS[2] - L.CS[1]
    for i in range(n):
        xs = np.linspace(-9.0, 9.0, 6) + np.r_[0, [k.rng.uniform(-.6, .6) for _ in range(4)], 0]
        for a, b in zip(xs, xs[1:]): k.block('onu_slab', ((a + b) / 2, -ln * (i + .5) / n, 4 * (i + 1) / n - .15), ((b - a) / 2 - .012, ln / n / 2 + .04, .15), 0, STONE * k.rng.uniform(.84, 1.08), .035, rough=.008)
    k.done('greatstair', floor=None); o = Out()
    for s in (-1, 1):
        def f(X, Y, Z): t = np.clip(-Y / ln, 0, 1); return np.maximum(np.maximum(np.abs(X - s * 9.75) - .85, Z - 4.0 * t - .75 - .25 * noise(X / 2, Y / 2, Z * 0, 5)), np.maximum(Y - .8, -Y - ln - 1.0))
        sdf(o, 'onu_rockp', (s * 9.75 - 1.6, -ln - 1.8, -.8), (s * 9.75 + 1.6, 1.6, 5.8), .13, lambda X, Y, Z: smax(f(X, Y, Z), -Z - .7, .1), 1500, tint(STONE * .85), 40, .10, 9 + s, clip=-.65)
    o.save('stairflank')
def mstone(v):
    """The market's Mata Nui Stones: Po-Koro's own oval faces (tools/landmarks/po/po_stone.py makes p/matanui_*.npz), brought down the Po-Wahi road."""
    n, h = (('road_b', 4.3), ('big', 3.1), ('road_a', 5.2))[v]; s = (3.3, 2.3, 1.55)[v] / h; d = dict(np.load(f'p/matanui_{n}.npz')); d['po_head|p'] = d['po_head|p'] * s - np.array([0, 0, .05]); d['po_head|c'] = d['po_head|c'] * np.array([1.0, .97, .86]); np.savez(f'p/mstone{v}.npz', **{k: x.astype(np.float32) for k, x in d.items()})
def mushrooms(v):
    """A walled bed of pale mushrooms (as in Dave Max's drawing)."""
    k = Kit(50 + v); r = np.random.default_rng(50 + v); a0, b0 = ((3.0, 1.5), (2.0, 2.0))[v]; n = 22
    for i in range(n):
        a = TAU * i / n; k.ball('onu_rockp', (a0 * math.cos(a), b0 * math.sin(a), .16), .38, STONE * r.uniform(.62, .95), 8, 6, (1.15, .8, .85 + .3 * r.random()), spin=np.array([[math.cos(a + 1.57), -math.sin(a + 1.57), 0], [math.sin(a + 1.57), math.cos(a + 1.57), 0], [0, 0, 1]]))
    k.lathe('onu_earthp', [(1.02, .05), (.9, .30), (.5, .40), (.001, .42)], n=20, col=EARTH); m, p, nn, c, uv = k.f[-1]; k.f[-1] = (m, p * [a0, b0, 1], nn, c, uv)
    for i in range((26, 22)[v]):
        a, d = r.uniform(0, TAU), r.uniform(0, .84) ** .6; x, y = a0 * d * math.cos(a), b0 * d * math.sin(a); h = r.uniform(.25, .95) * (1.25 if i < 4 else .8); w = h * r.uniform(.36, .55); col = A(1.35, 1.18, .98) if i % 4 else A(1.05, .62, .40); lx, ly = r.uniform(-.1, .1, 2)
        k.tube('po_scope', [(x, y, .3), (x + lx * .4, y + ly * .4, .3 + h * .5), (x + lx, y + ly, .32 + h)], [w * .22, w * .15, w * .17], 7, A(.80, .72, .60)); k.lathe('po_scope', [(w * .16, h * .92), (w * .9, h * .86), (w, h * .92), (w * .86, h * 1.08), (w * .45, h * 1.24), (.001, h * 1.28)], (x + lx, y + ly, .32), 11, [A(.62, .52, .42), A(.62, .52, .42)] + [col * .60 * q for q in (.9, 1.0, 1.08, 1.12)])
    k.done(f'mush{v}')
def cart():
    """The Great Mine's cart, full of lightstones."""
    k = Kit(60); r = np.random.default_rng(6)
    for x in (-.55, .55):
        for y in (-.62, .62): k.lathe('onu_iron', [(.001, -.05), (.24, -.05), (.26, -.02), (.26, .03), (.20, .05), (.001, .05)], n=14, col=A(.5, .44, .40), tilt=np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]])); m, p, nn, c, uv = k.f[-1]; k.f[-1] = (m, p + A(x, y, .26), nn, c, uv)
        k.beam((x * .72, -1.0, .42), (x * .72, 1.0, .42), .12, .12, tone=.55)
    for y in (-.62, .62): k.log((-.6, y, .26), (.6, y, .26), .04, .04, tone=.4)
    for i, z in enumerate((.62, .85, 1.08)):
        w = .58 + .07 * i; l = 1.0 + .07 * i
        for s in (-1, 1): k.beam((s * w, -l, z), (s * w, l, z), .22, .05, (s * -1., 0, .25), .9); k.beam((-w, s * l, z), (w, s * l, z), .22, .05, (0, s * -1., .25), .8)
    k.beam((0, -.95, .50), (0, .95, .50), 1.1, .05, tone=.5)
    for s in (-1, 1):
        for y in (-.7, .7): k.beam((s * .57, y, .44), (s * .76, y, 1.24), .07, .04, (0, 1, 0), 1.0); m, p, nn, c, uv = k.f[-1]
    for i in range(13): crystal(k, (r.uniform(-.42, .42), r.uniform(-.78, .78), r.uniform(.82, 1.0)), r.uniform(.09, .16), r.uniform(.30, .55), (r.uniform(-.7, .7), r.uniform(-.7, .7)))
    k.done('cart'); lights('cart', [[0, 0, 1.6, .8, 'stone']])
def rails():
    k = Kit(61)
    for i in range(10): k.beam((-.98 + k.rng.uniform(-.06, .06), -4.5 + i, .0), (.98 + k.rng.uniform(-.06, .06), -4.5 + i + k.rng.uniform(-.05, .05), .0), .28, .20, tone=.62)
    for s in (-1, 1):
        k.block('onu_iron', (s * .55, 0, .155), (.035, 5.0, .055), 0, A(.62, .50, .42), .012)
        for i in range(10): k.block('onu_iron', (s * .55, -4.5 + i, .108), (.10, .07, .012), 0, A(.46, .38, .32), .004)
    k.done('rails')
def ussal():
    """An Ussal crab: broad shell, one great claw, a saddle of hide."""
    o = Out(); legs = []
    for s in (-1, 1):
        for i, y in enumerate((-.45, .05, .52)): a = s * (1.0 + .0 * i); legs.append(((s * .75, y, .95), (s * 1.55, y * 1.55 + (i - 1) * .10, 1.45 - .08 * i), (s * 1.95, y * 1.9 + (i - 1) * .18, -.02)))
    def body(X, Y, Z):
        sh = ell(X, Y, Z, (0, .08, 1.10), (1.28, 1.0, .50)); sh = smax(sh, .80 - Z, .12); belly = ell(X, Y, Z, (0, 0, .92), (1.02, .84, .30)); d = smin(sh, belly, .08); a = np.arctan2(Y - .08, X); d = d - .035 * np.cos(a * 9) * smooth(.4, 1.1, np.hypot(X, Y)); d = smin(d, cap(X, Y, Z, (0, -.7, 1.0), (0, -1.05, .98), .30, .20), .12)
        for s in (-1, 1): d = smin(d, cap(X, Y, Z, (s * .20, -.98, 1.08), (s * .30, -1.18, 1.42), .06, .05), .05); d = smin(d, ell(X, Y, Z, (s * .31, -1.21, 1.47), (.085, .085, .085)), .02)
        for a_, b, c in legs: d = smin(smin(d, cap(X, Y, Z, a_, b, .13, .10), .07), smin(cap(X, Y, Z, b, c, .115, .03), ell(X, Y, Z, b, (.15, .15, .15)), .05), .04)
        for s, m in ((-1, 1.35), (1, .85)):
            e, h = (s * 1.25, -.95, .95), (s * 1.02, -1.50, .80); d = smin(d, smin(cap(X, Y, Z, (s * .8, -.55, .95), e, .13, .11), cap(X, Y, Z, e, h, .11, .12), .05), .06); c = (h[0] - s * .10, h[1] - .30 * m, .82); cl = ell(X, Y, Z, c, (.30 * m, .46 * m, .22 * m)); cl = smax(cl, -np.maximum(np.maximum(np.abs(X - c[0] + s * .04) - .05 * m - .16 * (c[1] - .02 - Y), Y - c[1] + .02), -9), .04); d = smin(d, cl, .06)
        return d
    leather = A(.95, .52, .26)
    def tone(q, n):
        c = np.tile(A(.66, .27, .11), (len(q), 1)); r = np.hypot(q[:, 0], q[:, 1]); up = smooth(1.0, 1.35, q[:, 2]) * smooth(1.2, .9, r); c = c + (A(.30, .12, .08) - c) * up[:, None]; pl = np.abs(np.sin(np.arctan2(q[:, 1] - .08, q[:, 0]) * 4.5)); c = c * (1 - .35 * smooth(.25, .05, pl) * up)[:, None]; tip = smooth(-1.75, -2.05, q[:, 1]); c = c + (A(.16, .10, .09) - c) * tip[:, None]; low = smooth(.75, .1, q[:, 2]); c = c + (A(.30, .22, .20) - c) * low[:, None] * .8; eye = np.min([np.linalg.norm(q - A(s * .31, -1.21, 1.47), axis=1) for s in (-1, 1)], 0); c[eye < .13] = A(.05, .20, .16); return c * (1 + .10 * noise(q[:, 0] / .4, q[:, 1] / .4, q[:, 2] / .4, 3))[:, None]
    sdf(o, 'onu_shell', (-2.3, -2.6, -.12), (2.3, 1.5, 1.85), .045, body, 5200, lambda q, n: tone(q, n) * 1.25, 46, .008, clip=-.1)
    k = Kit(66); P = []
    for t in np.linspace(-1, 1, 11): P.append([[x, .10 + t * .34, 1.115 + .52 * math.sqrt(max(0, 1 - (x / 1.33) ** 2 - ((t * .34) / 1.05) ** 2)) + .05 + .10 * (abs(t) ** 3)] for x in np.linspace(-.62, .62, 9)])
    k.cloth(np.array(P), lambda u, v: np.tile(leather * .75, (len(np.atleast_1d(u)), 1)), .05); k.done('_s', h=.04); d = np.load('p/_s.npz')
    for m in ('po_weave',): o.add(m, d[m + '|p'], d[m + '|n'], d[m + '|c'], d[m + '|u'])
    o.save('ussal')
def stable():
    """Ussal stalls of split timber, hides over them, straw below (the 2001 game's)."""
    k = Kit(70); r = np.random.default_rng(7); W, Dp, n = 5.4, 6.2, 3; o_ = -W * n / 2; Hs = 4.9
    for i in range(n + 1):
        x = o_ + W * i
        for y in (0, Dp): k.log((x, y, -.4), (x + r.uniform(-.05, .05), y, Hs + .05 - 1.0 * (y > 0)), .20, .16)
        for z in (.45, 1.0, 1.55): k.beam((x, .1, z), (x, Dp, z + r.uniform(-.05, .05)), .30, .07, (1, 0, 0), r.uniform(.7, 1.1)); 
    k.log((o_ - .5, 0, Hs), (-o_ + .5, 0, Hs + .03), .17, .15); k.log((o_ - .5, Dp, Hs - 1.0), (-o_ + .5, Dp, Hs - .98), .16, .15)
    for i in range(n + 1):
        for q in (-1, 1):
            if abs(o_ + W * i + q * .9) < -o_: k.log((o_ + W * i, 0, Hs - 1.1), (o_ + W * i + q * .95, 0, Hs - .1), .09, .08)
    for i in range(int(W * n / .62) + 2): x = o_ - .3 + i * .62; k.beam((x, -.9, Hs + .40 + r.uniform(-.02, .02)), (x + r.uniform(-.06, .06), Dp + .7, Hs - .88), .56, .07, (0, 0, 1), r.uniform(.55, .95))
    for i in range(int(W * n / .5)): x = o_ + .25 + i * .5; k.beam((x, Dp + .16, -.2), (x + r.uniform(-.03, .03), Dp + .16, Hs - 1.1), .44, .06, (1, 0, 0), r.uniform(.6, 1.0))
    for i in range(n):
        x = o_ + W * (i + .5); k.beam((x - 1.0, Dp - .55, .42), (x + 1.0, Dp - .55, .42), .5, .3, tone=.8)
        for _ in range(170): a, q = r.uniform(0, TAU), r.uniform(.3, .5); u, w = r.uniform(-2.4, 2.4), r.uniform(.4, 5.3); k.tube('po_scope', [(x + u, w, .02 + r.uniform(0, .07)), (x + u + q * math.cos(a), w + q * math.sin(a), .03 + r.uniform(0, .12))], .014, 3, A(.78, .58, .28) * r.uniform(.7, 1.1), cap=False)
    k.done('stable', h=.09); json.dump(dict(lights=[[o_ + W * (i + .5), 1.2, 2.6, .5, 'fire'] for i in range(n)]), open('p/stable.json', 'w'))
def saddles():
    k = Kit(71); k.log((-1.2, 0, 1.0), (1.2, 0, 1.0), .11, .10)
    for s in (-1, 1): k.log((s * 1.05, -.45, -.1), (s * 1.0, .02, 1.06), .06, .05); k.log((s * 1.05, .45, -.1), (s * 1.0, -.02, 1.06), .06, .05)
    for x, c in ((-.55, A(.62, .30, .14)), (.35, A(.42, .22, .30))): P = np.array([[[x + u, .52 * math.sin(t), 1.02 + .13 + .0 - .62 * (1 - math.cos(t)) * .85] for t in np.linspace(-1.35, 1.35, 13)] for u in np.linspace(-.32, .32, 7)]); k.cloth(P, lambda u, v, c=c: np.tile(c, (len(np.atleast_1d(u)), 1)), .05)
    k.done('saddles')
def takara():
    """The pit of the Great Takara: three seat steps down, a drum at each quarter, the dancing floor's ring of laid stones."""
    k = Kit(80); R = L.TAKARA[2]; ringwedge(k, R - .85, R + .45, -.9, .05, 26, seed=21); ringwedge(k, R - 1.95, R - .85, -1.2, -.42, 22, seed=22); ringwedge(k, R - 3.05, R - 1.95, -1.5, -.88, 18, seed=23); ringwedge(k, 1.5, 2.0, -1.5, -1.31, 12, seed=24, ch=.02)
    k.lathe('onu_slab', [(1.0, -1.45), (1.0, -1.30), (.9, -1.285), (.001, -1.285)], n=18, col=PALE)
    for a in (.7, 2.3, 3.9, 5.5): c = (3.9 * math.cos(a) * 1.0, 3.9 * math.sin(a), -.88); k.lathe('po_scope', [(.30, 0), (.42, .22), (.44, .42), (.36, .70), (.36, .74)], c, 14, A(.36, .17, .10)); k.lathe('po_scope', [(.40, .69), (.40, .76), (.36, .775), (.001, .765)], c, 14, A(.80, .66, .48)); k.lash((c[0], c[1], c[2] + .66), (0, 0, 1), .39)
    k.done('takara', floor=None)
def kiln():
    o = Out()
    def f(X, Y, Z): d = ell(X, Y, Z, (0, 0, .2), (1.5, 1.5, 2.0)); d = smin(d, np.maximum(np.maximum(np.hypot(X, Y - .35) - .42, Z - 3.1), .8 - Z), .25); d = smax(d, -np.maximum(np.hypot(X, Y - .35) - .27, 2.2 - Z), .04); m = np.maximum(np.where(Z < .55, np.abs(X) - .48, np.hypot(X, Z - .55) - .48), Y + .55); return smax(smin(d, np.maximum(np.maximum(np.where(Z < .55, np.abs(X) - .66, np.hypot(X, Z - .55) - .66), Y + .9), -Y - 1.62), .08), -np.maximum(m, .08 - Z), .04)
    sdf(o, 'onu_clay', (-2., -2., -.3), (2., 2., 3.4), .07, f, 2600, tint(A(1.1, .92, .80), .15, 1., .3), 45, .03, 5, clip=-.2); k = Kit(82); k.lathe('onu_glow', [(.5, .10), (.2, .22), (.001, .24)], (0, -.95, 0), 10, EMB); k.done('_k'); d = np.load('p/_k.npz'); o.add('onu_glow', d['onu_glow|p'], d['onu_glow|n'], d['onu_glow|c']); o.save('kiln'); lights('kiln', [[0, -1.9, .7, .9, 'fire']]); json.dump([[0, -.95, .16, .26, .5]], open('p/kiln.fires.json', 'w'))
def pots():
    k = Kit(83); r = np.random.default_rng(8)
    for x, y, s, c in ((0, 0, 1., A(1.3, .92, .66)), (.75, .2, .8, A(1.05, .80, .66)), (-.6, .4, .7, A(1.4, 1.1, .82)), (.35, -.62, .55, A(.9, .62, .5)), (-.45, -.5, .45, A(1.25, .85, .6))): k.lathe('onu_clay', [(.02, 0), (.22 * s, 0), (.40 * s, .30 * s), (.42 * s, .55 * s), (.24 * s, .86 * s), (.21 * s, .95 * s), (.28 * s, 1.03 * s), (.23 * s, 1.02 * s), (.16 * s, .9 * s), (.02, .8 * s)], (x, y, 0), 16, c * r.uniform(.9, 1.1))
    k.done('pots')
def crates():
    k = Kit(84); r = np.random.default_rng(9)
    for x, y, z, s, a in ((0, 0, 0, .9, .1), (1.05, .15, 0, .8, -.2), (.4, .1, .9, .7, .5)):
        M = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]); q = lambda *p: M @ A(*p) + A(x, y, z)
        for i in range(3):
            h = s * (i + .5) / 3
            for sd in (-1, 1): k.beam(q(-s / 2, sd * s / 2, h), q(s / 2, sd * s / 2, h), s / 3 - .015, .05, M @ A(0, sd, 0), r.uniform(.7, 1.05)); k.beam(q(sd * s / 2, -s / 2, h), q(sd * s / 2, s / 2, h), s / 3 - .015, .05, M @ A(sd, 0, 0), r.uniform(.7, 1.05))
            k.beam(q(-s / 2, (i - 1) * s / 3, s - .02), q(s / 2, (i - 1) * s / 3, s - .02), s / 3 - .015, .05, (0, 0, 1), r.uniform(.7, 1.05))
        for u in (-1, 1):
            for w in (-1, 1): k.beam(q(u * s / 2, w * s / 2, 0), q(u * s / 2, w * s / 2, s), .10, .10, M @ A(1, 0, 0), .7)
    k.basket(A(-1.0, .3, 0), .42, .6); 
    for i in range(9): a = r.uniform(0, TAU); q = r.uniform(0, .25); k.ball('po_scope', (-1.0 + q * math.cos(a), .3 + q * math.sin(a), .56 + r.uniform(0, .08)), .12, A(.62, .46, .34) * r.uniform(.8, 1.2), 7, 5)
    k.done('crates')
def bench():
    k = Kit(85); k.block('onu_slab', (0, 0, .46), (1.15, .30, .10), 0, PALE * .9, .06, rough=.015); [k.block('onu_slab', (s * .78, 0, .16), (.18, .24, .22), 0, STONE * .85, .05, rough=.015) for s in (-1, 1)]; k.done('bench')
def table():
    """A stone table for a game, four stools, a candle."""
    k = Kit(86); k.lathe('onu_slab', [(.42, -.1), (.30, .1), (.24, .5), (.40, .64)], n=12, col=STONE); k.lathe('onu_slab', [(.72, .62), (.80, .66), (.80, .74), (.74, .78), (.001, .78)], n=18, col=PALE); r = np.random.default_rng(4)
    for i in range(4): a = i * TAU / 4 + .5; k.lathe('po_wood', [(.24, 0), (.22, .4), (.25, .44), (.20, .46), (.001, .46)], (1.3 * math.cos(a), 1.3 * math.sin(a), 0), 10, .9)
    for i in range(9): a, q = r.uniform(0, TAU), r.uniform(.15, .55); k.ball('po_scope', (q * math.cos(a), q * math.sin(a), .80), .055, (A(.8, .7, .5), A(.25, .2, .2))[i % 2], 7, 5, (1, 1, .5))
    k.done('table')
def mapstone():
    """By the tunnel behind Whenua's: fire, waves, a lightstone."""
    o = Out(); cut = lambda X, Y, Z: np.minimum.reduce(np.broadcast_arrays(np.abs(np.hypot(X + 1.05, Z - 2.1) - .34) - .045, np.maximum(cap(X, Y, Z, (-1.05, -.5, 1.9), (-1.05, -.5, 2.55), .16, .02), -9), *[np.maximum(np.abs(Z - 1.75 - .28 * i - .07 * np.sin(X * 9)) - .04, np.abs(X) - .42) for i in range(3)], np.abs(np.maximum(np.abs(X - 1.05) * .9 + np.abs(Z - 2.1) * .55, 0) - .30) - .04))
    def f(X, Y, Z): b = np.maximum(np.maximum(np.abs(X) - 1.85 + .10 * np.clip(Z - 2, 0, 9) ** 2, np.abs(Y) - .32), Z - 3.2 - .12 * np.sin(X * 2.1)); return smax(b, -np.maximum(cut(X, 0 * Y - .5, Z), Y + .24), .02)
    sdf(o, 'onu_slab', (-2.2, -.7, -.3), (2.2, .7, 3.6), .055, f, 4200, tint(PALE, .1, 1., .3), 32, .02, 3, clip=-.25); o.save('mapstone')
def gate(v=0):
    """The arched stone gate at a way out: cut from the rock it stands in, three bands round the arch."""
    w, h = ((4.3, 8.4), (3.4, 6.7))[v]; o = Out(); sp = h - w
    def f(X, Y, Z):
        ar = np.where(Z < sp, np.abs(X) - w, np.hypot(X, Z - sp) - w); out = np.maximum(ar - 3.0 - .7 * noise(X / 2.5, Y / 2.5, Z / 2.5, 5), np.abs(Y) - 1.15 - .25 * smooth(1.6, 3.0, ar)); d = out
        for r0, r1, y in ((0, .85, 1.55), (.85, 1.55, 1.38)): d = smin(d, np.maximum(np.maximum(r0 - ar, ar - r1 + .06), np.abs(Y) - y), .06)
        a = np.arctan2(Z - sp, X); jo = np.where(Z < sp, np.abs((Z / 1.25) % 1 - .5) * 1.25, np.abs((a / .30) % 1 - .5) * .30 * w); d = smax(d, -np.maximum(np.maximum(jo - .03, np.maximum(-ar - .1, ar - .84)), 1.44 - np.abs(Y)), .02); foot = np.maximum(np.maximum(np.abs(np.abs(X) - w - .62) - .85, np.abs(Y) - 1.8), Z - .9); d = smin(d, foot, .08); return smax(d, -ar, .05)
    sdf(o, 'onu_slab', (-w - 4.4, -2.4, -.7), (w + 4.4, 2.4, h + 4.2), .13, f, 9000, tint(STONE * .92, .16, 2.2, .3), 34, .045, 6, clip=-.6); o.save(f'gate{v}')
def garland():
    """Little lightstones on a rope between two posts."""
    k = Kit(90); t = np.linspace(-1, 1, 23); P = np.c_[t * 5.2, t * 0, 8.0 - .8 * (1 - t * t)]; k.rope(P, .022)
    for s in (-1, 1): k.log((s * 5.3, 0, -.3), (s * 5.2, 0, 8.2), .14, .09); [k.ball('onu_rockp', (s * 5.3 + .24 * math.cos(q), .24 * math.sin(q), .04), .22, STONE * .7, 8, 6, (1.1, .9, .8)) for q in (0, 1.3, 2.5, 3.8, 5.0)]; k.lash((s * 5.2, 0, 7.95), (0, 0, 1), .085)
    L_ = []
    for i in range(2, 21, 3): p = P[i]; k.rope([p, p - [0, 0, .28]], .012, m=3); hung(k, p - [0, 0, .66], .075, .34); L_.append([*(p - [0, 0, .7]), .42, 'stone'])
    k.done('garland'); lights('garland', L_[::2])
def bank():
    """Merchants' cloth for a market table: a banner of one dark colour on a pole."""
    for v, c in enumerate((A(.20, .13, .22), A(.36, .16, .08), A(.12, .13, .16))):
        k = Kit(95 + v); k.log((0, 0, -.3), (0, 0, 5.0), .09, .07); k.log((-.15, 0, 4.75), (1.5, 0, 4.75), .05, .045); n, m = 9, 15; X = np.array([[[.18 + 1.2 * i / (n - 1), .05 * math.sin(i * 1.1 + j * .35 + v) * (.3 + j / m), 4.70 - 2.5 * j / (m - 1) - (.28 * (1 - abs(2 * i / (n - 1) - 1)) * (j == m - 1))] for j in range(m)] for i in range(n)]); k.cloth(X, lambda u, w, c=c: np.array([c * (1.9 if .10 < q < .15 or .86 < q < .90 else 1.) for q in np.atleast_1d(w)]), .022); k.done(f'banner{v}')
def nameslab():
    """The city's name, cut into a slab of its own rock by the way in, as Po-Koro's is."""
    from PIL import Image, ImageDraw; from scipy import ndimage as ndi
    d = np.load('word_raw.npz'); T = d['p'].reshape(-1, 3, 3); q = .01; K = .84; w, hh = 9.4, 1.4; im = Image.new('L', (int(w / q), int(hh / q)), 0); dr = ImageDraw.Draw(im)
    for t in T[T[:, :, 1].min(1) > .1 if (T[:, :, 1].min(1) > .1).any() else slice(None)]: dr.polygon([((x * K + w / 2) / q, (hh / 2 - z * K) / q) for x, _, z in t], fill=255)
    m = np.array(im) > 0; G = (ndi.distance_transform_edt(~m) - ndi.distance_transform_edt(m)) * q; print('letters', m.mean().round(3)); cz, lean = 1.42, .14
    let = lambda X, Z: ndi.map_coordinates(G, np.stack(np.broadcast_arrays((hh / 2 - (Z - cz)) / q, (X + w / 2) / q)), order=1, mode='nearest')
    o = Out()
    def f(X, Y, Z):
        X, Y, Z = np.broadcast_arrays(X, Y, Z); top = 2.62 + .10 * np.sin(X * .9 + 1) - .035 * X + .30 * noise(X / 1.6, X * 0, X * 0, 5); side = np.abs(X + .10 * Z) - 4.3 - .22 * noise(X * 0 + np.sign(X) * 3, Z / .9, Z * 0, 6); face = -Y - .62 + lean * Z; back = Y - .55 - .25 * noise(X / 1.6, Z / 1.2, X * 0, 7) + .10 * Z
        b = smax(smax(smax(face, back, .12), side, .16), Z - top, .16); foot = ell(X, Y, Z, (-3.5, -.35, 0), (1.3, .8, .5)); foot = smin(foot, ell(X, Y, Z, (3.8, .1, 0), (1.1, .95, .62)), .1); b = smin(b, foot, .15); return smax(b, -np.maximum(let(X, Z), Y + .62 - lean * Z - .16), .012)
    def tone(q_, n): dp = q_[:, 1] + .62 - lean * q_[:, 2]; inn = (let(q_[:, 0], q_[:, 2]) < .02) & (dp > .03) & (dp < .30) & (np.abs(q_[:, 2] - cz) < .6); return (STONE * 1.02 * np.where(inn, .20, 1.)[:, None]) * (1 + .12 * noise(q_[:, 0], q_[:, 1], q_[:, 2], 3))[:, None]
    sdf(o, 'onu_slab', (-5.2, -1.4, -.35), (5.2, 1.3, 3.4), .036, f, 26000, tone, 38, .012, 4, clip=-.3); o.save('nameslab')
BALL = hasattr(Kit, 'ball')
KINDS = dict(nameslab=nameslab, gempool=gempool, stalagmite=stalagmite, fishrack=fishline, stallamp=stallamp, dais=dais, lamp=lamp, cluster0=lambda: cluster(0), cluster1=lambda: cluster(1), cluster2=lambda: cluster(2), gravel0=lambda: gravel(0), gravel1=lambda: gravel(1), gravel2=lambda: gravel(2), candles=candles, torch=torch, hearth=hearth, bridge=bridge, stair=stair, greatstair=greatstair, mstone0=lambda: mstone(0), mstone1=lambda: mstone(1), mstone2=lambda: mstone(2), mush0=lambda: mushrooms(0), mush1=lambda: mushrooms(1), cart=cart, rails=rails, ussal=ussal, stable=stable, saddles=saddles, takara=takara, kiln=kiln, pots=pots, crates=crates, bench=bench, table=table, mapstone=mapstone, gate0=gate, gate1=lambda: gate(1), garland=garland, banners=bank)
if __name__ == '__main__':
    for n in (sys.argv[1].split(',') if len(sys.argv) > 1 else KINDS):
        t = time.time()
        try: KINDS[n](); print(n, 'turned', dict(FLIPPED)) if FLIPPED else 0; FLIPPED.clear()
        except Exception as e: import traceback; print('FAILED', n, traceback.format_exc()[-500:])
