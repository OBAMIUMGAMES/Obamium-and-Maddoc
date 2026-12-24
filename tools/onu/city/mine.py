"""The Great Mine: a round shaft, one gallery winding down its wall, lit doors, a lift. -> p/mine_*.npz, shade_mine.npz, plan_mine.json"""
import json, math, random, sys, time
import numpy as np
from scipy import ndimage as ndi
from po_form import Grid, Out, noise, smooth, smin, smax, F, mesh, corner_normals
from pk import Kit
import onu_town as T
A = T.A; TAU = 2 * math.pi; t0 = time.time()
R0, R1, PT, N, A0 = 15.0, 21.8, 11.0, 4, math.radians(135); DEEP = -PT * N; CAGE = math.radians(292)          # shaft, back wall, how far down a turn, turns, where it starts
fz = lambda a, k=0: -PT * (a / TAU + k)                                       # the floor at angle a past the start
P_ = lambda a, r: (r * math.cos(A0 + a), r * math.sin(A0 + a))
CRYPTFALL, RIM = .36, math.radians(240)                                    # how steeply the crypt's way leaves the gallery; where the rim begins to run on over the first turn (Dreadnought's shoulder spikes, 5.2 m, go under it)
ADITS = [(math.radians(60), 1), (math.radians(200), 2), (math.radians(150), 0)]
def doors():
    """Where the miners' doors are: the angle, which of the two."""
    rn = random.Random(16); a, o = math.radians(186), []
    while a < TAU * N - .5:
        if all(abs(a - q - TAU * k) > .27 for q, k in ADITS): o.append((a, int(rn.random() < .62)))
        a += rn.uniform(.52, .74)
    return o
