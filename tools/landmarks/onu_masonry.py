"""Onu-Koro's rock, earth and worked stone: pictures that repeat every 4 m, 1024 across, for the whole cavern and all that is built in
it. Painted with ko_masonry.py's brushes (broad soft shapes, flat patches of colour, little fine noise), not scanned.

    python3 tools/landmarks/onu_masonry.py <out_dir> --stones=<po_stones.py's npz> [--only=rock,...]

    onu_rock    the cavern's own rock: slate blue, broken along planes, a paler edge where two meet        walls, spikes, columns
    onu_hewn    the same worked by chisels, warm grey: a piece tints it                                    domes, drums, towers
    onu_block   blocks in courses                                                                          gates, plinths, terraces
    onu_slab    dressed stone, worn                                                                        treads, copings, frames
    onu_cobble  the Quaternius path stones laid close in dark earth                                        streets, squares
    onu_earth   trodden earth, a pebble here and there                                                     the cavern's floor
    onu_metal   beaten bronze, near white: a piece tints it                                                lamps, carts, rails
    onu_lava    the lake under the lightstone mine
Outputs: <out_dir>/onu_<kind>_{basecolor.jpg,normal.png,orm.png}."""
import os
import sys

import numpy as np
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ko_masonry import N, T, brush, cells, facets, lerp, paint, rgb, smooth, strokes, torus  # noqa: E402
import po_masonry as P  # noqa: E402

INK, DEEP, SLATE, STEEL, MIST = rgb('2c3342'), rgb('46526a'), rgb('64748c'), rgb('8797ac'), rgb('b9c6d2')
LOAM, EARTH, DUST, CLAY, BONE = rgb('43352f'), rgb('66524a'), rgb('8b7667'), rgb('a8927e'), rgb('d2c2ac')


def planes(seed, n, squash, lean=0.0):
    """Rock broken into flat faces, each turned its own way: how much light each takes (0..1), and its height."""
    d, who = cells(seed, n, squash, 0.010)
    k = who.max() + 1
    r = np.random.default_rng(seed + 5)
    y, x = np.mgrid[0:N, 0:N] / N
    cx, cy = (np.zeros(k) for _ in range(2))
    m = np.bincount(who.ravel(), minlength=k).clip(1)
    for out, q in ((cx, x), (cy, y)):                                       # (each face's middle, round the tile)
        z = np.angle(np.bincount(who.ravel(), np.cos(2 * np.pi * q).ravel(), k) + 1j * np.bincount(who.ravel(), np.sin(2 * np.pi * q).ravel(), k))
        out[:] = z / (2 * np.pi)
    dx, dy = (x - cx[who] + 0.5) % 1 - 0.5, (y - cy[who] + 0.5) % 1 - 0.5
    gx, gy = r.normal(0, 1, k)[who], r.normal(lean, 1, k)[who]
    return np.clip(0.5 + 0.22 * gy + 0.10 * gx + 0.8 * (gx * dx + gy * dy), 0, 1), (gx * dx + gy * dy) * n / 5, d


def rock():
    f, h, d = planes(101, 4, 1.35)
    f2, h2, d2 = planes(102, 9, 1.2)
    y = np.mgrid[0:N, 0:N][0] / N
    q = np.clip(0.62 * f + 0.30 * f2 + 0.05 * torus(103, 2, 3, 3) + 0.04, 0, 1)
    c = lerp(lerp(DEEP, SLATE, np.clip(q / 0.5, 0, 1)), lerp(STEEL, MIST, 0.25), np.clip((q - 0.5) / 0.5, 0, 1))
    c = lerp(c, lerp(DUST, STEEL, 0.4), 0.34 * smooth(0.3, 1.8, torus(104, 2, 2, 3)))      # browner in places
    lip = np.exp(-((d - 0.020) / 0.016) ** 2) * smooth(0.45, 0.8, f)       # only the faces turned up catch the light along their lip
    c = lerp(c, MIST, 0.24 * lip)
    c = lerp(c, INK, 0.36 * np.exp(-(d / 0.012) ** 2) * smooth(0.6, 0.3, f))
    k = strokes(106, 13, 0.16, 0.0024, spread=1.1)
    c = lerp(c, INK, 0.42 * k)
    y = c @ np.array([0.30, 0.55, 0.15])
    c = lerp(c, y[..., None] * np.array([0.98, 1.0, 1.06]), 0.50) * 0.94                      # (rock, not ice: half its blue goes)
    H = 0.075 * h + 0.030 * h2 - 0.012 * k + 0.004 * torus(107, 10, octaves=3)
    return brush(c, 7), H, 1 - 0.28 * k, np.full((N, N), 0.90)


