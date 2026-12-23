"""The rock: cliffs, shelves, stairs, the gate's spires, the desert. python3 po_land.py cliffs|gate|stairs|ground|far"""
import sys, json, math, random, time
import numpy as np
from po_form import *
from shapely.geometry import Polygon, Point, LineString
import shapely
P = json.load(open('plan.json')); HOL = Polygon(P['hollow'][0]); SHELF = {k: Polygon(v['loops'][0][0]) for k, v in P['shelves'].items()}
def sd2(poly, g, cell=None):
    """How far each column is from an outline: out of it where positive."""
    X, Y = np.meshgrid(g.ax[0], g.ax[1], indexing='ij'); pts = shapely.points(X.ravel(), Y.ravel()); shapely.prepare(poly); d = shapely.distance(pts, poly.boundary); return np.where(shapely.contains(poly, pts), -d, d).reshape(X.shape).astype(F)
class Shard:
    """A block split upright out of the rock: planes all round, a slanting top or a point."""
    def __init__(q, x, y, r, h, rng, lean=(0, 0), squash=1.0, turn=0.0, tip='peak', z0=-4.0, batter=(5, 13), n=None):
        n = n or rng.randint(5, 7); q.c, q.h, q.lean, q.z0 = (x, y), h, lean, z0; q.N = []
        for i in range(n):
            a = 2 * math.pi * (i + rng.uniform(-.28, .28)) / n; f = math.radians(rng.uniform(*batter)); u, v = math.cos(a), math.sin(a) * squash; l = math.hypot(u, v); R = r * rng.uniform(.80, 1.15) * math.hypot(math.cos(a), math.sin(a) / squash) ** 0 * (1 if squash == 1 else math.hypot(math.cos(a), math.sin(a) / max(squash, .2)) ** -1 * 1.0)
            b = a + turn; q.N.append((math.cos(b) * math.cos(f), math.sin(b) * math.cos(f), math.sin(f), R * math.cos(f)))
        k = {'peak': 3, 'blade': 2, 'flat': 1}[tip]; t0 = rng.uniform(0, 6.28)
        for i in range(k):
            a = t0 + 2 * math.pi * i / k + rng.uniform(-.4, .4); s = math.radians(rng.uniform(3, 10) if tip == 'flat' else rng.uniform(38, 62)); q.N.append((math.cos(a) * math.sin(s), math.sin(a) * math.sin(s), math.cos(s), h * math.cos(s) + (0 if tip == 'flat' else r * .18)))
        q.R = r * 1.5 + 1
    def box(q): e = [q.lean[0] * q.h, q.lean[1] * q.h]; return [[q.c[0] - q.R + min(0, e[0]), q.c[1] - q.R + min(0, e[1]), q.z0], [q.c[0] + q.R + max(0, e[0]), q.c[1] + q.R + max(0, e[1]), q.h + 3]]
    def put(q, g, D):
        s = g.slices(q.box()); x, y, z = g.ax[0][s[0]][:, None, None], g.ax[1][s[1]][None, :, None], g.ax[2][s[2]][None, None, :]; u, v = x - q.c[0] - q.lean[0] * z, y - q.c[1] - q.lean[1] * z; d = np.full(D[s].shape, -99, F)
        for a, b, c, e in q.N: np.maximum(d, a * u + b * v + c * z - e, out=d)
        D[s] = np.minimum(D[s], d)
_r = random.Random(7); BED = [-6.]
while BED[-1] < 80: BED.append(BED[-1] + _r.uniform(1.1, 4.2))
BED = np.array(BED); STEP = np.array([_r.uniform(-.55, .55) for _ in BED]); HUE = np.array([_r.choice(((1.06, 1.02, .98), (1.0, .93, .88), (.97, .86, .80), (1.10, 1.08, 1.04), (1.02, .97, .94))) for _ in BED])
def strata(x, y, z): return z + 1.6 * noise(x / 34, y / 34, np.asarray(z) * 0, 31) + .035 * x - .02 * y
def weather(g, D, amp=1.0, box=None):
    """Its beds stand out and fall back, its planes are broken."""
    X, Y, Z = g.xyz(); w = strata(X, Y, Z); D -= (amp * np.interp(w, np.sort(np.r_[BED - .16, BED[1:] - .24 * 0 - .17]), np.repeat(STEP, 2)[:2 * len(BED) - 1])).astype(F)
    D += (amp * (.75 * noise(X / 4.2, Y / 4.2, Z / 7.5, 33) + .28 * noise(X / 1.7, Y / 1.7, Z / 2.6, 35))).astype(F); return D
