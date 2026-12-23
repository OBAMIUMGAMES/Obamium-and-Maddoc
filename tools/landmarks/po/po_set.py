"""Gate, road, field, hollow, shells, statues, quarry. python3 po_set.py gate,road,..."""
import sys, json, math, random, time
import numpy as np, shapely
from shapely.geometry import Polygon, Point, LineString, MultiPoint, box as sbox
from po_form import *
import po_heads as H, po_land as LD
from po_land import Shard, rock_tone, weather
CREAM = np.array([1.14, 1.13, 1.10])
def rot(ax, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a); return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
def bx(x, y, z, c, h, r=.0, M=None):
    p = np.stack(np.broadcast_arrays(x - c[0], y - c[1], z - c[2]), -1)
    if M is not None: p = p @ M
    q = np.abs(p) - (np.array(h) - r); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def crisp(m, name, out, mat, crease, tone, h, target, g, D, **k): out.surface(mat, g, D, target, tone, crease=crease, **k)
def keyhole(u, z, zc, r, w):                                       # round above, a slot below that widens a little to the ground
    return np.minimum(np.hypot(u, z - zc) - r, np.maximum(np.abs(u) - w - .25 * smooth(2.5, 0, z), z - zc))
def gate_head():
    """The Matoran's head, whole and clear: only its mouth opened, round, and the way in below it."""
    S, x0, sink = 20.0, 119.5, .6; h = .14; g = Grid((x0 - 9.6, -13.6, -.9), (x0 + 9.6, 13.6, S + .6), h); X, Y, Z = np.broadcast_arrays(*g.xyz())
    p = np.stack([Y / S, -(X - x0) / S, (Z + sink) / S], -1); D = (H.sample(p) * S).astype(F)
    D += (.045 * noise(X / 1.7, Y / 1.7, Z / 1.7, 3)).astype(F) + (.14 * smooth(.45, .8, noise(X / 1.3, Y / 1.3, Z / 1.3, 5))).astype(F)      # weather, chips
    zc, r, w = .352 * S - sink + .25, 2.45, 2.2; K = keyhole(Y, Z, zc, r, w); front = X > x0 - 2
    ring = np.maximum(np.maximum(np.abs(K - .55) - .55, 0) if False else np.abs(K - .5) - .5, np.abs(X - (x0 + 4.4)) - 1.9)      # a ring of dressed blocks round the mouth and down both sides
    a = np.arctan2(Z - zc, Y); j = np.minimum(np.abs(((a / math.pi * 9 + .5) % 1) - .5) * math.pi / 9 * 2.9, 9); jz = np.abs((((Z + .3) / 1.35 + .5) % 1) - .5) * 1.35; J = np.where(Z > zc, j, jz); ring = ring + .16 * smooth(.10, .03, J)
    D = smin(D, ring.astype(F), .12); D = np.maximum(D, -K.astype(F)); o = Out(); o.surface('po_head', g, D, 17000, CREAM * 1.04, crease=32, floor=0, clip_z=-.7, reach=(.4, 1.1, 2.4, 5.), keep=.01); o.save('gate_head')
