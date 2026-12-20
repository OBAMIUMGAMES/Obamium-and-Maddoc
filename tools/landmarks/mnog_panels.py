"""
The Great Telescope's base panels, as reliefs to engrave into its stone (telescope.py engrave_panels).

    python3 -I tools/landmarks/mnog_panels.py <capture.jpg> <out dir>

<capture.jpg> is the Mata Nui Online Game's close-up of the telescope's base (1280 x 720; the Let's Play capture listed in
production/landmarks/research/research-report.md, section 3.3, `lpzone_telescope_base_carvings.jpg`). It shows three
whole panels side by side: a compass rosette in an arched frame, a constellation with its key star set in a red stone,
a prophecy picture under it (the canister on the waves; Tahu with a flame; Gali under the waves), and a row of
numeral dates. The owner asked for these drawings on the model, engraved, in the telescope's own stone colours.

Writes `relief_atlas.png` (the panels side by side, 16-bit grey: 0 stands proud by PROUD of the depth, 1 is cut to the full
depth; the flat stone is RELIEF_ZERO) and `panels.json` (the panels' size in pixels and where their red stones are,
in the panel's own 0..1 frame, y up). Only the carving is kept: the capture's painted washes and stains, the
sandstone's grain and the moss smudges are not relief.
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

COLUMNS = ((2, 400), (402, 800), (802, 1200))   # the three whole panels in the capture (px); the fourth is cut off
ROWS = (2, 710)                                  # (the capture's black bar starts at 712)
PROUD = 0.6                                      # how far out of the face the relief may stand, as a part of the depth
RELIEF_ZERO = PROUD / (1 + PROUD)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def panel(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    red = (r > 0.45) & (g < 0.3) & (b < 0.3)
    green = (g > r + 0.04) & (g > b + 0.08)
    lab, n = ndi.label(ndi.binary_dilation(red, iterations=2))
    stones = []
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lab == i)
        if len(ys) > 30:
            stones.append([round(float(xs.mean()) / a.shape[1], 4), round(1 - float(ys.mean()) / a.shape[0], 4)])
    lum = a.mean(2)
    bad = ndi.binary_dilation(red | green, iterations=4)
    keep = (~bad).astype(np.float32)
    fill = ndi.gaussian_filter(lum * keep, 9) / np.maximum(ndi.gaussian_filter(keep, 9), 1e-3)
    lum = np.where(bad, fill, lum)
    detail = ndi.gaussian_filter(lum, 1.2) - ndi.gaussian_filter(lum, 14)
    cut = smoothstep(0.025, 0.075, -detail)           # darker than round about: cut in
    proud = smoothstep(0.03, 0.09, detail) * PROUD    # lighter: standing out (the frames, the stars' rims)
    depth = ndi.gaussian_filter(cut - proud, 0.8)
    return depth, stones


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    img = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
    info, cols = {}, []
    for k, (x0, x1) in enumerate(COLUMNS):
        depth, stones = panel(img[ROWS[0]:ROWS[1], x0:x1])
        v = np.clip((depth + PROUD) / (1 + PROUD), 0, 1)
        cols.append(v)
        info[f'panel{k}'] = {'px': [depth.shape[1], depth.shape[0]], 'aspect': round(depth.shape[1] / depth.shape[0], 4),
                             'stones': stones, 'zero': round(RELIEF_ZERO, 4), 'proud': PROUD}
        print('PANEL', k, depth.shape, 'stones', stones, 'cut', round(float((depth > 0.5).mean()), 3))
    # one atlas, the panels side by side (panel k spans u = k/3 .. (k+1)/3): the bake samples one image
    w = min(c.shape[1] for c in cols)
    atlas = np.concatenate([c[:, :w] for c in cols], axis=1)
    Image.fromarray((atlas * 65535).astype(np.uint16)).save(os.path.join(out, 'relief_atlas.png'))
    info['atlas'] = {'file': 'relief_atlas.png', 'panels': len(cols), 'px': [atlas.shape[1], atlas.shape[0]]}
    info['source'] = 'Mata Nui Online Game (LEGO / Templar Studios), the telescope base close-up; research-report.md 3.3'
    json.dump(info, open(os.path.join(out, 'panels.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