def rock_tone(p, n):
    w = strata(p[:, 0], p[:, 1], p[:, 2]); k = np.clip(np.searchsorted(BED, w) - 1, 0, len(BED) - 1); c = .45 + .55 * HUE[k]
    pale = smooth(9, 0, p[:, 2]) * .55 + .30 * smooth(.55, .95, n[:, 2]); c = c * (1 + (np.array([1.10, 1.20, 1.22]) - 1) * pale[:, None]); high = smooth(16, 42, p[:, 2])[:, None]; c = c * (1 + (np.array([1.02, .93, .88]) - 1) * high)
    return np.array([1.16, 1.27, 1.32]) * c * (1 + .07 * noise(p[:, 0] / 9, p[:, 1] / 9, p[:, 2] / 5, 41))[:, None]
RIM = LineString(P['rim']); L = RIM.length
def notch(g, D):
    """Room for the stairs in the shelves they climb."""
    X, Y, Z = g.xyz()
    for s in P['stairs']:
        f, d = np.array(s['foot']), np.array(s['d']); m = f + d * s['run'] / 2; b = s['run'] / 2 + s['w'] + 2; sl = g.slices([[m[0] - b, m[1] - b, s['z0'] - 2], [m[0] + b, m[1] + b, s['z1'] + 3]]); x, y, z = X[sl[0]] - f[0], Y[:, sl[1]] - f[1], Z[:, :, sl[2]]
        u, v = x * d[0] + y * d[1], np.abs(-x * d[1] + y * d[0]); ramp = s['z0'] + np.clip(u / s['run'], 0, 1) * (s['z1'] - s['z0']) - .75; D[sl] = np.maximum(D[sl], -np.maximum(np.maximum(v - s['w'] / 2 - .1, ramp - z), np.maximum(-u - (3 if s['z0'] < .5 else -.05), u - s['run'] + .1)).astype(F))
