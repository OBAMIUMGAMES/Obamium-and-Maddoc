"""Po-Koro's stone, sand and cloth: pictures that repeat every 4 m, 1024 across, shared by all the village is built of. Painted with
ko_masonry.py's brushes (broad soft shapes, flat patches of colour, little fine noise), not scanned.

    python3 tools/landmarks/po_masonry.py <out_dir> --stones=<po_stones.py's npz> [--only=block,...]

    po_adobe   sand and stone laid up by hand, worn round, a stone showing through here and there     houses' drums and domes
    po_block   blocks of sandstone in courses                                                          walls, halls, terraces
    po_slab    dressed sandstone, its bedding a soft wave                                              frames, copings, treads, carvings
    po_rock    a canyon wall's own beds: hard pale ledges, soft red ones between                       the cliffs
    po_gravel  the Quaternius path stones and pebbles (po_stones.py) laid close in sand                 streets, squares
    po_sand    trodden sand                                                                            the terrace, the Koli field
    po_cloth   a coarse weave, near white: a piece dyes it (awnings, canopies, banners)
Outputs: <out_dir>/po_<kind>_{basecolor.jpg,normal.png,orm.png}."""
import os
import sys

import numpy as np
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ko_masonry import N, T, brush, cells, facets, lerp, paint, rgb, smooth, strokes, torus  # noqa: E402

CREAM, PALE, SAND, OCHRE, RUST, UMBER = rgb('f3ddb0'), rgb('e6c288'), rgb('d3a467'), rgb('bb8147'), rgb('9c5c33'), rgb('6b3f26')


def grain(seed, c, k=0.10):
    g = torus(seed, 5, 14, 3)
    return lerp(lerp(c, CREAM, np.clip(g, 0, 2) * k), OCHRE, np.clip(-g, 0, 2) * k)


def adobe():
    a, b = torus(11, 2, 3, 3), torus(12, 6, 9, 3)
    c = lerp(SAND, PALE, np.clip(0.55 + 0.22 * a + 0.12 * b, 0, 1))
    y = np.mgrid[0:N, 0:N][0] / N
    lay = (y * 7 + 0.05 * torus(13, 3, 2, 2)) % 1                         # the courses it was laid up in, hardly seen
    line = np.exp(-(np.minimum(lay, 1 - lay) / 0.035) ** 2)
    c = lerp(c, OCHRE, 0.26 * line)
    c = lerp(c, CREAM, 0.30 * np.exp(-((lay - 0.90) / 0.06) ** 2))
    d, who = cells(14, 9, 1.8, 0.010)                                     # stones showing through where the coat has worn
    r = np.random.default_rng(15)
    shown = smooth(0.95, 1.5, torus(16, 2.4, octaves=2))
    body = smooth(0.06, 0.20, d) * shown
    c = lerp(c, lerp(SAND, RUST, 0.55 * r.random(who.max() + 1)[who]), body * 0.75)
    c = lerp(c, UMBER, 0.45 * shown * smooth(0.10, 0.0, d))
    c = lerp(c, UMBER, 0.35 * strokes(17, 9, 0.20, 0.0022))
    H = 0.012 * a + 0.005 * b - 0.010 * line + 0.022 * body - 0.012 * shown * smooth(0.12, 0.0, d)
    return brush(c, 7), H, 1 - 0.20 * line - 0.30 * shown * smooth(0.10, 0.0, d), np.full((N, N), 0.90)