FACE = 1.5                                                              # how far the rock swells from the wall round a door
def sculpt():
    H = .42; g = Grid((-38, -38, DEEP - 4), (38, 38, 25), H); X, Y, Z = g.xyz(); r = np.hypot(X, Y); a = np.mod(np.arctan2(Y, X) - A0, TAU); q = -Z / PT - a / TAU
    k = np.clip(np.ceil(q - 1e-6), 0, N); h = Z + PT * (a / TAU + k); R1_ = np.where(k == N, R1 - (R1 - R0 + 1.5) * smooth(0., .85, a), R1); nr = noise(X / 5, Y / 5, Z / 7, 3); nf = noise(X / 1.6, Y / 1.6, Z / 2.6, 4)
    air = r - R0 + .5 * nr; air = np.maximum(np.maximum(air, DEEP - Z), Z - 4)
    u = (r - R0) / (R1 - R0); gal = np.maximum(np.maximum(r - R1_ + .7 * nr + .30 * nf, h - (7.7 - 1.2 * np.clip(u, 0, 1.2) ** 2 + .5 * nf)), -h); gal = np.maximum(gal, DEEP - .1 - Z); gal = np.where((k == N) & (r > R0), np.maximum(gal, np.where(a > 1.2, 9., -9.)), gal); air = smin(air, gal, .5)
    ch = (np.sqrt((X / 33.5) ** 2 + (Y / 33.5) ** 2 + ((Z + 3) / 23.) ** 2) - 1) * 24 + 1.3 * nr + .6 * nf; air = smin(air, np.maximum(ch, -Z), .3)
    d = (math.cos(A0), math.sin(A0)); s = X * d[0] + Y * d[1]; w = -X * d[1] + Y * d[0]; tun = np.maximum(np.maximum(np.hypot(w, np.maximum(Z - 3.4, 0)) - 4.3 + .4 * nf, -Z), 22 - s); air = smin(air, tun, .6)
    for aa, kk in ADITS[:2]: e = (math.cos(A0 + aa), math.sin(A0 + aa)); s = X * e[0] + Y * e[1]; w = -X * e[1] + Y * e[0]; zz = Z - fz(aa, kk); air = smin(air, np.maximum(np.maximum(np.hypot(w, np.maximum(zz - 3.4, 0)) - 2.6 + .3 * nf, -zz), np.maximum(R1 - 2 - s, s - R1 - 10)), .4)
    S = air; del air, gal, ch, tun
    kn = np.clip(np.round(q), 0, N - 1); v = -PT * (a / TAU + kn) - Z - .16 * smooth(1.35, 1.0, np.abs(r - R0 - 1.75)); S = np.maximum(S, np.minimum(np.minimum(v, 1.7 - v), r - R0 - .1 + .25 * nf)); S = np.maximum(S, DEEP - Z + .15 * nr)
    S = np.maximum(S, np.minimum(np.minimum(-Z, 1.3 + Z), np.minimum(r - R0 - .1, np.where(a > RIM, 9, -9)))).astype(F)
    aa, kk = ADITS[2]; e = (math.cos(A0 + aa), math.sin(A0 + aa)); s = X * e[0] + Y * e[1]; w = -X * e[1] + Y * e[0]; dn = CRYPTFALL * np.clip(s - R1 - .4, 0, 12); zz = Z - fz(aa) + dn          # the crypt's way goes down from the gallery's own floor
    S = np.minimum(S, np.maximum(np.maximum(np.hypot(np.maximum(np.abs(w) - 1.2, 0), np.maximum(zz - 2.3 - dn, 0)) - 1.8 + .25 * nf, -zz), np.maximum(R1 + .2 - s, s - R1 - 10))).astype(F)
    S = np.minimum(S, np.maximum(np.maximum(np.abs(w) - 2.9 - .10 * np.clip(Z + 4, 0, 5) + .5 * nf + .4 * nr, np.maximum(-zz, Z - 3)), np.maximum(R1 - .6 - s, s - R1 - 5.2 + .5 * nr))).astype(F)          # and is open to above where it leaves it: no roof of rock would clear Dreadnought there
    for ad, _ in doors():                                                   # the rock swells round each door, and the door is cut in it
        cx, cy, cz = (*P_(ad, R1), fz(ad)); sl = g.slices(((cx - 6, cy - 6, cz - .6), (cx + 6, cy + 6, cz + 6.5))); xx, yy, zz = g.ax[0][sl[0]][:, None, None], g.ax[1][sl[1]][None, :, None], g.ax[2][sl[2]][None, None, :]; ca, sa = math.cos(A0 + ad), math.sin(A0 + ad)
        ur, ut, uz = xx * ca + yy * sa - R1, -xx * sa + yy * ca, zz - cz; n_ = .16 * noise(xx / 1.4, yy / 1.4, zz / 1.8, 9)
        b = (np.sqrt((ut / 3.5) ** 2 + ((ur - .8) / (FACE + .8)) ** 2 + (np.clip(uz, 0, None) / 5.0) ** 2) - 1) * 2.0 + n_; S[sl] = np.where(uz > -.3, smax(S[sl], (-b).astype(F), .7), S[sl]).astype(F)
        hole = np.maximum(np.maximum(np.where(uz < 1.85, np.abs(ut), np.hypot(ut, uz - 1.85)) - 1.02, ur + FACE - .75), -uz + .02); S[sl] = np.minimum(S[sl], hole).astype(F)
    spk = np.random.default_rng(4); roof = np.where(S < 0, Z, -99).max(2)
    for _ in range(420):
        x, y = spk.uniform(-31, 31, 2); i, j = int((x - g.lo[0]) / H), int((y - g.lo[1]) / H); z = roof[i, j]
        if z < 8 or (abs(-x * math.sin(A0 + CAGE) + y * math.cos(A0 + CAGE)) < 5 and x * math.cos(A0 + CAGE) + y * math.sin(A0 + CAGE) > 7): continue
        ln = min(z - 7, spk.gamma(2, 1.5) + .8); rr = .2 + .09 * ln; sl = g.slices(((x - 3, y - 3, z - ln - 1), (x + 3, y + 3, z + 2))); xx, yy, zz = g.ax[0][sl[0]][:, None, None], g.ax[1][sl[1]][None, :, None], g.ax[2][sl[2]][None, None, :]; t = np.clip((z + 1 - zz) / (ln + 1), 0, 1); S[sl] = smax(S[sl], (-(np.maximum(np.hypot(xx - x, yy - y) - rr * (1 - t) ** .85 - .04, z - ln - zz)) * .85).astype(F), .5)
    np.savez('shade_mine.npz', S=(-S[::2, ::2, ::2]).astype(np.float16), lo=g.lo, h=H * 2); D = -S
    v, f = mesh(g, D, 150000, keep=.02, agg=4); v = np.array(v); f = f[:, ::-1]
    r_ = np.hypot(v[:, 0], v[:, 1]); a_ = np.mod(np.arctan2(v[:, 1], v[:, 0]) - A0, TAU); k_ = np.clip(np.round(-v[:, 2] / PT - a_ / TAU), 0, N - 1); ln = -PT * (a_ / TAU + k_); up_ = (g.at(D, v + [0, 0, .7]) > .1) & (g.at(D, v - [0, 0, .7]) < -.1)          # the gallery's floor lies true, so that the rails do
    w_ = smooth(.8, .5, np.abs(v[:, 2] - ln)) * smooth(R0 + .25, R0 + .55, r_) * smooth(R1 - .6, R1 - 1.6, r_) * up_; v[:, 2] += (ln - .03 - v[:, 2]) * w_; e_ = (np.abs(r_ - R0) < .42) & (np.abs(v[:, 2] - ln) < .42) & (ln > DEEP + 1); rb = R0 + .16 + .10 * np.sin(a_ * 23 + k_) + .07 * np.sin(a_ * 41); v[e_, 2] = ln[e_] - .05 - .10 * smooth(R0 + .2, R0 - .2, r_[e_]); v[e_, :2] *= (1 + .75 * (rb[e_] / r_[e_] - 1))[:, None]          # and its lip a line, gently worn
    e_ = (np.abs(r_ - R0) < .42) & (np.abs(v[:, 2]) < .42); v[e_, 2] = -.02 - .10 * smooth(R0 + .2, R0 - .2, r_[e_]); v[e_, :2] *= (1 + .75 * (rb[e_] / r_[e_] - 1))[:, None]
    c = v[f].mean(1); n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if np.median(g.at(D, c[::53] + n[::53] / np.maximum(np.linalg.norm(n[::53], axis=1, keepdims=True), 1e-9) * H) - g.at(D, c[::53])) < 0: f = f[:, ::-1]
    lo, hi = np.array(g.lo) + 1.2, np.array(g.lo) + H * (np.array(g.n) - 1) - 1.2; f = f[~((v[f] < lo) | (v[f] > hi)).any((1, 2))]; e = P_(ADITS[2][0], 1); c = v[f].mean(1); s_ = c[:, 0] * e[0] + c[:, 1] * e[1]; w = -c[:, 0] * e[1] + c[:, 1] * e[0]; f = f[~((s_ > R1 + 8.3) & (np.abs(w) < 4.5) & (c[:, 2] < -.9) & (c[:, 2] > -14))]; N_ = corner_normals(v, f, 48); P = v[f]; sm_ = ndi.gaussian_filter(D, 1.1); gr = np.stack([g.at(sm_, v + np.eye(3)[i] * H * .9) - g.at(sm_, v - np.eye(3)[i] * H * .9) for i in range(3)], -1); gr /= np.maximum(np.linalg.norm(gr, axis=1, keepdims=True), 1e-9); gr = gr[f]; gr *= np.sign(np.median(np.einsum('ijk,ijk->ij', gr, N_))); N_ = N_ + (gr - N_) * smooth(.55, .80, np.einsum('ijk,ijk->ij', gr, N_))[..., None]; N_ /= np.linalg.norm(N_, axis=2, keepdims=True); q, nn = P.reshape(-1, 3), N_.reshape(-1, 3); ao = np.ones(len(q))
    for rr in (.7, 1.6, 3.4, 6.): ao *= 1 - .34 * np.clip(1 - np.clip(g.at(D, q + nn * rr), 0, None) / rr, 0, 1)
    rr_ = np.hypot(q[:, 0], q[:, 1]); a_ = np.mod(np.arctan2(q[:, 1], q[:, 0]) - A0, TAU); k_ = np.clip(np.round(-q[:, 2] / PT - a_ / TAU), 0, N - 1); hh = np.abs(q[:, 2] + PT * (a_ / TAU + k_)); on = smooth(.75, .35, hh) * smooth(R0 - .1, R0 + .5, rr_) * smooth(R1 + 9, R1 + 8, rr_) * smooth(.3, .6, nn[:, 2]); flat = np.maximum(on, smooth(.62, .85, nn[:, 2]) * smooth(35, 33, rr_)); b = .5 + .5 * noise(q[:, 0] / 7, q[:, 1] / 7, q[:, 2] / 7, 81); rock = A(1.22, 1.0, .82) * (.78 + .34 * b)[:, None]; band = smooth(.55, .8, np.abs(noise(q[:, 0] / 30, q[:, 1] / 30, q[:, 2] / 2.4, 88))); rock = rock * (1 - .22 * band)[:, None]; earth = A(1.15, 1.08, .98) * (.82 + .26 * b)[:, None]
    col = (rock + (earth - rock) * flat[:, None]) * (.32 + .68 * ao)[:, None]; col = col.reshape(-1, 3, 3); cz = np.floor((P.mean(1)[:, 2] - g.lo[2]) / 26).astype(int)
    for i in range(cz.max() + 1):
        m = cz == i; o = Out(); w3 = flat.reshape(-1, 3)[m]; o.add('onu_land2', P[m], N_[m], col[m], np.stack([w3, w3 * 0], -1)); o.save(f'mine_{i}')
    print('sculpted', round(time.time() - t0, 1), 's')