def hewn():
    # dressed with a point: soft planes, each with its own straight, close, slanting tool marks
    f, h, _ = planes(111, 6, 1.3)
    d, who = cells(112, 7, 1.15, 0.012)
    k = who.max() + 1
    r = np.random.default_rng(113)
    y, x = np.mgrid[0:N, 0:N] / N
    mid = []
    for q in (x, y):                                                        # (each patch's middle, round the tile)
        z = np.bincount(who.ravel(), np.cos(2 * np.pi * q).ravel(), k) + 1j * np.bincount(who.ravel(), np.sin(2 * np.pi * q).ravel(), k)
        mid.append(np.angle(z) / (2 * np.pi))
    dx, dy = (x - mid[0][who] + 0.5) % 1 - 0.5, (y - mid[1][who] + 0.5) % 1 - 0.5
    way = r.uniform(0.45, 1.15, k)[who] * np.where(r.random(k) < 0.5, 1, -1)[who]
    u, v = dx * np.cos(way) - dy * np.sin(way), dx * np.sin(way) + dy * np.cos(way)
    line = np.floor(u * 34)
    broke = np.sin(v * 38 + line * 2.4) + 0.6 * np.sin(v * 17 + line * 5.1)            # (a stroke ends, the next begins)
    cut = np.exp(-(((u * 34) % 1 - 0.5) / 0.17) ** 2) * smooth(-0.2, 0.7, broke) * smooth(0.02, 0.12, d) * r.uniform(0.35, 1.0, k)[who]
    c = lerp(DUST, BONE, np.clip(0.20 + 0.40 * f + 0.16 * r.random(k)[who] + 0.07 * torus(115, 3), 0, 1))
    c = lerp(c, lerp(EARTH, DUST, 0.4), 0.30 * cut)
    crack = strokes(116, 9, 0.16, 0.0022)
    c = lerp(c, LOAM, 0.45 * crack)
    H = 0.030 * h - 0.010 * cut - 0.010 * crack
    return brush(c, 4), H, 1 - 0.16 * cut - 0.3 * crack, np.full((N, N), 0.90)


def recolour(kind, stops, seed):
    """One of Po-Koro's pictures in this cavern's colours: its light and dark kept, their colour by `stops` (dark to light)."""
    c, H, ao, rough = kind()
    y = c @ np.array([0.30, 0.55, 0.15])
    lo, hi = np.quantile(y, 0.01), np.quantile(y, 0.99)
    y = np.clip((y - lo) / (hi - lo), 0, 1)
    at = np.linspace(0, 1, len(stops))
    c = np.stack([np.interp(y, at, [s[i] for s in stops]) for i in range(3)], -1)
    return lerp(c, SLATE, 0.12 * np.clip(torus(seed, 3, octaves=3), 0, 1)), H, ao, rough


def block():
    return recolour(P.block, [LOAM, EARTH, DUST, lerp(DUST, STEEL, 0.55), CLAY, BONE], 121)


def slab():
    f, h, _ = planes(125, 5, 1.0)
    c = lerp(CLAY, BONE, np.clip(0.30 + 0.34 * f + 0.10 * torus(122, 3, 4, 3), 0, 1))
    c = lerp(c, STEEL, 0.26 * smooth(0.0, 1.6, torus(123, 2, 3, 3)))
    k = strokes(124, 12, 0.18, 0.0020)
    c = lerp(c, LOAM, 0.45 * k)
    return brush(c, 7), 0.010 * h + 0.004 * torus(126, 5, octaves=3) - 0.007 * k, 1 - 0.3 * k, np.full((N, N), 0.84)


def cobble():
    c, H, ao, rough = P.gravel()
    y = c @ np.array([0.30, 0.55, 0.15])
    at = np.quantile(y, [0, 0.15, 0.40, 0.65, 0.88, 1.0])
    ramp = [LOAM, EARTH, lerp(DUST, SLATE, 0.5), lerp(DUST, STEEL, 0.6), lerp(CLAY, STEEL, 0.5), lerp(BONE, MIST, 0.4)]
    c = np.stack([np.interp(y, at, [s[i] for s in ramp]) for i in range(3)], -1)
    return c, H, ao, rough


def earth():
    a, b = torus(131, 2, 3, 3), torus(132, 6, 9, 3)
    c = lerp(EARTH, DUST, np.clip(0.42 + 0.20 * a + 0.12 * b, 0, 1))
    c = lerp(c, SLATE, 0.22 * smooth(0.2, 1.6, torus(133, 3, 2, 3)))
    H, ao = 0.012 * a + 0.006 * b, np.ones((N, N))
    r = np.random.default_rng(134)
    for n, share, size in ((9, 0.80, 0.030), (17, 0.76, 0.018), (31, 0.80, 0.010)):         # stones trodden in, three sizes
        d, who = cells(135 + n, n, 1.0, 0.004)
        pick = r.random(who.max() + 1)[who] > share
        peb = smooth(0.30, 0.52, d) * pick
        c = lerp(c, LOAM, 0.40 * smooth(0.18, 0.36, d) * pick * (1 - peb))
        c = lerp(c, lerp(SLATE, CLAY, r.random(who.max() + 1)[who]) * 1.08, 0.88 * peb)
        H = H + size * peb
    return brush(np.clip(c, 0, 1), 5), H, ao, np.full((N, N), 0.95)


def metal():
    d, e, _ = facets(141, 13, 1.0, 0.006)
    c = lerp(rgb('b9a58c'), rgb('efe0c4'), np.clip(0.2 + 0.6 * d + 0.08 * torus(142, 3), 0, 1))
    c = lerp(c, rgb('6a7f78'), 0.35 * smooth(0.9, 2.0, torus(143, 4, octaves=3)))          # verdigris
    return brush(c, 5), 0.010 * d, np.ones((N, N)), np.full((N, N), 0.45)


def lava():
    d, who = cells(151, 5, 1.0, 0.030)
    hot = np.exp(-(d / 0.13) ** 2) + 0.5 * smooth(0.6, 1.8, torus(152, 4, octaves=3))
    c = lerp(rgb('5a1408'), rgb('e8480c'), np.clip(hot * 1.2 + 0.25, 0, 1))
    c = lerp(c, rgb('ffc23c'), np.clip(hot - 0.45, 0, 1) * 1.2)
    return brush(np.clip(c, 0, 1), 7), 0.02 * (1 - hot), np.ones((N, N)), np.full((N, N), 0.8)


KINDS = {'rock': rock, 'hewn': hewn, 'block': block, 'slab': slab, 'cobble': cobble, 'earth': earth, 'metal': metal, 'lava': lava}
if __name__ == '__main__':
    paint(KINDS, 'onu')