def gate():
    """Two spires that lean to each other, a boulder caught between them; the way in runs through their foot."""
    rng = random.Random(8); g = Grid((94, -42, -2), (121, 42, 68), .46); D = g.full(); X, Y, Z = g.xyz()
    for s, y0, h1, lean in ((-1, -14.0, 62, .115), (1, 14.5, 55, -.13)):
        put = lambda dx, dy, r, k, tip, l=1., sq=.85: Shard(107 + dx, y0 + s * dy, r, h1 * k, rng, lean=(rng.uniform(-.02, .02), lean * l), squash=sq, turn=rng.uniform(0, 1), tip=tip, batter=(3, 8)).put(g, D)
        put(0, 0, 9.6, 1.0, 'peak'); put(1.5, 5.5, 8.4, .80, 'blade', .95); put(-3, 3, 8.0, .88, 'blade', .95); put(4.5, 2.5, 6.2, .60, 'blade', .8); put(2, 11, 7.6, .55, 'blade', .7); put(-1, 16.5, 7.4, .38, 'peak', .4); put(6.5, 7.5, 4.4, .30, 'blade', .5); put(7.0, 13.5, 4.2, .20, 'peak', .3); put(3.5, 21, 7.0, .30, 'blade', .3)
    for x, y, r, h in ((106, -3, 6.4, 19), (107.5, 3.5, 6.2, 21), (102, 1, 5.8, 17), (111.5, 0, 4.6, 16.5)): Shard(x, y, r, h, rng, tip='peak', batter=(2, 7)).put(g, D)
    B = np.sqrt(((X - 107.5) / 1.0) ** 2 + ((Y - .4) / 1.12) ** 2 + ((Z - 39.5) / .95) ** 2) - 5.6; B = np.maximum(B, (X * .25 + Y * .2 + Z * .95) - (107.5 * .25 + 39.5 * .95) - 4.2); D = np.minimum(D, B.astype(F))      # caught where they lean
    weather(g, D, .5); w = 3.1 + .35 * noise(X / 3.0, Y * 0 + np.sign(Y) * 7, Z / 3.2, 71); T = np.minimum(np.sqrt((Y / w) ** 2 + (np.maximum(Z - 4.4, 0) / 3.3) ** 2) - 1, 9) * 3.0; D = np.maximum(D, -T.astype(F))
    D = np.maximum(D, 97.0 - X + 1.2 * noise(X * 0, Y / 3, Z / 3, 73)); o = Out(); o.surface('po_rock', g, D, 26000, rock_tone, crease=34, floor=0, clip_z=-1.2, reach=(.8, 2, 4.5, 9), keep=.05, agg=5); o.save('gate')
def road_head(name, tx, ty, seed):
    """One of the six by the road: the same head, bare, on blocks of stone let into each other, sunk in the sand."""
    S = 8.6; h = .095; z0 = 3.0; g = Grid((-5.6, -4.6, -1.2), (5.6, 4.6, S + z0 + .5), h); X, Y, Z = np.broadcast_arrays(*g.xyz()); M = rot('x', tx) @ rot('y', ty)
    p = (np.stack([X, Y, Z - z0 + .5], -1) @ M) / S; p = p * np.array([-1, -1, 1]); D = (H.sample(p) * S).astype(F)               # (its face to +y)
    q = np.stack([X, Y, Z], -1) @ M; x, y, z = q[..., 0], q[..., 1], q[..., 2]; r = np.random.default_rng(seed)
    for c, hh in (((0, -.2, 2.45), (2.0, 1.7, .75)), ((-2.5, 0, 1.55), (1.25, 1.55, 1.05)), ((2.5, 0, 1.55), (1.25, 1.55, 1.05)), ((0, .1, 1.05), (1.7, 2.1, .85)), ((-1.5, .9, .1), (1.5, 1.7, .75)), ((1.7, .7, .05), (1.5, 1.8, .7)), ((0, -1.5, .3), (2.9, 1.0, .9)), ((-3.4, .2, .25), (.9, 1.2, .8)), ((3.4, .1, .2), (.9, 1.25, .8))):
        D = np.minimum(D, bx(x, y, z, c, hh, .12).astype(F))
    D += (.05 * noise(x / 1.0, y / 1.0, z / 1.0, seed) + .14 * smooth(.5, .85, noise(x / .8, y / .8, z / .8, seed + 1))).astype(F)
    o = Out(); o.surface('po_head', g, D, 7600, CREAM, crease=32, floor=.2, clip_z=-.7, reach=(.25, .7, 1.6, 3.4), keep=.02); o.save(name)
