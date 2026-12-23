"""Ko-Koro's ice and snow: pictures that repeat every 4 m, 1024 across, shared by all the village is built of. Painted, not scanned
(the owner: "remember to use semi stylized textures like for the rest of the textures present in game"): broad soft shapes, a few
clear strokes, colour laid in flat patches with soft edges (a Kuwahara filter, the way a brush would), little fine noise.

    python3 tools/landmarks/ko_masonry.py <out_dir> [--only=carved,...]

    ko_carved  packed snow turning to ice, smoothed by hand            huts, towers, the Sanctum, the gate's frame
    ko_ice     a glacier's own ice: bands, flutes, deep clear places   the glaciers, the wall, the chasm, the bridges
    ko_snow    snow: shallow drifts                                    caps, ledges, terraces, banks
    ko_path    trodden snow, small cracks with ice showing in them     streets, squares
    ko_floor   a frozen sheet with long white streaks                  the plaza's middle, the pool, the hall
    ko_bark    spruce bark                                             the logs of the Sanctum's fire
Outputs: <out_dir>/ko_<kind>_{basecolor.jpg,normal.png,orm.png} (occlusion, roughness, metalness)."""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

N, T = 1024, 4.0                                                      # (po_masonry.py paints with the same brushes)
W = 'wrap'
rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], float) / 255
SNOW, SHADE = rgb('f4f9fd'), rgb('c9e0ee')
PALE, LIGHT, MID, DEEP, DARK = rgb('e3f4f9'), rgb('c0e3ee'), rgb('8fc7db'), rgb('559fbd'), rgb('2b7391')


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    t = np.asarray(t)[..., None] if np.ndim(a) != np.ndim(t) or np.shape(a)[-1:] == (3,) else t
    return a * (1 - t) + b * t


def torus(seed, sx, sy=None, octaves=4, gain=0.5):
    """Noise that repeats, unit deviation: `sx`, `sy` waves across and up the tile (unlike: drawn out)."""
    sy = sy or sx
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(N) * N
    kx, ky = np.meshgrid(f, f)
    out = np.zeros((N, N))
    for o in range(octaves):
        k = np.hypot(kx / sx, ky / sy) / 2 ** o
        w = np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(N, N))) * np.exp(-(np.log2(np.maximum(k, 1e-6)) ** 2) / 0.4)))
        out += w / w.std() * gain ** o
    return out / out.std()


def brush(c, r=5):
    """A Kuwahara filter: each point takes the flattest of the four squares it is a corner of. Edges stay, noise goes flat."""
    lum = c.mean(-1)
    m = ndi.uniform_filter(lum, r, mode=W)
    v = ndi.uniform_filter(lum * lum, r, mode=W) - m * m
    av = np.stack([ndi.uniform_filter(c[..., i], r, mode=W) for i in range(3)], -1)
    best, out = np.full((N, N), 1e9), np.zeros_like(c)
    for dy in (-r // 2, r // 2):
        for dx in (-r // 2, r // 2):
            vv = np.roll(v, (dy, dx), (0, 1))
            k = vv < best
            best = np.where(k, vv, best)
            out[k] = np.roll(av, (dy, dx), (0, 1))[k]
    return out


def strokes(seed, n, long, wide, angle=None, spread=0.3, bend=0.12):
    """Soft lines laid over the tile: cracks, streaks. 0..1."""
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:N, 0:N] / N
    out = np.zeros((N, N))
    for _ in range(n):
        cx, cy, a = r.random(), r.random(), (r.uniform(0, np.pi) if angle is None else angle + r.normal() * spread)
        dx, dy = (x - cx + 0.5) % 1 - 0.5, (y - cy + 0.5) % 1 - 0.5
        u, v = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
        L, w = long * r.uniform(0.5, 1.4) / 2, wide * r.uniform(0.6, 1.5)
        v = v - bend * u * u / max(L, 1e-3) * r.choice((-1, 1)) - 0.004 * np.sin(u * 40 + cx * 9)
        t = np.clip(1 - np.abs(u) / L, 0, 1)
        out = np.maximum(out, np.exp(-(v / (w * (0.25 + 0.75 * t) + 1e-6)) ** 2) * smooth(0, 0.35, t) * r.uniform(0.5, 1))
    return out


def cells(seed, n, squash=1.0, bend=0.006):
    """Stones of an uneven floor (points and what lies nearest them, round the tile): the way to a joint, each stone's number."""
    r = np.random.default_rng(seed)
    p = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + 0.5 + r.uniform(-0.34, 0.34, (n * n, 2)) + [[0.0, 0.0]]) / n
    p[:, 0] += (np.repeat(np.arange(n), n) % 2) * 0.5 / n
    y, x = np.mgrid[0:N, 0:N] / N
    x, y = x + bend * torus(seed + 1, 4, octaves=2) * 0.6, y + bend * torus(seed + 2, 4, octaves=2) * 0.6
    d1, d2, who = np.full((N, N), 9.0), np.full((N, N), 9.0), np.zeros((N, N), int)
    for i, (px, py) in enumerate(p):
        d = np.hypot((x - px + 0.5) % 1 - 0.5, ((y - py + 0.5) % 1 - 0.5) * squash)
        near = d < d1
        d2 = np.where(near, d1, np.minimum(d2, d))
        d1 = np.where(near, d, d1)
        who[near] = i
    return (d2 - d1) * n / 2, who


