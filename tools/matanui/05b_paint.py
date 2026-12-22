"""
Step 5b: the ground's textures painted (after step 5; before 10_compress.mjs).

    python3 tools/matanui/05b_paint.py --from=<sheet of step 5> [--out=assets/world/matanui/ground.webp] [--only=...]

The owner's references (Genshin Impact) and miHoYo's own account of it (GDC 2021: rock given brushwork, each layer of
texture stylized) agree: the ground is colour washes and brush marks, never a photograph's grain. Step 5's sheet is
photographs graded to each material's mean; the game used to cut each into two flat tones, which drew camouflage and
tiger stripes over the island. Here every cell of that sheet is painted instead, in the sheet's own layout:

  soft ground (grass, sand, soil, snow, ash, gravel...)  the photograph's forms laid in dabs by a Kuwahara filter (flat
                strokes with clean edges, no grain), its contrast brought to a small even spread (SPREAD), its dark dabs
                a little cooler and its light ones a little warmer (HUE); broad light and shade taken out, so no repeat
                shows
  rock          drawn: big planes in upright columns with lit edges, dark seams and brush streaks (`rock`), beds of
                strata for the desert's (`beds`); periodic over the cell, u along a face and v up it. The cliffs' models
                (tools/cliffs) are painted with these same cells
Heights are painted likewise: blended ground meets along dabs. Seeded: the same sheet in, the same sheet out.
"""
import sys
from importlib import import_module

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

T = import_module('05_textures')
S, PITCH, G = T.SIZE, T.PITCH, T.GUTTER
OPT = dict(a[2:].split('=', 1) for a in sys.argv[1:] if '=' in a)

# how far the dabs' lightness strays from the mean (OKLab L, one standard deviation) and the dabs' size (px)
SPREAD = {'sand_beach': (0.010, 5), 'sand_dune': (0.009, 9), 'earth_dry': (0.020, 5), 'grass': (0.026, 4), 'jungle_floor': (0.026, 4),
          'mud': (0.024, 5), 'ash': (0.011, 9), 'lava_crust': (0.045, 4), 'snow': (0.007, 9), 'ice': (0.024, 5), 'gravel': (0.030, 3),
           'sand_wet': (0.014, 6), 'shore_rocks': (0.030, 4), 'forest_soil': (0.020, 5), 'mud_leaves': (0.026, 4),
          'roots': (0.032, 4), 'moss': (0.026, 4), 'snow_rock': (0.030, 5), 'crust_cracked': (0.045, 3), 'scoria': (0.024, 4),
          'desert_gravel': (0.014, 5), 'sediment': (0.020, 5), 'alpine_soil': (0.022, 5), 'sand_dark': (0.010, 8), 'grass_ground': (0.024, 4),
          'grass_sparse': (0.024, 4), 'soil_trail': (0.018, 5), 'grass_rock': (0.026, 5), 'gray_rocks': (0.034, 3), 'sand_coast': (0.011, 6),
          'forest_leaves': (0.028, 4)}
# the drawn rock: columns across the cell, how much taller than wide, tone between planes, seams, strata (beds up the cell, their tone)
ROCK = {'sandstone': dict(n=5, tall=1.5, plane=0.030, seam=0.10, beds=7, bed=0.030), 'canyon_strata': dict(n=5, tall=1.3, plane=0.030, seam=0.10, beds=10, bed=0.045),
        'cliff_tan': dict(n=6, tall=2.4, plane=0.034, seam=0.12, beds=4, bed=0.014), 'basalt': dict(n=8, tall=3.6, plane=0.036, seam=0.13, beds=0, bed=0),
        'basalt_scree': dict(n=11, tall=1.0, plane=0.034, seam=0.10, beds=0, bed=0), 'rock_alpine': dict(n=6, tall=2.2, plane=0.040, seam=0.12, beds=3, bed=0.010),
        'rock_brown': dict(n=6, tall=1.8, plane=0.034, seam=0.11, beds=3, bed=0.012), 'cave_rock': dict(n=6, tall=1.8, plane=0.032, seam=0.11, beds=4, bed=0.012),
        'mossy_outcrop': dict(n=6, tall=2.2, plane=0.036, seam=0.12, beds=2, bed=0.008), 'scree': dict(n=11, tall=1.0, plane=0.036, seam=0.10, beds=0, bed=0)}
HUE = 0.010                              # OKLab b: how much warmer a light dab is than a dark one


