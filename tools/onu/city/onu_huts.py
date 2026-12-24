"""The earth houses: smooth domes grown into one another, round windows, a stone door leaf; the ribbed towers; Whenua's hall. python3 onu_huts.py kind,kind"""
import os, sys, math, json, time
import numpy as np
from po_form import Grid, Out, noise, smooth, smin, smax, F
from pk import Kit
AMBER, GLOW = np.array([1.0, .74, .30]), np.array([1.0, .52, .16])
DOOR = AMBER * 1.15, (AMBER + GLOW) * .525, GLOW * .95                    # a doorway is as bright as a window (the owner)
def az(a): a = math.radians(a); return np.array([math.sin(a), -math.cos(a), 0.])               # 0: the front (-y), 90: to the east
def dome(X, Y, Z, x, y, r, h, sq=1.0, rib=0):
    a = np.arctan2(Y - y, X - x); k = 1 + rib * .055 * np.abs(np.cos(a * rib / 2)) if rib else 1; q = np.sqrt(((X - x) / (r * k)) ** 2 + ((Y - y) / (r * sq * k)) ** 2 + (np.clip(Z, -.5, None) / h) ** 2); return (q - 1) * min(r, h) * .92
BARS = []
def box_(o, mat, c, u, v, w, col):          # (u: the way the grain runs)
    """A bar: its middle, its three half sides."""
    P, N, U = [], [], []; gr = np.asarray(u) / np.linalg.norm(u); k0 = float(c[0] * 1.7 + c[1] * 2.3)
    for a, b, n in ((u, v, w), (v, w, u), (w, u, v)):
        for s_ in (-1, 1):
            q = [c + n * s_ + a * i + b * j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q = q if s_ > 0 else q[::-1]; nn = np.cross(q[1] - q[0], q[2] - q[0]); q = q if nn @ (n * s_) > 0 else q[::-1]; P += [q[0], q[1], q[2], q[0], q[2], q[3]]; N += [n * s_ / np.linalg.norm(n)] * 6; sd = np.cross(gr, n); sd = sd / max(np.linalg.norm(sd), 1e-9); sd = sd if np.linalg.norm(np.cross(gr, n)) > 1e-6 * np.linalg.norm(n) else v / np.linalg.norm(v); U += [[(p - c) @ sd / 1.1 + k0, (p - c) @ gr / 1.1 + k0] for p in P[-6:]]
    o.add(mat, np.array(P), np.array(N), np.tile(np.asarray(col, float), (len(P), 1)), np.array(U) if mat == 'po_wood' else None)
class House:
    def __init__(s, name, lo, hi, h=.09, tone=(1., 1., 1.), target=5200, skirt=.55):
        s.name, s.g, s.o, s.tone, s.target = name, Grid(lo, hi, h), Out(), np.array(tone), target; s.X, s.Y, s.Z = s.g.xyz(); s.D = s.g.full(); s.domes = []; s.lights = []; s.cuts = []; s.skirt = skirt; s.eyes = []; s.hollow = None
    def add(s, x, y, r, h, sq=1.0, k=.7, rib=0): s.D = smin(s.D, dome(s.X, s.Y, s.Z, x, y, r, h, sq, rib).astype(F), k); s.domes.append((x, y, r, h, sq))
    def hit(s, i, a, z):
        """Where the ray from dome i's axis at height z going to `a` leaves the house; the way out there."""
        x, y, r, h, sq = s.domes[i]; d = az(a); t = np.linspace(0, r * 2.2, 400); p = np.array([x, y, z]) + t[:, None] * d; v = s.g.at(s.D, p); k = np.flatnonzero(v > 0); p = p[k[0]] if len(k) else p[-1]
        e = .15; n = np.array([s.g.at(s.D, [p + u])[0] - s.g.at(s.D, [p - u])[0] for u in np.eye(3) * e]); return p, n / np.linalg.norm(n)
    def rough(s, seed): s.D = (s.D + .055 * noise(s.X / 1.5, s.Y / 1.5, s.Z / 1.1, seed) + .02 * noise(s.X / .5, s.Y / .5, s.Z / .5, seed + 1)).astype(F); s.D = smin(s.D, (s.Z + .04 + .03 * noise(s.X, s.Y, s.Z * 0, seed + 2) + .8 * np.clip(s.D - .12, 0, 2)).astype(F), s.skirt) if s.skirt else s.D
    def window(s, i, a, z, r, deep=.42):
        p, n = s.hit(i, a, z); n = n * [1, 1, .55]; n /= np.linalg.norm(n); s.eyes.append((p, n, r, deep))
    def door(s, i, a, w=1.45, h=2.35, leaf='stone', deep=.75):
        p, n = s.hit(i, a, 1.1); n = az(a); p = np.array([p[0], p[1], 0.]) - n * .10; s.cuts.append((p, n, w, h, leaf, deep))
    def finish(s, floor=0.0, vents=()):
        X, Y, Z, g, o = s.X, s.Y, s.Z, s.g, s.o
        if s.hollow: th, ids = s.hollow; I = g.full(); [None for _ in ()]; E_ = [dome(X, Y, Z, x, y, r, h, sq).astype(F) for x, y, r, h, sq in [s.domes[i] for i in ids]]; I = E_[0]; I = smin(I, E_[1], 2.2); I = smin(I, E_[2], 1.6); s.D = smax(s.D, -np.maximum(I + th + .30, .02 - Z), .12).astype(F)
        for x, y, z, r, h in vents: t = np.hypot(X - x, Y - y); s.D = smin(s.D, np.maximum(np.maximum(t - r * (1 + .25 * smooth(h * .6, h, Z - z)), Z - z - h), z - .8 - Z).astype(F), .25); s.D = smax(s.D, -np.maximum(t - r * .62, z + h * .4 - Z).astype(F), .05)
        for p, n, r, deep in s.eyes:
            u, v, w = X - p[0], Y - p[1], Z - p[2]; d = u * n[0] + v * n[1] + w * n[2]; q = np.sqrt(np.maximum(u * u + v * v + w * w - d * d, 0)); s.D = smin(s.D, (np.hypot(q - r - .10, d + .02) - .15).astype(F), .10); s.D = smax(s.D, -np.maximum(q - r + .10 * np.clip(-d, 0, 1), -d - deep).astype(F), .05)
            m = 20; b = 2 * np.pi * np.arange(m) / m; e = np.cross(n, [0, 0, 1.]); e /= np.linalg.norm(e); f = np.cross(e, n); c = p - n * (deep - .10); R = np.array([c + (r + .1) * (math.cos(t) * e + math.sin(t) * f) for t in b]); T, K = [], []
            for j in range(m):
                a0, a1 = R[j], R[(j + 1) % m]; tri = [c, a0, a1]; tri = tri if np.cross(a0 - c, a1 - c) @ n > 0 else [c, a1, a0]; T += tri; K += [AMBER * 1.15, GLOW * .95, GLOW * .95]
            o.add('onu_glow', T, np.tile(n, (len(T), 1)), np.array(K)); s.lights.append([*(p + n * .9), .55 + r * .5, 'eye'])
            if r > .4:
                c2 = p - n * (deep * .62); t0 = .35 + 7 * abs(p[0] + p[1]) % .7
                for w_ in ((t0, t0 + math.pi / 2) if r > .6 else (t0,)): d_ = math.cos(w_) * e + math.sin(w_) * f; q_ = np.cross(n, d_); BARS.append((o, c2, d_ * (r + .06), q_ * (.045 + .02 * r), n * .05))
        for p, n, w, h, leaf, deep in s.cuts:
            e = np.array([-n[1], n[0], 0.]); d = (X - p[0]) * n[0] + (Y - p[1]) * n[1]; t = (X - p[0]) * e[0] + (Y - p[1]) * e[1]; sp = h - w / 2; arch = np.where(Z < sp, np.abs(t) - w / 2, np.hypot(t, Z - sp) - w / 2)
            hood = np.maximum(np.abs(arch - .20) - .17 - .05 * smooth(0, h, Z), np.maximum(d - .34 - .14 * smooth(sp - .2, h + .3, Z), -d - 1.4)); s.D = smin(s.D, hood.astype(F), .16); s.D = smax(s.D, -np.maximum(np.maximum(arch, -d - deep), .03 - Z).astype(F), .05)
        for o_, c, u, v, w in BARS: box_(o_, 'onu_clay', c, u, v, w, s.tone * .62)
        BARS.clear()
        nz = lambda q, k, sd: noise(q[:, 0] / k, q[:, 1] / k, q[:, 2] / k, sd)
        def tone(q, n):
            c = s.tone * (.96 + .09 * nz(q, 1.9, 11) + .04 * nz(q, .6, 12))[:, None]; c = c * (1 - .34 * smooth(.9, .0, q[:, 2] - floor))[:, None]; hi = smooth(.55, 1, n[:, 2]) * .10; return c * (1 + hi)[:, None]
        def lips(q, n, c):
            d = np.full(len(q), 9.)
            for p, nn, r, deep in s.eyes: u = q - p; k = u @ nn; d = np.minimum(d, np.hypot(np.sqrt(np.maximum((u * u).sum(1) - k * k, 0)) - r - .08, k * .6))
            for p, nn, w, h, leaf, deep in s.cuts:
                e = np.array([-nn[1], nn[0], 0.]); u = q - p; k = u @ nn; t = u @ e; sp = h - w / 2; a = np.where(q[:, 2] < sp, np.abs(t) - w / 2, np.hypot(t, q[:, 2] - sp) - w / 2); d = np.minimum(d, np.hypot(a - .18, np.maximum(0, -k - .3) + np.maximum(0, k - .7)))
            return c * (1 + .45 * smooth(.26, .16, d))[:, None]
        o.surface('onu_clay', g, s.D, s.target, tone, 46, floor, paint=lips, clip_z=-.25)
        for p, n, w, h, leaf, deep in s.cuts: s.leaf(p, n, w, h, deep, 'open')          # every doorway stands open, lit from within
        o.save(s.name); json.dump(dict(lights=s.lights, domes=s.domes, doors=[[*map(float, p), *map(float, n), w] for p, n, w, *_ in s.cuts]), open(f'p/{s.name}.json', 'w'))
    def leaf(s, p, n, w, h, deep, kind):
        """The door leaf: a slab with a round head and a keyhole, as before the Cavern of Light; or a curtain of light where it stands open."""
        e = np.array([-n[1], n[0], 0.]); w, h = w - .10, h - .07; m = 12; pr = [(-w / 2, .02), (w / 2, .02)] + [(w / 2 * math.cos(t), h - w / 2 + w / 2 * math.sin(t)) for t in np.linspace(0, math.pi, m)]; at = lambda q, d: p + e * q[0] + n * d + [0, 0, q[1]]
        if kind == 'none': return
        if kind == 'open':
            c = (0, h * .34); T, K = [], []; C0, C1, C2 = DOOR; md = [(q[0] * .56, c[1] + (q[1] - c[1]) * .56) for q in pr]; f_ = -deep + .05
            for a, b, a1, b1 in zip(pr, pr[1:] + pr[:1], md, md[1:] + md[:1]):          # a fire's light within: bright low down in the middle, dying away toward the frame
                for t_, k_ in (((c, a1, b1), (C0, C1, C1)), ((a1, a, b), (C1, C2, C2)), ((a1, b, b1), (C1, C2, C1))):
                    t_ = [at(q, f_) for q in t_]; fl = np.cross(t_[1] - t_[0], t_[2] - t_[0]) @ n < 0; o_ = (0, 2, 1) if fl else (0, 1, 2); T += [t_[i] for i in o_]; K += [k_[i] for i in o_]
            s.o.add('onu_glow', T, np.tile(n, (len(T), 1)), np.array(K)); s.lights.append([*(p + n * 1.2 + [0, 0, .9]), .9, 'eye']); return
        d0, d1 = -deep + .05, -deep + .34; T, N, C = [], [], []; col = np.array([.80, .74, .68])
        q = [(x * .93, y if i > 1 else y) for i, (x, y) in enumerate(pr)]; c = (0, h * .5)
        def tri(a, b, c_, nn, k):
            if np.cross(b - a, c_ - a) @ nn < 0: b, c_ = c_, b
            T.extend([a, b, c_]); N.extend([nn] * 3); C.extend([col * k] * 3)
        for (a, b), (a2, b2) in zip(zip(q, q[1:] + q[:1]), zip(pr, pr[1:] + pr[:1])): tri(at(c, d1), at(a, d1), at(b, d1), n, .85); mid = np.array([(a2[0] + b2[0]) / 2, 0, 0]); nn = n * .7 + e * np.sign(mid[0]) * .5 + np.array([0, 0, .5 if a2[1] > h * .5 else 0]); nn = nn / np.linalg.norm(nn); tri(at(a, d1), at(a2, d1 - .10), at(b2, d1 - .10), nn, .72); tri(at(a, d1), at(b2, d1 - .10), at(b, d1), nn, .72)
        s.o.add('onu_slab', T, N, np.array(C)); kh = h * .52; K = [(0.075 * math.cos(t), kh + .13 + .075 * math.sin(t)) for t in np.linspace(-.9, math.pi + .9, 9)] + [(-.085, kh - .16), (.085, kh - .16)]; K = K[-1:] + K[:-1]; V = []
        for a, b in zip(K, K[1:] + K[:1]): t = [at((0, kh), d1 + .012), at(a, d1 + .012), at(b, d1 + .012)]; V += t if np.cross(t[1] - t[0], t[2] - t[0]) @ n > 0 else [t[0], t[2], t[1]]
        s.o.add('onu_glow', V, np.tile(n, (len(V), 1)), np.tile(GLOW * .75, (len(V), 1)))
def small(v=0):
    h = House('hut_small' + 'ab'[v], (-4.6, -4.8, -.5), (4.6, 4.6, 6.6), tone=[(1.02, .92, .84), (.90, .86, .84)][v]); h.add(0, 0, 3.2, 5.0, 1.08)
    if v: h.add(-2.0, 1.4, 2.2, 3.0)
    h.rough(20 + v)
    if v == 0: h.door(0, 12); h.window(0, -38, 3.0, .58); h.window(0, 62, 2.7, .66); h.window(0, 150, 3.3, .5); h.finish(vents=[(.7, .9, 4.7, .34, .8)])
    else: h.door(0, -14, leaf='open'); h.window(0, 40, 2.5, .72); h.window(1, -100, 1.7, .42); h.window(0, 128, 3.2, .5); h.finish(vents=[(-.4, .2, 4.9, .30, .7)])
def small2(v=0):
    h = House('hut_small' + 'cd'[v], (-4.9, -4.8, -.5), (4.9, 4.6, 6.6), tone=[(.98, .84, .72), (1.10, .98, .88)][v])
    if v == 0: h.add(-.4, .2, 3.1, 4.6, 1.04); h.add(1.9, -.7, 2.1, 2.9); h.rough(24); h.door(1, -8, leaf='open'); h.window(0, -40, 2.9, .60); h.window(1, 62, 1.8, .44); h.window(0, 24, 3.7, .40); h.window(0, 175, 2.8, .5); h.finish(vents=[(-.9, .7, 4.3, .30, .7)])
    else: h.add(.1, .3, 2.9, 5.2, 1.0); h.add(-1.5, -1.2, 1.9, 2.9); h.rough(26); h.door(1, -6); h.window(0, 30, 3.2, .62); h.window(1, -88, 1.7, .38); h.window(0, 100, 2.4, .46); h.window(0, -160, 3.4, .5); h.finish(vents=[(.5, .8, 4.8, .32, .8)])
def large(v=0):
    h = House('hut_large' + 'ab'[v], (-6.4, -6.2, -.5), (6.4, 6.2, 8.2), h=.10, tone=[(.94, .84, .78), (1.08, .94, .82)][v], target=6400)
    if v == 0: h.add(0, 0, 4.4, 6.1, 1.06); h.rough(30); h.door(0, -6, 1.7, 2.7); h.window(0, 34, 3.7, .78); h.window(0, 74, 2.7, .62); h.window(0, -58, 3.2, .92); h.window(0, -128, 3.4, .7); h.window(0, 160, 3.2, .6); h.finish(vents=[(-.9, 1.0, 5.7, .42, .9)])
    else: h.add(-.9, .3, 4.0, 6.0, 1.05); h.add(3.0, -1.2, 2.5, 3.3); h.rough(33); h.door(0, -22, 1.7, 2.7, 'open'); h.window(0, 22, 4.1, .62); h.window(1, 38, 1.8, .55); h.window(0, -72, 3.0, .85); h.window(0, 175, 3.3, .7); h.window(1, 110, 1.9, .42); h.finish(vents=[(-1.4, 1.2, 5.6, .40, .9), (3.3, -.8, 3.0, .22, .5)])
def trio():
    h = House('hut_trio', (-7.4, -5.6, -.5), (7.4, 6.2, 8.0), h=.10, tone=(.98, .88, .80), target=8200); h.add(.2, 1.0, 3.9, 6.4, 1.0); h.add(-3.6, -.9, 3.0, 4.1); h.add(3.7, -.6, 2.7, 3.5); h.rough(36); h.door(1, 4); h.door(2, 18, leaf='open'); h.window(0, 6, 4.6, .74); h.window(1, -62, 2.2, .6); h.window(2, 86, 2.0, .5); h.window(0, -34, 5.1, .34); h.window(0, 165, 3.6, .7); h.window(1, 40, 2.7, .36); h.finish(vents=[(-3.8, -.3, 3.8, .3, .7), (.9, 1.6, 6.1, .36, .9)])
def low():
    h = House('hut_low', (-6.6, -4.6, -.5), (6.6, 4.4, 5.0), tone=(.88, .82, .78), target=5600); h.add(-1.4, 0, 3.6, 3.7, .92); h.add(2.7, .3, 3.0, 2.9, .95); h.rough(38); h.door(0, 10, leaf='open'); h.window(0, -48, 2.0, .62); h.window(1, 18, 1.6, .56); h.window(1, 64, 1.5, .44); h.window(0, 170, 2.0, .55); h.finish(vents=[(2.7, .5, 2.7, .3, .6)])
def tower():
    """After the film's concept: a ribbed cap over arched openings, on a stump of flowstone."""
    h = House('hut_tower', (-5.4, -5.4, -.6), (5.4, 5.4, 12.6), h=.095, tone=(1.12, 1.0, .90), target=9800); X, Y, Z = h.X, h.Y, h.Z; r = np.hypot(X, Y); a = np.arctan2(Y, X)
    stump = r - (3.0 + 1.35 * np.exp(-np.clip(Z, 0, None) / .8) - .12 * smooth(0, 3, Z) + .16 * np.abs(np.sin(a * 6.5 + .5 * np.sin(Z * 1.3))) ** 1.5); h.D = np.maximum(stump * .85, Z - 3.9).astype(F)
    lip = np.hypot(np.maximum(r - 3.35, 0), (Z - 3.75) * 1.5) - .32; h.D = smin(h.D, lip.astype(F), .5); body = np.maximum(r - 2.75, np.abs(Z - 5.4) - 1.9); h.D = smin(h.D, body.astype(F), .2)
    n = 8; rib = np.abs(np.cos(a * n / 2)); cap = np.sqrt((r / (3.75 * (.90 + .14 * rib))) ** 2 + (np.clip(Z - 7.0, -9, None) / 3.1) ** 2); cap = np.maximum((cap - 1) * 3.0, 6.55 + .25 * rib - Z); h.D = smin(h.D, cap.astype(F), .14)
    legs = np.min([np.maximum(np.hypot(X - 3.05 * math.cos(t), Y - 3.05 * math.sin(t)) - .26 - .20 * smooth(5.6, 7, Z) - .16 * smooth(4.6, 3.8, Z), np.abs(Z - 5.4) - 1.8) for t in 2 * np.pi * np.arange(n) / n], 0); h.D = smin(h.D, legs.astype(F), .22)
    fin = r - np.interp(Z, [9.4, 10.0, 10.3, 10.7, 11.2, 11.6], [.9, .34, .46, .30, .22, .04]).astype(F); h.D = smin(h.D, np.maximum(np.maximum(fin * .8, Z - 11.6), 9.4 - Z).astype(F), .25); h.domes.append((0, 0, 3.6, 10., 1)); h.rough(40)
    h.door(0, 0, 1.7, 2.6)
    for k in range(n):
        t = 2 * np.pi * (k + .5) / n; d = np.array([math.cos(t), math.sin(t), 0]); e = np.array([-d[1], d[0], 0]); u = X * d[0] + Y * d[1]; w = X * e[0] + Y * e[1]; ar = np.where(Z < 5.9, np.abs(w) - .52, np.hypot(w, Z - 5.9) - .52); h.D = smax(h.D, -np.maximum(np.maximum(ar, 2.35 - u), 4.45 - Z).astype(F), .05)
        P = [(-.56, 4.4), (.56, 4.4)] + [(.56 * math.cos(q), 5.9 + .56 * math.sin(q)) for q in np.linspace(0, math.pi, 9)]; c = d * 2.4 + [0, 0, 5.3]; T, K = [], []
        for p, q in zip(P, P[1:] + P[:1]): tri = [c, d * 2.4 + e * p[0] + [0, 0, p[1]], d * 2.4 + e * q[0] + [0, 0, q[1]]]; tri = tri if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ d > 0 else [tri[0], tri[2], tri[1]]; T += tri; K += [AMBER * 1.1, GLOW * .8, GLOW * .8]
        h.o.add('onu_glow', T, np.tile(d, (len(T), 1)), np.array(K))
        if k % 2: h.lights.append([*(d * 4.0 + [0, 0, 5.2]), .8, 'eye'])
    h.finish()
def ruru(h, c, n, tall):
    """The Turaga's own Kanohi, the owner's Noble Ruru, in pale stone on the boss."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/../../landmarks/po'); import po_heads as PH; from po_form import corner_normals
    V, Fc = PH.mask('Ruru_HP', 3200); lo, hi = V.min(0), V.max(0); k = tall / (hi[1] - lo[1]); V = (V - (lo + hi) / 2) * k; V[:, 2] -= np.percentile(V[:, 2], 12); up = np.array([0, 0, 1.]) - n * n[2]; up /= np.linalg.norm(up); e = np.cross(up, n); M = np.stack([e, up, n]); W = V @ M + c; T = W[Fc]; N = corner_normals(W, Fc, 34); f = np.einsum('ijk,k->ij', N, n)
    col = np.array([1.40, 1.32, 1.18]) * (.50 + .50 * np.clip(f, 0, 1))[..., None]; print('ruru', len(Fc), (V.max(0) - V.min(0)).round(2)); h.o.add('onu_slab', T.reshape(-1, 3), N.reshape(-1, 3), col.reshape(-1, 3))
def hall():
    """Whenua's: Faber's domes, one behind another, low ones before."""
    h = House('hall', (-17., -9.5, -.6), (17., 15.5, 16.4), h=.17, tone=(.92, .84, .80), target=26000, skirt=.9); h.add(-2.6, 6.0, 8.6, 14.6, .98, k=1.); h.add(5.6, 5.0, 7.8, 11.4, 1., k=.5); h.add(-10.2, 3.4, 5.4, 7.0, 1., k=.5); h.add(12.4, 2.6, 4.4, 5.6, 1., k=.5); h.add(0, -2.2, 6.5, 8.9, .92, k=.6); h.add(-6.8, -2.8, 3.6, 3.7, 1, k=.4); h.add(7.0, -2.6, 3.9, 4.1, 1, k=.4)
    h.rough(50); boss = (4, 0, 6.15, 1.45); pb, nb = h.hit(4, 0, 6.15); nb = nb * [1, 1, .35]; nb = nb / np.linalg.norm(nb); X, Y, Z = h.X, h.Y, h.Z; d_ = (X - pb[0]) * nb[0] + (Y - pb[1]) * nb[1] + (Z - pb[2]) * nb[2]; q_ = np.sqrt(np.maximum((X - pb[0]) ** 2 + (Y - pb[1]) ** 2 + (Z - pb[2]) ** 2 - d_ * d_, 0)); h.D = smin(h.D, np.maximum(q_ - 1.62, np.abs(d_ + .5) - .95).astype(F), .35); h.D = smin(h.D, (np.hypot(q_ - 1.62, d_ - .42) - .17).astype(F), .08); h.door(4, 0, 2.5, 3.9); h.door(6, 26, 1.7, 2.7); h.door(5, -30, 1.7, 2.7)
    for i, a, z, r in ((0, -26, 9.4, .7), (0, -14, 10.6, .7), (0, -44, 6.9, .5), (1, 12, 7.6, .8), (1, 26, 8.6, .55), (1, 48, 6.0, .7), (2, -30, 3.6, .8), (2, -66, 3.1, .6), (3, 30, 2.8, .7), (3, 66, 2.6, .5), (4, 58, 4.4, .55), (4, -60, 4.0, .5), (5, -72, 1.9, .45), (6, 66, 2.0, .5), (0, -100, 7.0, .8), (1, 100, 5.4, .7), (0, 180, 6.0, .9)): h.window(i, a, z, r, .6)
    ruru(h, pb + nb * .45, nb, 2.35); h.lights += [[*(pb + nb * 3.6 + [s_ * 2.2, 0, -.6]), 1.0, 'soft'] for s_ in (-1, 1)]; h.finish(vents=[(-2.2, 7.0, 14.2, .7, 1.4), (6.2, 6.0, 11.0, .55, 1.1)]); np.savez('hall_sdf.npz', D=h.D[::3, ::3, ::3].astype(np.float32), lo=np.array(h.g.lo), h=h.g.h * 3 if hasattr(h.g, 'h') else .51)
KINDS = dict(hut_smalla=lambda: small(0), hut_smallb=lambda: small(1), hut_smallc=lambda: small2(0), hut_smalld=lambda: small2(1), hut_largea=lambda: large(0), hut_largeb=lambda: large(1), hut_trio=trio, hut_low=low, hut_tower=tower, hall=hall)
if __name__ == '__main__':
    for k in (sys.argv[1].split(',') if len(sys.argv) > 1 else KINDS): t = time.time(); KINDS[k](); print(k, round(time.time() - t, 1), 's', flush=True)
