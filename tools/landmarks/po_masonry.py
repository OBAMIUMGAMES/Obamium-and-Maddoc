"""Two of Po-Koro's pictures, that repeat every 4 m (the others: po/paint_po.py), 1024 across, painted with
ko_masonry.py's brushes (broad soft shapes, flat patches of colour, little fine noise), not scanned.

    python3 tools/landmarks/po_masonry.py <out_dir> --stones=<po_stones.py's npz> [--only=block,...]

    po_block   blocks of sandstone in courses                                                          the stone blocks things stand on
    po_gravel  the Quaternius path stones and pebbles (po_stones.py) laid close in sand                 the streets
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


KINDS = {'block': block, 'gravel': gravel}
if __name__ == '__main__':
    paint(KINDS, 'po')