def door(v):
    """What is set in the opening: a stone arch, its leaf, a little window bored beside it (local: y = 0 is the rock's face, -y the gallery)."""
    o = Out(); w, sp = .85, 1.85; s_ = (-1, 1)[v]; wx, wz, wy = s_ * 1.95, 2.35, .36; tn = math.radians(24) * s_
    def f(X, Y, Z):
        X, Y, Z = np.broadcast_arrays(X, Y, Z); q = np.where(Z < sp, np.abs(X), np.hypot(X, Z - sp)); an = np.arctan2(Z - sp, X); st = np.where(Z < sp, np.floor(Z / .52) + 20 * (X > 0), np.floor(an / .42) + 7); jo = np.where(Z < sp, np.abs((Z / .52) % 1 - .5) * .52, np.abs((an / .42) % 1 - .5) * .42 * 1.05); wob = .05 * np.sin(st * 2.4 + v); fr = np.maximum(np.maximum(w - q, q - 1.30 - wob), np.maximum(-.34 - .5 * wob - Y, Y - .72)); fr = smax(fr, -np.maximum(jo - .018, np.abs(Y + .34) - .05), .03)
        sill = np.maximum(np.maximum(np.abs(X) - 1.35, np.abs(Y - .02) - .52), Z - .10); d = smin(fr, sill, .05)
        e, n = X * math.cos(tn) - (Y - wy) * -math.sin(tn), (Y - wy) * math.cos(tn) - X * 0; c = np.hypot((X - wx) * math.cos(tn), Z - wz); yy = Y - wy + (X - wx) * -math.sin(tn) * -1; rim = np.maximum(np.maximum(.30 - c, c - .47 - .34 * np.clip(yy + .16, 0, 1)), np.maximum(-.24 - yy, yy - .75)); return np.minimum(d, rim)
    T.sdf(o, 'onu_slab', (-2.75, -.95, -.35), (2.75, 1.2, 3.6), .045, f, 3200, T.tint(T.STONE * 1.05, .12, 1.1, .3), 38, .012, 7 + v, clip=-.3); k = Kit(70 + v)
    th = np.linspace(0, math.pi, 13); ar = [(-w - .02, .04), (w + .02, .04)] + [((w + .02) * math.cos(t), sp + (w + .02) * math.sin(t)) for t in th]; na = len(ar)
    from onu_huts import DOOR; md = [(q[0] * .56, .9 + (q[1] - .9) * .56) for q in ar]; at = lambda q: (q[0], .42, q[1])
    for i in range(na):
        j = (i + 1) % na
        for t_, c_ in ((((0, .9), md[i], md[j]), (0, 1, 1)), ((md[i], ar[i], ar[j]), (1, 2, 2)), ((md[i], ar[j], md[j]), (1, 2, 1))): k.put('onu_glow', A(*map(at, t_)), [(0, 1, 2)], None, A(*[DOOR[x_] for x_ in c_]), 60)
    q = np.linspace(0, TAU, 17)[:-1]; c = A(wx, wy - .06 , wz); e = A(math.cos(tn), -math.sin(tn) * -1, 0); V = np.r_[[c], c + .33 * (np.cos(q)[:, None] * e + np.sin(q)[:, None] * A(0, 0, 1.))]; k.put('onu_glow', V, [(0, 1 + i, 1 + (i + 1) % 16) for i in range(16)], None, A(1.0, .55, .18), 60)
    for z_ in (0, 1): u = (A(0, 0, 1.) if z_ else e) * .32; k.tube('onu_iron', [c - u + A(0, -.05, 0), c + u + A(0, -.05, 0)], .022, 5, A(.3, .24, .2))
    k.done('_d', floor=None, h=.05); d = np.load('p/_d.npz')
    for m_ in {x.split('|')[0] for x in d.files}: o.add(m_, d[m_ + '|p'], d[m_ + '|n'], d[m_ + '|c'], d[m_ + '|u'] if m_ + '|u' in d.files else None)
    n_ = 'minedoor' + 'ab'[v]; o.save(n_); T.lights(n_, [[wx + s_ * .3, -.8, wz, .75, 'eye'], [0, -1.1, 1.3, .8, 'eye']])