def block():
    r = np.random.default_rng(25)
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N * T
    x, y = x + 0.016 * torus(21, 4, octaves=2), (y + 0.014 * torus(22, 4, octaves=2)) % T
    hs = np.array([0.50, 0.62, 0.44, 0.56, 0.48, 0.66, 0.74])
    z = np.concatenate([[0], np.cumsum(hs * T / hs.sum())])
    D, tone, up, ly = (np.zeros((N, N)) for _ in range(4))
    for c in range(len(hs)):
        n = r.choice((3, 4, 5))
        ls = r.uniform(0.75, 1.4, n)
        ls *= T / ls.sum()
        x0 = r.uniform(0, T)
        for l in ls:
            u = (x - x0) % T
            m = (y >= z[c]) & (y < z[c + 1]) & (u < l)
            a, b, hw, hh = u - l / 2, y - (z[c] + z[c + 1]) / 2, l / 2 - 0.012, (z[c + 1] - z[c]) / 2 - 0.011
            rad = r.uniform(0.04, 0.09)
            qx, qy = np.abs(a) - hw + rad, np.abs(b) - hh + rad
            d = rad - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)
            D[m], tone[m], up[m], ly[m] = d[m], r.random(), r.uniform(-0.012, 0.020) + (r.uniform(-0.03, 0.03) * a + r.uniform(-0.05, 0.05) * b)[m], (b / hh)[m]
            x0 += l
    D += 0.006 * torus(23, 14, octaves=2)
    body, edge = smooth(-0.002, 0.060, D), np.exp(-((D - 0.030) / 0.022) ** 2) * (D > 0)
    c = lerp(SAND, PALE, smooth(0.15, 0.75, tone))
    c = lerp(c, RUST, 0.42 * smooth(0.22, 0.0, tone))
    c = lerp(c, CREAM, 0.45 * smooth(0.86, 1.0, tone))
    bed = np.sin(2 * np.pi * (y * 6 / T * 2 + tone * 5 + 0.22 * torus(24, 3, 4, 2)))      # each block's own beds
    c = lerp(c, OCHRE, 0.26 * np.clip(bed, 0, 1))
    c = lerp(c, CREAM, 0.28 * smooth(0.0, -0.95, ly))
    c = lerp(c, OCHRE, 0.25 * smooth(0.2, 1.0, ly))
    c = lerp(c, UMBER, 0.55 * strokes(26, 18, 0.12, 0.0022) * body)
    c = lerp(c, CREAM, 0.50 * edge)
    c = lerp(lerp(UMBER, OCHRE, 0.45), c, smooth(0.0, 0.022, D))
    H = body ** 0.7 * (0.045 + up) + 0.003 * torus(27, 9, octaves=3) * body
    return brush(c, 5), H, 1 - 0.38 * smooth(0.03, 0.0, D), 0.95 - 0.12 * body


def slab():
    y = np.mgrid[0:N, 0:N][0] / N
    w = y * 9 + 0.55 * torus(31, 2, 2, 3)
    bed = 0.5 + 0.5 * np.sin(2 * np.pi * w)
    c = lerp(PALE, SAND, 0.55 * bed)
    c = lerp(c, CREAM, 0.30 * np.clip(0.5 + 0.4 * torus(32, 3), 0, 1))
    c = lerp(c, RUST, 0.16 * smooth(0.90, 1.0, 0.5 + 0.5 * np.sin(2 * np.pi * (w / 3))))
    c = lerp(c, UMBER, 0.40 * strokes(33, 12, 0.18, 0.0020))
    H = 0.004 * bed + 0.006 * torus(34, 4, octaves=3) - 0.006 * strokes(33, 12, 0.18, 0.0020)
    return brush(c, 7), H, np.ones((N, N)), np.full((N, N), 0.86)