def normal(h):
    """h in metres."""
    k = N / T / 2
    gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-gx, gy, np.ones_like(h)], -1)                       # (rows run down the picture, its green up)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def facets(seed, n, squash=1.0, bend=0.010):
    """The planes ice breaks and clouds along: 0..1, each plane its own tone running to lighter across it; and their edges."""
    d, who = cells(seed, n, squash, bend)
    r = np.random.default_rng(seed + 9)
    k = who.max() + 1
    y, x = np.mgrid[0:N, 0:N] / N
    a = r.uniform(0, 2 * np.pi, k)[who]
    g = np.cos(a) * np.sin(2 * np.pi * (x + r.random(k)[who])) + np.sin(a) * np.sin(2 * np.pi * (y + r.random(k)[who]))
    return np.clip(0.5 + 0.30 * (r.random(k)[who] * 2 - 1) + 0.16 * g, 0, 1), np.exp(-(d / 0.045) ** 2), d


def clear_ice(seed, clear=0.35, n=5, squash=0.8):
    """Ice as it is painted: planes of cloudy white and clear blue, lighter where two meet."""
    f, e, _ = facets(seed, n, squash)
    f2, e2, _ = facets(seed + 3, n * 2 + 1, squash)
    q = np.clip(0.62 * f + 0.26 * f2 + 0.12 * (0.5 + 0.22 * torus(seed + 1, 3, octaves=3)), 0, 1)
    q = np.clip((q - 0.5) * 1.35 + 0.56, 0, 1)
    c = lerp(lerp(MID, LIGHT, np.clip(q / 0.55, 0, 1)), PALE, np.clip((q - 0.55) / 0.40, 0, 1))
    c = lerp(c, DEEP, np.clip((0.34 - q) / 0.34, 0, 1) * clear)
    c = lerp(c, SNOW, 0.34 * e + 0.14 * e2)
    return c, q


def ice():
    # seen from far and laid large (ko_ice.py UV): broad upright planes, cloudy white to clear blue, a white line where two meet; soft
    # strokes down the face; hardly a band across. Quiet: the glacier's own shape does the rest
    f, e, d = facets(37, 4, 0.30, 0.016)
    f2, e2, _ = facets(33, 8, 0.26, 0.014)
    grain = 0.5 + 0.22 * torus(34, 9, 1.1, 3)                          # (the brush, drawn down)
    q = np.clip(0.52 * f + 0.22 * f2 + 0.26 * grain, 0, 1)
    q = np.clip((q - 0.5) * 1.35 + 0.60, 0, 1)
    c = lerp(lerp(MID, LIGHT, np.clip(q / 0.45, 0, 1)), PALE, np.clip((q - 0.45) / 0.45, 0, 1))
    c = lerp(c, DEEP, 0.30 * np.clip((0.26 - q) / 0.26, 0, 1))
    c = lerp(c, SNOW, 0.34 * e + 0.12 * e2)
    c = lerp(c, SNOW, 0.45 * strokes(35, 9, 0.45, 0.0030, angle=1.50, spread=0.16))
    c = lerp(c, DEEP, 0.22 * strokes(36, 5, 0.50, 0.0045, angle=1.45, spread=0.2))
    H = 0.070 * f + 0.026 * f2 + 0.030 * smooth(0, 0.5, d) + 0.010 * torus(38, 8, 1.2, octaves=2)
    return brush(c, 7), H, 1 - 0.12 * (1 - q), 0.40 + 0.25 * q


def snow():
    a, b = torus(41, 2, 3, 3), torus(42, 7, 4, 2)
    c = lerp(SNOW, SHADE, np.clip(0.22 + 0.13 * a + 0.07 * b, 0, 0.55))
    return brush(c, 9), 0.012 * a + 0.004 * b, np.ones((N, N)), np.full((N, N), 0.92)


def floor():
    """A frozen sheet: clear and clouded, cracks running every way in it."""
    ice, q = clear_ice(71, 0.6, 3, 1.0)
    ice = lerp(ice, DEEP, 0.26)
    d, _ = cells(72, 4, 1.0, 0.012)
    s = np.maximum(np.exp(-(d / 0.014) ** 2) * smooth(-0.4, 0.8, torus(73, 3, octaves=2)), 0.8 * strokes(75, 12, 0.30, 0.0030, spread=1.0, bend=0.3))
    haze = np.exp(-(d / 0.12) ** 2) * smooth(-0.2, 1.0, torus(76, 3, octaves=2))
    c = lerp(ice, PALE, 0.35 * haze)
    c = lerp(c, SNOW, 0.75 * s)
    H = 0.003 * torus(74, 3, octaves=2) - 0.004 * s
    return brush(c, 5), H, np.ones((N, N)), 0.24 + 0.3 * s


