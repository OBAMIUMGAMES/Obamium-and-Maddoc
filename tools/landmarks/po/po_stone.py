"""The Mata Nui Stone (2001: 'The stone's secret'), the road's heads on their blocks, the carvers' blocks."""
import sys, time
from po_set import *
def face(x, y, z, seed=1, rough=1.0):
    """1 tall on z 0..1, its face to +y: an egg, one brow over two long slanted eyes, a straight nose, three lines on each cheek, a round mouth."""
    t = np.clip((z + .10) / 1.10, 0, 1); R = .315 * np.sqrt(np.maximum(1e-5, np.sin(math.pi * t ** .80))) * (1.10 - .22 * t); D = (np.hypot(x, y * 1.06) - R) * .80; D = np.maximum(D, z - 1.0); s = np.sqrt(np.maximum(R * R - x * x, 0)) / 1.06; o = y - s; ax = np.abs(x); f = y > 0
    ey = .655 + .30 * ax                                                              # the brow's line falls to the nose
    brow = np.maximum(np.maximum(np.abs(z - ey - .034) - .022, ax - .215), np.maximum(o - .022, -o - .05)); D = np.where(f, smin(D, brow, .018), D)
    nose = np.maximum(np.maximum(ax - .022 - .050 * np.clip((.68 - z) / .30, 0, 1), np.maximum(z - .70, .385 - z)), np.maximum(o - .012 - .030 * np.clip((.70 - z) / .30, 0, 1), -o - .06)); D = np.where(f, smin(D, nose, .014), D)
    eye = np.maximum(np.maximum(np.abs(z - ey + .022) - .023, np.maximum(.052 - ax, ax - .190)), -o - .045); D = np.where(f, np.maximum(D, -eye), D)
    for i in range(3): zc = .50 - .055 * i; g = np.maximum(np.maximum(np.abs(z - zc - .16 * (ax - .17)) - .0105, np.maximum(.150 - ax, ax - .262)), -o - .028); D = np.where(f, np.maximum(D, -g), D)
    mo = np.hypot(x, z - .285); lip = np.maximum(np.maximum(mo - .082, .040 - mo), np.maximum(o - .016, -o - .05)); D = np.where(f, smin(D, lip, .010), D); D = np.where(f, np.maximum(D, -np.maximum(mo - .046, -o - .085)), D); return D
def stone(name, h, target, mat='po_head', tone=None, seed=3, half=None, sink=0.0):
    """h metres tall; `half`: still caught in its block up to that height."""
    c = .0072 * h if half is None else .0095 * h; bw = .43; g = Grid((-bw * h, -bw * h, -.06 * h), (bw * h, bw * h, 1.05 * h), c); X, Y, Z = np.broadcast_arrays(*g.xyz()); D = (face(X / h, Y / h, Z / h) * h).astype(F)
    if h > .9: D += (np.where(Y > .06 * h, .35, 1) * .010 * h * smooth(.45, .85, noise(X / .22 / h, Y / .22 / h, Z / .22 / h, seed)) + .0035 * h * noise(X / .12 / h, Y / .12 / h, Z / .12 / h, seed + 1)).astype(F)
    if half:
        q = bx(X, Y, Z, (0, -.02 * h, .30 * h), (.37 * h, .36 * h, .42 * h), .01 * h); q = np.maximum(q, Z - half * h - .05 * h * noise(X / .3 / h, Y / .3 / h, Z * 0, seed) - .25 * (np.abs(X) - .1 * h)); q = np.maximum(q, Y - .30 * h + .6 * (Z - .02 * h)) ; q += .012 * h * np.sin(Z / h * 95) * smooth(.0, .5, noise(X / .3 / h, Y / .3 / h, Z / .3 / h, seed + 5)); D = np.minimum(D, q.astype(F))
    o = Out(); o.surface(mat, g, D, target, CREAM if tone is None else tone, crease=34, floor=0 if h > .9 else -99, clip_z=-.03 * h, reach=tuple(np.array((.03, .08, .2, .45)) * h), keep=.02); o.save(name)
