"""
THE RELIEF'S TONE: WHAT A WEAKER BUMP MUST GIVE BACK (TA_KORO_PERFORMANCE_REGRESSION.md, "The noisy terrain").

    python3 tools/matanui/bumptone.py [--sheet=assets/world/matanui/ground.webp] [--full=0.2] [--weak=0.05]

The terrain shader tilts each pixel's normal by the screen-space slope of the ground texture's height (alpha x
CONFIG.matanui.terrain.bump m; terrainMaterial.js FRAG_NORMAL). Besides the relief's light and shade, those tilts
darken the ground on average: a surface of random slopes turns less of itself to the sun than a flat one. At 0.2 m
the tilts also speckled the ground (the regression report's grain experiment); at 0.05 m they no longer do, but the
ground they leave is brighter. This tool measures how much brighter, so that the shader can darken it back by the
same amount (terrainMaterial.js reliefTone, CONFIG.matanui.terrain.tone).

For each material's height (the ground sheet's layers as loader.js groundLayers makes them; the layout from
assets/world/matanui/gpu/gpu.json) and each mip level 0..6 (each a 2 x 2 box of the one before, as the GPU makes
them): the mean Lambert light of the height field tilted by its slopes between neighbouring texels, under the
island's baked sun (island.json `sun`) turned to 8 azimuths, flat ground = 1. C(L) = that light at --full m over
that at --weak m. One falloff is then fitted to every material at once, by least squares over a grid:

    C(m, L) ~ 1 - A[m] * (1 - smoothstep(lo, hi, log2(tile[m] / size * 2^L)))

(log2 of the metres a texel of level L covers: the pixel's own ground footprint, where the GPU reads that level).
It prints [lo, hi] and each material's A, as CONFIG.matanui.terrain.tone wants them, and each one's worst miss.
It writes nothing and judges nothing.
"""
import argparse
import json
import math
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
LEVELS = 7          # mip levels 0..6 (512 .. 8 texels): past them a pixel covers more than the relief's forms
AZIMUTHS = 8


def heights(sheet, layout):
    """Each material's height (0..1) from the ground sheet: slot count + l's grey (loader.js groundLayers)."""
    size, cols, count, gutter = layout['size'], layout['cols'], layout['count'], layout['gutter']
    pitch = size + 2 * gutter
    out = []
    for l in range(count):
        k = count + l
        x0, y0 = (k % cols) * pitch + gutter, (k // cols) * pitch + gutter
        out.append(sheet[y0:y0 + size, x0:x0 + size].astype(np.float64) / 255.0)
    return out


def half(h):
    """The next mip level: each texel the mean of the 2 x 2 it covers."""
    return 0.25 * (h[0::2, 0::2] + h[1::2, 0::2] + h[0::2, 1::2] + h[1::2, 1::2])


def light(h, bump, texel, sun):
    """The mean Lambert light of height field h (0..1, x bump m; texels `texel` m apart, wrapping) under the sun
    `sun` (x, y, z, unit) turned to AZIMUTHS azimuths, over that of flat ground."""
    gx = (np.roll(h, -1, 1) - h) * (bump / texel)
    gz = (np.roll(h, -1, 0) - h) * (bump / texel)
    inv = 1.0 / np.sqrt(1.0 + gx * gx + gz * gz)
    flat = math.hypot(sun[0], sun[2])
    total = 0.0
    for k in range(AZIMUTHS):
        az = k * 2.0 * math.pi / AZIMUTHS
        lx, lz = flat * math.cos(az), flat * math.sin(az)
        total += float(np.maximum(0.0, (-gx * lx + sun[1] - gz * lz) * inv).mean()) / sun[1]
    return total / AZIMUTHS


def ratios(h, tile, full, weak, sun):
    """C(L), L = 0..LEVELS-1: the light at the full bump over that at the weak one, on each mip level of h."""
    out = []
    for lv in range(LEVELS):
        texel = tile / h.shape[0]
        out.append(light(h, full, texel, sun) / light(h, weak, texel, sun))
        h = half(h)
    return out


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def fit(foot, c, centres=None, widths=None):
    """The falloff [lo, hi] (log2 m) and per-row amounts A best fitting 1 - c ~ A * (1 - smoothstep(lo, hi, foot)),
    least squares over every row at once. foot, c: arrays (materials x levels). Returns (lo, hi, A, worst miss per
    row)."""
    centres = np.arange(-8.0, -1.0 + 1e-9, 0.05) if centres is None else centres
    widths = np.arange(0.5, 5.0 + 1e-9, 0.05) if widths is None else widths
    loss = 1.0 - np.asarray(c)
    best = None
    for cc in centres:
        for w in widths:
            f = 1.0 - smoothstep(cc - w, cc + w, foot)
            den = (f * f).sum(axis=1)
            a = np.clip(np.where(den > 0, (f * loss).sum(axis=1) / np.maximum(den, 1e-12), 0.0), 0.0, 1.0)
            err = float(((loss - a[:, None] * f) ** 2).sum())
            if best is None or err < best[0]:
                best = (err, cc - w, cc + w, a, np.abs(loss - a[:, None] * f).max(axis=1))
    return best[1], best[2], best[3], best[4]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[1].strip())
    ap.add_argument('--sheet', default=os.path.join(ROOT, 'assets/world/matanui/ground.webp'))
    ap.add_argument('--island', default=os.path.join(ROOT, 'assets/world/matanui/island.json'))
    ap.add_argument('--gpu', default=os.path.join(ROOT, 'assets/world/matanui/gpu/gpu.json'), help='the sheet layout (its ground.sheet)')
    ap.add_argument('--full', type=float, default=0.2, help='the bump (m) whose tone is kept')
    ap.add_argument('--weak', type=float, default=0.05, help='the bump (m) the game draws')
    a = ap.parse_args()
    with open(a.island) as f:
        island = json.load(f)
    with open(a.gpu) as f:
        layout = json.load(f)['ground']['sheet']
    sun = np.asarray(island['sun'], dtype=np.float64)
    sun = sun / np.linalg.norm(sun)
    sheet = np.asarray(Image.open(a.sheet).convert('RGB'))[:, :, 0]
    hs = heights(sheet, layout)
    mats = sorted((m for m in island['materials'] if m['id'] < len(hs)), key=lambda m: m['id'])
    size = layout['size']
    foot = np.array([[math.log2(m['tile'] / size * (1 << lv)) for lv in range(LEVELS)] for m in mats])
    c = np.array([ratios(hs[m['id']], m['tile'], a.full, a.weak, sun) for m in mats])
    lo, hi, amount, miss = fit(foot, c)
    print(f'bump {a.full} m -> {a.weak} m, sun {math.degrees(math.asin(sun[1])):.1f} deg up; C(L), L = 0..{LEVELS - 1}:')
    for m, row, am, ms in zip(mats, c, amount, miss):
        print(f'  {m["id"]:2} {m["name"]:14} {m["tile"]:5.2f} m  ' + ' '.join(f'{v:.3f}' for v in row) + f'   A {am:.3f}  worst miss {ms:.3f}')
    print(f'falloff: [{lo:.2f}, {hi:.2f}] (log2 m: {2 ** lo * 100:.2f} cm to {2 ** hi * 100:.2f} cm a pixel)')
    print('amount: { ' + ', '.join(f'{m["name"]}: {am:.3f}' for m, am in zip(mats, amount)) + ' }')


if __name__ == '__main__':
    sys.exit(main())
