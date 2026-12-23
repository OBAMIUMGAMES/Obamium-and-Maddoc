"""The huts: python3 po_huts.py kind,kind"""
import sys, math, json, random, time
import numpy as np
from po_form import *
from po_kinds import KINDS
HONEY, DEEP, PALE = np.array([1.0, 1.0, 1.0]), np.array([.90, .80, .70]), np.array([1.14, 1.12, 1.04])
def outside(q, X, Y, Z):
    """How far a point is from a dome's skin (along its ray); in where negative."""
    z = Z - q['z']; H = q['H']; zc = .27 * H; t = np.clip(z / H, 0, 1.2) ** 1.5
    x, y = X - q['x'] - q['lean'][0] * t, Y - q['y'] - q['lean'][1] * t
    w = 1 - .10 * np.clip((zc - Z) / zc, 0, 1.6) ** 2                                    # (one that sits on others is carried down to the ground: nothing hangs)
    u, v, s = x / (q['a'] * w), y / (q['b'] * w), np.maximum(z - zc, 0) / (H - zc); p = 2.2
    r = np.sqrt(u * u + v * v); g = np.maximum((r ** p + s ** p) ** (1 / p), 1e-3); L = np.sqrt(x * x + y * y + np.maximum(z - zc, 0) ** 2)
    return (g - 1) * L / g
def skin(q, az, z):
    """Where a level ray toward az leaves the dome at height z over its foot."""
    a = math.radians(az); r = np.linspace(.2, 9, 1200); d = outside(q, q['x'] + r * math.cos(a), q['y'] + r * math.sin(a), q['z'] + z); i = int(np.argmax(d > 0)); return float(r[i])
def arch(t, z, w, h, k=.0):
    """Outside an arched opening w wide, h high (a flat field)."""
    r = w / 2; zc = h - r; a = np.abs(t) - r - k; return np.where(z > zc, np.sqrt(t * t + (z - zc) ** 2) - r - k, a)
