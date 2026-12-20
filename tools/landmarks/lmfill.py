"""
FILL A BAKE'S BACKGROUND: every texel outside the baked islands takes the colour of the nearest baked texel, in each
of a material's maps (basecolor, normal, orm), in place.

The bake's margin (lmbake.py) bleeds each island by a few pixels. A face whose UVs fall just past it - a thin spur the
unwrap squeezed, a sliver the remesh left - otherwise samples the empty black background and shows as a black patch
on the rock. Filling the whole background makes such a face read as the rock round it.

    python3 -I tools/landmarks/lmfill.py <textures-dir>        (after lmgrade.py, before lmtexjpg.py)

The islands are taken from the basecolor (any channel over 8 of 255); a material's other maps use the same mask.
Prints, per material, the share of the picture that was background.
"""
import glob
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi


def fill(paths, mask):
    """Fill the texels under `mask` (True = background) in each picture from the nearest texel that is not."""
    _, (iy, ix) = ndi.distance_transform_edt(mask, return_indices=True)
    for p in paths:
        im = Image.open(p)
        mode = im.mode
        a = np.asarray(im.convert('RGBA' if 'A' in mode else 'RGB'))
        out = a[iy, ix]
        img = Image.fromarray(out)
        if p.lower().endswith(('.jpg', '.jpeg')):
            img.convert('RGB').save(p, quality=95)
        else:
            img.save(p)


def main():
    d = sys.argv[1]
    for base in sorted(glob.glob(os.path.join(d, '*_basecolor.*'))):
        stem = base[:base.rindex('_basecolor')]
        a = np.asarray(Image.open(base).convert('RGB'))
        mask = a.max(axis=2) <= 8
        if not mask.any() or mask.all():
            print(f'FILL {os.path.basename(stem)}: nothing to fill')
            continue
        maps = [base] + [p for p in glob.glob(stem + '_*') if p != base and p.lower().endswith(('.png', '.jpg', '.jpeg'))]
        shape = a.shape[:2]
        same = [p for p in maps if Image.open(p).size[::-1] == shape]
        fill(same, mask)
        print(f'FILL {os.path.basename(stem)}: {mask.mean():.3f} of the picture was background; {len(same)} maps filled')


if __name__ == '__main__':
    main()
