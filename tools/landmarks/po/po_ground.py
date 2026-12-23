"""One skin of ground for each level: sand, the streets' stones showing through it, sand heaped where the wind drops it. No sheet lies on another. -> piece ground"""
import json, math, numpy as np, shapely, time
from shapely.geometry import Polygon, Point, LineString, box as sbox
from po_form import *
t0 = time.time(); P = json.load(open('plan.json')); Zs = P['Z']; HOL = Polygon(P['hollow'][0]).buffer(0); SH = {k: Polygon(v['loops'][0][0]).buffer(0) for k, v in P['shelves'].items()}
U = shapely.union_all; HS = [Point(*q['at']) for q in P['houses']]; HUT = U([t for t in (Polygon(q).buffer(0) for q in P['taken']) if any(t.distance(q) < 2.5 for q in HS)]); DOOR = U([Polygon(d).buffer(.3) for d in P['doors']]); fx, fy = P['field']['c']; FO = P['field']['h'] + P['field']['tiers'] * P['field']['depth'] + .5
AX = LineString([(100, 0), (150, 0), (178, .5), (206, 3), (236, 8.5), (268, 17), (300, 27), (330, 38)]); UP = {'south': 'upper'}
def stair(s, a, b, side): f, d = np.array(s['foot']), np.array(s['d']); n = np.array([-d[1], d[0]]) * (s['w'] / 2 + side); p, q = f + d * a, f + d * b; return Polygon([p + n, q + n, q - n, p - n])
S = json.load(open('s_city.json'))['put']; BIG = ('ground', 'paving', 'drifts', 'far', 'cliffs', 'gate', 'gate_head', 'field', 'hollow', 'road', 'suva', 'quarry', 'gorge', 'qground', 'komau', 'huki_door', 'goal'); size = {}
things = {}
for n, x, y, z, a, k in S:
    if n in BIG or n.startswith(('hut_', 'stair_', 'rubble', 'word', 'sail', 'toa_', 'matanui_road', 'letter')) or y < -200: continue
    if n not in size: d = np.load(f'p/{n}.npz'); q = np.concatenate([d[m] for m in d.files if m.endswith('|p')]); size[n] = float(np.percentile(np.hypot(q[:, 0], q[:, 1]), 97))
    l = min(Zs, key=lambda l: abs(Zs[l] - z)); things.setdefault(l if abs(z) > .5 else 'floor', []).append(Point(x, y).buffer(size[n] * k + .2))
o = Out(); total = 0
def fields(X, Y, l):
    pts = shapely.points(X.ravel(), Y.ravel()); D = lambda g: shapely.distance(pts, g).reshape(X.shape) if not g.is_empty else np.full(X.shape, 99.)
    def inside(g): shapely.prepare(g); return shapely.contains(g, pts).reshape(X.shape)
    n1, n2, n3 = noise(X / 5.5, Y / 5.5, 0 * X, 201), noise(X / 2.6, Y / 2.6, 0 * X, 202), noise(X / 13, Y / 13, 0 * X, 203); lee = .5 + .5 * noise(X / 7.5, Y / 7.5, 0 * X, 205)
    w = [q for q in P['ways'] if q['level'] == l]; W = U([Polygon(q['loops'][0], q['loops'][1:]).buffer(0) for q in w]).buffer(.6); e = np.where(inside(W), -1, 1) * D(W.boundary)
    dh, dd = D(HUT), D(DOOR); bank = (.10 + .42 * smooth(.35, .8, lee)) * smooth(2.9, .1, dh)                                 # in the lee of the walls
    piles = .34 * smooth(.58, .95, .5 + .5 * noise(X / 5.2, Y / 3.9, 0 * X, 207)) * smooth(-2.2, -.2, -np.abs(e - .4))                              # small heaps along the streets' edges
    H = .05 + .05 * n1 + np.maximum(bank, piles) + .05 * smooth(-.5, 1.2, e) + .012 * np.sin(X * 2.2 + 1.6 * n1 + Y * .9) * smooth(-1, 1, e)
    blown = smooth(.30, .85, .5 + .5 * noise(X / 6.5, Y / 5.0, 0 * X, 211) + .10 * n2) * smooth(-5.5, -.5, e)                              # tongues of it over the stones
    g = smooth(.7, -1.9, e + 1.0 * n1 + .5 * n2) * (1 - .85 * blown); H += .07 * blown * smooth(1, -1, e)
    g *= 1 - smooth(.10, .34, np.maximum(bank, piles))
    return dict(D=D, inside=inside, n1=n1, n2=n2, n3=n3, lee=lee, e=e, dh=dh, dd=dd, H=H, w=g)