def road():
    """Flat slabs, worn, half gone in the sand (outside only); eggs of stone and low lettered walls where the roads part."""
    r = np.random.default_rng(6); rng = random.Random(6); o = Out(); axis = LineString([(114, 0), (150, 0), (178, .5), (206, 3), (236, 8.5), (268, 17), (296, 25.7)]); area = axis.buffer(6.4)
    pts = []
    x0, y0, x1, y1 = area.bounds
    for _ in range(9000):
        q = np.array([r.uniform(x0, x1), r.uniform(y0, y1)])
        if area.contains(Point(*q)) and (not pts or np.min(np.hypot((np.array(pts)[:, 0] - q[0]) / 1.5, np.array(pts)[:, 1] - q[1])) > 1.75): pts.append(q)
    for c in shapely.voronoi_polygons(MultiPoint(pts), extend_to=area).geoms:
        d = axis.distance(c.centroid) + 5 * smooth(262, 296, c.centroid.x); p = c.intersection(area.buffer(.6)).buffer(-.42).buffer(.30, quad_segs=1).simplify(.06)
        if p.is_empty or p.geom_type != 'Polygon' or p.area < .8 or r.random() < .10 + .5 * smooth(3.6, 6.4, d): continue
        P = np.array(shapely.segmentize(p, 1.6).exterior.coords[:-1]); P = P[::-1] if p.exterior.is_ccw is False else P; P = P + r.normal(0, .035, P.shape); m = P.mean(0); t = r.normal(0, .010, 2); z = lambda q: .10 + r.uniform(0, 0) + (q - m) @ t + zz
        zz = r.uniform(-.03, .06); tone = r.uniform(.86, 1.06) * np.array([.98, .90, .82]); Q = m + (P - m) * (1 - .09 / max(.5, math.sqrt(p.area))); top = np.c_[Q, z(Q)]; low = np.c_[P, z(P) - .07]; base = np.c_[P, np.full(len(P), -.25)]; k = len(P); ctr = np.r_[m, z(m)]
        for i in range(k):
            j = (i + 1) % k; o.add('po_slab', [ctr, top[i], top[j]], np.tile([0, 0, 1.], (3, 1)), tone); e = P[j] - P[i]; n = np.array([e[1], -e[0], 0]) / max(1e-6, np.hypot(*e)); n2 = (n + [0, 0, 1.2]); n2 /= np.linalg.norm(n2)
            o.add('po_slab', [low[i], low[j], top[j], low[i], top[j], top[i]], np.tile(n2, (6, 1)), tone * .97); o.add('po_slab', [base[i], base[j], low[j], base[i], low[j], low[i]], np.tile(n, (6, 1)), tone * .72)
    o.save('road')
def eggs():
    h = .09
    for k, (a, b, seed) in enumerate(((1.45, 5.0, 1), (1.2, 4.1, 2))):
        g = Grid((-2.2, -2.2, -.5), (2.2, 2.2, b + .5), h); X, Y, Z = g.xyz(); t = np.clip((Z + .8) / (b + .8), 0, 1); R = a * 1.25 * np.sqrt(np.maximum(1e-4, np.sin(math.pi * np.clip(t, .0, 1) ** .78))) * (1 - .22 * t); D = (np.hypot(X, Y) - R) * .8; D = np.maximum(D, Z - b + .02) + .035 * noise(X / .9, Y / .9, Z / .9, seed) + .09 * smooth(.62, .85, noise(X / .5, Y / .5, Z / .5, seed + 4))
        o = Out(); o.surface('po_head', g, D.astype(F), 1500, CREAM, crease=50, floor=0, clip_z=-.3); o.save(f'egg_{k}')
    g = Grid((-5.2, -1.0, -.4), (5.2, 1.0, 2.5), h); X, Y, Z = np.broadcast_arrays(*g.xyz()); top = 1.75 + .18 * np.sign(np.sin(X * 1.9 + 1)) - .5 * smooth(3.4, 4.9, np.abs(X)) + .1 * noise(X, Y * 0, Z * 0, 9); D = np.maximum(np.maximum(np.abs(Y + .10 * Z) - .42 + .05 * Z, np.abs(X) - 4.7), Z - top) + .05 * noise(X / .7, Y / .7, Z / .7, 8); o = Out(); o.surface('po_head', g, D.astype(F), 1700, CREAM * .96, crease=34, floor=0, clip_z=-.25); o.save('wall_blank')
