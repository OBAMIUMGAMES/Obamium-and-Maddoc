"""Grade baked base-colour maps in place: gain, contrast and tint in linear light (sRGB in and out).

The bakes' stone base colours read too pale in daylight (sRGB ~0.75-0.85; the reference painting's weathered stone is
mid-grey-brown). This darkens and warms them without a re-bake. Run it once per bake (it rewrites the files).

    python3 -I tools/landmarks/lmgrade.py <map.jpg> [...] [--gain=0.62] [--contrast=1.12] [--tint=1.05,1.0,0.92]
    python3 -I tools/landmarks/lmgrade.py <map.jpg> [...] --match=112,82,52 [--contrast=1.0]

--match: instead of gain and tint, scale each channel in linear light until the map's mean (sRGB 0-255) is that colour,
keeping its variation (a per-channel gain over the used texels, so grain, cavities and moss stay where they were).
"""
import sys

import numpy as np
from PIL import Image

ARGS = sys.argv[1:]
opt = {a.split('=')[0][2:]: a.split('=')[1] for a in ARGS if a.startswith('--')}
GAIN = float(opt.get('gain', 0.62))
CONTRAST = float(opt.get('contrast', 1.12))
TINT = np.array([float(x) for x in opt.get('tint', '1.05,1.0,0.92').split(',')], np.float32)
MATCH = np.array([float(x) for x in opt['match'].split(',')], np.float32) / 255.0 if 'match' in opt else None
if MATCH is not None and 'contrast' not in opt:
    CONTRAST = 1.0


def to_lin(s):
    return np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


for path in [a for a in ARGS if not a.startswith('--')]:
    im = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255.0
    lin = to_lin(im)
    mean = lin.mean(axis=(0, 1), keepdims=True)
    if MATCH is None:
        lin = (mean + (lin - mean) * CONTRAST) * GAIN * TINT
    else:
        lin = mean + (lin - mean) * CONTRAST
        g = np.ones(3, np.float32)
        used = im.sum(axis=2) > 0.06                        # (the atlas's empty black gutters are not the material)
        for _ in range(6):                                  # the sRGB mean of a scaled map is not the scaled mean
            got = to_srgb(lin[used] * g).mean(axis=0)
            g *= (to_lin(MATCH) / np.maximum(to_lin(got), 1e-4)).astype(np.float32)
        lin = lin * g
    out = (to_srgb(lin) * 255.0 + 0.5).astype(np.uint8)
    Image.fromarray(out).save(path, quality=92, optimize=True)
    print('GRADED', path, 'mean sRGB', np.round(im.mean(axis=(0, 1)), 3), '->', np.round(out.mean(axis=(0, 1)) / 255.0, 3))
