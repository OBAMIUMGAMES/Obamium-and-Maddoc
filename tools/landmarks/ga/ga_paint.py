"""Ga-Koro's pictures: one sheet of upright strips as Le-Koro's (le/le_paint.py, the same places on it: kelp where the bark is, the
boards bleached by the sea, the withies pale as reed), and the lily pads' flesh, a square that repeats every way.

    PYTHONPATH=<numpy, scipy, pillow> python3 tools/landmarks/ga/ga_paint.py production/landmarks/candidates/ga_masonry"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../le'))
import le_paint as L  # noqa: E402
from le_paint import N, STRIPS, brushed, cloud, lerp, rgb, ss  # noqa: E402


def kelp():
    """A broad strap of kelp along the strip: a pale rib down its middle, long pleats beside it, the light caught on them."""
    x = (np.arange(256) + .5) / 256 * 2 - 1
    a = np.abs(x)[None, :]
    w = cloud(210, 256, 2, 5)
    f = np.zeros((N, 256))
    for n, q, s in ((4, 1.0, 211), (7, .8, 212), (13, .4, 213)):
        f += q * np.sin(2 * np.pi * (n * (a + .05 * w) + .35 * cloud(s, 256, 1.5, 3)))
    f /= f.std()
    c = lerp(rgb('2c7a3c'), rgb('6cb94a'), np.clip(.46 + .22 * f + .16 * cloud(214, 256, 2, 6), 0, 1))
    c = lerp(c, rgb('a9d95f'), .55 * ss(.9, 2.1, f))
    c = lerp(c, rgb('1d5a35'), .50 * ss(.9, 2.2, -f))
    c = lerp(c, rgb('1d5a35'), .45 * ss(.80, 1, a))
    c = lerp(c, rgb('c3e283'), .80 * ss(.050, .015, a))
    c = lerp(c, rgb('d6b64e'), .55 * ss(1.35, 1.7, cloud(215, 256, 12, 60, 1) + .25 * cloud(216, 256, 2, 5)))    # (a few ripe spots)
    return brushed(c, 217, .05), f * 1.5 + ss(.07, 0, a) * 5


def flesh():
    """The pad's skin: broad soft clouds of tone, the fine net of veins a water lily's leaf has, flecks."""
    r = np.random.default_rng(300)

    def soft(s, sg):
        q = ndi.gaussian_filter(np.random.default_rng(s).normal(size=(N, N)), sg, mode='wrap')
        return q / q.std()
    P = []
    m = 15
    for i in range(m):
        for j in range(m):
            P.append(((i + .5 + r.uniform(-.40, .40)) / m * N, (j + .5 + r.uniform(-.40, .40)) / m * N))
    P = np.array(P)
    from scipy.spatial import cKDTree
    T = cKDTree(P, boxsize=N)
    y, x = np.mgrid[0:N, 0:N].astype(float)
    x += 7 * soft(301, 14)
    y += 7 * soft(302, 14)
    d, _ = T.query(np.stack([y % N, x % N], -1).reshape(-1, 2), 2)
    e = (d[:, 1] - d[:, 0]).reshape(N, N)
    vein = ss(5.5, .5, e)
    c = lerp(rgb('37893f'), rgb('86c94f'), np.clip(.5 + .20 * soft(303, 60) + .10 * soft(304, 18) + .05 * soft(305, 4), 0, 1))
    c = lerp(c, rgb('b4de72'), .42 * vein)
    c = lerp(c, rgb('2b7a3c'), .26 * ss(11, 5, e) * (1 - vein))
    c = lerp(c, rgb('c9c65a'), .40 * ss(2.1, 2.6, soft(306, 9)))
    return np.clip(c * (1 + .025 * soft(307, 1.6))[..., None], 0, 1), 2.2 * vein + 1.5 * soft(303, 30) * .6


def main(out):
    os.makedirs(out, exist_ok=True)
    C, H = np.zeros((N, N, 3)), np.zeros((N, N, 3))

    def sea(c, grey, k):                                                  # (bleached and salted)
        g = c.mean(-1, keepdims=True)
        return c * (1 - k) + (g * np.array(grey)) * k
    for k, f in dict(bark=kelp, board=L.board, withe=L.withe, rope=L.rope, leaf=L.leaf, plain=L.plain).items():
        a, b = STRIPS[k]
        c, h = f()
        c = sea(c, (1.12, 1.0, .84), .42) * 1.04 if k == 'board' else sea(c, (1.16, 1.06, .74), .30) * 1.05 if k == 'withe' else c
        C[:, a:b], H[:, a:b] = c, L.normal(h)
    im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
    im(C).save(f'{out}/ga_trim_basecolor.jpg', quality=94)
    im(H).save(f'{out}/ga_trim_normal.png')
    c, h = flesh()
    gy, gx = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2, (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
    n = np.stack([-gx * .9, gy * .9, np.ones_like(h)], -1)
    m = c.mean((0, 1))                                                # (its broad blotches softened: seen from a cliff the same ones came back every 5 m; ga_kit.py's pads bring their own)
    c = np.clip(c - .72 * (ndi.gaussian_filter(c, (55, 55, 0), mode='wrap') - m), 0, 1)
    im(c).save(f'{out}/ga_leaf_basecolor.jpg', quality=94)
    im(n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5).save(f'{out}/ga_leaf_normal.png')


main(sys.argv[1])