def rock():
    # laid large (po_cliff.py UV): beds across, each its own colour and hardness, their edges ragged; joints down them; dark streaks
    # the rain drew. Where the beds change across the tile they do so softly, so that no row repeats like a ruler's
    r = np.random.default_rng(45)
    y, x = np.mgrid[0:N, 0:N] / N
    yy = (y + 0.014 * torus(41, 2, 1.2, 3) + 0.004 * torus(42, 9, 5, 2)) % 1
    n = 11
    hs = r.uniform(0.45, 1.6, n)
    z = np.concatenate([[0], np.cumsum(hs / hs.sum())])
    k = np.clip(np.searchsorted(z, yy, 'right') - 1, 0, n - 1)
    hard = np.array([1, .15, .8, .3, 1, .1, .7, .95, .2, .85, .35])
    CLAY = lerp(OCHRE, RUST, 0.35)
    pal = np.array([PALE, CLAY, PALE, OCHRE, SAND, CLAY, SAND, PALE, OCHRE, SAND, SAND])
    f = (yy - z[k]) / (z[k + 1] - z[k])
    c = pal[k]
    d, e, dd = facets(46, 6, 2.2, 0.012)
    d2, e2, _ = facets(47, 12, 1.7, 0.012)
    c = lerp(c, CREAM, 0.34 * np.clip((d - 0.5) * 2, 0, 1)) ; c = lerp(c, RUST, 0.30 * np.clip((0.5 - d) * 2, 0, 1))
    c = lerp(c, SAND, 0.54)                                               # (one stone, told apart by its beds: cream against rust was bunting)
    edge = np.exp(-(np.minimum(f, 1 - f) * (z[k + 1] - z[k]) / 0.006) ** 2)
    c = lerp(c, UMBER, 0.24 * edge)
    lit = np.exp(-(f * (z[k + 1] - z[k]) / 0.016) ** 2) * hard[k]         # a hard ledge's upper lip catches the light (rows run down)
    c = lerp(c, CREAM, 0.40 * lit)
    c = lerp(c, CREAM, 0.22 * e) ; c = lerp(c, UMBER, 0.10 * e2)
    varnish = smooth(0.7, 2.0, torus(48, 14, 1.3, 2)) * smooth(-0.3, 1.0, torus(49, 2.5, 2, 2))
    c = lerp(c, UMBER, 0.22 * varnish)
    c = np.clip(c, 0, 1) ** np.array([0.80, 0.84, 0.88])                    # (the wild cliffs' brightness: a wall in shade read as mud beside them)
    H = 0.060 * ndi.gaussian_filter(hard[k], 5, mode='wrap') + 0.045 * d + 0.018 * d2 - 0.02 * edge + 0.006 * torus(50, 9, octaves=3)
    return brush(c, 7), H, 1 - 0.28 * edge, np.full((N, N), 0.92)