def field():
    """The Koli field: sunk in the rock, square, broad worn steps to sit on, sand to play on; four little ways down."""
    P = LD.P['field']; hh, T, tr, td = P['h'], P['tiers'], P['rise'], P['depth']; fo = hh + T * td; g = Grid((-fo - 1.6, -fo - 1.6, -T * tr - .5), (fo + 1.6, fo + 1.6, .7), .15); X, Y, Z = np.broadcast_arrays(*g.xyz()); w = .10 * noise(X / 1.6, Y / 1.6, Z * 0, 21) + .05 * noise(X / .6, Y / .6, Z / .6, 22)
    ch = np.maximum(np.abs(X), np.abs(Y)) + w; e = np.maximum(ch - hh, 0); step = np.clip(np.ceil(e / td), 0, T) * tr - T * tr; up = np.clip(np.floor(e / td + .82), 0, T) * tr - T * tr
    D = np.full(X.shape, 99., F)
    for k in range(T + 1):                                             # a tier: all beyond its line, up to its height, its edge rubbed round
        z1 = -T * tr + k * tr + (.10 if k == T else 0); line = hh + (k - 1) * td if k else -99; D = np.minimum(D, smax(line - ch, Z - z1, .12).astype(F) if k else (Z - z1).astype(F))
    for a in range(4):                                                 # the ways down, two steps to a tier
        u, v = ((X, Y), (Y, -X), (-X, -Y), (-Y, X))[a]; m = np.abs(v - 9.5) - 1.7; St = (Z + T * tr).astype(F)
        for i in range(1, 2 * T + 1): St = np.minimum(St, smax(hh + (i - 1) * td / 2 - u - w * .4, Z - (i * tr / 2 - T * tr) - (.10 if i == 2 * T else 0), .06).astype(F))
        side = u > hh - 1.0; D = np.where(side, np.minimum(np.maximum(D, -m - .2), np.maximum(St, m)), D).astype(F)                       # they run a little into the seats on either hand: no slit between
    j = np.abs(((np.where(np.abs(X) > np.abs(Y), Y, X) + 1.37 * np.floor(e / td) * 1.7) / 4.3 % 1) - .5) * 4.3; ws = np.min([np.where(q[0] > hh - 1, np.abs(q[1] - 9.5), 99) for q in ((X, Y), (Y, -X), (-X, -Y), (-Y, X))], 0); D += (.10 * smooth(.09, .02, np.abs(j)) * (e > 0) * (ws > 2.0)).astype(F)                # where one bed of rock ends and the next begins
    D = np.maximum(D, (np.maximum(np.abs(X), np.abs(Y)) - fo - .75 - .5 * noise(X / 2.2, Y / 2.2, Z * 0, 25)).astype(F)); o = Out(); fl = -T * tr
    o.surface('po_slab', g, D, 15000, lambda p, n: (np.array([1.06, .96, .86]) * (1 + .10 * noise(p[:, 0] / 3, p[:, 1] / 3, p[:, 2], 26))[:, None]) * np.where((p[:, 2] < fl + .06) & (n[:, 2] > .8), 0, 1)[:, None] + np.where((p[:, 2] < fl + .06) & (n[:, 2] > .8), 1.0, 0)[:, None], crease=38, floor=-99, clip_z=fl - .2, reach=(.25, .6, 1.4), pick=lambda c, n: [('po_sand', (c[:, 2] < fl + .06) & (n[:, 2] > .8 * np.linalg.norm(n, axis=1)), 1.0)]); o.save('field')
def hollow():
    """The Suva's hollow: round, shallow, ringed with small stones."""
    o = Out(); n = 72; R = [9.15, 8.8, 8.0, 7.2, 6.4, 5.6, 4.8, 0.01]; Zr = [-.0, -.03, -.16, -.38, -.58, -.70, -.75, -.75]; v = np.array([[r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z] for r, z in zip(R, Zr) for i in range(n)]); f = [t for k in range(len(R) - 1) for i in range(n) for a, b in ((k * n + i, k * n + (i + 1) % n),) for t in ((a, b, b + n), (a, b + n, a + n))]; f = np.array(f)
    rng = random.Random(4); g = Grid((-9.8, -9.8, -.5), (9.8, 9.8, 1.4), .1); D = g.full(); m = 26
    for i in range(m):
        a = 2 * math.pi * (i + rng.uniform(-.12, .12)) / m; r, h = rng.uniform(.34, .50), rng.uniform(.55, 1.05); Shard(8.7 * math.cos(a), 8.7 * math.sin(a), r, h, rng, squash=rng.uniform(.75, 1), turn=a, tip='flat', z0=-1, batter=(4, 12)).put(g, D)
    X, Y, Z = g.xyz(); D += (.05 * noise(X / .5, Y / .5, Z / .5, 5)).astype(F); o.surface('po_slab', g, D, 2600, np.array([1.0, .93, .84]), crease=36, floor=0, clip_z=-.4); o.save('hollow')