def cliffs():
    rng = random.Random(12); g = Grid((-154, -124, -3), (128, 124, 56), .75); D = g.full(); sd = sd2(HOL, g)
    X, Y, Z = g.xyz()
    high = lambda s: float(np.interp(s, [0, .05, .11, .17, .24, .32, .40, .47, .53, .58, .64, .70, .76, .82, .89, .95, 1], [24, 17, 28, 20, 31, 43, 37, 26, 40, 31, 17, 27, 14, 24, 17, 27, 24]))        # tall behind the piles in the south and west, low where the desert shows
    s = 3.0
    while s < L - 3:
        c = np.array(RIM.interpolate(s).coords[0]); e = np.array(RIM.interpolate(min(L, s + .5)).coords[0]) - np.array(RIM.interpolate(max(0, s - .5)).coords[0]); e /= np.hypot(*e); out = np.array([-e[1], e[0]]); out = out if not HOL.contains(Point(*(c + out * 1.5))) else -out; a = math.atan2(e[1], e[0]); H = high(s / L)
        # a front rank at the floor's edge, a taller one behind, a third falling to the desert
        for back, hh, r0, r1 in ((0, (.20, .55), 3.6, 6.0), (6.5, (.62, 1.05), 6.2, 10.0), (13.5, (.55, .95), 7.5, 11.5), (22, (.18, .5), 6.5, 10.5)):
            r = rng.uniform(r0, r1); q = c + out * (back + r * .80 + rng.uniform(0, 1.2)) + e * rng.uniform(-3, 3); tip = rng.choice(('peak', 'blade', 'flat', 'flat', 'flat', 'flat') if back else ('peak', 'blade', 'blade', 'flat')); k = rng.uniform(.0, .10); Shard(*q, r, max(4, H * rng.uniform(*hh)), rng, lean=(out[0] * k + e[0] * rng.uniform(-.09, .09), out[1] * k + e[1] * rng.uniform(-.09, .09)), squash=rng.uniform(.55, 1), turn=a, tip=tip).put(g, D)
        s += rng.uniform(5.0, 8.4)
    core = np.maximum(np.maximum(2.6 - sd, sd - 19 - 6 * noise(g.ax[0][:, None] / 13, g.ax[1][None, :] / 13, 0, 47))[:, :, None], Z - 10 - 5 * noise(X / 14, Y / 14, 0 * Z, 37)); D = np.minimum(D, core.astype(F))
    D = np.maximum(D, (.35 - sd)[:, :, None] - .10 * np.clip(Z - 5, 0, 10))          # nothing stands out over the floor
    D = np.maximum(D, 0.5 * (110 - 0) * 0 + np.maximum(np.maximum(X - 98, 0) * 0 + (X - 112.5 - .34 * np.clip(np.abs(Y) - 17, 0, 40) - 1.6 * noise(X * 0, Y / 6, Z / 9, 45)), -99)); weather(g, D, .28)
    D = np.maximum(D, (.10 - sd)[:, :, None] - .12 * np.clip(Z - 5, 0, 10))
    for k, v in P['shelves'].items():                                                    # the shelves: flat above, their fronts broken
        q = sd2(SHELF[k], g)[:, :, None]; w = strata(X, Y, Z); front = q + .10 * Z + .55 * noise(X / 3.4, Y / 3.4, Z / 4.4, 39) + .30 * noise(X / 1.5, Y / 1.5, Z / 1.6, 43) + .35 * (np.sin(w * 2.3) > .2) - .2
        D = np.minimum(D, smax(front, np.broadcast_to(Z - v['z'], front.shape), .35).astype(F))
    notch(g, D); tops = [v['z'] for v in P['shelves'].values()]; o = Out()
    def pick(c, n):
        up = n[:, 2] / np.maximum(np.linalg.norm(n, axis=1), 1e-9); t = np.zeros(len(c), bool)
        for z in tops: t |= (np.abs(c[:, 2] - z) < .35) & (up > .9)
        return []
    def tone(p, n):
        c = rock_tone(p, n); flat = np.zeros(len(p), bool)
        for z in tops: flat |= (np.abs(p[:, 2] - z) < .4) & (n[:, 2] > .85)
        return c
    o.surface('po_rock', g, D, 78000, tone, crease=34, floor=0., clip_z=-1.2, reach=(.8, 2., 4.5, 9.), keep=.05, pick=pick, agg=5); o.save('cliffs')
def stairs():
    for i, s in enumerate(P['stairs']):
        h = .10; w2 = s['w'] / 2; H = s['z1'] - s['z0']; g = Grid((-w2 - 1.9, -1.2, -1.0), (w2 + 1.9, s['run'] + .9, H + 1.1), h); X, Y, Z = g.xyz(); rr = s['run'] / s['n']; rise = H / s['n']
        yy = Y + .05 * noise(X / 1.1, Y * 0 + i, Z * 0, 51) + .02 * noise(X / .4, Y * 0, Z * 0, 52); D = g.full()
        for k in range(s['n']):                                       # each step worn round and hollow where feet have gone
            z1 = rise * (k + 1); hol = -.045 * np.exp(-((X - .4 * math.sin(k * 2.1)) / (w2 * .5)) ** 2); b = smax(np.maximum(rr * k - yy, yy - (s['run'] + .4)), Z - z1 - hol, .07); D = np.minimum(D, np.maximum(b, np.abs(X) - w2 - .3).astype(F))
        rng = random.Random(i + 5)                                    # its sides: the living rock, broken
        for sd in (-1, 1):
            for k in range(5):
                y = s['run'] * (k + .2) / 4.6; z = H * min(1, y / s['run']) + rng.uniform(.05, .5) - (.4 if k == 4 else 0); Shard(sd * (w2 + rng.uniform(.75, 1.0)), y, rng.uniform(.75, 1.05), max(.7, z), rng, squash=rng.uniform(.8, 1.2), turn=rng.uniform(0, 3), tip='flat', z0=-2, batter=(4, 16)).put(g, D)
        X_ = .10 * noise(X / 1.1, Y / 1.1, Z / 1.1, 53); D += np.where(np.abs(X) > w2 + .1, X_, 0).astype(F); D = np.maximum(D, (np.abs(X) - w2 - 1.75).astype(F)); o = Out()
        o.surface('po_shard', g, D, 2600, lambda p, n: np.where((np.abs(p[:, :1]) < w2 + .1), np.array([[1.24, 1.40, 1.46]]), np.array([[1.16, 1.28, 1.32]])), crease=42, floor=0, clip_z=-.6); o.save(f'stair_{i}')