W_, HC = 2.45, 7.3                                                         # the lift's cage: half as wide as it is inside, how high (Dreadnought's horns reach 6 m)
CR = R0 - W_ - .22                                                         # where it hangs: its sill at the galleries' edge
def cage():
    """The lift's yellow cage: a frame of bars, a plank floor, a lightstone under its roof; open to the galleries."""
    k = Kit(80); Y_ = A(1.0, .62, .12); w, H = W_, HC
    for x in (-w, w):
        for y in (-w, w): k.block('onu_iron', (x, y, H / 2), (.12, .12, H / 2), 0, Y_, .02)
    for z in (.06, 1.2, 3.7, H):
        for s in (-1, 1):
            if s < 0 or z in (.06, H): k.block('onu_iron', (0, s * w, z), (w, .09, .09), 0, Y_ * .9, .02)
            k.block('onu_iron', (s * w, 0, z), (.09, w, .09), 0, Y_ * .9, .02)
    for i in range(10): k.beam((-w, -w + .245 + i * .49, .10), (w, -w + .245 + i * .49, .10), .46, .09, tone=k.rng.uniform(.7, .95))
    for s in (-1, 1):
        for a, b in ((1.2, 3.7), (3.7, H)): k.tube('onu_iron', A((s * w, -w, a), (s * w, w, b)), .045, 6, Y_ * .8); k.tube('onu_iron', A((s * w, w, a), (s * w, -w, b)), .045, 6, Y_ * .8)
        k.tube('onu_iron', A((s * w, s * w, H), (0, 0, H + 1.3)), .07, 6, Y_ * .8); k.tube('onu_iron', A((s * w, -s * w, H), (0, 0, H + 1.3)), .07, 6, Y_ * .8)
        for q in range(5): k.tube('onu_iron', A((s * w, -w + (q + .5) * w * .4, .1), (s * w, -w + (q + .5) * w * .4, 1.2)), .035, 5, Y_ * .8)
    for q in range(5): k.tube('onu_iron', A((-w + (q + .5) * w * .4, -w, .1), (-w + (q + .5) * w * .4, -w, 1.2)), .035, 5, Y_ * .8)
    k.lathe('onu_iron', [(.02, H + 1.18), (.16, H + 1.22), (.18, H + 1.36), (.10, H + 1.46), (.02, H + 1.48)], n=10, col=Y_ * .7); k.tube('onu_iron', A((0, 0, H + 1.3), (0, 0, H - .15)), .035, 5, Y_ * .5); T.hung(k, (0, 0, H - 1.15), .20, .85); k.done('cage'); T.lights('cage', [[0, 0, 4.6, 1.1, 'stone']])
    k = Kit(83); k.tube('po_rope', A((0, 0, 0), (0, 0, 1)), .075, 7, A(.8, .66, .5), cap=False); k.done('liftrope', floor=None, h=.2)