def build(name, h=.085):
    rng = random.Random(sum(map(ord, name)) * 5 + 1); L = KINDS[name]; big = name in ('pile',)
    if big: h = .10
    lo = [min(q['x'] - q['a'] for q in L) - 1.3, min(q['y'] - q['b'] for q in L) - 1.3, -1.2]; hi = [max(q['x'] + q['a'] for q in L) + 1.3, max(q['y'] + q['b'] for q in L) + 1.3, max(q['z'] + q['H'] for q in L) + .8]
    g = Grid(lo, hi, h); X, Y, Z = g.xyz(); B = g.full()
    for q in L: B = smin(B, outside(q, X, Y, np.broadcast_to(Z, g.n)).astype(F), .42)
    B += (.085 * noise(X / 2.6, Y / 2.6, Z / 2.1, 3) + .035 * noise(X / .9, Y / .9, Z / .9, 5)).astype(F)
    skinD = B; D = B.copy(); marks = []; doors = []
    def frame(q, az, z):
        a = math.radians(az); d = np.array([math.cos(a), math.sin(a)]); r = skin(q, az, z); c = np.array([q['x'], q['y']]) + d * r; return d, c
    def local(d, c, half, zl, zh, r0=2.0, r1=.9):
        n = np.array([-d[1], d[0]]); pts = [c + d * s + n * t for s in (-r0, r1) for t in (-half, half)]; p = np.array(pts)
        s = g.slices([[*p.min(0), zl], [*p.max(0), zh]]); x, y, z = g.ax[0][s[0]][:, None, None], g.ax[1][s[1]][None, :, None], g.ax[2][s[2]][None, None, :]
        return s, (x - c[0]) * d[0] + (y - c[1]) * d[1], (x - c[0]) * n[0] + (y - c[1]) * n[1], z
    for q in L:
        if q['door'] is not None:
            w, dh = q['dw'], q['dh']; d, c = frame(q, q['door'], 1.3); s, o, t, z = local(d, c, w / 2 + 1.0, -1.1, dh + 1.2, 2.2, 1.0)
            rim = np.maximum(arch(t, z, w, dh, .34 + .05 * noise(t * 1.3, z * 1.3, 0, 9)), np.maximum(skinD[s] - .17, -skinD[s] - .5))       # its lip, drawn out of the wall itself
            D[s] = smin(D[s], rim.astype(F), .16)
            hole = np.maximum(arch(t, z, w, dh), -o - 1.45); D[s] = smax(D[s], -hole.astype(F), .18); doors.append([*c.round(3).tolist(), *d.round(4).tolist(), w, dh])
    def free(q, az, k, half, up):
        """An opening keeps clear of the next dome and of the doors: turned a little until it does, or left out."""
        for t in (0, 10, -10, 20, -20, 30, -30, 42, -42, 55, -55):
            d, c = frame(q, az + t, k * q['H']); z = q['z'] + k * q['H']; n = np.array([-d[1], d[0]]); ok = True
            for o in L:
                for sd in (-1, 0, 1):
                    p = c + n * half * sd - d * .1
                    if o is not q and outside(o, np.float64(p[0]), np.float64(p[1]), np.float64(z - up)) < .55: ok = False
            for dx, dy, *_, w, hh in doors:
                if math.hypot(dx - c[0], dy - c[1]) < half + w / 2 + .75 and z - up < hh + .7: ok = False
            if ok: count[0] += 1; return az + t
        return None
    count = [0]
    def cut(q, az, z0, shapes, half, deep=.75, k=.22):
        d, c = frame(q, az, z0 - q['z']); s, o, t, z = local(d, c, half + .9, z0 - 1.3, z0 + 1.3, 2.2, 1.5); e = np.minimum.reduce([np.broadcast_to(f(t, z - z0), D[s].shape) for f in shapes]); D[s] = smax(D[s], -np.maximum(e, -skinD[s] - deep).astype(F), k)
    rnd = lambda x, y, r: (lambda t, z: np.sqrt((t - x) ** 2 + (z - y) ** 2) - r)
    slot = lambda x, y, w, hh, tilt=0: (lambda t, z: np.sqrt((t - x - tilt * z) ** 2 + np.maximum(np.abs(z - y) - hh + w, 0) ** 2) - w)
    wide = lambda x, y, w, hh: (lambda t, z: np.sqrt((z - y) ** 2 + np.maximum(np.abs(t - x) - w + hh, 0) ** 2) - hh)
    for q in L:
        R = min(.44, .105 * q['a']) * (1.25 if q['kind'] == 'great' else 1)
        for az, k, what in q['win']:
            half = dict(eyes=R * 3.1, slits=.72, slits2=.5, one=R * 1.2, odd=R * 2.4, row=1.15, stack=R * 1.2, arch=.75, slot=.95)[what]; az = free(q, az, k, half, .6)
            if az is None: continue
            z0 = q['z'] + k * q['H']; g_ = rng.uniform(.9, 1.12)
            if what == 'arch':                                          # a small window with a lip drawn out of the wall, like the door's
                d, c = frame(q, az, k * q['H']); w_, h_ = .82 * g_, 1.05 * g_; s, o, t, z = local(d, c, 1.6, z0 - 1.4, z0 + 1.6, 2.2, 1.2); zz = z - z0 + h_ / 2; f = lambda e: np.maximum(np.where(zz > h_ - w_ / 2, np.sqrt(t * t + (zz - h_ + w_ / 2) ** 2) - w_ / 2 - e, np.abs(t) - w_ / 2 - e), -zz - e)
                D[s] = smin(D[s], np.maximum(f(.20), np.maximum(skinD[s] - .11, -skinD[s] - .5)).astype(F), .12); D[s] = smax(D[s], -np.maximum(f(0), -skinD[s] - .8).astype(F), .16); continue
            cut(q, az, z0, dict(eyes=[rnd(-R * 2.05, 0, R), rnd(R * 2.05, 0, R)], slits=[slot(x, 0, .125, .46) for x in (-.5, 0, .5)], slits2=[slot(-.24, .06, .14, .50), slot(.24, -.05, .14, .42)], one=[rnd(0, 0, R * 1.12 * g_)], odd=[rnd(-R * .9, .10, R * 1.15), rnd(R * 1.25, -.22, R * .62)], row=[rnd(x, .07 * math.sin(x * 5), .19) for x in (-.93, -.31, .31, .93)], stack=[rnd(.06, .52, R * .78), rnd(-.05, -.42, R * .95)], slot=[wide(0, 0, .88, .19)])[what], half)
    for q in L:
        if name == 'onewa' and q['kind'] == 'great':                  # a round for his Kanohi, dressed flat out of the dome over the door
            d, c = frame(q, 90, 5.35); s, o, t, z = local(d, c, 2.2, 3.4, 7.4, 2.0, 1.4); e = np.sqrt(t * t + (z - 5.4) ** 2)
            D[s] = smin(D[s], np.maximum(e - 1.62, np.abs(o + .35) - .62).astype(F), .5); D[s] = smax(D[s], -np.maximum(e - 1.32, -(o - .13)).astype(F), .05)
            mk = [float(c[0]), float(c[1] + .10), 5.4]
    o = Out(); hue = {}
    def paint(p, n, c):
        d = -g.at(skinD, p, 1); dark = smooth(.12, .62, d); wear = 1 + .05 * noise(p[:, 0] / 1.7, p[:, 1] / 1.7, p[:, 2] / 1.1, 21)
        c = c * wear[:, None]; top = smooth(.25, .95, n[:, 2]) ; c = c * (1 + (PALE - 1) * top[:, None]); foot = smooth(1.5, 0, p[:, 2]); c = c * (1 + (np.array([1.06, 1.05, 1.0]) - 1) * foot[:, None])
        return c * (1 - dark[:, None]) + np.array([.055, .036, .026]) * dark[:, None]
    n = sum(dict(great=4300, tall=1850, large=1700, small=1350, side=1350, low=1050)[q['kind']] for q in L) + 620 * len(doors) + 420 * count[0]
    o.surface('po_dome', g, D, int(n * .88), 1.0, crease=62, paint=paint, clip_z=-.45, agg=4)
    # ---- the sand the wind has laid against its foot, none before a door
    from shapely.geometry import Polygon, Point, LineString
    from shapely.ops import unary_union
    import skimage.measure as sm
    iz = int(round((.12 - g.lo[2]) / h)); sl = B[:, :, iz]; cs = sm.find_contours(np.pad(sl, 1, constant_values=9), 0.0)
    foot = unary_union([Polygon((c - 1) * h + g.lo[:2]).buffer(0) for c in cs if len(c) > 12]); foot = max(getattr(foot, 'geoms', [foot]), key=lambda q: q.area)
    foot = Polygon(foot.exterior).simplify(.03); ring = np.array([foot.exterior.interpolate(s).coords[0] for s in np.arange(0, foot.length, .8)]); ring = ring if Polygon(ring).exterior.is_ccw else ring[::-1]
    t = np.roll(ring, -1, 0) - np.roll(ring, 1, 0); t /= np.linalg.norm(t, axis=1, keepdims=True); nn = np.stack([t[:, 1], -t[:, 0]], 1); m = len(ring)
    for _ in range(3): nn = (np.roll(nn, 1, 0) + 2 * nn + np.roll(nn, -1, 0)); nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    hgt = (.52 + .42 * noise(ring[:, 0] / 2.4, ring[:, 1] / 2.4, 0, 7)); wid = 1.35 + .75 * noise(ring[:, 0] / 3.1, ring[:, 1] / 3.1, 4, 7)
    for x, y, dx, dy, w, _ in doors:
        d = ring - (x, y); a = np.abs(d @ np.array([-dy, dx])); hgt = np.where(d @ np.array([dx, dy]) > -1.6, hgt * smooth(w / 2 + .25, w / 2 + 1.5, a), hgt)
    rows = [(-.55, 1.0), (.10, .80), (.38, .42), (.72, .13), (1.0, -.02)]; G = np.array([np.c_[ring + nn * (o_ * wid[:, None] if o_ > 0 else o_), hgt * z - .02] for o_, z in rows])
    pass                                                   # (the sand at its foot is the ground's own)
    json.dump(dict(foot=[[round(float(a), 2), round(float(b), 2)] for a, b in foot.simplify(.15).exterior.coords[:-1]], doors=doors, top=float(hi[2] - .8), mask=mk if name == 'onewa' else None), open(f'p/hut_{name}.json', 'w'))
    o.save('hut_' + name)
def quad(o, mat, G, tone=1.0, around=False, crease=70):
    """A sheet through a grid of points G[row][column], rows out from the middle, columns counter-clockwise."""
    G = np.concatenate([G, G[:, :1]], 1) if around else G; R, C = G.shape[:2]; idx = np.arange(R * C).reshape(R, C); a, b, c, d = idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]
    v = G.reshape(-1, 3).astype(float); f = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    if around: w = idx.copy(); w[:, -1] = w[:, 0]; f = w.reshape(-1)[f]
    ar = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1); f = f[ar > 1e-9]; N = corner_normals(v, f, crease); C_ = np.asarray(tone, float)
    o.add(mat, v[f], N, np.full(3, float(tone)) if C_.ndim == 0 else C_ if C_.ndim == 1 else C_.reshape(-1, 3)[f])
if __name__ == '__main__':
    for n in sys.argv[1].split(','): t0 = time.time(); build(n); print(round(time.time() - t0, 1), 's', flush=True)