def shells():
    """The market's halls: a dome of rock hollowed out and open to the street like a shell, a bench of stone round its back."""
    for k, seed in ((0, 3), (1, 11)):
        r, hz, th = 6.2, 6.3 + k * .5, .62; h = .16; g = Grid((-7.4, -7.4, -.6), (7.4, 7.0, hz + 1.0), h); X, Y, Z = np.broadcast_arrays(*g.xyz()); w = .16 * noise(X / 2.4, Y / 2.4, Z / 2.4, seed) + .04 * noise(X / .7, Y / .7, Z / .7, seed + 1); q = np.sqrt(X ** 2 + Y ** 2 + (np.maximum(Z, -.5) * r / hz) ** 2); low = .35 * smooth(2.4, 0, Z); O = q - r - low + w; I = q - (r - th - .35 * smooth(3, 0, Z))
        D = smax(O, -I, .15); cut = (Y - 1.1) * .80 + (2.6 - Z) * .30 + .30 * np.abs(X) * .35 - .4 + .35 * noise(X / 2.2, Y / 2.2, Z / 2.2, seed + 3); D = smax(D, np.maximum(cut, -99), .45)      # open before: its edge an arch that thins forward
        for a, z, s in ((205, 3.6, .55), (232, 4.1, .5), (318, 3.7, .6), (270, 4.6, .42)): a = math.radians(a); d = np.array([math.cos(a), math.sin(a)]); t = X * d[0] + Y * d[1]; D = smax(D, np.where(t > 0, s - np.hypot(X * d[1] - Y * d[0], Z - z), -9), .12)
        bench = np.maximum(np.maximum(np.maximum(np.hypot(X, Y) - r + .4, 4.2 - np.hypot(X, Y)), Z - .85), Y + .9); D = np.minimum(D, smax(bench, Z - .85, .1)); top = np.maximum(np.maximum(np.hypot(X, Y) - r + .5, 5.1 - np.hypot(X, Y)), np.maximum(np.abs(Z - 2.35) - .13, Y + 1.6)); D = np.minimum(D, top)
        o = Out(); o.surface('po_dome', g, D.astype(F), 5200, np.array([1.05, 1.03, 1.0]), crease=46, floor=0, clip_z=-.4, reach=(.3, .8, 1.8, 3.6)); o.save(f'shell_{k}')