def works():
    """The timber head over the shaft, its rope, the landings, the fence along the edge, the carts' road."""
    k = Kit(81); c, s = math.cos(A0 + CAGE), math.sin(A0 + CAGE); W = lambda r, t, z: (r * c - t * s, r * s + t * c, z); rn = np.random.default_rng(3); top = 11.0; wr = CR + 1.12
    for t in (-3.3, 3.3):
        k.log(W(16.4, t, -.4), W(15.8, t * .78, top), .30, .25); k.log(W(24.6, t, -.4), W(16.4, t * .78, top - .7), .27, .21); k.log(W(16.3, t * .96, 6.0), W(20.2, t * .9, 6.2), .16, .16); k.log(W(24.6, t * .78, top), W(9.6, t * .78, top), .27, .24); k.lash(W(15.9, t * .78, top - .1), (0, 0, 1), .33); k.log(W(24.4, t * .78, top), W(24.0, t, 0), .22, .22); k.log(W(15.9, t * .78, top - 3.4), W(11.4, t * .78, top - .1), .19, .17)
    for r in (15.9, 10.4, 21.4): k.log(W(r, -3.1, top + .36), W(r, 3.1, top + .36), .21, .21)
    for r in (wr, 23.0):
        for q in np.arange(10) * TAU / 10: k.beam(W(r, 0, top + 1.7), W(r + 1.05 * math.cos(q), 0, top + 1.7 + 1.05 * math.sin(q)), .12, .12, tone=.7)
        ring = np.array([W(r + 1.12 * math.cos(q), 0, top + 1.7 + 1.12 * math.sin(q)) for q in np.linspace(0, TAU, 29)]); k.tube('onu_iron', ring, .11, 6, A(.55, .46, .40)); k.log(W(r, -2.75, top + 1.7), W(r, 2.75, top + 1.7), .14, .14)
        for t in (-2.55, 2.55): k.log(W(r - .5, t, top + .1), W(r, t, top + 1.8), .16, .14); k.log(W(r + .5, t, top + .1), W(r, t, top + 1.8), .16, .14)
    k.rope([W(wr, 0, top + 2.84), W(23.0, 0, top + 2.84)], .075, sag=.10); k.rope([W(24.0, 0, top + 2.2), W(29.7, 0, 1.6)], .075); k.log(W(30.2, -2.0, 1.25), W(30.2, 2.0, 1.25), .52, .52)          # the winch, far enough back to walk in between it and the frame
    for t in (-2.3, 2.3):
        k.log(W(29.5, t, -.2), W(30.2, t, 1.6), .17, .15); k.log(W(30.9, t, -.2), W(30.2, t, 1.6), .17, .15)
    for kk in range(4):                                                            # a sill at every turn, from the cage to the gallery
        z = fz(CAGE, kk); zz = z + .15
        for i in range(3): k.beam(W(14.93 + i * .36, -2.35, zz), W(14.93 + i * .36, 2.35, zz), .34, .12, tone=rn.uniform(.7, 1.05))
        for t in (-1.7, 0, 1.7): k.log(W(14.8, t, z - .06), W(16.0, t, z - .10), .13, .13)
        for t in (-2.75, 2.75): k.log(W(15.1, t, z - .4), W(15.1, t, z + 2.6), .13, .11); k.lash(W(15.1, t, z + 2.3), (0, 0, 1), .14)
        for t in (-2.75, 2.75): T.held(k, W(15.1, t, z + 2.66), .11, .5)
    for i in range(3): k.beam(W(14.93 + i * .36, -2.35, .06), W(14.93 + i * .36, 2.35, .06), .34, .12, tone=rn.uniform(.7, 1.05))
    gap = 2.95 / R0; last = None                                                         # posts and rope along the edge
    for i, a in enumerate(np.arange(.10, TAU * N - .1, 3.0 / R0)):
        z = fz(a); m = a % TAU; r = R0 + .42; p = (*P_(a, r), z); near = abs(m - CAGE) < gap
        if near: last = None; continue
        k.log((p[0], p[1], z - .3), (p[0] + rn.uniform(-.05, .05), p[1] + rn.uniform(-.05, .05), z + 1.2), .085, .07, tone=rn.uniform(.7, 1.))
        if last is not None: [k.rope([(*last[:2], last[2] + h), (*p[:2], z + h)], .028, sag=.12, m=4) for h in (.62, 1.08)]
        last = p
    last = None
    for a in np.arange(RIM + .05, TAU - .12, 3.0 / R0):                            # round the open mouth above
        if abs(a - CAGE) < .27: last = None; continue
        p = (*P_(a, R0 + .5), 0.); k.log((*p[:2], -.3), (*p[:2], 1.2), .09, .07)
        if last is not None: [k.rope([(*last[:2], h), (*p[:2], h)], .028, sag=.12, m=4) for h in (.62, 1.08)]
        last = p
    rr = R0 + 1.95; aa = np.arange(.32, TAU * N - .5, .055)                                   # the rails wind down with it, on their own level bed
    V = np.array([(*P_(a, rr + u), fz(a) + h) for a in np.r_[aa[0] - .05, aa, aa[-1] + .05] for u, h in ((-1.45, -.40), (-1.12, .06), (1.12, .06), (1.45, -.40))]); n_ = len(V) // 4; f = [q for i in range(n_ - 1) for j in range(3) for q in ((4 * i + j, 4 * i + j + 5, 4 * i + j + 4), (4 * i + j, 4 * i + j + 1, 4 * i + j + 5))] + [(0, 2, 1), (0, 3, 2), (4 * n_ - 4, 4 * n_ - 3, 4 * n_ - 2), (4 * n_ - 4, 4 * n_ - 2, 4 * n_ - 1)]
    k.put('onu_earthp', V, f, None, A(1.10, 1.02, .92), 30)
    for s_ in (-.55, .55): k.tube('onu_iron', np.array([(*P_(a, rr + s_), fz(a) + .215) for a in aa]), .048, 5, A(.62, .50, .42))
    for a in np.arange(.32, TAU * N - .5, 1.05 / rr): k.beam((*P_(a, rr - .95), fz(a) + .09), (*P_(a, rr + .95), fz(a) + .09), .26, .17, tone=rn.uniform(.5, .75))
    hd = [W(r, t, z) for t in (-2.55, 2.55) for r, z in ((15.9, 7.6), (10.4, 9.6), (23.4, 8.2))]
    for p in hd: k.rope([p, A(*p) - [0, 0, .5]], .02, m=3); T.hung(k, A(*p) - [0, 0, 1.22], .15, .62)
    k.done('mineworks', floor=None, h=.14); T.lights('mineworks', [[p[0], p[1], p[2] - 1.3, .95, 'stone'] for p in hd] + [[*W(15.1, t, fz(CAGE, q) + 2.9), .5, 'stone'] for q in range(4) for t in (-2.75, 2.75)])