def stones(): stone('matanui_s', 1.0, 620); stone('matanui_t', 1.0, 330); stone('matanui_big', 3.1, 9000); stone('matanui_road_a', 5.2, 7000, seed=9); stone('matanui_road_b', 4.3, 6000, seed=13); stone('matanui_half', 2.3, 9000, half=.52, seed=21)
def headblock(name, S, cut, seed, tilt=0):
    """A Matoran's head coming out of its block: above `cut` it is done, under it the stone still stands."""
    h = S * .0125; g = Grid((-S * .62, -S * .52, -.12 * S), (S * .62, S * .52, S * 1.06), h); X, Y, Z = np.broadcast_arrays(*g.xyz()); p = np.stack([-X, -Y, Z], -1) / S; D = (H.sample(p) * S).astype(F)
    b = bx(X, Y, Z, (0, 0, cut * S / 2 - .06 * S), (.53 * S, .43 * S, cut * S / 2 + .06 * S), .015 * S); b = np.maximum(b, Z - cut * S - .07 * S * noise(X / .28 / S, Y / .28 / S, Z * 0, seed) - .16 * (Y - 0)); b += (.012 * S * np.sin((Z + .25 * X) / S * 85) * smooth(.0, .6, noise(X / .25 / S, Y / .25 / S, Z / .25 / S, seed + 4))); D = smin(D, b.astype(F), .012 * S)
    D += (.012 * S * smooth(.5, .85, noise(X / .16 / S, Y / .16 / S, Z / .16 / S, seed + 1))).astype(F); o = Out(); o.surface('po_head', g, D.astype(F), 7000, CREAM, crease=32, floor=0, clip_z=-.05 * S, reach=(.12, .35, .8, 1.7), keep=.02); o.save(name)
def blocks(): headblock('headblock_a', 2.7, .30, 3); headblock('headblock_b', 2.5, .56, 7); headblock('headblock_c', 2.6, .14, 12)
def road_head2(name, tx, ty, seed):
    """The road's head, set down on its own stones: every foot of it rests on a block cut to meet it."""
    S = 8.6; h = .10; z0 = 2.7; g = Grid((-6.0, -4.9, -1.2), (6.0, 4.9, S + z0 + .5), h); X, Y, Z = np.broadcast_arrays(*g.xyz()); M = rot('x', tx) @ rot('y', ty); q = np.stack([X, Y, Z], -1) @ M; x, y, z = q[..., 0], q[..., 1], q[..., 2]
    D = (H.sample(np.stack([-x, -y, z - z0], -1) / S) * S).astype(F)
    # how low the head hangs over each spot (in its own frame), and stones that come up to it
    gx, gy = np.arange(-5.4, 5.41, .1), np.arange(-4.6, 4.61, .1); gz = np.arange(0, 4.6, .06); P = np.stack(np.meshgrid(gx, gy, gz, indexing='ij'), -1); s = H.sample(P * np.array([-1, -1, 1]) / S) < 0; low = np.where(s.any(2), gz[s.argmax(2)], 99.); print(name, 'lowest', low.min().round(2)); r = np.random.default_rng(seed)
    XS = [-5.0, -3.3, -1.75, 0.05, 1.7, 3.35, 5.0]; YS = [-3.4, -1.5, .3, 2.0, 3.6]
    for i in range(6):
        for j in range(4):
            m = (gx[:, None] > XS[i]) & (gx[:, None] < XS[i + 1]) & (gy[None] > YS[j]) & (gy[None] < YS[j + 1]); l = low[m]; l = l[l < (2.6 if j < 1 else .55)]
            if len(l) < 8: 
                if r.random() < .55: continue
                t = z0 - r.uniform(.5, 1.3)
            else: t = z0 + np.percentile(l, 12) + .30                    # (it is let into them a hand deep)
            c = ((XS[i] + XS[i + 1]) / 2, (YS[j] + YS[j + 1]) / 2, (t - 2.2) / 2); D = np.minimum(D, bx(x, y, z, c, ((XS[i + 1] - XS[i]) / 2 - .035, (YS[j + 1] - YS[j]) / 2 - .035, (t + 2.2) / 2), .10).astype(F))
    b = bx(x, y, z, (0, .1, -.6), (5.35, 3.85, 1.25), .16); D = np.minimum(D, b.astype(F))                                   # one broad bed under all
    D += (.05 * noise(x / 1.0, y / 1.0, z / 1.0, seed) + .14 * smooth(.5, .85, noise(x / .8, y / .8, z / .8, seed + 1))).astype(F)
    o = Out(); o.surface('po_head', g, D, 8000, CREAM, crease=32, floor=.2, clip_z=-.7, reach=(.25, .7, 1.6, 3.4), keep=.02); o.save(name)
def heads(): road_head2('road_head_a', 2.5, 2, 11); road_head2('road_head_b', -2, -2.5, 17); road_head2('road_head_c', 3, -1.5, 23)
if __name__ == '__main__':
    for k in sys.argv[1].split(','): t0 = time.time(); globals()[k](); print(k, round(time.time() - t0, 1), 's', flush=True)