def statues():
    """The quarry's six: a Toa's mask on a head of stone, on a carved stand with the wheel and its cross-shaped keyhole."""
    h = .12; g = Grid((-5.0, -3.4, -.8), (5.0, 3.6, 7.2), h); X, Y, Z = np.broadcast_arrays(*g.xyz()); a = np.abs(X); D = np.full(X.shape, 99., F)
    for d in (bx(a, Y, Z, (2.35, 0, 2.2), (.75, 1.5, 2.5), .14, rot('y', 17)), bx(a, Y, Z, (3.5, .25, .55), (1.0, 1.9, 1.0), .16), bx(a, Y, Z, (0, -.5, 3.1), (2.3, 1.2, 1.3), .14), bx(a, Y, Z, (0, -.3, 4.7), (2.7, 1.7, .55), .14), bx(a, Y, Z, (0, -.2, 5.6), (1.7, 1.4, .8), .14), bx(a, Y, Z, (2.9, .1, 4.0), (.55, 1.1, .45), .1, rot('y', -12)), bx(a, Y, Z, (3.0, .9, 2.0), (.28, 1.2, 1.2), .08)): D = np.minimum(D, d.astype(F))
    D = np.minimum(D, np.maximum(np.maximum(np.abs(X) - 2.2, np.abs(Y + 1.2) - .6), np.abs(Z - 1.5) - 2.4).astype(F)); arch = np.maximum(np.maximum(np.minimum(np.abs(X) - 1.15, 9), np.hypot(X, np.maximum(Z - 1.0, 0)) - 1.15), -(Y + .5)); D = np.maximum(D, -arch.astype(F))
    rr = np.hypot(X, Z - 3.55); wh = np.maximum(rr - 1.42, np.abs(Y - .9) - .62); wh = np.maximum(wh, -np.maximum(np.maximum(rr - 1.12, .62 - rr), 1.30 - Y)); n = ((np.arctan2(X, Z - 3.55) / (2 * math.pi) * 8) % 1 - .5); wh = np.maximum(wh, -np.maximum(np.abs(n) * 2 * math.pi * 1.4 / 8 - .11, 1.28 - rr)); cr = np.minimum(np.maximum(np.abs(X) - .11, np.abs(Z - 3.55) - .34), np.maximum(np.abs(X) - .34, np.abs(Z - 3.55) - .11)); wh = np.maximum(wh, -np.maximum(cr, .9 - Y)); D = np.minimum(D, wh.astype(F))
    D += (.05 * noise(X, Y, Z, 6) + .12 * smooth(.55, .85, noise(X / .7, Y / .7, Z / .7, 7))).astype(F); o = Out(); o.surface('po_head', g, D, 6500, CREAM * .98, crease=33, floor=0, clip_z=-.5, reach=(.25, .7, 1.6)); o.save('stand')
    for k, (nm, hh) in enumerate((('Hau_HP', 6.6), ('Kaukau_HP', 7.2), ('Miru_HP', 7.2), ('Kakama_HP', 6.4), ('Pakari_new', 7.4), ('Akaku_HP', 6.6))):
        V, Fc = H.mask(nm, 4600); lo, hi = V.min(0), V.max(0); s = hh / (hi[1] - lo[1]); V = (V - (lo + hi) / 2) * s; V = np.c_[-V[:, 0], V[:, 2], V[:, 1] + 5.9 + hh / 2]; N = corner_normals(V, Fc, 34); o = Out(); W = V[:, 0].max()
        c = np.array([0, V[:, 1].min() * .55, 5.9 + hh * .50]); rad = np.array([W * (.80 if nm != 'Akaku_HP' else .70), max(1.6, (V[:, 1].max() - V[:, 1].min()) * .62), hh * .47]); g = Grid(c - rad - 1, c + rad + 1, .22); x, y, z = np.broadcast_arrays(*g.xyz()); q = np.sqrt(((x - c[0]) / rad[0]) ** 2 + ((y - c[1]) / rad[1]) ** 2 + ((z - c[2]) / rad[2]) ** 2); E = (q - 1) * rad.min() + .1 * noise(x, y, z, k)      # the head behind it, so that its eyes are dark and not open to the sky
        from scipy.spatial import cKDTree; T_ = V[Fc]; wt = np.random.default_rng(2).dirichlet((1, 1, 1), 6); sm = np.concatenate([V, np.einsum('kj,njd->nkd', wt, T_).reshape(-1, 3)]) - c; sl = np.linalg.norm(sm, axis=1); tr_ = cKDTree(sm / sl[:, None]); gp = np.stack([x - c[0], y - c[1], z - c[2]], -1); gl = np.maximum(np.linalg.norm(gp, axis=-1), 1e-6); dd, ii = tr_.query(gp / gl[..., None], k=24, distance_upper_bound=.30, workers=1)
        lim = np.where(np.isfinite(dd), np.r_[sl, 99.][np.minimum(ii, len(sl))], 99.).min(-1) * .90 - .10; E = np.where(lim < 50, gl - lim, E)                        # nowhere does it come through the mask
        E = np.maximum(E, y - (V[:, 1].max() - (V[:, 1].max() - V[:, 1].min()) * .16)); o.surface('po_head', g, E.astype(F), 900, CREAM * .42, crease=50, floor=-99)
        P = V[Fc]; pf, nf = P.reshape(-1, 3), N.reshape(-1, 3); back = smooth(.1, -.5, nf[:, 1]); zz = (pf[:, 2] - 5.9) / hh; ao = (.72 + .28 * smooth(-.1, .5, nf[:, 1])) * (.82 + .18 * zz) * (1 - .30 * smooth(.2, -.9, nf[:, 2])); o.add('po_head', P, N, lit(CREAM * (1 + .08 * noise(pf[:, 0], pf[:, 1], pf[:, 2], 4))[:, None], ao)); o.save('toa_' + nm.split('_')[0].lower())
