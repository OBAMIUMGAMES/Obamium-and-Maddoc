"""Le-Koro's one picture: a sheet of upright strips, each repeating along its length (v). Everything built in the trees is painted
from it, so a whole platform with its huts, ropes and rails is one draw.

    PYTHONPATH=<numpy, scipy, pillow> python3 tools/landmarks/le/le_paint.py production/landmarks/candidates/le_masonry

STRIPS (u from, u to): bark (mirrored where it goes round a trunk), four boards, withies (six coils side by side), rope, leaf, plain.
The bark is the Quaternius MegaKit's own (CC0), as the giants' beside it."""
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

N = 1024
HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.join(HERE, '../../envassets/cache/megakit')
STRIPS = {'bark': (0, 256), 'board': (256, 512), 'withe': (512, 704), 'rope': (704, 768), 'leaf': (768, 960), 'plain': (960, 1024)}
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255.0
lerp = lambda a, b, t: a + (b - a) * np.asarray(t)[..., None]
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))


def cloud(seed, w, fx, fy, oct_=3):
    """Smooth noise over a strip w wide: about [-1, 1], repeating along v."""
    r = np.random.default_rng(seed)
    o = np.zeros((N, w))
    for k in range(oct_):
        g = r.normal(size=(max(2, int(fy * 2 ** k)), max(2, int(fx * 2 ** k) + 2)))
        y = np.arange(N) / N * g.shape[0]
        x = np.linspace(0, g.shape[1] - 1.001, w)
        o += ndi.map_coordinates(np.vstack([g, g[:3]]), np.meshgrid(y, x, indexing='ij'), order=3, mode='nearest') / 1.7 ** k
    return o / o.std() / 2


def brushed(c, seed, k=0.05):
    """A painter's hand: broad soft strokes along the grain."""
    s = ndi.gaussian_filter(np.random.default_rng(seed).normal(size=c.shape[:2]), (26, 1.6), mode=('wrap', 'nearest'))
    return c * (1 + k * (s / s.std())[..., None])


def bark():
    im = np.asarray(Image.open(f'{KIT}/Bark_TwistedTree.png').convert('RGB').resize((256, N), 3)) / 255.0
    nm = np.asarray(Image.open(f'{KIT}/Bark_TwistedTree_Normal.png').convert('RGB').resize((256, N), 3)) / 255.0
    return im, nm


def board():
    c, h = np.zeros((N, 256, 3)), np.zeros((N, 256))
    for b, (a, z) in enumerate((('d9a45c', 'b67c3c'), ('e3b36c', 'c08a48'), ('cf9750', 'a86e34'), ('dcab66', 'b98343'))):
        x = np.linspace(0, 1, 64)[None, :]
        w = cloud(40 + b, 64, 1.2, 3)
        g = np.zeros((N, 64))
        for i, (f, q) in enumerate(((3, 1), (7, .7), (15, .4))):
            g += q * np.sin(2 * np.pi * (f * (x + .06 * w) + .5 * cloud(50 + 7 * b + i, 64, 1, 2)))
        g /= g.std()
        k = lerp(rgb(z), rgb(a), np.clip(.55 + .3 * g, 0, 1))
        k = lerp(k, rgb('7a4a22'), .42 * ss(.9, 2.2, -g))
        k = lerp(k, rgb('f3d294'), .28 * ss(.9, 2.0, g))
        for j in range(3):                                                # a knot, the grain run round it
            ky, kx = np.random.default_rng(60 + 5 * b + j).random(2) * (N, 44) + (0, 10)
            dy = (np.arange(N)[:, None] - ky + N / 2) % N - N / 2
            q = np.hypot(dy * .5, np.arange(64)[None, :] - kx)
            k = lerp(k, rgb('6b3d1c'), .75 * ss(6.5, 2.5, q))
            k = lerp(k, rgb('8a5628'), .35 * ss(3, 0, np.abs(q - 9)))
        e = np.minimum(np.arange(64), np.arange(64)[::-1])[None, :]
        c[:, b * 64:b * 64 + 64] = brushed(k, 70 + b) * (1 - .16 * ss(5, 0, e))[..., None]
        h[:, b * 64:b * 64 + 64] = .9 * g + 1.5 * ss(0, 6, e)
    return c, h * .55