def skin(X, Y, Z, keep, w, tone):
    global total
    n, m = X.shape; I = np.arange(n * m).reshape(n, m); a, b, c, d = I[:-1, :-1][keep], I[1:, :-1][keep], I[1:, 1:][keep], I[:-1, 1:][keep]; z = Z.ravel(); f = np.abs(z[a] - z[c]) <= np.abs(z[b] - z[d]); T = np.r_[np.c_[a, b, c][f], np.c_[a, c, d][f], np.c_[a, b, d][~f], np.c_[b, c, d][~f]]
    return T
def add(X, Y, Z, T, w, tone):
    global total
    v = np.stack([X, Y, Z], -1).reshape(-1, 3); N = corner_normals(v, T, 80); o.add('po_ground', v[T].reshape(-1, 3), N.reshape(-1, 3), np.repeat(tone.ravel()[T].reshape(-1, 1), 3, 1), np.stack([w.ravel(), 0 * w.ravel()], -1)[T].reshape(-1, 2)); total += len(T)
def tone_(f, wall): return 1.0 - .20 * smooth(1.8, .1, f['dh']) - .16 * smooth(1.8, 0, wall)
# ---- the floor and the desert outside: fine where one walks, wide where one only looks
h = 1.0; gx, gy = np.arange(-150, 330.1, h), np.arange(-189, 189.1, h)
for g, c in ((gx, fx), (gy, fy)):
    for s in (-1, 1): g[np.abs(g - (c + s * FO)).argmin()] = c + s * FO