def kuwahara(img, r, passes=2):
    """Flat dabs with clean edges: each pixel takes the mean of the calmest of its eight neighbouring windows (wrapped)."""
    a = np.asarray(img, float)
    if a.ndim == 2:
        a = a[..., None]
    for _ in range(passes):
        k = 2 * r + 1
        m = np.stack([ndi.uniform_filter(a[..., c], k, mode='wrap') for c in range(a.shape[2])], -1)
        q = np.stack([ndi.uniform_filter(a[..., c] ** 2, k, mode='wrap') for c in range(a.shape[2])], -1)
        var = np.maximum(q - m * m, 0).sum(-1)
        best, out = None, None
        for dy, dx in ((-r, -r), (-r, r), (r, -r), (r, r), (0, int(1.4 * r)), (0, -int(1.4 * r)), (int(1.4 * r), 0), (-int(1.4 * r), 0)):
            v, mm = np.roll(var, (dy, dx), (0, 1)), np.roll(m, (dy, dx), (0, 1))
            if best is None:
                best, out = v.copy(), mm.copy()
            else:
                w = v < best
                best[w], out[w] = v[w], mm[w]
        a = out
    return a[..., 0] if np.asarray(img).ndim == 2 else a


def noise(rng, cycles, stretch=(1.0, 1.0), octaves=3):
    """Periodic smooth noise, about `cycles` forms across the cell (u, v stretched), unit spread."""
    f = np.zeros((S, S), complex)
    ky, kx = np.meshgrid(np.fft.fftfreq(S, 1 / S), np.fft.fftfreq(S, 1 / S), indexing='ij')
    out = np.zeros((S, S))
    for o in range(octaves):
        c = cycles * 2 ** o
        k = np.hypot(kx * stretch[0], ky * stretch[1])
        f = (rng.standard_normal((S, S)) + 1j * rng.standard_normal((S, S))) * np.exp(-0.5 * ((k - c) / (0.35 * c + 0.4)) ** 2)
        n = np.fft.ifft2(f).real
        out += n / n.std() * 0.5 ** o
    return out / out.std()


def rock(name, seed, n, tall, plane, seam, beds, bed):
    """A painted rock face, periodic: (lightness offset, height 0..1). Upright planes, their lit edges, seams, streaks."""
    rng = np.random.default_rng(seed)
    vv, uu = np.mgrid[0:S, 0:S] / S                                   # v down the picture; the game reads v up: signs below allow for it
    warp_u, warp_v = noise(rng, 3) * 0.016, noise(rng, 3) * 0.02
    rows = max(2, int(round(n / tall)))
    pts = np.array([((i + rng.uniform(0.1, 0.9) + (j % 2) * 0.5) / n % 1, (j + rng.uniform(0.05, 0.95)) / rows) for j in range(rows) for i in range(n)])
    d1, d2, own = np.full((S, S), 9.0), np.full((S, S), 9.0), np.zeros((S, S), int)
    for i, (pu, pv) in enumerate(pts):
        du = (uu + warp_u - pu + 0.5) % 1 - 0.5
        dv = ((vv + warp_v - pv + 0.5) % 1 - 0.5) / tall
        dd = np.maximum(np.abs(du) * 0.92 + np.abs(dv) * 0.35, np.hypot(du, dv) * 0.86)   # (planes with corners, not bubbles)
        near = dd < d1
        d2 = np.where(near, d1, np.minimum(d2, dd))
        own[near] = i
        d1 = np.where(near, dd, d1)
    gap = (d2 - d1) * n                                               # 0 on a seam .. about 1 in a plane's middle
    tone, tu, tv = rng.normal(0, 1, len(pts)), rng.uniform(-1, 1, len(pts)), rng.uniform(-1, 1, len(pts))
    du = (uu + warp_u - pts[own, 0] + 0.5) % 1 - 0.5
    dv = (vv + warp_v - pts[own, 1] + 0.5) % 1 - 0.5
    L = plane * (0.75 * tone[own] + 2.2 * n * (tu[own] * du) + 1.4 * rows * (tv[own] * dv))
    sm = ndi.gaussian_filter(gap, 1.2, mode='wrap')
    dark = np.exp(-(sm / 0.085) ** 2) * np.clip(0.55 + 0.6 * noise(rng, 5), 0.05, 1)       # (a seam opens and closes along its way)
    lit = np.clip(np.roll(sm, 5, 1) - np.roll(sm, -5, 1) + 0.7 * (np.roll(sm, 5, 0) - np.roll(sm, -5, 0)), -0.5, 0.5)
    L = L - seam * dark + 0.085 * np.clip(lit, 0, 1) * np.exp(-(sm / 0.3) ** 2) * 1.6
    L += noise(rng, 9, (1.0, 5.0), 2) * plane * 0.42                   # brush streaks down the face
    L += noise(rng, 14, (1.0, 1.0), 2) * plane * 0.16
    H = 0.35 + 0.35 * np.clip(sm, 0, 1) + 0.11 * tone[own] * 0.6 - 0.35 * dark
    if beds:
        b = vv * beds + noise(rng, 3, (1.0, 2.0)) * 0.16
        lay = rng.normal(0, 1, beds)
        i0, fr = np.floor(b).astype(int) % beds, b % 1
        t = np.clip((fr - 0.86) / 0.14, 0, 1)
        t = t * t * (3 - 2 * t)
        v = lay[i0] * (1 - t) + lay[(i0 + 1) % beds] * t
        L += bed * v - bed * 1.1 * np.exp(-((fr - 0.95) / 0.05) ** 2) * np.clip(0.5 + 0.6 * noise(rng, 4), 0, 1)
        H += 0.07 * v
    L = kuwahara(L, 3, 2) * 0.8 + L * 0.2
    return L - L.mean(), np.clip(H, 0, 1)