def withe():
    """Six coils side by side, as a straw beehive's: a roll of straw bound close and aslant with split cane. The first three brown
    with age, the others pale."""
    x = np.arange(192)
    coil, t = x // 32, (x % 32 + .5) / 32
    c, h = np.zeros((N, 192, 3)), np.zeros((N, 192))
    y = np.arange(N)[:, None] / N
    for k in range(6):
        s = coil == k
        u = t[s][None, :]
        dark, lit, band = (('a5662a', 'e2a04c', 'f0bd6a'), ('b98644', 'eccd8c', 'f6e2ae'))[k > 2]
        straw = np.sin(np.pi * (u + .05 * cloud(80 + k, 32, 1, 14)) * 7)
        round_ = np.sin(np.pi * u) ** .55
        w = .16 * cloud(90 + k, 32, 1, 30)
        q = (y * 30 + k * .37 + u * .85 + w * .5) % 1                     # the bindings, thirty to the strip's length
        b = ss(.0, .10, q) * ss(.46, .34, q)
        old = .5 + .22 * cloud(100 + k, 32, 1, 7)
        g = lerp(rgb(dark), rgb(lit), np.clip(old + .26 * straw, 0, 1))
        g = lerp(g, rgb(dark) * .55, .55 * ss(.12, .0, np.abs(q - .5)) + .45 * ss(.08, 0, np.minimum(q, 1 - q)))
        g = lerp(g, rgb(band) * (.86 + .28 * old[..., None]), .85 * b)
        g = lerp(g, rgb(dark) * .42, .85 * ss(.42, .02, round_))
        c[:, s], h[:, s] = g, round_ * 5 + b * 1.6 * round_ + straw * .5 * (1 - b)
    return brushed(c, 111, .04), h * .8


def rope():
    x, y = np.arange(64)[None, :] / 64, np.arange(N)[:, None] / N
    s = np.abs(np.sin(np.pi * (x * 2 + y * 14)))
    f = np.sin(2 * np.pi * (x * 9 - y * 150))
    c = lerp(rgb('7c5a30'), rgb('dcbc82'), s ** .7)
    c = lerp(c, rgb('f3dfae'), .28 * ss(.4, 1, f) * s)
    return lerp(c, rgb('4e3318'), .5 * ss(.3, 0, s)), s * 3 + .3 * f


def leaf():
    """A broad leaf's blade across the strip: a pale rib down its middle, side veins running up and out."""
    x = (np.arange(192) + .5) / 192 * 2 - 1
    y = np.arange(N)[:, None] / N
    a = np.abs(x)[None, :]
    v = np.abs(((y * 14 - a * 1.6 + .5) % 1) - .5)
    n = cloud(120, 192, 3, 9)
    c = lerp(rgb('3f8a2c'), rgb('86c244'), np.clip(.45 + .22 * n + .35 * v, 0, 1))
    c = lerp(c, rgb('b9dd74'), .55 * ss(.07, .0, v) * ss(1, .5, a))
    c = lerp(c, rgb('d3e79a'), .85 * ss(.045, .012, a))
    c = lerp(c, rgb('2d6b24'), .5 * ss(.82, 1, a))
    return brushed(c, 121, .04), v * 6 + ss(.06, 0, a) * 4


def plain():
    n = cloud(130, 64, 3, 24)
    return np.clip(np.full((N, 64, 3), .90) * (1 + .035 * n)[..., None], 0, 1), .25 * n


def normal(h):
    gy, gx = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2, np.gradient(h, axis=1)
    n = np.stack([-gx * .5, gy * .5, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


def main(out):
    os.makedirs(out, exist_ok=True)
    C, H = np.zeros((N, N, 3)), np.zeros((N, N, 3))
    for k, f in dict(bark=bark, board=board, withe=withe, rope=rope, leaf=leaf, plain=plain).items():
        a, b = STRIPS[k]
        c, h = f()
        C[:, a:b], H[:, a:b] = c, h if h.ndim == 3 else normal(h)
    Image.fromarray((np.clip(C, 0, 1) * 255).astype('uint8')).save(f'{out}/le_trim_basecolor.jpg', quality=94)
    Image.fromarray((np.clip(H, 0, 1) * 255).astype('uint8')).save(f'{out}/le_trim_normal.png')


if __name__ == '__main__':
    main(sys.argv[1])
