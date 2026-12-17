"""Fill the colour of fully transparent texels with the colour of the nearest visible texel (a "colour bleed" / dilation).

Why: an alpha-tested leaf or card texture is minified with mipmaps. Godot averages RGBA without premultiplying, so the near-black RGB
that an exporter leaves under alpha == 0 is averaged into the edge of every leaf cluster. At the coarse mips the edge texel then keeps an
alpha above the scissor threshold but carries a mix of leaf colour and black: a dark 1 px line along every card border (seen in the
Le-Wahi canopy once the foliage atlases got mipmaps).

What it changes: ONLY the RGB of texels whose alpha is below --thr. Alpha is never touched and every texel at or above --thr keeps its
exact value, so the texture is pixel-identical wherever it is visible at mip 0 (this is verified and printed). The nearest visible
texel is found with a Euclidean distance transform, so the colour reaches as far as needed for the coarsest mip in use.

usage:  python3 -I tools/reborn/props/bleed_alpha_rgb.py [--thr=8] [--dry-run] file.png [file.png ...]
Files are rewritten in place (PNG, RGBA, optimised, no metadata); run it under git so the change is reversible. Idempotent.
"""
import sys

import numpy as np
from PIL import Image
from scipy import ndimage


def bleed(rgba: np.ndarray, thr: int) -> tuple[np.ndarray, int]:
    """Return a copy of [param rgba] (H x W x 4, uint8) whose texels with alpha < [param thr] take the RGB of the nearest texel with
    alpha >= [param thr], and the number of texels changed. An image with no visible texel is returned unchanged."""
    alpha = rgba[..., 3]
    hidden = alpha < thr
    if not hidden.any() or hidden.all():
        return rgba.copy(), 0
    # indices of the nearest non-hidden texel for every texel (distance transform of the hidden mask)
    iy, ix = ndimage.distance_transform_edt(hidden, return_distances=False, return_indices=True)
    out = rgba.copy()
    out[..., :3] = rgba[iy, ix, :3]
    out[..., 3] = alpha
    # hidden texels only: visible texels map to themselves, so this is a no-op for them, but make the guarantee explicit
    out[~hidden] = rgba[~hidden]
    return out, int(hidden.sum())


def main() -> int:
    thr = 8
    dry = False
    files = []
    for a in sys.argv[1:]:
        if a.startswith("--thr="):
            thr = int(a.split("=", 1)[1])
        elif a == "--dry-run":
            dry = True
        else:
            files.append(a)
    if not files:
        print(__doc__)
        return 2
    for f in files:
        im = Image.open(f)
        if im.mode != "RGBA":
            print("%s: mode %s has no alpha, skipped" % (f, im.mode))
            continue
        a = np.asarray(im).copy()
        out, n = bleed(a, thr)
        vis = a[..., 3] >= thr
        same_visible = bool((out[vis] == a[vis]).all()) and bool((out[..., 3] == a[..., 3]).all())
        print("%s: %d of %d texels recoloured (alpha < %d); visible texels and alpha unchanged: %s" % (f, n, a.shape[0] * a.shape[1], thr, same_visible))
        if not same_visible:
            print("  REFUSING to write: visible texels changed")
            return 1
        if not dry and n:
            Image.fromarray(out, "RGBA").save(f, optimize=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