def carved():
    """Packed snow turning to ice, cut and smoothed by hand: no joint in it. Clouds of white and pale blue, the shallow hollows a blade left,
    clear seams where meltwater froze in a crack, a run or two down the face."""
    y, x = np.mgrid[0:N, 0:N] / N
    d, who = cells(81, 9, 0.62, 0.012)
    r = np.random.default_rng(82)
    k = who.max() + 1
    hollow = smooth(0.0, 0.55, d) * (0.45 + 0.55 * r.random(k)[who])     # (scallops, wider than high)
    cloud = 0.5 + 0.24 * torus(83, 2.2, 3.0, 3) + 0.07 * torus(84, 9, 5, 2)
    q = np.clip(0.74 * cloud + 0.26 * (1 - hollow), 0, 1)
    c = lerp(SNOW, PALE, 0.8 * smooth(0.30, 0.68, q))
    c = lerp(c, LIGHT, 0.40 * smooth(0.56, 0.84, q))
    c = lerp(c, SNOW, 0.45 * np.exp(-(d / 0.10) ** 2))                    # (the ridge between two hollows catches the light)
    seam = strokes(86, 7, 0.60, 0.0050, spread=0.9, angle=0.9, bend=0.3)
    c = lerp(c, MID, 0.42 * seam)
    c = lerp(c, SNOW, 0.6 * strokes(87, 9, 0.34, 0.0024, spread=1.2, angle=0.7))
    H = -0.016 * hollow + 0.007 * torus(88, 5, 3, 3) - 0.007 * seam
    return brush(c, 7), H, np.ones((N, N)), 0.62 + 0.22 * (1 - q)


def path():
    """Snow trodden smooth and hard; a few thin cracks have opened in it, no way more than another, and where they gape the ice under it shows."""
    a, b = torus(91, 2, octaves=3), torus(92, 6, octaves=2)
    c = lerp(SNOW, SHADE, np.clip(0.16 + 0.09 * a + 0.04 * b, 0, 0.40))
    d, _ = cells(93, 4, 1.0, 0.012)
    d2, _ = cells(97, 7, 1.0, 0.010)
    some = smooth(0.15, 0.95, torus(94, 2.2, octaves=2))                 # (most of it is whole)
    some2 = smooth(0.65, 1.35, torus(98, 2.6, octaves=2))
    wide = 0.016 + 0.060 * smooth(0.7, 2.0, torus(99, 5, octaves=2)) + 0.006 * torus(96, 26, octaves=3)
    ice = np.maximum(smooth(wide * 1.12, wide * 0.80, d) * smooth(0.35, 0.6, some), smooth(0.030, 0.014, d2) * smooth(0.45, 0.7, some2) * 0.85)
    edge = np.maximum(np.exp(-(np.maximum(d - wide, 0) / 0.07) ** 2) * some, np.exp(-(d2 / 0.06) ** 2) * some2 * 0.7) * (1 - ice)
    clear, _ = clear_ice(95, 0.4, 5, 1.0)
    clear = lerp(clear, MID, 0.40)
    c = lerp(c, LIGHT, 0.32 * edge)
    c = lerp(c, clear, 0.90 * ice)
    H = 0.006 * a + 0.0015 * b - 0.016 * ice - 0.004 * edge
    return brush(c, 5), H, np.ones((N, N)), 0.90 - 0.55 * ice


def bark():
    """Spruce bark: small plates, scaly, red-brown to grey, dark in their joints (the logs of the Sanctum's fire)."""
    d, who = cells(111, 13, 0.62, 0.012)
    r = np.random.default_rng(112)
    k = r.random(who.max() + 1)[who]
    a = torus(113, 14, 5, 3)
    c = lerp(np.array([0.42, 0.32, 0.25]), np.array([0.60, 0.49, 0.40]), np.clip(0.2 + 0.6 * k + 0.12 * a, 0, 1))
    c = lerp(np.array([0.22, 0.16, 0.13]), c, smooth(0.02, 0.22, d))
    H = 0.012 * smooth(0.0, 0.25, d) + 0.002 * a
    return brush(c, 5), H, 1 - 0.4 * (1 - smooth(0.02, 0.2, d)), np.full((N, N), 0.93)


KINDS = {'bark': bark, 'carved': carved, 'path': path, 'ice': ice, 'snow': snow, 'floor': floor}


def paint(kinds, prefix):
    out = sys.argv[1]
    only = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None)
    os.makedirs(out, exist_ok=True)
    for k in only or kinds:
        c, h, ao, rough = kinds[k]()
        save = lambda a, e: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{out}/{prefix}_{k}_{e}', quality=95)
        # (row 0 of a picture is its top: v = 1)
        save(c, 'basecolor.jpg')
        save(normal(h) * 0.5 + 0.5, 'normal.png')
        save(np.stack([ao, rough, np.zeros((N, N))], -1), 'orm.png')
        print(k, 'mean', (c.mean((0, 1)) * 255).round(), 'relief m', round(float(h.min()), 3), round(float(h.max()), 3), flush=True)


if __name__ == '__main__':
    paint(KINDS, 'ko')