def komau():
    V, Fc = H.mask('Komau_HP', 2400); lo, hi = V.min(0), V.max(0); s = 1 / (hi[1] - lo[1]); V = (V - (lo + hi) / 2) * s; V = np.c_[-V[:, 0], V[:, 2] - V[:, 2].min() * .35, V[:, 1]]; N = corner_normals(V, Fc, 34); P = V[Fc]; pf, nf = P.reshape(-1, 3), N.reshape(-1, 3); o = Out(); o.add('po_dome', P, N, lit(np.array([1.10, 1.08, 1.04]), (.62 + .38 * smooth(-.1, .6, nf[:, 1])) * (1 - .3 * smooth(.2, -.9, nf[:, 2])))); o.save('komau')
def _void(o, P, n): o.add('po_void', P, np.tile(n, (len(P), 1)), np.ones(3))
STANDS = [('hau', -27, -4, 5.4), ('kaukau', -22, -20, 1.6), ('miru', -9, -30, 8.6), ('kakama', 8, -31, 3.4), ('pakari', 22, -21, 6.6), ('akaku', 28, -5, 1.2)]
def quarry():
    """The quarry in the frame of its bowl: middle 0,0; the canyon runs north (+y) 60 m and more, winding."""
    rng = random.Random(21); g = Grid((-66, -66, -2), (66, 104, 44), .8); X, Y, Z = np.broadcast_arrays(*g.xyz()); ang = np.arctan2(Y, X); R = np.hypot(X, Y * 1.08); D = g.full()
    for i in range(46):
        a = 2 * math.pi * i / 46 + rng.uniform(-.05, .05)
        for d, hh, r in ((36.5, rng.uniform(9, 20), rng.uniform(3.2, 5.4)), (45, rng.uniform(20, 33), rng.uniform(5, 8)), (55, rng.uniform(12, 22), rng.uniform(5.5, 8))): Shard(d * math.cos(a), d * math.sin(a) / 1.08, r, hh, rng, squash=rng.uniform(.5, 1), turn=a + math.pi / 2, tip=rng.choice(('peak', 'blade', 'blade', 'flat')), lean=(math.cos(a) * .06, math.sin(a) * .06)).put(g, D)
    cx = lambda y: 7.0 * np.sin((y - 30) / 11.5) * smooth(28, 44, y); wid = lambda y, z: 3.3 + 1.1 * np.sin(y / 5.2 + 1) + .9 * np.sin(z / 3.1 + y / 9) + .06 * z
    out = 25 - 5 * smooth(74, 98, Y) + 6 * noise(X / 13, Y / 11, Z / 22, 81) + 1.6 * noise(X / 4, Y / 4, Z / 9, 84) - .22 * Z; massif = np.maximum(np.maximum(np.abs(X - cx(Y)) - out, np.abs(Y - 60) - 34 - 4 * noise(X / 8, Y * 0, Z / 12, 80)), Z - 24 - 8 * noise(X / 9, Y / 9, 0 * Z, 82) + 7 * smooth(84, 98, Y) + .28 * np.maximum(np.abs(X - cx(Y)) - 8, 0)); D = np.minimum(D, massif.astype(F))
    D = np.maximum(D, (33.0 - R).astype(F) * (Y < 60) - 99 * (Y >= 60)); weather(g, D, .5)
    for n, x, y, z in STANDS: Shard(x, y, 6.2, z, random.Random(int(z * 10)), tip='flat', batter=(5, 12), n=7).put(g, D); D = np.maximum(D, np.where(np.hypot(X - x, Y - y) < 5.4, z - 0 * Z - 99, -99)); s = np.hypot(X - x, Y - y) < 5.6; D = np.where(s & (Z > z - .9), np.maximum(D, z - .0 - Z + 0) * 0 + np.maximum(Z - z, -1) * np.where(Z < z + .2, 1, 0) + np.where(Z >= z + .2, np.minimum(np.maximum(D, .2), Z - z), 0), D).astype(F)
    slot = np.where(Y > 26, np.abs(X - cx(Y) + 1.2 * np.sin(Z / 6.5 + Y / 14)) - wid(Y, Z), 99); D = np.maximum(D, -slot.astype(F) + .35 * noise(X / 3, Y / 3, Z / 1.6, 83).astype(F)); o = Out(); v, f = mesh(g, D, 64000, -1.4, agg=5, keep=.05); N = corner_normals(v, f, 34); P = v[f]; pf, nf = P.reshape(-1, 3), N.reshape(-1, 3); ao = occlusion(g, D, pf, nf, (.8, 2, 4.5, 8), 0)
    c = P.mean(1); tn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); tn /= np.maximum(np.linalg.norm(tn, axis=1, keepdims=True), 1e-9); band = (c[:, 1] > 33 + 3 * noise(c[:, 0] / 5, c[:, 2] / 5, 0 * c[:, 0], 89)) & (np.abs(c[:, 0] - cx(c[:, 1])) < 34 - .25 * np.maximum(0, 60 - c[:, 1])) & (tn[:, 2] < .72); b3 = np.repeat(band, 3); sw = pf[:, 2] + 6.5 * noise(pf[:, 0] / 10, pf[:, 1] / 10, pf[:, 2] / 11, 85) + 2.2 * noise(pf[:, 0] / 4.6, pf[:, 1] / 4.6, pf[:, 2] / 5, 86) + .10 * pf[:, 1]; uv = np.c_[(pf[:, 0] * .5 + pf[:, 1]) / 14, sw / 13]
    o.add('po_band', pf[b3], nf[b3], lit(np.ones((b3.sum(), 3)) * 1.12, ao[b3]), uv[b3]); o.add('po_rock', pf[~b3], nf[~b3], lit(rock_tone(pf[~b3], nf[~b3]), ao[~b3]))
    x = np.arange(-70, 71, 3.5); y = np.arange(-70, 127, 3.5); XX, YY = np.meshgrid(x, y, indexing='ij'); RR = np.hypot(XX, YY); in_ = (RR < 34) | ((YY > 24) & (np.abs(XX - cx(YY)) < 8)); ZZ = np.where(in_, .10 * noise(XX / 7, YY / 7, 0, 87), -.3 + 1.2 * noise(XX / 15, YY / 15, 0, 88) * smooth(100, 112, np.abs(YY)) * 0); vv = np.stack([XX, YY, ZZ], -1).reshape(-1, 3); ix = np.arange(XX.size).reshape(XX.shape); a, b, c_, d = (q.ravel() for q in (ix[:-1, :-1], ix[1:, :-1], ix[1:, 1:], ix[:-1, 1:])); T = np.r_[np.c_[a, b, c_], np.c_[a, c_, d]]; o.add('po_sand', vv[T], corner_normals(vv, T, 80), np.array([1, .97, .94])); o.save('quarry')