def ground():
    g = np.arange(-150, 331, 3.0); q = np.arange(-190, 191, 3.0); X, Y = np.meshgrid(g, q, indexing='ij'); pts = shapely.points(X.ravel(), Y.ravel()); shapely.prepare(HOL); inn = shapely.contains(HOL, pts).reshape(X.shape); d = shapely.distance(pts, HOL.boundary).reshape(X.shape); sd = np.where(inn, -d, d)
    street = shapely.distance(pts, shapely.union_all([LineString(s['pts']).buffer(s['w'] / 2) for s in P['streets']] + [LineString([(100, 0), (330, 0)]).buffer(9), Point(0, 0).buffer(16)])).reshape(X.shape); hut = shapely.distance(pts, shapely.union_all([Polygon(t) for t in P['taken']])).reshape(X.shape)
    calm = smooth(2.6, 8, street) * smooth(1.5, 6, hut); Z = np.where(inn, 0, 1) * 0.0 + .22 * noise(X / 11, Y / 11, 0, 61) * calm - .02 + smooth(5, 0, -sd) * inn * calm * (.5 + .5 * noise(X / 8, Y / 8, 0, 62)) * .9
    far = smooth(12, 40, sd) * smooth(4, 26, np.abs(Y) + np.maximum(0, 110 - X)); Z = np.where(inn, Z, 2.3 * noise(X / 42, Y / 42, 0, 63) * far + .8 * noise(X / 15, Y / 9, 0, 64) * far + .5 * far + 3.6 * (.5 + .5 * noise(X / 21, Y / 21, 0, 65)) * smooth(12, 20, sd) * smooth(44, 24, sd) * (X < 104)); r = np.hypot(X, Y); c = 0
    rimd = np.minimum(np.minimum(X - g[0], g[-1] - X), np.minimum(Y - q[0], q[-1] - Y)); tp = smooth(3, 22, rimd); Z = np.where(sd > 25, Z * tp - .4 * (1 - tp), Z)
    r2 = np.hypot(X, Y); Z = np.where(r2 < 14, -.75 * smooth(8.8, 5.2, r2), Z)
    fx, fy = P['field']['c']; fo = P['field']['h'] + P['field']['tiers'] * P['field']['depth']; in_f = (np.abs(X - fx) < fo - .4) & (np.abs(Y - fy) < fo - .4); f = []; idx = np.arange(X.size).reshape(X.shape); v = np.stack([X, Y, Z], -1).reshape(-1, 3)
    # the Suva's hollow and the field's edge ask for finer ground: cut out here, laid in by their own pieces
    hole = (np.maximum(np.abs(X - fx), np.abs(Y - fy)) < fo + 2.5) | (r2 < 13.0)
    a, b, c_, d_ = idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]; ok = ~(hole[:-1, :-1] | hole[1:, :-1] | hole[1:, 1:] | hole[:-1, 1:]); T = np.concatenate([np.stack([a[ok], b[ok], c_[ok]], -1), np.stack([a[ok], c_[ok], d_[ok]], -1)]); used = np.unique(T); m = -np.ones(len(v), int); m[used] = np.arange(len(used)); v = v[used]; T = m[T]
    # the holes' edges: rings of the ground's own corners down to the pieces' rims
    o = Out(); N = corner_normals(v, T, 80); o.add('po_sand', v[T], N, np.ones(3))
    from shapely.geometry import MultiPoint
    cell = shapely.union_all(shapely.box(X[:-1, :-1][~ok], Y[:-1, :-1][~ok], X[1:, 1:][~ok], Y[1:, 1:][~ok])); height = lambda p: float(Z[np.argmin(np.abs(g - p[0])), np.argmin(np.abs(q - p[1]))])
    for poly in getattr(cell, 'geoms', [cell]):
        ctr = Point(0, 0) if poly.contains(Point(0, 0)) else Point(fx, fy); inner = Point(0, 0).buffer(9.0, 24) if ctr.x == 0 else shapely.box(fx - fo - .6, fy - fo - .6, fx + fo + .6, fy + fo + .6)
        for t in shapely.constrained_delaunay_triangles(shapely.segmentize(poly.difference(inner), 2.4)).geoms:
            p = np.array(t.exterior.coords[:3]); edge = [inner.exterior.distance(Point(*w)) > .05 for w in p]; p3 = np.c_[p, [height(w) if e and Point(*w).distance(poly.exterior) < .05 else 0. for w, e in zip(p, edge)]]
            if np.cross(p3[1] - p3[0], p3[2] - p3[0])[2] < 0: p3 = p3[::-1]
            o.add('po_sand', p3, np.tile([0, 0, 1.], (3, 1)), np.ones(3))
    o.save('ground')