def gravel():
    src = np.load(next(a[9:] for a in sys.argv if a.startswith('--stones=')))
    names = sorted({k[:-2] for k in src.files})
    path, peb = [k for k in names if k.startswith('RockPath')], [k for k in names if k.startswith('Pebble')]
    r = np.random.default_rng(71)
    H, C, A = np.zeros((N, N)), np.zeros((N, N, 3)), np.zeros((N, N))
    px = N / T
    taken = np.zeros((N, N), bool)

    def lay(name, size, x, y, turn, lift, tint, room):
        """One stone, `size` m across, where it finds room (`room`: how much of it may lie over another)."""
        h, c = src[name + '_h'], src[name + '_c']
        n = int(size * px * 1.45) + 3
        q = (np.arange(n) - n / 2) / (size * px)
        u, v = np.meshgrid(q, q)
        s, k = np.sin(turn), np.cos(turn)
        i, j = ((v * k + u * s) + 0.5) * h.shape[0] - 0.5, ((u * k - v * s) + 0.5) * h.shape[1] - 0.5
        g = ndi.map_coordinates(h, [i, j], order=1, mode='constant', cval=-1.0)
        on = g > 0.0
        iy, ix = (int(y * N) + np.arange(n)) % N, (int(x * N) + np.arange(n)) % N
        w = np.ix_(iy, ix)
        if taken[w][on].mean() > room:
            return False
        z = lift + np.clip(g, 0, None) * size * 0.75
        up = on & (z > H[w])
        col = np.stack([ndi.map_coordinates(c[..., a], [i, j], order=1, mode='nearest') for a in range(3)], -1)
        hw, cw, aw, tw = H[w], C[w], A[w], taken[w]
        hw[up], cw[up], aw[up] = z[up], np.clip((col.mean(-1, keepdims=True) / 0.40 - 1) * 0.42 + 0.60 + tint, 0, 1)[up], 1.0
        tw |= on
        H[w], C[w], A[w], taken[w] = hw, cw, aw, tw
        return True
    # (the pack's `RockPath`s are patches of stones a stride across, its `Pebble`s single ones)
    small = [k for k in path if 'Round_Small' in k]
    lays = ((400, (0.95, 1.45), 0.012, 0.03, small + ['RockPath_Round_Thin'], 9), (900, (0.55, 0.85), 0.010, 0.04, small, 16), (5000, (0.12, 0.22), 0.008, 0.06, peb, 260), (9000, (0.06, 0.11), 0.004, 0.10, peb, 1500), (9000, (0.03, 0.055), 0.002, 0.10, peb, 2600))
    count = [0] * len(lays)
    for g, (tries, sizes, lift, room, kinds, cap) in enumerate(lays):
        for _ in range(tries):
            if count[g] >= cap:
                break
            count[g] += lay(kinds[r.integers(len(kinds))], r.uniform(*sizes), r.random(), r.random(), r.uniform(0, 6.28), lift * r.uniform(.5, 1.5), r.uniform(-0.16, 0.16), room)
    # (the pack's desert stone kept in its light and dark, brought to this village's sandstone)
    ramp = np.array([UMBER, RUST, OCHRE, SAND, PALE, CREAM])
    at = np.array([0.0, 0.18, 0.36, 0.58, 0.80, 1.0])
    C = np.stack([np.interp(C[..., 0], at, ramp[:, i]) for i in range(3)], -1)
    sandy = 0.5 + 0.22 * torus(72, 4)
    sand = lerp(PALE, SAND, np.clip(sandy, 0, 1)) * 0.92
    drift = smooth(0.8, 1.9, torus(73, 2.2, octaves=3))                    # sand blown over it here and there
    near = ndi.gaussian_filter(A, 5, mode='wrap')
    c = lerp(sand * (1 - 0.34 * near[..., None] * (1 - A[..., None])), np.clip(C, 0, 1), A)
    c = lerp(c, sand * 1.04, 0.70 * drift)
    H2 = np.where(A > 0, H * 0.8, 0) * (1 - 0.6 * drift) + 0.004 * torus(74, 10, octaves=2)
    ao = 1 - 0.30 * near * (1 - A) * (1 - drift)
    print('stones', count, 'cover', round(float(A.mean()), 2))
    return brush(c, 3), H2, ao, 0.94 - 0.08 * A


def sand():
    a, b = torus(81, 2, 3, 3), torus(82, 5, 11, 2)
    c = lerp(PALE, SAND, np.clip(0.42 + 0.17 * a + 0.09 * b, 0, 1))
    d, who = cells(83, 21, 1.0, 0.004)
    r = np.random.default_rng(84)
    pick = r.random(who.max() + 1)[who] > 0.90
    peb = smooth(0.40, 0.62, d) * pick * 0.9
    c = lerp(c, lerp(OCHRE, CREAM, r.random(who.max() + 1)[who]), 0.6 * peb)
    prints = smooth(1.3, 2.2, torus(85, 16, octaves=2))
    c = lerp(c, OCHRE, 0.20 * prints)
    return brush(c, 7), 0.010 * a + 0.004 * b + 0.012 * peb - 0.006 * prints, 1 - 0.10 * prints, np.full((N, N), 0.95)


def cloth():
    y, x = np.mgrid[0:N, 0:N] / N
    w = 0.5 + 0.25 * np.sin(2 * np.pi * x * 128) + 0.25 * np.sin(2 * np.pi * y * 128)
    a = torus(91, 3, 2, 3)
    c = np.array([0.93, 0.90, 0.84]) * (0.94 + 0.05 * w + 0.025 * a)[..., None]
    c = lerp(c, c * 0.80, 0.5 * smooth(1.0, 2.2, torus(92, 2, 5, 3)))
    return c, 0.0012 * w + 0.010 * torus(93, 2, 3, 2), np.ones((N, N)), np.full((N, N), 0.96)


KINDS = {'adobe': adobe, 'block': block, 'slab': slab, 'rock': rock, 'gravel': gravel, 'sand': sand, 'cloth': cloth}
if __name__ == '__main__':
    paint(KINDS, 'po')