def rubble():
    """What fell: broken blocks to lie along the cliffs' foot (three heaps)."""
    for k in range(3):
        rng = random.Random(60 + k); g = Grid((-3.6, -2.4, -.7), (3.6, 2.4, 2.6), .11); D = g.full()
        for i in range(9 + k * 2): r = rng.choice((.35, .5, .7, 1.05)); Shard(rng.gauss(0, 1.3), rng.gauss(0, .7), r, r * rng.uniform(.8, 1.7), rng, lean=(rng.uniform(-.3, .3), rng.uniform(-.3, .3)), squash=rng.uniform(.6, 1), turn=rng.uniform(0, 3), tip='flat', z0=-1).put(g, D)
        X, Y, Z = g.xyz(); D += (.06 * noise(X, Y, Z, k)).astype(F); o = Out(); o.surface('po_shard', g, D, 700, np.array([1.08, 1.12, 1.12]), crease=34, floor=0, clip_z=-.5); o.save(f'rubble_{k}')
def road_heads(): road_head('road_head_a', 5, 3, 11); road_head('road_head_b', -3, -5, 17); road_head('road_head_c', 7, -2, 23)
if __name__ == '__main__':
    for k in sys.argv[1].split(','): t0 = time.time(); globals()[k](); print(k, round(time.time() - t0, 1), 's', flush=True)