def paving():
    """The streets: small stones trodden into the sand, their edges lost in it."""
    o = Out()
    for w in P['ways']:
        poly = Polygon(w['loops'][0], w['loops'][1:]).buffer(0)
        for part in getattr(poly, 'geoms', [poly]):
            for t in shapely.constrained_delaunay_triangles(part).geoms:
                p = np.array(t.exterior.coords[:3]); p3 = np.c_[p, np.full(3, w['z'] + .06)]
                if np.cross(p3[1] - p3[0], p3[2] - p3[0])[2] < 0: p3 = p3[::-1]
                o.add('po_gravel', p3, np.tile([0, 0, 1.], (3, 1)), np.full(3, 1.02))
    o.save('paving')
def far():
    rng = random.Random(3); g = Grid((-900, -900, -20), (1000, 900, 150), 9.0); D = g.full()
    for a, d, r, h in ((200, 640, 120, 95), (232, 700, 90, 120), (170, 720, 130, 80), (140, 690, 80, 110), (105, 640, 110, 85), (285, 660, 100, 90), (310, 730, 70, 125), (60, 700, 90, 95), (330, 800, 110, 80), (20, 850, 60, 120), (10, 830, 40, 95), (350, 860, 70, 80), (255, 780, 60, 135), (185, 820, 60, 130)):
        x, y = d * math.cos(math.radians(a)), d * math.sin(math.radians(a))
        for k in range(5): Shard(x + rng.uniform(-r, r), y + rng.uniform(-r, r), r * rng.uniform(.3, .6), h * rng.uniform(.6, 1.05), rng, tip='flat', z0=-30, batter=(6, 16)).put(g, D)
    X, Y, Z = g.xyz(); D += (7 * noise(X / 45, Y / 45, Z / 60, 33)).astype(F); o = Out(); o.surface('po_far', g, D, 9000, lambda p, n: np.array([1.18, 1.26, 1.30]) * np.ones((len(p), 1)), crease=30, floor=-99, clip_z=-16, reach=(20, 50))
    R = 1500; ang = np.linspace(0, 2 * math.pi, 49); ring = np.array([[1.0 * R * math.cos(t) + 60, R * math.sin(t), -6.] for t in ang]); 
    box = np.array([(-148, -188), (328, -188), (328, 188), (-148, 188)], float); poly = Polygon(ring[:, :2]).difference(Polygon(box))
    for t in shapely.constrained_delaunay_triangles(shapely.segmentize(poly, 60)).geoms:
        p = np.array(t.exterior.coords[:3]); near = [Polygon(box).distance(Point(*w)) < .5 for w in p]; p3 = np.c_[p, [-.4 if e else -3. for e in near]]
        if np.cross(p3[1] - p3[0], p3[2] - p3[0])[2] < 0: p3 = p3[::-1]
        o.add('po_sand', p3, np.tile([0, 0, 1.], (3, 1)), np.ones(3))
    o.save('far')
if __name__ == '__main__':
    for k in sys.argv[1].split(','): t0 = time.time(); globals()[k](); print(k, round(time.time() - t0, 1), 's', flush=True)