def colour(name, mean, L):
    """The painted cell: the material's mean in OKLab, lighter and warmer or darker and cooler by L (its mean kept)."""
    lab = np.zeros((S, S, 3)) + T.srgb_to_oklab(np.array(mean, float) / 255.0)
    k = np.clip(L / 0.06, -1.6, 1.6)
    lab[..., 0] += L
    lab[..., 2] += HUE * k
    lab[..., 1] += HUE * 0.25 * k
    out = T.oklab_to_srgb(lab)
    for _ in range(3):
        out = np.clip(out * (np.array(mean, float) / 255.0 / out.mean((0, 1))), 0, 1)
    return out


def cell(sheet, slot):
    r, c = divmod(slot, T.COLS)
    return sheet[r * PITCH + G:r * PITCH + G + S, c * PITCH + G:c * PITCH + G + S].astype(float) / 255.0


def put(sheet, slot, pic):
    r, c = divmod(slot, T.COLS)
    p = np.pad(np.clip(np.round(pic * 255), 0, 255).astype(np.uint8), ((G, G), (G, G), (0, 0)), mode='wrap')
    sheet[r * PITCH:r * PITCH + PITCH, c * PITCH:c * PITCH + PITCH] = p


def main():
    src = np.asarray(Image.open(OPT['from']).convert('RGB'))
    out = src.copy()
    only = OPT.get('only', '').split(',') if OPT.get('only') else None
    for m, name, mean in T.MATERIALS:
        if only and name not in only or name == 'paving':                  # (the flags: drawn by step 5, their joints kept)
            if name == 'paving':
                lab = T.srgb_to_oklab(cell(src, m))
                put(out, m, colour(name, mean, (kuwahara(lab[..., 0], 1, 1) - lab[..., 0].mean()) * 0.6))
            continue
        if name in ROCK:
            L, H = rock(name, 900 + m, **ROCK[name])
        else:
            spread, r = SPREAD[name]
            lab = T.srgb_to_oklab(cell(src, m))
            l = lab[..., 0]
            l = l - ndi.gaussian_filter(l, 60, mode='wrap')                # (no broad light and shade: nothing to see repeat)
            l = kuwahara(ndi.gaussian_filter(l, 1.0, mode='wrap'), r, 2)
            l = ndi.gaussian_filter(l, 0.7, mode='wrap')
            l = np.clip((l - l.mean()) / max(l.std(), 1e-6), -2.2, 2.2)
            L = l * spread
            H = cell(src, T.HEIGHT_SLOT + m)[..., 0]
            H = 0.5 + (ndi.gaussian_filter(kuwahara(H, r, 2), 1.6, mode='wrap') - H.mean()) * 0.55   # (soft: the game takes its bump from it)
        put(out, T.COLOUR_SLOT + m, colour(name, mean, L))
        put(out, T.HEIGHT_SLOT + m, np.repeat(H[..., None], 3, 2))
    for s in (T.MEDIUM_SLOT, T.MEDIUM_SLOT + 1):                          # the medium forms: broad washes, no detail
        c = cell(src, s)
        k = np.stack([kuwahara(ndi.gaussian_filter(c[..., i], 5, mode='wrap'), 9, 2) for i in range(3)], -1)
        put(out, s, k)
    f = OPT.get('out', T.W.OUT + '/ground-painted.webp')
    Image.fromarray(out).save(f, quality=int(OPT.get('quality', 82)), method=6)
    import os
    print('painted', f, round(os.path.getsize(f) / 1e6, 2), 'MB')
    if OPT.get('preview'):                                                # every cell tiled 2 x 2, small
        cols, w = 8, 230
        n = len(T.MATERIALS)
        P = Image.new('RGB', (cols * w, (n + cols - 1) // cols * w))
        for m, name, _ in T.MATERIALS:
            i = Image.fromarray((np.tile(cell(out, m), (2, 2, 1)) * 255).astype(np.uint8)).resize((w, w), Image.LANCZOS)
            T.ImageDraw.Draw(i).text((3, 3), name, fill=(255, 0, 0))
            P.paste(i, (m % cols * w, m // cols * w))
        P.save(OPT['preview'], quality=90)


if __name__ == '__main__':
    main()