X, Y = np.meshgrid(gx, gy, indexing='ij'); f = fields(X, Y, 'floor'); D = f['D']; inn = f['inside'](HOL); sd = np.where(inn, -1, 1) * D(HOL.boundary); shelf = U(list(SH.values())); dsh = D(shelf); axis = D(AX); r = np.hypot(X, Y)
street = np.minimum(np.minimum(D(U([LineString(s['pts']).buffer(s['w'] / 2) for s in P['streets']])), np.maximum(axis - 9, 0)), np.maximum(r - 16, 0)); calm = smooth(2.6, 9, street) * smooth(1.5, 6, f['dh'])
foot = smooth(5, 0, -sd) * inn * (.35 + .55 * f['lee']) * smooth(0, 6, axis - 4) * .9; footsh = smooth(2.6, 0, dsh) * inn * (.08 + .45 * smooth(.3, .8, f['lee']))
Hin = f['H'] * smooth(1.5, -1.5, sd) + .20 * noise(X / 11, Y / 11, 0, 61) * calm + np.maximum(foot, footsh)
far = smooth(12, 40, sd) * smooth(4, 26, axis + np.maximum(0, 110 - X)); Hout = 2.3 * noise(X / 42, Y / 42, 0, 63) * far + .8 * noise(X / 15, Y / 9, 0, 64) * far + .5 * far + 3.6 * (.5 + .5 * noise(X / 21, Y / 21, 0, 65)) * smooth(12, 20, sd) * smooth(44, 24, sd) * (X < 104)
Hout += .5 * smooth(9, 0, sd) * f['lee'] * smooth(5, 12, axis)                                                                     # banked at the cliffs' outer foot too
blow = smooth(.45, .9, .5 + .5 * noise(X / 7, Y / 4.5, 0 * X, 221) + .10 * f['n2']); Hout += smooth(8, 6.5, axis) * (.025 + .17 * blow * smooth(1.5, 5.5, axis) + .05 * smooth(3.5, 6, axis))
Z = np.where(inn, Hin, Hout); g3 = lambda q: noise(q[0], q[1], 0, 1)
rim = np.minimum(np.minimum(X - gx[0], gx[-1] - X), np.minimum(Y - gy[0], gy[-1] - Y)); tp = smooth(3, 22, rim); Z = np.where(sd > 14, Z * tp - .4 * (1 - tp), Z)
Z = np.where(r < 15.5, np.minimum(Z, .02 + .06 * smooth(9, 13, r)), Z); Z = np.where(r < 9.3, np.interp(r, [0, 4.8, 5.6, 6.4, 7.2, 8.0, 8.8, 9.3], [-.75, -.75, -.70, -.58, -.38, -.16, -.03, .01]), Z)
cap = .03 + .20 * np.maximum(0, D(U(things['floor'])) ** 1.15); cap = np.minimum(cap, .035 + .24 * f['dd']); cap = np.minimum(cap, .0 + .2 * np.maximum(0, np.maximum(np.abs(X - fx), np.abs(Y - fy)) - FO - .7)); lowst = U([stair(s, -1.6, 1, .8) for s in P['stairs'] if s['a'] == 'floor']); cap = np.minimum(cap, .02 + .2 * D(lowst)); Z = np.minimum(Z, np.where(sd < 14, cap, 99))
SG = LineString([(201.3, 10.6), (205.7, 21.6)]); ds = D(SG); Z = np.where(ds < 14, np.minimum(Z, .02 + .16 * smooth(3.5, .3, ds) * f['lee'] + .13 * np.maximum(0, ds - 4)), Z); de = D(shapely.union_all([Point(205.5, -8.8), Point(208.0, 26.2)])); Z = np.where(de < 9, np.minimum(Z, .10 + .16 * np.maximum(0, de - 2.2)), Z)      # the name and its two stones stand clear
hole = (np.maximum(np.abs(X - fx), np.abs(Y - fy)) < FO - .01); cen = lambda A: (A[:-1, :-1] + A[1:, 1:]) / 2; cx, cy = cen(X), cen(Y); hole_c = np.maximum(np.abs(cx - fx), np.abs(cy - fy)) < FO
deepin = f['inside'](HUT) & (D(HUT.boundary) > 1.6) & (f['dd'] > 2.2); under = f['inside'](shelf) & (D(shelf.boundary) > 2.5); deeprock = np.zeros_like(inn); allc = lambda A: A[:-1, :-1] & A[1:, :-1] & A[1:, 1:] & A[:-1, 1:]
fine = (sd < 4) | (axis < 13); n3 = lambda A: A[:A.shape[0] // 3 * 3, :A.shape[1] // 3 * 3].reshape(A.shape[0] // 3, 3, A.shape[1] // 3, 3).any((1, 3)); fc = fine[:-1, :-1] | fine[1:, 1:]; assert fc.shape[0] % 3 == 0 and fc.shape[1] % 3 == 0, fc.shape; F3 = n3(fc); fcell = np.repeat(np.repeat(F3, 3, 0), 3, 1)
# where fine meets wide, the fine follows the wide one's straight edge
Zc = Z[::3, ::3]; ix = np.minimum(np.arange(X.shape[0]) // 3, Zc.shape[0] - 2); iy = np.minimum(np.arange(X.shape[1]) // 3, Zc.shape[1] - 2); tx = ((gx - gx[::3][ix]) / (gx[::3][ix + 1] - gx[::3][ix]))[:, None]; ty = ((gy - gy[::3][iy]) / (gy[::3][iy + 1] - gy[::3][iy]))[None]; B = (1 - tx) * (1 - ty) * Zc[np.ix_(ix, iy)] + tx * (1 - ty) * Zc[np.ix_(ix + 1, iy)] + tx * ty * Zc[np.ix_(ix + 1, iy + 1)] + (1 - tx) * ty * Zc[np.ix_(ix, iy + 1)]
pad = np.pad(fcell, 1, constant_values=False); every = pad[:-1, :-1] & pad[1:, :-1] & pad[1:, 1:] & pad[:-1, 1:]; edge = ~every; Z = np.where(edge, B, Z)
wt = f['w'] * inn; wall = np.minimum(np.maximum(-sd, 0) + 9 * (~inn), dsh); tn = tone_(f, wall) * np.where(inn, 1, 1)
keep = fcell & ~hole_c & ~allc(deepin) & ~allc(under); add(X, Y, Z, skin(X, Y, Z, keep, wt, tn), wt, tn); a_ = total
Xc, Yc = X[::3, ::3], Y[::3, ::3]; Zc = Z[::3, ::3]; add(Xc, Yc, Zc, skin(Xc, Yc, Zc, ~F3, None, None), wt[::3, ::3] * 0, np.ones_like(Zc)); print('floor', a_, 'desert', total - a_)
np.savez('floor_h.npz', gx=gx, gy=gy, Z=Z)
# ---- the shelves
for l in SH:
    A = SH[l].intersection(HOL.buffer(3)); up = SH.get(UP.get(l)); x0, y0, x1, y1 = A.bounds; x, y = np.arange(x0 - 1, x1 + 1, h), np.arange(y0 - 1, y1 + 1, h); X, Y = np.meshgrid(x, y, indexing='ij'); f = fields(X, Y, l); D = f['D']; lip = D(SH[l].boundary.intersection(HOL.buffer(-.4))); ina = f['inside'](A); inn = f['inside'](HOL); sd = np.where(inn, -1, 1) * D(HOL.boundary)
    H = f['H'] + smooth(4, 0, -sd) * (.15 + .5 * f['lee']); wall = np.maximum(-sd, 0)
    if up is not None: du = D(up); H += smooth(2.6, 0, du) * (.06 + .45 * smooth(.3, .8, f['lee'])); wall = np.minimum(wall, du)
    cap = .035 + .24 * f['dd']
    if l in things: cap = np.minimum(cap, .03 + .2 * D(U(things[l])))
    H = np.minimum(H, cap); lo = [stair(s, -1.6, 1, .8) for s in P['stairs'] if s['a'] == l]; H = np.minimum(H, .02 + .2 * D(U(lo))) if lo else H; k = smooth(.7, 2.3, np.where(ina, lip, 0) + .9 * f['n1'] + .4 * f['n2']) * ina; H = H * k - .14 * (1 - k)
    hi = [stair(s, -.5, s['run'] + .35, .5) for s in P['stairs'] if s['b'] == l]; k = smooth(.05, 1.1, D(U(hi))) if hi else 1; H = H * k - .14 * (1 - k); Z = H + Zs[l]
    up_ = H > -.01; anyc = up_[:-1, :-1] | up_[1:, :-1] | up_[1:, 1:] | up_[:-1, 1:]; deepin = f['inside'](HUT) & (D(HUT.boundary) > 1.6) & (f['dd'] > 2.2); keep = anyc & allc(ina) & ~allc(deepin)
    if up is not None: keep &= ~allc(f['inside'](up) & (D(up.boundary) > 2.5))
    tn = tone_(f, wall); b_ = total; add(X, Y, Z, skin(X, Y, Z, keep, None, None), f['w'], tn); print(l, total - b_); np.savez(f'floor_{l}.npz', gx=x, gy=y, Z=Z)
o.save('ground'); print(total, 'triangles', round(time.time() - t0, 1), 's')