def seam():
    k = Kit(82); rn = np.random.default_rng(5)
    for i in range(17): q, r = rn.uniform(0, TAU), 3.6 * rn.random() ** .7; h = rn.uniform(1.2, 2.4) * (1.9 - r * .33); T.crystal(k, (r * math.cos(q), r * math.sin(q), -.2), .17 * h, h, (math.cos(q) * r * .13, math.sin(q) * r * .13))
    for i in range(22): q, r = rn.uniform(0, TAU), rn.uniform(3.4, 5.2); z = rn.uniform(.25, .7); T.stone(k, (r * math.cos(q), r * math.sin(q), z * .3), z * 1.1, T.STONE * rn.uniform(.6, .95))
    k.done('seam'); T.lights('seam', [[0, 0, 5.2, 4.0, 'stone']])
def place():
    rn = random.Random(6); put = []; add = lambda n, a, r, z, turn=0., k=1.: put.append([n, *[round(v, 3) for v in P_(a, r)], round(z, 3), round(turn, 4), k]); inn = lambda a: math.atan2(-math.cos(A0 + a), math.sin(A0 + a))          # (looking to the shaft)
    for i in range(3): put.append([f'mine_{i}', 0, 0, 0, 0, 1])
    for n in ('mineworks',): put.append([n, 0, 0, 0, 0, 1])
    put.append(['seam', 0, 0, DEEP, 0, 1]); add('cage', CAGE, CR, fz(CAGE, 0) + .06, A0 + CAGE - math.pi / 2); add('liftrope', CAGE, CR, fz(CAGE, 0) + HC + 1.5, 0.)
    for i, (a, v) in enumerate(doors()):
        add('minedoor' + 'ab'[v], a, R1 - FACE + .02, fz(a) + .02, inn(a)); b = a + .235
        if all(abs(b - q - TAU * k) > .2 for q, k in ADITS): add(rn.choice(('candles', 'pots', 'crates')), b, R1 - 1.0, fz(b), rn.uniform(0, 6), .85)
        if i % 2 == 0: b = a - .235; add('lamp', b, R1 - .9, fz(b), inn(b))
    for a, k in ADITS: x = a + TAU * k; add('cluster1', a, R1 + 6.5, fz(x) - .02, rn.uniform(0, 6), 1.5); add('lamp', a + .095, R1 - .7, fz(x), inn(a)); add('cluster0', a - .06, R1 + 3.0, fz(x), 1, 1.)
    for a in (.55, 1.9, 6.9, 9.4, 13.6, 16.4, 20.0, 23.4): add('cart', a, R0 + 1.95, fz(a) + .26, A0 + a)
    for i, t in enumerate((250, 270, 318, 338)): add('lamp', math.radians(t), 26 + i % 2 * 2, 0, inn(math.radians(t)))
    for n, t, r, tr in (('po:tripod', 236, 27, .4), ('po:barrow', 262, 28.5, 2.), ('po:sledge', 326, 26, 1.), ('po:tools_yard', 346, 28, 2.6), ('crates', 345, 23.8, 1), ('cluster2', 240, 30.5, 0), ('cluster0', 300, 30.8, 1), ('cluster1', 30, 27.5, 1), ('cluster2', 95, 28.5, 1), ('lamp', 14, 24, 0), ('lamp', 70, 25.5, 0), ('lamp', 130, 26, 0), ('lamp', 190, 26, 0), ('hearth', 110, 25.4, 0), ('cluster0', 165, 28.5, 0), ('lamp', 6.5, 35, 0), ('lamp', 353, 33, 0)): add(n.split(':')[-1], math.radians(t), r, 0, tr)
    for i in range(9): t = i * TAU / 9 + .3; abs(t - CAGE) > .35 and add(f'cluster{i % 3}', t, R0 - 1.7, DEEP, i, 1.2)
    json.dump(dict(put=put), open('plan_mine.json', 'w')); print(len(put), 'pieces')
if __name__ == '__main__':
    w = sys.argv[1:] or ['sculpt', 'props', 'place']
    if 'sculpt' in w: sculpt()
    if 'props' in w: door(0); door(1); cage(); works(); seam()
    if 'place' in w: place()
